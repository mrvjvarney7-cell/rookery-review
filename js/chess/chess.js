// chess.js - chess rules for Rookery Review: legal moves, SAN, check, mate and draws.
//
//   const b = new Board(fen);          // throws on a bad FEN
//   b.legalMoves()                     // [{from, to, promotion, uci, san, piece, captured}]
//   b.move('Nf3' | 'g1f3')             // plays it, returns the move object or null
//   b.pieceAt('e4') -> 'wN' | null;  b.attackers('e4', 'b') -> ['d5', ...];  b.material('w')
//
// Piece letters are upper case everywhere ('wN', move.piece 'N', move.captured 'P').
// Legal moves are pseudo-legal moves whose make leaves our king safe. Internally moves are
// packed ints: from | to << 6 | promo << 12. Positions are stored as fen.js describes.

import {
  STARTPOS, WHITE, BLACK, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING,
  CASTLE_WK, CASTLE_WQ, CASTLE_BK, CASTLE_BQ, FILES, RANKS, TYPE_LETTER,
  squareName, parseSquare, readFen, writeFen,
} from './fen.js';

export { STARTPOS, squareName, parseSquare };

/** Usual piece values in pawns. */
export const PIECE_VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
export const PIECE_NAME = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };

const PROMO_CHAR = { 2: 'n', 3: 'b', 4: 'r', 5: 'q' };
const PROMO_FROM_CHAR = { n: 2, b: 3, r: 4, q: 5 };
const SAN_PIECE = { N: 2, B: 3, R: 4, Q: 5, K: 6 };

const mFrom = (m) => m & 63, mTo = (m) => (m >> 6) & 63, mPromo = (m) => m >> 12;
const pack = (f, t, p = 0) => f | (t << 6) | (p << 12);
function moveToUci(m) {
  return squareName(mFrom(m)) + squareName(mTo(m)) + (mPromo(m) ? PROMO_CHAR[mPromo(m)] : '');
}

/** Game phase from the pieces on the board: 'opening' (only within the first `ply` 20
 *  half-moves, with nearly all pieces still on), 'middlegame' or 'endgame'. */
export function gamePhase(fen, ply = Infinity) {
  let npm = 0, queens = 0;
  for (const ch of String(fen).split(' ')[0]) {
    const t = ch.toUpperCase();
    if ('NBRQ'.includes(t)) npm += PIECE_VALUE[t];
    if (t === 'Q') queens++;
  }
  if ((queens === 0 && npm <= 26) || npm <= 16) return 'endgame';
  if (ply <= 20 && npm >= 54) return 'opening';
  return 'middlegame';
}

// ------------------------------------------------------------------ tables
const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const ORTHO = [0, 1, 2, 3], DIAG = [4, 5, 6, 7], ALLDIRS = [0, 1, 2, 3, 4, 5, 6, 7];
const onBoard = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
const KNIGHT_T = [], KING_T = [], RAYS = [], PAWN_ATT = [[], []];
const CASTLE_MASK = new Array(64).fill(15);
for (let s = 0; s < 64; s++) {
  const f = s & 7, r = s >> 3;
  KNIGHT_T.push([[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]
    .filter(([df, dr]) => onBoard(f + df, r + dr)).map(([df, dr]) => (r + dr) * 8 + f + df));
  KING_T.push(DIRS.filter(([df, dr]) => onBoard(f + df, r + dr)).map(([df, dr]) => (r + dr) * 8 + f + df));
  RAYS.push(DIRS.map(([df, dr]) => {
    const ray = [];
    for (let ff = f + df, rr = r + dr; onBoard(ff, rr); ff += df, rr += dr) ray.push(rr * 8 + ff);
    return ray;
  }));
  PAWN_ATT[WHITE].push([-1, 1].filter((df) => onBoard(f + df, r + 1)).map((df) => (r + 1) * 8 + f + df));
  PAWN_ATT[BLACK].push([-1, 1].filter((df) => onBoard(f + df, r - 1)).map((df) => (r - 1) * 8 + f + df));
}
CASTLE_MASK[4] = 15 & ~(CASTLE_WK | CASTLE_WQ);
CASTLE_MASK[7] = 15 & ~CASTLE_WK;
CASTLE_MASK[0] = 15 & ~CASTLE_WQ;
CASTLE_MASK[60] = 15 & ~(CASTLE_BK | CASTLE_BQ);
CASTLE_MASK[63] = 15 & ~CASTLE_BK;
CASTLE_MASK[56] = 15 & ~CASTLE_BQ;

// ------------------------------------------------------------------ Board
export class Board {
  constructor(fen = STARTPOS) {
    const p = readFen(fen);
    this._sq = p.sq;
    this._t = p.turn;
    this.castling = p.castling;
    this.ep = p.ep;
    this.halfmove = p.halfmove;
    this.fullmove = p.fullmove;
    this._kings = p.kings;
    this._stack = [];
    this._legalCache = null;
    if (this._isAttacked(this._kings[1 - this._t], this._t)) throw new Error(`The side not to move is in check: "${fen}"`);
    this._keys = [this.positionKey()];
  }

  get turn() { return this._t === WHITE ? 'w' : 'b'; }

  fen() {
    return writeFen({ sq: this._sq, turn: this._t, castling: this.castling, ep: this.ep,
      halfmove: this.halfmove, fullmove: this.fullmove });
  }

  // ---------------------------------------------------------------- attacks
  _isAttacked(s, by) {
    const b = this._sq, sign = by === WHITE ? 1 : -1;
    for (const t of KNIGHT_T[s]) if (b[t] === KNIGHT * sign) return true;
    for (const t of KING_T[s]) if (b[t] === KING * sign) return true;
    for (const t of PAWN_ATT[1 - by][s]) if (b[t] === PAWN * sign) return true;
    const rk = ROOK * sign, qn = QUEEN * sign, bs = BISHOP * sign, rays = RAYS[s];
    for (const d of ORTHO) {
      for (const t of rays[d]) {
        const p = b[t];
        if (p) { if (p === rk || p === qn) return true; break; }
      }
    }
    for (const d of DIAG) {
      for (const t of rays[d]) {
        const p = b[t];
        if (p) { if (p === bs || p === qn) return true; break; }
      }
    }
    return false;
  }

  /** Squares (names) of the `color` ('w'|'b') pieces that attack `square` ('e4'). */
  attackers(square, color) {
    const s = parseSquare(square);
    if (s < 0) return [];
    const by = color === 'w' ? WHITE : BLACK, sign = by === WHITE ? 1 : -1, b = this._sq;
    const out = [];
    for (const t of PAWN_ATT[1 - by][s]) if (b[t] === PAWN * sign) out.push(t);
    for (const t of KNIGHT_T[s]) if (b[t] === KNIGHT * sign) out.push(t);
    const rays = RAYS[s];
    for (const d of ALLDIRS) {
      const ortho = d < 4;
      for (const t of rays[d]) {
        const p = b[t];
        if (!p) continue;
        if (p === QUEEN * sign || p === (ortho ? ROOK : BISHOP) * sign) out.push(t);
        break;
      }
    }
    for (const t of KING_T[s]) if (b[t] === KING * sign) out.push(t);
    return out.map(squareName);
  }

  inCheck() { return this._isAttacked(this._kings[this._t], 1 - this._t); }

  // ---------------------------------------------------------------- move generation
  _genPseudo() {
    const b = this._sq, us = this._t, sign = us === WHITE ? 1 : -1, moves = [], ep = this.ep;
    for (let frm = 0; frm < 64; frm++) {
      const p = b[frm] * sign;
      if (p <= 0) continue;
      if (p === PAWN) {
        const fwd = 8 * sign, to = frm + fwd;
        const last = (to >> 3) === (us === WHITE ? 7 : 0);
        if (b[to] === 0) {
          if (last) for (const pr of [QUEEN, ROOK, BISHOP, KNIGHT]) moves.push(pack(frm, to, pr));
          else {
            moves.push(pack(frm, to));
            if ((frm >> 3) === (us === WHITE ? 1 : 6) && b[to + fwd] === 0) moves.push(pack(frm, to + fwd));
          }
        }
        for (const t of PAWN_ATT[us][frm]) {
          if (b[t] * sign < 0) {
            if (last) for (const pr of [QUEEN, ROOK, BISHOP, KNIGHT]) moves.push(pack(frm, t, pr));
            else moves.push(pack(frm, t));
          } else if (t === ep) moves.push(pack(frm, t));
        }
      } else if (p === KNIGHT) {
        for (const t of KNIGHT_T[frm]) if (b[t] * sign <= 0) moves.push(pack(frm, t));
      } else if (p === KING) {
        for (const t of KING_T[frm]) if (b[t] * sign <= 0) moves.push(pack(frm, t));
        this._genCastles(frm, moves);
      } else {
        const dirs = p === ROOK ? ORTHO : p === BISHOP ? DIAG : ALLDIRS, rays = RAYS[frm];
        for (const d of dirs) {
          for (const t of rays[d]) {
            const c = b[t];
            if (c === 0) moves.push(pack(frm, t));
            else { if (c * sign < 0) moves.push(pack(frm, t)); break; }
          }
        }
      }
    }
    return moves;
  }

  _genCastles(frm, moves) {
    const b = this._sq, cr = this.castling, us = this._t, them = 1 - us;
    if (!cr) return;
    const free = (...sqs) => sqs.every((s) => !b[s]);
    const safe = (...sqs) => sqs.every((s) => !this._isAttacked(s, them));
    if (us === WHITE && frm === 4) {
      if ((cr & CASTLE_WK) && free(5, 6) && b[7] === ROOK && safe(4, 5)) moves.push(pack(4, 6));
      if ((cr & CASTLE_WQ) && free(3, 2, 1) && b[0] === ROOK && safe(4, 3)) moves.push(pack(4, 2));
    } else if (us === BLACK && frm === 60) {
      if ((cr & CASTLE_BK) && free(61, 62) && b[63] === -ROOK && safe(60, 61)) moves.push(pack(60, 62));
      if ((cr & CASTLE_BQ) && free(59, 58, 57) && b[56] === -ROOK && safe(60, 59)) moves.push(pack(60, 58));
    }
  }

  _kingSafeAfter(m) {
    const frm = mFrom(m), to = mTo(m), b = this._sq, p = b[frm], cap = b[to], us = this._t;
    const ksq = (p === KING || p === -KING) ? to : this._kings[us];
    let epSq = -1, epPiece = 0;
    if ((p === PAWN || p === -PAWN) && to === this.ep && (frm & 7) !== (to & 7)) {
      epSq = us === WHITE ? to - 8 : to + 8;
      epPiece = b[epSq];
      b[epSq] = 0;
    }
    b[to] = p; b[frm] = 0;
    const safe = !this._isAttacked(ksq, 1 - us);
    b[frm] = p; b[to] = cap;
    if (epSq >= 0) b[epSq] = epPiece;
    return safe;
  }

  _legal() {
    if (this._legalCache === null) this._legalCache = this._genPseudo().filter((m) => this._kingSafeAfter(m));
    return this._legalCache;
  }

  _make(m) {
    const frm = mFrom(m), to = mTo(m), promo = mPromo(m), b = this._sq, p = b[frm], cap = b[to], us = this._t;
    let epsq = -1, newEp = -1, hm;
    b[frm] = 0;
    if (p === PAWN || p === -PAWN) {
      if (to === this.ep && (frm & 7) !== (to & 7)) {
        epsq = us === WHITE ? to - 8 : to + 8;
        b[epsq] = 0;
      }
      b[to] = promo ? (us === WHITE ? promo : -promo) : p;
      if (to - frm === 16 || frm - to === 16) newEp = (frm + to) >> 1;
      hm = 0;
    } else {
      b[to] = p;
      if (p === KING || p === -KING) {
        this._kings[us] = to;
        if (to - frm === 2) { b[frm + 1] = b[frm + 3]; b[frm + 3] = 0; }
        else if (frm - to === 2) { b[frm - 1] = b[frm - 4]; b[frm - 4] = 0; }
      }
      hm = cap ? 0 : this.halfmove + 1;
    }
    this._stack.push([m, cap, this.castling, this.ep, this.halfmove, epsq]);
    this.castling &= CASTLE_MASK[frm] & CASTLE_MASK[to];
    this.ep = newEp;
    this.halfmove = hm;
    if (us === BLACK) this.fullmove++;
    this._t = 1 - us;
    this._legalCache = null;
  }

  _unmake() {
    const [m, cap, castling, ep, halfmove, epsq] = this._stack.pop();
    const frm = mFrom(m), to = mTo(m), promo = mPromo(m);
    const us = 1 - this._t;
    this._t = us;
    const b = this._sq;
    let p = b[to];
    if (promo) p = us === WHITE ? PAWN : -PAWN;
    b[frm] = p;
    b[to] = cap;
    if (epsq >= 0) b[epsq] = us === WHITE ? -PAWN : PAWN;
    if (p === KING || p === -KING) {
      this._kings[us] = frm;
      if (to - frm === 2) { b[frm + 3] = b[frm + 1]; b[frm + 1] = 0; }
      else if (frm - to === 2) { b[frm - 4] = b[frm - 1]; b[frm - 1] = 0; }
    }
    this.castling = castling;
    this.ep = ep;
    this.halfmove = halfmove;
    if (us === BLACK) this.fullmove--;
    this._legalCache = null;
  }

  /** Number of leaf positions `depth` plies deep (checks the move generator). */
  perft(depth) {
    if (depth <= 0) return 1;
    const moves = this._legal();
    if (depth === 1) return moves.length;
    let n = 0;
    for (const m of moves.slice()) {
      this._make(m);
      n += this.perft(depth - 1);
      this._unmake();
    }
    return n;
  }

  // ---------------------------------------------------------------- SAN
  _sanCore(m, legal) {
    const frm = mFrom(m), to = mTo(m), promo = mPromo(m), b = this._sq, p = b[frm], t = Math.abs(p);
    if (t === KING && Math.abs(to - frm) === 2) return to > frm ? 'O-O' : 'O-O-O';
    if (t === PAWN) {
      const capture = (frm & 7) !== (to & 7);
      let s = (capture ? FILES[frm & 7] + 'x' : '') + squareName(to);
      if (promo) s += '=' + TYPE_LETTER[promo];
      return s;
    }
    const capture = b[to] !== 0;
    let dis = '';
    const others = [];
    for (const o of legal) if (mTo(o) === to && mFrom(o) !== frm && b[mFrom(o)] === p) others.push(mFrom(o));
    if (others.length) {
      const sameFile = others.some((o) => (o & 7) === (frm & 7));
      const sameRank = others.some((o) => (o >> 3) === (frm >> 3));
      if (!sameFile) dis = FILES[frm & 7];
      else if (!sameRank) dis = RANKS[frm >> 3];
      else dis = squareName(frm);
    }
    return TYPE_LETTER[t] + dis + (capture ? 'x' : '') + squareName(to);
  }

  _san(m) {
    const legal = this._legal();
    let s = this._sanCore(m, legal);
    this._make(m);
    if (this.inCheck()) s += this._legal().length ? '+' : '#';
    this._unmake();
    return s;
  }

  _parseUci(s) {
    s = String(s).trim();
    if (s.length !== 4 && s.length !== 5) return null;
    const f = parseSquare(s.slice(0, 2).toLowerCase()), t = parseSquare(s.slice(2, 4).toLowerCase());
    if (f < 0 || t < 0) return null;
    let pr = 0;
    if (s.length === 5) {
      pr = PROMO_FROM_CHAR[s[4].toLowerCase()];
      if (!pr) return null;
    }
    const m = pack(f, t, pr);
    return this._legal().includes(m) ? m : null;
  }

  _parseSan(san) {
    const s = String(san).trim().replace(/[+#!?]+$/, '');
    const legal = this._legal();
    if (/^(O-O|0-0|O-O-O|0-0-0)$/.test(s)) {
      const long = s.length === 5;
      for (const m of legal) {
        const p = this._sq[mFrom(m)];
        if ((p === KING || p === -KING) && Math.abs(mTo(m) - mFrom(m)) === 2 && ((mTo(m) < mFrom(m)) === long)) return m;
      }
      return null;
    }
    for (const m of legal) if (this._sanCore(m, legal) === s) return m;
    const mt = /^([NBRQK])?([a-h])?([1-8])?x?-?([a-h][1-8])(?:=?([NBRQnbrq]))?$/.exec(s);
    if (!mt) return null;
    const [, piece, ffile, frank, dest, promo] = mt;
    const t = piece ? SAN_PIECE[piece] : PAWN, to = parseSquare(dest);
    const pr = promo ? PROMO_FROM_CHAR[promo.toLowerCase()] : 0;
    const cands = legal.filter((m) => {
      if (Math.abs(this._sq[mFrom(m)]) !== t || mTo(m) !== to || mPromo(m) !== pr) return false;
      if (ffile && FILES[mFrom(m) & 7] !== ffile) return false;
      if (frank && RANKS[mFrom(m) >> 3] !== frank) return false;
      return true;
    });
    return cands.length === 1 ? cands[0] : null;
  }

  _moveObj(m, withSan) {
    const frm = mFrom(m), to = mTo(m), p = this._sq[frm], promo = mPromo(m);
    let cap = this._sq[to];
    if (!cap && Math.abs(p) === PAWN && (frm & 7) !== (to & 7)) cap = -p;   // en passant
    return {
      from: squareName(frm), to: squareName(to), promotion: promo ? PROMO_CHAR[promo] : null,
      uci: moveToUci(m), san: withSan ? this._san(m) : null, piece: TYPE_LETTER[Math.abs(p)],
      captured: cap ? TYPE_LETTER[Math.abs(cap)] : null,
    };
  }

  // ---------------------------------------------------------------- public API
  /** Legal moves as objects; {san: false} skips the (slower) SAN, leaving san null. */
  legalMoves({ san = true } = {}) { return this._legal().map((m) => this._moveObj(m, san)); }

  /** Play a move given as UCI ('e2e4', 'e7e8q') or SAN ('Nf3', 'O-O'); returns the move
   *  object (with san) or null if it is illegal or unreadable. */
  move(text) {
    if (text && typeof text === 'object') text = text.uci || (text.from + text.to + (text.promotion || ''));
    const s = String(text ?? '').trim();
    let m = /^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/.test(s) ? this._parseUci(s) : null;
    if (m === null) m = this._parseSan(s);
    if (m === null) return null;
    const obj = this._moveObj(m, true);
    this._make(m);
    this._keys.push(this.positionKey());
    return obj;
  }

  /** Take back the last move; returns its UCI, or null at the start. */
  undo() {
    if (!this._stack.length) return null;
    const m = this._stack[this._stack.length - 1][0];
    this._unmake();
    this._keys.pop();
    return moveToUci(m);
  }

  isCheckmate() { return this.inCheck() && this._legal().length === 0; }
  isStalemate() { return !this.inCheck() && this._legal().length === 0; }

  isInsufficientMaterial() {
    const minors = [];
    for (let s = 0; s < 64; s++) {
      const t = Math.abs(this._sq[s]);
      if (!t || t === KING) continue;
      if (t === PAWN || t === ROOK || t === QUEEN) return false;
      minors.push([t, s]);
    }
    if (minors.length <= 1) return true;
    if (minors.every(([t]) => t === BISHOP)) {
      return new Set(minors.map(([, s]) => ((s & 7) + (s >> 3)) & 1)).size === 1;
    }
    return false;
  }

  repetitionCount() {
    const keys = this._keys, key = keys[keys.length - 1];
    const n = Math.min(keys.length, this.halfmove + 1);
    let c = 0;
    for (let i = keys.length - n; i < keys.length; i++) if (keys[i] === key) c++;
    return c;
  }

  /** {result, reason} once the game is over (mate, stalemate, a draw rule), else null. */
  outcome() {
    if (!this._legal().length) {
      if (this.inCheck()) return { result: this._t === WHITE ? '0-1' : '1-0', reason: 'checkmate' };
      return { result: '1/2-1/2', reason: 'stalemate' };
    }
    if (this.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'insufficient material' };
    if (this.halfmove >= 100) return { result: '1/2-1/2', reason: 'fifty moves' };
    if (this.repetitionCount() >= 3) return { result: '1/2-1/2', reason: 'threefold repetition' };
    return null;
  }

  _code(s) {
    const p = this._sq[s];
    return p ? (p > 0 ? 'w' : 'b') + TYPE_LETTER[Math.abs(p)] : null;
  }

  /** 'wN', 'bP', ... on a square named like 'e4', or null. */
  pieceAt(square) {
    const s = parseSquare(square);
    return s < 0 ? null : this._code(s);
  }

  /** 8x8 array of piece codes, rank 8 first. */
  board() {
    const out = [];
    for (let r = 7; r >= 0; r--) {
      const row = [];
      for (let f = 0; f < 8; f++) row.push(this._code(r * 8 + f));
      out.push(row);
    }
    return out;
  }

  /** Material balance in pawns (P1 N3 B3 R5 Q9) from `color`'s point of view. */
  material(color) {
    let s = 0;
    for (const p of this._sq) if (p) s += Math.sign(p) * PIECE_VALUE[TYPE_LETTER[Math.abs(p)]];
    return color === 'w' ? s : -s;
  }

  /** FEN without the halfmove/fullmove counters; the en passant square is kept only when
   *  an en passant capture is actually legal (so repetitions compare correctly). */
  positionKey() {
    let ep = '-';
    if (this.ep >= 0) {
      const us = this._t, pw = us === WHITE ? PAWN : -PAWN;
      for (const frm of PAWN_ATT[1 - us][this.ep]) {
        if (this._sq[frm] === pw && this._kingSafeAfter(pack(frm, this.ep))) { ep = squareName(this.ep); break; }
      }
    }
    const f = this.fen().split(' ');
    return `${f[0]} ${f[1]} ${f[2]} ${ep}`;
  }
}
