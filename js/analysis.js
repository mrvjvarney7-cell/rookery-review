// analysis.js — move classification, accuracy, rating and coach comments (agent B).
//
//   reviewGame(game, evals) -> Review      (contract: SPEC.md, "analysis.js contract")
//
// Conventions
//   * Scores arrive White POV ({cp} | {mate}); every judgement is made from the mover's POV.
//   * Position i = before ply i+1. The best line of position i is the value of the best move;
//     the eval of position i+1 is the value of the move actually played. If the played move
//     is the engine's best (same UCI), its loss is 0 (avoids depth noise between positions).
//     If it is the engine's 2nd line, that line's score (same search) is used for the loss.
//   * "loss <= 0" for `best` is read as loss <= 0.002 (0.2 win-percentage points), so that
//     rounding noise between two separate searches doesn't turn best moves into "excellent".
//   * Book and forced moves count as loss 0 (accuracy 100).
//   * Checkmate positions get score {mate: 0, winner: 'white'|'black'} (the extra `winner`
//     key only appears with mate 0, so the frontend can tell who won); stalemate/draw {cp: 0}.

import { Board, STARTPOS, sanLine } from './chess.js';
import { bookName, isBook } from './openings.js';

export const CLASSES = ['brilliant', 'great', 'best', 'excellent', 'good', 'book',
  'inaccuracy', 'mistake', 'miss', 'blunder', 'forced'];

const VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
const PIECE_NAME = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
const RANK_ORDER = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'];

// ------------------------------------------------------------------ win% / accuracy
export function cpToWin(cp) {
  const c = Math.max(-1000, Math.min(1000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

/** White win% for a Score. `fen` is only needed for {mate: 0} without `winner`. */
export function winPct(score, fen) {
  if (!score) return 50;
  if (typeof score.mate === 'number') {
    if (score.mate > 0) return 100;
    if (score.mate < 0) return 0;
    if (score.winner === 'white') return 100;
    if (score.winner === 'black') return 0;
    if (fen) {
      try {
        const b = new Board(fen);
        if (b.isCheckmate()) return b.turn === 'w' ? 0 : 100;
      } catch { /* ignore */ }
    }
    return 50;
  }
  return cpToWin(typeof score.cp === 'number' ? score.cp : 0);
}

/** Lichess move accuracy from the mover's win% drop. */
export function moveAccuracy(diff) {
  const a = 103.1668 * Math.exp(-0.04354 * Math.max(0, diff)) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

const povWin = (w, color) => (color === 'w' ? w : 100 - w);

/** Mate distance for the mover (positive = mover mates, negative = mover gets mated), else null. */
function moverMate(score, color) {
  if (!score || typeof score.mate !== 'number' || score.mate === 0) return null;
  return color === 'w' ? score.mate : -score.mate;
}

// ------------------------------------------------------------------ material / exchanges
const INT_VALUE = [0, 1, 3, 3, 5, 9, 0];
const TYPE_INDEX = { P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6 };

function pieceList(b) {
  // Fast path on chess.js internals (sq: +type White / -type Black, P1..K6); public fallback.
  if (Array.isArray(b.sq) && b.sq.length === 64) return b.sq;
  const out = new Array(64).fill(0);
  const rows = b.board();                      // rank 8 -> 1
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = rows[r][f];
    if (p) out[(7 - r) * 8 + f] = (p[0] === 'w' ? 1 : -1) * TYPE_INDEX[p[1]];
  }
  return out;
}

/** Material balance from `color`'s point of view (P1 N3 B3 R5 Q9). */
export function material(b, color) {
  let s = 0;
  for (const p of pieceList(b)) if (p) s += p > 0 ? INT_VALUE[p] : -INT_VALUE[-p];
  return color === 'w' ? s : -s;
}

function captureMoves(b) {
  let moves;
  if (typeof b._legal === 'function' && typeof b._moveObj === 'function') {
    moves = b._legal().map((m) => b._moveObj(m, ''));       // skip SAN generation
  } else {
    moves = b.legalMoves();
  }
  const caps = moves.filter((m) => m.captured || m.promotion === 'q');
  const mvv = (m) => (m.captured ? VALUE[m.captured.toUpperCase()] : 0) * 10 - VALUE[m.piece];
  caps.sort((x, y) => mvv(y) - mvv(x));
  return caps;
}

/** Capture-only search with stand-pat: the material the side to move can secure by
 *  exchanges (a static exchange evaluation over the whole board, no checks or mates). */
function qsearch(b, alpha, beta, depth, budget) {
  const stand = material(b, b.turn);
  if (depth <= 0 || budget.n <= 0) return stand;
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  for (const m of captureMoves(b)) {
    if (--budget.n <= 0) break;
    if (!b.move(m.uci)) continue;
    const s = -qsearch(b, -beta, -alpha, depth - 1, budget);
    b.undo();
    if (s > alpha) { alpha = s; if (alpha >= beta) break; }
  }
  return alpha;
}

function bestExchange(b) { return qsearch(b, -1000, 1000, 8, { n: 4000 }); }

/** Material consequences of playing `uci` from `fenBefore` (all in pawns, mover POV):
 *  lossAfter: how much material the mover ends up short vs. before, if the opponent then
 *             grabs whatever it can by exchanges;
 *  lossNull:  the same measure if the mover had passed (material that was already en prise);
 *  sacrifice: lossAfter - max(0, lossNull) — material newly offered by this move;
 *  gain:      -lossAfter (net material won by the move when positive). */
export function exchangeInfo(fenBefore, uci) {
  const b = new Board(fenBefore);
  const mover = b.turn;
  const matBefore = material(b, mover);
  let lossNull = 0;
  if (!b.inCheck()) {
    const f = fenBefore.trim().split(/\s+/);
    f[1] = mover === 'w' ? 'b' : 'w';
    f[3] = '-';
    try {
      lossNull = matBefore + bestExchange(new Board(f.join(' ')));
    } catch { lossNull = 0; }
  }
  if (!b.move(uci)) return { lossAfter: 0, lossNull, sacrifice: 0, gain: 0 };
  const lossAfter = matBefore + bestExchange(b);
  return { lossAfter, lossNull, sacrifice: lossAfter - Math.max(0, lossNull), gain: -lossAfter };
}

// ------------------------------------------------------------------ helpers
function scoreOf(entry) {
  if (!entry) return null;
  if (entry.lines && entry.lines.length && entry.lines[0].score) return entry.lines[0].score;
  if (entry.terminal) {
    const r = entry.terminal.result;
    if (r === '1-0') return { mate: 0, winner: 'white' };
    if (r === '0-1') return { mate: 0, winner: 'black' };
    return { cp: 0 };
  }
  return null;
}

function isStandardStart(fen) {
  try { return new Board(fen || STARTPOS).positionKey() === new Board(STARTPOS).positionKey(); } catch { return false; }
}

function pick(list, seed) { return list[Math.abs(seed) % list.length]; }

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

const sideName = (c) => (c === 'w' ? 'White' : 'Black');
function round2(x) { return Math.round(x * 100) / 100; }

// ------------------------------------------------------------------ main
export function reviewGame(game, evals) {
  evals = evals || [];
  const moves = game.moves || [];
  const N = moves.length;
  const startFen = game.startFen || STARTPOS;
  const fenAt = (i) => (i === 0 ? (moves[0] ? moves[0].fenBefore : startFen) : moves[i - 1].fenAfter);

  // Scores and White win% for positions 0..N.
  const scores = [];
  const graph = [];
  for (let i = 0; i <= N; i++) {
    let s = scoreOf(evals[i]);
    if (!s && i === N && N > 0) {
      try {      // no final eval: derive it from the board if the game ended there
        const oc = new Board(fenAt(i)).outcome();
        if (oc) s = oc.result === '1-0' ? { mate: 0, winner: 'white' } : oc.result === '0-1' ? { mate: 0, winner: 'black' } : { cp: 0 };
      } catch { /* ignore */ }
    }
    if (!s) s = i > 0 ? scores[i - 1] : { cp: 0 };
    scores.push(s);
    graph.push(winPct(s, fenAt(i)));
  }

  // Each position is searched separately to a fixed depth, so a shallow search can misjudge a
  // position that the search one move later (which sees one ply further) gets right. When the
  // played move was the engine's best, the position is worth exactly what the position after
  // it is worth, so take the later (deeper) value, working backwards so it carries over runs of
  // best moves. Mate scores of the same winner are kept (their move counts differ by design).
  // rawGraph keeps the unsmoothed values for comparisons against the engine's own 2nd line.
  const rawGraph = graph.slice();
  for (let i = N - 1; i >= 0; i--) {
    const l0 = evals[i] && evals[i].lines && evals[i].lines[0];
    if (!l0 || !l0.pv || l0.pv[0] !== moves[i].uci) continue;
    const a = scores[i + 1], b = scores[i];
    if (!a) continue;
    const mateWinner = (s) => (s.mate == null ? null : s.mate === 0 ? s.winner : s.mate > 0 ? 'white' : 'black');
    if (mateWinner(a) && mateWinner(a) === mateWinner(b)) continue;
    scores[i] = a;
    graph[i] = graph[i + 1];
  }

  const standard = isStandardStart(startFen);
  const sans = [];
  let inBook = standard;
  let openingName = null;
  const out = [];

  for (let idx = 0; idx < N; idx++) {
    const mv = moves[idx];
    const before = new Board(mv.fenBefore);
    const color = mv.color || before.turn;
    const opp = color === 'w' ? 'b' : 'w';
    const legalCount = before.legalMoves().length;
    const lines0 = (evals[idx] && evals[idx].lines) || [];
    const best = lines0[0] || null;
    const second = lines0[1] || null;
    const bestUci = best && best.pv && best.pv.length ? best.pv[0] : null;
    let bestPvSan = [];
    if (bestUci) bestPvSan = (best.pvSan && best.pvSan.length ? best.pvSan : sanLine(mv.fenBefore, best.pv)).slice(0, 6);
    const bestSan = bestPvSan[0] || (bestUci ? (sanLine(mv.fenBefore, [bestUci])[0] || null) : null);

    const scoreBefore = scores[idx];
    const scoreAfter = scores[idx + 1];
    const winBefore = graph[idx];
    const winAfter = graph[idx + 1];
    const mb = povWin(winBefore, color);
    const ma = povWin(winAfter, color);
    const playedIsBest = !!bestUci && mv.uci === bestUci;

    let after = null;
    try { after = new Board(mv.fenAfter); } catch { /* ignore */ }
    const deliversMate = !!after && after.isCheckmate();

    // Value of the played move used for the loss.
    let maLoss = ma;
    if (!playedIsBest && second && second.pv && second.pv[0] === mv.uci && second.score) {
      maLoss = povWin(winPct(second.score), color);
    }
    let loss = playedIsBest || deliversMate ? 0 : Math.max(0, (mb - maLoss) / 100);

    // Opening book: only from the standard start, only while every move so far was book.
    sans.push(mv.san);
    let bookMove = false;
    if (inBook) {
      if (isBook(sans)) {
        bookMove = true;
        const n = bookName(sans);
        if (n) openingName = n;
      } else {
        inBook = false;
      }
    }

    let cls;
    let flag = null;   // extra info for the comment
    const bestMate = moverMate(scoreBefore, color);
    const afterMate = moverMate(scoreAfter, color);

    if (legalCount === 1) {
      cls = 'forced'; loss = 0;
    } else if (bookMove) {
      cls = 'book'; loss = 0;
    } else if (deliversMate) {
      cls = 'best'; flag = 'mate';
    } else {
      cls = playedIsBest ? 'best' : classifyLoss(loss);

      // Mates: keeping a forced mate on track is "best", a slower mate "excellent"; dropping
      // the mate while staying completely winning (>= 97%) is at worst "good".
      if (bestMate !== null && bestMate > 0 && !playedIsBest) {
        if (afterMate !== null && afterMate > 0) {
          cls = afterMate < bestMate ? 'best' : 'excellent';
          loss = cls === 'best' ? 0 : Math.min(loss, 0.01);
        } else if (ma >= 97) {
          cls = atWorst(cls, 'good');
          loss = Math.min(loss, 0.049);
        }
      }

      // Miss: the opponent's last move handed over a big chance (>= 15 points of win%) and
      // this move throws it away (loss >= 0.10). Mistakes become misses; blunders only when
      // the mover ends up roughly where it was before the opponent's error (otherwise it
      // also ruined the position and stays a blunder).
      if (idx > 0 && loss >= 0.10 && (cls === 'mistake' || cls === 'blunder')) {
        const prevMover = povWin(graph[idx - 1], color);
        if (mb - prevMover >= 15 && (cls === 'mistake' || ma >= prevMover - 5)) {
          cls = 'miss'; flag = 'miss';
        }
      }

      // Great: the only good move (2nd line >= 0.15 worse) where it matters (the alternative
      // isn't also totally winning and the mover isn't lost anyway), or the move that turns an
      // equal/worse position into a winning one when the alternatives don't. Not in check, and
      // never for obvious moves (recaptures, grabbing hanging material, rescuing an attacked piece).
      if (cls === 'best' && playedIsBest && second && second.score && !before.inCheck()) {
        const secondW = povWin(winPct(second.score), color);
        const gap = (povWin(rawGraph[idx], color) - secondW) / 100;   // same search as 2nd line
        const matters = secondW < 97 && mb > 3;
        const prevMover = idx > 0 ? povWin(graph[idx - 1], color) : 50;
        const turnsIt = prevMover <= 55 && ma >= 80 && gap >= 0.10;
        if (matters && (gap >= 0.15 || turnsIt) && !isObviousMove(before, mv, moves[idx - 1])) {
          cls = 'great';
        }
      }

      // Brilliant: a best/excellent move that sacrifices >= 2 points of material (by static
      // exchange), not already > 95% before, still good after (>= 50%, or holding a slightly
      // worse position without losing ground).
      // Exception to the 95% rule: a sacrifice that is the only way to force mate.
      const matesAfter = scoreAfter && scoreAfter.mate != null && scoreAfter.mate !== 0 &&
        (scoreAfter.mate > 0) === (color === 'w');
      const secondMates = second && second.score && second.score.mate != null &&
        (second.score.mate > 0) === (color === 'w');
      const forcingMate = playedIsBest && matesAfter && !secondMates;
      if ((cls === 'best' || cls === 'excellent' || cls === 'great') && (mb < 95 || forcingMate) &&
          (ma >= 50 || (ma >= 40 && ma >= mb - 1)) && after && !after.isStalemate()) {
        const ex = exchangeInfo(mv.fenBefore, mv.uci);
        if (ex.sacrifice >= 2) { cls = 'brilliant'; flag = { sac: ex }; }
      }
    }

    out.push({
      ply: mv.ply ?? idx + 1, san: mv.san, uci: mv.uci, color,
      classification: cls,
      scoreBefore, scoreAfter,
      winBefore: round2(winBefore), winAfter: round2(winAfter),
      accuracy: round2(moveAccuracy(loss * 100)),
      bestUci, bestSan, bestPvSan,
      opening: openingName,
      comment: '',
      _ctx: { mb, ma, loss, bestMate, afterMate, playedIsBest, flag, color, opp, idx },
    });
  }

  // Comments (need the opponent's best reply from the next eval).
  for (let idx = 0; idx < out.length; idx++) {
    const r = out[idx];
    try { r.comment = comment(r, moves[idx], evals[idx + 1]); } catch { r.comment = `${r.san}.`; }
    delete r._ctx;
  }

  const players = { white: playerSummary(out, graph, 'w'), black: playerSummary(out, graph, 'b') };
  return { moves: out, players, graph: graph.map(round2), opening: openingName };
}

/** Obvious "only moves" that should not be called great: recaptures, captures that just
 *  restore the material balance or grab free material, and rescuing an attacked piece. */
function isObviousMove(before, mv, prevMove) {
  const color = before.turn;
  if (before.pieceAt(mv.to)) {
    if (prevMove && prevMove.to === mv.to) return true;               // recapture
    if (material(before, color) < 0) return true;                       // regaining material
    if (exchangeInfo(mv.fenBefore, mv.uci).gain >= 2) return true;      // grabbing a free piece
  }
  const p = before.pieceAt(mv.from);
  if (p && p[1] !== 'K' && p[1] !== 'P') {
    const enemy = color === 'w' ? 'b' : 'w';
    const att = before.attackers(mv.from, enemy);
    if (att.length) {
      const minAtt = Math.min(...att.map((s) => VALUE[before.pieceAt(s)[1]] ?? 0));
      const defended = before.attackers(mv.from, color).length > 0;
      if (!defended || minAtt < VALUE[p[1]]) return true;              // the piece was en prise
    }
  }
  return false;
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

// ------------------------------------------------------------------ coach comments
function advantageWords(w) {
  if (w >= 90) return 'winning';
  if (w >= 65) return 'better';
  if (w > 35) return 'equal';
  if (w > 10) return 'worse';
  return 'losing';
}

function keepPhrase(w, seed) {
  switch (advantageWords(w)) {
    case 'winning': return pick(['keeping a winning advantage', 'keeping the win in hand', 'staying completely winning'], seed);
    case 'better': return pick(['keeping the advantage', 'keeping the upper hand', 'maintaining the pressure'], seed);
    case 'equal': return pick(['keeping the balance', 'holding the position level', 'keeping things equal'], seed);
    case 'worse': return pick(['limiting the damage', 'staying in the game', 'keeping the fight going'], seed);
    default: return pick(['putting up the most resistance', 'making it as hard as possible', 'fighting on'], seed);
  }
}

/** The opponent's best reply captures one of our pieces and the exchange really wins material. */
function hangInfo(r, mv, nextEval) {
  const line = nextEval && nextEval.lines && nextEval.lines[0];
  const reply = line && line.pv && line.pv[0];
  if (!reply) return null;
  const b = new Board(mv.fenAfter);
  const target = b.pieceAt(reply.slice(2, 4));
  if (!target || target[0] !== r.color) return null;
  const ex = exchangeInfo(mv.fenBefore, mv.uci);
  if (ex.lossAfter < 2) return null;
  const piece = target[1];
  return { piece, free: piece === 'Q' || ex.lossAfter >= VALUE[piece] - 0.5 };
}

function blameReason(r, mv, nextEval) {
  const c = r._ctx;
  const Opp = sideName(c.opp), Me = sideName(c.color);
  if (c.afterMate !== null && c.afterMate < 0) return `it allows mate in ${-c.afterMate}`;
  if (c.bestMate !== null && c.bestMate > 0 && !(c.afterMate > 0)) return `it misses mate in ${c.bestMate}`;
  const h = hangInfo(r, mv, nextEval);
  if (h) return h.free ? `it hangs the ${PIECE_NAME[h.piece]}` : 'it loses material';
  const before = advantageWords(c.mb), now = advantageWords(c.ma);
  if (before === 'winning' && now !== 'winning') return 'it throws away a winning position';
  if ((before === 'winning' || before === 'better') && now === 'equal') return `it lets ${Opp} equalize`;
  if (now === 'losing' && before !== 'losing') return `it leaves ${Me} lost`;
  if ((before === 'equal' || before === 'better') && now === 'worse') return `it gives ${Opp} the upper hand`;
  return null;
}

/** Net material won by `uci` — only counted when the mover wasn't already behind (so
 *  recaptures that merely restore the balance don't "win material"). */
function gainOf(fen, uci) {
  try {
    const b = new Board(fen);
    if (material(b, b.turn) < 0) return 0;
    return exchangeInfo(fen, uci).gain;
  } catch { return 0; }
}

function comment(r, mv, nextEval) {
  const c = r._ctx;
  const seed = r.ply * 7 + r.san.length;
  const san = r.san;
  const best = r.bestSan;
  const Opp = sideName(c.opp);
  switch (r.classification) {
    case 'book':
      return r.opening
        ? pick([`This is a book move. ${r.opening}.`, `${san} is a book move — ${r.opening}.`, `${san} is theory: ${r.opening}.`], seed)
        : `${san} is a book move.`;
    case 'forced':
      return pick([`${san} was the only legal move.`, `${san} was forced — there was nothing else.`], seed);
    case 'brilliant': {
      const b = new Board(mv.fenBefore);
      const p = b.pieceAt(mv.from);
      const ex = c.flag && c.flag.sac;
      const took = b.pieceAt(mv.to);
      // Name the piece when the moved piece itself is what's offered, else "material".
      let what = p ? PIECE_NAME[p[1]] : 'material';
      if (p && ex && ex.lossAfter + (took ? VALUE[took[1]] : 0) < VALUE[p[1]] - 0.5) what = 'material';
      const check = /[+#]$/.test(san);
      const tail = check ? 'tears open the king' : (c.ma >= 80 ? 'is decisive' : 'is fully justified');
      return pick([
        `${san}!! is brilliant: the ${what} sacrifice ${tail}.`,
        `${san}!! — a brilliant ${what} sacrifice that ${tail}.`,
        `${san}!! is brilliant. Giving up the ${what} ${tail}.`,
      ], seed);
    }
    case 'great': {
      const what = c.ma >= 90 ? 'wins' : c.ma >= 65 ? 'keeps the advantage' : c.ma > 35 ? 'holds the balance' : 'keeps the game going';
      return pick([`${san}! is a great move — the only one that ${what}.`, `${san}! Great find: it is the only move that ${what}.`], seed);
    }
    case 'best': {
      if (c.flag === 'mate') return pick([`${san} is checkmate!`, `${san} delivers checkmate.`, `${san} — checkmate. Well played!`], seed);
      if (c.afterMate !== null && c.afterMate > 0) return pick([`${san} is the best move, with mate in ${c.afterMate} to follow.`, `${san} is best — mate in ${c.afterMate} is coming.`], seed);
      if (san.includes('x') && gainOf(mv.fenBefore, mv.uci) >= 2) return pick([`${san} is the best move, winning material.`, `${san} is best and wins material.`], seed);
      return pick([`${san} is the best move, ${keepPhrase(c.ma, seed)}.`, `${san} is best, ${keepPhrase(c.ma, seed + 1)}.`, `${san} is the engine's top choice, ${keepPhrase(c.ma, seed + 2)}.`], seed);
    }
    case 'excellent':
      return best
        ? pick([`${san} is excellent. ${best} was slightly more precise.`, `${san} is an excellent move; ${best} was only a touch better.`, `${san} is excellent, ${keepPhrase(c.ma, seed)}.`], seed)
        : `${san} is an excellent move.`;
    case 'good':
      return best
        ? pick([`${san} is good, but ${best} was stronger.`, `${san} is a decent move. ${best} was better.`, `${san} is fine, though ${best} was more accurate.`], seed)
        : `${san} is a good move.`;
    case 'inaccuracy': {
      const why = blameReason(r, mv, nextEval);
      const bestPart = best ? `${best} was better` : 'There was something better';
      return why
        ? pick([`${san}?! is an inaccuracy — ${why}. ${bestPart}.`, `${san}?! is an inaccuracy: ${why}. ${bestPart}.`], seed)
        : pick([`${san}?! is an inaccuracy. ${bestPart}.`, `${san}?! is imprecise. ${bestPart}, ${keepPhrase(c.mb, seed)}.`], seed);
    }
    case 'mistake': {
      const why = blameReason(r, mv, nextEval);
      const bestPart = best ? `${best} was best, ${keepPhrase(c.mb, seed)}` : 'There was a better move';
      return why ? `${san}? is a mistake: ${why}. ${bestPart}.` : `${san}? is a mistake. ${bestPart}.`;
    }
    case 'blunder': {
      const why = blameReason(r, mv, nextEval);
      const bestPart = best ? `${best} was best, ${keepPhrase(c.mb, seed)}` : 'Almost anything else was better';
      return why ? `${san}?? is a blunder: ${why}. ${bestPart}.` : `${san}?? is a blunder. ${bestPart}.`;
    }
    case 'miss': {
      if (c.bestMate !== null && c.bestMate > 0) {
        return `${san} misses mate in ${c.bestMate}. ${best ? best + ' was the way to finish' : 'There was a forced win'}.`;
      }
      if (!best) return `${san} lets ${Opp}'s mistake go unpunished.`;
      const wins = r.bestUci && gainOf(mv.fenBefore, r.bestUci) >= 2;
      return wins
        ? pick([`${san} misses the chance to win material. ${best} would have punished ${Opp}'s mistake.`,
          `${san} is a miss — ${best} wins material after ${Opp}'s error.`], seed)
        : pick([`${san} is a miss. ${best} would have punished ${Opp}'s mistake.`,
          `${san} lets ${Opp} off the hook — ${best} was the way to cash in.`], seed);
    }
    default:
      return `${san}.`;
  }
}
