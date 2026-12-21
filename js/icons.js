// icons.js - classification badges, UI icons, logo and coach avatar (all original SVG).

export const CLASS_COLORS = {
  brilliant: '#26c2a3', great: '#5c8bb0', best: '#81b64c', excellent: '#96bc4b',
  good: '#95b776', book: '#a88865', inaccuracy: '#f7c631', mistake: '#ffa459',
  miss: '#ff7769', blunder: '#fa412d', forced: '#97af8b',
};

export const CLASS_LABELS = {
  brilliant: 'Brilliant', great: 'Great', best: 'Best', excellent: 'Excellent',
  good: 'Good', book: 'Book', inaccuracy: 'Inaccuracy', mistake: 'Mistake',
  miss: 'Miss', blunder: 'Blunder', forced: 'Forced',
};

export const CLASS_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book',
  'inaccuracy', 'mistake', 'miss', 'blunder'];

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

/** Rookery Review logo: a rook tower with a perched rook (the bird). */
export function logoSvg(size = 32) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">`
    + `<rect width="32" height="32" rx="8" fill="#81b64c"/>`
    + `<path d="M8 27h16v-2.5l-2-1.5-.8-8.5 1.8-1.5V9h-3v2h-2.5V9h-3v2H12V9H9v4l1.8 1.5L10 23l-2 1.5z" fill="#fff"/>`
    + `<path d="M19.6 8.2c.4-1.9 1.8-3.2 3.6-3.2c1.2 0 2.1.6 2.6 1.4l2.2.7-2.1.8c-.2 1.7-1.5 3-3.4 3.2l-1.4 1.4-.3-1.6z" fill="#262421"/>`
    + `<circle cx="23.6" cy="6.9" r=".65" fill="#fff"/>`
    + `</svg>`;
}

/** Coach avatar: Rookie, a friendly rook (the bird) in a green circle. */
let coachN = 0;
export function coachSvg(size = 56) {
  const id = `coachClip${++coachN}`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">`
    + `<defs><clipPath id="${id}"><circle cx="32" cy="32" r="32"/></clipPath></defs>`
    + `<g clip-path="url(#${id})">`
    + `<rect width="64" height="64" fill="#4e7837"/>`
    + `<circle cx="32" cy="32" r="30" fill="#81b64c"/>`
    + `<g class="rk-bird">`
    + `<path d="M10 70C10 48 18 36 30 33c13-3 25 6 25 22v15z" fill="#2b2a28"/>`
    + `<path d="M22 70c2-11 7-18 15-20c5-1 10 1 12 5" fill="none" stroke="#3d3b38" stroke-width="3" stroke-linecap="round"/>`
    + `<circle cx="33" cy="30" r="14" fill="#2b2a28"/>`
    + `<path d="M44 27l15 5.5-15 3.5z" fill="#e3b440"/>`
    + `<path d="M44 32.5l15 0-15 3.5z" fill="#c4952c"/>`
    + `<g class="rk-eye"><circle cx="38" cy="26" r="4.4" fill="#fff"/><circle cx="39.3" cy="26.2" r="2.2" fill="#141312"/>`
    + `<circle cx="39.9" cy="25.4" r=".7" fill="#fff"/></g>`
    + `<path class="rk-brow" d="M22 19c3-4 8-6 13-5" fill="none" stroke="#3d3b38" stroke-width="2.5" stroke-linecap="round"/>`
    + `</g></g></svg>`;
}

export function svgUrl(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
