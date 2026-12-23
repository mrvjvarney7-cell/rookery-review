import { test, assert, assertEqual } from './harness.js';
import { STARTPOS } from '../js/chess/chess.js';
import { bookReady } from '../js/review/openings.js';
import { reviewGame } from '../js/review/analysis.js';
import { newGame, withMoves } from '../js/review/liveReview.js';
import { S, engines } from '../js/ui/state.js';
import { initialGameState, lastMove } from '../js/ui/position.js';
import { checkLine, rememberEvals } from '../js/ui/lineReview.js';

await bookReady;

const E = (cp, ...pv) => ({ lines: [{ multipv: 1, depth: 10, score: { cp }, pv, pvSan: null }] });

test('side line: its moves are classified from the evaluations known and searched', async () => {
  const saved = { ...S }, get = engines.get;
  const game = withMoves(newGame(STARTPOS), 0, ['a2a4', 'e7e5', 'h2h4']);
  const evals = [E(20, 'e2e4'), E(-10, 'e7e5'), E(-20, 'e2e4'), E(-60, 'd7d5')];
  const line = withMoves(game, 2, ['g2g4', 'd7d5']).moves.slice(2)
    .map((m) => ({ fen: m.fenAfter, san: m.san, uci: m.uci, from: m.from, to: m.to }));
  const asked = [];
  try {
    // Never answers: only what is asked for matters here.
    engines.get = async (kind) => { asked.push(kind); return { analyse: (fen) => { asked.push(fen); return new Promise(() => {}); } }; };
    rememberEvals(game, evals);
    Object.assign(S, initialGameState(), { game, review: reviewGame(game, evals), ply: 2, running: false, show: null,
      explore: { branch: 2, line, idx: 1 } });
    checkLine();
    await new Promise((r) => setTimeout(r));
    assertEqual(asked[0], 'line');
    assertEqual(asked[1], line[0].fen, 'the first unknown position is searched');
    assertEqual(lastMove(S).cls, null, 'not known yet');
    const longer = withMoves(game, 2, line.map((m) => m.uci));
    rememberEvals(longer, [...evals.slice(0, 3), E(-400, 'd7d5'), E(-400, 'e2e4')]);
    checkLine();
    assertEqual(lastMove(S).cls, 'blunder');
    assert(line[0].review.comment.startsWith('g4'), line[0].review.comment);
    assertEqual(line[1].review.classification, 'best');
    assertEqual(asked.length, 2, 'nothing more to search');
    assertEqual(game.moves.length, 3, 'the game is untouched');
  } finally { S.explore = null; checkLine(); engines.get = get; Object.assign(S, saved); }
});
