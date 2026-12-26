import {
  Object3D,
  Mesh,
  StandardMaterial,
  BasicMaterial,
  PointLight,
  BoxGeometry,
  CylinderGeometry,
  CapsuleGeometry,
  SphereGeometry,
  PlaneGeometry,
  Vec3,
  Quat,
} from '../../../made3d.module.js';
import {
  VectorKeyframeTrack,
  QuaternionKeyframeTrack,
  BooleanKeyframeTrack,
} from '../../../src/modules/animation.js';
import { buildKawasakiNinja } from './kawasakiBike.js';
import { createMadeLogoCubeTexture, MADE_HEAD_SIZE, MADE_HEAD_YAW_RAD } from './madeBikerTemplate.js';
import { samplePreludeRiverCenterX, samplePreludeTerrainHeight, PRELUDE_RIVER_Y } from './cinematicPrelude.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(t) {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

function quatAxis(x, y, z, angle) {
  return new Quat().setFromAxisAngle(new Vec3(x, y, z).normalize(), angle);
}

/** Ensures consecutive quaternion samples lie on the same hemisphere (no 360° flip). */
function appendQuat(arr, q, state) {
  let x = q.x, y = q.y, z = q.z, w = q.w;
  if (state.prev && x * state.prev[0] + y * state.prev[1] + z * state.prev[2] + w * state.prev[3] < 0) {
    x = -x; y = -y; z = -z; w = -w;
  }
  state.prev = [x, y, z, w];
  arr.push(x, y, z, w);
}

function makeTrack(TrackClass, name, target, property, times, values, interpolation = 'smooth') {
  const tr = new TrackClass(name, times, values, interpolation);
  tr.target = target;
  tr.property = property;
  return tr;
}

// -----------------------------------------------------------------------------
// Fast articulated Made (Biker 3D) character matching madeBikerTemplate look
// Builds in <10ms so the cinematic loads fast with full pose rig!
// -----------------------------------------------------------------------------

function buildCinematicMadeActor(doc, name = 'Made Biker') {
  const root = new Object3D();
  root.name = name;

  const logoTex = createMadeLogoCubeTexture(doc);
  const matJacket = new StandardMaterial({
    name: 'Made Cine · Chamarra',
    color: 0x1c212b,
    emissive: 0x0b1420,
    roughness: 0.34,
    metalness: 0.28,
    shininess: 74,
    specular: 0.72,
  });
  const matPants = new StandardMaterial({
    name: 'Made Cine · Pantalón',
    color: 0x202633,
    emissive: 0x060b12,
    roughness: 0.78,
    metalness: 0.06,
    shininess: 18,
  });
  const matBoots = new StandardMaterial({
    name: 'Made Cine · Botas',
    color: 0x15181e,
    roughness: 0.42,
    metalness: 0.18,
    shininess: 50,
  });
  const matGlove = new StandardMaterial({
    name: 'Made Cine · Guantes',
    color: 0x171b22,
    roughness: 0.38,
    metalness: 0.20,
    shininess: 56,
  });
  const matShirt = new StandardMaterial({
    name: 'Made Cine · Playera',
    color: 0x282d38,
    emissive: 0x070a10,
    roughness: 0.82,
    metalness: 0.02,
  });
  const matAccent = new BasicMaterial({
    name: 'Made Cine · Acento Verde',
    color: 0x62ec1b,
  });
  const matCube = new StandardMaterial({
    name: 'Made Cine · Cubo Logo',
    color: logoTex ? 0xffffff : 0x161a24,
    map: logoTex,
    roughness: 0.22,
    metalness: 0.18,
    emissive: 0x1c2d48,
    shininess: 96,
  });

  const hips = new Object3D();
  hips.name = `${name} Pelvis`;
  hips.position.set(0, 0.90, 0);
  root.add(hips);

  const pelvisMesh = new Mesh(new BoxGeometry(0.28, 0.14, 0.19), matPants);
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  // Torso + leather biker jacket
  const torso = new Object3D();
  torso.name = `${name} Torso`;
  torso.position.set(0, 0.06, 0);
  hips.add(torso);

  const chest = new Mesh(new CapsuleGeometry(0.145, 0.26, 8, 16), matJacket);
  chest.position.set(0, 0.25, 0);
  chest.scale.set(1.12, 1.0, 0.78);
  chest.castShadow = true;
  torso.add(chest);

  // Bright Kawasaki-green biker trim stripe across chest & back for clear night readability
  const trim = new Mesh(new BoxGeometry(0.325, 0.028, 0.23), matAccent);
  trim.position.set(0, 0.31, 0.01);
  torso.add(trim);

  // Floating 0.22m black logo cube head rotated 50° Y
  const headPivot = new Object3D();
  headPivot.name = `${name} Cabeza`;
  headPivot.position.set(0, 0.56, 0);
  torso.add(headPivot);

  const headCube = new Mesh(new BoxGeometry(MADE_HEAD_SIZE, MADE_HEAD_SIZE, MADE_HEAD_SIZE), matCube);
  headCube.rotation.y = MADE_HEAD_YAW_RAD;
  headCube.castShadow = true;
  headPivot.add(headCube);

  // Arms
  const makeArm = (side) => {
    const s = side < 0 ? 'L' : 'R';
    const shoulder = new Object3D();
    shoulder.name = `${name} Hombro ${s}`;
    shoulder.position.set(side * 0.20, 0.41, 0);
    torso.add(shoulder);

    const upper = new Mesh(new CapsuleGeometry(0.056, 0.20, 6, 12), matJacket);
    upper.position.set(0, -0.14, 0);
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new Object3D();
    elbow.name = `${name} Codo ${s}`;
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    const fore = new Mesh(new CapsuleGeometry(0.048, 0.19, 6, 12), matShirt);
    fore.position.set(0, -0.13, 0);
    fore.castShadow = true;
    elbow.add(fore);

    const hand = new Mesh(new BoxGeometry(0.075, 0.085, 0.055), matGlove);
    hand.position.set(0, -0.26, 0.01);
    elbow.add(hand);
    return { shoulder, elbow };
  };

  // Legs
  const makeLeg = (side) => {
    const s = side < 0 ? 'L' : 'R';
    const thigh = new Object3D();
    thigh.name = `${name} Muslo ${s}`;
    thigh.position.set(side * 0.105, -0.02, 0);
    hips.add(thigh);

    const thighMesh = new Mesh(new CapsuleGeometry(0.072, 0.27, 6, 12), matPants);
    thighMesh.position.set(0, -0.20, 0);
    thighMesh.castShadow = true;
    thigh.add(thighMesh);

    const knee = new Object3D();
    knee.name = `${name} Rodilla ${s}`;
    knee.position.set(0, -0.41, 0);
    thigh.add(knee);

    const shinMesh = new Mesh(new CapsuleGeometry(0.060, 0.27, 6, 12), matPants);
    shinMesh.position.set(0, -0.20, 0);
    shinMesh.castShadow = true;
    knee.add(shinMesh);

    const boot = new Mesh(new BoxGeometry(0.095, 0.095, 0.22), matBoots);
    boot.position.set(0, -0.42, 0.05);
    boot.castShadow = true;
    knee.add(boot);
    return { thigh, knee };
  };

  const armL = makeArm(-1);
  const armR = makeArm(1);
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  /** Applies exact riding or seated pose onto Made's articulated joints. */
  const applyPose = (poseName) => {
    if (poseName === 'riding') {
      hips.position.set(0, 0.85, -0.22);
      torso.rotation.set(0.56, 0, 0);
      headPivot.rotation.set(-0.46, 0, 0);
      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        arm.shoulder.rotation.set(-1.12, side * 0.14, side * -0.18);
        arm.elbow.rotation.set(-0.42, 0, 0);
      }
      for (const [leg, side] of [[legL, -1], [legR, 1]]) {
        leg.thigh.rotation.set(-1.05, side * -0.26, side * 0.16);
        leg.knee.rotation.set(1.58, 0, 0);
      }
    } else if (poseName === 'wheelie') {
      hips.position.set(0, 0.85, -0.24);
      torso.rotation.set(0.28, 0, 0);
      headPivot.rotation.set(-0.08, 0, 0);
      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        arm.shoulder.rotation.set(-0.95, side * 0.14, side * -0.16);
        arm.elbow.rotation.set(-0.22, 0, 0);
      }
      for (const [leg, side] of [[legL, -1], [legR, 1]]) {
        leg.thigh.rotation.set(-1.05, side * -0.26, side * 0.16);
        leg.knee.rotation.set(1.58, 0, 0);
      }
    } else if (poseName === 'seated') {
      hips.position.set(0, 0.42, 0);
      torso.rotation.set(0.08, 0, 0);
      headPivot.rotation.set(0.08, 0.18, 0);
      armL.shoulder.rotation.set(-0.42, 0.10, -0.20);
      armL.elbow.rotation.set(-0.92, 0, 0);
      armR.shoulder.rotation.set(-0.55, -0.12, 0.18);
      armR.elbow.rotation.set(-0.78, 0, 0);
      legL.thigh.rotation.set(-1.38, -0.18, 0.08);
      legL.knee.rotation.set(1.22, 0, 0);
      legR.thigh.rotation.set(-1.26, 0.14, -0.06);
      legR.knee.rotation.set(0.95, 0, 0);
    }
  };

  return { root, hips, torso, headPivot, armL, armR, legL, legR, applyPose };
}

/** Boosts night visibility of black Kawasaki surfaces subtly without changing daytime showroom look. */
function enhanceKawasakiNightVisibility(bikePack, { addHeadlightBeam = false } = {}) {
  const matSet = new Set();
  bikePack.root.traverse((obj) => {
    if (obj.material) matSet.add(obj.material);
  });
  for (const mat of matSet) {
    if (!mat || mat.transparent) continue;
    const nm = String(mat.name || '');
    if (/Pinstripe|Lime|Green|KRT|Verde/i.test(nm) && mat.emissive?.set) {
      mat.emissive.set(0x2d7e08);
    } else if (/Carbon|Carbono|Fairing|Body|Black|Negro|Tank|Frame|Chasis/i.test(nm) && mat.emissive?.set) {
      mat.emissive.set(0x0d1726);
    } else if (/Headlight|DRL|Faro/i.test(nm) && mat.emissive?.set) {
      mat.emissive.set(0xdff4ff);
    } else if (/Tail|Stop/i.test(nm) && mat.emissive?.set) {
      mat.emissive.set(0xff2222);
    }
  }

  if (addHeadlightBeam) {
    // Translucent volumetric headlight cone beam so the moving motorcycle cuts cleanly through night mist
    const beamMat = new BasicMaterial({
      name: 'Haz Faro Kawasaki',
      color: 0xcbe9ff,
      transparent: true,
      opacity: 0.22,
      blending: 'additive',
      depthWrite: false,
      side: 'double',
    });
    const beam = new Mesh(new CylinderGeometry(0.11, 1.45, 7.6, 14, 1, true), beamMat);
    beam.name = 'Haz Luz Faro';
    beam.rotation.x = Math.PI * 0.5 + 0.08;
    beam.position.set(0, 0.72, 4.95);
    bikePack.rig.chassisPivot.add(beam);

    // Crisp red tail glow orb so rear silhouette stays legible when passing camera
    const tailGlowMat = new BasicMaterial({
      name: 'Halo Freno Kawasaki',
      color: 0xff3b30,
      transparent: true,
      opacity: 0.55,
      blending: 'additive',
      depthWrite: false,
    });
    const tailOrb = new Mesh(new SphereGeometry(0.24, 10, 8), tailGlowMat);
    tailOrb.position.set(0, 0.88, -1.04);
    bikePack.rig.chassisPivot.add(tailOrb);

    // Exhaust backfire pop orb that flares bright orange-blue when releasing the clutch for launch
    const popMat = new BasicMaterial({
      name: 'Llama Escape Kawasaki',
      color: 0xffa638,
      transparent: true,
      opacity: 0.9,
      blending: 'additive',
      depthWrite: false,
    });
    const exhaustFlame = new Mesh(new SphereGeometry(0.26, 10, 8), popMat);
    exhaustFlame.name = 'Llama Escape Acción';
    exhaustFlame.position.set(0.26, 0.50, -1.02);
    exhaustFlame.scale.set(0.01, 0.01, 0.01);
    exhaustFlame.visible = false;
    bikePack.rig.chassisPivot.add(exhaustFlame);
    bikePack.exhaustFlame = exhaustFlame;
  }
}

// -----------------------------------------------------------------------------
// Mountain-to-Mountain River Jump (East cliff bank -> River/Lake -> West cliff bank)
// -----------------------------------------------------------------------------

const RAMP_RUN_START    = [58.0, 17.5, 52.0];   // Solidly on East mountain ridge (terrain ~17.0)
const RAMP_KICK_BASE    = [46.0, 12.2, 52.2];   // Bottom transition above East shoreline (terrain ~5.3)
const RAMP_LAUNCH_LIP   = [33.0, 15.6, 52.8];   // Launch lip over East edge of river (water y=0)
const RAMP_APEX_Y       = 22.2;                 // High dramatic peak right over center water between peaks
const RAMP_LAND_LIP     = [-33.0, 14.2, 55.5];  // Receiving lip over West edge of river (water y=0)
const RAMP_LAND_END     = [-52.0, 10.6, 56.2];  // Grounded onto West mountain bank (terrain ~9.1)

function makeOrientedDeck(name, pA, pB, width, thickness, mat) {
  const va = new Vec3(...pA), vb = new Vec3(...pB);
  const delta = vb.clone().sub(va);
  const len = Math.max(0.1, delta.length());
  const horiz = Math.hypot(delta.x, delta.z);
  const yaw = Math.atan2(delta.x, delta.z);
  const pitch = -Math.atan2(delta.y, horiz);
  const mesh = new Mesh(new BoxGeometry(width, thickness, len), mat);
  mesh.name = name;
  mesh.position.copy(va.clone().add(vb).multiplyScalar(0.5));
  mesh.position.y -= thickness * 0.5;
  mesh.quaternion.copy(quatAxis(0, 1, 0, yaw)).multiply(quatAxis(1, 0, 0, pitch));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, yaw, pitch, len, delta };
}

function buildStuntRamps() {
  const group = new Object3D();
  group.name = 'Rampas Salto Acantilado';

  const matWood = new StandardMaterial({
    name: 'Rampa Madera',
    color: 0x5c402a,
    emissive: 0x160e07,
    roughness: 0.84,
    metalness: 0.06,
    shininess: 18,
  });
  const matSteel = new StandardMaterial({
    name: 'Rampa Estructura Acero',
    color: 0x2c3440,
    emissive: 0x0a0f18,
    roughness: 0.48,
    metalness: 0.72,
    shininess: 52,
  });
  const matBeacon = new BasicMaterial({
    name: 'Baliza Rampa',
    color: 0x66f51d,
  });
  const matAmber = new BasicMaterial({
    name: 'Baliza Ámbar Rampa',
    color: 0xffb338,
  });

  const deckW = 3.6;
  const approach = makeOrientedDeck('Rampa Aproximación Este', RAMP_RUN_START, RAMP_KICK_BASE, deckW, 0.55, matWood);
  const launch = makeOrientedDeck('Rampa Despegue', RAMP_KICK_BASE, RAMP_LAUNCH_LIP, deckW, 0.55, matWood);
  const landing = makeOrientedDeck('Rampa Aterrizaje', RAMP_LAND_LIP, RAMP_LAND_END, deckW + 0.6, 0.55, matWood);
  group.add(approach.mesh, launch.mesh, landing.mesh);

  // Full-length LED edge rails + painted deck stripes so the jump ramps read clearly from both mountains in moonlight
  const addDeckDetails = (deck, pA, pB, sideW, railMat, label) => {
    const va = new Vec3(...pA), vb = new Vec3(...pB);
    const mid = va.clone().add(vb).multiplyScalar(0.5);
    const q = quatAxis(0, 1, 0, deck.yaw).multiply(quatAxis(1, 0, 0, deck.pitch));
    for (const s of [-1, 1]) {
      const rail = new Mesh(new BoxGeometry(0.16, 0.16, deck.len + 0.18), railMat);
      rail.name = `Riel LED ${label} ${s < 0 ? 'L' : 'R'}`;
      const offset = new Vec3(s * (sideW * 0.5 + 0.05), 0.13, 0).applyQuaternion(q);
      rail.position.copy(mid).add(offset);
      rail.quaternion.copy(q);
      group.add(rail);
    }
    // Center glowing chevron guide dashes along the wood deck
    for (const u of [0.20, 0.46, 0.72, 0.92]) {
      const p = new Vec3(lerp(pA[0], pB[0], u), lerp(pA[1], pB[1], u), lerp(pA[2], pB[2], u));
      const dash = new Mesh(new BoxGeometry(1.25, 0.06, 0.46), railMat);
      dash.position.copy(p).add(new Vec3(0, 0.04, 0).applyQuaternion(q));
      dash.quaternion.copy(q);
      group.add(dash);
    }
    // Support piers going deep into the mountain rock / riverbed
    for (const u of [0.08, 0.5, 0.94]) {
      const px = lerp(pA[0], pB[0], u);
      const py = lerp(pA[1], pB[1], u) - 0.35;
      const pz = lerp(pA[2], pB[2], u);
      const pierH = py - (-5.2);
      const pier = new Mesh(new BoxGeometry(0.85, pierH, 0.85), matSteel);
      pier.name = `Pilar ${label} ${Math.round(u * 100)}`;
      pier.position.set(px, -5.2 + pierH * 0.5, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      group.add(pier);

      // Tall side beacon pylons right at the deck edges
      const dx = pB[0] - pA[0], dz = pB[2] - pA[2];
      const dl = Math.hypot(dx, dz) || 1;
      const nx = -dz / dl, nz = dx / dl;
      for (const s of [-1, 1]) {
        const lamp = new Mesh(new BoxGeometry(0.28, 0.28, 0.46), railMat);
        lamp.position.set(px + nx * s * (sideW * 0.5 + 0.16), py + 0.65, pz + nz * s * (sideW * 0.5 + 0.16));
        group.add(lamp);
      }
    }
  };
  addDeckDetails(approach, RAMP_RUN_START, RAMP_KICK_BASE, deckW, matBeacon, 'Aproximación');
  addDeckDetails(launch, RAMP_KICK_BASE, RAMP_LAUNCH_LIP, deckW, matBeacon, 'Despegue');
  addDeckDetails(landing, RAMP_LAND_LIP, RAMP_LAND_END, deckW + 0.6, matAmber, 'Aterrizaje');

  // Rim light illuminating the launch lip (active when light slots allow)
  const jumpGlow = new PointLight(0x88f25a, 34, 42, 1.5);
  jumpGlow.name = 'Luz Rampa Salto';
  jumpGlow.position.set(RAMP_LAUNCH_LIP[0], RAMP_LAUNCH_LIP[1] + 2.4, RAMP_LAUNCH_LIP[2]);
  group.add(jumpGlow);

  return { group, approach, launch, landing };
}

// -----------------------------------------------------------------------------
// Moonlit Riverbank Resting Terrace (Final Scene: t = 50..62s)
// -----------------------------------------------------------------------------

function buildRiverbankFinale(doc) {
  const group = new Object3D();
  group.name = 'Orilla del Río (Final)';

  const basePos = [-9.2, 10.6, -198.0];
  group.position.set(basePos[0], basePos[1], basePos[2]);

  const matRock = new StandardMaterial({
    name: 'Roca Orilla', color: 0x313946, emissive: 0x060a10, roughness: 0.88, metalness: 0.05, shininess: 16,
  });
  const matMoss = new StandardMaterial({
    name: 'Musgo Orilla', color: 0x243e2f, emissive: 0x050e08, roughness: 0.92, metalness: 0.0, shininess: 10,
  });
  const matWater = new StandardMaterial({
    name: 'Poza Río Final', color: 0x20476c, emissive: 0x0a2238,
    roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.88, shininess: 180,
  });
  const matEmber = new BasicMaterial({ name: 'Brasas Fogata', color: 0xffa03b });
  const matFlameHalo = new BasicMaterial({
    name: 'Halo Fogata',
    color: 0xff7b1a,
    transparent: true,
    opacity: 0.34,
    blending: 'additive',
    depthWrite: false,
  });
  const matWood = new StandardMaterial({ name: 'Leña Fogata', color: 0x472d18, roughness: 0.92 });

  // Grounded stone promontory extending cleanly into the alpine lakebed
  const pillar = new Mesh(new CylinderGeometry(5.6, 8.2, 14.2, 18), matRock);
  pillar.position.set(0, -7.1, 0);
  pillar.receiveShadow = true;
  group.add(pillar);

  // Mossy flat bank cap
  const bankTop = new Mesh(new CylinderGeometry(5.5, 5.7, 0.36, 18), matMoss);
  bankTop.position.set(0, -0.08, 0);
  bankTop.receiveShadow = true;
  group.add(bankTop);

  // Sparkling shallow stream pool right in front of Made's feet
  const pool = new Mesh(new PlaneGeometry(4.6, 3.0), matWater);
  pool.name = 'Orilla Agua';
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(1.6, 0.12, 2.2);
  group.add(pool);

  // Shoreline boulders & natural seat rock for Made
  const seatRock = new Mesh(new SphereGeometry(0.56, 14, 10), matRock);
  seatRock.name = 'Roca Asiento Made';
  seatRock.scale.set(1.25, 0.72, 1.05);
  seatRock.position.set(0.35, 0.18, 0.45);
  seatRock.receiveShadow = true;
  group.add(seatRock);

  for (const [rx, ry, rz, sx, sy, sz] of [
    [-2.4, 0.25, -1.8, 1.4, 0.75, 1.2],
    [3.1, 0.22, -0.9, 1.2, 0.65, 1.0],
    [2.8, 0.16, 2.8, 0.9, 0.45, 0.8],
    [-1.2, 0.18, 3.1, 1.1, 0.40, 0.9],
  ]) {
    const b = new Mesh(new SphereGeometry(0.65, 10, 8), matRock);
    b.scale.set(sx, sy, sz);
    b.position.set(rx, ry, rz);
    group.add(b);
  }

  // Cozy warm campfire next to the water with additive glow halo
  for (let i = 0; i < 4; i++) {
    const log = new Mesh(new CylinderGeometry(0.055, 0.065, 0.68, 8), matWood);
    log.position.set(1.55, 0.15, 0.35);
    log.rotation.set(Math.PI / 2 - 0.15, (i * Math.PI) / 4, 0);
    group.add(log);
  }
  const flame = new Mesh(new SphereGeometry(0.18, 10, 8), matEmber);
  flame.scale.set(0.9, 1.6, 0.9);
  flame.position.set(1.55, 0.30, 0.35);
  group.add(flame);

  const flameHalo = new Mesh(new SphereGeometry(0.95, 12, 10), matFlameHalo);
  flameHalo.position.set(1.55, 0.45, 0.35);
  group.add(flameHalo);

  const fireLight = new PointLight(0xff9b42, 26, 22, 1.5);
  fireLight.name = 'Luz Fogata Orilla';
  fireLight.position.set(1.55, 1.15, 0.35);
  group.add(fireLight);

  // Made seated calmly beside the water's edge gazing toward moonlight & title
  const madeSeated = buildCinematicMadeActor(doc, 'Made Sentado Orilla');
  madeSeated.applyPose('seated');
  madeSeated.root.position.set(0.35, 0.20, 0.45);
  madeSeated.root.rotation.y = 0.58;
  group.add(madeSeated.root);

  // Parked black Kawasaki Ninja ZX-10R leaning on its kickstand right behind him
  const parkedBike = buildKawasakiNinja({ doc, name: 'Kawasaki Estacionada Orilla', leanDeg: -6 });
  enhanceKawasakiNightVisibility(parkedBike, { addHeadlightBeam: false });
  parkedBike.root.position.set(-1.35, 0.10, -0.35);
  parkedBike.root.rotation.y = 1.05;
  group.add(parkedBike.root);

  return { group, madeSeated, parkedBike, flame, flameHalo };
}

// -----------------------------------------------------------------------------
// Main Entrypoint shared by cinematicTemplate.js AND versionSplash.js
// -----------------------------------------------------------------------------

export function buildCinematicMadeAction({
  clip = null,
  sampleCoreHeight,
  totalDuration = 62.0,
  doc = typeof document !== 'undefined' ? document : null,
}) {
  const folder = new Object3D();
  folder.name = 'Made y Kawasaki (Acción)';

  // 1) Action bike + riding Made (used in Scene 1 Bridge Wheelie & Scene 2 Ramp Jump)
  const bikePack = buildKawasakiNinja({ doc, name: 'Kawasaki Acción', leanDeg: 0 });
  enhanceKawasakiNightVisibility(bikePack, { addHeadlightBeam: true });
  const heroGroup = bikePack.root;
  const madeRider = buildCinematicMadeActor(doc, 'Made Piloto');
  madeRider.applyPose('riding');
  bikePack.rig.chassisPivot.add(madeRider.root);

  const headlightGlow = new PointLight(0xdff2ff, 30, 28, 1.5);
  headlightGlow.name = 'Luz Faro Kawasaki';
  headlightGlow.position.set(0, 0.86, 1.35);
  bikePack.rig.chassisPivot.add(headlightGlow);

  folder.add(heroGroup);

  // 2) Alpine canyon stunt ramp & landing slope (Basin 1)
  const ramps = buildStuntRamps();
  folder.add(ramps.group);

  // 3) Serene riverbank finale terrace (Made seated + parked Kawasaki)
  const finale = buildRiverbankFinale(doc);
  folder.add(finale.group);

  // Exact bridge height curve matching cinematicPrelude.js (z = 425)
  const brZ = 425;
  const brX = samplePreludeRiverCenterX(brZ);
  const brHalfSpan = 22.0;
  const leftBankY = samplePreludeTerrainHeight(brX - brHalfSpan, brZ, sampleCoreHeight);
  const rightBankY = samplePreludeTerrainHeight(brX + brHalfSpan, brZ, sampleCoreHeight);
  const endYLeft = Math.max(PRELUDE_RIVER_Y + 0.9, leftBankY + 0.28);
  const endYRight = Math.max(PRELUDE_RIVER_Y + 0.9, rightBankY + 0.28);
  const midBaseY = 0.5 * (endYLeft + endYRight);
  const archRise = Math.max(2.6, (PRELUDE_RIVER_Y + 4.9) - midBaseY);
  const sampleBridgeTopY = (u) => lerp(endYLeft, endYRight, (u + 1) * 0.5) + Math.cos(u * Math.PI * 0.5) * archRise + 0.12;

  // Capture steering pivot rest orientation so handlebars stay aligned with exact ~26.4° fork rake
  const steerRest = bikePack.rig.steeringPivot.quaternion.clone();

  // Timing calibrated against the exact camera flight:
  //   Scene 1 (Bridge Wheelie): bike visible from t=0 on west approach, rides across t=1.2..7.2s,
  //     peaking dead-center on the glowing bridge arch at t=4.0s!
  //   Scene 2 (Mountain-to-Mountain River Jump): t=32.6..39.6s!
  //     - t=32.6..34.6s: accelerating down East mountain bank, fishtailing left/right + pulling clutch
  //     - t=34.6..35.4s: CLUTCH DUMP (exhaust backfire burst, rear squat, nose lift!) blasting up East kicker
  //     - t=35.4..37.6s: 66m parabolic flight soaring RIGHT OVER the moonlit river between both mountains
  //     - t=37.6..39.6s: heavy suspension landing & rollout onto the West mountain bank!
  //   Scene 3 (Riverbank Finale): always visible at [-9.2, 10.6, -198.0], gently animated at t=50..totalDuration!
  const BRIDGE_START = 1.2;
  const BRIDGE_END   = 7.2;
  const JUMP_START   = 32.6;
  const JUMP_KICK    = 34.6;
  const JUMP_LAUNCH  = 35.4;
  const JUMP_LAND    = 37.6;
  const JUMP_END     = 39.6;

  const jDirX = RAMP_LAUNCH_LIP[0] - RAMP_RUN_START[0];
  const jDirZ = RAMP_LAUNCH_LIP[2] - RAMP_RUN_START[2];
  const jDirLen = Math.hypot(jDirX, jDirZ) || 1;
  // Horizontal perpendicular normal for left/right fishtail weave
  const jNormX = -jDirZ / jDirLen;
  const jNormZ =  jDirX / jDirLen;
  const jYaw = Math.atan2(jDirX, jDirZ);

  const evalBridgePose = (t) => {
    const f = clamp01((t - BRIDGE_START) / (BRIDGE_END - BRIDGE_START));
    const u = lerp(-0.92, 1.00, f);
    const x = brX + u * brHalfSpan;
    const y = sampleBridgeTopY(Math.max(-1, Math.min(1, u)));
    const dy = (sampleBridgeTopY(Math.min(1, u + 0.02)) - sampleBridgeTopY(Math.max(-1, u - 0.02))) / (0.04 * brHalfSpan);
    const deckPitch = -Math.atan2(dy, 1);

    // Bold wheelie peaking right across the bridge arch (t = 2.4 -> 5.6s, dead-center at t = 4.0s)
    const wheelie = smoothstep((t - 2.3) / 0.7) * (1 - smoothstep((t - 5.0) / 0.75));
    const landDip = smoothstep((t - 5.6) / 0.25) * (1 - smoothstep((t - 6.2) / 0.35));
    const pitchX = deckPitch - wheelie * (30 * DEG);
    const riderLean = lerp(0.56, 0.26, wheelie);
    return {
      visible: t <= 7.8,
      worldPos: [x, y, brZ],
      worldYaw: Math.PI * 0.5,
      pitchX,
      rollZ: 0,
      steerY: 0,
      clutch: 0,
      throttle: 0.45 + 0.35 * wheelie,
      shift: 0,
      backfire: 0,
      wheelSpin: f * TAU * 14,
      forkTravel: landDip * 0.065,
      swingRotX: -landDip * 0.08 - wheelie * 0.04,
      riderLean,
    };
  };

  const evalJumpPose = (t) => {
    const f = clamp01((t - JUMP_START) / (JUMP_END - JUMP_START));
    let worldPos, pitchX = 0, rollZ = 0, steerY = 0, forkTravel = 0, swingRotX = 0, riderLean = 0.64;
    let clutch = 0, throttle = 0.9, shift = 0, backfire = 0;

    if (t < JUMP_KICK) {
      // Phase A: High-speed acceleration down East mountain ridge with left/right speed wobble + clutch pull/rev!
      const u = clamp01((t - JUMP_START) / (JUMP_KICK - JUMP_START));
      const wobbleEnv = Math.sin(clamp01(u / 0.92) * Math.PI);
      const wobbleOsc = Math.sin(u * Math.PI * 7.0); // ~3.5 full sharp L/R fishtail swings!
      const weave = wobbleOsc * wobbleEnv * 0.55;
      worldPos = [
        lerp(RAMP_RUN_START[0], RAMP_KICK_BASE[0], u) + jNormX * weave,
        lerp(RAMP_RUN_START[1], RAMP_KICK_BASE[1], u),
        lerp(RAMP_RUN_START[2], RAMP_KICK_BASE[2], u) + jNormZ * weave,
      ];
      pitchX = Math.atan2(
        RAMP_RUN_START[1] - RAMP_KICK_BASE[1],
        Math.hypot(RAMP_RUN_START[0] - RAMP_KICK_BASE[0], RAMP_RUN_START[2] - RAMP_KICK_BASE[2])
      );
      rollZ = wobbleOsc * wobbleEnv * (15 * DEG);   // Dramatic left/right lean shake
      steerY = -wobbleOsc * wobbleEnv * (11 * DEG); // Counter-steer bar wobble

      // Pull clutch in around mid-run to rev up, then SNAP RELEASE right at the end (u = 0.85..1.0)!
      const pullIn = smoothstep((u - 0.36) / 0.14);
      const dump = smoothstep((u - 0.78) / 0.08);
      clutch = pullIn * (1 - dump);
      throttle = 0.65 + 0.35 * Math.sin(clamp01(u) * Math.PI);
      shift = Math.sin(clamp01((u - 0.68) / 0.14) * Math.PI);
      // Instant rear squat + wheelie tug + bright exhaust pop right when releasing clutch!
      const popEnv = Math.sin(clamp01((u - 0.80) / 0.20) * Math.PI);
      backfire = popEnv;
      pitchX -= popEnv * (8 * DEG);
      swingRotX = -popEnv * 0.07;
      forkTravel = 0.02 + wobbleEnv * 0.015;
    } else if (t < JUMP_LAUNCH) {
      // Phase B: Explosive post-clutch-dump climb up the kicker ramp overhanging the East riverbank!
      const u = clamp01((t - JUMP_KICK) / (JUMP_LAUNCH - JUMP_KICK));
      const settle = (1 - u);
      const wobbleRes = Math.sin(u * Math.PI * 2.0) * settle * 0.25;
      worldPos = [
        lerp(RAMP_KICK_BASE[0], RAMP_LAUNCH_LIP[0], u) + jNormX * wobbleRes,
        lerp(RAMP_KICK_BASE[1], RAMP_LAUNCH_LIP[1], u),
        lerp(RAMP_KICK_BASE[2], RAMP_LAUNCH_LIP[2], u) + jNormZ * wobbleRes,
      ];
      pitchX = -Math.atan2(
        RAMP_LAUNCH_LIP[1] - RAMP_KICK_BASE[1],
        Math.hypot(RAMP_LAUNCH_LIP[0] - RAMP_KICK_BASE[0], RAMP_LAUNCH_LIP[2] - RAMP_KICK_BASE[2])
      ) - Math.sin(u * Math.PI) * (5 * DEG);
      rollZ = wobbleRes * 0.18;
      steerY = -wobbleRes * 0.14;
      throttle = 1.0;
      backfire = Math.max(0, 1 - u * 2.4); // Trailing orange exhaust flame pop from clutch dump!
      forkTravel = u > 0.65 ? 0.035 : 0.01;
      swingRotX = -0.055 * (1 - u * 0.5);
    } else if (t < JUMP_LAND) {
      // Phase C: Massive 66m parabolic flight across the river between the two mountain ranges!
      const u = clamp01((t - JUMP_LAUNCH) / (JUMP_LAND - JUMP_LAUNCH));
      const baseH = lerp(RAMP_LAUNCH_LIP[1], RAMP_LAND_LIP[1], u);
      const arc = 4 * u * (1 - u) * (RAMP_APEX_Y - 0.5 * (RAMP_LAUNCH_LIP[1] + RAMP_LAND_LIP[1]));
      worldPos = [
        lerp(RAMP_LAUNCH_LIP[0], RAMP_LAND_LIP[0], u),
        baseH + arc,
        lerp(RAMP_LAUNCH_LIP[2], RAMP_LAND_LIP[2], u),
      ];
      pitchX = lerp(-0.36, 0.25, smoothstep(u));
      rollZ = Math.sin(u * Math.PI) * 0.20;
      steerY = Math.sin(u * Math.PI) * -0.10;
      forkTravel = -0.025;
      riderLean = 0.40;
      throttle = 0.85;
    } else {
      // Phase D: Heavy suspension landing & rollout onto the West mountain bank!
      const u = clamp01((t - JUMP_LAND) / (JUMP_END - JUMP_LAND));
      const landShake = Math.sin(u * Math.PI * 5.0) * (1 - u) * 0.35;
      worldPos = [
        lerp(RAMP_LAND_LIP[0], RAMP_LAND_END[0], u) + jNormX * landShake * 0.45,
        lerp(RAMP_LAND_LIP[1], RAMP_LAND_END[1], u),
        lerp(RAMP_LAND_LIP[2], RAMP_LAND_END[2], u) + jNormZ * landShake * 0.45,
      ];
      pitchX = Math.atan2(
        RAMP_LAND_LIP[1] - RAMP_LAND_END[1],
        Math.hypot(RAMP_LAND_LIP[0] - RAMP_LAND_END[0], RAMP_LAND_LIP[2] - RAMP_LAND_END[2])
      );
      rollZ = landShake * (8 * DEG);
      steerY = -landShake * (6 * DEG);
      const slam = Math.sin(clamp01(u / 0.32) * Math.PI);
      forkTravel = slam * 0.092;
      swingRotX = -slam * 0.115;
      backfire = slam * 0.55;
      throttle = 0.55 * (1 - u);
    }
    return {
      visible: t >= JUMP_START - 0.35 && t <= JUMP_END + 0.35,
      worldPos,
      worldYaw: jYaw,
      pitchX,
      rollZ,
      steerY,
      clutch,
      throttle,
      shift,
      backfire,
      wheelSpin: TAU * 14 + f * TAU * 28,
      forkTravel,
      swingRotX,
      riderLean,
    };
  };

  const applySampleToNodes = (s) => {
    heroGroup.visible = s.visible;
    heroGroup.position.set(s.worldPos[0], s.worldPos[1], s.worldPos[2]);
    heroGroup.quaternion.copy(quatAxis(0, 1, 0, s.worldYaw));

    const yLift = s.pitchX < 0 ? Math.sin(Math.abs(s.pitchX)) * 0.725 : 0;
    bikePack.rig.chassisPivot.position.set(0, yLift, 0);
    bikePack.rig.chassisPivot.quaternion.copy(
      quatAxis(1, 0, 0, s.pitchX).multiply(quatAxis(0, 0, 1, s.rollZ))
    );
    bikePack.rig.steeringPivot.quaternion.copy(steerRest).multiply(quatAxis(0, 1, 0, s.steerY));
    bikePack.rig.clutchLeverPivot.quaternion.copy(quatAxis(0, 1, 0, s.clutch * 0.28));
    bikePack.rig.throttleGripPivot.quaternion.copy(quatAxis(1, 0, 0, -s.throttle * 0.65));
    bikePack.rig.shiftPedalPivot.quaternion.copy(quatAxis(1, 0, 0, s.shift * 0.24));
    bikePack.rig.frontWheelSpin.quaternion.copy(quatAxis(1, 0, 0, s.wheelSpin));
    bikePack.rig.rearWheelSpin.quaternion.copy(quatAxis(1, 0, 0, s.wheelSpin * 1.15));
    bikePack.rig.frontForkTravel.position.set(0, s.forkTravel, 0);
    bikePack.rig.swingarmPivot.quaternion.copy(quatAxis(1, 0, 0, s.swingRotX));
    madeRider.torso.quaternion.copy(quatAxis(1, 0, 0, s.riderLean));

    if (bikePack.exhaustFlame) {
      const bf = s.backfire || 0;
      bikePack.exhaustFlame.visible = bf > 0.04;
      const sc = 0.01 + bf * 1.65;
      bikePack.exhaustFlame.scale.set(sc * 0.85, sc * 0.85, sc * 1.85);
    }
  };

  /** Real-time evaluator driven directly by versionSplash.js every frame. */
  const updateAt = (tSec) => {
    const t = Math.max(0, Number(tSec) || 0);
    if (t <= 7.8) {
      applySampleToNodes(evalBridgePose(t));
    } else if (t >= JUMP_START - 0.35 && t <= JUMP_END + 0.35) {
      applySampleToNodes(evalJumpPose(t));
    } else {
      heroGroup.visible = false;
    }

    finale.group.visible = true;
    const headYaw = 0.18 + Math.sin(t * 0.55) * 0.07;
    finale.madeSeated.headPivot.quaternion.copy(quatAxis(1, 0, 0, 0.08).multiply(quatAxis(0, 1, 0, headYaw)));
    if (finale.flame && finale.flameHalo) {
      const flicker = 0.92 + 0.12 * Math.sin(t * 9.3) + 0.07 * Math.cos(t * 14.7);
      finale.flame.scale.set(0.9 * flicker, 1.55 * flicker, 0.9 * flicker);
      finale.flameHalo.scale.set(flicker, flicker, flicker);
    }
  };

  // Initial rest state: both the bridge Kawasaki (with headlight cone) and the riverbank finale stay visible at t = 0
  // so opening cinematic_026 in Studio shows every landmark immediately even before pressing Play.
  updateAt(0);

  // If a clip is provided (cinematic_026 editable template), bake strictly-increasing keyframe tracks into it.
  if (clip) {
    const heroTimes = [];
    const heroPos = [], heroQuat = [], chPos = [], chQuat = [], steerQ = [], clutchQ = [], throtQ = [], shiftQ = [];
    const fSpin = [], rSpin = [], forkP = [], swingQ = [], torsoQ = [], popVis = [], popScale = [];
    const sHero = {}, sCh = {}, sSt = {}, sCl = {}, sTh = {}, sSh = {}, sFS = {}, sRS = {}, sSw = {}, sTo = {};

    const pushSample = (t, s) => {
      heroTimes.push(t);
      heroPos.push(s.worldPos[0], s.worldPos[1], s.worldPos[2]);
      appendQuat(heroQuat, quatAxis(0, 1, 0, s.worldYaw), sHero);

      const yLift = s.pitchX < 0 ? Math.sin(Math.abs(s.pitchX)) * 0.725 : 0;
      chPos.push(0, yLift, 0);
      appendQuat(chQuat, quatAxis(1, 0, 0, s.pitchX).multiply(quatAxis(0, 0, 1, s.rollZ)), sCh);
      appendQuat(steerQ, steerRest.clone().multiply(quatAxis(0, 1, 0, s.steerY)), sSt);
      appendQuat(clutchQ, quatAxis(0, 1, 0, s.clutch * 0.28), sCl);
      appendQuat(throtQ, quatAxis(1, 0, 0, -s.throttle * 0.65), sTh);
      appendQuat(shiftQ, quatAxis(1, 0, 0, s.shift * 0.24), sSh);

      appendQuat(fSpin, quatAxis(1, 0, 0, s.wheelSpin), sFS);
      appendQuat(rSpin, quatAxis(1, 0, 0, s.wheelSpin * 1.15), sRS);
      forkP.push(0, s.forkTravel, 0);
      appendQuat(swingQ, quatAxis(1, 0, 0, s.swingRotX), sSw);
      appendQuat(torsoQ, quatAxis(1, 0, 0, s.riderLean), sTo);

      const bf = s.backfire || 0;
      popVis.push(bf > 0.04 ? 1 : 0);
      const sc = 0.01 + bf * 1.65;
      popScale.push(sc * 0.85, sc * 0.85, sc * 1.85);
    };

    // Bridge approach hold + wheelie ride (t = 0.0 .. 7.2s)
    pushSample(0.0, evalBridgePose(0.0));
    const bSteps = 28;
    for (let i = 0; i <= bSteps; i++) {
      const t = lerp(BRIDGE_START, BRIDGE_END, i / bSteps);
      pushSample(t, evalBridgePose(t));
    }

    // High-speed mountain wobble + clutch dump + river jump (higher sample density for crisp fishtail & clutch snap!)
    const jSteps = 56;
    for (let i = 0; i <= jSteps; i++) {
      const t = lerp(JUMP_START, JUMP_END, i / jSteps);
      pushSample(t, evalJumpPose(t));
    }

    clip.addTrack(makeTrack(
      BooleanKeyframeTrack, 'KawasakiAccion.visible', heroGroup, 'visible',
      [0, 7.6, JUMP_START - 0.3, JUMP_END + 0.3, totalDuration],
      [1, 0, 1, 0, 0],
      'step'
    ));
    clip.addTrack(makeTrack(
      BooleanKeyframeTrack, 'OrillaFinal.visible', finale.group, 'visible',
      [0, totalDuration],
      [1, 1],
      'step'
    ));
    clip.addTrack(makeTrack(VectorKeyframeTrack, 'KawasakiAccion.position', heroGroup, 'position', heroTimes, heroPos, 'smooth'));
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'KawasakiAccion.quaternion', heroGroup, 'quaternion', heroTimes, heroQuat, 'smooth'));
    clip.addTrack(makeTrack(VectorKeyframeTrack, 'KawasakiChasis.position', bikePack.rig.chassisPivot, 'position', heroTimes, chPos, 'smooth'));
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'KawasakiChasis.quaternion', bikePack.rig.chassisPivot, 'quaternion', heroTimes, chQuat, 'smooth'));
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'KawasakiManillar.quaternion', bikePack.rig.steeringPivot, 'quaternion', heroTimes, steerQ, 'smooth'));
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'KawasakiClutch.quaternion', bikePack.rig.clutchLeverPivot, 'quaternion', heroTimes, clutchQ, 'smooth'));
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'KawasakiAcelerador.quaternion', bikePack.rig.throttleGripPivot, 'quaternion', heroTimes, throtQ, 'smooth'));
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'KawasakiCambios.quaternion', bikePack.rig.shiftPedalPivot, 'quaternion', heroTimes, shiftQ, 'smooth'));
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'KawasakiRuedaDel.quaternion', bikePack.rig.frontWheelSpin, 'quaternion', heroTimes, fSpin, 'smooth'));
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'KawasakiRuedaTras.quaternion', bikePack.rig.rearWheelSpin, 'quaternion', heroTimes, rSpin, 'smooth'));
    clip.addTrack(makeTrack(VectorKeyframeTrack, 'KawasakiHorquilla.position', bikePack.rig.frontForkTravel, 'position', heroTimes, forkP, 'smooth'));
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'KawasakiBasculante.quaternion', bikePack.rig.swingarmPivot, 'quaternion', heroTimes, swingQ, 'smooth'));
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'MadeTorso.quaternion', madeRider.torso, 'quaternion', heroTimes, torsoQ, 'smooth'));
    if (bikePack.exhaustFlame) {
      clip.addTrack(makeTrack(BooleanKeyframeTrack, 'KawasakiLlama.visible', bikePack.exhaustFlame, 'visible', heroTimes, popVis, 'step'));
      clip.addTrack(makeTrack(VectorKeyframeTrack, 'KawasakiLlama.scale', bikePack.exhaustFlame, 'scale', heroTimes, popScale, 'smooth'));
    }

    const seatTimes = [0, 50.0, 53.0, 56.0, 59.0, totalDuration];
    const seatHeadQ = [];
    const sSH = {};
    for (const ang of [0.18, 0.18, 0.24, 0.12, 0.20, 0.18]) {
      appendQuat(seatHeadQ, quatAxis(1, 0, 0, 0.08).multiply(quatAxis(0, 1, 0, ang)), sSH);
    }
    clip.addTrack(makeTrack(QuaternionKeyframeTrack, 'MadeSentadoCabeza.quaternion', finale.madeSeated.headPivot, 'quaternion', seatTimes, seatHeadQ, 'smooth'));
  }

  return { folder, heroGroup, ramps, finale, updateAt };
}
