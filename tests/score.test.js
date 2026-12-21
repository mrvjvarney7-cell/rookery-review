import { test, assert, assertEqual, assertDeepEqual } from './harness.js';
import { Board } from '../js/chess/chess.js';
import { winPct, povWin, mateWinner, terminalScore, formatScore, formatBarScore, verdictOf } from '../js/engine/score.js';
import { joinList, plural, some, numberedLine, moveLabel } from '../js/chess/words.js';

test('score: win% and point of view', () => {
  assertEqual(winPct(null), 50);
  assertEqual(Math.round(winPct({ cp: 0 })), 50);
  assertEqual(winPct({ mate: 0, winner: 'w' }), 100);
  assertEqual(winPct({ cp: 0 }), winPct({ cp: 0, stalemate: true }));
  assertEqual(povWin(70, 'b'), 30);
  assertEqual(mateWinner({ mate: -2 }), 'b');
  assertEqual(mateWinner({ cp: 300 }), null);
});

test('score: finished games', () => {
  assertDeepEqual(terminalScore(new Board('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')), { mate: 0, winner: 'b' });
  assertDeepEqual(terminalScore(new Board('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), { cp: 0 });
  assertEqual(terminalScore(new Board()), null);
});

test('score: text', () => {
  assertEqual(formatScore({ cp: 125 }), '+1.25');
  assertEqual(formatScore({ cp: -40 }), '-0.40');
  assertEqual(formatScore({ mate: -2 }), '-M2');
  assertEqual(formatScore({ mate: 0, winner: 'b' }), '0-1');
  assertEqual(formatBarScore({ cp: -1234 }), '12');
  assertEqual(formatBarScore({ cp: 130 }), '1.3');
  assertEqual(formatBarScore({ mate: -3 }), 'M3');
  assertEqual(verdictOf({ cp: 60 }).text, 'White is slightly better');
  assertDeepEqual(verdictOf({ cp: -250 }), { side: 'b', level: 3, text: 'Black is winning' });
  assertEqual(verdictOf({ mate: -3 }).level, 4);
  assertEqual(verdictOf(null).side, null);
});

test('words: lists, counts and move numbers', () => {
  assertEqual(joinList(['a', 'b', 'c']), 'a, b and c');
  assertEqual(joinList(['a', null]), 'a');
  assertEqual(plural(1, 'pawn'), 'one pawn');
  assertEqual(some(2, 'rook'), 'two rooks');
  assertEqual(moveLabel('8/8/8/8/8/8/8/8 b - - 0 23', 'b'), '23…');
  assertDeepEqual(numberedLine('4k3/8/8/8/8/8/8/4K3 b - - 0 12', ['Kd7', 'Kd2', 'Ke6']).map((m) => m.num), ['12…', '13.', '']);
});
