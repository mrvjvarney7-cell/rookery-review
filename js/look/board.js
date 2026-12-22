// board.js - interactive chess board component.
//
//   const board = new BoardView(el, { onMove(move, {dragged}) {}, onDraw() {}, pieceSet: 'cburnett' });
//   board.setPosition(fen, { lastMove: {from, to}, badge: {square, cls}, animate, check });
//   board.setBadge({square, cls} | null);         // the shown move's class, on its own
//   board.setArrows([{from, to, color, opacity}]);
//   board.setLegal(moves | null);   // [{from, to, promotion, uci, san, ...}] for the side to move
//   board.setOrientation('white' | 'black');
//   board.setMarks(['c4', ...] | null);           // outline squares
//   board.setPieceSet('merida');                  // redraws the pieces in that set
//   board.setDrawing(true);                       // left button, touch and Enter draw, not move
//   board.clearDrawings();  board.hasDrawings     // onDraw() is called whenever they change
//   The right button always draws: drag for an arrow, click to highlight a square, again to
//   remove it; Shift and Alt change the colour. A left click or a new position clears them.
//   With the keyboard: Tab to the board, arrow keys choose a square, Enter or Space picks up
//   and puts down a piece, Escape lets go. Squares are spoken through a live region.
//   board.react(cls, square, color);              // brilliant/great/mistake/blunder effect

import { pieceUrl, DEFAULT_SET } from './pieces.js';
import { icon } from './icons.js';

const FILES = 'abcdefgh';
const PROMO_ORDER = ['q', 'n', 'r', 'b'];
const PIECE_WORD = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
/** Colours of the user's own drawings: plain, with Shift, with Alt. */
const INK = { plain: '#ff6470', shift: '#f5b93a', alt: '#22c7d6' };
const inkFor = (e) => (e.shiftKey ? INK.shift : e.altKey ? INK.alt : INK.plain);
const STEP = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function parseFenBoard(fen) {
  const map = new Map();
  const rows = String(fen).split(' ')[0].split('/');
  for (let r = 0; r < 8 && r < rows.length; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (/\d/.test(ch)) { f += parseInt(ch, 10); continue; }
      const color = ch === ch.toUpperCase() ? 'w' : 'b';
      map.set(FILES[f] + (8 - r), color + ch.toUpperCase());
      f++;
    }
  }
  return map;
}

const sqFile = (sq) => FILES.indexOf(sq[0]);
const sqRank = (sq) => parseInt(sq[1], 10) - 1;

export class BoardView {
  constructor(el, { onMove, onDraw, pieceSet = DEFAULT_SET } = {}) {
    this.el = el;
    this.onMove = onMove || (() => {});
    this.onDraw = onDraw || (() => {});
    this.pieceSet = pieceSet;
    this.orientation = 'white';
    this.fen = null;
    this.pieces = new Map();       // square -> element
    this.legal = null;
    this.selected = null;
    this.lastMove = null;
    this.badge = null;
    this.arrows = [];
    this.checkSq = null;
    this.marks = null;
    this.drag = null;
    this.promo = null;
    this.drawing = false;          // draw mode
    this.drawings = [];            // {from, to, color}; from === to is a highlighted square
    this.sketch = null;            // the one being drawn, with its pointerId

    el.classList.add('board');
    el.innerHTML = '';
    this.sqLayer = this._layer('board-squares');
    this.paintLayer = this._layer('board-paint');
    this.pieceLayer = this._layer('board-pieces');
    this.hintLayer = this._layer('board-hints');
    this.arrowSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.arrowSvg.setAttribute('class', 'board-arrows');
    this.arrowSvg.setAttribute('viewBox', '0 0 8 8');
    el.appendChild(this.arrowSvg);
    this.badgeLayer = this._layer('board-badges');
    this.fxLayer = this._layer('board-fx');
    this.keyRing = this._layer('board-kb');
    this.spoken = this._layer('sr-only');
    this.spoken.setAttribute('aria-live', 'assertive');
    this.keySq = 'e2';             // the square chosen with the keyboard
    this.keys = false;             // the board has keyboard focus
    el.tabIndex = 0;
    el.setAttribute('role', 'application');
    el.setAttribute('aria-roledescription', 'chess board');
    el.setAttribute('aria-label', 'Chess board. Arrow keys choose a square, Enter picks up or puts down a piece, Escape lets go. In draw mode Enter draws arrows and highlights instead.');
    this._buildSquares();

    el.addEventListener('pointerdown', (e) => this._down(e));
    el.addEventListener('pointermove', (e) => this._move(e));
    el.addEventListener('pointerup', (e) => this._up(e));
    el.addEventListener('pointercancel', () => { this._cancelDrag(); this._setSketch(null); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // Only keyboard focus takes the arrow keys: after a click they still step through the game.
    el.addEventListener('focus', () => { this.keys = el.matches(':focus-visible'); this._applySquareClasses(); if (this.keys) this._say(this._describe(this.keySq)); });
    el.addEventListener('blur', () => { this.keys = false; this._applySquareClasses(); });
    el.addEventListener('pointerdown', () => { this.keys = false; this._applySquareClasses(); });
    el.addEventListener('keydown', (e) => this._key(e));
  }

  _layer(cls) {
    const d = document.createElement('div');
    d.className = cls;
    this.el.appendChild(d);
    return d;
  }

  // ------------------------------------------------------------ geometry
  _colRow(sq) {
    const f = sqFile(sq), r = sqRank(sq);
    return this.orientation === 'white' ? [f, 7 - r] : [7 - f, r];
  }
  _sqFromColRow(col, row) {
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return this.orientation === 'white' ? FILES[col] + (8 - row) : FILES[7 - col] + (row + 1);
  }
  _sqAtPoint(x, y) {
    const r = this.el.getBoundingClientRect();
    const col = Math.floor(((x - r.left) / r.width) * 8);
    const row = Math.floor(((y - r.top) / r.height) * 8);
    return this._sqFromColRow(col, row);
  }
  _place(el, sq) {
    const [c, r] = this._colRow(sq);
    el.style.transform = `translate(${c * 100}%, ${r * 100}%)`;
  }

  // ------------------------------------------------------------ squares
  _buildSquares() {
    this.sqLayer.innerHTML = '';
    this.sqEls = new Map();
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const sq = this._sqFromColRow(col, row);
        const d = document.createElement('div');
        const light = (sqFile(sq) + sqRank(sq)) % 2 === 1;
        d.className = 'sq ' + (light ? 'light' : 'dark');
        if (col === 0) {
          const s = document.createElement('span');
          s.className = 'coord rank';
          s.textContent = sq[1];
          d.appendChild(s);
        }
        if (row === 7) {
          const s = document.createElement('span');
          s.className = 'coord file';
          s.textContent = sq[0];
          d.appendChild(s);
        }
        this.sqLayer.appendChild(d);
        this.sqEls.set(sq, d);
      }
    }
    this._applySquareClasses();
  }

  _applySquareClasses() {
    for (const [sq, d] of this.sqEls) {
      d.classList.toggle('last', !!this.lastMove && (sq === this.lastMove.from || sq === this.lastMove.to));
      d.classList.toggle('sel', sq === this.selected);
      d.classList.toggle('check', sq === this.checkSq);
      d.classList.toggle('mark', !!this.marks && this.marks.has(sq));
    }
    this.keyRing.hidden = !this.keys;
    this._place(this.keyRing, this.keySq);
  }

  // ------------------------------------------------------------ public API
  setOrientation(o) {
    if (o !== 'white' && o !== 'black') return;
    if (o === this.orientation) return;
    this.orientation = o;
    this._buildSquares();
    for (const [sq, el] of this.pieces) { el.style.transition = 'none'; this._place(el, sq); }
    this._renderHints();
    this._renderDrawings();
    this._renderBadge();
    this._closePromo();
  }

  setPieceSet(set) {
    if (set === this.pieceSet) return;
    this.pieceSet = set;
    for (const el of this.pieces.values()) el.style.backgroundImage = `url("${pieceUrl(el.dataset.p, set)}")`;
  }

  setPosition(fen, { lastMove = null, badge = null, animate = false, check = false } = {}) {
    this._cancelDrag();
    this._closePromo();
    if (fen !== this.fen) { this.sketch = null; this.clearDrawings(); }
    this.fen = fen;
    this.selected = null;
    this.lastMove = lastMove;
    this.badge = badge;
    const map = parseFenBoard(fen);
    this._renderPieces(map, animate);
    this.checkSq = null;
    if (check) {
      const k = (fen.split(' ')[1] === 'b' ? 'b' : 'w') + 'K';
      for (const [sq, p] of map) if (p === k) this.checkSq = sq;
    }
    this._applySquareClasses();
    this._renderHints();
    this._renderBadge();
  }

  /** Change only the badge, leaving a piece being dragged or selected alone. */
  setBadge(badge) {
    this.badge = badge;
    this._renderBadge();
  }

  setLegal(moves) {
    this.legal = Array.isArray(moves) && moves.length ? moves : null;
    if (this.selected && !this._movesFrom(this.selected).length) this.selected = null;
    this.el.classList.toggle('interactive', !!this.legal);
    this._applySquareClasses();
    this._renderHints();
  }

  /** Outline squares (names like 'c4'); pass nothing to clear. */
  setMarks(squares) {
    this.marks = squares && squares.length ? new Set(squares) : null;
    this._applySquareClasses();
  }

  setArrows(arrows) {
    this.arrows = arrows || [];
    this._renderArrows();
  }

  // ------------------------------------------------------------ the user's own drawings
  get hasDrawings() { return this.drawings.length > 0; }

  /** Draw mode: the left button, a finger and Enter draw instead of moving pieces. */
  setDrawing(on) {
    this.drawing = !!on;
    this._cancelDrag();
    this._setSketch(null);
    this.selected = null;
    this.el.classList.toggle('drawing', this.drawing);
    this._applySquareClasses();
    this._renderHints();
  }

  clearDrawings() {
    if (!this.hasDrawings) return;
    this.drawings = [];
    this._renderDrawings();
    this.onDraw();
  }

  /** Add a drawing; the same one again removes it, in another colour recolours it. */
  _draw({ from, to, color }) {
    const old = this.drawings.find((d) => d.from === from && d.to === to);
    this.drawings = this.drawings.filter((d) => d !== old);
    const added = old?.color !== color;
    if (added) this.drawings.push({ from, to, color });
    this._setSketch(null);
    this.onDraw();
    return added;
  }

  _setSketch(sketch) {
    this.sketch = sketch;
    this._renderDrawings();
  }

  _renderDrawings() {
    this.paintLayer.innerHTML = '';
    for (const { from, to, color } of this.sketch ? [...this.drawings, this.sketch] : this.drawings) {
      if (from !== to) continue;
      const d = document.createElement('div');
      d.className = 'paint';
      d.style.background = color;
      this._place(d, from);
      this.paintLayer.appendChild(d);
    }
    this._renderArrows();
  }

  // ------------------------------------------------------------ pieces
  _renderPieces(map, animate) {
    const old = new Map(this.pieces);
    const next = new Map();
    const pending = [];
    for (const [sq, p] of map) {
      const el = old.get(sq);
      if (el && el.dataset.p === p) { next.set(sq, el); old.delete(sq); el.style.transition = 'none'; this._place(el, sq); }
      else pending.push([sq, p]);
    }
    for (const [sq, p] of pending) {
      let best = null, bestD = 1e9;
      for (const [osq, el] of old) {
        if (el.dataset.p !== p) continue;
        const d = Math.abs(sqFile(osq) - sqFile(sq)) + Math.abs(sqRank(osq) - sqRank(sq));
        if (d < bestD) { bestD = d; best = osq; }
      }
      let el;
      if (best) {
        el = old.get(best);
        old.delete(best);
        el.style.transition = animate ? 'transform 150ms ease' : 'none';
      } else {
        el = document.createElement('div');
        el.className = 'piece';
        el.dataset.p = p;
        el.style.backgroundImage = `url("${pieceUrl(p, this.pieceSet)}")`;
        el.style.transition = 'none';
        this.pieceLayer.appendChild(el);
      }
      el.classList.remove('dragging');
      this._place(el, sq);
      next.set(sq, el);
    }
    for (const el of old.values()) {
      if (animate) { el.classList.add('captured'); setTimeout(() => el.remove(), 150); }
      else el.remove();
    }
    this.pieces = next;
  }

  // ------------------------------------------------------------ hints, arrows, badge
  _movesFrom(sq) { return this.legal ? this.legal.filter((m) => m.from === sq) : []; }

  _renderHints() {
    this.hintLayer.innerHTML = '';
    if (!this.selected) return;
    const seen = new Set();
    for (const m of this._movesFrom(this.selected)) {
      if (seen.has(m.to)) continue;
      seen.add(m.to);
      const d = document.createElement('div');
      d.className = 'hint ' + (this.pieces.has(m.to) || m.captured ? 'capture' : 'dot');
      this._place(d, m.to);
      this.hintLayer.appendChild(d);
    }
  }

  _renderArrows() {
    const svg = this.arrowSvg;
    let html = '';
    for (const a of [...this.arrows, ...this.drawings, this.sketch]) {
      if (!a || !a.from || !a.to || a.from === a.to) continue;
      html += this._arrowSvg(a);
    }
    svg.innerHTML = html;
  }

  _arrowSvg({ from, to, color = '#4fc98a', opacity = 0.8, width = 0.2 }) {
    const [c1, r1] = this._colRow(from), [c2, r2] = this._colRow(to);
    const x1 = c1 + 0.5, y1 = r1 + 0.5, x2 = c2 + 0.5, y2 = r2 + 0.5;
    const dx = c2 - c1, dy = r2 - r1;
    const headL = 0.42, headW = 0.5;
    const pts = [[x1, y1]];
    if ((Math.abs(dx) === 1 && Math.abs(dy) === 2) || (Math.abs(dx) === 2 && Math.abs(dy) === 1)) {
      // knight: go along the longer leg first
      if (Math.abs(dy) > Math.abs(dx)) pts.push([x1, y2]); else pts.push([x2, y1]);
    }
    const [px, py] = pts[pts.length - 1];
    const len = Math.hypot(x2 - px, y2 - py);
    const ux = (x2 - px) / len, uy = (y2 - py) / len;
    const bx = x2 - ux * headL, by = y2 - uy * headL;
    pts.push([bx, by]);
    const nx = -uy, ny = ux;
    const shaft = pts.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
    const head = [[bx + nx * headW / 2, by + ny * headW / 2], [x2, y2], [bx - nx * headW / 2, by - ny * headW / 2]]
      .map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
    // start the shaft slightly off-centre so it does not hide the piece's middle
    return `<g opacity="${opacity}"><polyline points="${shaft}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"/>`
      + `<polygon points="${head}" fill="${color}"/></g>`;
  }

  /** Animated reaction on a square: 'brilliant' | 'great' | 'mistake' | 'blunder'. */
  react(cls, square, color = '#fff') {
    if (!square || !this.sqEls || !this.sqEls.has(square)) return;
    const [c, r] = this._colRow(square);
    const fx = document.createElement('div');
    fx.className = `fx fx-${cls}`;
    fx.style.left = `${c * 12.5}%`;
    fx.style.top = `${r * 12.5}%`;
    fx.style.setProperty('--fx', color);
    let html = '<span class="fx-flash"></span><span class="fx-ring"></span>';
    if (cls === 'brilliant' || cls === 'great') {
      const n = cls === 'brilliant' ? 12 : 6;
      for (let i = 0; i < n; i++) {
        html += `<span class="fx-star" style="--a:${Math.round((360 / n) * i + (i % 2) * 9)}deg;--d:${i % 2 ? 0.75 : 1};--delay:${(i % 3) * 40}ms">✦</span>`;
      }
    }
    fx.innerHTML = html;
    this.fxLayer.appendChild(fx);
    const badge = this.badgeLayer.querySelector('.badge');
    if (badge) { badge.classList.remove('big-pop'); void badge.offsetWidth; badge.classList.add('big-pop'); }
    if (cls === 'blunder') {
      this.el.classList.remove('jolt'); void this.el.offsetWidth; this.el.classList.add('jolt');
      setTimeout(() => this.el.classList.remove('jolt'), 600);
    }
    setTimeout(() => fx.remove(), 1600);
  }

  _renderBadge() {
    this.badgeLayer.innerHTML = '';
    if (!this.badge || !this.badge.square || !this.badge.cls) return;
    const svg = icon(this.badge.cls, 40);
    if (!svg) return;
    const [c, r] = this._colRow(this.badge.square);
    const d = document.createElement('div');
    d.className = 'badge';
    d.style.left = `calc(${(c + 1) * 12.5}% - 3.9%)`;
    d.style.top = `calc(${r * 12.5}% - 1.6%)`;
    d.innerHTML = svg;
    this.badgeLayer.appendChild(d);
  }

  // ------------------------------------------------------------ keyboard
  _say(text) { this.spoken.textContent = text; }

  _describe(sq) {
    const p = this.pieces.get(sq)?.dataset.p;
    return `${sq}, ${p ? `${p[0] === 'w' ? 'white' : 'black'} ${PIECE_WORD[p[1]]}` : 'empty'}`;
  }

  _key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.promo) {
      if (e.key === 'Escape') { this._closePromo(); this.el.focus(); }
      e.stopPropagation();
      return;
    }
    if (!this.keys) return;
    const enter = e.key === 'Enter' || e.key === ' ';
    const step = STEP[e.key];
    if (step) {
      const [c, r] = this._colRow(this.keySq);
      this.keySq = this._sqFromColRow(c + step[0], r + step[1]) ?? this.keySq;
      const canGo = this.selected && this._movesFrom(this.selected).some((m) => m.to === this.keySq);
      this._say(this._describe(this.keySq) + (canGo ? ', can move here' : ''));
      this._applySquareClasses();
    } else if (enter && this.drawing) this._drawWithKeys(this.keySq, inkFor(e));
    else if (enter) this._pick(this.keySq);
    else if (e.key === 'Escape' && this.selected) { this.selected = null; this._applySquareClasses(); this._renderHints(); this._say('Let go'); }
    else if (e.key === 'Escape' && this.sketch) { this._setSketch(null); this._say('Arrow dropped'); }
    else if (e.key === 'Escape' && this.hasDrawings) { this.clearDrawings(); this._say('Drawings cleared'); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  /** Enter in draw mode: once to start, then on the same square to highlight it or on another
   *  for an arrow. */
  _drawWithKeys(sq, color) {
    if (!this.sketch) {
      this._setSketch({ from: sq, to: sq, color });
      this._say(`Drawing from ${sq}. Enter again highlights it; Enter on another square draws an arrow.`);
      return;
    }
    const { from } = this.sketch;
    const added = this._draw({ from, to: sq, color: this.sketch.color });
    const what = from === sq ? `Highlight on ${sq}` : `Arrow from ${from} to ${sq}`;
    this._say(`${what} ${added ? 'added' : 'removed'}`);
  }

  /** Enter on a square: move the picked-up piece there, or pick up the piece on it. */
  _pick(sq) {
    const from = this.selected;
    if (from && this._movesFrom(from).some((m) => m.to === sq)) {
      const what = this._describe(from).split(', ')[1];
      this._tryMove(from, sq, false);
      if (this.promo) this.promo.wrap.querySelector('button').focus();
      else this._say(`${what} to ${sq}`);
      return;
    }
    const n = sq === from ? 0 : new Set(this._movesFrom(sq).map((m) => m.to)).size;
    this.selected = n ? sq : null;
    this._applySquareClasses();
    this._renderHints();
    this._say(n ? `Picked up ${this._describe(sq)}. ${n} ${n === 1 ? 'square' : 'squares'} to go to.`
      : sq === from ? 'Let go' : `${this._describe(sq)}, can't move`);
  }

  // ------------------------------------------------------------ interaction
  _down(e) {
    if (this.promo) return;
    const sq = this._sqAtPoint(e.clientX, e.clientY);
    if (!sq) return;
    // Ctrl + click is the right button on a Mac.
    if (e.button === 2 || (e.button === 0 && (this.drawing || e.ctrlKey))) {
      if (this.sketch?.pointerId !== undefined) return;          // a second finger
      e.preventDefault();
      this._cancelDrag();
      this._setSketch({ from: sq, to: sq, color: inkFor(e), pointerId: e.pointerId });
      try { this.el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      return;
    }
    if (e.button !== undefined && e.button !== 0) return;
    this.clearDrawings();
    if (!this.legal) return;
    e.preventDefault();

    if (this.selected && sq !== this.selected && this._movesFrom(this.selected).some((m) => m.to === sq)) {
      this._tryMove(this.selected, sq, false);
      return;
    }
    if (this._movesFrom(sq).length) {
      const wasSelected = this.selected === sq;
      this.selected = sq;
      this._applySquareClasses();
      this._renderHints();
      const el = this.pieces.get(sq);
      const rect = this.el.getBoundingClientRect();
      this.drag = { from: sq, el, startX: e.clientX, startY: e.clientY, rect, moved: false, wasSelected, pointerId: e.pointerId };
      try { this.el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      return;
    }
    this.selected = null;
    this._applySquareClasses();
    this._renderHints();
  }

  _move(e) {
    if (this.sketch && this.sketch.pointerId === e.pointerId) {
      const to = this._sqAtPoint(e.clientX, e.clientY);          // null off the board: let go to cancel
      if (to !== this.sketch.to) this._setSketch({ ...this.sketch, to });
      return;
    }
    const d = this.drag;
    if (!d || !d.el) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
    if (!d.moved) {
      d.moved = true;
      d.rect = this.el.getBoundingClientRect();
      d.el.classList.add('dragging');
      d.el.style.transition = 'none';
    }
    const size = d.rect.width / 8;
    const x = e.clientX - d.rect.left - size / 2;
    const y = e.clientY - d.rect.top - size / 2;
    d.el.style.transform = `translate(${x}px, ${y}px)`;
    const over = this._sqAtPoint(e.clientX, e.clientY);
    if (over !== d.over) {
      if (d.over) this.sqEls.get(d.over)?.classList.remove('hover');
      d.over = over;
      if (over && this._movesFrom(d.from).some((m) => m.to === over)) this.sqEls.get(over)?.classList.add('hover');
    }
  }

  _up(e) {
    if (this.sketch && this.sketch.pointerId === e.pointerId) {
      if (this.sketch.to) this._draw(this.sketch); else this._setSketch(null);
      return;
    }
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    try { this.el.releasePointerCapture(d.pointerId); } catch { /* ignore */ }
    if (d.over) this.sqEls.get(d.over)?.classList.remove('hover');
    if (d.moved) {
      d.el.classList.remove('dragging');
      const to = this._sqAtPoint(e.clientX, e.clientY);
      if (to && to !== d.from && this._movesFrom(d.from).some((m) => m.to === to)) {
        this._tryMove(d.from, to, true);
        return;
      }
      d.el.style.transition = 'transform 120ms ease';
      this._place(d.el, d.from);
      return;
    }
    if (d.wasSelected) {                       // second click on the same piece: deselect
      this.selected = null;
      this._applySquareClasses();
      this._renderHints();
    }
  }

  _cancelDrag() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (d.over) this.sqEls.get(d.over)?.classList.remove('hover');
    if (d.el) { d.el.classList.remove('dragging'); d.el.style.transition = 'none'; this._place(d.el, d.from); }
  }

  _tryMove(from, to, dragged) {
    const cands = this._movesFrom(from).filter((m) => m.to === to);
    if (!cands.length) return;
    if (cands.length > 1 || cands[0].promotion) {
      if (dragged) { const el = this.pieces.get(from); if (el) { el.style.transition = 'none'; this._place(el, to); } }
      this._openPromo(from, to, cands, dragged);
      return;
    }
    this.selected = null;
    this._renderHints();
    this.onMove(cands[0], { dragged });
  }

  _openPromo(from, to, cands, dragged) {
    this._closePromo();
    const color = this.fen && this.fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const [c, r] = this._colRow(to);
    const down = r === 0;  // promoting at the top edge → list goes down
    const wrap = document.createElement('div');
    wrap.className = 'promo-backdrop';
    const col = document.createElement('div');
    col.className = 'promo-col';
    col.style.left = `${c * 12.5}%`;
    col.style.top = down ? '0' : `${(r - 3) * 12.5}%`;
    const order = down ? PROMO_ORDER : [...PROMO_ORDER].reverse();
    for (const p of order) {
      const m = cands.find((x) => x.promotion === p);
      if (!m) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'promo-opt';
      b.ariaLabel = `Promote to ${PIECE_WORD[p.toUpperCase()]}`;
      b.title = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[p];
      b.style.backgroundImage = `url("${pieceUrl(color + p.toUpperCase(), this.pieceSet)}")`;
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this._closePromo(true);
        this.selected = null;
        this._renderHints();
        this.onMove(m, { dragged });
        if (e.detail === 0) this.el.focus();        // chosen with the keyboard
      });
      col.appendChild(b);
    }
    wrap.appendChild(col);
    wrap.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this._closePromo(); });
    this.el.appendChild(wrap);
    this.promo = { wrap, from, to };
  }

  _closePromo(chosen = false) {
    if (!this.promo) return;
    const { wrap, from } = this.promo;
    this.promo = null;
    wrap.remove();
    if (!chosen) {
      const el = this.pieces.get(from);
      if (el) { el.style.transition = 'none'; this._place(el, from); }
    }
  }
}
