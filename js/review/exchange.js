// exchange.js - what a move does to material once the obvious captures are played out
// (a static exchange evaluation over the whole board, without checks or mates).

import { Board, PIECE_VALUE } from '../chess/chess.js';

/** Captures and queen promotions, most valuable victim first. */
function captureMoves(b) {
  const caps = b.legalMoves({ san: false }).filter((m) => m.captured || m.promotion === 'q');
  const mvv = (m) => (m.captured ? PIECE_VALUE[m.captured] : 0) * 10 - PIECE_VALUE[m.piece];
  return caps.sort((x, y) => mvv(y) - mvv(x));
}

/** Capture-only search with stand-pat: the material the side to move can secure. */
function qsearch(b, alpha, beta, depth, budget) {
  const stand = b.material(b.turn);
  if (depth <= 0 || budget.n <= 0) return stand;
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  for (const m of captureMoves(b)) {
    if (--budget.n <= 0) break;
    b.move(m.uci);
    const s = -qsearch(b, -beta, -alpha, depth - 1, budget);
    b.undo();
    if (s > alpha) { alpha = s; if (alpha >= beta) break; }
  }
  return alpha;
}

const bestExchange = (b) => qsearch(b, -1000, 1000, 8, { n: 4000 });

/** Material consequences of playing `uci` from `fenBefore` (all in pawns, mover's view):
 *  lossAfter: how much material the mover ends up short vs. before, if the opponent then
 *             grabs whatever it can by exchanges;
 *  lossNull:  the same measure if the mover had passed (material that was already en prise);
 *  sacrifice: lossAfter - max(0, lossNull) - material newly offered by this move;
 *  gain:      -lossAfter (net material won by the move when positive). */
export function exchangeInfo(fenBefore, uci) {
  const b = new Board(fenBefore);
  const mover = b.turn;
  const matBefore = b.material(mover);
  let lossNull = 0;
  if (!b.inCheck()) {
    const f = fenBefore.trim().split(/\s+/);
    f[1] = mover === 'w' ? 'b' : 'w';
    f[3] = '-';
    // Passing is not a legal move, so the flipped position can be illegal (the mover's
    // king attacked with the opponent to move). Then nothing is "already en prise".
    try {
      lossNull = matBefore + bestExchange(new Board(f.join(' ')));
    } catch { lossNull = 0; }
  }
  if (!b.move(uci)) return { lossAfter: 0, lossNull, sacrifice: 0, gain: 0 };
  const lossAfter = matBefore + bestExchange(b);
  return { lossAfter, lossNull, sacrifice: lossAfter - Math.max(0, lossNull), gain: -lossAfter };
}

/** Material the mover ends up short after `uci`, if the opponent then grabs what it can. */
function lossAfterMove(b, uci) {
  const before = b.material(b.turn);
  b.move(uci);
  const loss = before + bestExchange(b);
  b.undo();
  return loss;
}

/** The mover's piece the opponent wins most by taking after `uci`, as {sq, type}, or null. */
function offeredPiece(b, uci) {
  b.move(uci);
  let top = null, most = b.material(b.turn);
  for (const m of captureMoves(b)) {
    if (!m.captured) continue;
    b.move(m.uci);
    const won = -bestExchange(b);
    b.undo();
    if (won > most) { most = won; top = { sq: m.to, type: m.captured }; }
  }
  b.undo();
  return top;
}

/** A threat ignored on purpose: material worth >= 2 was already en prise, `uci` still lets it
 *  be taken, and another move would have saved it. `ex` is exchangeInfo of the same move.
 *  Returns the piece left to be taken as {sq, type}, or null if this is no such move. */
export function pieceLeftEnPrise(fenBefore, uci, ex) {
  if (ex.lossNull < 2 || ex.lossAfter < 2) return null;
  const b = new Board(fenBefore);
  const savable = b.legalMoves({ san: false }).some((m) => m.uci !== uci && lossAfterMove(b, m.uci) < 1);
  return savable ? offeredPiece(b, uci) : null;
}
