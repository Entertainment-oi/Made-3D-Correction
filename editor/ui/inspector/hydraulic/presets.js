const MATRIX_END_PAIRS = [
  {
    id: 'none',
    presetId: 'none',
    label: 'Sin R / R2',
    shortLabel: 'Nada',
    badge: 'Simple',
    desc: 'Solo pistón deslizante entre A y B.',
    defaultName: 'Pistón sin R/R2',
    joints: [],
  },
  {
    id: 'r',
    presetId: 'r_none',
    label: 'R + Nada',
    shortLabel: 'R',
    badge: '1 punta',
    desc: 'Solo bisagra R en la base A.',
    defaultName: 'Hidráulico R + Nada',
    joints: [{ kind: 'R', targetPoint: 'A' }],
  },
  {
    id: 'r2',
    presetId: 'r2_none',
    label: 'R2 + Nada',
    shortLabel: 'R2',
    badge: '1 punta',
    desc: 'Solo rótula libre R2 en la base A.',
    defaultName: 'Hidráulico R2 + Nada',
    joints: [{ kind: 'R2', targetPoint: 'A' }],
  },
  {
    id: 'rr',
    presetId: 'r_r',
    label: 'R + R',
    shortLabel: 'R + R',
    badge: '2 bisagras',
    desc: 'Bisagra de 1 eje en A y B (compuertas, brazos).',
    defaultName: 'Hidráulico R + R',
    joints: [
      { kind: 'R', targetPoint: 'A' },
      { kind: 'R', targetPoint: 'B' },
    ],
  },
  {
    id: 'r2r2',
    presetId: 'r2_r2',
    label: 'R2 + R2',
    shortLabel: 'R2 + R2',
    badge: 'Libre',
    desc: 'Rótula libre en ambas puntas (cualquier ángulo).',
    defaultName: 'Hidráulico R2 + R2',
    joints: [
      { kind: 'R2', targetPoint: 'A' },
      { kind: 'R2', targetPoint: 'B' },
    ],
  },
  {
    id: 'rr2',
    presetId: 'r_r2',
    label: 'R + R2',
    shortLabel: 'R + R2',
    badge: 'Tubos',
    desc: 'Bisagra R en A y libre R2 en B (telescópico).',
    defaultName: 'Hidráulico R + R2',
    joints: [
      { kind: 'R', targetPoint: 'A' },
      { kind: 'R2', targetPoint: 'B' },
    ],
  },
];

const MATRIX_WP_COMBOS = [
  { id: '0', label: '', waypoints: [], descPart: '' },
  {
    id: 'p',
    label: 'P',
    waypoints: [{ role: 'P', moveMode: 'stretch' }],
    descPart: 'Punto separador P.',
  },
  {
    id: 'rint',
    label: 'RINT',
    waypoints: [{ role: 'RINT', moveMode: 'freeze', axisPreset: 'z' }],
    descPart: 'Bisagra interna RINT (1 eje).',
  },
  {
    id: 'rint2',
    label: 'RINT2',
    waypoints: [{ role: 'RINT2', moveMode: 'freeze' }],
    descPart: 'Rótula interna libre RINT2.',
  },
  {
    id: 'print',
    label: 'P + RINT',
    waypoints: [
      { role: 'P', moveMode: 'stretch' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
    ],
    descPart: 'Separador P y bisagra interna RINT.',
  },
  {
    id: 'print2',
    label: 'P + RINT2',
    waypoints: [
      { role: 'P', moveMode: 'stretch' },
      { role: 'RINT2', moveMode: 'freeze' },
    ],
    descPart: 'Separador P y rótula interna RINT2.',
  },
  {
    id: 'rr12',
    label: 'RINT + RINT2',
    waypoints: [
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT2', moveMode: 'freeze' },
    ],
    descPart: 'Bisagra RINT y rótula libre RINT2.',
  },
  {
    id: 'all',
    label: 'P + RINT + RINT2',
    waypoints: [
      { role: 'P', moveMode: 'stretch' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT2', moveMode: 'freeze' },
    ],
    descPart: 'P, RINT y RINT2 en la misma cadena.',
  },
];

function buildPresetTokens(joints = [], waypoints = [], extra = []) {
  const tokens = [];
  for (const j of joints) {
    if (j?.kind) tokens.push(String(j.kind).toLowerCase());
  }
  for (const wp of waypoints) {
    if (wp?.role) tokens.push(String(wp.role).toLowerCase());
    if (wp?.axisPreset) tokens.push(String(wp.axisPreset).toLowerCase());
  }
  if (joints.length === 0) tokens.push('nada');
  for (const ex of extra) {
    if (ex) tokens.push(String(ex).toLowerCase());
  }
  return tokens;
}

const _matrixPresets = [];
let _matrixStationNum = 1;
for (const endPair of MATRIX_END_PAIRS) {
  for (const wpCombo of MATRIX_WP_COMBOS) {
    const stationNum = _matrixStationNum++;
    const hasWp = wpCombo.waypoints.length > 0;
    const isBase = !hasWp;
    const id = isBase ? endPair.presetId : `mx_${endPair.id}_${wpCombo.id}`;
    const label = hasWp
      ? endPair.id === 'none'
        ? wpCombo.label
        : `${endPair.shortLabel} + ${wpCombo.label}`
      : endPair.label;
    const badge = hasWp
      ? endPair.id === 'none'
        ? `${wpCombo.waypoints.length} pt.`
        : `${endPair.shortLabel} · ${wpCombo.waypoints.length} pt.`
      : endPair.badge;
    const desc = hasWp
      ? endPair.id === 'none'
        ? `Sin R/R2 en puntas. Con ${wpCombo.descPart}`
        : `${endPair.desc.replace(/\.$/, '')}. Con ${wpCombo.descPart}`
      : endPair.desc;
    _matrixPresets.push({
      id,
      label,
      badge,
      desc,
      defaultName: hasWp ? `Hidráulico ${label}` : endPair.defaultName,
      joints: endPair.joints.map((j) => ({ ...j })),
      waypoints: wpCombo.waypoints.map((w) => ({ ...w })),
      stationNum,
      group: isBase ? 'base' : 'matrix',
      tokens: buildPresetTokens(
        endPair.joints,
        wpCombo.waypoints,
        endPair.id === 'none' ? ['sin'] : []
      ),
    });
  }
}

const _coreOrder = ['r_r', 'r_r2', 'r2_r2', 'r_none', 'r2_none', 'none'];
const _corePresets = _coreOrder
  .map((id) => _matrixPresets.find((p) => p.id === id))
  .filter(Boolean);
const _comboPresets = _matrixPresets.filter((p) => p.group === 'matrix');

const _specialPresets = [
  {
    id: 'sp_dbl_rint',
    label: 'Doble RINT',
    badge: 'Especial 53',
    desc: 'Cadena articulada con dos bisagras internas RINT (1 eje).',
    defaultName: 'Doble RINT',
    joints: [],
    waypoints: [
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
    ],
    stationNum: 53,
    group: 'special',
    tokens: buildPresetTokens([], [{ role: 'RINT', axisPreset: 'z' }, { role: 'RINT', axisPreset: 'z' }], ['doble', '2']),
  },
  {
    id: 'sp_dbl_rint2',
    label: 'Doble RINT2',
    badge: 'Especial 54',
    desc: 'Cadena con dos rótulas internas libres RINT2 en 3D.',
    defaultName: 'Doble RINT2',
    joints: [],
    waypoints: [
      { role: 'RINT2', moveMode: 'freeze' },
      { role: 'RINT2', moveMode: 'freeze' },
    ],
    stationNum: 54,
    group: 'special',
    tokens: buildPresetTokens([], [{ role: 'RINT2' }, { role: 'RINT2' }], ['doble', '2', '3d']),
  },
  {
    id: 'sp_triple',
    label: 'Brazo Triple (RINT + RINT2 + RINT)',
    badge: 'Especial 55',
    desc: 'Tres articulaciones internas: RINT, RINT2 y RINT.',
    defaultName: 'Brazo Triple',
    joints: [],
    waypoints: [
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT2', moveMode: 'freeze' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
    ],
    stationNum: 55,
    group: 'special',
    tokens: buildPresetTokens(
      [],
      [
        { role: 'RINT', axisPreset: 'z' },
        { role: 'RINT2' },
        { role: 'RINT', axisPreset: 'z' },
      ],
      ['triple', 'brazo']
    ),
  },
  {
    id: 'sp_sep_p_rr2',
    label: 'Separador P (R + R2)',
    badge: 'Especial 56',
    desc: 'Separador P no telescópico con bisagra R y rótula libre R2.',
    defaultName: 'Separador P Completo',
    joints: [
      { kind: 'R', targetPoint: 'A' },
      { kind: 'R2', targetPoint: 'B' },
    ],
    waypoints: [{ role: 'P', moveMode: 'stretch' }],
    stationNum: 56,
    group: 'special',
    tokens: buildPresetTokens(
      [{ kind: 'R' }, { kind: 'R2' }],
      [{ role: 'P' }],
      ['separador', 'completo']
    ),
  },
  {
    id: 'sp_rint_cross',
    label: 'RINT Z + RINT X',
    badge: 'Especial 57',
    desc: 'Dos bisagras RINT con ejes cruzados 90° (tipo cardán).',
    defaultName: 'RINT Ejes Cruzados',
    joints: [],
    waypoints: [
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'x' },
    ],
    stationNum: 57,
    group: 'special',
    tokens: buildPresetTokens(
      [],
      [
        { role: 'RINT', axisPreset: 'z' },
        { role: 'RINT', axisPreset: 'x' },
      ],
      ['cruzados', 'cardan', '90', 'doble']
    ),
  },
  {
    id: 'sp_quad',
    label: 'Súper Brazo (P + RINT Z + RINT2 + RINT X)',
    badge: 'Especial 58',
    desc: 'Cuatro puntos en una sola cadena: P, RINT Z, RINT2 y RINT X.',
    defaultName: 'Súper Brazo 4 Puntos',
    joints: [],
    waypoints: [
      { role: 'P', moveMode: 'stretch' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'z' },
      { role: 'RINT2', moveMode: 'freeze' },
      { role: 'RINT', moveMode: 'freeze', axisPreset: 'x' },
    ],
    stationNum: 58,
    group: 'special',
    tokens: buildPresetTokens(
      [],
      [
        { role: 'P' },
        { role: 'RINT', axisPreset: 'z' },
        { role: 'RINT2' },
        { role: 'RINT', axisPreset: 'x' },
      ],
      ['super', 'brazo', 'quad', '4']
    ),
  },
];

export const HYDRAULIC_PRESETS = [
  ..._corePresets,
  ..._comboPresets,
  ..._specialPresets,
  {
    id: 'empty',
    label: 'Desde cero',
    badge: 'Vacío',
    desc: 'Abrir el asistente en blanco para armarlo a tu gusto.',
    defaultName: null,
    joints: [],
    waypoints: [],
    group: 'empty',
    tokens: [],
  },
];
