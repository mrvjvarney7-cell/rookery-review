import { test, assert, assertEqual, assertDeepEqual } from './harness.js';
import { parsePgn, pgnHeaders } from '../js/chess/pgn.js';
import { clocksOf, clockText, spentText, timeWords, wholeTime, longThinks, readTimeControl } from '../js/chess/clocks.js';

/** A game of knight moves with these clocks ("3:00"), White's first. */
export function clocked(tc, clocks) {
  const sans = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
  return parsePgn(`${tc ? `[TimeControl "${tc}"]\n\n` : ''}${clocks.map((c, i) => `${i / 2 + 1}. ${sans[i % 4]}${c ? ` {[%eval 0.2] [%clk 0:0${c}]}` : ''}`).join(' ')} *`);
}

test('clocks: read from the comments of the main line', () => {
  const g = parsePgn('{Hello} [White "Ann"]\n[TimeControl "180"]\n\n1. e4 {[%clk 0:03:00]} (1. d4 {[%clk 0:01:00]}) 1... e5 {good} {[%clk 0:02:59.5]} 2. Nf3 *');
  assertDeepEqual(g.moves.map((m) => m.clock), [180, 179.5, undefined]);
  assertEqual(pgnHeaders('{Hello} [White "Ann"]').White, 'Ann');
  const c = clocksOf(g);
  assertDeepEqual(c.after, [{ w: 180, b: 180 }, { w: 180, b: 180 }, { w: 180, b: 179.5 }, { w: null, b: 179.5 }]);
  assertDeepEqual(c.spent, [0, 0.5, null]);
  assertEqual(clocksOf(parsePgn('1. e4 e5 *')), null);
  assertEqual(clocksOf(clocked('1/86400', ['3:00', '3:00'])), null, 'days per move');
});

test('clocks: increments, berserk, minutes, and what cannot be known', () => {
  assertDeepEqual(readTimeControl('600+5'), { base: 600, inc: 5 });
  assert(['-', '?', '40/7200:3600', '', undefined].every((t) => readTimeControl(t) === null));
  // Lichess: the first moves are free, then two seconds come back after each move.
  assertDeepEqual(clocksOf(clocked('180+2', ['3:00', '3:00', '2:58', '3:01'])).spent, [0, 0, 4, 1]);
  const berserk = clocksOf(clocked('180+2', ['1:30', '3:00', '1:20', '2:50']));
  assertDeepEqual([berserk.spent, berserk.after[0]], [[0, 0, 10, 12], { w: 90, b: 180 }]);
  assertDeepEqual(clocksOf(clocked('180', ['3:00', '3:00', '3:15', '2:50'])).spent, [0, 0, null, 10], 'given extra time');
  assertDeepEqual(clocksOf(clocked('3+2', ['3:00', '3:00', '2:58', '2:50'])).spent, [null, null, 2, 10], 'a time control in minutes');
  assertDeepEqual(clocksOf(clocked('', ['3:00', '3:00', '3:02', '2:50'])).spent, [null, null, null, null], 'an unknown increment');
});

test('clocks: written and said', () => {
  assertDeepEqual([3729, 129.9, 20.4, 9.47, 5, 0].map(clockText), ['1:02:09', '2:09', '0:20', '0:09.4', '0:05', '0:00']);
  assertDeepEqual([0, 3.94, 9.96, 39.4, 59.7, 72].map(spentText), ['0s', '3.9s', '10s', '39s', '1:00', '1:12']);
  assertDeepEqual([0.2, 1, 39, 60, 72, 121, 410, 3900].map(timeWords), ['less than a second', '1 second', '39 seconds', 'a minute',
    'a minute and 12 seconds', '2 minutes and 1 second', '7 minutes', 'an hour and 5 minutes']);
  assertDeepEqual([39, 72, 180, 3600].map(wholeTime), ['a whole 39 seconds', 'a whole minute and 12 seconds', 'a whole 3 minutes', 'a whole hour']);
});

test('clocks: long thinks stand out from the rest of the game', () => {
  const g = clocked('180', ['3:00', '3:00', '2:58', '2:57', '2:19', '2:55', '2:17', '2:35']);
  assertDeepEqual(longThinks(clocksOf(g)), [5, 8]);
  assertDeepEqual(longThinks(clocksOf(clocked('180', ['3:00', '3:00', '2:40', '2:40', '2:20', '2:20', '2:00', '2:00']))), [], 'all alike');
  assertDeepEqual(longThinks(null), []);
});
