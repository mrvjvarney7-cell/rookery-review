// explain.js - plain-English reasons behind an evaluation.
//
// explainPosition(fen, line) looks at the position the way a coach would: material and
// imbalances, pawn structure, king safety, piece activity, loose pieces, each side's main
// goal, and what Rookery2's main line actually achieves (mainline.js). Rules of thumb only:
// the engine's number comes from search, so the main line is shown alongside. Pure functions,
// no DOM.

import { Board, PIECE_VALUE, PIECE_NAME, squareName, parseSquare, gamePhase } from '../chess/chess.js';
import { SIDE, other, num, plural, some, points, joinList } from '../chess/words.js';
import { verdictOf } from '../engine/score.js';
import { describeLine } from './mainline.js';

const FILES = 'abcdefgh';
const fileOf = (s) => s & 7;
const rankOf = (s) => s >> 3;
const relRank = (s, c) => (c === 'w' ? rankOf(s) : 7 - rankOf(s));   // 0 = own back rank
const isLight = (s) => ((fileOf(s) + rankOf(s)) & 1) === 1;
const sqn = squareName;
const desc = (p) => `${PIECE_NAME[p.t]} on ${sqn(p.sq)}`;
const byFileRank = (x, y) => fileOf(x.sq) - fileOf(y.sq) || rankOf(x.sq) - rankOf(y.sq);
const val = (p) => PIECE_VALUE[p.t];

// ------------------------------------------------------------------ board model
/** Pieces {sq, c, t ('P'..'K'), reach: squares it attacks} and, per colour and square, the
 *  pieces attacking it (att.w[s]), taken from Board.attackers(). */
function readBoard(fen) {
  const b = new Board(fen);
  const sq = new Array(64).fill(null), pieces = [];
  b.board().forEach((row, r) => row.forEach((code, f) => {
    if (!code) return;
    const p = { sq: (7 - r) * 8 + f, c: code[0], t: code[1], reach: [] };
    sq[p.sq] = p;
    pieces.push(p);
  }));
  pieces.sort(byFileRank);
  const att = { w: [], b: [] };
  for (let s = 0; s < 64; s++) {
    for (const c of ['w', 'b']) {
      const list = b.attackers(sqn(s), c).map((n) => sq[parseSquare(n)]).sort(byFileRank);
      att[c].push(list);
      for (const p of list) p.reach.push(s);
    }
  }
  return { b, sq, pieces, turn: b.turn, att };
}

/** Squares `side` could legally capture on, each with the squares of the pieces that can take
 *  there, as if it were `side`'s move. Unlike the attack map this leaves out pinned pieces
 *  (a pawn pinned to its king attacks a square but cannot take on it). null when `side` is
 *  not to move and handing it the move is impossible (the side to move is in check). */
function legalCaptures(P, side) {
  P.captures ??= {};
  if (side in P.captures) return P.captures[side];
  const f = P.b.fen().split(' ');
  if (f[1] !== side) {
    if (P.b.inCheck()) return (P.captures[side] = null);
    f[1] = side; f[3] = '-';
  }
  const caps = new Map();
  for (const m of new Board(f.join(' ')).legalMoves({ san: false })) {
    if (!P.sq[parseSquare(m.to)]) continue;
    if (!caps.has(m.to)) caps.set(m.to, new Set());
    caps.get(m.to).add(m.from);
  }
  return (P.captures[side] = caps);
}

const mobility = (P, p) => p.reach.filter((s) => !P.sq[s] || P.sq[s].c !== p.c).length;

function countMaterial(pieces) {
  const cnt = { w: { P: 0, N: 0, B: 0, R: 0, Q: 0 }, b: { P: 0, N: 0, B: 0, R: 0, Q: 0 } };
  for (const p of pieces) if (p.t !== 'K') cnt[p.c][p.t]++;
  const pts = { w: 0, b: 0 };
  for (const c of ['w', 'b']) for (const t of 'PNBRQ') pts[c] += cnt[c][t] * PIECE_VALUE[t];
  return { cnt, pts };
}

// ------------------------------------------------------------------ features
// Each reason: { side, w (rough weight in pawns), kind, text, tag (short phrase for the
// summary), squares (names like 'e4') }

function exchangeReasons(A, M, endgame, out) {
  const B = other(A), { pts } = M;
  const eb = M.extra[B];
  const minor = eb.find(([t, n]) => (t === 'B' || t === 'N') && n === 1);
  const pawnsB = eb.find(([t]) => t === 'P');
  const k = pawnsB ? pawnsB[1] : 0;
  const mn = PIECE_NAME[minor[0]];
  const ptsLine = `On the usual count that's ${pts.w} v ${pts.b} in points`;
  out.push({ side: A, w: 2, kind: 'material', tag: `the exchange (a rook for a ${mn})`,
    text: `${SIDE[A]} is the exchange up: a rook against a ${mn}.`
      + (k ? ` ${SIDE[B]} has ${plural(k, 'pawn')} for it. ${ptsLine}, ${pts.w === pts.b ? 'so material is level' : `${Math.abs(pts.w - pts.b)} in ${SIDE[pts.w > pts.b ? 'w' : 'b']}'s favour`}.` : '') });
  if (k) out.push({ side: B, w: k, kind: 'material', tag: plural(k, 'extra pawn'), text: `${SIDE[B]} has ${plural(k, 'pawn')} for the exchange.` });
  if (endgame) {
    out.push({ side: A, w: 0.6, kind: 'imbalance', tag: `a rook that outclasses a ${mn} in an endgame`,
      text: minor[0] === 'B'
        ? 'In an endgame a rook is usually stronger than a bishop. It reaches both colours of square and both wings at once, so it can hunt pawns the bishop can\'t protect.'
        : 'In an endgame a rook is usually stronger than a knight. It works at long range and switches wings in one move; the knight is slow.' });
  }
}

function materialReasons(P, M, endgame, out, facts) {
  const { cnt, pts } = M;
  const extra = { w: [], b: [] };
  for (const t of 'QRBNP') {
    const d = cnt.w[t] - cnt.b[t];
    if (d > 0) extra.w.push([t, d]);
    if (d < 0) extra.b.push([t, -d]);
  }
  M.extra = extra;
  if (!extra.w.length && !extra.b.length) { facts.push('Material is level.'); return; }
  // The exchange: a rook against a minor piece, perhaps with pawns as compensation.
  for (const A of ['w', 'b']) {
    const ea = extra[A], eb = extra[other(A)];
    const minor = eb.find(([t, n]) => (t === 'B' || t === 'N') && n === 1);
    const pawns = eb.find(([t]) => t === 'P');
    if (ea.length === 1 && ea[0][0] === 'R' && ea[0][1] === 1 && minor && eb.length === (pawns ? 2 : 1)) {
      exchangeReasons(A, M, endgame, out);
      return;
    }
  }
  const phrase = (arr) => joinList(arr.map(([t, n]) => some(n, PIECE_NAME[t])));
  const diff = pts.w - pts.b;
  if (!extra.b.length || !extra.w.length) {
    const A = extra.w.length ? 'w' : 'b';
    out.push({ side: A, w: Math.abs(diff), kind: 'material', tag: `the extra ${extra[A].length === 1 && extra[A][0][1] === 1 ? PIECE_NAME[extra[A][0][0]] : 'material'}`,
      text: `${SIDE[A]} is ${points(Math.abs(diff))} up in material: ${phrase(extra[A])} more.` });
    return;
  }
  const text = `White has ${phrase(extra.w)} more; Black has ${phrase(extra.b)} more. On the usual count that's ${pts.w} v ${pts.b} in points.`;
  if (Math.abs(diff) >= 1) out.push({ side: diff > 0 ? 'w' : 'b', w: Math.abs(diff), kind: 'material', tag: 'more material', text });
  else facts.push(text);
}

function bishopReasons(P, M, endgame, out, facts) {
  const bishops = { w: [], b: [] };
  for (const p of P.pieces) if (p.t === 'B') bishops[p.c].push(p);
  const hasPair = (c) => bishops[c].length >= 2 && new Set(bishops[c].map((p) => isLight(p.sq))).size === 2;
  for (const c of ['w', 'b']) {
    if (hasPair(c) && !hasPair(other(c))) {
      out.push({ side: c, w: 0.4, kind: 'imbalance', tag: 'the bishop pair',
        text: `${SIDE[c]} has the bishop pair. Between them the two bishops cover every square, which counts for more as the board opens up.`,
        squares: bishops[c].map((p) => sqn(p.sq)) });
    }
  }
  // Opposite-coloured bishops in an endgame: a well-known drawing factor.
  const { cnt } = M;
  if (endgame && bishops.w.length === 1 && bishops.b.length === 1 && isLight(bishops.w[0].sq) !== isLight(bishops.b[0].sq)
    && cnt.w.N + cnt.b.N + cnt.w.R + cnt.b.R + cnt.w.Q + cnt.b.Q === 0) {
    facts.push('The bishops run on opposite colours. Such endgames are often drawn even a pawn or two down, because the defender can blockade on squares the other bishop never reaches.');
  }
  // A bishop hemmed in by its own pawns.
  for (const c of ['w', 'b']) {
    const own = P.pieces.filter((p) => p.c === c && p.t === 'P');
    for (const bp of bishops[c]) {
      const same = own.filter((p) => isLight(p.sq) === isLight(bp.sq));
      if (own.length >= 3 && same.length >= 3 && same.length * 3 >= own.length * 2 && mobility(P, bp) <= 4) {
        out.push({ side: other(c), w: 0.3, kind: 'activity', tag: `${SIDE[c]}'s bad bishop`,
          text: `${SIDE[c]}'s bishop on ${sqn(bp.sq)} is a "bad" bishop: ${num(same.length)} of ${SIDE[c]}'s ${plural(own.length, 'pawn')} sit on its colour and block it.`,
          squares: [sqn(bp.sq)] });
      }
    }
  }
}

function pawnFacts(P, c) {
  const own = P.pieces.filter((p) => p.c === c && p.t === 'P');
  const opp = P.pieces.filter((p) => p.c === other(c) && p.t === 'P');
  const ahead = (q, p) => (c === 'w' ? rankOf(q.sq) > rankOf(p.sq) : rankOf(q.sq) < rankOf(p.sq));
  const passed = own.filter((p) => !opp.some((q) => Math.abs(fileOf(q.sq) - fileOf(p.sq)) <= 1 && ahead(q, p))
    && !own.some((q) => q !== p && fileOf(q.sq) === fileOf(p.sq) && ahead(q, p)));
  const isolated = own.filter((p) => !own.some((q) => Math.abs(fileOf(q.sq) - fileOf(p.sq)) === 1));
  const byFile = new Map();
  for (const p of own) byFile.set(fileOf(p.sq), (byFile.get(fileOf(p.sq)) || 0) + 1);
  const doubled = [...byFile].filter(([, n]) => n > 1).map(([f]) => f);
  const doubledExtra = [...byFile.values()].reduce((s, n) => s + Math.max(0, n - 1), 0);
  return { own, passed, isolated, doubled, weakness: 0.2 * isolated.length + 0.25 * doubledExtra };
}

function passedReason(P, c, passed, out) {
  const o = other(c);
  let w = 0;
  const notes = [];
  for (const p of passed) {
    const rel = relRank(p.sq, c), file = FILES[fileOf(p.sq)];
    w += 0.2 + 0.08 * (rel - 1) ** 2;
    const protectedBy = P.att[c][p.sq].some((q) => q.t === 'P');
    if (protectedBy) w += 0.2;
    const front = P.sq[p.sq + (c === 'w' ? 8 : -8)];
    const blocker = front && front.c === o ? front : null;
    if (rel >= 5) notes.push(`the ${file}-pawn is only ${plural(7 - rel, 'square')} from queening`);
    if (blocker) { w *= 0.6; notes.push(`the ${file}-pawn is blockaded by the ${desc(blocker)}`); }
    else if (protectedBy) notes.push(`the ${file}-pawn is protected by another pawn`);
  }
  const one = passed.length === 1;
  out.push({ side: c, w, kind: 'pawns', tag: one ? 'a passed pawn' : 'passed pawns',
    text: `${SIDE[c]} has ${one ? 'a passed pawn' : `${num(passed.length)} passed pawns`} on ${joinList(passed.map((p) => sqn(p.sq)))}: no enemy pawn can stop ${one ? 'it' : 'them'} on the way to queening${notes.length ? `, and ${joinList(notes)}` : ''}.`,
    squares: passed.map((p) => sqn(p.sq)) });
}

function pawnReasons(P, out) {
  const info = { w: pawnFacts(P, 'w'), b: pawnFacts(P, 'b') };
  for (const c of ['w', 'b']) {
    const o = other(c), I = info[c];
    if (I.passed.length) passedReason(P, c, I.passed, out);
    // Weak pawns, reported when clearly worse than the other side's.
    if (I.weakness - info[o].weakness >= 0.4) {
      const parts = [];
      if (I.isolated.length) parts.push(`${I.isolated.length === I.own.length ? `all ${num(I.own.length)}` : `${num(I.isolated.length)} of ${num(I.own.length)}`} are isolated (${joinList(I.isolated.map((p) => sqn(p.sq)))})`);
      if (I.doubled.length) parts.push(`the ${joinList(I.doubled.map((f) => FILES[f]))}-pawns are doubled`);
      out.push({ side: o, w: I.weakness - info[o].weakness, kind: 'pawns', tag: `${SIDE[c]}'s weak pawns`,
        text: `${SIDE[c]}'s pawns are weak: ${joinList(parts)}. Pawns like these can't protect each other, so ${SIDE[c]}'s pieces end up guarding them instead of attacking.`,
        squares: I.isolated.map((p) => sqn(p.sq)) });
    }
    // A pawn under fire that no pawn can protect, held only by pieces: they are tied down.
    for (const p of I.own) {
      const atk = P.att[o][p.sq].filter((q) => q.t !== 'K');
      const def = P.att[c][p.sq];
      if (!atk.length || !def.length || def.some((q) => q.t === 'P')) continue;
      if (atk.some((q) => p.reach.includes(q.sq))) continue;                 // it can take its attacker
      if (P.turn === c && atk.some((q) => P.att[c][q.sq].length)) continue;  // attacker can be taken now
      if (atk.length > def.length) continue;   // a pawn that simply falls is reported as loose
      // A rook or queen lined up behind an attacker counts too: doubled rooks are two.
      const behind = atk.filter((q) => q.t !== 'P' && fileOf(q.sq) === fileOf(p.sq)
        && P.att[o][q.sq].some((r) => /[RQ]/.test(r.t) && fileOf(r.sq) === fileOf(p.sq) && !atk.includes(r))).length;
      out.push({ side: o, w: def.some((q) => q.t !== 'K') ? 0.45 : 0.25, kind: 'pressure', attackers: atk.length + behind, tag: `pressure on the ${sqn(p.sq)} pawn`,
        text: `${SIDE[c]}'s pawn on ${sqn(p.sq)} is attacked by the ${joinList(atk.map(desc))}. No pawn can protect it, so ${def.length === 1 ? `the ${desc(def[0])} is` : `the ${joinList(def.map(desc))} are`} tied to its defence.`,
        squares: [p, ...atk, ...def].map((q) => sqn(q.sq)) });
    }
  }
}

function spaceReasons(P, out) {
  const pawns = (c) => P.pieces.filter((p) => p.c === c && p.t === 'P');
  const deep = {};
  for (const c of ['w', 'b']) {
    const o = other(c);
    // Pawns on the fifth rank or beyond that the enemy can't simply capture with a pawn.
    deep[c] = pawns(c).filter((p) => relRank(p.sq, c) >= 4
      && (!P.att[o][p.sq].some((q) => q.t === 'P') || P.att[c][p.sq].some((q) => q.t === 'P')));
  }
  for (const c of ['w', 'b']) {
    const o = other(c);
    if (deep[c].length >= 2 && deep[c].length - deep[o].length >= 2) {
      out.push({ side: c, w: 0.2 * deep[c].length, kind: 'space', tag: 'more space',
        text: `${SIDE[c]}'s pawns on ${joinList(deep[c].map((p) => sqn(p.sq)))} reach deep into ${SIDE[o]}'s half. They take squares away from ${SIDE[o]}'s pieces and cramp ${SIDE[o]}'s position.`,
        squares: deep[c].map((p) => sqn(p.sq)) });
    }
  }
  // Fixed pawns: blocked by an enemy pawn, not protected by a pawn now and never can be
  // (no friendly pawn behind on a neighbouring file). Permanent targets.
  for (const c of ['w', 'b']) {
    const o = other(c), own = pawns(c);
    for (const p of own) {
      const front = P.sq[p.sq + (c === 'w' ? 8 : -8)];
      if (!front || front.c !== o || front.t !== 'P') continue;
      if (P.att[c][p.sq].some((q) => q.t === 'P')) continue;
      if (own.some((q) => Math.abs(fileOf(q.sq) - fileOf(p.sq)) === 1 && relRank(q.sq, c) < relRank(p.sq, c))) continue;
      const atk = P.att[o][p.sq].filter((q) => q.t !== 'P' && q.t !== 'K');
      out.push({ side: o, w: 0.3 + 0.1 * atk.length, kind: 'pawns', tag: `the fixed pawn on ${sqn(p.sq)}`,
        text: `${SIDE[c]}'s pawn on ${sqn(p.sq)} is fixed: ${SIDE[o]}'s pawn on ${sqn(front.sq)} blocks it, and no ${SIDE[c]} pawn can ever protect it. It is a permanent target`
          + (atk.length ? `, already attacked by the ${joinList(atk.map(desc))}.` : '.'),
        squares: [p, front, ...atk].map((q) => sqn(q.sq)) });
    }
  }
}

function looseReasons(P, out, facts) {
  if (P.b.inCheck()) facts.push(`${SIDE[P.turn]} is in check.`);
  const cost = (q) => (q.t === 'K' ? 100 : val(q));
  for (const p of P.pieces) {
    if (p.t === 'K') continue;
    const o = other(p.c);
    const atk = P.att[o][p.sq], def = P.att[p.c][p.sq];
    if (!atk.length) continue;
    const caps = legalCaptures(P, o);
    const usable = caps
      ? atk.filter((q) => caps.get(sqn(p.sq))?.has(sqn(q.sq)))
      : atk.filter((q) => !def.length || q.t !== 'K');   // no legal-move view: attack map only
    if (!usable.length) continue;
    const minAtk = Math.min(...usable.map(cost));
    const cheapest = usable.find((q) => cost(q) === minAtk);
    if (def.length && minAtk >= val(p)) continue;                  // defended and not worth less
    const gain = def.length ? val(p) - minAtk : val(p);
    if (gain < 1) continue;
    // The attacked side is to move and can just capture the attacker: not a real threat.
    if (P.turn === p.c && P.att[p.c][cheapest.sq].length) continue;
    const squares = [sqn(p.sq), sqn(cheapest.sq)];
    if (P.turn === o) {
      out.push({ side: o, w: gain * 0.8, kind: 'threat', tag: `the chance to win the ${PIECE_NAME[p.t]} on ${sqn(p.sq)}`,
        text: `${SIDE[o]} can win the ${desc(p)}: it is attacked by the ${desc(cheapest)} and ${def.length ? 'is worth more than its attacker' : 'nothing defends it'}.`,
        squares });
    } else {
      out.push({ side: o, w: gain * 0.25, kind: 'threat', tag: `the attack on the ${PIECE_NAME[p.t]}`,
        text: `${SIDE[p.c]}'s ${desc(p)} is under attack from the ${desc(cheapest)} and has to be looked after this move.`,
        squares });
    }
  }
}

function kingDanger(P, M, c, king) {
  const o = other(c), k = king.sq, kf = fileOf(k), rel = relRank(k, c);
  const hits = [k, ...king.reach].reduce((s, q) => s + P.att[o][q].filter((a) => a.t !== 'P' && a.t !== 'K').length, 0);
  const files = [kf - 1, kf, kf + 1].filter((f) => f >= 0 && f < 8);
  const ownPawns = P.pieces.filter((p) => p.c === c && p.t === 'P');
  const shielded = files.filter((f) => ownPawns.some((p) => fileOf(p.sq) === f && relRank(p.sq, c) > rel && relRank(p.sq, c) <= rel + 2)).length;
  const open = files.filter((f) => !ownPawns.some((p) => fileOf(p.sq) === f)).length;
  const queen = M.cnt[o].Q > 0;
  const central = (kf === 3 || kf === 4) && rel <= 1;
  let d = 0.12 * hits + 0.25 * (files.length - shielded) + 0.2 * open + (central && queen ? 0.4 : 0);
  if (!queen) d *= 0.5;
  const notes = [];
  if (files.length - shielded >= 2) notes.push('few pawns in front of it');
  if (open) notes.push(`${open === 1 ? 'an open file' : `${num(open)} open files`} beside it`);
  if (hits >= 3) notes.push(`${num(Math.min(hits, 10))} enemy attacks on the squares around it`);
  if (central && queen) notes.push('it is still in the centre');
  return { d, notes };
}

function kingReasons(P, M, endgame, out) {
  const kings = { w: P.pieces.find((p) => p.c === 'w' && p.t === 'K'), b: P.pieces.find((p) => p.c === 'b' && p.t === 'K') };
  if (endgame) {
    const cen = (s) => Math.max(Math.abs(fileOf(s) - 3.5), Math.abs(rankOf(s) - 3.5));
    const d = cen(kings.w.sq) - cen(kings.b.sq);
    if (Math.abs(d) >= 1.5) {
      const A = d < 0 ? 'w' : 'b', B = other(A);
      out.push({ side: A, w: 0.25 * Math.abs(d), kind: 'king', tag: `${SIDE[A]}'s active king`,
        text: `${SIDE[A]}'s king on ${sqn(kings[A].sq)} is more active than ${SIDE[B]}'s on ${sqn(kings[B].sq)}. In an endgame the king is a fighting piece, and a central king reaches pawns on both wings.`,
        squares: [sqn(kings[A].sq), sqn(kings[B].sq)] });
    }
    return;
  }
  const danger = { w: kingDanger(P, M, 'w', kings.w), b: kingDanger(P, M, 'b', kings.b) };
  for (const c of ['w', 'b']) {
    const o = other(c);
    if (danger[c].d - danger[o].d >= 0.5 && danger[c].notes.length) {
      out.push({ side: o, w: danger[c].d - danger[o].d, kind: 'king', tag: `${SIDE[c]}'s exposed king`,
        text: `${SIDE[c]}'s king on ${sqn(kings[c].sq)} is exposed: ${joinList(danger[c].notes)}.`, squares: [sqn(kings[c].sq)] });
    }
  }
}

/** The king of colour `c` and its square plus the squares around it. */
function kingZone(P, c) {
  const k = P.pieces.find((p) => p.c === c && p.t === 'K');
  const zone = [];
  for (let s = 0; s < 64; s++) {
    if (Math.abs(fileOf(s) - fileOf(k.sq)) <= 1 && Math.abs(rankOf(s) - rankOf(k.sq)) <= 1) zone.push(s);
  }
  return { king: k, zone };
}

/** How far a rook or bishop sees: the squares it can go to or take on, those in the enemy half,
 *  those next to the enemy king, and the enemy pieces it hits. */
function scopeOf(P, p) {
  const c = p.c, o = other(c);
  const free = p.reach.filter((s) => !P.sq[s] || P.sq[s].c !== c);
  const { king, zone } = kingZone(P, o);
  return {
    free,
    deep: free.filter((s) => relRank(s, c) >= 4),
    nearKing: free.filter((s) => s !== king.sq && zone.includes(s)),
    targets: free.map((s) => P.sq[s]).filter((q) => q && q.t !== 'K'),
    king,
  };
}

/** A long, useful line: plenty of squares, reaching into the enemy camp or at its king. */
const isLongScope = (sc) => sc.free.length >= 7 && (sc.deep.length >= 3 || sc.nearKing.length > 0);

/** "aims at e7 and e8 beside Black's king on f8", "hits the pawn on g7, right beside Black's
 *  king": what a long line is good for. */
function scopeNotes(P, sc, c) {
  const o = other(c), notes = [];
  const empty = sc.nearKing.filter((s) => !P.sq[s]);
  if (empty.length) notes.push(`aims at ${joinList(empty.slice(0, 3).map(sqn))} beside ${SIDE[o]}'s king on ${sqn(sc.king.sq)}`);
  const hit = sc.targets.slice(0, 2);
  if (hit.length) {
    const byKing = !empty.length && hit.some((q) => sc.nearKing.includes(q.sq));
    notes.push(`hits the ${joinList(hit.map(desc))}${byKing ? `, right beside ${SIDE[o]}'s king` : ''}`);
  }
  return notes;
}

const scopeWeight = (sc) => Math.min(0.6, 0.15 + 0.04 * sc.deep.length + 0.12 * Math.min(sc.nearKing.length, 2) + 0.05 * sc.targets.length);

function rookReasons(P, p, out) {
  const c = p.c, o = other(c), f = fileOf(p.sq);
  const sc = scopeOf(P, p);
  const long = isLongScope(sc);
  if (!P.pieces.some((q) => q.c === c && q.t === 'P' && fileOf(q.sq) === f)) {
    const open = !P.pieces.some((q) => q.c === o && q.t === 'P' && fileOf(q.sq) === f);
    const hit = p.reach.map((s) => P.sq[s]).find((q) => q && q.c === o && q.t === 'P' && fileOf(q.sq) === f);
    // The furthest square up the file the rook reaches, when that is deep in the enemy camp.
    const far = sc.free.filter((s) => fileOf(s) === f).sort((x, y) => relRank(y, c) - relRank(x, c))[0];
    const deepFar = far != null && relRank(far, c) >= 6 && !hit;
    const farByKing = deepFar && sc.nearKing.includes(far);
    const reach = deepFar ? ` all the way to ${sqn(far)}${farByKing ? `, right beside ${SIDE[o]}'s king on ${sqn(sc.king.sq)}` : ''}` : '';
    const rest = { ...sc, targets: sc.targets.filter((q) => q !== hit), nearKing: farByKing ? [] : sc.nearKing };
    const notes = long ? scopeNotes(P, rest, c) : [];
    out.push({ side: c, w: (open ? 0.3 : 0.2) + (long ? scopeWeight(sc) : 0), kind: 'activity', tag: `the rook on the ${open ? 'open' : 'half-open'} ${FILES[f]}-file`,
      text: `${SIDE[c]}'s rook on ${sqn(p.sq)} controls the ${open ? 'open' : 'half-open'} ${FILES[f]}-file${reach}${hit ? ` and presses the pawn on ${sqn(hit.sq)}` : ''}${notes.length ? `. It ${joinList(notes)}` : ''}.`,
      squares: [sqn(p.sq), ...sc.nearKing.map(sqn)] });
  } else if (long) {
    scopeReason(P, p, sc, out);
  }
  if (relRank(p.sq, c) === 6 && P.pieces.some((q) => q.c === o && ((q.t === 'P' && relRank(q.sq, o) === 1) || (q.t === 'K' && relRank(q.sq, o) === 0)))) {
    out.push({ side: c, w: 0.5, kind: 'activity', tag: 'a rook on the seventh rank',
      text: `${SIDE[c]}'s rook on ${sqn(p.sq)} has reached the seventh rank, where it attacks pawns from the side and hems in the king.`, squares: [sqn(p.sq)] });
  }
}

/** A rook along a rank or a bishop on a long diagonal that sweeps into the enemy camp. */
function scopeReason(P, p, sc, out) {
  const c = p.c, o = other(c);
  const line = p.t === 'B' ? 'a long, open diagonal' : 'a long, open line';
  const notes = scopeNotes(P, sc, c);
  out.push({ side: c, w: scopeWeight(sc), kind: 'activity', tag: `the far-reaching ${PIECE_NAME[p.t]} on ${sqn(p.sq)}`,
    text: `${SIDE[c]}'s ${desc(p)} has ${line}: it sees ${num(sc.free.length)} squares, ${num(sc.deep.length)} of them in ${SIDE[o]}'s half.${notes.length ? ` It ${joinList(notes)}.` : ''}`,
    squares: [sqn(p.sq), ...sc.nearKing.map(sqn), ...sc.targets.slice(0, 2).map((q) => sqn(q.sq))] });
}

function activityReasons(P, out) {
  const mob = { w: 0, b: 0 };
  for (const p of P.pieces) {
    if (!'NBRQ'.includes(p.t)) continue;
    const c = p.c, o = other(c), m = mobility(P, p);
    mob[c] += m;
    if (p.t === 'R') rookReasons(P, p, out);
    if (p.t === 'B') { const sc = scopeOf(P, p); if (isLongScope(sc)) scopeReason(P, p, sc, out); }
    if (p.t === 'N') {
      const rel = relRank(p.sq, c), f = fileOf(p.sq);
      const pawnGuard = P.att[c][p.sq].some((q) => q.t === 'P');
      const canBeChased = P.pieces.some((q) => q.c === o && q.t === 'P' && Math.abs(fileOf(q.sq) - f) === 1 && relRank(q.sq, c) > rel);
      if (rel >= 3 && rel <= 5 && pawnGuard && !canBeChased) {
        out.push({ side: c, w: 0.4, kind: 'activity', tag: `the knight outpost on ${sqn(p.sq)}`,
          text: `${SIDE[c]}'s knight on ${sqn(p.sq)} sits on an outpost: a pawn protects it and no enemy pawn can ever chase it away.`, squares: [sqn(p.sq)] });
      }
    }
    // Pieces still on their own back rank are undeveloped rather than trapped.
    if (m <= (p.t === 'Q' ? 3 : 2) && relRank(p.sq, c) > 0) {
      out.push({ side: o, w: 0.35, kind: 'activity', tag: `${SIDE[c]}'s passive ${PIECE_NAME[p.t]}`,
        text: `${SIDE[c]}'s ${desc(p)} is hemmed in, with ${m ? `only ${plural(m, 'square')}` : 'no squares'} to go to.`, squares: [sqn(p.sq)] });
    }
  }
  for (const c of ['w', 'b']) {
    const o = other(c);
    if (mob[c] >= 1.5 * mob[o] && mob[c] - mob[o] >= 8) {
      out.push({ side: c, w: 0.3, kind: 'activity', tag: `${SIDE[c]}'s more active pieces`,
        text: `${SIDE[c]}'s pieces have much more scope: ${mob[c]} squares to ${mob[o]}.` });
    }
  }
}

// ------------------------------------------------------------------ goals
const wingOf = (f) => (f >= 5 ? 'kingside' : f <= 2 ? 'queenside' : 'centre');
const WINGS = { queenside: [0, 1, 2, 3], kingside: [4, 5, 6, 7] };

/** The one thing side `c` should be playing for, as {side, text, squares}: the highest-priority
 *  idea among attacking the king, pushing a passed pawn, using or fighting extra material,
 *  hitting a weak pawn, an open file, a pawn majority, or improving the worst piece. */
function goalFor(P, M, endgame, reasons, c, better) {
  const o = other(c), pts = M.pts[c] - M.pts[o];
  const behind = better === o || pts <= -2;
  const ideas = [];
  const add = (prio, text, squares = []) => ideas.push({ prio, text, squares });

  const I = pawnFacts(P, c);
  const passed = I.passed.slice().sort((x, y) => relRank(y.sq, c) - relRank(x.sq, c))[0];
  if (passed) {
    const blocked = P.sq[passed.sq + (c === 'w' ? 8 : -8)];
    const pawn = `the passed pawn on ${sqn(passed.sq)}`;
    // A blocker of our own steps aside; an enemy king is driven off (it can't be taken);
    // any other enemy piece is driven off or traded.
    const unblock = !blocked ? null
      : blocked.c === c ? `move the ${desc(blocked)} out of the way of ${pawn}, then push it`
        : blocked.t === 'K' ? `drive ${SIDE[o]}'s king away from ${sqn(blocked.sq)}, in front of ${pawn}, then push it`
          : `drive away or trade off the ${desc(blocked)} that blocks ${pawn}, then push it`;
    add(endgame ? 4 + 0.1 * relRank(passed.sq, c) : 1.2 + 0.2 * relRank(passed.sq, c),
      unblock || `push ${pawn}${endgame ? ', with the king and pieces escorting it' : ''}`,
      [sqn(passed.sq)]);
  }

  // The other side's most dangerous passed pawn has to be stopped.
  const theirs = pawnFacts(P, o).passed.sort((x, y) => relRank(y.sq, o) - relRank(x.sq, o))[0];
  if (theirs && relRank(theirs.sq, o) >= 4) {
    add(endgame ? 3.5 + 0.1 * relRank(theirs.sq, o) : 1.5 + 0.2 * relRank(theirs.sq, o),
      `stop the passed pawn on ${sqn(theirs.sq)}: put a piece${endgame ? ' or the king' : ''} on the square in front of it`, [sqn(theirs.sq)]);
  }

  if (!endgame) {
    // Knights and bishops still on their starting squares.
    const home = P.pieces.filter((q) => q.c === c && ((q.t === 'N' && [1, 6].includes(fileOf(q.sq))) || (q.t === 'B' && [2, 5].includes(fileOf(q.sq)))) && relRank(q.sq, c) === 0);
    const k = kingZone(P, c).king;
    const uncastled = fileOf(k.sq) === 4 && relRank(k.sq, c) === 0;
    if (home.length >= 2) {
      const which = home.length >= 3 ? 'knights and bishops' : joinList(home.map((q) => `${PIECE_NAME[q.t]} on ${sqn(q.sq)}`));
      add(2.2, `finish developing: bring the ${which} into play${uncastled ? ' and castle' : ''}`, home.map((q) => sqn(q.sq)));
    } else if (uncastled && M.cnt[o].Q) {
      add(1.9, 'castle and get the king out of the centre', [sqn(k.sq)]);
    }
  }

  if (endgame) {
    if (pts >= 1) add(3, 'trade pieces but keep pawns on: each trade makes the extra material count for more');
    if (pts <= -1) add(3, 'trade pawns: with few pawns left, even extra material is often not enough to win');
    const cen = (s) => Math.max(Math.abs(fileOf(s) - 3.5), Math.abs(rankOf(s) - 3.5));
    const k = kingZone(P, c).king, ko = kingZone(P, o).king;
    if (cen(k.sq) >= 2.5 && cen(k.sq) > cen(ko.sq)) add(2.5, `bring the king from ${sqn(k.sq)} towards the centre, where it can fight`, [sqn(k.sq)]);
  } else {
    const { king, zone } = kingZone(P, o);
    const aimers = P.pieces.filter((q) => q.c === c && 'NBRQ'.includes(q.t) && q.reach.some((s) => zone.includes(s)));
    const danger = kingDanger(P, M, o, king).d;
    if (M.cnt[c].Q && (danger >= 0.8 || aimers.length >= 3)) {
      const where = wingOf(fileOf(king.sq));
      const already = aimers.length ? `: the ${joinList(aimers.slice(0, 2).map(desc))} already ${aimers.length === 1 ? 'aims' : 'aim'} at it` : '';
      add(3 + Math.min(danger, 1.5), behind
        ? `stir up counterplay against ${SIDE[o]}'s king on ${sqn(king.sq)}${already}`
        : `build an attack against ${SIDE[o]}'s king ${where === 'centre' ? 'stuck in the centre' : `on the ${where}`}, where it ${danger >= 0.8 ? 'has little cover' : 'is the target'}${already}`,
        [sqn(king.sq), ...aimers.slice(0, 2).map((q) => sqn(q.sq))]);
    }
    if (pts >= 2) add(2.5, 'trade pieces and head for an endgame, where the extra material decides');
    if (pts <= -2) add(2.4, `avoid trades and keep making threats: every trade brings ${SIDE[o]} closer to a won endgame`);
  }

  // One piece looking at a pawn is no plan; two or more are.
  const pressure = reasons.find((r) => r.side === c && r.kind === 'pressure' && r.attackers > 1);
  if (pressure) add(1.8, `keep piling up on the ${pressure.tag.replace('pressure on the ', '')} and win it`, pressure.squares.slice(0, 1));
  const file = reasons.find((r) => r.side === c && /open [a-h]-file$/.test(r.tag));
  if (file && !endgame) {
    const name = file.tag.replace('the rook on the ', '');
    add(1.3, M.cnt[c].R >= 2 ? `double rooks on the ${name} and break into ${SIDE[o]}'s camp` : `use the ${name} to bring the rook into ${SIDE[o]}'s camp`, file.squares.slice(0, 1));
  }
  if (!passed) {
    for (const [wing, files] of Object.entries(WINGS)) {
      const count = (col) => P.pieces.filter((q) => q.c === col && q.t === 'P' && files.includes(fileOf(q.sq))).length;
      if (count(c) > count(o) && count(o) > 0) add(endgame ? 2.2 : 1.1, `advance the ${wing} pawn majority to create a passed pawn`);
    }
  }
  if (behind && endgame && !ideas.length) add(1, 'hold on: keep the king close to the enemy pawns and blockade them');

  // Fallback: the side's least active piece (not still at home in the opening).
  const worst = P.pieces.filter((q) => q.c === c && 'NBR'.includes(q.t) && relRank(q.sq, c) > 0)
    .sort((x, y) => mobility(P, x) - mobility(P, y))[0];
  if (worst && mobility(P, worst) <= 4) add(0.9, `improve the ${desc(worst)}, its least active piece`, [sqn(worst.sq)]);
  add(0.1, 'improve its pieces and wait for a target');

  const best = ideas.sort((x, y) => y.prio - x.prio)[0];
  return { side: c, text: `${SIDE[c]} aims to ${best.text}.`, squares: best.squares };
}

// ------------------------------------------------------------------ summary
function summaryOf({ side, verdict, plan, pro, con, reasons, ptsDiff }) {
  const byWeight = (x, y) => y.w - x.w;
  let tags = pro.filter((r) => r.kind !== 'material' || ptsDiff < 1).slice(0, 2).map((r) => r.tag);
  if (side && plan && plan.side === side && !plan.mate && Math.abs(plan.delta) >= 1) tags = [...tags.slice(0, 1), `what ${SIDE[side]} wins in Rookery2's main line`];
  let summary;
  if (side && !pro.length && !(plan && plan.mate)) {
    summary = `None of the usual rules of thumb favour ${SIDE[side]} here, so the edge is concrete: it is in the moves. Follow Rookery2's plan below.`;
  } else if (verdict.level === 4 && plan && plan.mate) {
    summary = `${SIDE[plan.side]} can force checkmate. Follow the main line below.`;
  } else if (!side) {
    const tw = reasons.filter((r) => r.side === 'w').sort(byWeight)[0];
    const tb = reasons.filter((r) => r.side === 'b').sort(byWeight)[0];
    summary = tw && tb ? `The pluses roughly cancel out: White has ${tw.tag}, Black has ${tb.tag}.`
      : 'Neither side has anything significant to work with.';
  } else if (ptsDiff >= 1) {
    summary = `${SIDE[side]} is ${points(ptsDiff)} up in material` + (tags.length ? `, helped by ${joinList(tags)}.` : '.');
  } else if (ptsDiff <= -1) {
    summary = tags.length ? `${SIDE[side]} is down material but has more than enough compensation: ${joinList(tags)}.`
      : `${SIDE[side]} is behind on material, but the engine sees concrete play that makes up for it. Follow the main line below.`;
  } else {
    summary = tags.length ? `Material is level on points, so the edge comes from ${joinList(tags)}.`
      : 'Material is level, and the edge is concrete rather than structural. Follow the main line below.';
  }
  // When the other side looks better on paper (more material, the exchange), say so first.
  const paper = con.find((r) => r.kind === 'material' && r.w >= 1);
  if (side && paper && ptsDiff > -1 && verdict.level >= 1 && verdict.level < 4) {
    summary = `${SIDE[other(side)]} has ${paper.tag}, but ${summary[0].toLowerCase()}${summary.slice(1)}`;
  }
  return summary;
}

// ------------------------------------------------------------------ main
/**
 * Explain a position. `line` is the engine's best line ({score, pv}, White-POV score), or
 * null when only the static picture is wanted. Throws on a bad FEN.
 * Returns { verdict, side, summary, pro, con, goals, facts, plan, endgame } where pro/con are
 * the reasons favouring the better / the other side (each {side, w, kind, text, tag, squares})
 * and goals is each side's main aim, better side first (each {side, text, squares}).
 */
export function explainPosition(fen, line = null) {
  const P = readBoard(fen);
  const M = countMaterial(P.pieces);
  const endgame = gamePhase(fen) === 'endgame';
  const reasons = [], facts = [];
  materialReasons(P, M, endgame, reasons, facts);
  bishopReasons(P, M, endgame, reasons, facts);
  pawnReasons(P, reasons);
  spaceReasons(P, reasons);
  looseReasons(P, reasons, facts);
  kingReasons(P, M, endgame, reasons);
  activityReasons(P, reasons);

  const verdict = verdictOf(line && line.score);
  const plan = line ? describeLine(fen, line) : null;
  let side = verdict.side;
  if (!line) {
    // No engine score: lean towards whoever the rules of thumb favour.
    const sum = reasons.reduce((s, r) => s + (r.side === 'w' ? r.w : -r.w), 0);
    side = Math.abs(sum) >= 0.5 ? (sum > 0 ? 'w' : 'b') : null;
  }
  const primary = side || 'w';
  const byWeight = (x, y) => y.w - x.w;
  const pro = reasons.filter((r) => r.side === primary).sort(byWeight).slice(0, 5);
  const con = reasons.filter((r) => r.side === other(primary)).sort(byWeight).slice(0, 4);
  const ptsDiff = (M.pts.w - M.pts.b) * (side === 'b' ? -1 : 1);
  const summary = summaryOf({ side, verdict, plan, pro, con, reasons, ptsDiff });
  const goals = [primary, other(primary)].map((c) => goalFor(P, M, endgame, reasons, c, side));

  if (!facts.some((f) => f.startsWith('Material'))) facts.unshift(`Material: White ${M.pts.w}, Black ${M.pts.b} (pawn 1, knight and bishop 3, rook 5, queen 9).`);
  if (endgame) facts.push('This is an endgame: kings should come forward, and passed pawns grow in value.');
  return { verdict, side, summary, pro, con, goals, facts, plan, endgame };
}
