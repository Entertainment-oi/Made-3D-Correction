import llamita from './llamita.js';
import cubito from './cubito.js';
import chispa from './chispa.js';
import guijarro from './guijarro.js';
import brotesito from './brotesito.js';
import pingui from './pingui.js';
import slime_azul from './slime_azul.js';
import gatito_box from './gatito_box.js';
import esferin from './esferin.js';
import prismita from './prismita.js';
import gota from './gota.js';
import zorrito from './zorrito.js';
import ranita from './ranita.js';
import cactus from './cactus.js';
import abejita from './abejita.js';
import estrella_mar from './estrella_mar.js';
import octa from './octa.js';
import buho from './buho.js';
import nube from './nube.js';
import toroide from './toroide.js';
import delfin from './delfin.js';
import medusa from './medusa.js';
import cristal_loto from './cristal_loto.js';
import robotin from './robotin.js';
import glitchy from './glitchy.js';
import alien from './alien.js';
import fantasma from './fantasma.js';
import ojo_astral from './ojo_astral.js';
import reloj_warp from './reloj_warp.js';
import espora_neon from './espora_neon.js';
import made3d_icon from './made3d_icon.js';
import fenix_beta from './fenix_beta.js';
import dragon_mesh from './dragon_mesh.js';
import unicornio_holo from './unicornio_holo.js';
import saturno_vivo from './saturno_vivo.js';
import leviatan_luz from './leviatan_luz.js';
import reno_vertex from './reno_vertex.js';
import osito_frost from './osito_frost.js';
import muneco_quad from './muneco_quad.js';
import galletita_bevel from './galletita_bevel.js';

export const PET_BODY_RENDERERS = {
  llamita,
  cubito,
  chispa,
  guijarro,
  brotesito,
  pingui,
  slime_azul,
  gatito_box,
  esferin,
  prismita,
  gota,
  zorrito,
  ranita,
  cactus,
  abejita,
  estrella_mar,
  octa,
  buho,
  nube,
  toroide,
  delfin,
  medusa,
  cristal_loto,
  robotin,
  glitchy,
  alien,
  fantasma,
  ojo_astral,
  reloj_warp,
  espora_neon,
  made3d_icon,
  fenix_beta,
  dragon_mesh,
  unicornio_holo,
  saturno_vivo,
  leviatan_luz,
  reno_vertex,
  osito_frost,
  muneco_quad,
  galletita_bevel,
};

export function renderDefaultPetBody({ p, s }) {
  return {
    faceY: 68,
    defs: `<radialGradient id="${g1}" cx="40%" cy="35%" r="65%"><stop offset="0%" stop-color="${c}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
    body: `<circle cx="60" cy="66" r="34" fill="url(#${g1})" />`,
  };
}
