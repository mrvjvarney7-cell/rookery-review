// games.js - recent games from the public Chess.com and Lichess APIs (browser fetch, CORS).
//
//   const games = await fetchRecentGames('chesscom' | 'lichess', 'username');
//   // → [{pgn, white, black, whiteElo, blackElo, result, date, timeControl, url}] newest first
//
// The parse* functions are pure (no network) so they can be unit-tested with canned JSON.

const MAX_GAMES = 30;

function pgnHeader(pgn, tag) {
  const m = new RegExp(`\\[${tag}\\s+"([^"]*)"\\]`).exec(pgn || '');
  return m ? m[1] : null;
}

function isoDate(ms) {
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toISOString().slice(0, 10);
}

/** Chess.com time_control "600", "180+2", "1/86400" → "10+0" style text. */
export function formatChessComTimeControl(tc) {
  if (!tc) return '';
  if (String(tc).includes('/')) {
    const secs = parseInt(String(tc).split('/')[1], 10);
    return Number.isFinite(secs) ? `${Math.round(secs / 86400)} day${secs >= 172800 ? 's' : ''}/move` : String(tc);
  }
  const [base, inc] = String(tc).split('+');
  const b = parseInt(base, 10);
  if (!Number.isFinite(b)) return String(tc);
  const mins = b % 60 === 0 ? String(b / 60) : (b / 60).toFixed(1).replace(/\.0$/, '');
  return `${b < 60 ? `${b}s` : mins}+${parseInt(inc || '0', 10) || 0}`;
}

const CHESSCOM_DRAWS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient',
  '50move', 'timevsinsufficient']);

function chessComResult(g) {
  const fromPgn = pgnHeader(g.pgn, 'Result');
  if (fromPgn && fromPgn !== '*') return fromPgn;
  const w = g.white?.result, b = g.black?.result;
  if (w === 'win') return '1-0';
  if (b === 'win') return '0-1';
  if (CHESSCOM_DRAWS.has(w) || CHESSCOM_DRAWS.has(b)) return '1/2-1/2';
  return '*';
}

/** Parse one Chess.com monthly archive JSON ({games: [...]}) into game summaries
 *  (standard chess only, games without a PGN skipped), newest first. */
export function parseChessComArchive(json) {
  const games = Array.isArray(json?.games) ? json.games : [];
  return games
    .filter((g) => g && g.pgn && (!g.rules || g.rules === 'chess'))
    .map((g) => ({
      pgn: g.pgn,
      white: g.white?.username ?? pgnHeader(g.pgn, 'White') ?? '?',
      black: g.black?.username ?? pgnHeader(g.pgn, 'Black') ?? '?',
      whiteElo: g.white?.rating ?? null,
      blackElo: g.black?.rating ?? null,
      result: chessComResult(g),
      date: g.end_time ? isoDate(g.end_time * 1000) : (pgnHeader(g.pgn, 'Date') || '').replace(/\./g, '-'),
      timeControl: formatChessComTimeControl(g.time_control),
      url: g.url || '',
      _t: g.end_time || 0,
    }))
    .sort((a, b) => b._t - a._t)
    .map(({ _t, ...rest }) => rest);
}

function lichessPlayerName(p) {
  if (!p) return '?';
  if (p.user?.name) return p.user.name;
  if (p.aiLevel) return `Stockfish level ${p.aiLevel}`;
  return 'Anonymous';
}

function lichessResult(g) {
  const fromPgn = pgnHeader(g.pgn, 'Result');
  if (fromPgn && fromPgn !== '*') return fromPgn;
  if (g.winner === 'white') return '1-0';
  if (g.winner === 'black') return '0-1';
  if (['draw', 'stalemate'].includes(g.status)) return '1/2-1/2';
  return '*';
}

function lichessTimeControl(g) {
  if (g.clock && Number.isFinite(g.clock.initial)) {
    const b = g.clock.initial;
    const mins = b % 60 === 0 ? String(b / 60) : (b / 60).toFixed(1).replace(/\.0$/, '');
    return `${b < 60 ? `${b}s` : mins}+${g.clock.increment || 0}`;
  }
  if (g.daysPerTurn) return `${g.daysPerTurn} day${g.daysPerTurn > 1 ? 's' : ''}/move`;
  return g.speed || '';
}

/** Parse Lichess NDJSON text (one game object per line, pgnInJson=true) into summaries
 *  (standard / from-position games with a PGN), newest first. */
export function parseLichessNdjson(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    const s = line.trim();
    if (!s) continue;
    let g;
    try { g = JSON.parse(s); } catch { continue; }
    if (!g || !g.pgn) continue;
    if (g.variant && !['standard', 'fromPosition'].includes(g.variant)) continue;
    out.push({
      pgn: g.pgn,
      white: lichessPlayerName(g.players?.white),
      black: lichessPlayerName(g.players?.black),
      whiteElo: g.players?.white?.rating ?? null,
      blackElo: g.players?.black?.rating ?? null,
      result: lichessResult(g),
      date: isoDate(g.createdAt ?? g.lastMoveAt),
      timeControl: lichessTimeControl(g),
      url: g.id ? `https://lichess.org/${g.id}` : '',
      _t: g.createdAt ?? g.lastMoveAt ?? 0,
    });
  }
  return out.sort((a, b) => b._t - a._t).map(({ _t, ...rest }) => rest);
}

async function getJson(url, what) {
  let res;
  try {
    res = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch {
    throw new Error(`Could not reach ${what}. Check your internet connection.`);
  }
  if (res.status === 404) throw new Error('User not found.');
  if (res.status === 429) throw new Error(`${what} is rate-limiting requests; try again in a minute.`);
  if (!res.ok) throw new Error(`${what} answered with an error (HTTP ${res.status}).`);
  try { return await res.json(); } catch { throw new Error(`${what} sent an unreadable reply.`); }
}

function cleanUser(user) {
  const u = String(user || '').trim();
  if (!u) throw new Error('Enter a username.');
  if (!/^[A-Za-z0-9_-]{1,50}$/.test(u)) throw new Error('That does not look like a valid username.');
  return u;
}

async function fetchChessCom(user) {
  const u = encodeURIComponent(user.toLowerCase());
  const idx = await getJson(`https://api.chess.com/pub/player/${u}/games/archives`, 'Chess.com');
  const archives = Array.isArray(idx?.archives) ? idx.archives : [];
  if (!archives.length) return [];
  let games = parseChessComArchive(await getJson(archives[archives.length - 1], 'Chess.com'));
  if (games.length < MAX_GAMES && archives.length > 1) {
    games = games.concat(parseChessComArchive(await getJson(archives[archives.length - 2], 'Chess.com')));
  }
  return games.slice(0, MAX_GAMES);
}

async function fetchLichess(user) {
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${MAX_GAMES}&pgnInJson=true`;
  let res;
  try {
    res = await fetch(url, { headers: { Accept: 'application/x-ndjson' } });
  } catch {
    throw new Error('Could not reach Lichess. Check your internet connection.');
  }
  if (res.status === 404) throw new Error('User not found.');
  if (res.status === 429) throw new Error('Lichess is rate-limiting requests; try again in a minute.');
  if (!res.ok) throw new Error(`Lichess answered with an error (HTTP ${res.status}).`);
  return parseLichessNdjson(await res.text()).slice(0, MAX_GAMES);
}

export async function fetchRecentGames(site, user) {
  const u = cleanUser(user);
  if (site === 'chesscom') return fetchChessCom(u);
  if (site === 'lichess') return fetchLichess(u);
  throw new Error(`Unknown site: ${site}`);
}
