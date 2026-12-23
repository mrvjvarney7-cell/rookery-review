// playMode.js - playing a game through by hand: both sides' moves are made on the board, and
// each one is checked by Rookery2 and classified while the game goes on.
//
// S.play = {evals: evaluation of each position (evalPosition), ctrl: AbortController of the
//           running search or null, at: the position it is searching, ready: engine told of
//           the new game, looking: ply of the sacrifice getting a second look or 0, looked:
//           Set of plies that have had theirs, tried: Set of plies whose trap was searched}
// S.game and S.review are rebuilt after every move and every answer (liveReview.js), so all
// the review's panels work on the game so far.

import { STARTPOS } from '../chess/chess.js';
import { parsePgn } from '../chess/pgn.js';
import { ENGINE_NAME, evalPosition } from '../engine/engine.js';
import { bookReady } from '../review/openings.js';
import { newGame, withMoves, reviewSoFar } from '../review/liveReview.js';
import { sacrificesInDoubt, lookAgain } from '../review/secondLook.js';
import { possibleTraps, tryBait } from '../review/traps.js';
import { react } from '../look/reactions.js';
import { S, stage, engines } from './state.js';
import { fenAtPly, isExploring, totalPlies } from './position.js';
import { render, renderReviewed, setTab } from './nav.js';
import { setEngineStatus } from './live.js';
import { clearRetry } from './retry.js';
import { mateScoreArrived } from './mateSound.js';
import { rookieEl } from './coach.js';
import { buildMoveList } from './moveList.js';
import { renderSummary } from './summaryView.js';
import { clearGame, showView, renderGraph } from './reviewRun.js';
import { $, toast, errMsg, showUnderBoard } from './dom.js';

const MOVE_TIME = 3000;   // ms: the longest one position may keep the player waiting

/** At the end of a game being played, so the next move on the board belongs to the game. */
export const atPlayEnd = () => !!S.play && !isExploring(S) && S.ply === totalPlies(S);

/** Start an empty game, from the FEN in the text box if there is one. */
export function startPlay() {
  if (S.running) return;
  let start = STARTPOS;
  try {
    const pasted = parsePgn($('pgnInput').value);
    if (!pasted.moves.length) start = pasted.startFen;
  } catch { /* empty or not a position: the normal start */ }
  clearGame();
  S.play = { evals: [], ctrl: null, at: -1, ready: false, looking: 0, looked: new Set(), tried: new Set() };
  S.depth = parseInt($('depthSelect').value, 10) || 18;
  showView('run');
  setGame(newGame(start));
  setTab('moves');
  render();
  showUnderBoard($('coach'));
  check();
}

/** Leave play mode, stopping its search. */
export function stopPlay() {
  const P = S.play;
  S.play = null;
  P?.ctrl?.abort();
}

function rebuild() {
  S.review = reviewSoFar(S.game, S.play.evals);
  renderGraph();
  renderSummary();
  buildMoveList();
}

/** Continue with `game`, whose positions up to `kept` are unchanged. */
function setGame(game, kept = 0) {
  const P = S.play;
  S.game = game;
  P.evals.length = Math.min(P.evals.length, kept + 1);
  for (const k of ['looked', 'tried']) P[k] = new Set([...P[k]].filter((ply) => ply <= kept));
  // A second look or a trap search gives way to the new move; it is taken up again afterwards.
  if (P.ctrl && P.at > kept) { P.ctrl.abort(); P.ctrl = null; P.looking = 0; }
  S.explore = null;
  S.ply = game.moves.length;
  S.hoverArrow = null;
  rebuild();
}

/** Add the move `uci`, just made on the board, to the game. */
export function addMove(uci, dragged) {
  const n = totalPlies(S);
  setGame(withMoves(S.game, n, [uci]), n);
  render({ animate: !dragged });
  check();
}

export function takeBack() {
  if (!atPlayEnd() || !S.ply) return;
  clearRetry();
  setGame(withMoves(S.game, S.ply - 1), S.ply - 1);
  render({ animate: true });
  check();
}

/** Continue the game with the shown side line instead of the moves played after its branch. */
export function keepLine() {
  if (!S.play || !isExploring(S)) return;
  const { branch, line, idx } = S.explore;
  clearRetry();
  setGame(withMoves(S.game, branch, line.slice(0, idx).map((m) => m.uci)), branch);
  render();
  check();
}

/** Evaluate the positions that have no evaluation yet, first to last, one at a time. The
 *  newest one is searched while the player thinks, which is half of checking the next move. */
async function check() {
  const P = S.play;
  if (!P || P.ctrl) return;
  if (P.evals.length > totalPlies(S)) {
    const [doubt] = sacrificesInDoubt(S.game, S.review, (ply) => P.looked.has(ply));
    if (doubt) { lookDeeper(P, doubt, lookAgain); return; }
    const [trap] = possibleTraps(S.game, S.review, P.evals).filter((ply) => !P.tried.has(ply));
    if (trap) { lookDeeper(P, trap, tryBait); return; }
    if (!S.liveCtrl) setEngineStatus('ready', `${ENGINE_NAME} ready`);
    return;
  }
  const ctrl = new AbortController();
  const i = P.evals.length;
  const fen = fenAtPly(S.game, i);
  const current = () => S.play === P && P.ctrl === ctrl;
  P.ctrl = ctrl;
  P.at = i;
  try {
    if (!S.liveCtrl) setEngineStatus('busy', 'Checking moves');
    const eng = await engines.get('review');
    if (!P.ready) { P.ready = true; await eng.newGame(); }
    await bookReady;
    const entry = await evalPosition(eng, fen, { depth: S.depth, movetime: MOVE_TIME, signal: ctrl.signal });
    if (!current()) return;
    P.evals[i] = entry;
    P.ctrl = null;
    onChecked(i);
    check();
  } catch (e) {
    if (!current()) return;
    P.ctrl = null;
    if (e.name === 'AbortError') return;
    console.error(e);
    setEngineStatus('error', 'Engine error');
    toast(`Couldn't check that move: ${errMsg(e)}`);
  }
}

/** One more search about move `ply`, correcting its class if need be: `search` is lookAgain for
 *  a sacrifice marked as an error, or tryBait for a possible trap. */
async function lookDeeper(P, ply, search) {
  const ctrl = new AbortController();
  const current = () => S.play === P && P.ctrl === ctrl;
  const was = S.review.moves[ply - 1].classification;
  P.ctrl = ctrl;
  if (search === lookAgain) P.looking = ply;
  P.at = Infinity;                       // any new move interrupts it
  renderReviewed();
  let evals = null;
  try {
    if (!S.liveCtrl) setEngineStatus('busy', 'Second look');
    const eng = await engines.get('review');
    evals = await search(eng, S.game, P.evals, ply, { depth: S.depth, signal: ctrl.signal });
  } catch (e) {
    if (current()) console.error(e);     // the first label stands
  }
  if (!current()) return;
  P.ctrl = null;
  P.looking = 0;
  (search === lookAgain ? P.looked : P.tried).add(ply);
  if (evals) P.evals = evals;
  rebuild();
  renderReviewed();
  if (S.review.moves[ply - 1].classification !== was) reactTo(ply);
  check();
}

/** Rookie's and the board's reaction to move `ply`, if it is the one shown. */
function reactTo(ply) {
  const m = S.review.moves[ply - 1];
  if (!m || isExploring(S) || S.ply !== ply) return;
  react(m.classification, { rookieEl: rookieEl(), board: stage.board, square: m.uci.slice(2, 4) });
}

/** Position `i` was evaluated, so the move that led to it (ply i) now has its class. */
function onChecked(i) {
  rebuild();
  renderReviewed();
  mateScoreArrived(S.review.moves[i - 1]?.classification);
  reactTo(i);
}
