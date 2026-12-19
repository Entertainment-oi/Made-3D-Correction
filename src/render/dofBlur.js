// Desenfoque de cámara: promedia varias tomas desde una apertura, sin tocar los shaders.
import { Quat } from '../math/Quat.js';
import { drawMade3dWatermark } from './watermark.js';

const SAMPLES = 24;

function autoFocus(scene, cam) {
  const m = cam.matrixWorld.elements;
  let best = Infinity;
  scene.traverse((o) => {
    if (!o.isMesh || o.visible === false) return;
    o.updateWorldMatrix(true, false);
    const e = o.matrixWorld.elements;
    const d = -((e[12] - m[12]) * m[8] + (e[13] - m[13]) * m[9] + (e[14] - m[14]) * m[10]);
    if (d > 0.1 && d < best) best = d;
  });
  return Number.isFinite(best) ? best : 5;
}

export function renderWithDof(renderer, scene, camera, width, height, opts) {
  const dof = camera.userData.dof;
  const { onFrameReady, watermark, _watermarkState, ...inner } = opts;
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  camera.updateWorldMatrix(true, false);
  const m = camera.matrixWorld.elements;
  const focus = dof.auto !== false ? autoFocus(scene, camera) : dof.distance || 5;
  const radius = (dof.strength ?? 0.3) * 0.2;
  const p = camera.position.clone();
  const q = camera.quaternion.clone();
  try {
    for (let i = 0; i < SAMPLES; i++) {
      const r = radius * Math.sqrt((i + 0.5) / SAMPLES);
      const a = i * 2.39996;
      const dx = r * Math.cos(a);
      const dy = r * Math.sin(a);
      camera.position.set(p.x + m[0] * dx + m[4] * dy, p.y + m[1] * dx + m[5] * dy, p.z + m[2] * dx + m[6] * dy);
      camera.quaternion.copy(q)
        .multiply(new Quat().setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan(dx / focus)))
        .multiply(new Quat().setFromAxisAngle({ x: 1, y: 0, z: 0 }, -Math.atan(dy / focus)));
      camera.updateMatrixWorld();
      const frame = renderer.renderToCanvas(scene, camera, width, height, inner);
      if (!frame) return null;
      ctx.globalAlpha = 1 / (i + 1);
      ctx.drawImage(frame, 0, 0, width, height);
    }
  } finally {
    camera.position.copy(p);
    camera.quaternion.copy(q);
    camera.updateMatrixWorld();
  }
  if (watermark === true && opts._deferWatermarkToCaller !== true && opts.skipTargetCopy !== true) {
    drawMade3dWatermark(ctx, width, height);
    if (_watermarkState) _watermarkState.applied = true;
  }
  onFrameReady?.(out, width, height);
  return out;
}
