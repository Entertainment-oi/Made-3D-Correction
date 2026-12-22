export const RARITY_ORDER = Object.freeze([
  'common',
  'uncommon',
  'rare',
  'strange',
  'legendary',
]);

export const RARITY_META = Object.freeze({
  common: {
    id: 'common',
    label: 'Común',
    labelEn: 'Common',
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.14)',
    border: 'rgba(148, 163, 184, 0.38)',
    glow: 'rgba(148, 163, 184, 0.25)',
    tier: 1,
    duplicateCoins: 60,
  },
  uncommon: {
    id: 'uncommon',
    label: 'Poco común',
    labelEn: 'Uncommon',
    color: '#34d399',
    bg: 'rgba(52, 211, 153, 0.14)',
    border: 'rgba(52, 211, 153, 0.42)',
    glow: 'rgba(52, 211, 153, 0.28)',
    tier: 2,
    duplicateCoins: 100,
  },
  rare: {
    id: 'rare',
    label: 'Raro',
    labelEn: 'Rare',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.45)',
    glow: 'rgba(56, 189, 248, 0.38)',
    tier: 3,
    duplicateCoins: 160,
  },
  strange: {
    id: 'strange',
    label: 'Extraño',
    labelEn: 'Strange',
    color: '#c084fc',
    bg: 'rgba(192, 132, 252, 0.16)',
    border: 'rgba(192, 132, 252, 0.52)',
    glow: 'rgba(192, 132, 252, 0.44)',
    tier: 4,
    duplicateCoins: 240,
  },
  legendary: {
    id: 'legendary',
    label: 'Legendario',
    labelEn: 'Legendary',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.18)',
    border: 'rgba(245, 158, 11, 0.68)',
    glow: 'rgba(245, 158, 11, 0.56)',
    tier: 5,
    duplicateCoins: 420,
  },
});

export const PET_SPECIES = Object.freeze([
  // ── COMMON (8) ───────────────────────────────────────────────────────────
  {
    id: 'llamita',
    name: 'Llamita',
    nameEn: 'Little Flame',
    rarity: 'common',
    starter: true,
    desc: 'La chispa viva de Made3D v0.2.5. Siempre dispuesta a acompañarte.',
    descEn: 'The living spark of Made3D v0.2.5. Always ready to keep you company.',
    primary: '#ff7a18',
    secondary: '#ffd166',
    core: '#fff7d6',
  },
  {
    id: 'cubito',
    name: 'Cubito',
    nameEn: 'Cubie',
    rarity: 'common',
    desc: 'Un cubo primitivo recién nacido de la escena por defecto.',
    descEn: 'A fresh primitive cube straight out of the default scene.',
    primary: '#64748b',
    secondary: '#94a3b8',
    core: '#e2e8f0',
  },
  {
    id: 'chispa',
    name: 'Chispa',
    nameEn: 'Emberling',
    rarity: 'common',
    desc: 'Pequeña brasa traviesa que salta cada vez que modelas.',
    descEn: 'A tiny playful ember that hops whenever you model.',
    primary: '#fb923c',
    secondary: '#fde047',
    core: '#fffbeb',
  },
  {
    id: 'guijarro',
    name: 'Guijarro',
    nameEn: 'Pebble',
    rarity: 'common',
    desc: 'Roca suave pulida en el modo escultura durante horas.',
    descEn: 'Smooth stone polished in sculpt mode for hours.',
    primary: '#78716c',
    secondary: '#a8a29e',
    core: '#e7e5e4',
  },
  {
    id: 'brotesito',
    name: 'Brotesito',
    nameEn: 'Sproutie',
    rarity: 'common',
    desc: 'Semilla optimista que germina cuando guardas tus avances.',
    descEn: 'Optimistic little sprout that grows when you save.',
    primary: '#4d7c0f',
    secondary: '#84cc16',
    core: '#ecfccb',
  },
  {
    id: 'pingui',
    name: 'Pingüi Poly',
    nameEn: 'Poly Penguin',
    rarity: 'common',
    desc: 'Pequeño pingüino de bajos polígonos amante del frío.',
    descEn: 'Low-poly little penguin who loves crisp renders.',
    primary: '#334155',
    secondary: '#64748b',
    core: '#f8fafc',
  },
  {
    id: 'slime_azul',
    name: 'Slime Gel',
    nameEn: 'Blue Slime',
    rarity: 'common',
    desc: 'Gelatina rebotona con física de resorte muy tierna.',
    descEn: 'Bouncy jelly buddy with adorable spring physics.',
    primary: '#2563eb',
    secondary: '#60a5fa',
    core: '#dbeafe',
  },
  {
    id: 'gatito_box',
    name: 'Mishi Voxel',
    nameEn: 'Voxel Kitty',
    rarity: 'common',
    desc: 'Gato curioso escondido en una caja recién importada.',
    descEn: 'Curious kitty hiding inside a newly imported box.',
    primary: '#ea580c',
    secondary: '#fdba74',
    core: '#fff7ed',
  },

  // ── UNCOMMON (8) ─────────────────────────────────────────────────────────
  {
    id: 'esferin',
    name: 'Esferín',
    nameEn: 'Spherey',
    rarity: 'uncommon',
    desc: 'Suave esfera subdividida con brillo de arcilla fresca.',
    descEn: 'Smooth subdivided sphere with a fresh clay sheen.',
    primary: '#10b981',
    secondary: '#6ee7b7',
    core: '#ecfdf5',
  },
  {
    id: 'prismita',
    name: 'Prismita',
    nameEn: 'Prismy',
    rarity: 'uncommon',
    desc: 'Cristal facetado que refleja las luces del estudio.',
    descEn: 'Faceted crystal that reflects your studio lights.',
    primary: '#14b8a6',
    secondary: '#5eead4',
    core: '#f0fdfa',
  },
  {
    id: 'gota',
    name: 'Gota Gel',
    nameEn: 'Gel Drop',
    rarity: 'uncommon',
    desc: 'Material translúcido con índice de refracción adorable.',
    descEn: 'Translucent jelly shader with an adorable IOR.',
    primary: '#22c55e',
    secondary: '#a3e635',
    core: '#f7fee7',
  },
  {
    id: 'zorrito',
    name: 'Zorrito Shade',
    nameEn: 'Shade Fox',
    rarity: 'uncommon',
    desc: 'Zorro ágil experto en atajos y curvas de animación.',
    descEn: 'Clever fox who knows every animation curve.',
    primary: '#c2410c',
    secondary: '#fb923c',
    core: '#fff7ed',
  },
  {
    id: 'ranita',
    name: 'Ranita Render',
    nameEn: 'Render Frog',
    rarity: 'uncommon',
    desc: 'Salta de nodo en nodo buscando el mejor shader.',
    descEn: 'Hops from node to node searching for the best shader.',
    primary: '#16a34a',
    secondary: '#4ade80',
    core: '#dcfce7',
  },
  {
    id: 'cactus',
    name: 'Cactín',
    nameEn: 'Spiky',
    rarity: 'uncommon',
    desc: 'Resistente y adorable; florece cuando mantienes tu racha.',
    descEn: 'Hardy and sweet; blooms when your streak stays strong.',
    primary: '#059669',
    secondary: '#34d399',
    core: '#f472b6',
  },
  {
    id: 'abejita',
    name: 'Abejita Loop',
    nameEn: 'Loop Bee',
    rarity: 'uncommon',
    desc: 'Zumbará sin cansarse mientras exportas tu proyecto.',
    descEn: 'Happily buzzes while your scene finishes exporting.',
    primary: '#ca8a04',
    secondary: '#facc15',
    core: '#fefce8',
  },
  {
    id: 'estrella_mar',
    name: 'Estrella Coral',
    nameEn: 'Coral Star',
    rarity: 'uncommon',
    desc: 'Brilla suavemente con tonos cálidos del océano.',
    descEn: 'Glows softly with warm reef colors.',
    primary: '#e11d48',
    secondary: '#fb7185',
    core: '#ffe4e6',
  },

  // ── RARE (8) ─────────────────────────────────────────────────────────────
  {
    id: 'octa',
    name: 'Octa Neón',
    nameEn: 'Neon Octa',
    rarity: 'rare',
    desc: 'Octaedro flotante cargado de energía WebGPU.',
    descEn: 'Floating octahedron charged with WebGPU energy.',
    primary: '#0ea5e9',
    secondary: '#7dd3fc',
    core: '#e0f2fe',
  },
  {
    id: 'buho',
    name: 'Búho Polígon',
    nameEn: 'Poly Owl',
    rarity: 'rare',
    desc: 'Vigila tus vértices y sombras durante la noche.',
    descEn: 'Watches over your vertices and shadows at night.',
    primary: '#3b82f6',
    secondary: '#93c5fd',
    core: '#eff6ff',
  },
  {
    id: 'nube',
    name: 'Nube Vapor',
    nameEn: 'Vapor Cloud',
    rarity: 'rare',
    desc: 'Esponjosa malla volumétrica llena de ideas suaves.',
    descEn: 'Fluffy volumetric mesh full of soft ideas.',
    primary: '#38bdf8',
    secondary: '#bae6fd',
    core: '#ffffff',
  },
  {
    id: 'toroide',
    name: 'Toroide Flux',
    nameEn: 'Flux Torus',
    rarity: 'rare',
    desc: 'Dona geométrica que gira en perfecto equilibrio.',
    descEn: 'Geometric torus spinning in perfect equilibrium.',
    primary: '#0284c7',
    secondary: '#38bdf8',
    core: '#f0f9ff',
  },
  {
    id: 'delfin',
    name: 'Delfín Onda',
    nameEn: 'Wave Dolphin',
    rarity: 'rare',
    desc: 'Navega superficies curvas con elegancia infinita.',
    descEn: 'Glides over curved surfaces with endless grace.',
    primary: '#0369a1',
    secondary: '#7dd3fc',
    core: '#e0f2fe',
  },
  {
    id: 'medusa',
    name: 'Medusa Luz',
    nameEn: 'Glow Jelly',
    rarity: 'rare',
    desc: 'Flota con bioluminiscencia suave en cada render.',
    descEn: 'Floats with gentle bioluminescence across your renders.',
    primary: '#06b6d4',
    secondary: '#67e8f9',
    core: '#ecfeff',
  },
  {
    id: 'cristal_loto',
    name: 'Loto Cristal',
    nameEn: 'Crystal Lotus',
    rarity: 'rare',
    desc: 'Pétalos de vidrio refractario que respiran calma.',
    descEn: 'Refractive glass petals radiating quiet focus.',
    primary: '#2563eb',
    secondary: '#a5b4fc',
    core: '#eef2ff',
  },
  {
    id: 'robotin',
    name: 'Bot Vertex',
    nameEn: 'Vertex Bot',
    rarity: 'rare',
    desc: 'Asistente retro-3D con visor LED y antena curiosa.',
    descEn: 'Retro-3D mini bot with an LED visor and antenna.',
    primary: '#0284c7',
    secondary: '#cbd5e1',
    core: '#38bdf8',
  },

  // ── STRANGE (6) ──────────────────────────────────────────────────────────
  {
    id: 'glitchy',
    name: 'Glitchy',
    nameEn: 'Glitchy',
    rarity: 'strange',
    desc: 'Nació de un shader invertido y un UV fuera de rango.',
    descEn: 'Born from an inverted shader and an out-of-bounds UV.',
    primary: '#a855f7',
    secondary: '#e879f9',
    core: '#faf5ff',
  },
  {
    id: 'alien',
    name: 'Alien Voxel',
    nameEn: 'Voxel Alien',
    rarity: 'strange',
    desc: 'Explorador de mallas lejanas con antenas receptivas.',
    descEn: 'Explorer of distant meshes with curious antennas.',
    primary: '#8b5cf6',
    secondary: '#34d399',
    core: '#f5f3ff',
  },
  {
    id: 'fantasma',
    name: 'Espectro Wire',
    nameEn: 'Wire Ghost',
    rarity: 'strange',
    desc: 'Solo visible del todo en modo wireframe… ¡y cuando sonríe!',
    descEn: 'Semi-transparent wireframe spirit that loves to float.',
    primary: '#7c3aed',
    secondary: '#c4b5fd',
    core: '#ffffff',
  },
  {
    id: 'ojo_astral',
    name: 'Orbe Astral',
    nameEn: 'Astral Orb',
    rarity: 'strange',
    desc: 'Todo lo ve en el viewport y parpadea desde otra dimensión.',
    descEn: 'Watches the whole viewport from another dimension.',
    primary: '#6d28d9',
    secondary: '#f0abfc',
    core: '#fae8ff',
  },
  {
    id: 'reloj_warp',
    name: 'Cronos Warp',
    nameEn: 'Warp Clock',
    rarity: 'strange',
    desc: 'Controla los keyframes del tiempo con un tic-tac cósmico.',
    descEn: 'Bends timeline keyframes with a cosmic tick-tock.',
    primary: '#9333ea',
    secondary: '#38bdf8',
    core: '#f3e8ff',
  },
  {
    id: 'espora_neon',
    name: 'Espora Neón',
    nameEn: 'Neon Spore',
    rarity: 'strange',
    desc: 'Hongo luminiscente que suelta polen de partículas.',
    descEn: 'Bioluminescent mushroom drifting tiny particle pollen.',
    primary: '#a21caf',
    secondary: '#2dd4bf',
    core: '#fdf4ff',
  },

  // ── LEGENDARY (6) ────────────────────────────────────────────────────────
  {
    id: 'made3d_icon',
    name: 'Icono Made3D',
    nameEn: 'Made3D Icon',
    rarity: 'legendary',
    desc: 'El emblema supremo de Made3D Studio convertido en criatura viva.',
    descEn: 'The supreme Made3D Studio emblem brought to life.',
    primary: '#f59e0b',
    secondary: '#5b78bd',
    core: '#fde68a',
  },
  {
    id: 'fenix_beta',
    name: 'Fénix Beta',
    nameEn: 'Beta Phoenix',
    rarity: 'legendary',
    desc: 'Renace de cada versión nueva con alas de fuego dorado.',
    descEn: 'Rises with every new release on wings of golden flame.',
    primary: '#ff5500',
    secondary: '#fbbf24',
    core: '#fffbeb',
  },
  {
    id: 'dragon_mesh',
    name: 'Dragón Mesh',
    nameEn: 'Mesh Dragon',
    rarity: 'legendary',
    desc: 'Guardián alado de las escenas imposibles y renders épicos.',
    descEn: 'Winged guardian of epic scenes and renders.',
    primary: '#dc2626',
    secondary: '#fbbf24',
    core: '#fef3c7',
  },
  {
    id: 'unicornio_holo',
    name: 'Unicornio Holo',
    nameEn: 'Holo Unicorn',
    rarity: 'legendary',
    desc: 'Irradia luz prismática con un cuerno de cristal puro.',
    descEn: 'Radiates prismatic light from a pure crystal horn.',
    primary: '#ec4899',
    secondary: '#a855f7',
    core: '#fdf2f8',
  },
  {
    id: 'saturno_vivo',
    name: 'Saturno Aura',
    nameEn: 'Aura Saturn',
    rarity: 'legendary',
    desc: 'Planeta sonriente coronado por anillos de oro eterno.',
    descEn: 'Smiling planet crowned with rings of eternal gold.',
    primary: '#d97706',
    secondary: '#fcd34d',
    core: '#fef9c3',
  },
  {
    id: 'leviatan_luz',
    name: 'Serafín Luz',
    nameEn: 'Light Seraph',
    rarity: 'legendary',
    desc: 'Espíritu celestial con seis destellos que protegen tu racha.',
    descEn: 'Celestial spirit whose six rays guard your streak.',
    primary: '#f59e0b',
    secondary: '#38bdf8',
    core: '#ffffff',
  },

  // ── CHRISTMAS PASS 2026 EXCLUSIVE (4) ────────────────────────────────────
  {
    id: 'reno_vertex',
    name: 'Reno Vertex',
    nameEn: 'Vertex Reindeer',
    rarity: 'legendary',
    passOnly: true,
    event: 'christmas_2026',
    desc: 'Renito geométrico con cuernos dorados y nariz roja que brilla suave.',
    descEn: 'Geometric reindeer with golden antlers and a softly glowing red nose.',
    primary: '#b45309',
    secondary: '#d97706',
    core: '#fef3c7',
  },
  {
    id: 'osito_frost',
    name: 'Osito Frost',
    nameEn: 'Frost Bear',
    rarity: 'strange',
    passOnly: true,
    event: 'christmas_2026',
    desc: 'Osito polar de cristal helado con destellos suaves de aurora.',
    descEn: 'Little glacial polar bear cub sparkling with soft aurora light.',
    primary: '#0284c7',
    secondary: '#7dd3fc',
    core: '#f0f9ff',
  },
  {
    id: 'muneco_quad',
    name: 'Muñeco Quad',
    nameEn: 'Quad Snowman',
    rarity: 'rare',
    passOnly: true,
    event: 'christmas_2026',
    desc: 'Muñequito de nieve redondito con bufanda roja y botones de carbón.',
    descEn: 'Chubby little snowman in a cozy red scarf with coal buttons.',
    primary: '#38bdf8',
    secondary: '#e0f2fe',
    core: '#ffffff',
  },
  {
    id: 'galletita_bevel',
    name: 'Galletita Bevel',
    nameEn: 'Bevel Cookie',
    rarity: 'rare',
    passOnly: true,
    event: 'christmas_2026',
    desc: 'Galleta de jengibre con glaseado blanco y botones de caramelo.',
    descEn: 'Sweet gingerbread cookie with white icing and candy buttons.',
    primary: '#9a3412',
    secondary: '#c2783e',
    core: '#fffbeb',
  },
]);

export const EGG_SHOP = Object.freeze([
  {
    id: 'egg_ember',
    name: 'Huevo Brasa',
    nameEn: 'Ember Egg',
    price: 80,
    durationMs: 10 * 60 * 1000,
    speedupCostPerMin: 3,
    minSpeedupCost: 15,
    primary: '#fb923c',
    secondary: '#fde68a',
    shell: '#3a241b',
    desc: 'Cálido al tacto. Ideal para ampliar tu colección inicial.',
    descEn: 'Warm to the touch. Great for growing your starter crew.',
    odds: {
      common: 56,
      uncommon: 28,
      rare: 11,
      strange: 4,
      legendary: 1,
    },
  },
  {
    id: 'egg_forest',
    name: 'Huevo Bosque',
    nameEn: 'Forest Egg',
    price: 140,
    durationMs: 20 * 60 * 1000,
    speedupCostPerMin: 2.5,
    minSpeedupCost: 22,
    primary: '#22c55e',
    secondary: '#bef264',
    shell: '#132a1c',
    desc: 'Envuelto en musgo luminoso. Excelente para Poco comunes.',
    descEn: 'Wrapped in glowing moss. Great for Uncommon pets.',
    odds: {
      common: 30,
      uncommon: 44,
      rare: 18,
      strange: 6,
      legendary: 2,
    },
  },
  {
    id: 'egg_crystal',
    name: 'Huevo Cristal',
    nameEn: 'Crystal Egg',
    price: 220,
    durationMs: 30 * 60 * 1000,
    speedupCostPerMin: 2.5,
    minSpeedupCost: 30,
    primary: '#38bdf8',
    secondary: '#34d399',
    shell: '#132736',
    desc: 'Refleja destellos azules y aumenta la probabilidad de Raros.',
    descEn: 'Shimmers with blue light and boosts Rare odds.',
    odds: {
      common: 18,
      uncommon: 30,
      rare: 34,
      strange: 12,
      legendary: 6,
    },
  },
  {
    id: 'egg_void',
    name: 'Huevo Cósmico',
    nameEn: 'Cosmic Egg',
    price: 420,
    durationMs: 90 * 60 * 1000,
    speedupCostPerMin: 2,
    minSpeedupCost: 55,
    primary: '#c084fc',
    secondary: '#f472b6',
    shell: '#211333',
    desc: 'Late con energía extraña de shaders olvidados.',
    descEn: 'Pulses with strange energy from forgotten shaders.',
    odds: {
      common: 6,
      uncommon: 16,
      rare: 32,
      strange: 32,
      legendary: 14,
    },
  },
  {
    id: 'egg_aurora',
    name: 'Huevo Aurora',
    nameEn: 'Aurora Egg',
    price: 640,
    durationMs: 150 * 60 * 1000,
    speedupCostPerMin: 1.8,
    minSpeedupCost: 70,
    primary: '#ec4899',
    secondary: '#38bdf8',
    shell: '#1e1633',
    desc: 'Ondas boreales llenas de Extraños y Legendarios.',
    descEn: 'Boreal waves bursting with Strange and Legendary picks.',
    odds: {
      common: 0,
      uncommon: 10,
      rare: 26,
      strange: 38,
      legendary: 26,
    },
  },
  {
    id: 'egg_legend',
    name: 'Huevo Made3D',
    nameEn: 'Made3D Egg',
    price: 900,
    durationMs: 240 * 60 * 1000,
    speedupCostPerMin: 1.5,
    minSpeedupCost: 90,
    primary: '#f59e0b',
    secondary: '#5b78bd',
    shell: '#181c2e',
    desc: 'Forjado en oro e índigo. Alta probabilidad de Legendario.',
    descEn: 'Forged in gold and indigo. High chance for a Legendary.',
    odds: {
      common: 0,
      uncommon: 6,
      rare: 22,
      strange: 32,
      legendary: 40,
    },
  },
]);

export const ACCESSORY_CATEGORIES = Object.freeze([
  { id: 'hat', label: 'Sombreros', labelEn: 'Hats' },
  { id: 'glasses', label: 'Gafas', labelEn: 'Glasses' },
  { id: 'color', label: 'Colores', labelEn: 'Colors' },
  { id: 'effect', label: 'Efectos', labelEn: 'Effects' },
]);

export const ACCESSORIES = Object.freeze([
  // ── Hats (14) ────────────────────────────────────────────────────────────
  { id: 'hat_cap', category: 'hat', name: 'Gorra Estudio', nameEn: 'Studio Cap', price: 60, rarity: 'common', color: '#5b78bd' },
  { id: 'hat_leaf', category: 'hat', name: 'Hoja Brota', nameEn: 'Little Leaf', price: 50, rarity: 'common', color: '#4ade80' },
  { id: 'hat_beanie', category: 'hat', name: 'Gorro Lana', nameEn: 'Cozy Beanie', price: 65, rarity: 'common', color: '#f97316' },
  { id: 'hat_beret', category: 'hat', name: 'Boina Artista', nameEn: 'Artist Beret', price: 95, rarity: 'uncommon', color: '#e11d48' },
  { id: 'hat_frog', category: 'hat', name: 'Gorro Rana', nameEn: 'Frog Hat', price: 110, rarity: 'uncommon', color: '#22c55e' },
  { id: 'hat_cat_ears', category: 'hat', name: 'Orejas Gato', nameEn: 'Cat Ears', price: 120, rarity: 'uncommon', color: '#f472b6' },
  { id: 'hat_wizard', category: 'hat', name: 'Sombrero Mago', nameEn: 'Wizard Hat', price: 160, rarity: 'rare', color: '#7c3aed' },
  { id: 'hat_viking', category: 'hat', name: 'Casco Vikingo', nameEn: 'Viking Helm', price: 180, rarity: 'rare', color: '#94a3b8' },
  { id: 'hat_stars_band', category: 'hat', name: 'Diadema Astro', nameEn: 'Star Headband', price: 190, rarity: 'rare', color: '#38bdf8' },
  { id: 'hat_astro', category: 'hat', name: 'Casco Astro', nameEn: 'Astro Helmet', price: 240, rarity: 'strange', color: '#38bdf8' },
  { id: 'hat_halo', category: 'hat', name: 'Halo Solar', nameEn: 'Solar Halo', price: 320, rarity: 'strange', color: '#fde047' },
  { id: 'hat_horns_neon', category: 'hat', name: 'Cuernos Neón', nameEn: 'Neon Horns', price: 290, rarity: 'strange', color: '#e879f9' },
  { id: 'hat_crown', category: 'hat', name: 'Corona Real', nameEn: 'Royal Crown', price: 480, rarity: 'legendary', color: '#f59e0b' },
  { id: 'hat_cosmic_tiara', category: 'hat', name: 'Tiara Cósmica', nameEn: 'Cosmic Tiara', price: 520, rarity: 'legendary', color: '#a855f7' },

  // ── Glasses (10) ─────────────────────────────────────────────────────────
  { id: 'glasses_sun', category: 'glasses', name: 'Gafas de Sol', nameEn: 'Sunglasses', price: 70, rarity: 'common', color: '#1e293b' },
  { id: 'glasses_round', category: 'glasses', name: 'Lentes Nerd', nameEn: 'Round Specs', price: 85, rarity: 'common', color: '#94a3b8' },
  { id: 'glasses_heart', category: 'glasses', name: 'Gafas Corazón', nameEn: 'Heart Shades', price: 105, rarity: 'uncommon', color: '#fb7185' },
  { id: 'glasses_3d', category: 'glasses', name: 'Gafas 3D', nameEn: '3D Glasses', price: 115, rarity: 'uncommon', color: '#ef4444' },
  { id: 'glasses_pixel', category: 'glasses', name: 'Pixel Pro', nameEn: 'Pixel Shades', price: 150, rarity: 'rare', color: '#111827' },
  { id: 'glasses_mask', category: 'glasses', name: 'Antifaz Noche', nameEn: 'Night Mask', price: 175, rarity: 'rare', color: '#4f46e5' },
  { id: 'glasses_visor', category: 'glasses', name: 'Visor Cyber', nameEn: 'Cyber Visor', price: 260, rarity: 'strange', color: '#22d3ee' },
  { id: 'glasses_star', category: 'glasses', name: 'Lentes Estrella', nameEn: 'Star Shades', price: 250, rarity: 'strange', color: '#fde047' },
  { id: 'glasses_monocle', category: 'glasses', name: 'Monóculo Oro', nameEn: 'Gold Monocle', price: 360, rarity: 'legendary', color: '#f59e0b' },
  { id: 'glasses_galaxy', category: 'glasses', name: 'Visor Galaxia', nameEn: 'Galaxy Visor', price: 440, rarity: 'legendary', color: '#c084fc' },

  // ── Colors (12) — real body palette overrides (works on ALL pets!) ───────
  {
    id: 'color_ice',
    category: 'color',
    name: 'Hielo Glacial',
    nameEn: 'Glacial Ice',
    price: 55,
    rarity: 'common',
    palette: { primary: '#0284c7', secondary: '#7dd3fc', core: '#f0f9ff' },
  },
  {
    id: 'color_peach',
    category: 'color',
    name: 'Durazno Cálido',
    nameEn: 'Warm Peach',
    price: 65,
    rarity: 'common',
    palette: { primary: '#ea580c', secondary: '#fdba74', core: '#fff7ed' },
  },
  {
    id: 'color_emerald',
    category: 'color',
    name: 'Esmeralda',
    nameEn: 'Emerald',
    price: 80,
    rarity: 'uncommon',
    palette: { primary: '#059669', secondary: '#34d399', core: '#ecfdf5' },
  },
  {
    id: 'color_ocean',
    category: 'color',
    name: 'Océano Profundo',
    nameEn: 'Deep Ocean',
    price: 95,
    rarity: 'uncommon',
    palette: { primary: '#1d4ed8', secondary: '#38bdf8', core: '#e0f2fe' },
  },
  {
    id: 'color_lavender',
    category: 'color',
    name: 'Lavanda Suave',
    nameEn: 'Soft Lavender',
    price: 100,
    rarity: 'uncommon',
    palette: { primary: '#7c3aed', secondary: '#c4b5fd', core: '#f5f3ff' },
  },
  {
    id: 'color_violet',
    category: 'color',
    name: 'Violeta Neón',
    nameEn: 'Neon Violet',
    price: 135,
    rarity: 'rare',
    palette: { primary: '#9333ea', secondary: '#d8b4fe', core: '#faf5ff' },
  },
  {
    id: 'color_sakura',
    category: 'color',
    name: 'Rosa Sakura',
    nameEn: 'Neon Sakura',
    price: 150,
    rarity: 'rare',
    palette: { primary: '#db2777', secondary: '#f9a8d4', core: '#fdf2f8' },
  },
  {
    id: 'color_coral',
    category: 'color',
    name: 'Coral Fuego',
    nameEn: 'Coral Fire',
    price: 165,
    rarity: 'rare',
    palette: { primary: '#dc2626', secondary: '#fb7185', core: '#fff1f2' },
  },
  {
    id: 'color_obsidian',
    category: 'color',
    name: 'Obsidiana Neón',
    nameEn: 'Neon Obsidian',
    price: 230,
    rarity: 'strange',
    palette: { primary: '#1e1b4b', secondary: '#22d3ee', core: '#cffafe' },
  },
  {
    id: 'color_copper',
    category: 'color',
    name: 'Cobre Brasa',
    nameEn: 'Ember Copper',
    price: 245,
    rarity: 'strange',
    palette: { primary: '#9a3412', secondary: '#fb923c', core: '#ffedd5' },
  },
  {
    id: 'color_gold',
    category: 'color',
    name: 'Oro Puro',
    nameEn: 'Pure Gold',
    price: 340,
    rarity: 'legendary',
    palette: { primary: '#d97706', secondary: '#facc15', core: '#fefce8' },
  },
  {
    id: 'color_aurora',
    category: 'color',
    name: 'Aurora Galáctica',
    nameEn: 'Galactic Aurora',
    price: 420,
    rarity: 'legendary',
    palette: { primary: '#7e22ce', secondary: '#22d3ee', core: '#f472b6' },
  },

  // ── Effects (10) ─────────────────────────────────────────────────────────
  { id: 'effect_sparks', category: 'effect', name: 'Chispas', nameEn: 'Sparks', price: 80, rarity: 'common', color: '#fbbf24' },
  { id: 'effect_bubbles', category: 'effect', name: 'Burbujas', nameEn: 'Bubbles', price: 85, rarity: 'common', color: '#7dd3fc' },
  { id: 'effect_hearts', category: 'effect', name: 'Corazones', nameEn: 'Hearts', price: 120, rarity: 'uncommon', color: '#fb7185' },
  { id: 'effect_leaves', category: 'effect', name: 'Hojas Brisa', nameEn: 'Breeze Leaves', price: 130, rarity: 'uncommon', color: '#4ade80' },
  { id: 'effect_lightning', category: 'effect', name: 'Rayos Neón', nameEn: 'Neon Bolts', price: 195, rarity: 'rare', color: '#38bdf8' },
  { id: 'effect_orbit', category: 'effect', name: 'Órbita 3D', nameEn: '3D Orbit', price: 220, rarity: 'rare', color: '#38bdf8' },
  { id: 'effect_snow', category: 'effect', name: 'Copos Cristal', nameEn: 'Crystal Snow', price: 210, rarity: 'rare', color: '#bae6fd' },
  { id: 'effect_runes', category: 'effect', name: 'Runas Arcanas', nameEn: 'Arcane Runes', price: 290, rarity: 'strange', color: '#c084fc' },
  { id: 'effect_rainbow', category: 'effect', name: 'Aura Estelar', nameEn: 'Star Aura', price: 420, rarity: 'legendary', color: '#f59e0b' },
  { id: 'effect_vortex', category: 'effect', name: 'Vórtice Cósmico', nameEn: 'Cosmic Vortex', price: 490, rarity: 'legendary', color: '#ec4899' },

  // ── Christmas Pass 2026 Exclusive Items (unlocks Dec 24, 2026) ──────────
  { id: 'hat_santa', category: 'hat', name: 'Gorro Santa', nameEn: 'Santa Hat', price: 0, rarity: 'rare', color: '#dc2626', passOnly: true, event: 'christmas_2026' },
  { id: 'hat_reindeer', category: 'hat', name: 'Cuernos Reno', nameEn: 'Reindeer Antlers', price: 0, rarity: 'uncommon', color: '#92400e', passOnly: true, event: 'christmas_2026' },
  { id: 'hat_elf', category: 'hat', name: 'Gorro Duende', nameEn: 'Elf Hat', price: 0, rarity: 'rare', color: '#16a34a', passOnly: true, event: 'christmas_2026' },
  { id: 'hat_holly', category: 'hat', name: 'Corona Acebo', nameEn: 'Holly Wreath', price: 0, rarity: 'legendary', color: '#15803d', passOnly: true, event: 'christmas_2026' },
  { id: 'glasses_xmas', category: 'glasses', name: 'Lentes Navidad', nameEn: 'Festive Specs', price: 0, rarity: 'uncommon', color: '#dc2626', passOnly: true, event: 'christmas_2026' },
  { id: 'glasses_santa_beard', category: 'glasses', name: 'Barba Santa', nameEn: 'Santa Beard', price: 0, rarity: 'rare', color: '#f8fafc', passOnly: true, event: 'christmas_2026' },
  {
    id: 'color_santa_suit',
    category: 'color',
    name: 'Traje Santa',
    nameEn: 'Santa Suit',
    price: 0,
    rarity: 'legendary',
    passOnly: true,
    event: 'christmas_2026',
    palette: { primary: '#b91c1c', secondary: '#ef4444', core: '#fef2f2' },
  },
  {
    id: 'color_elf_suit',
    category: 'color',
    name: 'Traje Duende',
    nameEn: 'Elf Suit',
    price: 0,
    rarity: 'rare',
    passOnly: true,
    event: 'christmas_2026',
    palette: { primary: '#15803d', secondary: '#22c55e', core: '#fef08a' },
  },
  {
    id: 'color_xmas_gold',
    category: 'color',
    name: 'Nieve Dorada',
    nameEn: 'Golden Snow',
    price: 0,
    rarity: 'legendary',
    passOnly: true,
    event: 'christmas_2026',
    palette: { primary: '#d97706', secondary: '#fde047', core: '#fffbeb' },
  },
  { id: 'effect_xmas_snow', category: 'effect', name: 'Nevando', nameEn: 'Falling Snow', price: 0, rarity: 'rare', color: '#e0f2fe', passOnly: true, event: 'christmas_2026' },
  { id: 'effect_xmas_lights', category: 'effect', name: 'Luces Navidad', nameEn: 'Fairy Lights', price: 0, rarity: 'legendary', color: '#fde047', passOnly: true, event: 'christmas_2026' },
]);

export const CHRISTMAS_PASS_EVENT_ID = 'christmas_2026';
export const CHRISTMAS_PASS_BONUS_COINS = 500;
export const CHRISTMAS_PASS_PETS = Object.freeze(
  PET_SPECIES.filter((p) => p.event === CHRISTMAS_PASS_EVENT_ID)
);
export const CHRISTMAS_PASS_ITEMS = Object.freeze(
  ACCESSORIES.filter((a) => a.event === CHRISTMAS_PASS_EVENT_ID)
);
export const SHOP_ACCESSORIES = Object.freeze(
  ACCESSORIES.filter((a) => !a.passOnly)
);

// ── Pet Animation Packs (equip up to 3 per state!) ───────────────────────
export const MAX_EQUIPPED_ANIMATIONS = 3;
export const MAX_EQUIPPED_ANIMATIONS_PER_STATE = 3;

export const ANIMATION_STATES = Object.freeze(['idle', 'drag', 'pet', 'streak_lost']);

export const ANIMATION_STATE_TABS = Object.freeze([
  { id: 'idle', label: 'Inactivo', labelEn: 'Idle', hint: 'Se repite mientras descansa', hintEn: 'Loops while idling' },
  { id: 'drag', label: 'Al arrastrar', labelEn: 'On drag', hint: 'Rotan cada vez que la mueves', hintEn: 'Cycles each time you drag' },
  { id: 'pet', label: 'Acariciar', labelEn: 'On pet', hint: 'Rotan al tocar tu mascota', hintEn: 'Cycles when you tap her' },
  { id: 'streak_lost', label: 'Racha perdida', labelEn: 'Streak lost', hint: 'Al apagarse la racha', hintEn: 'When your streak goes out' },
]);

export const ANIMATION_TRIGGER_META = Object.freeze({
  idle: { id: 'idle', label: 'Inactivo', labelEn: 'Idle' },
  drag: { id: 'drag', label: 'Al arrastrar', labelEn: 'On drag' },
  pet: { id: 'pet', label: 'Acariciar', labelEn: 'On pet' },
  streak_lost: { id: 'streak_lost', label: 'Racha perdida', labelEn: 'Streak lost' },
});

export const PET_ANIMATIONS = Object.freeze([
  // ── Common (3) ───────────────────────────────────────────────────────────
  {
    id: 'anim_boing',
    name: 'Rebote Gel',
    nameEn: 'Jelly Bounce',
    desc: 'Saltito elástico con squash & stretch al acariciar.',
    descEn: 'Springy squash & stretch bounce when petted.',
    rarity: 'common',
    trigger: 'pet',
    price: 75,
    color: '#34d399',
    cssClass: 'm3d-panim-boing',
    popSymbols: ['♥', '•'],
    iconKey: 'bounce',
  },
  {
    id: 'anim_wiggle',
    name: 'Meneo Tierno',
    nameEn: 'Happy Wiggle',
    desc: 'Se balancea contenta de lado a lado al tocarla.',
    descEn: 'Wags happily from side to side when tapped.',
    rarity: 'common',
    trigger: 'pet',
    price: 80,
    color: '#fb7185',
    cssClass: 'm3d-panim-wiggle',
    popSymbols: ['♥', '♡'],
    iconKey: 'wiggle',
  },
  {
    id: 'anim_breathe',
    name: 'Respiro Zen',
    nameEn: 'Zen Breath',
    desc: 'Flotación suave y respiración relajada en reposo.',
    descEn: 'Calm gentle float and relaxed idle breathing.',
    rarity: 'common',
    trigger: 'idle',
    price: 70,
    color: '#93c5fd',
    cssClass: 'm3d-panim-breathe',
    popSymbols: ['◌', '·'],
    iconKey: 'breathe',
  },

  // ── Uncommon (3) ─────────────────────────────────────────────────────────
  {
    id: 'anim_spin',
    name: 'Giro Alegre',
    nameEn: 'Joyful Spin',
    desc: 'Da una vuelta completa de 360° llena de emoción.',
    descEn: 'Performs a cheerful 360° twirl when petted.',
    rarity: 'uncommon',
    trigger: 'pet',
    price: 125,
    color: '#38bdf8',
    cssClass: 'm3d-panim-spin',
    popSymbols: ['✦', '♥'],
    iconKey: 'spin',
  },
  {
    id: 'anim_peek',
    name: 'Saludo Tímido',
    nameEn: 'Shy Sway',
    desc: 'Se inclina curiosa en reposo como saludándote.',
    descEn: 'Tilts curiously at idle like waving hello.',
    rarity: 'uncommon',
    trigger: 'idle',
    price: 115,
    color: '#a7f3d0',
    cssClass: 'm3d-panim-peek',
    popSymbols: ['~', '♥'],
    iconKey: 'sway',
  },
  {
    id: 'anim_float_bob',
    name: 'Deriva Nube',
    nameEn: 'Cloud Drift',
    desc: 'Dibuja un suave ocho flotando en el aire.',
    descEn: 'Drifts gently through a dreamy figure-eight loop.',
    rarity: 'uncommon',
    trigger: 'idle',
    price: 130,
    color: '#7dd3fc',
    cssClass: 'm3d-panim-drift',
    popSymbols: ['☁', '✦'],
    iconKey: 'drift',
  },

  // ── Rare (3) ─────────────────────────────────────────────────────────────
  {
    id: 'anim_confetti',
    name: 'Lluvia Estelar',
    nameEn: 'Star Shower',
    desc: 'Doble salto festivo con destellos y estrellitas.',
    descEn: 'Double celebration hop bursting with bright stars.',
    rarity: 'rare',
    trigger: 'pet',
    price: 190,
    color: '#fbbf24',
    cssClass: 'm3d-panim-confetti',
    popSymbols: ['★', '✦', '♥'],
    iconKey: 'stars',
  },
  {
    id: 'anim_music',
    name: 'Ritmo Pop',
    nameEn: 'Beat Groove',
    desc: 'Baila al compás en reposo con vibra musical.',
    descEn: 'Grooves rhythmically at idle with musical vibes.',
    rarity: 'rare',
    trigger: 'idle',
    price: 185,
    color: '#f472b6',
    cssClass: 'm3d-panim-music',
    popSymbols: ['♪', '♫'],
    iconKey: 'music',
  },
  {
    id: 'anim_elastic',
    name: 'Estirón Turbo',
    nameEn: 'Turbo Stretch',
    desc: 'Se estira y rebota como resorte cuando la mueves.',
    descEn: 'Stretches like a bouncy spring while dragging.',
    rarity: 'rare',
    trigger: 'drag',
    price: 175,
    color: '#22d3ee',
    cssClass: 'm3d-panim-elastic',
    popSymbols: ['»', '✦'],
    iconKey: 'elastic',
  },

  // ── Strange (3) ──────────────────────────────────────────────────────────
  {
    id: 'anim_teleport',
    name: 'Salto Cuántico',
    nameEn: 'Quantum Blink',
    desc: 'Destello instantáneo con rebote dimensional.',
    descEn: 'Quick dimensional blink and glitchy pop on tap.',
    rarity: 'strange',
    trigger: 'pet',
    price: 270,
    color: '#c084fc',
    cssClass: 'm3d-panim-teleport',
    popSymbols: ['◈', '✦', '✧'],
    iconKey: 'quantum',
  },
  {
    id: 'anim_levitate',
    name: 'Levitación',
    nameEn: 'Mystic Hover',
    desc: 'Flota con aura arcana y balanceo místico en reposo.',
    descEn: 'Hovers mystically with an arcane glowing tilt.',
    rarity: 'strange',
    trigger: 'idle',
    price: 285,
    color: '#a855f7',
    cssClass: 'm3d-panim-levitate',
    popSymbols: ['✧', '◈'],
    iconKey: 'levitate',
  },
  {
    id: 'anim_zoomies',
    name: 'Locura Turbo',
    nameEn: 'Hyper Zoomies',
    desc: 'Se acelera de un lado a otro con chispas eléctricas.',
    descEn: 'Zips side to side in a burst of hyper energy.',
    rarity: 'strange',
    trigger: 'pet',
    price: 260,
    color: '#38bdf8',
    cssClass: 'm3d-panim-zoomies',
    popSymbols: ['⚡', '★', '✦'],
    iconKey: 'zoomies',
  },

  // ── Legendary (3) ────────────────────────────────────────────────────────
  {
    id: 'anim_supernova',
    name: 'Supernova',
    nameEn: 'Supernova Burst',
    desc: 'Pulso radiante con giro estelar y lluvia dorada.',
    descEn: 'Radiant pulse spin with a shower of golden stars.',
    rarity: 'legendary',
    trigger: 'pet',
    price: 460,
    color: '#f59e0b',
    cssClass: 'm3d-panim-supernova',
    popSymbols: ['★', '✦', '☀', '♥'],
    iconKey: 'supernova',
  },
  {
    id: 'anim_disco',
    name: 'Fiebre Neón',
    nameEn: 'Prism Party',
    desc: 'Ciclo de color prisma y baile alegre en reposo.',
    descEn: 'Vibrant prism hue cycle with lively idle hops.',
    rarity: 'legendary',
    trigger: 'idle',
    price: 440,
    color: '#ec4899',
    cssClass: 'm3d-panim-disco',
    popSymbols: ['♪', '★', '✦'],
    iconKey: 'disco',
  },
  {
    id: 'anim_comet',
    name: 'Estela Cometa',
    nameEn: 'Comet Trail',
    desc: 'Vuela inclinada con estela luminosa al arrastrarla.',
    descEn: 'Swoops forward with a radiant glow when dragged.',
    rarity: 'legendary',
    trigger: 'drag',
    price: 420,
    color: '#fb923c',
    cssClass: 'm3d-panim-comet',
    popSymbols: ['☄', '★', '✦'],
    iconKey: 'comet',
  },

  // ── Christmas Pass 2026 Exclusive Animations (3) ─────────────────────────
  {
    id: 'anim_xmas_jingle',
    name: 'Cascabel Festivo',
    nameEn: 'Jingle Shake',
    desc: 'Brinco tintineante de cascabeles al acariciar.',
    descEn: 'Jolly bell-shaking hop when you pet your buddy.',
    rarity: 'rare',
    trigger: 'pet',
    price: 0,
    color: '#ef4444',
    cssClass: 'm3d-panim-jingle',
    popSymbols: ['🔔', '❄', '✦'],
    iconKey: 'jingle',
    passOnly: true,
    event: CHRISTMAS_PASS_EVENT_ID,
  },
  {
    id: 'anim_xmas_snowdance',
    name: 'Vals de Nieve',
    nameEn: 'Snow Waltz',
    desc: 'Gira con elegancia invernal bajo copos suaves.',
    descEn: 'Dances in a cozy winter waltz at idle.',
    rarity: 'strange',
    trigger: 'idle',
    price: 0,
    color: '#7dd3fc',
    cssClass: 'm3d-panim-snowdance',
    popSymbols: ['❄', '✧'],
    iconKey: 'snowdance',
    passOnly: true,
    event: CHRISTMAS_PASS_EVENT_ID,
  },
  {
    id: 'anim_xmas_sleigh',
    name: 'Vuelo Trineo',
    nameEn: 'Sleigh Dash',
    desc: 'Despegue heroico navideño con brillo dorado.',
    descEn: 'Heroic holiday sleigh leap with golden sparkles.',
    rarity: 'legendary',
    trigger: 'pet',
    price: 0,
    color: '#fde047',
    cssClass: 'm3d-panim-sleigh',
    popSymbols: ['★', '❄', '🎁'],
    iconKey: 'sleigh',
    passOnly: true,
    event: CHRISTMAS_PASS_EVENT_ID,
  },

  // ── Extra Drag Packs (3) ─────────────────────────────────────────────────
  {
    id: 'anim_drag_swing',
    name: 'Péndulo',
    nameEn: 'Pendulum Swing',
    desc: 'Se columpia suave de lado a lado mientras la llevas.',
    descEn: 'Swings gently side to side while carried.',
    rarity: 'common',
    trigger: 'drag',
    price: 80,
    color: '#60a5fa',
    cssClass: 'm3d-panim-swing',
    popSymbols: ['~', '•'],
    iconKey: 'swing',
  },
  {
    id: 'anim_drag_panic',
    name: '¡Sosténme!',
    nameEn: 'Hold On!',
    desc: 'Patalea nerviosa y simpática al moverla rápido.',
    descEn: 'Cute panicked wiggle while carried around.',
    rarity: 'uncommon',
    trigger: 'drag',
    price: 135,
    color: '#fb7185',
    cssClass: 'm3d-panim-panic',
    popSymbols: ['!', '✦'],
    iconKey: 'panic',
  },
  {
    id: 'anim_drag_jetpack',
    name: 'Propulsor',
    nameEn: 'Jet Boost',
    desc: 'Se inclina con vibración turbo como un cohete.',
    descEn: 'Tilts into turbo overdrive like a mini rocket.',
    rarity: 'strange',
    trigger: 'drag',
    price: 275,
    color: '#38bdf8',
    cssClass: 'm3d-panim-jetpack',
    popSymbols: ['»', '⚡', '✦'],
    iconKey: 'jetpack',
  },

  // ── Streak Lost Packs (5) ────────────────────────────────────────────────
  {
    id: 'anim_lost_dramatic',
    name: 'Desmayo Drama',
    nameEn: 'Drama Faint',
    desc: 'Se deja caer de ladito con puro drama cómico.',
    descEn: 'Tips sideways in hilarious dramatic slow-fall.',
    rarity: 'common',
    trigger: 'streak_lost',
    price: 75,
    color: '#94a3b8',
    cssClass: 'm3d-panim-dramatic',
    popSymbols: ['…', '✦'],
    iconKey: 'faint',
  },
  {
    id: 'anim_lost_cry',
    name: 'Llanto Pixel',
    nameEn: 'Pixel Sob',
    desc: 'Tiembla desconsolada soltando lagrimitas.',
    descEn: 'Shivers dramatically with tiny pixel teardrops.',
    rarity: 'uncommon',
    trigger: 'streak_lost',
    price: 120,
    color: '#60a5fa',
    cssClass: 'm3d-panim-cry',
    popSymbols: ['💧', '…'],
    iconKey: 'sob',
  },
  {
    id: 'anim_lost_shatter',
    name: 'Hielo Roto',
    nameEn: 'Frost Crack',
    desc: 'Se congela y vibra como cristal agrietado.',
    descEn: 'Turns icy cold and rattles like cracked glass.',
    rarity: 'rare',
    trigger: 'streak_lost',
    price: 195,
    color: '#67e8f9',
    cssClass: 'm3d-panim-shatter',
    popSymbols: ['❄', '◈', '…'],
    iconKey: 'shatter',
  },
  {
    id: 'anim_lost_ghost',
    name: 'Fantasma',
    nameEn: 'Soul Float',
    desc: 'Se desvanece flotando como un pequeño espíritu.',
    descEn: 'Fades out drifting upward like a cute ghost.',
    rarity: 'strange',
    trigger: 'streak_lost',
    price: 280,
    color: '#c4b5fd',
    cssClass: 'm3d-panim-ghost',
    popSymbols: ['👻', '✧', '…'],
    iconKey: 'ghost',
  },
  {
    id: 'anim_lost_meteor',
    name: 'Apagón Épico',
    nameEn: 'Epic Fade',
    desc: 'Giro en cámara lenta y eclipse antes de apagarse.',
    descEn: 'Slow-motion eclipse spin as the flame fades out.',
    rarity: 'legendary',
    trigger: 'streak_lost',
    price: 450,
    color: '#f97316',
    cssClass: 'm3d-panim-meteor',
    popSymbols: ['🌑', '✦', '…'],
    iconKey: 'eclipse',
  },
]);

export const SHOP_PET_ANIMATIONS = Object.freeze(
  PET_ANIMATIONS.filter((a) => !a.passOnly)
);
export const CHRISTMAS_PASS_ANIMATIONS = Object.freeze(
  PET_ANIMATIONS.filter((a) => a.event === CHRISTMAS_PASS_EVENT_ID)
);

// ── Profile Banners & Emoji Avatars (shared across Perfiles & Christmas Pass) ──
export const PROFILE_BANNERS = Object.freeze([
  {
    id: 'banner_night',
    name: 'Noche Estelar',
    nameEn: 'Starry Night',
    price: 0,
    rarity: 'common',
    css: 'linear-gradient(135deg, #1e293b 0%, #312e81 60%, #0f172a 100%)',
  },
  {
    id: 'banner_sunset',
    name: 'Atardecer',
    nameEn: 'Sunset',
    price: 0,
    rarity: 'common',
    css: 'linear-gradient(135deg, #431407 0%, #9a3412 45%, #581c87 100%)',
  },
  {
    id: 'banner_mint',
    name: 'Menta 3D',
    nameEn: '3D Mint',
    price: 0,
    rarity: 'common',
    css: 'linear-gradient(135deg, #064e3b 0%, #0f766e 55%, #0c4a6e 100%)',
  },
  {
    id: 'banner_neon',
    name: 'Neón Cyber',
    nameEn: 'Cyber Neon',
    price: 220,
    rarity: 'rare',
    css: 'linear-gradient(135deg, #090d16 0%, #0ea5e9 45%, #a855f7 100%)',
  },
  {
    id: 'banner_sakura',
    name: 'Sakura',
    nameEn: 'Sakura',
    price: 260,
    rarity: 'rare',
    css: 'linear-gradient(135deg, #4a044e 0%, #db2777 55%, #fda4af 100%)',
  },
  {
    id: 'banner_galaxy',
    name: 'Galaxia',
    nameEn: 'Galaxy',
    price: 320,
    rarity: 'strange',
    css: 'linear-gradient(135deg, #0f172a 0%, #4c1d95 45%, #be185d 85%, #1e1b4b 100%)',
  },
  {
    id: 'banner_gold',
    name: 'Oro Real',
    nameEn: 'Royal Gold',
    price: 380,
    rarity: 'legendary',
    css: 'linear-gradient(135deg, #451a03 0%, #b45309 48%, #f59e0b 82%, #78350f 100%)',
  },
  {
    id: 'banner_xmas_aurora',
    name: 'Aurora Navideña',
    nameEn: 'Holiday Aurora',
    price: 0,
    rarity: 'legendary',
    passOnly: true,
    event: CHRISTMAS_PASS_EVENT_ID,
    css: 'linear-gradient(135deg, #052e16 0%, #15803d 40%, #991b1b 82%, #450a0a 100%)',
  },
  {
    id: 'banner_xmas_cozy',
    name: 'Chimenea',
    nameEn: 'Cozy Hearth',
    price: 0,
    rarity: 'rare',
    passOnly: true,
    event: CHRISTMAS_PASS_EVENT_ID,
    css: 'linear-gradient(135deg, #450a0a 0%, #b91c1c 48%, #d97706 100%)',
  },
]);

export const PROFILE_AVATAR_ITEMS = Object.freeze([
  { id: 'av_smile', emoji: '😊', name: 'Alegre', nameEn: 'Happy', price: 0, rarity: 'common' },
  { id: 'av_cool', emoji: '😎', name: 'Pro', nameEn: 'Cool', price: 0, rarity: 'common' },
  { id: 'av_cat', emoji: '🐱', name: 'Michi', nameEn: 'Kitty', price: 0, rarity: 'common' },
  { id: 'av_fox', emoji: '🦊', name: 'Zorro', nameEn: 'Fox', price: 0, rarity: 'common' },
  { id: 'av_panda', emoji: '🐼', name: 'Panda', nameEn: 'Panda', price: 0, rarity: 'common' },
  { id: 'av_star', emoji: '⭐', name: 'Estrella', nameEn: 'Star', price: 0, rarity: 'common' },
  { id: 'av_art', emoji: '🎨', name: 'Artista', nameEn: 'Artist', price: 0, rarity: 'common' },
  { id: 'av_rocket', emoji: '🚀', name: 'Cohete', nameEn: 'Rocket', price: 0, rarity: 'common' },
  { id: 'av_alien', emoji: '👾', name: 'Pixel', nameEn: 'Pixel', price: 160, rarity: 'uncommon' },
  { id: 'av_dragon', emoji: '🐉', name: 'Dragón', nameEn: 'Dragon', price: 180, rarity: 'rare' },
  { id: 'av_fire', emoji: '🔥', name: 'Fuego', nameEn: 'Fire', price: 190, rarity: 'rare' },
  { id: 'av_unicorn', emoji: '🦄', name: 'Unicornio', nameEn: 'Unicorn', price: 200, rarity: 'rare' },
  { id: 'av_diamond', emoji: '💎', name: 'Diamante', nameEn: 'Diamond', price: 300, rarity: 'strange' },
  { id: 'av_crown', emoji: '👑', name: 'Corona', nameEn: 'Crown', price: 350, rarity: 'legendary' },
  { id: 'av_santa', emoji: '🎅', name: 'Santa', nameEn: 'Santa', price: 0, rarity: 'legendary', passOnly: true, event: CHRISTMAS_PASS_EVENT_ID },
  { id: 'av_snowman', emoji: '⛄', name: 'Muñeco Nieve', nameEn: 'Snowman', price: 0, rarity: 'rare', passOnly: true, event: CHRISTMAS_PASS_EVENT_ID },
  { id: 'av_tree', emoji: '🎄', name: 'Pino', nameEn: 'Tree', price: 0, rarity: 'rare', passOnly: true, event: CHRISTMAS_PASS_EVENT_ID },
  { id: 'av_gift', emoji: '🎁', name: 'Regalo', nameEn: 'Gift', price: 0, rarity: 'uncommon', passOnly: true, event: CHRISTMAS_PASS_EVENT_ID },
]);

export const CHRISTMAS_PASS_BANNERS = Object.freeze(
  PROFILE_BANNERS.filter((b) => b.event === CHRISTMAS_PASS_EVENT_ID)
);
export const CHRISTMAS_PASS_AVATARS = Object.freeze(
  PROFILE_AVATAR_ITEMS.filter((a) => a.event === CHRISTMAS_PASS_EVENT_ID)
);

export function getProfileBannerDef(id) {
  return PROFILE_BANNERS.find((b) => b.id === id) || PROFILE_BANNERS[0];
}

export function getProfileAvatarDef(idOrEmoji) {
  return (
    PROFILE_AVATAR_ITEMS.find((a) => a.id === idOrEmoji || a.emoji === idOrEmoji) ||
    PROFILE_AVATAR_ITEMS[0]
  );
}

const CHRISTMAS_PASS_START_MS = () => new Date(2026, 11, 24, 0, 0, 0, 0).getTime();
const CHRISTMAS_PASS_END_MS = () => new Date(2027, 0, 1, 0, 0, 0, 0).getTime();

/**
 * Returns true once local date has passed Dec 31, 2026 (i.e. Jan 1, 2027 or later).
 */
export function isChristmasPassExpired(now = Date.now()) {
  return Number(now) >= CHRISTMAS_PASS_END_MS();
}

/**
 * Unlocks automatically for everyone during Dec 24–31, 2026 (local time).
 */
export function isChristmasPassUnlocked(now = Date.now()) {
  const ts = Number(now);
  return ts >= CHRISTMAS_PASS_START_MS() && ts < CHRISTMAS_PASS_END_MS();
}

export function getChristmasPassCountdown(now = Date.now()) {
  const ts = Number(now);
  const startMs = CHRISTMAS_PASS_START_MS();
  const endMs = CHRISTMAS_PASS_END_MS();

  if (ts < startMs) {
    const remainingMs = Math.max(0, startMs - ts);
    const totalSec = Math.ceil(remainingMs / 1000);
    return {
      phase: 'upcoming',
      unlocked: false,
      expired: false,
      remainingMs,
      days: Math.floor(totalSec / 86400),
      hours: Math.floor((totalSec % 86400) / 3600),
      minutes: Math.floor((totalSec % 3600) / 60),
      seconds: totalSec % 60,
    };
  }

  if (ts < endMs) {
    const remainingMs = Math.max(0, endMs - ts);
    const totalSec = Math.ceil(remainingMs / 1000);
    return {
      phase: 'active',
      unlocked: true,
      expired: false,
      remainingMs,
      days: Math.floor(totalSec / 86400),
      hours: Math.floor((totalSec % 86400) / 3600),
      minutes: Math.floor((totalSec % 3600) / 60),
      seconds: totalSec % 60,
    };
  }

  return {
    phase: 'expired',
    unlocked: false,
    expired: true,
    remainingMs: 0,
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  };
}

export const MOOD_META = Object.freeze({
  happy: { id: 'happy', label: 'Feliz', labelEn: 'Happy', color: '#34d399' },
  excited: { id: 'excited', label: 'Emocionada', labelEn: 'Excited', color: '#fbbf24' },
  normal: { id: 'normal', label: 'Tranquila', labelEn: 'Calm', color: '#93c5fd' },
  sleepy: { id: 'sleepy', label: 'Dormilona', labelEn: 'Sleepy', color: '#a78bfa' },
  sad: { id: 'sad', label: 'Triste', labelEn: 'Sad', color: '#60a5fa' },
  scared: { id: 'scared', label: 'Asustada · ¡te espera!', labelEn: 'Scared · waiting!', color: '#fb923c' },
  off: { id: 'off', label: 'Apagada', labelEn: 'Off', color: '#94a3b8' },
});

export const CHEST_SHOP = Object.freeze([
  {
    id: 'chest_normal',
    name: 'Cofre Normal',
    nameEn: 'Normal Chest',
    rarity: 'common',
    giftCount: 3,
    odds: { common: 65, uncommon: 35, rare: 0, strange: 0, legendary: 0 },
    desc: '3 regalos variados (mascotas, accesorios, animaciones o monedas) comunes o poco comunes.',
    descEn: '3 varied gifts (pets, accessories, animations or coins), common or uncommon.',
  },
  {
    id: 'chest_rare',
    name: 'Cofre Raro',
    nameEn: 'Rare Chest',
    rarity: 'rare',
    giftCount: 4,
    odds: { common: 0, uncommon: 70, rare: 30, strange: 0, legendary: 0 },
    desc: '4 regalos variados (mascotas, accesorios, animaciones o monedas) poco comunes o raros.',
    descEn: '4 varied gifts (pets, accessories, animations or coins), uncommon or rare.',
  },
  {
    id: 'chest_legendary',
    name: 'Cofre Legendario',
    nameEn: 'Legendary Chest',
    rarity: 'legendary',
    giftCount: 4,
    odds: { common: 0, uncommon: 50, rare: 30, strange: 15, legendary: 5 },
    desc: '4 regalos variados (mascotas, accesorios, animaciones y monedas) con opción a legendario.',
    descEn: '4 varied gifts (pets, accessories, animations and coins) with a chance for legendary.',
  },
]);

export function getPetSpecies(speciesId) {
  return PET_SPECIES.find((p) => p.id === speciesId) || PET_SPECIES[0];
}

export function getEggDef(eggId) {
  return EGG_SHOP.find((e) => e.id === eggId) || null;
}

export function getChestDef(chestId) {
  return CHEST_SHOP.find((c) => c.id === chestId) || null;
}

export function getAccessoryDef(accId) {
  return ACCESSORIES.find((a) => a.id === accId) || null;
}

export function getPetAnimationDef(animId) {
  return PET_ANIMATIONS.find((a) => a.id === animId) || null;
}

export function getPetAnimationsByRarity(rarityId, { includePassOnly = false } = {}) {
  return PET_ANIMATIONS.filter((a) => a.rarity === rarityId && (includePassOnly || !a.passOnly));
}

export function getRarityMeta(rarityId) {
  return RARITY_META[rarityId] || RARITY_META.common;
}

export function getSpeciesByRarity(rarityId, { includePassOnly = false } = {}) {
  return PET_SPECIES.filter((p) => p.rarity === rarityId && (includePassOnly || !p.passOnly));
}

export function getAccessoriesByRarity(rarityId, { includePassOnly = false } = {}) {
  return ACCESSORIES.filter((a) => a.rarity === rarityId && (includePassOnly || !a.passOnly));
}

/**
 * Redeemable gift codes (case-insensitive, 6 characters).
 * Add or remove entries here anytime.
 * Set `repeatable: true` only for temporary testing codes.
 */
export const GIFT_CODES = Object.freeze([
  {
    code: 'A1B2C3',
    coins: 1000,
    repeatable: false,
    label: '1000 monedas de bienvenida',
    labelEn: '1000 welcome coins',
  },
  {
    code: 'COFRE3',
    kind: 'chest_pick',
    chestId: 'chest_legendary',
    chestCount: 3,
    coins: 0,
    repeatable: false,
    label: 'Elige 1 de 3 cofres legendarios',
    labelEn: 'Pick 1 of 3 legendary chests',
  },
]);

export function getGiftCodeDef(rawCode) {
  const normalized = String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!normalized) return null;
  return GIFT_CODES.find((g) => g.code.toUpperCase() === normalized) || null;
}

/**
 * Deterministic PRNG (Mulberry32) used for varying each 7-day rolling reward cycle.
 */
export function seededRand(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
