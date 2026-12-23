// clocks.js - the players' clocks, from the [%clk 0:02:09.5] comments that Chess.com and
// Lichess put after every move. No DOM.
//
//   clocksOf(game) -> null when the game has no clocks, else
//     {base, inc,          the time control in seconds (null when not known)
//      after: [{w, b}],    each side's clock after `ply` moves (index 0 = the start; null = not known)
//      spent: [seconds | null],   what each move took (index 0 = the first move)
//      low}                a clock at or under this many seconds is time trouble
//   clockText(129.5) -> '2:09'     spentText(3.94) -> '3.9s'     timeWords(72) -> 'a minute and 12 seconds'

const CLK_RE = /\[%clk\s+(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)\s*\]/;

/** The seconds in a move's comment, or null. */
export function readClock(comment) {
  const m = CLK_RE.exec(comment);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

/** "180+2" -> {base: 180, inc: 2}; null for several stages, days per move or no clock. */
export function readTimeControl(text) {
  const m = /^(\d+)(?:\+(\d+))?$/.exec(String(text ?? '').trim());
  return m && Number(m[1]) > 0 ? { base: Number(m[1]), inc: Number(m[2] ?? 0) } : null;
}

const perMove = (tc) => /^1\/\d+$/.test(String(tc ?? '').trim());     // days for each move
const known = new WeakMap();

export function clocksOf(game) {
  if (!game?.moves.some((m) => m.clock != null) || perMove(game.headers.TimeControl)) return null;
  if (!known.has(game)) known.set(game, readClocks(game));
  return known.get(game);
}

function readClocks({ moves, headers }) {
  const firsts = ['w', 'b'].map((c) => moves.find((m) => m.color === c && m.clock != null)?.clock ?? 0);
  let tc = readTimeControl(headers.TimeControl);
  // Some files write it in minutes ("90+30"): a clock can't start with more than it was given.
  if (tc && Math.max(...firsts) > tc.base + tc.inc + 1) tc = null;
  const start = { w: tc?.base ?? null, b: tc?.base ?? null }, inc = { w: tc?.inc ?? 0, b: tc?.inc ?? 0 };
  if (tc) {
    ['w', 'b'].forEach((c, i) => {
      // Lichess berserk: half the time and no increment, for that side only.
      if (firsts[i] === tc.base / 2) { start[c] = firsts[i]; inc[c] = 0; }
    });
  }
  // Without a time control the increment isn't known, so a clock that goes up says nothing can be told.
  const last = { w: null, b: null };
  const grows = !tc && moves.some((m) => {
    const up = m.clock != null && last[m.color] != null && m.clock > last[m.color];
    last[m.color] = m.clock ?? last[m.color];
    return up;
  });
  const now = { ...start }, moved = { w: false, b: false };
  const after = [{ ...now }], spent = [];
  for (const m of moves) {
    const c = m.color, was = now[c];
    if (m.clock == null) { now[c] = null; spent.push(null); }
    else {
      const took = was == null || grows ? null : was - m.clock + inc[c];
      // The first move is often free, and its clock then shows the full time without an increment.
      const free = !moved[c] && m.clock >= start[c] && start[c] != null;
      spent.push(free ? 0 : took == null || took < -0.5 ? null : Math.max(0, Math.round(took * 10) / 10));
      now[c] = m.clock;
    }
    moved[c] = true;
    after.push({ ...now });
  }
  const base = tc?.base ?? (Math.max(...firsts) || null);
  return { base: tc?.base ?? null, inc: tc?.inc ?? null, after, spent, low: Math.min(base / 10, 60) };
}

const two = (n) => String(n).padStart(2, '0');

/** A clock's face: "1:02:09", "2:09", and with tenths when it gets close: "0:09.4". */
export function clockText(secs) {
  if (secs < 20 && secs % 1) return `0:${(Math.floor(secs * 10) / 10).toFixed(1).padStart(4, '0')}`;
  const s = Math.floor(secs), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** What a move took, short: "3.9s", "39s", "1:12". */
export function spentText(secs) {
  if (secs < 9.95) return `${secs % 1 ? secs.toFixed(1) : secs}s`;
  return Math.round(secs) < 60 ? `${Math.round(secs)}s` : clockText(Math.round(secs));
}

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A length of time as it is said: "39 seconds", "a minute and 12 seconds", "7 minutes". */
export function timeWords(secs) {
  const s = Math.round(secs);
  if (s < 1) return 'less than a second';
  if (s < 60) return count(s, 'second');
  const m = Math.floor(s / 60), rest = s % 60;
  if (m < 5) return (m === 1 ? 'a minute' : count(m, 'minute')) + (rest ? ` and ${count(rest, 'second')}` : '');
  const mins = Math.round(s / 60), h = Math.floor(mins / 60);
  if (!h) return count(mins, 'minute');
  return (h === 1 ? 'an hour' : count(h, 'hour')) + (mins % 60 ? ` and ${count(mins % 60, 'minute')}` : '');
}

/** "a whole 39 seconds", "a whole minute and 12 seconds". */
export const wholeTime = (secs) => `a whole ${timeWords(secs).replace(/^an? /, '')}`;

const FEW = 4;                    // long thinks in a game at most

/** Plies whose moves took strikingly long for this game, longest first. */
export function longThinks(clocks) {
  if (!clocks) return [];
  const took = clocks.spent.filter((s) => s != null).sort((a, b) => a - b);
  if (took.length < 6) return [];
  const usual = took[Math.floor(took.length / 2)];
  const least = Math.max(5, 0.08 * (clocks.base ?? Math.max(...clocks.after.flatMap(({ w, b }) => [w ?? 0, b ?? 0]))), 3 * usual);
  return clocks.spent.map((s, i) => ({ s, ply: i + 1 })).filter(({ s }) => s != null && s >= least)
    .sort((a, b) => b.s - a.s).slice(0, FEW).map(({ ply }) => ply);
}
