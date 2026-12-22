// graph.js - evaluation graph on a HiDPI canvas.
//
//   const g = new EvalGraph(container, { onSeek(index) {}, label(index) -> {title, value} });
//   g.setData([winPct | null, ...]);   // White win% per position (0..N), nulls = not yet known
//   g.setMarkers([{index, cls}]);       // coloured dots
//   g.setCursor(index | null);

import { CLASS_COLORS } from './icons.js';

const DARK = '#3a3835';
const LIGHT = '#eeedeb';
const MID = 'rgba(140,138,135,.55)';

export class EvalGraph {
  constructor(container, { onSeek, label } = {}) {
    this.container = container;
    this.onSeek = onSeek || (() => {});
    this.label = label || (() => null);
    this.values = [];
    this.markers = [];
    this.cursor = null;
    this.hover = null;

    container.classList.add('graph');
    container.innerHTML = '';
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Evaluation graph. The Moves tab lists the same moves.');
    this.tip = document.createElement('div');
    this.tip.className = 'graph-tip';
    this.tip.hidden = true;
    container.append(this.canvas, this.tip);
    this.ctx = this.canvas.getContext('2d');

    this._down = false;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.values.length) return;
      this._down = true;
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      this._seekAt(e);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.values.length) return;
      if (this._down) this._seekAt(e);
      this._hoverAt(e);
    });
    const end = () => { this._down = false; };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('pointerleave', () => { this.hover = null; this.tip.hidden = true; this.draw(); });

    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.draw());
      this._ro.observe(container);
    }
    window.addEventListener('resize', () => this.draw());
  }

  setData(values) { this.values = values ? values.slice() : []; this.draw(); }
  setMarkers(markers) { this.markers = markers || []; this.draw(); }
  setCursor(i) { this.cursor = i; this.draw(); }

  _x(i, w) {
    const n = this.values.length;
    if (n <= 1) return w / 2;
    return (i / (n - 1)) * w;
  }
  _y(v, h) {
    const pad = 2;
    return pad + (1 - Math.max(0, Math.min(100, v)) / 100) * (h - 2 * pad);
  }

  _indexAt(e) {
    const r = this.canvas.getBoundingClientRect();
    const n = this.values.length;
    if (n <= 1) return 0;
    const t = (e.clientX - r.left) / r.width;
    return Math.max(0, Math.min(n - 1, Math.round(t * (n - 1))));
  }

  _seekAt(e) {
    const i = this._indexAt(e);
    if (this.values[i] == null) return;
    this.onSeek(i);
  }

  _hoverAt(e) {
    const i = this._indexAt(e);
    if (this.values[i] == null) { this.hover = null; this.tip.hidden = true; this.draw(); return; }
    this.hover = i;
    const info = this.label(i);
    if (info) {
      this.tip.innerHTML = `<span class="graph-tip-title"></span><span class="graph-tip-val"></span>`;
      this.tip.firstChild.textContent = info.title || '';
      this.tip.lastChild.textContent = info.value || '';
      this.tip.hidden = false;
      const w = this.canvas.clientWidth;
      const x = this._x(i, w);
      const tw = this.tip.offsetWidth;
      this.tip.style.left = `${Math.max(0, Math.min(w - tw, x - tw / 2))}px`;
    }
    this.draw();
  }

  draw() {
    const cvs = this.canvas;
    const w = cvs.clientWidth, h = cvs.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    if (cvs.width !== Math.round(w * dpr) || cvs.height !== Math.round(h * dpr)) {
      cvs.width = Math.round(w * dpr);
      cvs.height = Math.round(h * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = DARK;
    ctx.fillRect(0, 0, w, h);

    const v = this.values;
    const n = v.length;
    // white area, one polygon per run of known values
    ctx.fillStyle = LIGHT;
    let i = 0;
    while (i < n) {
      if (v[i] == null) { i++; continue; }
      let j = i;
      while (j + 1 < n && v[j + 1] != null) j++;
      ctx.beginPath();
      if (n === 1) {
        ctx.moveTo(0, h);
        ctx.lineTo(0, this._y(v[0], h));
        ctx.lineTo(w, this._y(v[0], h));
        ctx.lineTo(w, h);
      } else {
        ctx.moveTo(this._x(i, w), h);
        for (let k = i; k <= j; k++) ctx.lineTo(this._x(k, w), this._y(v[k], h));
        ctx.lineTo(this._x(j, w), h);
      }
      ctx.closePath();
      ctx.fill();
      i = j + 1;
    }

    // mid line
    ctx.strokeStyle = MID;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(h / 2) + 0.5);
    ctx.lineTo(w, Math.round(h / 2) + 0.5);
    ctx.stroke();

    // hover line
    if (this.hover != null && this.hover !== this.cursor) {
      const x = Math.round(this._x(this.hover, w)) + 0.5;
      ctx.strokeStyle = 'rgba(129,182,76,.55)';
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }

    // cursor
    if (this.cursor != null && n) {
      const x = Math.round(this._x(Math.min(this.cursor, n - 1), w)) + 0.5;
      ctx.strokeStyle = '#81b64c';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }

    // markers
    for (const m of this.markers) {
      const val = v[m.index];
      if (val == null) continue;
      const x = this._x(m.index, w), y = this._y(val, h);
      const r = m.index === this.cursor ? 4.6 : 3.6;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = CLASS_COLORS[m.cls] || '#fff';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(20,20,20,.75)';
      ctx.stroke();
    }

    // cursor point
    if (this.cursor != null && v[this.cursor] != null) {
      const x = this._x(this.cursor, w), y = this._y(v[this.cursor], h);
      if (!this.markers.some((m) => m.index === this.cursor)) {
        ctx.beginPath();
        ctx.arc(x, y, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = '#81b64c';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(20,20,20,.75)';
        ctx.stroke();
      }
    }
  }
}
