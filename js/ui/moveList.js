// moveList.js - the Moves tab: the move list, the side line being explored, the opening name
// and the state of the navigation buttons.

import { NOTABLE_CLASSES } from '../review/classes.js';
import { icon, uiIcon, classText, CLASS_LABELS } from '../look/icons.js';
import { numberedLine } from '../chess/words.js';
import { clocksOf, spentText, timeWords } from '../chess/clocks.js';
import { S } from './state.js';
import { isExploring, totalPlies, cursorPly, fenAtPly } from './position.js';
import { atPlayEnd } from './playMode.js';
import { $, esc } from './dom.js';

function moveCell(m) {
  if (!m) return '';
  const cls = S.review?.moves[m.ply - 1].classification;
  let ico = '', extra = '', color = '';
  if (S.play && !cls) ico = '<span class="spinner" title="Being checked"></span>';
  else if (NOTABLE_CLASSES.has(cls)) { ico = icon(cls, 18); color = ` style="color:${classText(cls)}"`; }
  else if (cls === 'book') { ico = icon('book', 18); extra = ' book'; }
  const took = clocksOf(S.game)?.spent[m.ply - 1];
  const time = took == null ? '' : `<span class="mtime">${spentText(took)}</span>`;
  return `<button type="button" class="mcell${extra}" data-ply="${m.ply}" aria-label="${esc(m.san)}${cls ? `, ${CLASS_LABELS[cls].toLowerCase()}` : ''}${took == null ? '' : `, took ${timeWords(took)}`}"><span class="mico">${ico}</span><span class="msan"${color}>${esc(m.san)}</span>${time}</button>`;
}

export function buildMoveList() {
  const el = $('moveList');
  if (!S.game.moves.length) { el.innerHTML = `<div class="empty">${S.play ? 'The moves you play appear here.' : 'No moves in this game.'}</div>`; return; }
  const rows = [];
  for (const m of S.game.moves) {
    if (m.color === 'w' || !rows.length) rows.push({ num: parseInt(m.fenBefore.split(' ')[5], 10), w: null, b: null });
    rows[rows.length - 1][m.color] = m;
  }
  const empty = (dots) => `<span class="mcell empty-cell">${dots ? '…' : ''}</span>`;
  el.innerHTML = rows.map((r, i) => `<div class="mrow${i % 2 ? ' odd' : ''}"><span class="mnum">${r.num}.</span>`
    + `${r.w ? moveCell(r.w) : empty(true)}${r.b ? moveCell(r.b) : empty(false)}</div>`).join('');
}

/** Scroll `el` into view inside the move list (or the panel, when the list doesn't scroll). */
function ensureVisible(el) {
  const list = $('moveList');
  const box = list.scrollHeight > list.clientHeight + 1 ? list : $('panelBody');
  const br = box.getBoundingClientRect(), er = el.getBoundingClientRect();
  const margin = 40;
  if (er.top < br.top + margin) box.scrollTop -= (br.top + margin - er.top);
  else if (er.bottom > br.bottom - margin) box.scrollTop += (er.bottom - (br.bottom - margin));
}

export function renderMoveHighlight() {
  const el = $('moveList');
  const cur = cursorPly(S);
  for (const c of el.querySelectorAll('.mcell.active')) { c.classList.remove('active', 'branch'); c.removeAttribute('aria-current'); }
  const active = cur > 0 && el.querySelector(`.mcell[data-ply="${cur}"]`);
  if (!active) return;
  active.classList.add('active');
  active.setAttribute('aria-current', 'true');
  if (isExploring(S)) active.classList.add('branch');
  if (!$('paneMoves').hidden) ensureVisible(active);
}

/** The deepest opening name reached up to the shown move. */
export function renderOpening() {
  const el = $('openingName');
  let name = null;
  if (S.review) {
    const named = S.review.moves.slice(0, cursorPly(S)).filter((m) => m.opening);
    name = named.length ? named[named.length - 1].opening : S.review.opening;
  }
  el.hidden = !name;
  el.innerHTML = name ? `${icon('book', 18)}<span>${esc(name)}</span>` : '';
}

export function renderVariation() {
  const el = $('variation');
  if (!isExploring(S)) { el.hidden = true; el.innerHTML = ''; return; }
  const ex = S.explore;
  const moves = numberedLine(fenAtPly(S.game, ex.branch), ex.line.map((m) => m.san)).map(({ num, san }, i) => {
    const cls = ex.line[i].review?.classification;
    return `${num ? `<span class="vnum">${num}</span>` : ''}<button type="button" class="vmove${i === ex.idx - 1 ? ' active' : ''}" data-vidx="${i + 1}"`
      + ` aria-label="${esc(san)}${cls ? `, ${CLASS_LABELS[cls].toLowerCase()}` : ''}">${NOTABLE_CLASSES.has(cls) ? icon(cls, 15) : ''}${esc(san)}</button>`;
  }).join('');
  el.hidden = false;
  el.innerHTML = `<div class="variation-head"><span>Exploring a variation</span>`
    + `<span class="variation-acts">${S.play ? '<button type="button" class="btn-secondary btn-small" data-act="keep" title="Replace the moves after this point with this line">Continue from here</button>' : ''}`
    + `<button type="button" class="btn-secondary btn-small" data-act="back">${uiIcon('back', 14)} Back to game</button></span></div>`
    + `<div class="variation-moves">${moves}</div>`;
}

export function renderNavState() {
  const n = totalPlies(S);
  const exploring = isExploring(S);
  const atStart = !exploring && S.ply === 0;
  const atEnd = exploring ? S.explore.idx >= S.explore.line.length : S.ply >= n;
  const off = S.running || !S.game;
  $('btnFirst').disabled = off || atStart;
  $('btnPrev').disabled = off || atStart;
  $('btnNext').disabled = off || atEnd;
  $('btnLast').disabled = off || (!exploring && S.ply >= n);
  $('takeBackBtn').hidden = !S.play;
  $('takeBackBtn').disabled = !atPlayEnd() || !n;
  for (const [id, on] of [['btnBest', S.showBest], ['btnLines', S.showLines]]) {
    $(id).classList.toggle('on', on);
    $(id).setAttribute('aria-pressed', String(on));
  }
}
