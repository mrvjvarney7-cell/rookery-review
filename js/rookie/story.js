// story.js - the moments that make a game a story, for RookieTV (rookie/show.js): a king
// dragged across the board, a trapped queen, a lead that ends in checkmate. No DOM, no wording:
// phrases.js has a list of lines for every `key`, and everything found here is checked on the
// board or in the review.
//
//   storyOf(review, game, won) -> {hook: {key, vars} | null, remarks: Map(ply -> [remark])}
//     hook     what to tease in the intro
//     remark   {key, side, vars, marks}: may be said once `ply` moves have been played, about
//              `side`; the most telling first. nextRemark() keeps them apart, one of each kind.

import { Board, PIECE_NAME, PIECE_VALUE, gamePhase } from '../chess/chess.js';
import { exchangeInfo } from '../review/exchange.js';
import { povWin } from '../engine/score.js';
import { other, plural } from '../chess/words.js';

const APART = 4;                  // half-moves between two remarks at least
const COUNTDOWN = [3, 10];        // moves before a checkmate that a countdown can start
const SOUND = new Set(['best', 'excellent', 'great', 'brilliant', 'good', 'book', 'forced']);
const FIRST = ['kingHunt', 'twist', 'countdown', 'rude', 'trapped', 'turning', 'defiance', 'lateRiser', 'marching'];   // which one stays when two are too close

const file = (sq) => sq.charCodeAt(0) - 97;
const rank = (sq, c) => (c === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));      // 1 = own back rank
const near = (a, b) => Math.max(Math.abs(file(a) - file(b)), Math.abs(a[1] - b[1])) === 1;
const value = (t) => (t === 'K' ? 100 : PIECE_VALUE[t]);

function find(b, code) {
  const rows = b.board();
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) if (rows[r][f] === code) return 'abcdefgh'[f] + (8 - r);
  return null;
}
const captures = (b, sq) => b.legalMoves().filter((m) => m.to === sq && m.captured);

/** A knight right in front of the enemy king that can't be taken. */
function rude(mv, after) {
  if (after.pieceAt(mv.to)?.[1] !== 'N') return null;
  const king = find(after, `${other(mv.color)}K`);
  return near(king, mv.to) && !captures(after, mv.to).length ? { vars: { s: mv.to }, marks: [mv.to, king] } : null;
}

/** A piece put where it can be taken, and it is a good move that the opponent lets stand. */
function defiance(mv, m, next, after) {
  const p = after.pieceAt(mv.to);
  if (!'NBRQ'.includes(p[1]) || /[x+#=]/.test(m.san) || !['best', 'excellent', 'great'].includes(m.classification)) return null;
  if (!next || next.uci.slice(2, 4) === mv.to || !captures(after, mv.to).length || exchangeInfo(mv.fenBefore, mv.uci).lossAfter < 2) return null;
  return { vars: { p: PIECE_NAME[p[1]], s: mv.to }, marks: [mv.to] };
}

/** Whether the piece on `sq` can be won there by the other side. */
function loose(b, sq) {
  const p = b.pieceAt(sq), hits = b.attackers(sq, other(p[0]));
  if (!hits.length) return false;
  return !b.attackers(sq, p[0]).length || Math.min(...hits.map((s) => value(b.pieceAt(s)[1]))) < value(p[1]);
}

/** A queen or rook under attack without a safe square to go to. */
function trapped(mv, after) {
  if (after.inCheck()) return null;
  const c = other(mv.color), moves = after.legalMoves();
  for (const t of 'QR') {
    for (const sq of squaresOf(after, c + t)) {
      if (!loose(after, sq)) continue;
      const safe = moves.filter((m) => m.from === sq).some((m) => {
        if (m.captured && PIECE_VALUE[m.captured] >= 3) return true;
        after.move(m.uci);
        const ok = !loose(after, m.to);
        after.undo();
        return ok;
      });
      if (!safe) return { side: c, vars: { p: PIECE_NAME[t], s: sq }, marks: [sq] };
    }
  }
  return null;
}
function squaresOf(b, code) {
  const out = [];
  b.board().forEach((row, r) => row.forEach((x, f) => { if (x === code) out.push('abcdefgh'[f] + (8 - r)); }));
  return out;
}

/** A pawn nobody can stop with a pawn, and on its way. */
function marching(moves, i, after) {
  const mv = moves[i], c = mv.color;
  if (after.pieceAt(mv.to) !== `${c}P` || rank(mv.to, c) !== 6) return null;
  const enemies = squaresOf(after, `${other(c)}P`);
  if (enemies.some((s) => Math.abs(file(s) - file(mv.to)) <= 1 && rank(s, c) > 6)) return null;
  if (captures(after, mv.to).length || moves[i - 2]?.to !== mv.from) return null;      // its second step in a row
  return { vars: { s: mv.to }, marks: [mv.to] };
}

/** "two pawns up", when that is all there is to it. */
const ahead = (n) => (n <= 2 ? `${n === 1 ? 'a pawn' : 'two pawns'} up` : 'well ahead on material');

export function storyOf(review, game, won) {
  const { moves } = game, N = moves.length, found = [];
  const add = (key, ply, r) => { if (r && ply > 0 && ply < N) found.push({ key, ply, marks: [], ...r }); };
  const lost = won && other(won), mated = moves[N - 1].san.endsWith('#');
  const graph = review.graph.map((w) => (won ? povWin(w, won) : w));

  const asleep = new Set(game.startFen.split(' ')[0] === new Board().fen().split(' ')[0] ? ['a1', 'b1', 'c1', 'd1', 'f1', 'g1', 'h1', 'a8', 'b8', 'c8', 'd8', 'f8', 'g8', 'h8'] : []);
  const home = { w: find(new Board(game.startFen), 'wK'), b: find(new Board(game.startFen), 'bK') };
  const kingTaken = {};
  let knight = false;
  moves.forEach((mv, i) => {
    const m = review.moves[i], ply = i + 1, c = mv.color, after = new Board(mv.fenAfter);
    const piece = after.pieceAt(mv.to)[1], sound = SOUND.has(m.classification);
    const phase = gamePhase(mv.fenAfter, ply);
    if (piece === 'K') {
      if (rank(mv.to, c) === 1) home[c] = mv.to;
      else if (rank(mv.to, c) >= 4 && phase !== 'endgame') {
        add('kingHunt', ply, { side: c, vars: { s: mv.to, a: home[c] }, marks: [mv.to] });
      }
      if (rank(mv.to, c) >= 4 && phase !== 'endgame') kingTaken[c] = mv.to; else delete kingTaken[c];
    }
    if (sound) {
      const r = rude(mv, after);
      if (r) { knight = true; add('rude', ply, { side: c, ...r }); }
      add('defiance', ply, withSide(c, defiance(mv, m, review.moves[ply], after)));
      if (povWin(m.winAfter, c) >= 65) add('trapped', ply, trapped(mv, after));
    }
    // A bishop, knight, queen or rook that never moved until now.
    if (asleep.has(mv.from) && !/^O/.test(m.san) && Math.ceil(ply / 2) >= (piece === 'R' ? 26 : 18)) {
      add('lateRiser', ply, { side: c, vars: { n: Math.ceil(ply / 2), p: PIECE_NAME[piece] }, marks: [mv.to] });
    }
    asleep.delete(mv.from);
    asleep.delete(mv.to);
    if (/^O-O(?!-O)/.test(m.san)) asleep.delete(c === 'w' ? 'h1' : 'h8');
    if (/^O-O-O/.test(m.san)) asleep.delete(c === 'w' ? 'a1' : 'a8');
    add('marching', ply, withSide(c, marching(moves, i, after)));
  });

  // The loser was winning: from the last time that was so, the first moment the game is lost.
  const top = graph.findLastIndex((p, i) => i >= 10 && p <= 12);
  const twist = won && top > 0 && graph[N] >= 80;
  if (twist) add('twist', graph.findIndex((p, i) => i > top && p >= 65), { side: lost });
  else if (won) {
    // The last time it was anybody's game or better for the loser, if the next moves settled it.
    const last = graph.findLastIndex((p) => p <= 55), turned = graph.findIndex((p, i) => i > last && p >= 75);
    if (last > 8 && turned > 0 && turned - last <= 2) add('turning', turned, { side: won });
  }

  let behind = null;
  if (mated) {
    for (let left = COUNTDOWN[1]; left >= COUNTDOWN[0] && !behind; left--) {
      const ply = N - left * 2 + 1;                       // the winner to move, `left` moves from mating
      if (ply < 8 || /[x+=]/.test(moves[ply - 1].san) || moves[ply].san.includes('x')) continue;
      const up = new Board(moves[ply - 1].fenAfter).material(lost);
      if (up >= 1) behind = { side: lost, vars: { a: ahead(up), n: `${plural(left, 'move')}` } };
      if (behind) add('countdown', ply, behind);
    }
  }

  const remarks = new Map();
  for (const key of FIRST) for (const r of found.filter((x) => x.key === key)) remarks.set(r.ply, [...(remarks.get(r.ply) ?? []), r]);

  const queen = review.moves.find((m) => m.classification === 'brilliant' && m.facts?.sac?.piece === 'queen');
  const hunted = lost && kingTaken[lost];
  const hook = hunted ? { key: 'hookHunt', vars: { s: hunted } }
    : twist ? { key: 'hookTwist', vars: { n: Math.ceil(top / 2) } }
      : queen ? { key: 'hookQueen', vars: {} }
        : behind ? { key: 'hookBehind', vars: {} }
          : knight ? { key: 'hookKnight', vars: {} } : null;
  return { hook, remarks };
}

/** The remark to make now out of `list`, or null. `said`: the ones made so far. Each kind comes
 *  once, and soon after another one only if it is the better story. */
export function nextRemark(list, said) {
  const last = said[said.length - 1];
  return (list ?? []).find((r) => !said.some((s) => s.key === r.key)
    && (!last || r.ply - last.ply >= APART || FIRST.indexOf(r.key) < FIRST.indexOf(last.key))) ?? null;
}
const withSide = (side, r) => r && { side, ...r };
