// lineReview.js - classifies the moves of the side line being explored, as the game's own
// moves are. The missing positions are searched one at a time on an engine of their own, so
// the live lines and play mode's checks carry on meanwhile.
//
// Each move of S.explore.line gets `review`, its ReviewMove (analysis.js), once it is known.

import { evalPosition } from '../engine/engine.js';
import { withMoves, reviewSoFar } from '../review/liveReview.js';
import { sacrificesInDoubt, lookAgain } from '../review/secondLook.js';
import { possibleTraps, tryBait } from '../review/traps.js';
import { react } from '../look/reactions.js';
import { S, stage, engines } from './state.js';
import { fenAtPly, isExploring, lastMove } from './position.js';
import { renderReviewed } from './nav.js';
import { rookieEl } from './coach.js';
import { toast, errMsg } from './dom.js';

const MOVE_TIME = 3000;       // ms, per position
const MAX_KNOWN = 3000;       // positions remembered

const known = new Map();      // FEN -> evaluation (evalPosition), from reviews and side lines
const tried = new Set();      // `${search} ${FEN after the move}`: second looks and traps done
let job = null;               // {key, ctrl}: the running search

/** Keep a finished review's evaluations: its side lines start from them. */
export function rememberEvals(game, evals) {
  if (known.size + evals.length > MAX_KNOWN) { known.clear(); tried.clear(); }
  evals.forEach((e, i) => known.set(fenAtPly(game, i), e));
}

/** The game up to the branch continued with the side line, and what is known about it. */
function lineGame({ branch, line }) {
  const game = withMoves(S.game, branch, line.map((m) => m.uci));
  const evals = Array.from({ length: game.moves.length + 1 },
    (_, i) => known.get(fenAtPly(game, i)) ?? (i <= branch ? S.play?.evals[i] : undefined));
  const review = reviewSoFar(game, evals);
  line.forEach((m, k) => {
    const rm = review.moves[branch + k];
    m.review = rm.classification ? rm : null;
  });
  return { game, evals, review };
}

/** The next search the line needs: {key, run(engine, signal) -> [[ply, evaluation], ...]}. */
function nextSearch({ branch }, { game, evals, review }) {
  const fen = (i) => fenAtPly(game, i);
  const missing = evals.findIndex((e) => !e);
  if (missing >= 0) {
    return { key: `eval ${fen(missing)}`, run: async (eng, signal) =>
      [[missing, await evalPosition(eng, fen(missing), { depth: S.depth, movetime: MOVE_TIME, signal })]] };
  }
  const again = (name, search, ply) => ({ key: `${name} ${fen(ply)}`, run: async (eng, signal) => {
    const out = await search(eng, game, evals, ply, { depth: S.depth, signal });
    return [ply - 1, ply].map((i) => [i, out[i]]);
  } });
  const done = (name, ply) => ply <= branch || tried.has(`${name} ${fen(ply)}`);
  const [doubt] = sacrificesInDoubt(game, review, (ply) => done('look', ply));
  if (doubt) return again('look', lookAgain, doubt);
  const trap = possibleTraps(game, review, evals).find((ply) => !done('trap', ply));
  return trap ? again('trap', tryBait, trap) : null;
}

function stop() {
  job?.ctrl.abort();
  job = null;
}

/** Called on every render: label the side line's moves and search what is still missing. */
export function checkLine() {
  if (!isExploring(S) || !S.review || S.running || S.show) { stop(); return; }
  const ex = S.explore;
  const line = lineGame(ex);
  const next = nextSearch(ex, line);
  if (!next) { stop(); return; }
  if (job?.key === next.key) return;
  stop();
  search(next, line.game);
}

async function search({ key, run }, game) {
  const ctrl = new AbortController();
  const me = { key, ctrl };
  job = me;
  try {
    const eng = await engines.get('line');
    if (job !== me) return;
    const found = await run(eng, ctrl.signal);
    if (job !== me) return;
    for (const [i, entry] of found) known.set(fenAtPly(game, i), entry);
  } catch (e) {
    if (job !== me) return;
    job = null;
    if (e.name === 'AbortError') return;
    console.error(e);
    toast(`Couldn't check that move: ${errMsg(e)}`);
    return;
  }
  tried.add(key);
  job = null;
  if (!isExploring(S)) return;
  const was = lastMove(S).cls;
  checkLine();                               // labels what is known now, and goes on
  renderReviewed();
  const now = lastMove(S);
  if (now.cls && now.cls !== was && !S.retry) react(now.cls, { rookieEl: rookieEl(), board: stage.board, square: now.to });
}
