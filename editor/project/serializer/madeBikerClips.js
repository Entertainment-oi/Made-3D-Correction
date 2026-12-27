import { Vec3, Quat } from '../../../made3d.module.js';
import { AnimationClip } from '../../../src/modules/animation.js';

const smooth = (t) => t * t * (3 - 2 * t);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);

const worldPos = (b) => { const e = b.matrixWorld.elements; return [e[12], e[13], e[14]]; };
const worldQuat = (b) => { const q = new Quat(); b.getWorldQuaternion(q); return q; };
const rotate = (v, q) => { const o = new Vec3(v[0], v[1], v[2]).applyQuaternion(q); return [o.x, o.y, o.z]; };
const axisQuat = (axis, ang) => {
  const s = Math.sin(ang / 2);
  return new Quat(axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(ang / 2));
};
/** Giro mínimo que lleva la dirección a hasta la dirección b. */
const between = (a, b) => {
  const u = norm(a), v = norm(b);
  const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const q = new Quat(c[0], c[1], c[2], 1 + dot(u, v));
  q.normalize();
  return q;
};
const blendQuat = (a, b, t) => {
  const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1;
  const q = new Quat(mix(a.x, s * b.x, t), mix(a.y, s * b.y, t), mix(a.z, s * b.z, t), mix(a.w, s * b.w, t));
  q.normalize();
  return q;
};
const setWorld = (bone, pos, quat) => {
  const inv = worldQuat(bone.parent).clone();
  inv.invert();
  const p = rotate(sub(pos, worldPos(bone.parent)), inv);
  bone.position.set(p[0], p[1], p[2]);
  bone.quaternion.copy(inv).multiply(quat);
  bone.updateMatrixWorld(true, false);
};

function sampleKeys(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const u = smooth(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  const out = {};
  for (const k of Object.keys(a)) out[k] = mix(a[k], b[k], u);
  return out;
}

function bake(name, duration, root, moving, poseAt) {
  const clip = new AnimationClip(name, duration);
  const saved = moving.map((b) => ({ b, p: b.position.clone(), q: b.quaternion.clone() }));
  const restore = () => {
    for (const { b, p, q } of saved) { b.position.copy(p); b.quaternion.copy(q); }
    root.updateWorldMatrix(true, true);
  };
  const last = new Map();
  const frames = Math.round(duration / 0.1);
  for (let f = 0; f <= frames; f++) {
    const t = (f / frames) * duration;
    restore();
    poseAt(t);
    for (const b of moving) {
      const q = b.quaternion, prev = last.get(b);
      if (prev && q.x * prev.x + q.y * prev.y + q.z * prev.z + q.w * prev.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      last.set(b, q.clone());
      clip.setObjectKeyframe(b, t, ['position', 'quaternion']);
    }
  }
  restore();
  return clip;
}

/** Made se quita la chamarra, la deja a un lado y luego se quita los guantes uno por uno. */
export function buildUndressClip(root, bones) {
  root.updateWorldMatrix(true, true);
  const by = new Map(bones.map((b) => [b.name, b]));
  const rest = new Map(bones.map((b) => [b.name, { p: worldPos(b), q: worldQuat(b).clone() }]));
  const wrL = rest.get('Hand.L').p, wrR = rest.get('Hand.R').p;

  // l, r = manos; open = solapas; d = caída del torso; wl, wr = manga puesta; held = chamarra en la mano
  const K = (t, l, r, open, d, wl, wr, slide, held) => ({ t, l, r, open, d, wl, wr, slide, held });
  const keys = [
    K(0.0, wrL, wrR, 0, [0, 0, 0], 1, 1, 0, 0),
    K(0.8, [-0.11, 1.26, 0.20], [0.11, 1.26, 0.20], 0, [0, 0, 0], 1, 1, 0, 0),
    K(1.5, [-0.30, 1.34, 0.17], [0.30, 1.34, 0.17], 1, [0, 0, -0.03], 1, 1, 0, 0),
    K(2.3, [-0.27, 0.94, -0.20], [0.27, 0.94, -0.20], 1, [0, -0.14, -0.11], 1, 1, 0.05, 0),
    K(3.1, [-0.24, 0.90, -0.14], [-0.04, 0.98, -0.25], 1, [0.04, -0.18, -0.15], 0, 1, 0.08, 0),
    K(4.0, [-0.34, 0.92, 0.02], [0.46, 1.02, 0.08], 0.4, [0, 0, 0], 0, 0, 0.1, 1),
    K(4.9, wrL, [0.54, 0.96, 0.10], 0.2, [0, 0, 0], 0, 0, 0.1, 1),
    K(5.8, wrL, wrR, 0.2, [0, 0, 0], 0, 0, 0.1, 1),
    K(6.6, [-0.05, 1.12, 0.30], [0.09, 1.09, 0.34], 0, [0, 0, 0], 0, 0, 0.1, 1),
    K(7.4, [-0.08, 1.12, 0.28], [0.24, 1.03, 0.36], 0, [0, 0, 0], 0, 0, 0.1, 1),
    K(8.0, [-0.09, 1.09, 0.34], [0.05, 1.12, 0.30], 0, [0, 0, 0], 0, 0, 0.1, 1),
    K(8.6, [-0.09, 1.09, 0.34], [0.05, 1.12, 0.30], 0, [0, 0, 0], 0, 0, 0.1, 1),
    K(9.4, [-0.24, 1.03, 0.36], [0.08, 1.12, 0.28], 0, [0, 0, 0], 0, 0, 0.1, 1),
    K(10.8, wrL, wrR, 0, [0, 0, 0], 0, 0, 0.1, 1),
  ];

  const solveArm = (s, target) => {
    const up = by.get('UpperArm.' + s), fore = by.get('Forearm.' + s);
    const side = s === 'L' ? -1 : 1;
    const S = worldPos(up), E0 = rest.get('Forearm.' + s).p, W0 = rest.get('Hand.' + s).p;
    const a = Math.hypot(...sub(E0, rest.get('UpperArm.' + s).p)), b = Math.hypot(...sub(W0, E0));
    const to = sub(target, S);
    const d = Math.min(a + b - 0.002, Math.max(Math.abs(a - b) + 0.02, Math.hypot(...to)));
    const dir = norm(to);
    const pole = [side * 1, -0.2, -0.5];
    const n = norm(sub(pole, mul(dir, dot(pole, dir))));
    const cosA = (a * a + d * d - b * b) / (2 * a * d);
    const elbow = add(S, add(mul(dir, a * cosA), mul(n, a * Math.sqrt(Math.max(0, 1 - cosA * cosA)))));
    const turn = (bone, child, goal) => {
      const q = between(sub(worldPos(child), worldPos(bone)), goal).clone().multiply(worldQuat(bone));
      setWorld(bone, worldPos(bone), q);
    };
    turn(up, fore, sub(elbow, S));
    turn(fore, by.get('Hand.' + s), sub(add(S, mul(dir, d)), worldPos(fore)));
  };

  // primero los padres: solapas y espalda cuelgan de JacketChest y se colocan después
  const late = (n) => (/Front|Side|JacketBack/.test(n) ? 1 : 0);
  const jacketNames = bones.map((b) => b.name).filter((n) => n.startsWith('Jacket')).sort((a, b) => late(a) - late(b));
  const gloveBones = bones.filter((b) => b.name.startsWith('Glove'));
  const fingers = bones.filter((b) => /^(Thumb|Index|Middle|Ring|Pinky)(Mid|Tip)?\.(L|R)$/.test(b.name));
  const moving = [
    ...['Neck', 'Head', 'UpperArm.L', 'Forearm.L', 'UpperArm.R', 'Forearm.R'].map((n) => by.get(n)),
    ...fingers, ...jacketNames.map((n) => by.get(n)), ...gloveBones,
  ];
  const ramp = (t, a, b) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));
  const dropped = new Map(); // postura de cada prenda en el momento de soltarla
  /** Suelta un grupo de huesos: cae como una sola pieza hasta el suelo. */
  const fall = (group, key, u, anchor, turn, goal) => {
    if (!dropped.has(key)) {
      dropped.set(key, { pivot: anchor(), pose: group.map((b) => ({ b, p: worldPos(b), q: worldQuat(b).clone() })) });
    }
    const { pivot, pose } = dropped.get(key);
    const spin = blendQuat(new Quat(), turn, u);
    const at = [mix(pivot[0], goal[0], u), mix(pivot[1], goal[1], u * u), mix(pivot[2], goal[2], u)];
    for (const { b, p, q } of pose) setWorld(b, add(at, rotate(sub(p, pivot), spin)), spin.clone().multiply(q));
  };

  return bake('Made se quita la ropa de biker', 10.8, root, moving, (t) => {
    const k = sampleKeys(keys, t);
    // mira lo que hacen sus manos
    const look = ramp(t, 0.2, 0.9) * (1 - ramp(t, 1.6, 2.4)) + ramp(t, 5.8, 6.6) * (1 - ramp(t, 10.0, 10.8));
    by.get('Neck').quaternion.copy(axisQuat([1, 0, 0], 0.22 * look));
    by.get('Head').quaternion.copy(axisQuat([1, 0, 0], 0.12 * look));
    by.get('Neck').updateMatrixWorld(true, true);
    solveArm('L', k.l);
    solveArm('R', k.r);
    // la mano que jala cierra los dedos
    const grip = {
      R: Math.max(ramp(t, 3.6, 4.0) * (1 - ramp(t, 4.9, 5.2)), ramp(t, 6.3, 6.6) * (1 - ramp(t, 7.4, 7.7))),
      L: ramp(t, 8.3, 8.6) * (1 - ramp(t, 9.4, 9.7)),
    };
    for (const b of fingers) {
      const [, finger, joint, s] = b.name.match(/^(Thumb|Index|Middle|Ring|Pinky)(Mid|Tip)?\.(L|R)$/);
      const max = finger === 'Thumb' ? 0.25 : joint === 'Mid' ? 0.95 : 0.7;
      const rest0 = b.quaternion.clone();
      b.quaternion.copy(rest0).multiply(axisQuat([0, 0, 1], (s === 'L' ? 1 : -1) * max * grip[s]));
    }
    root.updateWorldMatrix(true, true);
    // movimiento rígido de la chamarra suelta: colgando del cuello en la mano derecha
    const collar = [0, 1.45, 0];
    const hand = worldPos(by.get('Hand.R'));
    const turnY = axisQuat([0, 1, 0], 0.9 * k.held);
    const shift = mix(k.d, sub(hand, collar), k.held);
    const rigid = (p) => add(add(rotate(sub(p, collar), turnY), collar), shift);

    for (const name of jacketNames) {
      const base = name.slice('Jacket'.length);
      const body = by.get(base);
      const r = rest.get(name);
      let pos = rigid(r.p);
      let quat = turnY.clone().multiply(r.q);
      const arm = base.match(/^(UpperArm|Forearm)\.(L|R)$/);
      if (arm) {
        const s = arm[2], side = s === 'L' ? -1 : 1;
        // manga libre: cae recta desde el hombro
        const pivot = rest.get('UpperArm.' + s).p;
        const droop = axisQuat([0, 0, 1], -side * 0.6);
        pos = rigid(add(pivot, rotate(sub(r.p, pivot), droop)));
        quat = turnY.clone().multiply(droop).multiply(r.q);
        const along = norm(sub(worldPos(by.get('Hand.' + s)), worldPos(by.get('UpperArm.' + s))));
        const worn = s === 'L' ? k.wl : k.wr;
        pos = mix(pos, add(worldPos(body), mul(along, k.slide)), worn);
        quat = blendQuat(quat, worldQuat(body), worn);
      } else if (/Front\.|Side|Back$/.test(base) && !body) {
        const flap = /\.L$/.test(base) ? 1 : /\.R$/.test(base) ? -1 : 0;
        const swing = /Front/.test(base) ? 0.55 : /Side/.test(base) ? 0.2 : 0;
        quat = axisQuat([0, 1, 0], -flap * swing * k.open).multiply(quat);
      } else if (/FrontLow|BackLow/.test(base)) {
        continue; // siguen a su hueso padre
      }
      setWorld(by.get(name), pos, quat);
    }
    // deja la chamarra en el suelo, a su derecha
    if (t >= 4.9) {
      fall(jacketNames.map((n) => by.get(n)), 'jacket', ramp(t, 4.9, 5.7), () => worldPos(by.get('Hand.R')),
        axisQuat([1, 0, 0], -Math.PI / 2), [0.66, 0.08, -0.12]);
    }
    // guantes: primero el izquierdo (lo jala la derecha) y luego el derecho
    for (const [s, puller, grab, release, goal] of [['L', 'R', 6.6, 7.4, [-0.34, 0.04, 0.30]], ['R', 'L', 8.6, 9.4, [0.30, 0.04, 0.36]]]) {
      if (t < grab) continue;
      const group = gloveBones.filter((b) => b.name.endsWith('.' + s));
      if (!dropped.has('glove' + s)) {
        const from = s === 'L' ? [0.09, 1.09, 0.34] : [-0.09, 1.09, 0.34];
        const pull = sub(worldPos(by.get('Hand.' + puller)), from);
        for (const b of group) {
          const body = by.get(b.name.slice('Glove'.length));
          setWorld(b, add(worldPos(body), mul(pull, ramp(t, grab, grab + 0.2))), worldQuat(body).clone());
        }
      }
      if (t >= release) {
        const flat = between(sub(worldPos(by.get('Hand.' + s)), worldPos(by.get('Forearm.' + s))), [0, 0, 1]);
        fall(group, 'glove' + s, ramp(t, release, release + 0.6), () => worldPos(by.get('GloveHand.' + s)), flat.clone(), goal);
      }
    }
  });
}


/** La moto llega rodando, se estaciona y Made la saluda (6 s). */
export function greetPose(root, bones, rig) {
  root.updateWorldMatrix(true, true);
  const by = new Map(bones.map((b) => [b.name, b]));
  const rest = new Map(bones.map((b) => [b.name, { p: worldPos(b), q: worldQuat(b).clone() }]));
  const worn = bones.filter((b) => /^(Jacket|Glove)/.test(b.name) && by.has(b.name.replace(/^(Jacket|Glove)/, '')));
  const depth = (b) => { let n = 0; for (let p = b; p; p = p.parent) n++; return n; };
  worn.sort((a, b) => depth(a) - depth(b));
  const bike = [rig.chassisPivot, rig.kickstandPivot, rig.frontWheelSpin, rig.rearWheelSpin];
  const moving = [
    ...['Neck', 'UpperArm.L', 'Forearm.L', 'Hand.L'].map((n) => by.get(n)), ...worn, ...bike,
  ];
  const ramp = (t, a, b) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));
  const lean = rig.chassisPivot.quaternion.clone();
  const chassisY = rig.chassisPivot.position.y;

  const aim = (bone, child, goal) => {
    const q = between(sub(worldPos(child), worldPos(bone)), goal).clone().multiply(worldQuat(bone));
    setWorld(bone, worldPos(bone), q);
  };

  const poseAt = (t) => {
    // 1) la moto entra frenando; las llantas giran según la distancia recorrida
    const u = Math.min(1, t / 3);
    const z = -3.2 * (1 - u) ** 3;
    const parked = ramp(t, 3.0, 3.8);
    rig.chassisPivot.position.set(0, chassisY, z);
    rig.chassisPivot.quaternion.copy(blendQuat(new Quat(), lean, parked));
    rig.kickstandPivot.quaternion.copy(axisQuat([1, 0, 0], -1.48 * (1 - parked)));
    for (const w of [rig.frontWheelSpin, rig.rearWheelSpin]) w.quaternion.copy(axisQuat([1, 0, 0], z / 0.315));

    // 2) Made voltea hacia la moto y saluda con la mano izquierda
    by.get('Neck').quaternion.copy(axisQuat([0, 1, 0], 0.45 * ramp(t, 0.6, 1.4) * (1 - ramp(t, 5.3, 6))));
    by.get('Neck').updateMatrixWorld(true, true);
    const up = ramp(t, 3.4, 4.1) * (1 - ramp(t, 5.3, 6));
    if (up > 0) {
      const arm = by.get('UpperArm.L'), fore = by.get('Forearm.L'), hand = by.get('Hand.L');
      const now = (a, b) => norm(sub(worldPos(b), worldPos(a)));
      aim(arm, fore, mix(now(arm, fore), norm([-1, 0.05, 0.25]), up));
      const wave = 0.35 * Math.sin((t - 4.1) * Math.PI * 3);
      aim(fore, hand, mix(now(fore, hand), norm([-0.15 + wave, 1, 0.2]), up));
    }
    root.updateWorldMatrix(true, true);

    // la chamarra y los guantes siguen a los huesos del cuerpo
    for (const b of worn) {
      const name = b.name.replace(/^(Jacket|Glove)/, '');
      const body = by.get(name), r0 = rest.get(name), r = rest.get(b.name);
      const inv = r0.q.clone();
      inv.invert();
      const delta = worldQuat(body).clone().multiply(inv);
      setWorld(b, add(worldPos(body), rotate(sub(r.p, r0.p), delta)), delta.clone().multiply(r.q));
    }
  };
  return { moving, poseAt };
}

export function buildGreetClip(root, bones, rig) {
  const { moving, poseAt } = greetPose(root, bones, rig);
  return bake('Made saluda a su moto', 6, root, moving, poseAt);
}
