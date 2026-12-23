// Utilidades compartidas para inspeccionar paquetes .zip/.carpeta de modelos 3D,
// elegir el modelo principal y resolver texturas/materiales en todo el archivo.

export const MODEL_EXT_RE = /\.(glb|gltf|fbx|prisma|prisma3d|proj|drc|obj)$/i;
export const TEXTURE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|tga|tiff?|ktx2|dds|hdr|exr)$/i;
export const MATERIAL_EXT_RE = /\.mtl$/i;
export const BUFFER_EXT_RE = /\.bin$/i;
export const ZIP_EXT_RE = /\.zip$/i;

const MIME_BY_EXT = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  tga: 'image/x-tga',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  hdr: 'application/octet-stream',
  exr: 'application/octet-stream',
  ktx2: 'image/ktx2',
  dds: 'application/octet-stream',
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
  obj: 'text/plain',
  mtl: 'text/plain',
  fbx: 'application/octet-stream',
  bin: 'application/octet-stream',
  drc: 'application/octet-stream',
  json: 'application/json',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  webm: 'video/webm',
  zip: 'application/zip',
};

const FORMAT_PRIORITY = {
  glb: 100,
  gltf: 95,
  fbx: 80,
  prisma: 75,
  prisma3d: 75,
  proj: 70,
  drc: 60,
  obj: 50,
};

const MAIN_NAME_HINT_RE = /(^|[\s._-])(scene|map|mapa|world|mundo|level|nivel|main|model|modelo|environment|env|city|ciudad|terrain|terreno|stage|escena|export)([\s._-]|$)/i;
const SECONDARY_NAME_HINT_RE = /(^|[\s._-])(lod[1-9]|proxy|coll?(?:ision|ider)?|shadow|navmesh|thumb(?:nail)?|preview|icon|helper|dummy|lowpoly_preview|backup|old)([\s._-]|$)/i;

export function safeDecodeUri(raw) {
  const s = String(raw ?? '');
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function stripQuotesAndSpaces(raw) {
  let s = String(raw ?? '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

export function normalizeArchivePath(raw) {
  let s = stripQuotesAndSpaces(raw);
  if (!s) return '';
  // Quitar query/hash si no es data:/blob:
  if (!/^(data:|blob:)/i.test(s)) {
    const q = s.indexOf('?');
    const h = s.indexOf('#');
    const cut = q >= 0 && h >= 0 ? Math.min(q, h) : q >= 0 ? q : h;
    if (cut >= 0) s = s.slice(0, cut);
  }
  s = s.replace(/\\/g, '/');
  // Quitar prefijo file:/// o unidad Windows (C:/...)
  s = s.replace(/^file:\/+/i, '');
  s = s.replace(/^[a-zA-Z]:\/+/, '');
  const parts = s.split('/');
  const out = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (out.length) out.pop();
    } else {
      out.push(part);
    }
  }
  return out.join('/');
}

export function isJunkArchiveEntry(rawPath) {
  const clean = normalizeArchivePath(rawPath);
  if (!clean) return true;
  if (rawPath && String(rawPath).replace(/\\/g, '/').endsWith('/')) return true;
  const parts = clean.split('/');
  const base = parts[parts.length - 1] || '';
  if (!base) return true;
  if (parts.some((p) => p === '__MACOSX')) return true;
  if (base.startsWith('._')) return true;
  const lower = base.toLowerCase();
  if (lower === '.ds_store' || lower === 'thumbs.db' || lower === 'desktop.ini') return true;
  return false;
}

export function guessMimeType(filename) {
  const clean = String(filename || '').split(/[?#]/)[0];
  const dot = clean.lastIndexOf('.');
  if (dot < 0) return '';
  const ext = clean.slice(dot + 1).toLowerCase();
  return MIME_BY_EXT[ext] || '';
}

export function hasZipMagic(bytes) {
  if (!bytes || bytes.byteLength < 4) return false;
  const b = bytes instanceof Uint8Array
    ? bytes
    : new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength);
  // PK\x03\x04 (local), PK\x05\x06 (empty EOCD), PK\x07\x08 (spanned), o firma Prisma 0x60K\x03\x04
  if ((b[0] === 0x50 || b[0] === 0x60) && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return true;
  if (b[0] === 0x50 && b[1] === 0x4b && ((b[2] === 0x05 && b[3] === 0x06) || (b[2] === 0x07 && b[3] === 0x08))) return true;
  return false;
}

export async function isZipFileLike(file) {
  if (!file) return false;
  const name = String(file.name || '');
  if (ZIP_EXT_RE.test(name)) return true;
  // .prisma/.prisma3d también son zips pero los maneja PrismaLoader si no se extrajeron explícitamente
  if (/\.(prisma|prisma3d|proj)$/i.test(name)) return false;
  const type = String(file.type || '').toLowerCase();
  if (type === 'application/zip' || type === 'application/x-zip-compressed' || type === 'multipart/x-zip') {
    return true;
  }
  // Si no tiene extensión conocida de modelo/medio, comprobar magic bytes PK\x03\x04
  if (!MODEL_EXT_RE.test(name) && !TEXTURE_EXT_RE.test(name) && typeof file.slice === 'function') {
    try {
      const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      // Ignorar .prisma disfrazados (0x60) porque los gestiona PrismaLoader
      return head.byteLength >= 4 && head[0] === 0x50 && head[1] === 0x4b &&
        ((head[2] === 0x03 && head[3] === 0x04) || (head[2] === 0x05 && head[3] === 0x06));
    } catch {
      return false;
    }
  }
  return false;
}

function getFileExt(name) {
  const s = String(name || '');
  const dot = s.lastIndexOf('.');
  return dot >= 0 ? s.slice(dot + 1).toLowerCase() : '';
}

function getFileStem(name) {
  const base = String(name || '').split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  return (dot > 0 ? base.slice(0, dot) : base).toLowerCase();
}

function getEntryRelPath(file) {
  return normalizeArchivePath(file?.relativePath || file?.webkitRelativePath || file?.name || '');
}

/**
 * Construye un índice de búsqueda insensible a mayúsculas, subcarpetas y barras
 * sobre TODOS los archivos extraídos de un ZIP o carpeta.
 */
export function buildSmartResourceIndex(files, mainFile = null) {
  const byPath = Object.create(null);
  const byPathLc = Object.create(null);
  const byName = Object.create(null);
  const byNameLc = Object.create(null);
  const byStemLc = Object.create(null);
  const allEntries = [];

  for (const f of files || []) {
    if (!f) continue;
    const rawRel = normalizeArchivePath(f.relativePath || f.webkitRelativePath || '');
    const name = String(f.name || rawRel.split('/').pop() || '');
    if (isJunkArchiveEntry(rawRel || name)) continue;
    const pathLc = rawRel.toLowerCase();
    const nameLc = name.toLowerCase();

    if (rawRel) {
      if (!byPath[rawRel]) byPath[rawRel] = f;
      if (!byPathLc[pathLc]) byPathLc[pathLc] = f;
    }
    if (name) {
      if (!byName[name]) byName[name] = f;
      if (!byNameLc[nameLc]) byNameLc[nameLc] = f;
      const stem = getFileStem(name);
      if (stem) {
        if (!byStemLc[stem]) byStemLc[stem] = [];
        byStemLc[stem].push(f);
      }
    }
    allEntries.push({
      file: f,
      path: rawRel || name,
      pathLc: pathLc || nameLc,
      nameLc,
    });
  }

  const mainRel = mainFile ? normalizeArchivePath(mainFile.relativePath || mainFile.webkitRelativePath || '') : '';
  const slash = mainRel.lastIndexOf('/');
  const baseDir = slash >= 0 ? mainRel.slice(0, slash + 1) : '';
  return { byPath, byPathLc, byName, byNameLc, byStemLc, allEntries, baseDir };
}

/**
 * Busca un recurso (textura, .bin, .mtl) dentro de todo el archivo extraído.
 */
export function lookupArchiveResource(index, rawUri, opts = {}) {
  if (!index || !rawUri) return null;
  const allowStemFallback = opts.allowStemFallback !== false;
  const preferTexture = Boolean(opts.preferTexture);
  const decoded = safeDecodeUri(stripQuotesAndSpaces(rawUri));
  const rawClean = stripQuotesAndSpaces(rawUri);
  const candidates = [decoded];
  if (rawClean && rawClean !== decoded) candidates.push(rawClean);

  const tryExact = (rel) => {
    const norm = normalizeArchivePath(rel);
    if (!norm) return null;
    const joined = index.baseDir && !norm.startsWith(index.baseDir)
      ? normalizeArchivePath(index.baseDir + norm)
      : norm;
    const joinedLc = joined.toLowerCase();
    const normLc = norm.toLowerCase();
    return (
      index.byPath[joined] ||
      index.byPath[norm] ||
      index.byPathLc[joinedLc] ||
      index.byPathLc[normLc] ||
      null
    );
  };

  for (const c of candidates) {
    const hit = tryExact(c);
    if (hit) return hit;
  }

  // Coincidencia por sufijo de ruta en cualquier subcarpeta del ZIP (p. ej. "textures/wood.png" -> "model/textures/wood.png")
  for (const c of candidates) {
    const normLc = normalizeArchivePath(c).toLowerCase();
    if (!normLc) continue;
    const suffix = '/' + normLc;
    const match = index.allEntries.find((e) => e.pathLc === normLc || e.pathLc.endsWith(suffix));
    if (match) return match.file;
  }

  // Coincidencia por nombre base en cualquier carpeta del ZIP
  for (const c of candidates) {
    const norm = normalizeArchivePath(c);
    const base = norm.split('/').pop() || '';
    if (!base) continue;
    const hit = index.byName[base] || index.byNameLc[base.toLowerCase()];
    if (hit) return hit;
  }

  // Respaldo por mismo nombre sin extensión para texturas convertidas (p. ej. .tga/.psd/.tif -> .png/.jpg)
  if (allowStemFallback || preferTexture) {
    for (const c of candidates) {
      const norm = normalizeArchivePath(c);
      const base = norm.split('/').pop() || '';
      const ext = getFileExt(base);
      const wantsTex = preferTexture || TEXTURE_EXT_RE.test('.' + ext) || /^(psd|bmp|tga|tiff?|dds)$/i.test(ext);
      if (!wantsTex) continue;
      const stem = getFileStem(base);
      const list = stem ? index.byStemLc[stem] : null;
      if (list && list.length) {
        const imgMatches = list.filter((f) => TEXTURE_EXT_RE.test(f?.name || ''));
        if (imgMatches.length === 1) return imgMatches[0];
        if (imgMatches.length > 1) {
          const webFriendly = imgMatches.find((f) => /\.(png|jpe?g|webp)$/i.test(f?.name || ''));
          if (webFriendly) return webFriendly;
        }
      }
    }
  }

  return null;
}

/**
 * Ordena y selecciona el mejor modelo principal dentro de un conjunto de archivos extraídos.
 */
export function pickBestModelFile(files, preferredExts = null) {
  const cleanFiles = (files || []).filter((f) => {
    if (!f || !f.name) return false;
    if (isJunkArchiveEntry(getEntryRelPath(f) || f.name)) return false;
    if (typeof f.size === 'number' && f.size === 0) return false;
    return true;
  });

  const mtlStems = new Set(
    cleanFiles.filter((f) => MATERIAL_EXT_RE.test(f.name)).map((f) => getFileStem(f.name))
  );

  const prefSet = Array.isArray(preferredExts) && preferredExts.length
    ? new Set(preferredExts.map((e) => String(e).replace(/^\./, '').toLowerCase()))
    : null;

  const candidates = cleanFiles.filter((f) => {
    const ext = getFileExt(f.name);
    if (prefSet) return prefSet.has(ext);
    return MODEL_EXT_RE.test(f.name);
  });

  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0];

  const scored = candidates.map((f) => {
    const rel = getEntryRelPath(f);
    const depth = Math.max(0, rel.split('/').length - 1);
    const ext = getFileExt(f.name);
    const stem = getFileStem(f.name);
    const size = Number(f.size) || 0;

    let score = FORMAT_PRIORITY[ext] ?? 10;
    // Priorizar project.proj dentro de paquetes Prisma
    if (/(^|\/)project\.proj$/i.test(rel)) score += 30;
    // Penalizar subcarpetas muy profundas ligeramente
    score -= Math.min(20, depth * 3);
    // Pistas por nombre
    if (MAIN_NAME_HINT_RE.test(stem)) score += 18;
    if (SECONDARY_NAME_HINT_RE.test(stem)) score -= 30;
    // OBJ acompañado por MTL con el mismo nombre
    if (ext === 'obj' && mtlStems.has(stem)) score += 12;
    // En empate de formato/profundidad, priorizar el archivo más grande (escena/mapa completo)
    const sizeScore = size > 0 ? Math.min(25, Math.log10(size + 1) * 3.5) : 0;
    score += sizeScore;

    return { file: f, score, size, depth };
  });

  scored.sort((a, b) => b.score - a.score || a.depth - b.depth || b.size - a.size);
  return scored[0].file;
}

/**
 * Inspecciona todo el contenido de archivos (tras descomprimir ZIP/carpeta)
 * clasificando modelos, texturas, materiales (.mtl) y buffers (.bin).
 */
export function inspectArchiveFiles(files, preferredExts = null) {
  const cleanFiles = (files || []).filter(
    (f) => f && f.name && !isJunkArchiveEntry(getEntryRelPath(f) || f.name)
  );
  const models = cleanFiles.filter((f) => MODEL_EXT_RE.test(f.name) && (typeof f.size !== 'number' || f.size > 0));
  const textures = cleanFiles.filter((f) => TEXTURE_EXT_RE.test(f.name));
  const materials = cleanFiles.filter((f) => MATERIAL_EXT_RE.test(f.name));
  const buffers = cleanFiles.filter((f) => BUFFER_EXT_RE.test(f.name));
  const modelSet = new Set([...models, ...textures, ...materials, ...buffers]);
  const others = cleanFiles.filter((f) => !modelSet.has(f));
  const mainModel = pickBestModelFile(cleanFiles, preferredExts);
  const extras = mainModel ? cleanFiles.filter((f) => f !== mainModel) : cleanFiles;

  const parts = [];
  if (models.length) parts.push(`${models.length} ${models.length === 1 ? 'modelo' : 'modelos'}`);
  if (textures.length) parts.push(`${textures.length} ${textures.length === 1 ? 'textura' : 'texturas'}`);
  if (materials.length) parts.push(`${materials.length} .mtl`);
  if (buffers.length) parts.push(`${buffers.length} .bin`);

  return {
    files: cleanFiles,
    models,
    textures,
    materials,
    buffers,
    others,
    mainModel,
    extras,
    summary: parts.join(' · '),
  };
}

/**
 * Extrae archivos ZIP de nivel superior y también ZIP anidados (ej. textures.zip dentro de map.zip),
 * filtrando basura del sistema y preservando rutas relativas para buscar texturas en todo el paquete.
 */
export async function extractZipFilesRecursive(
  inputFiles,
  ZipLoaderClass,
  { maxDepth = 2, onProgress = null, warnings = [] } = {}
) {
  const loader = new ZipLoaderClass();
  const initial = Array.from(inputFiles || []).filter(Boolean);
  const collected = [];
  const queue = [];

  for (const f of initial) {
    if (await isZipFileLike(f)) {
      queue.push({ file: f, depth: 0, prefixDir: '' });
    } else if (!isJunkArchiveEntry(getEntryRelPath(f) || f.name)) {
      collected.push(f);
    }
  }

  let processed = 0;
  let totalExpected = Math.max(1, queue.length);

  while (queue.length > 0) {
    const item = queue.shift();
    const { file: zf, depth, prefixDir } = item;
    const baseRatio = processed / totalExpected;
    const spanRatio = 1 / totalExpected;

    const extracted = await loader.loadFile(zf, {
      tolerateBadEntries: true,
      warnings,
      onProgress: onProgress
        ? (r, msg, d, t) => onProgress(Math.min(0.99, baseRatio + r * spanRatio), msg, d, t)
        : undefined,
    });

    for (const entry of extracted || []) {
      if (!entry || isJunkArchiveEntry(getEntryRelPath(entry) || entry.name)) continue;
      const entryRel = normalizeArchivePath(entry.relativePath || entry.webkitRelativePath || entry.name);
      const fullRel = prefixDir ? normalizeArchivePath(`${prefixDir}/${entryRel}`) : entryRel;
      if (fullRel && entry.relativePath !== fullRel) {
        try {
          Object.defineProperty(entry, 'relativePath', { value: fullRel, configurable: true });
        } catch {
          entry.relativePath = fullRel;
        }
      }

      if (depth < maxDepth && (await isZipFileLike(entry))) {
        const slash = fullRel.lastIndexOf('/');
        const nextPrefix = slash >= 0 ? fullRel.slice(0, slash) : prefixDir;
        queue.push({ file: entry, depth: depth + 1, prefixDir: nextPrefix });
        totalExpected += 1;
      } else {
        collected.push(entry);
      }
    }

    processed += 1;
  }

  return collected;
}
