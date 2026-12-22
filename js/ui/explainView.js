// explainView.js - the Explain tab: explain.js's reasons for the shown position, Rookery2's
// plan, and squares outlined on the board when a reason is pointed at.

import { explainPosition } from '../rookie/explain.js';
import { formatScore } from '../engine/score.js';
import { SIDE, other, numberedLine } from '../chess/words.js';
import { coachSvg } from '../look/icons.js';
import { S, stage } from './state.js';
import { currentFen, isExploring, scoreAt, terminalAt } from './position.js';
import { retryInProgress } from './retry.js';
import { $, esc, chip } from './dom.js';

const NOTE = 'These are rules of thumb read off the board. The number itself comes from Rookery2 searching ahead, so the main line can matter more than any single factor. Point at a reason to see its squares.';

const item = (r) => `<li class="ex-item"${r.squares?.length ? ' tabindex="0"' : ''} data-sq="${(r.squares || []).join(' ')}"><span class="ex-dot ${r.side}"></span><span>${esc(r.text)}</span></li>`;
const list = (title, reasons) => (reasons.length ? `<h4 class="ex-h">${esc(title)}</h4><ul class="ex-list">${reasons.map(item).join('')}</ul>` : '');

/** The engine line to explain: the live search once it is deep enough, else the review's score. */
function lineToExplain(fen) {
  const live = S.live?.fen === fen && S.live.lines.length && (S.live.done || S.live.depth >= 10) ? S.live : null;
  if (live) return { line: live.lines[0], key: `${live.depth}:${live.lines[0].pv.slice(0, 6).join(' ')}` };
  const score = isExploring(S) ? null : scoreAt(S, S.ply);
  return { line: score ? { score, pv: [] } : null, key: score ? formatScore(score) : '' };
}

function explanationHtml(fen, line) {
  const ex = explainPosition(fen, line);
  let html = `<div class="ex-head">${chip(line?.score)}<span class="ex-verdict">${esc(ex.verdict.text)}</span></div>`
    + `<div class="ex-rookie"><span class="ex-av">${coachSvg(30)}</span><p class="ex-summary">${esc(ex.summary)}</p></div>`;
  if (ex.side) html += list(`Why ${SIDE[ex.side]} is better`, ex.pro) + list(`What ${SIDE[other(ex.side)]} has`, ex.con);
  else html += list('White\'s pluses', ex.pro) + list('Black\'s pluses', ex.con);
  html += list('What each side is playing for', ex.goals);
  html += '<h4 class="ex-h">Rookery2\'s plan</h4>';
  if (ex.plan) {
    const moves = numberedLine(fen, ex.plan.san).map(({ num, san }) => (num ? `${num} ` : '') + esc(san)).join(' ');
    html += `<p class="ex-plan">${esc(ex.plan.text)}</p><div class="ex-line">${moves}</div>`;
  } else {
    html += '<p class="ex-plan muted"><span class="spinner"></span>Rookery2 is working out the main line…</p>';
  }
  if (ex.facts.length) html += `<ul class="ex-facts">${ex.facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`;
  return `${html}<p class="ex-note">${NOTE}</p>`;
}

let shownKey = '';

export function renderExplain() {
  const el = $('explainBox');
  if (S.tab !== 'explain' || S.running || !S.review) return;
  if (retryInProgress()) {
    shownKey = '';
    el.innerHTML = '<p class="ex-summary">Rookie is keeping the explanation hidden until you\'ve found your move.</p>';
    return;
  }
  const fen = currentFen(S);
  const term = terminalAt(fen);
  const { line, key: lineKey } = term ? { line: null, key: 'end' } : lineToExplain(fen);
  const key = `${fen}|${lineKey}`;
  if (key === shownKey) return;
  shownKey = key;
  stage.board.setMarks(null);
  el.innerHTML = term
    ? `<div class="ex-head">${chip(term)}<span class="ex-verdict">${term.mate === 0 ? 'Checkmate' : 'Stalemate: a draw'}</span></div>`
    : explanationHtml(fen, line);
}

/** Outline the squares of the reason under the mouse or with keyboard focus. */
export function bindExplainHover() {
  const box = $('explainBox');
  const show = (e) => {
    const li = e.target.closest('.ex-item');
    stage.board.setMarks(li?.dataset.sq ? li.dataset.sq.split(' ') : null);
  };
  const clear = () => stage.board.setMarks(null);
  box.addEventListener('mouseover', show);
  box.addEventListener('mouseleave', clear);
  box.addEventListener('focusin', show);
  box.addEventListener('focusout', clear);
}
