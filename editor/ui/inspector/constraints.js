import {
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  StandardMaterial,
  Mesh,
  Object3D,
} from '../../../made3d.module.js';
import {
  CONSTRAINT_TYPES,
  CONSTRAINT_AXES,
  getNodeConstraints,
  addNodeConstraint,
  removeNodeConstraint,
  computeMagnetSnapPoints,
  collectHydraulicAssemblies,
  removeHydraulicAssembly,
  applyHydraulicAssembly,
  evaluateSceneConstraints,
} from '../../../src/modules/rigging.js';
import { setStatus } from '../../dom.js';
import {
  viewport,
  sceneStore,
  userNodeSet,
  markUserNode,
  isInScene,
} from '../../store.js';
import { renderObjectList } from '../outliner.js';
import { selectObject, markViewportDirty } from '../../viewport.js';
import { syncAllRanges, syncRangeVisual } from '../rangeControls.js';
import { openHydraulicWizard } from './hydraulicWizard.js';
import { history } from '../../history.js';

let _bound = false;
let _pistonPresetSeq = 1;
let _cranePresetSeq = 1;
let _constraintsMode = 'blender';

function shiftGeometryY(geo, dy) {
  const pos = geo?.attributes?.position;
  if (!pos?.array) return geo;
  const arr = pos.array;
  for (let i = 1; i < arr.length; i += 3) {
    arr[i] += dy;
  }
  pos.needsUpdate = true;
  if (typeof geo.computeBoundingBox === 'function') geo.computeBoundingBox();
  if (typeof geo.computeBoundingSphere === 'function') geo.computeBoundingSphere();
  return geo;
}

function isValidTargetCandidate(node) {
  if (!node) return false;
  if (typeof node.isHelper === 'function' && node.isHelper()) return false;
  if (
    node.isGizmo ||
    node.isSelectionOutline ||
    node.isSkeletonHelper ||
    node.isCameraHelper ||
    node.isLightOverlay ||
    node.isCameraOverlay ||
    node.isParticleMesh
  ) {
    return false;
  }
  if (node === sceneStore.grid || node === sceneStore.floor) return false;
  return true;
}

function collectCandidateTargets(excludeNode) {
  const out = [];
  if (!viewport.scene) return out;
  const walk = (node, depth) => {
    if (!isValidTargetCandidate(node)) return;
    if (node !== excludeNode) {
      out.push({ node, depth });
    }
    if (Array.isArray(node.children)) {
      for (const ch of node.children) walk(ch, depth + 1);
    }
  };
  for (const ch of viewport.scene.children) {
    if (!isValidTargetCandidate(ch)) continue;
    if (sceneStore.userObjects.includes(ch) || userNodeSet.has(ch)) {
      walk(ch, 0);
    }
  }
  return out;
}

function buildTargetSelect(candidates, currentTarget, placeholder = 'Sin objetivo') {
  const sel = document.createElement('select');
  sel.className = 'input-select constraint-select';
  const noneOpt = document.createElement('option');
  noneOpt.value = '';
  noneOpt.textContent = placeholder;
  sel.appendChild(noneOpt);

  const byId = new Map();
  for (const { node, depth } of candidates) {
    const idStr = String(node.id);
    byId.set(idStr, node);
    const opt = document.createElement('option');
    opt.value = idStr;
    const indent = depth > 0 ? `${'  '.repeat(Math.min(depth, 4))}↳ ` : '';
    const tag = node.isBone
      ? '[Hueso] '
      : node.isFolder
      ? '[Carpeta] '
      : '';
    opt.textContent = `${indent}${tag}${node.name || `Objeto #${node.id}`}`;
    if (currentTarget === node) opt.selected = true;
    sel.appendChild(opt);
  }
  return { sel, byId };
}

function runConstraintsNow() {
  if (viewport.scene) {
    evaluateSceneConstraints(viewport.scene, {
      selected: sceneStore.selected,
      selectedList: sceneStore.selectedList,
    });
    history._hooks.onProjectDirty?.();
    markViewportDirty(4);
  }
}

export function switchConstraintsMode(mode = 'blender') {
  _constraintsMode = mode === 'quick' ? 'quick' : 'blender';
  const btnBlender = document.getElementById('btn-constraints-mode-blender');
  const btnQuick = document.getElementById('btn-constraints-mode-quick');
  const paneBlender = document.getElementById('constraints-pane-blender');
  const paneQuick = document.getElementById('constraints-pane-quick');

  if (btnBlender) {
    const active = _constraintsMode === 'blender';
    btnBlender.classList.toggle('is-active', active);
    btnBlender.setAttribute('aria-selected', active ? 'true' : 'false');
  }
  if (btnQuick) {
    const active = _constraintsMode === 'quick';
    btnQuick.classList.toggle('is-active', active);
    btnQuick.setAttribute('aria-selected', active ? 'true' : 'false');
  }
  if (paneBlender) paneBlender.hidden = _constraintsMode !== 'blender';
  if (paneQuick) paneQuick.hidden = _constraintsMode !== 'quick';
  syncConstraintsInspectorUI(sceneStore.selected);
}

export function createHydraulicPistonPreset() {
  if (!viewport.scene) return null;
  const idx = _pistonPresetSeq++;
  const group = new Object3D();
  group.name = idx > 1 ? `Pistón Hidráulico ${idx}` : 'Pistón Hidráulico';
  group.isFolder = true;
  group.selectChildrenAsGroup = false;
  group.userData = { isFolder: true, folderPreset: 'piston' };

  const makeMat = (color, metalness = 0.65, roughness = 0.35) =>
    new StandardMaterial({ color, metalness, roughness });

  const anchorGeo = new SphereGeometry(0.11, 14, 10);
  const anchorA = new Mesh(anchorGeo, makeMat(0xf97316, 0.25, 0.45));
  anchorA.name = 'Anclaje A (Base)';
  anchorA.position.set(0, 0.25, 0);
  anchorA.castShadow = true;
  anchorA.receiveShadow = true;

  const anchorB = new Mesh(anchorGeo, makeMat(0x38bdf8, 0.25, 0.45));
  anchorB.name = 'Anclaje B (Punta)';
  anchorB.position.set(0, 2.35, 0);
  anchorB.castShadow = true;
  anchorB.receiveShadow = true;

  const barrel = new Mesh(shiftGeometryY(new CylinderGeometry(0.13, 0.13, 0.92, 20), 0.46), makeMat(0x64748b, 0.72, 0.34));
  barrel.name = 'Cilindro';
  barrel.castShadow = true;
  barrel.receiveShadow = true;

  const sleeve = new Mesh(new CylinderGeometry(0.095, 0.095, 0.86, 18), makeMat(0x94a3b8, 0.78, 0.26));
  sleeve.name = 'Tubo intermedio';
  sleeve.castShadow = true;
  sleeve.receiveShadow = true;

  const rod = new Mesh(shiftGeometryY(new CylinderGeometry(0.062, 0.062, 0.92, 18), 0.46), makeMat(0xe2e8f0, 0.92, 0.16));
  rod.name = 'Vástago';
  rod.castShadow = true;
  rod.receiveShadow = true;

  group.add(anchorA);
  group.add(anchorB);
  group.add(barrel);
  group.add(sleeve);
  group.add(rod);

  [group, anchorA, anchorB, barrel, sleeve, rod].forEach((n) => markUserNode(n));

  viewport.scene.add(group);
  sceneStore.userObjects.push(group);

  const rigId = `hyd_preset_${Date.now().toString(36)}_${idx}`;
  applyHydraulicAssembly(
    {
      rigId,
      name: group.name,
      anchorA,
      intermediates: [barrel, sleeve, rod],
      anchorB,
      joints: [
        { id: `${rigId}_r1`, type: 'R', node: anchorA, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.19 },
        { id: `${rigId}_r2`, type: 'R2', node: anchorB, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.19 },
      ],
      useMinDist: true,
      minDist: 0.92,
      useMaxDist: true,
      maxDist: 2.35,
      enforceStroke: true,
      axis: '+y',
    },
    viewport.scene,
    { isPreview: false }
  );

  runConstraintsNow();
  renderObjectList();
  selectObject(anchorB);
  setStatus('Pistón hidráulico creado con topes automáticos y puntos verdes R / R2.');
  return group;
}

export function createCranePistonDemoPreset() {
  if (!viewport.scene) return null;
  const idx = _cranePresetSeq++;
  const group = new Object3D();
  group.name = idx > 1 ? `Brazo Grúa ${idx}` : 'Brazo Grúa';
  group.isFolder = true;
  group.selectChildrenAsGroup = false;
  group.userData = { isFolder: true, folderPreset: 'crane' };

  const makeMat = (color, metalness = 0.58, roughness = 0.36) =>
    new StandardMaterial({ color, metalness, roughness });

  const shiftGeoX = (geo, dx) => {
    const pos = geo?.attributes?.position;
    if (!pos?.array) return geo;
    for (let i = 0; i < pos.array.length; i += 3) pos.array[i] += dx;
    pos.needsUpdate = true;
    geo.computeBoundingBox?.();
    geo.computeBoundingSphere?.();
    return geo;
  };

  // Base fija
  const base = new Mesh(new BoxGeometry(1.15, 0.36, 0.85), makeMat(0x334155, 0.5, 0.5));
  base.name = 'Base Grúa';
  base.position.set(0, 0.18, 0);
  base.castShadow = true;
  base.receiveShadow = true;

  // La viga amarilla ES el pivote (sin Object3D invisible)
  const armPivot = new Mesh(shiftGeoX(new BoxGeometry(2.3, 0.22, 0.26), 1.15), makeMat(0xf59e0b, 0.35, 0.42));
  armPivot.name = 'Viga Brazo (Rota aquí en R)';
  armPivot.position.set(-0.32, 0.48, 0);
  armPivot.rotation.z = 0.58;
  armPivot.castShadow = true;
  armPivot.receiveShadow = true;

  const anchorA = new Mesh(new SphereGeometry(0.088, 12, 10), makeMat(0xf97316, 0.25, 0.45));
  anchorA.name = 'Anclaje A (Base Grúa)';
  anchorA.position.set(0.48, 0.02, 0);
  base.add(anchorA);

  const anchorB = new Mesh(new SphereGeometry(0.088, 12, 10), makeMat(0x38bdf8, 0.25, 0.45));
  anchorB.name = 'Anclaje B (Brazo Grúa)';
  anchorB.position.set(1.38, -0.05, 0);
  armPivot.add(anchorB);

  const barrel = new Mesh(shiftGeometryY(new CylinderGeometry(0.095, 0.095, 0.74, 18), 0.37), makeMat(0x64748b, 0.72, 0.32));
  barrel.name = 'Cilindro Grúa';
  barrel.castShadow = true;
  const rod = new Mesh(shiftGeometryY(new CylinderGeometry(0.054, 0.054, 0.74, 16), 0.37), makeMat(0xe2e8f0, 0.92, 0.16));
  rod.name = 'Vástago Grúa';
  rod.castShadow = true;

  group.add(base);
  group.add(armPivot);
  group.add(barrel);
  group.add(rod);

  [group, base, armPivot, anchorA, anchorB, barrel, rod].forEach((n) => markUserNode(n));

  viewport.scene.add(group);
  sceneStore.userObjects.push(group);

  const rigId = `hyd_crane_${Date.now().toString(36)}_${idx}`;
  applyHydraulicAssembly(
    {
      rigId,
      name: group.name,
      anchorA,
      intermediates: [barrel, rod],
      anchorB,
      joints: [
        { id: `${rigId}_r`, type: 'R', node: armPivot, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.24, lockAxes: true },
      ],
      useMinDist: true,
      minDist: 0.78,
      useMaxDist: true,
      maxDist: 1.44,
      enforceStroke: true,
      axis: '+y',
    },
    viewport.scene,
    { isPreview: false }
  );

  runConstraintsNow();
  renderObjectList();
  selectObject(armPivot);
  setStatus('Brazo grúa creado. Selecciona la viga amarilla y rótala en Z para probar los topes del pistón.');
  return group;
}

function renderQuickAssembliesList(obj) {
  const quickListEl = document.getElementById('constraints-quick-list');
  const quickEmptyEl = document.getElementById('constraints-quick-empty');
  const quickBadgeEl = document.getElementById('constraints-quick-badge');
  if (!quickListEl) return;

  quickListEl.innerHTML = '';
  const hasObj = Boolean(obj && isInScene(obj));
  const allRigs = viewport.scene ? collectHydraulicAssemblies(viewport.scene) : [];
  // Solo mostrar hidráulicos donde participa el objeto seleccionado
  const scopedRigs = hasObj
    ? allRigs.filter((r) => r.participants.has(obj))
    : [];

  if (quickBadgeEl) quickBadgeEl.textContent = String(scopedRigs.length);
  if (quickEmptyEl) quickEmptyEl.hidden = scopedRigs.length > 0;

  for (const rig of scopedRigs) {
    const card = document.createElement('div');
    card.className = 'constraint-card is-quick-card';

    const head = document.createElement('div');
    head.className = 'constraint-card-head';

    const title = document.createElement('span');
    title.className = 'constraint-card-title';
    title.textContent = rig.name;

    const badge = document.createElement('span');
    badge.className = 'constraint-type-badge is-green';
    badge.textContent = `${rig.intermediates.length}M · ${rig.joints.length}R`;

    head.append(title, badge);
    card.appendChild(head);

    const body = document.createElement('div');
    body.className = 'constraint-card-body';

    const chainTxt = document.createElement('div');
    chainTxt.className = 'hyd-summary-chain';
    const parts = [
      rig.anchorA?.name || 'A',
      ...rig.intermediates.map((m) => m.node?.name || 'M'),
      rig.anchorB?.name || 'B',
    ];
    chainTxt.textContent = parts.join(' → ');
    body.appendChild(chainTxt);

    if (rig.useMinDist || rig.useMaxDist) {
      const limInfo = document.createElement('div');
      limInfo.className = 'meta-text';
      limInfo.textContent = `Topes: Mín ${rig.useMinDist ? rig.minDist.toFixed(2) : '—'} · Máx ${rig.useMaxDist ? rig.maxDist.toFixed(2) : '—'}`;
      body.appendChild(limInfo);
    }

    const actions = document.createElement('div');
    actions.className = 'btn-row';
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'action-btn is-accent';
    editBtn.textContent = 'Editar';
    editBtn.addEventListener('click', () => {
      openHydraulicWizard({
        assembly: rig,
        onChanged: () => syncConstraintsInspectorUI(sceneStore.selected),
      });
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'action-btn';
    delBtn.textContent = 'Quitar';
    delBtn.addEventListener('click', () => {
      removeHydraulicAssembly(viewport.scene, rig.rigId);
      history._hooks.onProjectDirty?.();
      syncConstraintsInspectorUI(sceneStore.selected);
      markViewportDirty(4);
      setStatus(`Hidráulico "${rig.name}" eliminado.`);
    });

    actions.append(editBtn, delBtn);
    body.appendChild(actions);
    card.appendChild(body);
    quickListEl.appendChild(card);
  }
}

export function syncConstraintsInspectorUI(obj = sceneStore.selected) {
  renderQuickAssembliesList(obj);

  const listEl = document.getElementById('constraints-list');
  const emptyEl = document.getElementById('constraints-empty');
  const badgeEl = document.getElementById('constraints-count-badge');
  if (!listEl) return;

  listEl.innerHTML = '';
  const hasObj = Boolean(obj && isInScene(obj));
  const constraints = hasObj ? getNodeConstraints(obj) : [];

  if (badgeEl) badgeEl.textContent = String(constraints.length);
  if (emptyEl) emptyEl.hidden = constraints.length > 0;

  if (!hasObj || constraints.length === 0) return;

  const candidates = collectCandidateTargets(obj);

  for (const c of constraints) {
    const card = document.createElement('div');
    card.className = `constraint-card${c.enabled === false ? ' is-disabled' : ''}`;
    card.dataset.constraintId = c.id;

    const head = document.createElement('div');
    head.className = 'constraint-card-head';

    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = c.enabled !== false;
    toggle.title = 'Activar o pausar restricción';
    toggle.addEventListener('change', () => {
      c.enabled = toggle.checked;
      card.classList.toggle('is-disabled', !c.enabled);
      runConstraintsNow();
    });

    const title = document.createElement('span');
    title.className = 'constraint-card-title';
    title.textContent = c.name || CONSTRAINT_TYPES[c.type]?.label || 'Restricción';

    const typePill = document.createElement('span');
    typePill.className = `constraint-type-badge${c.type === 'hinge' || c.type === 'ball' ? ' is-green' : ''}`;
    typePill.textContent = CONSTRAINT_TYPES[c.type]?.badge || 'Aim';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'xyz-panel-close constraint-del-btn';
    delBtn.title = 'Eliminar restricción';
    delBtn.setAttribute('aria-label', 'Eliminar restricción');
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      removeNodeConstraint(obj, c.id);
      history._hooks.onProjectDirty?.();
      syncConstraintsInspectorUI(obj);
      markViewportDirty(4);
      setStatus('Restricción eliminada.');
    });

    head.append(toggle, title, typePill, delBtn);
    card.appendChild(head);

    const body = document.createElement('div');
    body.className = 'constraint-card-body';

    // Si pertenece a un hidráulico rápido, permitir abrir su asistente
    if (c.rigId) {
      const rigBar = document.createElement('div');
      rigBar.className = 'hyd-summary-chain';
      rigBar.textContent = `Parte de: ${c.rigName || 'Hidráulico'}`;
      body.appendChild(rigBar);
    }

    // Articulaciones R / R2 (imán centro/punta + orientación)
    if (c.type === 'hinge' || c.type === 'ball') {
      const snapRow = document.createElement('div');
      snapRow.className = 'hyd-snap-row';
      const lbl = document.createElement('span');
      lbl.className = 'field-label';
      lbl.textContent = 'Imán';
      const grp = document.createElement('div');
      grp.className = 'hyd-snap-group';
      [
        ['center', 'Centro'],
        ['tipA', 'Punta 1'],
        ['tipB', 'Punta 2'],
      ].forEach(([mode, txt]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `hyd-snap-btn${c.snapMode === mode ? ' is-on' : ''}`;
        b.textContent = txt;
        b.addEventListener('click', () => {
          const snap = computeMagnetSnapPoints(obj);
          c.snapMode = mode;
          c.markerRadius = snap.radius;
          c.localOffset =
            mode === 'tipA'
              ? [...snap.tipALocal]
              : mode === 'tipB'
              ? [...snap.tipBLocal]
              : [...snap.centerLocal];
          syncConstraintsInspectorUI(obj);
          markViewportDirty(4);
        });
        grp.appendChild(b);
      });
      snapRow.append(lbl, grp);
      body.appendChild(snapRow);

      if (c.type === 'hinge') {
        const axRow = document.createElement('div');
        axRow.className = 'field-row';
        const lblAx = document.createElement('label');
        lblAx.className = 'field-label';
        lblAx.textContent = 'Eje de giro';
        const axSel = document.createElement('select');
        axSel.className = 'input-select constraint-select';
        [
          ['z', 'Z (Izq / Der)'],
          ['x', 'X (Arr / Aba)'],
          ['y', 'Y (Horizontal)'],
        ].forEach(([val, txt]) => {
          const o = document.createElement('option');
          o.value = val;
          o.textContent = txt;
          const ax = c.axisDir || [0, 0, 1];
          const cur = Math.abs(ax[0]) > 0.7 ? 'x' : Math.abs(ax[1]) > 0.7 ? 'y' : 'z';
          if (cur === val) o.selected = true;
          axSel.appendChild(o);
        });
        axSel.addEventListener('change', () => {
          c.axisDir =
            axSel.value === 'x' ? [1, 0, 0] : axSel.value === 'y' ? [0, 1, 0] : [0, 0, 1];
          if (obj.quaternion) {
            c.restQuat = [obj.quaternion.x, obj.quaternion.y, obj.quaternion.z, obj.quaternion.w];
          }
          runConstraintsNow();
        });
        axRow.append(lblAx, axSel);
        body.appendChild(axRow);

        const lockLbl = document.createElement('label');
        lockLbl.className = 'check-row';
        const lockChk = document.createElement('input');
        lockChk.type = 'checkbox';
        lockChk.checked = c.lockAxes !== false;
        lockChk.addEventListener('change', () => {
          c.lockAxes = lockChk.checked;
          if (lockChk.checked && obj.quaternion) {
            c.restQuat = [obj.quaternion.x, obj.quaternion.y, obj.quaternion.z, obj.quaternion.w];
          }
          runConstraintsNow();
        });
        lockLbl.append(lockChk, ' Solo rotar en este círculo (R)');
        body.appendChild(lockLbl);
      }

      card.appendChild(body);
      listEl.appendChild(card);
      continue;
    }

    // Target / Anchor A
    const rowT = document.createElement('div');
    rowT.className = 'field-row';
    const lblT = document.createElement('label');
    lblT.className = 'field-label';
    lblT.textContent = c.type === 'piston' ? 'Anclaje A (base)' : 'Objetivo';
    const { sel: selT, byId: byIdT } = buildTargetSelect(
      candidates,
      c.target,
      c.type === 'piston' ? 'Elegir base…' : 'Elegir objetivo…'
    );
    selT.addEventListener('change', () => {
      c.target = selT.value ? (byIdT.get(selT.value) || null) : null;
      runConstraintsNow();
    });
    rowT.append(lblT, selT);
    body.appendChild(rowT);

    // Anchor B (only piston)
    if (c.type === 'piston') {
      const rowB = document.createElement('div');
      rowB.className = 'field-row';
      const lblB = document.createElement('label');
      lblB.className = 'field-label';
      lblB.textContent = 'Anclaje B (punta)';
      const { sel: selB, byId: byIdB } = buildTargetSelect(candidates, c.anchorB, 'Elegir punta…');
      selB.addEventListener('change', () => {
        c.anchorB = selB.value ? (byIdB.get(selB.value) || null) : null;
        runConstraintsNow();
      });
      rowB.append(lblB, selB);
      body.appendChild(rowB);
    }

    // Eje frontal (aim y piston)
    if (c.type === 'aim' || c.type === 'piston') {
      const rowAx = document.createElement('div');
      rowAx.className = 'field-row';
      const lblAx = document.createElement('label');
      lblAx.className = 'field-label';
      lblAx.textContent = 'Eje frontal';
      const selAx = document.createElement('select');
      selAx.className = 'input-select constraint-select';
      for (const ax of CONSTRAINT_AXES) {
        const opt = document.createElement('option');
        opt.value = ax.id;
        opt.textContent = ax.label;
        if (c.axis === ax.id) opt.selected = true;
        selAx.appendChild(opt);
      }
      selAx.addEventListener('change', () => {
        c.axis = selAx.value;
        runConstraintsNow();
      });
      rowAx.append(lblAx, selAx);
      body.appendChild(rowAx);
    }

    // Deslizamiento e inversión (solo pistón)
    if (c.type === 'piston') {
      const rowSlide = document.createElement('div');
      rowSlide.className = 'field-row';
      const lblSlide = document.createElement('label');
      lblSlide.className = 'field-label';
      const slideVal = document.createElement('span');
      slideVal.className = 'val-num';
      const pctInit = Math.round((Number(c.slide) || 0) * 100);
      slideVal.textContent = `${pctInit}%`;
      lblSlide.append('Deslizamiento ', slideVal);
      const slideRange = document.createElement('input');
      slideRange.type = 'range';
      slideRange.min = '0';
      slideRange.max = '100';
      slideRange.step = '1';
      slideRange.value = String(pctInit);
      slideRange.addEventListener('input', () => {
        const pct = Number(slideRange.value) || 0;
        c.slide = pct / 100;
        slideVal.textContent = `${pct}%`;
        syncRangeVisual(slideRange);
        runConstraintsNow();
      });
      rowSlide.append(lblSlide, slideRange);
      body.appendChild(rowSlide);

      const checks = document.createElement('div');
      checks.className = 'constraint-checks';
      const flipLbl = document.createElement('label');
      flipLbl.className = 'check-row';
      const flipChk = document.createElement('input');
      flipChk.type = 'checkbox';
      flipChk.checked = Boolean(c.flip);
      flipChk.addEventListener('change', () => {
        c.flip = flipChk.checked;
        runConstraintsNow();
      });
      flipLbl.append(flipChk, ' Invertir');

      const followLbl = document.createElement('label');
      followLbl.className = 'check-row';
      const followChk = document.createElement('input');
      followChk.type = 'checkbox';
      followChk.checked = c.followPosition !== false;
      followChk.addEventListener('change', () => {
        c.followPosition = followChk.checked;
        runConstraintsNow();
      });
      followLbl.append(followChk, ' Mover pos.');

      const enfLbl = document.createElement('label');
      enfLbl.className = 'check-row';
      const enfChk = document.createElement('input');
      enfChk.type = 'checkbox';
      enfChk.checked = Boolean(c.enforceStroke);
      enfChk.addEventListener('change', () => {
        c.enforceStroke = enfChk.checked;
        runConstraintsNow();
      });
      enfLbl.append(enfChk, ' Frenar topes');

      checks.append(flipLbl, followLbl, enfLbl);
      body.appendChild(checks);
    }

    // Límites mín/máx (limitDist o piston)
    if (c.type === 'limitDist' || c.type === 'piston') {
      const limRow = document.createElement('div');
      limRow.className = 'constraint-limits-row';

      const makeLimControl = (flagKey, valKey, labelTxt) => {
        const wrap = document.createElement('label');
        wrap.className = 'constraint-lim-item';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = Boolean(c[flagKey]);
        const span = document.createElement('span');
        span.textContent = labelTxt;
        const num = document.createElement('input');
        num.type = 'number';
        num.step = '0.1';
        num.min = '0';
        num.className = 'constraint-lim-num';
        num.value = String(c[valKey] ?? (flagKey === 'useMinDist' ? 0.2 : 5));
        num.disabled = !chk.checked;
        chk.addEventListener('change', () => {
          c[flagKey] = chk.checked;
          num.disabled = !chk.checked;
          runConstraintsNow();
        });
        num.addEventListener('input', () => {
          const parsed = Number(num.value);
          if (Number.isFinite(parsed) && parsed >= 0) {
            c[valKey] = parsed;
            runConstraintsNow();
          }
        });
        wrap.append(chk, span, num);
        return wrap;
      };

      limRow.append(
        makeLimControl('useMinDist', 'minDist', 'Mín'),
        makeLimControl('useMaxDist', 'maxDist', 'Máx')
      );
      body.appendChild(limRow);
    }

    // Influencia
    const rowInf = document.createElement('div');
    rowInf.className = 'field-row';
    const lblInf = document.createElement('label');
    lblInf.className = 'field-label';
    const infVal = document.createElement('span');
    infVal.className = 'val-num';
    const infPctInit = Math.round((Number.isFinite(Number(c.influence)) ? Number(c.influence) : 1) * 100);
    infVal.textContent = `${infPctInit}%`;
    lblInf.append('Influencia ', infVal);
    const infRange = document.createElement('input');
    infRange.type = 'range';
    infRange.min = '0';
    infRange.max = '100';
    infRange.step = '1';
    infRange.value = String(infPctInit);
    infRange.addEventListener('input', () => {
      const pct = Number(infRange.value) || 0;
      c.influence = pct / 100;
      infVal.textContent = `${pct}%`;
      syncRangeVisual(infRange);
      runConstraintsNow();
    });
    rowInf.append(lblInf, infRange);
    body.appendChild(rowInf);

    card.appendChild(body);
    listEl.appendChild(card);
  }

  syncAllRanges(listEl);
}

export function bindConstraintsInspectorControls() {
  if (_bound) return;
  _bound = true;

  const addOfType = (type) => {
    const sel = sceneStore.selected;
    if (!sel) {
      setStatus('Selecciona un objeto primero para agregar una restricción.', true);
      return;
    }
    const extra = {};
    if (type === 'hinge' || type === 'ball') {
      const snap = computeMagnetSnapPoints(sel);
      extra.localOffset = [...snap.centerLocal];
      extra.markerRadius = snap.radius;
      extra.snapMode = 'center';
    }
    addNodeConstraint(sel, type, extra);
    history._hooks.onProjectDirty?.();
    syncConstraintsInspectorUI(sel);
    markViewportDirty(4);
    setStatus(`Restricción "${CONSTRAINT_TYPES[type]?.label || type}" añadida.`);
  };

  document.getElementById('btn-constraints-mode-blender')?.addEventListener('click', () => {
    switchConstraintsMode('blender');
  });
  document.getElementById('btn-constraints-mode-quick')?.addEventListener('click', () => {
    switchConstraintsMode('quick');
  });

  document.getElementById('btn-constraint-add-aim')?.addEventListener('click', () => addOfType('aim'));
  document.getElementById('btn-constraint-add-piston')?.addEventListener('click', () => addOfType('piston'));
  document.getElementById('btn-constraint-add-limit')?.addEventListener('click', () => addOfType('limitDist'));
  document.getElementById('btn-constraint-add-hinge')?.addEventListener('click', () => addOfType('hinge'));
  document.getElementById('btn-constraint-add-ball')?.addEventListener('click', () => addOfType('ball'));

  document.getElementById('btn-constraint-open-wizard')?.addEventListener('click', () => {
    openHydraulicWizard({
      onChanged: () => syncConstraintsInspectorUI(sceneStore.selected),
    });
  });
  document.getElementById('btn-constraint-spawn-piston')?.addEventListener('click', () => {
    createHydraulicPistonPreset();
    syncConstraintsInspectorUI(sceneStore.selected);
  });
  document.getElementById('btn-constraint-spawn-crane')?.addEventListener('click', () => {
    createCranePistonDemoPreset();
    syncConstraintsInspectorUI(sceneStore.selected);
  });
}
