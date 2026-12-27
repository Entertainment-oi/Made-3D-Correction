import { GizmoBase } from './GizmoBase.js';

/**
 * GizmoMade3d — el gizmo moderno bidireccional de Made3D (flechas en ambos sentidos ±,
 * brillo suave, anillos gruesos con parte trasera tenue, arco de ángulo y lectura numérica).
 * Admite varios objetos y huesos.
 */
export class GizmoMade3d extends GizmoBase {
  static SIZE = 120;   // píxeles
  static LOOK = {
    blenderStyle: false,
    bothSides: true, arrowA: 0.22, arrowB: 0.96, scaleB: 0.85,
    dotT: 11, dotS: 14, dotRing: false,
    quad: [0.3, 0.56], squad: [0.28, 0.52], quadFill: 0.22,
    line: 2.8, lineHot: 4.0, ring: 2.8, ringHot: 4.5, head: 11, box: 6,
    glow: 6, glowHot: 16,
    ringR: 0.86, viewR: 1.09, viewC: '#d5dde7', viewF: 0.86,
  };
}
