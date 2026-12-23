// comments.js - Rookie's one-line comment on each reviewed move.
//
//   moveComment(record, ctx, move, nextEval) -> 'Nf3 is the top move, keeping the balance.'
//
// `record` is the ReviewMove (analysis.js), `ctx` the facts its classification used
// ({ma, mb, bestMate, afterMate, flag, opp}), `move` the game move and `nextEval` the
// engine's view of the position after it (for the opponent's best reply).

import { Board, PIECE_VALUE, PIECE_NAME } from '../chess/chess.js';
import { exchangeInfo } from './exchange.js';
import { ERROR_NAME } from './classes.js';
import { SIDE, FAR_MATE } from '../chess/words.js';

const pick = (list, seed) => list[Math.abs(seed) % list.length];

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
  const reply = nextEval?.lines?.[0]?.pv?.[0];
  if (!reply) return null;
  const target = new Board(mv.fenAfter).pieceAt(reply.slice(2, 4));
  if (!target || target[0] !== r.color) return null;
  const ex = exchangeInfo(mv.fenBefore, mv.uci);
  if (ex.lossAfter < 2) return null;
  const piece = target[1];
  return { piece, free: piece === 'Q' || ex.lossAfter >= PIECE_VALUE[piece] - 0.5 };
}

function blameReason(r, c, mv, nextEval) {
  const Opp = SIDE[c.opp], Me = SIDE[r.color];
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

/** Net material won by `uci`, counted only when the mover wasn't already behind (so
 *  recaptures that merely restore the balance don't "win material"). */
function gainOf(fen, uci) {
  const b = new Board(fen);
  if (b.material(b.turn) < 0) return 0;
  return exchangeInfo(fen, uci).gain;
}

/** The name of the moved piece when it is itself what's offered, else null. */
function offered(r, c, mv) {
  const b = new Board(mv.fenBefore), ex = c.flag?.sac;
  const p = b.pieceAt(mv.from), took = b.pieceAt(mv.to);
  if (!p || (ex && ex.lossAfter + (took ? PIECE_VALUE[took[1]] : 0) < PIECE_VALUE[p[1]] - 0.5)) return null;
  return PIECE_NAME[p[1]];
}

function brilliantComment(r, c, mv, seed) {
  const what = offered(r, c, mv) ?? 'material';
  const tail = /[+#]$/.test(r.san) ? 'tears open the king' : (c.ma >= 80 ? 'is decisive' : 'is fully justified');
  const left = c.flag?.left;
  if (left && left.sq !== mv.to) {   // a threat ignored: the piece offered isn't the one that moved
    const piece = `${PIECE_NAME[left.type]} on ${left.sq}`;
    return pick([
      `${r.san}!! is a stunner: it leaves the ${piece} to be taken, and the sacrifice ${tail}.`,
      `${r.san}!! is a stunner. Ignoring the threat to the ${piece} ${tail}.`,
    ], seed);
  }
  return pick([
    `${r.san}!! is a stunner: the ${what} sacrifice ${tail}.`,
    `${r.san}!! — a stunning ${what} sacrifice that ${tail}.`,
    `${r.san}!! is a stunner. Giving up the ${what} ${tail}.`,
  ], seed);
}

function bestComment(r, c, mv, seed) {
  const san = r.san;
  if (c.flag === 'mate') return pick([`${san} is checkmate!`, `${san} delivers checkmate.`, `${san} — checkmate. Well played!`], seed);
  if (c.afterMate !== null && c.afterMate > 0) return pick([`${san} is the top move, with mate in ${c.afterMate} to follow.`, `${san} is the engine's first choice — mate in ${c.afterMate} is coming.`], seed);
  if (san.includes('x') && gainOf(mv.fenBefore, mv.uci) >= 2) return pick([`${san} is the top move, winning material.`, `${san} is the engine's first choice and wins material.`], seed);
  return pick([`${san} is the top move, ${keepPhrase(c.ma, seed)}.`, `${san} is just what the engine wanted, ${keepPhrase(c.ma, seed + 1)}.`, `${san} is the engine's top choice, ${keepPhrase(c.ma, seed + 2)}.`], seed);
}

function missComment(r, c, mv, seed) {
  const san = r.san, best = r.bestSan, Opp = SIDE[c.opp];
  if (c.bestMate !== null && c.bestMate > 0) {
    return `${san} misses mate in ${c.bestMate}. ${best ? best + ' was the way to finish' : 'There was a forced win'}.`;
  }
  if (!best) return `${san} lets ${Opp}'s mistake go unpunished.`;
  return r.bestUci && gainOf(mv.fenBefore, r.bestUci) >= 2
    ? pick([`${san} misses the chance to win material. ${best} would have punished ${Opp}'s mistake.`,
      `${san} is a missed chance — ${best} wins material after ${Opp}'s error.`], seed)
    : pick([`${san} is a missed chance. ${best} would have punished ${Opp}'s mistake.`,
      `${san} lets ${Opp} off the hook — ${best} was the way to cash in.`], seed);
}

function errorComment(r, c, mv, nextEval, seed) {
  const san = r.san, best = r.bestSan;
  const why = blameReason(r, c, mv, nextEval);
  if (r.classification === 'inaccuracy') {
    const bestPart = best ? `${best} was better` : 'There was something better';
    return why
      ? pick([`${san}?! is an inaccuracy — ${why}. ${bestPart}.`, `${san}?! is an inaccuracy: ${why}. ${bestPart}.`], seed)
      : pick([`${san}?! is an inaccuracy. ${bestPart}.`, `${san}?! is imprecise. ${bestPart}, ${keepPhrase(c.mb, seed)}.`], seed);
  }
  const [mark, noun, fallback] = r.classification === 'mistake'
    ? ['?', 'a mistake', 'There was a better move'] : ['??', 'a blunder', 'Almost anything else was better'];
  const bestPart = best ? `${best} was best, ${keepPhrase(c.mb, seed)}` : fallback;
  return why ? `${san}${mark} is ${noun}: ${why}. ${bestPart}.` : `${san}${mark} is ${noun}. ${bestPart}.`;
}

/** What makes the move what it is, for longer commentary (rookie/show.js): {why: "it hangs the
 *  rook" | null} for an error, {sac: {piece, square, ignored}} for a brilliant move (piece null
 *  when it is not one piece; ignored: another piece moved), {bait} for a sly one, else null. */
export function moveFacts(r, c, mv, nextEval) {
  if (ERROR_NAME[r.classification]) return { why: blameReason(r, c, mv, nextEval) };
  if (r.classification === 'sly') return { bait: c.flag.bait };
  if (r.classification !== 'brilliant') return null;
  const { left } = c.flag;
  if (left && left.sq !== mv.to) return { sac: { piece: PIECE_NAME[left.type], square: left.sq, ignored: true } };
  return { sac: { piece: offered(r, c, mv), square: mv.to, ignored: false } };
}

export function moveComment(r, c, mv, nextEval) {
  return comment(r, c, mv, nextEval).replace(/\bmate in (\d+)/g, (said, n) => (n > FAR_MATE ? 'a forced mate' : said));
}

function comment(r, c, mv, nextEval) {
  const seed = r.ply * 7 + r.san.length;
  const san = r.san, best = r.bestSan;
  switch (r.classification) {
    case 'book':
      return r.opening
        ? pick([`This is opening theory. ${r.opening}.`, `${san} is still theory — ${r.opening}.`, `${san} is theory: ${r.opening}.`], seed)
        : `${san} is opening theory.`;
    case 'forced':
      return pick([`${san} was the only legal move.`, `${san} was forced — there was nothing else.`], seed);
    case 'brilliant': return brilliantComment(r, c, mv, seed);
    case 'great': {
      const what = c.ma >= 90 ? 'wins' : c.ma >= 65 ? 'keeps the advantage' : c.ma > 35 ? 'holds the balance' : 'keeps the game going';
      return pick([`${san}! is a sharp find — the only one that ${what}.`, `${san}! Sharply spotted: it is the only move that ${what}.`], seed);
    }
    case 'best': return bestComment(r, c, mv, seed);
    case 'excellent':
      return best
        ? pick([`${san} is strong. ${best} was slightly more precise.`, `${san} is a strong move; ${best} was only a touch better.`, `${san} is strong, ${keepPhrase(c.ma, seed)}.`], seed)
        : `${san} is a strong move.`;
    case 'good':
      return best
        ? pick([`${san} is solid, but ${best} was stronger.`, `${san} is a decent move. ${best} was better.`, `${san} is fine, though ${best} was more accurate.`], seed)
        : `${san} is a solid move.`;
    case 'sly': {
      const { san: take, refutation } = c.flag.bait;
      const answer = nextEval?.lines?.[0]?.pvSan?.[0];
      return `${san} is a sly try: ${take} looks tempting but ${refutation ? `runs into ${refutation}` : 'backfires'}.`
        + `${answer ? ` ${answer} is the right answer.` : ''}${best ? ` ${best} was better against perfect play.` : ''}`;
    }
    case 'inaccuracy': case 'mistake': case 'blunder': return errorComment(r, c, mv, nextEval, seed);
    case 'miss': return missComment(r, c, mv, seed);
    default: return `${san}.`;
  }
}
