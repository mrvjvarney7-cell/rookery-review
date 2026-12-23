// openings.js - the opening book: is a move sequence still theory, and what is it called?
//
//   bookName(sans)  name of exactly this sequence (or of the position it reaches), else null
//   isBook(sans)    true while the sequence (or the position it reaches) is in theory
//   bookBranches(sans)  where the book goes from here (for RookieTV's deep dive)
//   bookCheck()     {size, invalid} - number of distinct lines and lines that fail to replay
//   bookReady       promise that settles once data/openings.txt has loaded (or failed to)
//
// The file starts downloading when this module is imported, without holding up the page.
// Await bookReady before asking about openings: until then the book is empty.
//
// The book is data/openings.txt: "SAN moves from the standard start | Opening name" per line.
// Every prefix of every line counts as theory. Positions are also indexed by
// Board.positionKey() so transposed move orders are recognised (1.d4 Nf6 2.c4 e6 3.Nf3 d5
// 4.Nc3 is the Queen's Gambit Declined).

import { Board, STARTPOS } from '../chess/chess.js';

/** Fetch the book text. Without it (offline, a missing file) there is no book: reviews
 *  still work, they just mark no book moves. */
async function loadBookText() {
  try {
    const res = await fetch(new URL('../../data/openings.txt', import.meta.url));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (e) {
    console.error('Opening book unavailable:', e);
    return '';
  }
}

function parseBook(text) {
  return text.split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && l.includes('|'))
    .map((l) => {
      const i = l.indexOf('|');
      return { moves: l.slice(0, i).trim().split(/\s+/), name: l.slice(i + 1).trim() };
    });
}

let BOOK_LINES = [];
let _index = null;

export const bookReady = loadBookText().then((text) => {
  BOOK_LINES = parseBook(text);
  _index = null;
});

/** Normalise a FEN or position key to "placement side castling ep". */
function key4(k) { return String(k).trim().split(/\s+/).slice(0, 4).join(' '); }

/** Replays every book line once (lazily) and builds the indexes. */
function index() {
  if (_index) return _index;
  const seqNames = new Map();    // "e4 e5 Nf3" -> name (exact sequence)
  const seqPrefixes = new Set(); // every prefix of every line (space-joined SAN)
  const keyNames = new Map();    // position key -> name (first line reaching it wins)
  const keyBook = new Set();     // position keys of every prefix position
  const bad = [];
  for (const line of BOOK_LINES) {
    const b = new Board(STARTPOS);
    const done = [];
    let ok = true;
    for (const san of line.moves) {
      if (!b.move(san)) { ok = false; break; }
      done.push(san);
      seqPrefixes.add(done.join(' '));
      keyBook.add(key4(b.positionKey()));
    }
    if (!ok) { bad.push(line); continue; }
    seqNames.set(done.join(' '), line.name);
    const k = key4(b.positionKey());
    if (!keyNames.has(k)) keyNames.set(k, line.name);
  }
  _index = { seqNames, seqPrefixes, keyNames, keyBook, bad };
  return _index;
}

/** Size of the book and the lines that fail to replay (should be none; checked by tests). */
export function bookCheck() {
  const ix = index();
  return { size: ix.seqNames.size, invalid: ix.bad };
}

function keyAfter(sans) {
  const b = new Board(STARTPOS);
  for (const s of sans) if (!b.move(s)) return null;
  return key4(b.positionKey());
}

/** Name of exactly this SAN sequence (or of the position it reaches), else null. */
export function bookName(sans) {
  const ix = index();
  const seq = sans.join(' ');
  if (ix.seqNames.has(seq)) return ix.seqNames.get(seq);
  const key = keyAfter(sans);
  return (key && ix.keyNames.get(key)) ?? null;
}

/** True while the sequence is a prefix of a book line, or reaches a book position. */
export function isBook(sans) {
  if (!sans.length) return true;
  const ix = index();
  if (ix.seqPrefixes.has(sans.join(' '))) return true;
  const key = keyAfter(sans);
  return !!key && ix.keyBook.has(key);
}

/** The book's continuations after `sans`, one per next move, best covered first: {sans: the
 *  moves up to the nearest name, name, size: book lines that go this way}. */
export function bookBranches(sans) {
  const n = sans.length, byMove = new Map(), here = bookName(sans);
  for (const { moves, name } of BOOK_LINES) {
    if (moves.length <= n || sans.some((s, i) => moves[i] !== s)) continue;
    const next = byMove.get(moves[n]) ?? { sans: null, name: null, size: 0 };
    next.size++;
    if (name !== here && (!next.sans || moves.length - n < next.sans.length)) { next.sans = moves.slice(n); next.name = name; }
    byMove.set(moves[n], next);
  }
  return [...byMove.values()].filter((b) => b.name).sort((a, b) => b.size - a.size);
}
