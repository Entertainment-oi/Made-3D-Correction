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
  '--ui-surface-subtle',
  '--ui-surface-soft',
  '--ui-surface-hover',
  '--ui-scrim',
  '--ui-scrim-soft',
  '--ui-grip',
  '--ui-dock-bg',
  '--ui-backdrop',
  '--ui-backdrop-sm',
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
  '--radius-sm',
  '--radius-md',
  '--radius-lg',
  '--shadow',
  '--border',
  '--border-strong',
];

// Selectors representing intentional semantic / artwork colors (not theme chrome)
const SEMANTIC_SELECTOR_RE =
  /axis-[xyz]|--axis|coord-[xyz]|badge-x|badge-y|badge-z|danger|delete|error|rec\b|is-muted|is-warning|warn\b|success|is-ok|is-saved|multi-sel|color-wheel|hue-slider|paint-wheel-cursor|paint-value-range|sn-ramp-chip|swatch|checker|chroma|outliner-dot|outliner-type-dot|object-item-dot|m3d-drag-ghost-dot\.is-kind-|rig-legend-bar|fx-bar|fx-grid|vf-mask|vf-watermark-text|mat-circle-btn|mat-add-circle-btn|hyd-slot-badge|comp-user-preset-del|is-yellow-active|is-ik-cancel|trash-zone|is-over-trash|html:not\(\[data-theme-preset\]\)\s*\.hub-shell|mg-svg|mg-mascot|app-icon|theme-preview|theme-icon-preview|hy-badge|joint-dot|rig-bone-dot|kf-dot|paint-dot|shader-socket|sn-port/i;

// Non-chrome selectors whose small structural radius shouldn't be forced to panel tokens
const STRUCTURAL_RADIUS_RE =
  /scrollbar|track|thumb|dot|grip|handle|splitter|resizer|divider|sep|bar-fill|progress|cursor|knob|indicator|caret|bullet|swatch|ring|badge|chip|pill|icon|spinner|loader|frame|canvas|svg|video|img|avatar|keyframe|kf-|diamond|ruler|notch|tick|slot|line|pin|point|marker|preview-cube|ep-prev|toggle|switch|checkbox|radio/i;

// Active/primary/accent selectors where white contrast text is intentional
const CONTRAST_TEXT_SELECTOR_RE =
  /\.is-active|\.active|\.is-selected|\.is-accent|\.is-playing|\.primary|\.is-primary|\.btn-primary|\.card-open-btn|\[aria-pressed=['"]true['"]\]|\[aria-selected=['"]true['"]\]|\.is-assigned|\.is-recording|\.is-live|\.is-on\b|\.is-checked|\.badge|\.toast|::placeholder|\.vs-cta|\.tut-next|\.sp-primary|\.imp-primary|\.view-camera-text-btn|\.folder-drop-overlay|\.project-thumb-hover/i;

// Semantic values or values already routed through theme / mode / UI tokens
const SEMANTIC_VALUE_RE =
  /conic-gradient|repeating-linear-gradient|var\(--(?:danger|ok|multi|axis-|ft-aurora|ft-|ui-)/i;

// Semantic status color literals (red danger, green ok, amber/yellow warn, blue axis)
const SEMANTIC_COLOR_RE =
  /#(?:ef4444|f87171|dc2626|fecaca|fca5a5|22c55e|4ade80|16a34a|bbf7d0|86efac|facc15|fde047|f59e0b|fbbf24|3b82f6|60a5fa|38bdf8)\b|rgba?\(\s*(?:239,\s*68,\s*68|248,\s*113,\s*113|220,\s*38,\s*38|34,\s*197,\s*94|74,\s*222,\s*128|250,\s*204,\s*21|245,\s*158,\s*11|251,\s*191,\s*36|59,\s*130,\s*246|236,\s*72,\s*153|168,\s*85,\s*247|20,\s*184,\s*166|249,\s*115,\s*22|185,\s*28,\s*28|127,\s*29,\s*29)\b/i;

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

function parseCssDeclarations(rawCss, lineOffset = 0) {
  const css = stripCommentsPreserveLines(rawCss);
  const declarations = [];
  const stack = [];
  let buffer = '';
  let line = 1 + lineOffset;
  let bufferStartLine = line;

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

function stripVarCalls(value) {
  let prev = value;
  for (let pass = 0; pass < 4; pass++) {
    const next = prev.replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '');
    if (next === prev) break;
    prev = next;
  }
  return prev;
}

function hasColorLiteral(value) {
  const stripped = stripVarCalls(value);
  return /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/i.test(stripped);
}

function classifyCssViolation(decl) {
  const { selector, prop, value } = decl;
  if (selector === ':root' || /^html\[data-(?:interface-mode|theme-preset)/i.test(selector)) return null;
  if (selector.includes('::selection') || selector.includes('scrollbar')) return null;
  if (prop.startsWith('--')) return null;
  if (SEMANTIC_SELECTOR_RE.test(selector)) return null;

  // 1) Hardcoded backdrop blur ignores Clásico & mobile Futurista (--ui-backdrop)
  if (prop === 'backdrop-filter' || prop === '-webkit-backdrop-filter') {
    if (/blur\s*\(/i.test(value) && !/var\(--ui-backdrop/i.test(value)) {
      return 'hard-backdrop';
    }
    return null;
  }

  // 2) Hardcoded border-radius on panels/cards/buttons/menus/inputs
  if (prop === 'border-radius') {
    if (/var\(--(?:ui-r-|radius-)/i.test(value)) return null;
    if (/^(?:0(?:px)?|inherit|initial|unset|50%|999(?:px)?|9999(?:px)?|100px)$/i.test(value)) return null;
    if (STRUCTURAL_RADIUS_RE.test(selector)) return null;
    // Allow tiny structural radii <= 4px (tracks, ticks, mini chips) and pill >= 99px
    const nums = value.match(/(\d+(?:\.\d+)?)px/gi);
    if (!nums) return null;
    const maxPx = Math.max(...nums.map((n) => parseFloat(n)));
    if (maxPx <= 4 || maxPx >= 99) return null;
    return 'hard-radius';
  }

  // 3) Hardcoded box-shadow color literals
  if (prop === 'box-shadow') {
    if (/^(?:none|inherit|initial|unset)$/i.test(value)) return null;
    if (/var\(--(?:ui-shadow|ui-highlight|ui-btn-active-shadow|shadow|ft-shadow|ft-sheen|im-highlight)\)/i.test(value) && !hasColorLiteral(value)) {
      return null;
    }
    if (SEMANTIC_VALUE_RE.test(value)) return null;
    const withoutVars = stripVarCalls(value);
    if (!hasColorLiteral(value)) return null;
    if (SEMANTIC_COLOR_RE.test(withoutVars)) return null;
    // Ignore pure focus/inset hairlines that don't cast a panel drop shadow?
    // Report panel/control shadows with hardcoded dark/light literals
    return 'hard-shadow';
  }

  // 4) Hardcoded text colors
  if (prop === 'color') {
    if (/^(?:inherit|initial|unset|currentcolor|transparent)$/i.test(value)) return null;
    if (!hasColorLiteral(value)) return null;
    const withoutVars = stripVarCalls(value);
    if (SEMANTIC_COLOR_RE.test(withoutVars)) return null;
    if (/^#(?:fff|ffffff|f8fafc|f1f5f9)$/i.test(value) && CONTRAST_TEXT_SELECTOR_RE.test(selector)) return null;
    return 'hard-color';
  }

  // 5) Hardcoded backgrounds & borders
  if (!/^(?:background|background-color|border|border-color|border-top|border-right|border-bottom|border-left|border-top-color|border-right-color|border-bottom-color|border-left-color)$/i.test(prop)) {
    return null;
  }

  if (/^(?:transparent|none|inherit|initial|unset|currentcolor|0)$/i.test(value)) return null;
  // Direct var(--panel*) backgrounds bypass --ui-panel-bg / --ui-dock-bg / --ui-well-bg
  // because themePreferences.js writes --panel* inline on <html>, pinning panels across modes.
  if (
    (prop === 'background' || prop === 'background-color') &&
    /var\(--panel(?:-solid|-hover|-elev)?\b/i.test(value) &&
    !/var\(--ui-panel-bg\s*,/i.test(value)
  ) {
    return 'raw-panel-var';
  }
  if (SEMANTIC_VALUE_RE.test(value)) return null;
  if (!hasColorLiteral(value)) return null;

  const withoutVars = stripVarCalls(value);
  if (SEMANTIC_COLOR_RE.test(withoutVars)) return null;

  if (prop === 'background' || prop === 'background-color') {
    return /#[0-9a-fA-F]{3,8}\b/i.test(withoutVars) ? 'hard-bg-hex' : 'hard-bg-rgba';
  }
  return /#[0-9a-fA-F]{3,8}\b/i.test(withoutVars) ? 'hard-border-hex' : 'hard-border-rgba';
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

function scanJsInjectedStyleViolations() {
  const jsFiles = [
    ...walkFiles(path.join(ROOT_DIR, 'editor'), ['.js']),
    ...walkFiles(path.join(ROOT_DIR, 'pages'), ['.js']),
  ];
  const violations = [];
  // Matches: style.textContent = `...`, st.innerHTML = `...`, `<style>...</style>`
  const styleBlockRe =
    /(?:(?:style|st|css|sheet)\w*\.(?:textContent|innerHTML)\s*=\s*`([\s\S]*?)`|<style[^>]*>([\s\S]*?)<\/style>)/gi;

  for (const file of jsFiles) {
    const rel = toRel(file);
    if (rel === 'editor/ui/versionSplash.js') continue;
    const content = fs.readFileSync(file, 'utf8');
    styleBlockRe.lastIndex = 0;
    let match;
    while ((match = styleBlockRe.exec(content)) !== null) {
      const rawCss = match[1] || match[2] || '';
      if (!rawCss.includes('{') || !rawCss.includes(':')) continue;
      const lineOffset = content.slice(0, match.index).split('\n').length - 1;
      const decls = parseCssDeclarations(rawCss, lineOffset);
      for (const decl of decls) {
        const kind = classifyCssViolation(decl);
        if (kind) violations.push({ file: rel, ...decl, kind: `js-style:${kind}` });
      }
    }
  }
  return violations;
}

function scanJsInlineViolations() {
  const jsFiles = [
    ...walkFiles(path.join(ROOT_DIR, 'editor'), ['.js']),
    ...walkFiles(path.join(ROOT_DIR, 'pages'), ['.js']),
  ];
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
          const kind = classifyCssViolation({ selector: '<inline style>', prop, value, line: i + 1 });
          if (kind) {
            violations.push({
              file: rel,
              line: i + 1,
              selector: '<inline style>',
              prop,
              value,
              kind: `js-inline:${kind}`,
            });
          }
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
    `Fugas de tema detectadas (CSS + JS <style> + inline): ${violations.length}`,
    `Desglose: ${kindSummary}`,
    `Archivos afectados: ${sortedFiles.length}`,
    '',
  ];

  for (const [file, items] of sortedFiles) {
    lines.push(`• ${file} (${items.length})`);
    const shown = fullMode ? items : items.slice(0, 5);
    for (const item of shown) {
      const sel = item.selector.length > 62 ? `${item.selector.slice(0, 59)}...` : item.selector;
      lines.push(`    L${item.line} [${item.kind}] ${sel} -> ${item.prop}: ${item.value.slice(0, 52)}`);
    }
    if (!fullMode && items.length > shown.length) {
      lines.push(`    ... (+${items.length - shown.length} más; THEME_AUDIT_FULL=1 para ver todas)`);
    }
  }
  return lines.join('\n');
}

test('theme-tokens.css define todos los tokens --ui-* y de geometría heredada en los 3 modos', () => {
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

test('blender-theme.css no aplica reglas visuales ni backdrop-filter:none fuera del modo clásico', () => {
  const blenderCss = fs.readFileSync(path.join(ROOT_DIR, 'styles/blender-theme.css'), 'utf8');
  const marker = '/* Global chrome & typography polish */';
  const idx = blenderCss.indexOf(marker);
  assert.ok(idx > 0, 'Falta marcador de reglas visuales en styles/blender-theme.css');
  const chromeCss = stripCommentsPreserveLines(blenderCss.slice(idx));
  const leaked = chromeCss
    .split('\n')
    .map((line, i) => ({ line: line.trim(), num: i + 1 }))
    .filter(
      ({ line }) =>
        line.includes("html[data-theme-preset='blender']") &&
        !line.includes("html[data-interface-mode='classic']")
    );
  assert.deepEqual(
    leaked,
    [],
    `Reglas de blender-theme.css sin aislar a modo classic:\n${leaked.map((l) => `  +${l.num}: ${l.line}`).join('\n')}`
  );
});

test('auditoría integral de temas: CSS, estilos inyectados en JS y estilos inline respetan el tema', () => {
  const violations = [
    ...scanAllCssViolations(),
    ...scanJsInjectedStyleViolations(),
    ...scanJsInlineViolations(),
  ];
  assert.equal(violations.length, 0, formatReport(violations));
});
