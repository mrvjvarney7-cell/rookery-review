import { test, assert, assertEqual, assertDeepEqual } from './harness.js';
import { Board } from '../js/chess/chess.js';
import { parsePgn } from '../js/chess/pgn.js';
import { bookReady } from '../js/review/openings.js';
import { reviewGame } from '../js/review/analysis.js';
import { buildShow, canShow, spoken, sayNames } from '../js/rookie/show.js';
import { forSpeech } from '../js/look/voice.js';
import { SAMPLE_PGN } from '../js/ui/reviewRun.js';
import { CLASSES } from '../js/review/classes.js';

await bookReady;

const LONG = `[White "a4_fan"]\n[Black "Smith, Jo"]\n[Result "1/2-1/2"]\n\n1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be2 e5 7. Nb3 Be7 8. O-O O-O 9. Be3 Be6
10. Qd2 Nbd7 11. a4 Rc8 12. a5 Qc7 13. Rfd1 Rfe8 14. Qe1 Qc6 15. Bf3 Bc4 16. Nc1 h6 17. Rd2 Bf8 1/2-1/2`;

/** A review of `pgn` whose evaluations are cp values, with the engine's line a legal move or two. */
function reviewed(pgn, cp = () => 20) {
  const game = parsePgn(pgn);
  const fens = [game.startFen, ...game.moves.map((m) => m.fenAfter)];
  const evals = fens.map((fen, i) => {
    const b = new Board(fen), pv = [];
    for (let k = 0; k < 4; k++) { const [m] = b.legalMoves(); if (!m) break; b.move(m.uci); pv.push(m.uci); }
    return pv.length ? { lines: [{ multipv: 1, depth: 9, score: { cp: cp(i) }, pv, pvSan: null }] }
      : { lines: [], terminal: {}, score: b.inCheck() ? { mate: 0, winner: b.turn === 'w' ? 'b' : 'w' } : { cp: 0 } };
  });
  return { game, review: reviewGame(game, evals) };
}

/** The show plays every move of the game once, in order, and only says sensible things. */
function checkShow(show, game) {
  let ply = 0;
  show.beats.forEach((b, i) => {
    const where = `beat ${i}: ${b.text.join(' ')}`;
    assert(b.text.length && b.text.every((t) => t.trim() === t && (/^[A-Z0-9]/.test(t) || t.startsWith(game.headers.White)) && /[.!?]$/.test(t)), `sentences, ${where}`);
    assert(!/undefined|null|NaN|\[object|\.\.|  | ,/.test(b.text.join('|')), where);
    if (b.plies) { assertEqual(b.at, ply, where); ply += b.plies; }
    if (b.line) {
      const board = new Board(b.at ? game.moves[b.at - 1].fenAfter : game.startFen);
      for (const san of b.line.sans) assert(board.move(san), `${san} is legal, ${where}`);
    }
  });
  assertEqual(ply, game.moves.length, 'every move is played');
  assertEqual(show.chapters[0].beat, 0);
  show.chapters.forEach((c, i) => assert(c.title && c.beat < show.beats.length && (!i || c.beat > show.chapters[i - 1].beat), `chapter ${c.title}`));
}

test('show: moves and names as they are said', () => {
  assertEqual(spoken('Nbxd7+'), 'knight takes d7, check');
  assertEqual(spoken('exd8=Q#'), 'pawn takes d8, promoting to a queen, checkmate');
  assertEqual(spoken('O-O-O'), 'castles queenside');
  assertEqual(spoken('e4'), 'e4');
  assertEqual(spoken('R1a3'), 'rook a3');
  assertEqual(spoken('exd5'), 'pawn takes d5');
  assertDeepEqual(sayNames({ w: 'Paul Morphy', b: 'Duke Karl / Count Isouard' }), { w: 'Morphy', b: 'Black' });
  assertDeepEqual(sayNames({ w: 'Carlsen, Magnus', b: 'bird_99' }), { w: 'Carlsen', b: 'bird_99' });
  assertDeepEqual(sayNames({ w: 'Jo Lee', b: 'Al Lee' }), { w: 'White', b: 'Black' });
  assertEqual(forSpeech('knight a4, but a move'), 'knight A 4, but a move');
});

test('show: tells the whole game, whatever the engine thought of it', () => {
  for (const pgn of [SAMPLE_PGN, LONG]) {
    for (const cp of [() => 20, (i) => (i % 3) * 300 - 300, (i) => i * 40, (i) => (i === 9 ? 900 : 0)]) {
      const { game, review } = reviewed(pgn, cp);
      checkShow(buildShow(review, game, { w: game.headers.White, b: game.headers.Black }), game);
    }
  }
});

test('show: every kind of move, anywhere', () => {
  const { game, review } = reviewed(LONG, (i) => ((i * 7) % 5) * 150 - 300);
  const facts = { brilliant: { sac: { piece: null, square: 'e4', ignored: false } }, sly: { bait: null }, blunder: { why: null }, mistake: { why: 'it loses material' } };
  for (let shift = 0; shift < CLASSES.length; shift++) {
    const moves = review.moves.map((m, i) => {
      const classification = CLASSES[(i * 5 + shift) % CLASSES.length];
      return { ...m, classification, facts: facts[classification] ?? null };
    });
    checkShow(buildShow({ ...review, moves }, game, { w: 'Ann', b: 'Bob' }), game);
  }
});

test('show: starting positions, single moves, and only finished reviews', () => {
  const { game, review } = reviewed('[FEN "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1"]\n[SetUp "1"]\n\n1. Qg7# 1-0');
  const show = buildShow(review, game);
  checkShow(show, game);
  assert(show.title.includes('CHECKMATE'), show.title);
  assert(canShow(review) && !canShow(null) && !canShow({ moves: [] }));
  assert(!canShow({ moves: [...review.moves, { classification: null }] }), 'a move still being checked');
});
