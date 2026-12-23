import { test, assert, assertEqual, assertDeepEqual } from './harness.js';
import { rookieNotes, judgeRetry, moveLoss, nextRetryPly, retryPlies, retryHint } from '../js/rookie/rookie.js';
import { povWin } from '../js/engine/score.js';
import { moveLabel } from '../js/chess/words.js';

const FEN_W = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
const FEN_B = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R b KQkq - 0 4';

function mv(color, cls, winBefore, winAfter, san = 'x') {
  return { color, classification: cls, winBefore, winAfter, san, uci: 'a1a2', bestUci: 'a1a3', bestSan: 'y' };
}

test('rookie: helpers', () => {
  assertEqual(povWin(70, 'w'), 70);
  assertEqual(povWin(70, 'b'), 30);
  assertEqual(moveLoss(mv('w', 'mistake', 60, 45)), 15);
  assertEqual(moveLoss(mv('b', 'blunder', 40, 70)), 30);
  assertEqual(moveLabel(FEN_W, 'w'), '4.');
  assertEqual(moveLabel(FEN_B, 'b'), '4…');
  assertEqual(retryHint('wN', 'g1'), "Hint: it's a knight move. Look at your knight on g1.");
});

test('rookie: notes pick the biggest slip, best moment, turning point, tips', () => {
  const moves = [
    mv('w', 'book', 52, 52, 'e4'), mv('b', 'inaccuracy', 52, 58, 'f6'),
    mv('w', 'best', 58, 66, 'Nf3'), mv('b', 'blunder', 66, 90, 'g5'),
    mv('w', 'brilliant', 90, 92, 'Qh5'), mv('b', 'mistake', 92, 97, 'Ke7'),
    mv('w', 'best', 97, 98, 'Qe5'), mv('b', 'best', 98, 98, 'Kf7'),
    mv('w', 'best', 98, 99, 'Qf5'), mv('b', 'best', 99, 99, 'Ke8'),
  ];
  const game = { moves: moves.map((m, i) => ({ fenBefore: i % 2 ? FEN_B : FEN_W })) };
  const graph = [52, 52, 58, 66, 90, 92, 97, 98, 98, 99, 99];
  const { moments, tips } = rookieNotes({ moves, graph }, game, { w: 'Ann', b: 'Bob' });
  const pick = ({ ply, color, kind, cls }) => ({ ply, color, kind, cls });
  assertDeepEqual(moments.map(pick), [
    { ply: 3, color: 'w', kind: 'turn', cls: 'best' },
    { ply: 4, color: 'b', kind: 'slip', cls: 'blunder' },
    { ply: 5, color: 'w', kind: 'shine', cls: 'brilliant' },
  ]);
  const slip = moments[1];
  assert(slip.retry, 'slip can be retried');
  assert(slip.text.startsWith("Bob's biggest slip: 4… g5, a blunder.") && slip.text.includes('from 34% to 10%'), slip.text);
  assert(moments[2].text.startsWith("Ann's best moment: 4. Qh5, a stunner."), moments[2].text);
  assert(moments[0].text.includes('White took the lead and kept it'), moments[0].text);
  assertEqual(nextRetryPly(moves, 0, 'b'), 2);
  assertEqual(nextRetryPly(moves, 2, 'b'), 4);
  assertEqual(nextRetryPly(moves, 0, 'w'), 0);
  // Started from a later mistake: the earlier ones still come up, each once.
  assertEqual(nextRetryPly(moves, 4, 'b', new Set([4])), retryPlies(moves, 'b').find((p) => p > 4) ?? 2);
  assertEqual(nextRetryPly(moves, 4, 'b', new Set(retryPlies(moves, 'b'))), 0);
  assert(tips.includes('Ann made no inaccuracies or worse. A clean game.'), tips.join(' | '));
  assert(tips.some((t) => /All of Bob's 3 errors came in the opening/.test(t)), tips.join(' | '));
});

test('rookie: judging retry attempts', () => {
  // White to move at 60% before the original move.
  const base = { san: 'd4', uci: 'd2d4', bestUci: 'g1f3', bestSan: 'Nf3', playedUci: 'h2h3', color: 'w', winBefore: 60 };
  const best = judgeRetry({ ...base, uci: 'g1f3', san: 'Nf3' });
  assert(best.solved && best.grade === 'best' && best.reaction === 'brilliant', JSON.stringify(best));
  const same = judgeRetry({ ...base, uci: 'h2h3', san: 'h3' });
  assert(!same.solved && same.grade === 'same' && same.reaction === null, 'game move');
  const grade = (cp) => judgeRetry({ ...base, scoreAfter: { cp } });
  // White-POV score whose win% is just under 60, 57, 50 and 20.
  assertEqual(grade(100).grade, 'excellent');
  assert(grade(100).solved, 'near-best solves');
  assertEqual(grade(70).grade, 'good');
  assertEqual(grade(0).grade, 'weak');
  assertEqual(grade(0).reaction, 'mistake');
  const bad = grade(-400);
  assert(!bad.solved && bad.grade === 'bad' && bad.reaction === 'blunder', JSON.stringify(bad));
  assertEqual(judgeRetry({ ...base, scoreAfter: null }).grade, 'unknown');
  // Black's view: a White-POV score going up is bad for Black.
  assertEqual(judgeRetry({ ...base, color: 'b', winBefore: 50, scoreAfter: { cp: 400 } }).grade, 'bad');
});
