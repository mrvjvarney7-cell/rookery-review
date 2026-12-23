// why.js - what a move does and why it was good or bad, in words Rookie can say aloud
// (rookie/show.js). Pure functions, no DOM. Everything said is checked on the board or taken
// from the engine's lines; when there is nothing definite to say, the answer is null.
//
//   moveIdea(fen, move, line)  what it does: 'taking over the open e-file' | null. `line`: the
//                        engine's moves after it, so that a capture is only called a win if it is one
//   whyBad(m, replies, fenBefore, fenAfter)  what is wrong with the move `m`: {text: sentences,
//                        line: null | {at, sans, say, rest}, the same told while the moves are shown}
//   sayReason(r)         an explain.js reason in a short spoken sentence
//   resignReason(fen, loser, plies)  why there is nothing left to play for
//
// Players are called White and Black here; show.js puts their names in.

import { Board, PIECE_NAME, PIECE_VALUE, gamePhase } from '../chess/chess.js';
import { SIDE, other, joinList, num, FAR_MATE } from '../chess/words.js';
import { exchangeInfo } from '../review/exchange.js';
import { explainPosition } from './explain.js';
import { MOVE, spoken } from './spoken.js';

const FILES = 'abcdefgh';
const value = (t) => (t === 'K' ? 100 : PIECE_VALUE[t]);
const rel = (sq, c) => (c === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));       // 1 = own back rank
const centre = (sq) => Math.max(Math.abs(FILES.indexOf(sq[0]) - 3.5), Math.abs(Number(sq[1]) - 4.5));

function piecesOf(b) {
  const out = [];
  b.board().forEach((row, r) => row.forEach((code, f) => { if (code) out.push({ sq: `${FILES[f]}${8 - r}`, c: code[0], t: code[1] }); }));
  return out;
}

/** "a pawn", "the exchange", "a whole rook": about `n` points of material. */
export function amount(n) {
  return n < 1.5 ? 'a pawn' : n < 2.5 ? 'about two pawns\' worth of material' : n < 3.5 ? 'a piece'
    : n < 5.5 ? 'a rook\'s worth of material' : n < 7.5 ? 'a pile of material' : 'a queen\'s worth of material';
}

/** The material on the board after `sans` from `fen`, for `c`, against the start. */
const tally = (fen, sans, c) => play(fen, sans).material(c) - new Board(fen).material(c);

/** Material `c` ends up ahead or behind after `sans` from `fen`, against the start. Captures
 *  still hanging at the end are played out. After a quiet last move they may be protected by a
 *  tactic, so then the smaller of the two counts is used. */
function swing(fen, sans, c) {
  const b = new Board(fen), start = b.material(c);
  let settled = null, trading = false;
  for (const [i, san] of sans.entries()) {
    const before = b.fen(), mover = b.turn, had = b.material(mover);
    const m = b.move(san);
    if (!m) break;
    if (i === sans.length - 1) {
      const left = had - exchangeInfo(before, m.uci).lossAfter;
      trading = !!m.captured;
      settled = (mover === c ? left : -left) - start;
    }
  }
  const raw = b.material(c) - start;
  if (settled === null) return raw;
  if (trading) return settled;
  return Math.sign(raw) !== Math.sign(settled) ? 0 : Math.sign(raw) * Math.min(Math.abs(raw), Math.abs(settled));
}

export function moveIdea(fen, move, line = []) {
  const b = new Board(fen), c = b.turn, o = other(c);
  const before = piecesOf(b), endgame = gamePhase(fen) === 'endgame';
  const wasChecked = b.inCheck();
  const threatened = (sq, t) => b.attackers(sq, o).some((s) => value(b.pieceAt(s)[1]) < value(t)) || (b.attackers(sq, o).length > 0 && !b.attackers(sq, c).length);
  const legal = b.legalMoves().find((m) => m.san === move || m.uci === move);
  if (!legal) return null;
  const { from, to } = legal, t = b.pieceAt(from)[1];
  const target = b.pieceAt(to), inDanger = threatened(from, t);
  const guarded = target ? b.attackers(to, o).length > 0 : false;
  const ex = exchangeInfo(fen, legal.uci);
  const m = b.move(legal.uci);
  if (b.isCheckmate()) return null;
  const after = piecesOf(b);
  if (m.promotion) return `making a new ${PIECE_NAME[m.promotion.toUpperCase()]}`;
  const gain = line.length ? Math.min(ex.gain, swing(fen, [legal.san, ...line], c)) : ex.gain;
  if (target && gain >= 1) {
    return `winning ${value(target[1]) > gain + 0.5 ? amount(gain) : `the ${PIECE_NAME[target[1]]}${target[1] === 'P' ? ` on ${to}` : ''}`}`;
  }
  // what the moved piece attacks now: pieces worth more than it, or with nobody guarding them
  const safe = !b.attackers(to, o).length || (b.attackers(to, c).length > 0 && b.attackers(to, o).every((s) => value(b.pieceAt(s)[1]) >= value(t)));
  const hits = !safe ? [] : after.filter((p) => p.c === o && b.attackers(p.sq, c).includes(to)
    && (value(p.t) > value(t) || !b.attackers(p.sq, o).length));
  const name = (p) => (p.t === 'K' ? 'the king' : `the ${PIECE_NAME[p.t]} on ${p.sq}`);
  const big = hits.filter((p) => p.t !== 'P').sort((x, y) => value(y.t) - value(x.t));
  if (big.length >= 2) return `attacking ${joinList(big.slice(0, 2).map(name))} at the same time`;
  if (target) {
    if (target[1] === 'Q' && t === 'Q') return 'trading the queens';
    if (guarded && value(target[1]) === value(t) && t !== 'P') return target[1] === t ? `trading ${PIECE_NAME[t]}s` : `trading the ${PIECE_NAME[t]} for a ${PIECE_NAME[target[1]]}`;
    if (t === 'P' && /^[de][45]$/.test(to)) return 'opening up the centre';
    return null;
  }
  if (/^O-O/.test(m.san)) return 'getting the king to safety';
  if (wasChecked) return t === 'K' ? 'stepping out of check' : 'blocking the check';
  if (big.length && !m.san.endsWith('+')) return `attacking ${name(big[0])}`;
  if (m.san.endsWith('+')) return hits.length > 1 ? `with check, and hitting ${name(hits.find((p) => p.t !== 'K'))} as well` : null;
  if (inDanger && t !== 'P' && safe) return `getting the ${PIECE_NAME[t]} out of trouble`;
  const file = to[0], onFile = (col) => after.some((p) => p.c === col && p.t === 'P' && p.sq[0] === file);
  if (t === 'R' && from[0] !== file && !onFile(c)) return onFile(o) ? `putting the rook on the half-open ${file}-file` : `taking over the open ${file}-file`;
  if (t === 'R' && rel(to, c) === 7 && rel(from, c) !== 7) return 'getting the rook to the seventh rank';
  if (t === 'P') {
    const f = FILES.indexOf(file);
    const free = !after.some((p) => p.c === o && p.t === 'P' && Math.abs(FILES.indexOf(p.sq[0]) - f) <= 1 && rel(p.sq, c) > rel(to, c));
    if (free && rel(to, c) >= 4) return rel(to, c) >= 6 ? 'pushing the passed pawn, which is getting close now' : 'pushing the passed pawn';
    const poked = hits.find((p) => p.t === 'P') ?? after.find((p) => p.c === o && p.t === 'P' && b.attackers(p.sq, c).includes(to));
    if (poked) return `challenging the pawn on ${poked.sq}`;
    if ('de'.includes(file) && rel(to, c) >= 4) return 'taking space in the centre';
    const luft = after.find((p) => p.c === c && p.t === 'K');
    if (rel(luft.sq, c) === 1 && Math.abs(FILES.indexOf(luft.sq[0]) - f) <= 1 && 'agh'.includes(file) && rel(to, c) === 3) return 'giving the king a little air';
    return null;
  }
  // a piece of ours that was short of guards and has one more now
  const helped = after.find((p) => p.c === c && p.sq !== to && p.t !== 'K' && b.attackers(p.sq, o).length > 0 && b.attackers(p.sq, c).length === 1 && b.attackers(p.sq, c)[0] === to
    && !new Board(fen).attackers(p.sq, c).length);
  if (helped) return `protecting ${name(helped)}`;
  if ('NB'.includes(t) && rel(from, c) === 1 && !endgame) return `bringing the ${PIECE_NAME[t]} into the game`;
  if (t === 'K' && endgame && centre(to) < centre(from)) return 'walking the king towards the centre';
  const king = after.find((p) => p.c === o && p.t === 'K');
  if (!endgame && 'QRBN'.includes(t)) {
    const near = (bd) => nearKing(king.sq).filter((s) => bd.attackers(s, c).length).length;
    if (near(b) >= near(new Board(fen)) + 2) return `bringing the ${PIECE_NAME[t]} closer to ${SIDE[o]}'s king`;
  }
  if (t === 'N' && centre(to) <= 1.5 && centre(from) > centre(to)) return 'putting the knight in the middle of the board';
  if (before.length && t === 'R' && after.some((p) => p.c === c && 'RQ'.includes(p.t) && p.sq !== to && p.sq[0] === file && b.attackers(p.sq, c).includes(to))) return `doubling up on the ${file}-file`;
  return null;
}

function nearKing(sq) {
  const f = FILES.indexOf(sq[0]), r = Number(sq[1]), out = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((i || j) && FILES[f + i] && r + j >= 1 && r + j <= 8) out.push(FILES[f + i] + (r + j));
  return out;
}

/** A move without its check, for the middle of a sentence. */
export const brief = (san) => spoken(san).replace('castles', 'castling').replace(/, check(mate)?$/, '');

// ------------------------------------------------------------------ positions
const SAY = [
  [/^pressure on the (.+)$/, (r, o, x) => `${SIDE[r.side]} is ${r.attackers > 1 ? 'piling up the pressure' : 'leaning'} on the ${x[1]}, and no pawn can help to defend it`],
  [/^the far-reaching bishop on (..)$/, (r, o, x) => `${SIDE[r.side]}'s bishop on ${x[1]} has a long open diagonal${/king/.test(r.text) ? `, pointing right at ${SIDE[o]}'s king` : ''}`],
  [/^the far-reaching rook on (..)$/, (r, o, x) => `${SIDE[r.side]}'s rook on ${x[1]} can swing across the whole board`],
  [/^the rook on the (open|half-open) (.)-file$/, (r, o, x) => (x[1] === 'open' ? `${SIDE[r.side]}'s rook has the open ${x[2]}-file to itself` : `${SIDE[r.side]}'s rook is looking down the half-open ${x[2]}-file`)],
  [/seventh rank/, (r) => `${SIDE[r.side]} has a rook on the seventh rank, eating pawns from the side and locking the king in`],
  [/bishop pair/, (r) => `${SIDE[r.side]} has both bishops, and they get stronger as the board opens up`],
  [/^a passed pawn$/, (r) => `${SIDE[r.side]} has a passed pawn on ${r.squares[0]}, and no enemy pawn can ever stop it`],
  [/^passed pawns$/, (r) => `${SIDE[r.side]} has passed pawns on ${joinList(r.squares)}, and no enemy pawn can stop them`],
  [/weak pawns$/, (r, o) => `${SIDE[o]}'s pawns are split up and need looking after`],
  [/^the fixed pawn on (..)$/, (r, o, x) => `${SIDE[o]}'s pawn on ${x[1]} is stuck, and no other pawn can ever protect it`],
  [/exposed king$/, (r, o) => `${SIDE[o]}'s king is short of cover${/open file/.test(r.text) ? ', with an open file right next to it' : ''}`],
  [/active king$/, (r) => `${SIDE[r.side]}'s king is the more active one, and in an endgame that counts for a lot`],
  [/^the knight outpost on (..)$/, (r, o, x) => `${SIDE[r.side]}'s knight on ${x[1]} is sitting on a dream square, because no pawn can ever chase it away`],
  [/passive (\w+)$/, (r, o, x) => `${SIDE[o]}'s ${x[1]} on ${r.squares[0]} has almost nowhere to go`],
  [/bad bishop$/, (r, o) => `${SIDE[o]}'s bishop on ${r.squares[0]} is stuck behind its own pawns`],
  [/more active pieces$/, (r) => `${SIDE[r.side]}'s pieces are far more active`],
  [/more space$/, (r, o) => `${SIDE[r.side]} has more space, and ${SIDE[o]}'s pieces are getting in each other's way`],
];

/** One sentence for a reason, without its full stop; null when it has no spoken form. */
export function sayReason(r) {
  for (const [re, say] of SAY) {
    const x = re.exec(r.tag);
    if (x) return say(r, other(r.side), x);
  }
  return null;
}

const reasonsAt = (fen) => { const e = explainPosition(fen); return [...e.pro, ...e.con]; };

/** Things worth pointing out in a position, weightiest first: [{key, side, say, squares}]. */
export function features(fen) {
  return reasonsAt(fen).sort((a, b) => b.w - a.w)
    .map((r) => ({
      key: `${r.side} ${r.tag}`, side: r.side, say: sayReason(r), squares: r.squares ?? [],
      kind: r.tag.replace(/\b[a-h][1-8]\b|\b[a-h]-file\b|^(White|Black)'s /g, '').replace(/ +/g, ' ').trim(),
      minor: r.kind === 'pressure' && r.attackers < 2,       // true of some pawn in most positions
    })).filter((f) => f.say);
}

const play = (fen, sans) => { const b = new Board(fen); for (const s of sans) if (!b.move(s)) break; return b; };

// ------------------------------------------------------------------ what went wrong
/** Sentences on what is wrong with `m`: what it allows, what it gives up, or what it does to
 *  the position. `replies`: the engine's line after it (SAN). At least one is returned. */
export function whyBad(m, replies, fenBefore, fenAfter) {
  const c = m.color, o = other(c), X = SIDE[c], Y = SIDE[o], out = [];
  const plain = (text) => ({ text, line: null });
  /** `sans`, the engine's moves from here, are what `text[at]` and on is about. `say` tells it
   *  move by move, `rest` tells it when the first of them has been seen already, and `soon`
   *  is enough when the game itself is about to go that way. */
  const shown = (text, at, sans, say, rest = null, soon = null) => ({ text, line: { at, sans, say, rest, soon } });
  const listed = (sans) => joinList(sans.map((x) => MOVE + inWords(x)));
  const reply = replies[0], mates = m.facts?.why && /^it (allows|misses) mate in (\d+)/.exec(m.facts.why);
  const far = mates && Number(mates[2]) > FAR_MATE;
  if (mates?.[1] === 'allows') {
    const lets = `It lets ${Y} ${far ? 'force checkmate in the long run' : `give checkmate in ${mates[2]}`}`;
    const text = [`${lets}${reply ? `, starting with ${brief(reply)}` : ''}.`];
    const end = replies.findIndex((x) => x.endsWith('#')) + 1, sans = replies.slice(0, end);
    if (!end) return plain(text);
    return shown(text, 0, sans, [`${lets}.`, `${sentence(listed(sans))}.`],
      end > 1 ? [`Next comes ${listed(sans.slice(1))}.`] : null, `And ${Y} finds the checkmate. Watch.`);
  }
  if (mates) return plain([`There was a ${far ? 'long, forced checkmate' : `checkmate in ${mates[2]}`} here${m.bestSan ? `, starting with ${brief(m.bestSan)}` : ''}.`]);
  const played = swing(fenBefore, [m.san, ...replies], c), best = m.bestPvSan.length ? swing(fenBefore, m.bestPvSan, c) : 0;

  if (played <= -1 && best - played >= 1 && reply) {
    const after = new Board(fenAfter), hit = after.legalMoves().find((x) => x.san === reply);
    const target = hit && after.pieceAt(hit.to), idea = moveIdea(fenAfter, reply, replies.slice(1));
    if (target && /^winning/.test(idea ?? '')) {
      const piece = `the ${PIECE_NAME[target[1]]} on ${hit.to}`, was = new Board(fenBefore);
      const from = m.uci.slice(0, 2);
      out.push(`Now ${Y} simply takes ${piece}.`);
      if (hit.to !== m.uci.slice(2, 4) && !after.attackers(hit.to, c).length) {
        out.push(was.attackers(hit.to, c).includes(from) ? `The ${PIECE_NAME[was.pieceAt(from)[1]]} that just moved was the one protecting it.` : 'Nothing is protecting it.');
      } else if (!after.attackers(hit.to, c).length) out.push('Nothing protects it there.');
      else if (hit.to === m.uci.slice(2, 4)) out.push('It isn\'t safe on that square.');
    } else if (replies.length > 2) {
      // As many moves as it takes for the board to show what was won.
      let n = 3;
      while (n < replies.length && Math.abs(tally(fenBefore, [m.san, ...replies.slice(0, n)], c) - played) > 0.5) n++;
      const sans = replies.slice(0, n), why = idea ? `, ${idea}` : '';
      const end = `and when the dust settles ${Y} has won ${amount(-played)}.`;
      return shown([`It runs into ${brief(reply)}${why}. Then come ${joinList(sans.slice(1).map(brief))}, ${end}`], 0, sans,
        [`It runs into ${MOVE}${inWords(reply)}${why}.`, `Then come ${listed(sans.slice(1))}, ${end}`],
        [`Next come ${listed(sans.slice(1))}, ${end}`], `Watch the next few moves: ${Y} comes out ${amount(-played)} ahead.`);
    } else {
      const why = idea ? `, ${idea}` : '';
      return shown([`After ${brief(reply)}${why}, ${Y} wins ${amount(-played)}.`], 0, replies.slice(0, 1), [`After ${MOVE}${inWords(reply)}${why}, ${Y} wins ${amount(-played)}.`]);
    }
    return shown(out, 0, [reply], out.map((t) => t.replace('simply takes', `${MOVE}simply takes`)));
  }
  if (best >= 1 && best - played >= 1) {
    return plain([`It passes up ${amount(best - Math.max(played, 0))}. ${sentence(brief(m.bestSan))} ${/x/.test(m.bestSan) ? 'was there for the taking' : 'would have won it'}.`]);
  }

  // A reply that hits something big is the reason, whatever comes of it.
  const strong = reply && moveIdea(fenAfter, reply, replies.slice(1));
  if (/^winning|at the same time|attacking the (queen|rook)|and hitting/.test(strong || '')) {
    return shown([`It runs straight into ${brief(reply)}, ${strong}.`], 0, [reply], [`It runs straight into ${MOVE}${inWords(reply)}, ${strong}.`]);
  }

  // A knight or bishop sent home again has wasted its moves.
  const [from, to] = [m.uci.slice(0, 2), m.uci.slice(2, 4)], moved = new Board(fenBefore).pieceAt(from)[1];
  if ('NB'.includes(moved) && rel(to, c) === 1 && rel(from, c) > 1 && gamePhase(fenBefore) !== 'endgame') {
    out.push(`The ${PIECE_NAME[moved]} goes back to the back rank, and all that time is lost.`);
  }

  // Nothing falls: compare the positions the two moves lead to, one reply later.
  if (m.bestPvSan.length) {
    const now = features(play(fenAfter, replies.slice(0, 1)).fen()), then = features(play(fenBefore, m.bestPvSan.slice(0, 2)).fen());
    const had = features(fenBefore);
    const gives = now.find((f) => f.side === o && !then.some((g) => g.key === f.key) && !had.some((g) => g.key === f.key));
    if (gives) return plain([...out, `Now ${gives.say}.`]);
    const gone = had.find((f) => f.side === c && !/leaning|looking down/.test(f.say) && then.some((g) => g.key === f.key) && !now.some((g) => g.key === f.key));
    if (gone) return plain([...out, `One move earlier you could still say that ${gone.say}. Not any more.`]);
    const missed = then.find((f) => f.side === c && !now.some((g) => g.key === f.key) && !had.some((g) => g.key === f.key));
    if (missed) return plain([...out, `After ${brief(m.bestSan)}, ${missed.say}. This move lets that go.`]);
    const keeps = now.find((f) => f.side === o && !/leaning|open/.test(f.say) && !then.some((g) => g.key === f.key));
    if (keeps) return plain([...out, `It does nothing about the main problem: ${keeps.say}.`]);
  }
  // What either side gets to do next, in the engine's lines.
  const first = (fen, sans) => {
    for (let i = 0; i < sans.length; i += 2) {
      const idea = moveIdea(play(fen, sans.slice(0, i)).fen(), sans[i], sans.slice(i + 1));
      if (idea && !/out of trouble|check/.test(idea)) return { i, san: sans[i], idea };
    }
    return null;
  };
  const plan = first(fenBefore, m.bestPvSan.slice(0, 5)), theirs = first(fenAfter, replies.slice(0, 5));
  if (theirs?.i === 0) {
    return shown([...out, `It gives ${Y} time for ${brief(theirs.san)}, ${theirs.idea}.`], out.length, [reply],
      [`It gives ${Y} time for ${MOVE}${inWords(reply)}, ${theirs.idea}.`]);
  }
  if (plan?.i === 0) return plain([...out, `${X} had something more useful to do: ${brief(plan.san)}, ${plan.idea}.`]);
  if (plan) return plain([...out, `The better plan was ${brief(m.bestSan)}, so that ${X} can follow up with ${brief(plan.san)}, ${plan.idea}.`]);
  if (theirs) return plain([...out, `After ${brief(reply)}, ${Y} is ready for ${brief(theirs.san)}, ${theirs.idea}.`]);
  if (out.length) return plain(out);
  const pct = (w) => Math.round(c === 'w' ? w : 100 - w);
  return plain([`It's a small slip that costs a bit of ground: ${X}'s winning chances go from ${pct(m.winBefore)} percent to ${pct(m.winAfter)}.`]);
}

/** A move among other words: "castling kingside", "knight f3". */
const inWords = (san) => spoken(san).replace('castles', 'castling');
const sentence = (s) => s.replace(/[a-z]/i, (ch) => ch.toUpperCase());

// ------------------------------------------------------------------ giving up
/** Why `loser` has nothing left to play for: a clause for "White resigns, because ...".
 *  `plies`: half-moves until mate, when it is forced; `line`: the engine's moves from here. */
export function resignReason(fen, loser, plies = null, line = []) {
  const b = new Board(fen), winner = other(loser);
  if (plies && plies <= 2 * FAR_MATE) return plies <= 2 ? 'checkmate is coming on the very next move' : `it's mate in ${num(Math.ceil(plies / 2))} and nothing stops it`;
  const all = piecesOf(b), down = b.material(winner);
  const pawns = all.filter((p) => p.c === winner && p.t === 'P' && rel(p.sq, winner) >= 6);
  const count = (c, t) => all.filter((p) => p.c === c && p.t === t).length;
  const extra = ['Q', 'R', 'B', 'N'].filter((t) => count(winner, t) > count(loser, t));
  if (down >= 2.5 && extra.length) {
    const lost = `${SIDE[loser]} is ${down - PIECE_VALUE[extra[0]] > 2.5 ? 'miles behind on material' : `down a ${PIECE_NAME[extra[0]]}`}`;
    return all.some((p) => p.c === loser && 'QR'.includes(p.t)) ? `${lost} with nothing to show for it` : `${lost} and has nothing left to attack with`;
  }
  const won = line.length ? swing(fen, line, winner) : 0;
  if (won >= 1) return b.turn === loser ? `even after the best defence, ${brief(line[0])}, ${SIDE[winner]} wins ${amount(won)}` : `${brief(line[0])} is coming, and it wins ${amount(won)}`;
  if (pawns.length) return `the pawn on ${pawns[0].sq} is about to become a queen`;
  const f = features(fen).find((x) => x.side === winner);
  return f ? `there's nothing useful left to do. ${f.say}` : 'every road from here leads to the same place';
}
