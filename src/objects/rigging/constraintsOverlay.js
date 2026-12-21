import { Vec3 } from '../../math/Vec3.js';
import { getNodeConstraints, computeMagnetSnapPoints } from './constraints.js';

let _activePreviewDraft = null;

/**
 * Establece (o limpia con null) el borrador activo del asistente hidráulico flotante
 * para dibujarlo en tiempo real en el visor 3D (línea punteada A → Intermedios → B y puntos R/R2).
 */
export function setConstraintPreviewDraft(draft) {
  _activePreviewDraft = draft || null;
}

export function getConstraintPreviewDraft() {
  return _activePreviewDraft;
}

function _projectWorld(wx, wy, wz, vMat, pMat, W, H) {
  const v = vMat?.elements;
  const p = pMat?.elements;
  if (!v || !p) return null;
  const vx = v[0] * wx + v[4] * wy + v[8] * wz + v[12];
  const vy = v[1] * wx + v[5] * wy + v[9] * wz + v[13];
  const vz = v[2] * wx + v[6] * wy + v[10] * wz + v[14];
  const vw = v[3] * wx + v[7] * wy + v[11] * wz + v[15];

  const cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12] * vw;
  const cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13] * vw;
  const cz = p[2] * vx + p[6] * vy + p[10] * vz + p[14] * vw;
  const cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15] * vw;
  if (cw <= 1e-4) return null;
  const invW = 1 / cw;
  const ndcZ = cz * invW;
  if (ndcZ < -1 || ndcZ > 1.2) return null;
  return {
    x: (cx * invW * 0.5 + 0.5) * W,
    y: (0.5 - cy * invW * 0.5) * H,
    z: ndcZ,
  };
}

function _draw3DRingVectors(ctx, cx, cy, cz, u, v, r, vMat, pMat, W, H) {
  const steps = 36;
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const ca = Math.cos(a) * r;
    const sa = Math.sin(a) * r;
    const x = cx + u.x * ca + v.x * sa;
    const y = cy + u.y * ca + v.y * sa;
    const z = cz + u.z * ca + v.z * sa;
    const pt = _projectWorld(x, y, z, vMat, pMat, W, H);
    if (!pt) {
      started = false;
      continue;
    }
    if (!started) {
      ctx.moveTo(pt.x, pt.y);
      started = true;
    } else {
      ctx.lineTo(pt.x, pt.y);
    }
  }
  ctx.stroke();
}

function _orthonormalBasis(axisVec) {
  const n = new Vec3().copy(axisVec);
  if (n.lengthSq() < 1e-8) n.set(0, 0, 1);
  else n.normalize();
  const ref = Math.abs(n.y) < 0.9 ? new Vec3(0, 1, 0) : new Vec3(1, 0, 0);
  const u = new Vec3().crossVectors(ref, n).normalize();
  const v = new Vec3().crossVectors(n, u).normalize();
  return { u, v, n };
}

function _getWorldPointFromLocalOffset(node, localOffset) {
  if (!node) return new Vec3();
  node.updateWorldMatrix(true, false);
  const off = Array.isArray(localOffset) ? localOffset : [0, 0, 0];
  return new Vec3(Number(off[0]) || 0, Number(off[1]) || 0, Number(off[2]) || 0).applyMatrix4(node.matrixWorld);
}

function _getWorldDirFromLocal(node, localDir) {
  if (!node) return new Vec3(0, 0, 1);
  node.updateWorldMatrix(true, false);
  const m = node.matrixWorld?.elements;
  const d = Array.isArray(localDir) ? localDir : [0, 0, 1];
  const lx = Number(d[0]) || 0;
  const ly = Number(d[1]) || 0;
  const lz = Number(d[2]) || 0;
  if (!m) return new Vec3(lx, ly, lz).normalize();
  const wx = m[0] * lx + m[4] * ly + m[8] * lz;
  const wy = m[1] * lx + m[5] * ly + m[9] * lz;
  const wz = m[2] * lx + m[6] * ly + m[10] * lz;
  const out = new Vec3(wx, wy, wz);
  if (out.lengthSq() < 1e-8) return new Vec3(0, 0, 1);
  return out.normalize();
}

function _drawSmallGreenJoint(ctx, vMat, pMat, W, H, centerW, axisW, type, radius, label, isHighlighted) {
  const r = Math.min(Math.max(Number(radius) || 0.22, 0.14), 0.36);
  const mainCol = isHighlighted ? '#86efac' : '#22c55e';
  const dimCol = isHighlighted ? 'rgba(134, 239, 172, 0.8)' : 'rgba(34, 197, 94, 0.65)';

  const center2d = _projectWorld(centerW.x, centerW.y, centerW.z, vMat, pMat, W, H);
  if (!center2d) return;

  ctx.save();
  if (type === 'R2' || type === 'ball') {
    // R2: líneas de canvas en cruz 3D (como los gizmos de luces) — sin mallas 3D en la escena
    const { u, v, n } = _orthonormalBasis(axisW);
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = isHighlighted ? 1.9 : 1.45;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);
    ctx.strokeStyle = dimCol;
    ctx.lineWidth = isHighlighted ? 1.55 : 1.2;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, v, n, r, vMat, pMat, W, H);
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, n, r * 0.94, vMat, pMat, W, H);
  } else {
    // R: círculo verde 3D proyectado en canvas mostrando exactamente hacia dónde gira + punto indicador
    const { u, v } = _orthonormalBasis(axisW);
    ctx.strokeStyle = 'rgba(10, 14, 18, 0.55)';
    ctx.lineWidth = isHighlighted ? 3.2 : 2.6;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);

    ctx.strokeStyle = mainCol;
    ctx.lineWidth = isHighlighted ? 2.0 : 1.6;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);

    // Eje perpendicular corto para ver claramente la orientación de R
    const axTip = new Vec3(centerW.x + axisW.x * r * 0.72, centerW.y + axisW.y * r * 0.72, centerW.z + axisW.z * r * 0.72);
    const axOpp = new Vec3(centerW.x - axisW.x * r * 0.72, centerW.y - axisW.y * r * 0.72, centerW.z - axisW.z * r * 0.72);
    const p1 = _projectWorld(axOpp.x, axOpp.y, axOpp.z, vMat, pMat, W, H);
    const p2 = _projectWorld(axTip.x, axTip.y, axTip.z, vMat, pMat, W, H);
    if (p1 && p2) {
      ctx.strokeStyle = dimCol;
      ctx.lineWidth = 1.15;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Punto indicador en el borde del círculo (hacia donde oscila)
    const dotW = new Vec3(
      centerW.x + v.x * r,
      centerW.y + v.y * r,
      centerW.z + v.z * r
    );
    const dot2d = _projectWorld(dotW.x, dotW.y, dotW.z, vMat, pMat, W, H);
    if (dot2d) {
      ctx.fillStyle = '#bbf7d0';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(dot2d.x, dot2d.y, isHighlighted ? 4.0 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Punto central pequeño
  ctx.fillStyle = mainCol;
  ctx.beginPath();
  ctx.arc(center2d.x, center2d.y, isHighlighted ? 3.2 : 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Etiqueta compacta R / R2
  if (label) {
    ctx.font = '700 9.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(10, 14, 18, 0.85)';
    ctx.strokeText(label, center2d.x + 8, center2d.y - 8);
    ctx.fillStyle = '#86efac';
    ctx.fillText(label, center2d.x + 8, center2d.y - 8);
  }
  ctx.restore();
}

function _drawWaypointMarker(ctx, vMat, pMat, W, H, centerW, axisW, role, radius, label, isHighlighted, isExtended) {
  const r = Math.min(Math.max(Number(radius) || 0.2, 0.14), 0.34);
  const center2d = _projectWorld(centerW.x, centerW.y, centerW.z, vMat, pMat, W, H);
  if (!center2d) return;

  ctx.save();
  if (role === 'INT2') {
    const mainCol = isExtended ? '#f0abfc' : isHighlighted ? '#d8b4fe' : '#a855f7';
    const dimCol = isExtended ? 'rgba(240, 171, 252, 0.85)' : 'rgba(168, 85, 247, 0.65)';
    const { u, v, n } = _orthonormalBasis(axisW);
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = isHighlighted || isExtended ? 2.0 : 1.5;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);
    ctx.strokeStyle = dimCol;
    ctx.lineWidth = isHighlighted || isExtended ? 1.55 : 1.2;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, v, n, r, vMat, pMat, W, H);
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, n, r * 0.94, vMat, pMat, W, H);
    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.arc(center2d.x, center2d.y, isHighlighted || isExtended ? 3.5 : 2.8, 0, Math.PI * 2);
    ctx.fill();
    if (label) {
      const txt = isExtended ? `${label} · libre` : label;
      ctx.font = '700 9.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.88)';
      ctx.strokeText(txt, center2d.x + 8, center2d.y - 8);
      ctx.fillStyle = mainCol;
      ctx.fillText(txt, center2d.x + 8, center2d.y - 8);
    }
  } else if (role === 'INT') {
    const mainCol = isExtended ? '#5eead4' : isHighlighted ? '#2dd4bf' : '#14b8a6';
    const dimCol = isExtended ? 'rgba(94, 234, 212, 0.85)' : 'rgba(20, 184, 166, 0.65)';
    const { u, v } = _orthonormalBasis(axisW);
    ctx.strokeStyle = 'rgba(10, 14, 18, 0.55)';
    ctx.lineWidth = isHighlighted || isExtended ? 3.2 : 2.6;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = isHighlighted || isExtended ? 2.1 : 1.65;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);

    const axTip = new Vec3(centerW.x + axisW.x * r * 0.72, centerW.y + axisW.y * r * 0.72, centerW.z + axisW.z * r * 0.72);
    const axOpp = new Vec3(centerW.x - axisW.x * r * 0.72, centerW.y - axisW.y * r * 0.72, centerW.z - axisW.z * r * 0.72);
    const p1 = _projectWorld(axOpp.x, axOpp.y, axOpp.z, vMat, pMat, W, H);
    const p2 = _projectWorld(axTip.x, axTip.y, axTip.z, vMat, pMat, W, H);
    if (p1 && p2) {
      ctx.strokeStyle = dimCol;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const dotW = new Vec3(centerW.x + v.x * r, centerW.y + v.y * r, centerW.z + v.z * r);
    const dot2d = _projectWorld(dotW.x, dotW.y, dotW.z, vMat, pMat, W, H);
    if (dot2d) {
      ctx.fillStyle = '#ccfbf1';
      ctx.strokeStyle = '#134e4a';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(dot2d.x, dot2d.y, isHighlighted || isExtended ? 4.0 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.arc(center2d.x, center2d.y, isHighlighted || isExtended ? 3.4 : 2.7, 0, Math.PI * 2);
    ctx.fill();

    if (label) {
      const txt = isExtended ? `${label} · libre` : label;
      ctx.font = '700 9.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.88)';
      ctx.strokeText(txt, center2d.x + 8, center2d.y - 8);
      ctx.fillStyle = mainCol;
      ctx.fillText(txt, center2d.x + 8, center2d.y - 8);
    }
  } else {
    // Punto separador (P): rombo ámbar nítido
    const mainCol = isHighlighted ? '#fde68a' : '#f59e0b';
    const d = isHighlighted ? 7.5 : 6.0;
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = 'rgba(10, 14, 18, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(center2d.x, center2d.y - d);
    ctx.lineTo(center2d.x + d, center2d.y);
    ctx.lineTo(center2d.x, center2d.y + d);
    ctx.lineTo(center2d.x - d, center2d.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (label) {
      ctx.font = '700 9.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.88)';
      ctx.strokeText(label, center2d.x + 9, center2d.y - 7);
      ctx.fillStyle = mainCol;
      ctx.fillText(label, center2d.x + 9, center2d.y - 7);
    }
  }
  ctx.restore();
}

/**
 * Dibuja los marcadores verdes R (1 eje) y R2 (rótula cruzada), los puntos intermedios
 * separadores (P) / articulaciones doblables (INT / INT2) y la vista previa de la cadena
 * A → Intermedios / Puntos → B cuando el asistente hidráulico está abierto.
 */
export function drawConstraintsOverlay(ctx, camera, scene, W, H, options = {}) {
  if (!ctx || !camera || !scene) return;
  const selected = options.selected || null;
  const selectedSet = options.selectedSet || new Set();
  const draft = _activePreviewDraft;

  camera.updateWorldMatrix(true, false);
  const vMat = camera.viewMatrix;
  const pMat = camera.projectionMatrix;
  if (!vMat || !pMat) return;

  // Determinar qué rigIds están relacionados con la selección actual (para no ensuciar objetos ajenos)
  const visibleRigIds = new Set();
  if (draft?.rigId) visibleRigIds.add(draft.rigId);

  const allNodes = [];
  scene.traverse((n) => {
    const list = getNodeConstraints(n);
    if (!list.length) return;
    allNodes.push({ node: n, list });
    const isDirectlySelected = n === selected || selectedSet.has(n);
    for (const c of list) {
      if (!c) continue;
      if (isDirectlySelected && c.rigId) visibleRigIds.add(c.rigId);
      if (c.rigId && (selectedSet.has(c.target) || selectedSet.has(c.anchorB))) {
        visibleRigIds.add(c.rigId);
      }
    }
  });

  ctx.save();

  // 1) Dibujar articulaciones R / R2 y puntos intermedios P / INT / INT2 guardados relevantes a la selección actual
  for (const { node, list } of allNodes) {
    if (!node || node.visible === false) continue;
    const isNodeSel = node === selected || selectedSet.has(node);
    for (const c of list) {
      if (!c || c.enabled === false || c.isPreview) continue;
      if (c.type !== 'hinge' && c.type !== 'ball' && c.type !== 'waypoint') continue;
      // Solo mostrar si es del objeto seleccionado o de un conjunto hidráulico visible
      if (!isNodeSel && !(c.rigId && visibleRigIds.has(c.rigId))) continue;
      // Si el draft actual ya está editando este mismo rigId, evitamos dibujarlo duplicado
      if (draft?.rigId && c.rigId === draft.rigId) continue;

      if (c.type === 'waypoint') {
        const wpRole = c.rigRole === 'INT' || c.rigRole === 'INT2' ? c.rigRole : 'P';
        const centerW = _getWorldPointFromLocalOffset(node, [0, 0, 0]);
        const axisW = _getWorldDirFromLocal(node, c.axisDir);

        // Línea punteada conectando prev -> wp -> next para ver la separación claramente
        if (c.target && c.anchorB) {
          const pts = [c.target, node, c.anchorB].map((p) => {
            p.updateWorldMatrix(true, false);
            const mw = p.matrixWorld?.elements;
            return mw ? _projectWorld(mw[12], mw[13], mw[14], vMat, pMat, W, H) : null;
          });
          if (pts[0] && pts[1] && pts[2]) {
            ctx.save();
            ctx.strokeStyle = c._isExtended
              ? 'rgba(94, 234, 212, 0.9)'
              : wpRole === 'INT2'
              ? 'rgba(192, 132, 252, 0.72)'
              : wpRole === 'INT'
              ? 'rgba(45, 212, 191, 0.72)'
              : 'rgba(251, 191, 36, 0.72)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            ctx.lineTo(pts[1].x, pts[1].y);
            ctx.lineTo(pts[2].x, pts[2].y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
        }

        _drawWaypointMarker(
          ctx,
          vMat,
          pMat,
          W,
          H,
          centerW,
          axisW,
          wpRole,
          c.markerRadius || 0.2,
          wpRole,
          isNodeSel,
          Boolean(c._isExtended)
        );
        continue;
      }

      const centerW = _getWorldPointFromLocalOffset(node, c.localOffset);
      const axisW = _getWorldDirFromLocal(node, c.axisDir);
      _drawSmallGreenJoint(
        ctx,
        vMat,
        pMat,
        W,
        H,
        centerW,
        axisW,
        c.type === 'ball' ? 'R2' : 'R',
        c.markerRadius || 0.22,
        c.type === 'ball' ? 'R2' : 'R',
        isNodeSel
      );
    }
  }

  // 2) Vista previa activa del asistente flotante (cadena A → Intermedios / Puntos → B y joints R/R2)
  if (draft) {
    const chain = [];
    if (Array.isArray(draft.chainNodes) && draft.chainNodes.length > 0) {
      let mCount = 0;
      let pCount = 0;
      for (const entry of draft.chainNodes) {
        if (!entry?.node) continue;
        if (entry.kind === 'A') chain.push({ node: entry.node, tag: 'A', color: '#fb923c' });
        else if (entry.kind === 'B') chain.push({ node: entry.node, tag: 'B', color: '#38bdf8' });
        else if (entry.kind === 'P') {
          pCount++;
          chain.push({ node: entry.node, tag: `P${pCount}`, color: '#f59e0b', role: 'P' });
        } else if (entry.kind === 'INT') {
          chain.push({ node: entry.node, tag: 'INT', color: '#14b8a6', role: 'INT', axisDir: entry.axisDir });
        } else if (entry.kind === 'INT2') {
          chain.push({ node: entry.node, tag: 'INT2', color: '#a855f7', role: 'INT2', axisDir: entry.axisDir });
        } else {
          mCount++;
          chain.push({ node: entry.node, tag: `M${mCount}`, color: '#4ade80' });
        }
      }
    } else {
      if (draft.anchorA) chain.push({ node: draft.anchorA, tag: 'A', color: '#fb923c' });
      if (Array.isArray(draft.intermediates)) {
        draft.intermediates.forEach((m, i) => {
          if (m) chain.push({ node: m, tag: `M${i + 1}`, color: '#4ade80' });
        });
      }
      if (draft.anchorB) chain.push({ node: draft.anchorB, tag: 'B', color: '#38bdf8' });
    }

    // Línea punteada ordenando la cadena
    if (chain.length >= 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      let started = false;
      for (const item of chain) {
        item.node.updateWorldMatrix(true, false);
        const mw = item.node.matrixWorld?.elements;
        if (!mw) continue;
        const p2 = _projectWorld(mw[12], mw[13], mw[14], vMat, pMat, W, H);
        if (!p2) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p2.x, p2.y);
          started = true;
        } else {
          ctx.lineTo(p2.x, p2.y);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Puntos A / M1..Mn / P1..Pn / INT / INT2 / B
    for (const item of chain) {
      item.node.updateWorldMatrix(true, false);
      const mw = item.node.matrixWorld?.elements;
      if (!mw) continue;
      if (item.role === 'P' || item.role === 'INT' || item.role === 'INT2') {
        const centerW = new Vec3(mw[12], mw[13], mw[14]);
        const axisW = _getWorldDirFromLocal(item.node, item.axisDir || [0, 0, 1]);
        _drawWaypointMarker(
          ctx,
          vMat,
          pMat,
          W,
          H,
          centerW,
          axisW,
          item.role,
          0.2,
          item.tag,
          item.node === selected,
          false
        );
        continue;
      }

      const p2 = _projectWorld(mw[12], mw[13], mw[14], vMat, pMat, W, H);
      if (!p2) continue;
      ctx.fillStyle = item.color;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p2.x, p2.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 10px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.88)';
      ctx.strokeText(item.tag, p2.x + 7, p2.y - 7);
      ctx.fillStyle = item.color;
      ctx.fillText(item.tag, p2.x + 7, p2.y - 7);
    }

    // Marcadores R / R2 del borrador
    if (Array.isArray(draft.joints)) {
      draft.joints.forEach((j, idx) => {
        if (!j?.node) return;
        const centerW = _getWorldPointFromLocalOffset(j.node, j.localOffset);
        const axisW = _getWorldDirFromLocal(j.node, j.axisDir);
        const isHi = draft.selectedJointId === j.id || j.node === selected;
        _drawSmallGreenJoint(
          ctx,
          vMat,
          pMat,
          W,
          H,
          centerW,
          axisW,
          j.type === 'R2' ? 'R2' : 'R',
          j.markerRadius || 0.22,
          j.type === 'R2' ? `R2` : `R`,
          isHi
        );
        // Mostrar mini puntos de imán (Centro, P1, P2) en la pieza del marcador activo
        if (isHi) {
          const snap = computeMagnetSnapPoints(j.node);
          for (const pt of [snap.centerWorld, snap.tipAWorld, snap.tipBWorld]) {
            const sp = _projectWorld(pt.x, pt.y, pt.z, vMat, pMat, W, H);
            if (!sp) continue;
            ctx.fillStyle = 'rgba(134, 239, 172, 0.72)';
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        void idx;
      });
    }
  }

  ctx.restore();
}
