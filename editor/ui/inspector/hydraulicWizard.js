import { Object3D } from '../../../made3d.module.js';
import {
  CONSTRAINT_AXES,
  computeMagnetSnapPoints,
  computeStageFitRange,
  estimateAutoStrokeLimits,
  applyHydraulicAssembly,
  removeHydraulicAssembly,
  evaluateSceneConstraints,
  normalizeWaypointRole,
  setConstraintPreviewDraft,
  setJointHandleChangeCallback,
  getOrCreateJointHandle,
  clearJointHandles,
} from '../../../src/modules/rigging.js';
import { rectToLogicalTutorialRect } from '../tutorial.js';
import { setStatus } from '../../dom.js';
import { viewport, sceneStore, markUserNode } from '../../store.js';
import { renderObjectList } from '../outliner.js';
import { selectObject, markViewportDirty } from '../../viewport.js';
import { history } from '../../history.js';

let _el = null;
let _draft = null;
let _minimized = false;
let _itemSeq = 1;
let _rigSeq = 1;
let _savedSnapshot = new Map();
let _spawnedWaypointNodes = new Set();
let _originalRigBackup = null;
let _onChanged = null;
let _distTimer = null;
let _openDropdown = null; // null | 'chain' | 'limit'
const ACTIVE_PANE_KEY = 'made3d:hyd-active-pane';
let _activePane = 'chain'; // 'chain' | 'limits'
try {
  const savedPane = typeof localStorage !== 'undefined' ? localStorage.getItem(ACTIVE_PANE_KEY) : null;
  if (savedPane === 'limits' || savedPane === 'chain') _activePane = savedPane;
} catch {
  _activePane = 'chain';
}

const MATRIX_END_PAIRS = [
  {
    id: 'none',
    presetId: 'none',
    label: 'Sin R / R2',
    shortLabel: 'Nada',
    badge: 'Simple',
    desc: 'Solo pistón deslizante entre A y B.',
    defaultName: 'Pistón sin R/R2',
    joints: [],
  },
  {
    id: 'r',
    presetId: 'r_none',
    label: 'R + Nada',
    shortLabel: 'R',
    badge: '1 punta',
    desc: 'Solo bisagra R en la base A.',
    defaultName: 'Hidráulico R + Nada',
    joints: [{ kind: 'R', targetPoint: 'A' }],
  },
  {
    id: 'r2',
    presetId: 'r2_none',
    label: 'R2 + Nada',
    shortLabel: 'R2',
    badge: '1 punta',
    desc: 'Solo rótula libre R2 en la base A.',
    defaultName: 'Hidráulico R2 + Nada',
    joints: [{ kind: 'R2', targetPoint: 'A' }],
  },
  {
    id: 'rr',
    presetId: 'r_r',
    label: 'R + R',
    shortLabel: 'R + R',
    badge: '2 bisagras',
    desc: 'Bisagra de 1 eje en A y B (compuertas, brazos).',
    defaultName: 'Hidráulico R + R',
    joints: [
      { kind: 'R', targetPoint: 'A' },
      { kind: 'R', targetPoint: 'B' },
    ],
  },
  {
    id: 'r2r2',
    presetId: 'r2_r2',
    label: 'R2 + R2',
    shortLabel: 'R2 + R2',
    badge: 'Libre',
    desc: 'Rótula libre en ambas puntas (cualquier ángulo).',
    defaultName: 'Hidráulico R2 + R2',
    joints: [
      { kind: 'R2', targetPoint: 'A' },
      { kind: 'R2', targetPoint: 'B' },
    ],
  },
  {
    id: 'rr2',
    presetId: 'r_r2',
    label: 'R + R2',
    shortLabel: 'R + R2',
    badge: 'Tubos',
    desc: 'Bisagra R en A y libre R2 en B (telescópico).',
    defaultName: 'Hidráulico R + R2',
    joints: [
      { kind: 'R', targetPoint: 'A' },
      { kind: 'R2', targetPoint: 'B' },
    ],
  },
];

const MATRIX_WP_COMBOS = [
  { id: '0', label: '', waypoints: [], descPart: '' },
  {
    id: 'p',
    label: 'P',
    waypoints: [{ role: 'P', moveMode: 'stretch' }],
    descPart: 'Punto separador P.',
  },
  {
    id: 'rint',
    label: 'RINT',
    waypoints: [{ role: 'RINT', moveMode: 'freeze', axisPreset: 'z' }],
    descPart: 'Bisagra interna RINT (1 eje).',
  },
  {
    id: 'rint2',
    label: 'RINT2',
    waypoints: [{ role: 'RINT2', moveMode: 'freeze' }],
    descPart: 'Rótula interna libre RINT2.',
  },
  {
    id: 'print',
    label: 'P + RINT',
    waypoints: [
      { role: 'P', moveMode: 'stretch' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
    ],
    descPart: 'Separador P y bisagra interna RINT.',
  },
  {
    id: 'print2',
    label: 'P + RINT2',
    waypoints: [
      { role: 'P', moveMode: 'stretch' },
      { role: 'RINT2', moveMode: 'freeze' },
    ],
    descPart: 'Separador P y rótula interna RINT2.',
  },
  {
    id: 'rr12',
    label: 'RINT + RINT2',
    waypoints: [
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT2', moveMode: 'freeze' },
    ],
    descPart: 'Bisagra RINT y rótula libre RINT2.',
  },
  {
    id: 'all',
    label: 'P + RINT + RINT2',
    waypoints: [
      { role: 'P', moveMode: 'stretch' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT2', moveMode: 'freeze' },
    ],
    descPart: 'P, RINT y RINT2 en la misma cadena.',
  },
];

function buildPresetTokens(joints = [], waypoints = [], extra = []) {
  const tokens = [];
  for (const j of joints) {
    if (j?.kind) tokens.push(String(j.kind).toLowerCase());
  }
  for (const wp of waypoints) {
    if (wp?.role) tokens.push(String(wp.role).toLowerCase());
    if (wp?.axisPreset) tokens.push(String(wp.axisPreset).toLowerCase());
  }
  if (joints.length === 0) tokens.push('nada');
  for (const ex of extra) {
    if (ex) tokens.push(String(ex).toLowerCase());
  }
  return tokens;
}

const _matrixPresets = [];
let _matrixStationNum = 1;
for (const endPair of MATRIX_END_PAIRS) {
  for (const wpCombo of MATRIX_WP_COMBOS) {
    const stationNum = _matrixStationNum++;
    const hasWp = wpCombo.waypoints.length > 0;
    const isBase = !hasWp;
    const id = isBase ? endPair.presetId : `mx_${endPair.id}_${wpCombo.id}`;
    const label = hasWp
      ? endPair.id === 'none'
        ? wpCombo.label
        : `${endPair.shortLabel} + ${wpCombo.label}`
      : endPair.label;
    const badge = hasWp
      ? endPair.id === 'none'
        ? `${wpCombo.waypoints.length} pt.`
        : `${endPair.shortLabel} · ${wpCombo.waypoints.length} pt.`
      : endPair.badge;
    const desc = hasWp
      ? endPair.id === 'none'
        ? `Sin R/R2 en puntas. Con ${wpCombo.descPart}`
        : `${endPair.desc.replace(/\.$/, '')}. Con ${wpCombo.descPart}`
      : endPair.desc;
    _matrixPresets.push({
      id,
      label,
      badge,
      desc,
      defaultName: hasWp ? `Hidráulico ${label}` : endPair.defaultName,
      joints: endPair.joints.map((j) => ({ ...j })),
      waypoints: wpCombo.waypoints.map((w) => ({ ...w })),
      stationNum,
      group: isBase ? 'base' : 'matrix',
      tokens: buildPresetTokens(
        endPair.joints,
        wpCombo.waypoints,
        endPair.id === 'none' ? ['sin'] : []
      ),
    });
  }
}

const _coreOrder = ['r_r', 'r_r2', 'r2_r2', 'r_none', 'r2_none', 'none'];
const _corePresets = _coreOrder
  .map((id) => _matrixPresets.find((p) => p.id === id))
  .filter(Boolean);
const _comboPresets = _matrixPresets.filter((p) => p.group === 'matrix');

const _specialPresets = [
  {
    id: 'sp_dbl_rint',
    label: 'Doble RINT',
    badge: 'Especial 53',
    desc: 'Cadena articulada con dos bisagras internas RINT (1 eje).',
    defaultName: 'Doble RINT',
    joints: [],
    waypoints: [
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
    ],
    stationNum: 53,
    group: 'special',
    tokens: buildPresetTokens([], [{ role: 'RINT', axisPreset: 'z' }, { role: 'RINT', axisPreset: 'z' }], ['doble', '2']),
  },
  {
    id: 'sp_dbl_rint2',
    label: 'Doble RINT2',
    badge: 'Especial 54',
    desc: 'Cadena con dos rótulas internas libres RINT2 en 3D.',
    defaultName: 'Doble RINT2',
    joints: [],
    waypoints: [
      { role: 'RINT2', moveMode: 'freeze' },
      { role: 'RINT2', moveMode: 'freeze' },
    ],
    stationNum: 54,
    group: 'special',
    tokens: buildPresetTokens([], [{ role: 'RINT2' }, { role: 'RINT2' }], ['doble', '2', '3d']),
  },
  {
    id: 'sp_triple',
    label: 'Brazo Triple (RINT + RINT2 + RINT)',
    badge: 'Especial 55',
    desc: 'Tres articulaciones internas: RINT, RINT2 y RINT.',
    defaultName: 'Brazo Triple',
    joints: [],
    waypoints: [
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT2', moveMode: 'freeze' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
    ],
    stationNum: 55,
    group: 'special',
    tokens: buildPresetTokens(
      [],
      [
        { role: 'RINT', axisPreset: 'z' },
        { role: 'RINT2' },
        { role: 'RINT', axisPreset: 'z' },
      ],
      ['triple', 'brazo']
    ),
  },
  {
    id: 'sp_sep_p_rr2',
    label: 'Separador P (R + R2)',
    badge: 'Especial 56',
    desc: 'Separador P no telescópico con bisagra R y rótula libre R2.',
    defaultName: 'Separador P Completo',
    joints: [
      { kind: 'R', targetPoint: 'A' },
      { kind: 'R2', targetPoint: 'B' },
    ],
    waypoints: [{ role: 'P', moveMode: 'stretch' }],
    stationNum: 56,
    group: 'special',
    tokens: buildPresetTokens(
      [{ kind: 'R' }, { kind: 'R2' }],
      [{ role: 'P' }],
      ['separador', 'completo']
    ),
  },
  {
    id: 'sp_rint_cross',
    label: 'RINT Z + RINT X',
    badge: 'Especial 57',
    desc: 'Dos bisagras RINT con ejes cruzados 90° (tipo cardán).',
    defaultName: 'RINT Ejes Cruzados',
    joints: [],
    waypoints: [
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'x' },
    ],
    stationNum: 57,
    group: 'special',
    tokens: buildPresetTokens(
      [],
      [
        { role: 'RINT', axisPreset: 'z' },
        { role: 'RINT', axisPreset: 'x' },
      ],
      ['cruzados', 'cardan', '90', 'doble']
    ),
  },
  {
    id: 'sp_quad',
    label: 'Súper Brazo (P + RINT Z + RINT2 + RINT X)',
    badge: 'Especial 58',
    desc: 'Cuatro puntos en una sola cadena: P, RINT Z, RINT2 y RINT X.',
    defaultName: 'Súper Brazo 4 Puntos',
    joints: [],
    waypoints: [
      { role: 'P', moveMode: 'stretch' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT2', moveMode: 'freeze' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'x' },
    ],
    stationNum: 58,
    group: 'special',
    tokens: buildPresetTokens(
      [],
      [
        { role: 'P' },
        { role: 'RINT', axisPreset: 'z' },
        { role: 'RINT2' },
        { role: 'RINT', axisPreset: 'x' },
      ],
      ['super', 'brazo', 'quad', '4']
    ),
  },
];

export const HYDRAULIC_PRESETS = [
  ..._corePresets,
  ..._comboPresets,
  ..._specialPresets,
  {
    id: 'empty',
    label: 'Desde cero',
    badge: 'Vacío',
    desc: 'Abrir el asistente en blanco para armarlo a tu gusto.',
    defaultName: null,
    joints: [],
    waypoints: [],
    group: 'empty',
    tokens: [],
  },
];

function nodeLabel(node, fallback = 'Sin vincular') {
  if (!node) return fallback;
  return node.name || `Objeto #${node.id}`;
}

function getSelectedObjects() {
  const list = Array.isArray(sceneStore.selectedList)
    ? sceneStore.selectedList.filter(Boolean)
    : [];
  if (list.length > 0) return [...new Set(list)];
  return sceneStore.selected ? [sceneStore.selected] : [];
}

function summarizeNodes(nodes, emptyText = 'Sin vincular') {
  const valid = (Array.isArray(nodes) ? nodes : []).filter(Boolean);
  if (valid.length === 0) return emptyText;
  if (valid.length === 1) return nodeLabel(valid[0]);
  return `${valid.length} objetos (${nodeLabel(valid[0])}…)`;
}

function captureNodeTransform(node) {
  if (!node || _savedSnapshot.has(node)) return;
  _savedSnapshot.set(node, {
    pos: [node.position?.x || 0, node.position?.y || 0, node.position?.z || 0],
    quat: [
      node.quaternion?.x || 0,
      node.quaternion?.y || 0,
      node.quaternion?.z || 0,
      node.quaternion?.w ?? 1,
    ],
  });
}

function captureDraftTransforms(draft) {
  if (!draft) return;
  for (const it of draft.items || []) {
    for (const n of it.nodes || []) captureNodeTransform(n);
  }
}

function restoreSnapshots() {
  for (const [node, snap] of _savedSnapshot.entries()) {
    if (!node) continue;
    if (node.position) node.position.set(snap.pos[0], snap.pos[1], snap.pos[2]);
    if (node.quaternion) node.quaternion.set(snap.quat[0], snap.quat[1], snap.quat[2], snap.quat[3]);
    node.updateMatrixWorld?.(true, true);
  }
  _savedSnapshot.clear();
}

function getItemByKind(draft, kind) {
  return (draft?.items || []).find((it) => it.kind === kind) || null;
}

function getPrimaryNode(item) {
  return (item?.nodes || []).find(Boolean) || null;
}

function getJointTargetNode(draft, item) {
  if (!item) return null;
  if (item.bindMode === 'points') {
    const ptItem = getItemByKind(draft, item.targetPoint === 'A' ? 'A' : 'B');
    return getPrimaryNode(ptItem);
  }
  return getPrimaryNode(item);
}

function isWaypointKind(kind) {
  return kind === 'P' || kind === 'RINT' || kind === 'RINT2' || kind === 'INT' || kind === 'INT2';
}

function getChainPositionNodes(draft) {
  const nodes = [];
  for (const it of draft?.items || []) {
    if (it.kind === 'A' || it.kind === 'B') {
      const n = getPrimaryNode(it);
      if (n) nodes.push(n);
    } else if (isWaypointKind(it.kind) && it.handleNode) {
      nodes.push(it.handleNode);
    }
  }
  return nodes;
}

function computeCurrentDist(draft) {
  const nodes = getChainPositionNodes(draft);
  if (nodes.length < 2) return null;
  let total = 0;
  for (let i = 0; i < nodes.length - 1; i++) {
    const p0 = nodes[i];
    const p1 = nodes[i + 1];
    p0.updateWorldMatrix(true, false);
    p1.updateWorldMatrix(true, false);
    const ma = p0.matrixWorld?.elements;
    const mb = p1.matrixWorld?.elements;
    if (!ma || !mb) return null;
    total += Math.hypot(mb[12] - ma[12], mb[13] - ma[13], mb[14] - ma[14]);
  }
  return total;
}

function spawnWaypointHandle(kind, label) {
  if (!viewport.scene) return null;
  const role = normalizeWaypointRole(kind);
  // Punto puro Object3D (sin malla ni esfera 3D) — se dibuja y selecciona como luz o cámara
  const anchor = new Object3D();
  anchor.name = label;
  anchor.isHydraulicWaypoint = true;
  anchor.exportable = false;
  anchor.castShadow = false;
  anchor.receiveShadow = false;
  anchor.userData = {
    isHydraulicWaypoint: true,
    waypointRole: role,
  };

  // Colocar en el centro entre A y B si ambos existen; si no, en el centro de la escena
  const aNode = getPrimaryNode(getItemByKind(_draft, 'A'));
  const bNode = getPrimaryNode(getItemByKind(_draft, 'B'));
  if (aNode && bNode) {
    aNode.updateWorldMatrix(true, false);
    bNode.updateWorldMatrix(true, false);
    const ma = aNode.matrixWorld?.elements;
    const mb = bNode.matrixWorld?.elements;
    if (ma && mb) {
      anchor.position.set(
        (ma[12] + mb[12]) * 0.5,
        (ma[13] + mb[13]) * 0.5,
        (ma[14] + mb[14]) * 0.5
      );
    }
  } else {
    anchor.position.set(0, 0.5, 0);
  }

  markUserNode(anchor);
  viewport.scene.add(anchor);
  sceneStore.userObjects.push(anchor);
  _spawnedWaypointNodes.add(anchor);
  renderObjectList();
  selectObject(anchor);
  return anchor;
}

function removeSpawnedWaypointHandle(node) {
  if (!node || !_spawnedWaypointNodes.has(node)) return;
  _spawnedWaypointNodes.delete(node);
  if (node.parent) node.parent.remove(node);
  const idx = sceneStore.userObjects.indexOf(node);
  if (idx >= 0) sceneStore.userObjects.splice(idx, 1);
  if (sceneStore.selected === node) {
    selectObject(null);
  }
  renderObjectList();
}

function computeSafeStrokeRange(draft) {
  if (!draft) return null;
  const anchorA = getPrimaryNode(getItemByKind(draft, 'A'));
  const anchorB = getPrimaryNode(getItemByKind(draft, 'B'));
  const stages = (draft.items || [])
    .filter((it) => it.kind === 'M')
    .map((it) => getPrimaryNode(it))
    .filter((n) => n && n !== anchorA && n !== anchorB);

  if (stages.length >= 2) {
    const n = stages.length;
    const fit = computeStageFitRange(
      stages,
      stages.map((_, i) => i / (n - 1)),
      stages.map((_, i) => i === n - 1),
      draft.axis || '+y'
    );
    if (fit && Number.isFinite(fit.min) && Number.isFinite(fit.max)) {
      return {
        minDist: Math.max(0.1, fit.min),
        maxDist: Math.max(fit.min + 0.1, fit.max),
        fromTubes: true,
      };
    }
  }
  const est = estimateAutoStrokeLimits(stages, anchorA, anchorB);
  if (est && Number.isFinite(est.minDist) && Number.isFinite(est.maxDist)) {
    return {
      minDist: est.minDist,
      maxDist: est.maxDist,
      fromTubes: stages.length > 0,
    };
  }
  return null;
}

function rotateVectorEulerDeg(baseVec, rxDeg, ryDeg, rzDeg) {
  let x = baseVec[0];
  let y = baseVec[1];
  let z = baseVec[2];
  const rx = (Number(rxDeg) || 0) * (Math.PI / 180);
  const ry = (Number(ryDeg) || 0) * (Math.PI / 180);
  const rz = (Number(rzDeg) || 0) * (Math.PI / 180);

  if (Math.abs(rx) > 1e-6) {
    const c = Math.cos(rx), s = Math.sin(rx);
    const ny = y * c - z * s;
    const nz = y * s + z * c;
    y = ny; z = nz;
  }
  if (Math.abs(ry) > 1e-6) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const nx = x * c + z * s;
    const nz = -x * s + z * c;
    x = nx; z = nz;
  }
  if (Math.abs(rz) > 1e-6) {
    const c = Math.cos(rz), s = Math.sin(rz);
    const nx = x * c - y * s;
    const ny = x * s + y * c;
    x = nx; y = ny;
  }
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function updateJointAxisFromAngles(item) {
  const base =
    item.axisPreset === 'x' ? [1, 0, 0] : item.axisPreset === 'y' ? [0, 1, 0] : [0, 0, 1];
  item.axisDir = rotateVectorEulerDeg(base, item.rotX || 0, item.rotY || 0, item.rotZ || 0);
}

/**
 * Pequeño tirón magnético automático al mover el marcador R / R2 cerca del centro o puntas de la malla.
 */
function applyMagnetPull(item, rawOffset, node) {
  const out = [Number(rawOffset[0]) || 0, Number(rawOffset[1]) || 0, Number(rawOffset[2]) || 0];
  item.snapHit = null;
  if (!node) return out;
  const snap = computeMagnetSnapPoints(node);
  item.markerRadius = snap.radius;
  const threshold = Math.max(0.09, snap.length * 0.14);
  const candidates = [
    ['center', snap.centerLocal],
    ['tipA', snap.tipALocal],
    ['tipB', snap.tipBLocal],
  ];
  let best = null;
  let bestDist = threshold;
  for (const [mode, pt] of candidates) {
    const d = Math.hypot(out[0] - pt[0], out[1] - pt[1], out[2] - pt[2]);
    if (d < bestDist) {
      bestDist = d;
      best = { mode, pt };
    }
  }
  if (best) {
    item.snapHit = best.mode;
    item.snapMode = best.mode;
    return [
      Number(best.pt[0].toFixed(3)),
      Number(best.pt[1].toFixed(3)),
      Number(best.pt[2].toFixed(3)),
    ];
  }
  item.snapMode = 'custom';
  return [
    Number(out[0].toFixed(3)),
    Number(out[1].toFixed(3)),
    Number(out[2].toFixed(3)),
  ];
}

function buildAssemblyDraftFromWizard(draft) {
  const itemA = getItemByKind(draft, 'A');
  const itemB = getItemByKind(draft, 'B');
  const anchorA = getPrimaryNode(itemA);
  const anchorB = getPrimaryNode(itemB);
  const intermediates = [];
  const waypoints = [];
  const chainOrder = [];
  const joints = [];
  const multiGroups = [];

  if (itemA?.nodes?.length > 1) {
    multiGroups.push({ primary: itemA.nodes[0], extras: itemA.nodes.slice(1) });
  }
  if (itemB?.nodes?.length > 1) {
    multiGroups.push({ primary: itemB.nodes[0], extras: itemB.nodes.slice(1) });
  }

  for (const it of draft.items || []) {
    if (it.kind === 'A' && anchorA) {
      chainOrder.push({ kind: 'A', node: anchorA });
    } else if (it.kind === 'B' && anchorB) {
      chainOrder.push({ kind: 'B', node: anchorB });
    } else if (it.kind === 'M') {
      const mPrimary = getPrimaryNode(it);
      if (mPrimary && mPrimary !== anchorA && mPrimary !== anchorB) {
        intermediates.push(mPrimary);
        chainOrder.push({ kind: 'M', node: mPrimary });
        if (it.nodes.length > 1) {
          multiGroups.push({ primary: mPrimary, extras: it.nodes.slice(1) });
        }
      }
    } else if (isWaypointKind(it.kind)) {
      const wpRole = normalizeWaypointRole(it.kind);
      const wpNode = it.handleNode || getPrimaryNode(it);
      if (wpNode && wpNode !== anchorA && wpNode !== anchorB) {
        const linkedTargets = (it.nodes || []).filter((n) => n && n !== wpNode);
        const wpObj = {
          id: it.id,
          role: wpRole,
          node: wpNode,
          axisDir: Array.isArray(it.axisDir) ? [...it.axisDir] : [0, 0, 1],
          localOffset: Array.isArray(it.localOffset) ? [...it.localOffset] : [0, 0, 0],
          markerRadius: it.markerRadius || 0.2,
          lockAxes: wpRole === 'RINT',
          telescoping: wpRole !== 'P',
          useMinDist: true,
          minDist: 0.05,
          minNextDist: 0.05,
          moveMode: it.moveMode === 'stretch' ? 'stretch' : 'freeze',
          linkedTargets,
          restQuat: wpNode.quaternion
            ? [wpNode.quaternion.x, wpNode.quaternion.y, wpNode.quaternion.z, wpNode.quaternion.w]
            : [0, 0, 0, 1],
        };
        waypoints.push(wpObj);
        chainOrder.push({ kind: wpRole, node: wpNode, wp: wpObj });
      }
    } else if (it.kind === 'R' || it.kind === 'R2') {
      const targetNode = getJointTargetNode(draft, it);
      if (targetNode) {
        joints.push({
          id: it.id,
          type: it.kind,
          node: targetNode,
          localOffset: Array.isArray(it.localOffset) ? [...it.localOffset] : [0, 0, 0],
          axisDir: Array.isArray(it.axisDir) ? [...it.axisDir] : [0, 0, 1],
          snapMode: it.snapMode || 'center',
          markerRadius: it.markerRadius || 0.22,
          lockAxes: true,
          restQuat: targetNode.quaternion
            ? [
                targetNode.quaternion.x,
                targetNode.quaternion.y,
                targetNode.quaternion.z,
                targetNode.quaternion.w,
              ]
            : [0, 0, 0, 1],
        });
        if (it.bindMode === 'model' && it.nodes.length > 1) {
          multiGroups.push({ primary: targetNode, extras: it.nodes.slice(1) });
        }
      }
    }
  }

  const minLim = (draft.limits || []).find((l) => l.kind === 'min' && Number.isFinite(l.value));
  const maxLim = (draft.limits || []).find((l) => l.kind === 'max' && Number.isFinite(l.value));

  return {
    rigId: draft.rigId,
    name: draft.name,
    anchorA,
    intermediates,
    waypoints,
    chainOrder,
    anchorB,
    joints,
    multiGroups,
    useMinDist: Boolean(minLim),
    minDist: minLim ? Number(minLim.value) : 0.4,
    useMaxDist: Boolean(maxLim),
    maxDist: maxLim ? Number(maxLim.value) : 3.5,
    enforceStroke: draft.enforceStroke !== false,
    telescoping: waypoints.some((w) => w.telescoping),
    axis: draft.axis || '+y',
  };
}

function buildOverlayPreviewDraft(draft) {
  const itemA = getItemByKind(draft, 'A');
  const itemB = getItemByKind(draft, 'B');
  const anchorA = getPrimaryNode(itemA);
  const anchorB = getPrimaryNode(itemB);
  const intermediates = [];
  const chainNodes = [];
  const joints = [];

  for (const it of draft.items || []) {
    if (it.kind === 'A' && anchorA) {
      chainNodes.push({ kind: 'A', node: anchorA });
    } else if (it.kind === 'B' && anchorB) {
      chainNodes.push({ kind: 'B', node: anchorB });
    } else if (it.kind === 'M') {
      const p = getPrimaryNode(it);
      if (p) {
        intermediates.push(p);
        chainNodes.push({ kind: 'M', node: p });
      }
    } else if (isWaypointKind(it.kind)) {
      const wpNode = it.handleNode || getPrimaryNode(it);
      if (wpNode) {
        chainNodes.push({
          kind: it.kind,
          node: wpNode,
          axisDir: Array.isArray(it.axisDir) ? [...it.axisDir] : [0, 0, 1],
        });
      }
    } else if (it.kind === 'R' || it.kind === 'R2') {
      const targetNode = getJointTargetNode(draft, it);
      if (targetNode) {
        joints.push({
          id: it.id,
          type: it.kind,
          node: targetNode,
          localOffset: Array.isArray(it.localOffset) ? [...it.localOffset] : [0, 0, 0],
          axisDir: Array.isArray(it.axisDir) ? [...it.axisDir] : [0, 0, 1],
          markerRadius: it.markerRadius || 0.22,
          snapHit: it.snapHit || null,
        });
      }
    }
  }

  return {
    rigId: draft.rigId,
    anchorA,
    intermediates,
    chainNodes,
    anchorB,
    joints,
    selectedJointId: draft.activeItemId,
  };
}

function syncPreview() {
  if (!_draft || !viewport.scene) {
    setConstraintPreviewDraft(null);
    return;
  }
  captureDraftTransforms(_draft);
  setConstraintPreviewDraft(buildOverlayPreviewDraft(_draft));
  // Mientras el asistente está abierto, NO movemos ni frenamos tus modelos
  // para que puedas acomodar todo y capturar Mínimo y Máximo libremente.
  markViewportDirty(5);
}

function markDirty() {
  if (_draft) _draft.isDirty = true;
}

function reparentPreserveWorld(child, newParent) {
  if (!child || !newParent || child === newParent || child.parent === newParent) return false;
  // Evitar ciclos (no hacer hijo a un ancestro del padre)
  let cur = newParent;
  while (cur) {
    if (cur === child) return false;
    cur = cur.parent;
  }
  // Conservar si el objeto ya está dentro de una carpeta existente distinta
  if (child.parent && child.parent.isFolder && newParent !== child.parent) {
    return false;
  }
  // Usar Object3D.reparent nativo (respeta pivotes, jerarquía y keepWorld)
  if (typeof child.reparent === 'function') {
    return child.reparent(newParent, { keepWorld: true });
  }
  child.updateWorldMatrix(true, false);
  newParent.updateWorldMatrix(true, false);
  const childMw = child.matrixWorld?.clone?.();
  if (!childMw) return false;

  newParent.add(child);
  if (typeof newParent.matrixWorld?.clone === 'function') {
    const invP = newParent.matrixWorld.clone().invert();
    invP.multiply(childMw);
    invP.decompose(child.position, child.quaternion, child.scale);
    child.updateMatrixWorld(true, true);
  }
  return true;
}

function makeDraggablePanel(panel, handle) {
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;

  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, select')) return;
    dragging = true;
    handle.setPointerCapture?.(e.pointerId);
    const rect = panel.getBoundingClientRect();
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    panel.style.left = `${rect.left}px`;
    panel.style.top = `${rect.top}px`;
    origLeft = rect.left;
    origTop = rect.top;
    startX = e.clientX;
    startY = e.clientY;
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const maxL = Math.max(8, window.innerWidth - panel.offsetWidth - 8);
    const maxT = Math.max(8, window.innerHeight - 44);
    const nextL = Math.max(8, Math.min(maxL, origLeft + (e.clientX - startX)));
    const nextT = Math.max(toolbarBottom(), Math.min(maxT, origTop + (e.clientY - startY)));
    panel.style.left = `${nextL}px`;
    panel.style.top = `${nextT}px`;
    panel.style.setProperty('--hyd-top', `${nextT}px`);
  });

  const stop = (e) => {
    if (!dragging) return;
    dragging = false;
    try {
      handle.releasePointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  handle.addEventListener('pointerup', stop);
  handle.addEventListener('pointercancel', stop);
}

function attachRowDragHandle(handle, rowEl, itemIndex, listEl) {
  handle.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    _openDropdown = null;
    handle.setPointerCapture?.(e.pointerId);
    rowEl.classList.add('is-dragging');

    let slotIndex = itemIndex;
    const rows = Array.from(listEl.querySelectorAll('.hyd-row-card'));

    const onMove = (ev) => {
      rows.forEach((r) => r.classList.remove('is-drop-above', 'is-drop-below'));
      let chosen = rows.length;
      for (let i = 0; i < rows.length; i++) {
        const rect = rows[i].getBoundingClientRect();
        const mid = rect.top + rect.height * 0.5;
        if (ev.clientY < mid) {
          chosen = i;
          rows[i].classList.add('is-drop-above');
          break;
        }
      }
      if (chosen === rows.length && rows.length > 0) {
        rows[rows.length - 1].classList.add('is-drop-below');
      }
      slotIndex = chosen;
    };

    const onUp = (ev) => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      try {
        handle.releasePointerCapture?.(ev.pointerId);
      } catch {
        /* ignore */
      }
      rowEl.classList.remove('is-dragging');
      rows.forEach((r) => r.classList.remove('is-drop-above', 'is-drop-below'));

      if (_draft) {
        const insertAt = Math.max(
          0,
          Math.min(_draft.items.length - 1, slotIndex > itemIndex ? slotIndex - 1 : slotIndex)
        );
        if (insertAt !== itemIndex) {
          const [moved] = _draft.items.splice(itemIndex, 1);
          _draft.items.splice(insertAt, 0, moved);
          markDirty();
          syncPreview();
          render();
        }
      }
    };

    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  });
}

function ensureContainer() {
  if (_el && document.body.contains(_el)) return _el;
  const el = document.createElement('aside');
  el.id = 'hydraulic-wizard-panel';
  el.className = 'hydraulic-wizard';
  el.setAttribute('aria-label', 'Asistente de hidráulico');
  el.hidden = true;
  el.addEventListener('click', () => {
    if (_openDropdown) {
      _openDropdown = null;
      render();
    }
  });
  document.body.appendChild(el);
  _el = el;
  return el;
}

function updateLiveDistReadouts() {
  if (!_el || !_draft || _el.hidden) return;
  const d = computeCurrentDist(_draft);
  const txt = d === null ? '—' : `${d.toFixed(2)} m`;
  _el.querySelectorAll('.hyd-live-dist').forEach((node) => {
    node.textContent = txt;
  });
}

function createChainItem(kind, opts = {}) {
  const normKind = isWaypointKind(kind) ? normalizeWaypointRole(kind) : kind;
  return {
    id: opts.id || `hi_${Date.now().toString(36)}_${_itemSeq++}`,
    kind: normKind, // 'A' | 'B' | 'M' | 'P' | 'RINT' | 'RINT2' | 'R' | 'R2'
    nodes: Array.isArray(opts.nodes) ? opts.nodes.filter(Boolean) : [],
    handleNode: opts.handleNode || null, // Nodo Object3D puro (sin malla 3D) movible con el gizmo para P / RINT / RINT2
    menuOpen: false,
    panelOpen: Boolean(opts.panelOpen), // Mini panel desplegable con el botón 'v'
    moveMode: opts.moveMode === 'stretch' ? 'stretch' : 'freeze', // 'freeze' | 'stretch' para P / RINT / RINT2
    // Propiedades para R / R2 / RINT / RINT2
    bindMode: opts.bindMode === 'model' ? 'model' : 'points', // 'points' | 'model'
    targetPoint: opts.targetPoint === 'A' ? 'A' : 'B',
    localOffset: Array.isArray(opts.localOffset) ? [...opts.localOffset] : [0, 0, 0],
    axisPreset: opts.axisPreset || 'z',
    rotX: Number(opts.rotX) || 0,
    rotY: Number(opts.rotY) || 0,
    rotZ: Number(opts.rotZ) || 0,
    axisDir: Array.isArray(opts.axisDir) ? [...opts.axisDir] : [0, 0, 1],
    snapMode: opts.snapMode || 'center',
    snapHit: null,
    markerRadius: Number(opts.markerRadius) || 0.22,
  };
}

function bindSelectedToItem(item) {
  if (!item) return;
  if (item.kind === 'R' || item.kind === 'R2') {
    if (item.bindMode === 'points') {
      const targetNode = getJointTargetNode(_draft, item);
      if (!targetNode) {
        setStatus(`Primero vincula el punto ${item.targetPoint} para unir ${item.kind}.`, true);
        return;
      }
      // Si no se ha movido manualmente, hacer pequeño tirón al centro del modelo
      item.localOffset = applyMagnetPull(item, item.localOffset, targetNode);
      markDirty();
      syncPreview();
      render();
      setStatus(`${item.kind} vinculado al punto ${item.targetPoint} (${nodeLabel(targetNode)}).`);
      return;
    }
  }

  let sel = getSelectedObjects();
  if (isWaypointKind(item.kind) && item.handleNode) {
    sel = sel.filter((n) => n !== item.handleNode);
    if (sel.length === 0) {
      setStatus(`Selecciona el objeto que quieres vincular a ${item.kind === 'P' ? 'Punto' : item.kind} (no el marcador mismo).`, true);
      return;
    }
  }
  if (sel.length === 0) {
    setStatus('Selecciona en el visor uno o varios modelos antes de pulsar Vincular.', true);
    return;
  }
  item.nodes = sel;
  sel.forEach((n) => captureNodeTransform(n));
  if (item.kind === 'R' || item.kind === 'R2') {
    const primary = getPrimaryNode(item);
    item.localOffset = applyMagnetPull(item, item.localOffset, primary);
  }
  markDirty();
  syncPreview();
  render();
  setStatus(
    sel.length === 1
      ? `Vinculado "${nodeLabel(sel[0])}" a ${item.kind}.`
      : `${sel.length} objetos vinculados a ${item.kind}.`
  );
}

function appendSelectedToItem(item) {
  let sel = getSelectedObjects();
  if (isWaypointKind(item.kind) && item.handleNode) {
    sel = sel.filter((n) => n !== item.handleNode);
    if (sel.length === 0) {
      setStatus(`Selecciona el objeto que quieres añadir a ${item.kind === 'P' ? 'Punto' : item.kind} (no el marcador mismo).`, true);
      return;
    }
  }
  if (sel.length === 0) {
    setStatus('Selecciona en el visor el modelo que deseas añadir.', true);
    return;
  }
  const set = new Set(item.nodes);
  sel.forEach((n) => {
    set.add(n);
    captureNodeTransform(n);
  });
  item.nodes = [...set];
  markDirty();
  syncPreview();
  render();
}

function unlinkSelectedFromViewport(item) {
  const sel = new Set(getSelectedObjects());
  if (sel.size === 0) {
    setStatus('Selecciona en el visor los objetos que deseas desvincular.', true);
    return;
  }
  const before = item.nodes.length;
  item.nodes = item.nodes.filter((n) => !sel.has(n));
  if (item.nodes.length !== before) {
    markDirty();
    syncPreview();
    render();
    setStatus(`Desvinculado(s) ${before - item.nodes.length} objeto(s) de ${item.kind}.`);
  } else {
    setStatus('Ninguno de los objetos seleccionados estaba vinculado aquí.', true);
  }
}

function removeLegacySavePill() {
  const stale = document.getElementById('hyd-save-pill');
  if (stale) stale.remove();
}

/* Borde inferior de las barras superiores: el panel nunca sube más que eso. */
function toolbarBottom() {
  let bottom = 0;
  for (const node of document.querySelectorAll('header.topbar, #viewport-shading-bar')) {
    const rect = node.getBoundingClientRect();
    if (!rect.height) continue;
    const r = rectToLogicalTutorialRect(rect);
    if (r.top < 160) bottom = Math.max(bottom, r.bottom);
  }
  return Math.round(bottom || 66) + 8;
}

function setActivePane(pane) {
  _activePane = pane === 'limits' ? 'limits' : 'chain';
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ACTIVE_PANE_KEY, _activePane);
    }
  } catch {
    /* ignore */
  }
  _openDropdown = null;
  render();
}

function toggleActivePane() {
  setActivePane(_activePane === 'limits' ? 'chain' : 'limits');
}

function render() {
  const panel = ensureContainer();
  const scrolls = ['.hyd-body', '.hyd-chain-sec', '.hyd-limits-sec'];
  const saved = scrolls.map((q) => panel.querySelector(q)?.scrollTop || 0);
  panel.style.setProperty('--hyd-top', `${toolbarBottom()}px`);
  removeLegacySavePill();
  if (!_draft) {
    panel.hidden = true;
    setConstraintPreviewDraft(null);
    if (_distTimer) {
      clearInterval(_distTimer);
      _distTimer = null;
    }
    return;
  }

  panel.hidden = false;
  panel.classList.toggle('is-minimized', _minimized);
  panel.classList.toggle('is-pane-chain', !_minimized && _activePane === 'chain');
  panel.classList.toggle('is-pane-limits', !_minimized && _activePane === 'limits');
  panel.innerHTML = '';

  // Cabecera arrastrable
  const head = document.createElement('div');
  head.className = 'hyd-head';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'hyd-title-wrap';
  const dot = document.createElement('span');
  dot.className = 'hyd-dot';
  const title = document.createElement('span');
  title.className = 'hyd-title';
  title.textContent = _minimized ? `${_draft.name} · Asistente` : 'Asistente Hidráulico';
  titleWrap.append(dot, title);

  const headActions = document.createElement('div');
  headActions.className = 'hyd-head-actions';
  const minBtn = document.createElement('button');
  minBtn.type = 'button';
  minBtn.className = 'hyd-icon-btn';
  minBtn.title = _minimized ? 'Expandir asistente' : 'Minimizar para mover modelos';
  minBtn.textContent = _minimized ? '▢' : '–';
  minBtn.addEventListener('click', () => {
    _minimized = !_minimized;
    render();
  });

  const swapBtn = document.createElement('button');
  swapBtn.type = 'button';
  swapBtn.className = `hyd-icon-btn hyd-side-toggle${_activePane === 'limits' ? ' is-limits' : ''}`;
  swapBtn.setAttribute('aria-label', _activePane === 'chain' ? 'Cambiar a Límites y nombre' : 'Cambiar a Cadena de piezas');
  swapBtn.title = _activePane === 'chain' ? 'Cambiar a Límites' : 'Cambiar a Piezas';
  swapBtn.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5.5h9.5l-2.3-2.3"/><path d="M13 10.5H3.5l2.3 2.3"/></svg>';
  swapBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleActivePane();
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'hyd-icon-btn';
  closeBtn.title = 'Cancelar sin guardar';
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', () => closeHydraulicWizard({ save: false }));

  if (!_minimized) headActions.append(minBtn, swapBtn, closeBtn);
  else headActions.append(minBtn, closeBtn);
  head.append(titleWrap, headActions);
  panel.appendChild(head);
  makeDraggablePanel(panel, head);

  if (_minimized) return;

  // Selector de panel en horizontal: cambia entre Piezas y Límites en el mismo espacio
  const paneTabs = document.createElement('div');
  paneTabs.className = 'hyd-pane-tabs';
  paneTabs.setAttribute('role', 'tablist');
  [
    ['chain', 'Piezas'],
    ['limits', 'Límites'],
  ].forEach(([paneKey, label]) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = `hyd-pane-tab${_activePane === paneKey ? ' is-active' : ''}`;
    tab.dataset.pane = paneKey;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', _activePane === paneKey ? 'true' : 'false');
    tab.textContent = label;
    tab.addEventListener('click', (e) => {
      e.stopPropagation();
      setActivePane(paneKey);
    });
    paneTabs.appendChild(tab);
  });
  panel.appendChild(paneTabs);

  const body = document.createElement('div');
  body.className = 'hyd-body';

  // Nombre
  const nameRow = document.createElement('div');
  nameRow.className = 'hyd-field-row hyd-name-row';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'input-text hyd-name-input';
  nameInput.value = _draft.name;
  nameInput.placeholder = 'Nombre del hidráulico';
  nameInput.addEventListener('input', () => {
    _draft.name = nameInput.value;
    markDirty();
  });
  nameRow.appendChild(nameInput);
  body.appendChild(nameRow);

  // ==================== SECCIÓN 1: CADENA (+ menú: Intermedio / R / R2) ====================
  const chainSec = document.createElement('div');
  chainSec.className = 'hyd-section hyd-chain-sec';

  const chainHead = document.createElement('div');
  chainHead.className = 'hyd-section-head';
  const chainLbl = document.createElement('span');
  chainLbl.textContent = 'Cadena de piezas';

  const plusWrap = document.createElement('div');
  plusWrap.className = 'hyd-plus-wrap';
  const plusBtn = document.createElement('button');
  plusBtn.type = 'button';
  plusBtn.className = 'hyd-plus-btn';
  plusBtn.textContent = '+';
  plusBtn.title = 'Agregar Intermedio, Punto, RINT, RINT2, R o R2';
  plusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    _openDropdown = _openDropdown === 'chain' ? null : 'chain';
    render();
  });
  plusWrap.appendChild(plusBtn);

  if (_openDropdown === 'chain') {
    const dd = document.createElement('div');
    dd.className = 'hyd-dropdown';

    const addOption = (txt, color, onPick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hyd-dropdown-item';
      const d = document.createElement('span');
      d.className = 'hyd-dd-dot';
      d.style.background = color;
      b.append(d, txt);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        _openDropdown = null;
        onPick();
      });
      dd.appendChild(b);
    };

    addOption('Intermedio', '#4ade80', () => {
      const item = createChainItem('M');
      const bIdx = _draft.items.findIndex((it) => it.kind === 'B');
      if (bIdx >= 0) _draft.items.splice(bIdx, 0, item);
      else _draft.items.push(item);
      _draft.activeItemId = item.id;
      markDirty();
      syncPreview();
      render();
    });

    addOption('Punto (separador)', '#f59e0b', () => {
      const count = _draft.items.filter((it) => it.kind === 'P').length + 1;
      const handle = spawnWaypointHandle('P', `Punto ${count}`);
      const item = createChainItem('P', { handleNode: handle, panelOpen: true, moveMode: 'stretch' });
      const bIdx = _draft.items.findIndex((it) => it.kind === 'B');
      if (bIdx >= 0) _draft.items.splice(bIdx, 0, item);
      else _draft.items.push(item);
      _draft.activeItemId = item.id;
      markDirty();
      syncPreview();
      render();
      setStatus('Punto separador creado en el centro (sin malla 3D). Tócalo o usa el gizmo para moverlo.');
    });

    addOption('RINT (1 eje)', '#14b8a6', () => {
      const count = _draft.items.filter((it) => it.kind === 'RINT').length + 1;
      const handle = spawnWaypointHandle('RINT', `RINT ${count}`);
      const item = createChainItem('RINT', { handleNode: handle, panelOpen: true, moveMode: 'freeze' });
      const bIdx = _draft.items.findIndex((it) => it.kind === 'B');
      if (bIdx >= 0) _draft.items.splice(bIdx, 0, item);
      else _draft.items.push(item);
      _draft.activeItemId = item.id;
      markDirty();
      syncPreview();
      render();
      setStatus('RINT (1 eje) creado en el centro. Se encoge junto con el pistón y rotará cuando su tramo vinculado salga al máximo.');
    });

    addOption('RINT2 (libre)', '#a855f7', () => {
      const count = _draft.items.filter((it) => it.kind === 'RINT2').length + 1;
      const handle = spawnWaypointHandle('RINT2', `RINT2 ${count}`);
      const item = createChainItem('RINT2', { handleNode: handle, panelOpen: true, moveMode: 'freeze' });
      const bIdx = _draft.items.findIndex((it) => it.kind === 'B');
      if (bIdx >= 0) _draft.items.splice(bIdx, 0, item);
      else _draft.items.push(item);
      _draft.activeItemId = item.id;
      markDirty();
      syncPreview();
      render();
      setStatus('RINT2 (libre) creado en el centro. Se encoge junto con el pistón y rotará libremente cuando su tramo vinculado salga al máximo.');
    });

    addOption('R (1 eje)', '#22c55e', () => {
      const item = createChainItem('R', { bindMode: 'points', targetPoint: 'B' });
      // Colocar R en las puntas (al final si A está al inicio)
      _draft.items.push(item);
      _draft.activeItemId = item.id;
      markDirty();
      syncPreview();
      render();
    });

    addOption('R2 (libre)', '#10b981', () => {
      const item = createChainItem('R2', { bindMode: 'points', targetPoint: 'B' });
      _draft.items.push(item);
      _draft.activeItemId = item.id;
      markDirty();
      syncPreview();
      render();
    });

    plusWrap.appendChild(dd);
  }

  chainHead.append(chainLbl, plusWrap);
  chainSec.appendChild(chainHead);

  // Lista reordenable con 6 puntos (⋮⋮)
  const listEl = document.createElement('div');
  listEl.className = 'hyd-chain-list';

  let mCounter = 0;
  let pCounter = 0;
  _draft.items.forEach((item, idx) => {
    const isJoint = item.kind === 'R' || item.kind === 'R2';
    const isWp = isWaypointKind(item.kind);
    const isEndpoint = item.kind === 'A' || item.kind === 'B';
    const isActive = _draft.activeItemId === item.id;

    let badgeTxt = item.kind;
    let badgeCls = 'is-r';
    if (item.kind === 'A') badgeCls = 'is-a';
    else if (item.kind === 'B') badgeCls = 'is-b';
    else if (item.kind === 'M') {
      mCounter++;
      badgeTxt = `M${mCounter}`;
      badgeCls = 'is-m';
    } else if (item.kind === 'P') {
      pCounter++;
      badgeTxt = `P${pCounter}`;
      badgeCls = 'is-p';
    } else if (item.kind === 'RINT' || item.kind === 'INT') {
      badgeTxt = 'RINT';
      badgeCls = 'is-rint';
    } else if (item.kind === 'RINT2' || item.kind === 'INT2') {
      badgeTxt = 'RINT2';
      badgeCls = 'is-rint2';
    }

    const isPanelOpen = Boolean(item.panelOpen);
    const card = document.createElement('div');
    card.className = `hyd-row-card${isActive ? ' is-active' : ''}`;
    card.addEventListener('click', () => {
      if (_draft.activeItemId !== item.id) {
        _draft.activeItemId = item.id;
        syncPreview();
        render();
      }
    });

    const mainRow = document.createElement('div');
    mainRow.className = 'hyd-row-main';

    // Asa de 6 puntos para arrastrar arriba/abajo
    const drag = document.createElement('span');
    drag.className = 'hyd-drag-handle';
    drag.textContent = '⋮⋮';
    drag.title = 'Arrastra arriba o abajo para cambiar el orden';
    attachRowDragHandle(drag, card, idx, listEl);

    const badge = document.createElement('span');
    badge.className = `hyd-slot-badge ${badgeCls}`;
    badge.textContent = badgeTxt;

    const name = document.createElement('span');
    let labelTxt = summarizeNodes(item.nodes);
    let isEmpty = item.nodes.length === 0;
    if (isJoint && item.bindMode === 'points') {
      const targetNode = getJointTargetNode(_draft, item);
      labelTxt = targetNode ? `En ${item.targetPoint}: ${nodeLabel(targetNode)}` : `En punto ${item.targetPoint}`;
      isEmpty = !targetNode;
    } else if (isWp && item.nodes.length === 0 && item.handleNode) {
      labelTxt = `${nodeLabel(item.handleNode)} (libre)`;
      isEmpty = true;
    }
    name.className = `hyd-slot-name${isEmpty ? ' is-empty' : ''}`;
    name.textContent = labelTxt;
    name.title = labelTxt;

    const bindBtn = document.createElement('button');
    bindBtn.type = 'button';
    bindBtn.className = 'hyd-bind-btn';
    bindBtn.textContent = 'Vincular';
    bindBtn.title = 'Vincular los modelos seleccionados actualmente en el visor';
    bindBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      _draft.activeItemId = item.id;
      bindSelectedToItem(item);
    });

    // Botón 'v' para desplegar el mini panel de ajustes de CADA elemento (A, B, M, P, RINT, RINT2, R, R2)
    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = `hyd-expand-btn${isPanelOpen ? ' is-open' : ''}`;
    expandBtn.textContent = '▾';
    expandBtn.title = isPanelOpen ? 'Ocultar ajustes' : 'Abrir mini panel de ajustes';
    expandBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      item.panelOpen = !item.panelOpen;
      _draft.activeItemId = item.id;
      syncPreview();
      render();
    });

    // Menú hamburguesa (≡) para ver/desvincular objetos
    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = `hyd-menu-btn${item.menuOpen ? ' is-on' : ''}`;
    menuBtn.textContent = '≡';
    menuBtn.title = 'Ver y desvincular objetos';
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      item.menuOpen = !item.menuOpen;
      render();
    });

    mainRow.append(drag, badge, name, bindBtn, expandBtn, menuBtn);

    // Solo M, P, RINT, RINT2, R y R2 se pueden borrar; A y B NO se pueden borrar
    if (!isEndpoint) {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'hyd-mini-icon is-danger';
      rmBtn.textContent = '×';
      rmBtn.title = 'Quitar';
      rmBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isWp && item.handleNode) {
          removeSpawnedWaypointHandle(item.handleNode);
        }
        _draft.items.splice(idx, 1);
        if (_draft.activeItemId === item.id) _draft.activeItemId = null;
        markDirty();
        syncPreview();
        render();
      });
      mainRow.appendChild(rmBtn);
    }

    card.appendChild(mainRow);

    // Mini panel desplegable con 'v' para A / B / M
    if ((isEndpoint || item.kind === 'M') && isPanelOpen) {
      const sub = document.createElement('div');
      sub.className = 'hyd-row-submenu';
      sub.addEventListener('click', (e) => e.stopPropagation());

      const tip = document.createElement('div');
      tip.className = 'hyd-empty-hint';
      tip.textContent =
        item.kind === 'A'
          ? 'Base A del hidráulico. No necesitas crear carpetas; solo vincula el objeto base.'
          : item.kind === 'B'
          ? 'Punta B móvil. Si mueves un Punto separador hacia afuera, B también podrá llegar hasta ese nuevo máximo.'
          : 'Tubo intermedio. Si NO lo vinculas a un Punto separador, queda libre para deslizarse y contraerse en su tramo.';
      sub.appendChild(tip);

      const primary = getPrimaryNode(item);
      if (primary) {
        const grabBtn = document.createElement('button');
        grabBtn.type = 'button';
        grabBtn.className = 'mini-btn hyd-wp-select-btn';
        grabBtn.textContent = 'Mover con Gizmo';
        grabBtn.addEventListener('click', () => {
          selectObject(primary);
          setStatus(`"${nodeLabel(primary)}" seleccionado para mover con el gizmo.`);
        });
        sub.appendChild(grabBtn);
      }
      card.appendChild(sub);
    }

    // Mini panel desplegable con 'v' para Punto / RINT / RINT2
    if (isWp && isPanelOpen) {
      const sub = document.createElement('div');
      sub.className = 'hyd-row-submenu';
      sub.addEventListener('click', (e) => e.stopPropagation());

      const wpRole = normalizeWaypointRole(item.kind);
      const hint = document.createElement('div');
      hint.className = 'hyd-empty-hint';
      hint.textContent =
        wpRole === 'RINT2'
          ? 'Punto libre en el espacio (sin malla 3D). Se encoge adentro del pistón y rota libremente cuando su tramo vinculado sale al máximo.'
          : wpRole === 'RINT'
          ? 'Punto bisagra de 1 eje (sin malla 3D). Se encoge adentro del pistón y rota en su eje cuando su tramo vinculado sale al máximo.'
          : 'Punto separador (sin malla 3D). Al moverlo arrastra lo vinculado, lo de arriba y B, dejando fijos los de abajo.';
      sub.appendChild(hint);

      if (item.handleNode) {
        const grabRow = document.createElement('div');
        grabRow.className = 'hyd-inline-row';
        const grabBtn = document.createElement('button');
        grabBtn.type = 'button';
        grabBtn.className = 'mini-btn hyd-wp-select-btn';
        grabBtn.textContent = 'Mover con Gizmo';
        grabBtn.addEventListener('click', () => {
          selectObject(item.handleNode);
          setStatus(`"${nodeLabel(item.handleNode)}" seleccionado. Muévelo o gíralo con el gizmo.`);
        });
        grabRow.appendChild(grabBtn);
        sub.appendChild(grabRow);
      }

      // Selector de comportamiento: Congelar resto (default) vs Estirar resto
      const modeLbl = document.createElement('div');
      modeLbl.className = 'hyd-mini-lbl';
      modeLbl.textContent = 'Al mover este punto:';
      sub.appendChild(modeLbl);

      const modeSeg = document.createElement('div');
      modeSeg.className = 'hyd-mode-seg';
      const btnFreeze = document.createElement('button');
      btnFreeze.type = 'button';
      btnFreeze.className = `hyd-mode-btn${item.moveMode !== 'stretch' ? ' is-on' : ''}`;
      btnFreeze.textContent = 'Congelar resto';
      btnFreeze.title = 'Solo mueve este punto y sus objetos vinculados; deja libres los intermedios no vinculados.';
      btnFreeze.addEventListener('click', () => {
        item.moveMode = 'freeze';
        markDirty();
        syncPreview();
        render();
      });
      const btnStretch = document.createElement('button');
      btnStretch.type = 'button';
      btnStretch.className = `hyd-mode-btn${item.moveMode === 'stretch' ? ' is-on' : ''}`;
      btnStretch.textContent = 'Estirar resto';
      btnStretch.title = 'Al mover este punto también empuja/jala el resto de la cadena hacia esa dirección.';
      btnStretch.addEventListener('click', () => {
        item.moveMode = 'stretch';
        markDirty();
        syncPreview();
        render();
      });
      modeSeg.append(btnFreeze, btnStretch);
      sub.appendChild(modeSeg);

      if (wpRole === 'RINT') {
        const axRow = document.createElement('div');
        axRow.className = 'hyd-inline-row';
        const lbl = document.createElement('span');
        lbl.className = 'hyd-mini-lbl';
        lbl.textContent = 'Eje RINT:';
        const sel = document.createElement('select');
        sel.className = 'input-select hyd-axis-select';
        [
          ['z', 'Z (Izq/Der)'],
          ['x', 'X (Arr/Aba)'],
          ['y', 'Y (Horiz.)'],
        ].forEach(([val, txt]) => {
          const o = document.createElement('option');
          o.value = val;
          o.textContent = txt;
          if ((item.axisPreset || 'z') === val) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener('change', (e) => {
          e.stopPropagation();
          item.axisPreset = sel.value;
          updateJointAxisFromAngles(item);
          markDirty();
          syncPreview();
        });
        axRow.append(lbl, sel);
        sub.appendChild(axRow);

        const rotRow = document.createElement('div');
        rotRow.className = 'hyd-xyz-row';
        const rl = document.createElement('span');
        rl.className = 'hyd-xyz-lbl';
        rl.textContent = '°';
        const rr = document.createElement('input');
        rr.type = 'range';
        rr.min = '-90';
        rr.max = '90';
        rr.step = '1';
        rr.className = 'hyd-range';
        rr.value = String(item.rotY || 0);
        const rn = document.createElement('input');
        rn.type = 'number';
        rn.min = '-90';
        rn.max = '90';
        rn.className = 'hyd-xyz-num';
        rn.value = String(item.rotY || 0);
        const setAng = (v) => {
          item.rotY = Number(v) || 0;
          rr.value = String(item.rotY);
          rn.value = String(item.rotY);
          updateJointAxisFromAngles(item);
          markDirty();
          syncPreview();
        };
        rr.addEventListener('input', (e) => {
          e.stopPropagation();
          setAng(rr.value);
        });
        rn.addEventListener('change', (e) => {
          e.stopPropagation();
          setAng(rn.value);
        });
        rotRow.append(rl, rr, rn);
        sub.appendChild(rotRow);
      }

      card.appendChild(sub);
    }

    // Mini panel desplegable con 'v' para R / R2 (Puntos vs Modelo + Mover con Gizmo + posición con imán + rotación)
    if (isJoint && isPanelOpen) {
      const sub = document.createElement('div');
      sub.className = 'hyd-row-submenu';
      sub.addEventListener('click', (e) => e.stopPropagation());

      const jTargetNode = getJointTargetNode(_draft, item);
      if (jTargetNode && viewport.scene) {
        const grabBtn = document.createElement('button');
        grabBtn.type = 'button';
        grabBtn.className = 'mini-btn hyd-wp-select-btn';
        grabBtn.textContent = 'Mover con Gizmo';
        grabBtn.addEventListener('click', () => {
          const handle = getOrCreateJointHandle(jTargetNode, item, viewport.scene, { isDraft: true });
          if (handle) {
            selectObject(handle);
            setStatus(`${item.kind} seleccionado — muévelo con el gizmo (sin crear malla 3D).`);
          }
        });
        sub.appendChild(grabBtn);
      }

      // Selector Puntos / Modelo
      const seg = document.createElement('div');
      seg.className = 'hyd-mode-seg';
      const btnPts = document.createElement('button');
      btnPts.type = 'button';
      btnPts.className = `hyd-mode-btn${item.bindMode === 'points' ? ' is-on' : ''}`;
      btnPts.textContent = 'Puntos (A/B)';
      btnPts.addEventListener('click', (e) => {
        e.stopPropagation();
        item.bindMode = 'points';
        const tn = getJointTargetNode(_draft, item);
        if (tn) item.localOffset = applyMagnetPull(item, item.localOffset, tn);
        markDirty();
        syncPreview();
        render();
      });
      const btnMod = document.createElement('button');
      btnMod.type = 'button';
      btnMod.className = `hyd-mode-btn${item.bindMode === 'model' ? ' is-on' : ''}`;
      btnMod.textContent = 'Modelo';
      btnMod.addEventListener('click', (e) => {
        e.stopPropagation();
        item.bindMode = 'model';
        markDirty();
        syncPreview();
        render();
      });
      seg.append(btnPts, btnMod);
      sub.appendChild(seg);

      // Si está en Puntos, elegir A o B
      if (item.bindMode === 'points') {
        const ptRow = document.createElement('div');
        ptRow.className = 'hyd-inline-row';
        const lbl = document.createElement('span');
        lbl.className = 'hyd-mini-lbl';
        lbl.textContent = 'Anclar en:';
        const ptBtns = document.createElement('div');
        ptBtns.className = 'hyd-btn-pair';
        ['A', 'B'].forEach((k) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `hyd-snap-btn${item.targetPoint === k ? ' is-on' : ''}`;
          b.textContent = `Punto ${k}`;
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            item.targetPoint = k;
            const tn = getJointTargetNode(_draft, item);
            if (tn) item.localOffset = applyMagnetPull(item, [0, 0, 0], tn);
            markDirty();
            syncPreview();
            render();
          });
          ptBtns.appendChild(b);
        });
        ptRow.append(lbl, ptBtns);
        sub.appendChild(ptRow);
      }

      // Mover marcador (X/Y/Z) con pequeño jalón magnético automático al centro/puntas
      const targetNode = getJointTargetNode(_draft, item);
      if (item.snapHit) {
        const pill = document.createElement('span');
        pill.className = 'hyd-magnet-pill';
        pill.textContent =
          item.snapHit === 'center'
            ? 'Imán: Centro'
            : item.snapHit === 'tipA'
            ? 'Imán: Punta 1'
            : 'Imán: Punta 2';
        sub.appendChild(pill);
      }

      const xyzGrid = document.createElement('div');
      xyzGrid.className = 'hyd-xyz-grid';
      ['X', 'Y', 'Z'].forEach((axName, axIdx) => {
        const r = document.createElement('div');
        r.className = 'hyd-xyz-row';
        const l = document.createElement('span');
        l.className = 'hyd-xyz-lbl';
        l.textContent = axName;

        const rng = document.createElement('input');
        rng.type = 'range';
        rng.min = '-1.5';
        rng.max = '1.5';
        rng.step = '0.02';
        rng.className = 'hyd-range';
        rng.value = String(item.localOffset[axIdx] || 0);

        const num = document.createElement('input');
        num.type = 'number';
        num.step = '0.05';
        num.className = 'hyd-xyz-num';
        num.value = String(item.localOffset[axIdx] || 0);

        const onVal = (rawVal) => {
          const v = Number(rawVal);
          if (!Number.isFinite(v)) return;
          const next = [...item.localOffset];
          next[axIdx] = v;
          item.localOffset = applyMagnetPull(item, next, targetNode);
          rng.value = String(item.localOffset[axIdx]);
          num.value = String(item.localOffset[axIdx]);
          markDirty();
          syncPreview();
        };
        rng.addEventListener('input', (e) => {
          e.stopPropagation();
          onVal(rng.value);
        });
        rng.addEventListener('change', (e) => {
          e.stopPropagation();
          render();
        });
        num.addEventListener('change', (e) => {
          e.stopPropagation();
          onVal(num.value);
          render();
        });

        r.append(l, rng, num);
        xyzGrid.appendChild(r);
      });
      sub.appendChild(xyzGrid);

      // Si es R, rotar la dirección del círculo 3D verde
      if (item.kind === 'R') {
        const axRow = document.createElement('div');
        axRow.className = 'hyd-inline-row';
        const lbl = document.createElement('span');
        lbl.className = 'hyd-mini-lbl';
        lbl.textContent = 'Plano R:';
        const sel = document.createElement('select');
        sel.className = 'input-select hyd-axis-select';
        [
          ['z', 'Z (Izq/Der)'],
          ['x', 'X (Arr/Aba)'],
          ['y', 'Y (Horiz.)'],
        ].forEach(([val, txt]) => {
          const o = document.createElement('option');
          o.value = val;
          o.textContent = txt;
          if ((item.axisPreset || 'z') === val) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener('change', (e) => {
          e.stopPropagation();
          item.axisPreset = sel.value;
          updateJointAxisFromAngles(item);
          markDirty();
          syncPreview();
        });
        axRow.append(lbl, sel);
        sub.appendChild(axRow);

        const rotRow = document.createElement('div');
        rotRow.className = 'hyd-xyz-row';
        const rl = document.createElement('span');
        rl.className = 'hyd-xyz-lbl';
        rl.textContent = '°';
        const rr = document.createElement('input');
        rr.type = 'range';
        rr.min = '-90';
        rr.max = '90';
        rr.step = '1';
        rr.className = 'hyd-range';
        rr.value = String(item.rotY || 0);
        const rn = document.createElement('input');
        rn.type = 'number';
        rn.min = '-90';
        rn.max = '90';
        rn.className = 'hyd-xyz-num';
        rn.value = String(item.rotY || 0);
        const setAng = (v) => {
          item.rotY = Number(v) || 0;
          rr.value = String(item.rotY);
          rn.value = String(item.rotY);
          updateJointAxisFromAngles(item);
          markDirty();
          syncPreview();
        };
        rr.addEventListener('input', (e) => {
          e.stopPropagation();
          setAng(rr.value);
        });
        rn.addEventListener('change', (e) => {
          e.stopPropagation();
          setAng(rn.value);
        });
        rotRow.append(rl, rr, rn);
        sub.appendChild(rotRow);
      }

      card.appendChild(sub);
    }

    // Submenú hamburguesa (≡) con objetos vinculados, +, Desvincular
    if (item.menuOpen) {
      const menu = document.createElement('div');
      menu.className = 'hyd-row-submenu';
      menu.addEventListener('click', (e) => e.stopPropagation());

      if (item.nodes.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'hyd-empty-hint';
        empty.textContent = 'Ningún objeto vinculado aún.';
        menu.appendChild(empty);
      } else {
        item.nodes.forEach((n, nIdx) => {
          const row = document.createElement('div');
          row.className = 'hyd-linked-item';
          const nm = document.createElement('span');
          nm.className = 'hyd-linked-name';
          nm.textContent = nodeLabel(n);
          const rm = document.createElement('button');
          rm.type = 'button';
          rm.className = 'hyd-mini-icon is-danger';
          rm.textContent = '×';
          rm.title = 'Desvincular este objeto';
          rm.addEventListener('click', () => {
            item.nodes.splice(nIdx, 1);
            markDirty();
            syncPreview();
            render();
          });
          row.append(nm, rm);
          menu.appendChild(row);
        });
      }

      const acts = document.createElement('div');
      acts.className = 'hyd-submenu-actions';
      const addSelBtn = document.createElement('button');
      addSelBtn.type = 'button';
      addSelBtn.className = 'mini-btn hyd-green-btn';
      addSelBtn.textContent = '+ Añadir sel.';
      addSelBtn.addEventListener('click', () => appendSelectedToItem(item));

      const unlinkSelBtn = document.createElement('button');
      unlinkSelBtn.type = 'button';
      unlinkSelBtn.className = 'mini-btn';
      unlinkSelBtn.textContent = 'Desvincular sel.';
      unlinkSelBtn.addEventListener('click', () => unlinkSelectedFromViewport(item));

      acts.append(addSelBtn, unlinkSelBtn);
      menu.appendChild(acts);
      card.appendChild(menu);
    }

    listEl.appendChild(card);
  });

  chainSec.appendChild(listEl);

  // Eje longitudinal y botón para acomodar tubos desordenados entre A y B
  const axRow = document.createElement('div');
  axRow.className = 'hyd-inline-row';
  const axLbl = document.createElement('span');
  axLbl.className = 'hyd-mini-lbl';
  axLbl.textContent = 'Eje:';
  const axSel = document.createElement('select');
  axSel.className = 'input-select hyd-axis-select';
  CONSTRAINT_AXES.forEach((ax) => {
    const opt = document.createElement('option');
    opt.value = ax.id;
    opt.textContent = ax.label;
    if (_draft.axis === ax.id) opt.selected = true;
    axSel.appendChild(opt);
  });
  axSel.addEventListener('change', () => {
    _draft.axis = axSel.value;
    markDirty();
    syncPreview();
  });

  const arrangeBtn = document.createElement('button');
  arrangeBtn.type = 'button';
  arrangeBtn.className = `hyd-arrange-btn${_draft.arrangeStages ? ' is-on' : ''}`;
  arrangeBtn.textContent = _draft.arrangeStages ? 'Alineados ✓' : 'Acomodar';
  arrangeBtn.title = 'Alinear y repartir automáticamente los tubos entre A y B en el orden de la lista';
  arrangeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const built = buildAssemblyDraftFromWizard(_draft);
    if (!built.anchorA || !built.anchorB || built.anchorA === built.anchorB) {
      setStatus('Vincula primero el Punto A y el Punto B para acomodar los tubos.', true);
      return;
    }
    if (built.intermediates.length === 0) {
      setStatus('Agrega al menos un tubo Intermedio para acomodarlo entre A y B.', true);
      return;
    }
    if (!viewport.scene) return;
    _draft.arrangeStages = true;
    applyHydraulicAssembly(built, viewport.scene, {
      isPreview: true,
      preservePositions: true,
      arrangeStages: true,
    });
    // Quitamos la restricción temporal para que puedas seguir moviendo A y B libremente antes de guardar
    removeHydraulicAssembly(viewport.scene, built.rigId);
    markDirty();
    syncPreview();
    render();
    setStatus('Tubos alineados y repartidos entre A y B en el orden de la lista.');
  });

  axRow.append(axLbl, axSel, arrangeBtn);
  chainSec.appendChild(axRow);
  body.appendChild(chainSec);

  // ==================== SECCIÓN 2: LÍMITES (Automático + menú +: Mínimo / Máximo) ====================
  const limSec = document.createElement('div');
  limSec.className = 'hyd-section hyd-limits-sec';
  const safeRange = computeSafeStrokeRange(_draft);

  const limHead = document.createElement('div');
  limHead.className = 'hyd-section-head';
  const limLbl = document.createElement('span');
  limLbl.textContent = 'Límites de recorrido';

  const limActions = document.createElement('div');
  limActions.className = 'hyd-lim-head-actions';

  const autoBtn = document.createElement('button');
  autoBtn.type = 'button';
  autoBtn.className = 'hyd-auto-btn';
  autoBtn.textContent = 'Automático';
  autoBtn.title = 'Calcular automáticamente el Mínimo y Máximo seguros según el largo de los tubos';
  autoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const calc = computeSafeStrokeRange(_draft);
    if (!calc) {
      setStatus('Vincula primero el Punto A y el Punto B para calcular los límites.', true);
      return;
    }
    _draft.limits = [
      { id: `lim_min_${_itemSeq++}`, kind: 'min', value: Number(calc.minDist.toFixed(2)) },
      { id: `lim_max_${_itemSeq++}`, kind: 'max', value: Number(calc.maxDist.toFixed(2)) },
    ];
    markDirty();
    render();
    setStatus(
      calc.fromTubes
        ? `Topes automáticos: Mín ${calc.minDist.toFixed(2)} m · Máx ${calc.maxDist.toFixed(2)} m (sin separarse ni encimarse).`
        : `Topes estimados: Mín ${calc.minDist.toFixed(2)} m · Máx ${calc.maxDist.toFixed(2)} m.`
    );
  });

  const limPlusWrap = document.createElement('div');
  limPlusWrap.className = 'hyd-plus-wrap';
  const limPlusBtn = document.createElement('button');
  limPlusBtn.type = 'button';
  limPlusBtn.className = 'hyd-plus-btn';
  limPlusBtn.textContent = '+';
  limPlusBtn.title = 'Agregar límite Mínimo o Máximo';
  limPlusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    _openDropdown = _openDropdown === 'limit' ? null : 'limit';
    render();
  });
  limPlusWrap.appendChild(limPlusBtn);

  if (_openDropdown === 'limit') {
    const dd = document.createElement('div');
    dd.className = 'hyd-dropdown';
    [
      ['min', 'Mínimo', '#fbbf24'],
      ['max', 'Máximo', '#c084fc'],
    ].forEach(([kind, txt, col]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hyd-dropdown-item';
      const d = document.createElement('span');
      d.className = 'hyd-dd-dot';
      d.style.background = col;
      b.append(d, txt);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        _openDropdown = null;
        _draft.limits = _draft.limits.filter((l) => l.kind !== kind);
        _draft.limits.push({ id: `lim_${kind}_${_itemSeq++}`, kind, value: null });
        markDirty();
        render();
      });
      dd.appendChild(b);
    });
    limPlusWrap.appendChild(dd);
  }

  limActions.append(autoBtn, limPlusWrap);
  limHead.append(limLbl, limActions);
  limSec.appendChild(limHead);

  if (_draft.limits.length === 0) {
    const hint = document.createElement('div');
    hint.className = 'hyd-empty-hint';
    hint.textContent = 'Pulsa "Automático" para calcular Mín y Máx sin que se separen los tubos, o "+" para fijarlos a mano.';
    limSec.appendChild(hint);
  } else {
    _draft.limits.forEach((lim) => {
      const row = document.createElement('div');
      row.className = 'hyd-row-main';

      const bdg = document.createElement('span');
      bdg.className = `hyd-slot-badge ${lim.kind === 'min' ? 'is-lim-min' : 'is-lim-max'}`;
      bdg.textContent = lim.kind === 'min' ? 'Mín' : 'Máx';

      const valEl = document.createElement('span');
      valEl.className = `hyd-slot-name${Number.isFinite(lim.value) ? '' : ' is-empty'}`;
      if (Number.isFinite(lim.value)) {
        const num = document.createElement('input');
        num.type = 'number';
        num.step = '0.05';
        num.min = '0';
        num.className = 'hyd-lim-num-inline';
        num.value = String(Number(lim.value).toFixed(2));
        num.addEventListener('change', () => {
          const parsed = Number(num.value);
          if (Number.isFinite(parsed) && parsed >= 0) {
            if (safeRange?.fromTubes && lim.kind === 'max' && parsed > safeRange.maxDist + 0.01) {
              lim.value = Number(safeRange.maxDist.toFixed(2));
              num.value = lim.value.toFixed(2);
              setStatus(`Máximo ajustado a ${lim.value.toFixed(2)} m para que los tubos no se separen.`);
            } else if (safeRange?.fromTubes && lim.kind === 'min' && parsed < safeRange.minDist - 0.01) {
              lim.value = Number(safeRange.minDist.toFixed(2));
              num.value = lim.value.toFixed(2);
              setStatus(`Mínimo ajustado a ${lim.value.toFixed(2)} m para que los tubos no se metan de más.`);
            } else {
              lim.value = parsed;
            }
            markDirty();
          }
        });
        valEl.appendChild(num);
      } else {
        valEl.textContent = 'Mueve y vincula';
      }

      const capBtn = document.createElement('button');
      capBtn.type = 'button';
      capBtn.className = 'hyd-bind-btn';
      capBtn.textContent = 'Vincular';
      capBtn.title = 'Guardar la distancia actual como este límite';
      capBtn.addEventListener('click', () => {
        const cur = computeCurrentDist(_draft);
        if (cur === null) {
          setStatus('Primero vincula el Punto A y el Punto B para capturar el límite.', true);
          return;
        }
        let nextVal = Number(cur.toFixed(2));
        if (safeRange?.fromTubes && lim.kind === 'max' && nextVal > safeRange.maxDist + 0.01) {
          nextVal = Number(safeRange.maxDist.toFixed(2));
          setStatus(`Máximo limitado a ${nextVal.toFixed(2)} m según el largo real de tus tubos.`);
        } else if (safeRange?.fromTubes && lim.kind === 'min' && nextVal < safeRange.minDist - 0.01) {
          nextVal = Number(safeRange.minDist.toFixed(2));
          setStatus(`Mínimo limitado a ${nextVal.toFixed(2)} m para que no se metan demasiado.`);
        } else {
          setStatus(`Límite ${lim.kind === 'min' ? 'mínimo' : 'máximo'} guardado en ${nextVal} m.`);
        }
        lim.value = nextVal;
        markDirty();
        render();
      });

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'hyd-mini-icon is-danger';
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', () => {
        _draft.limits = _draft.limits.filter((item) => item.id !== lim.id);
        markDirty();
        render();
      });

      row.append(bdg, valEl, capBtn, rmBtn);
      limSec.appendChild(row);
    });
  }

  const distRow = document.createElement('div');
  distRow.className = 'hyd-dist-row';
  const dLabel = document.createElement('span');
  dLabel.textContent = 'Distancia actual:';
  const dVal = document.createElement('span');
  dVal.className = 'hyd-live-dist';
  const curD = computeCurrentDist(_draft);
  dVal.textContent = curD === null ? '—' : `${curD.toFixed(2)} m`;
  distRow.append(dLabel, dVal);
  limSec.appendChild(distRow);

  if (safeRange?.fromTubes) {
    const safeRow = document.createElement('div');
    safeRow.className = 'hyd-safe-range';
    safeRow.textContent = `Rango seguro tubos: ${safeRange.minDist.toFixed(2)} – ${safeRange.maxDist.toFixed(2)} m`;
    limSec.appendChild(safeRow);
  }

  body.appendChild(limSec);

  // Pie de ventana integrado con Cancelar y Guardar (sin botón flotante aparte)
  const foot = document.createElement('div');
  foot.className = 'hyd-foot';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'action-btn hyd-cancel-btn';
  cancelBtn.textContent = 'Cancelar';
  cancelBtn.addEventListener('click', () => closeHydraulicWizard({ save: false }));

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'action-btn hyd-save-btn';
  saveBtn.textContent = 'Guardar';
  saveBtn.addEventListener('click', () => closeHydraulicWizard({ save: true }));

  foot.append(cancelBtn, saveBtn);
  panel.append(body, foot);
  scrolls.forEach((q, i) => {
    const node = panel.querySelector(q);
    if (node) node.scrollTop = saved[i];
  });

  if (!_distTimer) {
    _distTimer = setInterval(updateLiveDistReadouts, 180);
  }
}

export function openHydraulicWizard({ assembly = null, preset = null, onChanged = null } = {}) {
  _onChanged = onChanged || _onChanged;
  _minimized = false;
  _openDropdown = null;
  _savedSnapshot.clear();

  if (assembly) {
    const backupMiddle = [
      ...assembly.intermediates.map((m) => ({
        order: Number.isInteger(m.stageIndex) ? m.stageIndex : 0,
        entry: { kind: 'M', node: m.node },
      })),
      ...(assembly.waypoints || []).map((w) => {
        const r = normalizeWaypointRole(w.role);
        return {
          order: Number.isInteger(w.stageIndex) ? w.stageIndex : 0,
          entry: { kind: r, node: w.node, wp: { ...w, role: r } },
        };
      }),
    ]
      .sort((a, b) => a.order - b.order)
      .map((x) => x.entry);

    _originalRigBackup = {
      rigId: assembly.rigId,
      name: assembly.name,
      anchorA: assembly.anchorA,
      intermediates: assembly.intermediates.map((m) => m.node).filter(Boolean),
      waypoints: (assembly.waypoints || []).map((w) => ({ ...w, role: normalizeWaypointRole(w.role) })),
      chainOrder: [
        ...(assembly.anchorA ? [{ kind: 'A', node: assembly.anchorA }] : []),
        ...backupMiddle,
        ...(assembly.anchorB ? [{ kind: 'B', node: assembly.anchorB }] : []),
      ],
      anchorB: assembly.anchorB,
      joints: assembly.joints.map((j) => ({ ...j })),
      useMinDist: Boolean(assembly.useMinDist),
      minDist: assembly.minDist,
      useMaxDist: Boolean(assembly.useMaxDist),
      maxDist: assembly.maxDist,
      enforceStroke: assembly.enforceStroke !== false,
      axis: assembly.axis || '+y',
    };

    const middleEntries = [
      ...assembly.intermediates.map((m) => ({
        order: Number.isInteger(m.stageIndex) ? m.stageIndex : 0,
        item: createChainItem('M', { nodes: m?.node ? [m.node] : [] }),
      })),
      ...(assembly.waypoints || []).map((w) => {
        const wpRole = normalizeWaypointRole(w.role);
        const linkedNodes = Array.isArray(w.linkedTargets)
          ? w.linkedTargets.filter((n) => n && n !== w.node)
          : [];
        return {
          order: Number.isInteger(w.stageIndex) ? w.stageIndex : 0,
          item: createChainItem(wpRole, {
            id: w.id,
            handleNode: w.node,
            nodes: linkedNodes,
            moveMode: w.moveMode === 'stretch' ? 'stretch' : 'freeze',
            axisDir: w.axisDir,
            localOffset: w.localOffset,
            markerRadius: w.markerRadius,
          }),
        };
      }),
    ].sort((a, b) => a.order - b.order);

    const items = [
      createChainItem('A', { nodes: assembly.anchorA ? [assembly.anchorA] : [] }),
      ...middleEntries.map((e) => e.item),
      createChainItem('B', { nodes: assembly.anchorB ? [assembly.anchorB] : [] }),
      ...assembly.joints.map((j) => {
        const isA = j.node === assembly.anchorA;
        const isB = j.node === assembly.anchorB;
        return createChainItem(j.type === 'R2' ? 'R2' : 'R', {
          id: j.id,
          nodes: j.node ? [j.node] : [],
          bindMode: isA || isB ? 'points' : 'model',
          targetPoint: isA ? 'A' : 'B',
          localOffset: j.localOffset,
          axisDir: j.axisDir,
          snapMode: j.snapMode,
          markerRadius: j.markerRadius,
        });
      }),
    ];
    const limits = [];
    if (assembly.useMinDist) limits.push({ id: `lim_min_${_itemSeq++}`, kind: 'min', value: assembly.minDist });
    if (assembly.useMaxDist) limits.push({ id: `lim_max_${_itemSeq++}`, kind: 'max', value: assembly.maxDist });

    _draft = {
      rigId: assembly.rigId,
      name: assembly.name,
      items,
      limits,
      enforceStroke: assembly.enforceStroke !== false,
      axis: assembly.axis || '+y',
      arrangeStages: false,
      activeItemId: items[0]?.id || null,
      isDirty: false,
    };
  } else {
    _originalRigBackup = null;
    const presetSpec = HYDRAULIC_PRESETS.find((p) => p.id === preset) || null;
    // Sin auto-vincular nada: A y B empiezan vacíos hasta que el usuario seleccione y pulse Vincular
    const itemA = createChainItem('A');
    const itemB = createChainItem('B');
    const presetJoints = (presetSpec?.joints || []).map((j) =>
      createChainItem(j.kind, { bindMode: 'points', targetPoint: j.targetPoint })
    );
    const wpCounts = { P: 0, RINT: 0, RINT2: 0 };
    const presetWaypoints = (presetSpec?.waypoints || []).map((wp) => {
      const role = normalizeWaypointRole(wp.role);
      wpCounts[role] = (wpCounts[role] || 0) + 1;
      const wpLabel = role === 'P' ? `Punto ${wpCounts[role]}` : `${role} ${wpCounts[role]}`;
      const handle = spawnWaypointHandle(role, wpLabel);
      const axisPreset = wp.axisPreset || 'z';
      const item = createChainItem(role, {
        handleNode: handle,
        panelOpen: false,
        moveMode: wp.moveMode === 'stretch' ? 'stretch' : role === 'P' ? 'stretch' : 'freeze',
        axisPreset,
      });
      if (role === 'RINT') updateJointAxisFromAngles(item);
      return item;
    });
    const num = _rigSeq++;
    const baseName = presetSpec?.defaultName ? `${presetSpec.defaultName} ${num}` : `Hidráulico ${num}`;
    _draft = {
      rigId: `hyd_${Date.now().toString(36)}_${num}`,
      name: baseName,
      items: [itemA, ...presetWaypoints, itemB, ...presetJoints],
      limits: [],
      enforceStroke: true,
      axis: '+y',
      arrangeStages: false,
      activeItemId: itemA.id,
      isDirty: false,
    };
  }

  setJointHandleChangeCallback(({ jointRef, isDraft }) => {
    if (!_draft || !isDraft || !jointRef?.id) return;
    const item = (_draft.items || []).find((it) => it.id === jointRef.id);
    if (!item) return;
    if (Array.isArray(jointRef.localOffset)) item.localOffset = [...jointRef.localOffset];
    if (Array.isArray(jointRef.axisDir)) item.axisDir = [...jointRef.axisDir];
    markDirty();
    syncPreview();
  });

  captureDraftTransforms(_draft);
  render();
  syncPreview();
}

export function closeHydraulicWizard({ save = false } = {}) {
  if (!_draft) return;
  const activeRigId = _draft.rigId;

  if (save) {
    const built = buildAssemblyDraftFromWizard(_draft);
    if (!built.anchorA || !built.anchorB || built.anchorA === built.anchorB) {
      setStatus('Vincula dos objetos distintos para el Punto A y el Punto B antes de guardar.', true);
      return;
    }

    // Solo anidar grupos extra de A / B / M (NO los puntos P / RINT / RINT2, que usan linkedTargets explícitos)
    for (const grp of built.multiGroups) {
      for (const extra of grp.extras) {
        reparentPreserveWorld(extra, grp.primary);
      }
    }

    applyHydraulicAssembly(built, viewport.scene, {
      isPreview: false,
      preservePositions: true,
      arrangeStages: Boolean(_draft.arrangeStages),
    });
    _spawnedWaypointNodes.clear();
    renderObjectList();
    history._hooks.onProjectDirty?.();
    void history._hooks.saveCurrentProject?.({ silent: true, fast: true });
    setStatus(
      _draft.arrangeStages
        ? `Restricción "${_draft.name}" guardada con tubos alineados entre A y B.`
        : `Restricción "${_draft.name}" guardada en su lugar.`
    );
  } else {
    removeHydraulicAssembly(viewport.scene, activeRigId);
    for (const wpNode of [..._spawnedWaypointNodes]) {
      removeSpawnedWaypointHandle(wpNode);
    }
    _spawnedWaypointNodes.clear();
    if (_originalRigBackup) {
      applyHydraulicAssembly(_originalRigBackup, viewport.scene, { isPreview: false, preservePositions: true });
    }
    restoreSnapshots();
    if (viewport.scene) evaluateSceneConstraints(viewport.scene);
    setStatus('Cambios del asistente descartados.');
  }

  _draft = null;
  _originalRigBackup = null;
  _openDropdown = null;
  _savedSnapshot.clear();
  _spawnedWaypointNodes.clear();
  setJointHandleChangeCallback(null);
  clearJointHandles(viewport.scene);
  if (sceneStore.selected?.isHydraulicJointHandle) {
    selectObject(null);
  }
  setConstraintPreviewDraft(null);
  if (_distTimer) {
    clearInterval(_distTimer);
    _distTimer = null;
  }
  render();
  markViewportDirty(6);
  if (typeof _onChanged === 'function') _onChanged();
}

export function isHydraulicWizardOpen() {
  return Boolean(_draft);
}
