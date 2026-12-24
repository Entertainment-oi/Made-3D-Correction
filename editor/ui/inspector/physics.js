import { setStatus } from '../../dom.js';
import { sceneStore, viewport } from '../../store.js';
import { markViewportDirty, selectObject, setGizmoMode } from '../../viewport.js';
import { registerUserObject } from '../../scene/objects.js';
import { Mesh } from '../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../src/geometry/primitives.js';
import { StandardMaterial } from '../../../src/materials/BuiltinMaterials.js';
import { physicsSystem } from '../../../src/physics/PhysicsSystem.js';
import { bakeFluidSimulation } from '../../../src/physics/FluidBaker.js';
import { syncAllRanges, syncRangeVisual } from '../rangeControls.js';

let _bound = false;
let _bakeAbort = null;
let _lastFlowBeforeDomainEdit = null;
const _openSections = new Map();

function findFluidDomain(scene) {
  let found = null;
  scene?.traverse?.((n) => {
    if (found || n?.userData?.isPhysicsFluidMesh || n?.userData?.isBakedFluidMesh) return;
    const list = n?.userData?.physics;
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (item?.type === 'fluid' && item.enabled !== false && item.role === 'domain') {
        found = n;
        return;
      }
    }
  });
  return found;
}

function createFluidDomainBox(scene, focusNode = null) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let foundFlow = false;

  const includeNode = (n) => {
    if (!n) return;
    n.updateWorldMatrix?.(true, false);
    const m = n.matrixWorld?.elements;
    const bb = n.geometry?.getBoundingBox?.();
    if (m && bb) {
      const xs = [bb.min.x, bb.max.x];
      const ys = [bb.min.y, bb.max.y];
      const zs = [bb.min.z, bb.max.z];
      for (let ix = 0; ix < 2; ix++) {
        for (let iy = 0; iy < 2; iy++) {
          for (let iz = 0; iz < 2; iz++) {
            const x = xs[ix], y = ys[iy], z = zs[iz];
            const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
            const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
            const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
            if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
            if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
            if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
          }
        }
      }
      foundFlow = true;
    } else if (n.position) {
      minX = Math.min(minX, n.position.x - 1);
      maxX = Math.max(maxX, n.position.x + 1);
      minY = Math.min(minY, n.position.y - 1);
      maxY = Math.max(maxY, n.position.y + 1);
      minZ = Math.min(minZ, n.position.z - 1);
      maxZ = Math.max(maxZ, n.position.z + 1);
      foundFlow = true;
    }
  };

  scene?.traverse?.((n) => {
    if (n?.userData?.isPhysicsFluidMesh || n?.userData?.isBakedFluidMesh) return;
    const list = n?.userData?.physics;
    if (!Array.isArray(list)) return;
    if (list.some((item) => item?.type === 'fluid' && item.enabled !== false && (item.role || 'flow') === 'flow')) {
      includeNode(n);
    }
  });
  if (!foundFlow && focusNode) includeNode(focusNode);

  let cx = 0, cy = 2.5, cz = 0, w = 6, h = 6, d = 6;
  if (foundFlow && Number.isFinite(minX)) {
    const floorY = physicsSystem.floorEnabled ? physicsSystem.floorY : Math.min(0, minY - 2);
    const padX = Math.max(2.0, (maxX - minX) * 0.7);
    const padZ = Math.max(2.0, (maxZ - minZ) * 0.7);
    const bMinX = minX - padX;
    const bMaxX = maxX + padX;
    const bMinY = Math.min(floorY, minY - 2.0);
    const bMaxY = maxY + 1.5;
    const bMinZ = minZ - padZ;
    const bMaxZ = maxZ + padZ;
    cx = (bMinX + bMaxX) * 0.5;
    cy = (bMinY + bMaxY) * 0.5;
    cz = (bMinZ + bMaxZ) * 0.5;
    w = Math.max(3, bMaxX - bMinX);
    h = Math.max(3, bMaxY - bMinY);
    d = Math.max(3, bMaxZ - bMinZ);
  }

  const mat = new StandardMaterial({
    color: '#38bdf8',
    roughness: 0.4,
    metalness: 0,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  mat.wireframe = true;
  const box = new Mesh(new BoxGeometry(w, h, d), mat);
  box.position.set(cx, cy, cz);
  box.castShadow = false;
  box.receiveShadow = false;
  box.userData.physics = [
    {
      type: 'fluid',
      enabled: true,
      role: 'domain',
      domainPreview: true,
      viscosity: 0.05,
      foam: 0.5,
    },
  ];
  box.userData.domainConfirmed = false;
  registerUserObject(box, 'Límite Fluido (Dominio)', true);
  physicsSystem.syncDomainPreview(box);
  return box;
}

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
      gravityScale: 1,
      friction: 0.5,
      restitution: 0.25,
      linearDamping: 0.12,
      angularDamping: 0.12,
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
      thickness: 0.02,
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
      flowBehavior: 'inflow',
      domainPreview: true,
      viscosity: 0.05,
      flowSpeed: 2.5,
      foam: 0.5,
      dropSize: 1.0,
      scrollOnly: false,
      stickiness: 0,
      thickness: 0,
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
      pinMode: 'top',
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
      gravityScale: 1,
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
      falloff: 'linear',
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

function createCheckRow(labelText, checked, onChange) {
  const label = document.createElement('label');
  label.className = 'check-row physics-check-row';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = Boolean(checked);
  input.addEventListener('change', () => onChange(input.checked));
  label.append(input, document.createTextNode(labelText));
  return label;
}

function createSubSection(key, title, children, defaultOpen = true) {
  const details = document.createElement('details');
  details.className = 'physics-subsection';
  const isOpen = _openSections.has(key) ? _openSections.get(key) : defaultOpen;
  details.open = Boolean(isOpen);

  const summary = document.createElement('summary');
  summary.className = 'physics-subsection-summary';
  summary.textContent = title;

  const content = document.createElement('div');
  content.className = 'physics-subsection-body';
  for (const ch of children) {
    if (ch) content.append(ch);
  }

  details.addEventListener('toggle', () => {
    _openSections.set(key, details.open);
  });

  details.append(summary, content);
  return details;
}

function buildTypeFields(entry, node) {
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
    case 'rigidbody': {
      const mode = entry.mode ?? 'dynamic';
      const isDynamic = mode === 'dynamic';

      const settingsRows = [
        createSelectRow(
          'Tipo',
          [
            ['dynamic', 'Dinámico (cae)'],
            ['kinematic', 'Cinemático (animado)'],
            ['static', 'Estático (fijo)'],
          ],
          mode,
          (v) => {
            entry.mode = v;
            syncPhysicsInspectorUI(node);
            markViewportDirty();
          }
        ),
      ];
      if (isDynamic) {
        settingsRows.push(
          createRangeRow('Masa (kg)', { min: 0.1, max: 50, step: 0.1, value: entry.mass ?? 1, format: (v) => v.toFixed(1) }, (v) => {
            entry.mass = v;
          }),
          createRangeRow('Peso gravedad', { min: -2, max: 3, step: 0.1, value: entry.gravityScale ?? 1, format: (v) => `${v.toFixed(1)}×` }, (v) => {
            entry.gravityScale = v;
          })
        );
      }

      const collisionRows = [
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
        createRangeRow('Fricción', { min: 0, max: 1, step: 0.05, value: entry.friction ?? 0.5 }, (v) => {
          entry.friction = v;
        }),
        createRangeRow('Rebote', { min: 0, max: 1, step: 0.05, value: entry.restitution ?? 0.25 }, (v) => {
          entry.restitution = v;
        }),
      ];

      body.append(
        createSubSection('rb:settings', 'Ajustes', settingsRows, true),
        createSubSection('rb:collisions', 'Colisiones', collisionRows, true)
      );

      if (isDynamic) {
        body.append(
          createSubSection(
            'rb:dynamics',
            'Dinámica',
            [
              createRangeRow('Amortig. lineal', { min: 0, max: 3, step: 0.05, value: entry.linearDamping ?? 0.12 }, (v) => {
                entry.linearDamping = v;
              }),
              createRangeRow('Amortig. angular', { min: 0, max: 3, step: 0.05, value: entry.angularDamping ?? 0.12 }, (v) => {
                entry.angularDamping = v;
              }),
            ],
            false
          )
        );
      }
      break;
    }

    case 'collision':
      body.append(
        createSubSection(
          'col:settings',
          'Ajustes',
          [
            createRangeRow('Fricción', { min: 0, max: 1, step: 0.05, value: entry.friction ?? 0.5 }, (v) => {
              entry.friction = v;
            }),
            createRangeRow('Amortiguación', { min: 0, max: 1, step: 0.05, value: entry.damping ?? 0.35 }, (v) => {
              entry.damping = v;
            }),
            createRangeRow('Adherencia', { min: 0, max: 1, step: 0.05, value: entry.stickiness ?? 0 }, (v) => {
              entry.stickiness = v;
            }),
            createRangeRow('Grosor', { min: 0, max: 0.5, step: 0.01, value: entry.thickness ?? 0.02 }, (v) => {
              entry.thickness = v;
            }),
          ],
          true
        )
      );
      break;

    case 'fluid': {
      const role = entry.role ?? 'flow';
      body.append(
        createSelectRow(
          'Rol',
          [
            ['domain', 'Dominio (caja)'],
            ['flow', 'Flujo / Cascada'],
            ['effector', 'Efector / Obstáculo'],
          ],
          role,
          (v) => {
            entry.role = v;
            if (node) physicsSystem.syncDomainPreview(node);
            syncPhysicsInspectorUI(node);
            markViewportDirty();
          }
        )
      );

      if (role === 'domain') {
        const domainNote = document.createElement('p');
        domainNote.className = 'physics-note';
        domainNote.textContent = 'Usa el panel «Caché · Horneado 3D» abajo para generar la malla líquida dentro de esta caja.';
        body.append(
          createSubSection(
            'fl:domain',
            'Líquido',
            [
              createCheckRow('Vista previa caja (alambre)', entry.domainPreview !== false, (checked) => {
                entry.domainPreview = checked;
                if (node) physicsSystem.syncDomainPreview(node);
                markViewportDirty();
              }),
              createRangeRow('Viscosidad', { min: 0, max: 1, step: 0.01, value: entry.viscosity ?? 0.05 }, (v) => {
                entry.viscosity = v;
              }),
              createRangeRow('Espuma', { min: 0, max: 1, step: 0.05, value: entry.foam ?? 0.5 }, (v) => {
                entry.foam = v;
              }),
              domainNote,
            ],
            true
          )
        );
      } else if (role === 'effector') {
        body.append(
          createSubSection(
            'fl:effector',
            'Colisión de fluido',
            [
              createRangeRow('Fricción sup.', { min: 0, max: 1, step: 0.05, value: entry.viscosity ?? 0.1 }, (v) => {
                entry.viscosity = v;
              }),
              createRangeRow('Adherencia', { min: 0, max: 1, step: 0.05, value: entry.stickiness ?? 0 }, (v) => {
                entry.stickiness = v;
              }),
              createRangeRow('Grosor', { min: 0, max: 0.5, step: 0.01, value: entry.thickness ?? 0 }, (v) => {
                entry.thickness = v;
              }),
            ],
            true
          )
        );
      } else {
        const flowBehavior = entry.flowBehavior || 'inflow';
        const flowRows = [
          createSelectRow(
            'Comportamiento',
            [
              ['inflow', 'Entrada (Inflow)'],
              ['geometry', 'Geometría (una vez)'],
              ['outflow', 'Desagüe (Outflow)'],
            ],
            flowBehavior,
            (v) => {
              entry.flowBehavior = v;
              syncPhysicsInspectorUI(node);
              markViewportDirty();
            }
          ),
        ];

        if (flowBehavior === 'outflow') {
          const drainNote = document.createElement('p');
          drainNote.className = 'physics-note';
          drainNote.textContent = 'Borra cualquier gota o líquido que entre dentro del volumen de este objeto.';
          flowRows.push(drainNote);
        } else if (flowBehavior === 'geometry') {
          const geoNote = document.createElement('p');
          geoNote.className = 'physics-note';
          geoNote.textContent = 'Convierte este objeto en líquido al iniciar la simulación (suelta el volumen una sola vez).';
          flowRows.push(
            createRangeRow('Viscosidad', { min: 0, max: 1, step: 0.01, value: entry.viscosity ?? 0.05 }, (v) => {
              entry.viscosity = v;
            }),
            createRangeRow('Espuma', { min: 0, max: 1, step: 0.05, value: entry.foam ?? 0.5 }, (v) => {
              entry.foam = v;
            }),
            createRangeRow('Tamaño gota', { min: 0.2, max: 2.5, step: 0.05, value: entry.dropSize ?? 1.0 }, (v) => {
              entry.dropSize = v;
            }),
            geoNote
          );
        } else {
          const scrollOnly = Boolean(entry.scrollOnly);
          flowRows.push(
            createRangeRow('Velocidad', { min: 0, max: 15, step: 0.1, value: entry.flowSpeed ?? 2.5, format: (v) => `${v.toFixed(1)}` }, (v) => {
              entry.flowSpeed = v;
            }),
            createCheckRow('Solo desplazamiento UV (ligero)', scrollOnly, (checked) => {
              entry.scrollOnly = checked;
              syncPhysicsInspectorUI(node);
              markViewportDirty();
            })
          );
          if (!scrollOnly) {
            flowRows.push(
              createRangeRow('Viscosidad', { min: 0, max: 1, step: 0.01, value: entry.viscosity ?? 0.05 }, (v) => {
                entry.viscosity = v;
              }),
              createRangeRow('Espuma', { min: 0, max: 1, step: 0.05, value: entry.foam ?? 0.5 }, (v) => {
                entry.foam = v;
              }),
              createRangeRow('Tamaño gota', { min: 0.2, max: 2.5, step: 0.05, value: entry.dropSize ?? 1.0 }, (v) => {
                entry.dropSize = v;
              })
            );
          }
        }
        body.append(createSubSection('fl:flow', 'Flujo', flowRows, true));
      }
      break;
    }

    case 'cloth':
      body.append(
        createSubSection(
          'cl:physical',
          'Propiedades físicas',
          [
            createRangeRow('Masa tela', { min: 0.05, max: 5, step: 0.05, value: entry.mass ?? 0.3 }, (v) => {
              entry.mass = v;
            }),
            createRangeRow('Rigidez', { min: 0, max: 1, step: 0.05, value: entry.stiffness ?? 0.6 }, (v) => {
              entry.stiffness = v;
            }),
            createRangeRow('Freno aire', { min: 0, max: 1, step: 0.05, value: entry.airDamping ?? 0.2 }, (v) => {
              entry.airDamping = v;
            }),
          ],
          true
        ),
        createSubSection(
          'cl:shape',
          'Forma (Fijación)',
          [
            createSelectRow(
              'Anclaje',
              [
                ['top', 'Borde superior'],
                ['corners', 'Esquinas superiores'],
                ['bottom', 'Borde inferior'],
                ['none', 'Libre (sin anclar)'],
              ],
              entry.pinMode ?? 'top',
              (v) => {
                entry.pinMode = v;
                if (node) physicsSystem.invalidateClothState(node);
                markViewportDirty();
              }
            ),
          ],
          true
        )
      );
      break;

    case 'softbody':
      body.append(
        createSubSection(
          'sb:sim',
          'Simulación',
          [
            createRangeRow('Elasticidad', { min: 0, max: 1, step: 0.05, value: entry.stiffness ?? 0.5 }, (v) => {
              entry.stiffness = v;
            }),
            createRangeRow('Amortiguación', { min: 0, max: 1, step: 0.05, value: entry.damping ?? 0.3 }, (v) => {
              entry.damping = v;
            }),
            createRangeRow('Mantener forma', { min: 0, max: 1, step: 0.05, value: entry.goal ?? 0.7 }, (v) => {
              entry.goal = v;
            }),
          ],
          true
        ),
        createSubSection(
          'sb:forces',
          'Fuerzas',
          [
            createRangeRow('Peso gravedad', { min: -2, max: 3, step: 0.1, value: entry.gravityScale ?? 1, format: (v) => `${v.toFixed(1)}×` }, (v) => {
              entry.gravityScale = v;
            }),
          ],
          false
        )
      );
      break;

    case 'force':
      body.append(
        createSubSection(
          'fc:settings',
          'Ajustes',
          [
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
            }),
            createSelectRow(
              'Atenuación',
              [
                ['linear', 'Lineal'],
                ['smooth', 'Suave (cuadrática)'],
                ['constant', 'Constante'],
              ],
              entry.falloff ?? 'linear',
              (v) => { entry.falloff = v; }
            ),
          ],
          true
        )
      );
      break;

    default:
      break;
  }

  return body;
}

function syncPhysicsSimControls(node = sceneStore.selected) {
  const toggleBtn = document.getElementById('btn-physics-toggle');
  const statusEl = document.getElementById('physics-sim-status');
  const gravInput = document.getElementById('physics-gravity');
  const gravVal = document.getElementById('physics-gravity-val');
  const scaleInput = document.getElementById('physics-timescale');
  const scaleVal = document.getElementById('physics-timescale-val');
  const floorCheck = document.getElementById('physics-floor');
  const floorYInput = document.getElementById('physics-floor-y');
  const floorYVal = document.getElementById('physics-floor-y-val');
  const floorYRow = document.getElementById('physics-floor-y-row');
  const worldSummary = document.getElementById('physics-world-summary');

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
  const ts = Number(physicsSystem.timeScale ?? 1);
  if (scaleInput && document.activeElement !== scaleInput) {
    scaleInput.value = String(ts);
    syncRangeVisual(scaleInput);
  }
  if (scaleVal) {
    scaleVal.textContent = `${ts.toFixed(1)}×`;
  }
  if (floorCheck) {
    floorCheck.checked = Boolean(physicsSystem.floorEnabled);
  }
  if (floorYInput && document.activeElement !== floorYInput) {
    floorYInput.value = String(physicsSystem.floorY ?? 0);
    syncRangeVisual(floorYInput);
  }
  if (floorYInput) {
    floorYInput.disabled = !physicsSystem.floorEnabled;
  }
  if (floorYRow) {
    floorYRow.classList.toggle('is-disabled', !physicsSystem.floorEnabled);
  }
  if (floorYVal) {
    floorYVal.textContent = Number(physicsSystem.floorY ?? 0).toFixed(1);
  }
  if (worldSummary) {
    const gTxt = Number(physicsSystem.gravity).toFixed(1);
    worldSummary.textContent = Math.abs(ts - 1) > 0.01 ? `${gTxt} m/s² · ${ts.toFixed(1)}×` : `${gTxt} m/s²`;
  }
  const qualitySel = document.getElementById('physics-quality');
  if (qualitySel && document.activeElement !== qualitySel) {
    qualitySel.value = physicsSystem.quality || 'medium';
  }
  syncBakeControls(node);
}

function syncBakeControls(node = sceneStore.selected) {
  const bakeCard = document.getElementById('physics-bake-card');
  const bakeHint = document.getElementById('physics-bake-hint');
  const bakeBtn = document.getElementById('btn-physics-bake');
  const clearBtn = document.getElementById('btn-physics-bake-clear');
  const statusEl = document.getElementById('physics-bake-status');
  const progressWrap = document.getElementById('physics-bake-progress');
  const isBaking = Boolean(_bakeAbort);
  const summary = physicsSystem.getBakedFluidSummary();
  const domainNode = findFluidDomain(viewport.scene);

  const domCreateBtn = document.getElementById('btn-physics-domain-create');
  const domConfirmBtn = document.getElementById('btn-physics-domain-confirm');
  const domEditBtn = document.getElementById('btn-physics-domain-edit');
  const domStateEl = document.getElementById('physics-domain-state');
  const domHintEl = document.getElementById('physics-domain-hint');

  const isDomainConfirmed = Boolean(domainNode?.userData?.domainConfirmed);
  if (domCreateBtn) domCreateBtn.hidden = Boolean(domainNode);
  if (domConfirmBtn) domConfirmBtn.hidden = !domainNode || isDomainConfirmed;
  if (domEditBtn) domEditBtn.hidden = !domainNode || !isDomainConfirmed;
  if (domHintEl) domHintEl.hidden = !domainNode || isDomainConfirmed;
  if (domStateEl) {
    domStateEl.textContent = !domainNode
      ? 'Automático'
      : (isDomainConfirmed ? 'Confirmado' : 'Editando');
  }

  const nodeFluid = getNodePhysics(node).find((e) => e?.type === 'fluid');
  const showBake = isBaking || Boolean(summary) || Boolean(nodeFluid) || Boolean(domainNode) || physicsSystem.hasFluidInScene(viewport.scene);

  if (bakeCard) {
    bakeCard.hidden = !showBake;
    bakeCard.classList.toggle('is-domain-context', nodeFluid?.role === 'domain');
  }
  if (bakeHint) {
    if (nodeFluid?.role === 'domain') {
      bakeHint.textContent = 'Dominio seleccionado: hornea la simulación líquida dentro de esta caja.';
    } else if (nodeFluid?.role === 'flow') {
      bakeHint.textContent = 'Flujo seleccionado: ajusta la caja límite y hornea el líquido en 3D.';
    } else {
      bakeHint.textContent = 'Caché global de los fluidos activos en la escena.';
    }
  }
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
  syncPhysicsSimControls(node);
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
      if (entry.type === 'fluid' && node) physicsSystem.syncDomainPreview(node);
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
      if (entry.type === 'fluid') physicsSystem.syncDomainPreview(node);
      setStatus(`${def.label} quitado.`);
      syncPhysicsInspectorUI(node);
    });

    head.append(toggle, title, badge, del);
    card.append(head, buildTypeFields(entry, node));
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
  const scaleInput = document.getElementById('physics-timescale');
  const scaleVal = document.getElementById('physics-timescale-val');
  const floorCheck = document.getElementById('physics-floor');
  const floorYInput = document.getElementById('physics-floor-y');
  const floorYVal = document.getElementById('physics-floor-y-val');
  const floorYRow = document.getElementById('physics-floor-y-row');
  const worldSummary = document.getElementById('physics-world-summary');

  const refreshWorldSummary = () => {
    if (!worldSummary) return;
    const gTxt = Number(physicsSystem.gravity).toFixed(1);
    const ts = Number(physicsSystem.timeScale ?? 1);
    worldSummary.textContent = Math.abs(ts - 1) > 0.01 ? `${gTxt} m/s² · ${ts.toFixed(1)}×` : `${gTxt} m/s²`;
  };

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
    refreshWorldSummary();
    syncRangeVisual(gravInput);
    markViewportDirty();
  });

  scaleInput?.addEventListener('input', () => {
    const v = Number(scaleInput.value);
    physicsSystem.timeScale = Number.isFinite(v) ? Math.max(0.1, Math.min(3, v)) : 1.0;
    if (scaleVal) scaleVal.textContent = `${physicsSystem.timeScale.toFixed(1)}×`;
    refreshWorldSummary();
    syncRangeVisual(scaleInput);
    markViewportDirty();
  });

  floorCheck?.addEventListener('change', () => {
    physicsSystem.floorEnabled = Boolean(floorCheck.checked);
    if (floorYInput) floorYInput.disabled = !physicsSystem.floorEnabled;
    if (floorYRow) floorYRow.classList.toggle('is-disabled', !physicsSystem.floorEnabled);
    markViewportDirty();
  });

  floorYInput?.addEventListener('input', () => {
    const v = Number(floorYInput.value);
    physicsSystem.floorY = Number.isFinite(v) ? v : 0;
    if (floorYVal) floorYVal.textContent = physicsSystem.floorY.toFixed(1);
    syncRangeVisual(floorYInput);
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

  const domCreateBtn = document.getElementById('btn-physics-domain-create');
  const domConfirmBtn = document.getElementById('btn-physics-domain-confirm');
  const domEditBtn = document.getElementById('btn-physics-domain-edit');

  domCreateBtn?.addEventListener('click', () => {
    const existing = findFluidDomain(viewport.scene);
    if (existing) {
      existing.userData.domainConfirmed = false;
      physicsSystem.syncDomainPreview(existing);
      selectObject(existing);
      setGizmoMode('scale');
      syncPhysicsInspectorUI(existing);
      markViewportDirty();
      return;
    }
    _lastFlowBeforeDomainEdit = sceneStore.selected;
    const dom = createFluidDomainBox(viewport.scene, sceneStore.selected);
    selectObject(dom);
    setGizmoMode('scale');
    setStatus('Caja límite creada: muévela o escálala y pulsa Confirmar límite.');
    syncPhysicsInspectorUI(dom);
    markViewportDirty();
  });

  domConfirmBtn?.addEventListener('click', () => {
    const dom = findFluidDomain(viewport.scene);
    if (!dom) return;
    dom.userData.domainConfirmed = true;
    physicsSystem.syncDomainPreview(dom);
    const nextSel = (_lastFlowBeforeDomainEdit && _lastFlowBeforeDomainEdit !== dom && _lastFlowBeforeDomainEdit.parent)
      ? _lastFlowBeforeDomainEdit
      : null;
    if (nextSel) {
      selectObject(nextSel);
      syncPhysicsInspectorUI(nextSel);
    } else {
      syncPhysicsInspectorUI(sceneStore.selected);
    }
    setStatus('Límite del fluido confirmado. Ya puedes pulsar Hornear líquido.');
    markViewportDirty();
  });

  domEditBtn?.addEventListener('click', () => {
    const dom = findFluidDomain(viewport.scene);
    if (!dom) return;
    if (sceneStore.selected && sceneStore.selected !== dom) {
      _lastFlowBeforeDomainEdit = sceneStore.selected;
    }
    dom.userData.domainConfirmed = false;
    physicsSystem.syncDomainPreview(dom);
    selectObject(dom);
    setGizmoMode('scale');
    setStatus('Editando caja límite: ajusta su tamaño/posición y pulsa Confirmar límite.');
    syncPhysicsInspectorUI(dom);
    markViewportDirty();
  });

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
      let hasInflow = false;
      let hasGeometry = false;
      viewport.scene?.traverse?.((n) => {
        if (n?.userData?.isPhysicsFluidMesh || n?.userData?.isBakedFluidMesh) return;
        const list = n?.userData?.physics;
        if (!Array.isArray(list)) return;
        for (const item of list) {
          if (item?.type === 'fluid' && item.enabled !== false && (item.role || 'flow') === 'flow') {
            if (item.flowBehavior === 'geometry') hasGeometry = true;
            else if (item.flowBehavior !== 'outflow' && !item.scrollOnly) hasInflow = true;
          }
        }
      });
      const geometryOnly = hasGeometry && !hasInflow;
      const domainNode = findFluidDomain(viewport.scene);
      const bakeData = await bakeFluidSimulation(viewport.scene, {
        preset,
        durationSec,
        fps: 24,
        preseed: !geometryOnly,
        prewarmFrames: geometryOnly ? 0 : 42,
        inheritMaterial: true,
        onlyDomain: domainNode || null,
        includeHiddenNodes: physicsSystem.getBakedHiddenNodes(),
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
