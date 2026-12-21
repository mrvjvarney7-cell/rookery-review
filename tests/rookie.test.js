import { test, assert, assertEqual } from './harness.js';
import { rookieNotes, judgeRetry, moveLoss, moveLabel, phaseOf, povWin } from '../js/rookie.js';
import { STARTPOS } from '../js/chess.js';

const FEN_W = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
const FEN_B = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R b KQkq - 0 4';
const ENDGAME = '8/5pkp/8/4bp2/p1p5/B2b3P/PP3K2/2R5 b - - 0 30';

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
  assertEqual(phaseOf(STARTPOS, 1), 'opening');
  assertEqual(phaseOf(ENDGAME, 60), 'endgame');
  assertEqual(phaseOf(STARTPOS, 30), 'middlegame');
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
  const slip = moments.find((m) => m.kind === 'slip');
  assertEqual(slip.ply, 4);
  assert(/Bob's biggest slip: 4… g5, a blunder/.test(slip.text) && /from 34% to 10%/.test(slip.text), slip.text);
  assert(slip.retry, 'slip can be retried');
  const shine = moments.find((m) => m.kind === 'shine');
  assert(shine && shine.ply === 5 && /Ann's best moment: 4\. x|Ann's best moment/.test(shine.text) && /brilliant move/.test(shine.text), shine && shine.text);
  const turn = moments.find((m) => m.kind === 'turn');
  assert(turn && turn.ply === 3 && /White took the lead and kept it/.test(turn.text), JSON.stringify(turn));
  assertEqual(moments.map((m) => m.ply).join(','), '3,4,5');
  assert(tips.includes('Ann made no inaccuracies or worse. A clean game.'), tips.join(' | '));
  assert(tips.some((t) => /All of Bob's 3 errors came in the opening/.test(t)), tips.join(' | '));
});

test('rookie: judging retry attempts', () => {
  const base = { san: 'Nf3', bestUci: 'g1f3', bestSan: 'Nf3', playedUci: 'h2h3' };
  assert(judgeRetry({ ...base, uci: 'g1f3' }).solved, 'best move solves');
  const same = judgeRetry({ ...base, uci: 'h2h3', san: 'h3' });
  assert(!same.solved && same.grade === 'same', 'game move');
  assert(judgeRetry({ ...base, uci: 'd2d4', san: 'd4', lossPct: 1.5 }).solved, 'near-best solves');
  assertEqual(judgeRetry({ ...base, uci: 'd2d4', san: 'd4', lossPct: 4 }).grade, 'good');
  assertEqual(judgeRetry({ ...base, uci: 'd2d4', san: 'd4', lossPct: 12 }).grade, 'weak');
  const bad = judgeRetry({ ...base, uci: 'd2d4', san: 'd4', lossPct: 40 });
  assert(!bad.solved && /about 40%/.test(bad.text), bad.text);
  assertEqual(judgeRetry({ ...base, uci: 'd2d4', san: 'd4', lossPct: null }).grade, 'unknown');
});
