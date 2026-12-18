// Genera dist/app-files.json: lista de archivos del build con SHA-256 y tamaño.
// La app Android nativa lo usa para detectar versiones nuevas y guardar la web para uso sin conexión.
// Uso: node scripts/make-app-manifest.mjs [carpeta=dist]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(process.argv[2] || 'dist');
const OUTPUT_NAME = 'app-files.json';
const SKIP = new Set([OUTPUT_NAME, '.nojekyll']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

if (!fs.existsSync(root)) {
  console.error(`No existe la carpeta ${root}`);
  process.exit(1);
}

const files = walk(root)
  .map((full) => path.relative(root, full).split(path.sep).join('/'))
  .filter((rel) => !SKIP.has(rel))
  .sort()
  .map((rel) => {
    const data = fs.readFileSync(path.join(root, rel));
    return { path: rel, sha256: crypto.createHash('sha256').update(data).digest('hex'), size: data.length };
  });

const id = crypto
  .createHash('sha256')
  .update(files.map((f) => `${f.path}:${f.sha256}`).join('\n'))
  .digest('hex')
  .slice(0, 16);

const commit = String(process.env.GITHUB_SHA || '').trim();

fs.writeFileSync(
  path.join(root, OUTPUT_NAME),
  JSON.stringify({ id, commit, generatedAt: new Date().toISOString(), files })
);
console.log(`app-files.json: ${files.length} archivos, id ${id}${commit ? `, commit ${commit.slice(0, 7)}` : ''}`);
