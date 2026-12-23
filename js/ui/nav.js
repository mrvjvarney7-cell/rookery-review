// nav.js - drawing the shown position and moving around the game: render(), goTo(), the
// arrow keys, moves played on the board and clicks on engine lines.

import { Board } from '../chess/chess.js';
import { playMoveSound } from '../look/sounds.js';
import { react } from '../look/reactions.js';
import { S, stage } from './state.js';
import { currentFen, lastMove, isExploring, totalPlies, cursorPly, pushLine } from './position.js';
import { renderPlayers, renderArrows, renderEvalBar } from './boardPanel.js';
import { renderCoach, rookieEl } from './coach.js';
import { retryOwnsMove, retryMove, syncRetry } from './retry.js';
import { renderMoveHighlight, renderVariation, renderOpening, renderNavState } from './moveList.js';
import { scheduleLive, renderEngineLines } from './live.js';
import { renderExplain } from './explainView.js';
import { soundMateMove, dropMateSound } from './mateSound.js';
import { checkLine } from './lineReview.js';
import { atPlayEnd, addMove } from './playMode.js';
import { $, showUnderBoard } from './dom.js';

let lastRenderedFen = null;

/** Sound and reaction when the board just moved forward by exactly one move. */
function announceMove(fen, last) {
  if (fen === lastRenderedFen) return;
  dropMateSound();
  if (!last || last.fenBefore !== lastRenderedFen) return;
  playMoveSound(last.san, { gameOver: !!new Board(fen).outcome() });
  soundMateMove(fen, last);
  if (last.cls) react(last.cls, { rookieEl: rookieEl(), board: stage.board, square: last.to });
}

const badgeOf = (last) => (last?.cls ? { square: last.to, cls: last.cls } : null);

/** Everything around the board that shows the review of the current position. */
function renderPanels() {
  renderPlayers();
  renderArrows();
  renderEvalBar();
  renderCoach();
  renderMoveHighlight();
  renderVariation();
  renderOpening();
  renderNavState();
}

/** The shown position's review changed but the position did not (play mode, side lines): redraw without
 *  disturbing a move the player is in the middle of making. */
export function renderReviewed() {
  stage.board.setBadge(badgeOf(lastMove(S)));
  renderPanels();
  renderExplain();
}

/** Draw everything that depends on the shown position. */
export function render({ animate = false } = {}) {
  const { board, graph } = stage;
  const fen = currentFen(S);
  syncRetry(fen);
  checkLine();
  const last = lastMove(S);
  const b = new Board(fen);
  board.setPosition(fen, {
    lastMove: last && { from: last.from, to: last.to },
    badge: badgeOf(last),
    animate,
    check: b.inCheck(),
  });
  board.setLegal(S.review && !S.running && !S.show ? b.legalMoves() : null);
  announceMove(fen, last);
  lastRenderedFen = fen;

  graph.setCursor(S.game ? cursorPly(S) : null);
  renderPanels();
  scheduleLive();
}

/** Stacked layout: the board stays in sight wherever its position is what the page is about
 *  (moves, explanations, the show), and scrolls away with the summary. */
export function pinBoard() {
  const reviewing = !$('runView').hidden && !S.running && S.tab !== 'summary';
  document.documentElement.classList.toggle('board-pinned', reviewing || !$('tvView').hidden);
}

export function setTab(tab) {
  S.tab = tab;
  for (const [name, id] of [['summary', 'Summary'], ['moves', 'Moves'], ['explain', 'Explain']]) {
    $(`tab${id}`).classList.toggle('active', tab === name);
    $(`tab${id}`).setAttribute('aria-selected', String(tab === name));
    $(`pane${id}`).hidden = S.running || tab !== name;
  }
  pinBoard();
  if (tab !== 'explain') stage.board.setMarks(null);
  $('panelBody').classList.toggle('moves-mode', !S.running && tab === 'moves' && !$('runView').hidden);
  if (tab === 'moves') { renderEngineLines(); renderMoveHighlight(); }
  if (tab === 'explain') renderExplain();
  scheduleLive();
}

/** Show game position `ply` (0 = start), leaving any side line. */
export function goTo(ply, { animate } = {}) {
  if (!S.game) return;
  const target = Math.max(0, Math.min(totalPlies(S), ply));
  const prevPly = isExploring(S) ? -10 : S.ply;
  S.explore = null;
  S.ply = target;
  S.hoverArrow = null;
  if (S.review && target > 0 && S.tab === 'summary') setTab('moves');
  render({ animate: animate ?? Math.abs(target - prevPly) === 1 });
  if (S.review && S.tab !== 'summary') showUnderBoard($('coach'));
}

export function prev() {
  if (S.running || !S.game) return;
  if (isExploring(S)) {
    S.explore.idx--;
    if (S.explore.idx === 0) { S.ply = S.explore.branch; S.explore = null; }
    S.hoverArrow = null;
    render({ animate: true });
    showUnderBoard($('coach'));
    return;
  }
  if (S.ply > 0) goTo(S.ply - 1, { animate: true });
}

export function next() {
  if (S.running || !S.game) return;
  if (isExploring(S)) {
    if (S.explore.idx < S.explore.line.length) { S.explore.idx++; S.hoverArrow = null; render({ animate: true }); showUnderBoard($('coach')); }
    return;
  }
  if (S.ply < totalPlies(S)) goTo(S.ply + 1, { animate: true });
}

export function backToGame() {
  if (S.explore) goTo(S.explore.branch, { animate: false });
}

/** Show move `idx` (1-based) of the side line. */
export function showLineMove(idx) {
  if (!S.explore) return;
  S.explore.idx = idx;
  render({ animate: false });
}

/** A move made on the board: the retry challenge's answer, a new move of the game being
 *  played, the game's next move or a side line. */
export function playMove(m, dragged) {
  if (!S.game || S.running) return;
  if (retryOwnsMove(currentFen(S))) { retryMove(m); return; }
  if (atPlayEnd()) { if (S.tab === 'summary') setTab('moves'); addMove(m.uci, dragged); return; }
  const b = new Board(currentFen(S));
  const played = b.move(m.uci);
  if (!played) return;
  pushLine(S, { fen: b.fen(), san: played.san, uci: played.uci, from: played.from, to: played.to });
  S.hoverArrow = null;
  if (S.tab === 'summary') setTab('moves');
  render({ animate: !dragged });
}

/** Play engine line `lineIdx` up to and including its move k. */
export function playLine(lineIdx, k) {
  const fen = currentFen(S);
  const line = S.live?.fen === fen ? S.live.lines[lineIdx] : null;
  if (!line?.pv) return;
  const b = new Board(fen);
  for (const uci of line.pv.slice(0, k + 1)) {
    const mv = b.move(uci);
    if (!mv) break;
    pushLine(S, { fen: b.fen(), san: mv.san, uci: mv.uci, from: mv.from, to: mv.to });
  }
  S.hoverArrow = null;
  render({ animate: k === 0 });
}

export function flip() {
  S.orientation = S.orientation === 'white' ? 'black' : 'white';
  stage.board.setOrientation(S.orientation);
  renderPlayers();
  renderEvalBar();
}

export function toggleBest() {
  S.showBest = !S.showBest;
  renderArrows();
  renderNavState();
}
