import { test, assert, assertEqual, assertDeepEqual } from './harness.js';
import { STARTPOS } from '../js/chess/chess.js';
import { parsePgn } from '../js/chess/pgn.js';
import { bookReady } from '../js/review/openings.js';
import { reviewGame } from '../js/review/analysis.js';
import { newGame, withMoves, checkedMoves, reviewSoFar } from '../js/review/liveReview.js';

await bookReady;

const E = (cp, ...pv) => ({ lines: [{ multipv: 1, depth: 10, score: { cp }, pv, pvSan: null }] });
const CLASSES = (r) => r.moves.map((m) => m.classification);

test('live review: a game built move by move equals the parsed one', () => {
  const pgn = parsePgn('1. e4 e5 2. Nf3 Nc6 *');
  let g = newGame(STARTPOS);
  for (const uci of ['e2e4', 'e7e5', 'g1f3', 'b8c6']) g = withMoves(g, g.moves.length, [uci]);
  assertDeepEqual(g.moves, pgn.moves);
  assertEqual(g.result, '*');
  const cut = withMoves(g, 1, ['c7c5']);
  assertDeepEqual(cut.moves.map((m) => m.san), ['e4', 'c5']);
  assertEqual(g.moves.length, 4, 'the original game is untouched');
});

test('live review: checkmate ends the game with a result', () => {
  const g = withMoves(newGame(STARTPOS), 0, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
  assertEqual(g.result, '0-1');
  assertEqual(withMoves(g, 3).result, '*', 'taken back');
});

test('live review: moves wait until the positions on both sides are evaluated', () => {
  const g = withMoves(newGame(STARTPOS), 0, ['f2f3', 'e7e5', 'g2g4']);
  const none = reviewSoFar(g, []);
  assertDeepEqual(CLASSES(none), [null, null, null]);
  assertDeepEqual(none.scores, [null, null, null, null]);
  assertEqual(none.players.w.accuracy, null);
  const evals = [E(20, 'e2e4'), E(-60, 'e7e5'), E(-60, 'd2d4')];
  assertEqual(checkedMoves(g, evals), 2);
  const r = reviewSoFar(g, evals);
  assert(r.moves[0].classification && r.moves[1].classification, 'two moves classified');
  assertEqual(r.moves[2].classification, null);
  assertEqual(r.moves[2].san, 'g4');
  assertEqual(r.graph.length, 4);
  assertEqual(r.graph[3], null);
  assertEqual(typeof r.players.w.accuracy, 'number');
});

test('live review: a fully checked game gets the normal review', () => {
  const g = withMoves(newGame(STARTPOS), 0, ['f2f3', 'e7e5', 'g2g4']);
  const evals = [E(20, 'e2e4'), E(-60, 'e7e5'), E(-60, 'd2d4'), { lines: [{ multipv: 1, depth: 10, score: { mate: -1 }, pv: ['d8h4'], pvSan: null }] }];
  assertDeepEqual(reviewSoFar(g, evals), reviewGame(g, evals));
  assertEqual(reviewSoFar(g, evals).moves[2].classification, 'blunder');
});
