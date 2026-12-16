import * as THREE from 'three';
import engineData from './engineData.json';
import { HOUSING_OBJECTS, ACCESSORY_OBJECTS, getExplodeOffset } from './partCatalog.js';

const KIN = engineData.kinematics_blender_zup;
const R_THROW = KIN.crank_throw_R;   // 0.0302 m
const L_ROD = KIN.conrod_length_L;   // 0.1333 m
const PULLEY_R = KIN.pulley_radii_m; // { crank: 0.051, water_pump: 0.0375, alternator: 0.0265 }

// Shared harmonic cam lift law matching Pass 4 Blender lobes (232 deg crank duration, 8.0 mm peak lift)
const HALF_DUR_DEG = 58.0;
const MAX_LIFT_M = 0.008;
const INTAKE_PHASE_DEG = { 1: 235.0, 2: 115.0, 3: -5.0 };
const EXHAUST_PHASE_DEG = { 1: 125.0, 2: 5.0, 3: -115.0 };

function camLiftMeters(deltaDeg) {
  const d = ((((deltaDeg + 180.0) % 360.0) + 360.0) % 360.0) - 180.0;
  if (Math.abs(d) >= HALF_DUR_DEG) return 0.0;
  return MAX_LIFT_M * Math.pow(0.5 * (1.0 + Math.cos((Math.PI * d) / HALF_DUR_DEG)), 1.35);
}

const TILT_RAD = (22.0 * Math.PI) / 180.0;
// Three.js Y-up stem directions (Blender +Y intake -> Three.js -Z; Blender +Z up -> Three.js +Y)
const INTAKE_STEM_DIR = new THREE.Vector3(0, Math.cos(TILT_RAD), -Math.sin(TILT_RAD));
const EXHAUST_STEM_DIR = new THREE.Vector3(0, Math.cos(TILT_RAD), +Math.sin(TILT_RAD));

export class EngineController {
  constructor(gltfScene) {
    this.root = gltfScene;
    this.byName = new Map();
    this.allMeshes = [];
    this.housingMeshes = [];
    this.accessoryObjects = [];

    // Ensure accurate world matrices before attaching sub-assemblies
    this.root.updateMatrixWorld(true);

    this.root.traverse((obj) => {
      if (obj.name) {
        this.byName.set(obj.name, obj);
      }
      if (obj.isMesh) {
        this.allMeshes.push(obj);
        // Clone materials per object so highlight & opacity changes never leak across unrelated parts
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => m.clone());
        } else if (obj.material) {
          obj.material = obj.material.clone();
        }
      }
    });

    // Attach rigid moving sub-assemblies cleanly using .attach() (preserves exact world transforms!)
    const attachSafe = (parentName, childName) => {
      const p = this.byName.get(parentName);
      const c = this.byName.get(childName);
      if (p && c && c.parent !== p) {
        p.attach(c);
      }
    };

    // Crankshaft -> oil_gallery_crankshaft (already parented in Blender, double-check)
    attachSafe('k6a_crankshaft', 'oil_gallery_crankshaft');

    // Flywheel -> 6 flywheel bolts
    for (let i = 1; i <= 6; i++) {
      attachSafe('k6a_flywheel', `bolt_flywheel_${i}`);
    }

    // Connecting rods -> caps, rod bearings, conrod bolts
    for (let i = 1; i <= 3; i++) {
      attachSafe(`conrod_${i}`, `conrod_cap_${i}`);
      attachSafe(`conrod_${i}`, `rod_bearing_upper_${i}`);
      attachSafe(`conrod_${i}`, `rod_bearing_lower_${i}`);
      attachSafe(`conrod_${i}`, `bolt_conrod_${i}a`);
      attachSafe(`conrod_${i}`, `bolt_conrod_${i}b`);
    }

    // Pistons -> wrist pins, circlips, 3 piston rings
    for (let i = 1; i <= 3; i++) {
      attachSafe(`piston_${i}`, `wrist_pin_${i}`);
      attachSafe(`piston_${i}`, `circlip_${i}a`);
      attachSafe(`piston_${i}`, `circlip_${i}b`);
      attachSafe(`piston_${i}`, `ring_top_${i}`);
      attachSafe(`piston_${i}`, `ring_second_${i}`);
      attachSafe(`piston_${i}`, `ring_oil_${i}`);
    }

    // Cache top-level objects & their initial base positions + explode offsets
    this.explodeEntries = [];
    for (const child of this.root.children) {
      if (!child.name) continue;
      const off = getExplodeOffset(child.name);
      this.explodeEntries.push({
        obj: child,
        basePos: child.position.clone(),
        offset: new THREE.Vector3(off[0], off[1], off[2]),
      });
      if (ACCESSORY_OBJECTS.has(child.name)) {
        this.accessoryObjects.push(child);
      }
    }

    // Also include any accessory objects that might have been attached or nested
    for (const accName of ACCESSORY_OBJECTS) {
      const o = this.byName.get(accName);
      if (o && !this.accessoryObjects.includes(o)) {
        this.accessoryObjects.push(o);
      }
    }

    // Collect ghostable housing meshes
    for (const hName of HOUSING_OBJECTS) {
      const o = this.byName.get(hName);
      if (o && o.isMesh) {
        this.housingMeshes.push(o);
      }
    }

    // Optimize material properties for crisp WebGL rendering (avoid z-fighting on ghosted shells)
    for (const mesh of this.allMeshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const isHousing = HOUSING_OBJECTS.has(mesh.name);
      const isOilGallery = mesh.name.startsWith('oil_gallery_');

      for (const mat of mats) {
        if (!mat) continue;
        mat.envMapIntensity = 1.15;

        if (isOilGallery) {
          mat.emissive = new THREE.Color(0xff7a00);
          mat.emissiveIntensity = 0.7;
          mat.transparent = false;
          mat.opacity = 1.0;
          mat.depthWrite = true;
          mesh.renderOrder = 2;
        } else if (mesh.name === 'k6a_crankshaft') {
          // Crankshaft semi-transparent steel so cross-drillings glow through cleanly
          mat.transparent = true;
          mat.opacity = 0.68;
          mat.depthWrite = true;
          mesh.renderOrder = 3;
        } else if (mesh.name === 'oil_pump_housing' || mesh.name === 'oil_pickup_strainer') {
          mat.transparent = true;
          mat.opacity = 0.48;
          mat.depthWrite = false;
          mesh.renderOrder = 4;
        } else if (isHousing) {
          mat.transparent = true;
          mat.depthWrite = false;
          mat.side = THREE.FrontSide;
          mesh.renderOrder = 10;
        } else {
          mat.transparent = false;
          mat.opacity = 1.0;
          mat.depthWrite = true;
          mesh.renderOrder = 1;
        }
      }
    }

    // Cache kinematic rotating & reciprocating object references
    this.rot1x = [
      'k6a_crankshaft',
      'sprocket_crank',
      'oil_pump_inner_rotor',
      'pulley_crank',
      'k6a_flywheel',
    ]
      .map((n) => this.byName.get(n))
      .filter(Boolean);

    this.oilPumpOuter = this.byName.get('oil_pump_outer_rotor');
    this.pulleyWp = this.byName.get('pulley_water_pump');
    this.pulleyAlt = this.byName.get('pulley_alternator');

    this.rotHalf = [
      'camshaft_intake',
      'camshaft_exhaust',
      'sprocket_cam_intake',
      'sprocket_cam_exhaust',
    ]
      .map((n) => this.byName.get(n))
      .filter(Boolean);

    // Slider-crank cylinder entries (Cyl 1: 0°, Cyl 2: 120°, Cyl 3: 240°)
    const phaseDegs = [0, 120, 240];
    this.cylinders = [1, 2, 3].map((idx, k) => {
      const conrod = this.byName.get(`conrod_${idx}`);
      const piston = this.byName.get(`piston_${idx}`);
      const liner = KIN.liner_centers[`liner_${idx}`];
      return {
        idx,
        xPos: liner[0],
        phaseRad: (phaseDegs[k] * Math.PI) / 180,
        conrod,
        piston,
      };
    });

    // Valvetrain live lift entries (12 valves + 12 bucket lifters)
    this.valves = [];
    for (let i = 1; i <= 6; i++) {
      const cyl = Math.ceil(i / 2);
      const initLift = camLiftMeters(INTAKE_PHASE_DEG[cyl]);
      const v = this.byName.get(`valve_intake_${i}`);
      const l = this.byName.get(`lifter_${i}`);
      if (v) this.valves.push({ obj: v, cyl, isIntake: true, initLift, basePos: v.position.clone() });
      if (l) this.valves.push({ obj: l, cyl, isIntake: true, initLift, basePos: l.position.clone() });
    }
    for (let i = 1; i <= 6; i++) {
      const cyl = Math.ceil(i / 2);
      const initLift = camLiftMeters(EXHAUST_PHASE_DEG[cyl]);
      const v = this.byName.get(`valve_exhaust_${i}`);
      const l = this.byName.get(`lifter_${i + 6}`);
      if (v) this.valves.push({ obj: v, cyl, isIntake: false, initLift, basePos: v.position.clone() });
      if (l) this.valves.push({ obj: l, cyl, isIntake: false, initLift, basePos: l.position.clone() });
    }

    this.crankAngleRad = 0;
    this.explodeFactor = 0;
    this.housingOpacity = 0.32;

    this.setHousingOpacity(0.32);
    this.applyKinematicsAndExplode();
  }

  setHousingOpacity(alpha) {
    this.housingOpacity = THREE.MathUtils.clamp(alpha, 0, 1);
    const isHidden = this.housingOpacity <= 0.01;
    const isSolid = this.housingOpacity >= 0.99;

    for (const mesh of this.housingMeshes) {
      mesh.visible = !isHidden;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      // Slight scale-down on outer covers in X-Ray mode so internal components stay ultra crisp
      const isOuterCover =
        mesh.name === 'k6a_oil_pan' ||
        mesh.name === 'k6a_timing_cover' ||
        mesh.name === 'k6a_valve_cover';
      const effectiveAlpha = isSolid ? 1.0 : isOuterCover ? this.housingOpacity * 0.78 : this.housingOpacity;

      for (const mat of mats) {
        if (!mat) continue;
        mat.transparent = !isSolid;
        mat.opacity = effectiveAlpha;
        mat.depthWrite = isSolid;
        mat.needsUpdate = true;
      }
    }
  }

  setAccessoriesVisible(visible) {
    for (const obj of this.accessoryObjects) {
      obj.visible = visible;
    }
  }

  setExplode(factor) {
    this.explodeFactor = THREE.MathUtils.clamp(factor, 0, 1);
    this.applyKinematicsAndExplode();
  }

  stepCrank(deltaRad) {
    this.crankAngleRad = (this.crankAngleRad + deltaRad) % (4 * Math.PI);
    if (this.crankAngleRad < 0) this.crankAngleRad += 4 * Math.PI;
    this.applyKinematicsAndExplode();
  }

  resetToTDC() {
    this.crankAngleRad = 0;
    this.applyKinematicsAndExplode();
  }

  getCrankDegrees720() {
    const deg = ((this.crankAngleRad * 180) / Math.PI) % 720;
    return deg < 0 ? deg + 720 : deg;
  }

  // Returns active 4-stroke cycle state for Cylinders 1, 2, 3 (1-3-2 firing order, 240° interval)
  getCylinderStrokes() {
    const deg720 = this.getCrankDegrees720();
    // Firing TDCs: Cyl 1 = 0°, Cyl 3 = 240°, Cyl 2 = 480°
    const firingOffset = { 1: 0, 2: 480, 3: 240 };
    const result = {};
    for (const cyl of [1, 2, 3]) {
      const localDeg = (deg720 - firingOffset[cyl] + 720) % 720;
      let stroke = 'COMP';
      let cls = 'comp';
      if (localDeg < 180) {
        stroke = localDeg < 42 ? 'FIRE!' : 'POWER';
        cls = localDeg < 55 ? 'firing' : 'power';
      } else if (localDeg < 360) {
        stroke = 'EXHAUST';
        cls = 'exhaust';
      } else if (localDeg < 540) {
        stroke = 'INTAKE';
        cls = 'intake';
      }
      result[cyl] = { stroke, cls, localDeg };
    }
    return result;
  }

  applyKinematicsAndExplode() {
    const theta = this.crankAngleRad;
    const camTheta = 0.5 * theta;
    const camDeg = (camTheta * 180) / Math.PI;
    const ex = this.explodeFactor;

    // 1. Apply exploded offsets to all top-level assemblies first
    for (const entry of this.explodeEntries) {
      entry.obj.position.copy(entry.basePos).addScaledVector(entry.offset, ex);
    }

    // 2. Rotate 1x crankshaft group & front/rear coupled parts
    for (const o of this.rot1x) {
      o.rotation.x = theta;
    }
    if (this.oilPumpOuter) {
      this.oilPumpOuter.rotation.x = theta * 0.8; // 4/5 trochoid gear ratio
    }

    // 3. Rotate 0.5x twin DOHC camshafts & 36T cam sprockets
    for (const o of this.rotHalf) {
      o.rotation.x = camTheta;
    }

    // 4. Rotate external serpentine pulleys proportionally to pitch diameter ratio
    if (this.pulleyWp) {
      this.pulleyWp.rotation.x = theta * (PULLEY_R.crank / PULLEY_R.water_pump);
    }
    if (this.pulleyAlt) {
      this.pulleyAlt.rotation.x = theta * (PULLEY_R.crank / PULLEY_R.alternator);
    }

    // 5. Exact Slider-Crank Kinematics for Cylinders 1, 2, 3 (Three.js Y-up)
    for (const c of this.cylinders) {
      const phi = c.phaseRad + theta;
      const pinY = R_THROW * Math.cos(phi);
      const pinZ = R_THROW * Math.sin(phi);
      const dy = Math.sqrt(Math.max(1e-6, L_ROD * L_ROD - pinZ * pinZ));
      const wristY = pinY + dy;
      const rodBeta = Math.asin(THREE.MathUtils.clamp(-pinZ / L_ROD, -0.99, 0.99));

      if (c.conrod) {
        c.conrod.position.set(c.xPos, pinY, pinZ);
        c.conrod.rotation.x = rodBeta;
      }
      if (c.piston) {
        c.piston.position.set(c.xPos, wristY, 0);
      }
    }

    // 6. Live 12-Valve & Direct-Acting Bucket Lifter motion synchronized with 0.5x camshafts!
    const headExplodeY = 0.12 * ex;
    for (const v of this.valves) {
      const phaseDeg = (v.isIntake ? INTAKE_PHASE_DEG[v.cyl] : EXHAUST_PHASE_DEG[v.cyl]) + camDeg;
      const lift = camLiftMeters(phaseDeg);
      const deltaLift = lift - v.initLift;
      const dir = v.isIntake ? INTAKE_STEM_DIR : EXHAUST_STEM_DIR;
      // Start from exported basePos + head vertical explode offset, then depress along -stemDir
      v.obj.position.set(
        v.basePos.x - dir.x * deltaLift,
        v.basePos.y + headExplodeY - dir.y * deltaLift,
        v.basePos.z - dir.z * deltaLift
      );
    }
  }
}
