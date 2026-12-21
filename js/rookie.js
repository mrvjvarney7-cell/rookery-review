// rookie.js - Rookie the coach: key moments, study tips and retry feedback.
// Pure functions over a finished review (analysis.js) and game (chess.js); no DOM.

const SIDE = { w: 'White', b: 'Black' };
export const RETRY_CLASSES = new Set(['inaccuracy', 'mistake', 'miss', 'blunder']);
const LABEL = { inaccuracy: 'an inaccuracy', mistake: 'a mistake', miss: 'a missed win', blunder: 'a blunder',
  brilliant: 'brilliant', great: 'great' };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Win chance (0-100) for `color` from a White-POV win%. */
export const povWin = (w, color) => (color === 'w' ? w : 100 - w);

/** Points the mover's winning chances dropped with this move (0-100 scale). */
export function moveLoss(m) {
  return Math.max(0, povWin(m.winBefore, m.color) - povWin(m.winAfter, m.color));
}

/** "23." for a White move, "23…" for Black's, from the FEN before the move. */
export function moveLabel(fenBefore, color) {
  const n = parseInt(String(fenBefore || '').split(' ')[5], 10) || 1;
  return color === 'w' ? `${n}.` : `${n}…`;
}

/** Game phase of a position: opening, middlegame or endgame. */
export function phaseOf(fen, ply) {
  const board = String(fen).split(' ')[0];
  let npm = 0, queens = 0;
  for (const ch of board) {
    const t = ch.toLowerCase();
    if ('nbrq'.includes(t)) npm += VAL[t];
    if (t === 'q') queens++;
  }
  if ((queens === 0 && npm <= 26) || npm <= 16) return 'endgame';
  if (ply <= 20 && npm >= 54) return 'opening';
  return 'middlegame';
}

/**
 * Rookie's notes on a reviewed game.
 * names = { w, b } display names. Returns { moments: [{ply, color, kind, cls, text, retry}], tips: [string] }.
 */
export function rookieNotes(review, game, names = { w: 'White', b: 'Black' }) {
  const moments = [], tips = [];
  if (!review || !review.moves || !review.moves.length || !game) return { moments, tips };
  const rm = review.moves;
  const label = (i) => `${moveLabel(game.moves[i].fenBefore, rm[i].color)} ${rm[i].san}`;

  for (const c of ['w', 'b']) {
    const idx = rm.map((m, i) => i).filter((i) => rm[i].color === c);
    // Biggest slip.
    const errs = idx.filter((i) => RETRY_CLASSES.has(rm[i].classification));
    if (errs.length) {
      const i = errs.reduce((a, b) => (moveLoss(rm[b]) > moveLoss(rm[a]) ? b : a));
      const m = rm[i];
      moments.push({ ply: i + 1, color: c, kind: 'slip', cls: m.classification, retry: true,
        text: `${names[c]}'s biggest slip: ${label(i)}, ${LABEL[m.classification]}. ${SIDE[c]}'s winning chances fell from ${Math.round(povWin(m.winBefore, c))}% to ${Math.round(povWin(m.winAfter, c))}%.`
          + ' Can you find a better move?' });
    }
    // Best moment.
    const shine = idx.find((i) => rm[i].classification === 'brilliant') ?? idx.find((i) => rm[i].classification === 'great');
    if (shine !== undefined) {
      moments.push({ ply: shine + 1, color: c, kind: 'shine', cls: rm[shine].classification,
        text: `${names[c]}'s best moment: ${label(shine)}, a ${LABEL[rm[shine].classification]} move.` });
    }
  }

  // Turning point: the move after which the eventual leader stayed ahead for good.
  const graph = review.graph || [];
  const last = graph[graph.length - 1];
  if (typeof last === 'number' && Math.abs(last - 50) >= 25 && graph.length > 8) {
    const leader = last > 50 ? 'w' : 'b';
    let k = graph.length - 1;
    while (k > 0 && povWin(graph[k - 1], leader) > 60) k--;
    // graph[k] is the first position of the final run; the move that led to it is k - 1.
    if (k > 0 && k < graph.length - 1 && !moments.some((m) => m.ply === k)) {
      const i = k - 1;
      moments.push({ ply: k, color: rm[i].color, kind: 'turn', cls: rm[i].classification,
        text: `The turning point: after ${label(i)}, ${SIDE[leader]} took the lead and kept it.` });
    }
  }
  moments.sort((a, b) => a.ply - b.ply);

  // Study tips: where each side's errors happened.
  for (const c of ['w', 'b']) {
    const errs = rm.map((m, i) => i).filter((i) => rm[i].color === c && RETRY_CLASSES.has(rm[i].classification));
    const moves = rm.filter((m) => m.color === c).length;
    if (!moves) continue;
    if (!errs.length) {
      tips.push(`${names[c]} made no inaccuracies or worse. A clean game.`);
      continue;
    }
    const by = { opening: 0, middlegame: 0, endgame: 0 };
    for (const i of errs) by[phaseOf(game.moves[i].fenBefore, i + 1)]++;
    const [phase, n] = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    if (errs.length >= 2 && n / errs.length >= 0.6) {
      tips.push(`${n === errs.length ? 'All' : 'Most'} of ${names[c]}'s ${errs.length} errors came in the ${phase}. That's the phase to study.`);
    } else {
      tips.push(`${names[c]} made ${errs.length === 1 ? 'one error' : `${errs.length} errors`}, spread across the game.`);
    }
  }
  return { moments, tips };
}

/**
 * Judge a retry attempt. lossPct = how many win-% points the tried move gives up compared
 * with the position before the original move. Returns { solved, grade, text }.
 */
export function judgeRetry({ uci, san, bestUci, bestSan, playedUci, lossPct }) {
  if (uci === bestUci) return { solved: true, grade: 'best', text: `Yes! ${san} is the move Stockfish wanted.` };
  if (uci === playedUci) return { solved: false, grade: 'same', text: `That's the move from the game, the one we're trying to improve on. Try something else.` };
  if (lossPct == null) return { solved: false, grade: 'unknown', text: `I couldn't check ${san}. Try again.` };
  if (lossPct <= 2) return { solved: true, grade: 'excellent', text: `${san} works too: it's practically as good as ${bestSan || 'the engine move'}. Well found!` };
  if (lossPct <= 5) return { solved: false, grade: 'good', text: `${san} is a decent move, but there's something stronger. Have another go.` };
  if (lossPct <= 15) return { solved: false, grade: 'weak', text: `${san} gives away about ${Math.round(lossPct)}% of your winning chances. Look for something sharper.` };
  return { solved: false, grade: 'bad', text: `${san} would make things worse: about ${Math.round(lossPct)}% of your winning chances gone. Check what your opponent can do after it.` };
}
