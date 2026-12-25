import { setStatus } from '../../dom.js';
import { sceneStore, viewport } from '../../store.js';
import { markViewportDirty, selectObject, setGizmoMode } from '../../viewport.js';
import { registerUserObject } from '../../scene/objects.js';
import { Mesh } from '../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../src/geometry/primitives.js';
import { StandardMaterial } from '../../../src/materials/BuiltinMaterials.js';
import { history } from '../../history.js';
import { physicsSystem } from '../../../src/physics/PhysicsSystem.js';
import { bakeFluidSimulation } from '../../../src/physics/FluidBaker.js';
import { preloadMadeFluid } from '../../../src/libs/made-fluid/made_fluid.js';
import { syncAllRanges, syncRangeVisual } from '../rangeControls.js';

const WORLD_OPEN_KEY = 'made3d_physics_world_open_v1';

let _bound = false;
let _bakeAbort = null;
let _bakeStartedAt = 0;
let _bakeLastError = '';
let _lastFlowBeforeDomainEdit = null;
let _onProjectDirty = null;
let _bakeState = { ratio: 0, text: 'Sin hornear', active: false };
const _openSectionsFallback = new Map();

let _activeEditNode = null;

function clonePhysicsValue(val) {
  try {
    return val === undefined ? undefined : JSON.parse(JSON.stringify(val));
  } catch {
    return Array.isArray(val) ? val.map((item) => ({ ...item })) : val;
  }
}

function captureNodePhysicsSnapshot(node) {
  if (!node?.userData) return { physics: null, domainConfirmed: undefined };
  return {
    physics: Array.isArray(node.userData.physics) ? clonePhysicsValue(node.userData.physics) : null,
    domainConfirmed: typeof node.userData.domainConfirmed === 'boolean' ? node.userData.domainConfirmed : undefined,
  };
}

function restoreNodePhysicsSnapshot(node, snap) {
  if (!node) return;
  if (!node.userData) node.userData = {};
  if (snap?.physics && Array.isArray(snap.physics) && snap.physics.length > 0) {
    node.userData.physics = clonePhysicsValue(snap.physics);
  } else {
    delete node.userData.physics;
  }
  if (snap?.domainConfirmed === undefined) {
    delete node.userData.domainConfirmed;
  } else {
    node.userData.domainConfirmed = snap.domainConfirmed;
  }
  physicsSystem.syncDomainPreview(node);
  notifyPhysicsChanged();
  if (sceneStore.selected === node) {
    syncPhysicsInspectorUI(node);
  }
}

function pushNodePhysicsUndo(node, label, beforeSnap, afterSnap = null) {
  if (!node || !beforeSnap) return;
  const endSnap = afterSnap || captureNodePhysicsSnapshot(node);
  if (JSON.stringify(beforeSnap) === JSON.stringify(endSnap)) return;
  history.push({
    type: 'physics',
    label: label || 'Físicas',
    undo: () => restoreNodePhysicsSnapshot(node, beforeSnap),
    redo: () => restoreNodePhysicsSnapshot(node, endSnap),
  });
}

function captureWorldPhysicsSnapshot() {
  return {
    gravity: Number.isFinite(Number(physicsSystem.gravity)) ? Number(physicsSystem.gravity) : -9.8,
    timeScale: Number.isFinite(Number(physicsSystem.timeScale)) ? Number(physicsSystem.timeScale) : 1.0,
    floorEnabled: Boolean(physicsSystem.floorEnabled),
    floorY: Number.isFinite(Number(physicsSystem.floorY)) ? Number(physicsSystem.floorY) : 0,
    quality: physicsSystem.quality || 'medium',
  };
}

function restoreWorldPhysicsSnapshot(snap) {
  if (!snap) return;
  physicsSystem.gravity = snap.gravity;
  physicsSystem.timeScale = snap.timeScale;
  physicsSystem.floorEnabled = snap.floorEnabled;
  physicsSystem.floorY = snap.floorY;
  physicsSystem.setQuality?.(snap.quality);
  syncPhysicsSimControls();
  notifyPhysicsChanged();
}

function pushWorldPhysicsUndo(label, beforeSnap, afterSnap = null) {
  if (!beforeSnap) return;
  const endSnap = afterSnap || captureWorldPhysicsSnapshot();
  if (JSON.stringify(beforeSnap) === JSON.stringify(endSnap)) return;
  history.push({
    type: 'physicsWorld',
    label: label || 'Ajuste de físicas',
    undo: () => restoreWorldPhysicsSnapshot(beforeSnap),
    redo: () => restoreWorldPhysicsSnapshot(endSnap),
  });
}

function estimateBakeBytes(bakeData) {
  if (!bakeData || !Array.isArray(bakeData.frames)) return 1024;
  let total = 2048;
  for (const fr of bakeData.frames) {
    if (!fr) continue;
    total += (fr.positions?.byteLength || 0) + (fr.normals?.byteLength || 0) + (fr.colors?.byteLength || 0) + (fr.indices?.byteLength || 0);
  }
  return total;
}

function applyBakeSnapshot(snap) {
  const scene = viewport.scene;
  if (!scene) return;
  if (snap && Array.isArray(snap.frames) && snap.frames.length > 0) {
    physicsSystem.setBakedFluid(snap, scene);
    physicsSystem.start(scene);
  } else {
    physicsSystem.clearAllBakedFluids(scene);
  }
  syncBakeControls();
  if (sceneStore.selected) syncPhysicsInspectorUI(sceneStore.selected);
  notifyPhysicsChanged();
}

function pushBakeUndo(label, beforeBake, afterBake) {
  history.push({
    type: 'physicsBake',
    label: label || 'Horneado de fluido',
    _estimatedBytes: estimateBakeBytes(beforeBake) + estimateBakeBytes(afterBake),
    undo: () => applyBakeSnapshot(beforeBake),
    redo: () => applyBakeSnapshot(afterBake),
  });
}

export function registerPhysicsHooks({ onProjectDirty } = {}) {
  if (typeof onProjectDirty === 'function') _onProjectDirty = onProjectDirty;
  history.setHooks({
    syncPhysicsInspectorUI: () => syncPhysicsInspectorUI(sceneStore.selected),
  });
}

function notifyPhysicsChanged({ dirty = true } = {}) {
  if (dirty) _onProjectDirty?.();
  markViewportDirty();
}

function getSectionOpen(node, key, defaultOpen) {
  const ui = node?.userData?.physicsUiState;
  if (ui && typeof ui === 'object' && typeof ui[key] === 'boolean') {
    return ui[key];
  }
  return _openSectionsFallback.has(key) ? _openSectionsFallback.get(key) : defaultOpen;
}

function setSectionOpen(node, key, isOpen) {
  const open = Boolean(isOpen);
  _openSectionsFallback.set(key, open);
  if (node) {
    if (!node.userData) node.userData = {};
    if (!node.userData.physicsUiState || typeof node.userData.physicsUiState !== 'object') {
      node.userData.physicsUiState = {};
    }
    node.userData.physicsUiState[key] = open;
    _onProjectDirty?.();
  }
}

function findFluidDomain(scene) {
  let found = null;
  scene?.traverse?.((n) => {
    if (found || n?.userData?.isPhysicsFluidMesh || n?.userData?.isBakedFluidMesh) return;
    const list = n?.userData?.physics;
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (item?.type === 'fluid' && item.enabled !== false && item.role === 'domain') {
        found = n;
        return;
      }
    }
  });
  return found;
}

function createFluidDomainBox(scene, focusNode = null) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let foundFlow = false;

  const includeNode = (n) => {
    if (!n) return;
    n.updateWorldMatrix?.(true, false);
    const m = n.matrixWorld?.elements;
    const bb = n.geometry?.getBoundingBox?.();
    if (m && bb) {
      const xs = [bb.min.x, bb.max.x];
      const ys = [bb.min.y, bb.max.y];
      const zs = [bb.min.z, bb.max.z];
      for (let ix = 0; ix < 2; ix++) {
        for (let iy = 0; iy < 2; iy++) {
          for (let iz = 0; iz < 2; iz++) {
            const x = xs[ix], y = ys[iy], z = zs[iz];
            const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
            const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
            const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
            if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
            if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
            if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
          }
        }
      }
      foundFlow = true;
    } else if (n.position) {
      minX = Math.min(minX, n.position.x - 1);
      maxX = Math.max(maxX, n.position.x + 1);
      minY = Math.min(minY, n.position.y - 1);
      maxY = Math.max(maxY, n.position.y + 1);
      minZ = Math.min(minZ, n.position.z - 1);
      maxZ = Math.max(maxZ, n.position.z + 1);
      foundFlow = true;
    }
  };

  scene?.traverse?.((n) => {
    if (n?.userData?.isPhysicsFluidMesh || n?.userData?.isBakedFluidMesh) return;
    const list = n?.userData?.physics;
    if (!Array.isArray(list)) return;
    if (list.some((item) => item?.type === 'fluid' && item.enabled !== false && (item.role || 'flow') === 'flow')) {
      includeNode(n);
    }
  });
  if (!foundFlow && focusNode) includeNode(focusNode);

  let cx = 0, cy = 2.5, cz = 0, w = 6, h = 6, d = 6;
  if (foundFlow && Number.isFinite(minX)) {
    const floorY = physicsSystem.floorEnabled ? physicsSystem.floorY : Math.min(0, minY - 2);
    const padX = Math.max(2.0, (maxX - minX) * 0.7);
    const padZ = Math.max(2.0, (maxZ - minZ) * 0.7);
    const bMinX = minX - padX;
    const bMaxX = maxX + padX;
    const bMinY = Math.min(floorY, minY - 2.0);
    const bMaxY = maxY + 1.5;
    const bMinZ = minZ - padZ;
    const bMaxZ = maxZ + padZ;
    cx = (bMinX + bMaxX) * 0.5;
    cy = (bMinY + bMaxY) * 0.5;
    cz = (bMinZ + bMaxZ) * 0.5;
    w = Math.max(3, bMaxX - bMinX);
    h = Math.max(3, bMaxY - bMinY);
    d = Math.max(3, bMaxZ - bMinZ);
  }

  const mat = new StandardMaterial({
    color: '#38bdf8',
    roughness: 0.4,
    metalness: 0,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const box = new Mesh(new BoxGeometry(w, h, d), mat);
  box.position.set(cx, cy, cz);
  box.castShadow = false;
  box.receiveShadow = false;
  box.userData.physics = [
    {
      ...PHYSICS_TYPES.fluid.defaults(),
      role: 'domain',
      domainPreview: true,
    },
  ];
  box.userData.domainConfirmed = false;
  registerUserObject(box, 'Límite Fluido (Dominio)', true);
  physicsSystem.syncDomainPreview(box);
  notifyPhysicsChanged();
  return box;
}

export const PHYSICS_TYPES = {
  rigidbody: {
    label: 'Cuerpo rígido',
    badge: 'RÍGIDO',
    desc: 'Objeto sólido afectado por gravedad, masa, fricción, rebote y colisiones.',
    defaults: () => ({
      type: 'rigidbody',
      enabled: true,
      mode: 'dynamic',
      mass: 1,
      gravityScale: 1,
      startDeactivated: false,
      shape: 'auto',
      collisionMargin: 0,
      friction: 0.5,
      restitution: 0.25,
      linearDamping: 0.12,
      angularDamping: 0.12,
      freezeX: false,
      freezeY: false,
      freezeZ: false,
      useInitialVelocity: false,
      initVx: 0,
      initVy: 0,
      initVz: 0,
    }),
  },
  collision: {
    label: 'Colisionador',
    badge: 'COLISIÓN',
    desc: 'Superficie u obstáculo donde chocan rígidos, tela, blandos y partículas.',
    defaults: () => ({
      type: 'collision',
      enabled: true,
      permeability: 0,
      stickiness: 0,
      killParticles: false,
      damping: 0.35,
      friction: 0.5,
      thickness: 0.02,
      particleDamping: 0.35,
      particleRandom: 0,
    }),
  },
  fluid: {
    label: 'Fluidos',
    badge: 'FLUIDO',
    desc: 'Simula líquido, humo o fuego estilo Mantaflow con subpasos, bordes, FLIP/APIC, espuma y pesos de campo.',
    defaults: () => ({
      type: 'fluid',
      enabled: true,
      role: 'flow', // 'domain' | 'flow' | 'effector'
      // Dominio
      domainType: 'liquid', // 'liquid' | 'gas'
      resolution: 38,
      timeScale: 1.0,
      substeps: 2,
      borderLeft: true,
      borderRight: true,
      borderFront: true,
      borderBack: true,
      borderTop: true,
      borderBottom: true,
      liquidMethod: 'flip', // 'flip' | 'apic'
      flipRatio: 0.94,
      diffusionPreset: 'water', // 'custom' | 'water' | 'oil' | 'honey'
      surfaceTension: 0.15,
      viscosity: 0.05,
      diffusion: 0.05,
      particleRadius: 1.0,
      foam: 0.65,
      foamEnabled: true,
      sprayEnabled: true,
      bubblesEnabled: false,
      meshEnabled: true,
      meshSmooth: 2,
      autoWaterMaterial: true,
      adaptiveDomain: false,
      adaptiveMargin: 4,
      buoyancy: 0.65,
      vorticity: 0.35,
      dissolveEnabled: true,
      dissolveSpeed: 1.0,
      flameRate: 1.0,
      flameHeight: 1.0,
      noiseEnabled: false,
      noiseStrength: 1.0,
      noiseScale: 2.0,
      useGuides: true,
      guideWeight: 1.0,
      cacheType: 'modular', // 'replay' | 'modular' | 'all'
      cacheStart: 1,
      cacheEnd: 96,
      domainPreview: true,
      fieldAll: 1.0,
      gravityScale: 1.0,
      windWeight: 1.0,
      turbulenceWeight: 1.0,
      vortexWeight: 1.0,
      dragWeight: 1.0,
      harmonicWeight: 1.0,
      // Flujo
      useFlow: true,
      flowType: 'liquid', // 'smoke' | 'fire' | 'fire_smoke' | 'liquid'
      flowBehavior: 'inflow', // 'geometry' | 'inflow' | 'outflow'
      flowSubframes: 0,
      temperature: 1.0,
      density: 1.0,
      fuel: 1.0,
      useInitialVelocity: false,
      initVx: 0,
      initVy: 0,
      initVz: 0,
      flowSpeed: 2.5,
      dropSize: 1.0,
      scrollOnly: false,
      // Efector
      useEffector: true,
      effectorType: 'collision', // 'collision' | 'guide'
      effectorSubframes: 0,
      thickness: 0.05,
      friction: 0.2,
      bounce: 0.25,
      stickiness: 0,
      guideStrength: 6,
      guideVelocity: 1.0,
    }),
  },
  cloth: {
    label: 'Tela',
    badge: 'TELA',
    desc: 'Superficie flexible con subpasos, rigidez, amortiguación, autocolisión y pesos de campo estilo Blender.',
    defaults: () => ({
      type: 'cloth',
      enabled: true,
      qualitySteps: 5,
      mass: 0.3,
      gravityScale: 1.0,
      stiffness: 0.6,
      compressionStiffness: 0.5,
      shearStiffness: 0.45,
      bending: 0.25,
      tensionDamping: 0.25,
      compressionDamping: 0.25,
      shearDamping: 0.2,
      bendingDamping: 0.15,
      airDamping: 0.2,
      fieldAll: 1.0,
      windFactor: 1.0,
      turbulenceWeight: 1.0,
      vortexWeight: 1.0,
      dragWeight: 1.0,
      harmonicWeight: 1.0,
      pinMode: 'top',
      shrink: 0,
      collisionsEnabled: true,
      collisionDistance: 0.04,
      friction: 0.35,
      selfCollisionsEnabled: false,
      selfCollisionDistance: 0.05,
      selfFriction: 0.3,
    }),
  },
  softbody: {
    label: 'Cuerpo blando',
    badge: 'BLANDO',
    desc: 'Malla elástica tipo gelatina o globo con subpasos, amortiguación interna y pesos de campo.',
    defaults: () => ({
      type: 'softbody',
      enabled: true,
      qualitySteps: 4,
      useGoal: true,
      goal: 0.7,
      goalDamping: 0.35,
      stiffness: 0.5,
      bending: 0.2,
      damping: 0.3,
      airDamping: 0.15,
      pressure: 0,
      gravityScale: 1,
      fieldAll: 1.0,
      windFactor: 1.0,
      turbulenceWeight: 1.0,
      vortexWeight: 1.0,
      dragWeight: 1.0,
      harmonicWeight: 1.0,
      collisionsEnabled: true,
      collisionDistance: 0.03,
      selfCollisionsEnabled: false,
      selfCollisionDistance: 0.05,
      bounce: 0.4,
    }),
  },
  force: {
    label: 'Campo de fuerza',
    badge: 'FUERZA',
    desc: 'Aplica viento, gravedad, vórtice, turbulencia, freno o atracción armónica.',
    defaults: () => ({
      type: 'force',
      enabled: true,
      kind: 'wind',
      strength: 5,
      noise: 0,
      turbulenceFreq: 1.0,
      useMaxDistance: true,
      radius: 4,
      minDistance: 0,
      falloff: 'linear',
      affectRigid: true,
      affectFluid: true,
      affectCloth: true,
      affectSoft: true,
      affectParticles: true,
    }),
  },
};

export function getNodePhysics(node) {
  if (!node?.userData) return [];
  const list = node.userData.physics;
  return Array.isArray(list) ? list : [];
}

function ensureNodePhysics(node) {
  if (!node) return [];
  if (!node.userData) node.userData = {};
  if (!Array.isArray(node.userData.physics)) {
    node.userData.physics = [];
  }
  return node.userData.physics;
}

export function addNodePhysics(node, type) {
  const def = PHYSICS_TYPES[type];
  if (!node || !def) return null;
  const beforeSnap = captureNodePhysicsSnapshot(node);
  const list = ensureNodePhysics(node);
  const existing = list.find((item) => item?.type === type);
  if (existing) {
    existing.enabled = true;
    pushNodePhysicsUndo(node, def.label, beforeSnap);
    notifyPhysicsChanged();
    return existing;
  }
  const entry = def.defaults();
  list.push(entry);
  pushNodePhysicsUndo(node, def.label, beforeSnap);
  notifyPhysicsChanged();
  return entry;
}

export function removeNodePhysics(node, type) {
  if (!node?.userData || !Array.isArray(node.userData.physics)) return false;
  const beforeSnap = captureNodePhysicsSnapshot(node);
  const next = node.userData.physics.filter((item) => item?.type !== type);
  const removed = next.length !== node.userData.physics.length;
  if (next.length === 0) {
    delete node.userData.physics;
  } else {
    node.userData.physics = next;
  }
  if (removed) {
    pushNodePhysicsUndo(node, PHYSICS_TYPES[type]?.label || 'Físicas', beforeSnap);
    notifyPhysicsChanged();
  }
  return removed;
}

function createSelectRow(labelText, options, value, onChange) {
  const targetNode = _activeEditNode;
  const row = document.createElement('div');
  row.className = 'field-row';
  const label = document.createElement('span');
  label.className = 'field-label';
  label.textContent = labelText;
  const sel = document.createElement('select');
  sel.className = 'select-control constraint-select';
  for (const [val, txt] of options) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = txt;
    sel.append(opt);
  }
  sel.value = String(value);
  sel.addEventListener('change', () => {
    const beforeSnap = captureNodePhysicsSnapshot(targetNode);
    onChange(sel.value);
    pushNodePhysicsUndo(targetNode, labelText, beforeSnap);
    notifyPhysicsChanged();
  });
  row.append(label, sel);
  return row;
}

function createRangeRow(labelText, { min, max, step, value, format }, onInput) {
  const targetNode = _activeEditNode;
  const row = document.createElement('div');
  row.className = 'field-row';
  const label = document.createElement('span');
  label.className = 'field-label';
  label.textContent = labelText;

  const wrap = document.createElement('div');
  wrap.className = 'range-with-val';
  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'range-control';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);

  const valEl = document.createElement('span');
  valEl.className = 'value-chip';
  const fmt = format || ((v) => Number(v).toFixed(2).replace(/\.00$/, ''));
  valEl.textContent = fmt(value);

  let dragBeforeSnap = null;
  const beginDrag = () => {
    if (!dragBeforeSnap) dragBeforeSnap = captureNodePhysicsSnapshot(targetNode);
  };
  const commitDrag = () => {
    if (!dragBeforeSnap) return;
    pushNodePhysicsUndo(targetNode, labelText, dragBeforeSnap);
    dragBeforeSnap = null;
  };

  input.addEventListener('pointerdown', beginDrag);
  input.addEventListener('focus', beginDrag);
  input.addEventListener('input', () => {
    beginDrag();
    const n = Number(input.value);
    valEl.textContent = fmt(n);
    syncRangeVisual(input);
    onInput(n);
    notifyPhysicsChanged();
  });
  input.addEventListener('change', commitDrag);
  input.addEventListener('blur', commitDrag);

  wrap.append(input, valEl);
  row.append(label, wrap);
  return row;
}

function createCheckRow(labelText, checked, onChange) {
  const targetNode = _activeEditNode;
  const label = document.createElement('label');
  label.className = 'check-row physics-check-row';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = Boolean(checked);
  input.addEventListener('change', () => {
    const beforeSnap = captureNodePhysicsSnapshot(targetNode);
    onChange(input.checked);
    pushNodePhysicsUndo(targetNode, labelText, beforeSnap);
    notifyPhysicsChanged();
  });
  label.append(input, document.createTextNode(labelText));
  return label;
}

function createNumberField(labelText, value, { min, max, step = 0.5 }, onInput) {
  const targetNode = _activeEditNode;
  const label = document.createElement('label');
  label.className = 'physics-num-field';
  const span = document.createElement('span');
  span.textContent = labelText;
  const input = document.createElement('input');
  input.type = 'number';
  input.className = 'constraint-lim-num';
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  let editBeforeSnap = null;
  const beginEdit = () => {
    if (!editBeforeSnap) editBeforeSnap = captureNodePhysicsSnapshot(targetNode);
  };
  const commitEdit = () => {
    if (!editBeforeSnap) return;
    pushNodePhysicsUndo(targetNode, labelText, editBeforeSnap);
    editBeforeSnap = null;
  };
  input.addEventListener('focus', beginEdit);
  input.addEventListener('input', () => {
    beginEdit();
    const n = Number(input.value);
    if (Number.isFinite(n)) {
      onInput(n);
      notifyPhysicsChanged();
    }
  });
  input.addEventListener('change', commitEdit);
  input.addEventListener('blur', commitEdit);
  label.append(span, input);
  return label;
}

function createSubSection(node, key, title, children, defaultOpen = true) {
  const details = document.createElement('details');
  details.className = 'physics-subsection';
  details.open = Boolean(getSectionOpen(node, key, defaultOpen));

  const summary = document.createElement('summary');
  summary.className = 'physics-subsection-summary';
  summary.textContent = title;

  const content = document.createElement('div');
  content.className = 'physics-subsection-body';
  for (const ch of children) {
    if (ch) content.append(ch);
  }

  details.addEventListener('toggle', () => {
    setSectionOpen(node, key, details.open);
  });

  details.append(summary, content);
  return details;
}

function confirmDomainBox(dom) {
  if (!dom) return;
  const beforeSnap = captureNodePhysicsSnapshot(dom);
  dom.userData.domainConfirmed = true;
  pushNodePhysicsUndo(dom, 'Confirmar límite', beforeSnap);
  physicsSystem.syncDomainPreview(dom);
  notifyPhysicsChanged();
  const nextSel = (_lastFlowBeforeDomainEdit && _lastFlowBeforeDomainEdit !== dom && _lastFlowBeforeDomainEdit.parent)
    ? _lastFlowBeforeDomainEdit
    : null;
  if (nextSel) {
    selectObject(nextSel);
    syncPhysicsInspectorUI(nextSel);
  } else {
    syncPhysicsInspectorUI(sceneStore.selected);
  }
  setStatus('Límite del fluido confirmado. Ya puedes hornear la simulación.');
}

function editDomainBox(dom) {
  if (!dom) return;
  if (sceneStore.selected && sceneStore.selected !== dom) {
    _lastFlowBeforeDomainEdit = sceneStore.selected;
  }
  const beforeSnap = captureNodePhysicsSnapshot(dom);
  dom.userData.domainConfirmed = false;
  pushNodePhysicsUndo(dom, 'Editar límite', beforeSnap);
  physicsSystem.syncDomainPreview(dom);
  notifyPhysicsChanged();
  selectObject(dom);
  setGizmoMode('scale');
  setStatus('Editando caja límite: ajusta su tamaño o posición y pulsa Confirmar límite.');
  syncPhysicsInspectorUI(dom);
}

async function runFluidBake({ domainNode = null, preset = null, durationSec = null, startFrame = null, endFrame = null } = {}) {
  if (_bakeAbort) {
    if (performance.now() - _bakeStartedAt < 350) return;
    _bakeAbort.abort();
    return;
  }
  const activeDomain = domainNode || findFluidDomain(viewport.scene);
  const dCfg = activeDomain
    ? getNodePhysics(activeDomain).find((e) => e?.type === 'fluid' && e.enabled !== false && e.role === 'domain')
    : null;
  const ctrl = new AbortController();
  _bakeAbort = ctrl;
  _bakeStartedAt = performance.now();
  _bakeLastError = '';
  _bakeState = { ratio: 0, text: 'Preparando…', active: true };
  syncBakeControls();
  if (sceneStore.selected && getNodePhysics(sceneStore.selected).some((e) => e?.type === 'fluid' && e.role === 'domain')) {
    syncPhysicsInspectorUI(sceneStore.selected);
  }

  const updateProgressUI = (ratio, text) => {
    const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    _bakeState = { ratio, text, active: true };
    const barGlobal = document.getElementById('physics-bake-bar');
    const statusGlobal = document.getElementById('physics-bake-status');
    const barDom = document.getElementById('physics-domain-bake-bar');
    const statusDom = document.getElementById('physics-domain-bake-status');
    const progWrapDom = barDom?.parentElement;
    const progWrapGlobal = barGlobal?.parentElement;
    if (progWrapGlobal) progWrapGlobal.hidden = false;
    if (progWrapDom) progWrapDom.hidden = false;
    if (barGlobal) barGlobal.style.width = `${pct}%`;
    if (statusGlobal) statusGlobal.textContent = text;
    if (barDom) barDom.style.width = `${pct}%`;
    if (statusDom) statusDom.textContent = text;
  };

  try {
    let hasInflow = false;
    let hasGeometry = false;
    viewport.scene?.traverse?.((n) => {
      if (n?.userData?.isPhysicsFluidMesh || n?.userData?.isBakedFluidMesh) return;
      const list = n?.userData?.physics;
      if (!Array.isArray(list)) return;
      for (const item of list) {
        if (item?.type === 'fluid' && item.enabled !== false && (item.role || 'flow') === 'flow') {
          if (item.flowBehavior === 'geometry') hasGeometry = true;
          else if (item.flowBehavior !== 'outflow' && !item.scrollOnly) hasInflow = true;
        }
      }
    });
    const geometryOnly = hasGeometry && !hasInflow;
    const isGas = dCfg?.domainType === 'gas';
    const useAutoWater = !isGas && dCfg?.autoWaterMaterial !== false;

    const opts = {
      fps: 24,
      domainType: dCfg?.domainType || 'liquid',
      preseed: !geometryOnly && !isGas,
      prewarmFrames: geometryOnly ? 0 : (isGas ? 8 : 42),
      inheritMaterial: !isGas && !useAutoWater,
      timeScale: dCfg?.timeScale,
      substeps: dCfg?.substeps,
      diffusion: dCfg?.diffusion,
      viscosity: dCfg?.viscosity,
      buoyancy: dCfg?.buoyancy,
      vorticity: dCfg?.vorticity,
      liquidMethod: dCfg?.liquidMethod,
      flipRatio: dCfg?.flipRatio,
      surfaceTension: dCfg?.surfaceTension,
      particleRadius: dCfg?.particleRadius,
      persistLiquid: dCfg?.persistLiquid,
      meshEnabled: dCfg?.meshEnabled,
      meshSmooth: dCfg?.meshSmooth,
      foam: dCfg?.foam,
      foamEnabled: dCfg?.foamEnabled,
      sprayEnabled: dCfg?.sprayEnabled,
      bubblesEnabled: dCfg?.bubblesEnabled,
      dissolveEnabled: dCfg?.dissolveEnabled,
      dissolveSpeed: dCfg?.dissolveSpeed,
      flameRate: dCfg?.flameRate,
      flameHeight: dCfg?.flameHeight,
      noiseEnabled: dCfg?.noiseEnabled,
      noiseStrength: dCfg?.noiseStrength,
      noiseScale: dCfg?.noiseScale,
      adaptiveDomain: dCfg?.adaptiveDomain,
      adaptiveMargin: dCfg?.adaptiveMargin,
      useGuides: dCfg?.useGuides,
      guideWeight: dCfg?.guideWeight,
      borders: dCfg ? {
        left: dCfg.borderLeft !== false,
        right: dCfg.borderRight !== false,
        front: dCfg.borderFront !== false,
        back: dCfg.borderBack !== false,
        top: dCfg.borderTop !== false,
        bottom: dCfg.borderBottom !== false,
      } : undefined,
      fieldWeights: dCfg ? {
        all: dCfg.fieldAll ?? 1.0,
        gravity: dCfg.gravityScale ?? 1.0,
        wind: dCfg.windWeight ?? 1.0,
        turbulence: dCfg.turbulenceWeight ?? 1.0,
        vortex: dCfg.vortexWeight ?? 1.0,
        drag: dCfg.dragWeight ?? 1.0,
        harmonic: dCfg.harmonicWeight ?? 1.0,
      } : undefined,
      onlyDomain: activeDomain || null,
      includeHiddenNodes: physicsSystem.getBakedHiddenNodes(),
      gravity: physicsSystem.gravity,
      floorEnabled: physicsSystem.floorEnabled,
      floorY: physicsSystem.floorY,
      signal: ctrl.signal,
      onProgress: ({ ratio, frame, totalFrames, phase }) => {
        const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
        const text = phase === 'init'
          ? 'Cargando motor…'
          : phase === 'prewarm'
            ? `Estabilizando… ${pct}%`
            : `Horneando ${frame}/${totalFrames} (${pct}%)`;
        updateProgressUI(ratio, text);
      },
    };

    if (preset) opts.preset = preset;
    if (Number.isFinite(Number(startFrame)) && Number.isFinite(Number(endFrame))) {
      opts.startFrame = Math.max(1, Math.round(Number(startFrame)));
      opts.endFrame = Math.max(opts.startFrame, Math.round(Number(endFrame)));
    } else if (Number.isFinite(Number(dCfg?.cacheStart)) && Number.isFinite(Number(dCfg?.cacheEnd))) {
      opts.startFrame = Math.max(1, Math.round(Number(dCfg.cacheStart)));
      opts.endFrame = Math.max(opts.startFrame, Math.round(Number(dCfg.cacheEnd)));
    } else if (Number.isFinite(Number(durationSec)) && Number(durationSec) > 0) {
      opts.durationSec = Math.max(0.5, Number(durationSec));
    } else {
      opts.durationSec = 4;
    }

    await new Promise((resolve) => setTimeout(resolve, 0));
    const bakeData = await bakeFluidSimulation(viewport.scene, opts);
    if (ctrl.signal.aborted) {
      throw new Error('Horneado cancelado.');
    }
    const beforeBake = physicsSystem.getBakedFluidData?.() || null;
    physicsSystem.setBakedFluid(bakeData, viewport.scene);
    physicsSystem.start(viewport.scene);
    const afterBake = physicsSystem.getBakedFluidData?.() || null;
    pushBakeUndo('Horneado de fluido', beforeBake, afterBake);
    notifyPhysicsChanged();
    const trisK = (bakeData.avgTriangles / 1000).toFixed(1);
    const hiddenNote = bakeData.meshEnabled === false ? ' (casilla Malla desactivada)' : '';
    const engineLabel = bakeData.backend === 'wasm' ? 'WASM' : 'JS';
    setStatus(`Simulación horneada (${engineLabel}): ${bakeData.frameCount} cuadros (~${trisK}k tris)${hiddenNote}.`, false, { force: true });
    markViewportDirty();
  } catch (err) {
    if (ctrl.signal.aborted) {
      _bakeLastError = '';
      setStatus('Horneado cancelado.', false, { force: true });
    } else {
      const msg = err?.message || 'Error al hornear fluido.';
      console.error('[FluidBake] Error:', err);
      _bakeLastError = msg;
      setStatus(msg, true, { force: true });
    }
  } finally {
    if (_bakeAbort === ctrl) {
      _bakeAbort = null;
      _bakeState = { ratio: 0, text: _bakeLastError || 'Sin hornear', active: false };
      syncBakeControls();
      if (sceneStore.selected && getNodePhysics(sceneStore.selected).some((e) => e?.type === 'fluid' && e.role === 'domain')) {
        syncPhysicsInspectorUI(sceneStore.selected);
      }
      markViewportDirty();
    }
  }
}

function buildFluidFields(body, entry, node) {
  const role = entry.role || 'flow';
  body.append(
    createSelectRow(
      'Tipo',
      [
        ['domain', 'Dominio'],
        ['flow', 'Flujo'],
        ['effector', 'Efector'],
      ],
      role,
      (v) => {
        entry.role = v;
        if (v === 'domain') {
          if (entry.domainType !== 'gas' && entry.domainType !== 'liquid') entry.domainType = 'liquid';
          if (entry.domainPreview === undefined) entry.domainPreview = true;
          if (!Number.isFinite(Number(entry.resolution))) entry.resolution = 38;
          if (!Number.isFinite(Number(entry.timeScale))) entry.timeScale = 1.0;
          if (!Number.isFinite(Number(entry.diffusion))) entry.diffusion = 0.05;
          if (entry.meshEnabled === undefined) entry.meshEnabled = true;
          if (!Number.isFinite(Number(entry.cacheStart))) entry.cacheStart = 1;
          if (!Number.isFinite(Number(entry.cacheEnd))) entry.cacheEnd = 96;
          if (node) {
            if (!node.userData) node.userData = {};
            if (node.userData.domainConfirmed === undefined) node.userData.domainConfirmed = false;
          }
        } else if (v === 'flow') {
          if (!entry.flowType) entry.flowType = 'liquid';
          if (!entry.flowBehavior) entry.flowBehavior = 'inflow';
        } else if (v === 'effector') {
          if (!entry.effectorType) entry.effectorType = 'collision';
          if (!Number.isFinite(Number(entry.thickness))) entry.thickness = 0.05;
        }
        if (node) physicsSystem.syncDomainPreview(node);
        syncPhysicsInspectorUI(node);
      }
    )
  );

  if (role === 'domain') {
    const domainType = entry.domainType || 'liquid';
    const isConfirmed = Boolean(node?.userData?.domainConfirmed);
    const boxStatusRow = document.createElement('div');
    boxStatusRow.className = 'physics-inline-status';
    const boxLabel = document.createElement('span');
    boxLabel.textContent = isConfirmed ? 'Caja límite: Confirmada' : 'Caja límite: Editando';
    const boxBtn = document.createElement('button');
    boxBtn.type = 'button';
    boxBtn.className = `action-btn${isConfirmed ? '' : ' physics-btn-confirm'}`;
    boxBtn.textContent = isConfirmed ? 'Editar caja' : 'Confirmar límite';
    boxBtn.addEventListener('click', () => {
      if (isConfirmed) editDomainBox(node);
      else confirmDomainBox(node);
    });
    boxStatusRow.append(boxLabel, boxBtn);

    const settingsRows = [
      createSelectRow(
        'Tipo de dominio',
        [
          ['liquid', 'Líquido'],
          ['gas', 'Gas'],
        ],
        domainType,
        (v) => {
          entry.domainType = v;
          syncPhysicsInspectorUI(node);
        }
      ),
      createRangeRow(
        'Resolución (divisiones)',
        { min: 16, max: 72, step: 2, value: entry.resolution ?? 38, format: (v) => String(Math.round(v)) },
        (v) => { entry.resolution = Math.round(v); }
      ),
      createRangeRow(
        'Escala de tiempo',
        { min: 0.1, max: 3.0, step: 0.1, value: entry.timeScale ?? 1.0, format: (v) => `${v.toFixed(1)}×` },
        (v) => { entry.timeScale = v; }
      ),
      createRangeRow(
        'Subpasos (CFL / calidad)',
        { min: 1, max: 6, step: 1, value: entry.substeps ?? 2, format: (v) => String(Math.round(v)) },
        (v) => { entry.substeps = Math.round(v); }
      ),
      createCheckRow('Solo aristas (caja transparente)', entry.domainPreview !== false, (checked) => {
        entry.domainPreview = checked;
        if (node) physicsSystem.syncDomainPreview(node);
      }),
      boxStatusRow,
    ];
    body.append(createSubSection(node, 'fl:domain:settings', 'Ajustes', settingsRows, true));

    const borderGrid = document.createElement('div');
    borderGrid.className = 'physics-pair-grid';
    borderGrid.append(
      createCheckRow('Izquierda (−X)', entry.borderLeft !== false, (c) => { entry.borderLeft = c; }),
      createCheckRow('Derecha (+X)', entry.borderRight !== false, (c) => { entry.borderRight = c; }),
      createCheckRow('Frente (+Z)', entry.borderFront !== false, (c) => { entry.borderFront = c; }),
      createCheckRow('Atrás (−Z)', entry.borderBack !== false, (c) => { entry.borderBack = c; }),
      createCheckRow('Arriba (+Y)', entry.borderTop !== false, (c) => { entry.borderTop = c; }),
      createCheckRow('Abajo (−Y)', entry.borderBottom !== false, (c) => { entry.borderBottom = c; })
    );
    const borderNote = document.createElement('p');
    borderNote.className = 'physics-note';
    borderNote.textContent = 'Desactiva un borde para que el fluido salga del dominio por ese lado en vez de rebotar.';
    body.append(createSubSection(node, 'fl:domain:borders', 'Colisiones de borde', [borderGrid, borderNote], false));

    if (domainType === 'gas') {
      const adaptiveOn = Boolean(entry.adaptiveDomain);
      const adaptiveRows = [
        createCheckRow('Activar dominio adaptativo', adaptiveOn, (checked) => {
          entry.adaptiveDomain = checked;
          syncPhysicsInspectorUI(node);
        }),
        ...(adaptiveOn ? [
          createRangeRow('Margen (celdas)', { min: 1, max: 16, step: 1, value: entry.adaptiveMargin ?? 4, format: (v) => String(Math.round(v)) }, (v) => {
            entry.adaptiveMargin = Math.round(v);
          }),
        ] : []),
      ];
      body.append(createSubSection(node, 'fl:domain:adaptive', 'Dominio adaptativo', adaptiveRows, adaptiveOn));

      const gasRows = [
        createRangeRow('Flotabilidad', { min: 0, max: 2, step: 0.05, value: entry.buoyancy ?? 0.65 }, (v) => {
          entry.buoyancy = v;
        }),
        createRangeRow('Vorticidad', { min: 0, max: 1, step: 0.05, value: entry.vorticity ?? 0.35 }, (v) => {
          entry.vorticity = v;
        }),
        createRangeRow('Difusión', { min: 0, max: 1, step: 0.05, value: entry.diffusion ?? 0.2 }, (v) => {
          entry.diffusion = v;
        }),
      ];
      body.append(createSubSection(node, 'fl:domain:gas', 'Gas', gasRows, true));

      const dissolveOn = entry.dissolveEnabled !== false;
      const dissolveRows = [
        createCheckRow('Disolver humo', dissolveOn, (checked) => {
          entry.dissolveEnabled = checked;
          syncPhysicsInspectorUI(node);
        }),
        ...(dissolveOn ? [
          createRangeRow('Velocidad de disolución', { min: 0.2, max: 4, step: 0.1, value: entry.dissolveSpeed ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
            entry.dissolveSpeed = v;
          }),
        ] : []),
      ];
      body.append(createSubSection(node, 'fl:domain:dissolve', 'Disolver', dissolveRows, false));

      const fireRows = [
        createRangeRow('Velocidad de llama', { min: 0.2, max: 3, step: 0.1, value: entry.flameRate ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
          entry.flameRate = v;
        }),
        createRangeRow('Altura de llama', { min: 0.3, max: 2.5, step: 0.1, value: entry.flameHeight ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
          entry.flameHeight = v;
        }),
      ];
      body.append(createSubSection(node, 'fl:domain:fire', 'Fuego', fireRows, false));

      const noiseOn = Boolean(entry.noiseEnabled);
      const noiseRows = [
        createCheckRow('Activar ruido', noiseOn, (checked) => {
          entry.noiseEnabled = checked;
          syncPhysicsInspectorUI(node);
        }),
        ...(noiseOn ? [
          createRangeRow('Fuerza', { min: 0, max: 3, step: 0.05, value: entry.noiseStrength ?? 1.0, format: (v) => v.toFixed(2) }, (v) => {
            entry.noiseStrength = v;
          }),
          createRangeRow('Escala', { min: 0.5, max: 6, step: 0.1, value: entry.noiseScale ?? 2.0, format: (v) => v.toFixed(1) }, (v) => {
            entry.noiseScale = v;
          }),
        ] : []),
      ];
      body.append(createSubSection(node, 'fl:domain:noise', 'Ruido', noiseRows, noiseOn));
    } else {
      const liquidMethod = entry.liquidMethod || 'flip';
      const liqRows = [
        createSelectRow(
          'Método de simulación',
          [
            ['flip', 'FLIP (salpicaduras)'],
            ['apic', 'APIC (estable / suave)'],
          ],
          liquidMethod,
          (v) => {
            entry.liquidMethod = v;
            if (v === 'apic' && (entry.flipRatio ?? 0.94) > 0.85) entry.flipRatio = 0.78;
            syncPhysicsInspectorUI(node);
          }
        ),
        createRangeRow('Relación FLIP', { min: 0.5, max: 1.0, step: 0.02, value: entry.flipRatio ?? (liquidMethod === 'apic' ? 0.78 : 0.94) }, (v) => {
          entry.flipRatio = v;
        }),
        createRangeRow('Radio de partícula', { min: 0.5, max: 2.5, step: 0.05, value: entry.particleRadius ?? 1.0, format: (v) => `${v.toFixed(2)}×` }, (v) => {
          entry.particleRadius = v;
        }),
        createCheckRow('No borrar agua (mantener)', entry.persistLiquid !== false, (checked) => {
          entry.persistLiquid = checked;
        }),
      ];
      body.append(createSubSection(node, 'fl:domain:liquid', 'Líquido', liqRows, true));

      const DIFF_PRESETS = {
        water: { viscosity: 0.03, diffusion: 0.05, surfaceTension: 0.15 },
        oil: { viscosity: 0.25, diffusion: 0.08, surfaceTension: 0.28 },
        honey: { viscosity: 0.82, diffusion: 0.02, surfaceTension: 0.55 },
      };
      const diffRows = [
        createSelectRow(
          'Preajuste',
          [
            ['custom', 'Personalizado'],
            ['water', 'Agua'],
            ['oil', 'Aceite'],
            ['honey', 'Miel'],
          ],
          entry.diffusionPreset || 'custom',
          (v) => {
            entry.diffusionPreset = v;
            const p = DIFF_PRESETS[v];
            if (p) {
              entry.viscosity = p.viscosity;
              entry.diffusion = p.diffusion;
              entry.surfaceTension = p.surfaceTension;
            }
            syncPhysicsInspectorUI(node);
          }
        ),
        createRangeRow('Viscosidad', { min: 0, max: 1, step: 0.01, value: entry.viscosity ?? 0.04 }, (v) => {
          entry.viscosity = v;
          entry.diffusionPreset = 'custom';
        }),
        createRangeRow('Difusión', { min: 0, max: 1, step: 0.05, value: entry.diffusion ?? 0.05 }, (v) => {
          entry.diffusion = v;
          entry.diffusionPreset = 'custom';
        }),
        createRangeRow('Tensión superficial', { min: 0, max: 1, step: 0.05, value: entry.surfaceTension ?? 0.15 }, (v) => {
          entry.surfaceTension = v;
          entry.diffusionPreset = 'custom';
        }),
      ];
      body.append(createSubSection(node, 'fl:domain:diffusion', 'Difusión', diffRows, false));

      const particleRows = [
        createRangeRow('Intensidad espuma / spray', { min: 0, max: 1, step: 0.05, value: entry.foam ?? 0.65 }, (v) => {
          entry.foam = v;
        }),
        createCheckRow('Salpicadura (spray)', entry.sprayEnabled !== false, (c) => { entry.sprayEnabled = c; }),
        createCheckRow('Espuma (impacto / piscina)', entry.foamEnabled !== false, (c) => { entry.foamEnabled = c; }),
        createCheckRow('Burbujas (interior)', Boolean(entry.bubblesEnabled), (c) => { entry.bubblesEnabled = c; }),
      ];
      body.append(createSubSection(node, 'fl:domain:particles', 'Partículas', particleRows, false));

      const meshEnabled = entry.meshEnabled !== false;
      const autoWater = entry.autoWaterMaterial !== false;
      const meshNote = document.createElement('p');
      meshNote.className = 'physics-note';
      meshNote.textContent = meshEnabled
        ? (autoWater
          ? 'Aplica agua azul brillante translúcida con espuma blanca automática en los impactos.'
          : 'Hereda el color y material del objeto Flujo (útil para lava, pintura o slime).')
        : 'Activa Malla para que el líquido sea visible como malla sólida al renderizar.';
      const meshRows = [
        createCheckRow('Malla (sólida visible)', meshEnabled, (checked) => {
          entry.meshEnabled = checked;
          syncPhysicsInspectorUI(node);
        }),
        ...(meshEnabled ? [
          createRangeRow('Suavizado de malla', { min: 0, max: 3, step: 1, value: entry.meshSmooth ?? 2, format: (v) => String(Math.round(v)) }, (v) => {
            entry.meshSmooth = Math.round(v);
          }),
          createCheckRow('Material agua automático', autoWater, (checked) => {
            entry.autoWaterMaterial = checked;
            syncPhysicsInspectorUI(node);
          }),
        ] : []),
        meshNote,
      ];
      body.append(createSubSection(node, 'fl:domain:mesh', 'Malla', meshRows, meshEnabled));
    }

    const useGuides = entry.useGuides !== false;
    const guideRows = [
      createCheckRow('Usar guías', useGuides, (checked) => {
        entry.useGuides = checked;
        syncPhysicsInspectorUI(node);
      }),
      ...(useGuides ? [
        createRangeRow('Factor de velocidad guía', { min: 0, max: 3, step: 0.05, value: entry.guideWeight ?? 1.0, format: (v) => `${v.toFixed(2)}×` }, (v) => {
          entry.guideWeight = v;
        }),
      ] : []),
    ];
    body.append(createSubSection(node, 'fl:domain:guides', 'Guías', guideRows, false));

    const fieldRows = [
      createRangeRow('Todos los campos', { min: 0, max: 3, step: 0.05, value: entry.fieldAll ?? 1.0, format: (v) => `${v.toFixed(2)}×` }, (v) => {
        entry.fieldAll = v;
      }),
      createRangeRow('Gravedad', { min: -2, max: 3, step: 0.05, value: entry.gravityScale ?? 1.0, format: (v) => `${v.toFixed(2)}×` }, (v) => {
        entry.gravityScale = v;
      }),
      createRangeRow('Viento', { min: 0, max: 3, step: 0.05, value: entry.windWeight ?? 1.0, format: (v) => `${v.toFixed(2)}×` }, (v) => {
        entry.windWeight = v;
      }),
      createRangeRow('Turbulencia', { min: 0, max: 3, step: 0.05, value: entry.turbulenceWeight ?? 1.0, format: (v) => `${v.toFixed(2)}×` }, (v) => {
        entry.turbulenceWeight = v;
      }),
      createRangeRow('Vórtice', { min: 0, max: 3, step: 0.05, value: entry.vortexWeight ?? 1.0, format: (v) => `${v.toFixed(2)}×` }, (v) => {
        entry.vortexWeight = v;
      }),
      createRangeRow('Arrastre', { min: 0, max: 3, step: 0.05, value: entry.dragWeight ?? 1.0, format: (v) => `${v.toFixed(2)}×` }, (v) => {
        entry.dragWeight = v;
      }),
      createRangeRow('Armónico', { min: 0, max: 3, step: 0.05, value: entry.harmonicWeight ?? 1.0, format: (v) => `${v.toFixed(2)}×` }, (v) => {
        entry.harmonicWeight = v;
      }),
    ];
    body.append(createSubSection(node, 'fl:domain:fields', 'Pesos de campo', fieldRows, false));

    // Caché subsection
    const summary = physicsSystem.getBakedFluidSummary();
    const isBaking = Boolean(_bakeAbort);
    const startF = Math.max(1, Math.round(Number(entry.cacheStart ?? 1)));
    const endF = Math.max(startF, Math.round(Number(entry.cacheEnd ?? 96)));
    const totalF = endF - startF + 1;

    const cacheTypeNote = document.createElement('p');
    cacheTypeNote.className = 'physics-note';
    const updateCacheNote = (mode) => {
      if (mode === 'replay') cacheTypeNote.textContent = 'Replay simula en vivo al dar Play; pulsa Hornear para generar malla sólida.';
      else if (mode === 'all') cacheTypeNote.textContent = 'Hornea simulación y malla en un solo paso para todo el rango.';
      else cacheTypeNote.textContent = 'Guarda la caché horneada del rango indicado (Inicio – Fin).';
    };
    updateCacheNote(entry.cacheType || 'modular');

    const cacheTypeRow = createSelectRow(
      'Tipo de caché',
      [
        ['replay', 'Replay (tiempo real)'],
        ['modular', 'Modular (horneado)'],
        ['all', 'Todo (bake completo)'],
      ],
      entry.cacheType || 'modular',
      (v) => {
        entry.cacheType = v;
        updateCacheNote(v);
      }
    );

    const frameHint = document.createElement('span');
    frameHint.className = 'meta-text';
    frameHint.textContent = `${totalF} cuadros · ${(totalF / 24).toFixed(1)} s (24 fps)`;

    const rangeGrid = document.createElement('div');
    rangeGrid.className = 'physics-pair-grid';
    rangeGrid.append(
      createNumberField('Inicio', startF, { min: 1, max: 2000, step: 1 }, (v) => {
        entry.cacheStart = Math.max(1, Math.round(v));
        if ((entry.cacheEnd ?? 96) < entry.cacheStart) entry.cacheEnd = entry.cacheStart;
        const cnt = Math.max(1, Math.round(entry.cacheEnd) - Math.round(entry.cacheStart) + 1);
        frameHint.textContent = `${cnt} cuadros · ${(cnt / 24).toFixed(1)} s (24 fps)`;
      }),
      createNumberField('Fin', endF, { min: 1, max: 2000, step: 1 }, (v) => {
        entry.cacheEnd = Math.max(Math.max(1, Math.round(entry.cacheStart ?? 1)), Math.round(v));
        const cnt = Math.max(1, Math.round(entry.cacheEnd) - Math.round(entry.cacheStart ?? 1) + 1);
        frameHint.textContent = `${cnt} cuadros · ${(cnt / 24).toFixed(1)} s (24 fps)`;
      })
    );

    const statusLine = document.createElement('div');
    statusLine.className = 'physics-inline-status';
    const statusLabel = document.createElement('span');
    statusLabel.textContent = 'Estado';
    const statusVal = document.createElement('span');
    statusVal.id = 'physics-domain-bake-status';
    statusVal.className = 'meta-text';
    if (isBaking) {
      statusVal.textContent = _bakeState.text;
    } else if (_bakeLastError) {
      statusVal.textContent = `Error: ${_bakeLastError}`;
    } else if (summary) {
      const backendTag = summary.backend === 'wasm' ? ' · WASM' : summary.backend === 'js' ? ' · JS' : '';
      statusVal.textContent = `${summary.frameCount}f · ${(summary.avgTriangles / 1000).toFixed(1)}k tris${backendTag}`;
    } else {
      statusVal.textContent = 'Sin hornear';
    }
    statusLine.append(statusLabel, statusVal);

    const progWrap = document.createElement('div');
    progWrap.className = 'physics-bake-progress';
    progWrap.hidden = !isBaking;
    const progBar = document.createElement('div');
    progBar.id = 'physics-domain-bake-bar';
    progBar.className = 'physics-bake-bar';
    progBar.style.width = `${Math.round((_bakeState.ratio || 0) * 100)}%`;
    progWrap.append(progBar);

    const btnBar = document.createElement('div');
    btnBar.className = 'physics-sim-bar';
    const bakeBtn = document.createElement('button');
    bakeBtn.type = 'button';
    bakeBtn.className = 'action-btn is-accent';
    bakeBtn.textContent = isBaking ? 'Cancelar' : (summary ? 'Rehornear' : 'Hornear');
    bakeBtn.addEventListener('click', () => {
      runFluidBake({
        domainNode: node,
        startFrame: entry.cacheStart ?? 1,
        endFrame: entry.cacheEnd ?? 96,
      });
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'action-btn';
    clearBtn.textContent = 'Borrar caché';
    clearBtn.disabled = isBaking || !summary;
    clearBtn.addEventListener('click', () => {
      _bakeLastError = '';
      const beforeBake = physicsSystem.getBakedFluidData?.() || null;
      physicsSystem.clearAllBakedFluids(viewport.scene);
      if (beforeBake) {
        pushBakeUndo('Borrar caché de fluido', beforeBake, null);
      }
      notifyPhysicsChanged();
      setStatus('Caché de fluido borrada.', false, { force: true });
      syncPhysicsInspectorUI(node);
    });
    btnBar.append(bakeBtn, clearBtn);

    body.append(
      createSubSection(
        node,
        'fl:domain:cache',
        'Caché',
        [cacheTypeRow, cacheTypeNote, rangeGrid, frameHint, statusLine, progWrap, btnBar],
        true
      )
    );
    return;
  }

  if (role === 'effector') {
    const effType = entry.effectorType || 'collision';
    const effRows = [
      createSelectRow(
        'Tipo de efector',
        [
          ['collision', 'Colisión (chocar)'],
          ['guide', 'Guía (dirigir fluido)'],
        ],
        effType,
        (v) => {
          entry.effectorType = v;
          syncPhysicsInspectorUI(node);
        }
      ),
      createCheckRow('Usar efector', entry.useEffector !== false, (c) => { entry.useEffector = c; }),
      createRangeRow(
        'Subpasos de muestreo',
        { min: 0, max: 4, step: 1, value: entry.effectorSubframes ?? 0, format: (v) => String(Math.round(v)) },
        (v) => { entry.effectorSubframes = Math.round(v); }
      ),
      createRangeRow(
        'Grosor de superficie',
        { min: 0, max: 1, step: 0.01, value: entry.thickness ?? 0.05 },
        (v) => { entry.thickness = v; }
      ),
    ];
    if (effType === 'guide') {
      effRows.push(
        createRangeRow(
          'Fuerza guía',
          { min: 0.5, max: 20, step: 0.5, value: entry.guideStrength ?? 6, format: (v) => v.toFixed(1) },
          (v) => { entry.guideStrength = v; }
        ),
        createRangeRow(
          'Factor de velocidad',
          { min: 0, max: 3, step: 0.05, value: entry.guideVelocity ?? 1.0, format: (v) => `${v.toFixed(2)}×` },
          (v) => { entry.guideVelocity = v; }
        )
      );
      const guideNote = document.createElement('p');
      guideNote.className = 'physics-note';
      guideNote.textContent = 'Rota este objeto para indicar hacia dónde guiar el líquido o el humo.';
      effRows.push(guideNote);
    } else {
      effRows.push(
        createRangeRow('Fricción', { min: 0, max: 1, step: 0.02, value: entry.friction ?? 0.2 }, (v) => {
          entry.friction = v;
        }),
        createRangeRow('Rebote', { min: 0, max: 1, step: 0.02, value: entry.bounce ?? 0.25 }, (v) => {
          entry.bounce = v;
        }),
        createRangeRow('Adherencia', { min: 0, max: 1, step: 0.02, value: entry.stickiness ?? 0 }, (v) => {
          entry.stickiness = v;
        })
      );
      const colNote = document.createElement('p');
      colNote.className = 'physics-note';
      colNote.textContent = 'Sube el grosor de superficie para evitar que el fluido traspase paredes delgadas.';
      effRows.push(colNote);
    }
    body.append(createSubSection(node, 'fl:effector:settings', 'Ajustes', effRows, true));
    return;
  }

  // Flujo (flow) — estructura Blender Mantaflow: Ajustes + Velocidad inicial
  const flowType = entry.flowType || 'liquid';
  const flowBehavior = entry.flowBehavior || 'inflow';
  const isLiquid = flowType === 'liquid';
  const scrollOnly = Boolean(entry.scrollOnly);

  const behNote = document.createElement('p');
  behNote.className = 'physics-note';
  if (flowBehavior === 'geometry') {
    behNote.textContent = 'Usa la forma del objeto como una masa única de fluido al iniciar.';
  } else if (flowBehavior === 'outflow') {
    behNote.textContent = 'Funciona como un desagüe que absorbe el fluido que lo toca.';
  } else {
    behNote.textContent = 'Emite fluido de forma continua mientras corre la simulación.';
  }

  const flowRows = [
    createSelectRow(
      'Tipo de flujo',
      [
        ['smoke', 'Humo'],
        ['fire', 'Fuego'],
        ['fire_smoke', 'Fuego + Humo'],
        ['liquid', 'Líquido'],
      ],
      flowType,
      (v) => {
        entry.flowType = v;
        syncPhysicsInspectorUI(node);
      }
    ),
    createSelectRow(
      'Comportamiento',
      [
        ['geometry', 'Geometría (masa única)'],
        ['inflow', 'Entrada continua (Inflow)'],
        ['outflow', 'Desagüe (Outflow)'],
      ],
      flowBehavior,
      (v) => {
        entry.flowBehavior = v;
        syncPhysicsInspectorUI(node);
      }
    ),
    createCheckRow('Usar flujo', entry.useFlow !== false, (c) => { entry.useFlow = c; }),
    createRangeRow(
      'Subpasos de muestreo',
      { min: 0, max: 4, step: 1, value: entry.flowSubframes ?? 0, format: (v) => String(Math.round(v)) },
      (v) => { entry.flowSubframes = Math.round(v); }
    ),
  ];

  if (isLiquid && flowBehavior !== 'outflow') {
    flowRows.push(
      createCheckRow('Solo desplazamiento UV (ligero)', scrollOnly, (checked) => {
        entry.scrollOnly = checked;
        syncPhysicsInspectorUI(node);
      })
    );
    if (!scrollOnly) {
      flowRows.push(
        createRangeRow('Tamaño gota', { min: 0.2, max: 2.5, step: 0.05, value: entry.dropSize ?? 1.0 }, (v) => {
          entry.dropSize = v;
        })
      );
    }
  } else if (!isLiquid && flowBehavior !== 'outflow') {
    flowRows.push(
      createRangeRow('Temperatura inicial', { min: 0.1, max: 3.0, step: 0.1, value: entry.temperature ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
        entry.temperature = v;
      }),
      createRangeRow('Densidad', { min: 0.1, max: 3.0, step: 0.1, value: entry.density ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
        entry.density = v;
      }),
      ...(flowType === 'fire' || flowType === 'fire_smoke' ? [
        createRangeRow('Combustible', { min: 0.1, max: 3.0, step: 0.1, value: entry.fuel ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
          entry.fuel = v;
        }),
      ] : [])
    );
  }
  flowRows.push(behNote);
  body.append(createSubSection(node, 'fl:flow:settings', 'Ajustes', flowRows, true));

  if (flowBehavior !== 'outflow' && !scrollOnly) {
    const useInit = Boolean(entry.useInitialVelocity);
    const velRows = [
      createCheckRow('Activar velocidad inicial', useInit, (checked) => {
        entry.useInitialVelocity = checked;
        syncPhysicsInspectorUI(node);
      }),
    ];
    if (useInit) {
      const xyzGrid = document.createElement('div');
      xyzGrid.className = 'physics-xyz-grid';
      xyzGrid.append(
        createNumberField('X', entry.initVx ?? 0, { step: 0.5 }, (v) => { entry.initVx = v; }),
        createNumberField('Y', entry.initVy ?? (isLiquid ? -2.5 : 2.5), { step: 0.5 }, (v) => { entry.initVy = v; }),
        createNumberField('Z', entry.initVz ?? 0, { step: 0.5 }, (v) => { entry.initVz = v; })
      );
      const velHint = document.createElement('p');
      velHint.className = 'physics-note';
      velHint.textContent = 'Impulso y dirección inicial del chorro o del humo (X / Y / Z).';
      velRows.push(xyzGrid, velHint);
    } else if (flowBehavior === 'inflow') {
      velRows.push(
        createRangeRow('Velocidad emisión', { min: 0.2, max: 15, step: 0.1, value: entry.flowSpeed ?? 2.5, format: (v) => v.toFixed(1) }, (v) => {
          entry.flowSpeed = v;
        })
      );
    }
    body.append(createSubSection(node, 'fl:flow:velocity', 'Velocidad inicial', velRows, useInit));
  }

  // Enlace rápido al Dominio (sin botón de hornear aquí: solo el Dominio hornea)
  const existingDomain = findFluidDomain(viewport.scene);
  const domRow = document.createElement('div');
  domRow.className = 'physics-inline-status';
  const domInfo = document.createElement('span');
  domInfo.className = 'meta-text';
  const domAction = document.createElement('button');
  domAction.type = 'button';
  domAction.className = 'action-btn';
  if (existingDomain) {
    domInfo.textContent = `Dominio: ${existingDomain.name || 'Límite'}`;
    domAction.textContent = 'Ir al Dominio';
    domAction.addEventListener('click', () => {
      selectObject(existingDomain);
      syncPhysicsInspectorUI(existingDomain);
      markViewportDirty();
    });
  } else {
    domInfo.textContent = 'Sin Dominio para hornear';
    domAction.textContent = 'Crear Dominio';
    domAction.addEventListener('click', () => {
      _lastFlowBeforeDomainEdit = node || sceneStore.selected;
      const dom = createFluidDomainBox(viewport.scene, node || sceneStore.selected);
      selectObject(dom);
      setGizmoMode('scale');
      setStatus('Dominio creado en alambre: ajústalo y pulsa Confirmar límite.');
      syncPhysicsInspectorUI(dom);
      markViewportDirty();
    });
  }
  domRow.append(domInfo, domAction);
  body.append(domRow);
}

function buildTypeFields(entry, node) {
  const body = document.createElement('div');
  body.className = 'constraint-card-body';

  const def = PHYSICS_TYPES[entry.type];
  if (def?.desc) {
    const desc = document.createElement('p');
    desc.className = 'physics-type-desc';
    desc.textContent = def.desc;
    body.append(desc);
  }

  switch (entry.type) {
    case 'rigidbody': {
      const mode = entry.mode ?? 'dynamic';
      const isDynamic = mode === 'dynamic';

      const settingsRows = [
        createSelectRow(
          'Tipo',
          [
            ['dynamic', 'Activo (dinámico)'],
            ['static', 'Pasivo (estático)'],
            ['kinematic', 'Cinemático (animado)'],
          ],
          mode,
          (v) => {
            entry.mode = v;
            syncPhysicsInspectorUI(node);
          }
        ),
      ];
      if (isDynamic) {
        settingsRows.push(
          createRangeRow('Masa (kg)', { min: 0.1, max: 50, step: 0.1, value: entry.mass ?? 1, format: (v) => v.toFixed(1) }, (v) => {
            entry.mass = v;
          }),
          createRangeRow('Escala gravedad', { min: -2, max: 3, step: 0.1, value: entry.gravityScale ?? 1, format: (v) => `${v.toFixed(1)}×` }, (v) => {
            entry.gravityScale = v;
          }),
          createCheckRow('Iniciar desactivado (en reposo)', Boolean(entry.startDeactivated), (checked) => {
            entry.startDeactivated = checked;
          })
        );
      } else if (mode === 'kinematic') {
        const kinNote = document.createElement('p');
        kinNote.className = 'physics-note';
        kinNote.textContent = 'Controlado por animación o gizmo; al moverse empuja a otros cuerpos rígidos.';
        settingsRows.push(kinNote);
      }

      const collisionRows = [
        createSelectRow(
          'Forma',
          [
            ['auto', 'Automática'],
            ['box', 'Caja'],
            ['sphere', 'Esfera'],
            ['capsule', 'Cápsula'],
            ['mesh', 'Malla'],
          ],
          entry.shape ?? 'auto',
          (v) => { entry.shape = v; }
        ),
        createRangeRow('Margen colisión', { min: 0, max: 0.5, step: 0.01, value: entry.collisionMargin ?? 0 }, (v) => {
          entry.collisionMargin = v;
        }),
      ];

      const surfaceRows = [
        createRangeRow('Fricción', { min: 0, max: 1, step: 0.05, value: entry.friction ?? 0.5 }, (v) => {
          entry.friction = v;
        }),
        createRangeRow('Rebote', { min: 0, max: 1, step: 0.05, value: entry.restitution ?? 0.25 }, (v) => {
          entry.restitution = v;
        }),
      ];

      body.append(
        createSubSection(node, 'rb:settings', 'Ajustes', settingsRows, true),
        createSubSection(node, 'rb:collisions', 'Colisiones', collisionRows, true),
        createSubSection(node, 'rb:surface', 'Respuesta de superficie', surfaceRows, true)
      );

      if (isDynamic) {
        const lockLabel = document.createElement('span');
        lockLabel.className = 'field-label';
        lockLabel.textContent = 'Bloquear traslación';
        const lockGrid = document.createElement('div');
        lockGrid.className = 'physics-xyz-grid';
        lockGrid.append(
          createCheckRow('X', Boolean(entry.freezeX), (c) => { entry.freezeX = c; }),
          createCheckRow('Y', Boolean(entry.freezeY), (c) => { entry.freezeY = c; }),
          createCheckRow('Z', Boolean(entry.freezeZ), (c) => { entry.freezeZ = c; })
        );
        body.append(
          createSubSection(
            node,
            'rb:dynamics',
            'Dinámica',
            [
              createRangeRow('Amortig. lineal', { min: 0, max: 3, step: 0.05, value: entry.linearDamping ?? 0.12 }, (v) => {
                entry.linearDamping = v;
              }),
              createRangeRow('Amortig. angular', { min: 0, max: 3, step: 0.05, value: entry.angularDamping ?? 0.12 }, (v) => {
                entry.angularDamping = v;
              }),
              lockLabel,
              lockGrid,
            ],
            false
          )
        );

        const useInit = Boolean(entry.useInitialVelocity);
        const velRows = [
          createCheckRow('Activar velocidad inicial', useInit, (checked) => {
            entry.useInitialVelocity = checked;
            syncPhysicsInspectorUI(node);
          }),
        ];
        if (useInit) {
          const xyzGrid = document.createElement('div');
          xyzGrid.className = 'physics-xyz-grid';
          xyzGrid.append(
            createNumberField('X', entry.initVx ?? 0, { step: 0.5 }, (v) => { entry.initVx = v; }),
            createNumberField('Y', entry.initVy ?? 0, { step: 0.5 }, (v) => { entry.initVy = v; }),
            createNumberField('Z', entry.initVz ?? 0, { step: 0.5 }, (v) => { entry.initVz = v; })
          );
          const velNote = document.createElement('p');
          velNote.className = 'physics-note';
          velNote.textContent = 'Impulso inicial aplicado al iniciar la simulación (X / Y / Z).';
          velRows.push(xyzGrid, velNote);
        }
        body.append(createSubSection(node, 'rb:velocity', 'Velocidad inicial', velRows, useInit));
      }
      break;
    }

    case 'collision':
      body.append(
        createSubSection(
          node,
          'col:settings',
          'Ajustes',
          [
            createRangeRow('Permeabilidad', { min: 0, max: 1, step: 0.05, value: entry.permeability ?? 0 }, (v) => {
              entry.permeability = v;
            }),
            createRangeRow('Adherencia', { min: 0, max: 1, step: 0.05, value: entry.stickiness ?? 0 }, (v) => {
              entry.stickiness = v;
            }),
            createCheckRow('Eliminar partículas al chocar', Boolean(entry.killParticles), (checked) => {
              entry.killParticles = checked;
            }),
          ],
          true
        ),
        createSubSection(
          node,
          'col:soft',
          'Tela y Cuerpos blandos',
          [
            createRangeRow('Amortiguación', { min: 0, max: 1, step: 0.05, value: entry.damping ?? 0.35 }, (v) => {
              entry.damping = v;
            }),
            createRangeRow('Fricción', { min: 0, max: 1, step: 0.05, value: entry.friction ?? 0.5 }, (v) => {
              entry.friction = v;
            }),
            createRangeRow('Grosor exterior', { min: 0, max: 0.5, step: 0.01, value: entry.thickness ?? 0.02 }, (v) => {
              entry.thickness = v;
            }),
          ],
          true
        ),
        createSubSection(
          node,
          'col:particles',
          'Partículas y Fluidos',
          [
            createRangeRow('Amortig. partículas', { min: 0, max: 1, step: 0.05, value: entry.particleDamping ?? entry.damping ?? 0.35 }, (v) => {
              entry.particleDamping = v;
            }),
            createRangeRow('Aleatoriedad rebote', { min: 0, max: 1, step: 0.05, value: entry.particleRandom ?? 0 }, (v) => {
              entry.particleRandom = v;
            }),
          ],
          false
        )
      );
      break;

    case 'fluid':
      buildFluidFields(body, entry, node);
      break;

    case 'cloth': {
      const colEnabled = entry.collisionsEnabled !== false;
      const selfColEnabled = Boolean(entry.selfCollisionsEnabled);
      const colRows = [
        createCheckRow('Activar colisiones', colEnabled, (checked) => {
          entry.collisionsEnabled = checked;
          syncPhysicsInspectorUI(node);
        }),
      ];
      if (colEnabled) {
        colRows.push(
          createRangeRow('Distancia colisión', { min: 0.01, max: 0.5, step: 0.01, value: entry.collisionDistance ?? 0.04 }, (v) => {
            entry.collisionDistance = v;
          }),
          createRangeRow('Fricción', { min: 0, max: 1, step: 0.05, value: entry.friction ?? 0.35 }, (v) => {
            entry.friction = v;
          })
        );
      }
      colRows.push(
        createCheckRow('Autocolisión', selfColEnabled, (checked) => {
          entry.selfCollisionsEnabled = checked;
          syncPhysicsInspectorUI(node);
        })
      );
      if (selfColEnabled) {
        colRows.push(
          createRangeRow('Dist. autocolisión', { min: 0.01, max: 0.35, step: 0.01, value: entry.selfCollisionDistance ?? 0.05 }, (v) => {
            entry.selfCollisionDistance = v;
          }),
          createRangeRow('Fricc. autocolisión', { min: 0, max: 1, step: 0.05, value: entry.selfFriction ?? 0.3 }, (v) => {
            entry.selfFriction = v;
          })
        );
      }

      const resetRow = document.createElement('div');
      resetRow.className = 'physics-inline-status';
      const resetLabel = document.createElement('span');
      resetLabel.className = 'meta-text';
      resetLabel.textContent = 'Estado: Tiempo real';
      const resetMeshBtn = document.createElement('button');
      resetMeshBtn.type = 'button';
      resetMeshBtn.className = 'action-btn';
      resetMeshBtn.textContent = 'Reiniciar malla';
      resetMeshBtn.addEventListener('click', () => {
        if (node) physicsSystem.invalidateClothState(node);
        setStatus('Malla de tela restaurada.');
        markViewportDirty();
      });
      resetRow.append(resetLabel, resetMeshBtn);

      body.append(
        createSubSection(
          node,
          'cl:physical',
          'Propiedades físicas',
          [
            createRangeRow('Pasos de calidad', { min: 1, max: 12, step: 1, value: entry.qualitySteps ?? 5, format: (v) => String(Math.round(v)) }, (v) => {
              entry.qualitySteps = Math.round(v);
            }),
            createRangeRow('Masa vértice', { min: 0.05, max: 5, step: 0.05, value: entry.mass ?? 0.3 }, (v) => {
              entry.mass = v;
            }),
            createRangeRow('Viscosidad aire', { min: 0, max: 0.95, step: 0.05, value: entry.airDamping ?? 0.2 }, (v) => {
              entry.airDamping = v;
            }),
          ],
          true
        ),
        createSubSection(
          node,
          'cl:stiffness',
          'Rigidez',
          [
            createRangeRow('Tensión', { min: 0.05, max: 1, step: 0.05, value: entry.stiffness ?? 0.6 }, (v) => {
              entry.stiffness = v;
            }),
            createRangeRow('Compresión', { min: 0, max: 1, step: 0.05, value: entry.compressionStiffness ?? 0.5 }, (v) => {
              entry.compressionStiffness = v;
            }),
            createRangeRow('Cizalla', { min: 0, max: 1, step: 0.05, value: entry.shearStiffness ?? 0.45 }, (v) => {
              entry.shearStiffness = v;
            }),
            createRangeRow('Flexión (pliegues)', { min: 0, max: 1, step: 0.05, value: entry.bending ?? 0.25 }, (v) => {
              entry.bending = v;
            }),
          ],
          true
        ),
        createSubSection(
          node,
          'cl:damping',
          'Amortiguación',
          [
            createRangeRow('Tensión', { min: 0, max: 1, step: 0.05, value: entry.tensionDamping ?? 0.25 }, (v) => {
              entry.tensionDamping = v;
            }),
            createRangeRow('Compresión', { min: 0, max: 1, step: 0.05, value: entry.compressionDamping ?? 0.25 }, (v) => {
              entry.compressionDamping = v;
            }),
            createRangeRow('Cizalla', { min: 0, max: 1, step: 0.05, value: entry.shearDamping ?? 0.2 }, (v) => {
              entry.shearDamping = v;
            }),
            createRangeRow('Flexión', { min: 0, max: 1, step: 0.05, value: entry.bendingDamping ?? 0.15 }, (v) => {
              entry.bendingDamping = v;
            }),
          ],
          false
        ),
        createSubSection(
          node,
          'cl:shape',
          'Forma (Fijación)',
          [
            createSelectRow(
              'Anclaje',
              [
                ['top', 'Borde superior'],
                ['corners', 'Esquinas superiores'],
                ['bottom', 'Borde inferior'],
                ['none', 'Libre (sin anclar)'],
              ],
              entry.pinMode ?? 'top',
              (v) => {
                entry.pinMode = v;
                if (node) physicsSystem.invalidateClothState(node);
              }
            ),
            createRangeRow('Encogimiento', { min: -0.5, max: 0.5, step: 0.05, value: entry.shrink ?? 0 }, (v) => {
              entry.shrink = v;
            }),
          ],
          true
        ),
        createSubSection(node, 'cl:collisions', 'Colisiones', colRows, true),
        createSubSection(
          node,
          'cl:fieldweights',
          'Pesos de campo',
          [
            createRangeRow('Todos', { min: 0, max: 3, step: 0.1, value: entry.fieldAll ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.fieldAll = v;
            }),
            createRangeRow('Gravedad', { min: -2, max: 3, step: 0.1, value: entry.gravityScale ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.gravityScale = v;
            }),
            createRangeRow('Viento', { min: 0, max: 3, step: 0.1, value: entry.windFactor ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.windFactor = v;
            }),
            createRangeRow('Turbulencia', { min: 0, max: 3, step: 0.1, value: entry.turbulenceWeight ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.turbulenceWeight = v;
            }),
            createRangeRow('Vórtice', { min: 0, max: 3, step: 0.1, value: entry.vortexWeight ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.vortexWeight = v;
            }),
            createRangeRow('Arrastre', { min: 0, max: 3, step: 0.1, value: entry.dragWeight ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.dragWeight = v;
            }),
            createRangeRow('Armónico', { min: 0, max: 3, step: 0.1, value: entry.harmonicWeight ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.harmonicWeight = v;
            }),
          ],
          false
        ),
        resetRow
      );
      break;
    }

    case 'softbody': {
      const useGoal = entry.useGoal !== false;
      const goalRows = [
        createCheckRow('Activar objetivo (mantener forma)', useGoal, (checked) => {
          entry.useGoal = checked;
          syncPhysicsInspectorUI(node);
        }),
      ];
      if (useGoal) {
        goalRows.push(
          createRangeRow('Fuerza objetivo', { min: 0.05, max: 1, step: 0.05, value: entry.goal ?? 0.7 }, (v) => {
            entry.goal = v;
          }),
          createRangeRow('Freno objetivo', { min: 0, max: 1, step: 0.05, value: entry.goalDamping ?? 0.35 }, (v) => {
            entry.goalDamping = v;
          })
        );
      }

      const colEnabled = entry.collisionsEnabled !== false;
      const selfColEnabled = Boolean(entry.selfCollisionsEnabled);
      const forceRows = [
        createRangeRow('Pasos de calidad', { min: 1, max: 10, step: 1, value: entry.qualitySteps ?? 4, format: (v) => String(Math.round(v)) }, (v) => {
          entry.qualitySteps = Math.round(v);
        }),
        createRangeRow('Viscosidad aire', { min: 0, max: 0.95, step: 0.05, value: entry.airDamping ?? 0.15 }, (v) => {
          entry.airDamping = v;
        }),
        createCheckRow('Activar colisiones', colEnabled, (checked) => {
          entry.collisionsEnabled = checked;
          syncPhysicsInspectorUI(node);
        }),
      ];
      if (colEnabled) {
        forceRows.push(
          createRangeRow('Rebote', { min: 0, max: 1, step: 0.05, value: entry.bounce ?? 0.4 }, (v) => {
            entry.bounce = v;
          }),
          createRangeRow('Distancia colisión', { min: 0.01, max: 0.5, step: 0.01, value: entry.collisionDistance ?? 0.03 }, (v) => {
            entry.collisionDistance = v;
          })
        );
      }
      forceRows.push(
        createCheckRow('Autocolisión', selfColEnabled, (checked) => {
          entry.selfCollisionsEnabled = checked;
          syncPhysicsInspectorUI(node);
        })
      );
      if (selfColEnabled) {
        forceRows.push(
          createRangeRow('Dist. autocolisión', { min: 0.01, max: 0.35, step: 0.01, value: entry.selfCollisionDistance ?? 0.05 }, (v) => {
            entry.selfCollisionDistance = v;
          })
        );
      }

      const resetRow = document.createElement('div');
      resetRow.className = 'physics-inline-status';
      const resetLabel = document.createElement('span');
      resetLabel.className = 'meta-text';
      resetLabel.textContent = 'Estado: Tiempo real';
      const resetMeshBtn = document.createElement('button');
      resetMeshBtn.type = 'button';
      resetMeshBtn.className = 'action-btn';
      resetMeshBtn.textContent = 'Reiniciar malla';
      resetMeshBtn.addEventListener('click', () => {
        if (node) physicsSystem.invalidateSoftState(node);
        setStatus('Malla de cuerpo blando restaurada.');
        markViewportDirty();
      });
      resetRow.append(resetLabel, resetMeshBtn);

      body.append(
        createSubSection(node, 'sb:goal', 'Objetivo (Goal)', goalRows, true),
        createSubSection(
          node,
          'sb:edges',
          'Bordes (Muelle)',
          [
            createRangeRow('Elasticidad', { min: 0.05, max: 1, step: 0.05, value: entry.stiffness ?? 0.5 }, (v) => {
              entry.stiffness = v;
            }),
            createRangeRow('Flexión', { min: 0, max: 1, step: 0.05, value: entry.bending ?? 0.2 }, (v) => {
              entry.bending = v;
            }),
            createRangeRow('Amortiguación', { min: 0, max: 0.98, step: 0.05, value: entry.damping ?? 0.3 }, (v) => {
              entry.damping = v;
            }),
            createRangeRow('Presión interna', { min: -2, max: 3, step: 0.1, value: entry.pressure ?? 0, format: (v) => v.toFixed(1) }, (v) => {
              entry.pressure = v;
            }),
          ],
          true
        ),
        createSubSection(node, 'sb:forces', 'Colisiones y Calidad', forceRows, false),
        createSubSection(
          node,
          'sb:fieldweights',
          'Pesos de campo',
          [
            createRangeRow('Todos', { min: 0, max: 3, step: 0.1, value: entry.fieldAll ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.fieldAll = v;
            }),
            createRangeRow('Gravedad', { min: -2, max: 3, step: 0.1, value: entry.gravityScale ?? 1, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.gravityScale = v;
            }),
            createRangeRow('Viento', { min: 0, max: 3, step: 0.1, value: entry.windFactor ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.windFactor = v;
            }),
            createRangeRow('Turbulencia', { min: 0, max: 3, step: 0.1, value: entry.turbulenceWeight ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.turbulenceWeight = v;
            }),
            createRangeRow('Vórtice', { min: 0, max: 3, step: 0.1, value: entry.vortexWeight ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.vortexWeight = v;
            }),
            createRangeRow('Arrastre', { min: 0, max: 3, step: 0.1, value: entry.dragWeight ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.dragWeight = v;
            }),
            createRangeRow('Armónico', { min: 0, max: 3, step: 0.1, value: entry.harmonicWeight ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.harmonicWeight = v;
            }),
          ],
          false
        ),
        resetRow
      );
      break;
    }

    case 'force': {
      const kind = entry.kind ?? 'wind';
      const useMax = entry.useMaxDistance !== false;
      const hintMap = {
        wind: 'Sopla en la dirección local +X del objeto. Rótalo para apuntar el viento.',
        gravity: 'Atrae (fuerza positiva) o repele (negativa) hacia el centro del objeto.',
        turbulence: 'Genera ondas caóticas suaves en los tres ejes.',
        vortex: 'Hace girar los objetos alrededor del eje local +Y.',
        drag: 'Frena suavemente la velocidad de todo lo que entre en el área.',
        harmonic: 'Actúa como un resorte que atrae y estabiliza hacia el centro.',
      };
      const hintNote = document.createElement('p');
      hintNote.className = 'physics-note';
      hintNote.textContent = hintMap[kind] || hintMap.wind;

      const settingsRows = [
        createSelectRow(
          'Tipo de campo',
          [
            ['wind', 'Viento'],
            ['gravity', 'Gravedad / Fuerza'],
            ['turbulence', 'Turbulencia'],
            ['vortex', 'Vórtice'],
            ['drag', 'Freno (Arrastre)'],
            ['harmonic', 'Armónico (Resorte)'],
          ],
          kind,
          (v) => {
            entry.kind = v;
            syncPhysicsInspectorUI(node);
          }
        ),
        createRangeRow('Fuerza', { min: -20, max: 20, step: 0.5, value: entry.strength ?? 5, format: (v) => v.toFixed(1) }, (v) => {
          entry.strength = v;
        }),
        createRangeRow('Ruido / Variación', { min: 0, max: 1, step: 0.05, value: entry.noise ?? 0 }, (v) => {
          entry.noise = v;
        }),
      ];
      if (kind === 'turbulence') {
        settingsRows.push(
          createRangeRow('Frecuencia', { min: 0.2, max: 4, step: 0.1, value: entry.turbulenceFreq ?? 1.0, format: (v) => `${v.toFixed(1)}×` }, (v) => {
            entry.turbulenceFreq = v;
          })
        );
      }
      settingsRows.push(hintNote);

      const falloffRows = [
        createCheckRow('Usar distancia máxima', useMax, (checked) => {
          entry.useMaxDistance = checked;
          syncPhysicsInspectorUI(node);
        }),
      ];
      if (useMax) {
        falloffRows.push(
          createRangeRow('Radio máximo', { min: 0.5, max: 25, step: 0.5, value: entry.radius ?? 4, format: (v) => `${v.toFixed(1)}` }, (v) => {
            entry.radius = v;
          }),
          createSelectRow(
            'Atenuación',
            [
              ['linear', 'Lineal'],
              ['smooth', 'Suave (cuadrática)'],
              ['constant', 'Constante'],
            ],
            entry.falloff ?? 'linear',
            (v) => { entry.falloff = v; }
          )
        );
      }
      falloffRows.push(
        createRangeRow('Distancia mínima', { min: 0, max: 5, step: 0.1, value: entry.minDistance ?? 0, format: (v) => `${v.toFixed(1)}` }, (v) => {
          entry.minDistance = v;
        })
      );

      const affectRows = [
        createCheckRow('Cuerpos rígidos', entry.affectRigid !== false, (c) => { entry.affectRigid = c; }),
        createCheckRow('Fluidos', entry.affectFluid !== false, (c) => { entry.affectFluid = c; }),
        createCheckRow('Tela', entry.affectCloth !== false, (c) => { entry.affectCloth = c; }),
        createCheckRow('Cuerpos blandos', entry.affectSoft !== false, (c) => { entry.affectSoft = c; }),
        createCheckRow('Partículas', entry.affectParticles !== false, (c) => { entry.affectParticles = c; }),
      ];

      body.append(
        createSubSection(node, 'fc:settings', 'Ajustes', settingsRows, true),
        createSubSection(node, 'fc:falloff', 'Atenuación', falloffRows, true),
        createSubSection(node, 'fc:affect', 'Afecta a', affectRows, false)
      );
      break;
    }

    default:
      break;
  }

  return body;
}

function syncPhysicsSimControls(node = sceneStore.selected) {
  const toggleBtn = document.getElementById('btn-physics-toggle');
  const statusEl = document.getElementById('physics-sim-status');
  const gravInput = document.getElementById('physics-gravity');
  const gravVal = document.getElementById('physics-gravity-val');
  const scaleInput = document.getElementById('physics-timescale');
  const scaleVal = document.getElementById('physics-timescale-val');
  const floorCheck = document.getElementById('physics-floor');
  const floorYInput = document.getElementById('physics-floor-y');
  const floorYVal = document.getElementById('physics-floor-y-val');
  const floorYRow = document.getElementById('physics-floor-y-row');
  const worldSummary = document.getElementById('physics-world-summary');

  if (toggleBtn) {
    toggleBtn.textContent = physicsSystem.running ? 'Pausar' : 'Simular';
    toggleBtn.classList.toggle('is-running', physicsSystem.running);
  }
  if (statusEl) {
    statusEl.textContent = physicsSystem.running ? 'Simulando' : 'Pausado';
    statusEl.classList.toggle('is-running', physicsSystem.running);
  }
  if (gravInput && document.activeElement !== gravInput) {
    gravInput.value = String(physicsSystem.gravity);
    syncRangeVisual(gravInput);
  }
  if (gravVal) {
    gravVal.textContent = Number(physicsSystem.gravity).toFixed(1);
  }
  const ts = Number(physicsSystem.timeScale ?? 1);
  if (scaleInput && document.activeElement !== scaleInput) {
    scaleInput.value = String(ts);
    syncRangeVisual(scaleInput);
  }
  if (scaleVal) {
    scaleVal.textContent = `${ts.toFixed(1)}×`;
  }
  if (floorCheck) {
    floorCheck.checked = Boolean(physicsSystem.floorEnabled);
  }
  if (floorYInput && document.activeElement !== floorYInput) {
    floorYInput.value = String(physicsSystem.floorY ?? 0);
    syncRangeVisual(floorYInput);
  }
  if (floorYInput) {
    floorYInput.disabled = !physicsSystem.floorEnabled;
  }
  if (floorYRow) {
    floorYRow.classList.toggle('is-disabled', !physicsSystem.floorEnabled);
  }
  if (floorYVal) {
    floorYVal.textContent = Number(physicsSystem.floorY ?? 0).toFixed(1);
  }
  if (worldSummary) {
    const gTxt = Number(physicsSystem.gravity).toFixed(1);
    worldSummary.textContent = Math.abs(ts - 1) > 0.01 ? `${gTxt} m/s² · ${ts.toFixed(1)}×` : `${gTxt} m/s²`;
  }
  const qualitySel = document.getElementById('physics-quality');
  if (qualitySel && document.activeElement !== qualitySel) {
    qualitySel.value = physicsSystem.quality || 'medium';
  }
  syncBakeControls(node);
}

function syncBakeControls(node = sceneStore.selected) {
  const bakeCard = document.getElementById('physics-bake-card');
  const bakeHint = document.getElementById('physics-bake-hint');
  const bakeBtn = document.getElementById('btn-physics-bake');
  const clearBtn = document.getElementById('btn-physics-bake-clear');
  const statusEl = document.getElementById('physics-bake-status');
  const progressWrap = document.getElementById('physics-bake-progress');
  const isBaking = Boolean(_bakeAbort);
  const summary = physicsSystem.getBakedFluidSummary();
  const domainNode = findFluidDomain(viewport.scene);

  const domCreateBtn = document.getElementById('btn-physics-domain-create');
  const domConfirmBtn = document.getElementById('btn-physics-domain-confirm');
  const domEditBtn = document.getElementById('btn-physics-domain-edit');
  const domStateEl = document.getElementById('physics-domain-state');
  const domHintEl = document.getElementById('physics-domain-hint');

  const isDomainConfirmed = Boolean(domainNode?.userData?.domainConfirmed);
  if (domCreateBtn) domCreateBtn.hidden = Boolean(domainNode);
  if (domConfirmBtn) domConfirmBtn.hidden = !domainNode || isDomainConfirmed;
  if (domEditBtn) domEditBtn.hidden = !domainNode || !isDomainConfirmed;
  if (domHintEl) domHintEl.hidden = !domainNode || isDomainConfirmed;
  if (domStateEl) {
    domStateEl.textContent = !domainNode
      ? 'Automático'
      : (isDomainConfirmed ? 'Confirmado' : 'Editando');
  }

  // Only Dominio exposes Caché / Hornear controls (inside the Dominio card).
  // Never show the legacy global bake card on Flujo, Efector, or other physics types.
  if (bakeCard) {
    bakeCard.hidden = true;
    bakeCard.classList.remove('is-domain-context');
  }
  if (bakeHint) {
    bakeHint.textContent = 'El horneado se controla desde la pestaña Caché del objeto Dominio.';
  }
  if (bakeBtn) {
    bakeBtn.textContent = isBaking ? 'Cancelar' : (summary ? 'Rehornear' : 'Hornear');
  }
  if (clearBtn) {
    clearBtn.disabled = isBaking || !summary;
  }
  if (progressWrap && !isBaking) {
    progressWrap.hidden = true;
  }
  if (statusEl && !isBaking) {
    if (summary) {
      const trisK = (summary.avgTriangles / 1000).toFixed(1);
      const backendTag = summary.backend === 'wasm' ? ' · WASM' : summary.backend === 'js' ? ' · JS' : '';
      statusEl.textContent = `${summary.frameCount}f · ${trisK}k tris${backendTag}`;
    } else {
      statusEl.textContent = 'Sin hornear';
    }
  }
}

export function syncPhysicsInspectorUI(node = sceneStore.selected) {
  syncPhysicsSimControls(node);
  const listEl = document.getElementById('physics-list');
  const emptyEl = document.getElementById('physics-empty');
  const badgeEl = document.getElementById('physics-count-badge');
  const groupEl = document.getElementById('physics-group');
  if (!listEl || !emptyEl) return;

  const entries = getNodePhysics(node);
  if (badgeEl) badgeEl.textContent = String(entries.length);

  if (groupEl) {
    const activeTypes = new Set(entries.map((e) => e?.type));
    groupEl.querySelectorAll('[data-phys-add]').forEach((btn) => {
      const t = btn.dataset.physAdd;
      btn.classList.toggle('is-active', activeTypes.has(t));
    });
  }

  listEl.replaceChildren();
  emptyEl.hidden = entries.length > 0;
  if (!entries.length) return;

  for (const entry of entries) {
    const def = PHYSICS_TYPES[entry?.type];
    if (!def) continue;

    const card = document.createElement('div');
    card.className = `constraint-card physics-card${entry.enabled === false ? ' is-disabled' : ''}`;

    const head = document.createElement('div');
    head.className = 'constraint-card-head';

    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = entry.enabled !== false;
    toggle.title = 'Activar o desactivar';
    toggle.addEventListener('change', () => {
      const beforeSnap = captureNodePhysicsSnapshot(node);
      entry.enabled = toggle.checked;
      pushNodePhysicsUndo(node, def.label, beforeSnap);
      if (entry.type === 'fluid' && node) physicsSystem.syncDomainPreview(node);
      card.classList.toggle('is-disabled', !toggle.checked);
      notifyPhysicsChanged();
    });

    const title = document.createElement('span');
    title.className = 'constraint-card-title';
    title.textContent = def.label;

    const badge = document.createElement('span');
    badge.className = 'constraint-type-badge physics-type-badge';
    badge.textContent = entry.type === 'fluid'
      ? (entry.role === 'domain' ? 'DOMINIO' : entry.role === 'effector' ? 'EFECTOR' : 'FLUJO')
      : def.badge;

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'icon-btn constraint-del-btn';
    del.title = `Quitar ${def.label}`;
    del.setAttribute('aria-label', `Quitar ${def.label}`);
    del.textContent = '×';
    del.addEventListener('click', () => {
      if (!node) return;
      removeNodePhysics(node, entry.type);
      if (entry.type === 'fluid') physicsSystem.syncDomainPreview(node);
      setStatus(`${def.label} quitado.`);
      syncPhysicsInspectorUI(node);
    });

    head.append(toggle, title, badge, del);
    const prevEditNode = _activeEditNode;
    _activeEditNode = node;
    let fieldsEl;
    try {
      fieldsEl = buildTypeFields(entry, node);
    } finally {
      _activeEditNode = prevEditNode;
    }
    card.append(head, fieldsEl);
    listEl.append(card);
  }

  syncAllRanges(listEl);
}

export function bindPhysicsInspectorControls() {
  if (_bound) return;
  _bound = true;

  physicsSystem.onChange(() => {
    syncPhysicsSimControls();
    markViewportDirty();
  });

  // Precargar MadeFluid WASM en segundo plano para que esté listo antes de pulsar Hornear.
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    void preloadMadeFluid().catch(() => {});
  }

  const groupEl = document.getElementById('physics-group');
  if (!groupEl) return;

  const worldDetails = document.getElementById('physics-world-details');
  if (worldDetails) {
    try {
      const savedWorldOpen = localStorage.getItem(WORLD_OPEN_KEY);
      if (savedWorldOpen === '1') worldDetails.open = true;
      else if (savedWorldOpen === '0') worldDetails.open = false;
    } catch (_) {}
    worldDetails.addEventListener('toggle', () => {
      try {
        localStorage.setItem(WORLD_OPEN_KEY, worldDetails.open ? '1' : '0');
      } catch (_) {}
    });
  }

  const toggleBtn = document.getElementById('btn-physics-toggle');
  const resetBtn = document.getElementById('btn-physics-reset');
  const gravInput = document.getElementById('physics-gravity');
  const gravVal = document.getElementById('physics-gravity-val');
  const scaleInput = document.getElementById('physics-timescale');
  const scaleVal = document.getElementById('physics-timescale-val');
  const floorCheck = document.getElementById('physics-floor');
  const floorYInput = document.getElementById('physics-floor-y');
  const floorYVal = document.getElementById('physics-floor-y-val');
  const floorYRow = document.getElementById('physics-floor-y-row');
  const worldSummary = document.getElementById('physics-world-summary');

  const refreshWorldSummary = () => {
    if (!worldSummary) return;
    const gTxt = Number(physicsSystem.gravity).toFixed(1);
    const ts = Number(physicsSystem.timeScale ?? 1);
    worldSummary.textContent = Math.abs(ts - 1) > 0.01 ? `${gTxt} m/s² · ${ts.toFixed(1)}×` : `${gTxt} m/s²`;
  };

  toggleBtn?.addEventListener('click', () => {
    const running = physicsSystem.toggle(viewport.scene);
    setStatus(running ? 'Simulación física iniciada.' : 'Simulación física en pausa.');
    markViewportDirty();
  });

  resetBtn?.addEventListener('click', () => {
    physicsSystem.reset(viewport.scene);
    setStatus('Escena física reiniciada.');
    markViewportDirty();
  });

  let gravBefore = null;
  const beginGrav = () => { if (!gravBefore) gravBefore = captureWorldPhysicsSnapshot(); };
  const commitGrav = () => {
    if (!gravBefore) return;
    pushWorldPhysicsUndo('Gravedad', gravBefore);
    gravBefore = null;
  };
  gravInput?.addEventListener('pointerdown', beginGrav);
  gravInput?.addEventListener('focus', beginGrav);
  gravInput?.addEventListener('input', () => {
    beginGrav();
    const v = Number(gravInput.value);
    physicsSystem.gravity = Number.isFinite(v) ? v : -9.8;
    if (gravVal) gravVal.textContent = physicsSystem.gravity.toFixed(1);
    refreshWorldSummary();
    syncRangeVisual(gravInput);
    notifyPhysicsChanged();
  });
  gravInput?.addEventListener('change', commitGrav);
  gravInput?.addEventListener('blur', commitGrav);

  let scaleBefore = null;
  const beginScale = () => { if (!scaleBefore) scaleBefore = captureWorldPhysicsSnapshot(); };
  const commitScale = () => {
    if (!scaleBefore) return;
    pushWorldPhysicsUndo('Escala de tiempo', scaleBefore);
    scaleBefore = null;
  };
  scaleInput?.addEventListener('pointerdown', beginScale);
  scaleInput?.addEventListener('focus', beginScale);
  scaleInput?.addEventListener('input', () => {
    beginScale();
    const v = Number(scaleInput.value);
    physicsSystem.timeScale = Number.isFinite(v) ? Math.max(0.1, Math.min(3, v)) : 1.0;
    if (scaleVal) scaleVal.textContent = `${physicsSystem.timeScale.toFixed(1)}×`;
    refreshWorldSummary();
    syncRangeVisual(scaleInput);
    notifyPhysicsChanged();
  });
  scaleInput?.addEventListener('change', commitScale);
  scaleInput?.addEventListener('blur', commitScale);

  floorCheck?.addEventListener('change', () => {
    const before = captureWorldPhysicsSnapshot();
    physicsSystem.floorEnabled = Boolean(floorCheck.checked);
    if (floorYInput) floorYInput.disabled = !physicsSystem.floorEnabled;
    if (floorYRow) floorYRow.classList.toggle('is-disabled', !physicsSystem.floorEnabled);
    pushWorldPhysicsUndo('Suelo de colisión', before);
    notifyPhysicsChanged();
  });

  let floorYBefore = null;
  const beginFloorY = () => { if (!floorYBefore) floorYBefore = captureWorldPhysicsSnapshot(); };
  const commitFloorY = () => {
    if (!floorYBefore) return;
    pushWorldPhysicsUndo('Altura del suelo', floorYBefore);
    floorYBefore = null;
  };
  floorYInput?.addEventListener('pointerdown', beginFloorY);
  floorYInput?.addEventListener('focus', beginFloorY);
  floorYInput?.addEventListener('input', () => {
    beginFloorY();
    const v = Number(floorYInput.value);
    physicsSystem.floorY = Number.isFinite(v) ? v : 0;
    if (floorYVal) floorYVal.textContent = physicsSystem.floorY.toFixed(1);
    syncRangeVisual(floorYInput);
    notifyPhysicsChanged();
  });
  floorYInput?.addEventListener('change', commitFloorY);
  floorYInput?.addEventListener('blur', commitFloorY);

  const qualitySel = document.getElementById('physics-quality');
  qualitySel?.addEventListener('change', () => {
    const before = captureWorldPhysicsSnapshot();
    const q = physicsSystem.setQuality(qualitySel.value);
    const label = q === 'low' ? 'Papa (Baja)' : q === 'high' ? 'Alta' : 'Equilibrada';
    pushWorldPhysicsUndo('Calidad de físicas', before);
    notifyPhysicsChanged();
    setStatus(`Calidad de físicas: ${label}.`);
  });

  const bakeBtn = document.getElementById('btn-physics-bake');
  const clearBtn = document.getElementById('btn-physics-bake-clear');
  const bakePresetSel = document.getElementById('physics-bake-preset');
  const bakeSecondsInput = document.getElementById('physics-bake-seconds');
  const bakeFramesHint = document.getElementById('physics-bake-frames-hint');

  const updateFramesHint = () => {
    if (!bakeFramesHint || !bakeSecondsInput) return;
    const raw = Number(bakeSecondsInput.value);
    const sec = Number.isFinite(raw) && raw > 0 ? Math.max(0.5, raw) : 4;
    bakeFramesHint.textContent = `s (${Math.round(sec * 24)}f)`;
  };
  bakeSecondsInput?.addEventListener('input', updateFramesHint);
  updateFramesHint();

  const domCreateBtn = document.getElementById('btn-physics-domain-create');
  const domConfirmBtn = document.getElementById('btn-physics-domain-confirm');
  const domEditBtn = document.getElementById('btn-physics-domain-edit');

  domCreateBtn?.addEventListener('click', () => {
    const existing = findFluidDomain(viewport.scene);
    if (existing) {
      editDomainBox(existing);
      return;
    }
    _lastFlowBeforeDomainEdit = sceneStore.selected;
    const dom = createFluidDomainBox(viewport.scene, sceneStore.selected);
    selectObject(dom);
    setGizmoMode('scale');
    setStatus('Caja límite creada: muévela o escálala y pulsa Confirmar límite.');
    syncPhysicsInspectorUI(dom);
    markViewportDirty();
  });

  domConfirmBtn?.addEventListener('click', () => {
    confirmDomainBox(findFluidDomain(viewport.scene));
  });

  domEditBtn?.addEventListener('click', () => {
    editDomainBox(findFluidDomain(viewport.scene));
  });

  bakeBtn?.addEventListener('click', () => {
    const preset = bakePresetSel?.value || 'medium';
    const rawDur = Number(bakeSecondsInput?.value);
    const durationSec = Number.isFinite(rawDur) && rawDur > 0 ? Math.max(0.5, rawDur) : 4;
    runFluidBake({ preset, durationSec });
  });

  clearBtn?.addEventListener('click', () => {
    const beforeBake = physicsSystem.getBakedFluidData?.() || null;
    physicsSystem.clearAllBakedFluids(viewport.scene);
    if (beforeBake) {
      pushBakeUndo('Borrar horneado de líquido', beforeBake, null);
    }
    notifyPhysicsChanged();
    setStatus('Horneado de líquido borrado.');
    syncBakeControls();
  });

  groupEl.querySelectorAll('[data-phys-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sel = sceneStore.selected;
      if (!sel) {
        setStatus('Selecciona un objeto para agregar físicas.');
        return;
      }
      const type = btn.dataset.physAdd;
      const def = PHYSICS_TYPES[type];
      if (!def) return;
      const existed = getNodePhysics(sel).some((e) => e?.type === type);
      addNodePhysics(sel, type);
      setStatus(existed ? `${def.label} ya está en este objeto.` : `${def.label} agregado a ${sel.name || 'objeto'}.`);
      syncPhysicsInspectorUI(sel);
      markViewportDirty();
    });
  });

  syncPhysicsSimControls();
}
