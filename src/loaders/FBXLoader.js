import { Object3D } from '../core/Object3D.js';
import {
  normalizeArchivePath,
  buildSmartResourceIndex,
  lookupArchiveResource,
  pickBestModelFile,
  extractZipFilesRecursive,
  isZipFileLike,
} from './zipModelIndex.js';
import { Mesh } from '../objects/Mesh.js';
import { Geometry } from '../geometry/Geometry.js';
import { StandardMaterial } from '../materials/BuiltinMaterials.js';
import { Texture } from '../textures/Texture.js';
import { Mat4 } from '../math/Mat4.js';
import { Vec3 } from '../math/Vec3.js';
import { Quat } from '../math/Quat.js';
import { Bone } from '../objects/Bone.js';
import { Skeleton } from '../objects/Skeleton.js';
import { SkinnedMesh } from '../objects/SkinnedMesh.js';
import { DirectionalLight, PointLight, SpotLight } from '../lights/Lights.js';
import {
  AnimationClip,
  VectorKeyframeTrack,
  QuaternionKeyframeTrack,
} from '../animation/AnimationClip.js';
import { computeBounds as computeExactBounds, autoScaleObject } from '../core/autoScale.js';

const BINARY_HEADER = 'Kaydara FBX Binary  \x00';
const FBX_TICKS_PER_SECOND = 46186158000;
const DEG2RAD = Math.PI / 180;

const _textDecoder = new TextDecoder('utf-8');
const _latin1Decoder = new TextDecoder('latin1');

function decodeBytes(u8) {
  return _textDecoder.decode(u8);
}

function normalizePath(p) {
  return normalizeArchivePath(p);
}

function buildResourceIndex(files, mainFile = null) {
  return buildSmartResourceIndex(files, mainFile);
}

function uint8ToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  if (typeof btoa === 'function') return btoa(bin);
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  return '';
}

function base64ToUint8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  if (!clean) return new Uint8Array(0);
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  return new Uint8Array(0);
}

function detectMimeFromBytes(bytes, filename = '') {
  if (bytes && bytes.length >= 4) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
    if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return 'image/webp';
  }
  const lower = String(filename || '').toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/png';
}

function cleanFbxName(raw) {
  const s = String(raw || '');
  const nulIdx = s.indexOf('\x00');
  if (nulIdx >= 0) return s.slice(0, nulIdx);
  const colonIdx = s.indexOf('::');
  if (colonIdx >= 0) return s.slice(colonIdx + 2);
  return s;
}

function toFbxIdKey(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'bigint') return v.toString();
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  return String(v).trim();
}

function getFbxObjectNameAndType(obj) {
  const props = obj?.props || [];
  if (props.length >= 3) {
    return { name: cleanFbxName(props[1]), type: String(props[2] || '') };
  }
  if (props.length === 2 && typeof props[0] === 'string' && props[0].includes('::')) {
    return { name: cleanFbxName(props[0]), type: String(props[1] || '') };
  }
  return { name: cleanFbxName(props[1] || props[0]), type: String(props[2] || '') };
}

async function decompressZlib(compressedBytes) {
  if (!compressedBytes || compressedBytes.byteLength === 0) {
    return new Uint8Array(0);
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('FBXLoader: DecompressionStream no está disponible para descomprimir arrays FBX.');
  }
  const tryFormat = async (fmt, sliceBytes) => {
    // Copiar a un ArrayBuffer propio y pasar por Blob.stream() evita rechazos sin capturar y bloqueos de backpressure.
    const copy = new Uint8Array(sliceBytes.byteLength);
    copy.set(sliceBytes);
    const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream(fmt));
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  };

  try {
    return await tryFormat('deflate', compressedBytes);
  } catch {
    if (compressedBytes.byteLength > 6) {
      try {
        return await tryFormat('deflate-raw', compressedBytes.subarray(2, compressedBytes.byteLength - 4));
      } catch {
        return await tryFormat('deflate-raw', compressedBytes);
      }
    }
    throw new Error('FBXLoader: no se pudo descomprimir el bloque zlib.');
  }
}

function isBinaryFbx(buffer) {
  if (!buffer || buffer.byteLength < 27) return false;
  const headerBytes = new Uint8Array(buffer, 0, BINARY_HEADER.length);
  return _latin1Decoder.decode(headerBytes) === BINARY_HEADER;
}

// ---------------------------------------------------------------------------
// Parser Binario FBX 7.x
// ---------------------------------------------------------------------------
class BinaryReader {
  constructor(buffer) {
    this.buffer = buffer;
    this.bytes = new Uint8Array(buffer);
    this.dv = new DataView(buffer);
    this.offset = 0;
  }
  getUint8() { return this.dv.getUint8(this.offset++); }
  getInt16() { const v = this.dv.getInt16(this.offset, true); this.offset += 2; return v; }
  getInt32() { const v = this.dv.getInt32(this.offset, true); this.offset += 4; return v; }
  getUint32() { const v = this.dv.getUint32(this.offset, true); this.offset += 4; return v; }
  getFloat32() { const v = this.dv.getFloat32(this.offset, true); this.offset += 4; return v; }
  getFloat64() { const v = this.dv.getFloat64(this.offset, true); this.offset += 8; return v; }
  getInt64() {
    const big = this.dv.getBigInt64(this.offset, true);
    this.offset += 8;
    // Preservar precisión exacta de IDs FBX de 64 bits (> Number.MAX_SAFE_INTEGER) sin filtrar BigInt a JSON.
    if (big >= -9007199254740991n && big <= 9007199254740991n) return Number(big);
    return big.toString();
  }
  getUint64() {
    const v = Number(this.dv.getBigUint64(this.offset, true));
    this.offset += 8;
    return v;
  }
  getBytes(len) {
    const safeLen = Math.max(0, Math.min(len, this.bytes.byteLength - this.offset));
    const slice = this.bytes.slice(this.offset, this.offset + safeLen);
    this.offset += safeLen;
    return slice;
  }
  getString(len) {
    const safeLen = Math.max(0, Math.min(len, this.bytes.byteLength - this.offset));
    const slice = this.bytes.subarray(this.offset, this.offset + safeLen);
    this.offset += safeLen;
    return decodeBytes(slice);
  }
}

function decodeTypedArrayFromBytes(typeCode, rawBytes, length) {
  const elemSize = (typeCode === 'd' || typeCode === 'l') ? 8 : (typeCode === 'f' || typeCode === 'i') ? 4 : 1;
  const need = length * elemSize;
  const src = rawBytes.byteLength >= need ? rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + need) : new ArrayBuffer(need);
  if (rawBytes.byteLength < need) {
    new Uint8Array(src).set(rawBytes);
  }
  switch (typeCode) {
    case 'f': return new Float32Array(src);
    case 'd': return new Float64Array(src);
    case 'i': return new Int32Array(src);
    case 'l': {
      const dv = new DataView(src);
      const out = new Array(length);
      for (let i = 0; i < length; i++) out[i] = Number(dv.getBigInt64(i * 8, true));
      return out;
    }
    case 'b':
    case 'c': {
      const u8 = new Uint8Array(src);
      const out = new Uint8Array(length);
      out.set(u8.subarray(0, length));
      return out;
    }
    default: return rawBytes;
  }
}

async function parseBinaryFbx(buffer) {
  const r = new BinaryReader(buffer);
  r.offset = BINARY_HEADER.length + 2; // skip magic + 0x1a 0x00
  const version = r.getUint32();
  const is64 = version >= 7500;
  const sentinelSize = is64 ? 25 : 13;

  const readNode = async () => {
    if (r.offset + sentinelSize > buffer.byteLength) return null;
    const rawEndOffset = is64 ? r.getUint64() : r.getUint32();
    const numProps = is64 ? r.getUint64() : r.getUint32();
    const propListLen = is64 ? r.getUint64() : r.getUint32();
    const nameLen = r.getUint8();

    if (rawEndOffset === 0 && numProps === 0 && propListLen === 0 && nameLen === 0) {
      return null;
    }

    const name = nameLen > 0 ? r.getString(nameLen) : '';
    const endOffset = Math.min(rawEndOffset, buffer.byteLength);
    const propsEnd = Math.min(r.offset + propListLen, buffer.byteLength);
    const props = [];
    for (let i = 0; i < numProps; i++) {
      if (r.offset >= propsEnd || r.offset >= buffer.byteLength) break;
      const code = String.fromCharCode(r.getUint8());
      switch (code) {
        case 'Y': if (r.offset + 2 <= buffer.byteLength) props.push(r.getInt16()); break;
        case 'C': if (r.offset + 1 <= buffer.byteLength) props.push(r.getUint8() !== 0); break;
        case 'I': if (r.offset + 4 <= buffer.byteLength) props.push(r.getInt32()); break;
        case 'F': if (r.offset + 4 <= buffer.byteLength) props.push(r.getFloat32()); break;
        case 'D': if (r.offset + 8 <= buffer.byteLength) props.push(r.getFloat64()); break;
        case 'L': if (r.offset + 8 <= buffer.byteLength) props.push(r.getInt64()); break;
        case 'S': {
          if (r.offset + 4 > buffer.byteLength) { r.offset = propsEnd; break; }
          const slen = r.getUint32();
          props.push(r.getString(slen));
          break;
        }
        case 'R': {
          if (r.offset + 4 > buffer.byteLength) { r.offset = propsEnd; break; }
          const rlen = r.getUint32();
          props.push(r.getBytes(rlen));
          break;
        }
        case 'f':
        case 'd':
        case 'l':
        case 'i':
        case 'b':
        case 'c': {
          if (r.offset + 12 > buffer.byteLength) { r.offset = propsEnd; break; }
          const arrLen = r.getUint32();
          const encoding = r.getUint32();
          const compLen = r.getUint32();
          const raw = r.getBytes(compLen);
          const bytes = encoding === 1 && raw.byteLength > 0 ? await decompressZlib(raw) : raw;
          props.push(decodeTypedArrayFromBytes(code, bytes, arrLen));
          break;
        }
        default:
          // Tipo de propiedad desconocido o extensión del exportador: saltar al final de las propiedades sin abortar el FBX.
          r.offset = propsEnd;
          i = numProps;
          break;
      }
    }
    if (r.offset < propsEnd) r.offset = propsEnd;

    const children = [];
    while (r.offset + sentinelSize <= endOffset) {
      const child = await readNode();
      if (!child) break;
      children.push(child);
    }
    if (endOffset > r.offset) r.offset = endOffset;
    return { name, props, children };
  };

  const rootChildren = [];
  while (r.offset + sentinelSize <= buffer.byteLength) {
    const node = await readNode();
    if (!node) break;
    rootChildren.push(node);
  }
  return { version, children: rootChildren };
}

// ---------------------------------------------------------------------------
// Parser ASCII FBX (soporta FBX 6.x / 7.x ASCII)
// ---------------------------------------------------------------------------
function tokenizeAsciiFbx(text) {
  const tokens = [];
  const n = text.length;
  let i = 0;
  while (i < n) {
    const ch = text.charCodeAt(i);
    // whitespace or comma
    if (ch <= 32 || ch === 44) { i++; continue; }
    // comment ; ... \n
    if (ch === 59) {
      while (i < n && text.charCodeAt(i) !== 10) i++;
      continue;
    }
    // { } :
    if (ch === 123 || ch === 125 || ch === 58) {
      tokens.push({ t: 'sym', v: text[i] });
      i++;
      continue;
    }
    // string "..." (en ASCII FBX las barras invertidas de rutas Windows son literales)
    if (ch === 34) {
      i++;
      let s = '';
      while (i < n) {
        const c = text[i];
        if (c === '"') { i++; break; }
        s += c;
        i++;
      }
      tokens.push({ t: 'str', v: s });
      continue;
    }
    // *N array length
    if (ch === 42) {
      i++;
      let num = '';
      while (i < n && text.charCodeAt(i) >= 48 && text.charCodeAt(i) <= 57) {
        num += text[i++];
      }
      tokens.push({ t: 'arr', v: Number(num) || 0 });
      continue;
    }
    // word / number
    let start = i;
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c <= 32 || c === 44 || c === 58 || c === 123 || c === 125 || c === 59 || c === 34) break;
      i++;
    }
    const word = text.slice(start, i);
    if (/^[+-]?\d{16,}$/.test(word)) {
      // Conservar enteros grandes (IDs FBX de 64 bits / KeyTime) sin pérdida de precisión en float64.
      tokens.push({ t: 'num', v: word });
    } else if (/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(word)) {
      tokens.push({ t: 'num', v: Number(word) });
    } else {
      tokens.push({ t: 'id', v: word });
    }
  }
  return tokens;
}

function parseAsciiFbx(text) {
  const tokens = tokenizeAsciiFbx(text);
  let pos = 0;
  let version = 7400;

  const parseValue = () => {
    const tok = tokens[pos];
    if (!tok) return null;
    if (tok.t === 'str') { pos++; return tok.v; }
    if (tok.t === 'num') { pos++; return tok.v; }
    if (tok.t === 'id') {
      pos++;
      if (tok.v === 'T' || tok.v === 'Y' || tok.v === 'true') return true;
      if (tok.v === 'F' || tok.v === 'N' || tok.v === 'false') return false;
      return tok.v;
    }
    return null;
  };

  const parseNode = () => {
    const nameTok = tokens[pos];
    if (!nameTok || nameTok.t !== 'id') return null;
    const name = nameTok.v;
    pos++;
    if (tokens[pos]?.t === 'sym' && tokens[pos].v === ':') pos++;

    const props = [];
    while (pos < tokens.length) {
      const cur = tokens[pos];
      if (cur.t === 'sym' && (cur.v === '{' || cur.v === '}')) break;
      if (cur.t === 'id' && tokens[pos + 1]?.t === 'sym' && tokens[pos + 1].v === ':') break;
      if (cur.t === 'arr') {
        pos++;
        continue;
      }
      const val = parseValue();
      if (val !== null) props.push(val);
      else break;
    }

    const children = [];
    if (tokens[pos]?.t === 'sym' && tokens[pos].v === '{') {
      pos++; // skip {
      if (tokens[pos]?.t === 'id' && tokens[pos].v === 'a' && tokens[pos + 1]?.t === 'sym' && tokens[pos + 1].v === ':') {
        pos += 2; // skip a:
        const arr = [];
        while (pos < tokens.length) {
          const cur = tokens[pos];
          if (cur.t === 'sym' && cur.v === '}') break;
          if (cur.t === 'num') { arr.push(cur.v); pos++; }
          else if (cur.t === 'str') { arr.push(cur.v); pos++; }
          else pos++;
        }
        if (tokens[pos]?.v === '}') pos++;
        return { name, props: [arr], children: [] };
      }
      while (pos < tokens.length) {
        const cur = tokens[pos];
        if (cur.t === 'sym' && cur.v === '}') { pos++; break; }
        const child = parseNode();
        if (child) children.push(child);
        else pos++;
      }
    }

    if (name === 'FBXVersion' && typeof props[0] === 'number') {
      version = props[0];
    }
    return { name, props, children };
  };

  const rootChildren = [];
  while (pos < tokens.length) {
    const node = parseNode();
    if (node) rootChildren.push(node);
    else pos++;
  }
  return { version, children: rootChildren };
}

// ---------------------------------------------------------------------------
// Consultas en el árbol FBX normalizado
// ---------------------------------------------------------------------------
function findChild(node, name) {
  if (!node?.children) return null;
  for (let i = 0; i < node.children.length; i++) {
    if (node.children[i].name === name) return node.children[i];
  }
  return null;
}

function findChildren(node, name) {
  const out = [];
  if (!node?.children) return out;
  for (let i = 0; i < node.children.length; i++) {
    if (node.children[i].name === name) out.push(node.children[i]);
  }
  return out;
}

function getArrayProp(node, childName) {
  const c = findChild(node, childName);
  if (!c) return null;
  if (Array.isArray(c.props[0]) || ArrayBuffer.isView(c.props[0])) return c.props[0];
  if (c.props.length > 0) return c.props;
  return null;
}

function getScalarProp(node, childName, fallback = undefined) {
  const c = findChild(node, childName);
  if (!c || !c.props.length) return fallback;
  return c.props[0];
}

function readProperties70(node) {
  const out = {};
  const p70 = findChild(node, 'Properties70') || findChild(node, 'Properties60');
  if (!p70) return out;
  for (const child of p70.children) {
    if (child.name !== 'P' && child.name !== 'Property') continue;
    const pName = String(child.props[0] || '');
    if (!pName) continue;
    // FBX P: [propName, type1, type2, flags, ...values] (Properties60 omits flags sometimes -> 3+values)
    const vals = child.name === 'P' ? child.props.slice(4) : child.props.slice(3);
    out[pName] = vals.length === 1 ? vals[0] : vals;
  }
  return out;
}

function toVec3Array(val, def) {
  if (Array.isArray(val) && val.length >= 3) {
    return [Number(val[0]) || 0, Number(val[1]) || 0, Number(val[2]) || 0];
  }
  return def;
}

// ---------------------------------------------------------------------------
// Rotaciones FBX (grados + orden FBX) -> Quat
// ---------------------------------------------------------------------------
const ORDER_MAP = {
  0: [0, 1, 2], // XYZ -> Rz * Ry * Rx
  1: [0, 2, 1], // XZY -> Ry * Rz * Rx
  2: [1, 2, 0], // YZX -> Rx * Rz * Ry
  3: [1, 0, 2], // YXZ -> Rz * Rx * Ry
  4: [2, 0, 1], // ZXY -> Ry * Rx * Rz
  5: [2, 1, 0], // ZYX -> Rx * Ry * Rz
};

const _axX = new Vec3(1, 0, 0);
const _axY = new Vec3(0, 1, 0);
const _axZ = new Vec3(0, 0, 1);
const _axisList = [_axX, _axY, _axZ];
const _qStep = new Quat();

function quatFromFbxEulerDeg(dx, dy, dz, order = 0) {
  const seq = ORDER_MAP[order] || ORDER_MAP[0];
  const rads = [(Number(dx) || 0) * DEG2RAD, (Number(dy) || 0) * DEG2RAD, (Number(dz) || 0) * DEG2RAD];
  const q = new Quat(0, 0, 0, 1);
  // Extrinsic axis application in sequence: q = q_last * ... * q_first
  for (let i = 0; i < 3; i++) {
    const axisIdx = seq[i];
    const ang = rads[axisIdx];
    if (Math.abs(ang) > 1e-10) {
      _qStep.setFromAxisAngle(_axisList[axisIdx], ang);
      q.premultiply(_qStep);
    }
  }
  return q.normalize();
}

function evalFbxLocalQuaternion(props, lclRotDeg) {
  const order = Number(props.RotationOrder ?? 0) | 0;
  const pre = toVec3Array(props.PreRotation, [0, 0, 0]);
  const post = toVec3Array(props.PostRotation, [0, 0, 0]);
  const qPre = quatFromFbxEulerDeg(pre[0], pre[1], pre[2], 0);
  const qLcl = quatFromFbxEulerDeg(lclRotDeg[0], lclRotDeg[1], lclRotDeg[2], order);
  const qPost = quatFromFbxEulerDeg(post[0], post[1], post[2], 0);
  // FBX: R_total = Rpre * R * inv(Rpost) (PostRotation inverts in FBX SDK unless zero)
  qPost.conjugate();
  return qPre.multiply(qLcl).multiply(qPost).normalize();
}

function mat4FromFbx16(arr) {
  const m = new Mat4();
  if (arr && arr.length >= 16) {
    for (let i = 0; i < 16; i++) m.elements[i] = Number(arr[i]) || 0;
  }
  return m;
}

// ---------------------------------------------------------------------------
// Parser lógico de escena FBX
// ---------------------------------------------------------------------------
// A qué ranura del material va una textura según el nombre de la propiedad con la que se conecta en el FBX
// (DiffuseColor, NormalMap, Bump, TransparentColor, "Maya|TEX_ao_map"...). Devuelve:
// 'diffuse' | 'normal' | 'emissive' | 'roughness' | 'metalness' | 'ao' | 'opacity' | 'ignore' | 'unknown'.
function classifyFbxTextureSlot(prop, fileName = '') {
  const p = String(prop || '').toLowerCase();
  const f = String(fileName || '').toLowerCase();
  if (!p) return 'unknown';
  if (/normal|nrm/.test(p)) return 'normal';
  if (/bump/.test(p)) {
    // "Bump" en FBX suele ser altura, pero muchos exportadores guardan ahí el mapa de normales.
    return /(normal|nrm|(^|[^a-z])nor([^a-z]|$)|[_.\-]n\.)/.test(f) ? 'normal' : 'ignore';
  }
  if (/emissi|emit|glow/.test(p)) return 'emissive';
  if (/rough/.test(p)) return 'roughness';
  if (/metal/.test(p)) return 'metalness';
  if (/occlusion|(^|[^a-z])ao([^a-z]|$)/.test(p)) return 'ao';
  if (/diffuse|basecolor|base_color|albedo|color_map|colormap/.test(p)) return 'diffuse';
  if (/transparen|opacity|(^|[^a-z])alpha/.test(p)) return 'opacity';
  if (/specular|shininess|glossi|reflection|ambient|displacement|height|sheen|clearcoat/.test(p)) return 'ignore';
  return 'unknown';
}

class FBXSceneBuilder {
  constructor(tree, basePath = '', resources = null) {
    this.tree = tree;
    this.base = basePath;
    this.resources = resources;
    this.objectsById = new Map();
    this.connsOut = new Map(); // childId -> [{ toId, prop }]
    this.connsIn = new Map();  // parentId -> [{ fromId, prop }]
    this.textures = new Map();        // id -> Texture (versión sRGB o la primera que se pidió)
    this.textureSources = new Map();  // id -> { dataUrl, name, file, props } (datos para crear cada variante)
    this.textureVariants = new Map(); // `${id}|${colorSpace}` -> Texture
    this.materials = new Map();
    this.videos = new Map();
    this.geometries = new Map();
    this.models = new Map();
    this.deformers = new Map();
    this.animStacks = [];
    this.animLayers = new Map();
    this.animCurveNodes = new Map();
    this.animCurves = new Map();
    this.modelProps = new Map();
    this.sceneNodes = new Map(); // fbxId -> Object3D
  }

  async build() {
    this.indexObjectsAndConnections();
    const globalProps = this.readGlobalSettings();

    await this.buildVideos();
    await this.buildTextures();
    this.buildMaterials();
    this.buildModels();
    this.buildHierarchy();
    this.buildGeometriesAndSkinning();

    const root = new Object3D();
    root.name = 'FBXScene';

    // Conectar nodos raíz (cuyo padre es '0' o no está en sceneNodes)
    for (const [id, node] of this.models.entries()) {
      const obj = this.sceneNodes.get(id);
      if (!obj) continue;
      let hasParentModel = false;
      const out = this.connsOut.get(id) || [];
      for (const rel of out) {
        if (rel.toId !== '0' && this.sceneNodes.has(rel.toId)) {
          hasParentModel = true;
          break;
        }
      }
      if (!hasParentModel) {
        root.add(obj);
      }
    }

    // Conversión de ejes si el archivo es Z-Up (UpAxis === 2)
    const upAxis = Number(globalProps.UpAxis ?? 1);
    const upSign = Number(globalProps.UpAxisSign ?? 1);
    let sceneRoot = root;
    if (upAxis === 2) {
      const axisFix = new Object3D();
      axisFix.name = 'FBXScene';
      axisFix.rotation.x = upSign >= 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      axisFix.add(...root.children.slice());
      sceneRoot = axisFix;
    }

    // Si solo hay un hijo raíz en sceneRoot y sin rotación de eje, podemos desenrollar o mantener limpio
    if (sceneRoot.children.length === 1 && upAxis !== 2) {
      const only = sceneRoot.children[0];
      if (only && only.isObject3D && !only.isBone && sceneRoot.position.x === 0) {
        // Mantiene estructura predecible bajo un solo root si ya es único
        only.removeFromParent?.();
        sceneRoot = only;
      }
    }

    let meshCount = 0;
    let lightCount = 0;
    let boneCount = 0;
    sceneRoot.traverse((o) => {
      if (o.isMesh) meshCount++;
      else if (o.isLight) lightCount++;
      else if (o.isBone) boneCount++;
    });
    if (meshCount === 0 && lightCount === 0 && boneCount === 0) {
      throw new Error('FBXLoader: el archivo FBX no contiene geometría compatible.');
    }

    sceneRoot.updateWorldMatrix(true, true);
    this.bindAllSkinnedMeshes(sceneRoot);

    const animations = this.buildAnimations();

    return {
      scene: sceneRoot,
      animations,
      materials: Array.from(this.materials.values()),
      textures: Array.from(this.textures.values()),
    };
  }

  readGlobalSettings() {
    const gs = findChild(this.tree, 'GlobalSettings');
    return gs ? readProperties70(gs) : {};
  }

  indexObjectsAndConnections() {
    const objectsNode = findChild(this.tree, 'Objects');
    if (objectsNode) {
      for (const obj of objectsNode.children) {
        const id = toFbxIdKey(obj.props[0]);
        if (!id) continue;
        this.objectsById.set(id, obj);
      }
    }

    const connNode = findChild(this.tree, 'Connections');
    if (connNode) {
      for (const c of connNode.children) {
        if (c.name !== 'C' && c.name !== 'Connect') continue;
        // C: "OO", childId, parentId   |   C: "OP", childId, parentId, propName
        const relType = String(c.props[0] || '');
        const fromId = toFbxIdKey(c.props[1]);
        const toId = toFbxIdKey(c.props[2]);
        const prop = c.props[3] !== undefined ? String(c.props[3]) : '';
        if (!fromId || !toId) continue;

        let outList = this.connsOut.get(fromId);
        if (!outList) { outList = []; this.connsOut.set(fromId, outList); }
        outList.push({ relType, toId, prop });

        let inList = this.connsIn.get(toId);
        if (!inList) { inList = []; this.connsIn.set(toId, inList); }
        inList.push({ relType, fromId, prop });
      }
    }

    for (const [id, obj] of this.objectsById.entries()) {
      switch (obj.name) {
        case 'Geometry': this.geometries.set(id, obj); break;
        case 'Model': this.models.set(id, obj); break;
        case 'Deformer': this.deformers.set(id, obj); break;
        case 'AnimationStack': this.animStacks.push(obj); break;
        case 'AnimationLayer': this.animLayers.set(id, obj); break;
        case 'AnimationCurveNode': this.animCurveNodes.set(id, obj); break;
        case 'AnimationCurve': this.animCurves.set(id, obj); break;
      }
    }
  }

  async resolveImageSource(filename) {
    if (!filename) return null;
    const norm = normalizePath(filename);
    const basename = norm.split('/').pop()?.toLowerCase() || '';

    if (this.resources) {
      const file = lookupArchiveResource(this.resources, filename, { preferTexture: true });
      if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const mime = file.type || detectMimeFromBytes(bytes, file.name);
        return `data:${mime};base64,${uint8ToBase64(bytes)}`;
      }
    }

    if (this.base && !/^(data:|blob:|https?:)/i.test(filename) && typeof fetch === 'function') {
      try {
        const res = await fetch(this.base + encodeURI(norm));
        if (res.ok) {
          const buf = await res.arrayBuffer();
          const bytes = new Uint8Array(buf);
          const mime = res.headers?.get('content-type') || detectMimeFromBytes(bytes, filename);
          return `data:${mime};base64,${uint8ToBase64(bytes)}`;
        }
      } catch {
        /* ignore missing external image */
      }
    }
    return null;
  }

  async buildVideos() {
    for (const [id, obj] of this.objectsById.entries()) {
      if (obj.name !== 'Video') continue;
      const contentNode = findChild(obj, 'Content');
      const relFile = getScalarProp(obj, 'RelativeFilename', '')
        || getScalarProp(obj, 'Filename', '')
        || getScalarProp(obj, 'FileName', '');
      let dataUrl = null;

      if (contentNode && contentNode.props.length > 0) {
        const raw = contentNode.props[0];
        if (raw instanceof Uint8Array && raw.byteLength > 0) {
          const mime = detectMimeFromBytes(raw, relFile);
          dataUrl = `data:${mime};base64,${uint8ToBase64(raw)}`;
        } else if (typeof raw === 'string' && raw.length > 0) {
          const joined = contentNode.props.filter((p) => typeof p === 'string').join('');
          const bytes = base64ToUint8(joined);
          if (bytes.length > 0) {
            const mime = detectMimeFromBytes(bytes, relFile);
            dataUrl = `data:${mime};base64,${uint8ToBase64(bytes)}`;
          }
        }
      }

      if (!dataUrl && relFile) {
        dataUrl = await this.resolveImageSource(relFile);
      }

      if (dataUrl) {
        this.videos.set(id, { dataUrl, filename: relFile });
      }
    }
  }

  async buildTextures() {
    for (const [id, obj] of this.objectsById.entries()) {
      if (obj.name !== 'Texture') continue;
      const relFile = getScalarProp(obj, 'RelativeFilename', '')
        || getScalarProp(obj, 'FileName', '')
        || getScalarProp(obj, 'Filename', '');
      let dataUrl = null;

      const ins = this.connsIn.get(id) || [];
      for (const rel of ins) {
        const vid = this.videos.get(rel.fromId);
        if (vid?.dataUrl) { dataUrl = vid.dataUrl; break; }
      }
      if (!dataUrl && relFile) {
        dataUrl = await this.resolveImageSource(relFile);
      }

      if (dataUrl) {
        const { name } = getFbxObjectNameAndType(obj);
        this.textureSources.set(id, {
          dataUrl,
          name: name || 'Texture',
          file: relFile || '',
          props: readProperties70(obj),
        });
      }
    }
  }

  // Devuelve la textura `id` en el espacio de color pedido ('srgb' para color, 'linear' para normales y datos).
  // Cada variante es una textura propia (no se muta una compartida), con el tiling/offset/wrap que traía el FBX.
  getTexture(id, colorSpace = 'srgb') {
    const key = id + '|' + colorSpace;
    if (this.textureVariants.has(key)) return this.textureVariants.get(key);
    const src = this.textureSources.get(id);
    if (!src) return null;
    const p = src.props || {};
    const scl = toVec3Array(p.Scaling, [1, 1, 1]);
    const trn = toVec3Array(p.Translation, [0, 0, 0]);
    const tex = Texture.load(src.dataUrl, {
      flipY: true,
      wrapS: Number(p.WrapModeU) === 1 ? 'clamp' : 'repeat',
      wrapT: Number(p.WrapModeV) === 1 ? 'clamp' : 'repeat',
      colorSpace,
    });
    tex.name = src.name;
    tex.userData = { ...(tex.userData || {}), sourceFile: src.file, customName: src.file ? String(src.file).split(/[\\/]/).pop() : src.name };
    if (scl[0] !== 0 && scl[1] !== 0 && (scl[0] !== 1 || scl[1] !== 1)) tex.repeat.set(scl[0], scl[1]);
    if (trn[0] !== 0 || trn[1] !== 0) tex.offset.set(trn[0], trn[1]);
    this.textureVariants.set(key, tex);
    if (!this.textures.has(id)) this.textures.set(id, tex);
    return tex;
  }

  buildMaterials() {
    const usedTextureIds = new Set();
    for (const [id, obj] of this.objectsById.entries()) {
      if (obj.name !== 'Material') continue;
      const p = readProperties70(obj);
      const name = getFbxObjectNameAndType(obj).name || `Material_${id}`;

      const diff = toVec3Array(p.DiffuseColor || p.Diffuse, [0.8, 0.8, 0.8]);
      const diffFactor = p.DiffuseFactor !== undefined ? Number(p.DiffuseFactor) : 1;
      const emissive = toVec3Array(p.EmissiveColor || p.Emissive, [0, 0, 0]);
      const emissiveFactor = p.EmissiveFactor !== undefined ? Number(p.EmissiveFactor) : 1;
      const shininess = p.Shininess !== undefined ? Number(p.Shininess) : (p.ShininessExponent !== undefined ? Number(p.ShininessExponent) : 32);

      let opacity = 1;
      if (p.Opacity !== undefined) {
        opacity = Number(p.Opacity);
      } else if (p.TransparencyFactor !== undefined) {
        const tf = Number(p.TransparencyFactor);
        if (Number.isFinite(tf) && tf > 0) {
          if (p.TransparentColor !== undefined) {
            const tc = toVec3Array(p.TransparentColor, [0, 0, 0]);
            const tcAvg = (Math.max(0, tc[0]) + Math.max(0, tc[1]) + Math.max(0, tc[2])) / 3;
            opacity = 1 - tf * tcAvg;
          } else {
            // Muchos exportadores (Blender/Maya/3ds Max) escriben TransparencyFactor=1 sin TransparentColor para materiales opacos.
            opacity = tf >= 0.999 ? 1 : 1 - tf;
          }
        }
      }
      if (!Number.isFinite(opacity)) opacity = 1;
      opacity = Math.max(0, Math.min(1, opacity));

      const opts = {
        color: [
          Math.max(0, Math.min(1, diff[0] * diffFactor)),
          Math.max(0, Math.min(1, diff[1] * diffFactor)),
          Math.max(0, Math.min(1, diff[2] * diffFactor)),
        ],
        emissive: [
          Math.max(0, Math.min(1, emissive[0] * emissiveFactor)),
          Math.max(0, Math.min(1, emissive[1] * emissiveFactor)),
          Math.max(0, Math.min(1, emissive[2] * emissiveFactor)),
        ],
        shininess: Math.max(1, shininess),
        opacity,
        transparent: opacity < 0.999,
      };

      const hasExplicitRoughness = p.Roughness !== undefined;
      const hasExplicitMetal = p.Metallic !== undefined || p.Metalness !== undefined;
      if (hasExplicitRoughness || hasExplicitMetal) {
        opts.hasPbr = true;
        opts.roughness = Math.max(0.04, Math.min(1, Number(p.Roughness ?? 0.6)));
        opts.metalness = Math.max(0, Math.min(1, Number(p.Metallic ?? p.Metalness ?? 0)));
      }

      let diffuseId = null;
      let opacityId = null;
      const ins = this.connsIn.get(id) || [];
      for (const rel of ins) {
        if (!this.textureSources.has(rel.fromId)) continue;
        const src = this.textureSources.get(rel.fromId);
        const slot = classifyFbxTextureSlot(rel.prop, src.file || src.name);
        if (slot === 'normal') {
          opts.normalMap = this.getTexture(rel.fromId, 'linear');
          usedTextureIds.add(rel.fromId);
        } else if (slot === 'emissive') {
          opts.emissiveMap = this.getTexture(rel.fromId, 'srgb');
          usedTextureIds.add(rel.fromId);
        } else if (slot === 'roughness') {
          opts.roughnessMap = this.getTexture(rel.fromId, 'linear');
          usedTextureIds.add(rel.fromId);
        } else if (slot === 'metalness') {
          opts.metalnessMap = this.getTexture(rel.fromId, 'linear');
          usedTextureIds.add(rel.fromId);
        } else if (slot === 'ao') {
          opts.aoMap = this.getTexture(rel.fromId, 'linear');
          usedTextureIds.add(rel.fromId);
        } else if (slot === 'diffuse') {
          diffuseId = rel.fromId;
        } else if (slot === 'opacity') {
          opacityId = rel.fromId;
        } else if (slot === 'unknown' && diffuseId === null) {
          diffuseId = rel.fromId;  // propiedad desconocida: se usa como color solo si no hay otra
        }
      }
      if (diffuseId !== null) {
        // Una textura de color explícita siempre gana a una "desconocida" anterior.
        opts.map = this.getTexture(diffuseId, 'srgb');
        usedTextureIds.add(diffuseId);
      }
      // TransparentColor apuntando a la misma imagen del color: el alfa de la textura recorta (hojas, rejas...).
      if (opacityId !== null && diffuseId !== null &&
          this.textureSources.get(opacityId).dataUrl === this.textureSources.get(diffuseId).dataUrl) {
        opts.alphaTest = 0.5;
        opts.side = 'double';
        opts.transparent = false;
        opts.opacity = 1;
      } else if (opacityId !== null && opts.opacity <= 0.001) {
        // Si hay mapa de opacidad conectado, no dejar Opacity=0 invisible al material entero.
        opts.opacity = 1;
      }

      // Mapa de normales / AO / rugosidad / metalicidad => el material usa la sección PBR.
      if (opts.normalMap || opts.aoMap || opts.roughnessMap || opts.metalnessMap) {
        opts.hasPbr = true;
        if (opts.roughnessMap && !hasExplicitRoughness) opts.roughness = 1;
        if (opts.metalnessMap && !hasExplicitMetal) opts.metalness = 1;
      }

      if (opts.map && opts.color[0] === 0 && opts.color[1] === 0 && opts.color[2] === 0) {
        opts.color = [1, 1, 1];
      }

      const mat = new StandardMaterial(opts);
      mat.name = name;
      this.materials.set(id, mat);
    }
    // Texturas que ninguna ranura usó: se dejan disponibles (en color) para que el editor las ofrezca.
    for (const id of this.textureSources.keys()) {
      if (!usedTextureIds.has(id)) this.getTexture(id, 'srgb');
    }
  }

  buildModels() {
    const usedNames = new Map();
    const uniqueName = (raw) => {
      const base = raw || 'Node';
      const n = usedNames.get(base) || 0;
      usedNames.set(base, n + 1);
      return n === 0 ? base : `${base}_${n}`;
    };

    for (const [id, obj] of this.objectsById.entries()) {
      if (obj.name !== 'Model') continue;

      const meta = getFbxObjectNameAndType(obj);
      const rawName = meta.name || `Node_${id}`;
      const modelType = meta.type || 'Null';
      const props = readProperties70(obj);
      this.modelProps.set(id, props);

      // Detectar si tiene NodeAttribute de luz
      let lightObj = null;
      const ins = this.connsIn.get(id) || [];
      for (const rel of ins) {
        const attrNode = this.objectsById.get(rel.fromId);
        if (attrNode && attrNode.name === 'NodeAttribute' && getFbxObjectNameAndType(attrNode).type === 'Light') {
          const lp = readProperties70(attrNode);
          const col = toVec3Array(lp.Color, [1, 1, 1]);
          const intensity = (Number(lp.Intensity ?? 100) / 100);
          const lType = Number(lp.LightType ?? 0) | 0; // 0=point, 1=directional, 2=spot
          if (lType === 1) {
            lightObj = new DirectionalLight(col, intensity);
          } else if (lType === 2) {
            const angle = (Number(lp.OuterAngle ?? 45) * 0.5) * DEG2RAD;
            lightObj = new SpotLight(col, intensity, 0, angle, 0.25, 2);
          } else {
            lightObj = new PointLight(col, intensity, 0, 2);
          }
          break;
        }
      }

      let node;
      if (lightObj) {
        node = lightObj;
      } else if (modelType === 'LimbNode' || modelType === 'Root' || modelType === 'Limb') {
        node = new Bone();
      } else {
        node = new Object3D();
      }

      node.name = uniqueName(rawName);
      node.userData.fbxId = id;
      node.userData.fbxOriginalName = rawName;
      node.userData.fbxModelType = modelType;

      const lclTrans = toVec3Array(props['Lcl Translation'], [0, 0, 0]);
      const lclRot = toVec3Array(props['Lcl Rotation'], [0, 0, 0]);
      const lclScale = toVec3Array(props['Lcl Scaling'], [1, 1, 1]);

      node.position.set(lclTrans[0], lclTrans[1], lclTrans[2]);
      node.quaternion.copy(evalFbxLocalQuaternion(props, lclRot));
      node.scale.set(
        lclScale[0] === 0 ? 1 : lclScale[0],
        lclScale[1] === 0 ? 1 : lclScale[1],
        lclScale[2] === 0 ? 1 : lclScale[2]
      );

      if (props.Visibility !== undefined && Number(props.Visibility) === 0) {
        node.visible = false;
      }

      this.sceneNodes.set(id, node);
    }
  }

  buildHierarchy() {
    for (const [id, node] of this.sceneNodes.entries()) {
      const outs = this.connsOut.get(id) || [];
      for (const rel of outs) {
        if (rel.relType !== 'OO') continue;
        const parentObj = this.sceneNodes.get(rel.toId);
        if (parentObj && parentObj !== node) {
          parentObj.add(node);
          break;
        }
      }
    }
  }

  prepareLayerAttribute(layerEl, itemSize) {
    if (!layerEl) return null;
    const dataArr =
      getArrayProp(layerEl, 'Normals') ||
      getArrayProp(layerEl, 'UV') ||
      getArrayProp(layerEl, 'Colors') ||
      getArrayProp(layerEl, 'Materials');
    if (!dataArr || !dataArr.length) return null;
    return {
      itemSize,
      mapping: String(getScalarProp(layerEl, 'MappingInformationType', 'ByPolygonVertex')),
      refType: String(getScalarProp(layerEl, 'ReferenceInformationType', 'Direct')),
      dataArr,
      indexArr:
        getArrayProp(layerEl, 'NormalsIndex') ||
        getArrayProp(layerEl, 'UVIndex') ||
        getArrayProp(layerEl, 'ColorIndex') ||
        getArrayProp(layerEl, 'MaterialsIndex'),
    };
  }

  sampleLayerAttribute(layer, polyVertIdx, controlIdx, polyIdx) {
    if (!layer) return null;
    const { itemSize, mapping, refType, dataArr, indexArr } = layer;
    let elemIdx = polyVertIdx;
    if (mapping === 'AllSame') {
      elemIdx = 0;
    } else if (mapping === 'ByPolygon') {
      elemIdx = polyIdx;
    } else if (mapping === 'ByVertice' || mapping === 'ByVertex') {
      elemIdx = controlIdx;
    }

    let directIdx = elemIdx;
    if ((refType === 'IndexToDirect' || refType === 'Index') && indexArr) {
      directIdx = indexArr[elemIdx] ?? 0;
    }

    const base = directIdx * itemSize;
    if (base < 0 || base + itemSize > dataArr.length) return null;
    const out = new Array(itemSize);
    for (let k = 0; k < itemSize; k++) out[k] = Number(dataArr[base + k]) || 0;
    return out;
  }

  extractSkinControlWeights(geoId) {
    const ins = this.connsIn.get(geoId) || [];
    let skinDeformerId = null;
    for (const rel of ins) {
      const def = this.deformers.get(rel.fromId);
      if (def && getFbxObjectNameAndType(def).type === 'Skin') {
        skinDeformerId = rel.fromId;
        break;
      }
    }
    if (skinDeformerId === null) return null;

    const bones = [];
    const boneInverses = [];
    const cpInfluences = new Map(); // controlPointIdx -> [{ boneIdx, weight }]
    let meshBindMatrix = null;

    const subRels = this.connsIn.get(skinDeformerId) || [];
    for (const rel of subRels) {
      const cluster = this.deformers.get(rel.fromId);
      if (!cluster || getFbxObjectNameAndType(cluster).type !== 'Cluster') continue;

      // Encontrar hueso conectado al cluster
      const clusterIns = this.connsIn.get(rel.fromId) || [];
      let boneNode = null;
      for (const cr of clusterIns) {
        const candidate = this.sceneNodes.get(cr.fromId);
        if (candidate) { boneNode = candidate; break; }
      }
      if (!boneNode) continue;

      if (!boneNode.isBone) {
        // Convertir a Bone conservando jerarquía si FBX lo marcó como Null/Mesh
        const b = new Bone();
        b.name = boneNode.name;
        b.position.copy(boneNode.position);
        b.quaternion.copy(boneNode.quaternion);
        b.scale.copy(boneNode.scale);
        b.userData = { ...boneNode.userData };
        const p = boneNode.parent;
        if (p) {
          p.remove(boneNode);
          p.add(b);
        }
        b.add(...boneNode.children.slice());
        this.sceneNodes.set(boneNode.userData.fbxId, b);
        boneNode = b;
      }

      const boneIndex = bones.length;
      bones.push(boneNode);

      const tLink = getArrayProp(cluster, 'TransformLink');
      const tMesh = getArrayProp(cluster, 'Transform');
      if (tMesh && tMesh.length >= 16 && !meshBindMatrix) {
        meshBindMatrix = mat4FromFbx16(tMesh);
      }

      if (tLink && tLink.length >= 16) {
        const mLink = mat4FromFbx16(tLink);
        boneInverses.push(new Mat4().copyInverse(mLink));
      } else {
        boneInverses.push(null);
      }

      const indexes = getArrayProp(cluster, 'Indexes') || [];
      const weights = getArrayProp(cluster, 'Weights') || [];
      const count = Math.min(indexes.length, weights.length);
      for (let k = 0; k < count; k++) {
        const cpIdx = indexes[k] | 0;
        const w = Number(weights[k]) || 0;
        if (w <= 1e-6) continue;
        let list = cpInfluences.get(cpIdx);
        if (!list) { list = []; cpInfluences.set(cpIdx, list); }
        list.push({ boneIdx: boneIndex, weight: w });
      }
    }

    if (!bones.length) return null;
    return { bones, boneInverses, cpInfluences, meshBindMatrix };
  }

  buildGeometriesAndSkinning() {
    this.pendingSkinnedBinds = [];

    for (const [modelId, modelObj] of this.models.entries()) {
      const node = this.sceneNodes.get(modelId);
      if (!node) continue;

      const ins = this.connsIn.get(modelId) || [];
      const geoEntries = [];
      const modelMats = [];
      for (const rel of ins) {
        if (this.geometries.has(rel.fromId)) geoEntries.push({ id: rel.fromId, node: this.geometries.get(rel.fromId) });
        else if (this.materials.has(rel.fromId)) modelMats.push(this.materials.get(rel.fromId));
      }
      // Soporte FBX 6.x: la geometría (Vertices/PolygonVertexIndex) vive directamente dentro del nodo Model.
      if (!geoEntries.length && getArrayProp(modelObj, 'Vertices') && getArrayProp(modelObj, 'PolygonVertexIndex')) {
        geoEntries.push({ id: modelId, node: modelObj });
      }
      if (!geoEntries.length) continue;
      const geoIds = geoEntries.map((g) => g.id);

      for (let gi = 0; gi < geoEntries.length; gi++) {
        const geoId = geoEntries[gi].id;
        const geoNode = geoEntries[gi].node;
        const rawPositions = getArrayProp(geoNode, 'Vertices');
        const rawPolyIdx = getArrayProp(geoNode, 'PolygonVertexIndex');
        if (!rawPositions || !rawPolyIdx || !rawPositions.length || !rawPolyIdx.length) continue;

        const normalLayer = this.prepareLayerAttribute(findChild(geoNode, 'LayerElementNormal'), 3);
        const uvLayers = findChildren(geoNode, 'LayerElementUV');
        const uv0Layer = this.prepareLayerAttribute(uvLayers[0] || null, 2);
        const uv1Layer = this.prepareLayerAttribute(uvLayers[1] || null, 2);
        const colorLayer = this.prepareLayerAttribute(findChild(geoNode, 'LayerElementColor'), 4);
        const matLayer = this.prepareLayerAttribute(findChild(geoNode, 'LayerElementMaterial'), 1);

        const skinInfo = this.extractSkinControlWeights(geoId);

        // Agrupar esquinas trianguladas por índice de material
        const groups = new Map();
        const getGroup = (matIdx) => {
          let g = groups.get(matIdx);
          if (!g) {
            g = { pos: [], nor: [], uv: [], uv1: [], col: [], cpIdx: [], hasNor: false, hasUv: false, hasUv1: false, hasCol: false };
            groups.set(matIdx, g);
          }
          return g;
        };

        let polyVertStart = 0;
        let polyIdx = 0;
        const poly = [];

        for (let i = 0; i < rawPolyIdx.length; i++) {
          const rawI = rawPolyIdx[i] | 0;
          const endOfPoly = rawI < 0;
          const cp = endOfPoly ? (~rawI) : rawI;
          poly.push({ cp, pv: i });

          if (!endOfPoly) continue;

          if (poly.length >= 3) {
            let matSlot = 0;
            if (matLayer) {
              const mArr = this.sampleLayerAttribute(matLayer, polyVertStart, poly[0].cp, polyIdx);
              if (mArr) matSlot = mArr[0] | 0;
            }
            const g = getGroup(matSlot);

            for (let t = 1; t < poly.length - 1; t++) {
              const tri = [poly[0], poly[t], poly[t + 1]];
              if (tri.some((c) => c.cp < 0 || c.cp * 3 + 2 >= rawPositions.length)) continue;
              for (let k = 0; k < 3; k++) {
                const corner = tri[k];
                const cpOffset = corner.cp * 3;
                g.pos.push(
                  Number(rawPositions[cpOffset]) || 0,
                  Number(rawPositions[cpOffset + 1]) || 0,
                  Number(rawPositions[cpOffset + 2]) || 0
                );
                g.cpIdx.push(corner.cp);

                const nor = this.sampleLayerAttribute(normalLayer, corner.pv, corner.cp, polyIdx);
                if (nor) { g.hasNor = true; g.nor.push(nor[0], nor[1], nor[2]); }
                else g.nor.push(0, 1, 0);

                const uv0 = this.sampleLayerAttribute(uv0Layer, corner.pv, corner.cp, polyIdx);
                if (uv0) { g.hasUv = true; g.uv.push(uv0[0], uv0[1]); }
                else g.uv.push(0, 0);

                if (uv1Layer) {
                  const uv1 = this.sampleLayerAttribute(uv1Layer, corner.pv, corner.cp, polyIdx);
                  if (uv1) { g.hasUv1 = true; g.uv1.push(uv1[0], uv1[1]); }
                  else g.uv1.push(0, 0);
                }

                if (colorLayer) {
                  const c = this.sampleLayerAttribute(colorLayer, corner.pv, corner.cp, polyIdx);
                  if (c) { g.hasCol = true; g.col.push(c[0], c[1], c[2], c[3]); }
                  else g.col.push(1, 1, 1, 1);
                }
              }
            }
          }

          poly.length = 0;
          polyVertStart = i + 1;
          polyIdx++;
        }

        const slotKeys = Array.from(groups.keys()).sort((a, b) => a - b);
        if (!slotKeys.length) continue;

        const attachMesh = (meshObj) => {
          if (slotKeys.length === 1 && geoIds.length === 1 && !node.isBone) {
            // Reemplazar node contenedor vacío por el Mesh manteniendo su padre/hijos/transform
            meshObj.name = node.name;
            meshObj.visible = node.visible;
            meshObj.position.copy(node.position);
            meshObj.quaternion.copy(node.quaternion);
            meshObj.scale.copy(node.scale);
            meshObj.userData = { ...node.userData };
            const parent = node.parent;
            const children = node.children.slice();
            if (parent) {
              const idx = parent.children.indexOf(node);
              parent.remove(node);
              parent.add(meshObj);
              if (idx >= 0) {
                parent.children.pop();
                parent.children.splice(idx, 0, meshObj);
              }
            }
            if (children.length) meshObj.add(...children);
            this.sceneNodes.set(modelId, meshObj);
          } else {
            node.add(meshObj);
          }
        };

        const mProps = this.modelProps.get(modelId) || {};
        const geoTrans = toVec3Array(mProps['GeometricTranslation'], [0, 0, 0]);
        const geoRot = toVec3Array(mProps['GeometricRotation'], [0, 0, 0]);
        const geoScale = toVec3Array(mProps['GeometricScaling'], [1, 1, 1]);
        const hasGeoPivot =
          geoTrans[0] !== 0 || geoTrans[1] !== 0 || geoTrans[2] !== 0 ||
          geoRot[0] !== 0 || geoRot[1] !== 0 || geoRot[2] !== 0 ||
          geoScale[0] !== 1 || geoScale[1] !== 1 || geoScale[2] !== 1;
        let geoMat = null;
        let geoNm = null;
        let geoDet3 = 1;
        if (hasGeoPivot) {
          geoMat = new Mat4().compose(
            new Vec3(geoTrans[0], geoTrans[1], geoTrans[2]),
            quatFromFbxEulerDeg(geoRot[0], geoRot[1], geoRot[2], 0),
            new Vec3(
              geoScale[0] === 0 ? 1 : geoScale[0],
              geoScale[1] === 0 ? 1 : geoScale[1],
              geoScale[2] === 0 ? 1 : geoScale[2]
            )
          );
          const ge = geoMat.elements;
          geoDet3 = ge[0] * (ge[5] * ge[10] - ge[9] * ge[6])
            - ge[4] * (ge[1] * ge[10] - ge[9] * ge[2])
            + ge[8] * (ge[1] * ge[6] - ge[5] * ge[2]);
          geoNm = new Float32Array(9);
          geoMat.normalMatrix(geoNm);
        }

        for (let si = 0; si < slotKeys.length; si++) {
          const matIdx = slotKeys[si];
          const g = groups.get(matIdx);
          const vCount = (g.pos.length / 3) | 0;
          if (!vCount) continue;

          if (geoMat) {
            const ge = geoMat.elements;
            for (let i = 0; i < g.pos.length; i += 3) {
              const x = g.pos[i], y = g.pos[i + 1], z = g.pos[i + 2];
              g.pos[i] = ge[0] * x + ge[4] * y + ge[8] * z + ge[12];
              g.pos[i + 1] = ge[1] * x + ge[5] * y + ge[9] * z + ge[13];
              g.pos[i + 2] = ge[2] * x + ge[6] * y + ge[10] * z + ge[14];
            }
            if (g.hasNor) {
              for (let i = 0; i < g.nor.length; i += 3) {
                const x = g.nor[i], y = g.nor[i + 1], z = g.nor[i + 2];
                let nx = geoNm[0] * x + geoNm[3] * y + geoNm[6] * z;
                let ny = geoNm[1] * x + geoNm[4] * y + geoNm[7] * z;
                let nz = geoNm[2] * x + geoNm[5] * y + geoNm[8] * z;
                const l = Math.hypot(nx, ny, nz) || 1;
                g.nor[i] = nx / l;
                g.nor[i + 1] = ny / l;
                g.nor[i + 2] = nz / l;
              }
            }
          }

          const geo = new Geometry();
          geo.setAttribute('position', new Float32Array(g.pos), 3);
          if (g.hasNor) geo.setAttribute('normal', new Float32Array(g.nor), 3);
          if (g.hasUv) geo.setAttribute('uv', new Float32Array(g.uv), 2);
          if (g.hasUv1) geo.setAttribute('uv1', new Float32Array(g.uv1), 2);
          if (g.hasCol) geo.setAttribute('color', new Float32Array(g.col), 4);

          const indices = vCount <= 65535 ? new Uint16Array(vCount) : new Uint32Array(vCount);
          if (geoDet3 < 0) {
            for (let k = 0; k + 2 < vCount; k += 3) {
              indices[k] = k;
              indices[k + 1] = k + 2;
              indices[k + 2] = k + 1;
            }
          } else {
            for (let k = 0; k < vCount; k++) indices[k] = k;
          }
          geo.setIndex(indices);
          if (!g.hasNor) geo.computeNormals();
          geo.ensureOutwardWinding({ hadExplicitNormals: Boolean(g.hasNor) });

          let baseMat = modelMats[matIdx] || modelMats[0] || new StandardMaterial({ color: 0xcbd5e1, roughness: 0.55 });
          let mat = baseMat;
          if (g.hasCol) {
            mat = baseMat.clone();
            mat.vertexColors = true;
          }

          let meshObj;
          if (skinInfo) {
            const skinIdx = new Float32Array(vCount * 4);
            const skinWt = new Float32Array(vCount * 4);
            for (let v = 0; v < vCount; v++) {
              const list = skinInfo.cpInfluences.get(g.cpIdx[v]);
              const b4 = v * 4;
              if (!list || !list.length) {
                skinIdx[b4] = 0;
                skinWt[b4] = 1;
                continue;
              }
              const sorted = list.length <= 4 ? list : list.slice().sort((a, b) => b.weight - a.weight).slice(0, 4);
              let sum = 0;
              for (let j = 0; j < sorted.length; j++) sum += sorted[j].weight;
              const inv = sum > 1e-5 ? 1 / sum : 1;
              for (let j = 0; j < sorted.length; j++) {
                skinIdx[b4 + j] = sorted[j].boneIdx;
                skinWt[b4 + j] = sorted[j].weight * inv;
              }
            }
            geo.setAttribute('skinIndex', skinIdx, 4);
            geo.setAttribute('skinWeight', skinWt, 4);

            meshObj = new SkinnedMesh(geo, mat);
            this.pendingSkinnedBinds.push({ mesh: meshObj, skinInfo });
          } else {
            meshObj = new Mesh(geo, mat);
          }

          meshObj.castShadow = true;
          meshObj.receiveShadow = true;
          meshObj.name = slotKeys.length > 1 ? `${node.name}_mat${matIdx}` : node.name;
          attachMesh(meshObj);
        }
      }
    }
  }

  bindAllSkinnedMeshes(sceneRoot) {
    if (!this.pendingSkinnedBinds?.length) return;
    const axisFixMat = sceneRoot.rotation.x !== 0
      ? new Mat4().compose(new Vec3(0, 0, 0), sceneRoot.quaternion, new Vec3(1, 1, 1))
      : null;

    for (const { mesh, skinInfo } of this.pendingSkinnedBinds) {
      const { bones, boneInverses, meshBindMatrix } = skinInfo;
      const resolvedInverses = bones.map((b, i) => {
        const inv = boneInverses[i];
        if (inv) {
          if (axisFixMat) {
            // (axisFix * boneBind)^-1 = inv * inv(axisFix)
            const invFix = new Mat4().copyInverse(axisFixMat);
            return new Mat4().multiplyMatrices(inv, invFix);
          }
          return inv.clone();
        }
        b.updateWorldMatrix(true, false);
        return new Mat4().copyInverse(b.matrixWorld);
      });

      const skel = new Skeleton(bones, resolvedInverses);
      let bindMat = null;
      if (meshBindMatrix) {
        bindMat = axisFixMat ? new Mat4().multiplyMatrices(axisFixMat, meshBindMatrix) : meshBindMatrix.clone();
      } else {
        mesh.updateWorldMatrix(true, false);
        bindMat = mesh.matrixWorld.clone();
      }
      mesh.bind(skel, bindMat);
    }
  }

  readCurve(curveId) {
    const cNode = this.animCurves.get(curveId);
    if (!cNode) return null;
    const rawTimes = getArrayProp(cNode, 'KeyTime');
    const rawVals = getArrayProp(cNode, 'KeyValueFloat');
    if (!rawTimes || !rawVals || !rawTimes.length) return null;
    const len = Math.min(rawTimes.length, rawVals.length);
    const times = new Float64Array(len);
    const values = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      times[i] = Number(rawTimes[i]) / FBX_TICKS_PER_SECOND;
      values[i] = Number(rawVals[i]) || 0;
    }
    return { times, values };
  }

  sampleCurveAt(curve, t, fallback) {
    if (!curve || !curve.times.length) return fallback;
    const { times, values } = curve;
    const n = times.length;
    if (t <= times[0]) return values[0];
    if (t >= times[n - 1]) return values[n - 1];
    let lo = 0, hi = n - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] <= t) lo = mid + 1;
      else hi = mid - 1;
    }
    const i0 = Math.max(0, lo - 1);
    const i1 = Math.min(n - 1, i0 + 1);
    const span = times[i1] - times[i0];
    if (span <= 1e-7) return values[i0];
    const alpha = (t - times[i0]) / span;
    return values[i0] + (values[i1] - values[i0]) * alpha;
  }

  collectMergedTimes(curves) {
    const all = [];
    for (const c of curves) {
      if (!c) continue;
      for (let i = 0; i < c.times.length; i++) all.push(c.times[i]);
    }
    if (!all.length) return [];
    all.sort((a, b) => a - b);
    const out = [all[0]];
    for (let i = 1; i < all.length; i++) {
      if (all[i] - out[out.length - 1] > 1e-4) out.push(all[i]);
    }
    return out;
  }

  buildAnimations() {
    const clips = [];
    const stacks = this.animStacks.length
      ? this.animStacks
      : this.animLayers.size
      ? [{ props: [0, 'Take 001'], children: [], _fallbackLayers: Array.from(this.animLayers.keys()) }]
      : [];

    for (let si = 0; si < stacks.length; si++) {
      const stack = stacks[si];
      const stackId = toFbxIdKey(stack.props[0]);
      const stackName = getFbxObjectNameAndType(stack).name || `Animacion_${si + 1}`;
      const layerIds = stack._fallbackLayers || (this.connsIn.get(stackId) || []).map((r) => r.fromId);

      // modelId -> { T: curveNodeId, R: curveNodeId, S: curveNodeId }
      const modelBindings = new Map();

      for (const lid of layerIds) {
        if (!this.animLayers.has(lid)) continue;
        const cnRels = this.connsIn.get(lid) || [];
        for (const r of cnRels) {
          const cnId = r.fromId;
          if (!this.animCurveNodes.has(cnId)) continue;
          const outs = this.connsOut.get(cnId) || [];
          for (const o of outs) {
            if (!this.sceneNodes.has(o.toId)) continue;
            const prop = String(o.prop || '');
            let entry = modelBindings.get(o.toId);
            if (!entry) { entry = {}; modelBindings.set(o.toId, entry); }
            if (prop === 'Lcl Translation') entry.T = cnId;
            else if (prop === 'Lcl Rotation') entry.R = cnId;
            else if (prop === 'Lcl Scaling') entry.S = cnId;
          }
        }
      }

      if (!modelBindings.size) continue;

      const clip = new AnimationClip(stackName, -1);
      let maxTime = 0;

      const extractXYZCurves = (cnId) => {
        const cn = this.animCurveNodes.get(cnId);
        const props = cn ? readProperties70(cn) : {};
        const def = [
          Number(props['d|X'] ?? 0),
          Number(props['d|Y'] ?? 0),
          Number(props['d|Z'] ?? 0),
        ];
        const curves = { x: null, y: null, z: null, def };
        const ins = this.connsIn.get(cnId) || [];
        for (const cr of ins) {
          const curve = this.readCurve(cr.fromId);
          if (!curve) continue;
          const p = String(cr.prop || '');
          if (p === 'd|X' || p === 'X') curves.x = curve;
          else if (p === 'd|Y' || p === 'Y') curves.y = curve;
          else if (p === 'd|Z' || p === 'Z') curves.z = curve;
        }
        return curves;
      };

      for (const [modelId, b] of modelBindings.entries()) {
        const node = this.sceneNodes.get(modelId);
        if (!node) continue;
        const mProps = this.modelProps.get(modelId) || {};

        if (b.T !== undefined) {
          const cs = extractXYZCurves(b.T);
          cs.def = [node.position.x, node.position.y, node.position.z];
          const times = this.collectMergedTimes([cs.x, cs.y, cs.z]);
          if (times.length) {
            const vals = new Float32Array(times.length * 3);
            for (let i = 0; i < times.length; i++) {
              const t = times[i];
              if (t > maxTime) maxTime = t;
              vals[i * 3] = this.sampleCurveAt(cs.x, t, cs.def[0]);
              vals[i * 3 + 1] = this.sampleCurveAt(cs.y, t, cs.def[1]);
              vals[i * 3 + 2] = this.sampleCurveAt(cs.z, t, cs.def[2]);
            }
            clip.addTrack(new VectorKeyframeTrack(`${node.name}.position`, times, vals));
          }
        }

        if (b.R !== undefined) {
          const cs = extractXYZCurves(b.R);
          const lclBase = toVec3Array(mProps['Lcl Rotation'], cs.def);
          const times = this.collectMergedTimes([cs.x, cs.y, cs.z]);
          if (times.length) {
            const vals = new Float32Array(times.length * 4);
            for (let i = 0; i < times.length; i++) {
              const t = times[i];
              if (t > maxTime) maxTime = t;
              const rx = this.sampleCurveAt(cs.x, t, lclBase[0]);
              const ry = this.sampleCurveAt(cs.y, t, lclBase[1]);
              const rz = this.sampleCurveAt(cs.z, t, lclBase[2]);
              const q = evalFbxLocalQuaternion(mProps, [rx, ry, rz]);
              vals[i * 4] = q.x;
              vals[i * 4 + 1] = q.y;
              vals[i * 4 + 2] = q.z;
              vals[i * 4 + 3] = q.w;
            }
            clip.addTrack(new QuaternionKeyframeTrack(`${node.name}.quaternion`, times, vals));
          }
        }

        if (b.S !== undefined) {
          const cs = extractXYZCurves(b.S);
          cs.def = [node.scale.x, node.scale.y, node.scale.z];
          const times = this.collectMergedTimes([cs.x, cs.y, cs.z]);
          if (times.length) {
            const vals = new Float32Array(times.length * 3);
            for (let i = 0; i < times.length; i++) {
              const t = times[i];
              if (t > maxTime) maxTime = t;
              vals[i * 3] = this.sampleCurveAt(cs.x, t, cs.def[0]);
              vals[i * 3 + 1] = this.sampleCurveAt(cs.y, t, cs.def[1]);
              vals[i * 3 + 2] = this.sampleCurveAt(cs.z, t, cs.def[2]);
            }
            clip.addTrack(new VectorKeyframeTrack(`${node.name}.scale`, times, vals));
          }
        }
      }

      if (clip.tracks.length > 0) {
        clip.duration = maxTime;
        clips.push(clip);
      }
    }

    return clips;
  }
}

/**
 * Importador de modelos FBX (Binario 7.x con compresión zlib y ASCII FBX).
 * Soporta jerarquía, mallas multi-material, normales, UV0/UV1, vertex colors,
 * materiales, texturas embebidas/externas, esqueletos (SkinnedMesh) y clips de animación.
 */
export class FBXLoader {
  constructor(opts = {}) {
    this.autoScale = typeof opts.autoScale === 'object' ? opts.autoScale.enabled !== false : !!opts.autoScale;
    this.autoScaleOptions = {
      ...(typeof opts.autoScale === 'object' && opts.autoScale ? opts.autoScale : {}),
      ...(opts.autoScaleOptions || {}),
      ...(opts.scene ? { scene: opts.scene } : {}),
      ...(opts.targetSize !== undefined ? { targetSize: opts.targetSize } : {}),
    };
  }

  async load(url, onProgressOrOpts) {
    const opts = typeof onProgressOrOpts === 'object' && onProgressOrOpts ? onProgressOrOpts : {};
    const res = await fetch(url);
    if (!res.ok) throw new Error(`FBXLoader: no se pudo cargar ${url} (${res.status})`);
    const buffer = await res.arrayBuffer();
    const base = url.includes('/') ? url.slice(0, url.lastIndexOf('/') + 1) : '';
    return this.parse(buffer, base, null, opts);
  }

  async loadFile(file, extraFiles = [], opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    if (await isZipFileLike(file)) {
      const { ZipLoader } = await import('./ZipLoader.js');
      const files = await extractZipFilesRecursive([file], ZipLoader, {
        onProgress: onProgress ? (r, msg, d, t) => onProgress(r * 0.4, msg, d, t) : null,
      });
      const main = pickBestModelFile(files, ['fbx']);
      if (!main) throw new Error('FBXLoader: el ZIP no contiene ningún archivo .fbx.');
      return this.loadFile(main, files.filter((f) => f !== main), {
        ...opts,
        onProgress: onProgress ? (r, msg, d, t) => onProgress(0.4 + r * 0.6, msg, d, t) : null,
      });
    }
    const resources = buildResourceIndex([file, ...extraFiles], file);
    const total = Number(file?.size) || 0;
    let buffer;
    if (onProgress && total > 2 * 1024 * 1024 && typeof file.stream === 'function') {
      const reader = file.stream().getReader();
      const chunks = [];
      let got = 0;
      const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
      let lastYield = now();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.byteLength;
        const t = now();
        if (t - lastYield >= 40 || got >= total) {
          onProgress((got / total) * 0.45, `Leyendo ${file.name}…`, got, total);
          if (got < total) {
            await new Promise((r) => setTimeout(r, 0));
            lastYield = now();
          }
        }
      }
      const all = new Uint8Array(got);
      let o = 0;
      for (const c of chunks) { all.set(c, o); o += c.byteLength; }
      buffer = all.buffer;
    } else {
      buffer = await file.arrayBuffer();
      onProgress?.(0.45, `Leyendo ${file?.name || 'modelo FBX'}…`, total, total);
    }
    return this.parse(buffer, '', resources, {
      ...opts,
      onProgress: onProgress ? (r, msg, d, t) => onProgress(0.45 + r * 0.55, msg, d, t) : null,
    });
  }

  async parse(data, basePath = '', resources = null, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    let tree;
    onProgress?.(0.1, 'Analizando estructura FBX…');
    if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
      const buf = data instanceof ArrayBuffer
        ? data
        : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
      if (isBinaryFbx(buf)) {
        tree = await parseBinaryFbx(buf);
      } else {
        const text = decodeBytes(new Uint8Array(buf)).replace(/^\uFEFF/, '');
        tree = parseAsciiFbx(text);
      }
    } else if (typeof data === 'string') {
      tree = parseAsciiFbx(data.replace(/^\uFEFF/, ''));
    } else {
      throw new Error('FBXLoader: formato de entrada no compatible.');
    }

    onProgress?.(0.6, 'Construyendo mallas y texturas FBX…');
    await new Promise((r) => setTimeout(r, 0));
    const result = await new FBXSceneBuilder(tree, basePath, resources).build();
    const scaleOpt = opts.autoScale !== undefined ? opts.autoScale : this.autoScale;
    const scaleEnabled = typeof scaleOpt === 'object' ? scaleOpt.enabled !== false : !!scaleOpt;
    if (scaleEnabled) {
      const merged = {
        ...this.autoScaleOptions,
        ...(typeof scaleOpt === 'object' && scaleOpt ? scaleOpt : {}),
        ...opts,
      };
      result.autoScale = autoScaleObject(result.scene, merged);
      result.bounds = computeExactBounds(result.scene);
    }
    onProgress?.(1, 'Modelo FBX listo');
    return result;
  }
}
