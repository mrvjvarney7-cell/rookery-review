// dom.js - small page helpers shared by the views: lookup, escaping, toasts, score chips,
// and keeping the desktop layout inside the window.

import { uiIcon } from '../look/icons.js';
import { winPct, formatScore } from '../engine/score.js';

export const $ = (id) => document.getElementById(id);

/** Escape text for use inside HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const errMsg = (e) => (e && (e.message || String(e))) || 'Something went wrong.';

let lastToast = { msg: '', t: 0 };
/** A dismissable message in the corner; the same message is not repeated within 4 s. */
export function toast(msg, kind = 'error') {
  const now = Date.now();
  if (msg === lastToast.msg && now - lastToast.t < 4000) return;
  lastToast = { msg, t: now };
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `<span class="toast-msg"></span><button type="button" class="toast-x" aria-label="Dismiss">${uiIcon('close', 14)}</button>`;
  el.querySelector('.toast-msg').textContent = msg;
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 200); };
  el.querySelector('.toast-x').addEventListener('click', close);
  $('toasts').appendChild(el);
  setTimeout(close, kind === 'error' ? 7000 : 4000);
}

/** A score as a small light or dark chip ("+1.25"); "…" while there is none. */
export function chip(score) {
  if (!score) return '<span class="eval-chip">…</span>';
  return `<span class="eval-chip ${winPct(score) >= 50 ? 'w' : 'b'}">${esc(formatScore(score))}</span>`;
}

/** Stacked layout: scroll so `el` starts right under the board, where both can be seen. Does
 *  nothing on wide screens, where the panel is beside the board. */
export function showUnderBoard(el) {
  if (window.innerWidth >= 1000 || el.hidden) return;
  const board = document.querySelector('.board-col');
  const pinned = getComputedStyle(board).position === 'sticky';
  const top = pinned ? el.getBoundingClientRect().top - board.offsetHeight - 8 : board.getBoundingClientRect().top;
  window.scrollBy(0, Math.round(top));
}

/** Desktop layout: the board size comes from a CSS formula, but fonts, zoom and display
 *  scaling make the real page a few pixels taller in some browsers, which shows a useless
 *  scrollbar. Measure the overflow and shrink the board by exactly that much (CSS --fit). */
export function keepLayoutInWindow() {
  const fit = () => {
    const root = document.documentElement;
    root.style.setProperty('--fit', '0px');
    if (window.innerWidth < 1000) return;                 // stacked mobile layout scrolls by design
    const over = Math.ceil(root.scrollHeight - window.innerHeight);
    if (over > 0) root.style.setProperty('--fit', `${over + 1}px`);
  };
  let timer = null;
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(fit, 60); });
  window.addEventListener('load', fit);
  document.fonts?.ready.then(fit);
  fit();
}
