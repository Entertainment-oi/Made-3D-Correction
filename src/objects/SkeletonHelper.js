import { Object3D } from '../core/Object3D.js';
import { Mesh } from './Mesh.js';
import { Geometry } from '../geometry/Geometry.js';
import { BasicMaterial } from '../materials/BuiltinMaterials.js';
import { Color } from '../math/Color.js';
import { Vec3 } from '../math/Vec3.js';
import { Quat } from '../math/Quat.js';
import { pointSegment2D } from '../core/raycast.js';
import {
  isIkBone,
  getIkBoneColor,
  collectIkRootNodes,
  getChainPoleWorldPosition,
} from './rigging/ikSolver.js';

const _v1 = new Vec3(), _v2 = new Vec3(), _v3 = new Vec3();
const _p1 = new Vec3(), _p2 = new Vec3();
const _wPos = new Vec3(), _wQuat = new Quat(), _wScale = new Vec3();
const _axX = new Vec3(), _axY = new Vec3(), _axZ = new Vec3();
const _ORANGE_ACTIVE = '#ffaa40';
const _HOT = '#ffd60a';
const _clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function getBoneWorldBasis(bone, posOut, xOut, yOut, zOut) {
  bone.matrixWorld.decompose(posOut, _wQuat, _wScale);
  _wQuat.normalize();
  xOut.set(1, 0, 0).applyQuaternion(_wQuat).normalize();
  yOut.set(0, 1, 0).applyQuaternion(_wQuat).normalize();
  zOut.set(0, 0, 1).applyQuaternion(_wQuat).normalize();
}

function collectIkChainMap(target, bones, sceneRoot) {
  const byBone = new Map();
  const chains = [];
  const seenChain = new Set();
  const addFromRoot = (root) => {
    if (!root) return;
    for (const r of collectIkRootNodes(root)) {
      const list = r?.userData?.ikRig?.chains;
      if (!Array.isArray(list)) continue;
      for (const ch of list) {
        if (!ch || seenChain.has(ch)) continue;
        seenChain.add(ch);
        chains.push({ chain: ch, root: r });
        if (ch.type === 'fabrik' && Array.isArray(ch.bones)) {
          for (let bi = 0; bi < ch.bones.length; bi++) {
            const cb = ch.bones[bi];
            if (!cb) continue;
            const role = bi === ch.bones.length - 1 ? 'effector' : bi === 0 ? 'customRoot' : 'customMid';
            byBone.set(cb, { chain: ch, root: r, role, boneIndex: bi });
          }
        } else {
          if (ch.upper) byBone.set(ch.upper, { chain: ch, root: r, role: 'upper' });
          if (ch.mid) byBone.set(ch.mid, { chain: ch, root: r, role: 'pole' });
          if (ch.end) byBone.set(ch.end, { chain: ch, root: r, role: 'effector' });
        }
      }
    }
  };
  if (sceneRoot) addFromRoot(sceneRoot);
  const targets = Array.isArray(target) ? target : target ? [target] : [];
  for (const t of targets) {
    let p = t;
    while (p) {
      if (p.userData?.ikRig) addFromRoot(p);
      p = p.parent;
    }
  }
  for (const b of bones) {
    if (!isIkBone(b)) continue;
    let p = b.parent;
    while (p) {
      if (p.userData?.ikRig) {
        addFromRoot(p);
        break;
      }
      p = p.parent;
    }
  }
  return { byBone, chains };
}

function pushLoopEdges(edges, pts, closed = true) {
  const n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    edges.push([a[0], a[1], a[2], b[0], b[1], b[2]]);
  }
}

function getRigifyColor(bone, active = false, hovered = false, fallback = '#f5a623') {
  if (active) return '#38f2ff';
  if (hovered) return _HOT;
  if (!isIkBone(bone)) return fallback;
  const side = String(bone.userData?.ikSide || '').toUpperCase();
  if (side === 'L') return '#48b4ff';
  if (side === 'R') return '#f46b60';
  const role = bone.userData?.ikRole || '';
  if (role === 'customRoot') return '#48b4ff';
  if (role === 'customMid') return '#f46b60';
  if (role === 'customBone') return '#94a3b8';
  return '#f5a623';
}

function pushEllipseArc(edges, rx, rz, segs, aStart, aEnd, ptFn, yOff = 0, closed = false) {
  const pts = [];
  const count = closed ? segs : segs + 1;
  for (let i = 0; i < count; i++) {
    const t = closed ? i / segs : i / Math.max(1, segs);
    const a = aStart + (aEnd - aStart) * t;
    pts.push(ptFn(Math.cos(a) * rx, yOff, Math.sin(a) * rz));
  }
  pushLoopEdges(edges, pts, closed);
  return pts;
}

function pushCircleLoop(edges, cx, cy, cz, rx, rz, segs, ptFn, yOff = 0) {
  return pushEllipseArc(edges, rx, rz, segs, 0, Math.PI * 2, ptFn, yOff, true);
}

function pushRoundedRectLoop(edges, hw, hd, rad, ptFn, yOff = 0, cornerSegs = 4) {
  const r = Math.min(rad, hw * 0.85, hd * 0.85);
  const cx = hw - r;
  const cz = hd - r;
  const corners = [
    [cx, cz, 0, Math.PI * 0.5],
    [-cx, cz, Math.PI * 0.5, Math.PI],
    [-cx, -cz, Math.PI, Math.PI * 1.5],
    [cx, -cz, Math.PI * 1.5, Math.PI * 2],
  ];
  const pts = [];
  for (const [ox, oz, a0, a1] of corners) {
    for (let i = 0; i <= cornerSegs; i++) {
      const a = a0 + ((a1 - a0) * i) / cornerSegs;
      pts.push(ptFn(ox + Math.cos(a) * r, yOff, oz + Math.sin(a) * r));
    }
  }
  pushLoopEdges(edges, pts, true);
  return pts;
}

function pushRootArrowRing(edges, ptFn, yOff, s) {
  const rInner = 0.38 * s;
  const rNeck = 0.49 * s;
  const rWing = 0.47 * s;
  const rTip = 0.65 * s;
  const halfNeck = 0.052 * s;
  const halfWing = 0.128 * s;
  const gapAng = Math.asin(Math.min(0.95, halfNeck / rInner));
  const arcSegs = 8;
  const outline = [];
  for (let dir = 0; dir < 4; dir++) {
    const base = dir * (Math.PI * 0.5);
    const fx = Math.cos(base);
    const fz = Math.sin(base);
    const rx = -fz;
    const rz = fx;
    outline.push(ptFn(fx * rNeck - rx * halfNeck, yOff, fz * rNeck - rz * halfNeck));
    outline.push(ptFn(fx * rWing - rx * halfWing, yOff, fz * rWing - rz * halfWing));
    outline.push(ptFn(fx * rTip, yOff, fz * rTip));
    outline.push(ptFn(fx * rWing + rx * halfWing, yOff, fz * rWing + rz * halfWing));
    outline.push(ptFn(fx * rNeck + rx * halfNeck, yOff, fz * rNeck + rz * halfNeck));
    const a0 = base + gapAng;
    const a1 = base + Math.PI * 0.5 - gapAng;
    for (let i = 0; i <= arcSegs; i++) {
      const a = a0 + ((a1 - a0) * i) / arcSegs;
      outline.push(ptFn(Math.cos(a) * rInner, yOff, Math.sin(a) * rInner));
    }
  }
  pushLoopEdges(edges, outline, true);

  // Anillo interior de brújula + muesca frontal (+Z) para leer la orientación en el piso
  pushCircleLoop(edges, 0, 0, 0, rInner * 0.72, rInner * 0.72, 24, ptFn, yOff);
  const fzTip = rInner * 0.90;
  const fzBase = rInner * 0.72;
  const fSpread = 0.055 * s;
  const pL = ptFn(-fSpread, yOff, fzBase);
  const pT = ptFn(0, yOff, fzTip);
  const pR = ptFn(fSpread, yOff, fzBase);
  edges.push([pL[0], pL[1], pL[2], pT[0], pT[1], pT[2]]);
  edges.push([pR[0], pR[1], pR[2], pT[0], pT[1], pT[2]]);
}

function buildIkControllerWidget3D(bone, chainEntry, rigScale, headMap) {
  if (!isIkBone(bone) || bone.userData?.ikRole === 'twist' || bone.userData?.pickable === false) {
    return { edges: [], polePoint: null };
  }
  const edges = [];
  const ikId = bone.userData?.ikId || '';
  const ikRole = bone.userData?.ikRole || '';
  const chainId = bone.userData?.ikChainId || chainEntry?.chain?.id || '';
  const isLeg = String(chainId).startsWith('leg');
  const s = Math.max(0.25, rigScale);

  getBoneWorldBasis(bone, _wPos, _axX, _axY, _axZ);
  const hp = headMap.get(bone);
  const cx = hp ? hp[0] : _wPos.x;
  const cy = hp ? hp[1] : _wPos.y;
  const cz = hp ? hp[2] : _wPos.z;

  const pt = (dx, dy, dz, bx = _axX, by = _axY, bz = _axZ) => [
    cx + bx.x * dx + by.x * dy + bz.x * dz,
    cy + bx.y * dx + by.y * dy + bz.y * dz,
    cz + bx.z * dx + by.z * dy + bz.z * dz,
  ];

  // Pelvis / Espalda / Pecho: contornos curvos estilo Blender Rigify
  if (ikRole === 'spine') {
    const isPelvis = ikId === 'pelvis' || !(bone.parent && isIkBone(bone.parent));
    const isChest = ikId === 'chest';

    if (isPelvis) {
      // 1) Gran controlador de raíz en el suelo (anillo + brújula + 4 flechas ensanchadas tipo Rigify)
      const rootQuat = _wQuat;
      let rootY = 0.008;
      if (chainEntry?.root) {
        chainEntry.root.updateWorldMatrix(true, false);
        chainEntry.root.matrixWorld.decompose(_v3, rootQuat, _wScale);
        rootQuat.normalize();
        rootY = _v3.y + 0.008;
      } else {
        rootQuat.identity();
      }
      const rxVec = new Vec3(1, 0, 0).applyQuaternion(rootQuat).normalize();
      const ryVec = new Vec3(0, 1, 0).applyQuaternion(rootQuat).normalize();
      const rzVec = new Vec3(0, 0, 1).applyQuaternion(rootQuat).normalize();
      const rPt = (dx, dy, dz) => [
        cx + rxVec.x * dx + ryVec.x * dy + rzVec.x * dz,
        rootY + rxVec.y * dx + ryVec.y * dy + rzVec.y * dz,
        cz + rxVec.z * dx + ryVec.z * dy + rzVec.z * dz,
      ];
      pushRootArrowRing(edges, rPt, 0, s);

      // 2) Jaula/silla pélvica redondeada con inclinación ergonómica y flechas laterales
      const hw = 0.205 * s;
      const hd = 0.142 * s;
      const topY = 0.048 * s;
      const botY = -0.105 * s;
      const segs = 20;
      const topLoop = [];
      const botLoop = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const sq = 1 + 0.08 * Math.cos(a * 4);
        const dip = -0.018 * s * Math.cos(a * 2);
        topLoop.push(pt(ca * hw * sq, topY + dip, sa * hd * sq));
        botLoop.push(pt(ca * hw * 1.05 * sq, botY - dip * 0.65, sa * hd * 1.04 * sq));
      }
      pushLoopEdges(edges, topLoop, true);
      pushLoopEdges(edges, botLoop, true);
      for (const idx of [0, 5, 10, 15]) {
        edges.push([topLoop[idx][0], topLoop[idx][1], topLoop[idx][2], botLoop[idx][0], botLoop[idx][1], botLoop[idx][2]]);
      }
      // Pequeñas flechas hacia abajo en los costados (estilo Rigify Hips)
      for (const side of [-1, 1]) {
        const sx = side * hw * 1.06;
        const sTop = pt(sx, botY * 0.92, 0);
        const sTip = pt(sx, botY - 0.072 * s, 0);
        const sW1 = pt(sx, botY - 0.032 * s, -0.028 * s);
        const sW2 = pt(sx, botY - 0.032 * s, 0.028 * s);
        edges.push([sTop[0], sTop[1], sTop[2], sTip[0], sTip[1], sTip[2]]);
        edges.push([sW1[0], sW1[1], sW1[2], sTip[0], sTip[1], sTip[2]]);
        edges.push([sW2[0], sW2[1], sW2[2], sTip[0], sTip[1], sTip[2]]);
      }
      // Puntero frontal
      const f0 = pt(-0.045 * s, (topY + botY) * 0.48, hd * 1.06);
      const f1 = pt(0.045 * s, (topY + botY) * 0.48, hd * 1.06);
      const fTip = pt(0, (topY + botY) * 0.48, hd * 1.34);
      edges.push([f0[0], f0[1], f0[2], fTip[0], fTip[1], fTip[2]]);
      edges.push([f1[0], f1[1], f1[2], fTip[0], fTip[1], fTip[2]]);
      return { edges, polePoint: null };
    }

    if (isChest) {
      // Aro torácico ancho + yugo pectoral curvado estilo Rigify
      const rx = 0.215 * s;
      const rz = 0.142 * s;
      const lowLoop = pushCircleLoop(edges, cx, cy, cz, rx, rz, 20, pt, -0.035 * s);
      const highLoop = [];
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const arch = 0.022 * s * Math.sin(a);
        highLoop.push(pt(Math.cos(a) * rx * 0.90, 0.082 * s + Math.abs(Math.cos(a)) * 0.016 * s - arch * 0.35, Math.sin(a) * rz * 0.80));
      }
      pushLoopEdges(edges, highLoop, true);
      // Costillas verticales frontal, trasera y laterales
      for (const idx of [0, 5, 10, 15]) {
        edges.push([lowLoop[idx][0], lowLoop[idx][1], lowLoop[idx][2], highLoop[idx][0], highLoop[idx][1], highLoop[idx][2]]);
      }
      // Puntero esternal frontal
      const f0 = pt(-rx * 0.16, -0.035 * s, rz * 0.98);
      const fTip = pt(0, -0.035 * s, rz * 1.34);
      const f1 = pt(rx * 0.16, -0.035 * s, rz * 0.98);
      edges.push([f0[0], f0[1], f0[2], fTip[0], fTip[1], fTip[2]]);
      edges.push([f1[0], f1[1], f1[2], fTip[0], fTip[1], fTip[2]]);
      return { edges, polePoint: null };
    }

    // Cintura / espalda media: cinturón redondeado con asas laterales y rombo frontal
    const rx = 0.165 * s;
    const rz = 0.118 * s;
    pushCircleLoop(edges, cx, cy, cz, rx, rz, 20, pt, 0);
    for (const side of [-1, 1]) {
      const a = pt(side * rx, 0, 0);
      const b = pt(side * rx * 1.18, 0, 0);
      edges.push([a[0], a[1], a[2], b[0], b[1], b[2]]);
    }
    const f0 = pt(-rx * 0.18, 0, rz * 0.98);
    const fTip = pt(0, 0, rz * 1.36);
    const f1 = pt(rx * 0.18, 0, rz * 0.98);
    edges.push([f0[0], f0[1], f0[2], fTip[0], fTip[1], fTip[2]]);
    edges.push([f1[0], f1[1], f1[2], fTip[0], fTip[1], fTip[2]]);
    return { edges, polePoint: null };
  }

  // Cabeza: halo flotante estilo Blender Rigify encima de la coronilla + collarín + mira de mirada frontal
  if (ikRole === 'head') {
    const offY = 0.258 * s;
    const rx = 0.118 * s;
    const rz = 0.128 * s;
    pushCircleLoop(edges, cx, cy, cz, rx, rz, 20, pt, offY);
    pushCircleLoop(edges, cx, cy, cz, 0.078 * s, 0.084 * s, 16, pt, -0.014 * s);
    // Arcos laterales de las sienes conectando base y halo
    for (const side of [-1, 1]) {
      const arc = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        const a = t * Math.PI * 0.5;
        arc.push(pt(side * (0.078 + Math.sin(a) * 0.068) * s, (-0.01 + t * 0.268) * s, 0.008 * s));
      }
      pushLoopEdges(edges, arc, false);
    }
    // Flecha frontal del halo de cabeza
    const v0 = pt(-rx * 0.24, offY, rz * 0.97);
    const vTip = pt(0, offY, rz * 1.40);
    const v1 = pt(rx * 0.24, offY, rz * 0.97);
    edges.push([v0[0], v0[1], v0[2], vTip[0], vTip[1], vTip[2]]);
    edges.push([v1[0], v1[1], v1[2], vTip[0], vTip[1], vTip[2]]);
    // Pequeña mira binocular de mirada flotante frente al visor (estilo Rigify gaze target)
    const gz = 0.275 * s;
    const gy = 0.118 * s;
    const gx = 0.036 * s;
    const er = 0.019 * s;
    for (const side of [-1, 1]) {
      const eyeRing = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        eyeRing.push(pt(side * gx + Math.cos(a) * er, gy + Math.sin(a) * er, gz));
      }
      pushLoopEdges(edges, eyeRing, true);
    }
    const bridgeL = pt(-gx + er, gy, gz);
    const bridgeR = pt(gx - er, gy, gz);
    edges.push([bridgeL[0], bridgeL[1], bridgeL[2], bridgeR[0], bridgeR[1], bridgeR[2]]);
    return { edges, polePoint: null };
  }

  // Pies (efector de pierna): control foot-roll completo estilo Blender Rigify orientado al piso
  if (ikRole === 'effector' && isLeg) {
    const rootQuat = _wQuat;
    if (chainEntry?.root) {
      chainEntry.root.updateWorldMatrix(true, false);
      chainEntry.root.matrixWorld.decompose(_v3, rootQuat, _wScale);
      rootQuat.normalize();
    } else {
      rootQuat.identity();
    }
    const rxVec = new Vec3(1, 0, 0).applyQuaternion(rootQuat).normalize();
    const ryVec = new Vec3(0, 1, 0).applyQuaternion(rootQuat).normalize();
    const rzVec = new Vec3(0, 0, 1).applyQuaternion(rootQuat).normalize();
    const fFwd = _axZ.clone().addScaledVector(ryVec, -_axZ.dot(ryVec));
    if (fFwd.lengthSq() > 1e-4) fFwd.normalize();
    else fFwd.copy(rzVec);
    const fRight = new Vec3().crossVectors(ryVec, fFwd);
    if (fRight.lengthSq() > 1e-4) fRight.normalize();
    else fRight.copy(rxVec);

    const fPt = (dx, dy, dz) => [
      cx + fRight.x * dx + ryVec.x * dy + fFwd.x * dz,
      cy + fRight.y * dx + ryVec.y * dy + fFwd.y * dz,
      cz + fRight.z * dx + ryVec.z * dy + fFwd.z * dz,
    ];
    const hw = 0.068 * s;
    const tw = 0.082 * s;
    const heelZ = -0.076 * s;
    const ballZ = 0.092 * s;
    const toeZ = 0.172 * s;
    const soleY = -0.066 * s;
    const topY = 0.044 * s;

    const sole = [
      fPt(-hw * 0.85, soleY, heelZ),
      fPt(hw * 0.85, soleY, heelZ),
      fPt(tw, soleY, ballZ),
      fPt(tw * 0.72, soleY, toeZ),
      fPt(-tw * 0.72, soleY, toeZ),
      fPt(-tw, soleY, ballZ),
    ];
    pushLoopEdges(edges, sole, true);
    // Línea de flexión del metatarso (ball roll crease)
    edges.push([sole[2][0], sole[2][1], sole[2][2], sole[5][0], sole[5][1], sole[5][2]]);
    // Punta frontal de dirección en la suela
    const tL = fPt(-0.026 * s, soleY, toeZ);
    const tR = fPt(0.026 * s, soleY, toeZ);
    const tTip = fPt(0, soleY, toeZ + 0.048 * s);
    edges.push([tL[0], tL[1], tL[2], tTip[0], tTip[1], tTip[2]]);
    edges.push([tR[0], tR[1], tR[2], tTip[0], tTip[1], tTip[2]]);

    // Caja envolvente redondeada sobre el empeine
    const cageTop = [
      fPt(-hw * 0.90, topY, heelZ * 0.92),
      fPt(hw * 0.90, topY, heelZ * 0.92),
      fPt(hw * 1.02, topY * 0.92, ballZ),
      fPt(-hw * 1.02, topY * 0.92, ballZ),
    ];
    pushLoopEdges(edges, cageTop, true);
    edges.push([sole[0][0], sole[0][1], sole[0][2], cageTop[0][0], cageTop[0][1], cageTop[0][2]]);
    edges.push([sole[1][0], sole[1][1], sole[1][2], cageTop[1][0], cageTop[1][1], cageTop[1][2]]);
    edges.push([sole[2][0], sole[2][1], sole[2][2], cageTop[2][0], cageTop[2][1], cageTop[2][2]]);
    edges.push([sole[5][0], sole[5][1], sole[5][2], cageTop[3][0], cageTop[3][1], cageTop[3][2]]);
    // Aro de tobillo estilo Rigify
    const ankleRing = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ankleRing.push(fPt(Math.cos(a) * 0.062 * s, 0.014 * s, Math.sin(a) * 0.062 * s));
    }
    pushLoopEdges(edges, ankleRing, true);
    // Espolón trasero de control de talón (heel-roll loop)
    const heelLoop = [
      fPt(-0.042 * s, soleY + 0.028 * s, heelZ),
      fPt(-0.036 * s, soleY + 0.038 * s, heelZ - 0.048 * s),
      fPt(0.036 * s, soleY + 0.038 * s, heelZ - 0.048 * s),
      fPt(0.042 * s, soleY + 0.028 * s, heelZ),
    ];
    pushLoopEdges(edges, heelLoop, false);
    return { edges, polePoint: null };
  }

  // Cadenas personalizadas (cola / tentáculo / multi-hueso): controles compactos de aro/rombo
  if (ikRole === 'customRoot') {
    const r = 0.068 * s;
    pushCircleLoop(edges, cx, cy, cz, r, r, 16, pt, 0);
    pushCircleLoop(edges, cx, cy, cz, r * 0.62, r * 0.62, 12, pt, 0);
    return { edges, polePoint: null };
  }
  if (ikRole === 'customMid') {
    const r = 0.044 * s;
    pushCircleLoop(edges, cx, cy, cz, r, r, 12, pt, 0);
    return { edges, polePoint: null };
  }
  if (ikRole === 'customBone') {
    return { edges, polePoint: null };
  }

  // Punta de cadena personalizada multi-hueso (fabrik): rombo/anillo compacto en vez de puño humanoide
  if (ikRole === 'effector' && chainEntry?.chain?.type === 'fabrik') {
    const r = 0.062 * s;
    const dPts = [pt(r, 0, 0), pt(0, 0, r), pt(-r, 0, 0), pt(0, 0, -r)];
    pushLoopEdges(edges, dPts, true);
    const vTop = pt(0, r * 0.9, 0);
    const vBot = pt(0, -r * 0.9, 0);
    for (let i = 0; i < 4; i++) {
      edges.push([vTop[0], vTop[1], vTop[2], dPts[i][0], dPts[i][1], dPts[i][2]]);
      edges.push([vBot[0], vBot[1], vBot[2], dPts[i][0], dPts[i][1], dPts[i][2]]);
    }
    return { edges, polePoint: null };
  }

  // Muñecas / Manos (efector de brazo): puño octagonal Rigify + caja orientada + flecha palmar
  if (ikRole === 'effector') {
    const hw = 0.058 * s;
    const hd = 0.054 * s;
    pushRoundedRectLoop(edges, hw, hd, 0.02 * s, pt, -0.040 * s, 2);
    pushRoundedRectLoop(edges, hw, hd, 0.02 * s, pt, 0.040 * s, 2);
    const c0 = [pt(-hw * 0.72, -0.040 * s, -hd), pt(hw * 0.72, -0.040 * s, -hd), pt(hw * 0.72, -0.040 * s, hd), pt(-hw * 0.72, -0.040 * s, hd)];
    const c1 = [pt(-hw * 0.72, 0.040 * s, -hd), pt(hw * 0.72, 0.040 * s, -hd), pt(hw * 0.72, 0.040 * s, hd), pt(-hw * 0.72, 0.040 * s, hd)];
    for (let i = 0; i < 4; i++) {
      edges.push([c0[i][0], c0[i][1], c0[i][2], c1[i][0], c1[i][1], c1[i][2]]);
    }
    pushCircleLoop(edges, cx, cy, cz, 0.068 * s, 0.068 * s, 14, pt, 0);
    // Flecha frontal indicando el dorso/dirección de la mano
    const pL = pt(-0.025 * s, 0.040 * s, hd * 1.0);
    const pR = pt(0.025 * s, 0.040 * s, hd * 1.0);
    const pTip = pt(0, 0.040 * s, hd * 1.55);
    edges.push([pL[0], pL[1], pL[2], pTip[0], pTip[1], pTip[2]]);
    edges.push([pR[0], pR[1], pR[2], pTip[0], pTip[1], pTip[2]]);
    return { edges, polePoint: null };
  }

  // Codos y Rodillas (polo): esfera de 3 aros ortogonales con mira interna (icónico Rigify Pole Target)
  if (ikRole === 'pole' && chainEntry?.chain && chainEntry.chain.type !== 'fabrik') {
    const polePos = getChainPoleWorldPosition(chainEntry.chain, chainEntry.root, new Vec3());
    const pr = 0.048 * s;
    const px = polePos.x, py = polePos.y, pz = polePos.z;
    const segs = 16;
    const ringXY = [], ringXZ = [], ringYZ = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a) * pr;
      const sa = Math.sin(a) * pr;
      ringXY.push([px + ca, py + sa, pz]);
      ringXZ.push([px + ca, py, pz + sa]);
      ringYZ.push([px, py + ca, pz + sa]);
    }
    pushLoopEdges(edges, ringXY, true);
    pushLoopEdges(edges, ringXZ, true);
    pushLoopEdges(edges, ringYZ, true);
    const tick = pr * 1.32;
    edges.push([px - tick, py, pz, px + tick, py, pz]);
    edges.push([px, py - tick, pz, px, py + tick, pz]);
    edges.push([px, py, pz - tick, px, py, pz + tick]);
    return { edges, polePoint: [px, py, pz] };
  }

  // Hombros y Caderas (pegues superiores): hombrera de doble arco / aro muscular estilo Rigify
  if (ikRole === 'upper') {
    const isShoulder = String(chainId).startsWith('arm');
    const sideSign = String(bone.userData?.ikSide || '').toUpperCase() === 'R' ? 1 : -1;
    if (isShoulder) {
      const r = 0.092 * s;
      pushCircleLoop(edges, cx, cy, cz, r, r * 0.92, 16, pt, 0);
      // Doble arco de hombrera Rigify sobre el deltoides
      const archOuter = [];
      const archInner = [];
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI;
        archOuter.push(pt(sideSign * Math.sin(a) * r * 0.52, Math.sin(a) * r * 0.78, Math.cos(a) * r));
        archInner.push(pt(sideSign * Math.sin(a) * r * 0.22, Math.sin(a) * r * 0.62, Math.cos(a) * r * 0.88));
      }
      pushLoopEdges(edges, archOuter, false);
      pushLoopEdges(edges, archInner, false);
      edges.push([archOuter[5][0], archOuter[5][1], archOuter[5][2], archInner[5][0], archInner[5][1], archInner[5][2]]);
    } else {
      // Cadera: aro circular con doble arco lateral estilo Rigify
      const r = 0.098 * s;
      pushCircleLoop(edges, cx, cy, cz, r, r, 16, pt, 0);
      const arch = [];
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * Math.PI;
        arch.push(pt(sideSign * r * 0.95, Math.sin(a) * r * 0.42 - 0.02 * s, Math.cos(a) * r * 0.78));
      }
      pushLoopEdges(edges, arch, false);
    }
    return { edges, polePoint: null };
  }

  return { edges, polePoint: null };
}

function projectPoint(p, camera, W, H, out) {
  const e = camera.matrixWorldInverse.elements;
  const f = camera.projectionMatrix.elements;
  const x = e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12];
  const y = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13];
  const z = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14];
  const cx = f[0] * x + f[4] * y + f[8] * z + f[12];
  const cy = f[1] * x + f[5] * y + f[9] * z + f[13];
  const cw = f[3] * x + f[7] * y + f[11] * z + f[15];
  const w = cw > 1e-6 ? cw : 1e-6;
  out.x = ((cx / w) * 0.5 + 0.5) * W;
  out.y = (1 - ((cy / w) * 0.5 + 0.5)) * H;
  out.w = cw;
  return out;
}

function projectSegment(ax, ay, az, bx, by, bz, camera, W, H, outA, outB) {
  if (camera.fov !== undefined) {
    const ve = camera.matrixWorldInverse.elements;
    const z1 = -(ve[2] * ax + ve[6] * ay + ve[10] * az + ve[14]);
    const z2 = -(ve[2] * bx + ve[6] * by + ve[10] * bz + ve[14]);
    if (z1 <= 0.01 && z2 <= 0.01) return false;
    if (z1 <= 0.01) {
      const k = (0.01 - z1) / (z2 - z1);
      ax += (bx - ax) * k; ay += (by - ay) * k; az += (bz - az) * k;
    } else if (z2 <= 0.01) {
      const k = (0.01 - z2) / (z1 - z2);
      bx += (ax - bx) * k; by += (ay - by) * k; bz += (az - bz) * k;
    }
  }
  projectPoint(_p1.set(ax, ay, az), camera, W, H, outA);
  projectPoint(_p2.set(bx, by, bz), camera, W, H, outB);
  return true;
}

function hasVisibleChain(node, stopRoot = null) {
  let cur = node;
  while (cur && cur !== stopRoot) {
    if (cur.visible === false) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * Recopila los huesos y conexiones asociados a un objeto (modelo, SkinnedMesh, Skeleton o Bone).
 */
export function collectRigFromTarget(target, sceneRoot = null) {
  const boneSet = new Set();
  const selectedBones = new Set();
  const watchedSet = new Set();
  const watchedNodes = [];
  const watchedCounts = [];
  const watchedNodeVis = [];
  const watchedBoneSet = new Set();
  const watchedBones = [];
  const watchedBoneVis = [];
  const watchedBoneParents = [];

  const watchNode = (node) => {
    if (!node || watchedSet.has(node)) return;
    watchedSet.add(node);
    watchedNodes.push(node);
    watchedCounts.push(Array.isArray(node.children) ? node.children.length : 0);
    watchedNodeVis.push(Boolean(node.visible));
  };
  const watchBone = (bone) => {
    if (!bone || !bone.isBone || watchedBoneSet.has(bone)) return;
    watchedBoneSet.add(bone);
    watchedBones.push(bone);
    watchedBoneVis.push(Boolean(bone.visible));
    watchedBoneParents.push(bone.parent || null);
  };
  const watchAncestors = (node) => {
    let anc = node?.parent;
    while (anc && anc !== sceneRoot) {
      if (anc.isBone) watchBone(anc);
      else watchNode(anc);
      anc = anc.parent;
    }
  };
  const watchSubtree = (node, visited = new Set()) => {
    if (!node || visited.has(node)) return;
    visited.add(node);
    if (node.isBone) watchBone(node);
    else watchNode(node);
    const ch = node.children;
    if (Array.isArray(ch)) {
      for (let i = 0; i < ch.length; i++) {
        watchSubtree(ch[i], visited);
      }
    }
  };
  const visitedSubtree = new Set();
  const visitedSkeletons = new Set();
  const visitedTops = new Set();
  const topBones = new Set();
  const sourceTargets = new Set();

  const addBoneSubtree = (bone) => {
    if (!bone || visitedSubtree.has(bone)) return;
    visitedSubtree.add(bone);
    watchAncestors(bone);
    if (!bone.visible || !hasVisibleChain(bone, sceneRoot)) {
      watchSubtree(bone);
      return;
    }
    if (bone.isBone) {
      watchBone(bone);
      boneSet.add(bone);
    } else {
      watchNode(bone);
    }
    const ch = bone.children;
    if (Array.isArray(ch)) {
      for (let i = 0; i < ch.length; i++) {
        const c = ch[i];
        if (c.isBone || (c.children && c.children.length)) addBoneSubtree(c);
      }
    }
  };
  const addSkeletonBones = (sk) => {
    if (!sk || !sk.bones || visitedSkeletons.has(sk)) return;
    visitedSkeletons.add(sk);
    const bs = sk.bones;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (!b) continue;
      let top = b;
      while (top.parent && top.parent.isBone) top = top.parent;
      topBones.add(top);
      if (!visitedTops.has(top)) {
        visitedTops.add(top);
        addBoneSubtree(top);
      }
      if (b.isBone) watchBone(b);
    }
  };

  const list = Array.isArray(target) ? target : target ? [target] : [];
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if (!o) continue;
    if (o.isSkeleton) {
      addSkeletonBones(o);
      continue;
    }
    if (o.isBone) {
      watchBone(o);
      watchAncestors(o);
      if (hasVisibleChain(o, sceneRoot)) selectedBones.add(o);
      let top = o;
      while (top.parent && top.parent.isBone) top = top.parent;
      topBones.add(top);
      addBoneSubtree(top);
      let searchRoot = sceneRoot;
      if (!searchRoot) {
        let r = top;
        while (r.parent) r = r.parent;
        searchRoot = r;
      }
      if (searchRoot && searchRoot.traverse) {
        searchRoot.traverse((n) => {
          if (n.isSkinnedMesh && n.skeleton && n.skeleton.bones.includes(o)) {
            addSkeletonBones(n.skeleton);
          }
        });
      }
      continue;
    }
    sourceTargets.add(o);
    const walk = (n) => {
      if (!n) return;
      if (!n.visible) {
        watchSubtree(n);
        return;
      }
      if (n.isBone) {
        watchBone(n);
        if (hasVisibleChain(n, sceneRoot)) boneSet.add(n);
      } else {
        watchNode(n);
      }
      if (n.isSkinnedMesh && n.skeleton) addSkeletonBones(n.skeleton);
      const ch = n.children;
      for (let j = 0; j < ch.length; j++) walk(ch[j]);
    };
    walk(o);
  }

  const levelMap = new Map();
  const getLevel = (b) => {
    if (!b || !b.isBone) return 0;
    const cached = levelMap.get(b);
    if (cached !== undefined) return cached;
    const lv = b.parent && b.parent.isBone ? getLevel(b.parent) + 1 : 0;
    levelMap.set(b, lv);
    return lv;
  };
  const bones = Array.from(boneSet);
  const _boneParents = new Array(bones.length);
  const _boneChildCounts = new Array(bones.length);
  const _boneVis = new Array(bones.length);
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    getLevel(b);
    _boneParents[i] = b.parent || null;
    _boneVis[i] = Boolean(b.visible);
    let cnt = 0;
    const ch = b.children;
    if (Array.isArray(ch)) {
      for (let j = 0; j < ch.length; j++) {
        if (ch[j].isBone && ch[j].visible) cnt++;
      }
    }
    _boneChildCounts[i] = cnt;
  }

  return {
    bones,
    boneSet,
    selectedBones,
    levelMap,
    _topBones: topBones,
    _sourceTargets: sourceTargets,
    _sceneRoot: sceneRoot || null,
    _ikMap: null,
    _boneParents,
    _boneChildCounts,
    _boneVis,
    _watchedNodes: watchedNodes,
    _watchedCounts: watchedCounts,
    _watchedNodeVis: watchedNodeVis,
    _watchedBones: watchedBones,
    _watchedBoneVis: watchedBoneVis,
    _watchedBoneParents: watchedBoneParents,
  };
}

function hasVisibleChildBone(bone, boneSet) {
  const ch = bone.children;
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    if (c.isBone && c.visible && boneSet.has(c)) return true;
  }
  return false;
}

function isSameRigTarget(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Visualizador unificado de esqueleto (huesos, articulaciones y picking).
 *
 * Puede usarse de dos formas desde el mismo módulo:
 * 1) En 3D (scene.add(helper)): dibuja líneas y octaedros WebGL2 (solo sube buffers si los huesos cambian).
 * 2) En Canvas 2D (helper.draw2D(...) / helper.pickScreen(...)): usado por los gizmos de Made3D
 *    para dibujar y seleccionar huesos con precisión en pantalla sin duplicar lógica en GizmoBase.
 */
export class SkeletonHelper extends Object3D {
  constructor(target = null, opts = {}) {
    super();
    this.isSkeletonHelper = true;
    this.pickable = false;
    this.exportable = false;
    this.target = null;
    this.selected = null;
    this.bones = [];
    this.autoHide = opts.autoHide !== false;
    this.jointRadius = opts.jointRadius ?? null;
    this.color = new Color(opts.color ?? 0x5ad2ff);
    this.jointColor = new Color(opts.jointColor ?? 0xffffff);
    this.selectedColor = new Color(opts.selectedColor ?? 0xffaa40);

    this._rigCache = null;
    this._rigTargetSig = '';
    this._rigScreens = null;
    this._lastSig = '';
    this._projA = { x: 0, y: 0, w: 0 };
    this._projB = { x: 0, y: 0, w: 0 };

    const depthTest = opts.depthTest ?? false;
    const lineGeo = new Geometry();
    const lineMat = new BasicMaterial({
      vertexColors: true, color: 0xffffff,
      transparent: true, opacity: opts.opacity ?? 0.92,
      depthTest, depthWrite: false, fog: false,
    });
    this.linesMesh = new Mesh(lineGeo, lineMat);
    this.linesMesh.drawMode = 'lines';
    this.linesMesh.frustumCulled = false;
    this.linesMesh.renderOrder = opts.renderOrder ?? 998;
    this.linesMesh.pickable = false;
    this.linesMesh.exportable = false;

    const jointGeo = new Geometry();
    const jointMat = new BasicMaterial({
      vertexColors: true, color: 0xffffff,
      transparent: true, opacity: opts.jointOpacity ?? 0.98,
      depthTest, depthWrite: false, fog: false, side: 'double',
    });
    this.jointsMesh = new Mesh(jointGeo, jointMat);
    this.jointsMesh.frustumCulled = false;
    this.jointsMesh.renderOrder = (opts.renderOrder ?? 998) + 1;
    this.jointsMesh.pickable = false;
    this.jointsMesh.exportable = false;

    this.add(this.linesMesh, this.jointsMesh);
    this.matrixAutoUpdate = false;
    this.visible = false;
    if (target) this.setTarget(target);
  }

  _targetSignature(target, sceneRoot) {
    if (!target) return '';
    const rootId = sceneRoot ? sceneRoot.id + ':' + sceneRoot.children.length : '0';
    if (!Array.isArray(target)) return rootId + '|' + (target.id ?? 'x');
    let s = rootId + '|';
    for (let i = 0; i < target.length; i++) s += (target[i]?.id ?? 'x') + ',';
    return s;
  }

  _isRigCacheStale(cache) {
    if (!cache) return true;
    const bones = cache.bones;
    const parents = cache._boneParents;
    const childCounts = cache._boneChildCounts;
    const vis = cache._boneVis;
    if (!bones || !parents || !childCounts || !vis) return true;
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      if ((b.parent || null) !== parents[i] || Boolean(b.visible) !== vis[i]) return true;
      let cnt = 0;
      const ch = b.children;
      if (Array.isArray(ch)) {
        for (let j = 0; j < ch.length; j++) {
          if (ch[j].isBone && ch[j].visible) cnt++;
        }
      }
      if (cnt !== childCounts[i]) return true;
    }
    const wn = cache._watchedNodes;
    const wc = cache._watchedCounts;
    const wnv = cache._watchedNodeVis;
    if (wn && wc) {
      for (let i = 0; i < wn.length; i++) {
        const len = Array.isArray(wn[i]?.children) ? wn[i].children.length : -1;
        if (len !== wc[i]) return true;
        if (wnv && Boolean(wn[i]?.visible) !== wnv[i]) return true;
      }
    }
    const wb = cache._watchedBones;
    const wbv = cache._watchedBoneVis;
    const wbp = cache._watchedBoneParents;
    if (wb && wbv) {
      for (let i = 0; i < wb.length; i++) {
        const b = wb[i];
        if (Boolean(b?.visible) !== wbv[i]) return true;
        if (wbp && (b?.parent || null) !== wbp[i]) return true;
      }
    }
    return false;
  }

  _getRig(sceneRoot = null) {
    if (!this.target) {
      this._rigCache = null;
      this._rigTargetSig = '';
      this.bones = [];
      return null;
    }
    if (!sceneRoot) {
      let r = this.parent;
      while (r && r.parent) r = r.parent;
      sceneRoot = r;
    }
    const sig = this._targetSignature(this.target, sceneRoot);
    if (!this._rigCache || this._rigTargetSig !== sig || this._isRigCacheStale(this._rigCache)) {
      this._rigCache = collectRigFromTarget(this.target, sceneRoot);
      this._rigTargetSig = sig;
      this.bones = this._rigCache.bones;
      this._lastSig = '';
    }
    return this._rigCache;
  }

  invalidateRig() {
    this._rigCache = null;
    this._rigTargetSig = '';
    this._lastSig = '';
    this._rigScreens = null;
    if (this.autoHide && this.target && this.parent) {
      const rig = this._getRig();
      this.visible = !!(rig && rig.bones.length > 0);
    }
    return this;
  }

  _getIkChainMap(rig, sceneRoot = null) {
    if (!rig) return { byBone: new Map(), chains: [] };
    if (!rig._ikMap) {
      rig._ikMap = collectIkChainMap(this.target, rig.bones, sceneRoot || rig._sceneRoot || null);
    }
    return rig._ikMap;
  }

  setTarget(target) {
    const next = target || null;
    if (isSameRigTarget(this.target, next) && this._rigCache && !this._isRigCacheStale(this._rigCache)) {
      if (this.autoHide) this.visible = this._rigCache.bones.length > 0;
      return this;
    }
    if (
      next &&
      !Array.isArray(next) &&
      next.isBone &&
      this._rigCache &&
      !this._isRigCacheStale(this._rigCache) &&
      this._rigCache.boneSet.has(next) &&
      !Array.isArray(this.target) &&
      this.target &&
      (this.target.isBone ? this._rigCache.boneSet.has(this.target) : this._rigCache._sourceTargets?.has(this.target))
    ) {
      const rig = this._rigCache;
      rig.selectedBones.clear();
      if (hasVisibleChain(next, rig._sceneRoot)) rig.selectedBones.add(next);
      this.target = next;
      this._rigTargetSig = this._targetSignature(next, rig._sceneRoot);
      this._lastSig = '';
      if (this.autoHide) this.visible = rig.bones.length > 0;
      if (this.parent) this.update();
      return this;
    }
    this.target = next;
    this._rigCache = null;
    this._rigTargetSig = '';
    this._lastSig = '';
    this._rigScreens = null;
    if (!next) {
      this.bones = [];
      if (this.autoHide) this.visible = false;
      return this;
    }
    const rig = this._getRig();
    if (this.autoHide) this.visible = !!(rig && rig.bones.length > 0);
    if (this.parent) this.update();
    return this;
  }

  setSelected(bone) {
    const next = bone && bone.isBone ? bone : null;
    if (this.selected !== next) {
      this.selected = next;
      this._lastSig = '';
    }
    return this;
  }

  onBeforeRender() {
    if (this.visible && this.target) this.update();
  }

  update(sceneRoot = null) {
    const rig = this._getRig(sceneRoot);
    if (!rig || !rig.bones.length) {
      this.bones = [];
      if (this.autoHide) this.visible = false;
      return this;
    }
    if (this.autoHide) this.visible = true;

    const { bones, boneSet, selectedBones } = rig;
    const heads = new Map();
    const segs = [];
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let poseHash = selectedBones.size * 31 + (this.selected ? this.selected.id : 0);

    const updated = new Set();
    const ensureWorld = (o) => {
      if (!o || updated.has(o)) return;
      updated.add(o);
      if (o.parent) ensureWorld(o.parent);
      if (typeof o.updateWorldMatrix === 'function') o.updateWorldMatrix(false, false);
    };

    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      ensureWorld(b);
      const e = b.matrixWorld.elements;
      const hx = e[12], hy = e[13], hz = e[14];
      heads.set(b, [hx, hy, hz]);
      poseHash = (poseHash * 16777619) ^ (Math.round(hx * 1e4) + Math.round(hy * 1e4) * 3 + Math.round(hz * 1e4) * 7);
      if (hx < minX) minX = hx; if (hx > maxX) maxX = hx;
      if (hy < minY) minY = hy; if (hy > maxY) maxY = hy;
      if (hz < minZ) minZ = hz; if (hz > maxZ) maxZ = hz;
      const hasChildBone = hasVisibleChildBone(b, boneSet);
      if (!hasChildBone && b.length && !isIkBone(b)) {
        const tail = b.getWorldTail(_v1);
        poseHash = (poseHash * 16777619) ^ (Math.round(tail.x * 1e4) + Math.round(tail.y * 1e4) * 3 + Math.round(tail.z * 1e4) * 7);
        if (tail.x < minX) minX = tail.x; if (tail.x > maxX) maxX = tail.x;
        if (tail.y < minY) minY = tail.y; if (tail.y > maxY) maxY = tail.y;
        if (tail.z < minZ) minZ = tail.z; if (tail.z > maxZ) maxZ = tail.z;
      }
    }

    const activeSet = this.selected ? new Set(selectedBones).add(this.selected) : selectedBones;
    let selKey = '';
    for (const sb of activeSet) selKey += sb.id + ',';
    const sig = poseHash + '|' + selKey + '|' + bones.length;
    if (sig === this._lastSig) return this;
    this._lastSig = sig;

    let lenSum = 0, lenCount = 0;
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      const p = b.parent;
      const hb = heads.get(b);
      const bIsIk = isIkBone(b);
      const pIsIk = isIkBone(p);
      if (p && p.isBone && boneSet.has(p) && !(bIsIk && pIsIk)) {
        const hp = heads.get(p);
        const active = activeSet.has(p) || activeSet.has(b);
        segs.push({ ax: hp[0], ay: hp[1], az: hp[2], bx: hb[0], by: hb[1], bz: hb[2], active });
        const d = Math.hypot(hb[0] - hp[0], hb[1] - hp[1], hb[2] - hp[2]);
        if (d > 1e-6) { lenSum += d; lenCount++; }
      }
      const hasChildBone = hasVisibleChildBone(b, boneSet);
      if (!hasChildBone && b.length && !bIsIk) {
        const tail = b.getWorldTail(_v1);
        segs.push({ ax: hb[0], ay: hb[1], az: hb[2], bx: tail.x, by: tail.y, bz: tail.z, active: activeSet.has(b) });
        const d = Math.hypot(tail.x - hb[0], tail.y - hb[1], tail.z - hb[2]);
        if (d > 1e-6) { lenSum += d; lenCount++; }
      }
    }

    const span = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ);
    const { byBone: ikChainByBone, chains: ikChainList } = this._getIkChainMap(rig, sceneRoot);
    const rigScale = Math.max(0.35, (span || 1.6) * 0.6);

    // Agregar líneas estructurales IK, widgets de control y líneas de relación en el helper 3D
    const extraLineSegs = [];
    const cTmp = new Color();
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      const p = b.parent;
      const bIsIk = isIkBone(b);
      const pIsIk = isIkBone(p);
      const hb = heads.get(b);
      if (p && p.isBone && boneSet.has(p) && bIsIk && pIsIk) {
        const hp = heads.get(p);
        const active = activeSet.has(p) || activeSet.has(b);
        const col = getRigifyColor(b, active, false);
        extraLineSegs.push({ ax: hp[0], ay: hp[1], az: hp[2], bx: hb[0], by: hb[1], bz: hb[2], hex: col, active });
      }
      if (bIsIk) {
        const entry = ikChainByBone.get(b) || null;
        const { edges, polePoint } = buildIkControllerWidget3D(b, entry, rigScale, heads);
        const active = activeSet.has(b);
        const col = getRigifyColor(b, active, false);
        for (let ei = 0; ei < edges.length; ei++) {
          const e = edges[ei];
          extraLineSegs.push({ ax: e[0], ay: e[1], az: e[2], bx: e[3], by: e[4], bz: e[5], hex: col, active });
        }
        if (polePoint) {
          extraLineSegs.push({
            ax: hb[0], ay: hb[1], az: hb[2],
            bx: polePoint[0], by: polePoint[1], bz: polePoint[2],
            hex: active ? '#38f2ff' : getRigifyColor(b, false, false),
            active,
          });
        }
      }
    }
    for (let ci = 0; ci < ikChainList.length; ci++) {
      const ch = ikChainList[ci].chain;
      if (!ch || ch.type === 'fabrik' || !ch.upper || !ch.end) continue;
      const hu = heads.get(ch.upper);
      const he = heads.get(ch.end);
      if (hu && he) {
        const active = activeSet.has(ch.end) || activeSet.has(ch.upper);
        extraLineSegs.push({
          ax: hu[0], ay: hu[1], az: hu[2],
          bx: he[0], by: he[1], bz: he[2],
          hex: active ? _ORANGE_ACTIVE : '#f97316',
          active,
        });
      }
    }

    const avgLen = lenCount ? lenSum / lenCount : span * 0.15;
    const baseR = this.jointRadius ?? Math.max(0.004, Math.min((avgLen || span || 1) * 0.12, (span || 1) * 0.045));

    // Conexiones (segmentos de líneas FK + guías/formas IK)
    const lGeo = this.linesMesh.geometry;
    const totalSegs = segs.length + extraLineSegs.length;
    const lVerts = totalSegs * 2;
    let lPos = lGeo.attributes.position && lGeo.attributes.position.array;
    let lCol = lGeo.attributes.color && lGeo.attributes.color.array;
    if (!lPos || lPos.length !== lVerts * 3) {
      lPos = new Float32Array(lVerts * 3);
      lCol = new Float32Array(lVerts * 3);
      lGeo.setAttribute('position', lPos, 3);
      lGeo.setAttribute('color', lCol, 3);
    }
    const cDef = this.color, cSel = this.selectedColor, cJnt = this.jointColor;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i], o = i * 6, c = s.active ? cSel : cDef;
      lPos[o] = s.ax; lPos[o + 1] = s.ay; lPos[o + 2] = s.az;
      lPos[o + 3] = s.bx; lPos[o + 4] = s.by; lPos[o + 5] = s.bz;
      lCol[o] = c.r; lCol[o + 1] = c.g; lCol[o + 2] = c.b;
      lCol[o + 3] = c.r; lCol[o + 4] = c.g; lCol[o + 5] = c.b;
    }
    for (let i = 0; i < extraLineSegs.length; i++) {
      const s = extraLineSegs[i];
      const o = (segs.length + i) * 6;
      const c = s.active ? cSel : cTmp.set(s.hex);
      lPos[o] = s.ax; lPos[o + 1] = s.ay; lPos[o + 2] = s.az;
      lPos[o + 3] = s.bx; lPos[o + 4] = s.by; lPos[o + 5] = s.bz;
      lCol[o] = c.r; lCol[o + 1] = c.g; lCol[o + 2] = c.b;
      lCol[o + 3] = c.r; lCol[o + 4] = c.g; lCol[o + 5] = c.b;
    }
    lGeo.attributes.position.needsUpdate = true;
    lGeo.attributes.color.needsUpdate = true;

    // Puntos de articulación (octaedros de 8 triángulos = 24 vértices por hueso)
    const jGeo = this.jointsMesh.geometry;
    const vertsPerJoint = 24;
    const jVerts = bones.length * vertsPerJoint;
    let jPos = jGeo.attributes.position && jGeo.attributes.position.array;
    let jCol = jGeo.attributes.color && jGeo.attributes.color.array;
    if (!jPos || jPos.length !== jVerts * 3) {
      jPos = new Float32Array(jVerts * 3);
      jCol = new Float32Array(jVerts * 3);
      jGeo.setAttribute('position', jPos, 3);
      jGeo.setAttribute('color', jCol, 3);
    }
    const faces = [
      [0, 1, 0, 0, 0, 1, 1, 0, 0], [0, 1, 0, 1, 0, 0, 0, 0, -1],
      [0, 1, 0, 0, 0, -1, -1, 0, 0], [0, 1, 0, -1, 0, 0, 0, 0, 1],
      [0, -1, 0, 1, 0, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1, 1, 0, 0],
      [0, -1, 0, -1, 0, 0, 0, 0, -1], [0, -1, 0, 0, 0, 1, -1, 0, 0],
    ];
    const _cTmp = new Color();
    for (let bi = 0; bi < bones.length; bi++) {
      const b = bones[bi], h = heads.get(b);
      const isSel = activeSet.has(b);
      const ikHex = getIkBoneColor(b);
      const r = isSel ? baseR * 1.45 : ikHex ? baseR * 1.2 : baseR;
      const c = ikHex ? _cTmp.set(ikHex) : (isSel ? cSel : cJnt);
      let o = bi * vertsPerJoint * 3;
      for (let f = 0; f < 8; f++) {
        const tri = faces[f];
        for (let k = 0; k < 3; k++) {
          jPos[o] = h[0] + tri[k * 3] * r;
          jPos[o + 1] = h[1] + tri[k * 3 + 1] * r;
          jPos[o + 2] = h[2] + tri[k * 3 + 2] * r;
          jCol[o] = c.r; jCol[o + 1] = c.g; jCol[o + 2] = c.b;
          o += 3;
        }
      }
    }
    jGeo.attributes.position.needsUpdate = true;
    jGeo.attributes.color.needsUpdate = true;
    return this;
  }

  // Dibuja el rig en un canvas 2D superpuesto (usado por GizmoBase cuando no se añade el helper 3D a la escena).
  draw2D(c, camera, W, H, { sceneRoot = null, hoverBone = null } = {}) {
    const rig = this._getRig(sceneRoot);
    if (!rig || !rig.bones.length) {
      this._rigScreens = null;
      return false;
    }

    const { bones, boneSet, selectedBones, levelMap } = rig;
    const heads = new Map();
    const segs = [];
    const joints = [];
    const tails = [];
    const ikGuides = [];
    const ikRelations = [];
    const ikWidgets = [];
    const ikPoleTargets = [];

    const updated = new Set();
    const ensureWorld = (o) => {
      if (!o || updated.has(o)) return;
      updated.add(o);
      if (o.parent) ensureWorld(o.parent);
      if (typeof o.updateWorldMatrix === 'function') o.updateWorldMatrix(false, false);
    };

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      ensureWorld(b);
      const e = b.matrixWorld.elements;
      const hx = e[12], hy = e[13], hz = e[14];
      heads.set(b, [hx, hy, hz]);
      if (hx < minX) minX = hx; if (hx > maxX) maxX = hx;
      if (hy < minY) minY = hy; if (hy > maxY) maxY = hy;
      if (hz < minZ) minZ = hz; if (hz > maxZ) maxZ = hz;
      projectPoint(_v1.set(hx, hy, hz), camera, W, H, this._projA);
      const level = levelMap ? (levelMap.get(b) ?? 0) : 0;
      joints.push({
        bone: b,
        x: this._projA.x,
        y: this._projA.y,
        w: this._projA.w,
        level,
        selected: selectedBones.has(b) || this.selected === b,
      });
    }

    const span = Number.isFinite(maxX - minX) ? Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) : 1.6;
    const rigScale = Math.max(0.35, (span || 1.6) * 0.6);
    const { byBone: ikChainByBone, chains: ikChainList } = this._getIkChainMap(rig, sceneRoot);

    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      const p = b.parent;
      const hb = heads.get(b);
      const bIsIk = isIkBone(b);
      const pIsIk = isIkBone(p);
      if (p && p.isBone && boneSet.has(p)) {
        const hp = heads.get(p);
        const active = selectedBones.has(p) || selectedBones.has(b) || this.selected === p || this.selected === b;
        const hovered = hoverBone === p || hoverBone === b;
        if (!(bIsIk && pIsIk)) {
          if (projectSegment(hp[0], hp[1], hp[2], hb[0], hb[1], hb[2], camera, W, H, this._projA, this._projB)) {
            segs.push({
              bone: p,
              child: b,
              ax: this._projA.x, ay: this._projA.y,
              bx: this._projB.x, by: this._projB.y,
              active,
              hovered,
            });
          }
        } else if (projectSegment(hp[0], hp[1], hp[2], hb[0], hb[1], hb[2], camera, W, H, this._projA, this._projB)) {
          // Línea estructural IK fina y limpia entre articulaciones conectadas
          const ikRole = b.userData?.ikRole || '';
          const pRole = p.userData?.ikRole || '';
          const isSpineLink = (ikRole === 'spine' || ikRole === 'head') && (pRole === 'spine' || pRole === 'head');
          const color = getRigifyColor(b, active, hovered);
          ikGuides.push({
            bone: p,
            child: b,
            ax: this._projA.x, ay: this._projA.y,
            bx: this._projB.x, by: this._projB.y,
            color,
            active,
            hovered,
            isSpineLink,
          });
        }
      }
      const hasChildBone = hasVisibleChildBone(b, boneSet);
      if (!hasChildBone && b.length && !bIsIk) {
        const tail = b.getWorldTail(_v2);
        if (projectSegment(hb[0], hb[1], hb[2], tail.x, tail.y, tail.z, camera, W, H, this._projA, this._projB)) {
          const active = selectedBones.has(b) || this.selected === b;
          const hovered = hoverBone === b;
          segs.push({
            bone: b, child: null,
            ax: this._projA.x, ay: this._projA.y,
            bx: this._projB.x, by: this._projB.y,
            active, hovered,
          });
          if (this._projB.w > 0.01) {
            const level = levelMap ? (levelMap.get(b) ?? 0) : 0;
            tails.push({
              bone: b,
              x: this._projB.x,
              y: this._projB.y,
              w: this._projB.w,
              level,
              active,
              hovered,
            });
          }
        }
      }

      if (bIsIk) {
        const entry = ikChainByBone.get(b) || null;
        const active = selectedBones.has(b) || this.selected === b;
        const hovered = hoverBone === b;
        const color = getRigifyColor(b, active, hovered);
        const { edges, polePoint } = buildIkControllerWidget3D(b, entry, rigScale, heads);
        const projEdges = [];
        for (let ei = 0; ei < edges.length; ei++) {
          const e = edges[ei];
          if (projectSegment(e[0], e[1], e[2], e[3], e[4], e[5], camera, W, H, this._projA, this._projB)) {
            projEdges.push({ ax: this._projA.x, ay: this._projA.y, bx: this._projB.x, by: this._projB.y });
          }
        }
        if (projEdges.length) {
          ikWidgets.push({ bone: b, color, active, hovered, edges: projEdges });
        }
        if (polePoint) {
          if (projectSegment(hb[0], hb[1], hb[2], polePoint[0], polePoint[1], polePoint[2], camera, W, H, this._projA, this._projB)) {
            ikRelations.push({
              bone: b,
              ax: this._projA.x, ay: this._projA.y,
              bx: this._projB.x, by: this._projB.y,
              color: active ? 'rgba(56, 242, 255, 0.92)' : hovered ? 'rgba(255, 224, 102, 0.92)' : color,
              active,
              hovered,
            });
          }
          projectPoint(_v1.set(polePoint[0], polePoint[1], polePoint[2]), camera, W, H, this._projA);
          if (this._projA.w > 0.01) {
            const level = levelMap ? (levelMap.get(b) ?? 0) : 0;
            ikPoleTargets.push({
              bone: b,
              x: this._projA.x,
              y: this._projA.y,
              w: this._projA.w,
              level,
              color,
              active,
              hovered,
            });
          }
        }
      }
    }

    // Líneas de relación IK (hombro -> muñeca / cadera -> pie estilo Blender)
    for (let ci = 0; ci < ikChainList.length; ci++) {
      const ch = ikChainList[ci].chain;
      if (!ch || ch.type === 'fabrik' || !ch.upper || !ch.end) continue;
      if (!boneSet.has(ch.upper) || !boneSet.has(ch.end)) continue;
      const hu = heads.get(ch.upper);
      const he = heads.get(ch.end);
      if (hu && he && projectSegment(hu[0], hu[1], hu[2], he[0], he[1], he[2], camera, W, H, this._projA, this._projB)) {
        const active = selectedBones.has(ch.end) || this.selected === ch.end || selectedBones.has(ch.upper) || this.selected === ch.upper;
        const hovered = hoverBone === ch.end || hoverBone === ch.upper;
        ikRelations.push({
          bone: ch.end,
          ax: this._projA.x, ay: this._projA.y,
          bx: this._projB.x, by: this._projB.y,
          color: active ? 'rgba(255, 170, 64, 0.72)' : hovered ? 'rgba(255, 214, 10, 0.72)' : 'rgba(249, 115, 22, 0.42)',
          active,
          hovered,
        });
      }
    }

    this._rigScreens = { joints, segs, tails, ikGuides, ikRelations, ikWidgets, ikPoleTargets };

    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.setLineDash([]);
    c.shadowBlur = 0;

    // 0) Guías estructurales y líneas de relación IK (discretas y limpias estilo Blender)
    if (ikGuides.length) {
      c.setLineDash([3, 3]);
      for (let i = 0; i < ikGuides.length; i++) {
        const g = ikGuides[i];
        c.beginPath();
        c.moveTo(g.ax, g.ay);
        c.lineTo(g.bx, g.by);
        c.lineWidth = g.active || g.hovered ? 2.1 : 1.05;
        c.strokeStyle = g.active || g.hovered ? g.color : 'rgba(255, 220, 165, 0.34)';
        c.stroke();
      }
      c.setLineDash([]);
    }
    if (ikRelations.length) {
      c.setLineDash([4, 4]);
      for (let i = 0; i < ikRelations.length; i++) {
        const r = ikRelations[i];
        c.beginPath();
        c.moveTo(r.ax, r.ay);
        c.lineTo(r.bx, r.by);
        c.lineWidth = r.active || r.hovered ? 1.85 : 1.15;
        c.strokeStyle = r.color;
        c.stroke();
      }
      c.setLineDash([]);
    }
    if (ikWidgets.length) {
      for (let i = 0; i < ikWidgets.length; i++) {
        const w = ikWidgets[i];
        c.beginPath();
        for (let ei = 0; ei < w.edges.length; ei++) {
          const e = w.edges[ei];
          c.moveTo(e.ax, e.ay);
          c.lineTo(e.bx, e.by);
        }
        // Sombra fina de contraste para leer igual en fondos claros u oscuros
        c.lineWidth = w.active ? 4.2 : w.hovered ? 3.2 : 2.3;
        c.strokeStyle = w.active ? 'rgba(6, 20, 28, 0.72)' : 'rgba(10, 12, 18, 0.42)';
        c.stroke();
        c.lineWidth = w.active ? 2.3 : w.hovered ? 1.85 : 1.35;
        c.strokeStyle = w.color;
        c.stroke();
        if (w.active) {
          c.lineWidth = 0.85;
          c.strokeStyle = 'rgba(255, 255, 255, 0.75)';
          c.stroke();
        }
      }
    }
    if (ikPoleTargets.length) {
      for (let i = 0; i < ikPoleTargets.length; i++) {
        const pt = ikPoleTargets[i];
        const r = pt.active ? 5.2 : pt.hovered ? 4.5 : 3.2;
        c.beginPath();
        c.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        c.lineWidth = pt.active ? 2.1 : 1.5;
        c.strokeStyle = pt.color;
        c.stroke();
        c.beginPath();
        c.arc(pt.x, pt.y, 1.4, 0, Math.PI * 2);
        c.fillStyle = pt.active ? '#ffffff' : pt.color;
        c.fill();
      }
    }

    // Agrupar segmentos por estado (normal -> hover -> active) para reducir cientos de flush de Canvas 2D a < 10
    const diaNormal = [], diaHover = [], diaActive = [];
    const linNormal = [], linHover = [], linActive = [];
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const dx = s.bx - s.ax, dy = s.by - s.ay;
      const len = Math.hypot(dx, dy);
      s._dx = dx;
      s._dy = dy;
      s._len = len;
      if (len >= 10) {
        if (s.active) diaActive.push(s);
        else if (s.hovered) diaHover.push(s);
        else diaNormal.push(s);
      } else {
        if (s.active) linActive.push(s);
        else if (s.hovered) linHover.push(s);
        else linNormal.push(s);
      }
    }

    const drawDiamondBatch = (list, strokeCol, fillLight, fillShade, outerW, innerW, maxK) => {
      if (!list.length) return;
      // Faceta iluminada (mitad superior/izquierda del octaedro estilo Blender)
      c.beginPath();
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const len = s._len, dx = s._dx, dy = s._dy;
        const nx = -dy / len, ny = dx / len;
        const k = _clamp(len * 0.088, 2.8, maxK);
        const mx = s.ax + dx * 0.19, my = s.ay + dy * 0.19;
        c.moveTo(s.ax, s.ay);
        c.lineTo(mx + nx * k, my + ny * k);
        c.lineTo(s.bx, s.by);
        c.closePath();
      }
      c.fillStyle = fillLight;
      c.fill();

      // Faceta sombreada (mitad inferior/derecha del octaedro estilo Blender)
      c.beginPath();
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const len = s._len, dx = s._dx, dy = s._dy;
        const nx = -dy / len, ny = dx / len;
        const k = _clamp(len * 0.088, 2.8, maxK);
        const mx = s.ax + dx * 0.19, my = s.ay + dy * 0.19;
        c.moveTo(s.ax, s.ay);
        c.lineTo(s.bx, s.by);
        c.lineTo(mx - nx * k, my - ny * k);
        c.closePath();
      }
      c.fillStyle = fillShade;
      c.fill();

      // Arista central sutil para lectura volumétrica
      c.beginPath();
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const len = s._len, dx = s._dx, dy = s._dy;
        const nx = -dy / len, ny = dx / len;
        const k = _clamp(len * 0.088, 2.8, maxK);
        const mx = s.ax + dx * 0.19, my = s.ay + dy * 0.19;
        c.moveTo(mx + nx * k, my + ny * k);
        c.lineTo(mx - nx * k, my - ny * k);
      }
      c.lineWidth = 0.85;
      c.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      c.stroke();

      // Contorno exterior oscuro + trazo principal nítido
      c.beginPath();
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const len = s._len, dx = s._dx, dy = s._dy;
        const nx = -dy / len, ny = dx / len;
        const k = _clamp(len * 0.088, 2.8, maxK);
        const mx = s.ax + dx * 0.19, my = s.ay + dy * 0.19;
        c.moveTo(s.ax, s.ay);
        c.lineTo(mx + nx * k, my + ny * k);
        c.lineTo(s.bx, s.by);
        c.lineTo(mx - nx * k, my - ny * k);
        c.closePath();
      }
      c.lineWidth = outerW;
      c.strokeStyle = 'rgba(10, 12, 18, 0.82)';
      c.stroke();
      c.lineWidth = innerW;
      c.strokeStyle = strokeCol;
      c.stroke();
    };

    const drawLineBatch = (list, strokeCol) => {
      if (!list.length) return;
      c.beginPath();
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        c.moveTo(s.ax, s.ay);
        c.lineTo(s.bx, s.by);
      }
      c.lineWidth = 3.2;
      c.strokeStyle = 'rgba(10, 12, 18, 0.8)';
      c.stroke();
      c.lineWidth = 1.6;
      c.strokeStyle = strokeCol;
      c.stroke();
    };

    drawDiamondBatch(diaNormal, '#7dd3fc', 'rgba(186, 230, 253, 0.34)', 'rgba(14, 116, 144, 0.36)', 3.0, 1.3, 5.2);
    drawLineBatch(linNormal, '#7dd3fc');
    drawDiamondBatch(diaHover, _HOT, 'rgba(255, 243, 191, 0.42)', 'rgba(217, 119, 6, 0.36)', 3.2, 1.5, 5.6);
    drawLineBatch(linHover, _HOT);
    drawDiamondBatch(diaActive, _ORANGE_ACTIVE, 'rgba(255, 216, 168, 0.44)', 'rgba(234, 88, 12, 0.38)', 3.8, 1.9, 6.2);
    drawLineBatch(linActive, _ORANGE_ACTIVE);

    // Puntas terminales (tails): lote único para normales y resaltadas encima
    const tailsSpecial = [];
    let hasNormalTails = false;
    for (let i = 0; i < tails.length; i++) {
      const tp = tails[i];
      if (tp.hovered || tp.active) tailsSpecial.push(tp);
      else hasNormalTails = true;
    }
    if (hasNormalTails) {
      c.beginPath();
      for (let i = 0; i < tails.length; i++) {
        const tp = tails[i];
        if (tp.hovered || tp.active) continue;
        c.moveTo(tp.x + 3.8, tp.y);
        c.arc(tp.x, tp.y, 3.8, 0, Math.PI * 2);
      }
      c.fillStyle = '#5eead4';
      c.strokeStyle = 'rgba(10, 14, 20, 0.88)';
      c.lineWidth = 1.5;
      c.fill();
      c.stroke();
    }
    for (let i = 0; i < tailsSpecial.length; i++) {
      const tp = tailsSpecial[i];
      const tr = tp.hovered ? 5.2 : 4.8;
      c.beginPath();
      c.arc(tp.x, tp.y, tr, 0, Math.PI * 2);
      c.fillStyle = tp.hovered ? _HOT : _ORANGE_ACTIVE;
      c.strokeStyle = 'rgba(10, 14, 20, 0.88)';
      c.lineWidth = 1.5;
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(tp.x, tp.y, tr + 3.2, 0, Math.PI * 2);
      c.strokeStyle = tp.hovered ? 'rgba(255, 214, 10, 0.78)' : 'rgba(255, 170, 64, 0.72)';
      c.lineWidth = 1.2;
      c.stroke();
    }

    // Articulaciones (joints): puntos refinados para IK para no tapar las formas Rigify, destacados al seleccionar/hover
    const jointsNormal = [];
    const jointsIkByCol = new Map();
    const jointsSpecial = [];
    for (let i = 0; i < joints.length; i++) {
      const j = joints[i];
      if (j.w <= 0.01) continue;
      const isHover = hoverBone === j.bone;
      const isIk = isIkBone(j.bone);
      const ikHex = isIk ? getIkBoneColor(j.bone) : null;
      if (j.selected || isHover) {
        jointsSpecial.push({ j, isHover, isIk, ikHex: j.selected ? '#38f2ff' : _HOT });
      } else if (ikHex) {
        let bucket = jointsIkByCol.get(ikHex);
        if (!bucket) { bucket = []; jointsIkByCol.set(ikHex, bucket); }
        bucket.push(j);
      } else {
        jointsNormal.push(j);
      }
    }
    if (jointsNormal.length) {
      c.beginPath();
      for (let i = 0; i < jointsNormal.length; i++) {
        const j = jointsNormal[i];
        c.moveTo(j.x + 3.8, j.y);
        c.arc(j.x, j.y, 3.8, 0, Math.PI * 2);
      }
      c.fillStyle = '#38bdf8';
      c.strokeStyle = 'rgba(10, 14, 20, 0.92)';
      c.lineWidth = 1.6;
      c.fill();
      c.stroke();
    }
    for (const [ikHex, list] of jointsIkByCol) {
      c.beginPath();
      for (let i = 0; i < list.length; i++) {
        const j = list[i];
        c.moveTo(j.x + 2.4, j.y);
        c.arc(j.x, j.y, 2.4, 0, Math.PI * 2);
      }
      c.fillStyle = ikHex;
      c.strokeStyle = 'rgba(10, 12, 18, 0.72)';
      c.lineWidth = 1.1;
      c.fill();
      c.stroke();
    }
    for (let i = 0; i < jointsSpecial.length; i++) {
      const { j, isIk, ikHex } = jointsSpecial[i];
      const r = isIk ? (j.selected ? 5.8 : 4.8) : (j.selected ? 5.8 : 5.0);
      if (isIk) {
        c.beginPath();
        c.arc(j.x, j.y, r + 3.6, 0, Math.PI * 2);
        c.strokeStyle = j.selected ? 'rgba(56, 242, 255, 0.72)' : 'rgba(255, 224, 102, 0.72)';
        c.lineWidth = 1.4;
        c.stroke();
      }
      c.beginPath();
      c.arc(j.x, j.y, r, 0, Math.PI * 2);
      c.fillStyle = ikHex || (j.selected ? _ORANGE_ACTIVE : _HOT);
      c.strokeStyle = 'rgba(10, 14, 20, 0.92)';
      c.lineWidth = 1.6;
      c.fill();
      c.stroke();
      if (j.selected) {
        c.beginPath();
        c.arc(j.x, j.y, 2.1, 0, Math.PI * 2);
        c.fillStyle = '#ffffff';
        c.fill();
      }
    }
    c.restore();
    return true;
  }

  // Picking 2D sobre las articulaciones y segmentos proyectados en el último draw2D().
  pickScreen(x, y, touch = false) {
    const rs = this._rigScreens;
    if (!rs) return null;
    const levelMap = this._rigCache?.levelMap;
    const jTol = touch ? 18 : 10;
    const sTol = touch ? 16 : 9;
    const jointHits = [];
    for (let i = 0; i < rs.joints.length; i++) {
      const j = rs.joints[i];
      if (j.w <= 0.01) continue;
      if (j.bone.isPickable ? !j.bone.isPickable() : (j.bone.userData && j.bone.userData.pickable === false)) continue;
      const d = Math.hypot(x - j.x, y - j.y);
      if (d <= jTol) jointHits.push({ bone: j.bone, px: d, level: j.level, x: j.x, y: j.y, hitKind: 'joint' });
    }
    if (rs.tails) {
      for (let i = 0; i < rs.tails.length; i++) {
        const tp = rs.tails[i];
        if (!tp.bone || tp.w <= 0.01) continue;
        if (tp.bone.isPickable ? !tp.bone.isPickable() : (tp.bone.userData && tp.bone.userData.pickable === false)) continue;
        const d = Math.hypot(x - tp.x, y - tp.y);
        if (d <= jTol) jointHits.push({ bone: tp.bone, px: d, level: tp.level, x: tp.x, y: tp.y, hitKind: 'tail' });
      }
    }
    if (rs.ikPoleTargets) {
      for (let i = 0; i < rs.ikPoleTargets.length; i++) {
        const pt = rs.ikPoleTargets[i];
        if (!pt.bone || pt.w <= 0.01) continue;
        if (pt.bone.isPickable ? !pt.bone.isPickable() : (pt.bone.userData && pt.bone.userData.pickable === false)) continue;
        const d = Math.hypot(x - pt.x, y - pt.y);
        if (d <= jTol) jointHits.push({ bone: pt.bone, px: d, level: pt.level, x: pt.x, y: pt.y, hitKind: 'poleTarget' });
      }
    }
    if (jointHits.length) {
      jointHits.sort((a, b) => {
        if (Math.abs(a.px - b.px) > 1.5) return a.px - b.px;
        if (b.level !== a.level) return b.level - a.level;
        return a.bone.id - b.bone.id;
      });
      const first = jointHits[0];
      const candidates = [];
      const seen = new Set();
      for (const h of jointHits) {
        if (Math.hypot(h.x - first.x, h.y - first.y) <= 6 || h.px <= first.px + 4) {
          if (!seen.has(h.bone)) { seen.add(h.bone); candidates.push(h.bone); }
        }
      }
      return { bone: first.bone, px: first.px, level: first.level, hitKind: first.hitKind, candidates };
    }

    const segHits = [];
    for (let i = 0; i < rs.segs.length; i++) {
      const s = rs.segs[i];
      if (s.bone.isPickable ? !s.bone.isPickable() : (s.bone.userData && s.bone.userData.pickable === false)) continue;
      const { d } = pointSegment2D(x, y, s.ax, s.ay, s.bx, s.by);
      if (d <= sTol) {
        let lvl = levelMap ? levelMap.get(s.bone) : undefined;
        if (lvl === undefined) {
          lvl = 0;
          let p = s.bone.parent;
          while (p) { if (p.isBone) lvl++; p = p.parent; }
        }
        segHits.push({ bone: s.bone, px: d, level: lvl });
      }
    }
    if (rs.ikWidgets) {
      for (let i = 0; i < rs.ikWidgets.length; i++) {
        const w = rs.ikWidgets[i];
        if (!w.bone || (w.bone.isPickable ? !w.bone.isPickable() : (w.bone.userData && w.bone.userData.pickable === false))) continue;
        let minD = Infinity;
        for (let ei = 0; ei < w.edges.length; ei++) {
          const e = w.edges[ei];
          const { d } = pointSegment2D(x, y, e.ax, e.ay, e.bx, e.by);
          if (d < minD) minD = d;
        }
        if (minD <= sTol) {
          let lvl = levelMap ? levelMap.get(w.bone) : undefined;
          if (lvl === undefined) {
            lvl = 0;
            let p = w.bone.parent;
            while (p) { if (p.isBone) lvl++; p = p.parent; }
          }
          segHits.push({ bone: w.bone, px: minD, level: lvl });
        }
      }
    }
    if (!segHits.length) return null;
    segHits.sort((a, b) => {
      if (Math.abs(a.px - b.px) > 1.5) return a.px - b.px;
      if (b.level !== a.level) return b.level - a.level;
      return a.bone.id - b.bone.id;
    });
    const first = segHits[0];
    const candidates = [];
    const seen = new Set();
    for (const h of segHits) {
      if (h.px <= first.px + 4 && !seen.has(h.bone)) {
        seen.add(h.bone);
        candidates.push(h.bone);
      }
    }
    return { bone: first.bone, px: first.px, level: first.level, hitKind: 'segment', candidates };
  }

  // Picking aproximado en 3D contra todos los segmentos del esqueleto (padre→hijos y punta terminal).
  pick(rayOrCaster, maxDistance = Infinity) {
    const ray = rayOrCaster && rayOrCaster.ray ? rayOrCaster.ray : rayOrCaster;
    if (!this.visible || !this.bones.length || !ray || !ray.origin || !ray.direction) return null;
    const ro = ray.origin, rd = ray.direction;
    const hits = [];
    const testSeg = (bone, head, tail) => {
      const abx = tail.x - head.x, aby = tail.y - head.y, abz = tail.z - head.z;
      const ab2 = abx * abx + aby * aby + abz * abz;
      let t = 0;
      if (ab2 > 1e-8) {
        const w0x = head.x - ro.x, w0y = head.y - ro.y, w0z = head.z - ro.z;
        const a = rd.x * rd.x + rd.y * rd.y + rd.z * rd.z;
        const bDot = rd.x * abx + rd.y * aby + rd.z * abz;
        const c = ab2;
        const d = rd.x * w0x + rd.y * w0y + rd.z * w0z;
        const e = abx * w0x + aby * w0y + abz * w0z;
        const denom = a * c - bDot * bDot;
        if (denom > 1e-8) t = Math.max(0, Math.min(1, (bDot * d - a * e) / denom));
      }
      _p1.set(head.x + abx * t, head.y + aby * t, head.z + abz * t);
      const s = Math.max(0, (_p1.x - ro.x) * rd.x + (_p1.y - ro.y) * rd.y + (_p1.z - ro.z) * rd.z);
      _p2.set(ro.x + rd.x * s, ro.y + rd.y * s, ro.z + rd.z * s);
      const dist = _p1.distanceTo(_p2);
      const thresh = Math.max(0.05, Math.sqrt(ab2) * 0.18);
      if (dist <= thresh && dist < maxDistance) {
        let level = 0, p = bone.parent;
        while (p) { if (p.isBone) level++; p = p.parent; }
        hits.push({ bone, dist, level });
      }
    };

    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i];
      if (!b.visible || (b.isPickable ? !b.isPickable() : (b.userData && b.userData.pickable === false))) continue;
      b.updateWorldMatrix(true, false);
      const head = _v1.setFromMatrixPosition(b.matrixWorld);
      if (isIkBone(b)) {
        testSeg(b, head, head);
      }
      let testedChild = false;
      for (let j = 0; j < b.children.length; j++) {
        const c = b.children[j];
        if (c.isBone && c.visible) {
          c.updateWorldMatrix(true, false);
          if (!(isIkBone(b) && isIkBone(c))) {
            testSeg(b, head, _v2.setFromMatrixPosition(c.matrixWorld));
          }
          testedChild = true;
        }
      }
      if (!testedChild && !isIkBone(b)) {
        testSeg(b, head, b.getWorldTail(_v2));
      }
    }
    if (!hits.length) return null;
    hits.sort((a, b) => {
      if (Math.abs(a.dist - b.dist) > 0.02) return a.dist - b.dist;
      if (b.level !== a.level) return b.level - a.level;
      return a.bone.id - b.bone.id;
    });
    const bestDist = hits[0].dist;
    const ties = hits.filter((h) => Math.abs(h.dist - bestDist) <= 0.03).map((h) => h.bone);
    if (ties.length > 1 && this.selected) {
      const idx = ties.indexOf(this.selected);
      if (idx >= 0) return ties[(idx + 1) % ties.length];
    }
    return ties[0];
  }

  static invalidateScene(scene, opts = {}) {
    if (opts.gizmo && typeof opts.gizmo.invalidateRig === 'function') {
      opts.gizmo.invalidateRig();
    }
    if (scene && typeof scene.traverse === 'function') {
      scene.traverse((n) => {
        if (n.isSkeletonHelper && typeof n.invalidateRig === 'function') {
          n.invalidateRig();
        }
      });
    }
    if (opts.picker && typeof opts.picker.invalidateCache === 'function') {
      opts.picker.invalidateCache();
    }
    if (opts.mixer && typeof opts.mixer.invalidateCache === 'function') {
      opts.mixer.invalidateCache();
    }
  }

  dispose() {
    this.linesMesh.geometry.dispose();
    this.linesMesh.material.dispose();
    this.jointsMesh.geometry.dispose();
    this.jointsMesh.material.dispose();
    return this;
  }
}
