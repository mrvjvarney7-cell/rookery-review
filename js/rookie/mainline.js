// mainline.js - what Stockfish's main line achieves, in words: material won, promotion, mate.
//
//   describeLine(fen, {score, pv}) -> {san, delta, plies, text, side, mate} | null (no line)

import { Board, PIECE_VALUE, PIECE_NAME } from '../chess/chess.js';
import { SIDE, other, plural, some, points, joinList } from '../chess/words.js';
import { isMateScore } from '../engine/score.js';

function pointsOf(b) {
  const t = { w: 0, b: 0 };
  for (const row of b.board()) for (const code of row) if (code) t[code[0]] += PIECE_VALUE[code[1]];
  return t;
}

/** "winning the rook on d8", "winning two pawns". */
function wonText(caps, A) {
  const B = other(A);
  const won = {};
  for (const x of caps[A]) won[x.t] = (won[x.t] || 0) + 1;
  for (const x of caps[B]) won[x.t] = (won[x.t] || 0) - 1;
  return Object.entries(won).filter(([, n]) => n > 0).sort((x, y) => PIECE_VALUE[y[0]] - PIECE_VALUE[x[0]])
    .map(([t, n]) => {
      const mine = caps[A].filter((x) => x.t === t);
      return n === 1 && mine.length === 1 ? `the ${PIECE_NAME[t]} on ${mine[0].sq}` : some(n, PIECE_NAME[t]);
    });
}

/** Plays the engine's line (White-POV score) from `fen` and says what it wins.
 *  Throws on a bad FEN; returns null when there is no line to describe. */
export function describeLine(fen, line) {
  if (!line || !Array.isArray(line.pv) || !line.pv.length) return null;
  const b = new Board(fen);
  const start = pointsOf(b);
  const caps = { w: [], b: [] }, promos = [], san = [];
  const maxPly = Math.min(line.pv.length, 12);
  for (let i = 0; i < line.pv.length; i++) {
    const mover = b.turn;
    const mv = b.move(line.pv[i]);
    if (!mv) break;
    san.push(mv.san);
    if (mv.captured) caps[mover].push({ t: mv.captured, sq: mv.to });
    if (mv.promotion) promos.push({ side: mover, t: mv.promotion, file: mv.to[0] });
    // Stop after the first dozen plies, unless a capture sequence is still going on.
    if (i + 1 >= maxPly && !mv.captured) break;
    if (i + 1 >= maxPly + 4) break;
  }
  const end = pointsOf(b);
  const delta = (end.w - end.b) - (start.w - start.b);   // + = White gained
  const res = { san, delta, plies: san.length, text: '', side: null, mate: null };
  if (isMateScore(line.score) && line.score.mate) {
    res.side = line.score.mate > 0 ? 'w' : 'b';
    res.mate = Math.abs(line.score.mate);
    res.text = `${SIDE[res.side]} has a forced mate in ${res.mate}.`;
    return res;
  }
  const promo = promos[0];
  const promoWord = (p, verb) => (p.t === 'q' ? (verb ? 'queens' : 'queening') : (verb ? 'promotes' : 'promoting'));
  if (Math.abs(delta) >= 1) {
    const A = delta > 0 ? 'w' : 'b';
    const what = wonText(caps, A);
    const gains = [];
    if (what.length) gains.push(`winning ${joinList(what)}`);
    if (promo && promo.side === A) gains.push(`${promoWord(promo, false)} the ${promo.file}-pawn`);
    res.side = A;
    res.text = `In Stockfish's main line ${SIDE[A]} comes out ${points(Math.abs(delta))} ahead within ${plural(Math.ceil(san.length / 2), 'move')}`
      + (gains.length ? `, ${joinList(gains)}` : '') + '.';
  } else if (promo) {
    res.side = promo.side;
    res.text = `In Stockfish's main line ${SIDE[promo.side]} ${promoWord(promo, true)} the ${promo.file}-pawn.`;
  } else {
    res.text = `Stockfish's main line doesn't win material in the next few moves, so the edge is long-term: it rests on the factors above.`;
  }
  return res;
}
