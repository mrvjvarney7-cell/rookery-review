// reviewRun.js - the start screen and the review itself: previewing the pasted PGN, running
// Rookery2 over every position, classifying the moves, cancelling and starting again.

import { STARTPOS } from '../chess/chess.js';
import { parsePgn } from '../chess/pgn.js';
import { ENGINE_NAME, runReview } from '../engine/engine.js';
import { reviewWithSecondLooks } from '../review/secondLook.js';
import { bookReady } from '../review/openings.js';
import { winPct } from '../engine/score.js';
import { GRAPH_CLASSES } from '../review/classes.js';
import { S, stage, engines } from './state.js';
import { initialGameState } from './position.js';
import { render, setTab, pinBoard } from './nav.js';
import { getSession, keepSession } from './session.js';
import { stopLive, setEngineStatus, LOADING_TEXT } from './live.js';
import { clearRetry } from './retry.js';
import { stopPlay } from './playMode.js';
import { rememberEvals } from './lineReview.js';
import { startShow, stopShow } from './tv.js';
import { renderPlayers, renderEvalBar } from './boardPanel.js';
import { renderNavState, buildMoveList } from './moveList.js';
import { renderSummary } from './summaryView.js';
import { sideOf, markPicked, pickSite } from './gamesView.js';
import { $, toast, errMsg, showUnderBoard } from './dom.js';

export const SAMPLE_PGN = `[Event "Casual game"]
[Site "Paris, Opera House"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

/** Show the 'start', the 'run' (review and play) or the 'tv' (RookieTV) screen. */
export function showView(v) {
  const focused = document.activeElement;
  $('startView').hidden = v !== 'start';
  $('runView').hidden = v !== 'run';
  $('tvView').hidden = v !== 'tv';
  $('tvFoot').hidden = v !== 'tv';
  $('startFoot').hidden = v !== 'start';
  $('navFoot').hidden = v !== 'run';
  $('btnNew').hidden = v === 'start';
  $('btnNew').textContent = S.play ? 'New game' : 'New review';
  $('panelTitle').textContent = v === 'start' ? 'Analyse a game' : v === 'tv' ? 'RookieTV' : S.play ? 'Play Through' : 'Your game';
  if (v !== 'run') $('panelBody').classList.remove('moves-mode');
  document.body.classList.toggle('at-start', v === 'start');
  $('panelBody').scrollTop = 0;
  pinBoard();
  // Stacked layout: the last screen may have been scrolled far past the board.
  window.scrollTo(0, 0);
  if (v === 'tv') showUnderBoard($('tvView'));
  // The button just pressed is gone from this screen: carry on from its title.
  if (focused !== document.body && !focused?.checkVisibility()) $('panelTitle').focus({ preventScroll: true });
}

function setRunning(on) {
  S.running = on;
  $('startBtn').disabled = on;
  $('progressBox').hidden = !on;
  $('tabs').hidden = on;
  if (on) { $('paneSummary').hidden = true; $('paneMoves').hidden = true; $('paneExplain').hidden = true; $('panelBody').classList.remove('moves-mode'); }
  $('cancelBtn').disabled = !on;
  document.body.classList.toggle('running', on);
}

function updateProgress(done, total, label) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  $('progressFill').style.width = `${pct}%`;
  $('progressPct').textContent = `${pct}%`;
  $('progressBar').setAttribute('aria-valuenow', pct);
  if (label) { $('progressText').textContent = label; return; }
  const n = total - 1;
  $('progressText').textContent = n <= 0 ? 'Analysing position…' : `Analysing move ${Math.min(Math.max(done, 1), n)} of ${n}`;
}

const graphValues = () => S.review?.graph ?? S.evals.map((s) => (s ? winPct(s) : null));

/** Forget the game: back to an empty per-game state, with no live search or retry. */
export function clearGame() {
  stopShow();
  stopPlay();
  stopLive();
  clearRetry();
  Object.assign(S, initialGameState(), { live: null });
}

/** Read the PGN box (the sample game if it is empty) and run the review, then show it (or,
 *  with `tv`, RookieTV's show). */
export async function startReview({ tv = false } = {}) {
  if (S.running) return;
  if (!$('pgnInput').value.trim()) loadSample();
  const text = $('pgnInput').value.trim();
  let game;
  try { game = parsePgn(text); } catch (e) { toast(`Couldn't read that PGN: ${errMsg(e)}`); return; }
  const depth = parseInt($('depthSelect').value, 10) || 18;

  clearGame();
  S.game = game;
  S.depth = depth;
  S.evals = new Array(game.moves.length + 1).fill(null);
  const side = S.loadedUser && sideOf({ white: game.headers.White, black: game.headers.Black }, S.loadedUser);
  if (side) { S.orientation = side; stage.board.setOrientation(side); }

  const ctrl = new AbortController();
  S.reviewCtrl = ctrl;
  setRunning(true);
  showView('run');
  buildMoveList();
  stage.graph.setMarkers([]);
  stage.graph.setData(graphValues());
  updateProgress(0, S.evals.length, LOADING_TEXT);
  setEngineStatus('loading', LOADING_TEXT);
  $('progressSub').textContent = `${ENGINE_NAME} runs right here in your browser.`;
  render();

  try {
    const team = await engines.team();
    if (S.reviewCtrl !== ctrl) return;
    setEngineStatus('busy', 'Reviewing game');
    updateProgress(0, S.evals.length);
    $('progressSub').textContent = `Depth ${depth} · ${ENGINE_NAME}`;
    const evals = await runReview(team, game, {
      depth,
      signal: ctrl.signal,
      onProgress: (ev) => {
        if (S.reviewCtrl !== ctrl) return;
        S.evals[ev.index] = ev.score;
        updateProgress(ev.done, ev.total);
        stage.graph.setData(graphValues());
        if (ev.index === S.ply) renderEvalBar();
      },
    });
    if (S.reviewCtrl !== ctrl) return;
    engines.disband();
    $('progressText').textContent = 'Classifying moves…';
    await bookReady;
    const eng = await engines.get('review');     // a new one if it stopped and the helpers finished
    if (S.reviewCtrl !== ctrl) return;
    const review = await reviewWithSecondLooks(eng, game, evals, {
      depth,
      signal: ctrl.signal,
      onLook: (k, n) => {
        if (S.reviewCtrl === ctrl) $('progressText').textContent = `Second look at sacrifice ${k} of ${n}…`;
      },
    });
    if (S.reviewCtrl !== ctrl) return;
    S.review = review;
    S.reviewCtrl = null;
    rememberEvals(game, evals);
    finishReview();
    if (tv) startShow();
    setEngineStatus('ready', `${ENGINE_NAME} ready`);
  } catch (e) {
    if (S.reviewCtrl !== ctrl) return;
    engines.disband();
    S.reviewCtrl = null;
    setRunning(false);
    if (e.name === 'AbortError') return;
    console.error(e);
    setEngineStatus('error', 'Engine error');
    toast(`Review failed: ${errMsg(e)}`);
    resetToStart();
  }
}

/** The review's evaluation graph with its notable moves marked. */
export function renderGraph() {
  stage.graph.setData(graphValues());
  stage.graph.setMarkers(S.review.moves
    .map((m, i) => ({ index: i + 1, cls: m.classification }))
    .filter((m) => GRAPH_CLASSES.has(m.cls)));
}

function finishReview() {
  setRunning(false);
  renderGraph();
  renderSummary();
  buildMoveList();
  setTab('summary');
  render();
}

/** Stop a running review (if any) and go back to the start screen. */
export function resetToStart() {
  if (S.reviewCtrl) { S.reviewCtrl.abort(); S.reviewCtrl = null; engines.disband(); setRunning(false); }
  clearGame();
  if ($('pgnInput').value === SAMPLE_PGN) $('pgnInput').value = '';
  showView('start');
  stage.graph.setData([]);
  stage.graph.setMarkers([]);
  stage.graph.setCursor(null);
  previewInput();
}

export function cancelReview() {
  if (!S.reviewCtrl) return;
  resetToStart();
  setEngineStatus('idle', 'Review cancelled');
  toast('Review cancelled.', 'info');
}

/** The start buttons say what they will do: review the game in the box, or the sample. */
export function renderStartButtons() {
  const own = !!$('pgnInput').value.trim();
  $('startBtn').textContent = own ? 'Review this game' : 'Try a sample game';
  $('startTvBtn').textContent = own ? 'Watch on RookieTV' : 'Watch a sample show';
  $('clearLink').hidden = !own;
}

/** Before a review: show the pasted game's start position and players. */
export function previewInput() {
  if (S.game) return;
  const text = $('pgnInput').value.trim();
  renderStartButtons();
  keepSession({ pgn: text === SAMPLE_PGN ? '' : text });
  S.preview = null;
  if (text) {
    try { S.preview = parsePgn(text); } catch { /* incomplete while typing */ }
  }
  const { board } = stage;
  board.setPosition(S.preview?.startFen ?? STARTPOS, {});
  board.setLegal(null);
  board.setArrows([]);
  renderPlayers();
  renderEvalBar();
  renderNavState();
}

/** A game picked from the recent-games list: into the PGN box, board turned to the user, and
 *  straight into its review. */
export function pickGame(i) {
  const g = S.games[i];
  if (!g) return;
  $('pgnInput').value = g.pgn;
  markPicked(i);
  S.orientation = sideOf(g, S.loadedUser) ?? 'white';
  stage.board.setOrientation(S.orientation);
  previewInput();
  startReview();
}

function loadSample() {
  $('pgnInput').value = SAMPLE_PGN;
  markPicked(-1);
  S.orientation = 'white';
  stage.board.setOrientation('white');
  previewInput();
}

/** Put back what this tab had on the start screen before a refresh. The username's games are
 *  not asked for again until the visitor presses the button. */
function restoreSession() {
  const { pgn, user, site, depth } = getSession();
  if (pgn) $('pgnInput').value = pgn;
  if (user) { $('userInput').value = user; S.loadedUser = user; }
  if (site) pickSite(site);
  if ([...$('depthSelect').options].some((o) => o.value === depth)) $('depthSelect').value = depth;
  $('depthSelect').addEventListener('change', () => keepSession({ depth: $('depthSelect').value }));
}

/** Start screen first, with the pasted game (if any) on the board. */
export function showStart() {
  restoreSession();
  showView('start');
  setTab('summary');
  previewInput();
}
