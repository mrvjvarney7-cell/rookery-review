// pgn.js - reading games: PGN and bare FEN input, header tags, UCI lines as SAN.
// Built on the public Board API from chess.js.
//
//   parsePgn(text) -> {headers, startFen, result, moves: [{ply, san, uci, color, from, to, fenBefore, fenAfter, clock?}]}
//     clock  seconds left after the move, when the PGN has [%clk ...] comments (clocks.js)
//   pgnHeaders(text) -> {White: 'Morphy', ...}   (tags of the first game only)
//   sanLine(fen, ['e2e4', ...]) -> ['e4', ...]  (stops at the first illegal move)

import { Board, STARTPOS } from './chess.js';
import { readClock } from './clocks.js';

const RESULTS = ['1-0', '0-1', '1/2-1/2', '*'];
const TAG_RE = /\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]/y;
const FEN_RE = /^[pnbrqkPNBRQK1-8/]+\s+[wb]\s+(?:-|[KQkq]+)\s+(?:-|[a-h][36])(?:\s+\d+\s+\d+)?$/;

/** True when the text is a FEN (with or without the move counters). */
export function isFen(text) { return FEN_RE.test(String(text).trim().split(/\s+/).join(' ')); }

/** SAN of a line of UCI moves from `fen`; stops at the first illegal move. Throws on a bad FEN. */
export function sanLine(fen, ucis) {
  const b = new Board(fen), out = [];
  for (const u of ucis || []) {
    const mv = b.move(u);
    if (!mv) break;
    out.push(mv.san);
  }
  return out;
}

/** Yields ['tag', name, value], ['word', text] and ['comment', text] (in braces) for the main
 *  line, skipping other comments, variations, NAGs and escape lines. */
function* tokenize(text) {
  const n = text.length;
  let i = 0, depth = 0, lineStart = true;
  while (i < n) {
    const c = text[i];
    if (c === '\n') { lineStart = true; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v' || c === '\u00a0') { i++; continue; }
    if (c === '%' && lineStart) { const j = text.indexOf('\n', i); i = j < 0 ? n : j; continue; }
    lineStart = false;
    if (c === '{') { const j = text.indexOf('}', i + 1); if (depth === 0) yield ['comment', text.slice(i + 1, j < 0 ? n : j)]; i = j < 0 ? n : j + 1; continue; }
    if (c === ';') { const j = text.indexOf('\n', i); i = j < 0 ? n : j; continue; }
    if (c === '(') { depth++; i++; continue; }
    if (c === ')') { depth = Math.max(0, depth - 1); i++; continue; }
    if (c === '[') {
      TAG_RE.lastIndex = i;
      const m = TAG_RE.exec(text);
      if (m) {
        if (depth === 0) yield ['tag', m[1], m[2].replace(/\\(.)/g, '$1')];
        i = TAG_RE.lastIndex;
        continue;
      }
      const j = text.indexOf(']', i); i = j < 0 ? n : j + 1;
      continue;
    }
    if (c === '$') { let j = i + 1; while (j < n && text[j] >= '0' && text[j] <= '9') j++; i = j; continue; }
    let j = i;
    while (j < n && !' \t\r\n\f\v\u00a0{}();[$'.includes(text[j])) j++;
    const word = text.slice(i, j);
    i = j;
    if (depth === 0 && word) yield ['word', word];
  }
}

/** Header tags of the first game in `text`. */
export function pgnHeaders(text) {
  const headers = {};
  for (const tok of tokenize(String(text ?? ''))) {
    if (tok[0] === 'comment') continue;
    if (tok[0] !== 'tag') break;
    headers[tok[1]] = tok[2];
  }
  return headers;
}

function cleanMove(word) {
  let s = word.trim().replace(/e\.p\.$/, '');
  s = s.replace(/[!?+#\u203c\u2047\u2048\u2049]+$/, '').replace(/[\u2013\u2014]/g, '-');
  const up = s.toUpperCase();
  if (up === 'O-O' || up === '0-0') return 'O-O';
  if (up === 'O-O-O' || up === '0-0-0') return 'O-O-O';
  return s;
}

/** Headers, move words and result token of the first game. */
function readGameText(text) {
  const headers = {}, words = [], clocks = [];     // clocks[i]: seconds left after words[i]
  let resultToken = null;
  for (const tok of tokenize(text)) {
    if (tok[0] === 'tag') {
      if (words.length || resultToken) break;     // the next game's headers
      headers[tok[1]] = tok[2];
      continue;
    }
    if (tok[0] === 'comment') {
      const clock = words.length ? readClock(tok[1]) : null;
      if (clock != null) clocks[words.length - 1] ??= clock;
      continue;
    }
    let w = tok[1];
    if (RESULTS.includes(w)) { resultToken = w; if (words.length) break; continue; }
    let m;
    while ((m = /^\d+\s*\.+/.exec(w))) w = w.slice(m[0].length);   // "12." "12..." "12.e4"
    if (!w || /^\.+$/.test(w) || /^\d+$/.test(w) || /^[!?\u203c\u2047\u2048\u2049]+$/.test(w)) continue;
    if (RESULTS.includes(w)) { resultToken = w; if (words.length) break; continue; }
    words.push(w);
  }
  return { headers, words, clocks, resultToken };
}

/** Parse the first game of a PGN (main line only), or a bare FEN. Returns
 *  {headers, startFen, result, moves: [{ply, san, uci, color, from, to, fenBefore, fenAfter}]}
 *  or throws Error("Illegal move 'Nf6' at ply 12"). */
export function parsePgn(text) {
  text = String(text ?? '').replace(/^\ufeff/, '').trim();
  if (!text) throw new Error('The PGN is empty.');
  if (!text.includes('[') && isFen(text)) {
    let b;
    try { b = new Board(text.split(/\s+/).join(' ')); } catch (e) { throw new Error(`Invalid FEN: ${e.message}`); }
    return { headers: { SetUp: '1', FEN: b.fen() }, startFen: b.fen(), result: '*', moves: [] };
  }
  const { headers, words, clocks, resultToken } = readGameText(text);
  let board;
  try { board = new Board(headers.FEN && headers.FEN.trim() ? headers.FEN.trim() : STARTPOS); }
  catch (e) { throw new Error(`Invalid FEN header: ${e.message}`); }
  const startFen = board.fen();
  const moves = words.map((w, k) => {
    const ply = k + 1;
    const s = cleanMove(w);
    if (s === '--' || s === 'Z0' || s === '0000') throw new Error(`Null move '${w}' at ply ${ply} is not supported`);
    const fenBefore = board.fen(), color = board.turn;
    const mv = board.move(s);
    if (!mv) {
      if (!board.legalMoves({ san: false }).length) throw new Error(`Illegal move '${w}' at ply ${ply}: the game is already over`);
      throw new Error(`Illegal move '${w}' at ply ${ply}`);
    }
    return { ply, san: mv.san, uci: mv.uci, color, from: mv.from, to: mv.to, fenBefore, fenAfter: board.fen(), ...(clocks[k] != null && { clock: clocks[k] }) };
  });
  let result = headers.Result;
  if (!RESULTS.includes(result) || (result === '*' && resultToken)) result = resultToken || '*';
  return { headers, startFen, result, moves };
}
