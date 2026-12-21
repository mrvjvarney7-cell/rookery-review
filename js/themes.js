// themes.js - board themes, piece sets and app colours, chosen in the Settings menu and
// remembered in localStorage.
//
//   initThemes(buttonEl)   applies the saved choice and wires the gear button's menu

import { PIECE_SETS, DEFAULT_SET, setPieceSet, pieceUrl, preloadSet } from './pieces.js';

export const BOARD_THEMES = {
  green:    { name: 'Green',    light: '#ebecd0', dark: '#739552', hl: 'rgba(255, 255, 51, .5)' },
  brown:    { name: 'Brown',    light: '#f0d9b5', dark: '#b58863', hl: 'rgba(205, 210, 106, .75)' },
  walnut:   { name: 'Walnut',   light: '#e6c99f', dark: '#8b5a3c', hl: 'rgba(222, 214, 92, .7)' },
  blue:     { name: 'Blue',     light: '#dee3e6', dark: '#8ca2ad', hl: 'rgba(155, 199, 0, .45)' },
  ice:      { name: 'Ice',      light: '#e9f1f7', dark: '#7fa3c4', hl: 'rgba(120, 210, 255, .5)' },
  purple:   { name: 'Purple',   light: '#e8e1f3', dark: '#8877b7', hl: 'rgba(255, 228, 92, .55)' },
  coral:    { name: 'Coral',    light: '#f3e4d4', dark: '#d1806b', hl: 'rgba(255, 236, 120, .6)' },
  slate:    { name: 'Slate',    light: '#d9dde1', dark: '#7d8796', hl: 'rgba(255, 236, 90, .5)' },
  night:    { name: 'Night',    light: '#9fa8b4', dark: '#4a5568', hl: 'rgba(129, 182, 76, .6)' },
  tourney:  { name: 'Tournament', light: '#f4f1e8', dark: '#3f7a54', hl: 'rgba(255, 255, 80, .45)' },
};

export const APP_THEMES = {
  dark:     { name: 'Dark',     bg: '#302e2b', panel: '#262522', panel2: '#1f1e1c', panel3: '#3a3835' },
  midnight: { name: 'Midnight', bg: '#1c2130', panel: '#161a26', panel2: '#11141d', panel3: '#283043' },
  graphite: { name: 'Graphite', bg: '#2a2a2a', panel: '#202020', panel2: '#191919', panel3: '#353535' },
  forest:   { name: 'Forest',   bg: '#1f2a22', panel: '#18211b', panel2: '#131a15', panel3: '#2a382e' },
};

const KEY = 'rookery-review-theme';
const DEFAULTS = { board: 'green', set: DEFAULT_SET, app: 'dark', reactions: 'on' };

function load() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { ...DEFAULTS }; }
}
function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }

let state = load();

/** Whether Rookie and the board react to big moves (Themes menu). */
export function reactionsOn() { return state.reactions !== 'off'; }

export function applyTheme(s = state) {
  const root = document.documentElement.style;
  const b = BOARD_THEMES[s.board] || BOARD_THEMES.green;
  root.setProperty('--light-sq', b.light);
  root.setProperty('--dark-sq', b.dark);
  root.setProperty('--hl', b.hl);
  const a = APP_THEMES[s.app] || APP_THEMES.dark;
  root.setProperty('--bg', a.bg);
  root.setProperty('--panel', a.panel);
  root.setProperty('--panel-2', a.panel2);
  root.setProperty('--panel-3', a.panel3);
  setPieceSet(PIECE_SETS[s.set] ? s.set : DEFAULT_SET);   // older saved designs fall back
  preloadSet();
  // Pieces already on the page (board, promotion picker) keep their image: refresh them.
  document.querySelectorAll('.piece[data-p]').forEach((el) => {
    el.style.backgroundImage = `url("${pieceUrl(el.dataset.p)}")`;
  });
  document.dispatchEvent(new CustomEvent('themechange', { detail: { ...s } }));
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
  menu.innerHTML = `
    <div class="th-head">Themes<button type="button" class="th-reset" data-reset>Reset</button></div>
    <div class="th-sec">Board</div><div class="th-grid">${boardItems}</div>
    <div class="th-sec">Pieces · traditional</div><div class="th-grid th-grid-4">${setItems('traditional')}</div>
    <div class="th-sec">Pieces · other styles</div><div class="th-grid th-grid-4">${setItems('other')}</div>
    <div class="th-credit">Piece sets by their artists, via the Lichess project. <a href="credits.html" target="_blank" rel="noopener">Credits &amp; licences</a></div>
    <div class="th-sec">Background</div><div class="th-grid th-grid-4">${appItems}</div>
    <div class="th-sec">Reactions to big moves</div><div class="th-grid th-grid-2">
      <button type="button" class="th-opt th-toggle" data-kind="reactions" data-key="on"><span class="th-name">Animated</span></button>
      <button type="button" class="th-opt th-toggle" data-kind="reactions" data-key="off"><span class="th-name">Off</span></button>
    </div>`;
}

function markActive(menu) {
  menu.querySelectorAll('.th-opt').forEach((b) => {
    b.classList.toggle('active', state[b.dataset.kind] === b.dataset.key);
    b.setAttribute('aria-pressed', state[b.dataset.kind] === b.dataset.key ? 'true' : 'false');
  });
}

export function initThemes(button) {
  applyTheme();
  if (!button) return;
  const menu = document.createElement('div');
  menu.className = 'theme-menu';
  menu.hidden = true;
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Themes');
  buildMenu(menu);
  markActive(menu);
  document.body.appendChild(menu);

  const place = () => {
    const r = button.getBoundingClientRect();
    menu.style.top = `${r.bottom + 8}px`;
    menu.style.right = `${Math.max(8, document.documentElement.clientWidth - r.right)}px`;
  };
  const close = () => { menu.hidden = true; button.setAttribute('aria-expanded', 'false'); };
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu.hidden) { place(); menu.hidden = false; button.setAttribute('aria-expanded', 'true'); }
    else close();
  });
  menu.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target.closest('[data-reset]')) { state = { ...DEFAULTS }; }
    else {
      const opt = e.target.closest('.th-opt');
      if (!opt) return;
      state = { ...state, [opt.dataset.kind]: opt.dataset.key };
    }
    save(state);
    applyTheme();
    markActive(menu);
  });
  document.addEventListener('click', () => { if (!menu.hidden) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { close(); button.focus(); } }, true);
  window.addEventListener('resize', () => { if (!menu.hidden) place(); });
}
