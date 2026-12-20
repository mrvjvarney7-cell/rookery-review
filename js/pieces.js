// pieces.js - Rookery Review's own Staunton-style piece set (SVG, 45x45 viewBox).
//
//   pieceSvg('wN')  -> '<svg ...>...</svg>'
//   pieceUrl('bQ')  -> 'data:image/svg+xml,...' (cached)
//
// Every piece is built from a few simple parts drawn in order:
//   f = filled body with outline, d = detail stroke (no fill), e = small detail dot.

// Colour styles for the same shapes (Settings > Pieces). g1/g2 = body gradient.
export const PIECE_STYLES = {
  classic: { name: 'Classic',
    w: { g1: '#ffffff', g2: '#e4d9c2', stroke: '#1e1c1a', detail: '#1e1c1a' },
    b: { g1: '#5a544d', g2: '#211f1c', stroke: '#0c0b0a', detail: '#ece5d5' } },
  ivory: { name: 'Ivory',
    w: { g1: '#fffdf6', g2: '#efe1c4', stroke: '#3b2c1c', detail: '#3b2c1c' },
    b: { g1: '#3d352d', g2: '#110e0b', stroke: '#050403', detail: '#d9c7a2' } },
  wood: { name: 'Wood',
    w: { g1: '#f6deb0', g2: '#d3a160', stroke: '#4a2e14', detail: '#4a2e14' },
    b: { g1: '#91603a', g2: '#45250f', stroke: '#1f1006', detail: '#f1d3a1' } },
  flat: { name: 'Flat',
    w: { g1: '#fafafa', g2: '#fafafa', stroke: '#222222', detail: '#222222' },
    b: { g1: '#2c2c2c', g2: '#2c2c2c', stroke: '#111111', detail: '#f2f2f2' } },
  glacier: { name: 'Glacier',
    w: { g1: '#ffffff', g2: '#cfe2f2', stroke: '#1b2a39', detail: '#1b2a39' },
    b: { g1: '#41607f', g2: '#15263a', stroke: '#08111b', detail: '#dcebf8' } },
};
let COLORS = PIECE_STYLES.classic;
export function setPieceStyle(key) {
  COLORS = PIECE_STYLES[key] || PIECE_STYLES.classic;
  cache.clear();
}

// Shared plinth (y 34.5 .. 39).
const BASE = 'M10 39h25v-1.5c0-1.6-1.3-2.7-3-3H13c-1.7.3-3 1.4-3 3z';

const SHAPES = {
  P: [
    ['f', 'M15 34c2.5-2.5 4.3-6.5 4.5-11.5h6c.2 5 2 9 4.5 11.5z'],
    ['f', 'M12 38.5h21v-1.2c0-1.6-1.2-2.8-2.8-3.3H14.8c-1.6.5-2.8 1.7-2.8 3.3z'],
    ['fc', [22.5, 15.5, 5.5]],
    ['f', 'M16.8 23.6h11.4a1.6 1.6 0 0 0 0-3.2H16.8a1.6 1.6 0 0 0 0 3.2z'],
  ],
  R: [
    ['f', 'M14.5 31.5l1-15h14l1 15z'],
    ['f', 'M12 34.8h21l-1.5-3.3h-18z'],
    ['f', 'M9.5 39h26v-2.2c0-1.1-.9-2-2-2h-22c-1.1 0-2 .9-2 2z'],
    ['f', 'M13.5 16.5h18l1.5-3H12z'],
    ['f', 'M11.5 13.5V8h4v2.5H20V8h5v2.5h4.5V8h4v5.5z'],
    ['d', 'M16 20.5h13M16.4 27.5h12.2'],
  ],
  B: [
    ['fc', [22.5, 6, 2.3]],
    ['f', 'M15.5 34.5c1-2.5 2.5-4.5 3-7c-3-1.6-4.8-4.6-4.8-8.3c0-4.6 4-8.6 8.8-11.2c4.8 2.6 8.8 6.6 8.8 11.2c0 3.7-1.8 6.7-4.8 8.3c.5 2.5 2 4.5 3 7z'],
    ['f', 'M10.5 39h24v-1.5c0-1.6-1.3-2.9-3-3.2H13.5c-1.7.3-3 1.6-3 3.2z'],
    ['f', 'M17 29.2h11a1.5 1.5 0 0 0 0-3H17a1.5 1.5 0 0 0 0 3z'],
    ['d', 'M26.2 12.2l-5.2 7.6'],
  ],
  N: [
    ['f', 'M25 10.5l.6-4.7 2.6 5.4z'],
    ['f', 'M14 34.5C14.5 30 16.5 26.5 19.5 24C17.5 25.2 15.5 27.6 12.5 27.8C10.5 28 8.3 26.8 8.3 24.8C8.3 23.5 8.8 22.5 9.6 21.4C12 17.5 15 13 19 10.6L20.5 5.5L23.8 9.6C30.5 11 34 18 33.5 26C33.3 29.5 32.5 32 32 34.5z'],
    ['f', BASE],
    ['d', 'M30.4 31.5C31.4 24 30 16 24.6 12.3'],
    ['d', 'M8.7 25.7c1.2-.3 2.3-.1 3.3.4'],
    ['e', [18.3, 15.4, 1.35]],
    ['e', [11, 23.4, .7]],
  ],
  Q: [
    ['f', 'M12.5 34.5c1.5-3 2-5.5 2-8L9.5 13L17 22l-1.5-11.5l5 10.5l2-12l2 12l5-10.5L28 22l7.5-9l-5 13.5c0 2.5.5 5 2 8z'],
    ['fc', [9.5, 11.8, 2.1]], ['fc', [15.5, 9.3, 2.1]], ['fc', [22.5, 7.6, 2.1]],
    ['fc', [29.5, 9.3, 2.1]], ['fc', [35.5, 11.8, 2.1]],
    ['f', BASE],
    ['d', 'M14.6 27c5.2-1.6 10.6-1.6 15.8 0M13.6 31.3c6-1.7 11.8-1.7 17.8 0'],
  ],
  K: [
    ['f', 'M21.2 2.5h2.6v2.6h2.6v2.6h-2.6v8h-2.6v-8h-2.6V5.1h2.6z'],
    ['f', 'M12.5 34.5c1.5-3 2-5.5 2-8c-3.5-2-6-5-6-8.5c0-3.8 3-6.5 6.8-6.5c3.3 0 6 1.6 7.2 4.5c1.2-2.9 3.9-4.5 7.2-4.5c3.8 0 6.8 2.7 6.8 6.5c0 3.5-2.5 6.5-6 8.5c0 2.5.5 5 2 8z'],
    ['f', BASE],
    ['d', 'M22.5 16.6v9.4M14.6 27c5.2-1.6 10.6-1.6 15.8 0M13.6 31.3c6-1.7 11.8-1.7 17.8 0'],
  ],
};

function part([kind, data], c) {
  if (kind === 'f') return `<path d="${data}" fill="url(#g)" stroke="${c.stroke}" stroke-width="1.5"/>`;
  if (kind === 'fc') return `<circle cx="${data[0]}" cy="${data[1]}" r="${data[2]}" fill="url(#g)" stroke="${c.stroke}" stroke-width="1.5"/>`;
  if (kind === 'd') return `<path d="${data}" fill="none" stroke="${c.detail}" stroke-width="1.25"/>`;
  if (kind === 'e') return `<circle cx="${data[0]}" cy="${data[1]}" r="${data[2]}" fill="${c.detail}"/>`;
  return '';
}

export function pieceSvg(code, styleKey) {
  const color = code[0] === 'b' ? 'b' : 'w';
  const shape = SHAPES[code[1]?.toUpperCase()];
  if (!shape) return '';
  const c = (styleKey ? PIECE_STYLES[styleKey] || COLORS : COLORS)[color];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">`
    + `<defs><linearGradient id="g" x1="0.15" y1="0" x2="0.85" y2="1">`
    + `<stop offset="0" stop-color="${c.g1}"/><stop offset="1" stop-color="${c.g2}"/></linearGradient></defs>`
    + `<g stroke-linejoin="round" stroke-linecap="round">${shape.map((p) => part(p, c)).join('')}</g></svg>`;
}

const cache = new Map();
export function pieceUrl(code) {
  let url = cache.get(code);
  if (!url) {
    url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pieceSvg(code));
    cache.set(code, url);
  }
  return url;
}

export const PIECE_CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
