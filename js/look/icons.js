// icons.js - classification badges, UI icons, logo and coach avatar (all original SVG).

export const CLASS_COLORS = {
  brilliant: '#26c2a3', great: '#5c8bb0', best: '#81b64c', excellent: '#96bc4b',
  good: '#95b776', book: '#a88865', inaccuracy: '#f7c631', mistake: '#ffa459',
  miss: '#ff7769', blunder: '#fa412d', forced: '#97af8b',
};

/** A class colour made readable as text: on the dark panels, or on Rookie's white bubble. */
export const classText = (cls) => `color-mix(in srgb, ${CLASS_COLORS[cls]} 75%, #fff)`;
export const classTextOnWhite = (cls) => `color-mix(in srgb, ${CLASS_COLORS[cls]} 48%, #000)`;

export const CLASS_LABELS = {
  brilliant: 'Brilliant', great: 'Great', best: 'Best', excellent: 'Excellent',
  good: 'Good', book: 'Book', inaccuracy: 'Inaccuracy', mistake: 'Mistake',
  miss: 'Miss', blunder: 'Blunder', forced: 'Forced',
};

function star(cx, cy, ro, ri) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? ri : ro;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="#fff" stroke="#fff" stroke-width=".6" stroke-linejoin="round"/>`;
}

function text(t, size = 11, dx = 0) {
  return `<text x="${10 + dx}" y="${10 + size * 0.36}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="${size}" letter-spacing="-0.6" fill="#fff">${t}</text>`;
}

const GLYPHS = {
  brilliant: () => text('!!', 11, 0.3),
  great: () => text('!', 12),
  best: () => star(10, 10.4, 6.2, 2.7),
  excellent: () => '<path d="M5.4 9.2h2.4v6.3H5.4z M8.7 15.5h5.1c.8 0 1.4-.5 1.6-1.3l.9-3.6c.2-.9-.4-1.7-1.3-1.7h-3.1l.5-2.4c.2-1-.5-1.9-1.4-1.9l-2.3 4.2z" fill="#fff"/>',
  good: () => '<path d="M5.6 10.4l3 3 5.8-6.4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  book: () => '<path d="M4.3 6.4c2-.6 4-.4 5.3.8v8.1c-1.4-1-3.3-1.2-5.3-.7z M15.7 6.4c-2-.6-4-.4-5.3.8v8.1c1.4-1 3.3-1.2 5.3-.7z" fill="#fff"/>',
  inaccuracy: () => text('?!', 10.5, 0.2),
  mistake: () => text('?', 12.5),
  miss: () => '<path d="M6.6 6.6l6.8 6.8M13.4 6.6l-6.8 6.8" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>',
  blunder: () => text('??', 10.5, 0.2),
  forced: () => '<path d="M5 10h8.4M10.2 6.6l3.6 3.4-3.6 3.4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
};

/** Round classification badge as an SVG string. */
export function icon(cls, size = 20) {
  const color = CLASS_COLORS[cls];
  if (!color) return '';
  return `<svg class="cls-icon" width="${size}" height="${size}" viewBox="0 0 20 20" aria-label="${CLASS_LABELS[cls]}" role="img">`
    + `<circle cx="10" cy="10.9" r="9" fill="rgba(0,0,0,.3)"/>`
    + `<circle cx="10" cy="10" r="9" fill="${color}"/>${GLYPHS[cls]()}</svg>`;
}

const UI = {
  first: '<path d="M7 6v12M18 6l-7 6 7 6" />',
  prev: '<path d="M15 5l-7 7 7 7" />',
  next: '<path d="M9 5l7 7-7 7" />',
  last: '<path d="M17 6v12M6 6l7 6-7 6" />',
  flip: '<path d="M7 4v14M7 18l-3-3M7 18l3-3M17 20V6M17 6l-3 3M17 6l3 3" />',
  arrow: '<path d="M5 19L18 6M10 6h8v8" />',
  lines: '<path d="M4 7h16M4 12h11M4 17h7" />',
  close: '<path d="M6 6l12 12M18 6L6 18" />',
  back: '<path d="M10 6l-6 6 6 6M4 12h11a5 5 0 0 1 0 10h-2" />',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.4-6.5 8-6.5s7 2 8 6.5"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
};

export function uiIcon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI[name] || ''}</svg>`;
}

// ---- Rookie, the rook (the bird). One drawing in a 210 x 215 box, facing right, feet at y 198.
// The coach avatar also carries each reaction's eyes, brows, beak and crown, hidden until
// reactions.js puts a react-<class> class on .coach-id (app.css shows the right ones).

const PLUM = '#26242e', FACE = '#cfcbd6', BEAK = '#9a96a3', JAW = '#7a7684';
const BROW = (d) => `<path d="${d}" stroke="#4a4560" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;

function star4(cx, cy, r, fill) {
  const k = r * 0.32;
  return `<path d="M${cx} ${cy - r}L${cx + k} ${cy - k}L${cx + r} ${cy}L${cx + k} ${cy + k}L${cx} ${cy + r}`
    + `L${cx - k} ${cy + k}L${cx - r} ${cy}L${cx - k} ${cy - k}Z" fill="${fill}"/>`;
}

// variants: [part, show-in (react classes, or '' for the default), markup]
const DEFAULT_HIDE = { eye: 'brilliant great mistake blunder', brow: 'brilliant great mistake blunder',
  beak: 'brilliant mistake blunder', tuft: 'blunder' };
const VARIANTS = [
  ['tuft', '', `<path d="M98 40C95 24 108 15 116 28C118 13 134 11 135 29C141 21 152 27 147 41Z" fill="${PLUM}"/>`],
  ['tuft', 'blunder', `<path d="M96 42L90 12L107 30L113 4L124 29L138 7L139 33L154 22L147 44Z" fill="${PLUM}"/>`],
  ['beak', '', `<path d="M156 64L196 80L158 84Z" fill="${BEAK}"/><path d="M158 84L190 82L156 92Z" fill="${JAW}"/>`
    + `<path d="M162 70L188 79" stroke="#b4b0bc" stroke-width="2" stroke-linecap="round"/>`],
  ['beak', 'brilliant', `<path d="M158 82L192 76L186 95L157 88Z" fill="#7a2a3c"/>`
    + `<path d="M156 62L196 72L158 82Z" fill="${BEAK}"/><path d="M158 87L188 95L155 97Z" fill="${JAW}"/>`],
  ['beak', 'mistake', `<path d="M158 83L188 85L157 90Z" fill="#7a2a3c"/>`
    + `<path d="M156 64L196 80L158 84Z" fill="${BEAK}"/><path d="M158 88L188 88L156 95Z" fill="${JAW}"/>`],
  ['beak', 'blunder', `<path d="M158 76L194 62L182 108L158 90Z" fill="#6b1f2a"/>`
    + `<path d="M156 58L194 60L158 78Z" fill="${BEAK}"/><path d="M158 88L182 110L151 98Z" fill="${JAW}"/>`],
  ['eye', '', '<circle cx="128" cy="64" r="14" fill="#fff"/><circle cx="131" cy="65" r="7.5" fill="#141312"/>'
    + '<circle cx="134.2" cy="61" r="2.6" fill="#fff"/>'],
  ['eye', 'brilliant', '<circle cx="128" cy="64" r="14" fill="#fff"/>' + star4(128, 64, 11, '#26c2a3')
    + '<circle cx="133" cy="59" r="2.2" fill="#fff"/>'],
  ['eye', 'great', '<path d="M116 67C120 56 136 56 140 67" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>'],
  ['eye', 'mistake', '<circle cx="128" cy="64" r="14" fill="#fff"/><circle cx="124" cy="69" r="7" fill="#141312"/>'
    + `<circle cx="126.5" cy="66" r="2.2" fill="#fff"/><path d="M112 60C116 49 140 49 144 60Z" fill="${PLUM}"/>`],
  ['eye', 'blunder', '<circle cx="128" cy="62" r="17" fill="#fff"/><circle cx="130" cy="63" r="3.4" fill="#141312"/>'],
  ['brow', '', BROW('M112 46C120 41 132 41 140 47')],
  ['brow', 'brilliant', BROW('M112 41C120 35 132 35 140 41')],
  ['brow', 'great', BROW('M112 45C121 41 132 42 140 48')],
  ['brow', 'mistake', BROW('M112 52C122 50 132 44 139 37')],
  ['brow', 'blunder', BROW('M108 34C117 26 131 26 142 33')],
];

function part(name, withReactions) {
  return VARIANTS.filter(([p, on]) => p === name && (withReactions || !on)).map(([, on, svg]) => {
    if (!withReactions) return svg;
    const cls = on ? `rk-alt rk-show-${on}` : (DEFAULT_HIDE[name] || '').split(' ').filter(Boolean).map((c) => `rk-hide-${c}`).join(' ');
    return `<g class="${cls}">${svg}</g>`;
  }).join('');
}

/** Rookie's drawing (inside a 0 0 210 215 box). id: unique suffix for the gradient. */
function rookieBird(id, withReactions = false) {
  const extras = withReactions
    ? '<g class="rk-alt rk-show-mistake rk-drop"><path d="M96 24C96 24 87 36 87 41A9 9 0 0 0 105 41C105 36 96 24 96 24Z" fill="#7cc4f0"/></g>'
      + '<g class="rk-alt rk-show-blunder">'
      + [[40, 96, -34, -40, 0], [150, 130, 38, -30, 120], [60, 70, -20, -56, 240]].map(([x, y, dx, dy, d]) =>
        `<path class="rk-feather" style="--dx:${dx}px;--dy:${dy}px;animation-delay:${d}ms" d="M${x} ${y}c6-8 16-10 22-8c-4 6-12 12-22 8z" fill="#3a3646"/>`).join('')
      + '</g>'
    : '';
  return `<defs><linearGradient id="rkSheen${id}" x1="0" y1="0" x2="1" y2="1">`
    + `<stop offset="0" stop-color="#3b3166"/><stop offset="1" stop-color="#22202c"/></linearGradient></defs>`
    + `<g class="rk-bird">`
    + `<path d="M60 146L14 170L26 157L8 158L24 147L6 140L58 128Z" fill="#1c1b22"/>`
    + `<path d="M50 128C48 94 74 74 106 76C140 78 154 104 150 132C146 162 122 180 94 178C66 176 52 158 50 128Z" fill="${PLUM}"/>`
    + `<path d="M112 92C134 98 146 120 141 141C137 158 125 168 113 170C127 150 129 118 112 92Z" fill="#35323f"/>`
    + `<g stroke="#8b8794" stroke-width="5" stroke-linecap="round" fill="none"><path d="M92 180V197M108 180V197"/>`
    + `<path d="M80 198H100M98 198H120M92 197L86 190M108 197L114 190"/></g>`
    + `<path d="M76 160L80 184L86 177L90 188L96 179L101 189L106 178L112 186L120 160Z" fill="${PLUM}"/>`
    + `<g class="rk-wing"><path d="M64 112C80 97 107 98 119 110C127 121 118 139 100 149C86 157 66 161 42 161C51 150 56 133 64 112Z" `
    + `fill="url(#rkSheen${id})" stroke="#5d5390" stroke-width="2.5" stroke-linejoin="round"/>`
    + `<path d="M54 153C71 151 88 146 101 138M61 140C78 138 94 133 109 123M70 126C85 124 99 119 113 113" `
    + `stroke="#544b7a" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>`
    + `<g class="rk-head"><g class="rk-tuft">${part('tuft', withReactions)}</g>`
    + `<circle cx="120" cy="70" r="40" fill="${PLUM}"/>`
    + `<path d="M94 56C100 42 114 35 128 36" stroke="#4a4560" stroke-width="4" fill="none" stroke-linecap="round"/>`
    + `<path d="M138 57C150 51 165 57 167 72C169 86 159 96 146 94C135 92 131 66 138 57Z" fill="${FACE}"/>`
    + part('beak', withReactions)
    + `<ellipse cx="146" cy="88" rx="6" ry="3.4" fill="#e88aa0" opacity=".6"/>`
    + `<g class="rk-eye">${part('eye', withReactions)}</g>${part('brow', withReactions)}</g>`
    + extras + `</g>`;
}

function rookPiece() {
  const o = 'stroke="#262421" stroke-width="5" stroke-linejoin="round"';
  return '<ellipse cx="200" cy="352" rx="104" ry="9" fill="#000" opacity=".2"/>'
    + `<path d="M114 351c0-14 8-22 20-22h132c12 0 20 8 20 22z" fill="#f4efe2" ${o}/>`
    + '<path d="M232 333h34c8 0 13 6 14 14h-48z" fill="#ddd3bd"/>'
    + `<rect x="128" y="315" width="144" height="14" rx="5" fill="#f4efe2" ${o}/>`
    + `<path d="M150 255h100l8 60h-116z" fill="#f4efe2" ${o}/>`
    + '<path d="M222 258h26l7 54h-33z" fill="#ddd3bd"/>'
    + '<path d="M154 275h92M152 295h96M200 257v18M177 275v20M223 275v20M188 295v18M212 295v18" stroke="#cbc0a8" stroke-width="2.5"/>'
    + `<path d="M150 255h100l8 60h-116z" fill="none" ${o}/>`
    + `<rect x="136" y="243" width="128" height="12" rx="4" fill="#f4efe2" ${o}/>`
    + `<path d="M130 205h30v14h20v-14h40v14h20v-14h30v38h-140z" fill="#f4efe2" ${o}/>`
    + '<path d="M244 209h22v30h-22z" fill="#ddd3bd"/>'
    + `<path d="M130 205h30v14h20v-14h40v14h20v-14h30v38h-140z" fill="none" ${o}/>`;
}

let svgN = 0;

/** Rookery Review logo: Rookie perched on a rook, in a green badge. */
export function logoSvg(size = 32) {
  const n = ++svgN;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 400 400" aria-hidden="true">`
    + `<defs><radialGradient id="rkBg${n}" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#93c75c"/>`
    + `<stop offset="1" stop-color="#6f9f40"/></radialGradient><clipPath id="rkBadge${n}"><circle cx="200" cy="200" r="186"/></clipPath></defs>`
    + `<circle cx="200" cy="200" r="198" fill="#3f6a2a"/><circle cx="200" cy="200" r="186" fill="url(#rkBg${n})"/>`
    + `<g clip-path="url(#rkBadge${n})"><g transform="translate(0 15)">${rookPiece()}</g></g>`
    + `<g transform="translate(85 -8) scale(1.15)">${rookieBird(`L${n}`)}</g></svg>`;
}

/** Coach avatar: Rookie, head and shoulders, in a green circle. Carries the reaction faces. */
export function coachSvg(size = 56) {
  const n = ++svgN;
  return `<svg width="${size}" height="${size}" viewBox="36 8 160 160" aria-hidden="true">`
    + `<defs><clipPath id="coachClip${n}"><circle cx="116" cy="88" r="80"/></clipPath></defs>`
    + `<g clip-path="url(#coachClip${n})">`
    + `<rect class="rk-rim" x="36" y="8" width="160" height="160" fill="#4e7837"/>`
    + `<circle class="rk-bg" cx="116" cy="88" r="75" fill="#81b64c"/>`
    + rookieBird(`C${n}`, true)
    + `</g></svg>`;
}

export function svgUrl(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
