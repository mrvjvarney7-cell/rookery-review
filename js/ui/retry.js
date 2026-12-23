// retry.js - Rookie's retry challenge: go back to an error, find a better move, and have it
// checked by Rookery2. The rules (judging, hints, which errors) are in rookie.js.
//
// S.retry = {ply, fen, color, cls, bestUci, bestSan, bestPvSan, playedUci, playedSan,
//            winBefore, status: 'waiting'|'checking'|'solved'|'revealed', msg, tries,
//            hinted, doneFen, prevOrientation, done: Set of plies tried in this run}

import { Board } from '../chess/chess.js';
import { terminalScore, povWin } from '../engine/score.js';
import { ERROR_NAME } from '../review/classes.js';
import { SIDE } from '../chess/words.js';
import { judgeRetry, nextRetryPly, retryHint } from '../rookie/rookie.js';
import { reactRookie, react } from '../look/reactions.js';
import { S, stage, engines } from './state.js';
import { fenAtPly, pushLine } from './position.js';
import { render, goTo, setTab } from './nav.js';
import { stopLive } from './live.js';
import { coachHtml, bestLineHtml, rookieEl } from './coach.js';
import { esc } from './dom.js';

const RETRY_DEPTH = 16;

/** The player is looking for the move (engine help is hidden meanwhile). */
export const retryInProgress = () => S.retry?.status === 'waiting' || S.retry?.status === 'checking';

/** Whether a move on the board at `fen` is a retry attempt rather than a normal move. */
export const retryOwnsMove = (fen) => retryInProgress() && fen === S.retry.fen;

/** Leave retry mode, turning the board back if the retry turned it. */
export function clearRetry() {
  const R = S.retry;
  S.retry = null;
  stage.board.setMarks(null);
  if (R && R.prevOrientation !== S.orientation) {
    S.orientation = R.prevOrientation;
    stage.board.setOrientation(S.orientation);
  }
}

/** Called on every render: navigating away from the challenge ends it. */
export function syncRetry(fen) {
  if (S.retry && fen !== S.retry.fen && fen !== S.retry.doneFen) clearRetry();
}

export function startRetry(ply) {
  const rm = S.review?.moves[ply - 1];
  if (!rm?.bestUci || S.running) return;
  const prevOrientation = S.retry ? S.retry.prevOrientation : S.orientation;
  const done = S.retry?.color === rm.color ? S.retry.done : new Set();
  done.add(ply);
  stage.board.setMarks(null);
  S.retry = { ply, fen: fenAtPly(S.game, ply - 1), color: rm.color, cls: rm.classification,
    bestUci: rm.bestUci, bestSan: rm.bestSan, bestPvSan: rm.bestPvSan, playedUci: rm.uci, playedSan: rm.san,
    winBefore: povWin(rm.winBefore, rm.color), status: 'waiting', msg: '', tries: 0, hinted: false,
    doneFen: null, prevOrientation, done };
  const want = rm.color === 'w' ? 'white' : 'black';
  if (S.orientation !== want) { S.orientation = want; stage.board.setOrientation(want); }
  if (S.tab === 'summary') setTab('moves');
  goTo(ply - 1);
}

function stopRetry() {
  const R = S.retry;
  clearRetry();
  goTo(R.ply);
}

/** Show the solved or revealed move on the board as a side line. */
function playAnswer(R, mv, fenAfter) {
  R.doneFen = fenAfter;
  stage.board.setMarks(null);
  pushLine(S, { fen: fenAfter, san: mv.san, uci: mv.uci, from: mv.from, to: mv.to });
  render({ animate: true });
}

/** Engine score (White POV) after a tried move, or null if it couldn't be checked. */
async function scoreAfter(fenAfter) {
  const term = terminalScore(new Board(fenAfter));
  if (term) return term;
  try {
    stopLive();
    const eng = await engines.get('live');
    const lines = await eng.analyse(fenAfter, { depth: RETRY_DEPTH, multipv: 1 });
    return lines[0]?.score ?? null;
  } catch (e) {
    console.error(e);
    return null;
  }
}

export async function retryMove(m) {
  const R = S.retry;
  if (R.status !== 'waiting') { render(); return; }
  const b = new Board(R.fen);
  const mv = b.move(m.uci);
  if (!mv) return;
  const fenAfter = b.fen();
  R.tries++;
  const attempt = { uci: mv.uci, san: mv.san, bestUci: R.bestUci, bestSan: R.bestSan, playedUci: R.playedUci,
    color: R.color, winBefore: R.winBefore, scoreAfter: null };
  if (mv.uci !== R.bestUci && mv.uci !== R.playedUci) {
    R.status = 'checking';
    R.msg = `Let me check ${mv.san}…`;
    render();
    attempt.scoreAfter = await scoreAfter(fenAfter);
    if (S.retry !== R) return;          // the user moved on meanwhile
  }
  const verdict = judgeRetry(attempt);
  R.msg = verdict.text;
  if (verdict.solved) {
    R.status = 'solved';
    playAnswer(R, mv, fenAfter);
    react(verdict.reaction, { rookieEl: rookieEl(), board: stage.board, square: mv.to });
    return;
  }
  R.status = 'waiting';
  if (verdict.reaction) reactRookie(verdict.reaction, rookieEl());
  if (R.tries >= 2 && !R.hinted) R.msg += ' Stuck? Try the hint.';
  render();
}

function showHint() {
  const R = S.retry;
  if (R?.status !== 'waiting') return;
  const from = R.bestUci.slice(0, 2);
  R.hinted = true;
  R.msg = retryHint(new Board(R.fen).pieceAt(from), from);
  render();
  stage.board.setMarks([from]);
}

function showAnswer() {
  const R = S.retry;
  if (R?.status !== 'waiting') return;
  const b = new Board(R.fen);
  const mv = b.move(R.bestUci);
  R.status = 'revealed';
  R.msg = `The best move was ${mv.san}.`;
  playAnswer(R, mv, b.fen());
}

const button = (act, label, primary = false) => `<button type="button" class="${primary ? 'btn-primary' : 'btn-secondary'} coach-btn" data-act="${act}">${label}</button>`;

export function retryBubble() {
  const R = S.retry, who = SIDE[R.color];
  let head, body, acts = '';
  if (R.status === 'solved' || R.status === 'revealed') {
    head = `<span class="bh-title">${R.status === 'solved' ? 'Nicely done!' : 'Here\'s the answer'}</span>`;
    body = esc(R.msg) + (R.bestPvSan.length ? bestLineHtml(R.bestPvSan) : '');
    const nx = nextRetryPly(S.review.moves, R.ply, R.color, R.done);
    acts = (nx ? button('next', `Next ${who} mistake`, true) : '') + button('stop', 'Back to the game');
  } else {
    head = `<span class="bh-title">Retry: find a better move for ${who}</span>`;
    body = R.msg ? esc(R.msg)
      : `In the game ${who} played <b>${esc(R.playedSan)}</b> here, ${ERROR_NAME[R.cls]}. Play a better move on the board and I'll check it with Rookery2.`;
    if (R.status === 'checking') body = `<span class="spinner"></span> ${body}`;
    else acts = (R.hinted ? '' : button('hint', 'Hint')) + button('answer', 'Show answer') + button('stop', 'Stop');
  }
  return coachHtml(head, body, acts ? `<div class="coach-acts">${acts}</div>` : '');
}

/** Clicks on the bubble's buttons. */
export function onCoachClick(e) {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const act = t.dataset.act;
  if (act === 'retry') startRetry(parseInt(t.dataset.ply, 10));
  else if (act === 'hint') showHint();
  else if (act === 'answer') showAnswer();
  else if (act === 'stop') stopRetry();
  else if (act === 'next') {
    const nx = nextRetryPly(S.review.moves, S.retry.ply, S.retry.color, S.retry.done);
    if (nx) startRetry(nx);
  }
}
