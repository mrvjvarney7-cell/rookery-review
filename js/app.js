// app.js - Rookery Review's entry point: creates the board and graph, wires the page's
// controls to the views, and shows the start screen.
//
//   ui/state.js      the state object S, the engines, the board and graph
//   ui/position.js   pure helpers over S (shown position, side line, scores)
//   ui/nav.js        render() and moving around the game
//   ui/reviewRun.js  start screen, running and cancelling a review
//   ui/playMode.js   playing a game by hand, each move checked as it is made
//   ui/tv.js         RookieTV: Rookie presents the whole game
//   the other ui/ modules draw one part of the page each; README.md maps the folders

import { BoardView } from './look/board.js';
import { EvalGraph } from './look/graph.js';
import { initThemes } from './look/themes.js';
import { isSoundOn, setSoundOn } from './look/sounds.js';
import { getSetting } from './look/settings.js';
import { formatScore } from './engine/score.js';
import { ENGINE_NAME } from './engine/engine.js';
import { moveLabel } from './chess/words.js';
import { icon, uiIcon, logoSvg, coachSvg, svgUrl } from './look/icons.js';
import { S, stage } from './ui/state.js';
import { totalPlies, scoreAt } from './ui/position.js';
import { goTo, prev, next, backToGame, showLineMove, playMove, playLine, flip, toggleBest, setTab } from './ui/nav.js';
import { startReview, cancelReview, resetToStart, previewInput, renderStartButtons, pickGame, showStart, openFile } from './ui/reviewRun.js';
import { startPlay, takeBack, keepLine } from './ui/playMode.js';
import { startShow, bindTv, pauseShow, togglePlay, skip } from './ui/tv.js';
import { loadGames, tryOtherSite } from './ui/gamesView.js';
import { startRetry, onCoachClick } from './ui/retry.js';
import { scheduleLive, stopLive } from './ui/live.js';
import { bindExplainHover } from './ui/explainView.js';
import { renderPlayers, renderArrows, lineArrow, renderDrawButtons, toggleDrawing } from './ui/boardPanel.js';
import { renderNavState } from './ui/moveList.js';
import { nextOfClass } from './ui/summaryView.js';
import { bindClocks } from './ui/clockView.js';
import { $, keepLayoutInWindow, showUnderBoard } from './ui/dom.js';

function createStage() {
  stage.board = new BoardView($('board'), { onMove: (m, info) => playMove(m, info?.dragged), onDraw: renderDrawButtons });
  stage.graph = new EvalGraph($('graphWrap'), {
    onSeek: (i) => { if (!S.running && S.game) goTo(i); },
    label: (i) => {
      if (!S.game) return null;
      const value = formatScore(scoreAt(S, i));
      if (i === 0) return { title: 'Start position', value };
      const m = S.game.moves[i - 1];
      return { title: `${moveLabel(m.fenBefore, m.color)} ${m.san}`, value };
    },
  });
}

function drawIcons() {
  $('brandLogo').innerHTML = logoSvg(30);
  $('headIcon').innerHTML = icon('best', 22);
  $('favicon').href = svgUrl(logoSvg(32));
  for (const el of document.querySelectorAll('[data-avatar]')) el.innerHTML = coachSvg(52);
  for (const id of ['demoBtn', 'tvBtn']) $(id).insertAdjacentHTML('afterbegin', uiIcon('play', 18));
  for (const el of document.querySelectorAll('[data-engine-name]')) el.textContent = ENGINE_NAME;
  for (const [id, name, size] of [['btnFirst', 'first'], ['btnPrev', 'prev', 26], ['btnNext', 'next', 26], ['btnLast', 'last'],
    ['btnFlip', 'flip'], ['btnBest', 'arrow'], ['btnLines', 'lines'],
    ['tvBack', 'first'], ['tvNext', 'last'], ['tvVoice', 'speaker']]) $(id).innerHTML = uiIcon(name, size);
}

/** Clicks on [data-x] elements inside container `id`: handler(el) for the closest match. */
function onClick(id, selector, handler) {
  $(id).addEventListener('click', (e) => {
    const el = e.target.closest(selector);
    if (el) handler(el);
  });
}

function bindStartScreen() {
  $('startBtn').addEventListener('click', () => startReview());
  $('startTvBtn').addEventListener('click', () => startReview({ tv: true }));
  $('demoBtn').addEventListener('click', () => startReview({ tv: true, sample: true }));
  $('playBtn').addEventListener('click', startPlay);
  $('cancelBtn').addEventListener('click', cancelReview);
  $('btnNew').addEventListener('click', resetToStart);
  $('clearLink').addEventListener('click', () => { $('pgnInput').value = ''; previewInput(); $('pgnInput').focus(); });
  $('fileBtn').addEventListener('click', () => $('pgnFile').click());
  $('pgnFile').addEventListener('change', (e) => { openFile(e.target.files[0]); e.target.value = ''; });
  // A file dropped anywhere on the page: never let the browser leave the site to show it.
  const hasFile = (e) => e.dataTransfer?.types.includes('Files');
  window.addEventListener('dragover', (e) => { if (hasFile(e)) e.preventDefault(); });
  window.addEventListener('drop', (e) => {
    if (!hasFile(e)) return;
    e.preventDefault();
    if (!$('startView').hidden) openFile(e.dataTransfer.files[0]);
  });
  let previewTimer = 0;
  $('pgnInput').addEventListener('input', () => { renderStartButtons(); clearTimeout(previewTimer); previewTimer = setTimeout(previewInput, 250); });
  $('userForm').addEventListener('submit', loadGames);
  onClick('gamesList', '.game-item', (b) => pickGame(parseInt(b.dataset.i, 10)));
  onClick('gamesList', '[data-try]', (b) => tryOtherSite(b.dataset.try));
}

/** A tab the visitor chose; on a stacked layout its contents start right under the board. */
function openTab(tab) {
  setTab(tab);
  if (tab !== 'summary') showUnderBoard($('tabs'));
}

function toggleLines() {
  S.showLines = !S.showLines;
  if (S.showLines && S.review && S.tab !== 'moves') openTab('moves');
  renderNavState();
  scheduleLive();
}

function bindReviewScreen() {
  $('btnFirst').addEventListener('click', () => goTo(0));
  $('btnPrev').addEventListener('click', prev);
  $('btnNext').addEventListener('click', next);
  $('btnLast').addEventListener('click', () => goTo(totalPlies(S)));
  $('btnFlip').addEventListener('click', flip);
  onClick('playerBottom', '[data-flip]', flip);
  onClick('playerBottom', '[data-draw]', toggleDrawing);
  onClick('playerBottom', '[data-clear]', () => stage.board.clearDrawings());
  $('btnBest').addEventListener('click', toggleBest);
  $('btnLines').addEventListener('click', toggleLines);
  onClick('tabs', '.tab', (t) => openTab(t.dataset.tab));
  bindExplainHover();
  $('coachBubble').addEventListener('click', (e) => {
    onCoachClick(e);
    // The bubble was redrawn: keep a keyboard user's place in it.
    if (e.detail === 0 && document.activeElement === document.body) $('coachBubble').querySelector('button')?.focus();
  });
  $('rookieNotes').addEventListener('click', (e) => {
    const r = e.target.closest('[data-retry]');
    const g = e.target.closest('[data-ply]');
    if (r) startRetry(parseInt(r.dataset.retry, 10));
    else if (g) goTo(parseInt(g.dataset.ply, 10));
  });
  bindClocks(goTo);
  onClick('retryStart', '[data-retry]', (b) => startRetry(parseInt(b.dataset.retry, 10)));
  $('reviewMovesBtn').addEventListener('click', () => { setTab('moves'); goTo(S.ply || 1); });
  $('tvBtn').addEventListener('click', () => startShow());
  onClick('moveList', '.mcell[data-ply]', (c) => goTo(parseInt(c.dataset.ply, 10)));
  onClick('classTable', '.ccount', (b) => { const ply = nextOfClass(b.dataset.cls, b.dataset.color); if (ply) goTo(ply); });
  onClick('variation', '[data-act="back"]', backToGame);
  onClick('variation', '[data-act="keep"]', keepLine);
  $('takeBackBtn').addEventListener('click', takeBack);
  onClick('variation', '.vmove', (b) => showLineMove(parseInt(b.dataset.vidx, 10)));

  const lines = $('engineLines');
  onClick('engineLines', '.pvm', (m) => playLine(parseInt(m.dataset.line, 10), parseInt(m.dataset.k, 10)));
  const setHover = (arrow) => {
    if (JSON.stringify(arrow) !== JSON.stringify(S.hoverArrow)) { S.hoverArrow = arrow; renderArrows(); }
  };
  lines.addEventListener('mouseover', (e) => {
    const row = e.target.closest('.eline[data-line]');
    setHover(row ? lineArrow(parseInt(row.dataset.line, 10)) : null);
  });
  lines.addEventListener('mouseleave', () => setHover(null));
}

function bindSound() {
  const btn = $('soundBtn');
  const draw = () => {
    const on = isSoundOn();
    btn.classList.toggle('off', !on);
    btn.title = on ? 'Move sounds on (M)' : 'Move sounds off (M)';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  };
  btn.addEventListener('click', () => { setSoundOn(!isSoundOn()); draw(); });
  draw();
}

/** Keyboard: D draw, F flip, M sound, E explain, arrows / Home / End move, space best-move arrow. */
function onKey(e) {
  const t = e.target;
  if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const letters = getSetting('shortcuts') !== 'off';
  if (key.length === 1 && key !== ' ' && !letters) return;
  if (key === ' ' && t?.closest?.('button, a')) return;       // space presses the focused button
  if (key === 'd') { toggleDrawing(); return; }
  if (key === 'f') { flip(); return; }
  if (key === 'm') { $('soundBtn').click(); return; }
  if (S.show) {
    const act = { ' ': togglePlay, ArrowLeft: () => skip(-1), ArrowRight: () => skip(1) }[key];
    if (act) { e.preventDefault(); act(); }
    return;
  }
  const reviewing = S.game && !$('runView').hidden;
  if (key === 'e' && reviewing && S.review && !S.running) { setTab(S.tab === 'explain' ? 'moves' : 'explain'); return; }
  if (!reviewing) return;
  const action = {
    ArrowLeft: prev,
    ArrowRight: next,
    ArrowUp: () => { if (!S.running) goTo(0); },
    Home: () => { if (!S.running) goTo(0); },
    ArrowDown: () => { if (!S.running) goTo(totalPlies(S)); },
    End: () => { if (!S.running) goTo(totalPlies(S)); },
    ' ': toggleBest,
  }[key];
  if (action) { e.preventDefault(); action(); }
}

function boot() {
  keepLayoutInWindow();
  createStage();
  initThemes($('themeBtn'), { onPieceSet: (set) => { stage.board.setPieceSet(set); renderPlayers(); } });
  drawIcons();
  bindStartScreen();
  bindReviewScreen();
  bindSound();
  bindTv();
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopLive(); pauseShow(); }
    else if (S.review) scheduleLive();
  });
  showStart();
}

boot();
