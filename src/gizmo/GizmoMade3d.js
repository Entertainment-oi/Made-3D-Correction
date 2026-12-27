import { GizmoBase } from './GizmoBase.js';

/**
 * GizmoMade3d — gizmo de transformación estilo Blender con flechas cónicas limpias en un sentido
 * por eje (se orienta hacia la cámara para fácil acceso), cubos sólidos de escala, anillo central
 * blanco, planos translúcidos y aros finos de rotación con lectura numérica.
 */
export class GizmoMade3d extends GizmoBase {
  static SIZE = 120;   // píxeles
  static LOOK = {
    blenderStyle: true,
    bothSides: false, arrowA: 0.14, arrowB: 0.88, scaleB: 0.86,
    dotT: 12, dotS: 14, dotRing: true,
    quad: [0.24, 0.42], squad: [0.22, 0.38], quadFill: 0.28,
    line: 2.2, lineHot: 3.0, ring: 2.1, ringHot: 3.2, head: 14, box: 5.2,
    glow: 0, glowHot: 0,
    ringR: 0.92, viewR: 1.12, viewC: '#e8ecf1', viewF: 0.80,
  };
}
