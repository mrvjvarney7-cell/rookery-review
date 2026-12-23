import { test, assert, assertEqual, assertDeepEqual } from './harness.js';
import { parsePgn } from '../js/chess/pgn.js';
import { STARTPOS } from '../js/chess/chess.js';
import { initialGameState, isExploring, currentFen, lastMove, pushLine, cursorPly, scoreAt, playerInfo } from '../js/ui/position.js';

const game = parsePgn('1. e4 e5 2. Nf3 Nc6 *');
const fresh = () => ({ ...initialGameState(), game });
const entry = (fen, uci) => ({ fen, uci, san: uci, from: uci.slice(0, 2), to: uci.slice(2, 4) });

test('position: shown position along the game', () => {
  const S = fresh();
  assertEqual(currentFen(S), STARTPOS);
  assertEqual(lastMove(S), null);
  S.ply = 2;
  assertEqual(currentFen(S), game.moves[1].fenAfter);
  assertDeepEqual(lastMove(S), { from: 'e7', to: 'e5', san: 'e5', uci: 'e7e5', fenBefore: game.moves[1].fenBefore, cls: null });
  assertEqual(currentFen({ ...initialGameState() }), STARTPOS, 'no game: start position');
});

test('position: playing the game move steps along; another move starts a side line', () => {
  const S = fresh();
  pushLine(S, entry(game.moves[0].fenAfter, 'e2e4'));
  assertEqual(S.ply, 1);
  assert(!isExploring(S));
  pushLine(S, entry('fen-c5', 'c7c5'));
  assert(isExploring(S));
  assertDeepEqual({ branch: S.explore.branch, idx: S.explore.idx }, { branch: 1, idx: 1 });
  assertEqual(currentFen(S), 'fen-c5');
  assertEqual(cursorPly(S), 1);
  pushLine(S, entry('fen-nf3', 'g1f3'));
  S.explore.idx = 1;                       // step back inside the side line
  pushLine(S, entry('fen-nf3', 'g1f3'));   // the same move again: just steps forward
  assertEqual(S.explore.line.length, 2);
  S.explore.idx = 1;
  pushLine(S, entry('fen-nc3', 'b1c3'));   // a different move cuts the line there
  assertDeepEqual(S.explore.line.map((m) => m.uci), ['c7c5', 'b1c3']);
  assertEqual(lastMove(S).fenBefore, 'fen-c5');
});

test('position: scores come from the review once it exists', () => {
  const S = fresh();
  S.evals = [{ cp: 10 }, null];
  assertDeepEqual(scoreAt(S, 0), { cp: 10 });
  assertEqual(scoreAt(S, 1), null);
  S.review = { scores: [{ cp: 20 }, { cp: 30 }] };
  assertDeepEqual(scoreAt(S, 1), { cp: 30 });
});

test('position: player names and ratings from headers', () => {
  assertDeepEqual(playerInfo({ White: 'Ann', WhiteElo: '1500' }, 'w'), { name: 'Ann', elo: '1500' });
  assertDeepEqual(playerInfo({ Black: '?', BlackElo: '-' }, 'b'), { name: 'Black', elo: '' });
  assertDeepEqual(playerInfo(undefined, 'w'), { name: 'White', elo: '' });
});
