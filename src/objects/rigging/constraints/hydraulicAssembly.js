import { Vec3 } from '../../../math/Vec3.js';
import { Quat } from '../../../math/Quat.js';
import { CONSTRAINT_AXES, normalizeWaypointRole } from './constants.js';
import { nextConstraintSeq, clamp, toVec3Array, toQuatArray, normalizeArr3, getWorldPos, ensureRestSlideDirs } from './mathAndState.js';
import { getNodeConstraints, addNodeConstraint } from './records.js';
import { estimateMeshLengthAlongAxis, computeStageFitRange } from './hydraulicMath.js';

let _evalScene = () => 0;
export function registerSceneEvaluator(fn) {
  if (typeof fn === "function") _evalScene = fn;
}

export function collectHydraulicAssemblies(scene) {
  const byRig = new Map();
  if (!scene || typeof scene.traverse !== 'function') return [];

  scene.traverse((node) => {
    const list = getNodeConstraints(node);
    for (const c of list) {
      if (!c || !c.rigId || c.isPreview) continue;
      let rig = byRig.get(c.rigId);
      if (!rig) {
        rig = {
          rigId: c.rigId,
          name: c.rigName || 'Hidráulico',
          anchorA: null,
          intermediates: [],
          waypoints: [],
          anchorB: null,
          joints: [],
          useMinDist: false,
          minDist: 0.4,
          useMaxDist: false,
          maxDist: 3.5,
          enforceStroke: true,
          axis: '+y',
          participants: new Set(),
          records: [],
        };
        byRig.set(c.rigId, rig);
      }

      rig.records.push({ node, constraint: c });
      rig.participants.add(node);
      if (c.target) rig.participants.add(c.target);
      if (c.anchorB) rig.participants.add(c.anchorB);

      if (c.type === 'piston') {
        if (!rig.anchorA && c.rigRole !== 'segment_intermediate' && c.target) rig.anchorA = c.target;
        if (!rig.anchorB && c.rigRole !== 'segment_intermediate' && c.anchorB) rig.anchorB = c.anchorB;
        if (c.useMinDist) {
          rig.useMinDist = true;
          rig.minDist = c.minDist;
        }
        if (c.useMaxDist) {
          rig.useMaxDist = true;
          rig.maxDist = c.maxDist;
        }
        if (c.enforceStroke) rig.enforceStroke = true;
        if (c.axis) rig.axis = c.axis;
        rig.intermediates.push({
          node,
          stageIndex: Number.isInteger(c.stageIndex) ? c.stageIndex : rig.intermediates.length,
          slide: c.slide,
          flip: Boolean(c.flip),
          target: c.target || null,
          anchorB: c.anchorB || null,
        });
      } else if (c.type === 'waypoint') {
        const wpRole = normalizeWaypointRole(c.rigRole);
        rig.waypoints.push({
          id: c.id,
          role: wpRole,
          node,
          stageIndex: Number.isInteger(c.stageIndex) ? c.stageIndex : rig.waypoints.length,
          target: c.target || null,
          anchorB: c.anchorB || null,
          axisDir: normalizeArr3(c.axisDir, [0, 0, 1]),
          localOffset: toVec3Array(c.localOffset, [0, 0, 0]),
          markerRadius: c.markerRadius || 0.2,
          lockAxes: c.lockAxes !== false,
          restQuat: toQuatArray(c.restQuat),
          useMinDist: Boolean(c.useMinDist),
          minDist: c.minDist,
          useMaxDist: Boolean(c.useMaxDist),
          maxDist: c.maxDist,
          minNextDist: c.minNextDist,
          maxNextDist: c.maxNextDist,
          telescoping: Boolean(c.telescoping),
          moveMode: c.moveMode === 'stretch' ? 'stretch' : 'freeze',
          linkedTargets: Array.isArray(c.linkedTargets) ? c.linkedTargets.filter(Boolean) : [],
        });
        if (c.axis) rig.axis = c.axis;
      } else if (c.type === 'limitDist') {
        if (!rig.anchorA && c.target) rig.anchorA = c.target;
        if (!rig.anchorB) rig.anchorB = node;
        if (c.useMinDist) {
          rig.useMinDist = true;
          rig.minDist = c.minDist;
        }
        if (c.useMaxDist) {
          rig.useMaxDist = true;
          rig.maxDist = c.maxDist;
        }
        rig.enforceStroke = c.enforceStroke !== false;
      } else if (c.type === 'hinge' || c.type === 'ball') {
        rig.joints.push({
          id: c.id,
          type: c.type === 'hinge' ? 'R' : 'R2',
          node,
          localOffset: toVec3Array(c.localOffset, [0, 0, 0]),
          axisDir: normalizeArr3(c.axisDir, [0, 0, 1]),
          snapMode: c.snapMode || 'center',
          markerRadius: c.markerRadius || 0.22,
          lockAxes: c.lockAxes !== false,
          restQuat: toQuatArray(c.restQuat),
        });
      }
    }
  });

  const out = [];
  for (const rig of byRig.values()) {
    rig.intermediates.sort((a, b) => a.stageIndex - b.stageIndex);
    rig.waypoints.sort((a, b) => a.stageIndex - b.stageIndex);
    // Derivar A y B desde los extremos de la cadena de waypoints si no se fijaron por pistón/limitDist
    if (rig.waypoints.length > 0) {
      if (!rig.anchorA && rig.waypoints[0].target) rig.anchorA = rig.waypoints[0].target;
      if (!rig.anchorB && rig.waypoints[rig.waypoints.length - 1].anchorB) {
        rig.anchorB = rig.waypoints[rig.waypoints.length - 1].anchorB;
      }
    }
    out.push(rig);
  }
  return out;
}

export function removeHydraulicAssembly(scene, rigId) {
  if (!scene || !rigId || typeof scene.traverse !== 'function') return 0;
  let removed = 0;
  scene.traverse((node) => {
    const list = getNodeConstraints(node);
    if (!list.length) return;
    const next = list.filter((c) => !c || c.rigId !== rigId);
    if (next.length !== list.length) {
      removed += list.length - next.length;
      if (next.length === 0) delete node.userData.constraints;
      else node.userData.constraints = next;
    }
  });
  return removed;
}

export function applyHydraulicAssembly(
  draft,
  scene,
  { isPreview = false, preservePositions = false, arrangeStages = false } = {}
) {
  if (!draft || !scene) return null;
  const rigId = draft.rigId || `hyd_${Date.now().toString(36)}_${nextConstraintSeq()}`;
  const rigName = (draft.name || 'Hidráulico').trim() || 'Hidráulico';
  removeHydraulicAssembly(scene, rigId);

  const anchorA = draft.anchorA || null;
  const anchorB = draft.anchorB || null;
  const stages = (Array.isArray(draft.intermediates) ? draft.intermediates : []).filter(
    (n) => n && n !== anchorA && n !== anchorB
  );
  const useMinDist = Boolean(draft.useMinDist);
  const useMaxDist = Boolean(draft.useMaxDist);
  let minDist = Number.isFinite(Number(draft.minDist)) ? Math.max(0, Number(draft.minDist)) : 0.4;
  let maxDist = Number.isFinite(Number(draft.maxDist)) ? Math.max(minDist + 0.05, Number(draft.maxDist)) : 3.5;
  const enforceStroke = draft.enforceStroke !== false;
  const axis = CONSTRAINT_AXES.some((a) => a.id === draft.axis) ? draft.axis : '+y';

  // Cuando preservamos posiciones reales (creación desde el asistente), asegurar que la distancia
  // actual quede dentro de [minDist, maxDist] para que A y B NO se muevan de donde los pusiste.
  let segLen = 0;
  let segDir = null;
  let pA = null;
  if (anchorA && anchorB && anchorA !== anchorB) {
    pA = getWorldPos(anchorA, new Vec3());
    const pB = getWorldPos(anchorB, new Vec3());
    const diff = new Vec3().subVectors(pB, pA);
    segLen = diff.length();
    if (segLen > 1e-5) segDir = diff.multiplyScalar(1 / segLen);
    if (preservePositions && segLen > 1e-4) {
      if (useMinDist && minDist > segLen) minDist = Math.max(0.05, Number((segLen * 0.98).toFixed(3)));
      if (useMaxDist && maxDist < segLen) maxDist = Number((segLen * 1.02).toFixed(3));
    }
  }

  // Guardar rotación base actual de los anclajes (fresca al crear en sitio)
  for (const anc of [anchorA, anchorB]) {
    if (anc?.quaternion) {
      anc.userData = anc.userData || {};
      if (preservePositions || !anc.userData._hydAnchorRest) {
        anc.userData._hydAnchorRest = [
          anc.quaternion.x, anc.quaternion.y, anc.quaternion.z, anc.quaternion.w,
        ];
      }
    }
  }

  const rawWaypoints = Array.isArray(draft.waypoints)
    ? draft.waypoints.filter((w) => w?.node && w.node !== anchorA && w.node !== anchorB)
    : [];

  if (anchorA && anchorB && anchorA !== anchorB && rawWaypoints.length > 0) {
    // Ordenar waypoints según su posición real en chainOrder para que segAnchors coincida siempre con el usuario
    const rawWpSet = new Set(rawWaypoints.map((w) => w.node));
    const wpByNode = new Map(rawWaypoints.map((w) => [w.node, w]));
    const chainSeq = Array.isArray(draft.chainOrder) && draft.chainOrder.length > 0
      ? draft.chainOrder.filter((entry) => entry && entry.node)
      : [
          { kind: 'A', node: anchorA },
          ...stages.filter((n) => !rawWpSet.has(n)).map((n) => ({ kind: 'M', node: n })),
          ...rawWaypoints.map((w) => ({ kind: normalizeWaypointRole(w.role), node: w.node, wp: w })),
          { kind: 'B', node: anchorB },
        ];

    const orderedWaypoints = [];
    for (const entry of chainSeq) {
      if (wpByNode.has(entry.node) && !orderedWaypoints.includes(wpByNode.get(entry.node))) {
        orderedWaypoints.push(wpByNode.get(entry.node));
      }
    }
    for (const w of rawWaypoints) {
      if (!orderedWaypoints.includes(w)) orderedWaypoints.push(w);
    }

    const wpNodes = orderedWaypoints.map((w) => w.node);
    const wpSet = new Set(wpNodes);
    const linkedToAnyWp = new Set();
    for (const w of orderedWaypoints) {
      if (Array.isArray(w.linkedTargets)) {
        for (const t of w.linkedTargets) {
          if (t && t !== anchorA && t !== anchorB && !wpSet.has(t)) linkedToAnyWp.add(t);
        }
      }
    }

    const segAnchors = [anchorA, ...wpNodes, anchorB];
    const segStageLists = Array.from({ length: segAnchors.length - 1 }, () => []);
    let curSeg = 0;
    let globalOrderIdx = 0;
    const wpOrderMap = new Map();
    const stageOrderMap = new Map();

    for (const entry of chainSeq) {
      if (entry.node === anchorA || entry.node === anchorB) continue;
      if (wpSet.has(entry.node)) {
        wpOrderMap.set(entry.node, globalOrderIdx++);
        const nextWpPos = wpNodes.indexOf(entry.node);
        if (nextWpPos >= 0) curSeg = Math.min(segStageLists.length - 1, nextWpPos + 1);
      } else {
        stageOrderMap.set(entry.node, globalOrderIdx++);
        // Si un intermedio está vinculado explícitamente a un P/RINT/RINT2, NO le ponemos pistón que pelee con el punto!
        if (!linkedToAnyWp.has(entry.node)) {
          segStageLists[curSeg].push(entry.node);
        }
      }
    }

    // Calcular longitudes reales de cada segmento
    const segLengths = [];
    let totalChainLen = 0;
    for (let s = 0; s < segAnchors.length - 1; s++) {
      const p0 = getWorldPos(segAnchors[s], new Vec3());
      const p1 = getWorldPos(segAnchors[s + 1], new Vec3());
      const len = Math.max(0.08, p0.distanceTo(p1));
      segLengths.push(len);
      totalChainLen += len;
    }

    // Crear restricciones waypoint para cada P / RINT / RINT2
    orderedWaypoints.forEach((wp, wIdx) => {
      const prevN = segAnchors[wIdx];
      const nextN = segAnchors[wIdx + 2];
      const segL = segLengths[wIdx];
      const sStagesForMin = segStageLists[wIdx] || [];
      const ratio = totalChainLen > 1e-4 ? segL / totalChainLen : 1 / segLengths.length;
      const wpRole = normalizeWaypointRole(wp.role);
      const isTelescoping = Boolean(wp.telescoping);
      const isSeparatorP = wpRole === 'P' && !isTelescoping;
      const autoStageMin = !isSeparatorP && sStagesForMin.length > 0
        ? Math.max(0.08, Math.min(segL * 0.94, Math.max(...sStagesForMin.map((n) => estimateMeshLengthAlongAxis(n))) * 0.9))
        : 0.08;
      let segMin = wp.useMinDist && Number.isFinite(Number(wp.minDist))
        ? Math.max(0.05, Number(wp.minDist))
        : (useMinDist ? Math.max(0.05, Math.min(segL * 0.96, minDist * ratio)) : autoStageMin);
      let segMax = wp.useMaxDist && Number.isFinite(Number(wp.maxDist))
        ? Math.max(segL, Number(wp.maxDist))
        : (useMaxDist ? Math.max(segL, maxDist * ratio) : Math.max(segL, segMin + 0.1));
      if (!isTelescoping && (!preservePositions || arrangeStages) && sStagesForMin.length >= 2) {
        const fit = computeStageFitRange(
          sStagesForMin,
          sStagesForMin.map((_, i) => i / (sStagesForMin.length - 1)),
          sStagesForMin.map((_, i) => i === sStagesForMin.length - 1),
          axis
        );
        if (fit && fit.max > fit.min + 0.08) {
          segMin = clamp(segMin, fit.min, fit.max - 0.05);
          segMax = clamp(segMax, segMin + 0.05, fit.max);
        }
      }

      const restQuat = toQuatArray(wp.restQuat) || toQuatArray(wp.node.quaternion);
      const linked = Array.isArray(wp.linkedTargets)
        ? wp.linkedTargets.filter((n) => n && n !== wp.node)
        : [];
      addNodeConstraint(wp.node, 'waypoint', {
        id: wp.id || undefined,
        name: `${rigName} · ${wpRole} ${wIdx + 1}`,
        target: prevN,
        anchorB: nextN,
        axis,
        upAxis: '+z',
        useMinDist: useMinDist || Boolean(wp.useMinDist) || (!isSeparatorP && sStagesForMin.length > 0),
        minDist: Number(segMin.toFixed(3)),
        useMaxDist: useMaxDist || Boolean(wp.useMaxDist),
        maxDist: Number(segMax.toFixed(3)),
        minNextDist: Number.isFinite(Number(wp.minNextDist)) && Number(wp.minNextDist) > 0
          ? Number(wp.minNextDist)
          : undefined,
        maxNextDist: Number.isFinite(Number(wp.maxNextDist)) && Number(wp.maxNextDist) > 0
          ? Number(wp.maxNextDist)
          : undefined,
        telescoping: isTelescoping,
        enforceStroke,
        rigId,
        rigName,
        rigRole: wpRole,
        stageIndex: wpOrderMap.has(wp.node) ? wpOrderMap.get(wp.node) : wIdx,
        lockAxes: wpRole === 'RINT',
        localOffset: toVec3Array(wp.localOffset, [0, 0, 0]),
        axisDir: normalizeArr3(wp.axisDir, [0, 0, 1]),
        markerRadius: wp.markerRadius || 0.2,
        moveMode: wp.moveMode === 'stretch' ? 'stretch' : 'freeze',
        linkedTargets: linked,
        restQuat,
        isPreview,
      });
    });

    // Para cada Punto separador P (no telescópico), detectar el menor orden de sus objetos vinculados
    // para dejar fijos los intermedios de abajo y mover junto con P los que estén encima.
    const sepMinLinkedOrder = new Map();
    orderedWaypoints.forEach((wp) => {
      if (normalizeWaypointRole(wp.role) !== 'P' || wp.telescoping) return;
      let minOrd = Infinity;
      if (Array.isArray(wp.linkedTargets)) {
        for (const t of wp.linkedTargets) {
          const ord = stageOrderMap.get(t);
          if (Number.isFinite(ord) && ord < minOrd) minOrd = ord;
        }
      }
      sepMinLinkedOrder.set(wp.node, minOrd);
    });

    // Asignar cada etapa intermedia M no vinculada a un punto al segmento correspondiente
    for (let s = 0; s < segStageLists.length; s++) {
      const sStages = segStageLists[s];
      if (!sStages.length) continue;
      const segA = segAnchors[s];
      const segB = segAnchors[s + 1];
      const spA = getWorldPos(segA, new Vec3());
      const spB = getWorldPos(segB, new Vec3());
      const sDiff = new Vec3().subVectors(spB, spA);
      const sLen = sDiff.length();
      const sDir = sLen > 1e-5 ? sDiff.clone().multiplyScalar(1 / sLen) : null;
      const isBelowSeparatorP = sepMinLinkedOrder.has(segB);
      const minLinkedOrd = isBelowSeparatorP ? sepMinLinkedOrder.get(segB) : Infinity;

      sStages.forEach((stageNode, idx) => {
        let slide = 0.5;
        let flip = false;
        if (preservePositions && !arrangeStages && sDir && sLen > 1e-4) {
          const pM = getWorldPos(stageNode, new Vec3());
          slide = clamp(new Vec3().subVectors(pM, spA).dot(sDir) / sLen, 0, 1);
        } else if (sStages.length === 1) {
          slide = 0.5;
        } else if (sStages.length === 2) {
          slide = idx === 0 ? 0.0 : 1.0;
          flip = idx === 1;
        } else {
          slide = idx / (sStages.length - 1);
          flip = idx === sStages.length - 1;
        }

        const stageOrd = stageOrderMap.get(stageNode);
        const rideWithSeparator = isBelowSeparatorP && Number.isFinite(minLinkedOrd) && Number.isFinite(stageOrd) && stageOrd > minLinkedOrd;
        const stayPutBelowSeparator = isBelowSeparatorP;
        const useClamp = !isBelowSeparatorP && Boolean(draft.telescoping || orderedWaypoints.some((w) => w.telescoping));
        const rec = addNodeConstraint(stageNode, 'piston', {
          name: `${rigName} · Etapa ${s + 1}.${idx + 1}`,
          target: segA,
          anchorB: segB,
          axis,
          upAxis: '+z',
          slide,
          flip,
          followPosition: !rideWithSeparator,
          rideWithSeparator,
          stayPutBelowSeparator,
          restSegDist: isBelowSeparatorP && !rideWithSeparator && sLen > 0.04 ? Number(sLen.toFixed(4)) : null,
          useMinDist: false,
          minDist: 0.08,
          useMaxDist: false,
          maxDist: 9999,
          clampToSegment: useClamp,
          clampToTip: useClamp && s > 0,
          enforceStroke: false,
          rigId,
          rigName,
          rigRole: 'segment_intermediate',
          stageIndex: stageOrderMap.has(stageNode) ? stageOrderMap.get(stageNode) : s * 10 + idx,
          isPreview,
        });
        if (rec) ensureRestSlideDirs(rec, segA, segB);
      });
    }
  } else if (anchorA && anchorB && anchorA !== anchorB) {
    const n = stages.length;
    if ((!preservePositions || arrangeStages) && n >= 2) {
      const fit = computeStageFitRange(
        stages,
        stages.map((_, i) => i / (n - 1)),
        stages.map((_, i) => i === n - 1),
        axis
      );
      if (fit && fit.max > fit.min + 0.1) {
        if (useMinDist) minDist = clamp(minDist, fit.min, fit.max - 0.1);
        if (useMaxDist) maxDist = clamp(maxDist, minDist + 0.1, fit.max);
      }
    }
    // Asistente sin reacomodo: las piezas se quedan donde las pusiste; solo se baja el máximo para que no se separen
    if (preservePositions && !arrangeStages && useMaxDist && n >= 2 && pA && segDir && segLen > 1e-4) {
      const slides = stages.map((node) =>
        clamp(getWorldPos(node, new Vec3()).sub(pA).dot(segDir) / segLen, 0, 1)
      );
      const fit = computeStageFitRange(stages, slides, stages.map(() => false), axis, { gapsOnly: true });
      if (fit && fit.max >= segLen) maxDist = Math.max(minDist + 0.05, Math.min(maxDist, fit.max));
    }
    stages.forEach((stageNode, idx) => {
      let slide = 0.5;
      let flip = false;
      if (preservePositions && !arrangeStages && pA && segDir && segLen > 1e-4) {
        const pM = getWorldPos(stageNode, new Vec3());
        const proj = new Vec3().subVectors(pM, pA).dot(segDir) / segLen;
        slide = clamp(proj, 0, 1);
        flip = false;
      } else if (n === 1) {
        slide = 0.5;
        flip = false;
      } else if (n === 2) {
        slide = idx === 0 ? 0.0 : 1.0;
        flip = idx === 1;
      } else {
        slide = idx / (n - 1);
        flip = idx === n - 1;
      }

      const rec = addNodeConstraint(stageNode, 'piston', {
        name: `${rigName} · Etapa ${idx + 1}`,
        target: anchorA,
        anchorB,
        axis,
        upAxis: '+z',
        slide,
        flip,
        followPosition: preservePositions ? true : true,
        useMinDist,
        minDist,
        useMaxDist,
        maxDist,
        enforceStroke: idx === 0 ? enforceStroke : false,
        rigId,
        rigName,
        rigRole: 'intermediate',
        stageIndex: idx,
        isPreview,
      });
      if (rec) ensureRestSlideDirs(rec, anchorA, anchorB);
    });

    // Siempre crear el registro limitDist cuando no hay etapas intermedias,
    // para que un hidráulico solo con A y B (sin tubos y sin R/R2) funcione y quede guardado.
    if (n === 0) {
      const rec = addNodeConstraint(anchorB, 'limitDist', {
        name: `${rigName} · Tope`,
        target: anchorA,
        useMinDist,
        minDist,
        useMaxDist,
        maxDist,
        enforceStroke,
        rigId,
        rigName,
        rigRole: 'anchorB',
        isPreview,
      });
      if (rec) ensureRestSlideDirs(rec, anchorA, anchorB);
    }
  }

  // Deduplicar joints por nodo (si el usuario agregó R y luego R2 al mismo objeto, se queda solo el último)
  const rawJoints = Array.isArray(draft.joints) ? draft.joints : [];
  const jointByNode = new Map();
  for (const j of rawJoints) {
    if (!j?.node) continue;
    jointByNode.set(j.node, j);
  }
  let jIdx = 0;
  for (const j of jointByNode.values()) {
    const isHinge = j.type === 'R' || j.type === 'hinge';
    const restQuat = toQuatArray(j.restQuat) || toQuatArray(j.node.quaternion);
    addNodeConstraint(j.node, isHinge ? 'hinge' : 'ball', {
      name: `${rigName} · ${isHinge ? 'Bisagra R' : 'Rótula R2'} ${++jIdx}`,
      rigId,
      rigName,
      rigRole: 'joint',
      localOffset: toVec3Array(j.localOffset, [0, 0, 0]),
      axisDir: normalizeArr3(j.axisDir, [0, 0, 1]),
      snapMode: j.snapMode || 'center',
      markerRadius: j.markerRadius || 0.22,
      lockAxes: j.lockAxes !== false,
      restQuat,
      isPreview,
    });
  }

  _evalScene(scene);
  return rigId;
}

/**
 * Re-sincroniza los mapas internos de seguimiento (deltas de waypoints, direcciones positivas
 * y últimas poses válidas de pistones) con la pose ACTUAL de la escena.
 * Se llama tras Deshacer/Rehacer para que las restricciones nunca peleen contra la pose restaurada.
 */
