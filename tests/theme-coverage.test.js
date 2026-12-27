import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const THEME_DEFINITION_FILES = new Set([
  'styles/theme-tokens.css',
  'styles/blender-theme.css',
  'styles/interface-modes.css',
]);

const REQUIRED_UI_TOKENS = [
  '--ui-panel-bg',
  '--ui-panel-solid',
  '--ui-header-bg',
  '--ui-card-bg',
  '--ui-card-hover',
  '--ui-well-bg',
  '--ui-dock-bg',
  '--ui-backdrop',
  '--ui-border',
  '--ui-border-strong',
  '--ui-highlight',
  '--ui-shadow',
  '--ui-r-panel',
  '--ui-r-card',
  '--ui-r-control',
  '--ui-r-input',
  '--ui-r-pill',
  '--ui-btn-bg',
  '--ui-btn-border',
  '--ui-btn-text',
  '--ui-btn-hover-bg',
  '--ui-btn-soft-bg',
  '--ui-btn-active-bg',
  '--ui-badge-bg',
  '--ui-badge-accent-bg',
];

// Selectors representing intentional semantic or artwork colors (not theme chrome)
const SEMANTIC_SELECTOR_RE =
  /axis-[xyz]|--axis|coord-[xyz]|badge-x|badge-y|badge-z|danger|delete|error|rec\b|is-muted|is-warning|warn\b|success|is-ok|is-saved|multi-sel|color-wheel|hue-slider|paint-wheel-cursor|paint-value-range|sn-ramp-chip|swatch|checker|chroma|outliner-dot|outliner-type-dot|m3d-drag-ghost-dot\.is-kind-|rig-legend-bar|fx-bar|fx-grid|vf-mask|mat-circle-btn|mat-add-circle-btn|hyd-slot-badge|comp-user-preset-del|html:not\(\[data-theme-preset\]\)\s*\.hub-shell|mg-svg|mg-mascot|app-icon|theme-preview|theme-icon-preview|hy-badge|joint-dot|rig-bone-dot|kf-dot|paint-dot|shader-socket|sn-port/i;

// Known semantic color tokens (danger red, ok green, warn/multi yellow, pure white/black alpha hairlines)
const SEMANTIC_VALUE_RE =
  /conic-gradient|repeating-linear-gradient|var\(--(?:danger|ok|multi|axis-|ft-aurora|ft-|ui-)/i;

// Pure semantic RGBs (red/green/amber/blue-axis) when used as status accents
const SEMANTIC_COLOR_RE =
  /#(?:ef4444|f87171|dc2626|fecaca|fca5a5|22c55e|4ade80|16a34a|bbf7d0|86efac|facc15|fde047|f59e0b|fbbf24|3b82f6|60a5fa|38bdf8)\b|rgba?\(\s*(?:239,\s*68,\s*68|248,\s*113,\s*113|220,\s*38,\s*38|34,\s*197,\s*94|74,\s*222,\s*128|250,\s*204,\s*21|245,\s*158,\s*11|251,\s*191,\s*36|59,\s*130,\s*246)\b/i;

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git', 'tests'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, exts, out);
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

function toRel(fullPath) {
  return path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');
}

function stripCommentsPreserveLines(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
}

function parseCssDeclarations(rawCss) {
  const css = stripCommentsPreserveLines(rawCss);
  const declarations = [];
  const stack = [];
  let buffer = '';
  let line = 1;
  let bufferStartLine = 1;

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '\n') line++;

    if (ch === '{') {
      const header = buffer.trim().replace(/\s+/g, ' ');
      const skip = /^@(?:keyframes|-webkit-keyframes|font-face)\b/i.test(header);
      const isAtWrapper = /^@(?:media|supports|layer|container|document)\b/i.test(header);
      stack.push({ header, skip, isAtWrapper, line: bufferStartLine });
      buffer = '';
      bufferStartLine = line;
      continue;
    }

    if (ch === '}') {
      const top = stack[stack.length - 1];
      if (top && !top.skip && !top.isAtWrapper && buffer.trim()) {
        emitDecl(declarations, top.header, buffer, bufferStartLine);
      }
      stack.pop();
      buffer = '';
      bufferStartLine = line;
      continue;
    }

    if (ch === ';') {
      const top = stack[stack.length - 1];
      if (top && !top.skip && !top.isAtWrapper && buffer.trim()) {
        emitDecl(declarations, top.header, buffer, bufferStartLine);
      }
      buffer = '';
      bufferStartLine = line;
      continue;
    }

    if (!buffer.trim() && !/\s/.test(ch)) {
      bufferStartLine = line;
    }
    buffer += ch;
  }

  return declarations;
}

function emitDecl(out, selector, rawDecl, line) {
  const colonIdx = rawDecl.indexOf(':');
  if (colonIdx <= 0) return;
  const prop = rawDecl.slice(0, colonIdx).trim().toLowerCase();
  const value = rawDecl.slice(colonIdx + 1).trim().replace(/\s+/g, ' ');
  if (!prop || !value) return;
  out.push({ selector, prop, value, line });
}

function hasOnlyVarColors(value) {
  // Remove var(...) calls and check whether any hardcoded hex/rgb(a)/hsl(a) remains
  const stripped = value.replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '');
  return !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/i.test(stripped);
}

function classifyCssViolation(decl) {
  const { selector, prop, value } = decl;
  if (selector === ':root' || /^html\[data-(?:interface-mode|theme-preset)/i.test(selector)) return null;
  if (selector.includes('::selection') || selector.includes('scrollbar')) return null;
  if (prop.startsWith('--')) return null;
  if (SEMANTIC_SELECTOR_RE.test(selector)) return null;

  // 1) Hardcoded backdrop blur ignores Clásico & mobile Futurista (--ui-backdrop)
  if (prop === 'backdrop-filter' || prop === '-webkit-backdrop-filter') {
    if (/blur\s*\(/i.test(value) && !/var\(--ui-backdrop\)/i.test(value)) {
      return 'hard-backdrop';
    }
    return null;
  }

  // Only inspect visual chrome properties below
  if (!/^(?:background|background-color|border|border-color|border-top|border-right|border-bottom|border-left|border-top-color|border-right-color|border-bottom-color|border-left-color)$/i.test(prop)) {
    return null;
  }

  if (/^(?:transparent|none|inherit|initial|unset|currentcolor|0)$/i.test(value)) return null;
  if (SEMANTIC_VALUE_RE.test(value)) return null;
  if (hasOnlyVarColors(value)) return null;

  // Strip var(...) to inspect only hardcoded color literals
  const withoutVars = value.replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '');
  if (SEMANTIC_COLOR_RE.test(withoutVars)) return null;

  if (prop === 'background' || prop === 'background-color') {
    if (/#[0-9a-fA-F]{3,8}\b/i.test(withoutVars)) return 'hard-bg-hex';
    // Ignore pure transparent/0-alpha or subtle white sheen overlays <= 0.16 on gradients/hover? No, report rgba surfaces!
    if (/rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0(?:\.\d+)?\s*\)/i.test(withoutVars) && !/rgba?\(\s*(?!0\s*,\s*0\s*,\s*0\s*,)/i.test(withoutVars)) {
      return 'hard-bg-rgba';
    }
    if (/rgba?\(|hsla?\(/i.test(withoutVars)) return 'hard-bg-rgba';
    return null;
  }

  // Borders: flag non-variable hex colors or colored/opaque rgba borders
  if (/#[0-9a-fA-F]{3,8}\b/i.test(withoutVars)) return 'hard-border-hex';
  if (/rgba?\(/i.test(withoutVars)) return 'hard-border-rgba';
  return null;
}

function scanAllCssViolations() {
  const cssFiles = [
    ...walkFiles(path.join(ROOT_DIR, 'styles'), ['.css']),
    ...walkFiles(path.join(ROOT_DIR, 'pages'), ['.css']),
  ];
  const violations = [];
  for (const file of cssFiles) {
    const rel = toRel(file);
    if (THEME_DEFINITION_FILES.has(rel)) continue;
    const raw = fs.readFileSync(file, 'utf8');
    const decls = parseCssDeclarations(raw);
    for (const decl of decls) {
      const kind = classifyCssViolation(decl);
      if (kind) violations.push({ file: rel, ...decl, kind });
    }
  }
  return violations;
}

function scanJsInlineViolations() {
  const jsFiles = walkFiles(path.join(ROOT_DIR, 'editor'), ['.js']);
  const violations = [];
  const styleAttrRe = /style="([^"]+)"|style\.cssText\s*=\s*(['"`])([\s\S]*?)\2/gi;

  for (const file of jsFiles) {
    const rel = toRel(file);
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      if (/media-swatch|chroma|swatch/i.test(lineText)) continue;
      styleAttrRe.lastIndex = 0;
      let match;
      while ((match = styleAttrRe.exec(lineText)) !== null) {
        const cssInline = match[1] || match[3] || '';
        const chunks = cssInline.split(';');
        for (const chunk of chunks) {
          const idx = chunk.indexOf(':');
          if (idx <= 0) continue;
          const prop = chunk.slice(0, idx).trim().toLowerCase();
          const value = chunk.slice(idx + 1).trim();
          if (!/^(?:background|background-color|border|border-color|color)$/i.test(prop)) continue;
          if (/^(?:transparent|none|inherit|currentcolor)$/i.test(value)) continue;
          if (hasOnlyVarColors(value)) continue;
          const withoutVars = value.replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '');
          if (SEMANTIC_COLOR_RE.test(withoutVars)) continue;
          violations.push({
            file: rel,
            line: i + 1,
            selector: '<inline style>',
            prop,
            value,
            kind: 'js-inline',
          });
        }
      }
    }
  }
  return violations;
}

function formatReport(violations) {
  const byFile = new Map();
  const byKind = new Map();
  for (const v of violations) {
    if (!byFile.has(v.file)) byFile.set(v.file, []);
    byFile.get(v.file).push(v);
    byKind.set(v.kind, (byKind.get(v.kind) || 0) + 1);
  }

  const fullMode = process.env.THEME_AUDIT_FULL === '1';
  const sortedFiles = [...byFile.entries()].sort((a, b) => b[1].length - a[1].length);
  const kindSummary = [...byKind.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k}: ${n}`)
    .join(', ');

  const lines = [
    `Paneles/reglas que no respetan los temas: ${violations.length} (${kindSummary})`,
    `Archivos afectados: ${sortedFiles.length}`,
    '',
  ];

  for (const [file, items] of sortedFiles) {
    lines.push(`• ${file} (${items.length})`);
    const shown = fullMode ? items : items.slice(0, 6);
    for (const item of shown) {
      const sel = item.selector.length > 68 ? `${item.selector.slice(0, 65)}...` : item.selector;
      lines.push(`    L${item.line} [${item.kind}] ${sel} -> ${item.prop}: ${item.value.slice(0, 56)}`);
    }
    if (!fullMode && items.length > shown.length) {
      lines.push(`    ... (+${items.length - shown.length} más; ejecuta THEME_AUDIT_FULL=1 para ver todas)`);
    }
  }
  return lines.join('\n');
}

test('theme-tokens.css define todos los tokens --ui-* requeridos en los 3 modos', () => {
  const tokenCss = fs.readFileSync(path.join(ROOT_DIR, 'styles/theme-tokens.css'), 'utf8');
  for (const mode of ['classic', 'intermediate', 'futuristic']) {
    const start = tokenCss.indexOf(`html[data-interface-mode='${mode}']`);
    assert.ok(start >= 0, `Falta el bloque del modo ${mode} en styles/theme-tokens.css`);
    const blockEnd = tokenCss.indexOf('}', start);
    const block = tokenCss.slice(start, blockEnd);
    const missing = REQUIRED_UI_TOKENS.filter((tok) => !block.includes(`${tok}:`));
    assert.deepEqual(missing, [], `Faltan tokens en modo ${mode}: ${missing.join(', ')}`);
  }
});

test('auditoría de temas: ningún panel, menú, botón ni estilo inline usa fondos/bordes/blurs fijos', () => {
  const violations = [...scanAllCssViolations(), ...scanJsInlineViolations()];
  assert.equal(violations.length, 0, formatReport(violations));
});
