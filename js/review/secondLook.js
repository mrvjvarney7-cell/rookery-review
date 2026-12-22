// secondLook.js - a longer search for sacrifices first marked as errors. A deep sacrifice can
// look like lost material to the normal search, so before calling it a mistake the engine
// searches the positions around it again, deeper, and the game is classified anew. Possible
// traps (traps.js) are tried after that.

import { evalPosition } from '../engine/engine.js';
import { winPct, povWin } from '../engine/score.js';
import { RETRY_CLASSES } from './classes.js';
import { exchangeInfo, pieceLeftEnPrise } from './exchange.js';
import { reviewGame } from './analysis.js';
import { possibleTraps, tryBait } from './traps.js';

const EXTRA_DEPTH = 6;
const MOVE_TIME = 3000;     // ms, per position (two positions at most)
const STILL_ERROR = 5;      // points of win% lost: an inaccuracy or worse (analysis.js)

/** Whether this move gives up material: newly offered, or left to be taken. */
function isSacrifice(mv) {
  const ex = exchangeInfo(mv.fenBefore, mv.uci);
  return ex.sacrifice >= 2 || !!pieceLeftEnPrise(mv.fenBefore, mv.uci, ex);
}

/** Plies (1-based) of the sacrifices that `review` calls an inaccuracy or worse, except those
 *  for which skip(ply) is true. */
export function sacrificesInDoubt(game, review, skip = () => false) {
  return review.moves
    .filter((m) => RETRY_CLASSES.has(m.classification) && !skip(m.ply) && isSacrifice(game.moves[m.ply - 1]))
    .map((m) => m.ply);
}

const moverWin = (entry, color) => povWin(winPct(entry.score ?? entry.lines[0].score), color);

/** Search the positions around move `ply` deeper. Resolves with a copy of `evals` holding the
 *  new evaluations. The position before the move is only searched again when the one after it
 *  turned out well, so a plain blunder costs one search. Rejects with an AbortError when
 *  `signal` is aborted; `evals` itself is never changed. */
export async function lookAgain(engine, game, evals, ply, { depth = 18, signal } = {}) {
  const mv = game.moves[ply - 1];
  const opts = { depth: depth + EXTRA_DEPTH, movetime: MOVE_TIME, signal };
  const out = evals.slice();
  out[ply] = await evalPosition(engine, mv.fenAfter, opts);
  if (moverWin(evals[ply - 1], mv.color) - moverWin(out[ply], mv.color) < STILL_ERROR) {
    out[ply - 1] = await evalPosition(engine, mv.fenBefore, opts);
  }
  return out;
}

/** reviewGame() with a second look at every sacrifice in doubt (onLook(k, n) before each) and
 *  every possible trap tried. */
export async function reviewWithSecondLooks(engine, game, evals, { depth, signal, onLook } = {}) {
  let review = reviewGame(game, evals);
  const plies = sacrificesInDoubt(game, review).reverse();   // last first, as runReview searches
  for (const [k, ply] of plies.entries()) {
    onLook?.(k + 1, plies.length);
    evals = await lookAgain(engine, game, evals, ply, { depth, signal });
  }
  if (plies.length) review = reviewGame(game, evals);
  const traps = possibleTraps(game, review, evals).reverse();
  for (const ply of traps) evals = await tryBait(engine, game, evals, ply, { depth, signal });
  return traps.length ? reviewGame(game, evals) : review;
}
