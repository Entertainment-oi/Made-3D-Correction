import { getProfileAvatarDef } from '../catalog.js';
import { nextId } from './helpers.js';

export function renderProfileSlotSvg(size = 52) {
  const uid = nextId('m3dps');
  return `
    <svg class="m3d-profile-slot-svg" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${uid}_card" x1="8" y1="12" x2="56" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#34d399" />
          <stop offset="55%" stop-color="#059669" />
          <stop offset="100%" stop-color="#065f46" />
        </linearGradient>
        <linearGradient id="${uid}_shine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
        </linearGradient>
      </defs>
      <rect x="6" y="13" width="52" height="38" rx="9" fill="url(#${uid}_card)" stroke="#a7f3d0" stroke-width="2" />
      <rect x="8" y="15" width="48" height="14" rx="7" fill="url(#${uid}_shine)" />
      <circle cx="22" cy="30" r="6" fill="#ecfdf5" />
      <path d="M13.5 43.5 C13.5 37.5 17.5 35.5 22 35.5 C26.5 35.5 30.5 37.5 30.5 43.5 Z" fill="#ecfdf5" />
      <rect x="35" y="25" width="16" height="4" rx="2" fill="#d1fae5" opacity="0.92" />
      <rect x="35" y="33" width="12" height="3.5" rx="1.75" fill="#a7f3d0" opacity="0.72" />
      <circle cx="51" cy="44" r="9.5" fill="#0f172a" stroke="#6ee7b7" stroke-width="2" />
      <path d="M51 39.5 V48.5 M46.5 44 H55.5" stroke="#6ee7b7" stroke-width="2.6" stroke-linecap="round" />
    </svg>
  `;
}

/**
 * Renders adorable, custom illustrated SVG profile avatars for every item in
 * `PROFILE_AVATAR_ITEMS` (zero unicode emojis).
 */

export function renderProfileAvatarSvg(idOrEmoji, size = 36) {
  const def = getProfileAvatarDef(idOrEmoji);
  const id = def?.id || 'av_smile';
  const uid = nextId('m3dav');
  let defs = '';
  let art = '';

  switch (id) {
    case 'av_smile':
      defs = `
        <radialGradient id="${uid}_bg" cx="36%" cy="28%" r="74%">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="48%" stop-color="#fcd34d" />
          <stop offset="86%" stop-color="#f59e0b" />
          <stop offset="100%" stop-color="#d97706" />
        </radialGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.88" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="16" ry="3.5" fill="#0f172a" opacity="0.22" />
        <circle cx="32" cy="32" r="24" fill="url(#${uid}_bg)" stroke="#fffbeb" stroke-width="2.2" />
        <ellipse cx="22.5" cy="18" rx="9" ry="4.4" transform="rotate(-24 22.5 18)" fill="#fff" opacity="0.52" />
        <circle cx="15" cy="24" r="2.2" fill="#fff" opacity="0.45" />
        <ellipse cx="18" cy="37" rx="7" ry="4.5" fill="url(#${uid}_bl)" />
        <ellipse cx="46" cy="37" rx="7" ry="4.5" fill="url(#${uid}_bl)" />
        <path d="M19 29.5 Q23 22 27.5 29.5" fill="none" stroke="#451a03" stroke-width="3.2" stroke-linecap="round" />
        <path d="M36.5 29.5 Q41 22 45 29.5" fill="none" stroke="#451a03" stroke-width="3.2" stroke-linecap="round" />
        <path d="M22.5 36.5 Q32 48.5 41.5 36.5 Z" fill="#fffdf7" stroke="#451a03" stroke-width="2.2" stroke-linejoin="round" />
        <path d="M27.5 41.6 Q32 44.8 36.5 41.6 Q32 47 27.5 41.6 Z" fill="#fb7185" opacity="0.9" />
        <path d="M48 13 l1.3 -3.5 l1.3 3.5 l3.5 1.3 l-3.5 1.3 l-1.3 3.5 l-1.3 -3.5 l-3.5 -1.3 z" fill="#fef08a" stroke="#fff" stroke-width="0.6" />
      `;
      break;

    case 'av_cool':
      defs = `
        <radialGradient id="${uid}_bg" cx="35%" cy="26%" r="74%">
          <stop offset="0%" stop-color="#fef08a" />
          <stop offset="52%" stop-color="#fbbf24" />
          <stop offset="100%" stop-color="#c2410c" />
        </radialGradient>
        <linearGradient id="${uid}_gl" x1="12" y1="22" x2="52" y2="37" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#38bdf8" />
          <stop offset="38%" stop-color="#1e293b" />
          <stop offset="100%" stop-color="#090d16" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="16" ry="3.5" fill="#0f172a" opacity="0.22" />
        <circle cx="32" cy="32" r="24" fill="url(#${uid}_bg)" stroke="#fef9c3" stroke-width="2.2" />
        <ellipse cx="22" cy="17.5" rx="8.5" ry="3.8" transform="rotate(-22 22 17.5)" fill="#fff" opacity="0.48" />
        <path d="M10.5 26 H53.5" stroke="#0f172a" stroke-width="3" stroke-linecap="round" />
        <path d="M12.5 23.5 H29.5 Q30.5 36 21 36.5 Q11.5 36 12.5 23.5 Z" fill="url(#${uid}_gl)" stroke="#f8fafc" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M34.5 23.5 H51.5 Q52.5 36 43 36.5 Q33.5 36 34.5 23.5 Z" fill="url(#${uid}_gl)" stroke="#f8fafc" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M16 26 L20.5 32.5 M21.5 26 L23.5 29 M38 26 L42.5 32.5 M43.5 26 L45.5 29" stroke="#bae6fd" stroke-width="1.9" stroke-linecap="round" opacity="0.88" />
        <path d="M24.5 42.5 Q34 48 41.5 39" fill="none" stroke="#451a03" stroke-width="2.9" stroke-linecap="round" />
        <path d="M51 11 l1.1 -3 l1.1 3 l3 1.1 l-3 1.1 l-1.1 3 l-1.1 -3 l-3 -1.1 z" fill="#fff" />
      `;
      break;

    case 'av_cat':
      defs = `
        <linearGradient id="${uid}_fur" x1="18" y1="14" x2="46" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fff7ed" />
          <stop offset="46%" stop-color="#fed7aa" />
          <stop offset="100%" stop-color="#fb923c" />
        </linearGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.82" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="17" ry="3.5" fill="#0f172a" opacity="0.2" />
        <path d="M13 31 L9.5 9.5 C15 11.5 23 16 27 21 Z" fill="#fb923c" stroke="#7c2d12" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M51 31 L54.5 9.5 C49 11.5 41 16 37 21 Z" fill="#fb923c" stroke="#7c2d12" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M15 26 L13.5 14.5 L23 20.5 Z" fill="#fda4af" />
        <path d="M49 26 L50.5 14.5 L41 20.5 Z" fill="#fda4af" />
        <ellipse cx="32" cy="36.5" rx="22.5" ry="19" fill="url(#${uid}_fur)" stroke="#9a3412" stroke-width="1.9" />
        <ellipse cx="32" cy="43" rx="12" ry="8.5" fill="#fffaf5" opacity="0.72" />
        <path d="M27.5 18.5 Q28 24 29 25 M32 17.5 V25.5 M36.5 18.5 Q36 24 35 25" stroke="#c2410c" stroke-width="2.4" stroke-linecap="round" opacity="0.58" />
        <ellipse cx="17.5" cy="40.5" rx="6.5" ry="4" fill="url(#${uid}_bl)" />
        <ellipse cx="46.5" cy="40.5" rx="6.5" ry="4" fill="url(#${uid}_bl)" />
        <circle cx="23.5" cy="34" r="4.6" fill="#231208" />
        <circle cx="22" cy="32.2" r="1.9" fill="#fff" />
        <circle cx="25.2" cy="35.6" r="0.9" fill="#fde68a" />
        <circle cx="40.5" cy="34" r="4.6" fill="#231208" />
        <circle cx="39" cy="32.2" r="1.9" fill="#fff" />
        <circle cx="42.2" cy="35.6" r="0.9" fill="#fde68a" />
        <path d="M29.2 39.2 Q32 37.3 34.8 39.2 L32 42.3 Z" fill="#fb7185" />
        <path d="M26.5 44.5 Q29.4 47.6 32 43.2 Q34.6 47.6 37.5 44.5" fill="none" stroke="#431407" stroke-width="2" stroke-linecap="round" />
        <path d="M10.5 37.5 L18 38.5 M10 42.5 L17.8 41.2 M53.5 37.5 L46 38.5 M54 42.5 L46.2 41.2" stroke="#7c2d12" stroke-width="1.5" stroke-linecap="round" opacity="0.55" />
      `;
      break;

    case 'av_fox':
      defs = `
        <linearGradient id="${uid}_fur" x1="32" y1="14" x2="32" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fdba74" />
          <stop offset="45%" stop-color="#f97316" />
          <stop offset="100%" stop-color="#c2410c" />
        </linearGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.72" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="17" ry="3.5" fill="#0f172a" opacity="0.2" />
        <path d="M13 30 L10 7.5 C16 10 23.5 14.5 28 19.5 Z" fill="#f97316" stroke="#431407" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M10 7.5 L18 12.2 L11.8 18 Z" fill="#431407" />
        <path d="M15.2 25 L14.5 15 L23 20.5 Z" fill="#fff7ed" />
        <path d="M51 30 L54 7.5 C48 10 40.5 14.5 36 19.5 Z" fill="#f97316" stroke="#431407" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M54 7.5 L46 12.2 L52.2 18 Z" fill="#431407" />
        <path d="M48.8 25 L49.5 15 L41 20.5 Z" fill="#fff7ed" />
        <path d="M32 17 C45 17 52 25.5 54 34.5 L58.5 39 L51.5 42.5 L53.5 46.5 L42 51 C36 53.5 28 53.5 22 51 L10.5 46.5 L12.5 42.5 L5.5 39 L10 34.5 C12 25.5 19 17 32 17 Z" fill="url(#${uid}_fur)" stroke="#431407" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M5.5 39 L12.5 42.5 L10.5 46.5 L22 51 C28 53.5 36 53.5 42 51 L53.5 46.5 L51.5 42.5 L58.5 39 C49 40 43.5 42.8 38.5 42.8 C35.2 42.8 33.8 38.5 32 38.5 C30.2 38.5 28.8 42.8 25.5 42.8 C20.5 42.8 15 40 5.5 39 Z" fill="#fffaf5" />
        <ellipse cx="23" cy="24.5" rx="7" ry="3.2" transform="rotate(-22 23 24.5)" fill="#fff" opacity="0.34" />
        <ellipse cx="18" cy="40.5" rx="5.5" ry="3.2" fill="url(#${uid}_bl)" />
        <ellipse cx="46" cy="40.5" rx="5.5" ry="3.2" fill="url(#${uid}_bl)" />
        <circle cx="23.5" cy="34" r="4.3" fill="#231208" />
        <circle cx="22.1" cy="32.2" r="1.8" fill="#fff" />
        <circle cx="25" cy="35.4" r="0.85" fill="#fde68a" />
        <circle cx="40.5" cy="34" r="4.3" fill="#231208" />
        <circle cx="39.1" cy="32.2" r="1.8" fill="#fff" />
        <circle cx="42" cy="35.4" r="0.85" fill="#fde68a" />
        <path d="M28.6 39.8 Q32 38 35.4 39.8 Q32 45 28.6 39.8 Z" fill="#231208" />
        <ellipse cx="31" cy="40.1" rx="1.2" ry="0.65" fill="#fff" opacity="0.72" />
        <path d="M28.5 45.8 Q32 48.2 35.5 45.8" fill="none" stroke="#7c2d12" stroke-width="1.6" stroke-linecap="round" />
      `;
      break;

    case 'av_panda':
      defs = `
        <radialGradient id="${uid}_face" cx="40%" cy="30%" r="74%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="72%" stop-color="#f1f5f9" />
          <stop offset="100%" stop-color="#cbd5e1" />
        </radialGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.78" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="17" ry="3.5" fill="#0f172a" opacity="0.22" />
        <circle cx="14.5" cy="17" r="9" fill="#1e293b" stroke="#0f172a" stroke-width="1.8" />
        <circle cx="49.5" cy="17" r="9" fill="#1e293b" stroke="#0f172a" stroke-width="1.8" />
        <circle cx="14.5" cy="17" r="4.2" fill="#475569" opacity="0.65" />
        <circle cx="49.5" cy="17" r="4.2" fill="#475569" opacity="0.65" />
        <ellipse cx="32" cy="36" rx="23.5" ry="20" fill="url(#${uid}_face)" stroke="#334155" stroke-width="2" />
        <ellipse cx="22" cy="33.5" rx="7.2" ry="6" transform="rotate(-18 22 33.5)" fill="#1e293b" />
        <ellipse cx="42" cy="33.5" rx="7.2" ry="6" transform="rotate(18 42 33.5)" fill="#1e293b" />
        <circle cx="23.5" cy="33" r="3.4" fill="#0f172a" stroke="#f8fafc" stroke-width="1.1" />
        <circle cx="22.3" cy="31.7" r="1.4" fill="#fff" />
        <circle cx="24.8" cy="34.2" r="0.65" fill="#bae6fd" />
        <circle cx="40.5" cy="33" r="3.4" fill="#0f172a" stroke="#f8fafc" stroke-width="1.1" />
        <circle cx="39.3" cy="31.7" r="1.4" fill="#fff" />
        <circle cx="41.8" cy="34.2" r="0.65" fill="#bae6fd" />
        <ellipse cx="16.5" cy="41.5" rx="5.8" ry="3.4" fill="url(#${uid}_bl)" />
        <ellipse cx="47.5" cy="41.5" rx="5.8" ry="3.4" fill="url(#${uid}_bl)" />
        <path d="M28.2 39.8 Q32 37.8 35.8 39.8 Q32 43.8 28.2 39.8 Z" fill="#0f172a" />
        <ellipse cx="31" cy="40" rx="1.1" ry="0.55" fill="#fff" opacity="0.65" />
        <path d="M27.2 45.2 Q29.7 48 32 44.2 Q34.3 48 36.8 45.2" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round" />
        <path d="M29 19 C32 13 35 13 36.5 18.5 C34.5 17 31.5 17.5 29 19 Z" fill="#4ade80" stroke="#15803d" stroke-width="1" />
      `;
      break;

    case 'av_star':
      defs = `
        <radialGradient id="${uid}_st" cx="42%" cy="32%" r="68%">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="46%" stop-color="#fde047" />
          <stop offset="88%" stop-color="#f59e0b" />
          <stop offset="100%" stop-color="#ea580c" />
        </radialGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.82" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <path d="M32 5 C35 5 38.5 18 40.5 21.5 C44 22.5 57.5 23 58 26 C58.5 29 47 36.5 45.2 38.8 C45 42 49.5 54 46.8 55.8 C44.2 57.5 34.5 48.5 32 48.5 C29.5 48.5 19.8 57.5 17.2 55.8 C14.5 54 19 42 18.8 38.8 C17 36.5 5.5 29 6 26 C6.5 23 20 22.5 23.5 21.5 C25.5 18 29 5 32 5 Z" fill="url(#${uid}_st)" stroke="#fffbeb" stroke-width="2" stroke-linejoin="round" />
        <ellipse cx="27" cy="20" rx="4.5" ry="2.2" transform="rotate(-35 27 20)" fill="#fff" opacity="0.58" />
        <ellipse cx="21" cy="36.5" rx="4.4" ry="2.8" fill="url(#${uid}_bl)" />
        <ellipse cx="43" cy="36.5" rx="4.4" ry="2.8" fill="url(#${uid}_bl)" />
        <circle cx="26" cy="31.5" r="3.6" fill="#451a03" />
        <circle cx="24.8" cy="30" r="1.4" fill="#fff" />
        <circle cx="27.2" cy="32.6" r="0.65" fill="#fef08a" />
        <circle cx="38" cy="31.5" r="3.6" fill="#451a03" />
        <circle cx="36.8" cy="30" r="1.4" fill="#fff" />
        <circle cx="39.2" cy="32.6" r="0.65" fill="#fef08a" />
        <path d="M28.5 37.5 Q32 41.2 35.5 37.5" fill="none" stroke="#451a03" stroke-width="2.1" stroke-linecap="round" />
        <path d="M12 12 l1.3 -3.5 l1.3 3.5 l3.5 1.3 l-3.5 1.3 l-1.3 3.5 l-1.3 -3.5 l-3.5 -1.3 z" fill="#fef08a" />
        <circle cx="53" cy="14" r="2.2" fill="#fff" />
      `;
      break;

    case 'av_art':
      defs = `
        <linearGradient id="${uid}_pal" x1="10" y1="12" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fef3c7" />
          <stop offset="52%" stop-color="#fbbf24" />
          <stop offset="100%" stop-color="#b45309" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="18" ry="3.4" fill="#0f172a" opacity="0.22" />
        <path d="M32 10 C17 10 7 20 7 33.5 C7 46.5 17.5 54 30 54 C36.5 54 39.5 49.5 38.2 44.5 C37 40.5 40 38 44.5 38 H48.5 C53.5 38 56.5 34 56.5 29 C56.5 18 45.5 10 32 10 Z" fill="url(#${uid}_pal)" stroke="#fffbeb" stroke-width="2" />
        <circle cx="43.5" cy="44.5" r="4.6" fill="#0f172a" stroke="#fef3c7" stroke-width="1.2" opacity="0.72" />
        <circle cx="19.5" cy="27.5" r="5" fill="#fb7185" stroke="#fff" stroke-width="1.4" />
        <circle cx="18" cy="26" r="1.4" fill="#fff" opacity="0.75" />
        <circle cx="28" cy="18.5" r="4.8" fill="#38bdf8" stroke="#fff" stroke-width="1.4" />
        <circle cx="26.5" cy="17" r="1.3" fill="#fff" opacity="0.75" />
        <circle cx="40.5" cy="19.5" r="4.8" fill="#34d399" stroke="#fff" stroke-width="1.4" />
        <circle cx="39" cy="18" r="1.3" fill="#fff" opacity="0.75" />
        <circle cx="47.5" cy="29" r="4.5" fill="#c084fc" stroke="#fff" stroke-width="1.4" />
        <circle cx="46" cy="27.6" r="1.2" fill="#fff" opacity="0.75" />
        <circle cx="20.5" cy="40" r="4.6" fill="#fde047" stroke="#fff" stroke-width="1.4" />
        <ellipse cx="16.5" cy="17" rx="5.5" ry="2.4" transform="rotate(-32 16.5 17)" fill="#fff" opacity="0.45" />
        <g transform="rotate(34 45 19)">
          <rect x="43" y="6" width="4.4" height="22" rx="2" fill="#7c2d12" stroke="#fef3c7" stroke-width="0.9" />
          <rect x="42.5" y="25" width="5.4" height="4.5" rx="1" fill="#e2e8f0" />
          <path d="M42.5 29.5 Q45.2 38 47.9 29.5 Z" fill="#ec4899" />
        </g>
      `;
      break;

    case 'av_rocket':
      defs = `
        <linearGradient id="${uid}_hull" x1="18" y1="8" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="52%" stop-color="#e2e8f0" />
          <stop offset="100%" stop-color="#94a3b8" />
        </linearGradient>
        <linearGradient id="${uid}_fl" x1="32" y1="42" x2="32" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="48%" stop-color="#fb923c" />
          <stop offset="100%" stop-color="#ef4444" />
        </linearGradient>
        <radialGradient id="${uid}_win" cx="38%" cy="32%" r="70%">
          <stop offset="0%" stop-color="#bae6fd" />
          <stop offset="60%" stop-color="#0ea5e9" />
          <stop offset="100%" stop-color="#1e40af" />
        </radialGradient>
      `;
      art = `
        <circle cx="14" cy="14" r="2.2" fill="#fef08a" />
        <path d="M51 14 l1.2 -3 l1.2 3 l3 1.2 l-3 1.2 l-1.2 3 l-1.2 -3 l-3 -1.2 z" fill="#bae6fd" />
        <g transform="rotate(34 32 32)">
          <path d="M25.5 43 Q32 63 38.5 43 Z" fill="url(#${uid}_fl)" />
          <path d="M28.5 43 Q32 54 35.5 43 Z" fill="#fef9c3" />
          <path d="M20.5 33 L10.5 46 L24.5 43.5 Z" fill="#f43f5e" stroke="#881337" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M43.5 33 L53.5 46 L39.5 43.5 Z" fill="#f43f5e" stroke="#881337" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M32 6 C44 16 47 31 42.5 44 H21.5 C17 31 20 16 32 6 Z" fill="url(#${uid}_hull)" stroke="#334155" stroke-width="1.8" stroke-linejoin="round" />
          <path d="M32 6 C37 10.5 40.2 16 41.2 20.5 H22.8 C23.8 16 27 10.5 32 6 Z" fill="#f43f5e" />
          <rect x="21.5" y="38.5" width="21" height="4" rx="2" fill="#fbbf24" />
          <circle cx="32" cy="29" r="7" fill="url(#${uid}_win)" stroke="#f8fafc" stroke-width="2.2" />
          <circle cx="29.6" cy="26.8" r="2.2" fill="#fff" opacity="0.86" />
          <circle cx="34.5" cy="31.5" r="1" fill="#fff" opacity="0.55" />
        </g>
        <circle cx="15" cy="49" r="4" fill="#f8fafc" opacity="0.72" />
        <circle cx="20" cy="53" r="3" fill="#e2e8f0" opacity="0.65" />
      `;
      break;

    case 'av_alien':
      defs = `
        <linearGradient id="${uid}_al" x1="14" y1="14" x2="50" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#e879f9" />
          <stop offset="52%" stop-color="#8b5cf6" />
          <stop offset="100%" stop-color="#4c1d95" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="16" ry="3" fill="#0f172a" opacity="0.24" />
        <rect x="19" y="10" width="5.5" height="10" rx="2.5" fill="#34d399" stroke="#064e3b" stroke-width="1.2" />
        <rect x="39.5" y="10" width="5.5" height="10" rx="2.5" fill="#34d399" stroke="#064e3b" stroke-width="1.2" />
        <circle cx="21.8" cy="9.5" r="3.6" fill="#6ee7b7" stroke="#ecfdf5" stroke-width="1" />
        <circle cx="42.2" cy="9.5" r="3.6" fill="#6ee7b7" stroke="#ecfdf5" stroke-width="1" />
        <rect x="9.5" y="18" width="45" height="32" rx="11" fill="url(#${uid}_al)" stroke="#f5d0fe" stroke-width="2" />
        <ellipse cx="22" cy="23.5" rx="9" ry="2.8" fill="#fff" opacity="0.28" />
        <rect x="5" y="28.5" width="6.5" height="13" rx="3" fill="#c084fc" stroke="#f5d0fe" stroke-width="1.2" />
        <rect x="52.5" y="28.5" width="6.5" height="13" rx="3" fill="#c084fc" stroke="#f5d0fe" stroke-width="1.2" />
        <rect x="17" y="27.5" width="10.5" height="10.5" rx="3.2" fill="#0f172a" />
        <rect x="36.5" y="27.5" width="10.5" height="10.5" rx="3.2" fill="#0f172a" />
        <rect x="18.6" y="29" width="7.2" height="7.2" rx="2" fill="#34d399" />
        <rect x="38.2" y="29" width="7.2" height="7.2" rx="2" fill="#34d399" />
        <rect x="19.6" y="30" width="3" height="3" rx="0.8" fill="#fff" />
        <rect x="39.2" y="30" width="3" height="3" rx="0.8" fill="#fff" />
        <ellipse cx="15.5" cy="40.5" rx="3.6" ry="1.9" fill="#f9a8d4" opacity="0.72" />
        <ellipse cx="48.5" cy="40.5" rx="3.6" ry="1.9" fill="#f9a8d4" opacity="0.72" />
        <path d="M27 42.5 Q32 46 37 42.5" fill="none" stroke="#fef08a" stroke-width="2.4" stroke-linecap="round" />
        <rect x="21" y="50" width="6.5" height="6.5" rx="2.6" fill="#6d28d9" stroke="#e9d5ff" stroke-width="1.2" />
        <rect x="36.5" y="50" width="6.5" height="6.5" rx="2.6" fill="#6d28d9" stroke="#e9d5ff" stroke-width="1.2" />
      `;
      break;

    case 'av_dragon':
      defs = `
        <linearGradient id="${uid}_dr" x1="16" y1="12" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#6ee7b7" />
          <stop offset="52%" stop-color="#10b981" />
          <stop offset="100%" stop-color="#065f46" />
        </linearGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.7" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="17" ry="3.5" fill="#0f172a" opacity="0.22" />
        <path d="M18 22 L10.5 7 L26.5 16 Z" fill="#fde047" stroke="#92400e" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M46 22 L53.5 7 L37.5 16 Z" fill="#fde047" stroke="#92400e" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M15 30 C4 24 3 40 15 41 Z" fill="#f43f5e" stroke="#881337" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M49 30 C60 24 61 40 49 41 Z" fill="#f43f5e" stroke="#881337" stroke-width="1.4" stroke-linejoin="round" />
        <rect x="13" y="17" width="38" height="37" rx="17" fill="url(#${uid}_dr)" stroke="#d1fae5" stroke-width="1.9" />
        <path d="M29 18 L32 10 L35 18 Z" fill="#f43f5e" stroke="#881337" stroke-width="1.2" stroke-linejoin="round" />
        <ellipse cx="32" cy="45" rx="13.5" ry="7.8" fill="#fef08a" opacity="0.92" />
        <ellipse cx="18" cy="40" rx="5" ry="3" fill="url(#${uid}_bl)" />
        <ellipse cx="46" cy="40" rx="5" ry="3" fill="url(#${uid}_bl)" />
        <circle cx="24" cy="33.5" r="4.8" fill="#fef08a" stroke="#064e3b" stroke-width="1.4" />
        <ellipse cx="24" cy="33.5" rx="2.1" ry="3.6" fill="#064e3b" />
        <circle cx="22.8" cy="31.8" r="1.4" fill="#fff" />
        <circle cx="40" cy="33.5" r="4.8" fill="#fef08a" stroke="#064e3b" stroke-width="1.4" />
        <ellipse cx="40" cy="33.5" rx="2.1" ry="3.6" fill="#064e3b" />
        <circle cx="38.8" cy="31.8" r="1.4" fill="#fff" />
        <circle cx="27.5" cy="42.5" r="1.8" fill="#065f46" />
        <circle cx="36.5" cy="42.5" r="1.8" fill="#065f46" />
        <path d="M25.5 47.5 Q32 51.5 38.5 47.5" fill="none" stroke="#92400e" stroke-width="2" stroke-linecap="round" />
      `;
      break;

    case 'av_fire':
      defs = `
        <linearGradient id="${uid}_f1" x1="32" y1="57" x2="32" y2="5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#be123c" />
          <stop offset="46%" stop-color="#f97316" />
          <stop offset="100%" stop-color="#fef08a" />
        </linearGradient>
        <linearGradient id="${uid}_f2" x1="32" y1="54" x2="32" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fb923c" />
          <stop offset="56%" stop-color="#fde047" />
          <stop offset="100%" stop-color="#fffbeb" />
        </linearGradient>
      `;
      art = `
        <circle cx="14" cy="21" r="2.2" fill="#fde047" opacity="0.88" />
        <circle cx="51" cy="18" r="2" fill="#fb923c" opacity="0.9" />
        <ellipse cx="32" cy="57" rx="15" ry="3" fill="#0f172a" opacity="0.2" />
        <path d="M32 5 C39 17 52 24 52.5 39 C53 50.5 44 57 32 57 C20 57 11 50.5 11.5 39 C12 28 19 22 22 15 C23.5 21 26.5 24.5 28.5 25.5 C26.5 17 28 10 32 5 Z" fill="url(#${uid}_f1)" stroke="#fff7ed" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M32 23 C37.5 31 44.5 37 44.5 45.5 C44.5 52 39 55 32 55 C25 55 19.5 52 19.5 45.5 C19.5 37 26.5 31 32 23 Z" fill="url(#${uid}_f2)" />
        <ellipse cx="21" cy="45" rx="3.4" ry="2" fill="#fb7185" opacity="0.72" />
        <ellipse cx="43" cy="45" rx="3.4" ry="2" fill="#fb7185" opacity="0.72" />
        <circle cx="26.5" cy="41.5" r="3.6" fill="#431407" />
        <circle cx="25.3" cy="40" r="1.4" fill="#fff" />
        <circle cx="37.5" cy="41.5" r="3.6" fill="#431407" />
        <circle cx="36.3" cy="40" r="1.4" fill="#fff" />
        <path d="M28.5 46.8 Q32 50.8 35.5 46.8" fill="none" stroke="#431407" stroke-width="2.1" stroke-linecap="round" />
      `;
      break;

    case 'av_unicorn':
      defs = `
        <linearGradient id="${uid}_horn" x1="32" y1="4" x2="32" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fef08a" />
          <stop offset="50%" stop-color="#f472b6" />
          <stop offset="100%" stop-color="#38bdf8" />
        </linearGradient>
        <linearGradient id="${uid}_mane" x1="12" y1="16" x2="50" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#f472b6" />
          <stop offset="48%" stop-color="#a855f7" />
          <stop offset="100%" stop-color="#38bdf8" />
        </linearGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#f472b6" stop-opacity="0.78" />
          <stop offset="100%" stop-color="#f472b6" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="16" ry="3.2" fill="#0f172a" opacity="0.18" />
        <path d="M32 4 L38 23 H26 Z" fill="url(#${uid}_horn)" stroke="#fff" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M29 14 L35.5 12 M27.5 18.5 L36.5 16.5" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity="0.82" />
        <path d="M18 28 L10.5 13 L26.5 21 Z" fill="#fdf2f8" stroke="#f472b6" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M46 28 L53.5 13 L37.5 21 Z" fill="#fdf2f8" stroke="#f472b6" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M17.5 25 L13.5 16.5 L23 21.5 Z" fill="#fbcfe8" />
        <path d="M46.5 25 L50.5 16.5 L41 21.5 Z" fill="#fbcfe8" />
        <ellipse cx="32" cy="39.5" rx="20.5" ry="17.8" fill="#ffffff" stroke="#e9d5ff" stroke-width="2" />
        <path d="M12.5 30 C15 16 28 13.5 36.5 21.5 C44 17 52.5 21.5 51.5 32.5 C46 27 38.5 24.5 32 28 C25 24.5 17 27 12.5 30 Z" fill="url(#${uid}_mane)" stroke="#fff" stroke-width="1.2" />
        <ellipse cx="19.5" cy="43.5" rx="6" ry="3.6" fill="url(#${uid}_bl)" />
        <ellipse cx="44.5" cy="43.5" rx="6" ry="3.6" fill="url(#${uid}_bl)" />
        <path d="M20.5 38 Q24.5 32 28.5 38" fill="none" stroke="#4c1d95" stroke-width="2.6" stroke-linecap="round" />
        <path d="M35.5 38 Q39.5 32 43.5 38" fill="none" stroke="#4c1d95" stroke-width="2.6" stroke-linecap="round" />
        <path d="M28.5 45.5 Q32 49 35.5 45.5" fill="none" stroke="#9333ea" stroke-width="2.1" stroke-linecap="round" />
        <path d="M51 11 l1.1 -3 l1.1 3 l3 1.1 l-3 1.1 l-1.1 3 l-1.1 -3 l-3 -1.1 z" fill="#fef08a" />
      `;
      break;

    case 'av_diamond':
      defs = `
        <linearGradient id="${uid}_dm" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#f0f9ff" />
          <stop offset="45%" stop-color="#38bdf8" />
          <stop offset="100%" stop-color="#7c3aed" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="14" ry="3" fill="#0f172a" opacity="0.22" />
        <polygon points="17,12 47,12 57,26.5 32,54.5 7,26.5" fill="url(#${uid}_dm)" stroke="#f0f9ff" stroke-width="2" stroke-linejoin="round" />
        <polygon points="17,12 32,26.5 7,26.5" fill="#fff" opacity="0.42" />
        <polygon points="47,12 57,26.5 32,26.5" fill="#38bdf8" opacity="0.48" />
        <polygon points="24,12 40,12 32,26.5" fill="#fff" opacity="0.62" />
        <polygon points="32,26.5 57,26.5 32,54.5" fill="#4f46e5" opacity="0.34" />
        <polygon points="24,26.5 40,26.5 32,54.5" fill="#e0f2fe" opacity="0.28" />
        <circle cx="26.5" cy="31" r="2.7" fill="#1e1b4b" />
        <circle cx="25.6" cy="30" r="1.1" fill="#fff" />
        <circle cx="37.5" cy="31" r="2.7" fill="#1e1b4b" />
        <circle cx="36.6" cy="30" r="1.1" fill="#fff" />
        <path d="M29 35.5 Q32 38 35 35.5" fill="none" stroke="#1e1b4b" stroke-width="1.9" stroke-linecap="round" />
        <path d="M51 11 l1.5 -4.2 l1.5 4.2 l4.2 1.5 l-4.2 1.5 l-1.5 4.2 l-1.5 -4.2 l-4.2 -1.5 z" fill="#ffffff" />
        <circle cx="11" cy="14" r="2" fill="#bae6fd" />
      `;
      break;

    case 'av_crown':
      defs = `
        <linearGradient id="${uid}_cr" x1="12" y1="14" x2="52" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="48%" stop-color="#fbbf24" />
          <stop offset="100%" stop-color="#b45309" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="18" ry="3.2" fill="#0f172a" opacity="0.24" />
        <path d="M10 47 L7.5 20 L21 31.5 L32 12.5 L43 31.5 L56.5 20 L54 47 Z" fill="url(#${uid}_cr)" stroke="#fffbeb" stroke-width="2" stroke-linejoin="round" />
        <path d="M15 44 L13 28 L22 35 L32 19 L42 35 L51 28 L49 44 Z" fill="#fef08a" opacity="0.3" />
        <rect x="10.5" y="45" width="43" height="8" rx="3.5" fill="#92400e" stroke="#fef08a" stroke-width="1.6" />
        <circle cx="7.5" cy="19" r="3.8" fill="#fef08a" stroke="#b45309" stroke-width="1.4" />
        <circle cx="32" cy="11.5" r="4.4" fill="#fef08a" stroke="#b45309" stroke-width="1.4" />
        <circle cx="56.5" cy="19" r="3.8" fill="#fef08a" stroke="#b45309" stroke-width="1.4" />
        <circle cx="32" cy="36.5" r="5" fill="#ef4444" stroke="#fffbeb" stroke-width="1.4" />
        <circle cx="30.6" cy="35" r="1.4" fill="#fecaca" />
        <circle cx="19.5" cy="39.5" r="3.2" fill="#38bdf8" stroke="#fffbeb" stroke-width="1.2" />
        <circle cx="44.5" cy="39.5" r="3.2" fill="#34d399" stroke="#fffbeb" stroke-width="1.2" />
        <path d="M49 9 l1.2 -3.2 l1.2 3.2 l3.2 1.2 l-3.2 1.2 l-1.2 3.2 l-1.2 -3.2 l-3.2 -1.2 z" fill="#fff" />
      `;
      break;

    case 'av_santa':
      defs = `
        <linearGradient id="${uid}_sh" x1="16" y1="6" x2="50" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#f87171" />
          <stop offset="52%" stop-color="#dc2626" />
          <stop offset="100%" stop-color="#991b1b" />
        </linearGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.72" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="17" ry="3.2" fill="#0f172a" opacity="0.22" />
        <circle cx="32" cy="36" r="18.5" fill="#fed7aa" stroke="#ea580c" stroke-width="1.6" />
        <path d="M12 37 C12 55 21.5 58.5 32 58.5 C42.5 58.5 52 55 52 37 Q42 42.5 32 41 Q22 42.5 12 37 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.6" />
        <path d="M14 27 C17.5 10 38 5 52.5 15.5 L46 27 Z" fill="url(#${uid}_sh)" stroke="#7f1d1d" stroke-width="1.5" stroke-linejoin="round" />
        <circle cx="53" cy="17.5" r="5.5" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
        <rect x="11.5" y="22.5" width="41" height="9" rx="4.5" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
        <ellipse cx="19" cy="37.5" rx="4.8" ry="2.8" fill="url(#${uid}_bl)" />
        <ellipse cx="45" cy="37.5" rx="4.8" ry="2.8" fill="url(#${uid}_bl)" />
        <circle cx="25.5" cy="34" r="3.4" fill="#1e293b" />
        <circle cx="24.4" cy="32.7" r="1.3" fill="#fff" />
        <circle cx="38.5" cy="34" r="3.4" fill="#1e293b" />
        <circle cx="37.4" cy="32.7" r="1.3" fill="#fff" />
        <circle cx="32" cy="38.8" r="3.4" fill="#f87171" stroke="#dc2626" stroke-width="1" />
        <ellipse cx="30.8" cy="37.6" rx="1.1" ry="0.7" fill="#fff" opacity="0.75" />
        <path d="M21 42.5 Q26.5 47.5 32 41.5 Q37.5 47.5 43 42.5" fill="#fff" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      `;
      break;

    case 'av_snowman':
      defs = `
        <radialGradient id="${uid}_sn" cx="36%" cy="30%" r="74%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="68%" stop-color="#e0f2fe" />
          <stop offset="100%" stop-color="#93c5fd" />
        </radialGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.72" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="16" ry="3.2" fill="#0f172a" opacity="0.2" />
        <rect x="17" y="15.5" width="30" height="5" rx="2.5" fill="#1e293b" stroke="#475569" stroke-width="1" />
        <rect x="21.5" y="5" width="21" height="12.5" rx="3" fill="#0f172a" stroke="#475569" stroke-width="1" />
        <rect x="21.5" y="13" width="21" height="3.6" fill="#ef4444" />
        <circle cx="38.5" cy="14.5" r="2.2" fill="#4ade80" />
        <circle cx="41.5" cy="14.5" r="1.6" fill="#ef4444" />
        <circle cx="32" cy="36.5" r="18.5" fill="url(#${uid}_sn)" stroke="#bae6fd" stroke-width="1.9" />
        <path d="M15.5 49.5 C22 45.5 42 45.5 48.5 49.5 L46.5 56.5 H17.5 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.4" />
        <rect x="37" y="48.5" width="6.8" height="10.5" rx="2.5" fill="#ef4444" stroke="#991b1b" stroke-width="1.2" />
        <ellipse cx="19.5" cy="37.5" rx="4.6" ry="2.8" fill="url(#${uid}_bl)" />
        <ellipse cx="44.5" cy="37.5" rx="4.6" ry="2.8" fill="url(#${uid}_bl)" />
        <circle cx="25" cy="32.5" r="3.4" fill="#0f172a" />
        <circle cx="23.9" cy="31.2" r="1.3" fill="#fff" />
        <circle cx="39" cy="32.5" r="3.4" fill="#0f172a" />
        <circle cx="37.9" cy="31.2" r="1.3" fill="#fff" />
        <polygon points="31.5,34 46.5,38 31.5,40.5" fill="#f97316" stroke="#c2410c" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M24.5 43.2 Q32 47 39.5 43.2" fill="none" stroke="#1e293b" stroke-width="2.1" stroke-linecap="round" stroke-dasharray="1.6 3.5" />
      `;
      break;

    case 'av_tree':
      defs = `
        <linearGradient id="${uid}_tr" x1="32" y1="8" x2="32" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#4ade80" />
          <stop offset="52%" stop-color="#16a34a" />
          <stop offset="100%" stop-color="#14532d" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="15" ry="3" fill="#0f172a" opacity="0.22" />
        <rect x="26.5" y="46" width="11" height="10" rx="2.5" fill="#92400e" stroke="#451a03" stroke-width="1.4" />
        <polygon points="32,21 54.5,48.5 9.5,48.5" fill="url(#${uid}_tr)" stroke="#dcfce7" stroke-width="1.5" stroke-linejoin="round" />
        <polygon points="32,14.5 49,36.5 15,36.5" fill="url(#${uid}_tr)" stroke="#dcfce7" stroke-width="1.5" stroke-linejoin="round" />
        <polygon points="32,8.5 43.5,24.5 20.5,24.5" fill="url(#${uid}_tr)" stroke="#dcfce7" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M32 2 l2.2 4.8 l5.2 0.4 l-3.9 3.4 l1.2 5 l-4.7 -2.7 l-4.7 2.7 l1.2 -5 l-3.9 -3.4 l5.2 -0.4 z" fill="#fef08a" stroke="#ca8a04" stroke-width="1" stroke-linejoin="round" />
        <circle cx="24.5" cy="30.5" r="3.1" fill="#ef4444" stroke="#fff" stroke-width="0.9" />
        <circle cx="38.5" cy="27.5" r="2.9" fill="#38bdf8" stroke="#fff" stroke-width="0.9" />
        <circle cx="21" cy="43" r="3.3" fill="#fde047" stroke="#fff" stroke-width="0.9" />
        <circle cx="33" cy="38.5" r="3" fill="#ec4899" stroke="#fff" stroke-width="0.9" />
        <circle cx="43.5" cy="43.5" r="3.1" fill="#38bdf8" stroke="#fff" stroke-width="0.9" />
        <circle cx="13" cy="18" r="1.8" fill="#fff" opacity="0.85" />
        <circle cx="51" cy="22" r="1.6" fill="#fef08a" opacity="0.88" />
      `;
      break;

    case 'av_gift':
      defs = `
        <linearGradient id="${uid}_gf" x1="12" y1="20" x2="52" y2="55" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#f87171" />
          <stop offset="52%" stop-color="#dc2626" />
          <stop offset="100%" stop-color="#991b1b" />
        </linearGradient>
        <linearGradient id="${uid}_rb" x1="20" y1="8" x2="44" y2="55" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="100%" stop-color="#f59e0b" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="17" ry="3.2" fill="#0f172a" opacity="0.22" />
        <path d="M32 22 C22.5 8 11 12 15.5 21 C18 25 26 23.5 32 22 Z" fill="url(#${uid}_rb)" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M32 22 C41.5 8 53 12 48.5 21 C46 25 38 23.5 32 22 Z" fill="url(#${uid}_rb)" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round" />
        <rect x="12.5" y="29" width="39" height="26.5" rx="6" fill="url(#${uid}_gf)" stroke="#fecaca" stroke-width="1.6" />
        <rect x="9.5" y="21" width="45" height="10.5" rx="4" fill="#ef4444" stroke="#fecaca" stroke-width="1.6" />
        <rect x="27" y="21" width="10" height="34.5" fill="url(#${uid}_rb)" />
        <rect x="12.5" y="38.5" width="39" height="6.5" fill="url(#${uid}_rb)" opacity="0.94" />
        <circle cx="32" cy="21" r="4.6" fill="#fef08a" stroke="#b45309" stroke-width="1.4" />
        <path d="M51 12 l1.1 -3 l1.1 3 l3 1.1 l-3 1.1 l-1.1 3 l-1.1 -3 l-3 -1.1 z" fill="#fef08a" />
      `;
      break;

    default:
      art = `
        <circle cx="32" cy="32" r="24" fill="#fbbf24" stroke="#fef3c7" stroke-width="2" />
        <circle cx="24" cy="28" r="3.4" fill="#3f2108" />
        <circle cx="22.8" cy="26.8" r="1.2" fill="#fff" />
        <circle cx="40" cy="28" r="3.4" fill="#3f2108" />
        <circle cx="38.8" cy="26.8" r="1.2" fill="#fff" />
        <path d="M24 38 Q32 45 40 38" fill="none" stroke="#3f2108" stroke-width="2.6" stroke-linecap="round" />
      `;
  }

  return `
    <svg class="m3d-avatar-svg is-avatar-${id}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>${defs}</defs>
      ${art}
    </svg>
  `;
}

/**
 * Renders decorative SVG overlays (snowflakes, aurora waves, twinkling lights,
 * sakura petals, stars, geometric glints) inside profile banners.
 */

export function renderBannerDecorSvg(bannerId) {
  const id = String(bannerId || 'banner_night');
  const snowflake = (cx, cy, r = 5, op = 0.72) => `
    <g transform="translate(${cx} ${cy})" stroke="#f0f9ff" stroke-width="${Math.max(0.9, r * 0.16).toFixed(2)}" stroke-linecap="round" opacity="${op}">
      <line x1="0" y1="${-r}" x2="0" y2="${r}" />
      <line x1="${-r * 0.86}" y1="${-r * 0.5}" x2="${r * 0.86}" y2="${r * 0.5}" />
      <line x1="${-r * 0.86}" y1="${r * 0.5}" x2="${r * 0.86}" y2="${-r * 0.5}" />
      <circle cx="0" cy="0" r="${(r * 0.22).toFixed(2)}" fill="#fff" stroke="none" />
    </g>
  `;
  const sparkle = (cx, cy, r = 4, color = '#fef08a', op = 0.85) => `
    <path d="M${cx} ${cy - r} L${cx + r * 0.26} ${cy - r * 0.26} L${cx + r} ${cy} L${cx + r * 0.26} ${cy + r * 0.26} L${cx} ${cy + r} L${cx - r * 0.26} ${cy + r * 0.26} L${cx - r} ${cy} L${cx - r * 0.26} ${cy - r * 0.26} Z" fill="${color}" opacity="${op}" />
  `;

  let body = '';
  switch (id) {
    case 'banner_xmas_aurora':
      body = `
        <path d="M-10 18 Q48 2 112 22 T230 14 L230 44 Q165 30 96 42 T-10 34 Z" fill="#4ade80" opacity="0.2" />
        <path d="M10 12 Q82 32 146 8 T250 22 L250 40 Q180 24 115 36 T10 28 Z" fill="#fde047" opacity="0.12" />
        <path d="M0 70 L18 48 L36 70 Z M26 70 L46 42 L66 70 Z M184 70 L204 44 L224 70 Z M208 70 L226 50 L244 70 Z" fill="#052e16" opacity="0.48" />
        ${snowflake(28, 20, 6.2, 0.86)}
        ${snowflake(116, 16, 4.6, 0.72)}
        ${snowflake(178, 24, 7.2, 0.84)}
        ${snowflake(212, 48, 4.5, 0.68)}
        ${snowflake(72, 46, 5, 0.66)}
        ${sparkle(148, 18, 4.8, '#fef08a', 0.9)}
        ${sparkle(56, 16, 3.6, '#fff', 0.82)}
        <circle cx="96" cy="34" r="1.6" fill="#fff" opacity="0.72" />
        <circle cx="152" cy="48" r="1.8" fill="#fef08a" opacity="0.75" />
        <circle cx="194" cy="14" r="1.4" fill="#fff" opacity="0.7" />
        <circle cx="42" cy="30" r="1.3" fill="#fff" opacity="0.65" />
      `;
      break;

    case 'banner_xmas_cozy':
      body = `
        <path d="M-8 14 Q45 34 120 12 T248 22" fill="none" stroke="#fef3c7" stroke-width="1.2" opacity="0.48" />
        <circle cx="24" cy="21" r="3.3" fill="#fef08a" opacity="0.92" />
        <circle cx="66" cy="23" r="3.2" fill="#4ade80" opacity="0.88" />
        <circle cx="114" cy="16" r="3.4" fill="#fb7185" opacity="0.92" />
        <circle cx="164" cy="19" r="3.2" fill="#fef08a" opacity="0.92" />
        <circle cx="212" cy="24" r="3.3" fill="#38bdf8" opacity="0.88" />
        <circle cx="44" cy="54" r="9" fill="#fbbf24" opacity="0.16" />
        <circle cx="144" cy="50" r="12" fill="#fb923c" opacity="0.16" />
        <circle cx="204" cy="48" r="8" fill="#fde047" opacity="0.14" />
        ${snowflake(88, 44, 5.8, 0.72)}
        ${snowflake(190, 38, 6.4, 0.78)}
        ${snowflake(26, 48, 4.4, 0.65)}
        ${sparkle(136, 36, 4.2, '#fef08a', 0.85)}
        <g transform="translate(220 56)" opacity="0.82">
          <ellipse cx="-5" cy="0" rx="6" ry="3.2" transform="rotate(-24 -5 0)" fill="#16a34a" />
          <ellipse cx="5" cy="0" rx="6" ry="3.2" transform="rotate(24 5 0)" fill="#15803d" />
          <circle cx="0" cy="-1" r="2.6" fill="#ef4444" />
        </g>
      `;
      break;

    case 'banner_night':
      body = `
        <path d="M204 14 A11 11 0 1 0 218 29 A8.5 8.5 0 1 1 204 14 Z" fill="#fef08a" opacity="0.65" />
        ${sparkle(164, 18, 4, '#fff', 0.78)}
        ${sparkle(72, 22, 3.2, '#bae6fd', 0.68)}
        <circle cx="38" cy="18" r="1.4" fill="#fff" opacity="0.55" />
        <circle cx="122" cy="48" r="1.3" fill="#fde68a" opacity="0.58" />
        <circle cx="184" cy="44" r="1.2" fill="#fff" opacity="0.48" />
      `;
      break;

    case 'banner_sakura':
      body = `
        <g fill="#fce7f3" opacity="0.72">
          <ellipse cx="176" cy="18" rx="5.5" ry="2.8" transform="rotate(-26 176 18)" />
          <ellipse cx="212" cy="34" rx="5" ry="2.6" transform="rotate(22 212 34)" />
          <ellipse cx="142" cy="48" rx="4.5" ry="2.3" transform="rotate(-14 142 48)" />
          <ellipse cx="58" cy="16" rx="4.2" ry="2.2" transform="rotate(34 58 16)" />
          <ellipse cx="26" cy="46" rx="4" ry="2.1" transform="rotate(-38 26 46)" />
        </g>
        ${sparkle(194, 16, 3.8, '#fff', 0.76)}
      `;
      break;

    case 'banner_galaxy':
      body = `
        <ellipse cx="176" cy="34" rx="34" ry="12" transform="rotate(-18 176 34)" fill="none" stroke="#e879f9" stroke-width="2" opacity="0.32" />
        <circle cx="176" cy="34" r="8" fill="#c084fc" opacity="0.35" />
        ${sparkle(42, 18, 3.8, '#fff', 0.78)}
        ${sparkle(128, 16, 4.4, '#fde047', 0.72)}
        ${sparkle(216, 48, 3.6, '#bae6fd', 0.78)}
        <circle cx="92" cy="46" r="1.5" fill="#fff" opacity="0.65" />
        <circle cx="198" cy="14" r="1.4" fill="#fff" opacity="0.62" />
      `;
      break;

    case 'banner_gold':
      body = `
        <path d="M18 0 L68 70 L92 70 L42 0 Z M130 0 L180 70 L198 70 L148 0 Z" fill="#fef08a" opacity="0.14" />
        ${sparkle(194, 18, 5, '#fef9c3', 0.88)}
        ${sparkle(118, 48, 3.8, '#fff', 0.76)}
        ${sparkle(48, 24, 3.4, '#fef08a', 0.72)}
      `;
      break;

    case 'banner_neon':
      body = `
        <path d="M150 70 L206 0 M184 70 L240 0 M116 70 L172 0" stroke="#7dd3fc" stroke-width="1.5" opacity="0.26" />
        <circle cx="204" cy="24" r="16" fill="#38bdf8" opacity="0.18" />
        ${sparkle(196, 20, 4.2, '#e0f2fe', 0.82)}
        ${sparkle(82, 18, 3.2, '#f0abfc', 0.7)}
      `;
      break;

    case 'banner_sunset':
      body = `
        <circle cx="194" cy="36" r="16" fill="#fde68a" opacity="0.34" />
        <circle cx="194" cy="36" r="10" fill="#fff7ed" opacity="0.28" />
        <path d="M126 50 Q144 42 162 50 T216 48 L240 52 L240 70 L120 70 Z" fill="#431407" opacity="0.22" />
      `;
      break;

    case 'banner_mint':
      body = `
        <circle cx="188" cy="22" r="11" fill="#a7f3d0" opacity="0.18" />
        <circle cx="216" cy="48" r="7" fill="#67e8f9" opacity="0.22" />
        <circle cx="136" cy="52" r="5" fill="#fff" opacity="0.16" />
        ${sparkle(164, 18, 3.6, '#ecfdf5', 0.72)}
      `;
      break;

    default:
      return '';
  }

  return `<svg class="m3d-banner-decor" viewBox="0 0 240 70" preserveAspectRatio="xMidYMid slice" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}
