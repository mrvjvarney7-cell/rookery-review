import { test, assert, assertEqual, assertDeepEqual, assertThrows } from './harness.js';
import { STARTPOS } from '../js/chess/chess.js';
import { parsePgn, sanLine, isFen, pgnHeaders } from '../js/chess/pgn.js';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';

test('isFen', () => {
  assert(isFen(KIWIPETE));
  assert(!isFen('1. e4 e5'));
});

test('sanLine stops at the first illegal move', () => {
  assertDeepEqual(sanLine(STARTPOS, ['e2e4', 'e7e5', 'g1f3']), ['e4', 'e5', 'Nf3']);
  assertDeepEqual(sanLine(STARTPOS, ['e2e4', 'e2e4', 'g1f3']), ['e4']);
  assertThrows(() => sanLine('bad fen', ['e2e4']), /FEN/);
});

const FANCY_PGN = `[Event "Casual \\"game\\""]
[Site "?"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 {King's pawn,
a multi-line comment} e5 $1 2. Nf3 (2. Bc4 Nf6 (2... Bc5 3. Qh5) 3. d3) 2... Nc6!? ; rest of line ignored 3. Bxx
3. Bb5 a6 4.Ba4 Nf6 5. 0-0 Be7?! 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 1-0

[Event "Second game"]
1. d4 d5 *`;

test('parsePgn: headers, comments, variations, NAGs, move numbers, castling', () => {
  const g = parsePgn(FANCY_PGN);
  assertEqual(g.headers.Event, 'Casual "game"');
  assertEqual(g.headers.White, 'Alice');
  assertEqual(g.result, '1-0');
  assertEqual(g.startFen, STARTPOS);
  assertDeepEqual(g.moves.map((m) => m.san), ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O',
    'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Nb8', 'd4', 'Nbd7']);
  const m9 = g.moves[8];
  assertDeepEqual({ ply: m9.ply, uci: m9.uci, color: m9.color, from: m9.from, to: m9.to },
    { ply: 9, uci: 'e1g1', color: 'w', from: 'e1', to: 'g1' });
  assertEqual(g.moves[0].fenBefore, STARTPOS);
  assertEqual(g.moves[1].fenBefore, g.moves[0].fenAfter);
  assertEqual(g.moves[0].fenAfter, 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
});

test('parsePgn: bare move text, glued numbers, suffixes, result token', () => {
  const g = parsePgn('1.e4 e5 2.Qh5?! Nc6 3.Bc4 Nf6?? 4.Qxf7# 1-0');
  assertEqual(g.moves.length, 7);
  assertEqual(g.moves[6].san, 'Qxf7#');
  assertEqual(g.result, '1-0');
  assertDeepEqual(g.headers, {});
  assertEqual(parsePgn('1. e4 e5').result, '*');
});

test('parsePgn: FEN / SetUp start, black to move, en passant, promotion', () => {
  const pgn = `[SetUp "1"]
[FEN "4k3/1P6/8/8/3p4/8/4P3/4K3 w - - 0 40"]

40. e4 dxe3 41. b8=Q+ Kd7 42. Qb5+ *`;
  const g = parsePgn(pgn);
  assertEqual(g.startFen, '4k3/1P6/8/8/3p4/8/4P3/4K3 w - - 0 40');
  assertDeepEqual(g.moves.map((m) => m.uci), ['e2e4', 'd4e3', 'b7b8q', 'e8d7', 'b8b5']);
  assertEqual(g.moves[1].san, 'dxe3');
  assertEqual(g.moves[2].san, 'b8=Q+');
  assertEqual(g.moves[1].color, 'b');
  const g2 = parsePgn('[FEN "4k3/8/8/8/8/8/8/R3K3 b Q - 3 20"]\n\n20... Kd7 21. O-O-O+ *');
  assertEqual(g2.moves[0].color, 'b');
  assertEqual(g2.moves[1].uci, 'e1c1');
  assertEqual(g2.moves[1].san, 'O-O-O+');
});

test('parsePgn: bare FEN', () => {
  const g = parsePgn('  r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1  ');
  assertEqual(g.moves.length, 0);
  assertEqual(g.startFen, 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
});

test('parsePgn: errors name the bad move and ply', () => {
  assertThrows(() => parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf3'), /Illegal move 'Nf3' at ply 6/);
  assertThrows(() => parsePgn('1. e4 Ke2'), /'Ke2' at ply 2/);
  assertThrows(() => parsePgn(''), /empty/);
  assertThrows(() => parsePgn('1. f3 e5 2. g4 Qh4# 3. a3'), /ply 5/);
});

test('pgnHeaders reads only the first game', () => {
  const h = pgnHeaders(FANCY_PGN);
  assertEqual(h.Event, 'Casual "game"');
  assertEqual(h.Result, '1-0');
  assertDeepEqual(pgnHeaders('1. e4 e5'), {});
});
