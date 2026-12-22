import { test, assert, assertEqual, assertDeepEqual } from './harness.js';
import { bookReady } from '../js/review/openings.js';
import { reviewGame } from '../js/review/analysis.js';
import { newGame, withMoves } from '../js/review/liveReview.js';
import { possibleTraps, tryBait } from '../js/review/traps.js';
import { reviewWithSecondLooks } from '../js/review/secondLook.js';

await bookReady;

// Black plays 9...Ne4, inviting 10. Nxc6? Qf6, hitting the knight, f2 and the rook on a1.
const FEN = 'r2qkb1r/5ppp/p1p1pn2/2ppNb2/5P2/BP2P3/P1PP2PP/RN1QK2R b KQkq - 1 9';
const game = withMoves(newGame(FEN), 0, ['f6e4']);
const AFTER = game.moves[0].fenAfter;
const TAKEN = withMoves(game, 1, ['e5c6']).moves[1].fenAfter;
const line = (cp, uci, san = null) => ({ score: { cp }, pv: [uci], pvSan: san && [san] });
/** Black gives away about 4 points of win% with the move. */
const evalsWith = (reply, san) => [{ lines: [line(-20, 'h7h5', 'h5')] }, { lines: [line(25, reply, san)] }];
const EVALS = evalsWith('e1g1', 'O-O');
const engineSaying = (cp) => ({ asked: [], async analyse(fen) { this.asked.push(fen); return [line(cp, 'd8f6', 'Qf6')]; } });

test('sly: a trap whose tempting capture backfires', async () => {
  const eng = engineSaying(-600);
  const review = await reviewWithSecondLooks(eng, game, EVALS, { depth: 10 });
  assertDeepEqual(eng.asked, [TAKEN], 'only the position after the capture is searched');
  const m = review.moves[0];
  assertEqual(m.classification, 'sly');
  assertEqual(m.comment, 'Ne4 is a sly try: Nxc6 looks tempting but runs into Qf6. O-O is the right answer. h5 was better against perfect play.');
  assertEqual(m.accuracy, reviewGame(game, EVALS).moves[0].accuracy, 'the accuracy is unchanged');
  assert(EVALS[1].bait === undefined, 'the given evaluations are untouched');
});

test('sly: not when taking is fine, and each bait is tried once', async () => {
  const before = reviewGame(game, EVALS);
  assert(['good', 'inaccuracy'].includes(before.moves[0].classification), before.moves[0].classification);
  assertDeepEqual(possibleTraps(game, before, EVALS), [1]);
  const evals = await tryBait(engineSaying(60), game, EVALS, 1, { depth: 10 });
  assertEqual(evals[1].bait.san, 'Nxc6');
  const review = reviewGame(game, evals);
  assertEqual(review.moves[0].classification, before.moves[0].classification);
  assertDeepEqual(possibleTraps(game, review, evals), []);
});

test('sly: no trap when the engine takes the bait too', () => {
  const evals = evalsWith('e5c6', 'Nxc6');
  assertDeepEqual(possibleTraps(game, reviewGame(game, evals), evals), []);
});
