import { Vec3 } from '../../math/Vec3.js';
import { Mat4 } from '../../math/Mat4.js';
import { getMirrorRefFrame, buildMirrorEditOverlay } from '../modifiers.js';
import { resolveModifierObjectRef } from '../subsurf/subsurfState.js';

const _tmpVec = new Vec3();
const _tmpPos = new Vec3();
const _vpMat = new Mat4();
const _mvpMat = new Mat4();

// Adaptive thresholds for keeping the 2D Edit Mode overlay responsive on high-poly meshes
const MAX_BG_VERT_DRAW = 6000;
const MAX_VERT_ARC_DRAW = 6000;
const MAX_VERT_DOT_SAMPLES = 12000;
const MAX_FULL_EDGE_DRAW = 24000;
const MAX_FACE_DOT_DRAW = 10000;
const MAX_PROP_DOT_DRAW = 1500;

function ensureProjBuffers(editor, count) {
  let buf = editor._projBuf;
  if (!buf || buf.cap < count) {
    const cap = Math.max(count, buf ? buf.cap * 2 : 1024);
    buf = {
      cap,
      x: new Float32Array(cap),
      y: new Float32Array(cap),
      w: new Float32Array(cap),
    };
    editor._projBuf = buf;
  }
  return buf;
}

function projectBaseVertsFlat(editor, camera, mesh, base, W, H, vertsOverride = null) {
  mesh.updateWorldMatrix(true, false);
  _vpMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _mvpMat.multiplyMatrices(_vpMat, mesh.matrixWorld);
  const m = _mvpMat.elements;
  const m0 = m[0], m4 = m[4], m8 = m[8], m12 = m[12];
  const m1 = m[1], m5 = m[5], m9 = m[9], m13 = m[13];
  const m3 = m[3], m7 = m[7], m11 = m[11], m15 = m[15];
  const halfW = W * 0.5;
  const halfH = H * 0.5;

  const verts = vertsOverride || base.verts;
  const V = verts.length;
  const buf = ensureProjBuffers(editor, V);
  const bx = buf.x, by = buf.y, bw = buf.w;

  for (let i = 0; i < V; i++) {
    const v = verts[i];
    const vx = v.x, vy = v.y, vz = v.z;
    const cw = m3 * vx + m7 * vy + m11 * vz + m15;
    bw[i] = cw;
    if (cw <= 0.01) {
      bx[i] = 0;
      by[i] = 0;
      continue;
    }
    const invW = 1 / cw;
    const cx = m0 * vx + m4 * vy + m8 * vz + m12;
    const cy = m1 * vx + m5 * vy + m9 * vz + m13;
    bx[i] = (cx * invW + 1) * halfW;
    by[i] = (1 - cy * invW) * halfH;
  }
  return buf;
}

export function projectBaseVertsImpl(editor, camera, mesh, base, W, H) {
  mesh.updateWorldMatrix(true, false);
  const pts = new Array(base.verts.length);
  for (let i = 0; i < base.verts.length; i++) {
    const v = base.verts[i];
    _tmpVec.set(v.x, v.y, v.z).applyMatrix4(mesh.matrixWorld);
    pts[i] = editor._renderer2d.project(camera, _tmpVec, W, H);
  }
  return pts;
}

export function drawBoxSelectRectImpl(editor, ctx, bd) {
  const isYellow = editor.multiSelectMode || bd.additive || bd.shift;
  const strokeCol = isYellow ? '#facc15' : '#38bdf8';
  const fillCol = isYellow ? 'rgba(250, 204, 21, 0.18)' : 'rgba(56, 189, 248, 0.16)';
  if (!bd.started) {
    if (!bd.armed) return;
    const cx = bd.x0;
    const cy = bd.y0;
    const r = 14;
    const arm = 6;
    ctx.save();
    ctx.strokeStyle = strokeCol;
    ctx.fillStyle = fillCol;
    ctx.lineWidth = 1.8;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r + arm); ctx.lineTo(cx - r, cy - r); ctx.lineTo(cx - r + arm, cy - r);
    ctx.moveTo(cx + r - arm, cy - r); ctx.lineTo(cx + r, cy - r); ctx.lineTo(cx + r, cy - r + arm);
    ctx.moveTo(cx + r, cy + r - arm); ctx.lineTo(cx + r, cy + r); ctx.lineTo(cx + r - arm, cy + r);
    ctx.moveTo(cx - r + arm, cy + r); ctx.lineTo(cx - r, cy + r); ctx.lineTo(cx - r, cy + r - arm);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const x = Math.min(bd.x0, bd.x1);
  const y = Math.min(bd.y0, bd.y1);
  const w = Math.abs(bd.x1 - bd.x0);
  const h = Math.abs(bd.y1 - bd.y0);
  if (w < 2 && h < 2) return;
  ctx.save();
  ctx.fillStyle = fillCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 4]);
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

export function drawCutPreviewImpl(editor, ctx, camera, mesh, cd, W, H) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (cd.mode === 'loop' && cd.preview?.previewSegments?.length) {
    mesh.updateWorldMatrix(true, false);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (const [a, b] of cd.preview.previewSegments) {
      _tmpPos.set(a.x, a.y, a.z).applyMatrix4(mesh.matrixWorld);
      _tmpVec.set(b.x, b.y, b.z).applyMatrix4(mesh.matrixWorld);
      const pa = editor._renderer2d.project(camera, _tmpPos, W, H);
      const pb = editor._renderer2d.project(camera, _tmpVec, W, H);
      if (!pa || !pb || pa.w <= 0.01 || pb.w <= 0.01) continue;
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.stroke();

    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cd.x0, cd.y0);
    ctx.lineTo(cd.x1, cd.y1);
    ctx.stroke();
  } else if (cd.mode === 'scissors') {
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(cd.x0, cd.y0);
    ctx.lineTo(cd.x1, cd.y1);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = '#34d399';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 1.2;
    for (const [px, py] of [[cd.x0, cd.y0], [cd.x1, cd.y1]]) {
      ctx.beginPath();
      ctx.moveTo(px, py - 5);
      ctx.lineTo(px + 5, py);
      ctx.lineTo(px, py + 5);
      ctx.lineTo(px - 5, py);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(cd.x0, cd.y0);
    ctx.lineTo(cd.x1, cd.y1);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cd.x0, cd.y0, 4, 0, Math.PI * 2);
    ctx.arc(cd.x1, cd.y1, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawPassiveCageImpl(editor, ctx, camera, mesh, base, W, H, isSelected, isMulti = false) {
  const buf = projectBaseVertsFlat(editor, camera, mesh, base, W, H);
  const bx = buf.x, by = buf.y, bw = buf.w;
  const V = base.verts.length;
  const edges = base.getEdges();
  const E = edges.length;
  const edgeStep = E > MAX_FULL_EDGE_DRAW ? Math.ceil(E / MAX_FULL_EDGE_DRAW) : 1;
  const pad = 8;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = isMulti
    ? 'rgba(250, 204, 21, 0.96)'
    : isSelected
    ? 'rgba(251, 191, 36, 0.9)'
    : 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = isMulti ? 1.85 : isSelected ? 1.55 : 1.1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  for (let i = 0; i < E; i += edgeStep) {
    const e = edges[i];
    const ia = e.a, ib = e.b;
    if (bw[ia] <= 0.01 || bw[ib] <= 0.01) continue;
    const ax = bx[ia], ay = by[ia], ex = bx[ib], ey = by[ib];
    if ((ax < -pad && ex < -pad) || (ax > W + pad && ex > W + pad) || (ay < -pad && ey < -pad) || (ay > H + pad && ey > H + pad)) continue;
    if (edgeStep > 1 && Math.abs(ax - ex) + Math.abs(ay - ey) < 0.75) continue;
    ctx.moveTo(ax, ay);
    ctx.lineTo(ex, ey);
  }
  ctx.stroke();

  if (isSelected && V <= MAX_BG_VERT_DRAW) {
    ctx.setLineDash([]);
    ctx.fillStyle = isMulti ? 'rgba(253, 224, 71, 0.98)' : 'rgba(251, 191, 36, 0.92)';
    const r = isMulti ? 2.9 : 2.5;
    for (let i = 0; i < V; i++) {
      if (bw[i] <= 0.01) continue;
      const px = bx[i], py = by[i];
      if (px < -pad || px > W + pad || py < -pad || py > H + pad) continue;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawActiveEditMeshImpl(editor, ctx, camera, mesh, base, W, H) {
  const mirrorOverlay = buildMirrorEditOverlay(base, mesh._modifiers, mesh, resolveModifierObjectRef);
  const hasMir = Boolean(mirrorOverlay);
  const buf = projectBaseVertsFlat(editor, camera, mesh, base, W, H, hasMir ? mirrorOverlay.verts : null);
  const bx = buf.x, by = buf.y, bw = buf.w;
  const V = hasMir ? mirrorOverlay.verts.length : base.verts.length;
  const realV = hasMir ? mirrorOverlay.realVertCount : V;
  const vertSrc = hasMir ? mirrorOverlay.vertSrc : null;
  const F = hasMir ? mirrorOverlay.faces.length : base.faces.length;
  const realF = hasMir ? mirrorOverlay.realFaceCount : F;
  const edges = hasMir ? mirrorOverlay.edges : base.getEdges();
  const E = edges.length;
  const realE = hasMir ? mirrorOverlay.realEdgeCount : E;
  const hov = editor.hoverElement;
  const activeSideId = hasMir ? (editor._activeMirrorSideId || 0) : 0;
  const hovSideId = hasMir && hov ? (hov.mirrorSideId || 0) : 0;
  const multi = editor.multiSelectMode;
  const selMode = editor.selectionMode;
  const hasCreases = Boolean(base.creases && base.creases.size > 0);
  const pad = 10;

  const faceFillSel = multi ? 'rgba(250, 204, 21, 0.38)' : 'rgba(249, 115, 22, 0.28)';
  const faceStrokeSel = multi ? '#facc15' : 'rgba(251, 146, 60, 0.92)';
  const dotSel = multi ? '#fde047' : '#fb923c';
  const edgeSel = multi ? '#fde047' : '#fb923c';

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1) Caras seleccionadas y hover (incluye copias reflejadas cuando «Mostrar toda la malla» está activo)
  if (selMode === 'face') {
    const drawFaceVerts = (f, isSel, isMirror) => {
      if (!f || !f.length) return;
      for (let i = 0; i < f.length; i++) {
        if (bw[f[i]] <= 0.01) return;
      }
      ctx.beginPath();
      let cx = 0, cy = 0;
      for (let i = 0; i < f.length; i++) {
        const vi = f[i];
        const px = bx[vi], py = by[vi];
        cx += px;
        cy += py;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = isSel
        ? (isMirror ? (multi ? 'rgba(250, 204, 21, 0.24)' : 'rgba(249, 115, 22, 0.18)') : faceFillSel)
        : (isMirror ? 'rgba(56, 189, 248, 0.11)' : 'rgba(56, 189, 248, 0.16)');
      ctx.fill();
      ctx.strokeStyle = isSel
        ? (isMirror ? (multi ? 'rgba(250, 204, 21, 0.72)' : 'rgba(251, 146, 60, 0.68)') : faceStrokeSel)
        : 'rgba(125, 211, 252, 0.8)';
      ctx.lineWidth = isSel ? (isMirror ? 1.5 : 2.0) : 1.3;
      ctx.stroke();

      cx /= f.length;
      cy /= f.length;
      ctx.fillStyle = isSel ? dotSel : '#7dd3fc';
      ctx.beginPath();
      ctx.arc(cx, cy, isSel ? (isMirror ? 3.0 : 3.8) : 2.6, 0, Math.PI * 2);
      ctx.fill();
    };

    const hovFace = hov && hov.type === 'face' ? hov.index : -1;
    if (hasMir) {
      let drawnSel = 0;
      for (let fi = 0; fi < F; fi++) {
        const mf = mirrorOverlay.faces[fi];
        const srcFi = mf.srcFace;
        const isSel = editor.selectedFaces.has(srcFi);
        const isHov = !isSel && srcFi === hovFace;
        if (!isSel && !isHov) continue;
        if (isSel && ++drawnSel > 6000) break;
        const sideId = mirrorOverlay.faceSide[fi] || 0;
        const isSecondary = isSel ? sideId !== activeSideId : sideId !== hovSideId;
        drawFaceVerts(mf.verts, isSel, isSecondary);
      }
    } else {
      if (hovFace >= 0 && !editor.selectedFaces.has(hovFace)) {
        drawFaceVerts(base.faces[hovFace], false, false);
      }
      if (editor.selectedFaces.size > 0) {
        let drawn = 0;
        for (const fi of editor.selectedFaces) {
          drawFaceVerts(base.faces[fi], true, false);
          if (++drawn >= 4000) break;
        }
      }
    }
  }

  // 2) Aristas de alambre (LOD adaptativo + descarte fuera de pantalla y sub-píxel)
  const edgeStep = E > MAX_FULL_EDGE_DRAW ? Math.ceil(E / MAX_FULL_EDGE_DRAW) : 1;
  const isEdgeMode = selMode === 'edge';
  const hovEdge = isEdgeMode && hov && hov.type === 'edge' ? hov.index : -1;
  const selEdges = editor.selectedEdges;

  ctx.beginPath();
  ctx.strokeStyle = edgeStep > 1 ? 'rgba(245, 242, 237, 0.3)' : 'rgba(245, 242, 237, 0.42)';
  ctx.lineWidth = edgeStep > 1 ? 0.9 : 1.2;
  for (let ei = 0; ei < realE; ei += edgeStep) {
    const e = edges[ei];
    const srcEi = hasMir ? e.srcEdge : ei;
    if (isEdgeMode && (selEdges.has(srcEi) || srcEi === hovEdge)) continue;
    if (hasCreases && base.getEdgeCrease(e.a, e.b) > 0.01) continue;
    const ia = e.a, ib = e.b;
    if (bw[ia] <= 0.01 || bw[ib] <= 0.01) continue;
    const ax = bx[ia], ay = by[ia], ex = bx[ib], ey = by[ib];
    if ((ax < -pad && ex < -pad) || (ax > W + pad && ex > W + pad) || (ay < -pad && ey < -pad) || (ay > H + pad && ey > H + pad)) continue;
    if (edgeStep > 1 && Math.abs(ax - ex) + Math.abs(ay - ey) < 0.75) continue;
    ctx.moveTo(ax, ay);
    ctx.lineTo(ex, ey);
  }
  ctx.stroke();

  if (hasMir && E > realE) {
    ctx.beginPath();
    ctx.strokeStyle = edgeStep > 1 ? 'rgba(125, 211, 252, 0.24)' : 'rgba(125, 211, 252, 0.36)';
    ctx.lineWidth = edgeStep > 1 ? 0.8 : 1.05;
    for (let ei = realE; ei < E; ei += edgeStep) {
      const e = edges[ei];
      if (isEdgeMode && (selEdges.has(e.srcEdge) || e.srcEdge === hovEdge)) continue;
      const ia = e.a, ib = e.b;
      if (bw[ia] <= 0.01 || bw[ib] <= 0.01) continue;
      const ax = bx[ia], ay = by[ia], ex = bx[ib], ey = by[ib];
      if ((ax < -pad && ex < -pad) || (ax > W + pad && ex > W + pad) || (ay < -pad && ey < -pad) || (ay > H + pad && ey > H + pad)) continue;
      if (edgeStep > 1 && Math.abs(ax - ex) + Math.abs(ay - ey) < 0.75) continue;
      ctx.moveTo(ax, ay);
      ctx.lineTo(ex, ey);
    }
    ctx.stroke();
  }

  // 3) Aristas con dureza (creases)
  if (hasCreases) {
    for (let ei = 0; ei < realE; ei++) {
      const e = edges[ei];
      const cr = base.getEdgeCrease(e.a, e.b);
      if (cr <= 0.01) continue;
      if (isEdgeMode && selEdges.has(hasMir ? e.srcEdge : ei)) continue;
      const ia = e.a, ib = e.b;
      if (bw[ia] <= 0.01 || bw[ib] <= 0.01) continue;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.45 + cr * 0.5})`;
      ctx.lineWidth = 1.5 + cr * 1.4;
      ctx.moveTo(bx[ia], by[ia]);
      ctx.lineTo(bx[ib], by[ib]);
      ctx.stroke();
    }
  }

  // 4) Aristas seleccionadas y hover
  if (isEdgeMode) {
    const drawHiEdge = (ei, isSel, isMirror) => {
      const e = edges[ei];
      if (!e) return;
      const ia = e.a, ib = e.b;
      if (bw[ia] <= 0.01 || bw[ib] <= 0.01) return;
      ctx.beginPath();
      ctx.strokeStyle = isSel
        ? (isMirror ? (multi ? 'rgba(253, 224, 71, 0.72)' : 'rgba(251, 146, 60, 0.72)') : edgeSel)
        : '#38bdf8';
      ctx.lineWidth = isSel ? (isMirror ? 2.4 : 3.2) : (isMirror ? 1.8 : 2.2);
      ctx.moveTo(bx[ia], by[ia]);
      ctx.lineTo(bx[ib], by[ib]);
      ctx.stroke();
    };
    if (hasMir) {
      let drawn = 0;
      for (let ei = 0; ei < E; ei++) {
        const srcEi = edges[ei].srcEdge;
        const isSel = selEdges.has(srcEi);
        const isHov = !isSel && srcEi === hovEdge;
        if (!isSel && !isHov) continue;
        if (isSel && ++drawn > 8000) break;
        const sideId = mirrorOverlay.edgeSide[ei] || 0;
        const isSecondary = isSel ? sideId !== activeSideId : sideId !== hovSideId;
        drawHiEdge(ei, isSel, isSecondary);
      }
    } else {
      if (hovEdge >= 0 && !selEdges.has(hovEdge)) drawHiEdge(hovEdge, false, false);
      let drawn = 0;
      for (const ei of selEdges) {
        drawHiEdge(ei, true, false);
        if (++drawn >= 6000) break;
      }
    }
  }

  // 5) Vértices (modo vértice usa puntos rápidos en alta densidad y círculos solo para pocos / seleccionados)
  const isVertMode = selMode === 'vertex';
  const hovVert = isVertMode && hov && hov.type === 'vertex' ? hov.index : -1;
  const selVerts = editor.selectedVertices;

  if (!isVertMode) {
    if (V <= MAX_BG_VERT_DRAW) {
      ctx.fillStyle = 'rgba(245, 242, 237, 0.45)';
      for (let vi = 0; vi < realV; vi++) {
        if (bw[vi] <= 0.01) continue;
        const px = bx[vi], py = by[vi];
        if (px < -pad || px > W + pad || py < -pad || py > H + pad) continue;
        ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
      }
      if (hasMir && V > realV) {
        ctx.fillStyle = 'rgba(125, 211, 252, 0.4)';
        for (let vi = realV; vi < V; vi++) {
          if (bw[vi] <= 0.01) continue;
          const px = bx[vi], py = by[vi];
          if (px < -pad || px > W + pad || py < -pad || py > H + pad) continue;
          ctx.fillRect(px - 1.3, py - 1.3, 2.6, 2.6);
        }
      }
    }
  } else if (V <= MAX_VERT_ARC_DRAW) {
    for (let vi = 0; vi < V; vi++) {
      if (bw[vi] <= 0.01) continue;
      const srcVi = hasMir ? vertSrc[vi] : vi;
      if (selVerts.has(srcVi) || srcVi === hovVert) continue;
      const px = bx[vi], py = by[vi];
      if (px < -pad || px > W + pad || py < -pad || py > H + pad) continue;
      const isMir = hasMir && vi >= realV;
      ctx.beginPath();
      ctx.arc(px, py, isMir ? 2.8 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isMir ? '#0f172a' : '#1c1917';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = isMir ? 'rgba(125, 211, 252, 0.78)' : '#e7e5e4';
      ctx.stroke();
    }
  } else {
    const vStep = V > MAX_VERT_DOT_SAMPLES ? Math.ceil(V / MAX_VERT_DOT_SAMPLES) : 1;
    ctx.fillStyle = 'rgba(231, 229, 228, 0.72)';
    for (let vi = 0; vi < V; vi += vStep) {
      if (bw[vi] <= 0.01) continue;
      const px = bx[vi], py = by[vi];
      if (px < -pad || px > W + pad || py < -pad || py > H + pad) continue;
      ctx.fillRect(px - 1.1, py - 1.1, 2.2, 2.2);
    }
  }

  if (isVertMode) {
    const drawHiVert = (vi, isSel, isMirror) => {
      if (vi < 0 || vi >= V || bw[vi] <= 0.01) return;
      const px = bx[vi], py = by[vi];
      if (px < -pad || px > W + pad || py < -pad || py > H + pad) return;
      ctx.beginPath();
      ctx.arc(px, py, isSel ? (isMirror ? 4.2 : 5.0) : (isMirror ? 3.8 : 4.4), 0, Math.PI * 2);
      ctx.fillStyle = isSel ? dotSel : '#38bdf8';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = isSel ? '#0f172a' : '#e0f2fe';
      ctx.stroke();
    };
    if (hasMir) {
      let drawn = 0;
      for (let vi = 0; vi < V; vi++) {
        const srcVi = vertSrc[vi];
        const isSel = selVerts.has(srcVi);
        const isHov = !isSel && srcVi === hovVert;
        if (!isSel && !isHov) continue;
        if (isSel && ++drawn > 6000) break;
        const sideId = mirrorOverlay.vertSide[vi] || 0;
        const isSecondary = isSel ? sideId !== activeSideId : sideId !== hovSideId;
        drawHiVert(vi, isSel, isSecondary);
      }
    } else {
      if (hovVert >= 0 && !selVerts.has(hovVert)) drawHiVert(hovVert, false, false);
      let drawn = 0;
      for (const vi of selVerts) {
        drawHiVert(vi, true, false);
        if (++drawn >= 4000) break;
      }
    }
  }

  // 6) Centros de cara (solo cuando la malla es manejable visualmente)
  if (selMode === 'face' && F <= MAX_FACE_DOT_DRAW) {
    ctx.fillStyle = 'rgba(245, 242, 237, 0.35)';
    for (let fi = 0; fi < realF; fi++) {
      const srcFi = hasMir ? mirrorOverlay.faces[fi].srcFace : fi;
      if (editor.selectedFaces.has(srcFi)) continue;
      const f = hasMir ? mirrorOverlay.faces[fi].verts : base.faces[fi];
      if (!f || !f.length) continue;
      let cx = 0, cy = 0, ok = true;
      for (let i = 0; i < f.length; i++) {
        const vi = f[i];
        if (bw[vi] <= 0.01) { ok = false; break; }
        cx += bx[vi];
        cy += by[vi];
      }
      if (!ok) continue;
      const fcx = cx / f.length;
      const fcy = cy / f.length;
      if (fcx < -pad || fcx > W + pad || fcy < -pad || fcy > H + pad) continue;
      ctx.fillRect(fcx - 1.5, fcy - 1.5, 3, 3);
    }
    if (hasMir && F > realF) {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.4)';
      for (let fi = realF; fi < F; fi++) {
        const mf = mirrorOverlay.faces[fi];
        if (editor.selectedFaces.has(mf.srcFace)) continue;
        const f = mf.verts;
        if (!f || !f.length) continue;
        let cx = 0, cy = 0, ok = true;
        for (let i = 0; i < f.length; i++) {
          const vi = f[i];
          if (bw[vi] <= 0.01) { ok = false; break; }
          cx += bx[vi];
          cy += by[vi];
        }
        if (!ok) continue;
        const fcx = cx / f.length;
        const fcy = cy / f.length;
        if (fcx < -pad || fcx > W + pad || fcy < -pad || fcy > H + pad) continue;
        ctx.fillRect(fcx - 1.4, fcy - 1.4, 2.8, 2.8);
      }
    }
  }

  ctx.restore();
}

export function drawMeshEditorOverlayImpl(editor, canvas, camera, cageMeshes = [], opts = {}) {
  if (!canvas || !camera) return false;
  const { cssW, cssH, dpr } = editor._syncOverlaySize(canvas, opts);
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const showPassiveCages = opts.showPassiveCages !== undefined ? Boolean(opts.showPassiveCages) : editor.enabled;
  if (showPassiveCages && Array.isArray(cageMeshes) && cageMeshes.length) {
    for (let m = 0; m < cageMeshes.length; m++) {
      const mesh = cageMeshes[m];
      if (!mesh || !mesh.visible || (editor.enabled && mesh === editor.mesh)) continue;
      const mod = mesh._subsurf;
      if (!mod || !mod.baseMesh) continue;
      const isSelected = Boolean(opts.selectedSet?.has(mesh));
      if (!mod.alwaysShowCage && !(isSelected && mod.showCage !== false)) continue;
      const isMulti = Boolean(opts.multiSelectSet?.has(mesh) || (isSelected && opts.isMultiSelect));
      drawPassiveCageImpl(editor, ctx, camera, mesh, mod.baseMesh, cssW, cssH, isSelected, isMulti);
    }
  }

  if (editor.enabled && editor.mesh && editor.baseMesh) {
    drawActiveEditMeshImpl(editor, ctx, camera, editor.mesh, editor.baseMesh, cssW, cssH);
    drawMirrorPlaneOverlay(editor, ctx, camera, editor.mesh, cssW, cssH);
    if (editor.boxDrag && (editor.boxDrag.started || editor.boxDrag.armed)) {
      drawBoxSelectRectImpl(editor, ctx, editor.boxDrag);
    }
    if (editor.cutTool === 'scissors') {
      drawPointCutOverlay(editor, ctx, camera, editor.mesh, editor.baseMesh, cssW, cssH);
    }
    if (editor.cutDrag && editor.cutDrag.mode !== 'pointA' && editor.cutDrag.mode !== 'pointB') {
      drawCutPreviewImpl(editor, ctx, camera, editor.mesh, editor.cutDrag, cssW, cssH);
    } else if (!editor.cutTool && !editor.boxDrag?.started && editor.transformMode !== 'select' && editor.getSelectionCount() > 0) {
      const gState = editor._buildProxyGizmoState(camera, cssW, cssH);
      if (gState && gState.frame.vis) {
        const { proxy, frame } = gState;
        const p0 = editor._renderer2d.project(camera, frame.P, cssW, cssH);
        const act = editor.drag ? editor.drag.key : editor.hoverGizmo;
        ctx.save();
        ctx.lineCap = ctx.lineJoin = 'round';
        const shapes = editor._renderer2d.buildShapes(proxy, frame).sort((a, b) => b.z - a.z);
        for (let i = 0; i < shapes.length; i++) {
          const s = shapes[i];
          if (s.f >= 0.02) editor._renderer2d.drawShape(ctx, proxy, s, s.key === act, editor.drag);
        }
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
        if (editor.drag && editor.drag.moved) editor._renderer2d.drawDrag(ctx, proxy, editor.drag, p0);
        // Círculo y vista previa de influencia de edición proporcional (estilo Blender)
        if (editor.proportional?.enabled && editor.proportional.radius > 1e-4 && p0 && p0.w > 0.01) {
          if (editor.drag?.propVerts?.length) {
            const pvs = editor.drag.propVerts;
            const pStep = pvs.length > MAX_PROP_DOT_DRAW ? Math.ceil(pvs.length / MAX_PROP_DOT_DRAW) : 1;
            const buf = editor._projBuf;
            for (let i = 0; i < pvs.length; i += pStep) {
              const pv = pvs[i];
              let ppx, ppy, ppw;
              if (buf && pv.vi < buf.cap) {
                ppx = buf.x[pv.vi];
                ppy = buf.y[pv.vi];
                ppw = buf.w[pv.vi];
              } else {
                const vNow = editor.baseMesh?.verts?.[pv.vi];
                if (!vNow) continue;
                _tmpVec.set(vNow.x, vNow.y, vNow.z).applyMatrix4(editor.mesh.matrixWorld);
                const pp = editor._renderer2d.project(camera, _tmpVec, cssW, cssH);
                if (!pp) continue;
                ppx = pp.x; ppy = pp.y; ppw = pp.w;
              }
              if (ppw <= 0.01) continue;
              const w = Math.max(0, Math.min(1, pv.weight));
              const rr = 2.0 + w * 3.4;
              ctx.beginPath();
              ctx.arc(ppx, ppy, rr, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(251, ${Math.round(191 - (1 - w) * 70)}, ${Math.round(36 + (1 - w) * 60)}, ${(0.25 + w * 0.65).toFixed(2)})`;
              ctx.fill();
            }
          }
          if (editor.drag) {
            const edgeWorld = _tmpVec.copy(frame.P).addScaledVector(frame.right, editor.proportional.radius);
            const pEdge = editor._renderer2d.project(camera, edgeWorld, cssW, cssH);
            if (pEdge && pEdge.w > 0.01) {
              const radPx = Math.max(8, Math.hypot(pEdge.x - p0.x, pEdge.y - p0.y));
              ctx.beginPath();
              ctx.arc(p0.x, p0.y, radPx, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)';
              ctx.lineWidth = 1.5;
              ctx.setLineDash([5, 4]);
              ctx.stroke();
              ctx.setLineDash([]);
              const label = `R ${editor.proportional.radius.toFixed(2)}${editor.proportional.connectedOnly ? ' · Con.' : ''}`;
              ctx.font = '600 10px system-ui, sans-serif';
              ctx.fillStyle = 'rgba(253, 230, 138, 0.95)';
              ctx.textAlign = 'center';
              ctx.fillText(label, p0.x, p0.y - radPx - 6);
            }
          }
        }
        // Indicador magnético concéntrico cuando hay un punto de imán activo
        if (editor._activeSnapPointWorld) {
          const ps = editor._renderer2d.project(camera, editor._activeSnapPointWorld, cssW, cssH);
          if (ps && ps.w > 0.01) {
            ctx.beginPath();
            ctx.arc(ps.x, ps.y, 9, 0, Math.PI * 2);
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.8;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(ps.x, ps.y, 4, 0, Math.PI * 2);
            ctx.fillStyle = '#fde047';
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }
  } else if (opts.selectedSet && opts.selectedSet.size) {
    for (const sel of opts.selectedSet) {
      if (sel && sel.isMesh && sel.visible) {
        drawMirrorPlaneOverlay(editor, ctx, camera, sel, cssW, cssH);
      }
    }
  }

  return true;
}

function drawPointCutOverlay(editor, ctx, camera, mesh, base, cssW, cssH) {
  const pc = editor.pointCut;
  if (!pc || !base?.verts?.length) return;
  const a = pc.a;
  const b = pc.b;
  const hover = pc.hover;
  if (!a && !b && !hover && !pc.dragXY) return;

  mesh.updateWorldMatrix(true, false);
  const projectLocal = (pt) => {
    if (!pt) return null;
    _tmpVec.set(pt.x, pt.y, pt.z).applyMatrix4(mesh.matrixWorld);
    const p = editor._renderer2d.project(camera, _tmpVec, cssW, cssH);
    return p && p.w > 0.01 ? p : null;
  };

  const getVertScreen = (vi) => (vi >= 0 && vi < base.verts.length ? projectLocal(base.verts[vi]) : null);

  const highlightEdge = (anc, alpha = 0.8) => {
    if (!anc || anc.type !== 'edge') return;
    let va = anc.a;
    let vb = anc.b;
    if (va === undefined || vb === undefined) {
      const edges = base.getEdges();
      const e = edges[anc.edgeIndex];
      if (!e) return;
      va = e.a;
      vb = e.b;
    }
    const pa = getVertScreen(va);
    const pb = getVertScreen(vb);
    if (!pa || !pb) return;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.strokeStyle = `rgba(52, 211, 153, ${alpha})`;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  const drawDot = (p, snappedToVertex, isHover = false) => {
    if (!p) return;
    const outerR = isHover ? (snappedToVertex ? 9.5 : 7.5) : (snappedToVertex ? 11.5 : 9);
    const innerR = isHover ? (snappedToVertex ? 4.2 : 3.2) : (snappedToVertex ? 5 : 4.2);

    ctx.beginPath();
    ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2);
    ctx.fillStyle = snappedToVertex
      ? (isHover ? 'rgba(253, 224, 71, 0.22)' : 'rgba(253, 224, 71, 0.28)')
      : (isHover ? 'rgba(52, 211, 153, 0.2)' : 'rgba(52, 211, 153, 0.28)');
    ctx.fill();
    ctx.lineWidth = snappedToVertex ? 2.4 : 2;
    ctx.strokeStyle = snappedToVertex ? '#fde047' : '#34d399';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(p.x, p.y, innerR, 0, Math.PI * 2);
    ctx.fillStyle = snappedToVertex ? '#fde047' : '#34d399';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.stroke();
  };

  const pA = a ? projectLocal(a.local) : null;
  const pB = b ? projectLocal(b.local) : null;
  const pH = !editor.cutDrag && hover ? projectLocal(hover.local) : null;

  ctx.save();

  // Sombreado sutil si ambos puntos están en la misma cara
  if (a && b) {
    const faceA = a.faceIndex;
    const faceB = b.faceIndex;
    if (faceA >= 0 && faceA === faceB && base.faces[faceA]) {
      const f = base.faces[faceA];
      let ok = true;
      ctx.beginPath();
      for (let i = 0; i < f.length; i++) {
        const pv = getVertScreen(f[i]);
        if (!pv) { ok = false; break; }
        if (i === 0) ctx.moveTo(pv.x, pv.y);
        else ctx.lineTo(pv.x, pv.y);
      }
      if (ok) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
        ctx.fill();
      }
    }
  }

  // Resaltar arista(s) activa(s)
  if (hover && !editor.cutDrag) highlightEdge(hover, 0.55);
  if (a) highlightEdge(a, 0.85);
  if (b) highlightEdge(b, 0.95);

  // Línea guía punteada desde Punto A hasta Punto B (o el dedo/cursor)
  const targetPt = pB || (editor.cutDrag?.mode === 'pointB' ? pc.dragXY : null);
  if (pA && targetPt) {
    ctx.lineCap = 'round';
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(targetPt.x, targetPt.y);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 4.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(targetPt.x, targetPt.y);
    ctx.strokeStyle = pB ? '#34d399' : 'rgba(52, 211, 153, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (pH) drawDot(pH, Boolean(hover.snappedToVertex), true);
  if (pA) drawDot(pA, Boolean(a.snappedToVertex), false);
  if (pB) drawDot(pB, Boolean(b.snappedToVertex), false);

  ctx.restore();
}

function _rotateMirrorEulerXYZ(x, y, z, rx, ry, rz) {
  if (Math.abs(rx) > 1e-6) {
    const c = Math.cos(rx), s = Math.sin(rx);
    const ny = y * c - z * s, nz = y * s + z * c;
    y = ny; z = nz;
  }
  if (Math.abs(ry) > 1e-6) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const nx = x * c + z * s, nz = -x * s + z * c;
    x = nx; z = nz;
  }
  if (Math.abs(rz) > 1e-6) {
    const c = Math.cos(rz), s = Math.sin(rz);
    const nx = x * c - y * s, ny = x * s + y * c;
    x = nx; y = ny;
  }
  return [x, y, z];
}

function drawMirrorPlaneOverlay(editor, ctx, camera, mesh, cssW, cssH) {
  const mods = mesh?._modifiers;
  if (!Array.isArray(mods) || !mods.length) return;
  const activeMirrors = mods.filter(
    (m) => m && m.type === 'mirror' && m.enabled !== false && m.params?.showMirrorPlane !== false
  );
  if (!activeMirrors.length) return;

  const base = mesh._subsurf?.baseMesh;
  let baseExt = 0.85;
  if (base?.verts?.length) {
    let maxAbs = 0;
    for (let i = 0; i < base.verts.length; i++) {
      const v = base.verts[i];
      const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
      if (m > maxAbs) maxAbs = m;
    }
    if (maxAbs > 0.05) baseExt = Math.max(0.55, maxAbs * 1.25);
  }

  mesh.updateWorldMatrix(true, false);

  ctx.save();
  for (const mod of activeMirrors) {
    const p = mod.params || {};
    const frame = getMirrorRefFrame(p, mesh, resolveModifierObjectRef);
    const hasRot = Boolean(frame && (Math.abs(frame.rx) > 1e-6 || Math.abs(frame.ry) > 1e-6 || Math.abs(frame.rz) > 1e-6));
    const ext = frame ? Math.max(baseExt, Math.hypot(frame.x, frame.y, frame.z) * 0.45 + 0.7) : baseExt;

    const projectPt = (lx, ly, lz) => {
      let x = lx, y = ly, z = lz;
      if (frame) {
        if (hasRot) {
          const r = _rotateMirrorEulerXYZ(x, y, z, frame.rx, frame.ry, frame.rz);
          x = r[0]; y = r[1]; z = r[2];
        }
        x += frame.x;
        y += frame.y;
        z += frame.z;
      }
      _tmpVec.set(x, y, z).applyMatrix4(mesh.matrixWorld);
      const pt = editor._renderer2d.project(camera, _tmpVec, cssW, cssH);
      return pt && pt.w > 0.01 ? pt : null;
    };

    const axisMeta = [
      ['x', 'axisX', '#ef4444', 'rgba(239, 68, 68, 0.09)', [[0, -ext, -ext], [0, ext, -ext], [0, ext, ext], [0, -ext, ext]]],
      ['y', 'axisY', '#22c55e', 'rgba(34, 197, 94, 0.09)', [[-ext, 0, -ext], [ext, 0, -ext], [ext, 0, ext], [-ext, 0, ext]]],
      ['z', 'axisZ', '#3b82f6', 'rgba(59, 130, 246, 0.09)', [[-ext, -ext, 0], [ext, -ext, 0], [ext, ext, 0], [-ext, ext, 0]]],
    ];

    for (const [ax, flag, strokeCol, fillCol, corners] of axisMeta) {
      if (!p[flag]) continue;
      const pts = corners.map((c) => projectPt(c[0], c[1], c[2]));
      if (pts.some((pt) => !pt)) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      const center = projectPt(0, 0, 0);
      if (center) {
        ctx.font = '700 10px system-ui, sans-serif';
        ctx.fillStyle = strokeCol;
        ctx.textAlign = 'left';
        const modeTag = p.mirrorObject ? ' (Obj)' : p.useWorldOrigin ? ' (Mundo)' : '';
        ctx.fillText(`Espejo ${ax.toUpperCase()}${modeTag}`, center.x + 6, center.y - 6);
      }
    }
  }
  ctx.restore();
}
