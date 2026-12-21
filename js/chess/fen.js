// fen.js - how a position is stored, and reading/writing it as FEN.
//
//   * squares: a1 = 0, b1 = 1, ..., h8 = 63; the public API uses names like 'e4'
//   * cells hold +type for White, -type for Black (P1 N2 B3 R4 Q5 K6), 0 = empty
//   * readFen(fen) validates and returns {sq, turn, castling, ep, halfmove, fullmove, kings};
//     writeFen(position) is its inverse. The rules themselves live in chess.js.

export const STARTPOS = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const WHITE = 0, BLACK = 1;
export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export const CASTLE_WK = 1, CASTLE_WQ = 2, CASTLE_BK = 4, CASTLE_BQ = 8;
export const FILES = 'abcdefgh', RANKS = '12345678';
/** Upper-case letter of each piece type (index = type). */
export const TYPE_LETTER = ['', 'P', 'N', 'B', 'R', 'Q', 'K'];

const PIECE_FROM_CHAR = { P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6, p: -1, n: -2, b: -3, r: -4, q: -5, k: -6 };
const CHAR_FROM_PIECE = {};
for (const [k, v] of Object.entries(PIECE_FROM_CHAR)) CHAR_FROM_PIECE[v] = k;

export function squareName(s) { return FILES[s & 7] + RANKS[s >> 3]; }

/** Square index of a name like 'e4', or -1. */
export function parseSquare(s) {
  if (typeof s !== 'string' || s.length !== 2) return -1;
  const f = FILES.indexOf(s[0]), r = RANKS.indexOf(s[1]);
  return f < 0 || r < 0 ? -1 : f + 8 * r;
}

function readPlacement(placement, fen) {
  const sq = new Int8Array(64);
  const rows = placement.split('/');
  if (rows.length !== 8) throw new Error(`FEN placement must have 8 ranks: "${fen}"`);
  rows.forEach((row, i) => {
    const r = 7 - i;
    let f = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') f += +ch;
      else if (ch in PIECE_FROM_CHAR) {
        if (f > 7) throw new Error(`FEN rank too long: "${fen}"`);
        sq[r * 8 + f] = PIECE_FROM_CHAR[ch];
        f++;
      } else throw new Error(`Bad FEN character '${ch}' in "${fen}"`);
    }
    if (f !== 8) throw new Error(`FEN rank has wrong length: "${fen}"`);
  });
  return sq;
}

function findKings(sq, fen) {
  const kings = [-1, -1];
  for (let s = 0; s < 64; s++) {
    const side = sq[s] === KING ? WHITE : sq[s] === -KING ? BLACK : -1;
    if (side >= 0) {
      if (kings[side] >= 0) throw new Error(`Two ${side === WHITE ? 'white' : 'black'} kings: "${fen}"`);
      kings[side] = s;
    } else if (Math.abs(sq[s]) === PAWN && ((s >> 3) === 0 || (s >> 3) === 7)) {
      throw new Error(`Pawn on first/last rank: "${fen}"`);
    }
  }
  if (kings[WHITE] < 0 || kings[BLACK] < 0) throw new Error(`Missing king: "${fen}"`);
  return kings;
}

/** Castling rights from the FEN field, dropping any whose king or rook is not at home. */
function readCastling(castle, sq, fen) {
  let rights = 0;
  if (castle !== '-') {
    for (const ch of castle) {
      const bit = { K: CASTLE_WK, Q: CASTLE_WQ, k: CASTLE_BK, q: CASTLE_BQ }[ch];
      if (!bit) throw new Error(`Bad castling field in FEN: "${fen}"`);
      rights |= bit;
    }
  }
  if (sq[4] !== KING) rights &= ~(CASTLE_WK | CASTLE_WQ);
  if (sq[7] !== ROOK) rights &= ~CASTLE_WK;
  if (sq[0] !== ROOK) rights &= ~CASTLE_WQ;
  if (sq[60] !== -KING) rights &= ~(CASTLE_BK | CASTLE_BQ);
  if (sq[63] !== -ROOK) rights &= ~CASTLE_BK;
  if (sq[56] !== -ROOK) rights &= ~CASTLE_BQ;
  return rights;
}

/** The en passant square if a pawn really just made a double step there, else -1. */
function readEp(ep, turn, sq, fen) {
  if (ep === '-') return -1;
  const e = parseSquare(ep);
  if (e < 0) throw new Error(`Bad en passant square in FEN: "${fen}"`);
  if (turn === WHITE && (e >> 3) === 5 && sq[e] === 0 && sq[e + 8] === 0 && sq[e - 8] === -PAWN) return e;
  if (turn === BLACK && (e >> 3) === 2 && sq[e] === 0 && sq[e - 8] === 0 && sq[e + 8] === PAWN) return e;
  return -1;
}

/** Parse and validate a FEN (the move counters are optional). Throws Error on bad input. */
export function readFen(fen) {
  const parts = String(fen).trim().split(/\s+/);
  if (parts.length < 4) throw new Error(`FEN needs at least 4 fields: "${fen}"`);
  const [placement, side, castle, ep] = parts;
  const sq = readPlacement(placement, fen);
  if (side !== 'w' && side !== 'b') throw new Error(`Bad side to move in FEN: "${fen}"`);
  const turn = side === 'w' ? WHITE : BLACK;
  const kings = findKings(sq, fen);
  const counter = (v, dflt) => (/^\d+$/.test(v || '') ? parseInt(v, 10) : dflt);
  return {
    sq, turn, kings,
    castling: readCastling(castle, sq, fen),
    ep: readEp(ep, turn, sq, fen),
    halfmove: counter(parts[4], 0),
    fullmove: Math.max(1, counter(parts[5], 1)),
  };
}

/** FEN of a position in the readFen() shape. */
export function writeFen({ sq, turn, castling, ep, halfmove, fullmove }) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '', empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = sq[r * 8 + f];
      if (!p) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      row += CHAR_FROM_PIECE[p];
    }
    if (empty) row += empty;
    rows.push(row);
  }
  let c = '';
  if (castling & CASTLE_WK) c += 'K';
  if (castling & CASTLE_WQ) c += 'Q';
  if (castling & CASTLE_BK) c += 'k';
  if (castling & CASTLE_BQ) c += 'q';
  const side = turn === WHITE ? 'w' : 'b';
  return `${rows.join('/')} ${side} ${c || '-'} ${ep >= 0 ? squareName(ep) : '-'} ${halfmove} ${fullmove}`;
}
