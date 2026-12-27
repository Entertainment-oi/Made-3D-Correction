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
    bothSides: false, arrowA: 0.15, arrowB: 0.86, scaleB: 0.85,
    dotT: 11, dotS: 13, dotRing: true,
    quad: [0.24, 0.40], squad: [0.22, 0.36], quadFill: 0.26,
    line: 2.0, lineHot: 2.8, ring: 1.9, ringHot: 3.0, head: 13, box: 4.8,
    glow: 0, glowHot: 0,
    ringR: 0.96, viewR: 1.16, viewC: '#eef2f7', viewF: 0.78,
  };
}
