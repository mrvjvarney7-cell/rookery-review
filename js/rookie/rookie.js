// rookie.js - Rookie the coach: key moments, study tips and the rules of the retry game.
// Pure functions over a finished review (analysis.js) and game (pgn.js); no DOM.

import { gamePhase, PIECE_NAME } from '../chess/chess.js';
import { RETRY_CLASSES, ERROR_NAME } from '../review/classes.js';
import { winPct, povWin } from '../engine/score.js';
import { SIDE, moveLabel } from '../chess/words.js';

/** @typedef {import('../review/analysis.js').Review} Review */
/** @typedef {import('../review/analysis.js').ReviewMove} ReviewMove */

/** Points the mover's winning chances dropped with this move (0-100 scale). */
export function moveLoss(m) {
  return Math.max(0, povWin(m.winBefore, m.color) - povWin(m.winAfter, m.color));
}

/** Plies (1-based) of `color`'s moves that Rookie can retry. */
export const retryPlies = (moves, color) => moves
  .flatMap((m, i) => (m.color === color && RETRY_CLASSES.has(m.classification) && m.bestUci ? [i + 1] : []));

/** The next of them after ply `after`, going back to the start of the game for any that were
 *  skipped; 0 when all are in `done` (a Set of plies). */
export function nextRetryPly(moves, after, color, done = new Set()) {
  const left = retryPlies(moves, color).filter((ply) => !done.has(ply));
  return left.find((ply) => ply > after) ?? left[0] ?? 0;
}

/** The biggest slip and best moment of each side, and the turning point of the game. */
function keyMoments(rm, graph, game, names) {
  const moments = [];
  const label = (i) => `${moveLabel(game.moves[i].fenBefore, rm[i].color)} ${rm[i].san}`;
  for (const c of ['w', 'b']) {
    const idx = rm.map((m, i) => i).filter((i) => rm[i].color === c);
    const errs = idx.filter((i) => RETRY_CLASSES.has(rm[i].classification));
    if (errs.length) {
      const i = errs.reduce((a, b) => (moveLoss(rm[b]) > moveLoss(rm[a]) ? b : a));
      const m = rm[i];
      moments.push({ ply: i + 1, color: c, kind: 'slip', cls: m.classification, retry: true,
        text: `${names[c]}'s biggest slip: ${label(i)}, ${ERROR_NAME[m.classification]}. ${SIDE[c]}'s winning chances fell from ${Math.round(povWin(m.winBefore, c))}% to ${Math.round(povWin(m.winAfter, c))}%.`
          + ' Can you find a better move?' });
    }
    const shine = idx.find((i) => rm[i].classification === 'brilliant') ?? idx.find((i) => rm[i].classification === 'great');
    if (shine !== undefined) {
      moments.push({ ply: shine + 1, color: c, kind: 'shine', cls: rm[shine].classification,
        text: `${names[c]}'s best moment: ${label(shine)}, ${rm[shine].classification === 'brilliant' ? 'a stunner' : 'a sharp find'}.` });
    }
  }
  // Turning point: the move after which the eventual leader stayed ahead for good.
  const last = graph[graph.length - 1];
  if (typeof last === 'number' && Math.abs(last - 50) >= 25 && graph.length > 8) {
    const leader = last > 50 ? 'w' : 'b';
    let k = graph.length - 1;
    while (k > 0 && povWin(graph[k - 1], leader) > 60) k--;
    // graph[k] is the first position of the final run; the move that led to it is k - 1.
    if (k > 0 && k < graph.length - 1 && !moments.some((m) => m.ply === k)) {
      moments.push({ ply: k, color: rm[k - 1].color, kind: 'turn', cls: rm[k - 1].classification,
        text: `The turning point: after ${label(k - 1)}, ${SIDE[leader]} took the lead and kept it.` });
    }
  }
  return moments.sort((a, b) => a.ply - b.ply);
}

/** Where each side's errors happened. */
function studyTips(rm, game, names) {
  const tips = [];
  for (const c of ['w', 'b']) {
    if (!rm.some((m) => m.color === c)) continue;
    const errs = rm.map((m, i) => i).filter((i) => rm[i].color === c && RETRY_CLASSES.has(rm[i].classification));
    if (!errs.length) {
      tips.push(`${names[c]} made no inaccuracies or worse. A clean game.`);
      continue;
    }
    const by = { opening: 0, middlegame: 0, endgame: 0 };
    for (const i of errs) by[gamePhase(game.moves[i].fenBefore, i + 1)]++;
    const [phase, n] = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    if (errs.length >= 2 && n / errs.length >= 0.6) {
      tips.push(`${n === errs.length ? 'All' : 'Most'} of ${names[c]}'s ${errs.length} errors came in the ${phase}. That's the phase to study.`);
    } else {
      tips.push(`${names[c]} made ${errs.length === 1 ? 'just one error' : `${errs.length} errors, spread across the game`}.`);
    }
  }
  return tips;
}

/**
 * Rookie's notes on a reviewed game. names = { w, b } display names.
 * @param {Review} review
 * @returns {{moments: {ply: number, color: string, kind: 'slip'|'shine'|'turn', cls: string, text: string, retry?: boolean}[], tips: string[]}}
 */
export function rookieNotes(review, game, names = SIDE) {
  if (!review.moves.length) return { moments: [], tips: [] };
  return { moments: keyMoments(review.moves, review.graph, game, names), tips: studyTips(review.moves, game, names) };
}

/** Rookie's hint: which piece the best move uses. `piece` is a code like 'wN'. */
export function retryHint(piece, from) {
  const name = PIECE_NAME[piece[1]];
  return `Hint: it's a ${name} move. Look at your ${name} on ${from}.`;
}

/** The reaction (reactions.js) for each grade of a retry attempt. */
const GRADE_REACTION = { best: 'brilliant', excellent: 'great', weak: 'mistake', bad: 'blunder' };

/**
 * Judge a retry attempt. winBefore is the mover's win% (0-100) before the original move;
 * scoreAfter the engine's White-POV score after the tried move (null if it couldn't be
 * checked). Returns { solved, grade, text, reaction }.
 */
export function judgeRetry({ uci, san, bestUci, bestSan, playedUci, color, winBefore, scoreAfter }) {
  const verdict = (solved, grade, text) => ({ solved, grade, text, reaction: GRADE_REACTION[grade] ?? null });
  if (uci === bestUci) return verdict(true, 'best', `Yes! ${san} is the move Rookery2 wanted.`);
  if (uci === playedUci) return verdict(false, 'same', 'That\'s the move from the game, the one we\'re trying to improve on. Try something else.');
  if (!scoreAfter) return verdict(false, 'unknown', `I couldn't check ${san}. Try again.`);
  const lossPct = Math.max(0, winBefore - povWin(winPct(scoreAfter), color));
  if (lossPct <= 2) return verdict(true, 'excellent', `${san} works too: it's practically as good as ${bestSan || 'the engine move'}. Well found!`);
  if (lossPct <= 5) return verdict(false, 'good', `${san} is a decent move, but there's something stronger. Have another go.`);
  if (lossPct <= 15) return verdict(false, 'weak', `${san} gives away about ${Math.round(lossPct)}% of your winning chances. Look for something sharper.`);
  return verdict(false, 'bad', `${san} would make things worse: about ${Math.round(lossPct)}% of your winning chances gone. Check what your opponent can do after it.`);
}
