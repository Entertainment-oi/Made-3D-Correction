import { GizmoBase } from './GizmoBase.js';

/**
 * GizmoClassic — el gizmo clásico estilo Blender (una flecha cónica por eje, planos con borde,
 * anillos frontales con halo y anillo exterior de pantalla), dibujado en canvas 2D con soporte para
 * varios objetos, huesos, undo/redo y snap.
 * `size` es fracción de la altura de pantalla (0.15 por defecto); si pasas un valor > 1 se toma como píxeles.
 */
export class GizmoClassic extends GizmoBase {
  static SIZE = 0.15;
  static LOOK = {
    blenderStyle: true,
    bothSides: false, arrowA: 0.16, arrowB: 0.86, scaleB: 0.84,
    dotT: 13, dotS: 14, dotRing: true,
    quad: [0.28, 0.48], squad: [0.24, 0.42], quadFill: 0.24,
    line: 2.2, lineHot: 3.1, ring: 2.0, ringHot: 3.2, head: 13, box: 5.5,
    glow: 0, glowHot: 8,
    ringR: 0.98, viewR: 1.16, viewC: '#eef2f7', viewF: 0.72,
  };
}
