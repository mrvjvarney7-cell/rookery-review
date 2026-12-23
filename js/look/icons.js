// icons.js - classification badges, UI icons, logo and coach avatar (all original SVG).

export const CLASS_COLORS = {
  brilliant: '#c08cff', great: '#5cc4f2', best: '#4fc98a', excellent: '#8fd3a8',
  good: '#b7cdb4', sly: '#b6e24a', book: '#cbb596', inaccuracy: '#f0d95c', mistake: '#f79a5b',
  miss: '#f28bb4', blunder: '#ff6470', forced: '#aaa5b8',
};

/** A class colour made readable as text: on the dark panels, or on Rookie's white bubble. */
export const classText = (cls) => `color-mix(in srgb, ${CLASS_COLORS[cls]} 75%, #fff)`;
export const classTextOnWhite = (cls) => `color-mix(in srgb, ${CLASS_COLORS[cls]} 48%, #000)`;

/** The site's own names for the classes (the keys are internal). */
export const CLASS_LABELS = {
  brilliant: 'Stunner', great: 'Sharp', best: 'Top move', excellent: 'Strong',
  good: 'Solid', sly: 'Sly', book: 'Theory', inaccuracy: 'Inaccuracy', mistake: 'Mistake',
  miss: 'Missed chance', blunder: 'Blunder', forced: 'Only move',
};

const INK = '#1c1626';
const line = (d, w = 2.2) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const solid = (d) => `<path d="${d}" fill="${INK}" fill-rule="evenodd"/>`;

// Up is good, down is bad, and two chevrons mean more than one.
const GLYPHS = {
  brilliant: () => solid('M6.9 7.6h6.2l2.5 3.1L10 17l-5.6-6.3z') + '<path d="M4.8 10.7h10.4M8 10.7l2 5.4 2-5.4" fill="none" stroke="#c08cff" stroke-width=".9"/>',
  great: () => solid('M11.6 6.6L5.6 12.6h3.6l-1 4.8 6.2-6.4h-3.7z'),
  best: () => solid('M4.6 8.6l3 2.5L10 7.2l2.4 3.9 3-2.5-1.1 7.2H5.7z'),
  excellent: () => line('M6 11.2L10 7.6l4 3.6M6 15.8l4-3.6 4 3.6'),
  good: () => line('M5.8 13.8L10 9.8l4.2 4', 2.5),
  sly: () => line('M12.6 7v6.4a3.1 3.1 0 0 1-6.2 0V11l2 1.7', 2),
  book: () => solid('M6.6 7h6.8v9.8L10 14l-3.4 2.8z'),
  inaccuracy: () => line('M5 13c1.6-3 3.4-3 5-1.2s3.4 1.8 5-1.2', 2.3),
  mistake: () => line('M5.8 10L10 14l4.2-4', 2.5),
  miss: () => `<circle cx="8.7" cy="12.9" r="3.3" fill="none" stroke="${INK}" stroke-width="1.9"/><circle cx="14" cy="8.4" r="1.7" fill="${INK}"/>`,
  blunder: () => line('M6 8l4 3.6L14 8M6 12.6l4 3.6 4-3.6'),
  forced: () => solid('M5.8 11h8.4v5.6H5.8z') + line('M7.6 11V9.6a2.4 2.4 0 0 1 4.8 0V11', 1.6),
};

// The badge is the top of a rook: three battlements over a rounded wall.
const TOWER = 'M1.8 3.4a1 1 0 0 1 1-1h2.4a.8.8 0 0 1 .8.8v1.4h2V3.2a.8.8 0 0 1 .8-.8h2.4a.8.8 0 0 1 .8.8v1.4h2V3.2a.8.8 0 0 1 .8-.8h2.4a1 1 0 0 1 1 1V14.4A4.6 4.6 0 0 1 13.6 19H6.4a4.6 4.6 0 0 1-4.6-4.6z';

/** Move badge as an SVG string. */
export function icon(cls, size = 20) {
  const color = CLASS_COLORS[cls];
  if (!color) return '';
  return `<svg class="cls-icon" width="${size}" height="${size}" viewBox="0 0 20 20" aria-label="${CLASS_LABELS[cls]}" role="img">`
    + `<path d="${TOWER}" fill="${color}" stroke="rgba(0,0,0,.35)" stroke-width=".7"/>${GLYPHS[cls]()}</svg>`;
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
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor" />',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4" />',
  speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15 9.2a4 4 0 0 1 0 5.6M17.6 6.8a7.5 7.5 0 0 1 0 10.4" />',
  tv: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8 2.5l4 4.5 4-4.5M10.5 11v5l4-2.5z"/>',
  pencil: '<path d="M4 20l1.2-4.6L16.4 4.2a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z" />',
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
  ['beak', '', `<path d="M156 64L196 80L158 84Z" fill="${BEAK}"/><path class="rk-jaw" d="M158 84L190 82L156 92Z" fill="${JAW}"/>`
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

/** Rookery Review logo: Rookie perched on a rook, in a gold badge. */
export function logoSvg(size = 32) {
  const n = ++svgN;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 400 400" aria-hidden="true">`
    + `<defs><radialGradient id="rkBg${n}" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#f4c765"/>`
    + `<stop offset="1" stop-color="#cf8f2a"/></radialGradient><clipPath id="rkBadge${n}"><circle cx="200" cy="200" r="186"/></clipPath></defs>`
    + `<circle cx="200" cy="200" r="198" fill="#7a5216"/><circle cx="200" cy="200" r="186" fill="url(#rkBg${n})"/>`
    + `<g clip-path="url(#rkBadge${n})"><g transform="translate(0 15)">${rookPiece()}</g></g>`
    + `<g transform="translate(85 -8) scale(1.15)">${rookieBird(`L${n}`)}</g></svg>`;
}

/** Coach avatar: Rookie, head and shoulders, in a gold circle. Carries the reaction faces. */
export function coachSvg(size = 56) {
  const n = ++svgN;
  return `<svg width="${size}" height="${size}" viewBox="36 8 160 160" aria-hidden="true">`
    + `<defs><clipPath id="coachClip${n}"><circle cx="116" cy="88" r="80"/></clipPath></defs>`
    + `<g clip-path="url(#coachClip${n})">`
    + `<rect class="rk-rim" x="36" y="8" width="160" height="160" fill="#a8741e"/>`
    + `<circle class="rk-bg" cx="116" cy="88" r="75" fill="#e9b04a"/>`
    + rookieBird(`C${n}`, true)
    + `</g></svg>`;
}

/** RookieTV's studio, 16:9: Rookie behind a desk with a microphone, shelf, sign and lamp. */
export function studioSvg() {
  const book = (x, w, h, c) => `<rect x="${x}" y="${78 - h}" width="${w}" height="${h}" rx="1.5" fill="${c}"/>`;
  return `<svg class="tv-set" viewBox="0 0 400 225" aria-hidden="true">`
    + `<defs><radialGradient id="tvGlow" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#5a3f86"/><stop offset="1" stop-color="#1c1430"/></radialGradient></defs>`
    + `<rect width="400" height="225" fill="url(#tvGlow)"/>`
    // shelf with books, a rook and a cup
    + `<rect x="18" y="78" width="108" height="6" rx="2" fill="#8a5a2b"/>`
    + book(24, 9, 34, '#c08cff') + book(34, 11, 40, '#4fc98a') + book(46, 8, 30, '#f79a5b') + book(55, 10, 37, '#5cc4f2')
    + `<path d="M78 78v-6l4-4v-14h-5V44h5v4h5v-4h5v4h5v-4h5v10h-5v14l4 4v6z" fill="#f4efe2"/>`
    + `<path d="M108 52h14v8a7 7 0 0 1-5 6.7V73h5v5h-14v-5h5v-6.3a7 7 0 0 1-5-6.7z" fill="#e9b04a"/>`
    // neon sign
    + `<g class="tv-sign"><rect x="268" y="24" width="116" height="42" rx="9" fill="#160f26" stroke="#ff7ab8" stroke-width="2.5"/>`
    + `<text x="326" y="52" text-anchor="middle" font-size="22" font-weight="800" fill="#ffd6ea" textLength="98" lengthAdjust="spacingAndGlyphs">RookieTV</text></g>`
    // chess board on the wall
    + `<g transform="translate(306 84)"><rect x="-3" y="-3" width="46" height="46" rx="2" fill="#3a2a52"/>`
    + Array.from({ length: 16 }, (_, i) => `<rect x="${(i % 4) * 10}" y="${(i >> 2) * 10}" width="10" height="10" fill="${(i + (i >> 2)) % 2 ? '#8c7096' : '#efe6d8'}"/>`).join('') + `</g>`
    + `</svg><div class="tv-rookie" id="tvRookie"><svg viewBox="0 0 210 215" aria-hidden="true">${rookieBird('TV', true)}`
    + `</svg></div>`
    + `<svg class="tv-desk" viewBox="0 0 400 225" aria-hidden="true">`
    + `<rect y="184" width="400" height="41" fill="#6b4220"/><rect y="184" width="400" height="5" fill="#a56b35"/>`
    + `<path d="M288 184h34M305 184v-20l-28-26" stroke="#0f0b18" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<rect x="256" y="118" width="20" height="34" rx="10" transform="rotate(-42 266 135)" fill="#3a3646" stroke="#0f0b18" stroke-width="2"/>`
    + `<path d="M58 184v-17h24v17M82 171h6a4 4 0 0 1 0 9h-6" fill="#e3a63b" stroke="#7a5216" stroke-width="2.5"/>`
    + `<path d="M64 160q3-4 0-8M74 160q3-4 0-8" class="tv-steam" stroke="#fff" stroke-width="2" fill="none" opacity=".5" stroke-linecap="round"/>`
    + `</svg><span class="tv-rec" aria-hidden="true"><i></i>REC</span>`;
}

export function svgUrl(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
