// explain.js - plain-English reasons behind an evaluation.
//
// explainPosition(fen, line) looks at the position the way a coach would: material and
// imbalances, pawn structure, king safety, piece activity, loose pieces, and what
// Stockfish's main line actually achieves. It returns a verdict, a one-line summary and
// ranked reasons for each side. Rules of thumb only: the engine's number comes from
// search, so the main line is shown alongside. Pure functions, no DOM.

import { Board } from './chess.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const FILES = 'abcdefgh';
const SIDE = { w: 'White', b: 'Black' };
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

const other = (c) => (c === 'w' ? 'b' : 'w');
const sqn = (s) => FILES[s & 7] + ((s >> 3) + 1);
const fileOf = (s) => s & 7;
const rankOf = (s) => s >> 3;
const relRank = (s, c) => (c === 'w' ? rankOf(s) : 7 - rankOf(s));   // 0 = own back rank
const isLight = (s) => ((fileOf(s) + rankOf(s)) & 1) === 1;
const num = (n) => NUM[n] ?? String(n);
const plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
const some = (n, word) => (n === 1 ? `a ${word}` : plural(n, word));
const desc = (p) => `${NAME[p.t]} on ${sqn(p.sq)}`;
const points = (n) => `${n} point${n === 1 ? '' : 's'}`;

export function joinList(items) {
  const a = items.filter(Boolean);
  if (a.length <= 1) return a[0] || '';
  return `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
}

// ------------------------------------------------------------------ board model
function readBoard(fen) {
  const b = new Board(fen);
  const grid = b.board();
  const sq = new Array(64).fill(null), pieces = [];
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const code = grid[r][f];
      if (!code) continue;
      const p = { sq: (7 - r) * 8 + f, c: code[0], t: code[1].toLowerCase() };
      sq[p.sq] = p;
      pieces.push(p);
    }
  }
  pieces.sort((x, y) => fileOf(x.sq) - fileOf(y.sq) || rankOf(x.sq) - rankOf(y.sq));
  const P = { b, sq, pieces, turn: b.turn, att: { w: [], b: [] } };
  for (let s = 0; s < 64; s++) { P.att.w.push([]); P.att.b.push([]); }
  for (const p of pieces) for (const t of attacksFrom(P, p)) P.att[p.c][t].push(p);
  return P;
}

function attacksFrom(P, p) {
  const f = fileOf(p.sq), r = rankOf(p.sq), out = [];
  const ok = (ff, rr) => ff >= 0 && ff < 8 && rr >= 0 && rr < 8;
  const steps = (list) => { for (const [df, dr] of list) if (ok(f + df, r + dr)) out.push((r + dr) * 8 + f + df); };
  const slide = (list) => {
    for (const [df, dr] of list) {
      for (let ff = f + df, rr = r + dr; ok(ff, rr); ff += df, rr += dr) {
        out.push(rr * 8 + ff);
        if (P.sq[rr * 8 + ff]) break;
      }
    }
  };
  if (p.t === 'p') steps(p.c === 'w' ? [[-1, 1], [1, 1]] : [[-1, -1], [1, -1]]);
  else if (p.t === 'n') steps(KNIGHT);
  else if (p.t === 'k') steps([...ORTHO, ...DIAG]);
  else if (p.t === 'b') slide(DIAG);
  else if (p.t === 'r') slide(ORTHO);
  else slide([...ORTHO, ...DIAG]);
  return out;
}

const mobility = (P, p) => attacksFrom(P, p).filter((s) => !P.sq[s] || P.sq[s].c !== p.c).length;

function countMaterial(pieces) {
  const cnt = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const p of pieces) if (p.t !== 'k') cnt[p.c][p.t]++;
  const pts = { w: 0, b: 0 }, npm = { w: 0, b: 0 };
  for (const c of ['w', 'b']) {
    for (const t of ['p', 'n', 'b', 'r', 'q']) {
      pts[c] += cnt[c][t] * VAL[t];
      if (t !== 'p') npm[c] += cnt[c][t] * VAL[t];
    }
  }
  return { cnt, pts, npm };
}

// ------------------------------------------------------------------ features
// Each reason: { side, w (rough weight in pawns), text, tag (short phrase for the summary), squares }

function materialReasons(P, M, endgame, out, facts) {
  const { cnt, pts } = M;
  const extra = { w: [], b: [] };
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    const d = cnt.w[t] - cnt.b[t];
    if (d > 0) extra.w.push([t, d]);
    if (d < 0) extra.b.push([t, -d]);
  }
  const phrase = (arr) => joinList(arr.map(([t, n]) => some(n, NAME[t])));
  const ptsLine = `On the usual count that's ${pts.w} v ${pts.b} in points`;
  if (!extra.w.length && !extra.b.length) { facts.push('Material is level.'); return; }

  for (const A of ['w', 'b']) {
    const B = other(A);
    const ea = extra[A], eb = extra[B];
    // The exchange: a rook against a minor piece, perhaps with pawns as compensation.
    const minor = eb.find(([t, n]) => (t === 'b' || t === 'n') && n === 1);
    const pawnsB = eb.find(([t]) => t === 'p');
    if (ea.length === 1 && ea[0][0] === 'r' && ea[0][1] === 1 && minor && eb.length === (pawnsB ? 2 : 1)) {
      const k = pawnsB ? pawnsB[1] : 0;
      out.push({ side: A, w: 2, kind: 'material', tag: `the exchange (a rook for a ${NAME[minor[0]]})`,
        text: `${SIDE[A]} is the exchange up: a rook against a ${NAME[minor[0]]}.`
          + (k ? ` ${SIDE[B]} has ${plural(k, 'pawn')} for it. ${ptsLine}, ${pts.w === pts.b ? 'so material is level' : `${Math.abs(pts.w - pts.b)} in ${SIDE[pts.w > pts.b ? 'w' : 'b']}'s favour`}.` : '') });
      if (k) {
        out.push({ side: B, w: k, kind: 'material', tag: `${plural(k, 'extra pawn')}`,
          text: `${SIDE[B]} has ${plural(k, 'pawn')} for the exchange.` });
      }
      if (endgame) {
        const mn = NAME[minor[0]];
        out.push({ side: A, w: 0.6, kind: 'imbalance', tag: `a rook that outclasses a ${mn} in an endgame`,
          text: minor[0] === 'b'
            ? `In an endgame a rook is usually stronger than a bishop. It reaches both colours of square and both wings at once, so it can hunt pawns the bishop can't protect.`
            : `In an endgame a rook is usually stronger than a knight. It works at long range and switches wings in one move; the knight is slow.` });
      }
      return;
    }
  }
  const diff = pts.w - pts.b;
  if (!extra.b.length || !extra.w.length) {
    const A = extra.w.length ? 'w' : 'b';
    out.push({ side: A, w: Math.abs(diff), kind: 'material', tag: `the extra ${extra[A].length === 1 && extra[A][0][1] === 1 ? NAME[extra[A][0][0]] : 'material'}`,
      text: `${SIDE[A]} is ${points(Math.abs(diff))} up in material: ${phrase(extra[A])} more.` });
    return;
  }
  const text = `White has ${phrase(extra.w)} more; Black has ${phrase(extra.b)} more. ${ptsLine}.`;
  if (Math.abs(diff) >= 1) {
    const A = diff > 0 ? 'w' : 'b';
    out.push({ side: A, w: Math.abs(diff), kind: 'material', tag: 'more material', text });
  } else facts.push(text);
}

function bishopReasons(P, M, endgame, out, facts) {
  const bishops = { w: [], b: [] };
  for (const p of P.pieces) if (p.t === 'b') bishops[p.c].push(p);
  for (const c of ['w', 'b']) {
    const o = other(c);
    const pair = bishops[c].length >= 2 && new Set(bishops[c].map((p) => isLight(p.sq))).size === 2;
    const oppPair = bishops[o].length >= 2 && new Set(bishops[o].map((p) => isLight(p.sq))).size === 2;
    if (pair && !oppPair) {
      out.push({ side: c, w: 0.4, kind: 'imbalance', tag: 'the bishop pair',
        text: `${SIDE[c]} has the bishop pair. Between them the two bishops cover every square, which counts for more as the board opens up.`,
        squares: bishops[c].map((p) => p.sq) });
    }
  }
  // Opposite-coloured bishops in an endgame: a well-known drawing factor.
  const { cnt } = M;
  if (endgame && bishops.w.length === 1 && bishops.b.length === 1 && isLight(bishops.w[0].sq) !== isLight(bishops.b[0].sq)
    && cnt.w.n + cnt.b.n + cnt.w.r + cnt.b.r + cnt.w.q + cnt.b.q === 0) {
    facts.push('The bishops run on opposite colours. Such endgames are often drawn even a pawn or two down, because the defender can blockade on squares the other bishop never reaches.');
  }
  // A bishop hemmed in by its own pawns.
  for (const c of ['w', 'b']) {
    const own = P.pieces.filter((p) => p.c === c && p.t === 'p');
    for (const bp of bishops[c]) {
      const same = own.filter((p) => isLight(p.sq) === isLight(bp.sq));
      if (own.length >= 3 && same.length >= 3 && same.length * 3 >= own.length * 2 && mobility(P, bp) <= 4) {
        out.push({ side: other(c), w: 0.3, kind: 'activity', tag: `${SIDE[c]}'s bad bishop`,
          text: `${SIDE[c]}'s bishop on ${sqn(bp.sq)} is a "bad" bishop: ${num(same.length)} of ${SIDE[c] === 'White' ? 'White' : 'Black'}'s ${plural(own.length, 'pawn')} sit on its colour and block it.`,
          squares: [bp.sq] });
      }
    }
  }
}

function pawnFacts(P, c) {
  const o = other(c);
  const own = P.pieces.filter((p) => p.c === c && p.t === 'p');
  const opp = P.pieces.filter((p) => p.c === o && p.t === 'p');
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

function pawnReasons(P, out) {
  const info = { w: pawnFacts(P, 'w'), b: pawnFacts(P, 'b') };
  for (const c of ['w', 'b']) {
    const o = other(c), I = info[c];
    // Passed pawns.
    if (I.passed.length) {
      let w = 0;
      const notes = [];
      for (const p of I.passed) {
        const rel = relRank(p.sq, c);
        w += 0.2 + 0.08 * (rel - 1) ** 2;
        const protectedBy = P.att[c][p.sq].some((q) => q.t === 'p');
        if (protectedBy) w += 0.2;
        const stop = p.sq + (c === 'w' ? 8 : -8);
        const blocker = P.sq[stop] && P.sq[stop].c === o ? P.sq[stop] : null;
        if (rel >= 5) notes.push(`the ${FILES[fileOf(p.sq)]}-pawn is only ${plural(7 - rel, 'square')} from queening`);
        if (blocker) { w *= 0.6; notes.push(`the ${FILES[fileOf(p.sq)]}-pawn is blockaded by the ${desc(blocker)}`); }
        else if (protectedBy) notes.push(`the ${FILES[fileOf(p.sq)]}-pawn is protected by another pawn`);
      }
      const list = joinList(I.passed.map((p) => sqn(p.sq)));
      out.push({ side: c, w, kind: 'pawns', tag: I.passed.length === 1 ? 'a passed pawn' : 'passed pawns',
        text: `${SIDE[c]} has ${I.passed.length === 1 ? 'a passed pawn' : `${num(I.passed.length)} passed pawns`} on ${list}: no enemy pawn can stop ${I.passed.length === 1 ? 'it' : 'them'} on the way to queening${notes.length ? `, and ${joinList(notes)}` : ''}.`,
        squares: I.passed.map((p) => p.sq) });
    }
    // Weak pawns, reported when clearly worse than the other side's.
    if (I.weakness - info[o].weakness >= 0.4) {
      const parts = [];
      if (I.isolated.length) parts.push(`${I.isolated.length === I.own.length ? `all ${num(I.own.length)}` : `${num(I.isolated.length)} of ${num(I.own.length)}`} are isolated (${joinList(I.isolated.map((p) => sqn(p.sq)))})`);
      if (I.doubled.length) parts.push(`the ${joinList(I.doubled.map((f) => FILES[f]))}-pawns are doubled`);
      out.push({ side: o, w: I.weakness - info[o].weakness, kind: 'pawns', tag: `${SIDE[c]}'s weak pawns`,
        text: `${SIDE[c]}'s pawns are weak: ${joinList(parts)}. Pawns like these can't protect each other, so ${SIDE[c]}'s pieces end up guarding them instead of attacking.`,
        squares: [...I.isolated.map((p) => p.sq)] });
    }
    // A pawn under fire that no pawn can protect, held only by a piece: that piece is tied down.
    for (const p of I.own) {
      const atk = P.att[o][p.sq].filter((q) => q.t !== 'k');
      const def = P.att[c][p.sq];
      if (!atk.length || !def.length || def.some((q) => q.t === 'p')) continue;
      const hitsBack = attacksFrom(P, p);
      if (atk.some((q) => hitsBack.includes(q.sq))) continue;                  // it can take its attacker
      if (P.turn === c && atk.some((q) => P.att[c][q.sq].length)) continue;  // attacker can be taken now
      const guard = def;
      if (!guard.length || atk.length > def.length) continue;   // a pawn that simply falls is reported as loose
      out.push({ side: o, w: guard.some((q) => q.t !== 'k') ? 0.45 : 0.25, kind: 'pressure', tag: `pressure on the ${sqn(p.sq)} pawn`,
        text: `${SIDE[c]}'s pawn on ${sqn(p.sq)} is attacked by the ${joinList(atk.map(desc))}. No pawn can protect it, so ${guard.length === 1 ? `the ${desc(guard[0])} is` : `the ${joinList(guard.map(desc))} are`} tied to its defence.`,
        squares: [p.sq, ...atk.map((q) => q.sq), ...guard.map((q) => q.sq)] });
    }
  }
}

function spaceReasons(P, out) {
  const pawns = (c) => P.pieces.filter((p) => p.c === c && p.t === 'p');
  const deep = {};
  for (const c of ['w', 'b']) {
    const o = other(c);
    // Pawns on the fifth rank or beyond that the enemy can't simply capture with a pawn.
    deep[c] = pawns(c).filter((p) => relRank(p.sq, c) >= 4
      && (!P.att[o][p.sq].some((q) => q.t === 'p') || P.att[c][p.sq].some((q) => q.t === 'p')));
  }
  for (const c of ['w', 'b']) {
    const o = other(c);
    if (deep[c].length >= 2 && deep[c].length - deep[o].length >= 2) {
      out.push({ side: c, w: 0.2 * deep[c].length, kind: 'space', tag: 'more space',
        text: `${SIDE[c]}'s pawns on ${joinList(deep[c].map((p) => sqn(p.sq)))} reach deep into ${SIDE[o]}'s half. They take squares away from ${SIDE[o]}'s pieces and cramp ${SIDE[o]}'s position.`,
        squares: deep[c].map((p) => p.sq) });
    }
  }
  // Fixed pawns: blocked by an enemy pawn, not protected by a pawn now and never can be
  // (no friendly pawn behind on a neighbouring file). Permanent targets.
  for (const c of ['w', 'b']) {
    const o = other(c), own = pawns(c);
    for (const p of own) {
      const front = P.sq[p.sq + (c === 'w' ? 8 : -8)];
      if (!front || front.c !== o || front.t !== 'p') continue;
      if (P.att[c][p.sq].some((q) => q.t === 'p')) continue;
      const helper = own.some((q) => Math.abs(fileOf(q.sq) - fileOf(p.sq)) === 1 && relRank(q.sq, c) < relRank(p.sq, c));
      if (helper) continue;
      const atk = P.att[o][p.sq].filter((q) => q.t !== 'p' && q.t !== 'k');
      out.push({ side: o, w: 0.3 + 0.1 * atk.length, kind: 'pawns', tag: `the fixed pawn on ${sqn(p.sq)}`,
        text: `${SIDE[c]}'s pawn on ${sqn(p.sq)} is fixed: ${SIDE[o]}'s pawn on ${sqn(front.sq)} blocks it, and no ${SIDE[c]} pawn can ever protect it. It is a permanent target`
          + (atk.length ? `, already attacked by the ${joinList(atk.map(desc))}.` : '.'),
        squares: [p.sq, front.sq, ...atk.map((q) => q.sq)] });
    }
  }
}

function looseReasons(P, out, facts) {
  if (P.b.inCheck()) facts.push(`${SIDE[P.turn]} is in check.`);
  for (const p of P.pieces) {
    if (p.t === 'k') continue;
    const o = other(p.c);
    const atk = P.att[o][p.sq], def = P.att[p.c][p.sq];
    if (!atk.length) continue;
    const usable = def.length ? atk.filter((q) => q.t !== 'k') : atk;
    if (!usable.length) continue;
    const minAtk = Math.min(...usable.map((q) => (q.t === 'k' ? 100 : VAL[q.t])));
    const cheapest = usable.find((q) => (q.t === 'k' ? 100 : VAL[q.t]) === minAtk);
    const loose = !def.length || minAtk < VAL[p.t];
    if (!loose) continue;
    const gain = def.length ? VAL[p.t] - minAtk : VAL[p.t];
    if (gain < 1) continue;
    // The attacked side is to move and can just capture the attacker: not a real threat.
    if (P.turn === p.c && P.att[p.c][cheapest.sq].length) continue;
    if (P.turn === o) {
      out.push({ side: o, w: gain * 0.8, kind: 'threat', tag: `the chance to win the ${NAME[p.t]} on ${sqn(p.sq)}`,
        text: `${SIDE[o]} can win the ${desc(p)}: it is attacked by the ${desc(cheapest)} and ${def.length ? `is worth more than its attacker` : 'nothing defends it'}.`,
        squares: [p.sq, cheapest.sq] });
    } else {
      out.push({ side: o, w: gain * 0.25, kind: 'threat', tag: `the attack on the ${NAME[p.t]}`,
        text: `${SIDE[p.c]}'s ${desc(p)} is under attack from the ${desc(cheapest)} and has to be looked after this move.`,
        squares: [p.sq, cheapest.sq] });
    }
  }
}

function kingReasons(P, M, endgame, out) {
  const kings = { w: P.pieces.find((p) => p.c === 'w' && p.t === 'k'), b: P.pieces.find((p) => p.c === 'b' && p.t === 'k') };
  if (!kings.w || !kings.b) return;
  if (endgame) {
    const cen = (s) => Math.max(Math.abs(fileOf(s) - 3.5), Math.abs(rankOf(s) - 3.5));
    const d = cen(kings.w.sq) - cen(kings.b.sq);
    if (Math.abs(d) >= 1.5) {
      const A = d < 0 ? 'w' : 'b', B = other(A);
      out.push({ side: A, w: 0.25 * Math.abs(d), kind: 'king', tag: `${SIDE[A]}'s active king`,
        text: `${SIDE[A]}'s king on ${sqn(kings[A].sq)} is more active than ${SIDE[B]}'s on ${sqn(kings[B].sq)}. In an endgame the king is a fighting piece, and a central king reaches pawns on both wings.`,
        squares: [kings[A].sq, kings[B].sq] });
    }
    return;
  }
  const danger = {}, notes = {};
  for (const c of ['w', 'b']) {
    const o = other(c), k = kings[c].sq, kf = fileOf(k), rel = relRank(k, c);
    const zone = [k, ...attacksFrom(P, kings[c])];
    const hits = zone.reduce((s, q) => s + P.att[o][q].filter((a) => a.t !== 'p' && a.t !== 'k').length, 0);
    const files = [kf - 1, kf, kf + 1].filter((f) => f >= 0 && f < 8);
    const ownPawns = P.pieces.filter((p) => p.c === c && p.t === 'p');
    const shielded = files.filter((f) => ownPawns.some((p) => fileOf(p.sq) === f && relRank(p.sq, c) > rel && relRank(p.sq, c) <= rel + 2)).length;
    const open = files.filter((f) => !ownPawns.some((p) => fileOf(p.sq) === f)).length;
    const queen = M.cnt[o].q > 0;
    const central = (kf === 3 || kf === 4) && rel <= 1;
    let d = 0.12 * hits + 0.25 * (files.length - shielded) + 0.2 * open + (central && queen ? 0.4 : 0);
    if (!queen) d *= 0.5;
    danger[c] = d;
    const n = [];
    if (files.length - shielded >= 2) n.push('few pawns in front of it');
    if (open) n.push(`${open === 1 ? 'an open file' : `${num(open)} open files`} beside it`);
    if (hits >= 3) n.push(`${num(Math.min(hits, 10))} enemy attacks on the squares around it`);
    if (central && queen) n.push('it is still in the centre');
    notes[c] = n;
  }
  for (const c of ['w', 'b']) {
    const o = other(c);
    if (danger[c] - danger[o] >= 0.5 && notes[c].length) {
      out.push({ side: o, w: danger[c] - danger[o], kind: 'king', tag: `${SIDE[c]}'s exposed king`,
        text: `${SIDE[c]}'s king on ${sqn(kings[c].sq)} is exposed: ${joinList(notes[c])}.`, squares: [kings[c].sq] });
    }
  }
}

function activityReasons(P, out) {
  const ownPawnOnFile = (c, f) => P.pieces.some((p) => p.c === c && p.t === 'p' && fileOf(p.sq) === f);
  const mob = { w: 0, b: 0 };
  for (const p of P.pieces) {
    if (!'nbrq'.includes(p.t)) continue;
    const c = p.c, o = other(c), m = mobility(P, p);
    mob[c] += m;
    if (p.t === 'r') {
      const f = fileOf(p.sq);
      if (!ownPawnOnFile(c, f)) {
        const targets = P.pieces.filter((q) => q.c === o && q.t === 'p' && fileOf(q.sq) === f);
        const open = !targets.length;
        const hit = attacksFrom(P, p).map((s) => P.sq[s]).find((q) => q && q.c === o && q.t === 'p' && fileOf(q.sq) === f);
        out.push({ side: c, w: open ? 0.3 : 0.2, kind: 'activity', tag: `the rook on the ${open ? 'open' : 'half-open'} ${FILES[f]}-file`,
          text: `${SIDE[c]}'s rook on ${sqn(p.sq)} controls the ${open ? 'open' : 'half-open'} ${FILES[f]}-file${hit ? ` and presses the pawn on ${sqn(hit.sq)}` : ''}.`,
          squares: [p.sq] });
      }
      if (relRank(p.sq, c) === 6 && P.pieces.some((q) => q.c === o && (q.t === 'p' && relRank(q.sq, o) === 1 || q.t === 'k' && relRank(q.sq, o) === 0))) {
        out.push({ side: c, w: 0.5, kind: 'activity', tag: 'a rook on the seventh rank',
          text: `${SIDE[c]}'s rook on ${sqn(p.sq)} has reached the seventh rank, where it attacks pawns from the side and hems in the king.`, squares: [p.sq] });
      }
    }
    if (p.t === 'n') {
      const rel = relRank(p.sq, c), f = fileOf(p.sq);
      const pawnGuard = P.att[c][p.sq].some((q) => q.t === 'p');
      const canBeChased = P.pieces.some((q) => q.c === o && q.t === 'p' && Math.abs(fileOf(q.sq) - f) === 1 && relRank(q.sq, c) > rel);
      if (rel >= 3 && rel <= 5 && pawnGuard && !canBeChased) {
        out.push({ side: c, w: 0.4, kind: 'activity', tag: `the knight outpost on ${sqn(p.sq)}`,
          text: `${SIDE[c]}'s knight on ${sqn(p.sq)} sits on an outpost: a pawn protects it and no enemy pawn can ever chase it away.`, squares: [p.sq] });
      }
    }
    const tight = p.t === 'q' ? 3 : 2;
    // Pieces still on their own back rank are undeveloped rather than trapped.
    if (m <= tight && relRank(p.sq, c) > 0) {
      out.push({ side: o, w: 0.35, kind: 'activity', tag: `${SIDE[c]}'s passive ${NAME[p.t]}`,
        text: `${SIDE[c]}'s ${desc(p)} is hemmed in, with ${m ? `only ${plural(m, 'square')}` : 'no squares'} to go to.`, squares: [p.sq] });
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

// ------------------------------------------------------------------ engine line
function pointsOf(b) {
  const t = { w: 0, b: 0 };
  for (const row of b.board()) for (const code of row) if (code) t[code[0]] += VAL[code[1].toLowerCase()];
  return t;
}

/** What the engine's main line achieves: material won, promotions, mate. */
export function describeLine(fen, line) {
  if (!line || !Array.isArray(line.pv) || !line.pv.length) return null;
  let b;
  try { b = new Board(fen); } catch { return null; }
  const start = pointsOf(b);
  const caps = { w: [], b: [] }, promos = [], san = [];
  const maxPly = Math.min(line.pv.length, 12);
  for (let i = 0; i < line.pv.length; i++) {
    const mover = b.turn;
    const mv = b.move(line.pv[i]);
    if (!mv) break;
    san.push(mv.san);
    if (mv.captured) caps[mover].push({ t: mv.captured, sq: mv.to, ply: i });
    if (mv.promotion) promos.push({ side: mover, t: mv.promotion, file: mv.to[0], ply: i });
    // Stop after the first dozen plies, unless a capture sequence is still going on.
    if (i + 1 >= maxPly && !mv.captured) break;
    if (i + 1 >= maxPly + 4) break;
  }
  const end = pointsOf(b);
  const delta = (end.w - end.b) - (start.w - start.b);   // + = White gained
  const score = line.score || null;
  const res = { san, delta, plies: san.length, text: '', side: null, mate: null };
  if (score && score.mate) {
    res.side = score.mate > 0 ? 'w' : 'b';
    res.mate = Math.abs(score.mate);
    res.text = `${SIDE[res.side]} has a forced mate in ${res.mate}.`;
    return res;
  }
  const promo = promos.find(Boolean);
  if (Math.abs(delta) >= 1) {
    const A = delta > 0 ? 'w' : 'b', B = other(A);
    const won = {};
    for (const x of caps[A]) won[x.t] = (won[x.t] || 0) + 1;
    for (const x of caps[B]) won[x.t] = (won[x.t] || 0) - 1;
    const names = Object.entries(won).filter(([, n]) => n > 0).sort((x, y) => VAL[y[0]] - VAL[x[0]]);
    const what = names.map(([t, n]) => {
      const single = n === 1 && caps[A].filter((x) => x.t === t).length === 1 ? caps[A].find((x) => x.t === t) : null;
      return single ? `the ${NAME[t]} on ${single.sq}` : some(n, NAME[t]);
    });
    res.side = A;
    const moves = Math.ceil(san.length / 2);
    const gains = [];
    if (what.length) gains.push(`winning ${joinList(what)}`);
    if (promo && promo.side === A) gains.push(`${promo.t === 'q' ? 'queening' : 'promoting'} the ${promo.file}-pawn`);
    res.text = `In Stockfish's main line ${SIDE[A]} comes out ${points(Math.abs(delta))} ahead within ${plural(moves, 'move')}`
      + (gains.length ? `, ${joinList(gains)}` : '') + '.';
  } else if (promo) {
    res.side = promo.side;
    res.text = `In Stockfish's main line ${SIDE[promo.side]} ${promo.t === 'q' ? 'queens' : 'promotes'} the ${promo.file}-pawn.`;
  } else {
    res.text = `Stockfish's main line doesn't win material in the next few moves, so the edge is long-term: it rests on the factors above.`;
  }
  return res;
}

// ------------------------------------------------------------------ verdict
export function verdictOf(score) {
  if (!score) return { side: null, level: 0, text: 'Waiting for the engine' };
  if (score.mate !== undefined && score.mate !== null) {
    if (score.mate === 0) {
      const side = score.winner === 'white' ? 'w' : score.winner === 'black' ? 'b' : null;
      return { side, level: 4, text: side ? `${SIDE[side]} has won` : 'The game is over' };
    }
    const side = score.mate > 0 ? 'w' : 'b';
    return { side, level: 4, text: `${SIDE[side]} is winning: mate in ${Math.abs(score.mate)}` };
  }
  const cp = score.cp || 0, a = Math.abs(cp), side = cp > 0 ? 'w' : 'b';
  if (a < 35) return { side: null, level: 0, text: 'The position is about equal' };
  if (a < 90) return { side, level: 1, text: `${SIDE[side]} is slightly better` };
  if (a < 200) return { side, level: 2, text: `${SIDE[side]} is clearly better` };
  return { side, level: 3, text: `${SIDE[side]} is winning` };
}

// ------------------------------------------------------------------ main
/**
 * Explain a position. `line` is the engine's best line ({score, pv}, White-POV score),
 * or null when only the static picture is wanted.
 * Returns { verdict, summary, pro, con, facts, plan, side } where pro/con are the
 * reasons favouring the better / the other side (each {side, w, text, tag, kind, squares}).
 */
export function explainPosition(fen, line = null) {
  let P;
  try { P = readBoard(fen); } catch { return null; }
  const M = countMaterial(P.pieces);
  const endgame = (M.cnt.w.q + M.cnt.b.q === 0 && M.npm.w + M.npm.b <= 26) || M.npm.w + M.npm.b <= 16;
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

  const byWeight = (x, y) => y.w - x.w;
  let side = verdict.side;
  if (!line) {
    // No engine score: lean towards whoever the rules of thumb favour.
    const sum = reasons.reduce((s, r) => s + (r.side === 'w' ? r.w : -r.w), 0);
    side = Math.abs(sum) >= 0.5 ? (sum > 0 ? 'w' : 'b') : null;
  }
  const primary = side || 'w';
  const pro = reasons.filter((r) => r.side === primary).sort(byWeight).slice(0, 5);
  const con = reasons.filter((r) => r.side === other(primary)).sort(byWeight).slice(0, 4);

  // One-line summary.
  let summary;
  const ptsDiff = (M.pts.w - M.pts.b) * (side === 'b' ? -1 : 1);
  let tags = pro.filter((r) => r.kind !== 'material' || ptsDiff < 1).slice(0, 2).map((r) => r.tag);
  if (side && plan && plan.side === side && !plan.mate && Math.abs(plan.delta) >= 1) tags = [...tags.slice(0, 1), "what Stockfish's main line wins"];
  if (side && !pro.length && !(plan && plan.mate)) {
    summary = `None of the usual rules of thumb favour ${SIDE[side]} here, so the edge is concrete: it is in the moves. Follow Stockfish's plan below.`;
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
    summary = tags.length ? `${SIDE[side]} is behind on material but has more than enough for it: ${joinList(tags)}.`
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
  const pts = M.pts;
  if (!facts.some((f) => f.startsWith('Material'))) facts.unshift(`Material: White ${pts.w}, Black ${pts.b} (pawn 1, knight and bishop 3, rook 5, queen 9).`);
  if (endgame) facts.push('This is an endgame: kings should come forward, and passed pawns grow in value.');

  return { verdict, side, summary, pro, con, facts, plan, endgame };
}
