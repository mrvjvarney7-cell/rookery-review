// reactions.js - Rookie's animated reactions to brilliant, great, mistaken and blundered moves.
// The board's part (square effects, jolt) lives in BoardView.react(); this drives Rookie.

import { icon, CLASS_COLORS } from './icons.js';
import { playSound } from './sounds.js';
import { reactionsOn } from './themes.js';

export const REACT_CLASSES = new Set(['brilliant', 'great', 'mistake', 'blunder']);

/** Animate Rookie (the .coach-id element) for a move class. */
export function reactRookie(el, cls) {
  if (!el || !REACT_CLASSES.has(cls) || !reactionsOn()) return;
  for (const c of [...el.classList]) if (c.startsWith('react')) el.classList.remove(c);
  el.querySelectorAll('.rk-fx').forEach((n) => n.remove());
  void el.offsetWidth;                                   // restart the animation
  el.style.setProperty('--rc', CLASS_COLORS[cls] || '#fff');
  el.classList.add('react', `react-${cls}`);
  const fx = document.createElement('div');
  fx.className = 'rk-fx';
  let html = `<span class="rk-pop">${icon(cls, 24)}</span>`;
  if (cls === 'brilliant' || cls === 'great') {
    const n = cls === 'brilliant' ? 10 : 5;
    for (let i = 0; i < n; i++) html += `<span class="rk-spark" style="--a:${Math.round((360 / n) * i - 90)}deg;--delay:${(i % 3) * 50}ms">✦</span>`;
  }
  fx.innerHTML = html;
  el.appendChild(fx);
  clearTimeout(el._reactTimer);
  el._reactTimer = setTimeout(() => {
    el.classList.remove('react', `react-${cls}`);
    fx.remove();
  }, 1800);
}

/** Full reaction: Rookie, the board square and a sound. */
export function react(cls, { rookieEl, board, square, sound = true } = {}) {
  if (!REACT_CLASSES.has(cls) || !reactionsOn()) return false;
  // With "reduce motion" on, CSS keeps only the gentle parts (no shaking, hopping or jolt).
  reactRookie(rookieEl, cls);
  if (board && square) board.react(cls, square, CLASS_COLORS[cls]);
  if (sound) setTimeout(() => playSound(cls), 140);
  return true;
}
