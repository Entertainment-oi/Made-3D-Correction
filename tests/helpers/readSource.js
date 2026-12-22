import fs from 'node:fs';
import path from 'node:path';

/**
 * Reads a CSS file and recursively expands relative `@import "...";` rules
 * so source-inspection tests keep working after splitting stylesheets.
 */
export function readCssWithImports(filePath, seen = new Set()) {
  const abs = path.resolve(filePath);
  if (seen.has(abs)) return '';
  seen.add(abs);
  const content = fs.readFileSync(abs, 'utf8');
  const dir = path.dirname(abs);
  return content.replace(/@import\s+['"]([^'"]+)['"]\s*;/g, (full, rel) => {
    if (/^(?:https?:|data:|\/)/i.test(rel)) return full;
    const target = path.resolve(dir, rel);
    if (!fs.existsSync(target)) return full;
    return readCssWithImports(target, seen);
  });
}

/**
 * Reads a JS entry file and appends the contents of any `.js` files inside
 * an optional companion folder (e.g. `editor/streak/modal`).
 */
export function readModuleBundle(entryFile, companionDir = null) {
  let out = fs.readFileSync(path.resolve(entryFile), 'utf8');
  if (companionDir && fs.existsSync(path.resolve(companionDir))) {
    const dir = path.resolve(companionDir);
    for (const name of fs.readdirSync(dir).sort()) {
      if (name.endsWith('.js')) {
        out += '\n' + fs.readFileSync(path.join(dir, name), 'utf8');
      }
    }
  }
  return out;
}
