import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EngineController } from './engineController.js';
import { OilFlowSystem } from './oilFlowSystem.js';
import { getPartSpec } from './partCatalog.js';

// ============================================================================
// 1. RENDERER, SCENE, STUDIO ENVIRONMENT & CAMERA
// ============================================================================
const canvas = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();

// Studio metallic reflections via RoomEnvironment + PMREMGenerator
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
pmremGenerator.dispose();

// Subtle directional key/rim lights to accentuate metallic machined bevels & threads
const keyLight = new THREE.DirectionalLight(0xfff8ee, 1.35);
keyLight.position.set(-1.4, 1.8, -1.6);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
rimLight.position.set(1.6, 1.2, 1.4);
scene.add(rimLight);

const underLight = new THREE.DirectionalLight(0xe2e8f0, 0.45);
underLight.position.set(-0.5, -1.5, -0.8);
scene.add(underLight);

// Subtle studio floor shadow grid below the oil pan (Y = -0.142 m)
const grid = new THREE.GridHelper(1.8, 24, 0x334155, 0x1e293b);
grid.position.y = -0.142;
grid.material.transparent = true;
grid.material.opacity = 0.32;
scene.add(grid);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.01, 20);
camera.position.set(-0.68, 0.34, -0.66);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.minDistance = 0.16;
controls.maxDistance = 2.4;
controls.target.set(-0.015, 0.115, 0.0);
controls.update();

// ============================================================================
// 2. CAMERA PRESETS (Three.js Y-up meters; -X front, +Y up, -Z intake, +Z exhaust)
// ============================================================================
const CAMERA_PRESETS = {
  full: {
    pos: new THREE.Vector3(-0.68, 0.34, -0.66),
    target: new THREE.Vector3(-0.015, 0.115, 0.0),
  },
  valvetrain: {
    pos: new THREE.Vector3(-0.34, 0.44, -0.34),
    target: new THREE.Vector3(0.0, 0.275, 0.0),
  },
  bottomEnd: {
    pos: new THREE.Vector3(-0.38, -0.02, -0.44),
    target: new THREE.Vector3(0.0, 0.025, 0.0),
  },
  timing: {
    pos: new THREE.Vector3(-0.74, 0.18, -0.16),
    target: new THREE.Vector3(-0.165, 0.135, 0.01),
  },
  oil: {
    pos: new THREE.Vector3(-0.18, 0.16, -0.64),
    target: new THREE.Vector3(-0.01, 0.105, -0.03),
  },
};

let camAnim = null;
function goToCameraPreset(key) {
  const preset = CAMERA_PRESETS[key];
  if (!preset) return;
  camAnim = {
    startPos: camera.position.clone(),
    startTarget: controls.target.clone(),
    endPos: preset.pos.clone(),
    endTarget: preset.target.clone(),
    t: 0,
  };
  document.querySelectorAll('.cam-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cam === key);
  });
}

// Cancel camera transition if user manually interacts
controls.addEventListener('start', () => {
  camAnim = null;
});

// ============================================================================
// 3. LOAD GLB MODEL & INITIALIZE ENGINE CONTROLLER + OIL PARTICLES
// ============================================================================
const loaderEl = document.getElementById('loader');
const loaderBar = document.getElementById('loader-bar');
const loaderStatus = document.getElementById('loader-status');

let engine = null;
const oilFlow = new OilFlowSystem();
scene.add(oilFlow.group);

const gltfLoader = new GLTFLoader();
gltfLoader.load(
  './models/suzuki_k6a.glb',
  (gltf) => {
    scene.add(gltf.scene);
    engine = new EngineController(gltf.scene);

    loaderBar.style.width = '100%';
    loaderStatus.textContent = '225 mechanical parts ready';
    setTimeout(() => loaderEl.classList.add('done'), 260);
    updateTelemetryUI();
  },
  (xhr) => {
    if (xhr.total > 0) {
      const pct = Math.min(98, Math.round((xhr.loaded / xhr.total) * 100));
      loaderBar.style.width = `${pct}%`;
      loaderStatus.textContent = `Streaming CAD geometry… ${pct}%`;
    }
  },
  (err) => {
    console.error('Failed to load suzuki_k6a.glb:', err);
    loaderStatus.textContent = 'Error loading public/models/suzuki_k6a.glb';
  }
);

// ============================================================================
// 4. INTERACTIVE RAYCASTING PART INSPECTOR
// ============================================================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };
let selectedMesh = null;
let savedEmissives = [];

const inspCard = document.getElementById('inspector-card');
const inspSub = document.getElementById('insp-subsystem');
const inspTitle = document.getElementById('insp-title');
const inspId = document.getElementById('insp-id');
const inspDesc = document.getElementById('insp-desc');
const inspSpecs = document.getElementById('insp-specs');

function clearSelection() {
  if (selectedMesh && savedEmissives.length > 0) {
    const mats = Array.isArray(selectedMesh.material) ? selectedMesh.material : [selectedMesh.material];
    mats.forEach((m, i) => {
      if (m && m.emissive && savedEmissives[i]) {
        m.emissive.copy(savedEmissives[i].color);
        m.emissiveIntensity = savedEmissives[i].intensity;
      }
    });
  }
  selectedMesh = null;
  savedEmissives = [];
  inspCard.classList.add('hidden');
}

function selectMesh(mesh) {
  clearSelection();
  if (!mesh) return;

  selectedMesh = mesh;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  savedEmissives = mats.map((m) => ({
    color: m && m.emissive ? m.emissive.clone() : new THREE.Color(0x000000),
    intensity: m ? m.emissiveIntensity ?? 0 : 0,
  }));
  mats.forEach((m) => {
    if (m && m.emissive) {
      m.emissive.setHex(0x38bdf8);
      m.emissiveIntensity = 0.55;
    }
  });

  const info = getPartSpec(mesh.name);
  inspSub.textContent = info.subsystem;
  inspTitle.textContent = info.title;
  inspId.textContent = mesh.name;
  inspDesc.textContent = info.description;

  const rows = [['Material', info.material], ...info.specs];
  inspSpecs.innerHTML = rows
    .map(
      ([label, val]) => `
      <div class="insp-item">
        <div class="insp-item-label">${label}</div>
        <div class="insp-item-val">${val}</div>
      </div>`
    )
    .join('');
  inspCard.classList.remove('hidden');
}

canvas.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('pointerup', (e) => {
  // Only treat as click if pointer didn't drag-orbit
  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (dist > 5 || !engine) return;

  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const visibleMeshes = engine.allMeshes.filter((m) => m.visible);
  const hits = raycaster.intersectObjects(visibleMeshes, false);

  if (hits.length === 0) {
    clearSelection();
    return;
  }

  // Prefer clicking internal parts if housing is ghosted (opacity < 0.6) and an internal mesh lies right behind it!
  let chosen = hits[0].object;
  if (engine.housingOpacity < 0.65 && hits.length > 1) {
    const internalHit = hits.find((h) => !engine.housingMeshes.includes(h.object));
    if (internalHit && internalHit.distance - hits[0].distance < 0.16) {
      chosen = internalHit.object;
    }
  }
  selectMesh(chosen);
});

document.getElementById('btn-close-inspector').addEventListener('click', clearSelection);

// ============================================================================
// 5. HUD CONTROLS & TELEMETRY BINDINGS
// ============================================================================
let isPlaying = true;
let rpm = 60;

const btnPlay = document.getElementById('btn-play');
const btnStep = document.getElementById('btn-step');
const btnResetAngle = document.getElementById('btn-reset-angle');
const rpmSlider = document.getElementById('rpm-slider');
const rpmReadout = document.getElementById('rpm-readout');
const crankDegEl = document.getElementById('crank-deg');

const xraySlider = document.getElementById('xray-slider');
const xrayReadout = document.getElementById('xray-readout');
const explodeSlider = document.getElementById('explode-slider');
const explodeReadout = document.getElementById('explode-readout');
const toggleOilFlow = document.getElementById('toggle-oil-flow');
const toggleAccessories = document.getElementById('toggle-accessories');

const cylCards = [1, 2, 3].map((i) => ({
  card: document.getElementById(`cyl-card-${i}`),
  label: document.getElementById(`cyl-stroke-${i}`),
}));

btnPlay.addEventListener('click', () => {
  isPlaying = !isPlaying;
  btnPlay.textContent = isPlaying ? 'Pause' : 'Play';
  btnPlay.classList.toggle('active', isPlaying);
});

btnStep.addEventListener('click', () => {
  if (!engine) return;
  isPlaying = false;
  btnPlay.textContent = 'Play';
  btnPlay.classList.remove('active');
  engine.stepCrank((30 * Math.PI) / 180);
  updateTelemetryUI();
});

btnResetAngle.addEventListener('click', () => {
  if (!engine) return;
  engine.resetToTDC();
  updateTelemetryUI();
});

rpmSlider.addEventListener('input', () => {
  rpm = Number(rpmSlider.value);
  rpmReadout.textContent = `${rpm.toLocaleString()} RPM`;
});

function applyXrayUI(pct) {
  xraySlider.value = String(pct);
  xrayReadout.textContent = `${pct}%`;
  if (engine) engine.setHousingOpacity(pct / 100);
  document.querySelectorAll('.seg-btn').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.xray) === pct);
  });
}

xraySlider.addEventListener('input', () => applyXrayUI(Number(xraySlider.value)));
document.querySelectorAll('.seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyXrayUI(Number(btn.dataset.xray)));
});

explodeSlider.addEventListener('input', () => {
  const pct = Number(explodeSlider.value);
  explodeReadout.textContent = `${pct}%`;
  if (engine) engine.setExplode(pct / 100);
  // Hide oil flow particles while strongly exploded so particles don't float detached
  oilFlow.setEnabled(toggleOilFlow.checked && pct < 15);
});

toggleOilFlow.addEventListener('change', () => {
  oilFlow.setEnabled(toggleOilFlow.checked && Number(explodeSlider.value) < 15);
});

toggleAccessories.addEventListener('change', () => {
  if (engine) engine.setAccessoriesVisible(toggleAccessories.checked);
});

document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    goToCameraPreset(btn.dataset.cam);
    if (btn.dataset.cam === 'oil') {
      toggleOilFlow.checked = true;
      oilFlow.setEnabled(true);
      if (Number(xraySlider.value) > 45) applyXrayUI(26);
    }
  });
});

// Panel collapse toggle
const btnTogglePanel = document.getElementById('btn-toggle-panel');
const panelBody = document.getElementById('panel-body');
btnTogglePanel.addEventListener('click', () => {
  const collapsed = panelBody.classList.toggle('collapsed');
  btnTogglePanel.textContent = collapsed ? '+' : '−';
});

function updateTelemetryUI() {
  if (!engine) return;
  const deg = Math.round(engine.getCrankDegrees720());
  crankDegEl.textContent = `${deg}° / 720°`;
  const strokes = engine.getCylinderStrokes();
  for (let i = 1; i <= 3; i++) {
    const st = strokes[i];
    const ui = cylCards[i - 1];
    ui.label.textContent = st.stroke;
    ui.card.className = `cyl-card ${st.cls}`;
  }
}

// ============================================================================
// 6. MAIN RENDER LOOP & RESIZE
// ============================================================================
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let uiThrottle = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  // Smooth camera preset easing
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.4);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  // Advance live 4-stroke kinematics
  if (engine && isPlaying) {
    // Visual slow-motion cap at very high RPM (>1200) prevents strobing on 60Hz monitors while still accelerating smoothly!
    const visualRpm = rpm <= 300 ? rpm : 300 + (rpm - 300) * 0.22;
    const radPerSec = (visualRpm * 2 * Math.PI) / 60;
    engine.stepCrank(radPerSec * dt);
  }

  // Advance animated oil-flow particle stream
  if (engine) {
    oilFlow.update(dt, rpm, engine.crankAngleRad, isPlaying);
  }

  // Update DOM firing-order telemetry at ~20Hz
  uiThrottle += dt;
  if (uiThrottle >= 0.05) {
    uiThrottle = 0;
    updateTelemetryUI();
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();
