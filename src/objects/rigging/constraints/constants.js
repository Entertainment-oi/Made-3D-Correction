export const CONSTRAINT_TYPES = Object.freeze({
  aim: { id: 'aim', label: 'Apuntar a (Track To)', badge: 'Aim' },
  piston: { id: 'piston', label: 'Pistón hidráulico', badge: 'Pistón' },
  limitDist: { id: 'limitDist', label: 'Límite de distancia', badge: 'Límite' },
  hinge: { id: 'hinge', label: 'Bisagra (R · 1 eje)', badge: 'R' },
  ball: { id: 'ball', label: 'Rótula (R2 · Libre)', badge: 'R2' },
  waypoint: { id: 'waypoint', label: 'Punto / Articulación intermedia', badge: 'RINT' },
  crank: { id: 'crank', label: 'Motor (biela-manivela)', badge: 'Motor' },
});

export const CONSTRAINT_AXES = Object.freeze([
  { id: '+y', label: '+Y', vec: [0, 1, 0] },
  { id: '-y', label: '-Y', vec: [0, -1, 0] },
  { id: '+z', label: '+Z', vec: [0, 0, 1] },
  { id: '-z', label: '-Z', vec: [0, 0, -1] },
  { id: '+x', label: '+X', vec: [1, 0, 0] },
  { id: '-x', label: '-X', vec: [-1, 0, 0] },
]);

export const ALIGN_STRAIGHT_DOT = Math.cos((1.8 * Math.PI) / 180); // ~1.8° -> línea recta/alineada (permite meter el pistón)
export const ALIGN_MAGNET_DOT = Math.cos((2.8 * Math.PI) / 180); // ~2.8° -> mini imán corto y preciso
export const JOINT_STRAIGHT_SNAP_DOT = Math.cos((1.2 * Math.PI) / 180); // ~1.2° -> imán fino por articulación (no aplana curvas suaves)
export const QUAT_MAGNET_DOT = Math.cos((1.5 * Math.PI) / 180); // ~3° de rotación total -> imán corto a rotación recta

export function normalizeWaypointRole(role) {
  if (role === 'RINT2' || role === 'INT2') return 'RINT2';
  if (role === 'RINT' || role === 'INT') return 'RINT';
  return 'P';
}
