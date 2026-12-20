import { test, assert, assertEqual, assertDeepEqual, assertThrows } from './harness.js';
import { Board, STARTPOS, parsePgn, sanLine, isFen } from '../js/chess.js';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
const POS3 = '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1';
const POS4 = 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1';
const POS4M = 'r2q1rk1/pP1p2pp/Q4n2/bbp1p3/Np6/1B3NBn/pPPP1PPP/R3K2R b KQ - 0 1';
const POS5 = 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8';
const POS6 = 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10';
const PERFT = [
  [STARTPOS, [20, 400, 8902, 197281]],
  [KIWIPETE, [48, 2039, 97862]],
  [POS3, [14, 191, 2812, 43238]],
  [POS4, [6, 264, 9467]],
  [POS4M, [6, 264, 9467]],
  [POS5, [44, 1486, 62379]],
  [POS6, [46, 2079, 89890]],
];
const ucis = (b) => b.legalMoves().map((m) => m.uci).sort();

test('perft suite (chessprogramming.org reference counts)', () => {
  for (const [fen, counts] of PERFT) {
    const b = new Board(fen);
    counts.forEach((n, i) => assertEqual(b.perft(i + 1), n, `perft(${i + 1}) ${fen}`));
    assertEqual(b.fen(), new Board(fen).fen(), 'board unchanged after perft');
  }
}, { timeout: 60000 });

test('FEN round trip and accessors', () => {
  const b = new Board();
  assertEqual(b.fen(), STARTPOS);
  assertEqual(b.turn, 'w');
  assertEqual(b.pieceAt('e1'), 'wK');
  assertEqual(b.pieceAt('d8'), 'bQ');
  assertEqual(b.pieceAt('e4'), null);
  const grid = b.board();
  assertEqual(grid.length, 8);
  assertEqual(grid[0][0], 'bR');     // a8
  assertEqual(grid[7][4], 'wK');     // e1
  assertEqual(b.positionKey(), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
  assertThrows(() => new Board('8/8/8/8/8/8/8/8 w - - 0 1'), /king/i);
  assertThrows(() => new Board('nonsense'), /FEN/);
  assert(isFen(KIWIPETE));
  assert(!isFen('1. e4 e5'));
});

test('move / undo / legalMoves objects', () => {
  const b = new Board();
  const m = b.move('e2e4');
  assertDeepEqual(m, { from: 'e2', to: 'e4', promotion: null, uci: 'e2e4', san: 'e4', piece: 'P', captured: null });
  assertEqual(b.turn, 'b');
  assertEqual(b.move('Nf6').uci, 'g8f6');
  assertEqual(b.move('e2e4'), null, 'illegal move returns null');
  assertEqual(b.move('Qh5xx'), null);
  b.undo();
  b.undo();
  assertEqual(b.fen(), STARTPOS);
  const lm = b.legalMoves();
  assertEqual(lm.length, 20);
  const nf3 = lm.find((x) => x.uci === 'g1f3');
  assertEqual(nf3.san, 'Nf3');
  assertEqual(nf3.piece, 'N');
});

test('en passant: legal, pinned, resolves check', () => {
  let b = new Board('8/8/8/KPp4r/8/8/8/7k w - c6 0 1');
  assert(!ucis(b).includes('b5c6'), 'horizontally pinned ep is illegal');
  assertEqual(b.positionKey().split(' ')[3], '-');
  b = new Board('8/8/8/KPp5/8/8/8/7k w - c6 0 1');
  assert(ucis(b).includes('b5c6'));
  const m = b.move('bxc6');
  assertEqual(m.captured, 'p');
  assertEqual(b.pieceAt('c5'), null);
  assertEqual(b.pieceAt('c6'), 'wP');
  b = new Board('8/7k/8/8/4p3/8/5P2/1B2K3 w - - 0 1');
  b.move('f2f4');
  assert(!ucis(b).includes('e4f3'), 'diagonally pinned ep is illegal');
  b = new Board('8/8/8/2k5/3Pp3/8/8/4K3 b - d3 0 1');
  assert(b.inCheck());
  assert(ucis(b).includes('e4d3'));
  assertEqual(b.move('exd3').san, 'exd3');
  b.undo();
  assertEqual(b.fen(), '8/8/8/2k5/3Pp3/8/8/4K3 b - d3 0 1');
});

test('castling rules and rights', () => {
  let b = new Board('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert(ucis(b).includes('e1g1') && ucis(b).includes('e1c1'));
  b = new Board('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1');
  assert(!ucis(b).includes('e1g1') && ucis(b).includes('e1c1'), 'f1 attacked');
  b = new Board('1r2k2r/8/8/8/8/8/8/R3K2R w KQk - 0 1');
  assert(ucis(b).includes('e1c1'), 'b1 attacked only');
  b = new Board('3rk2r/8/8/8/8/8/8/R3K2R w KQk - 0 1');
  assert(!ucis(b).includes('e1c1'), 'd1 attacked');
  b = new Board('r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1');
  assert(!ucis(b).includes('e1g1') && !ucis(b).includes('e1c1'), 'in check');
  b = new Board('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1');
  assertEqual(b.move('O-O').uci, 'e8g8');
  assertEqual(b.pieceAt('f8'), 'bR');
  assertEqual(b.fen().split(' ')[2], 'KQ');
  b = new Board('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  b.move('a1a8');
  assertEqual(b.fen().split(' ')[2], 'Kk');
  assertEqual(new Board('4k3/8/8/8/8/8/8/4K3 w KQkq - 0 1').fen().split(' ')[2], '-');
});

test('promotions and SAN', () => {
  let b = new Board('1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  for (const pc of 'qrbn') {
    assert(ucis(b).includes('a7a8' + pc));
    assert(ucis(b).includes('a7b8' + pc));
  }
  assertEqual(b.perft(1), 13);
  assertEqual(b.move('a7a8'), null, 'promotion needs a piece');
  const m = b.move('axb8=N');
  assertEqual(m.uci, 'a7b8n');
  assertEqual(m.promotion, 'n');
  assertEqual(b.pieceAt('b8'), 'wN');
  b = new Board('r3k2r/1P6/8/3pP3/8/8/8/R3K2R w KQkq d6 0 1');
  const san = Object.fromEntries(b.legalMoves().map((x) => [x.uci, x.san]));
  assertEqual(san.e1g1, 'O-O');
  assertEqual(san.e1c1, 'O-O-O');
  assertEqual(san.b7a8q, 'bxa8=Q+');
  assertEqual(san.b7b8n, 'b8=N');
  assertEqual(san.e5d6, 'exd6');
  assertEqual(san.a1a8, 'Rxa8+');
  b = new Board('4k3/8/8/8/8/Q7/8/Q1Q1K3 w - - 0 1');
  assertEqual(b.legalMoves().find((x) => x.uci === 'a1b2').san, 'Qa1b2');
  b = new Board('4k3/8/8/8/1b6/2N5/8/4KN2 w - - 0 1');
  assertEqual(b.legalMoves().find((x) => x.uci === 'f1d2').san, 'Nd2', 'pinned knight needs no disambiguation');
});

test('outcomes: checkmate, stalemate, insufficient material, threefold', () => {
  let b = new Board();
  for (const u of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) b.move(u);
  assert(b.isCheckmate());
  assertDeepEqual(b.outcome(), { result: '0-1', reason: 'checkmate' });
  b = new Board('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert(b.isStalemate());
  assertDeepEqual(b.outcome(), { result: '1/2-1/2', reason: 'stalemate' });
  assertEqual(new Board('8/8/4k3/8/8/2B5/4K3/8 w - - 0 1').outcome().reason, 'insufficient material');
  b = new Board();
  for (let i = 0; i < 2; i++) for (const u of ['g1f3', 'g8f6', 'f3g1', 'f6g8']) b.move(u);
  assertDeepEqual(b.outcome(), { result: '1/2-1/2', reason: 'threefold repetition' });
});

test('attackers', () => {
  const b = new Board('4k3/8/8/3p4/4P3/2N5/B7/4K2B w - - 0 1');
  // a2 bishop sees d5; h1 bishop is blocked by the e4 pawn
  assertDeepEqual(b.attackers('d5', 'w').sort(), ['a2', 'c3', 'e4']);
  assertDeepEqual(b.attackers('e4', 'b'), ['d5']);
});

test('sanLine stops at the first illegal move', () => {
  assertDeepEqual(sanLine(STARTPOS, ['e2e4', 'e7e5', 'g1f3']), ['e4', 'e5', 'Nf3']);
  assertDeepEqual(sanLine(STARTPOS, ['e2e4', 'e2e4', 'g1f3']), ['e4']);
  assertDeepEqual(sanLine('bad fen', ['e2e4']), []);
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
