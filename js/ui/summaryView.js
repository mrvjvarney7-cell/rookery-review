// summaryView.js - the Summary tab: accuracy cards, Rookie's notes and the table of move
// classes (clicking a count jumps to the next such move).

import { canShow } from '../rookie/show.js';
import { rookieNotes, retryPlies } from '../rookie/rookie.js';
import { SUMMARY_CLASSES, CLASS_MEANING } from '../review/classes.js';
import { icon, coachSvg, classText, CLASS_LABELS } from '../look/icons.js';
import { SIDE } from '../chess/words.js';
import { ENGINE_NAME } from '../engine/engine.js';
import { S } from './state.js';
import { cursorPly, playerInfo } from './position.js';
import { shownHeaders } from './boardPanel.js';
import { sideOf } from './gamesView.js';
import { renderClocks } from './clockView.js';
import { $, esc } from './dom.js';

const nameOf = (color) => playerInfo(shownHeaders(), color).name;

function accuracyCard(color) {
  const { accuracy, rating } = S.review.players[color];
  return `<div class="acc-card ${color}"><div class="acc-name"><span class="pavatar small ${color}">${color === 'w' ? '♔' : '♚'}</span><span>${esc(nameOf(color))}</span></div>`
    + `<div class="acc-box">${typeof accuracy === 'number' ? accuracy.toFixed(1) : '–'}</div><div class="acc-label">Accuracy</div>`
    + `<div class="acc-rating">${rating != null ? `<span>Estimated game rating</span><b>≈ ${Math.round(rating / 50) * 50}</b><span>a rough guess from one game</span>` : ''}</div></div>`;
}

/** Straight to the mistakes: the visitor's own when their username was loaded, else a choice of side. */
function retryStartHtml() {
  if (S.play && S.game.result === '*') return '';      // still being played
  const { White: white, Black: black } = shownHeaders();
  const mine = S.loadedUser && sideOf({ white, black }, S.loadedUser);
  const sides = ['w', 'b'].map((c) => ({ c, plies: retryPlies(S.review.moves, c) })).filter(({ plies }) => plies.length);
  const count = (n) => `${n} mistake${n > 1 ? 's' : ''}`;
  if (mine) {
    const own = sides.find(({ c }) => c === mine[0]);
    return own ? `<button type="button" class="btn-primary" data-retry="${own.plies[0]}">Retry my ${count(own.plies.length)}</button>` : '';
  }
  if (!sides.length) return '';
  return '<p>Which side were you? Find the moves you missed.</p>'
    + `<div>${sides.map(({ c, plies }) => `<button type="button" class="btn-primary" data-retry="${plies[0]}">${SIDE[c]}: ${count(plies.length)}</button>`).join('')}</div>`;
}

const labelKeyHtml = () => SUMMARY_CLASSES.map((cls) => `<div><dt>${icon(cls, 18)}${CLASS_LABELS[cls]}</dt><dd>${CLASS_MEANING[cls]}</dd></div>`).join('')
  + "<div><dt>Accuracy</dt><dd>How well a side's moves kept its winning chances. 100 means nothing was given away.</dd></div>"
  + '<div><dt>Game rating</dt><dd>A rough guess from this one game. It can be far off, most of all in a short or one-sided game.</dd></div>'
  + `<p>All of these are ${ENGINE_NAME}'s estimates at depth ${S.depth}. A deeper search or another engine may label some moves differently. <a href="engine.html">How far to trust it</a></p>`;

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
  $('tvBtn').hidden = !canShow(S.review);
  $('retryStart').innerHTML = retryStartHtml();
  $('labelKey').innerHTML = labelKeyHtml();
  $('accCards').innerHTML = accuracyCard('w') + accuracyCard('b');
  $('rookieNotes').innerHTML = notesHtml();
  renderClocks();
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
