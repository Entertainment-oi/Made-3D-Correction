import { GizmoBase } from './GizmoBase.js';

/**
 * GizmoMade3d — el gizmo bidireccional de Made3D con estética limpia estilo Blender:
 * flechas cónicas sombreadas en ambos sentidos (±), anillos nítidos con contorno de contraste,
 * arco de ángulo y lectura numérica. Admite varios objetos y huesos.
 */
export class GizmoMade3d extends GizmoBase {
  static SIZE = 120;   // píxeles
  static LOOK = {
    blenderStyle: true,
    bothSides: true, arrowA: 0.22, arrowB: 0.96, scaleB: 0.85,
    dotT: 12, dotS: 14, dotRing: true,
    quad: [0.3, 0.56], squad: [0.28, 0.52], quadFill: 0.24,
    line: 2.4, lineHot: 3.4, ring: 2.3, ringHot: 3.6, head: 13, box: 5.5,
    glow: 0, glowHot: 10,
    ringR: 0.86, viewR: 1.09, viewC: '#e6edf5', viewF: 0.88,
  };
}
