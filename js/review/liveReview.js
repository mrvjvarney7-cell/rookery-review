// liveReview.js - the review of a game that is still being played (play mode): the moves the
// engine has checked so far are classified, the rest wait. Pure functions; no DOM or engine.

import { Board } from '../chess/chess.js';
import { reviewGame } from './analysis.js';

/** The empty game that starts at `startFen`, in parsePgn's shape. */
export function newGame(startFen) {
  return { headers: {}, startFen, result: new Board(startFen).outcome()?.result ?? '*', moves: [] };
}

/** `game` cut to its first `n` moves and continued with the moves `ucis`. */
export function withMoves(game, n, ucis = []) {
  const moves = game.moves.slice(0, n);
  const board = new Board(n ? moves[n - 1].fenAfter : game.startFen);
  for (const uci of ucis) {
    const fenBefore = board.fen(), color = board.turn;
    const mv = board.move(uci);
    if (!mv) throw new Error(`Illegal move '${uci}'`);
    moves.push({ ply: moves.length + 1, san: mv.san, uci: mv.uci, color, from: mv.from, to: mv.to,
      fenBefore, fenAfter: board.fen() });
  }
  return { ...game, moves, result: board.outcome()?.result ?? '*' };
}

/** How many of the game's first moves can be classified: those whose positions before and
 *  after have both been evaluated (evals[i] = position i). */
export function checkedMoves(game, evals) {
  let n = 0;
  while (n < game.moves.length && evals[n] && evals[n + 1]) n++;
  return n;
}

/** reviewGame()'s Review of the moves checked so far. Every move of the game is listed; the
 *  ones still waiting have classification null, and unevaluated positions have score null. */
export function reviewSoFar(game, evals) {
  const n = checkedMoves(game, evals);
  const review = reviewGame({ ...game, moves: game.moves.slice(0, n) }, evals.slice(0, n + 1));
  const waiting = game.moves.slice(n).map((m) => ({ ply: m.ply, san: m.san, uci: m.uci, color: m.color,
    classification: null, scoreBefore: null, scoreAfter: null, accuracy: null, bestUci: null, bestSan: null,
    bestPvSan: [], opening: null, comment: '' }));
  if (!evals[0]) { review.scores[0] = null; review.graph[0] = null; }
  const pad = (xs) => [...xs, ...waiting.map(() => null)];
  const players = { ...review.players };
  for (const color of ['w', 'b']) {      // no accuracy or rating before the first checked move
    if (!review.moves.some((m) => m.color === color)) players[color] = { ...players[color], accuracy: null, rating: null };
  }
  return { ...review, players, moves: [...review.moves, ...waiting], scores: pad(review.scores), graph: pad(review.graph) };
}
