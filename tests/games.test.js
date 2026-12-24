import { test, assert, assertEqual, assertDeepEqual, assertRejects } from './harness.js';
import { parseChessComArchive, parseLichessNdjson, formatChessComTimeControl, fetchRecentGames, isLink } from '../js/chess/games.js';
import { parsePgn } from '../js/chess/pgn.js';
import { resultFor, sideOf } from '../js/ui/gamesView.js';

const PGN_A = '[Event "Live Chess"]\n[White "alpha"]\n[Black "beta"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0';
const PGN_B = '[Event "Live Chess"]\n[White "beta"]\n[Black "alpha"]\n[Result "1/2-1/2"]\n\n1. d4 d5 1/2-1/2';

const CHESSCOM = {
  games: [
    { url: 'https://www.chess.com/game/live/1', pgn: PGN_A, time_control: '600', end_time: 1700000000,
      rules: 'chess', white: { username: 'alpha', rating: 1500, result: 'win' },
      black: { username: 'beta', rating: 1480, result: 'checkmated' } },
    { url: 'https://www.chess.com/game/live/2', pgn: PGN_B, time_control: '180+2', end_time: 1700100000,
      rules: 'chess', white: { username: 'beta', rating: 1490, result: 'agreed' },
      black: { username: 'alpha', rating: 1510, result: 'agreed' } },
    { url: 'https://www.chess.com/game/live/3', pgn: PGN_B, time_control: '600', end_time: 1700200000,
      rules: 'chess960', white: { username: 'x', rating: 1 }, black: { username: 'y', rating: 1 } },
    { url: 'https://www.chess.com/game/daily/4', time_control: '1/86400', end_time: 1700300000, rules: 'chess',
      white: { username: 'nopgn' }, black: { username: 'nopgn2' } },
  ],
};

test('Chess.com archive parsing: newest first, standard only, fields', () => {
  const games = parseChessComArchive(CHESSCOM);
  assertEqual(games.length, 2);
  assertDeepEqual(games.map((g) => g.url), ['https://www.chess.com/game/live/2', 'https://www.chess.com/game/live/1']);
  const g = games[1];
  assertDeepEqual({ ...g, pgn: undefined }, {
    pgn: undefined, white: 'alpha', black: 'beta', whiteElo: 1500, blackElo: 1480, result: '1-0',
    date: '2023-11-14', timeControl: '10+0', url: 'https://www.chess.com/game/live/1',
  });
  assertEqual(games[0].result, '1/2-1/2');
  assertEqual(games[0].timeControl, '3+2');
  assertEqual(parsePgn(g.pgn).moves.length, 7);
  assertDeepEqual(parseChessComArchive({}), []);
});

test('Chess.com time control formatting', () => {
  assertEqual(formatChessComTimeControl('60'), '1+0');
  assertEqual(formatChessComTimeControl('30'), '30s+0');
  assertEqual(formatChessComTimeControl('900+10'), '15+10');
  assertEqual(formatChessComTimeControl('1/259200'), '3 days/move');
});

test('Lichess NDJSON parsing', () => {
  const lines = [
    { id: 'abcd1234', variant: 'standard', speed: 'blitz', status: 'mate', winner: 'white', createdAt: 1700000000000,
      players: { white: { user: { name: 'Alpha' }, rating: 1800 }, black: { user: { name: 'Beta' }, rating: 1750 } },
      clock: { initial: 180, increment: 2 }, pgn: PGN_A },
    { id: 'efgh5678', variant: 'standard', speed: 'rapid', status: 'draw', createdAt: 1700500000000,
      players: { white: { user: { name: 'Beta' }, rating: 1760 }, black: { aiLevel: 3 } },
      clock: { initial: 600, increment: 0 }, pgn: PGN_B.replace('[Result "1/2-1/2"]\n', '') },
    { id: 'zzzz', variant: 'atomic', pgn: PGN_B, createdAt: 1700600000000, players: {} },
  ];
  const text = lines.map((l) => JSON.stringify(l)).join('\n') + '\n\nnot json\n';
  const games = parseLichessNdjson(text);
  assertEqual(games.length, 2);
  assertEqual(games[0].url, 'https://lichess.org/efgh5678');
  assertEqual(games[0].black, 'Stockfish level 3');
  assertEqual(games[0].blackElo, null);
  assertEqual(games[0].result, '1/2-1/2');
  assertEqual(games[0].timeControl, '10+0');
  assertDeepEqual({ ...games[1], pgn: undefined }, {
    pgn: undefined, white: 'Alpha', black: 'Beta', whiteElo: 1800, blackElo: 1750, result: '1-0',
    date: '2023-11-14', timeControl: '3+2', url: 'https://lichess.org/abcd1234',
  });
  assertDeepEqual(parseLichessNdjson(''), []);
});

/** Run fn with window.fetch answering from `routes` ({url-prefix: Response | Error}); records requested URLs. */
async function withFetch(routes, fn) {
  const real = window.fetch, seen = [];
  window.fetch = async (url) => {
    seen.push(String(url));
    const key = Object.keys(routes).find((k) => String(url).startsWith(k));
    const r = routes[key];
    if (!r) throw new TypeError('network down');
    if (r instanceof Error) throw r;
    return r.clone();
  };
  try { return await fn(seen); } finally { window.fetch = real; }
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status });
const ARCHIVES = 'https://api.chess.com/pub/player/alpha/games/archives';

test('fetchRecentGames: Chess.com archives, newest month first, foreign links ignored', async () => {
  await withFetch({
    [ARCHIVES]: json({ archives: ['https://evil.example/x', 'https://api.chess.com/pub/player/alpha/games/2023/11'] }),
    'https://api.chess.com/pub/player/alpha/games/2023/11': json(CHESSCOM),
  }, async (seen) => {
    const games = await fetchRecentGames('chesscom', 'Alpha');
    assertEqual(games.length, 2);
    assert(!seen.some((u) => u.startsWith('https://evil.example')), 'foreign archive link not fetched');
  });
});

test('fetchRecentGames: 404, 429 and offline give readable errors', async () => {
  await withFetch({ [ARCHIVES]: json({}, 404) }, () => assertRejects(fetchRecentGames('chesscom', 'alpha'), /User not found/));
  await withFetch({ 'https://lichess.org/': new Response('', { status: 429 }) },
    () => assertRejects(fetchRecentGames('lichess', 'alpha'), /rate-limiting/));
  await withFetch({}, () => assertRejects(fetchRecentGames('lichess', 'alpha'), /Could not reach Lichess/));
});

test('games list: result and side for the loaded user', () => {
  const g = { white: 'Alpha', black: 'beta', result: '0-1' };
  assertEqual(resultFor(g, 'alpha'), 'loss');
  assertEqual(resultFor(g, 'BETA'), 'win');
  assertEqual(resultFor({ ...g, result: '1/2-1/2' }, 'x'), 'draw');
  assertEqual(resultFor(g, 'someone'), '');
  assertEqual(sideOf(g, 'beta'), 'black');
  assertEqual(sideOf(g, 'alpha'), 'white');
  assertEqual(sideOf(g, 'someone'), null);
});

test('games: a link to a game is told from the game itself', () => {
  for (const t of ['https://lichess.org/abcd1234', 'www.chess.com/game/live/123456', ' https://www.chess.com/live/game/9?tab=review ']) assert(isLink(t), t);
  for (const t of ['1. e4 e5', '[Site "https://lichess.org/abcd1234"]\n\n1. e4 e5 *', '8/8/8/8/8/8/8/K1k5 w - - 0 1', '']) assert(!isLink(t), t);
});
