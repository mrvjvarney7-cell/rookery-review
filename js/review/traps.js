// traps.js - does a move set a trap? The engine's lines only show the best replies; a trap works
// on the natural one. So when a decent move leaves material to be taken and the engine would not
// take it, the position after taking it is searched too, and analysis.js decides (slyRule).

import { Board } from '../chess/chess.js';
import { evalPosition } from '../engine/engine.js';
import { exchangeInfo } from './exchange.js';

const MOVE_TIME = 3000;     // ms

/** The capture that wins the side to move the most material (at least a pawn) by plain
 *  exchanges, or null. */
function temptingCapture(fen) {
  let top = null, most = 0.99;
  for (const m of new Board(fen).legalMoves()) {
    const gain = m.captured ? exchangeInfo(fen, m.uci).gain : 0;
    if (gain > most) { most = gain; top = m; }
  }
  return top;
}

/** The bait `mv` leaves, given the evaluation of the position after it: a tempting capture that
 *  isn't the engine's reply. Not a recapture, nor another way to take the same piece. */
function baitOf(mv, evalAfter) {
  const reply = evalAfter.lines[0]?.pv?.[0];
  if (!reply) return null;
  const m = temptingCapture(mv.fenAfter);
  if (!m || m.to === reply.slice(2, 4)) return null;
  const traded = !!new Board(mv.fenBefore).pieceAt(mv.to);
  return traded && m.to === mv.to ? null : m;
}

/** Plies (1-based) of the moves that may set a trap which hasn't been searched yet. */
export function possibleTraps(game, review, evals) {
  return review.moves
    .filter((m) => (m.classification === 'good' || m.classification === 'inaccuracy')
      && evals[m.ply]?.bait === undefined && baitOf(game.moves[m.ply - 1], evals[m.ply]))
    .map((m) => m.ply);
}

/** Search what happens when the bait of move `ply` is taken. Resolves with a copy of `evals`
 *  where evals[ply].bait = {uci, san, score, refutation}. */
export async function tryBait(engine, game, evals, ply, { depth = 18, signal } = {}) {
  const mv = game.moves[ply - 1];
  const m = baitOf(mv, evals[ply]);
  const b = new Board(mv.fenAfter);
  b.move(m.uci);
  const entry = await evalPosition(engine, b.fen(), { depth, movetime: MOVE_TIME, signal });
  const out = evals.slice();
  out[ply] = { ...evals[ply], bait: { uci: m.uci, san: m.san, score: entry.score ?? entry.lines[0].score,
    refutation: entry.lines[0]?.pvSan?.[0] ?? null } };
  return out;
}
