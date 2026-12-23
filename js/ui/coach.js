// coach.js - Rookie's speech bubble above the graph: progress, the game summary, a comment
// on the shown move, side-line notes and (retry.js) the retry challenge.

import { CLASS_PHRASE, RETRY_CLASSES, NO_BETTER_MOVE } from '../review/classes.js';
import { icon, uiIcon, classTextOnWhite } from '../look/icons.js';
import { SIDE } from '../chess/words.js';
import { clocksOf, longThinks, wholeTime } from '../chess/clocks.js';
import { ENGINE_NAME } from '../engine/engine.js';
import { S } from './state.js';
import { currentFen, isExploring, totalPlies, terminalAt } from './position.js';
import { retryBubble } from './retry.js';
import { $, esc, chip } from './dom.js';

/** The Rookie on screen: the presenter during a RookieTV show, else the coach. */
export const rookieEl = () => (S.show ? $('tvRookie') : document.querySelector('#coach .coach-id'));

export function coachHtml(head, body, extra = '') {
  return `<div class="bubble-head">${head}</div>${body ? `<p>${body}</p>` : ''}${extra}`;
}

export const bestLineHtml = (sans) => `<div class="best-line">${icon('best', 16)}<span>Best line: <b>${esc(sans.slice(0, 6).join(' '))}</b></span></div>`;

/** "Checkmate. White wins." / "Stalemate: the game would be drawn." */
export const terminalText = (term) => (term.mate === 0 ? `Checkmate. ${SIDE[term.winner]} wins.` : 'Stalemate: the game would be drawn.');

const RESULT_TEXT = { '1-0': 'White won.', '0-1': 'Black won.', '1/2-1/2': 'The game was drawn.' };
const acc = (p) => (typeof p.accuracy === 'number' ? p.accuracy.toFixed(1) : '–');

/** Class, comment and best line of a classified move. */
function reviewedMove(rm, extra = '') {
  const cls = rm.classification;
  const head = `${icon(cls, 24)}<span class="bh-title"><b style="color:${classTextOnWhite(cls)}">${esc(rm.san)}</b> ${esc(CLASS_PHRASE[cls])}</span>`
    + `<span class="spacer"></span>${chip(rm.scoreAfter)}`;
  if (rm.bestSan && rm.bestUci !== rm.uci && !NO_BETTER_MOVE.has(cls)) extra += bestLineHtml(rm.bestPvSan.length ? rm.bestPvSan : [rm.bestSan]);
  return { head, extra };
}

function exploringBubble() {
  const move = S.explore.line[S.explore.idx - 1];
  if (move.review) {
    const { head, extra } = reviewedMove(move.review);
    return coachHtml(head, esc(move.review.comment), extra);
  }
  const fen = currentFen(S);
  const live = S.live?.fen === fen ? S.live : null;
  const term = terminalAt(fen);
  const sc = term || live?.lines[0]?.score;
  let body;
  if (term) body = terminalText(term);
  else body = `<span class="spinner"></span> Checking this move.${live?.lines[0]?.pvSan?.length ? ` The engine likes <b>${esc(live.lines[0].pvSan[0])}</b> next.` : ''}`;
  return coachHtml(`<span class="bh-title">${esc(move.san)}</span><span class="spacer"></span>${sc ? chip(sc) : ''}`, body);
}

function summaryBubble() {
  const { players, opening } = S.review;
  const body = !totalPlies(S) ? 'This game has no moves to review.'
    : [RESULT_TEXT[S.game.result], opening && `Opening: <b>${esc(opening)}</b>.`].filter(Boolean).join(' ')
      || `White accuracy <b>${acc(players.w)}</b>, Black <b>${acc(players.b)}</b>.`;
  return coachHtml('<span class="bh-title">Game summary</span>', body);
}

/** Play mode before the first move, or on a move still being checked. */
function playBubble(rm) {
  if (rm) {
    return coachHtml(`<span class="bh-title">${esc(rm.san)}</span>`,
      '<span class="spinner"></span> Checking this move. You can carry on playing.');
  }
  return coachHtml('<span class="bh-title">Play it through</span>', totalPlies(S)
    ? 'This is where the game started.'
    : `Make the moves for both sides on the board. I'll check each one with ${ENGINE_NAME} and tell you what it was.`);
}

function moveBubble() {
  const rm = S.review.moves[S.ply - 1];
  const cls = rm.classification;
  const looking = S.play?.looking === S.ply ? '<p><span class="spinner"></span> That gives up material, so I\'m taking a second look…</p>' : '';
  let { head, extra } = reviewedMove(rm, looking);
  if (RETRY_CLASSES.has(cls) && rm.bestUci) {
    extra += `<div class="coach-acts"><button type="button" class="btn-secondary coach-btn" data-act="retry" data-ply="${S.ply}">${uiIcon('flip', 15)} Retry with Rookie</button></div>`;
  }
  const clocks = clocksOf(S.game);
  const long = longThinks(clocks).includes(S.ply) ? ` This move took ${wholeTime(clocks.spent[S.ply - 1])}!` : '';
  return coachHtml(head, esc(rm.comment + long), extra);
}

export function renderCoach() {
  const el = $('coachBubble');
  if (S.running) {
    el.innerHTML = coachHtml('<span class="bh-title">Analysing your game…</span>',
      `${ENGINE_NAME} is checking every move. The graph fills in as it goes.`);
  } else if (!S.review) el.innerHTML = coachHtml('<span class="bh-title">Ready when you are</span>', '');
  else if (S.retry) el.innerHTML = retryBubble();
  else if (isExploring(S)) el.innerHTML = exploringBubble();
  else if (S.play && !S.review.moves[S.ply - 1]?.classification) el.innerHTML = playBubble(S.review.moves[S.ply - 1]);
  else if (S.ply === 0) el.innerHTML = summaryBubble();
  else el.innerHTML = moveBubble();
}
