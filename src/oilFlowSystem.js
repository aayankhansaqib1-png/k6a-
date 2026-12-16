import * as THREE from 'three';
import engineData from './engineData.json';

// Convert Blender Z-up [x, y, z] -> Three.js Y-up Vector3(x, z, -y)
function b2t([x, y, z]) {
  return new THREE.Vector3(x, z, -y);
}

// Create soft glowing radial amber sprite texture on an offscreen canvas (zero external assets)
function createGlowSpriteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 245, 190, 1.0)');
  grad.addColorStop(0.32, 'rgba(255, 178, 30, 0.92)');
  grad.addColorStop(0.68, 'rgba(245, 115, 5, 0.35)');
  grad.addColorStop(1.0, 'rgba(245, 90, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

class PolylineTrack {
  constructor(pointsVec3, count, speedScale = 1.0) {
    this.points = pointsVec3;
    this.segLens = [];
    this.cumLens = [0];
    let total = 0;
    for (let i = 0; i < pointsVec3.length - 1; i++) {
      const len = pointsVec3[i].distanceTo(pointsVec3[i + 1]);
      this.segLens.push(len);
      total += len;
      this.cumLens.push(total);
    }
    this.totalLen = Math.max(total, 1e-5);
    this.count = count;
    this.speedScale = speedScale;
    this.offsets = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.offsets[i] = i / count;
    }
  }

  sample(u, outVec) {
    const d = ((u % 1) + 1) % 1 * this.totalLen;
    let idx = 0;
    while (idx < this.segLens.length - 1 && this.cumLens[idx + 1] < d) {
      idx++;
    }
    const segL = this.segLens[idx] || 1e-5;
    const t = (d - this.cumLens[idx]) / segL;
    outVec.lerpVectors(this.points[idx], this.points[idx + 1], t);
  }
}

export class OilFlowSystem {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'OilFlowParticles';
    this.enabled = true;

    const p = engineData.oil_paths_blender_zup;
    this.staticTracks = [];

    // 1. Sump strainer -> pickup tube -> trochoid pump -> block front entry -> filter feed
    this.staticTracks.push(new PolylineTrack(p.sump_to_pump.map(b2t), 48, 1.0));
    // 2. Filter return -> main longitudinal gallery (front & rear branches)
    this.staticTracks.push(new PolylineTrack(p.filter_to_main_gallery_front.map(b2t), 18, 1.15));
    this.staticTracks.push(new PolylineTrack(p.filter_to_main_gallery_rear.map(b2t), 22, 1.15));
    // 3. 4 Main bearing feed drillings
    for (const seg of p.main_bearing_feeds) {
      this.staticTracks.push(new PolylineTrack(seg.map(b2t), 10, 1.3));
    }
    // 4. Vertical oil riser -> head intake cam gallery -> front hydraulic tensioner port
    this.staticTracks.push(new PolylineTrack(p.riser_to_intake_cam.map(b2t), 44, 1.05));
    // 5. Rear head transverse bridge -> exhaust cam gallery
    this.staticTracks.push(new PolylineTrack(p.riser_to_exhaust_cam.map(b2t), 28, 1.05));
    // 6. 8 vertical cam journal feeds
    for (const seg of p.cam_journal_feeds) {
      this.staticTracks.push(new PolylineTrack(seg.map(b2t), 5, 1.4));
    }

    // 7. Rotating crankshaft cross-drilled passages (attached to a rotating child group!)
    this.crankGroup = new THREE.Group();
    this.group.add(this.crankGroup);
    const pointAtCrank = (xMm, rMm, deg) => {
      const rad = (deg * Math.PI) / 180;
      // Blender: y = -r*sin(rad), z = r*cos(rad) -> Three.js: y = z_b, z = -y_b
      return new THREE.Vector3(xMm * 0.001, rMm * 0.001 * Math.cos(rad), rMm * 0.001 * Math.sin(rad));
    };
    const crankDrills = [
      [-117.0, -78.0, 0.0],
      [-39.0, 0.0, 120.0],
      [39.0, 78.0, 240.0],
      [116.5, 78.0, 240.0],
    ];
    this.crankTracks = crankDrills.map(
      ([xm, xp, deg]) => new PolylineTrack([pointAtCrank(xm, -22.4, deg), pointAtCrank(xp, 49.2, deg)], 10, 1.35)
    );

    const tex = createGlowSpriteTexture();
    const makePoints = (tracks) => {
      const totalPts = tracks.reduce((sum, tr) => sum + tr.count, 0);
      const positions = new Float32Array(totalPts * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        size: 0.0115,
        map: tex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        color: new THREE.Color(0xffaa1d),
      });
      return { points: new THREE.Points(geo, mat), positions, geo, tracks };
    };

    this.staticCloud = makePoints(this.staticTracks);
    this.crankCloud = makePoints(this.crankTracks);
    this.group.add(this.staticCloud.points);
    this.crankGroup.add(this.crankCloud.points);

    this.phase = 0;
    this._tmp = new THREE.Vector3();
    this.update(0, 60, 0, true);
  }

  setEnabled(flag) {
    this.enabled = flag;
    this.group.visible = flag;
  }

  update(dt, rpm, crankAngleRad, isPlaying) {
    if (!this.enabled) return;

    // Keep rotating crank oil particles synced to crankshaft X-angle!
    this.crankGroup.rotation.x = crankAngleRad;

    // Scale particle flow speed smoothly with RPM (gentle logarithmic curve so 15..7000 RPM all look crisp!)
    if (isPlaying || dt === 0) {
      const speed = 0.22 + Math.log10(Math.max(15, rpm) / 10) * 0.55;
      this.phase += dt * speed;
    }

    const updateCloud = (cloud) => {
      let ptr = 0;
      for (const tr of cloud.tracks) {
        for (let i = 0; i < tr.count; i++) {
          const u = tr.offsets[i] + this.phase * tr.speedScale * (0.14 / tr.totalLen);
          tr.sample(u, this._tmp);
          cloud.positions[ptr++] = this._tmp.x;
          cloud.positions[ptr++] = this._tmp.y;
          cloud.positions[ptr++] = this._tmp.z;
        }
      }
      cloud.geo.attributes.position.needsUpdate = true;
    };

    updateCloud(this.staticCloud);
    updateCloud(this.crankCloud);
  }
}
