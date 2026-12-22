export default function renderPetBody({
  species,
  mood,
  uid,
  colorPalette,
  isStatic,
  isOff,
  disableMotion,
  hasColor,
  p,
  s,
  c,
  g1,
  g2,
}) {
  const doughGrad = `${uid}_gb_dough`;
  return {
    faceY: 54,
    defs: `
      <radialGradient id="${doughGrad}" cx="40%" cy="30%" r="72%">
        <stop offset="0%" stop-color="${hasColor ? s : '#e09a5c'}" />
        <stop offset="60%" stop-color="${hasColor ? p : '#b8682f'}" />
        <stop offset="100%" stop-color="${isOff ? '#475569' : '#7c3a14'}" />
      </radialGradient>
    `,
    body: `
      <g class="pet-gingerbread-bevel">
        <!-- Chubby gingerbread cookie silhouette with toasted bevel rim -->
        <path d="M40 73 C28 73 20 67 22 59 C24 53 33 54 41 59 L40 50 C39 36 48 28 60 28 C72 28 81 36 80 50 L79 59 C87 54 96 53 98 59 C100 67 92 73 80 73 L79 84 C84 91 86 101 77 104 C69 107 64 99 60 95 C56 99 51 107 43 104 C34 101 36 91 41 84 Z"
          fill="url(#${doughGrad})" stroke="#5c280a" stroke-width="2.6" stroke-linejoin="round" />
        <!-- Soft inner baked bevel highlight -->
        <path d="M44 70 C35 70 28 66 28 61 M80 70 C89 70 93 66 93 61" fill="none" stroke="#fde68a" stroke-width="1.6" opacity="0.28" stroke-linecap="round" />

        <!-- Scalloped vanilla icing wave on top of head -->
        <path d="M42 40 Q48 31 60 31 Q72 31 78 40 Q74 44 70 39 Q65 44 60 39 Q55 44 50 39 Q46 44 42 40 Z"
          fill="#fffbeb" stroke="#f59e0b" stroke-width="0.9" opacity="0.95" />

        <!-- Zig-zag icing cuffs on chubby arms & little feet -->
        <path d="M27 60 Q31 66 34 62 Q36 67 39 63" fill="none" stroke="#fffbeb" stroke-width="2.5" stroke-linecap="round" />
        <path d="M93 60 Q89 66 86 62 Q84 67 81 63" fill="none" stroke="#fffbeb" stroke-width="2.5" stroke-linecap="round" />
        <path d="M39 95 Q44 91 48 96 Q51 93 53 97" fill="none" stroke="#fffbeb" stroke-width="2.4" stroke-linecap="round" />
        <path d="M81 95 Q76 91 72 96 Q69 93 67 97" fill="none" stroke="#fffbeb" stroke-width="2.4" stroke-linecap="round" />

        <!-- Sweet crimson icing bowtie -->
        <path d="M60 73 L49 67 Q46 73 49 79 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M60 73 L71 67 Q74 73 71 79 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.2" stroke-linejoin="round" />
        <circle cx="60" cy="73" r="3.2" fill="#fca5a5" stroke="#7f1d1d" stroke-width="1.1" />

        <!-- Glossy candy gumdrop buttons -->
        <circle cx="60" cy="83" r="4" fill="#34d399" stroke="#065f46" stroke-width="1.1" />
        <circle cx="58.7" cy="81.8" r="1.2" fill="#fff" opacity="0.82" />
        <circle cx="60" cy="92.5" r="4" fill="#fb7185" stroke="#9f1239" stroke-width="1.1" />
        <circle cx="58.7" cy="91.3" r="1.2" fill="#fff" opacity="0.82" />
      </g>
    `,
  };
}
