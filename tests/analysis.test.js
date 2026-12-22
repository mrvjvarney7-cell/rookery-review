import { test, assert, assertEqual } from './harness.js';
import { Board, STARTPOS } from '../js/chess/chess.js';
import { bookReady } from '../js/review/openings.js';
import { reviewGame, moveAccuracy, estimateRating } from '../js/review/analysis.js';
import { cpToWin, winPct } from '../js/engine/score.js';
import { exchangeInfo, pieceLeftEnPrise } from '../js/review/exchange.js';
import { CLASSES } from '../js/review/classes.js';

await bookReady;   // reviews name the opening from the book

// ---------------------------------------------------------------- helpers
/** Build a Game from a start FEN and moves (SAN or UCI). */
function makeGame(startFen, moves) {
  const b = new Board(startFen);
  const out = [];
  moves.forEach((m, i) => {
    const fenBefore = b.fen();
    const color = b.turn;
    const mv = b.move(m);
    if (!mv) throw new Error(`illegal test move ${m}`);
    out.push({ ply: i + 1, san: mv.san, uci: mv.uci, color, from: mv.from, to: mv.to, fenBefore, fenAfter: b.fen() });
  });
  return { headers: {}, startFen, result: '*', moves: out };
}
/** White-POV centipawns whose win% is `w`. */
function cpFor(w) {
  const x = (w - 50) / 50;
  return Math.round(-Math.log(2 / (x + 1) - 1) / 0.00368208);
}
const L = (cp, pv, extra = {}) => ({ score: typeof cp === 'number' ? { cp } : cp, pv: pv ? [pv] : [], ...extra });
const E = (...lines) => ({ lines });

// A quiet, non-standard middlegame-ish position (no book), White to move.
const MID = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 4';

function oneMove(cpBefore, cpAfter, played = 'b1c3', best = 'e1g1', secondCp = null, fen = MID) {
  const game = makeGame(fen, [played]);
  const lines0 = [L(cpBefore, best)];
  if (secondCp !== null) lines0.push(L(secondCp, 'h2h3'));
  const evals = [E(...lines0), E(L(cpAfter, 'a7a6'))];
  return reviewGame(game, evals).moves[0];
}

// ---------------------------------------------------------------- tests
test('win% formula and mate handling', () => {
  assertEqual(Math.round(cpToWin(0)), 50);
  assert(cpToWin(1000) > 97 && cpToWin(5000) === cpToWin(1000), 'clamped at 1000');
  assertEqual(winPct({ mate: 3 }), 100);
  assertEqual(winPct({ mate: -2 }), 0);
  assertEqual(winPct({ mate: 0, winner: 'b' }), 0);
  assert(Math.abs(moveAccuracy(0) - 100) < 0.01, 'perfect move accuracy');
});

test('loss thresholds: best / excellent / good / inaccuracy / mistake / blunder (White)', () => {
  const wb = cpToWin(30);
  const cases = [[0, 'best'], [0.01, 'excellent'], [0.03, 'good'], [0.07, 'inaccuracy'], [0.15, 'mistake'], [0.30, 'blunder']];
  for (const [loss, want] of cases) {
    const m = oneMove(30, cpFor(wb - loss * 100));
    assertEqual(m.classification, want, `loss ${loss}`);
  }
  // played == engine best -> best even if the later eval is lower (depth noise)
  assertEqual(oneMove(30, -20, 'e1g1', 'e1g1').classification, 'best');
});

test('POV: Black moves are judged from Black\'s side', () => {
  const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R b KQkq - 1 4';
  // White's eval going up = bad for Black.
  let game = makeGame(fen, ['h7h6']);
  let r = reviewGame(game, [E(L(-30, 'f8c5')), E(L(400, 'a2a3'))]);
  assertEqual(r.moves[0].classification, 'blunder');
  assertEqual(r.moves[0].color, 'b');
  assert(r.moves[0].accuracy < 50, 'low accuracy for the blunder');
  // White's eval going down = good for Black.
  game = makeGame(fen, ['h7h6']);
  r = reviewGame(game, [E(L(-30, 'f8c5')), E(L(-60, 'a2a3'))]);
  assertEqual(r.moves[0].classification, 'best');
  assertEqual(r.players.b.counts.best, 1);
});

test('forced: exactly one legal move', () => {
  const fen = '7k/8/8/8/8/8/6r1/K7 w - - 0 1';
  const game = makeGame(fen, ['Kb1']);
  const r = reviewGame(game, [E(L(-900, 'a1b1')), E(L(-900, 'g2g3'))]);
  assertEqual(r.moves[0].classification, 'forced');
});

test('book moves from the standard start, with opening names', () => {
  const game = makeGame(STARTPOS, ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'h5', 'O-O']);
  const evals = Array.from({ length: 8 }, () => E(L(20, 'g1f3'), L(0, 'a2a3')));
  const r = reviewGame(game, evals);
  const cls = r.moves.map((m) => m.classification);
  assertEqual(cls.slice(0, 5).join(','), 'book,book,book,book,book');
  assert(cls[5] !== 'book' && cls[6] !== 'book', 'out of book after h5 (and stays out)');
  assertEqual(r.moves[4].opening, 'Ruy Lopez');
  assertEqual(r.opening, 'Ruy Lopez');
  assert(r.moves[4].comment.includes('Ruy Lopez'), r.moves[4].comment);
});

test('book detection through a transposition', () => {
  const game = makeGame(STARTPOS, ['Nf3', 'Nf6', 'c4', 'e6', 'd4', 'd5', 'Nc3']);
  const evals = Array.from({ length: 8 }, () => E(L(20, 'a2a3')));
  const r = reviewGame(game, evals);
  assert(r.moves.every((m) => m.classification === 'book'), r.moves.map((m) => m.classification).join(','));
  assert(r.opening.startsWith("Queen's Gambit Declined"), r.opening);
});

test('no book classification for games from a custom FEN', () => {
  const m = oneMove(30, 30, 'e1g1', 'e1g1');
  assertEqual(m.classification, 'best');
  assertEqual(m.opening, null);
});

test('mates: delivering mate is best; missing a mate but staying winning is at worst good', () => {
  const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
  let game = makeGame(fen, ['Ra8#']);
  let r = reviewGame(game, [E(L({ mate: 1 }, 'a1a8')), { lines: [], terminal: { result: '1-0', reason: 'checkmate' }, score: { mate: 0, winner: 'w' } }]);
  assertEqual(r.moves[0].classification, 'best');
  assert(/checkmate/i.test(r.moves[0].comment), r.moves[0].comment);
  assertEqual(r.graph[1], 100);
  assertEqual(r.players.w.counts.best, 1);

  game = makeGame(fen, ['Ra7']);
  r = reviewGame(game, [E(L({ mate: 1 }, 'a1a8')), E(L(1000, 'h7h6'))]);
  assertEqual(r.moves[0].classification, 'good');
  assert(/mate/.test(r.moves[0].comment) || r.moves[0].classification === 'good', r.moves[0].comment);

  // Missing the mate and dropping to merely "better" is judged by the loss.
  game = makeGame(fen, ['Ra7']);
  r = reviewGame(game, [E(L({ mate: 1 }, 'a1a8')), E(L(300, 'h7h6'))]);
  assertEqual(r.moves[0].classification, 'blunder');
  assert(/misses mate in 1/.test(r.moves[0].comment), r.moves[0].comment);

  // Allowing mate is flagged.
  game = makeGame(fen, ['h3']);
  r = reviewGame(game, [E(L(200, 'a1a8')), E(L({ mate: -3 }, 'g8f8'))]);
  assertEqual(r.moves[0].classification, 'blunder');
  assert(/allows mate in 3/.test(r.moves[0].comment), r.moves[0].comment);
});

test('miss: failing to punish the opponent\'s blunder', () => {
  const game = makeGame(MID, ['a3', 'a6', 'h3']);
  const evals = [
    E(L(30, 'a2a3')),          // pos 0, White to move
    E(L(30, 'h7h6')),          // pos 1, Black to move: best keeps 0.3
    E(L(450, 'f3g5')),         // pos 2: after Black's blunder White is +4.5 with Ng5
    E(L(30, 'b7b5')),          // pos 3: h3 threw it back to +0.3
  ];
  const r = reviewGame(game, evals);
  assertEqual(r.moves[1].classification, 'blunder');
  assertEqual(r.moves[2].classification, 'miss');
  assert(r.moves[2].comment.includes('Ng5'), r.moves[2].comment);
  assertEqual(r.players.w.counts.miss, 1);
});

test('great: the only good move', () => {
  // 0-0 is best at +0.5, every other move (2nd line) is -3.
  const m = oneMove(50, 50, 'e1g1', 'e1g1', -300);
  assertEqual(m.classification, 'great');
  // Small gap -> just best.
  assertEqual(oneMove(50, 50, 'e1g1', 'e1g1', 20).classification, 'best');
});

test('brilliant: Greek gift Bxh7+ sacrifice', () => {
  const fen = 'r1bq1rk1/pppn1ppp/4p3/3pP3/3P4/3B1N2/PPP2PPP/R1BQK2R w KQ - 0 9';
  const ex = exchangeInfo(fen, 'd3h7');
  assert(ex.sacrifice >= 2, `sacrifice ${JSON.stringify(ex)}`);
  const game = makeGame(fen, ['Bxh7+']);
  const r = reviewGame(game, [E(L(180, 'd3h7'), L(40, 'e1g1')), E(L(180, 'g8h7'))]);
  assertEqual(r.moves[0].classification, 'brilliant');
  assert(r.moves[0].comment.includes('Bxh7+!!'), r.moves[0].comment);
  assertEqual(r.players.w.counts.brilliant, 1);
  // Same sacrifice in an already totally winning position (> 95%) is not brilliant.
  const r2 = reviewGame(makeGame(fen, ['Bxh7+']), [E(L(900, 'd3h7'), L(850, 'e1g1')), E(L(900, 'g8h7'))]);
  assert(r2.moves[0].classification !== 'brilliant', r2.moves[0].classification);
  // ... nor when the mover is clearly losing afterwards.
  const r3 = reviewGame(makeGame(fen, ['Bxh7+']), [E(L(-300, 'd3h7'), L(-320, 'e1g1')), E(L(-300, 'g8h7'))]);
  assert(r3.moves[0].classification !== 'brilliant', r3.moves[0].classification);
});

test('brilliant: leaving an attacked piece to be taken', () => {
  // 22. g4 has just attacked the bishop on f5; 22...Qf3 ignores it.
  const fen = '3r1rk1/pp3p2/2q3pb/2p1Pb1p/3p1PPP/1P6/PBPQ1N2/2K3RR b - - 0 22';
  const review = (uci, best, cp, second) => reviewGame(makeGame(fen, [uci]),
    [E(L(cp, best), L(second, 'h5g4')), E(L(cp, 'g4g5'))]).moves[0];
  const r = review('c6f3', 'c6f3', -361, -238);
  assertEqual(r.classification, 'brilliant');
  assert(/bishop on f5/.test(r.comment), r.comment);
  assertEqual(review('f5e6', 'f5e6', -361, -238).classification, 'best', 'saving the bishop');
  assert(review('c6f3', 'h5g4', -361, -355).classification !== 'brilliant', "not the engine's best move");
  assert(review('c6f3', 'c6f3', 200, 300).classification !== 'brilliant', 'worse afterwards');
});

test('not brilliant: a piece that could not be saved', () => {
  // The pawn forks two knights that can't both be saved, so losing one is no choice.
  const fen = '6k1/8/8/8/3p4/2N1N3/8/6K1 w - - 0 1';
  const ex = exchangeInfo(fen, 'g1g2');
  assert(ex.lossNull >= 2 && ex.lossAfter >= 2, JSON.stringify(ex));
  assertEqual(pieceLeftEnPrise(fen, 'g1g2', ex), null);
});

test('not brilliant: an equal recapture', () => {
  const b = new Board();
  for (const s of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6']) b.move(s);
  const fen = b.fen();
  const ex = exchangeInfo(fen, 'd7c6');
  assert(ex.sacrifice < 2, JSON.stringify(ex));
  const game = makeGame(fen, ['dxc6']);
  const r = reviewGame(game, [E(L(0, 'd7c6'), L(-10, 'b7c6')), E(L(0, 'e1g1'))]);
  assertEqual(r.moves[0].classification, 'best');
  // An obvious recapture with a big gap is not "great" either.
  const r2 = reviewGame(game, [E(L(0, 'd7c6'), L(400, 'g8f6')), E(L(0, 'e1g1'))]);
  assertEqual(r2.moves[0].classification, 'best');
});

test('hanging the queen is named in the comment', () => {
  const fen = 'rnbqkbnr/ppp2ppp/8/3pp3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 3';
  const game = makeGame(fen, ['Qf5']);      // Bc8xf5 wins the queen
  const r = reviewGame(game, [E(L(20, 'e4d5')), E(L(-900, 'c8f5'))]);
  assertEqual(r.moves[0].classification, 'blunder');
  assert(/hangs the queen/.test(r.moves[0].comment), r.moves[0].comment);
  assert(r.moves[0].comment.includes('exd5'), r.moves[0].comment);
});

test('a perfect game has ~100% accuracy and a high rating', () => {
  const game = makeGame(MID, ['O-O', 'a6', 'a3', 'h6', 'h3', 'b6']);
  const best = ['e1g1', 'a7a6', 'a2a3', 'h7h6', 'h2h3', 'b7b6'];
  const evals = best.map((u) => E(L(20, u)));
  evals.push(E(L(20, 'b2b3')));
  const r = reviewGame(game, evals);
  assert(r.players.w.accuracy > 99, `white ${r.players.w.accuracy}`);
  assert(r.players.b.accuracy > 99, `black ${r.players.b.accuracy}`);
  assert(r.players.w.rating >= 2000, `rating ${r.players.w.rating}`);
});

test('accuracy drops with errors and the rating heuristic is monotone', () => {
  const game = makeGame(MID, ['a3', 'a6', 'h3', 'h6']);
  const evals = [E(L(20, 'e1g1')), E(L(-200, 'f8c5')), E(L(-200, 'h2h4')), E(L(-500, 'b7b5')), E(L(-500, 'b2b3'))];
  const r = reviewGame(game, evals);
  assert(r.players.w.accuracy < 70, `white ${r.players.w.accuracy}`);
  assert(r.players.b.accuracy > 95, `black ${r.players.b.accuracy}`);
  assert(estimateRating(95, {}, 40) > estimateRating(80, {}, 40), 'monotone');
  assert(estimateRating(80, {}, 40) > estimateRating(60, {}, 40), 'monotone');
  assertEqual(estimateRating(0, { blunder: 20 }, 40), 100);
});

test('output shape', () => {
  const game = makeGame(STARTPOS, ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#']);
  const evals = [
    E(L(30, 'e2e4', { pvSan: ['e4', 'e5', 'Nf3'] })), E(L(30, 'e7e5')), E(L(30, 'g1f3')), E(L(0, 'b8c6')),
    E(L(-20, 'f1c4')), E(L(30, 'g7g6'), L(20, 'd8e7')), E(L({ mate: 1 }, 'h5f7')),
    { lines: [], terminal: { result: '1-0', reason: 'checkmate' }, score: { mate: 0, winner: 'w' } },
  ];
  const r = reviewGame(game, evals);
  assertEqual(r.moves.length, 7);
  assertEqual(r.graph.length, 8);
  assertEqual(r.scores.length, 8);
  assertEqual(r.scores[7].winner, 'w');
  assertEqual(r.graph[7], 100);
  for (const m of r.moves) {
    for (const k of ['ply', 'san', 'uci', 'color', 'classification', 'scoreBefore', 'scoreAfter', 'winBefore',
      'winAfter', 'accuracy', 'bestUci', 'bestSan', 'bestPvSan', 'opening', 'comment']) assert(k in m, `missing ${k}`);
    assert(CLASSES.includes(m.classification), m.classification);
    assert(typeof m.comment === 'string' && m.comment.length > 3, 'comment');
    assert(Array.isArray(m.bestPvSan) && m.bestPvSan.length <= 6, 'bestPvSan');
    assert(!('_ctx' in m), 'internal context removed');
  }
  assertEqual(r.moves[0].bestPvSan.join(' '), 'e4 e5 Nf3');
  assertEqual(r.moves[5].classification, 'blunder');     // ...Nf6?? allows Qxf7#
  assert(/allows mate in 1/.test(r.moves[5].comment), r.moves[5].comment);
  assertEqual(r.moves[6].classification, 'best');
  for (const side of ['w', 'b']) {
    const p = r.players[side];
    assert(typeof p.accuracy === 'number' && p.accuracy >= 0 && p.accuracy <= 100, 'accuracy');
    assert(Number.isInteger(p.rating) && p.rating >= 100 && p.rating <= 3200, 'rating');
    assertEqual(Object.keys(p.counts).sort().join(','), [...CLASSES].sort().join(','));
  }
  const total = Object.values(r.players.w.counts).reduce((a, b) => a + b, 0);
  assertEqual(total, 4);
});

test('best move takes the deeper eval of the next position (no eval jump on a best move)', () => {
  // White plays the engine's best move b1c3; the shallow search of the position before said
  // +0.50, the position after (seen one ply deeper) says -1.70. Then Black plays a non-best move.
  const game = makeGame(MID, ['b1c3', 'a7a6']);
  const evals = [E(L(50, 'b1c3')), E(L(-170, 'd7d6')), E(L(-160, 'g1f3'))];
  const r = reviewGame(game, evals);
  assertEqual(r.moves[0].classification, 'best');
  assertEqual(r.moves[0].scoreBefore.cp, -170, 'position before the best move takes the later value');
  assertEqual(r.graph[0], r.graph[1], 'graph flat across a best move');
  assertEqual(r.moves[1].scoreBefore.cp, -170, 'non-best move keeps its own position value');
  // Mate scores for the same winner keep their own counts.
  const g2 = makeGame(MID, ['b1c3']);
  const r2 = reviewGame(g2, [E(L({ mate: 3 }, 'b1c3')), E(L({ mate: 2 }, 'a7a6'))]);
  assertEqual(r2.moves[0].scoreBefore.mate, 3);
});

test('the final position falls back to the board when the engine gave no score', () => {
  const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
  const r = reviewGame(makeGame(fen, ['Ra8#']), [E(L({ mate: 1 }, 'a1a8')), { lines: [] }]);
  assertEqual(r.graph[1], 100);
  assertEqual(r.scores[1].mate, 0);
});
