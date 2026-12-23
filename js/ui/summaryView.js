// summaryView.js - the Summary tab: accuracy cards, Rookie's notes and the table of move
// classes (clicking a count jumps to the next such move).

import { canShow } from '../rookie/show.js';
import { rookieNotes } from '../rookie/rookie.js';
import { SUMMARY_CLASSES } from '../review/classes.js';
import { icon, coachSvg, classText, CLASS_LABELS } from '../look/icons.js';
import { SIDE } from '../chess/words.js';
import { S } from './state.js';
import { cursorPly, playerInfo } from './position.js';
import { shownHeaders } from './boardPanel.js';
import { $, esc } from './dom.js';

const nameOf = (color) => playerInfo(shownHeaders(), color).name;

function accuracyCard(color) {
  const { accuracy, rating } = S.review.players[color];
  return `<div class="acc-card ${color}"><div class="acc-name"><span class="pavatar small ${color}">${color === 'w' ? '♔' : '♚'}</span><span>${esc(nameOf(color))}</span></div>`
    + `<div class="acc-box">${typeof accuracy === 'number' ? accuracy.toFixed(1) : '–'}</div><div class="acc-label">Accuracy</div>`
    + `<div class="acc-rating">${rating != null ? `<span>Estimated game rating</span><b>${esc(rating)}</b>` : ''}</div></div>`;
}

function notesHtml() {
  if (S.play && S.game.result === '*' && S.game.moves.length < 20) return '';   // too early to judge
  const { moments, tips } = rookieNotes(S.review, S.game, { w: nameOf('w'), b: nameOf('b') });
  if (!moments.length && !tips.length) return '';
  const items = moments.map((m) => `<li class="rn-item"><button type="button" class="rn-go" data-ply="${m.ply}" title="Go to this move">`
    + `${icon(m.cls, 20)}<span>${esc(m.text)}</span></button>`
    + (m.retry ? `<button type="button" class="btn-secondary rn-retry" data-retry="${m.ply}">Retry</button>` : '') + '</li>').join('');
  return `<div class="rn-head"><span class="rn-av">${coachSvg(30)}</span><span><b>Rookie's notes</b><small>Click a moment to jump to it</small></span></div>`
    + (items ? `<ul class="rn-list">${items}</ul>` : '')
    + (tips.length ? `<ul class="rn-tips">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
}

function countButton(n, cls, color) {
  return `<button type="button" class="ccount${n ? '' : ' zero'}" data-cls="${cls}" data-color="${color}" aria-label="${SIDE[color]}, ${CLASS_LABELS[cls]}: ${n}"`
    + `${n ? ` style="color:${classText(cls)}"` : ' disabled'}>${n}</button>`;
}

export function renderSummary() {
  const { w, b } = S.review.players;
  $('tvBtns').hidden = !canShow(S.review);
  $('accCards').innerHTML = accuracyCard('w') + accuracyCard('b');
  $('rookieNotes').innerHTML = notesHtml();
  $('classTable').innerHTML = `<thead><tr><th>${esc(nameOf('w'))}</th><th></th><th>${esc(nameOf('b'))}</th></tr></thead><tbody>`
    + SUMMARY_CLASSES.map((cls) => `<tr><td>${countButton(w.counts[cls] || 0, cls, 'w')}</td>`
      + `<td class="clabel"><span class="clabel-in">${icon(cls, 22)}<span>${CLASS_LABELS[cls]}</span></span></td>`
      + `<td>${countButton(b.counts[cls] || 0, cls, 'b')}</td></tr>`).join('') + '</tbody>';
}

/** Ply of `color`'s next move of class `cls` after the shown one (wrapping round), or 0. */
export function nextOfClass(cls, color) {
  const hits = S.review.moves.filter((m) => m.classification === cls && m.color === color);
  if (!hits.length) return 0;
  const cur = cursorPly(S);
  return (hits.find((m) => m.ply > cur) || hits[0]).ply;
}
