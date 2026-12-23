// analysis.js - move classification, accuracy and game rating for a reviewed game.
//
//   reviewGame(game, evals) -> Review
//
// `game` comes from parsePgn (pgn.js); evals[i] from runReview (engine.js) describes position i,
// the position before ply i+1: {lines: [{score, pv, pvSan}], best first} or, for a finished
// game, {lines: [], terminal, score}. It may also carry the bait found by traps.js.
//
// Conventions
//   * Scores are White's point of view (score.js); every judgement is made from the mover's.
//   * The best line of position i is the value of the best move; the eval of position i+1 is
//     the value of the move actually played. If the played move is the engine's best (same
//     UCI) its loss is 0 (avoids depth noise between positions); if it is the engine's 2nd
//     line, that line's score (same search) is used for the loss.
//   * "loss <= 0" for `best` is read as loss <= 0.002 (0.2 win-percentage points), so that
//     rounding noise between two separate searches doesn't turn best moves into "excellent".
//   * Book and forced moves count as loss 0 (accuracy 100).

import { Board, PIECE_VALUE } from '../chess/chess.js';
import { sanLine } from '../chess/pgn.js';
import { bookName, isBook } from './openings.js';
import { CLASSES } from './classes.js';
import { winPct, povWin, mateWinner, terminalScore } from '../engine/score.js';
import { exchangeInfo, pieceLeftEnPrise } from './exchange.js';
import { moveComment, moveFacts } from './comments.js';

/** @typedef {import('../engine/score.js').Score} Score */
/** @typedef {import('../engine/score.js').Color} Color */
/** @typedef {import('./classes.js').Classification} Classification */
/**
 * @typedef {object} ReviewMove
 * @property {number} ply
 * @property {string} san
 * @property {string} uci
 * @property {Color} color
 * @property {Classification} classification
 * @property {Score} scoreBefore
 * @property {Score} scoreAfter
 * @property {number} winBefore   White's win% before the move (0-100)
 * @property {number} winAfter    White's win% after the move
 * @property {number} accuracy    0-100
 * @property {string|null} bestUci
 * @property {string|null} bestSan
 * @property {string[]} bestPvSan  up to 6 moves
 * @property {string|null} opening name of the opening so far
 * @property {string} comment
 * @property {object|null} facts  what the move does, for RookieTV (moveFacts in comments.js)
 */
/** @typedef {{accuracy: number, rating: number, counts: Record<Classification, number>}} PlayerSummary */
/**
 * @typedef {object} Review
 * @property {ReviewMove[]} moves
 * @property {{w: PlayerSummary, b: PlayerSummary}} players
 * @property {string[]} finalPvSan  the engine's line from the final position, up to 6 moves
 * @property {Score[]} scores  per position 0..N (smoothed, see reviewGame)
 * @property {number[]} graph   White's win% per position 0..N
 * @property {string|null} opening
 */

const RANK_ORDER = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'];

/** Lichess move accuracy from the mover's win% drop. */
export function moveAccuracy(diff) {
  const a = 103.1668 * Math.exp(-0.04354 * Math.max(0, diff)) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

/** Mate distance for the mover (positive = mover mates, negative = mover gets mated), else null. */
function moverMate(score, color) {
  if (typeof score?.mate !== 'number' || score.mate === 0) return null;
  return color === 'w' ? score.mate : -score.mate;
}

function atWorst(cls, floor) {   // clamp cls so it is not worse than `floor`
  const i = RANK_ORDER.indexOf(cls), j = RANK_ORDER.indexOf(floor);
  return i > j ? floor : cls;
}

function classifyLoss(loss) {
  if (loss <= 0.002) return 'best';
  if (loss < 0.02) return 'excellent';
  if (loss < 0.05) return 'good';
  if (loss < 0.10) return 'inaccuracy';
  if (loss < 0.20) return 'mistake';
  return 'blunder';
}

const round2 = (x) => Math.round(x * 100) / 100;

// ------------------------------------------------------------------ position values
/** Score and White win% of every position 0..N. A missing eval takes the game-over score if
 *  the game ended there, else the previous position's.
 *
 *  Each position is searched separately to a fixed depth, so a shallow search can misjudge a
 *  position that the search one move later (which sees one ply further) gets right. When the
 *  played move was the engine's best, the position is worth exactly what the position after it
 *  is worth, so take the later (deeper) value, working backwards so it carries over runs of best
 *  moves. Mate scores of the same winner are kept (their move counts differ by design).
 *  rawGraph keeps the unsmoothed values for comparisons against the engine's own 2nd line. */
function positionValues(game, evals) {
  const moves = game.moves, N = moves.length;
  const fenAt = (i) => (i === 0 ? game.startFen : moves[i - 1].fenAfter);
  const scores = [], graph = [];
  for (let i = 0; i <= N; i++) {
    const e = evals[i];
    let s = e?.lines?.[0]?.score ?? e?.score ?? null;
    if (!s && i === N) s = terminalScore(new Board(fenAt(i)));
    if (!s) s = i > 0 ? scores[i - 1] : { cp: 0 };
    scores.push(s);
    graph.push(winPct(s));
  }
  const rawGraph = graph.slice();
  for (let i = N - 1; i >= 0; i--) {
    const l0 = evals[i]?.lines?.[0];
    if (!l0?.pv || l0.pv[0] !== moves[i].uci) continue;
    const w = mateWinner(scores[i + 1]);
    if (w && w === mateWinner(scores[i])) continue;
    scores[i] = scores[i + 1];
    graph[i] = graph[i + 1];
  }
  return { scores, graph, rawGraph };
}

/** Book flags and the opening name after each move: only from the standard start, and only
 *  while every move so far was book. */
function bookInfo(game) {
  let inBook = new Board(game.startFen).positionKey() === new Board().positionKey();
  let opening = null;
  const sans = [];
  return game.moves.map((mv) => {
    sans.push(mv.san);
    let book = false;
    if (inBook && isBook(sans)) {
      book = true;
      opening = bookName(sans) || opening;
    } else inBook = false;
    return { book, opening };
  });
}

// ------------------------------------------------------------------ classification
/** Obvious "only moves" that should not be called great: recaptures, captures that just
 *  restore the material balance or grab free material, and rescuing an attacked piece. */
function isObviousMove(before, mv, prevMove) {
  const color = before.turn;
  if (before.pieceAt(mv.to)) {
    if (prevMove && prevMove.to === mv.to) return true;               // recapture
    if (before.material(color) < 0) return true;                        // regaining material
    if (exchangeInfo(mv.fenBefore, mv.uci).gain >= 2) return true;      // grabbing a free piece
  }
  const p = before.pieceAt(mv.from);
  if (p && p[1] !== 'K' && p[1] !== 'P') {
    const att = before.attackers(mv.from, color === 'w' ? 'b' : 'w');
    if (att.length) {
      const minAtt = Math.min(...att.map((s) => PIECE_VALUE[before.pieceAt(s)[1]]));
      const defended = before.attackers(mv.from, color).length > 0;
      if (!defended || minAtt < PIECE_VALUE[p[1]]) return true;        // the piece was en prise
    }
  }
  return false;
}

/** Mates: keeping a forced mate on track is "best", a slower mate "excellent"; dropping the
 *  mate while staying completely winning (>= 97%) is at worst "good". */
function mateRule(x, c) {
  if (!(c.bestMate > 0) || c.playedIsBest) return;
  if (c.afterMate > 0) {
    x.cls = c.afterMate < c.bestMate ? 'best' : 'excellent';
    x.loss = x.cls === 'best' ? 0 : Math.min(x.loss, 0.01);
  } else if (c.ma >= 97) {
    x.cls = atWorst(x.cls, 'good');
    x.loss = Math.min(x.loss, 0.049);
  }
}

/** Miss: the opponent's last move handed over a big chance (>= 15 points of win%) and this
 *  move throws it away (loss >= 0.10). Mistakes become misses; blunders only when the mover
 *  ends up roughly where it was before the opponent's error. */
function missRule(x, c) {
  if (c.prevMover === null || x.loss < 0.10 || (x.cls !== 'mistake' && x.cls !== 'blunder')) return;
  if (c.mb - c.prevMover >= 15 && (x.cls === 'mistake' || c.ma >= c.prevMover - 5)) {
    x.cls = 'miss'; x.flag = 'miss';
  }
}

/** Great: the only good move (2nd line >= 0.15 worse) where it matters (the alternative isn't
 *  also totally winning and the mover isn't lost anyway), or the move that turns an equal or
 *  worse position into a winning one when the alternatives don't. Not in check, and never for
 *  obvious moves (recaptures, grabbing hanging material, rescuing an attacked piece). */
function greatRule(x, c) {
  if (x.cls !== 'best' || !c.playedIsBest || c.secondW === null || c.before.inCheck()) return;
  const gap = (c.rawMb - c.secondW) / 100;
  const matters = c.secondW < 97 && c.mb > 3;
  const turnsIt = (c.prevMover ?? 50) <= 55 && c.ma >= 80 && gap >= 0.10;
  if (matters && (gap >= 0.15 || turnsIt) && !isObviousMove(c.before, c.mv, c.prevMove)) x.cls = 'great';
}

/** Brilliant: a best/excellent/great move that sacrifices >= 2 points of material (static
 *  exchange), or the engine's best move when it leaves an attacked piece to be taken although
 *  it could have been saved; not already > 95% before (unless it is the only way to force mate), and still
 *  good after (>= 50%, or holding a slightly worse position without losing ground). */
function brilliantRule(x, c) {
  if (!['best', 'excellent', 'great'].includes(x.cls) || c.after.isStalemate()) return;
  const forcingMate = c.playedIsBest && c.afterMate > 0 && !c.secondMates;
  if ((c.mb < 95 || forcingMate) && (c.ma >= 50 || (c.ma >= 40 && c.ma >= c.mb - 1))) {
    const ex = exchangeInfo(c.mv.fenBefore, c.mv.uci);
    const left = ex.sacrifice < 2 && c.playedIsBest ? pieceLeftEnPrise(c.mv.fenBefore, c.mv.uci, ex) : null;
    if (ex.sacrifice >= 2 || left) { x.cls = 'brilliant'; x.flag = { sac: ex, left }; }
  }
}

/** Sly: a good move or an inaccuracy that sets a trap. Taking the material it leaves (the
 *  natural reply, searched by traps.js) costs the opponent >= 10 points of win%, and leaves the
 *  mover no worse than equal-ish and better off than the engine's own move would have. */
function slyRule(x, c) {
  if ((x.cls !== 'good' && x.cls !== 'inaccuracy') || !c.bait) return;
  const taken = povWin(winPct(c.bait.score), c.color);
  if (taken - c.ma >= 10 && taken > c.mb && taken >= 40) { x.cls = 'sly'; x.flag = { bait: c.bait }; }
}

/** Classification, loss (0-1) and a comment flag for one move. */
function classifyMove(c) {
  if (c.legalCount === 1) return { cls: 'forced', loss: 0, flag: null };
  if (c.book) return { cls: 'book', loss: 0, flag: null };
  if (c.deliversMate) return { cls: 'best', loss: 0, flag: 'mate' };
  const loss = c.playedIsBest ? 0 : Math.max(0, (c.mb - c.maLoss) / 100);
  const x = { cls: c.playedIsBest ? 'best' : classifyLoss(loss), loss, flag: null };
  mateRule(x, c);
  missRule(x, c);
  greatRule(x, c);
  brilliantRule(x, c);
  slyRule(x, c);
  return x;
}

// ------------------------------------------------------------------ main
/** @returns {Review} */
export function reviewGame(game, evals = []) {
  const moves = game.moves;
  const { scores, graph, rawGraph } = positionValues(game, evals);
  const book = bookInfo(game);
  const out = [], ctxs = [];

  moves.forEach((mv, idx) => {
    const before = new Board(mv.fenBefore), after = new Board(mv.fenAfter);
    const color = mv.color;
    const [best, second] = evals[idx]?.lines || [];
    const bestUci = best?.pv?.[0] ?? null;
    const bestPvSan = bestUci ? (best.pvSan?.length ? best.pvSan : sanLine(mv.fenBefore, best.pv)).slice(0, 6) : [];
    const playedIsBest = !!bestUci && mv.uci === bestUci;
    const ma = povWin(graph[idx + 1], color);
    const c = {
      mv, before, after, color, bait: evals[idx + 1]?.bait, opp: color === 'w' ? 'b' : 'w', playedIsBest, book: book[idx].book,
      legalCount: before.legalMoves({ san: false }).length,
      deliversMate: after.isCheckmate(),
      mb: povWin(graph[idx], color), ma, rawMb: povWin(rawGraph[idx], color),
      prevMover: idx > 0 ? povWin(graph[idx - 1], color) : null, prevMove: moves[idx - 1],
      // The value of the played move for the loss: the engine's 2nd line when it is that move.
      maLoss: !playedIsBest && second?.pv?.[0] === mv.uci && second.score ? povWin(winPct(second.score), color) : ma,
      secondW: second?.score ? povWin(winPct(second.score), color) : null,
      secondMates: moverMate(second?.score, color) > 0,
      bestMate: moverMate(scores[idx], color), afterMate: moverMate(scores[idx + 1], color),
    };
    const { cls, loss, flag } = classifyMove(c);
    ctxs.push({ ...c, flag });
    out.push({
      ply: mv.ply, san: mv.san, uci: mv.uci, color,
      classification: cls,
      scoreBefore: scores[idx], scoreAfter: scores[idx + 1],
      winBefore: round2(graph[idx]), winAfter: round2(graph[idx + 1]),
      accuracy: round2(moveAccuracy(loss * 100)),
      bestUci, bestSan: bestPvSan[0] ?? null, bestPvSan,
      opening: book[idx].opening,
      comment: '',
    });
  });

  // Comments and facts need the opponent's best reply, from the next position's eval.
  out.forEach((r, idx) => {
    r.comment = moveComment(r, ctxs[idx], moves[idx], evals[idx + 1]);
    r.facts = moveFacts(r, ctxs[idx], moves[idx], evals[idx + 1]);
  });

  const players = { w: playerSummary(out, graph, 'w'), b: playerSummary(out, graph, 'b') };
  const opening = book.length ? book[book.length - 1].opening : null;
  const last = moves.length ? evals[moves.length]?.lines?.[0] : null;
  const finalPvSan = last?.pv?.length ? (last.pvSan?.length ? last.pvSan : sanLine(moves[moves.length - 1].fenAfter, last.pv)).slice(0, 6) : [];
  return { moves: out, players, scores, graph: graph.map(round2), opening, finalPvSan };
}

// ------------------------------------------------------------------ accuracy / rating
function stdDev(xs) {
  if (!xs.length) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) * (b - m), 0) / xs.length);
}

/** Lichess-style volatility weights, one per move: std-dev of win% over sliding windows of
 *  size clamp(positions/10, 2, 8) (first window repeated to align), clamped to 0.5..12. */
export function volatilityWeights(graph) {
  const nMoves = graph.length - 1;
  if (nMoves <= 0) return [];
  const ws = Math.min(Math.max(2, Math.min(8, Math.floor(graph.length / 10))), graph.length);
  const windows = [];
  for (let i = 0; i < ws - 2; i++) windows.push(graph.slice(0, ws));
  for (let i = 0; i + ws <= graph.length; i++) windows.push(graph.slice(i, i + ws));
  const weights = windows.map((w) => Math.max(0.5, Math.min(12, stdDev(w))));
  while (weights.length < nMoves) weights.push(weights[weights.length - 1] ?? 1);
  return weights.slice(0, nMoves);
}

/** Mean of the volatility-weighted mean and the harmonic mean of move accuracies. */
export function gameAccuracy(accs, weights) {
  if (!accs.length) return 100;
  let ws = 0, wsum = 0;
  accs.forEach((a, i) => { const w = weights[i] ?? 1; ws += a * w; wsum += w; });
  const weighted = wsum ? ws / wsum : 0;
  const harmonic = accs.length / accs.reduce((s, a) => s + 1 / Math.max(a, 1), 0);
  return (weighted + harmonic) / 2;
}

/* Rating heuristic (an estimate, not a measurement):
 *   accuracy → base rating by linear interpolation through
 *     0→100, 30→250, 50→450, 60→800, 70→1200, 80→1700, 85→2000, 90→2300, 95→2700,
 *     98→3000, 100→3200
 *   then +50 per brilliant, +15 per great, −25 per blunder, −10 per mistake/miss (nudge
 *   capped at ±150); short games (< 10 own moves) are pulled halfway toward 1500 because a
 *   handful of moves says little. Clamped to 100..3200. */
const RATING_POINTS = [[0, 100], [30, 250], [50, 450], [60, 800], [70, 1200], [80, 1700],
  [85, 2000], [90, 2300], [95, 2700], [98, 3000], [100, 3200]];

export function estimateRating(accuracy, counts, nMoves) {
  let base = RATING_POINTS[RATING_POINTS.length - 1][1];
  for (let i = 1; i < RATING_POINTS.length; i++) {
    const [a1, r1] = RATING_POINTS[i];
    if (accuracy <= a1) {
      const [a0, r0] = RATING_POINTS[i - 1];
      base = r0 + (r1 - r0) * (accuracy - a0) / (a1 - a0);
      break;
    }
  }
  const c = counts || {};
  let nudge = 50 * (c.brilliant || 0) + 15 * (c.great || 0) - 25 * (c.blunder || 0)
    - 10 * ((c.mistake || 0) + (c.miss || 0));
  nudge = Math.max(-150, Math.min(150, nudge));
  let r = base + nudge;
  if (nMoves < 10) r = (r + 1500) / 2;
  return Math.round(Math.max(100, Math.min(3200, r)));
}

/** @returns {PlayerSummary} */
function playerSummary(recs, graph, color) {
  const weights = volatilityWeights(graph);
  const accs = [], ws = [];
  const counts = Object.fromEntries(CLASSES.map((c) => [c, 0]));
  recs.forEach((r, i) => {
    if (r.color !== color) return;
    accs.push(r.accuracy);
    ws.push(weights[i] ?? 1);
    counts[r.classification]++;
  });
  const accuracy = round2(gameAccuracy(accs, ws));
  return { accuracy, rating: estimateRating(accuracy, counts, accs.length), counts };
}
