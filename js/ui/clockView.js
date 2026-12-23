// clockView.js - the Clocks card of the summary: each side's time left through the game, and
// the longest thinks. Pointing at the chart reads it out; clicking goes to that move.

import { clocksOf, clockText, longThinks, timeWords } from '../chess/clocks.js';
import { moveLabel } from '../chess/words.js';
import { S } from './state.js';
import { playerInfo } from './position.js';
import { shownHeaders } from './boardPanel.js';
import { $, esc } from './dom.js';

const W = 320, H = 96;            // the drawing's own units; it is stretched to the card's width

const nameOf = (c) => esc(playerInfo(shownHeaders(), c).name);
const labelOf = (ply) => { const m = S.game.moves[ply - 1]; return `${moveLabel(m.fenBefore, m.color)} ${m.san}`; };

function key(clocks, ply) {
  const side = (c) => `<span><i class="${c}"></i>${nameOf(c)} <b>${clocks.after[ply][c] == null ? '–' : clockText(clocks.after[ply][c])}</b></span>`;
  return `<span class="ck-at">${ply ? `After ${esc(labelOf(ply))}` : 'At the start'}</span>${side('w')}${side('b')}`;
}

/** One side's line as an SVG path, broken where its clock isn't known. */
function path(clocks, c, max) {
  const n = clocks.after.length - 1;
  let pen = 'M';
  return clocks.after.map((t, i) => {
    if (t[c] == null) { pen = 'M'; return ''; }
    const at = `${pen}${((i / n) * W).toFixed(1)} ${(H - 2 - (t[c] / max) * (H - 4)).toFixed(1)}`;
    pen = 'L';
    return at;
  }).join('');
}

/** Draws the card, or leaves it empty (and so hidden) for a game without clocks. */
export function renderClocks() {
  const el = $('clockCard'), clocks = clocksOf(S.game);
  if (!clocks) { el.innerHTML = ''; return; }
  const max = Math.max(...clocks.after.flatMap(({ w, b }) => [w ?? 0, b ?? 0]), 1), end = clocks.after.length - 1;
  const thinks = longThinks(clocks).slice(0, 3).map((ply) => `<button type="button" class="ck-think" data-ply="${ply}">`
    + `<b>${esc(labelOf(ply))}</b><span>${timeWords(clocks.spent[ply - 1])}</span></button>`).join('');
  el.innerHTML = '<div class="card-title">Clocks</div>'
    + `<div class="ck-plot"><span class="ck-top">${clockText(max)}</span><span class="ck-zero">0:00</span>`
    + `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Time left for each side. The Moves tab lists what each move took.">`
    + `<path class="b" d="${path(clocks, 'b', max)}"/><path class="w" d="${path(clocks, 'w', max)}"/></svg><i class="ck-line" hidden></i></div>`
    + `<div class="ck-key">${key(clocks, end)}</div>`
    + (thinks ? `<div class="ck-thinks"><span>Longest thinks</span>${thinks}</div>` : '');
}

/** `go(ply)` is called for a click on the chart or a long think. */
export function bindClocks(go) {
  const el = $('clockCard');
  const plyAt = (e) => {
    const r = el.querySelector('.ck-plot').getBoundingClientRect(), n = clocksOf(S.game).after.length - 1;
    return Math.max(0, Math.min(n, Math.round(((e.clientX - r.left) / r.width) * n)));
  };
  const read = (ply) => {
    const clocks = clocksOf(S.game), line = el.querySelector('.ck-line'), n = clocks.after.length - 1;
    line.hidden = ply == null;
    line.style.left = `${(100 * (ply ?? 0)) / n}%`;
    el.querySelector('.ck-key').innerHTML = key(clocks, ply ?? n);
  };
  el.addEventListener('pointermove', (e) => { if (el.firstChild) read(e.target.closest('.ck-plot') ? plyAt(e) : null); });
  el.addEventListener('pointerleave', () => { if (el.firstChild) read(null); });
  el.addEventListener('click', (e) => {
    const think = e.target.closest('[data-ply]');
    if (think) go(parseInt(think.dataset.ply, 10));
    else if (e.target.closest('.ck-plot')) go(plyAt(e));
  });
}
