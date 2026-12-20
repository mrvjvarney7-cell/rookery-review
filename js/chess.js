// chess.js - chess rules, FEN, SAN and PGN parsing for Rookery Review.
// A JavaScript port of tools/chessrules.py (same conventions and algorithms):
//   * squares a1 = 0, b1 = 1, ..., h8 = 63 internally; the public API uses names like 'e4'
//   * cells hold +type for White, -type for Black (P1 N2 B3 R4 Q5 K6), 0 = empty
//   * legal moves = pseudo-legal moves whose make leaves our king safe
// Internal moves are packed ints: from | to << 6 | promo << 12.

export const STARTPOS = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const WHITE = 0, BLACK = 1;
const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
const FILES = 'abcdefgh', RANKS = '12345678';
const CASTLE_WK = 1, CASTLE_WQ = 2, CASTLE_BK = 4, CASTLE_BQ = 8;
const PIECE_FROM_CHAR = { P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6, p: -1, n: -2, b: -3, r: -4, q: -5, k: -6 };
const CHAR_FROM_PIECE = {};
for (const [k, v] of Object.entries(PIECE_FROM_CHAR)) CHAR_FROM_PIECE[v] = k;
const PROMO_CHAR = { 2: 'n', 3: 'b', 4: 'r', 5: 'q' };
const PROMO_FROM_CHAR = { n: 2, b: 3, r: 4, q: 5 };
const SAN_LETTER = { 2: 'N', 3: 'B', 4: 'R', 5: 'Q', 6: 'K' };
const SAN_PIECE = { N: 2, B: 3, R: 4, Q: 5, K: 6 };
const TYPE_LETTER = ['', 'P', 'N', 'B', 'R', 'Q', 'K'];

export function squareName(s) { return FILES[s & 7] + RANKS[s >> 3]; }
export function parseSquare(s) {
  if (typeof s !== 'string' || s.length !== 2) return -1;
  const f = FILES.indexOf(s[0]), r = RANKS.indexOf(s[1]);
  return f < 0 || r < 0 ? -1 : f + 8 * r;
}
const mFrom = (m) => m & 63, mTo = (m) => (m >> 6) & 63, mPromo = (m) => m >> 12;
const pack = (f, t, p = 0) => f | (t << 6) | (p << 12);
function moveToUci(m) {
  return squareName(mFrom(m)) + squareName(mTo(m)) + (mPromo(m) ? PROMO_CHAR[mPromo(m)] : '');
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
  constructor(fen = STARTPOS) { this._setFen(fen); }

  _setFen(fen) {
    const parts = String(fen).trim().split(/\s+/);
    if (parts.length < 4) throw new Error(`FEN needs at least 4 fields: "${fen}"`);
    const [placement, side, castle, ep] = parts;
    const halfmove = /^\d+$/.test(parts[4] || '') ? parseInt(parts[4], 10) : 0;
    const fullmove = /^\d+$/.test(parts[5] || '') ? parseInt(parts[5], 10) : 1;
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
    if (side !== 'w' && side !== 'b') throw new Error(`Bad side to move in FEN: "${fen}"`);
    const kings = [-1, -1];
    for (let s = 0; s < 64; s++) {
      if (sq[s] === KING) {
        if (kings[WHITE] >= 0) throw new Error(`Two white kings: "${fen}"`);
        kings[WHITE] = s;
      } else if (sq[s] === -KING) {
        if (kings[BLACK] >= 0) throw new Error(`Two black kings: "${fen}"`);
        kings[BLACK] = s;
      } else if (Math.abs(sq[s]) === PAWN && ((s >> 3) === 0 || (s >> 3) === 7)) {
        throw new Error(`Pawn on first/last rank: "${fen}"`);
      }
    }
    if (kings[WHITE] < 0 || kings[BLACK] < 0) throw new Error(`Missing king: "${fen}"`);
    let rights = 0;
    if (castle !== '-') {
      for (const ch of castle) {
        if (ch === 'K') rights |= CASTLE_WK;
        else if (ch === 'Q') rights |= CASTLE_WQ;
        else if (ch === 'k') rights |= CASTLE_BK;
        else if (ch === 'q') rights |= CASTLE_BQ;
        else throw new Error(`Bad castling field in FEN: "${fen}"`);
      }
    }
    if (sq[4] !== KING) rights &= ~(CASTLE_WK | CASTLE_WQ);
    if (sq[7] !== ROOK) rights &= ~CASTLE_WK;
    if (sq[0] !== ROOK) rights &= ~CASTLE_WQ;
    if (sq[60] !== -KING) rights &= ~(CASTLE_BK | CASTLE_BQ);
    if (sq[63] !== -ROOK) rights &= ~CASTLE_BK;
    if (sq[56] !== -ROOK) rights &= ~CASTLE_BQ;
    const turn = side === 'w' ? WHITE : BLACK;
    let epSq = -1;
    if (ep !== '-') {
      const e = parseSquare(ep);
      if (e < 0) throw new Error(`Bad en passant square in FEN: "${fen}"`);
      if (turn === WHITE && (e >> 3) === 5 && sq[e] === 0 && sq[e + 8] === 0 && sq[e - 8] === -PAWN) epSq = e;
      else if (turn === BLACK && (e >> 3) === 2 && sq[e] === 0 && sq[e - 8] === 0 && sq[e + 8] === PAWN) epSq = e;
    }
    this.sq = sq;
    this._t = turn;
    this.castling = rights;
    this.ep = epSq;
    this.halfmove = halfmove;
    this.fullmove = Math.max(1, fullmove);
    this.kings = kings;
    this._stack = [];
    this._legalCache = null;
    if (this._isAttacked(kings[1 - turn], turn)) throw new Error(`The side not to move is in check: "${fen}"`);
    this._keys = [this.positionKey()];
  }

  get turn() { return this._t === WHITE ? 'w' : 'b'; }

  fen() {
    const rows = [];
    for (let r = 7; r >= 0; r--) {
      let row = '', empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.sq[r * 8 + f];
        if (!p) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        row += CHAR_FROM_PIECE[p];
      }
      if (empty) row += empty;
      rows.push(row);
    }
    let c = '';
    if (this.castling & CASTLE_WK) c += 'K';
    if (this.castling & CASTLE_WQ) c += 'Q';
    if (this.castling & CASTLE_BK) c += 'k';
    if (this.castling & CASTLE_BQ) c += 'q';
    return `${rows.join('/')} ${this.turn} ${c || '-'} ${this.ep >= 0 ? squareName(this.ep) : '-'} ${this.halfmove} ${this.fullmove}`;
  }

  copy() {
    const b = Object.create(Board.prototype);
    b.sq = new Int8Array(this.sq);
    b._t = this._t;
    b.castling = this.castling;
    b.ep = this.ep;
    b.halfmove = this.halfmove;
    b.fullmove = this.fullmove;
    b.kings = this.kings.slice();
    b._stack = this._stack.slice();
    b._keys = this._keys.slice();
    b._legalCache = null;
    return b;
  }

  // ---------------------------------------------------------------- attacks
  _isAttacked(s, by) {
    const b = this.sq, sign = by === WHITE ? 1 : -1;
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

  /** Squares (names) of `color` ('w'|'b') pieces attacking square `sq` ('e4'). */
  attackers(sqName, color) {
    const s = typeof sqName === 'number' ? sqName : parseSquare(sqName);
    if (s < 0) return [];
    const by = color === 'w' ? WHITE : BLACK, sign = by === WHITE ? 1 : -1, b = this.sq;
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

  inCheck() { return this._isAttacked(this.kings[this._t], 1 - this._t); }

  // ---------------------------------------------------------------- move generation
  _genPseudo() {
    const b = this.sq, us = this._t, sign = us === WHITE ? 1 : -1, moves = [], ep = this.ep;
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
        const cr = this.castling;
        if (cr) {
          const them = 1 - us;
          if (us === WHITE && frm === 4) {
            if ((cr & CASTLE_WK) && !b[5] && !b[6] && b[7] === ROOK && !this._isAttacked(4, them) && !this._isAttacked(5, them)) moves.push(pack(4, 6));
            if ((cr & CASTLE_WQ) && !b[3] && !b[2] && !b[1] && b[0] === ROOK && !this._isAttacked(4, them) && !this._isAttacked(3, them)) moves.push(pack(4, 2));
          } else if (us === BLACK && frm === 60) {
            if ((cr & CASTLE_BK) && !b[61] && !b[62] && b[63] === -ROOK && !this._isAttacked(60, them) && !this._isAttacked(61, them)) moves.push(pack(60, 62));
            if ((cr & CASTLE_BQ) && !b[59] && !b[58] && !b[57] && b[56] === -ROOK && !this._isAttacked(60, them) && !this._isAttacked(59, them)) moves.push(pack(60, 58));
          }
        }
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

  _kingSafeAfter(m) {
    const frm = mFrom(m), to = mTo(m), b = this.sq, p = b[frm], cap = b[to], us = this._t;
    const ksq = (p === KING || p === -KING) ? to : this.kings[us];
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
    const frm = mFrom(m), to = mTo(m), promo = mPromo(m), b = this.sq, p = b[frm], cap = b[to], us = this._t;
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
        this.kings[us] = to;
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
    const b = this.sq;
    let p = b[to];
    if (promo) p = us === WHITE ? PAWN : -PAWN;
    b[frm] = p;
    b[to] = cap;
    if (epsq >= 0) b[epsq] = us === WHITE ? -PAWN : PAWN;
    if (p === KING || p === -KING) {
      this.kings[us] = frm;
      if (to - frm === 2) { b[frm + 3] = b[frm + 1]; b[frm + 1] = 0; }
      else if (frm - to === 2) { b[frm - 4] = b[frm - 1]; b[frm - 1] = 0; }
    }
    this.castling = castling;
    this.ep = ep;
    this.halfmove = halfmove;
    if (us === BLACK) this.fullmove--;
    this._legalCache = null;
  }

  _push(m) { this._make(m); this._keys.push(this.positionKey()); }
  _pop() { this._unmake(); this._keys.pop(); }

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
    const frm = mFrom(m), to = mTo(m), promo = mPromo(m), b = this.sq, p = b[frm], t = Math.abs(p);
    if (t === KING && Math.abs(to - frm) === 2) return to > frm ? 'O-O' : 'O-O-O';
    if (t === PAWN) {
      const capture = (frm & 7) !== (to & 7);
      let s = (capture ? FILES[frm & 7] + 'x' : '') + squareName(to);
      if (promo) s += '=' + SAN_LETTER[promo];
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
    return SAN_LETTER[t] + dis + (capture ? 'x' : '') + squareName(to);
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
    let s = String(san).trim().replace(/[+#!?]+$/, '');
    const legal = this._legal();
    if (/^(O-O|0-0|O-O-O|0-0-0)$/.test(s)) {
      const long = s.length === 5;
      for (const m of legal) {
        const p = this.sq[mFrom(m)];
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
      if (Math.abs(this.sq[mFrom(m)]) !== t || mTo(m) !== to || mPromo(m) !== pr) return false;
      if (ffile && FILES[mFrom(m) & 7] !== ffile) return false;
      if (frank && RANKS[mFrom(m) >> 3] !== frank) return false;
      return true;
    });
    return cands.length === 1 ? cands[0] : null;
  }

  _moveObj(m, san) {
    const frm = mFrom(m), to = mTo(m), p = this.sq[frm], promo = mPromo(m);
    let cap = this.sq[to];
    if (!cap && Math.abs(p) === PAWN && (frm & 7) !== (to & 7)) cap = -p;   // en passant
    return {
      from: squareName(frm), to: squareName(to), promotion: promo ? PROMO_CHAR[promo] : null,
      uci: moveToUci(m), san: san ?? this._san(m), piece: TYPE_LETTER[Math.abs(p)],
      captured: cap ? TYPE_LETTER[Math.abs(cap)].toLowerCase() : null,
    };
  }

  // ---------------------------------------------------------------- public API
  legalMoves() { return this._legal().map((m) => this._moveObj(m)); }

  /** Play a move given as UCI ('e2e4', 'e7e8q') or SAN ('Nf3', 'O-O'); returns the move
   *  object (with san) or null if it is illegal / unreadable. */
  move(text) {
    if (text && typeof text === 'object') text = text.uci || (text.from + text.to + (text.promotion || ''));
    const s = String(text ?? '').trim();
    let m = /^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/.test(s) ? this._parseUci(s) : null;
    if (m === null) m = this._parseSan(s);
    if (m === null) return null;
    const obj = this._moveObj(m);
    this._push(m);
    return obj;
  }

  undo() {
    if (!this._stack.length) return null;
    const m = this._stack[this._stack.length - 1][0];
    this._pop();
    return moveToUci(m);
  }

  history() { return this._stack.map((e) => moveToUci(e[0])); }

  isCheckmate() { return this.inCheck() && this._legal().length === 0; }
  isStalemate() { return !this.inCheck() && this._legal().length === 0; }

  isInsufficientMaterial() {
    const minors = [];
    for (let s = 0; s < 64; s++) {
      const t = Math.abs(this.sq[s]);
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

  pieceAt(sqName) {
    const s = typeof sqName === 'number' ? sqName : parseSquare(sqName);
    if (s < 0) return null;
    const p = this.sq[s];
    return p ? (p > 0 ? 'w' : 'b') + TYPE_LETTER[Math.abs(p)] : null;
  }

  board() {
    const out = [];
    for (let r = 7; r >= 0; r--) {
      const row = [];
      for (let f = 0; f < 8; f++) row.push(this.pieceAt(r * 8 + f));
      out.push(row);
    }
    return out;
  }

  /** FEN without the halfmove/fullmove counters; the en passant square is kept only when
   *  an en passant capture is actually legal (so repetitions compare correctly). */
  positionKey() {
    let ep = '-';
    if (this.ep >= 0) {
      const us = this._t, pw = us === WHITE ? PAWN : -PAWN;
      for (const frm of PAWN_ATT[1 - us][this.ep]) {
        if (this.sq[frm] === pw && this._kingSafeAfter(pack(frm, this.ep))) { ep = squareName(this.ep); break; }
      }
    }
    const f = this.fen().split(' ');
    return `${f[0]} ${f[1]} ${f[2]} ${ep}`;
  }
}

// ------------------------------------------------------------------ helpers
export function sanLine(fen, ucis) {
  const out = [];
  let b;
  try { b = new Board(fen); } catch { return out; }
  for (const u of ucis || []) {
    const m = b._parseUci(u);
    if (m === null) break;
    out.push(b._san(m));
    b._push(m);
  }
  return out;
}

const FEN_RE = /^[pnbrqkPNBRQK1-8/]+\s+[wb]\s+(?:-|[KQkq]+)\s+(?:-|[a-h][36])(?:\s+\d+\s+\d+)?$/;
export function isFen(text) { return FEN_RE.test(String(text).trim().split(/\s+/).join(' ')); }

const RESULTS = ['1-0', '0-1', '1/2-1/2', '*'];
const TAG_RE = /\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]/y;

function* tokenize(text) {
  const n = text.length;
  let i = 0, depth = 0, lineStart = true;
  while (i < n) {
    const c = text[i];
    if (c === '\n') { lineStart = true; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v' || c === '\u00a0') { i++; continue; }
    if (c === '%' && lineStart) { const j = text.indexOf('\n', i); i = j < 0 ? n : j; continue; }
    lineStart = false;
    if (c === '{') { const j = text.indexOf('}', i + 1); i = j < 0 ? n : j + 1; continue; }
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

function cleanMove(word) {
  let s = word.trim().replace(/e\.p\.$/, '');
  s = s.replace(/[!?+#\u203c\u2047\u2048\u2049]+$/, '').replace(/[\u2013\u2014]/g, '-');
  const up = s.toUpperCase();
  if (up === 'O-O' || up === '0-0') return 'O-O';
  if (up === 'O-O-O' || up === '0-0-0') return 'O-O-O';
  return s;
}

/** Parse the first game of a PGN (mainline only), or a bare FEN. Returns
 *  {headers, startFen, result, moves:[{ply, san, uci, color, from, to, fenBefore, fenAfter}]}
 *  or throws Error("Illegal move 'Nf6' at ply 12"). */
export function parsePgn(text) {
  text = String(text ?? '').replace(/^\ufeff/, '').trim();
  if (!text) throw new Error('The PGN is empty.');
  if (!text.includes('[') && isFen(text)) {
    let b;
    try { b = new Board(text.split(/\s+/).join(' ')); } catch (e) { throw new Error(`Invalid FEN: ${e.message}`); }
    return { headers: { SetUp: '1', FEN: b.fen() }, startFen: b.fen(), result: '*', moves: [] };
  }
  const headers = {};
  const words = [];
  let resultToken = null;
  for (const tok of tokenize(text)) {
    if (tok[0] === 'tag') {
      if (words.length || resultToken) break;     // next game's headers
      headers[tok[1]] = tok[2];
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
  let startFen = STARTPOS;
  if (headers.FEN && headers.FEN.trim()) startFen = headers.FEN.trim();
  let board;
  try { board = new Board(startFen); } catch (e) { throw new Error(`Invalid FEN header: ${e.message}`); }
  startFen = board.fen();
  const moves = [];
  words.forEach((w, k) => {
    const ply = k + 1;
    const s = cleanMove(w);
    if (s === '--' || s === 'Z0' || s === '0000') throw new Error(`Null move '${w}' at ply ${ply} is not supported`);
    let m = /^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/.test(s) ? board._parseUci(s) : null;
    if (m === null) m = board._parseSan(s);
    if (m === null) {
      if (!board._legal().length) throw new Error(`Illegal move '${w}' at ply ${ply}: the game is already over`);
      throw new Error(`Illegal move '${w}' at ply ${ply}`);
    }
    const fenBefore = board.fen(), color = board.turn, san = board._san(m);
    board._push(m);
    moves.push({ ply, san, uci: moveToUci(m), color, from: squareName(mFrom(m)), to: squareName(mTo(m)),
      fenBefore, fenAfter: board.fen() });
  });
  let result = headers.Result;
  if (!RESULTS.includes(result) || (result === '*' && resultToken)) result = resultToken || '*';
  return { headers, startFen, result, moves };
}
