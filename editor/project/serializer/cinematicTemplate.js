import {
  Mesh,
  Object3D,
  Geometry,
  PerspectiveCamera,
  StandardMaterial,
  BasicMaterial,
  DirectionalLight,
  PointLight,
  SphereGeometry,
  Vec3,
} from '../../../made3d.module.js';
import { TextGeometry } from '../../../src/modules/text.js';
import {
  AnimationClip,
  VectorKeyframeTrack,
  QuaternionKeyframeTrack,
  NumberKeyframeTrack,
} from '../../../src/modules/animation.js';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function riverCenterX(z) {
  return Math.sin(z * 0.024 + 0.35) * 19 - Math.cos(z * 0.012) * 7.5;
}

function sampleLakeHalfWidth(z) {
  const midLake = Math.exp(-Math.pow((z + 52) / 56, 2)) * 12.5;
  const endBasin = Math.exp(-Math.pow((z + 122) / 38, 2)) * 12;
  return 13.0 + midLake + endBasin;
}

function sampleTerrainHeight(x, z) {
  const cx = riverCenterX(z);
  const dx = x - cx;
  const dist = Math.abs(dx);
  const halfW = sampleLakeHalfWidth(z);

  const n1 = Math.sin(x * 0.052 + z * 0.038) * Math.cos(x * 0.031 - z * 0.044);
  const n2 = 1 - Math.abs(Math.sin(x * 0.088 - z * 0.064 + 1.1));
  const n3 = 1 - Math.abs(Math.sin(x * 0.165 + z * 0.135 - 0.6));
  const n4 = Math.sin(x * 0.27 - z * 0.23) * 0.5 + 0.5;
  const ridge = Math.pow(Math.max(0, n2 * 0.66 + n3 * 0.34), 1.35);

  const wallT = smoothstep(halfW * 0.78, halfW + 30, dist);
  const farPeakBoost = smoothstep(halfW + 20, halfW + 78, dist) * 16;

  const backRange = smoothstep(-116, -172, z);
  const passGap = 1 - Math.exp(-Math.pow((x - riverCenterX(-152)) / 26, 2)) * 0.8;
  const backMountains = backRange * (26 + ridge * 24) * passGap;

  const passCenter = riverCenterX(-150);
  const peakL = Math.exp(-(Math.pow((x - (passCenter - 40)) / 22, 2) + Math.pow((z + 150) / 22, 2))) * 41;
  const peakR = Math.exp(-(Math.pow((x - (passCenter + 42)) / 24, 2) + Math.pow((z + 154) / 23, 2))) * 44;

  const sideCrag1 = Math.exp(-(Math.pow((x - (riverCenterX(24) - 42)) / 18, 2) + Math.pow((z - 24) / 20, 2))) * 26;
  const sideCrag2 = Math.exp(-(Math.pow((x - (riverCenterX(-18) + 42)) / 17, 2) + Math.pow((z + 18) / 22, 2))) * 29;
  const sideCrag3 = Math.exp(-(Math.pow((x - (riverCenterX(-76) - 40)) / 16, 2) + Math.pow((z + 76) / 18, 2))) * 27;

  const headland = Math.exp(-(Math.pow((x - (riverCenterX(-64) + 23)) / 10, 2) + Math.pow((z + 64) / 11, 2))) * 11.5;

  const baseValley = -2.4 + wallT * (14.5 + ridge * 23 + n1 * 4.5 + n4 * 1.4) + farPeakBoost;
  return baseValley + backMountains + peakL + peakR + sideCrag1 + sideCrag2 + sideCrag3 + headland;
}

function orientTextToward(mesh, eyePos) {
  // TextGeometry front faces point toward +Z, while lookAt aligns -Z toward the target.
  // Reflecting the target across the mesh position aims +Z cleanly at eyePos without mirroring.
  const p = mesh.position;
  mesh.lookAt(
    p.x * 2 - eyePos.x,
    p.y * 2 - eyePos.y,
    p.z * 2 - eyePos.z
  );
  mesh.updateMatrixWorld?.(true);
}

function buildTerrainGeometry() {
  const segX = 84;
  const segZ = 96;
  const width = 256;
  const depth = 286;
  const minX = -width * 0.5;
  const minZ = -180;

  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices = new Uint32Array(segX * segZ * 6);

  const eps = 1.6;
  let vi = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const z = minZ + (iz / segZ) * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const x = minX + (ix / segX) * width;
      const y = sampleTerrainHeight(x, z);

      const hL = sampleTerrainHeight(x - eps, z);
      const hR = sampleTerrainHeight(x + eps, z);
      const hD = sampleTerrainHeight(x, z - eps);
      const hU = sampleTerrainHeight(x, z + eps);

      let nx = hL - hR;
      let ny = 2 * eps;
      let nz = hD - hU;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      const o = vi * 3;
      positions[o] = x;
      positions[o + 1] = y;
      positions[o + 2] = z;
      normals[o] = nx;
      normals[o + 1] = ny;
      normals[o + 2] = nz;

      const slope = 1 - Math.max(0, Math.min(1, ny));
      let r = 0.04;
      let g = 0.07;
      let b = 0.11;

      if (y < 0.05) {
        r = 0.025;
        g = 0.05;
        b = 0.085;
      } else if (y < 2.2) {
        const t = smoothstep(0.05, 2.2, y);
        r = lerp(0.06, 0.09, t);
        g = lerp(0.08, 0.12, t);
        b = lerp(0.11, 0.15, t);
      } else if (y < 14.5) {
        const rockMix = smoothstep(0.28, 0.56, slope);
        r = lerp(0.065, 0.13, rockMix);
        g = lerp(0.115, 0.16, rockMix);
        b = lerp(0.11, 0.21, rockMix);
      } else if (y < 22.5) {
        const t = smoothstep(14.5, 22.5, y);
        const rockVar = 0.92 + Math.sin(x * 0.21 + z * 0.19) * 0.08;
        r = lerp(0.14, 0.26, t) * rockVar;
        g = lerp(0.17, 0.3, t) * rockVar;
        b = lerp(0.23, 0.39, t) * rockVar;
      } else {
        const snowMix = smoothstep(22.0, 29.0, y) * (1 - smoothstep(0.45, 0.72, slope));
        r = lerp(0.21, 0.58, snowMix);
        g = lerp(0.25, 0.66, snowMix);
        b = lerp(0.34, 0.8, snowMix);
      }

      colors[o] = r;
      colors[o + 1] = g;
      colors[o + 2] = b;
      vi++;
    }
  }

  let ii = 0;
  const row = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices[ii++] = a;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = d;
    }
  }

  const geo = new Geometry();
  geo.setAttribute('position', positions, 3);
  geo.setAttribute('normal', normals, 3);
  geo.setAttribute('color', colors, 3);
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function buildWaterGeometry() {
  const segX = 28;
  const segZ = 36;
  const width = 128;
  const depth = 270;
  const minX = -width * 0.5;
  const minZ = -170;

  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices = new Uint16Array(segX * segZ * 6);

  let vi = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const z = minZ + (iz / segZ) * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const x = minX + (ix / segX) * width;
      const o = vi * 3;
      positions[o] = x;
      positions[o + 1] = Math.sin(x * 0.22 + z * 0.16) * 0.08;
      positions[o + 2] = z;
      normals[o] = 0;
      normals[o + 1] = 1;
      normals[o + 2] = 0;
      vi++;
    }
  }

  let ii = 0;
  const row = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices[ii++] = a;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = d;
    }
  }

  const geo = new Geometry();
  geo.setAttribute('position', positions, 3);
  geo.setAttribute('normal', normals, 3);
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function pushConeTier(posOut, normOut, colOut, cx, baseY, cz, radius, height, sides, yaw, cr, cg, cb) {
  for (let s = 0; s < sides; s++) {
    const a0 = yaw + (s / sides) * Math.PI * 2;
    const a1 = yaw + ((s + 1) / sides) * Math.PI * 2;
    const x0 = cx + Math.cos(a0) * radius;
    const z0 = cz + Math.sin(a0) * radius;
    const x1 = cx + Math.cos(a1) * radius;
    const z1 = cz + Math.sin(a1) * radius;

    const mx = (x0 + x1) * 0.5 - cx;
    const mz = (z0 + z1) * 0.5 - cz;
    const mLen = Math.hypot(mx, mz) || 1;
    const nx = (mx / mLen) * 0.85;
    const ny = 0.52;
    const nz = (mz / mLen) * 0.85;

    posOut.push(cx, baseY + height, cz, x1, baseY, z1, x0, baseY, z0);
    normOut.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    colOut.push(
      Math.min(1, cr * 1.38), Math.min(1, cg * 1.36), Math.min(1, cb * 1.48),
      cr * 0.82, cg * 0.84, cb * 0.88,
      cr * 0.78, cg * 0.8, cb * 0.84
    );
  }
}

function buildForestMeshes(anchors) {
  const rng = mulberry32(2026026);
  const fPos = [];
  const fNorm = [];
  const fCol = [];
  const tPos = [];
  const tNorm = [];
  const tCol = [];

  const titleSpots = [anchors.audacity, anchors.pride, anchors.brand];
  let placed = 0;
  let attempts = 0;

  while (placed < 190 && attempts < 1400) {
    attempts++;
    const z = -152 + rng() * 242;
    const side = rng() < 0.5 ? -1 : 1;
    const halfW = sampleLakeHalfWidth(z);
    const offset = halfW + 4 + rng() * 34;
    const x = riverCenterX(z) + side * offset;
    const y = sampleTerrainHeight(x, z);

    if (y < 0.9 || y > 17.5) continue;

    // Keep pine crowns clear of the 3D text monuments
    let nearTitle = false;
    for (let i = 0; i < titleSpots.length; i++) {
      const tp = titleSpots[i];
      if (Math.hypot(x - tp.x, z - tp.z) < 16) {
        nearTitle = true;
        break;
      }
    }
    if (nearTitle) continue;

    const scale = 0.78 + rng() * 0.75;
    const yaw = rng() * Math.PI * 2;
    const tint = 0.82 + rng() * 0.36;
    const cr = 0.048 * tint;
    const cg = 0.118 * tint;
    const cb = 0.125 * tint;

    pushConeTier(tPos, tNorm, tCol, x, y - 0.3, z, 0.28 * scale, 2.5 * scale, 4, yaw, 0.09, 0.065, 0.055);
    pushConeTier(fPos, fNorm, fCol, x, y + 1.0 * scale, z, 2.2 * scale, 3.6 * scale, 6, yaw, cr, cg, cb);
    pushConeTier(fPos, fNorm, fCol, x, y + 2.8 * scale, z, 1.72 * scale, 3.1 * scale, 6, yaw + 0.5, cr * 1.08, cg * 1.12, cb * 1.16);
    pushConeTier(fPos, fNorm, fCol, x, y + 4.4 * scale, z, 1.2 * scale, 2.6 * scale, 5, yaw + 1.1, cr * 1.22, cg * 1.26, cb * 1.32);
    placed++;
  }

  const foliageGeo = new Geometry();
  foliageGeo.setAttribute('position', new Float32Array(fPos), 3);
  foliageGeo.setAttribute('normal', new Float32Array(fNorm), 3);
  foliageGeo.setAttribute('color', new Float32Array(fCol), 3);
  foliageGeo.computeBoundingBox();
  foliageGeo.computeBoundingSphere();

  const trunkGeo = new Geometry();
  trunkGeo.setAttribute('position', new Float32Array(tPos), 3);
  trunkGeo.setAttribute('normal', new Float32Array(tNorm), 3);
  trunkGeo.setAttribute('color', new Float32Array(tCol), 3);
  trunkGeo.computeBoundingBox();
  trunkGeo.computeBoundingSphere();

  const foliageMesh = new Mesh(
    foliageGeo,
    new StandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.04, shininess: 14 })
  );
  foliageMesh.name = 'Follaje Pinos';
  foliageMesh.castShadow = true;
  foliageMesh.receiveShadow = true;

  const trunkMesh = new Mesh(
    trunkGeo,
    new StandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02, shininess: 6 })
  );
  trunkMesh.name = 'Troncos Pinos';
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;

  return { foliageMesh, trunkMesh };
}

function buildSkyDomeGeometry() {
  const geo = new SphereGeometry(265, 24, 16);
  const pos = geo.attributes.position.array;
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const ny = clamp01((pos[o + 1] / 265 + 0.12) / 1.12);
    colors[o] = lerp(0.14, 0.025, Math.pow(ny, 0.65));
    colors[o + 1] = lerp(0.2, 0.04, Math.pow(ny, 0.65));
    colors[o + 2] = lerp(0.32, 0.085, Math.pow(ny, 0.58));
  }
  geo.setAttribute('color', colors, 3);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function buildStarfieldGeometry() {
  const rng = mulberry32(92026);
  const starCount = 180;
  const positions = new Float32Array(starCount * 9);
  const colors = new Float32Array(starCount * 9);

  for (let i = 0; i < starCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = 0.08 + rng() * 1.1;
    const rad = 240;
    const sx = Math.cos(theta) * Math.cos(phi) * rad;
    const sy = Math.sin(phi) * rad + 6;
    const sz = Math.sin(theta) * Math.cos(phi) * rad - 30;
    const size = 0.45 + rng() * 0.68;
    const bright = 0.5 + rng() * 0.5;
    const tintB = 0.88 + rng() * 0.12;

    const base = i * 9;
    positions[base] = sx;
    positions[base + 1] = sy + size;
    positions[base + 2] = sz;
    positions[base + 3] = sx - size * 0.85;
    positions[base + 4] = sy - size * 0.6;
    positions[base + 5] = sz + size * 0.35;
    positions[base + 6] = sx + size * 0.85;
    positions[base + 7] = sy - size * 0.6;
    positions[base + 8] = sz - size * 0.35;

    for (let v = 0; v < 3; v++) {
      colors[base + v * 3] = bright * 0.86;
      colors[base + v * 3 + 1] = bright * 0.92;
      colors[base + v * 3 + 2] = bright * tintB;
    }
  }

  const geo = new Geometry();
  geo.setAttribute('position', positions, 3);
  geo.setAttribute('color', colors, 3);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function makeFolder(name) {
  const folder = new Object3D();
  folder.name = name;
  folder.isFolder = true;
  folder.selectChildrenAsGroup = false;
  return folder;
}

function makeEditableText(text, { size, depth, color, emissive, metalness, roughness, pos, lookFrom }) {
  const geo = new TextGeometry({
    text,
    size,
    depth,
    fontFamily: 'Plus Jakarta Sans, system-ui, -apple-system, sans-serif',
    fontWeight: '700',
    fontStyle: 'normal',
    align: 'center',
    letterSpacing: 0.08,
    curveResolution: 34,
    simplifyTolerance: 0.62,
  });
  const mat = new StandardMaterial({
    color,
    emissive,
    metalness,
    roughness,
    shininess: 92,
    specular: 0.95,
    side: 'double',
    fog: false,
  });
  const mesh = new Mesh(geo, mat);
  mesh.name = `Texto: ${text}`;
  mesh.position.set(pos.x, pos.y, pos.z);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  orientTextToward(mesh, lookFrom);
  return mesh;
}

function buildEditablePine(name, x, z, scale = 1.0) {
  const y = sampleTerrainHeight(x, z);
  const fPos = [];
  const fNorm = [];
  const fCol = [];
  const tPos = [];
  const tNorm = [];
  const tCol = [];
  pushConeTier(tPos, tNorm, tCol, 0, -0.3, 0, 0.28 * scale, 2.5 * scale, 5, 0.2, 0.09, 0.065, 0.055);
  pushConeTier(fPos, fNorm, fCol, 0, 1.0 * scale, 0, 2.2 * scale, 3.6 * scale, 6, 0.1, 0.052, 0.132, 0.14);
  pushConeTier(fPos, fNorm, fCol, 0, 2.8 * scale, 0, 1.72 * scale, 3.1 * scale, 6, 0.6, 0.058, 0.148, 0.158);
  pushConeTier(fPos, fNorm, fCol, 0, 4.4 * scale, 0, 1.2 * scale, 2.6 * scale, 5, 1.2, 0.066, 0.165, 0.175);

  const tree = makeFolder(name);
  tree.position.set(x, y, z);

  const fGeo = new Geometry();
  fGeo.setAttribute('position', new Float32Array(fPos), 3);
  fGeo.setAttribute('normal', new Float32Array(fNorm), 3);
  fGeo.setAttribute('color', new Float32Array(fCol), 3);
  fGeo.computeBoundingBox();
  fGeo.computeBoundingSphere();

  const tGeo = new Geometry();
  tGeo.setAttribute('position', new Float32Array(tPos), 3);
  tGeo.setAttribute('normal', new Float32Array(tNorm), 3);
  tGeo.setAttribute('color', new Float32Array(tCol), 3);
  tGeo.computeBoundingBox();
  tGeo.computeBoundingSphere();

  const crown = new Mesh(
    fGeo,
    new StandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.04, shininess: 14 })
  );
  crown.name = `${name} - Copa`;
  crown.castShadow = true;
  crown.receiveShadow = true;

  const trunk = new Mesh(
    tGeo,
    new StandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02, shininess: 6 })
  );
  trunk.name = `${name} - Tronco`;
  trunk.castShadow = true;
  trunk.receiveShadow = true;

  tree.add(trunk, crown);
  return tree;
}

/**
 * Builds the editable "Cinematográfica 0.2.6" alpine flythrough project template.
 * All terrain, lake, forest, sky/moon, lights, extruded 3D texts, and camera
 * keyframes remain directly editable inside Made3D Studio for .made3d export.
 */
export function buildCinematic026Template({ scene, base, userObjects }) {
  const passX = riverCenterX(-152);

  // World-space monument anchors in the open river/lake corridor
  const anchors = {
    audacity: new Vec3(riverCenterX(-24) - 1.5, 10.6, -24),
    pride: new Vec3(riverCenterX(-80) + 1.5, 10.8, -80),
    brand: new Vec3(passX, 13.0, -130),
  };

  // Smooth, jump-free starter keyframes strictly over the open valley channel
  const shotSpecs = [
    { t: 0.0,  pos: [riverCenterX(92), 23.0, 92],          target: [riverCenterX(36), 13.0, 36],     fov: 50 },
    { t: 4.5,  pos: [riverCenterX(58) + 1.0, 17.8, 58],    target: [riverCenterX(14), 11.4, 14],     fov: 51 },
    { t: 7.4,  pos: [riverCenterX(24) - 4.0, 12.6, 24],    target: [anchors.audacity.x, anchors.audacity.y, anchors.audacity.z], fov: 53 },
    { t: 10.2, pos: [riverCenterX(-4) - 4.5, 11.0, -4],    target: [anchors.audacity.x, anchors.audacity.y, anchors.audacity.z], fov: 53 },
    { t: 13.2, pos: [riverCenterX(-32) + 1.5, 10.6, -32],  target: [anchors.pride.x, anchors.pride.y, anchors.pride.z], fov: 54 },
    { t: 16.4, pos: [riverCenterX(-58) + 3.8, 11.0, -58],  target: [anchors.pride.x, anchors.pride.y, anchors.pride.z], fov: 54 },
    { t: 19.6, pos: [riverCenterX(-82) + 0.5, 11.8, -82],  target: [anchors.brand.x, anchors.brand.y, anchors.brand.z], fov: 52 },
    { t: 22.8, pos: [passX, 12.8, -98],                    target: [anchors.brand.x, anchors.brand.y, anchors.brand.z], fov: 50 },
    { t: 26.0, pos: [passX, 12.8, -99],                    target: [anchors.brand.x, anchors.brand.y, anchors.brand.z], fov: 49 },
    { t: 27.8, pos: [passX, 12.8, -99],                    target: [anchors.brand.x, anchors.brand.y, anchors.brand.z], fov: 48 },
    { t: 30.0, pos: [passX, 13.0, -118],                   target: [anchors.brand.x, anchors.brand.y, anchors.brand.z], fov: 26 },
  ];

  // Configure dark alpine atmosphere & disable default studio floor/grid
  base.stage.bgMode = 'solid';
  base.stage.bgColor = '#070c17';
  base.stage.fogEnabled = true;
  base.stage.fogFar = 225;
  base.stage.gridVisible = false;
  base.stage.floorVisible = false;
  base.stage.neutralMode = false;
  base.stage.shadowsEnabled = false;
  base.stage.ambientIntensity = 0.58;
  base.stage.dirLight = {
    ...base.stage.dirLight,
    visible: false,
    intensity: 0,
  };
  base.stage.pointLight = {
    ...base.stage.pointLight,
    visible: false,
    intensity: 0,
  };
  base.environment = { preset: 'none', intensity: 0.45, customDataUrl: null };

  // 1) Camera folder / primary editable PerspectiveCamera
  const cineCam = new PerspectiveCamera(shotSpecs[0].fov, 16 / 9, 0.5, 460);
  cineCam.name = 'Cámara Cinematográfica';
  cineCam.position.set(shotSpecs[0].pos[0], shotSpecs[0].pos[1], shotSpecs[0].pos[2]);
  cineCam.lookAt(shotSpecs[0].target[0], shotSpecs[0].target[1], shotSpecs[0].target[2]);
  cineCam.updateMatrixWorld?.(true);
  scene.add(cineCam);
  userObjects.push(cineCam);

  // Build smooth starter AnimationClip with explicit quaternion hemisphere continuity
  const times = [];
  const posValues = [];
  const quatValues = [];
  const fovValues = [];
  const prevQ = [0, 0, 0, 1];

  for (let i = 0; i < shotSpecs.length; i++) {
    const s = shotSpecs[i];
    cineCam.position.set(s.pos[0], s.pos[1], s.pos[2]);
    cineCam.lookAt(s.target[0], s.target[1], s.target[2]);
    cineCam.fov = s.fov;

    let qx = cineCam.quaternion.x;
    let qy = cineCam.quaternion.y;
    let qz = cineCam.quaternion.z;
    let qw = cineCam.quaternion.w;
    if (i > 0) {
      const dot = prevQ[0] * qx + prevQ[1] * qy + prevQ[2] * qz + prevQ[3] * qw;
      if (dot < 0) {
        qx = -qx;
        qy = -qy;
        qz = -qz;
        qw = -qw;
      }
    }
    prevQ[0] = qx;
    prevQ[1] = qy;
    prevQ[2] = qz;
    prevQ[3] = qw;

    times.push(s.t);
    posValues.push(s.pos[0], s.pos[1], s.pos[2]);
    quatValues.push(qx, qy, qz, qw);
    fovValues.push(s.fov);
  }

  // Restore camera to frame 0 pose
  cineCam.position.set(shotSpecs[0].pos[0], shotSpecs[0].pos[1], shotSpecs[0].pos[2]);
  cineCam.quaternion.set(quatValues[0], quatValues[1], quatValues[2], quatValues[3]);
  cineCam.fov = shotSpecs[0].fov;
  cineCam.updateProjection?.();
  cineCam.updateMatrixWorld?.(true);

  const posTrack = new VectorKeyframeTrack(`${cineCam.name}.position`, times, posValues, 'smooth');
  posTrack.target = cineCam;
  posTrack.property = 'position';

  const quatTrack = new QuaternionKeyframeTrack(`${cineCam.name}.quaternion`, times, quatValues, 'smooth');
  quatTrack.target = cineCam;
  quatTrack.property = 'quaternion';

  const fovTrack = new NumberKeyframeTrack(`${cineCam.name}.fov`, times, fovValues, 'smooth');
  fovTrack.target = cineCam;
  fovTrack.property = 'fov';

  const clip = new AnimationClip('Cinematográfica 0.2.6', 30.0, [posTrack, quatTrack, fovTrack]);

  // 2) Editable 3D extruded Text objects (oriented +Z toward camera)
  const textsFolder = makeFolder('Textos 3D');
  const txtAudacity = makeEditableText('Audacity presenta', {
    size: 2.75,
    depth: 0.72,
    color: 0xe2efff,
    emissive: 0x3b63a0,
    metalness: 0.35,
    roughness: 0.28,
    pos: anchors.audacity,
    lookFrom: new Vec3(shotSpecs[3].pos[0], shotSpecs[3].pos[1], shotSpecs[3].pos[2]),
  });
  const txtPride = makeEditableText('Con total orgullo', {
    size: 2.7,
    depth: 0.72,
    color: 0xeaf4ff,
    emissive: 0x3b63a0,
    metalness: 0.35,
    roughness: 0.28,
    pos: anchors.pride,
    lookFrom: new Vec3(shotSpecs[5].pos[0], shotSpecs[5].pos[1], shotSpecs[5].pos[2]),
  });
  const txtBrand = makeEditableText('Made3dStudio', {
    size: 3.35,
    depth: 0.9,
    color: 0xf4f9ff,
    emissive: 0x4b74b8,
    metalness: 0.48,
    roughness: 0.22,
    pos: new Vec3(passX, 14.35, -130),
    lookFrom: new Vec3(passX, 12.8, -99),
  });
  const txtVersion = makeEditableText('BETA 0.2.6', {
    size: 1.5,
    depth: 0.5,
    color: 0x99cdff,
    emissive: 0x2b6cb8,
    metalness: 0.32,
    roughness: 0.3,
    pos: new Vec3(passX, 11.35, -130),
    lookFrom: new Vec3(passX, 12.8, -99),
  });
  textsFolder.add(txtAudacity, txtPride, txtBrand, txtVersion);
  scene.add(textsFolder);
  userObjects.push(textsFolder);

  // 3) Terrain & reflective alpine lake
  const terrainFolder = makeFolder('Terreno y Lago');
  const terrainMesh = new Mesh(
    buildTerrainGeometry(),
    new StandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.08,
      shininess: 18,
    })
  );
  terrainMesh.name = 'Montañas (Terreno)';
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;

  const waterMesh = new Mesh(
    buildWaterGeometry(),
    new StandardMaterial({
      color: 0x0c1b30,
      emissive: 0x050e1c,
      roughness: 0.14,
      metalness: 0.65,
      shininess: 140,
      specular: 0.95,
    })
  );
  waterMesh.name = 'Lago Alpino';
  waterMesh.receiveShadow = true;
  waterMesh.castShadow = false;

  terrainFolder.add(terrainMesh, waterMesh);
  scene.add(terrainFolder);
  userObjects.push(terrainFolder);

  // 4) Pine forest (merged backdrop + 6 individual editable shore pines)
  const forestFolder = makeFolder('Bosque de pinos');
  const { foliageMesh, trunkMesh } = buildForestMeshes(anchors);
  forestFolder.add(foliageMesh, trunkMesh);

  const heroCoords = [
    [-22, 42, 1.15],
    [24, 30, 1.05],
    [-26, -18, 1.25],
    [26, -42, 1.1],
    [-30, -88, 1.2],
    [28, -98, 1.18],
  ];
  heroCoords.forEach(([dx, z, s], idx) => {
    const x = riverCenterX(z) + dx;
    forestFolder.add(buildEditablePine(`Pino ${idx + 1}`, x, z, s));
  });
  scene.add(forestFolder);
  userObjects.push(forestFolder);

  // 5) Sky dome, stars, moon & soft lunar halo
  const skyFolder = makeFolder('Cielo y Luna');
  const skyMesh = new Mesh(
    buildSkyDomeGeometry(),
    new BasicMaterial({ vertexColors: true, side: 'back', fog: false, depthWrite: false })
  );
  skyMesh.name = 'Cielo Nocturno';
  skyMesh.pickable = false;
  skyMesh.frustumCulled = false;

  const starsMesh = new Mesh(
    buildStarfieldGeometry(),
    new BasicMaterial({
      vertexColors: true,
      side: 'double',
      fog: false,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  starsMesh.name = 'Estrellas';
  starsMesh.pickable = false;
  starsMesh.frustumCulled = false;

  const moon = new Mesh(
    new SphereGeometry(13.5, 22, 16),
    new BasicMaterial({ color: 0xe6f1ff, fog: false })
  );
  moon.name = 'Luna';
  moon.position.set(passX + 10, 44, -172);
  moon.frustumCulled = false;

  const moonHalo = new Mesh(
    new SphereGeometry(26, 20, 14),
    new BasicMaterial({
      color: 0x6ba0f0,
      transparent: true,
      opacity: 0.22,
      blending: 'additive',
      depthWrite: false,
      fog: false,
    })
  );
  moonHalo.name = 'Halo Lunar';
  moonHalo.position.set(passX + 10, 44, -172);
  moonHalo.pickable = false;
  moonHalo.frustumCulled = false;

  skyFolder.add(skyMesh, starsMesh, moon, moonHalo);
  scene.add(skyFolder);
  userObjects.push(skyFolder);

  // 6) Editable moonlight & valley rim lights
  const lightsFolder = makeFolder('Iluminación');
  const moonLight = new DirectionalLight(0xbfd6ff, 1.5);
  moonLight.name = 'Luz Luna';
  moonLight.position.set(passX + 10, 56, -150);
  moonLight.target.set(riverCenterX(-40), 0, -25);

  const rimLight = new DirectionalLight(0x4a79b8, 0.7);
  rimLight.name = 'Luz Borde';
  rimLight.position.set(-48, 22, 40);
  rimLight.target.set(0, 6, -40);

  const passGlow = new PointLight(0x7da8f0, 46, 120, 1.3);
  passGlow.name = 'Brillo Paso';
  passGlow.position.set(passX, 22, -138);

  lightsFolder.add(moonLight, rimLight, passGlow);
  scene.add(lightsFolder);
  userObjects.push(lightsFolder);

  base.viewportCamera.fov = shotSpecs[0].fov;
  base.viewportCamera.position = [...shotSpecs[0].pos];
  base.viewportCamera.target = [...shotSpecs[0].target];

  return {
    clip,
    owner: cineCam,
    camera: cineCam,
    lighting: {
      fogColorHex: base.stage.bgColor,
      fogEnabled: true,
      fogFar: base.stage.fogFar,
      neutralMode: false,
      orbitLight: false,
      ambientLight: { intensity: base.stage.ambientIntensity },
      dirLight: null,
      pointLight: null,
    },
    counts: {
      objectCounter: 14,
      folderCounter: 5,
      cameraCounter: 1,
      lightCounter: 3,
    },
  };
}
