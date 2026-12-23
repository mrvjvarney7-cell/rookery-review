import { test, assert, assertEqual, assertDeepEqual, assertRejects } from './harness.js';
import { EnginePool, teamSize } from '../js/engine/engines.js';
import { Engine, runReview, parseInfo, toWhitePov } from '../js/engine/engine.js';
import { Board, STARTPOS } from '../js/chess/chess.js';
import { parsePgn } from '../js/chess/pgn.js';
import { bookReady } from '../js/review/openings.js';
import { reviewGame } from '../js/review/analysis.js';

await bookReady;   // reviews name the opening from the book

// The 30-move review takes a while: it runs only with ?slow=1 in the page URL.
const SLOW = new URLSearchParams(location.search).has('slow');

test('parseInfo: cp, mate, bounds, multipv, currmove and string lines', () => {
  const a = parseInfo('info depth 12 seldepth 18 multipv 2 score cp -35 nodes 12345 nps 600000 hashfull 3 tbhits 0 time 20 pv e7e5 g1f3 b8c6');
  assertDeepEqual(a, { depth: 12, multipv: 2, score: { cp: -35 }, bound: null, nodes: 12345, nps: 600000, pv: ['e7e5', 'g1f3', 'b8c6'] });
  const b = parseInfo('info depth 20 seldepth 30 multipv 1 score cp 41 lowerbound nodes 9 nps 9 time 1 pv d2d4');
  assertEqual(b.bound, 'lower');
  const c = parseInfo('info depth 5 multipv 1 score mate -3 wdl 0 0 1000 nodes 1 pv a1a2');
  assertDeepEqual(c.score, { mate: -3 });
  assertEqual(parseInfo('info depth 10 currmove e2e4 currmovenumber 1'), null);
  assertEqual(parseInfo('info string NNUE evaluation using nn.nnue'), null);
  assertEqual(parseInfo('bestmove e2e4'), null);
  assertDeepEqual(toWhitePov({ cp: 50 }, 'b'), { cp: -50 });
  assertDeepEqual(toWhitePov({ mate: 2 }, 'b'), { mate: -2 });
  assertDeepEqual(toWhitePov({ mate: 2 }, 'w'), { mate: 2 });
});

let engine = null;
async function getEngine() {
  if (!engine) {
    engine = new Engine();
    await engine.init();
  }
  return engine;
}

test('the engine initialises', async () => {
  const e = await getEngine();
  assert(/Rookery/.test(e.name || ''), `engine name: ${e.name}`);
}, { timeout: 60000 });

test('analyse startpos depth 10: legal pv, cp score, onInfo throttled', async () => {
  const e = await getEngine();
  const infos = [];
  const lines = await e.analyse(STARTPOS, { depth: 10, multipv: 2, onInfo: (i) => infos.push(i) });
  assertEqual(lines.length, 2);
  assertDeepEqual(lines.map((l) => l.multipv), [1, 2]);
  const l = lines[0];
  assert('cp' in l.score, `expected a cp score, got ${JSON.stringify(l.score)}`);
  assert(Math.abs(l.score.cp) < 150, `startpos eval ${l.score.cp}`);
  assert(l.depth >= 10, `depth ${l.depth}`);
  const b = new Board();
  for (const u of l.pv) assert(b.move(u), `illegal pv move ${u} in ${l.pv.join(' ')}`);
  assertEqual(l.pvSan.length, l.pv.length);
  assert(infos.length >= 1, 'onInfo called');
  const last = infos[infos.length - 1];
  assertDeepEqual(last.lines.map((x) => x.pv), lines.map((x) => x.pv), 'last onInfo matches the result');
  assert(Number.isFinite(last.nodes) && last.nodes > 0);
}, { timeout: 60000 });

test('mate in 1 is reported from White POV for both sides', async () => {
  const e = await getEngine();
  let lines = await e.analyse('6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1', { depth: 8 });
  assertDeepEqual(lines[0].score, { mate: 1 });
  assertEqual(lines[0].pv[0], 'e1e8');
  assertEqual(lines[0].pvSan[0], 'Re8#');
  lines = await e.analyse('4r1k1/8/8/8/8/8/5PPP/6K1 b - - 0 1', { depth: 8 });
  assertDeepEqual(lines[0].score, { mate: -1 });
  assertEqual(lines[0].pv[0], 'e8e1');
  // a position without legal moves is never sent to the engine
  lines = await e.analyse('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', { depth: 8 });
  assertDeepEqual(lines, []);
}, { timeout: 60000 });

test('abort stops a long search and resolves with partial lines', async () => {
  const e = await getEngine();
  const ctl = new AbortController();
  const t0 = performance.now();
  setTimeout(() => ctl.abort(), 400);
  const lines = await e.analyse(STARTPOS, { depth: 60, multipv: 1, signal: ctl.signal });
  const dt = performance.now() - t0;
  assert(dt < 4000, `took ${Math.round(dt)} ms to stop`);
  assert(lines.length >= 1, 'has partial lines');
  // aborted before it starts -> AbortError
  await assertRejects(e.analyse(STARTPOS, { depth: 10, signal: ctl.signal }), /AbortError/);
  // the engine still works afterwards
  const again = await e.analyse(STARTPOS, { depth: 6 });
  assert(again.length === 1 && again[0].depth >= 6);
}, { timeout: 30000 });

test('runReview: N+1 evals, MultiPV 2, terminal checkmate final', async () => {
  const e = await getEngine();
  const game = parsePgn('1. f3 e5 2. g4 Qh4# 0-1');
  const progress = [];
  const evals = await runReview([e], game, { depth: 8, onProgress: (p) => progress.push(p) });
  assertEqual(evals.length, 5);
  for (let i = 0; i < 4; i++) {
    assert(evals[i].lines.length === 2, `position ${i} has 2 lines`);
    assert(!evals[i].terminal);
  }
  assertDeepEqual(evals[4], { lines: [], terminal: { result: '0-1', reason: 'checkmate' }, score: { mate: 0, winner: 'b' } });
  // analysed backwards (final position first) so the hash table helps earlier positions
  assertDeepEqual(progress.map((p) => p.index), [4, 3, 2, 1, 0]);
  assertDeepEqual(progress.map((p) => p.done), [1, 2, 3, 4, 5]);
  assertEqual(progress[4].total, 5);
  assertDeepEqual(progress[0].score, { mate: 0, winner: 'b' });
  // before 2. g4 Black is not yet mating; after g4 (position 3, Black to move) Black mates in 1
  assertDeepEqual(evals[3].lines[0].score, { mate: -1 });
  assertEqual(evals[3].lines[0].pv[0], 'd8h4');
}, { timeout: 60000 });

test('runReview: abort rejects with AbortError', async () => {
  const e = await getEngine();
  const game = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7');
  const ctl = new AbortController();
  const p = runReview([e], game, { depth: 18, onProgress: (ev) => { if (ev.index === 1) ctl.abort(); }, signal: ctl.signal });
  await assertRejects(p, /AbortError/);
}, { timeout: 60000 });

test('engine output feeds reviewGame: the mating game is classified end to end', async () => {
  const e = await getEngine();
  const game = parsePgn('1. f3 e5 2. g4 Qh4# 0-1');
  const review = reviewGame(game, await runReview([e], game, { depth: 10 }));
  assertEqual(review.moves.length, 4);
  assertEqual(review.moves[2].classification, 'blunder', '2. g4?? allows mate');
  assertEqual(review.moves[3].classification, 'best', 'Qh4# is best');
  assertEqual(review.graph[4], 0);
  assertEqual(review.scores[4].winner, 'b');
}, { timeout: 60000 });

test('runReview: several engines share a game, and one failing does not stop it', async () => {
  const pool = new EnginePool();
  try {
    const team = await pool.team(3);
    assertEqual(team.length, 3);
    const game = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O');
    const seen = [];
    const evals = await runReview(team, game, { depth: 6, onProgress: (p) => {
      seen.push(p.index);
      if (seen.length === 2) team[1]._fail(new Error('simulated crash'));
    } });
    assertDeepEqual([...seen].sort((a, b) => a - b), evals.map((_, i) => i), 'every position once');
    assert(evals.length === 17 && evals.every((e) => e.lines.length === 2));
    // the engines left fail one after another, the last with nobody to take over
    let n = 0;
    const failing = [0, 1].map(() => ({ dead: false, newGame: async () => {}, analyse: async () => { n++; throw new Error('broken'); } }));
    await assertRejects(runReview(failing, game, { depth: 6 }), /broken/);
    assertEqual(n, 2);
    pool.disband();
    assert(team[2].dead && !team[0].dead, 'only the helpers are stopped');
  } finally { pool.close(); }
}, { timeout: 60000 });

test('teamSize: half the threads, at most six, fewer when memory is short', () => {
  const size = (hardwareConcurrency, deviceMemory) => teamSize({ hardwareConcurrency, deviceMemory });
  assertDeepEqual([size(12, 8), size(32, 8), size(8), size(8, 4), size(8, 2), size(2, 8), size(1)], [6, 6, 4, 4, 2, 1, 1]);
});

if (SLOW) test('runReview on a 30-move game (depth 12) streams every position', async () => {
  const e = await getEngine();
  const game = parsePgn(`1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O
    9. h3 Nb8 10. d4 Nbd7 11. c4 c6 12. cxb5 axb5 13. Nc3 Bb7 14. Bg5 b4 15. Nb1 h6 16. Bh4 c5
    17. dxe5 Nxe4 18. Bxe7 Qxe7 19. exd6 Qf6 20. Nbd2 Nxd6 21. Nc4 Nxc4 22. Bxc4 Nb6 23. Ne5 Rae8
    24. Bxf7+ Rxf7 25. Nxf7 Rxe1+ 26. Qxe1 Kxf7 27. Qe3 Qg5 28. Qxg5 hxg5 29. b3 Ke6 30. a3 Kd6 1/2-1/2`);
  assertEqual(game.moves.length, 60);
  let n = 0;
  const t0 = performance.now();
  const evals = await runReview([e], game, { depth: 12, onProgress: () => n++ });
  assertEqual(evals.length, 61);
  assertEqual(n, 61);
  assert(evals.every((ev) => ev.lines.length >= 1 && ev.lines[0].pv.length >= 1));
  console.log(`30-move review at depth 12: ${Math.round(performance.now() - t0)} ms`);
}, { timeout: 180000 });

test('a search aborted for a new one: the new one gets only its own lines', async () => {
  const e = await getEngine();
  const queen = '4k3/8/8/8/8/8/8/Q3K3 w - - 0 1';
  for (let i = 0; i < 5; i++) {
    const ctl = new AbortController();
    const first = e.analyse(STARTPOS, { depth: 60, multipv: 3, signal: ctl.signal });
    const second = e.analyse(queen, { depth: 6 });
    setTimeout(() => ctl.abort(), 50 + 20 * i);
    await first.catch((err) => assertEqual(err.name, 'AbortError'));
    const lines = await second;
    assertEqual(lines.length, 1);
    assert(new Board(queen).move(lines[0].pv[0]), `not a move of the new position: ${lines[0].pv[0]}`);
  }
}, { timeout: 30000 });

test('terminate: the engine is dead and later searches reject as aborted', async () => {
  const e = await getEngine();
  e.terminate();
  engine = null;
  assert(e.dead, 'terminated engine reports dead');
  await assertRejects(e.analyse(STARTPOS, { depth: 4 }), /AbortError/);
});

test('EnginePool replaces a worker that has died', async () => {
  const pool = new EnginePool();
  const first = await pool.get('live');
  first._fail(new Error('simulated crash'));
  const second = await pool.get('live');
  try {
    assert(second !== first, 'a new engine is started');
    assert(!second.dead, 'the new engine works');
    const lines = await second.analyse(STARTPOS, { depth: 4 });
    assert(lines.length > 0, 'the new engine answers');
  } finally {
    pool.close();
  }
}, { timeout: 60000 });
