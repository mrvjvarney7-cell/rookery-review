// score.js - engine scores: what they look like, winning chances, verdicts and display text.

import { SIDE } from '../chess/words.js';

/** @typedef {'w'|'b'} Color */
/**
 * A score from White's point of view:
 *   {cp}            centipawns
 *   {mate: n}       White mates in n (n > 0), or is mated in -n (n < 0)
 *   {mate: 0, winner} the game has ended in checkmate; a finished draw is {cp: 0}
 * @typedef {{cp: number} | {mate: number, winner?: Color}} Score
 */

export const isMateScore = (s) => typeof s?.mate === 'number';

/** Who is mating ('w' | 'b'), for any mate score; null otherwise. */
export function mateWinner(s) {
  if (!isMateScore(s)) return null;
  if (s.mate === 0) return s.winner ?? null;
  return s.mate > 0 ? 'w' : 'b';
}

/** Half-moves until mate with `turn` ('w' | 'b') to move, 0 once it is mate; null without one. */
export function pliesToMate(s, turn) {
  if (!isMateScore(s)) return null;
  if (s.mate === 0) return 0;
  return 2 * Math.abs(s.mate) - (mateWinner(s) === turn ? 1 : 0);
}

/** White's winning chances (0-100) for a centipawn score (Lichess's curve). */
export function cpToWin(cp) {
  const c = Math.max(-1000, Math.min(1000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

/** White's winning chances (0-100) for a score; 50 when there is none. */
export function winPct(score) {
  if (!score) return 50;
  if (isMateScore(score)) {
    const w = mateWinner(score);
    return w === 'w' ? 100 : w === 'b' ? 0 : 50;
  }
  return cpToWin(score.cp || 0);
}

/** Winning chances for `color` from White's. */
export const povWin = (w, color) => (color === 'w' ? w : 100 - w);

/** The score of a finished game (no legal moves): checkmate or stalemate. Null while play goes on. */
export function terminalScore(board) {
  if (board.legalMoves({ san: false }).length) return null;
  return board.inCheck() ? { mate: 0, winner: board.turn === 'w' ? 'b' : 'w' } : { cp: 0 };
}

/** "+1.25", "-0.40", "M3", "-M2", "1-0". */
export function formatScore(score) {
  if (!score) return '';
  if (isMateScore(score)) {
    if (score.mate === 0) return score.winner === 'w' ? '1-0' : score.winner === 'b' ? '0-1' : '#';
    return score.mate > 0 ? `M${score.mate}` : `-M${-score.mate}`;
  }
  const v = (score.cp || 0) / 100;
  return (v >= 0 ? '+' : '') + v.toFixed(2);
}

/** Short unsigned text for the evaluation bar: "1.3", "12", "M3", "1-0". */
export function formatBarScore(score) {
  if (!score) return '';
  if (isMateScore(score)) return score.mate === 0 ? formatScore(score).replace('#', '') : `M${Math.abs(score.mate)}`;
  const v = Math.abs((score.cp || 0) / 100);
  return v >= 10 ? v.toFixed(0) : v.toFixed(1);
}

/** How good a score is, in words: {side, level 0 (equal) .. 4 (mate), text}. */
export function verdictOf(score) {
  if (!score) return { side: null, level: 0, text: 'Waiting for the engine' };
  if (isMateScore(score)) {
    const side = mateWinner(score);
    if (score.mate === 0) return { side, level: 4, text: side ? `${SIDE[side]} has won` : 'The game is over' };
    return { side, level: 4, text: `${SIDE[side]} is winning: mate in ${Math.abs(score.mate)}` };
  }
  const cp = score.cp || 0, a = Math.abs(cp), side = cp > 0 ? 'w' : 'b';
  if (a < 35) return { side: null, level: 0, text: 'The position is about equal' };
  if (a < 90) return { side, level: 1, text: `${SIDE[side]} is slightly better` };
  if (a < 200) return { side, level: 2, text: `${SIDE[side]} is clearly better` };
  return { side, level: 3, text: `${SIDE[side]} is winning` };
}
