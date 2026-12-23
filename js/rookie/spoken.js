// spoken.js - moves and players' names the way Rookie says them.
//
//   spoken('Nxe5+') -> 'knight takes e5, check'
//   sayNames({w, b}, headers) -> {w: 'Morphy', b: 'Black'}
//   isRookery(name)  the engine Rookie herself runs on, under any of its names
//   isTopEngine(name, elo)  one of the engines that are far stronger than Rookie's own

import { PIECE_NAME } from '../chess/chess.js';
import { SIDE } from '../chess/words.js';

/** In a line of the show: the next move is made on the board as these words are said. */
export const MOVE = '◆';

/** A move as it is said aloud: "knight takes f7, check". */
export function spoken(san) {
  const check = san.endsWith('#') ? ', checkmate' : san.endsWith('+') ? ', check' : '';
  if (/^[O0]-[O0]-[O0]/.test(san)) return `castles queenside${check}`;
  if (/^[O0]-[O0]/.test(san)) return `castles kingside${check}`;
  const m = /^([KQRBN]?)[a-h]?[1-8]?(x?)([a-h][1-8])(?:=([QRBN]))?/.exec(san);
  if (!m) return san;
  const [, piece, takes, to, promo] = m;
  const what = piece ? `${PIECE_NAME[piece]} ` : takes ? 'pawn ' : '';
  return `${what}${takes ? 'takes ' : ''}${to}${promo ? `, promoting to a ${PIECE_NAME[promo]}` : ''}${check}`;
}

const ENGINES = /^(stockfish|lc0|leela|komodo|dragon|torch|berserk|caissa|obsidian|ethereal|koivisto|rubichess|alphazero|rybka|fritz|houdini|critter|hiarcs|shredder|rookery\d*|maia\d*|crafty|sunfish|plentychess|viridithas|clover|igel|seer|minic|arasan|slowchess|fire|nemorino|wasp|gull|toga|fruit|glaurung)\b/i;

export const isRookery = (name) => /^rookery(?![a-z])|^rookery-?_?bot/i.test(String(name || '').trim());

const TOP_ENGINES = /^(stockfish|lc0|leela|komodo|torch|berserk|caissa|obsidian|ethereal|koivisto|rubichess|alphazero|plentychess|viridithas|clover|houdini)(?![a-z])/i;

/** Whether this player is a top engine at full strength: not a "level 3", nor one held down
 *  to a human rating. `elo` is the rating in the game's headers, if there is one. */
export function isTopEngine(name, elo) {
  const n = String(name || '').trim(), limit = /\b([12]\d{3})\b/.exec(n);
  return TOP_ENGINES.test(n) && !/level|skill|lvl/i.test(n) && !limit && !(Number(elo) > 0 && Number(elo) < 2800);
}

/** What to call one player: a person's last name, the first word of an engine's name, and the
 *  colour for a username, which is seldom made to be read out. */
function sayName(name, color, headers) {
  const n = String(name || '').trim(), H = color === 'w' ? 'White' : 'Black';
  if (!n || n === '?' || /[/&]/.test(n)) return SIDE[color];
  if (/^lichess ai/i.test(n)) return 'Stockfish';
  const words = n.split(/\s+/);
  const bot = (isRookery(n) && /bot$/i.test(words[0])) || /^bot$/i.test(headers[`${H}Title`] || '') || /^program$/i.test(headers[`${H}Type`] || '');
  if (bot || ENGINES.test(n) || (words.length > 1 && /^(v?\d+(\.\d+)*|\d+\S*)$/i.test(words[words.length - 1]))) {
    // "Stockfish 17.1" -> "Stockfish", "RookeryBot" -> "Rookery", "maia1" -> "Maia"
    const first = /^[A-Z]*[a-z]+\d*(?=[A-Z\W_]|$)|^[A-Za-z]+\d*/.exec(words[0])?.[0] ?? words[0];
    const said = bot ? first.replace(/bot$/i, '').replace(/\d+$/, '') || first : first;
    return said.charAt(0).toUpperCase() + said.slice(1);
  }
  const isWord = (w) => /^\p{L}[\p{L}'’-]+$/u.test(w);
  if (n.includes(',')) return isWord(n.split(',')[0].trim().split(/\s+/).pop()) ? n.split(',')[0].trim() : SIDE[color];
  if (words.length > 1) return isWord(words[words.length - 1]) ? words[words.length - 1] : isWord(words[0]) ? words[0] : SIDE[color];
  // One word: a name in a game from a book or a tournament, a username on a playing site.
  const online = /chess\.com|lichess/i.test(`${headers.Site || ''} ${headers.Link || ''}`);
  return !online && /^\p{Lu}[\p{Ll}'’-]+$/u.test(n) ? n : SIDE[color];
}

/** What Rookie calls the players. Both get their colours when the names would be the same. */
export function sayNames(names, headers = {}) {
  const out = { w: sayName(names.w, 'w', headers), b: sayName(names.b, 'b', headers) };
  const clash = out.w.toLowerCase() === out.b.toLowerCase() || out.w === 'Black' || out.b === 'White';
  return clash ? { ...SIDE } : out;
}
