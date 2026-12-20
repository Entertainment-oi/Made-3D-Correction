export const COMPOSITOR_SOCKET_TYPES = Object.freeze({
  image: { label: 'Imagen', color: '#eab308' },
  color: { label: 'Color', color: '#f59e0b' },
  float: { label: 'Valor', color: '#94a3b8' },
});

export const COMPOSITOR_NODE_CATEGORIES = Object.freeze([
  { id: 'input', label: 'Entrada', color: '#b45309' },
  { id: 'color', label: 'Color', color: '#0369a1' },
  { id: 'filter', label: 'Filtros', color: '#7c3aed' },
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
  exposure: {
    type: 'exposure',
    category: 'color',
    title: 'Exposición',
    headerColor: '#0369a1',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'exposure', name: 'Exposición', type: 'float', default: 0, min: -1, max: 1, step: 0.02 },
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
      { id: 'contrast', name: 'Contraste', type: 'float', default: 0.06, min: -0.5, max: 0.8, step: 0.02 },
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
      { id: 'strength', name: 'Fuerza tinte', type: 'float', default: 0, min: 0, max: 0.6, step: 0.02 },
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
  glare: {
    type: 'glare',
    category: 'filter',
    title: 'Glare / Bloom',
    headerColor: '#9333ea',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'strength', name: 'Intensidad', type: 'float', default: 0.4, min: 0, max: 1.5, step: 0.02 },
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
          { value: 'glow', label: 'Fog Glow (Halo)' },
          { value: 'streaks', label: 'Rayos (Streaks)' },
        ],
      },
    ],
  },
  vignette: {
    type: 'vignette',
    category: 'filter',
    title: 'Viñeta',
    headerColor: '#6d28d9',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'amount', name: 'Fuerza', type: 'float', default: 0.35, min: 0, max: 1, step: 0.02 },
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
  chromatic: {
    type: 'chromatic',
    category: 'filter',
    title: 'Aberración cromática',
    headerColor: '#a21caf',
    inputs: [
      { id: 'image', name: 'Imagen', type: 'image', hideInline: true },
      { id: 'amount', name: 'Intensidad', type: 'float', default: 0.3, min: 0, max: 1, step: 0.02 },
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
  { id: 'cinematic', name: 'Cinematográfico', description: 'Brillo/Contraste suave, tono cálido y viñeta' },
  { id: 'dreamy', name: 'Soñador / Glow', description: 'Saturación rica con halo luminoso Glare' },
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

export function hexToRgba(hex, alpha = 1) {
  const clean = makeHex(hex, '#000000').slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const a = clamp(alpha, 0, 1, 1);
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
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
    for (const [k, v] of Object.entries(inputValues)) {
      nextInputs[k] = v;
    }
  }
  const nextParams = {};
  for (const p of def.params || []) {
    if (p.default !== undefined) nextParams[p.id] = p.default;
  }
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      nextParams[k] = v;
    }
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
  return {
    version: 1,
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
  };
}

export function createDefaultCompositorGraph(templateId = 'cinematic') {
  const rl = createCompositorNodeInstance('render_layers', { id: 'c_in', x: 36, y: 120 });
  const out = createCompositorNodeInstance('composite', { id: 'c_out', x: 900, y: 120 });

  if (templateId === 'clean') {
    out.x = 400;
    return {
      version: 1,
      nodes: [rl, out],
      links: [{ id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' }],
    };
  }

  if (templateId === 'dreamy') {
    const hsv = createCompositorNodeInstance('hue_saturation', {
      id: 'c_hsv',
      x: 280,
      y: 80,
      inputValues: { hue: 0, saturation: 1.24, value: 1.04 },
    });
    const glare = createCompositorNodeInstance('glare', {
      id: 'c_glare',
      x: 560,
      y: 90,
      inputValues: { strength: 0.55, tint: '#ffe6b8' },
      params: { mode: 'glow' },
    });
    out.x = 840;
    return {
      version: 1,
      nodes: [rl, hsv, glare, out],
      links: [
        { id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_hsv', toSocket: 'image' },
        { id: 'cl_2', fromNode: 'c_hsv', fromSocket: 'image', toNode: 'c_glare', toSocket: 'image' },
        { id: 'cl_3', fromNode: 'c_glare', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' },
      ],
    };
  }

  if (templateId === 'vintage') {
    const bal = createCompositorNodeInstance('color_balance', {
      id: 'c_bal',
      x: 240,
      y: 70,
      inputValues: { warmth: 0.42, tint: '#d97706', strength: 0.14 },
    });
    const grain = createCompositorNodeInstance('film_grain', {
      id: 'c_grain',
      x: 490,
      y: 90,
      inputValues: { amount: 0.3 },
    });
    const vig = createCompositorNodeInstance('vignette', {
      id: 'c_vig',
      x: 720,
      y: 70,
      inputValues: { amount: 0.55, softness: 0.52, color: '#110a05' },
    });
    const bars = createCompositorNodeInstance('letterbox', {
      id: 'c_bars',
      x: 960,
      y: 80,
      inputValues: { ratio: 0.1, color: '#000000' },
    });
    out.x = 1210;
    return {
      version: 1,
      nodes: [rl, bal, grain, vig, bars, out],
      links: [
        { id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_bal', toSocket: 'image' },
        { id: 'cl_2', fromNode: 'c_bal', fromSocket: 'image', toNode: 'c_grain', toSocket: 'image' },
        { id: 'cl_3', fromNode: 'c_grain', fromSocket: 'image', toNode: 'c_vig', toSocket: 'image' },
        { id: 'cl_4', fromNode: 'c_vig', fromSocket: 'image', toNode: 'c_bars', toSocket: 'image' },
        { id: 'cl_5', fromNode: 'c_bars', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' },
      ],
    };
  }

  if (templateId === 'noir') {
    const hsv = createCompositorNodeInstance('hue_saturation', {
      id: 'c_hsv',
      x: 260,
      y: 80,
      inputValues: { hue: 0, saturation: 0, value: 1.02 },
    });
    const bc = createCompositorNodeInstance('brightness_contrast', {
      id: 'c_bc',
      x: 520,
      y: 90,
      inputValues: { brightness: -0.02, contrast: 0.34 },
    });
    const vig = createCompositorNodeInstance('vignette', {
      id: 'c_vig',
      x: 780,
      y: 80,
      inputValues: { amount: 0.65, softness: 0.5, color: '#020308' },
    });
    out.x = 1040;
    return {
      version: 1,
      nodes: [rl, hsv, bc, vig, out],
      links: [
        { id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_hsv', toSocket: 'image' },
        { id: 'cl_2', fromNode: 'c_hsv', fromSocket: 'image', toNode: 'c_bc', toSocket: 'image' },
        { id: 'cl_3', fromNode: 'c_bc', fromSocket: 'image', toNode: 'c_vig', toSocket: 'image' },
        { id: 'cl_4', fromNode: 'c_vig', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' },
      ],
    };
  }

  // Default: 'cinematic'
  const bc = createCompositorNodeInstance('brightness_contrast', {
    id: 'c_bc',
    x: 260,
    y: 90,
    inputValues: { brightness: 0.02, contrast: 0.1 },
  });
  const vig = createCompositorNodeInstance('vignette', {
    id: 'c_vig',
    x: 540,
    y: 80,
    inputValues: { amount: 0.38, softness: 0.58, color: '#04060c' },
  });
  out.x = 820;
  return {
    version: 1,
    nodes: [rl, bc, vig, out],
    links: [
      { id: 'cl_1', fromNode: 'c_in', fromSocket: 'image', toNode: 'c_bc', toSocket: 'image' },
      { id: 'cl_2', fromNode: 'c_bc', fromSocket: 'image', toNode: 'c_vig', toSocket: 'image' },
      { id: 'cl_3', fromNode: 'c_vig', fromSocket: 'image', toNode: 'c_out', toSocket: 'image' },
    ],
  };
}

/**
 * Evaluates a Compositor node graph backward from the `composite` output node
 * and produces a real-time CSS filter chain + lightweight GPU overlay config.
 */
export function evaluateCompositorGraph(graph) {
  const result = {
    connected: false,
    filter: 'none',
    vignette: null,
    glare: null,
    tint: null,
    grain: 0,
    chromatic: 0,
    letterbox: null,
    nodeCount: Array.isArray(graph?.nodes) ? graph.nodes.length : 0,
    activeCount: 0,
    warnings: [],
  };

  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const links = Array.isArray(graph?.links) ? graph.links : [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const incoming = new Map();
  for (const l of links) {
    incoming.set(`${l.toNode}:${l.toSocket}`, l);
  }

  const outNode = nodes.find((n) => n.type === 'composite');
  if (!outNode) {
    result.warnings.push('Falta el nodo Composite');
    return result;
  }

  const outLink = incoming.get(`${outNode.id}:image`);
  if (!outLink) {
    result.warnings.push('Conecta una imagen a Composite');
    return result;
  }

  // Build forward chain from Render Layers (or chain start) to Composite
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
    curLink = incoming.get(`${src.id}:image`) || null;
  }

  if (!reachedSource) {
    result.warnings.push('La cadena no viene de Render Layers');
    return result;
  }

  chain.reverse();
  result.connected = true;
  result.activeCount = chain.length;

  const filters = [];
  for (const n of chain) {
    const iv = n.inputValues || {};
    const pr = n.params || {};
    if (n.type === 'exposure') {
      const exp = clamp(iv.exposure, -1, 1, 0);
      const gamma = clamp(iv.gamma, 0.5, 2, 1);
      const bright = Math.pow(2, exp) * Math.pow(1, 1 / gamma);
      const cAdj = 1 + (gamma - 1) * 0.25;
      if (Math.abs(bright - 1) > 0.005) filters.push(`brightness(${bright.toFixed(3)})`);
      if (Math.abs(cAdj - 1) > 0.005) filters.push(`contrast(${cAdj.toFixed(3)})`);
    } else if (n.type === 'brightness_contrast') {
      const b = clamp(iv.brightness, -0.5, 0.5, 0);
      const c = clamp(iv.contrast, -0.5, 0.8, 0);
      if (Math.abs(b) > 0.005) filters.push(`brightness(${(1 + b).toFixed(3)})`);
      if (Math.abs(c) > 0.005) filters.push(`contrast(${(1 + c).toFixed(3)})`);
    } else if (n.type === 'hue_saturation') {
      const hue = clamp(iv.hue, -180, 180, 0);
      const sat = clamp(iv.saturation, 0, 2, 1);
      const val = clamp(iv.value, 0.2, 2, 1);
      if (Math.abs(hue) > 0.5) filters.push(`hue-rotate(${Math.round(hue)}deg)`);
      if (Math.abs(sat - 1) > 0.005) filters.push(`saturate(${sat.toFixed(3)})`);
      if (Math.abs(val - 1) > 0.005) filters.push(`brightness(${val.toFixed(3)})`);
    } else if (n.type === 'color_balance') {
      const w = clamp(iv.warmth, -1, 1, 0);
      if (w > 0.01) filters.push(`sepia(${Math.min(0.55, w * 0.48).toFixed(3)})`);
      else if (w < -0.01) filters.push(`hue-rotate(${(w * 20).toFixed(1)}deg)`);
      const strength = clamp(iv.strength, 0, 0.6, 0);
      if (strength > 0.01) {
        result.tint = {
          color: makeHex(iv.tint, '#f59e0b'),
          strength: Math.min(0.6, (result.tint?.strength || 0) + strength),
        };
      }
    } else if (n.type === 'invert') {
      const fac = clamp(iv.factor, 0, 1, 1);
      if (fac > 0.005) filters.push(`invert(${fac.toFixed(3)})`);
    } else if (n.type === 'blur') {
      const sz = clamp(iv.size, 0, 12, 0);
      if (sz > 0.05) filters.push(`blur(${sz.toFixed(2)}px)`);
    } else if (n.type === 'glare') {
      const str = clamp(iv.strength, 0, 1.5, 0);
      if (str > 0.01) {
        result.glare = {
          strength: Math.min(1.5, (result.glare?.strength || 0) + str),
          tint: makeHex(iv.tint, '#ffe8b5'),
          mode: pr.mode === 'streaks' ? 'streaks' : 'glow',
        };
        filters.push(`brightness(${(1 + Math.min(0.2, str * 0.12)).toFixed(3)})`);
      }
    } else if (n.type === 'vignette') {
      const amt = clamp(iv.amount, 0, 1, 0);
      if (amt > 0.01) {
        result.vignette = {
          amount: Math.min(1, (result.vignette?.amount || 0) + amt),
          softness: clamp(iv.softness, 0.1, 1, 0.55),
          color: makeHex(iv.color, '#04060c'),
        };
      }
    } else if (n.type === 'film_grain') {
      result.grain = Math.min(1, result.grain + clamp(iv.amount, 0, 1, 0));
    } else if (n.type === 'chromatic') {
      result.chromatic = Math.min(1, result.chromatic + clamp(iv.amount, 0, 1, 0));
    } else if (n.type === 'letterbox') {
      const ratio = clamp(iv.ratio, 0, 0.28, 0);
      if (ratio > 0.005) {
        result.letterbox = {
          ratio: Math.max(result.letterbox?.ratio || 0, ratio),
          color: makeHex(iv.color, '#000000'),
        };
      }
    }
  }

  result.filter = filters.length ? filters.join(' ') : 'none';
  return result;
}
