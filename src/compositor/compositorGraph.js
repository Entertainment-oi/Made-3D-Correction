export const COMPOSITOR_SOCKET_TYPES = Object.freeze({
  image: { label: 'Imagen', color: '#eab308' },
  color: { label: 'Color', color: '#f59e0b' },
  float: { label: 'Valor', color: '#94a3b8' },
});

export const COMPOSITOR_NODE_CATEGORIES = Object.freeze([
  { id: 'input', label: 'Entrada', color: '#b45309' },
  { id: 'color', label: 'Color', color: '#0369a1' },
  { id: 'filter', label: 'Filtros', color: '#7c3aed' },
  { id: 'output', label: 'Salida', color: '#991b1b' },
]);

export const COMPOSITOR_NODE_DEFS = Object.freeze({
  render_layers: {
    type: 'render_layers',
    category: 'input',
    title: 'Render Layers',
    headerColor: '#b45309',
    singleton: true,
    deletable: false,
    inputs: [],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  composite: {
    type: 'composite',
    category: 'output',
    title: 'Composite',
    headerColor: '#991b1b',
    singleton: true,
    deletable: false,
    inputs: [{ id: 'image', name: 'Imagen', type: 'image', hideInline: true }],
    outputs: [],
    params: [],
  },
  viewer: {
    type: 'viewer',
    category: 'output',
    title: 'Viewer (Previa)',
    headerColor: '#0f766e',
    singleton: true,
    deletable: true,
    inputs: [{ id: 'image', name: 'Imagen', type: 'image', hideInline: true }],
    outputs: [],
    params: [],
  },
  mix_rgb: {
    type: 'mix_rgb',
    category: 'color',
    title: 'Mezclar (Mix)',
    headerColor: '#0369a1',
    inputs: [
      { id: 'a', name: 'Imagen A', type: 'image', hideInline: true },
      { id: 'b', name: 'Imagen / Color B', type: 'color', default: '#f59e0b' },
      { id: 'factor', name: 'Factor', type: 'float', default: 0.35, min: 0, max: 1, step: 0.02 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [
      {
        id: 'blend',
        name: 'Modo',
        type: 'select',
        default: 'mix',
        options: [
          { value: 'mix', label: 'Mezclar (Mix)' },
          { value: 'add', label: 'Sumar (Add)' },
          { value: 'multiply', label: 'Multiplicar' },
          { value: 'screen', label: 'Trama (Screen)' },
          { value: 'overlay', label: 'Superponer (Overlay)' },
        ],
      },
    ],
  },
  color_ramp: {
    type: 'color_ramp',
    category: 'color',
    title: 'Rampa de color',
    headerColor: '#0284c7',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'factor', name: 'Factor', type: 'float', default: 0.65, min: 0, max: 1, step: 0.02 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [
      {
        id: 'interpolation',
        name: 'Suavizado',
        type: 'select',
        default: 'linear',
        options: [
          { value: 'linear', label: 'Lineal' },
          { value: 'constant', label: 'Escalonado' },
        ],
      },
      {
        id: 'stops',
        name: 'Colores',
        type: 'color_ramp',
        default: [
          { pos: 0.0, color: '#0f172a' },
          { pos: 0.5, color: '#7c3aed' },
          { pos: 1.0, color: '#fef08a' },
        ],
      },
    ],
  },
  exposure: {
    type: 'exposure',
    category: 'color',
    title: 'Exposición',
    headerColor: '#0369a1',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'exposure', name: 'Exposición', type: 'float', default: 0, min: -1.5, max: 1.5, step: 0.02 },
      { id: 'gamma', name: 'Gamma', type: 'float', default: 1, min: 0.5, max: 2, step: 0.02 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  brightness_contrast: {
    type: 'brightness_contrast',
    category: 'color',
    title: 'Brillo / Contraste',
    headerColor: '#0369a1',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'brightness', name: 'Brillo', type: 'float', default: 0, min: -0.5, max: 0.5, step: 0.02 },
      { id: 'contrast', name: 'Contraste', type: 'float', default: 0.08, min: -0.5, max: 0.8, step: 0.02 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  hue_saturation: {
    type: 'hue_saturation',
    category: 'color',
    title: 'Tono / Saturación',
    headerColor: '#0284c7',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'hue', name: 'Tono (°)', type: 'float', default: 0, min: -180, max: 180, step: 1 },
      { id: 'saturation', name: 'Saturación', type: 'float', default: 1.08, min: 0, max: 2, step: 0.02 },
      { id: 'value', name: 'Valor', type: 'float', default: 1, min: 0.2, max: 2, step: 0.02 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  color_balance: {
    type: 'color_balance',
    category: 'color',
    title: 'Balance / Tinte',
    headerColor: '#0e7490',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'warmth', name: 'Temperatura', type: 'float', default: 0, min: -1, max: 1, step: 0.05 },
      { id: 'tint', name: 'Tinte', type: 'color', default: '#f59e0b' },
      { id: 'strength', name: 'Fuerza tinte', type: 'float', default: 0, min: 0, max: 0.7, step: 0.02 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  invert: {
    type: 'invert',
    category: 'color',
    title: 'Invertir',
    headerColor: '#0f766e',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'factor', name: 'Factor', type: 'float', default: 1, min: 0, max: 1, step: 0.02 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  glare: {
    type: 'glare',
    category: 'filter',
    title: 'Glare / Bloom',
    headerColor: '#9333ea',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'strength', name: 'Intensidad', type: 'float', default: 0.65, min: 0, max: 2.5, step: 0.05 },
      { id: 'threshold', name: 'Umbral brillo', type: 'float', default: 0.68, min: 0.1, max: 1.4, step: 0.02 },
      { id: 'radius', name: 'Radio', type: 'float', default: 1.15, min: 0.25, max: 2.5, step: 0.05 },
      { id: 'tint', name: 'Color luz', type: 'color', default: '#ffe8b5' },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [
      {
        id: 'mode',
        name: 'Tipo',
        type: 'select',
        default: 'glow',
        options: [
          { value: 'glow', label: 'Fog Glow (Bloom)' },
          { value: 'streaks', label: 'Rayos (Streaks)' },
        ],
      },
    ],
  },
  dof: {
    type: 'dof',
    category: 'filter',
    title: 'Profundidad (DOF)',
    headerColor: '#7e22ce',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'focus', name: 'Enfoque', type: 'float', default: 0.35, min: 0.02, max: 1, step: 0.01 },
      { id: 'aperture', name: 'Apertura', type: 'float', default: 0.5, min: 0, max: 1, step: 0.02 },
      { id: 'range', name: 'Zona nítida', type: 'float', default: 0.18, min: 0.03, max: 0.75, step: 0.01 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  mist: {
    type: 'mist',
    category: 'filter',
    title: 'Niebla (Depth Mist)',
    headerColor: '#6d28d9',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'start', name: 'Inicio', type: 'float', default: 0.22, min: 0, max: 0.9, step: 0.02 },
      { id: 'falloff', name: 'Alcance', type: 'float', default: 0.55, min: 0.05, max: 1, step: 0.02 },
      { id: 'strength', name: 'Opacidad', type: 'float', default: 0.45, min: 0, max: 1, step: 0.02 },
      { id: 'color', name: 'Color', type: 'color', default: '#94a3b8' },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  blur: {
    type: 'blur',
    category: 'filter',
    title: 'Desenfoque',
    headerColor: '#7c3aed',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'size', name: 'Radio (px)', type: 'float', default: 2, min: 0, max: 12, step: 0.25 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  chromatic: {
    type: 'chromatic',
    category: 'filter',
    title: 'Aberración cromática',
    headerColor: '#a21caf',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'amount', name: 'Intensidad', type: 'float', default: 0.35, min: 0, max: 1, step: 0.02 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  vignette: {
    type: 'vignette',
    category: 'filter',
    title: 'Viñeta',
    headerColor: '#6d28d9',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'amount', name: 'Fuerza', type: 'float', default: 0.38, min: 0, max: 1, step: 0.02 },
      { id: 'softness', name: 'Suavidad', type: 'float', default: 0.55, min: 0.1, max: 1, step: 0.02 },
      { id: 'color', name: 'Color', type: 'color', default: '#04060c' },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  film_grain: {
    type: 'film_grain',
    category: 'filter',
    title: 'Grano de cine',
    headerColor: '#5b21b6',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'amount', name: 'Fuerza', type: 'float', default: 0.22, min: 0, max: 1, step: 0.02 },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
  letterbox: {
    type: 'letterbox',
    category: 'filter',
    title: 'Barras de cine',
    headerColor: '#4c1d95',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'ratio', name: 'Altura', type: 'float', default: 0.09, min: 0, max: 0.28, step: 0.01 },
      { id: 'color', name: 'Color', type: 'color', default: '#000000' },
    ],
    outputs: [{ id: 'image', name: 'Imagen', type: 'image' }],
    params: [],
  },
});

export const COMPOSITOR_TEMPLATES = Object.freeze([
  { id: 'cinematic', name: 'Cinematográfico', description: 'Brillo/Contraste, Bloom real por umbral y viñeta' },
  { id: 'dreamy', name: 'Soñador / Glow', description: 'Saturación, Glare Fog Glow y niebla Depth Mist' },
  { id: 'portrait_dof', name: 'Retrato (DOF)', description: 'Profundidad de campo Bokeh real, tono cálido y viñeta' },
  { id: 'cyber', name: 'Cyber Aberration', description: 'Streaks anamórficos, aberración cromática y rampa' },
  { id: 'vintage', name: 'Vintage 35mm', description: 'Balance cálido, grano, viñeta y barras de cine' },
  { id: 'noir', name: 'Noir B/N', description: 'Blanco y negro con contraste marcado y viñeta' },
  { id: 'clean', name: 'Limpio (Base)', description: 'Solo Render Layers conectado a Composite' },
]);

function clamp(v, min, max, fallback = min) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function makeHex(v, fallback) {
  return /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : fallback;
}

export function hexToRgbNorm(hex, fallback = '#000000') {
  const clean = makeHex(hex, fallback).slice(1);
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

export function hexToRgba(hex, alpha = 1) {
  const [r, g, b] = hexToRgbNorm(hex);
  const a = clamp(alpha, 0, 1, 1);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${a.toFixed(3)})`;
}

export function areCompositorSocketsCompatible(fromType, toType) {
  if (!fromType || !toType) return false;
  if (fromType === toType) return true;
  if ((fromType === 'image' && toType === 'color') || (fromType === 'color' && toType === 'image')) {
    return true;
  }
  return false;
}

let _uidSeq = 1;
function makeId(prefix = 'cn') {
  return `${prefix}_${Date.now().toString(36)}_${(_uidSeq++).toString(36)}`;
}

export function createCompositorNodeInstance(type, { id = null, x = 120, y = 80, inputValues = null, params = null } = {}) {
  const def = COMPOSITOR_NODE_DEFS[type];
  if (!def) return null;
  const nextInputs = {};
  for (const inp of def.inputs || []) {
    if (inp.default !== undefined) nextInputs[inp.id] = inp.default;
  }
  if (inputValues && typeof inputValues === 'object') {
    for (const [k, v] of Object.entries(inputValues)) nextInputs[k] = v;
  }
  const nextParams = {};
  for (const p of def.params || []) {
    if (p.default !== undefined) nextParams[p.id] = JSON.parse(JSON.stringify(p.default));
  }
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) nextParams[k] = JSON.parse(JSON.stringify(v));
  }
  return {
    id: id || makeId('cn'),
    type,
    x: Number.isFinite(x) ? Math.round(x) : 120,
    y: Number.isFinite(y) ? Math.round(y) : 80,
    inputValues: nextInputs,
    params: nextParams,
  };
}

export function cloneCompositorGraph(graph) {
  if (!graph || typeof graph !== 'object') {
    return createDefaultCompositorGraph('cinematic');
  }
  const keyframes = {};
  if (graph.keyframes && typeof graph.keyframes === 'object') {
    for (const [key, list] of Object.entries(graph.keyframes)) {
      if (!Array.isArray(list) || !list.length) continue;
      keyframes[key] = list
        .filter((kf) => kf && Number.isFinite(Number(kf.time)) && Number.isFinite(Number(kf.value)))
        .map((kf) => ({ time: Number(kf.time), value: Number(kf.value) }))
        .sort((a, b) => a.time - b.time);
    }
  }
  return {
    version: 2,
    nodes: Array.isArray(graph.nodes)
      ? graph.nodes.map((n) => ({
          id: String(n.id),
          type: String(n.type),
          x: Number.isFinite(n.x) ? n.x : 120,
          y: Number.isFinite(n.y) ? n.y : 80,
          inputValues: n.inputValues ? JSON.parse(JSON.stringify(n.inputValues)) : {},
          params: n.params ? JSON.parse(JSON.stringify(n.params)) : {},
        }))
      : [],
    links: Array.isArray(graph.links)
      ? graph.links.map((l) => ({
          id: String(l.id),
          fromNode: String(l.fromNode),
          fromSocket: String(l.fromSocket),
          toNode: String(l.toNode),
          toSocket: String(l.toSocket),
        }))
      : [],
    keyframes,
  };
}

export function createDefaultCompositorGraph(templateId = 'cinematic') {
  const rl = createCompositorNodeInstance('render_layers', { id: 'c_in', x: 36, y: 120 });
  const out = createCompositorNodeInstance('composite', { id: 'c_out', x: 960, y: 120 });

  if (templateId === 'clean') {
    out.x = 400;
    return {
      version: 2,
      nodes: [rl, out],
      links: [{ id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' }],
      keyframes: {},
    };
  }

  if (templateId === 'dreamy') {
    const hsv = createCompositorNodeInstance('hue_saturation', {
      id: 'c_hsv', x: 260, y: 70, inputValues: { hue: 0, saturation: 1.2, value: 1.04 },
    });
    const glare = createCompositorNodeInstance('glare', {
      id: 'c_glare', x: 520, y: 70, inputValues: { strength: 0.9, threshold: 0.58, radius: 1.35, tint: '#ffe6b8' }, params: { mode: 'glow' },
    });
    const mist = createCompositorNodeInstance('mist', {
      id: 'c_mist', x: 780, y: 80, inputValues: { start: 0.28, falloff: 0.65, strength: 0.28, color: '#cbd5f5' },
    });
    out.x = 1040;
    return {
      version: 2,
      nodes: [rl, hsv, glare, mist, out],
      links: [
        { id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_hsv', toSocket: 'image' },
        { id: 'cl_2', fromNode: 'c_hsv', fromSocket: 'image', toNode: 'c_glare', toSocket: 'image' },
        { id: 'cl_3', fromNode: 'c_glare', fromSocket: 'image', toNode: 'c_mist', toSocket: 'image' },
        { id: 'cl_4', fromNode: 'c_mist', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' },
      ],
      keyframes: {},
    };
  }

  if (templateId === 'portrait_dof') {
    const dof = createCompositorNodeInstance('dof', {
      id: 'c_dof', x: 260, y: 80, inputValues: { focus: 0.34, aperture: 0.62, range: 0.16 },
    });
    const bal = createCompositorNodeInstance('color_balance', {
      id: 'c_bal', x: 520, y: 70, inputValues: { warmth: 0.22, tint: '#f59e0b', strength: 0.08 },
    });
    const vig = createCompositorNodeInstance('vignette', {
      id: 'c_vig', x: 780, y: 70, inputValues: { amount: 0.42, softness: 0.62, color: '#0b0705' },
    });
    out.x = 1040;
    return {
      version: 2,
      nodes: [rl, dof, bal, vig, out],
      links: [
        { id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_dof', toSocket: 'image' },
        { id: 'cl_2', fromNode: 'c_dof', fromSocket: 'image', toNode: 'c_bal', toSocket: 'image' },
        { id: 'cl_3', fromNode: 'c_bal', fromSocket: 'image', toNode: 'c_vig', toSocket: 'image' },
        { id: 'cl_4', fromNode: 'c_vig', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' },
      ],
      keyframes: {},
    };
  }

  if (templateId === 'cyber') {
    const ramp = createCompositorNodeInstance('color_ramp', {
      id: 'c_ramp',
      x: 250,
      y: 60,
      inputValues: { factor: 0.26 },
      params: {
        interpolation: 'linear',
        stops: [
          { pos: 0.0, color: '#0f172a' },
          { pos: 0.55, color: '#7c3aed' },
          { pos: 1.0, color: '#22d3ee' },
        ],
      },
    });
    const glare = createCompositorNodeInstance('glare', {
      id: 'c_glare', x: 520, y: 70, inputValues: { strength: 1.1, threshold: 0.55, radius: 1.5, tint: '#a5f3fc' }, params: { mode: 'streaks' },
    });
    const chr = createCompositorNodeInstance('chromatic', {
      id: 'c_chr', x: 780, y: 90, inputValues: { amount: 0.45 },
    });
    out.x = 1040;
    return {
      version: 2,
      nodes: [rl, ramp, glare, chr, out],
      links: [
        { id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_ramp', toSocket: 'image' },
        { id: 'cl_2', fromNode: 'c_ramp', fromSocket: 'image', toNode: 'c_glare', toSocket: 'image' },
        { id: 'cl_3', fromNode: 'c_glare', fromSocket: 'image', toNode: 'c_chr', toSocket: 'image' },
        { id: 'cl_4', fromNode: 'c_chr', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' },
      ],
      keyframes: {},
    };
  }

  if (templateId === 'vintage') {
    const bal = createCompositorNodeInstance('color_balance', {
      id: 'c_bal', x: 240, y: 70, inputValues: { warmth: 0.42, tint: '#d97706', strength: 0.14 },
    });
    const grain = createCompositorNodeInstance('film_grain', {
      id: 'c_grain', x: 490, y: 90, inputValues: { amount: 0.3 },
    });
    const vig = createCompositorNodeInstance('vignette', {
      id: 'c_vig', x: 720, y: 70, inputValues: { amount: 0.55, softness: 0.52, color: '#110a05' },
    });
    const bars = createCompositorNodeInstance('letterbox', {
      id: 'c_bars', x: 960, y: 80, inputValues: { ratio: 0.1, color: '#000000' },
    });
    out.x = 1210;
    return {
      version: 2,
      nodes: [rl, bal, grain, vig, bars, out],
      links: [
        { id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_bal', toSocket: 'image' },
        { id: 'cl_2', fromNode: 'c_bal', fromSocket: 'image', toNode: 'c_grain', toSocket: 'image' },
        { id: 'cl_3', fromNode: 'c_grain', fromSocket: 'image', toNode: 'c_vig', toSocket: 'image' },
        { id: 'cl_4', fromNode: 'c_vig', fromSocket: 'image', toNode: 'c_bars', toSocket: 'image' },
        { id: 'cl_5', fromNode: 'c_bars', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' },
      ],
      keyframes: {},
    };
  }

  if (templateId === 'noir') {
    const hsv = createCompositorNodeInstance('hue_saturation', {
      id: 'c_hsv', x: 260, y: 80, inputValues: { hue: 0, saturation: 0, value: 1.02 },
    });
    const bc = createCompositorNodeInstance('brightness_contrast', {
      id: 'c_bc', x: 520, y: 90, inputValues: { brightness: -0.02, contrast: 0.34 },
    });
    const vig = createCompositorNodeInstance('vignette', {
      id: 'c_vig', x: 780, y: 80, inputValues: { amount: 0.65, softness: 0.5, color: '#020308' },
    });
    out.x = 1040;
    return {
      version: 2,
      nodes: [rl, hsv, bc, vig, out],
      links: [
        { id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_hsv', toSocket: 'image' },
        { id: 'cl_2', fromNode: 'c_hsv', fromSocket: 'image', toNode: 'c_bc', toSocket: 'image' },
        { id: 'cl_3', fromNode: 'c_bc', fromSocket: 'image', toNode: 'c_vig', toSocket: 'image' },
        { id: 'cl_4', fromNode: 'c_vig', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' },
      ],
      keyframes: {},
    };
  }

  // Default: 'cinematic'
  const bc = createCompositorNodeInstance('brightness_contrast', {
    id: 'c_bc', x: 260, y: 90, inputValues: { brightness: 0.02, contrast: 0.1 },
  });
  const glare = createCompositorNodeInstance('glare', {
    id: 'c_glare', x: 520, y: 70, inputValues: { strength: 0.52, threshold: 0.72, radius: 1.05, tint: '#fff0cc' }, params: { mode: 'glow' },
  });
  const vig = createCompositorNodeInstance('vignette', {
    id: 'c_vig', x: 790, y: 80, inputValues: { amount: 0.36, softness: 0.58, color: '#04060c' },
  });
  out.x = 1050;
  return {
    version: 2,
    nodes: [rl, bc, glare, vig, out],
    links: [
      { id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_bc', toSocket: 'image' },
      { id: 'cl_2', fromNode: 'c_bc', fromSocket: 'image', toNode: 'c_glare', toSocket: 'image' },
      { id: 'cl_3', fromNode: 'c_glare', fromSocket: 'image', toNode: 'c_vig', toSocket: 'image' },
      { id: 'cl_4', fromNode: 'c_vig', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' },
    ],
    keyframes: {},
  };
}

// ============================================================
// KEYFRAME ANIMATION HELPERS
// ============================================================

export function compositorKeyframeKey(nodeId, socketId) {
  return `${nodeId}:${socketId}`;
}

export function setCompositorKeyframe(graph, time, nodeId, socketId, value) {
  if (!graph || !nodeId || !socketId) return false;
  const t = Math.max(0, Number(time) || 0);
  const v = Number(value);
  if (!Number.isFinite(v)) return false;
  if (!graph.keyframes || typeof graph.keyframes !== 'object') graph.keyframes = {};
  const key = compositorKeyframeKey(nodeId, socketId);
  const list = Array.isArray(graph.keyframes[key]) ? graph.keyframes[key] : [];
  const idx = list.findIndex((kf) => Math.abs(kf.time - t) < 0.015);
  if (idx >= 0) list[idx] = { time: Number(t.toFixed(3)), value: v };
  else list.push({ time: Number(t.toFixed(3)), value: v });
  list.sort((a, b) => a.time - b.time);
  graph.keyframes[key] = list;
  return true;
}

export function removeCompositorKeyframeAt(graph, time, nodeId, socketId = null) {
  if (!graph?.keyframes) return 0;
  const t = Math.max(0, Number(time) || 0);
  let removed = 0;
  for (const [key, list] of Object.entries(graph.keyframes)) {
    if (!Array.isArray(list)) continue;
    if (nodeId && socketId && key !== compositorKeyframeKey(nodeId, socketId)) continue;
    if (nodeId && !socketId && !key.startsWith(`${nodeId}:`)) continue;
    const next = list.filter((kf) => Math.abs(kf.time - t) >= 0.015);
    removed += list.length - next.length;
    if (next.length) graph.keyframes[key] = next;
    else delete graph.keyframes[key];
  }
  return removed;
}

export function listCompositorKeyframeTimes(graph) {
  if (!graph?.keyframes) return [];
  const set = new Set();
  for (const list of Object.values(graph.keyframes)) {
    if (!Array.isArray(list)) continue;
    for (const kf of list) {
      if (Number.isFinite(kf?.time)) set.add(Number(kf.time.toFixed(3)));
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function sampleKeyframeTrack(list, time) {
  if (!Array.isArray(list) || !list.length) return undefined;
  const t = Number(time) || 0;
  if (t <= list[0].time) return list[0].value;
  if (t >= list[list.length - 1].time) return list[list.length - 1].value;
  for (let i = 0; i < list.length - 1; i++) {
    const a = list[i];
    const b = list[i + 1];
    if (t >= a.time && t <= b.time) {
      const span = b.time - a.time;
      const k = span > 1e-6 ? (t - a.time) / span : 0;
      return a.value + (b.value - a.value) * k;
    }
  }
  return list[list.length - 1].value;
}

export function getCompositorKeyframeCount(graph) {
  if (!graph?.keyframes) return 0;
  let total = 0;
  for (const list of Object.values(graph.keyframes)) {
    if (Array.isArray(list)) total += list.length;
  }
  return total;
}

export function getSampledNodeInputValue(graph, node, socketId, time = null) {
  const base = node?.inputValues?.[socketId];
  if (time === null || time === undefined || !graph?.keyframes) return base;
  const track = graph.keyframes[compositorKeyframeKey(node.id, socketId)];
  const sampled = sampleKeyframeTrack(track, time);
  return sampled !== undefined ? sampled : base;
}

// ============================================================
// GRAPH EVALUATION (REAL WEBGL2 UNIFORMS + CSS FALLBACK)
// ============================================================

const BLEND_MODE_MAP = {
  mix: 0,
  add: 1,
  multiply: 2,
  screen: 3,
  overlay: 4,
};

export function createEmptyGpuParams() {
  return {
    enabled: false,
    exposure: 1.0,
    gamma: 1.0,
    brightness: 1.0,
    contrast: 1.0,
    hueRad: 0.0,
    saturation: 1.0,
    value: 1.0,
    warmth: 0.0,
    tintColor: [1, 1, 1],
    tintStrength: 0.0,
    invert: 0.0,
    blurSize: 0.0,
    bloomStrength: 0.0,
    bloomThreshold: 0.72,
    bloomRadius: 1.0,
    bloomTint: [1, 0.94, 0.82],
    bloomStreaks: 0.0,
    dofFocus: 0.35,
    dofAperture: 0.0,
    dofRange: 0.18,
    mistStart: 0.25,
    mistFalloff: 0.55,
    mistStrength: 0.0,
    mistColor: [0.58, 0.64, 0.72],
    chromatic: 0.0,
    vignetteAmount: 0.0,
    vignetteSoftness: 0.55,
    vignetteColor: [0.015, 0.024, 0.047],
    grain: 0.0,
    letterboxRatio: 0.0,
    letterboxColor: [0, 0, 0],
    mixMode: 0,
    mixFactor: 0.0,
    mixColor: [1, 1, 1],
    mixUsesBranch: false,
    rampFactor: 0.0,
    rampConstant: 0.0,
    rampCount: 0,
    rampPos: new Float32Array([0, 0.5, 1, 1, 1, 1]),
    rampColors: new Float32Array([0, 0, 0, 0.5, 0.5, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
  };
}

/**
 * Evaluates a Compositor node graph backward from either `viewer` (when requested and connected)
 * or `composite`. Returns both GPU WebGL2 uniforms (`gpu`) and CSS fallback fields.
 */
export function evaluateCompositorGraph(graph, { useViewer = false, time = null } = {}) {
  const gpu = createEmptyGpuParams();
  const result = {
    connected: false,
    targetNode: 'composite',
    filter: 'none',
    vignette: null,
    glare: null,
    tint: null,
    grain: 0,
    chromatic: 0,
    letterbox: null,
    dof: null,
    mist: null,
    nodeCount: Array.isArray(graph?.nodes) ? graph.nodes.length : 0,
    activeCount: 0,
    keyframeCount: getCompositorKeyframeCount(graph),
    warnings: [],
    gpu,
  };

  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const links = Array.isArray(graph?.links) ? graph.links : [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const incoming = new Map();
  for (const l of links) incoming.set(`${l.toNode}:${l.toSocket}`, l);

  let outNode = null;
  if (useViewer) {
    const vNode = nodes.find((n) => n.type === 'viewer');
    if (vNode && incoming.has(`${vNode.id}:image`)) {
      outNode = vNode;
      result.targetNode = 'viewer';
    }
  }
  if (!outNode) {
    outNode = nodes.find((n) => n.type === 'composite');
    result.targetNode = 'composite';
  }
  if (!outNode) {
    result.warnings.push('Falta el nodo Composite');
    return result;
  }

  const outLink = incoming.get(`${outNode.id}:image`);
  if (!outLink) {
    result.warnings.push('Conecta una imagen a Composite');
    return result;
  }

  // Build main chain backward from output (following `a` for mix_rgb, `image` for others)
  const chain = [];
  const visited = new Set([outNode.id]);
  let curLink = outLink;
  let reachedSource = false;

  while (curLink) {
    const src = byId.get(curLink.fromNode);
    if (!src) break;
    if (visited.has(src.id)) {
      result.warnings.push('Ciclo detectado en el grafo');
      break;
    }
    visited.add(src.id);
    if (src.type === 'render_layers') {
      reachedSource = true;
      break;
    }
    chain.push(src);
    const nextSock = src.type === 'mix_rgb' ? 'a' : 'image';
    curLink = incoming.get(`${src.id}:${nextSock}`) || null;
  }

  if (!reachedSource) {
    result.warnings.push('La cadena no viene de Render Layers');
    return result;
  }

  chain.reverse();
  result.connected = true;
  result.activeCount = chain.length;
  gpu.enabled = true;

  const filters = [];
  for (const n of chain) {
    const iv = (sid, fallback) => {
      const v = getSampledNodeInputValue(graph, n, sid, time);
      return v !== undefined ? v : fallback;
    };
    const pr = n.params || {};

    if (n.type === 'exposure') {
      const exp = clamp(iv('exposure', 0), -1.5, 1.5, 0);
      const gamma = clamp(iv('gamma', 1), 0.5, 2, 1);
      const bright = Math.pow(2, exp);
      gpu.exposure *= bright;
      gpu.gamma *= gamma;
      if (Math.abs(bright - 1) > 0.005) filters.push(`brightness(${bright.toFixed(3)})`);
    } else if (n.type === 'brightness_contrast') {
      const b = clamp(iv('brightness', 0), -0.5, 0.5, 0);
      const c = clamp(iv('contrast', 0), -0.5, 0.8, 0);
      gpu.brightness *= 1 + b;
      gpu.contrast *= 1 + c;
      if (Math.abs(b) > 0.005) filters.push(`brightness(${(1 + b).toFixed(3)})`);
      if (Math.abs(c) > 0.005) filters.push(`contrast(${(1 + c).toFixed(3)})`);
    } else if (n.type === 'hue_saturation') {
      const hue = clamp(iv('hue', 0), -180, 180, 0);
      const sat = clamp(iv('saturation', 1), 0, 2, 1);
      const val = clamp(iv('value', 1), 0.2, 2, 1);
      gpu.hueRad += (hue * Math.PI) / 180;
      gpu.saturation *= sat;
      gpu.value *= val;
      if (Math.abs(hue) > 0.5) filters.push(`hue-rotate(${Math.round(hue)}deg)`);
      if (Math.abs(sat - 1) > 0.005) filters.push(`saturate(${sat.toFixed(3)})`);
      if (Math.abs(val - 1) > 0.005) filters.push(`brightness(${val.toFixed(3)})`);
    } else if (n.type === 'color_balance') {
      const w = clamp(iv('warmth', 0), -1, 1, 0);
      const strength = clamp(iv('strength', 0), 0, 0.7, 0);
      const hex = makeHex(iv('tint', '#f59e0b'), '#f59e0b');
      gpu.warmth = clamp(gpu.warmth + w, -1, 1, 0);
      if (strength > 0.005) {
        gpu.tintColor = hexToRgbNorm(hex);
        gpu.tintStrength = Math.min(0.7, gpu.tintStrength + strength);
        result.tint = { color: hex, strength: gpu.tintStrength };
      }
      if (w > 0.01) filters.push(`sepia(${Math.min(0.55, w * 0.48).toFixed(3)})`);
      else if (w < -0.01) filters.push(`hue-rotate(${(w * 20).toFixed(1)}deg)`);
    } else if (n.type === 'mix_rgb') {
      const fac = clamp(iv('factor', 0.35), 0, 1, 0);
      const bLink = incoming.get(`${n.id}:b`);
      const blend = pr.blend in BLEND_MODE_MAP ? pr.blend : 'mix';
      gpu.mixMode = BLEND_MODE_MAP[blend];
      gpu.mixFactor = fac;
      gpu.mixUsesBranch = Boolean(bLink);
      const hex = makeHex(iv('b', '#f59e0b'), '#f59e0b');
      gpu.mixColor = hexToRgbNorm(hex);
    } else if (n.type === 'color_ramp') {
      const fac = clamp(iv('factor', 0.65), 0, 1, 0);
      const rawStops = Array.isArray(pr.stops) && pr.stops.length >= 2
        ? [...pr.stops].sort((a, b) => (Number(a.pos) || 0) - (Number(b.pos) || 0)).slice(0, 6)
        : [
            { pos: 0, color: '#0f172a' },
            { pos: 1, color: '#fef08a' },
          ];
      gpu.rampFactor = fac;
      gpu.rampConstant = pr.interpolation === 'constant' ? 1.0 : 0.0;
      gpu.rampCount = rawStops.length;
      for (let i = 0; i < 6; i++) {
        const s = rawStops[Math.min(i, rawStops.length - 1)];
        gpu.rampPos[i] = clamp(s.pos, 0, 1, 0);
        const rgb = hexToRgbNorm(s.color, '#ffffff');
        gpu.rampColors[i * 3] = rgb[0];
        gpu.rampColors[i * 3 + 1] = rgb[1];
        gpu.rampColors[i * 3 + 2] = rgb[2];
      }
    } else if (n.type === 'invert') {
      const fac = clamp(iv('factor', 1), 0, 1, 1);
      gpu.invert = Math.max(gpu.invert, fac);
      if (fac > 0.005) filters.push(`invert(${fac.toFixed(3)})`);
    } else if (n.type === 'blur') {
      const sz = clamp(iv('size', 0), 0, 12, 0);
      gpu.blurSize = Math.max(gpu.blurSize, sz);
      if (sz > 0.05) filters.push(`blur(${sz.toFixed(2)}px)`);
    } else if (n.type === 'glare') {
      const str = clamp(iv('strength', 0), 0, 2.5, 0);
      const thr = clamp(iv('threshold', 0.68), 0.1, 1.4, 0.68);
      const rad = clamp(iv('radius', 1.1), 0.25, 2.5, 1.1);
      const hex = makeHex(iv('tint', '#ffe8b5'), '#ffe8b5');
      if (str > 0.01) {
        gpu.bloomStrength = Math.min(2.5, gpu.bloomStrength + str);
        gpu.bloomThreshold = Math.min(gpu.bloomThreshold, thr);
        gpu.bloomRadius = Math.max(gpu.bloomRadius, rad);
        gpu.bloomTint = hexToRgbNorm(hex);
        gpu.bloomStreaks = pr.mode === 'streaks' ? 1.0 : 0.0;
        result.glare = { strength: gpu.bloomStrength, threshold: thr, radius: rad, tint: hex, mode: pr.mode === 'streaks' ? 'streaks' : 'glow' };
      }
    } else if (n.type === 'dof') {
      const focus = clamp(iv('focus', 0.35), 0.02, 1, 0.35);
      const aperture = clamp(iv('aperture', 0.5), 0, 1, 0);
      const range = clamp(iv('range', 0.18), 0.03, 0.75, 0.18);
      if (aperture > 0.01) {
        gpu.dofFocus = focus;
        gpu.dofAperture = Math.max(gpu.dofAperture, aperture);
        gpu.dofRange = range;
        result.dof = { focus, aperture, range };
      }
    } else if (n.type === 'mist') {
      const start = clamp(iv('start', 0.22), 0, 0.9, 0.22);
      const falloff = clamp(iv('falloff', 0.55), 0.05, 1, 0.55);
      const strength = clamp(iv('strength', 0.45), 0, 1, 0);
      const hex = makeHex(iv('color', '#94a3b8'), '#94a3b8');
      if (strength > 0.01) {
        gpu.mistStart = start;
        gpu.mistFalloff = falloff;
        gpu.mistStrength = Math.min(1, gpu.mistStrength + strength);
        gpu.mistColor = hexToRgbNorm(hex);
        result.mist = { start, falloff, strength: gpu.mistStrength, color: hex };
      }
    } else if (n.type === 'chromatic') {
      const amt = clamp(iv('amount', 0), 0, 1, 0);
      gpu.chromatic = Math.min(1, gpu.chromatic + amt);
      result.chromatic = gpu.chromatic;
    } else if (n.type === 'vignette') {
      const amt = clamp(iv('amount', 0), 0, 1, 0);
      if (amt > 0.01) {
        const soft = clamp(iv('softness', 0.55), 0.1, 1, 0.55);
        const hex = makeHex(iv('color', '#04060c'), '#04060c');
        gpu.vignetteAmount = Math.min(1, gpu.vignetteAmount + amt);
        gpu.vignetteSoftness = soft;
        gpu.vignetteColor = hexToRgbNorm(hex);
        result.vignette = { amount: gpu.vignetteAmount, softness: soft, color: hex };
      }
    } else if (n.type === 'film_grain') {
      const amt = clamp(iv('amount', 0), 0, 1, 0);
      gpu.grain = Math.min(1, gpu.grain + amt);
      result.grain = gpu.grain;
    } else if (n.type === 'letterbox') {
      const ratio = clamp(iv('ratio', 0), 0, 0.28, 0);
      if (ratio > 0.005) {
        const hex = makeHex(iv('color', '#000000'), '#000000');
        gpu.letterboxRatio = Math.max(gpu.letterboxRatio, ratio);
        gpu.letterboxColor = hexToRgbNorm(hex);
        result.letterbox = { ratio: gpu.letterboxRatio, color: hex };
      }
    }
  }

  result.filter = filters.length ? filters.join(' ') : 'none';
  return result;
}
