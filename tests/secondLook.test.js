import { test, assert, assertEqual, assertDeepEqual, assertRejects } from './harness.js';
import { bookReady } from '../js/review/openings.js';
import { reviewGame } from '../js/review/analysis.js';
import { newGame, withMoves } from '../js/review/liveReview.js';
import { sacrificesInDoubt, lookAgain, reviewWithSecondLooks } from '../js/review/secondLook.js';

await bookReady;

// The Greek gift: 9. Bxh7+ gives up a bishop for a pawn and an attack.
const GIFT = 'r1bq1rk1/pppn1ppp/4p3/3pP3/3P4/3B1N2/PPP2PPP/R1BQK2R w KQ - 0 9';
const line = (cp, uci) => ({ multipv: 1, depth: 10, score: { cp }, pv: [uci], pvSan: null });
const game = withMoves(newGame(GIFT), 0, ['d3h7']);
const [before, after] = [game.startFen, game.moves[0].fenAfter];
// The first search castles and thinks the sacrifice loses.
const EVALS = [{ lines: [line(60, 'e1g1')] }, { lines: [line(-200, 'g8h7')] }];

/** An engine that answers with the given lines for each FEN and records what it was asked. */
function fakeEngine(answers) {
  const asked = [];
  return { asked, analyse: async (fen, opts) => { asked.push({ fen, depth: opts.depth }); return answers[fen]; } };
}

test('second look: only sacrifices marked as errors', () => {
  const review = reviewGame(game, EVALS);
  assertEqual(review.moves[0].classification, 'blunder');
  assertDeepEqual(sacrificesInDoubt(game, review), [1]);
  assertDeepEqual(sacrificesInDoubt(game, review, (ply) => ply === 1), [], 'already looked at');
  const quiet = withMoves(newGame(GIFT), 0, ['a2a3']);
  const r = reviewGame(quiet, EVALS);
  assertEqual(r.moves[0].classification, 'blunder');
  assertDeepEqual(sacrificesInDoubt(quiet, r), [], 'gives up no material');
});

test('second look: a sacrifice that works becomes brilliant', async () => {
  const eng = fakeEngine({ [after]: [line(250, 'g8h7')], [before]: [line(250, 'd3h7'), line(60, 'e1g1')] });
  const looks = [];
  const review = await reviewWithSecondLooks(eng, game, EVALS, { depth: 18, onLook: (k, n) => looks.push([k, n]) });
  assertEqual(review.moves[0].classification, 'brilliant');
  assertDeepEqual(looks, [[1, 1]]);
  assertDeepEqual(eng.asked, [{ fen: after, depth: 24 }, { fen: before, depth: 24 }]);
  assertEqual(EVALS[1].lines[0].score.cp, -200, 'the given evaluations are untouched');
});

test('second look: a sacrifice that fails stays an error after one search', async () => {
  const eng = fakeEngine({ [after]: [line(-220, 'g8h7')] });
  const review = await reviewWithSecondLooks(eng, game, EVALS, { depth: 18 });
  assertEqual(review.moves[0].classification, 'blunder');
  assertEqual(eng.asked.length, 1);
});

test('second look: stops when aborted', async () => {
  const ctrl = new AbortController();
  const eng = { analyse: async () => { ctrl.abort(); return [line(250, 'g8h7')]; } };
  await assertRejects(lookAgain(eng, game, EVALS, 1, { signal: ctrl.signal }), /aborted|AbortError/);
  assert(EVALS[0].lines[0].pv[0] === 'e1g1');
});
