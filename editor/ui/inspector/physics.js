import { setStatus } from '../../dom.js';
import { sceneStore, viewport } from '../../store.js';
import { markViewportDirty } from '../../viewport.js';
import { physicsSystem } from '../../../src/physics/PhysicsSystem.js';
import { bakeFluidSimulation } from '../../../src/physics/FluidBaker.js';
import { syncAllRanges, syncRangeVisual } from '../rangeControls.js';

let _bound = false;
let _bakeAbort = null;

export const PHYSICS_TYPES = {
  rigidbody: {
    label: 'Cuerpo rígido',
    badge: 'RÍGIDO',
    desc: 'Objeto sólido afectado por gravedad, masa, fricción y rebote.',
    defaults: () => ({
      type: 'rigidbody',
      enabled: true,
      mode: 'dynamic',
      mass: 1,
      friction: 0.5,
      restitution: 0.25,
      shape: 'auto',
    }),
  },
  collision: {
    label: 'Colisionador',
    badge: 'COLISIÓN',
    desc: 'Superficie u obstáculo donde chocan objetos y gotas de agua.',
    defaults: () => ({
      type: 'collision',
      enabled: true,
      friction: 0.5,
      damping: 0.35,
      stickiness: 0,
    }),
  },
  fluid: {
    label: 'Fluido / Agua',
    badge: 'FLUIDO',
    desc: 'Agua, cascada, flujo o dominio que contiene el líquido.',
    defaults: () => ({
      type: 'fluid',
      enabled: true,
      role: 'flow',
      viscosity: 0.05,
      flowSpeed: 2.5,
      foam: 0.5,
    }),
  },
  cloth: {
    label: 'Tela',
    badge: 'TELA',
    desc: 'Superficie flexible que cae, se dobla y reacciona al viento.',
    defaults: () => ({
      type: 'cloth',
      enabled: true,
      mass: 0.3,
      stiffness: 0.6,
      airDamping: 0.2,
    }),
  },
  softbody: {
    label: 'Cuerpo blando',
    badge: 'BLANDO',
    desc: 'Malla elástica que se deforma y recupera su forma.',
    defaults: () => ({
      type: 'softbody',
      enabled: true,
      stiffness: 0.5,
      damping: 0.3,
      goal: 0.7,
    }),
  },
  force: {
    label: 'Campo de fuerza',
    badge: 'FUERZA',
    desc: 'Aplica viento, gravedad local o turbulencia a objetos cercanos.',
    defaults: () => ({
      type: 'force',
      enabled: true,
      kind: 'wind',
      strength: 5,
      radius: 4,
    }),
  },
};

export function getNodePhysics(node) {
  if (!node?.userData) return [];
  const list = node.userData.physics;
  return Array.isArray(list) ? list : [];
}

function ensureNodePhysics(node) {
  if (!node) return [];
  if (!node.userData) node.userData = {};
  if (!Array.isArray(node.userData.physics)) {
    node.userData.physics = [];
  }
  return node.userData.physics;
}

export function addNodePhysics(node, type) {
  const def = PHYSICS_TYPES[type];
  if (!node || !def) return null;
  const list = ensureNodePhysics(node);
  const existing = list.find((item) => item?.type === type);
  if (existing) {
    existing.enabled = true;
    return existing;
  }
  const entry = def.defaults();
  list.push(entry);
  return entry;
}

export function removeNodePhysics(node, type) {
  if (!node?.userData || !Array.isArray(node.userData.physics)) return false;
  const next = node.userData.physics.filter((item) => item?.type !== type);
  const removed = next.length !== node.userData.physics.length;
  if (next.length === 0) {
    delete node.userData.physics;
  } else {
    node.userData.physics = next;
  }
  return removed;
}

function createSelectRow(labelText, options, value, onChange) {
  const row = document.createElement('div');
  row.className = 'field-row';
  const label = document.createElement('span');
  label.className = 'field-label';
  label.textContent = labelText;
  const sel = document.createElement('select');
  sel.className = 'select-control constraint-select';
  for (const [val, txt] of options) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = txt;
    sel.append(opt);
  }
  sel.value = String(value);
  sel.addEventListener('change', () => onChange(sel.value));
  row.append(label, sel);
  return row;
}

function createRangeRow(labelText, { min, max, step, value, format }, onInput) {
  const row = document.createElement('div');
  row.className = 'field-row';
  const label = document.createElement('span');
  label.className = 'field-label';
  label.textContent = labelText;

  const wrap = document.createElement('div');
  wrap.className = 'range-with-val';
  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'range-control';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);

  const valEl = document.createElement('span');
  valEl.className = 'value-chip';
  const fmt = format || ((v) => Number(v).toFixed(2).replace(/\.00$/, ''));
  valEl.textContent = fmt(value);

  input.addEventListener('input', () => {
    const n = Number(input.value);
    valEl.textContent = fmt(n);
    syncRangeVisual(input);
    onInput(n);
  });

  wrap.append(input, valEl);
  row.append(label, wrap);
  return row;
}

function buildTypeFields(entry) {
  const body = document.createElement('div');
  body.className = 'constraint-card-body';

  const def = PHYSICS_TYPES[entry.type];
  if (def?.desc) {
    const desc = document.createElement('p');
    desc.className = 'physics-type-desc';
    desc.textContent = def.desc;
    body.append(desc);
  }

  switch (entry.type) {
    case 'rigidbody':
      body.append(
        createSelectRow(
          'Tipo',
          [
            ['dynamic', 'Dinámico (cae)'],
            ['kinematic', 'Cinemático (animado)'],
            ['static', 'Estático (fijo)'],
          ],
          entry.mode ?? 'dynamic',
          (v) => { entry.mode = v; }
        ),
        createSelectRow(
          'Forma',
          [
            ['auto', 'Automática'],
            ['box', 'Caja'],
            ['sphere', 'Esfera'],
            ['capsule', 'Cápsula'],
            ['mesh', 'Malla'],
          ],
          entry.shape ?? 'auto',
          (v) => { entry.shape = v; }
        ),
        createRangeRow('Masa (kg)', { min: 0.1, max: 50, step: 0.1, value: entry.mass ?? 1, format: (v) => v.toFixed(1) }, (v) => {
          entry.mass = v;
        }),
        createRangeRow('Fricción', { min: 0, max: 1, step: 0.05, value: entry.friction ?? 0.5 }, (v) => {
          entry.friction = v;
        }),
        createRangeRow('Rebote', { min: 0, max: 1, step: 0.05, value: entry.restitution ?? 0.25 }, (v) => {
          entry.restitution = v;
        })
      );
      break;

    case 'collision':
      body.append(
        createRangeRow('Fricción', { min: 0, max: 1, step: 0.05, value: entry.friction ?? 0.5 }, (v) => {
          entry.friction = v;
        }),
        createRangeRow('Amortiguación', { min: 0, max: 1, step: 0.05, value: entry.damping ?? 0.35 }, (v) => {
          entry.damping = v;
        }),
        createRangeRow('Adherencia', { min: 0, max: 1, step: 0.05, value: entry.stickiness ?? 0 }, (v) => {
          entry.stickiness = v;
        })
      );
      break;

    case 'fluid':
      body.append(
        createSelectRow(
          'Rol',
          [
            ['flow', 'Flujo / Cascada'],
            ['domain', 'Dominio (caja)'],
            ['effector', 'Efector / Obstáculo'],
          ],
          entry.role ?? 'flow',
          (v) => { entry.role = v; }
        ),
        createRangeRow('Viscosidad', { min: 0, max: 1, step: 0.01, value: entry.viscosity ?? 0.05 }, (v) => {
          entry.viscosity = v;
        }),
        createRangeRow('Velocidad', { min: 0, max: 15, step: 0.1, value: entry.flowSpeed ?? 2.5, format: (v) => `${v.toFixed(1)}` }, (v) => {
          entry.flowSpeed = v;
        }),
        createRangeRow('Espuma', { min: 0, max: 1, step: 0.05, value: entry.foam ?? 0.5 }, (v) => {
          entry.foam = v;
        })
      );
      break;

    case 'cloth':
      body.append(
        createRangeRow('Masa tela', { min: 0.05, max: 5, step: 0.05, value: entry.mass ?? 0.3 }, (v) => {
          entry.mass = v;
        }),
        createRangeRow('Rigidez', { min: 0, max: 1, step: 0.05, value: entry.stiffness ?? 0.6 }, (v) => {
          entry.stiffness = v;
        }),
        createRangeRow('Freno aire', { min: 0, max: 1, step: 0.05, value: entry.airDamping ?? 0.2 }, (v) => {
          entry.airDamping = v;
        })
      );
      break;

    case 'softbody':
      body.append(
        createRangeRow('Elasticidad', { min: 0, max: 1, step: 0.05, value: entry.stiffness ?? 0.5 }, (v) => {
          entry.stiffness = v;
        }),
        createRangeRow('Amortiguación', { min: 0, max: 1, step: 0.05, value: entry.damping ?? 0.3 }, (v) => {
          entry.damping = v;
        }),
        createRangeRow('Mantener forma', { min: 0, max: 1, step: 0.05, value: entry.goal ?? 0.7 }, (v) => {
          entry.goal = v;
        })
      );
      break;

    case 'force':
      body.append(
        createSelectRow(
          'Campo',
          [
            ['wind', 'Viento'],
            ['gravity', 'Gravedad'],
            ['turbulence', 'Turbulencia'],
            ['vortex', 'Vórtice'],
          ],
          entry.kind ?? 'wind',
          (v) => { entry.kind = v; }
        ),
        createRangeRow('Fuerza', { min: -20, max: 20, step: 0.5, value: entry.strength ?? 5, format: (v) => v.toFixed(1) }, (v) => {
          entry.strength = v;
        }),
        createRangeRow('Radio', { min: 0.5, max: 25, step: 0.5, value: entry.radius ?? 4, format: (v) => `${v.toFixed(1)}` }, (v) => {
          entry.radius = v;
        })
      );
      break;

    default:
      break;
  }

  return body;
}

function syncPhysicsSimControls() {
  const toggleBtn = document.getElementById('btn-physics-toggle');
  const statusEl = document.getElementById('physics-sim-status');
  const gravInput = document.getElementById('physics-gravity');
  const gravVal = document.getElementById('physics-gravity-val');
  const floorCheck = document.getElementById('physics-floor');

  if (toggleBtn) {
    toggleBtn.textContent = physicsSystem.running ? 'Pausar' : 'Simular';
    toggleBtn.classList.toggle('is-running', physicsSystem.running);
  }
  if (statusEl) {
    statusEl.textContent = physicsSystem.running ? 'Simulando' : 'Pausado';
    statusEl.classList.toggle('is-running', physicsSystem.running);
  }
  if (gravInput && document.activeElement !== gravInput) {
    gravInput.value = String(physicsSystem.gravity);
    syncRangeVisual(gravInput);
  }
  if (gravVal) {
    gravVal.textContent = Number(physicsSystem.gravity).toFixed(1);
  }
  if (floorCheck) {
    floorCheck.checked = Boolean(physicsSystem.floorEnabled);
  }
  const qualitySel = document.getElementById('physics-quality');
  if (qualitySel && document.activeElement !== qualitySel) {
    qualitySel.value = physicsSystem.quality || 'medium';
  }
  syncBakeControls();
}

function syncBakeControls() {
  const bakeBtn = document.getElementById('btn-physics-bake');
  const clearBtn = document.getElementById('btn-physics-bake-clear');
  const statusEl = document.getElementById('physics-bake-status');
  const progressWrap = document.getElementById('physics-bake-progress');
  const isBaking = Boolean(_bakeAbort);
  const summary = physicsSystem.getBakedFluidSummary();

  if (bakeBtn) {
    bakeBtn.textContent = isBaking ? 'Cancelar' : (summary ? 'Rehornear' : 'Hornear líquido');
  }
  if (clearBtn) {
    clearBtn.disabled = isBaking || !summary;
  }
  if (progressWrap && !isBaking) {
    progressWrap.hidden = true;
  }
  if (statusEl && !isBaking) {
    if (summary) {
      const trisK = (summary.avgTriangles / 1000).toFixed(1);
      statusEl.textContent = `${summary.frameCount}f · ${trisK}k tris`;
    } else {
      statusEl.textContent = 'Sin hornear';
    }
  }
}

export function syncPhysicsInspectorUI(node = sceneStore.selected) {
  syncPhysicsSimControls();
  const listEl = document.getElementById('physics-list');
  const emptyEl = document.getElementById('physics-empty');
  const badgeEl = document.getElementById('physics-count-badge');
  const groupEl = document.getElementById('physics-group');
  if (!listEl || !emptyEl) return;

  const entries = getNodePhysics(node);
  if (badgeEl) badgeEl.textContent = String(entries.length);

  if (groupEl) {
    const activeTypes = new Set(entries.map((e) => e?.type));
    groupEl.querySelectorAll('[data-phys-add]').forEach((btn) => {
      const t = btn.dataset.physAdd;
      btn.classList.toggle('is-active', activeTypes.has(t));
    });
  }

  listEl.replaceChildren();
  emptyEl.hidden = entries.length > 0;
  if (!entries.length) return;

  for (const entry of entries) {
    const def = PHYSICS_TYPES[entry?.type];
    if (!def) continue;

    const card = document.createElement('div');
    card.className = `constraint-card physics-card${entry.enabled === false ? ' is-disabled' : ''}`;

    const head = document.createElement('div');
    head.className = 'constraint-card-head';

    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = entry.enabled !== false;
    toggle.title = 'Activar o desactivar';
    toggle.addEventListener('change', () => {
      entry.enabled = toggle.checked;
      card.classList.toggle('is-disabled', !toggle.checked);
    });

    const title = document.createElement('span');
    title.className = 'constraint-card-title';
    title.textContent = def.label;

    const badge = document.createElement('span');
    badge.className = 'constraint-type-badge physics-type-badge';
    badge.textContent = def.badge;

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'icon-btn constraint-del-btn';
    del.title = `Quitar ${def.label}`;
    del.setAttribute('aria-label', `Quitar ${def.label}`);
    del.textContent = '×';
    del.addEventListener('click', () => {
      if (!node) return;
      removeNodePhysics(node, entry.type);
      setStatus(`${def.label} quitado.`);
      syncPhysicsInspectorUI(node);
    });

    head.append(toggle, title, badge, del);
    card.append(head, buildTypeFields(entry));
    listEl.append(card);
  }

  syncAllRanges(listEl);
}

export function bindPhysicsInspectorControls() {
  if (_bound) return;
  _bound = true;

  physicsSystem.onChange(() => {
    syncPhysicsSimControls();
    markViewportDirty();
  });

  const groupEl = document.getElementById('physics-group');
  if (!groupEl) return;

  const toggleBtn = document.getElementById('btn-physics-toggle');
  const resetBtn = document.getElementById('btn-physics-reset');
  const gravInput = document.getElementById('physics-gravity');
  const gravVal = document.getElementById('physics-gravity-val');
  const floorCheck = document.getElementById('physics-floor');

  toggleBtn?.addEventListener('click', () => {
    const running = physicsSystem.toggle(viewport.scene);
    setStatus(running ? 'Simulación física iniciada.' : 'Simulación física en pausa.');
    markViewportDirty();
  });

  resetBtn?.addEventListener('click', () => {
    physicsSystem.reset(viewport.scene);
    setStatus('Escena física reiniciada.');
    markViewportDirty();
  });

  gravInput?.addEventListener('input', () => {
    const v = Number(gravInput.value);
    physicsSystem.gravity = Number.isFinite(v) ? v : -9.8;
    if (gravVal) gravVal.textContent = physicsSystem.gravity.toFixed(1);
    syncRangeVisual(gravInput);
    markViewportDirty();
  });

  floorCheck?.addEventListener('change', () => {
    physicsSystem.floorEnabled = Boolean(floorCheck.checked);
    markViewportDirty();
  });

  const qualitySel = document.getElementById('physics-quality');
  qualitySel?.addEventListener('change', () => {
    const q = physicsSystem.setQuality(qualitySel.value);
    const label = q === 'low' ? 'Papa (Baja)' : q === 'high' ? 'Alta' : 'Equilibrada';
    setStatus(`Calidad de físicas: ${label}.`);
    markViewportDirty();
  });

  const bakeBtn = document.getElementById('btn-physics-bake');
  const clearBtn = document.getElementById('btn-physics-bake-clear');
  const bakePresetSel = document.getElementById('physics-bake-preset');
  const bakeSecondsInput = document.getElementById('physics-bake-seconds');
  const bakeFramesHint = document.getElementById('physics-bake-frames-hint');
  const bakeStatusEl = document.getElementById('physics-bake-status');
  const bakeProgWrap = document.getElementById('physics-bake-progress');
  const bakeBarEl = document.getElementById('physics-bake-bar');

  const updateFramesHint = () => {
    if (!bakeFramesHint || !bakeSecondsInput) return;
    const raw = Number(bakeSecondsInput.value);
    const sec = Number.isFinite(raw) && raw > 0 ? Math.max(0.5, raw) : 4;
    bakeFramesHint.textContent = `s (${Math.round(sec * 24)}f)`;
  };
  bakeSecondsInput?.addEventListener('input', updateFramesHint);
  updateFramesHint();

  bakeBtn?.addEventListener('click', async () => {
    if (_bakeAbort) {
      _bakeAbort.abort();
      return;
    }
    const preset = bakePresetSel?.value || 'medium';
    const rawDur = Number(bakeSecondsInput?.value);
    const durationSec = Number.isFinite(rawDur) && rawDur > 0 ? Math.max(0.5, rawDur) : 4;
    const ctrl = new AbortController();
    _bakeAbort = ctrl;
    if (bakeProgWrap) bakeProgWrap.hidden = false;
    if (bakeBarEl) bakeBarEl.style.width = '0%';
    if (bakeStatusEl) bakeStatusEl.textContent = 'Preparando…';
    syncBakeControls();

    try {
      const bakeData = await bakeFluidSimulation(viewport.scene, {
        preset,
        durationSec,
        fps: 24,
        preseed: true,
        prewarmFrames: 42,
        gravity: physicsSystem.gravity,
        floorEnabled: physicsSystem.floorEnabled,
        floorY: physicsSystem.floorY,
        signal: ctrl.signal,
        onProgress: ({ ratio, frame, totalFrames, phase }) => {
          const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
          if (bakeBarEl) bakeBarEl.style.width = `${pct}%`;
          if (bakeStatusEl) {
            bakeStatusEl.textContent = phase === 'prewarm'
              ? `Estabilizando… ${pct}%`
              : `Horneando ${frame}/${totalFrames} (${pct}%)`;
          }
        },
      });
      physicsSystem.setBakedFluid(bakeData, viewport.scene);
      physicsSystem.start(viewport.scene);
      setStatus(`Líquido 3D horneado: ${bakeData.frameCount} cuadros (~${(bakeData.avgTriangles / 1000).toFixed(1)}k tris).`);
      markViewportDirty();
    } catch (err) {
      const msg = err?.message || 'Error al hornear líquido.';
      setStatus(msg);
    } finally {
      _bakeAbort = null;
      syncBakeControls();
      markViewportDirty();
    }
  });

  clearBtn?.addEventListener('click', () => {
    physicsSystem.clearAllBakedFluids(viewport.scene);
    setStatus('Horneado de líquido borrado.');
    syncBakeControls();
    markViewportDirty();
  });

  groupEl.querySelectorAll('[data-phys-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sel = sceneStore.selected;
      if (!sel) {
        setStatus('Selecciona un objeto para agregar físicas.');
        return;
      }
      const type = btn.dataset.physAdd;
      const def = PHYSICS_TYPES[type];
      if (!def) return;
      const existed = getNodePhysics(sel).some((e) => e?.type === type);
      addNodePhysics(sel, type);
      setStatus(existed ? `${def.label} ya está en este objeto.` : `${def.label} agregado a ${sel.name || 'objeto'}.`);
      syncPhysicsInspectorUI(sel);
      markViewportDirty();
    });
  });

  syncPhysicsSimControls();
}
