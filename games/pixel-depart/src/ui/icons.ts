/** 内联 SVG 图标（原创，64 视图框；粗墨描边 + 平涂 + 高光） */

const INK = '#1B1B24';

const BODIES: Record<string, string> = {
  // 底栏：升级（圆润向上箭头 + 台阶）
  upgrade: `
    <path d="M32 12 L52 32 H42 V42 H22 V32 H12 Z" fill="#FFD23F" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M22 32 H30 V20 L22 28 Z" fill="#FFF3B0" opacity=".85"/>
    <rect x="18" y="46" width="28" height="9" rx="4.5" fill="#FF9838" stroke="${INK}" stroke-width="5"/>
  `,
  // 底栏：消除（清洁刷）
  clear: `
    <rect x="40" y="8" width="12" height="22" rx="5" transform="rotate(28 46 19)" fill="#FF9838" stroke="${INK}" stroke-width="5"/>
    <rect x="18" y="26" width="34" height="16" rx="7" transform="rotate(28 35 34)" fill="#FFF9EF" stroke="${INK}" stroke-width="5"/>
    <path d="M16 40 L12 54 L22 52 L26 42 Z" fill="#35D3D6" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M27 44 L24 57 L34 55 L37 46 Z" fill="#54B9FF" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
  `,
  // 底栏：刷新（双弧箭头）
  refresh: `
    <path d="M14 34 A18 18 0 0 1 46 22" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
    <path d="M14 34 A18 18 0 0 1 46 22" fill="none" stroke="#FF78D2" stroke-width="6" stroke-linecap="round"/>
    <path d="M50 30 L48 14 L34 24 Z" fill="#FF78D2" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M50 30 A18 18 0 0 1 18 42" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
    <path d="M50 30 A18 18 0 0 1 18 42" fill="none" stroke="#35D3D6" stroke-width="6" stroke-linecap="round"/>
    <path d="M14 34 L16 50 L30 40 Z" fill="#35D3D6" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  `,
  // 底栏：商店（小店面 + 条纹棚）
  shop: `
    <rect x="12" y="28" width="40" height="26" rx="5" fill="#FFF9EF" stroke="${INK}" stroke-width="5"/>
    <rect x="27" y="38" width="11" height="16" rx="3" fill="#54B9FF" stroke="${INK}" stroke-width="4"/>
    <path d="M8 26 L14 12 H50 L56 26 Z" fill="#FFF9EF" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M14 12 L20 12 L16 26 L8 26 Z" fill="#FF78D2"/>
    <path d="M28 12 L34 12 L33 26 L25 26 Z" fill="#FF78D2"/>
    <path d="M42 12 L50 12 L48 26 L41 26 Z" fill="#FF78D2"/>
    <path d="M8 26 H56" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
  `,
  gear: `
    <path d="M32 8 L37 8 L39 15 L44 17 L50 13 L54 18 L50 24 L52 29 L58 31 L58 36 L52 38 L50 44 L54 49 L49 54 L43 50 L38 52 L36 58 L30 58 L28 52 L23 50 L17 54 L13 49 L17 43 L15 38 L9 36 L9 31 L15 29 L17 23 L13 18 L18 13 L24 17 L29 15 Z" fill="#FFF9EF" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
    <circle cx="33.5" cy="33" r="8.5" fill="#54B9FF" stroke="${INK}" stroke-width="4.5"/>
  `,
  pause: `
    <rect x="16" y="12" width="11" height="40" rx="5" fill="#FFFDF7" stroke="${INK}" stroke-width="4.5"/>
    <rect x="37" y="12" width="11" height="40" rx="5" fill="#FFFDF7" stroke="${INK}" stroke-width="4.5"/>
  `,
  play: `
    <path d="M20 12 L52 32 L20 52 Z" fill="#FFFDF7" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
  `,
  lock: `
    <path d="M20 30 V22 A12 12 0 0 1 44 22 V30" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
    <rect x="12" y="28" width="40" height="28" rx="8" fill="#FFD23F" stroke="${INK}" stroke-width="5"/>
    <circle cx="32" cy="40" r="4.5" fill="${INK}"/>
    <rect x="30" y="42" width="4" height="8" rx="2" fill="${INK}"/>
  `,
  undo: `
    <path d="M16 30 A18 18 0 1 1 20 46" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>
    <path d="M16 30 A18 18 0 1 1 20 46" fill="none" stroke="#54B9FF" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M8 30 L16 12 L28 24 Z" fill="#54B9FF" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  `,
  coin: `
    <circle cx="32" cy="32" r="23" fill="#FFD23F" stroke="${INK}" stroke-width="5"/>
    <circle cx="32" cy="32" r="15" fill="#FFE27A" stroke="${INK}" stroke-width="3.5"/>
    <path d="M32 20 L36 28 L45 29.5 L38.5 35.5 L40 44 L32 40 L24 44 L25.5 35.5 L19 29.5 L28 28 Z" fill="#FF9838" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
  `,
  star: `
    <path d="M32 8 L40 24 L58 26.5 L45 39 L48.5 56.5 L32 48 L15.5 56.5 L19 39 L6 26.5 L24 24 Z" fill="#FFD23F" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M32 15 L36 26 L24 24 Z" fill="#FFF3B0" opacity=".9"/>
  `,
  'star-empty': `
    <path d="M32 8 L40 24 L58 26.5 L45 39 L48.5 56.5 L32 48 L15.5 56.5 L19 39 L6 26.5 L24 24 Z" fill="#3B3952" fill-opacity=".45" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
  `,
  close: `
    <path d="M18 18 L46 46 M46 18 L18 46" stroke="${INK}" stroke-width="13" stroke-linecap="round"/>
    <path d="M18 18 L46 46 M46 18 L18 46" stroke="#FFFDF7" stroke-width="6" stroke-linecap="round"/>
  `,
  back: `
    <path d="M14 32 L30 16 V26 H52 V38 H30 V48 Z" fill="#54B9FF" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M30 20 V28 H22 Z" fill="#FFFDF7" opacity=".7"/>
  `,
  music: `
    <path d="M24 46 V18 L48 12 V40" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M24 46 V18 L48 12 V40" fill="none" stroke="#FF78D2" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="19" cy="46" rx="9" ry="7" fill="#FF78D2" stroke="${INK}" stroke-width="4.5"/>
    <ellipse cx="43" cy="41" rx="9" ry="7" fill="#FF78D2" stroke="${INK}" stroke-width="4.5"/>
  `,
  sound: `
    <path d="M10 25 H22 L36 14 V50 L22 39 H10 Z" fill="#54B9FF" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M44 24 A12 12 0 0 1 44 40 M50 17 A21 21 0 0 1 50 47" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
  `,
  vibrate: `
    <rect x="22" y="12" width="20" height="40" rx="6" fill="#FF78D2" stroke="${INK}" stroke-width="5"/>
    <path d="M12 24 V40 M52 24 V40" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    <path d="M6 28 V36 M58 28 V36" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".55"/>
  `,
  eye: `
    <path d="M6 32 Q32 10 58 32 Q32 54 6 32 Z" fill="#FFF9EF" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <circle cx="32" cy="32" r="10" fill="#54B9FF" stroke="${INK}" stroke-width="4.5"/>
    <circle cx="28" cy="28" r="3.5" fill="#FFFDF7"/>
    <path d="M12 20 L16 16 M24 12 L26 8 M40 12 L42 8 M52 20 L56 16" stroke="#FF4B4B" stroke-width="5" stroke-linecap="round"/>
  `,
  bolt: `
    <path d="M36 6 L14 36 H28 L24 58 L50 26 H35 Z" fill="#FFD23F" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M34 12 L22 30 H30 Z" fill="#FFF3B0" opacity=".85"/>
  `,
  replay: `
    <path d="M32 12 A20 20 0 1 1 14 24" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>
    <path d="M32 12 A20 20 0 1 1 14 24" fill="none" stroke="#6EDB58" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M8 26 L14 8 L28 20 Z" fill="#6EDB58" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  `,
  reset: `
    <path d="M18 20 H46 M22 20 L24 52 H40 L42 20" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M18 20 H46 M22 20 L24 52 H40 L42 20" fill="none" stroke="#FF4B4B" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M26 12 H38" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
    <path d="M26 12 H38" stroke="#FF4B4B" stroke-width="4.5" stroke-linecap="round"/>
  `,
  info: `
    <circle cx="32" cy="32" r="24" fill="#54B9FF" stroke="${INK}" stroke-width="5"/>
    <circle cx="32" cy="20" r="4" fill="#FFFDF7"/>
    <rect x="28" y="28" width="8" height="20" rx="4" fill="#FFFDF7"/>
  `,
  picture: `
    <rect x="8" y="12" width="48" height="40" rx="8" fill="#FFF9EF" stroke="${INK}" stroke-width="5"/>
    <rect x="15" y="19" width="15" height="13" rx="3" fill="#FF78D2"/>
    <rect x="30" y="19" width="19" height="13" rx="3" fill="#35D3D6"/>
    <rect x="15" y="32" width="24" height="13" rx="3" fill="#FFD23F"/>
    <rect x="39" y="32" width="10" height="13" rx="3" fill="#6EDB58"/>
  `,
  car: `
    <rect x="8" y="24" width="48" height="24" rx="10" fill="#54B9FF" stroke="${INK}" stroke-width="5"/>
    <rect x="18" y="16" width="28" height="18" rx="8" fill="#FFF9EF" stroke="${INK}" stroke-width="5"/>
    <rect x="4" y="34" width="10" height="14" rx="4" fill="${INK}"/>
    <rect x="50" y="34" width="10" height="14" rx="4" fill="${INK}"/>
  `,
  check: `
    <path d="M12 34 L26 47 L52 18" fill="none" stroke="${INK}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12 34 L26 47 L52 18" fill="none" stroke="#6EDB58" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  warning: `
    <path d="M32 8 L60 54 H4 Z" fill="#FFD23F" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <rect x="28.5" y="24" width="7" height="16" rx="3.5" fill="${INK}"/>
    <circle cx="32" cy="45" r="3.5" fill="${INK}"/>
  `,
  home: `
    <path d="M8 32 L32 10 L56 32 V54 H38 V40 H26 V54 H8 Z" fill="#FFF9EF" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M26 44 H38 V54 H26 Z" fill="#54B9FF" stroke="${INK}" stroke-width="4"/>
  `,
  eyeClosed: `
    <path d="M8 30 Q32 46 56 30" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
  `,
  trophy: `
    <path d="M18 10 H46 V26 A14 14 0 0 1 18 26 Z" fill="#FFD23F" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M18 14 H10 V20 A10 10 0 0 0 18 28 M46 14 H54 V20 A10 10 0 0 1 46 28" fill="none" stroke="${INK}" stroke-width="5"/>
    <rect x="28" y="38" width="8" height="10" fill="#FFD23F" stroke="${INK}" stroke-width="4"/>
    <rect x="18" y="48" width="28" height="8" rx="4" fill="#FF9838" stroke="${INK}" stroke-width="4.5"/>
  `,
};

export function icon(name: keyof typeof BODIES | string, className = ''): string {
  const body = BODIES[name] ?? BODIES.info;
  return `<svg class="pd-ico ${className}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${body}</svg>`;
}

export function starRow(stars: number, size = 3): string {
  let out = '';
  for (let i = 0; i < size; i += 1) {
    out += icon(i < stars ? 'star' : 'star-empty', `pd-star${i < stars ? ' is-on' : ''}`);
  }
  return out;
}
