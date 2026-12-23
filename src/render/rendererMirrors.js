import { PerspectiveCamera } from '../cameras/Camera.js';
import { RenderTarget } from './RenderTarget.js';
import {
  _POINT_SHADOW_FACES,
  detectMirrorPlane,
  computeWorldMirrorPlane,
  detectWorldMirrorPlane,
  computeMirrorParallaxRadius,
  buildReflectionMatrix,
  applyObliqueNearPlane,
} from './rendererHelpers.js';

export const mirrorMethods = {
  _collectMirrorPairs(obj, out) {
    if (!obj || obj.visible === false) return;
    if (obj.isMesh && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position && obj.material) {
      if (Array.isArray(obj.material)) {
        for (let i = 0; i < obj.material.length; i++) {
          const m = obj.material[i];
          if (m && m.visible !== false && (m.isMirrorMaterial || m.type === 'mirror')) {
            out.push({ mesh: obj, mat: m });
          }
        }
      } else {
        const m = obj.material;
        if (m.visible !== false && (m.isMirrorMaterial || m.type === 'mirror')) {
          out.push({ mesh: obj, mat: m });
        }
      }
    }
    const ch = obj.children;
    if (ch) {
      for (let i = 0; i < ch.length; i++) this._collectMirrorPairs(ch[i], out);
    }
  },

  _getMirrorTarget(key, w, h) {
    let entry = this._mirrorTargets.get(key);
    if (!entry) {
      const rt = new RenderTarget(w, h, { depthBuffer: true, colorSpace: 'srgb' });
      rt.texture.wrapS = 'clamp';
      rt.texture.wrapT = 'clamp';
      rt.texture.minFilter = 'linear';
      rt.texture.magFilter = 'linear';
      entry = { rt, lastFrame: this._frame };
      this._mirrorTargets.set(key, entry);
    } else {
      entry.rt.setSize(w, h);
      entry.lastFrame = this._frame;
    }
    return entry.rt;
  },

  _renderMirrorReflections(scene, camera, opts = {}) {
    const pairs = [];
    this._collectMirrorPairs(scene, pairs);
    if (!pairs.length) return;

    if (
      opts.interacting &&
      !this._rt &&
      (this.deviceTier === 'ultra-low' || this._quality === 'low' || (this.isMobile && this._renderMsEma > 18)) &&
      (this._frame % (this.deviceTier === 'ultra-low' ? 4 : 3) !== 0)
    ) {
      let allWarm = true;
      for (let i = 0; i < pairs.length; i++) {
        if (!pairs[i].mat.reflectionMap) { allWarm = false; break; }
      }
      if (allWarm) return;
    }

    const ce = camera.matrixWorld.elements;
    const camPos = [ce[12], ce[13], ce[14]];
    const timeVal = typeof opts.time === 'number' && Number.isFinite(opts.time)
      ? opts.time
      : (performance.now() - this._t0) / 1000;
    if (!this._mirrorCam) {
      this._mirrorCam = new PerspectiveCamera(camera.fov || 50, camera.aspect || 1, camera.near || 0.1, camera.far || 500);
    }
    const reflCam = this._mirrorCam;

    const prevRt = this._rt;
    const prevCam = this._cam;
    const prevInvert = this._invertFaceCulling;
    const prevExclude = this._reflectionExcludeMesh;
    const prevShadowInfo = this._lastShadowInfo;
    const disableReflShadows = opts.reflectionShadows === false || this.isMobile || this.deviceTier === 'ultra-low' || this._quality === 'low';
    const reuseReflShadow = !disableReflShadows && Boolean(prevShadowInfo && prevShadowInfo.scene === scene && prevShadowInfo.frame > 0);
    let renderedAnyShadow = false;

    // Precompute main camera frustum so off-screen mirrors skip reflection passes completely.
    const mainVP = this._mirrorReflWorld;
    mainVP.multiplyMatrices(camera.projectionMatrix, camera.viewMatrix);
    this._frustum.setFromMatrix(mainVP);

    this._renderingReflection = true;
    try {
      for (let i = 0; i < pairs.length; i++) {
        const { mesh, mat } = pairs[i];
        const geo = mesh.geometry;
        if (mesh.frustumCulled && mat.frustumCulled !== false) {
          const bs = mesh.boundingSphere || (typeof geo.getBoundingSphere === 'function' ? geo.getBoundingSphere() : null);
          const me = mesh.matrixWorld?.elements;
          if (bs && me) {
            const c = bs.center;
            const wx = me[0] * c.x + me[4] * c.y + me[8] * c.z + me[12];
            const wy = me[1] * c.x + me[5] * c.y + me[9] * c.z + me[13];
            const wz = me[2] * c.x + me[6] * c.y + me[10] * c.z + me[14];
            const maxS = typeof mesh.matrixWorld.getMaxScale === 'function' ? mesh.matrixWorld.getMaxScale() : 1;
            if (!this._frustum.intersectsSphere(wx, wy, wz, bs.radius * maxS)) {
              continue;
            }
          }
        }
        const planeInfo = detectMirrorPlane(geo);
        const worldPlane = detectWorldMirrorPlane(mesh, mat, camPos, planeInfo);
        const reqMode = mat.reflectionMode || 'auto';
        const usePlanar = reqMode === 'planar' || (reqMode === 'auto' && worldPlane.isPlanar);
        const rawRes = Math.max(128, Math.min(2048, Math.round(Number(mat.resolution) || 512)));
        const tierCap = (this.deviceTier === 'ultra-low' || this._quality === 'low') ? 256 : (this.isMobile ? 384 : rawRes);
        const res = Math.min(rawRes, tierCap);
        const targetKey = `${mesh.id}:${mat.id}:${usePlanar ? 'p' : 'c'}`;

        if (usePlanar) {
          const plane = worldPlane.plane || computeWorldMirrorPlane(mesh, mat, camPos, planeInfo);
          if (!plane) continue;
          if (!worldPlane.isSlab && (mat.side || 'front') === 'front' && plane.facing <= 0) continue;

          const rt = this._getMirrorTarget(targetKey, res, res);
          const bias = Number.isFinite(+mat.clipBias) ? +mat.clipBias : 0.002;
          const R = buildReflectionMatrix(plane.nx, plane.ny, plane.nz, plane.d, this._mirrorReflMat);

          reflCam.viewMatrix.multiplyMatrices(camera.viewMatrix, R);
          reflCam.matrixWorld.multiplyMatrices(R, camera.matrixWorld);
          reflCam.projectionMatrix.copy(camera.projectionMatrix);
          applyObliqueNearPlane(
            reflCam.projectionMatrix,
            reflCam.matrixWorld,
            plane.nx,
            plane.ny,
            plane.nz,
            plane.d + bias
          );

          if (mat._mirrorMatrix && typeof mat._mirrorMatrix.set === 'function') {
            this._mirrorReflWorld.multiplyMatrices(reflCam.projectionMatrix, reflCam.viewMatrix);
            mat._mirrorMatrix.set(this._mirrorReflWorld.elements);
          }
          if (mat._mirrorBounds && typeof mat._mirrorBounds.fill === 'function') {
            mat._mirrorBounds.fill(0);
          }
          mat._mirrorModeCode = 0;

          this._rt = rt;
          this._invertFaceCulling = true;
          this._reflectionExcludeMesh = mesh;
          this._lastShadowInfo = reuseReflShadow ? prevShadowInfo : (disableReflShadows ? prevShadowInfo : null);
          this.render(scene, reflCam, {
            skipAdapt: true,
            preserveCameraMatrices: true,
            time: timeVal,
            detailMapsEnabled: opts.detailMapsEnabled,
            disableShadows: disableReflShadows,
            reuseShadowMap: reuseReflShadow,
            _reflectionPass: true,
          });
          if (!disableReflShadows && !reuseReflShadow && this._shadowOn) renderedAnyShadow = true;
          mat.reflectionMap = rt.texture;
        } else {
          const tile = Math.max(64, Math.min(512, Math.round(res * 0.5)));
          const atlasW = tile * 3;
          const atlasH = tile * 2;
          const rt = this._getMirrorTarget(targetKey, atlasW, atlasH);

          const bs = typeof geo.getBoundingSphere === 'function' ? geo.getBoundingSphere() : mesh.boundingSphere;
          const e = mesh.matrixWorld.elements;
          const c = bs ? bs.center : { x: 0, y: 0, z: 0 };
          const cx = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12];
          const cy = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13];
          const cz = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
          const worldRadius = Math.max(0.1, (bs ? bs.radius : 1) * mesh.matrixWorld.getMaxScale());
          const parallaxRadius = computeMirrorParallaxRadius(scene, mesh, cx, cy, cz, worldRadius);

          if (mat._mirrorBounds && mat._mirrorBounds.length >= 4) {
            mat._mirrorBounds[0] = cx;
            mat._mirrorBounds[1] = cy;
            mat._mirrorBounds[2] = cz;
            mat._mirrorBounds[3] = parallaxRadius;
          }

          reflCam.fov = 90;
          reflCam.aspect = 1;
          reflCam.near = Math.max(0.05, camera.near || 0.05);
          reflCam.far = Math.max(40, camera.far || 200);
          reflCam.updateProjection();

          mat._mirrorModeCode = 1;
          this._rt = rt;
          this._invertFaceCulling = false;
          this._reflectionExcludeMesh = mesh;

          for (let f = 0; f < 6; f++) {
            const face = _POINT_SHADOW_FACES[f];
            this._mirrorEye.set(cx, cy, cz);
            this._mirrorTarget.set(cx + face.dir[0], cy + face.dir[1], cz + face.dir[2]);
            this._mirrorUp.set(face.up[0], face.up[1], face.up[2]);
            reflCam.matrixWorld.identity();
            reflCam.matrixWorld.lookAt(this._mirrorEye, this._mirrorTarget, this._mirrorUp);
            const me = reflCam.matrixWorld.elements;
            me[12] = cx;
            me[13] = cy;
            me[14] = cz;
            me[15] = 1;
            reflCam.viewMatrix.copyInverse(reflCam.matrixWorld);

            const col = f % 3;
            const row = (f / 3) | 0;
            const x0 = Math.floor((col * atlasW) / 3);
            const x1 = Math.floor(((col + 1) * atlasW) / 3);
            const y0 = Math.floor((row * atlasH) / 2);
            const y1 = Math.floor(((row + 1) * atlasH) / 2);

            this._lastShadowInfo = reuseReflShadow ? prevShadowInfo : (disableReflShadows ? prevShadowInfo : null);
            this.render(scene, reflCam, {
              skipAdapt: true,
              preserveCameraMatrices: true,
              time: timeVal,
              detailMapsEnabled: false,
              disableShadows: disableReflShadows,
              reuseShadowMap: reuseReflShadow,
              targetRect: {
                x: x0,
                y: y0,
                w: Math.max(1, x1 - x0),
                h: Math.max(1, y1 - y0),
                load: f > 0,
              },
              _reflectionPass: true,
            });
          }
          mat.reflectionMap = rt.texture;
        }
      }
    } finally {
      this._renderingReflection = false;
      this._rt = prevRt;
      this._cam = prevCam;
      this._invertFaceCulling = prevInvert;
      this._reflectionExcludeMesh = prevExclude;
      this._lastShadowInfo = renderedAnyShadow ? null : prevShadowInfo;
      if (this._mirrorTargets.size > 16) {
        const cutoff = this._frame - 120;
        for (const [k, v] of this._mirrorTargets) {
          if (v.lastFrame < cutoff) {
            v.rt.dispose();
            this._mirrorTargets.delete(k);
          }
        }
      }
    }
  },
};
