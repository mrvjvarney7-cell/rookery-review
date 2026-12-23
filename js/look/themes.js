// themes.js - board themes, piece sets, app colours, backgrounds and the reactions switch, chosen in the
// Themes menu and remembered with the other settings (settings.js).
//
//   initThemes(buttonEl, { onPieceSet(set) })   applies the saved choice, wires the Themes
//                                               button's menu and reports the piece set to use

import { BACKDROPS } from './backdrops.js';
import { PIECE_SETS, DEFAULT_SET, pieceUrl, preloadSet } from './pieces.js';
import { getSettings, setSettings, SETTING_DEFAULTS } from './settings.js';

export const BOARD_THEMES = {
  plum:     { name: 'Plum',     light: '#efe6d8', dark: '#8c7096', hl: 'rgba(240, 176, 48, .55)' },
  brown:    { name: 'Brown',    light: '#f0d9b5', dark: '#b58863', hl: 'rgba(205, 210, 106, .75)' },
  walnut:   { name: 'Walnut',   light: '#e6c99f', dark: '#8b5a3c', hl: 'rgba(222, 214, 92, .7)' },
  blue:     { name: 'Blue',     light: '#dee3e6', dark: '#8ca2ad', hl: 'rgba(155, 199, 0, .45)' },
  ice:      { name: 'Ice',      light: '#e9f1f7', dark: '#7fa3c4', hl: 'rgba(120, 210, 255, .5)' },
  purple:   { name: 'Purple',   light: '#e8e1f3', dark: '#8877b7', hl: 'rgba(255, 228, 92, .55)' },
  coral:    { name: 'Coral',    light: '#f3e4d4', dark: '#d1806b', hl: 'rgba(255, 236, 120, .6)' },
  slate:    { name: 'Slate',    light: '#d9dde1', dark: '#7d8796', hl: 'rgba(255, 236, 90, .5)' },
  night:    { name: 'Night',    light: '#9fa8b4', dark: '#4a5568', hl: 'rgba(227, 166, 59, .55)' },
  tourney:  { name: 'Tournament', light: '#f4f1e8', dark: '#3f7a54', hl: 'rgba(255, 255, 80, .45)' },
};

export const APP_THEMES = {
  dark:     { name: 'Plum',     bg: '#26222f', panel: '#1d1a25', panel2: '#15131b', panel3: '#37324a' },
  midnight: { name: 'Midnight', bg: '#1c2130', panel: '#161a26', panel2: '#11141d', panel3: '#283043' },
  graphite: { name: 'Graphite', bg: '#2a2a2a', panel: '#202020', panel2: '#191919', panel3: '#353535' },
  forest:   { name: 'Forest',   bg: '#1f2a22', panel: '#18211b', panel2: '#131a15', panel3: '#2a382e' },
};

/** The settings this menu chooses; Reset puts only these back. */
const MENU_KEYS = ['board', 'set', 'app', 'backdrop', 'reactions', 'shortcuts'];

/** Relative luminance of '#rrggbb' (WCAG). */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Black or white, whichever is easier to read on `hex`. */
export const inkOn = (hex) => (luminance(hex) > 0.179 ? '#000' : '#fff');

/** Colours of the chosen board and app theme, and the piece set for `onPieceSet`. */
function applyTheme(s, onPieceSet) {
  const root = document.documentElement.style;
  const b = BOARD_THEMES[s.board] || BOARD_THEMES.plum;
  root.setProperty('--light-sq', b.light);
  root.setProperty('--dark-sq', b.dark);
  root.setProperty('--hl', b.hl);
  root.setProperty('--coord-light', inkOn(b.light));
  root.setProperty('--coord-dark', inkOn(b.dark));
  const a = APP_THEMES[s.app] || APP_THEMES.dark;
  root.setProperty('--bg', a.bg);
  root.setProperty('--panel', a.panel);
  root.setProperty('--panel-2', a.panel2);
  root.setProperty('--panel-3', a.panel3);
  root.setProperty('--backdrop', (BACKDROPS[s.backdrop] || BACKDROPS.plain).css);
  const set = PIECE_SETS[s.set] ? s.set : DEFAULT_SET;   // older saved designs fall back
  preloadSet(set);
  onPieceSet(set);
}

function buildMenu(menu) {
  const boardItems = Object.entries(BOARD_THEMES).map(([k, t]) => `
    <button type="button" class="th-opt th-board" data-kind="board" data-key="${k}" title="${t.name}">
      <span class="th-sw" style="--l:${t.light};--d:${t.dark}"><i></i><i></i><i></i><i></i></span>
      <span class="th-name">${t.name}</span>
    </button>`).join('');
  const setItems = (group) => Object.entries(PIECE_SETS).filter(([, t]) => t.group === group).map(([k, t]) => `
    <button type="button" class="th-opt th-pieces" data-kind="set" data-key="${k}" title="${t.name} by ${t.author}">
      <span class="th-pc"><img alt="" src="${pieceUrl('wN', k)}"><img alt="" src="${pieceUrl('bQ', k)}"></span>
      <span class="th-name">${t.name}</span>
    </button>`).join('');
  const appItems = Object.entries(APP_THEMES).map(([k, t]) => `
    <button type="button" class="th-opt th-app" data-kind="app" data-key="${k}" title="${t.name}">
      <span class="th-app-sw" style="--a:${t.bg};--b:${t.panel3}"></span>
      <span class="th-name">${t.name}</span>
    </button>`).join('');
  const backdropItems = Object.entries(BACKDROPS).map(([k, t]) => `
    <button type="button" class="th-opt th-backdrop" data-kind="backdrop" data-key="${k}" title="${t.name}">
      <span class="th-bd"><i></i></span>
      <span class="th-name">${t.name}</span>
    </button>`).join('');
  menu.innerHTML = `
    <div class="th-head">Themes<button type="button" class="th-reset" data-reset>Reset</button></div>
    <div class="th-sec">Board</div><div class="th-grid">${boardItems}</div>
    <div class="th-sec">Pieces · traditional</div><div class="th-grid th-grid-4">${setItems('traditional')}</div>
    <div class="th-sec">Pieces · other styles</div><div class="th-grid th-grid-4">${setItems('other')}</div>
    <div class="th-credit">Piece sets by their artists, via the Lichess project. <a href="credits.html" target="_blank" rel="noopener">Credits &amp; licences</a></div>
    <div class="th-sec">Colour</div><div class="th-grid th-grid-4">${appItems}</div>
    <div class="th-sec">Background</div><div class="th-grid th-grid-4">${backdropItems}</div>
    <div class="th-sec">Reactions to big moves</div><div class="th-grid th-grid-2">
      <button type="button" class="th-opt th-toggle" data-kind="reactions" data-key="on"><span class="th-name">Animated</span></button>
      <button type="button" class="th-opt th-toggle" data-kind="reactions" data-key="off"><span class="th-name">Off</span></button>
    </div>
    <div class="th-sec">Letter shortcuts (D, F, M, E)</div><div class="th-grid th-grid-2">
      <button type="button" class="th-opt th-toggle" data-kind="shortcuts" data-key="on"><span class="th-name">On</span></button>
      <button type="button" class="th-opt th-toggle" data-kind="shortcuts" data-key="off"><span class="th-name">Off</span></button>
    </div>`;
  for (const el of menu.querySelectorAll('.th-backdrop')) el.querySelector('i').style.background = BACKDROPS[el.dataset.key].css;
}

function markActive(menu, s) {
  menu.querySelectorAll('.th-opt').forEach((b) => {
    const on = s[b.dataset.kind] === b.dataset.key;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

export function initThemes(button, { onPieceSet }) {
  applyTheme(getSettings(), onPieceSet);
  const menu = document.createElement('div');
  menu.className = 'theme-menu';
  menu.hidden = true;
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Themes');
  buildMenu(menu);
  markActive(menu, getSettings());
  button.after(menu);               // next in the tab order after its button

  const place = () => {
    const r = button.getBoundingClientRect();
    menu.style.top = `${r.bottom + 8}px`;
    menu.style.right = `${Math.max(8, document.documentElement.clientWidth - r.right)}px`;
  };
  const close = () => { menu.hidden = true; button.setAttribute('aria-expanded', 'false'); };
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu.hidden) { place(); menu.hidden = false; button.setAttribute('aria-expanded', 'true'); if (e.detail === 0) menu.querySelector('button').focus(); }
    else close();
  });
  menu.addEventListener('click', (e) => {
    e.stopPropagation();
    let patch;
    if (e.target.closest('[data-reset]')) patch = Object.fromEntries(MENU_KEYS.map((k) => [k, SETTING_DEFAULTS[k]]));
    else {
      const opt = e.target.closest('.th-opt');
      if (!opt) return;
      patch = { [opt.dataset.kind]: opt.dataset.key };
    }
    const s = setSettings(patch);
    applyTheme(s, onPieceSet);
    markActive(menu, s);
  });
  document.addEventListener('click', () => { if (!menu.hidden) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { close(); button.focus(); } }, true);
  window.addEventListener('resize', () => { if (!menu.hidden) place(); });
}
