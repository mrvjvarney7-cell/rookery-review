// backdrops.js - the designs behind the page, chosen in the Themes menu. Each is a CSS
// `background` of small drawings made here, in black and white at low strength, so it takes the
// colour of the chosen app theme and never competes with the text over it.
//
//   BACKDROPS = {key: {name, css}}

/** An SVG as a CSS image. */
const image = (w, h, body, fit = '') => `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${fit ? ` preserveAspectRatio="${fit}"` : ` width="${w}" height="${h}"`}>${body}</svg>`)}")`;
const tile = (w, h, body) => `${image(w, h, body)} 0 0 / ${w}px ${h}px repeat`;
/** A landscape along the bottom, `share` percent of the page high, cropped at the sides. */
const scene = (w, h, share, body) => `${image(w, h, body, 'xMidYMax slice')} 50% 100% / 100% ${share}% no-repeat`;

/** Numbers that look random and are the same on every visit. */
function dice(seed) {
  let x = seed;
  return (max) => { x = (x * 48271) % 2147483647; return (x / 2147483647) * max; };
}

const put = (x, y, turn, scale, d) => `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})" d="${d}"/>`;

// silhouettes around 0,0, about 40 high
const SHAPES = {
  pawn: 'M-12 20v-5l5-3q2-9 2-13h-4v-4h4a8 8 0 1 1 10 0h4v4h-4q0 4 2 13l5 3v5z',
  rook: 'M-14 20v-6l4-3v-15h-5v-15h6v5h5v-5h8v5h5v-5h6v15h-5v15l4 3v6z',
  bishop: 'M-13 20v-5l7-3q1-5 1-8h-4v-4h2q-6-10 5-18a3.5 3.5 0 1 1 4 0q11 8 5 18h2v4h-4q0 3 1 8l7 3v5z',
  queen: 'M-14 20v-5l4-3-6-23 8 9 2-14 6 12 6-12 2 14 8-9-6 23 4 3v5z',
  knight: 'M-13 20v-5q3-10 11-16-7 1-11 6l-5-4q4-14 14-19l1-5 5 4q13 4 12 24-1 7-2 10l2 5z',
  feather: 'M-3 30q1-8 2-14-11-9-7-26Q-5-24 8-32q5 17-1 30l-4 3 3 1q-1 7-5 12-1 8-2 16z',
};

function pieces() {
  const spots = [['pawn', 40, 44, -14], ['knight', 128, 34, 10], ['rook', 212, 58, -8], ['queen', 78, 126, 12], ['bishop', 168, 138, -16], ['pawn', 30, 206, 18], ['rook', 118, 218, 8], ['knight', 214, 208, -12]];
  return tile(250, 250, `<g fill="#fff" fill-opacity=".08">${spots.map(([k, x, y, turn]) => put(x, y, turn, 0.95, SHAPES[k])).join('')}</g>`);
}

function feathers() {
  const spots = [[52, 58, 28, 1], [196, 44, -52, 0.75], [262, 150, 64, 0.95], [118, 158, -20, 0.8], [40, 246, 100, 0.85], [196, 254, 14, 1.05]];
  return tile(300, 300, `<g fill="#fff" fill-opacity=".085">${spots.map(([x, y, turn, s]) => put(x, y, turn, s, SHAPES.feather)).join('')}</g>`);
}

function stars(size, n, seed) {
  const d = dice(seed);
  return tile(size, size, `<g fill="#fff">${Array.from({ length: n }, () =>
    `<circle cx="${d(size).toFixed(1)}" cy="${d(size).toFixed(1)}" r="${(0.5 + d(0.9)).toFixed(2)}" fill-opacity="${(0.15 + d(0.4)).toFixed(2)}"/>`).join('')}</g>`);
}

/** A row of fir trees on a strip of ground along the bottom edge: three skirts and a trunk each. */
function firs(w, h, low, high, step, seed, shade) {
  const d = dice(seed), ground = h - 24;
  let path = `M0 ${ground}H${w}V${h}H0z`;
  for (let x = -20; x < w + 20; x += step * (0.6 + d(0.8))) {
    const tall = low + d(high - low), half = tall * 0.2, top = ground - tall;
    const at = (dx, k) => `${(x + dx * half).toFixed(0)} ${(top + tall * k).toFixed(0)}`;
    // down the right side, over the trunk, up the left
    path += `M${at(0, 0)}L${at(0.55, 0.36)}L${at(0.28, 0.34)}L${at(0.8, 0.64)}L${at(0.42, 0.61)}L${at(1, 0.92)}L${at(0.12, 0.88)}V${ground + 1}`
      + `H${(x - 0.12 * half).toFixed(0)}L${at(-0.12, 0.88)}L${at(-1, 0.92)}L${at(-0.42, 0.61)}L${at(-0.8, 0.64)}L${at(-0.28, 0.34)}L${at(-0.55, 0.36)}z`;
  }
  return `<path fill="#000" fill-opacity="${shade}" d="${path}"/>`;
}

const forest = () => [
  scene(1600, 420, 46, firs(1600, 420, 120, 230, 46, 11, 0.18) + firs(1600, 420, 190, 330, 120, 5, 0.3)),
  'radial-gradient(circle at 88% 16%, rgba(255, 243, 196, .16) 0 26px, rgba(255, 243, 196, .06) 27px, transparent 190px)',
  stars(420, 46, 77),
].join(', ');

const mountains = () => [
  scene(1600, 500, 60,
    '<path fill="#fff" fill-opacity=".065" d="M0 500V260L170 130l90 70 160-150 150 140 110-80 170 150 150-120 190 170 160-130 250 160v160z"/>'
    + '<path fill="#fff" fill-opacity=".09" d="M420 50l-62 58 34-8 24 18 26-20 40 12zM170 130l-42 32 26-4 20 12 34-4zM1000 140l-46 37 28-6 22 14 38-6z"/>'
    + '<path fill="#000" fill-opacity=".17" d="M0 500V360l200-110 180 120 200-140 230 160 190-110 220 130 180-90 200 90v90z"/>'
    + '<path fill="#000" fill-opacity=".2" d="M0 500v-60q200-70 420-20t460-10 400 10 320-10v90z"/>'),
  'linear-gradient(rgba(0, 0, 0, .14), rgba(255, 255, 255, .05))',
].join(', ');

function waves() {
  const line = (y, k) => `<path d="M0 ${y}q40-${k} 80 0t80 0 80 0 80 0"/>`;      // two whole waves: the tile has no seam
  return tile(320, 144, `<g fill="none" stroke="#fff" stroke-opacity=".095" stroke-width="1.5">${[0, 1, 2, 3, 4, 5].map((i) => line(12 + i * 24, 34)).join('')}</g>`);
}

const studio = () => [
  'radial-gradient(ellipse 60% 70% at 12% 8%, rgba(255, 122, 184, .16), transparent)',
  'radial-gradient(ellipse 60% 70% at 92% 90%, rgba(124, 150, 255, .16), transparent)',
  tile(56, 56, '<path d="M0 0h56L28 28z" fill="#fff" fill-opacity=".022"/><path d="M0 56h56L28 28z" fill-opacity=".09"/>'),
].join(', ');

export const BACKDROPS = {
  plain:     { name: 'Plain', css: 'none' },
  board:     { name: 'Chessboard', css: `linear-gradient(transparent, rgba(0, 0, 0, .22)), ${tile(144, 144, '<path fill="#fff" fill-opacity=".055" d="M0 0h72v144h72V72H0z"/>')}` },
  pieces:    { name: 'Pieces', css: pieces() },
  feathers:  { name: 'Feathers', css: feathers() },
  forest:    { name: 'Night forest', css: forest() },
  mountains: { name: 'Mountains', css: mountains() },
  waves:     { name: 'Waves', css: waves() },
  studio:    { name: 'Studio', css: studio() },
};
