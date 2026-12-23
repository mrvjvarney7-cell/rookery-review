// position.js - where the review is: the shown position, the side line being explored and
// the score of each position. Pure functions over the app state S; no DOM.
//
// S.game is parsePgn's game, S.review reviewGame's Review, S.evals the scores so far while a
// review runs, S.ply the game position shown (0 = start), and S.explore a side line:
// {branch: ply it leaves the game at, line: [{fen, san, uci, from, to, review}], idx: moves shown}.

import { Board, STARTPOS } from '../chess/chess.js';
import { terminalScore } from '../engine/score.js';

/** The per-game part of the state, as it is before a game is loaded. */
export function initialGameState() {
  return { game: null, review: null, evals: [], ply: 0, explore: null, hoverArrow: null, barScore: null };
}

export const isExploring = (S) => !!(S.explore && S.explore.idx > 0);
export const totalPlies = (S) => (S.game ? S.game.moves.length : 0);

/** The game position at `ply` (0 = start). */
export const fenAtPly = (game, ply) => (ply === 0 ? game.startFen : game.moves[ply - 1].fenAfter);

/** The game ply the shown position belongs to (a side line counts as its branch point). */
export const cursorPly = (S) => (isExploring(S) ? S.explore.branch : S.ply);

export function currentFen(S) {
  if (isExploring(S)) return S.explore.line[S.explore.idx - 1].fen;
  return S.game ? fenAtPly(S.game, S.ply) : STARTPOS;
}

/** The move that led to the shown position: {from, to, san, uci, fenBefore, cls} (cls null
 *  until the move is classified), or null at the start. */
export function lastMove(S) {
  if (isExploring(S)) {
    const ex = S.explore, m = ex.line[ex.idx - 1];
    const fenBefore = ex.idx > 1 ? ex.line[ex.idx - 2].fen : fenAtPly(S.game, ex.branch);
    return { from: m.from, to: m.to, san: m.san, uci: m.uci, fenBefore, cls: m.review?.classification ?? null };
  }
  if (!S.game || S.ply === 0) return null;
  const m = S.game.moves[S.ply - 1];
  return { from: m.from, to: m.to, san: m.san, uci: m.uci, fenBefore: m.fenBefore, cls: S.review?.moves[S.ply - 1]?.classification ?? null };
}

/** Score of game position i: the review's once it exists, else the one streamed so far. */
export const scoreAt = (S, i) => (S.review ? S.review.scores[i] : S.evals[i] || null);

let lastTerminal = { fen: null, score: null };
/** terminalScore() of a FEN, remembering the last answer (several views ask per render). */
export function terminalAt(fen) {
  if (lastTerminal.fen !== fen) lastTerminal = { fen, score: terminalScore(new Board(fen)) };
  return lastTerminal.score;
}

/**
 * Add a move played from the shown position. Following the game's next move steps along the
 * game; otherwise the move starts or extends a side line (re-playing the side line's next
 * move just steps along it, anything else cuts the line there).
 */
export function pushLine(S, entry) {
  if (!isExploring(S)) {
    const nextMove = S.game.moves[S.ply];
    if (nextMove && nextMove.uci === entry.uci) { S.explore = null; S.ply++; return; }
    S.explore = { branch: S.ply, line: [], idx: 0 };
  }
  const ex = S.explore;
  if (ex.idx < ex.line.length && ex.line[ex.idx].uci === entry.uci) ex.idx++;
  else { ex.line.length = ex.idx; ex.line.push(entry); ex.idx++; }
}

/** Name and rating of a player from PGN headers. */
const START_COUNT = { P: 8, N: 2, B: 2, R: 2, Q: 1 };

/** What `color` has taken, as piece letters, cheapest first: "PPN". Counted from the board, so
 *  it is right in side lines too; a pawn that promoted is not a pawn taken. */
export function takenBy(color, fen, startFen) {
  const count = (f) => {
    const n = {};
    for (const ch of f.split(' ')[0]) if (/[a-z]/i.test(ch) && (ch === ch.toUpperCase()) === (color === 'b')) n[ch.toUpperCase()] = (n[ch.toUpperCase()] ?? 0) + 1;
    return n;
  };
  const had = startFen ? count(startFen) : START_COUNT, has = count(fen);
  let promoted = 0, out = '';
  for (const t of 'NBRQ') {
    const gone = (had[t] ?? 0) - (has[t] ?? 0);
    if (gone < 0) promoted -= gone;
    out += t.repeat(Math.max(0, gone));
  }
  return 'P'.repeat(Math.max(0, (had.P ?? 0) - (has.P ?? 0) - promoted)) + out;
}

export function playerInfo(headers, color) {
  const h = headers || {};
  let name = color === 'w' ? h.White : h.Black;
  if (!name || name === '?') name = color === 'w' ? 'White' : 'Black';
  const elo = color === 'w' ? h.WhiteElo : h.BlackElo;
  return { name, elo: elo && elo !== '?' && elo !== '-' ? elo : '' };
}
