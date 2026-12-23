import { test, assert, assertEqual, assertDeepEqual } from './harness.js';
import { Board } from '../js/chess/chess.js';
import { parsePgn } from '../js/chess/pgn.js';
import { bookReady } from '../js/review/openings.js';
import { reviewGame } from '../js/review/analysis.js';
import { buildShow as build, canShow, spoken, sayNames, isTopEngine, isRookery, MOVE } from '../js/rookie/show.js';
import { PHRASES, Phrasebook, seeded } from '../js/rookie/phrases.js';
import { openingIdea, sidelines } from '../js/rookie/openingTalk.js';
import { storyOf, nextRemark } from '../js/rookie/story.js';
import { features, moveIdea, whyBad, resignReason } from '../js/rookie/why.js';
import { alice, forAlice, prepareLines, sayLine } from '../js/look/alice.js';
import { DOWNLOAD } from '../js/look/aliceFiles.js';
import { forSpeech, voiceName, voiceScore } from '../js/look/voice.js';
import { SAMPLE_PGN } from '../js/ui/reviewRun.js';
import { CLASSES } from '../js/review/classes.js';

await bookReady;

/** A show that comes out the same every time. */
const buildShow = (review, game, names, { seed = 7 } = {}) => build(review, game, names, { book: new Phrasebook(seeded(seed)) });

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
    const text = b.text.map((t) => t.replaceAll(MOVE, ''));
    assert(text.length && text.every((t) => t.trim() === t && (/^[A-Z0-9]/.test(t) || t.startsWith(game.headers.White)) && /[.!?]$/.test(t)), `sentences, ${where}`);
    assert(!/undefined|null|NaN|\[object|\.\.|  | ,|[{}]/.test(text.join('|')), where);
    // Every move the board makes is named, so it can be made as it is said.
    assertEqual(b.text.join('').split(MOVE).length - 1, b.line ? b.line.sans.length : b.plies, `moves named, ${where}`);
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
  assertDeepEqual(sayNames({ w: 'Carlsen, Magnus', b: 'bird_99' }), { w: 'Carlsen', b: 'Black' });
  assertDeepEqual(sayNames({ w: 'Stockfish 17.1', b: 'Rookery2 v0.4' }), { w: 'Stockfish', b: 'Rookery2' });
  assertDeepEqual(sayNames({ w: 'RookeryBot', b: 'maia1' }, { WhiteTitle: 'BOT', BlackTitle: 'BOT' }), { w: 'Rookery', b: 'Maia' });
  assertDeepEqual(sayNames({ w: 'RookeryBot', b: 'Ann Lee' }), { w: 'Rookery', b: 'Lee' });
  assertDeepEqual(sayNames({ w: 'Trickyfish', b: 'Philidor' }, { Site: 'Chess.com' }), { w: 'White', b: 'Black' });
  assertDeepEqual(sayNames({ w: 'Philidor', b: 'NN' }), { w: 'Philidor', b: 'Black' });
  assertDeepEqual(sayNames({ w: 'Jo Lee', b: 'Al Lee' }), { w: 'White', b: 'Black' });
  assertEqual(forSpeech('knight a4, but a move'), 'knight A 4, but a move');
});

test('show: tells the whole game, whatever the engine thought of it', () => {
  for (const pgn of [SAMPLE_PGN, LONG]) {
    for (const cp of [() => 20, (i) => (i % 3) * 300 - 300, (i) => i * 40, (i) => (i === 9 ? 900 : 0)]) {
      const { game, review } = reviewed(pgn, cp);
      const names = { w: game.headers.White, b: game.headers.Black };
      for (const seed of [1, 2, 3]) checkShow(buildShow(review, game, names, { seed }), game);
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
    checkShow(buildShow({ ...review, moves }, game, { w: 'Ann', b: 'Bob' }, { seed: shift }), game);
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

test('show: stops to say what both sides want', () => {
  const { game, review } = reviewed(LONG);
  const plans = (options) => buildShow(review, game, { w: 'Ann', b: 'Bob' }, options).chapters.filter((c) => c.title.startsWith('The plans'));
  assertEqual(plans({}).length, 1);
  const show = buildShow(review, game, { w: 'Ann', b: 'Bob' }, { seed: 4 });
  const at = show.chapters.find((c) => c.title.startsWith('The plans')).beat;
  const said = show.beats.slice(at, at + 4).map((b) => b.text.join(' ')).join(' ');
  assert(said.includes('Ann') && said.includes('Bob') && !/White|Black|aims to/.test(said), said);
  // LONG is in the book for 18 half-moves, so more game is needed for a choice of places to stop
  const more = reviewed(LONG.replace(/1\/2-1\/2$/, '18. g3 Qc7 19. Kg2 Qc6 20. h3 g6 21. Kh2 Bg7 22. Ra4 Kh7 1/2-1/2'));
  assertEqual(more.game.moves.length, 44);
  const starts = new Set(Array.from({ length: 12 }, (_, seed) => buildShow(more.review, more.game, { w: 'Ann', b: 'Bob' }, { seed })
    .chapters.find((c) => c.title.startsWith('The plans')).title));
  assert(starts.size > 2, 'not always the same position');
});

test('show: Rookie has an idea for every opening in the book, and comments fit their opening', async () => {
  const text = await (await fetch(new URL('../data/openings.txt', import.meta.url))).text();
  const names = text.split('\n').filter((l) => l.includes('|') && !l.startsWith('#')).map((l) => l.split('|')[1].trim());
  const missing = new Set(names.filter((n) => { const t = openingIdea(n); return !(t?.idea && t.w && t.b); }));
  assertEqual([...missing].join(', '), '');
  // the same name means different things in different openings
  const about = (line, name) => sidelines(line.split(' ')).find((s) => s.name.includes(name))?.about;
  assert(/f3/.test(about('d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3', 'Sämisch')), 'King\'s Indian Sämisch');
  assert(/doubled pawns/.test(about('d4 Nf6 c4 e6 Nc3 Bb4 e3', 'Sämisch')), 'Nimzo-Indian Sämisch');
});

test('show: tours the opening and its sidelines', () => {
  const { game, review } = reviewed(LONG);
  const deep = buildShow(review, game, { w: 'Ann', b: 'Bob' });
  const has = (show, title) => show.chapters.some((c) => c.title === title);
  assert(has(deep, 'The idea of this opening') && has(deep, 'The sidelines') && has(deep, 'What both sides want from the opening'));
  const theory = reviewed('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 *');
  const all = buildShow(theory.review, theory.game, { w: 'Ann', b: 'Bob' });
  checkShow(all, theory.game);
  assert(has(all, 'What both sides want from the opening'), 'a game that never leaves the book');
  // Nobody needs a tour after a move or two; the ideas come once the pieces are out.
  const first = deep.beats.find((b) => b.line);
  assert(first.at >= 5, `first sideline at ${first.at}`);
  const wants = deep.beats[deep.chapters.find((c) => c.title.startsWith('What both')).beat];
  assert(wants.at >= 12, `ideas at ${wants.at}`);
  for (const line of ['e4', 'e4 e5', 'd4 d5 c4 e6']) assertEqual(sidelines(line.split(' ')).length, 0, line);
  assert(openingIdea('Ruy Lopez: Exchange Variation').idea && openingIdea('Nothing') === null && openingIdea(null) === null);
  for (const line of ['e4 e5 Nf3 Nc6 Bb5 a6', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'd4 d5 c4 e6 Nc3 Nf6']) {
    const sans = line.split(' '), tour = sidelines(sans);
    assert(tour.length >= 2 && tour.length <= 4, `${line}: ${tour.length} sidelines`);
    assertEqual(new Set(tour.map((s) => s.name)).size, tour.length, `${line}: each name once`);
    tour.forEach((s, i) => {
      const b = new Board();
      for (const san of [...sans.slice(0, s.at), ...s.sans]) assert(b.move(san), `${line}: ${s.name}`);
      assert(s.at === sans.length || s.sans[0] !== sans[s.at], `${s.name} leaves the game`);
      assert(!i || s.at >= tour[i - 1].at, 'in order');
    });
  }
});

test('show: humble about top engines, and only about them', () => {
  assert(['Stockfish 19', 'Lc0', 'Komodo Dragon 3.3', 'stockfish_18'].every((n) => isTopEngine(n)));
  assert(!['Rookery2', 'maia1', 'Stockfish level 3', 'Stockfish 2400', 'Torchwood', 'Anna', '', undefined].some((n) => isTopEngine(n)));
  assert(!isTopEngine('Stockfish 17', '2100') && isTopEngine('Stockfish 17', '3600'));
  const { game, review } = reviewed(LONG, (i) => ((i * 7) % 5) * 150 - 300);
  const said = (w, b) => {
    const show = buildShow(review, game, { w, b });
    checkShow(show, { ...game, headers: { ...game.headers, White: w } });
    return `${show.title} ${show.beats.map((x) => x.text.join(' ')).join(' ')}`;
  };
  const strong = /stronger than me|further than I do|small bird/, loud = new RegExp(PHRASES.blunder.map((p) => p.replace(/[.?]/g, '\\$&')).join('|'));
  const both = said('Stockfish 19', 'Lc0');
  assert(strong.test(both) && !loud.test(both), both);
  const one = said('Stockfish 19', 'Rookery2');
  assert(strong.test(one) && !/(of|,) Stockfish's \d+ errors|Stockfish (misses|made)/.test(one), one);
  assert(!strong.test(said('Ann', 'Rookery2')));
});

test('show: when Rookery loses, and masterclasses', () => {
  assert(['Rookery', 'RookeryBot', 'Rookery2 v0.4', 'rookery_bot'].every(isRookery) && !['Rookeryfan', 'Rook', 'Stockfish', undefined].some(isRookery));
  const show = (result, cp, w, b, seed = 7) => {
    const { game, review } = reviewed(LONG.replaceAll('1/2-1/2', result), cp);
    const made = buildShow(review, game, { w, b }, { seed });
    checkShow(made, { ...game, headers: { ...game.headers, White: w } });
    return { ...made, said: made.beats.map((x) => x.text.join(' ')).join(' ') };
  };
  const family = new RegExp(['ownIntro', 'ownEnd'].map((k) => PHRASES[k].map((p) => p.replace(/\{X\}/g, 'Rookery').replace(/[.?]/g, '\\$&')).join('|')).join('|'));
  const down = (i) => 20 - i * 25, up = (i) => 20 + i * 25;
  const lost = show('0-1', down, 'RookeryBot', 'Ann Lee');
  assert(lost.gloomy && family.test(lost.said) && lost.title.includes('Lee'), lost.said);
  for (const [r, cp, w, b] of [['1-0', up, 'RookeryBot', 'Ann Lee'], ['1/2-1/2', () => 20, 'RookeryBot', 'Ann Lee'], ['1-0', up, 'RookeryBot', 'Rookery2'], ['0-1', down, 'Ann Lee', 'Bo Berg']]) {
    const other = show(r, cp, w, b);
    assert(!other.gloomy && !family.test(other.said), `${w} ${r} ${b}`);
  }
  const oops = show('0-1', (i) => (i < 21 ? 20 : -900), 'RookeryBot', 'Ann Lee');
  assert(PHRASES.ownError.some((p) => oops.said.includes(p.replace('{X}', 'Rookery'))), oops.said);
  assert(/masterclass in/.test(lost.said + oops.said), 'a clean win');
  // Only a clean win is a masterclass: not a win on time from a level position, nor a draw.
  assert(!/masterclass/.test(show('1-0', () => 20, 'Ann Lee', 'Bo Berg').said));
  assert(!/masterclass/.test(show('1/2-1/2', up, 'Ann Lee', 'Bo Berg').said));
});

test('story: the moments worth a line', () => {
  const HUNT = '1. d4 e6 2. Nf3 f5 3. Nc3 Nf6 4. Bg5 Be7 5. Bxf6 Bxf6 6. e4 fxe4 7. Nxe4 b6 8. Ne5 O-O 9. Bd3 Bb7 10. Qh5 Qe7 11. Qxh7+ Kxh7 12. Nxf6+ Kh6 13. Neg4+ Kg5 14. h4+ Kf4 15. g3+ Kf3 16. Be2+ Kg2 17. Rh2+ Kg1 18. O-O-O# 1-0';
  const fen = (f, moves) => `[FEN "${f} w - - 0 1"]\n[SetUp "1"]\n\n${moves} *`;
  const story = (pgn, { cp = () => 20, won = null, cls = null } = {}) => {
    const { game, review } = reviewed(pgn, cp);
    const moves = cls ? review.moves.map((m) => ({ ...m, classification: cls })) : review.moves;
    const { hook, remarks } = storyOf({ ...review, moves }, game, won);
    return { hook, get: (key) => [...remarks.values()].flat().filter((r) => r.key === key) };
  };
  const hunt = story(HUNT, { won: 'w' });
  assertDeepEqual(hunt.hook, { key: 'hookHunt', vars: { s: 'g1' } });
  assertDeepEqual(hunt.get('kingHunt').map((r) => `${r.side} ${r.vars.a}-${r.vars.s}`), ['b g8-g5', 'b g8-f4', 'b g8-f3', 'b g8-g2', 'b g8-g1']);
  const [down] = hunt.get('countdown');
  assert(down.side === 'b' && down.vars.a === 'well ahead on material' && down.vars.n === 'six moves' && down.ply === 24, JSON.stringify(down));

  assertEqual(story(fen('6k1/5p1p/5P2/5N2/8/8/8/4K3', '1. Ng7 Kf8 2. Ke2')).get('rude')[0].vars.s, 'g7');
  assertEqual(story(fen('6k1/5p1p/8/5N2/8/8/8/4K3', '1. Ng7 Kf8 2. Ke2')).get('rude').length, 0, 'the king can take it');
  assertDeepEqual(story(fen('4k3/8/4p3/8/8/8/8/3RK3', '1. Rd5 Kf7 2. Ke2'), { cls: 'best' }).get('defiance')[0].vars, { p: 'rook', s: 'd5' });
  assertEqual(story(fen('4k3/8/4p3/8/8/8/8/3RK3', '1. Rd5 exd5 2. Ke2'), { cls: 'best' }).get('defiance').length, 0, 'taken at once');
  assertDeepEqual(story(fen('rn4k1/p4ppp/8/8/8/8/7P/4KB2', '1. Bg2 Kf8 2. Bxa8'), { cp: () => 500 }).get('trapped')[0].vars, { p: 'rook', s: 'a8' });
  assertEqual(story(fen('r5k1/p4ppp/8/8/8/8/7P/4KB2', '1. Bg2 Rc8 2. Kd2'), { cp: () => 500 }).get('trapped').length, 0, 'it can go to c8');
  assertEqual(story(fen('4k3/8/8/8/2P5/8/8/4K3', '1. c5 Kf8 2. c6 Kg8 3. Kd2')).get('marching')[0].vars.s, 'c6');
  assertEqual(story(fen('4k3/3p4/8/8/2P5/8/8/4K3', '1. c5 Kf8 2. c6 Kg8 3. Kd2')).get('marching').length, 0, 'a pawn is in the way');
  const shuffle = Array.from({ length: 9 }, (_, i) => `${2 * i + 1}. Nf3 Nf6 ${2 * i + 2}. Ng1 Ng8`).join(' ');
  assertDeepEqual(story(`${shuffle} 19. e4 e5 20. Bc4 Nf6 21. Bb3 *`).get('lateRiser').map((r) => r.vars), [{ n: 20, p: 'bishop' }]);

  const twist = story(LONG, { won: 'w', cp: (i) => (i < 20 ? -900 : 900) });
  assert(twist.hook.key === 'hookTwist' && twist.get('twist')[0].side === 'b' && twist.get('twist')[0].ply === 20 && !twist.get('turning').length);
  assertEqual(story(LONG, { won: 'w', cp: (i) => (i < 20 ? 0 : 900) }).get('turning')[0].ply, 20);
  assertEqual(story(LONG).hook, null);

  // No small talk while a king is being chased.
  const chase = reviewed(HUNT, (i) => (i < 20 ? 0 : 900));
  for (let seed = 1; seed < 9; seed++) {
    const late = buildShow(chase.review, chase.game, { w: 'Ann', b: 'Bob' }, { seed }).beats.filter((b) => b.at >= 21).flatMap((b) => b.text);
    assert(!late.some((t) => PHRASES.aside.includes(t)), late.join(' '));
  }

  const r = (key, ply) => ({ key, ply });
  assertEqual(nextRemark([r('rude', 10)], [r('rude', 2)]), null, 'one of each kind');
  assertEqual(nextRemark([r('lateRiser', 10)], [r('rude', 8)]), null, 'too soon');
  assertEqual(nextRemark([r('kingHunt', 10)], [r('rude', 8)]).key, 'kingHunt');
  const { game, review } = reviewed(HUNT, (i) => (i < 20 ? 0 : 900));
  for (const seed of [1, 2, 3, 4]) checkShow(buildShow(review, game, { w: 'Ann', b: 'Bob' }, { seed }), game);
});

test('show: long thinks, haste and time trouble', () => {
  // LONG with a clock after every move: `took` gives the seconds of the moves that aren't 1 s.
  const timed = (took, base = 180) => {
    const left = { 0: base, 1: base };
    let i = 0;
    return `[TimeControl "${base}"]\n${LONG}`.replace(/(?<=\s)([KQRBN]?[a-h]?x?[a-h][1-8]|O-O)(?=\s)/g, (san) => {
      left[i % 2] -= took[i + 1] ?? 1;
      i++;
      return `${san} {[%clk 0:${Math.floor(left[(i - 1) % 2] / 60)}:${left[(i - 1) % 2] % 60}]}`;
    });
  };
  const said = (took, cp, seed) => {
    const { game, review } = reviewed(timed(took), cp);
    assertEqual(game.moves.filter((m) => m.clock != null).length, 34);
    const show = buildShow(review, game, { w: 'Ann', b: 'Bob' }, { seed });
    checkShow(show, game);
    return show.beats;
  };
  const has = (beats, words) => beats.filter((b) => b.text.some((t) => t.includes(words)));
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const quiet = said({ 25: 39 }, undefined, seed);
    assertDeepEqual(has(quiet, 'a whole 39 seconds').map((b) => b.at), [25], 'after the move');
    assertEqual(quiet.filter((b) => b.text.some((t) => /: 39 seconds|with 39 seconds/.test(t))).length, 1, 'and in the verdict');
    const bad = said({ 25: 39 }, (i) => (i < 25 ? 20 : -900), seed);
    assertDeepEqual(has(bad, 'a whole 39 seconds').map((b) => b.at), [24], 'before a blunder');
    const lines = (key) => new RegExp(PHRASES[key].map((p) => p.replace(/\{[Xt]\}/g, '.+').replace(/[?!]/g, '\\$&')).join('|'));
    const all = (beats) => beats.map((b) => b.text.join(' ')).join(' ');
    assert(lines('allThat').test(all(bad)) && !lines('tooFast').test(all(bad)), all(bad));
    assert(lines('tooFast').test(all(said({}, (i) => (i < 25 ? 20 : -900), seed))));
    const short = said({ 2: 60, 4: 60, 20: 42 }, undefined, seed);
    assertEqual(has(short, 'Bob').filter((b) => b.text.some((t) => /\b\d+ seconds( left| to go|!)/.test(t) && !/whole/.test(t))).length, 1, 'time trouble once');
  }
  const { game, review } = reviewed(LONG);
  assert(!/seconds|clock (ticks|is now)/.test(buildShow(review, game, { w: 'Ann', b: 'Bob' }).beats.flatMap((b) => b.text).join(' ')), 'no clocks');
});

test('phrases: every line of a kind is used before one comes back', () => {
  const book = new Phrasebook(seeded(5));
  for (const [key, lines] of Object.entries(PHRASES)) {
    const vars = Object.fromEntries('XYpsnabt'.split('').map((k) => [k, k]));
    const said = lines.map(() => book.pick(key, vars));
    assertEqual(new Set(said).size, new Set(lines).size, key);
    assert(book.pick(key, vars) !== said[said.length - 1], `${key}: not twice in a row`);
  }
});

test('voice: names and the order of the voices', () => {
  const v = (name, lang = 'en-GB') => ({ name, lang });
  assertEqual(voiceName(v('Microsoft Hazel - English (United Kingdom)')), 'Hazel (UK)');
  assertEqual(voiceName(v('Microsoft Sonia Online (Natural) - English (United Kingdom)')), 'Sonia (UK)');
  assertEqual(voiceName(v('Google UK English Female')), 'UK English Female');
  assertEqual(voiceName(v('Samantha', 'en_US')), 'Samantha (US)');
  assert(voiceScore(v('Microsoft Hazel')) > voiceScore(v('Microsoft George')));
});

test('natural voice: spelling, files, and nothing loaded unasked', async () => {
  assertEqual(forAlice('takes a4, then e5: the a-file in the Ruy Lopez'), 'takes A4, then E 5: the a-file in the Rooey Lopez');
  prepareLines([['Hello.']]);
  assertEqual(await sayLine(['Hello.'], {}), false);
  assert(alice.state === 'none' || alice.state === 'offered', alice.state);
  const size = async (f) => Number((await fetch(`../voice/${f}`, { method: 'HEAD' })).headers.get('Content-Length'));
  const sizes = await Promise.all(['model.onnx.0', 'model.onnx.1', 'model.onnx.2', 'model.onnx.3', 'ort-wasm-simd-threaded.jsep.wasm'].map(size));
  const total = sizes.reduce((a, b) => a + b);
  assert(sizes.every((n) => n > 0 && n < 100e6) && Math.abs(total - DOWNLOAD) < 1e6, `${total} bytes`);
  for (const f of ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'bf_alice.bin', 'kokoro.web.js', 'ort-wasm-simd-threaded.jsep.mjs']) assert(await size(f) > 0, f);
});

test('why: what a move does', () => {
  const idea = (fen, san) => moveIdea(fen, san);
  assertEqual(idea('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'Nc7+'), 'attacking the king and the rook on a8 at the same time');
  assertEqual(idea('4k3/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 1', 'Rd1'), 'taking over the open d-file');
  assertEqual(idea('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1', 'O-O'), 'getting the king to safety');
  assertEqual(idea('4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1', 'Rxd5'), 'winning the pawn on d5');
  assertEqual(idea('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'Qh5'), null);
});

test('why: pressure needs more than one attacker to be worth a remark', () => {
  const pressure = (fen) => features(fen).filter((f) => f.kind === 'pressure on the pawn').map((f) => [f.say, f.minor]);
  assertEqual(JSON.stringify(pressure('3r2k1/5ppp/8/8/8/3P4/3R1PPP/6K1 w - - 0 1')),
    '[["Black is leaning on the d3 pawn, and no pawn can help to defend it",true]]');
  assertEqual(JSON.stringify(pressure('3rr1k1/3r1ppp/8/8/8/3P4/3R1PPP/3R2K1 w - - 0 1')),
    '[["Black is piling up the pressure on the d3 pawn, and no pawn can help to defend it",false]]');
  assert(!pressure('3r2k1/5ppp/8/5b2/8/3P4/3RBPPP/6K1 w - - 0 1')[0][1], 'a rook and a bishop');
});

test('why: every kind of mistake gets a reason', () => {
  const why = (pgn, best, reply, extra = {}) => {
    const game = parsePgn(pgn), mv = game.moves[game.moves.length - 1];
    return whyBad({ color: mv.color, san: mv.san, uci: mv.uci, bestSan: best[0], bestPvSan: best, facts: null, ...extra }, reply, mv.fenBefore, mv.fenAfter).text.join(' ');
  };
  assertEqual(why('1. e4 e5 2. Nf3 Nf6 3. Nc3 Bc5 4. Nxe5 d6 5. Nxf7', ['Nf3'], ['Kxf7']), 'Now Black simply takes the knight on f7. Nothing protects it there.');
  assertEqual(why('1. f3 e5 2. g4', ['e4'], ['Qh4#'], { facts: { why: 'it allows mate in 1' } }), 'It lets Black give checkmate in 1, starting with queen h4.');
  assertEqual(why('1. e4 d5 2. exd5 Qxd5 3. a3', ['Nc3', 'Qd8'], ['Qe5+']).includes('undefined'), false);
  assert(/^It passes up a queen's worth/.test(why('1. e4 e5 2. Nf3 Qg5 3. a3', ['Nxg5'], ['Qd8'])));
  const quiet = why('1. e4 e5 2. a3', ['Nf3', 'Nc6'], ['Nf6']);
  assert(quiet.length > 20 && /^[A-Z].*\.$/.test(quiet), quiet);
});

test('why: the moves that punish a mistake can be shown on the board', () => {
  const why = (pgn, best, reply, facts = null) => {
    const game = parsePgn(pgn), mv = game.moves[game.moves.length - 1];
    return whyBad({ color: mv.color, san: mv.san, uci: mv.uci, bestSan: best[0], bestPvSan: best, facts }, reply, mv.fenBefore, mv.fenAfter).line;
  };
  const mate = why('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6', ['g6'], ['Qxf7#'], { why: 'it allows mate in 1' });
  assertEqual(mate.say.join(' '), 'It lets White give checkmate in 1. ◆Queen takes f7, checkmate.');
  const fork = why('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. O-O', ['Bxf7+'], ['Qxe5', 'c3', 'Ne6', 'd4']);
  assertEqual(fork.say[0], 'Now Black ◆simply takes the knight on e5.');
  for (const l of [mate, fork]) assertEqual(l.say.join('').split(MOVE).length - 1, l.sans.length);
});

test('show: a faraway mate is not counted out', () => {
  const mv = parsePgn('1. e4 e5 2. a3').moves[2], m = { color: 'w', san: 'a3', uci: 'a2a3', bestSan: 'Nf3', bestPvSan: ['Nf3'] };
  const why = (text) => whyBad({ ...m, facts: { why: text } }, ['Nf6'], mv.fenBefore, mv.fenAfter).text.join(' ');
  assertEqual(why('it allows mate in 35'), 'It lets Black force checkmate in the long run, starting with knight f6.');
  assertEqual(why('it misses mate in 35'), 'There was a long, forced checkmate here, starting with knight f3.');
  assertEqual(why('it misses mate in 20'), 'There was a checkmate in 20 here, starting with knight f3.');
  const { game, review } = reviewed(LONG);
  for (const [n, counted] of [[35, false], [20, true]]) {
    // Every score from move 12 on is a mate for White.
    const moves = review.moves.map((x, i) => (i < 23 ? x : { ...x, scoreAfter: { mate: n } }));
    const show = buildShow({ ...review, moves }, game, { w: 'Ann', b: 'Bob' });
    checkShow(show, game);
    const said = show.beats.map((b) => b.text.join(' ')).join(' ');
    assert(said.includes(`mate in ${n}`) === counted && (counted || /checkmate/.test(said)), said);
  }
});

test('why: giving up', () => {
  assertEqual(resignReason('4k3/8/8/8/8/8/8/3QK3 b - - 0 1', 'b'), 'Black is down a queen and has nothing left to attack with');
  assertEqual(resignReason('4k3/8/8/8/8/8/8/3QK3 b - - 0 1', 'b', 6), 'it\'s mate in three and nothing stops it');
  assertEqual(resignReason('4k3/8/8/8/8/8/8/3QK3 b - - 0 1', 'b', 70), 'Black is down a queen and has nothing left to attack with');
});
