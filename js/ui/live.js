// live.js - Stockfish's live lines for the shown position (Moves tab, side lines, Explain tab)
// and the engine status in the header.

import { S, engines } from './state.js';
import { progressFraction } from '../engine/engines.js';
import { ENGINE_NAME } from '../engine/engine.js';
import { uiIcon } from '../look/icons.js';
import { SIDE, numberedLine } from '../chess/words.js';
import { currentFen, isExploring, scoreAt, terminalAt } from './position.js';
import { retryInProgress } from './retry.js';
import { renderEvalBar, renderArrows } from './boardPanel.js';
import { renderCoach } from './coach.js';
import { renderExplain } from './explainView.js';
import { $, esc, chip, toast, errMsg } from './dom.js';

const LIVE_DEPTH = 24;

export function setEngineStatus(state, text) {
  $('engineStatus').dataset.state = state;
  $('engineStatusText').textContent = text;
}

/** Status text while the engine downloads: "Loading Stockfish 19… 40%". */
export function loadingText(d) {
  const f = progressFraction(d);
  return f != null ? `Loading ${ENGINE_NAME}… ${Math.round(f * 100)}%` : `Loading ${ENGINE_NAME}…`;
}

function needLive() {
  if (!S.review || S.running || document.hidden || retryInProgress()) return false;
  if (isExploring(S) || S.tab === 'explain') return true;
  return S.showLines && S.tab === 'moves';
}

export function stopLive() {
  clearTimeout(S.liveTimer);
  if (S.liveCtrl) { S.liveCtrl.abort(); S.liveCtrl = null; }
}

/** Analyse the shown position if a view needs it. A search already running or finished on the
 *  same position is kept. */
export function scheduleLive() {
  const fen = currentFen(S);
  const wanted = needLive() && !terminalAt(fen);
  if (wanted && S.live?.fen === fen && (S.liveCtrl || S.live.done)) { renderEngineLines(); return; }
  stopLive();
  if (S.live && (S.live.fen !== fen || !S.live.done)) S.live = null;
  renderEngineLines();
  if (wanted) S.liveTimer = setTimeout(() => startLive(fen), 120);
}

async function startLive(fen) {
  const ctrl = new AbortController();
  S.liveCtrl = ctrl;
  S.live = { fen, depth: 0, lines: [], nps: 0, done: false };
  renderEngineLines();
  try {
    const eng = await engines.get('live', (d) => setEngineStatus('loading', loadingText(d)));
    if (S.liveCtrl !== ctrl) return;
    setEngineStatus('busy', `${engines.label} thinking`);
    const onInfo = (info) => {
      if (S.liveCtrl !== ctrl) return;
      const merged = S.live.lines.slice();
      for (const l of info.lines) merged[(l.multipv || 1) - 1] = l;
      S.live = { ...S.live, depth: info.depth || S.live.depth, nps: info.nps || 0, lines: merged.filter(Boolean) };
      onLiveUpdate();
    };
    const final = await eng.analyse(fen, { depth: LIVE_DEPTH, multipv: 3, onInfo, signal: ctrl.signal });
    if (S.liveCtrl !== ctrl) return;
    S.liveCtrl = null;
    S.live = { ...S.live, lines: final.length ? final : S.live.lines, depth: final[0]?.depth || S.live.depth, done: true };
    setEngineStatus('ready', `${engines.label} ready`);
    onLiveUpdate();
  } catch (e) {
    // A search that was cancelled or replaced by a newer one is not an engine failure.
    if (e.name === 'AbortError' || S.liveCtrl !== ctrl) return;
    S.liveCtrl = null;
    console.error(e);
    setEngineStatus('error', 'Engine error');
    toast(`Engine lines unavailable: ${errMsg(e)}`);
  }
}

function onLiveUpdate() {
  renderEngineLines();
  renderExplain();
  if (isExploring(S)) { renderEvalBar(); renderCoach(); renderArrows(); }
  else if (!scoreAt(S, S.ply)) renderEvalBar();
}

function linesBody(fen, live) {
  const term = terminalAt(fen);
  if (term) return `<div class="eline muted">${term.mate === 0 ? `Checkmate · ${SIDE[term.winner]} wins` : 'Stalemate · draw'}</div>`;
  if (!live?.lines.length) return '<div class="eline muted"><span class="spinner"></span>Calculating…</div>';
  return live.lines.slice(0, 3).map((l, i) => {
    const sans = l.pvSan?.length ? l.pvSan : l.pv;
    const moves = numberedLine(fen, sans.slice(0, 16)).map(({ num, san }, k) =>
      `${num ? `<span class="pvnum">${num}</span>` : ''}<span class="pvm" data-line="${i}" data-k="${k}">${esc(san)}</span>`).join(' ');
    return `<div class="eline" data-line="${i}">${chip(l.score)}<span class="pv">${moves}</span></div>`;
  }).join('');
}

export function renderEngineLines() {
  const el = $('engineLines');
  const show = !!(S.showLines && S.review && !S.running);
  el.hidden = !show;
  if (!show) { el.innerHTML = ''; return; }
  if (retryInProgress()) { el.innerHTML = '<div class="eline muted">Engine lines are hidden while you look for the move.</div>'; return; }
  const fen = currentFen(S);
  const live = S.live?.fen === fen ? S.live : null;
  const head = `<div class="el-head"><span class="el-title">${uiIcon('chip', 14)} ${engines.label}</span>`
    + `<span class="el-depth">${live?.depth ? `depth ${live.depth}` : ''}${live?.nps ? ` · ${Math.round(live.nps / 1000)} kN/s` : ''}</span></div>`;
  el.innerHTML = head + linesBody(fen, live);
}
