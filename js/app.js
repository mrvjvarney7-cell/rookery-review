// app.js - Rookery Review front end: wires the board, graph, engine and analysis together.

import { Board, parsePgn, STARTPOS } from './chess.js';
import { Engine, runReview } from './engine.js';
import { fetchRecentGames } from './games.js';
import { reviewGame } from './analysis.js';
import { explainPosition } from './explain.js';
import { react, reactRookie, REACT_CLASSES } from './reactions.js';
import { rookieNotes, judgeRetry, RETRY_CLASSES, povWin } from './rookie.js';
import { BoardView } from './board.js';
import { initThemes } from './themes.js';
import { playMoveSound, isSoundOn, setSoundOn } from './sounds.js';
import { EvalGraph } from './graph.js';
import { icon, uiIcon, logoSvg, coachSvg, svgUrl, CLASS_COLORS, CLASS_LABELS, CLASS_ORDER } from './icons.js';

const $ = (id) => document.getElementById(id);

const SAMPLE_PGN = `[Event "Casual game"]
[Site "Paris, Opera House"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

const LIVE_DEPTH = 24;
const NOTABLE = new Set(['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']);
const GRAPH_MARKS = new Set(['brilliant', 'great', 'miss', 'mistake', 'blunder']);
const NO_ARROW = new Set(['best', 'book', 'forced', 'brilliant', 'great']);
const PHRASE = {
  brilliant: 'is brilliant', great: 'is a great move', best: 'is best', excellent: 'is excellent',
  good: 'is good', book: 'is a book move', inaccuracy: 'is an inaccuracy', mistake: 'is a mistake',
  miss: 'is a miss', blunder: 'is a blunder', forced: 'is forced',
};

// ------------------------------------------------------------------ state
const S = {
  game: null,          // {headers, startFen, result, moves}
  review: null,
  evals: [],           // score per position while analysing
  ply: 0,
  explore: null,       // {branch, line: [{fen, san, uci, from, to}], idx}
  orientation: 'white',
  showBest: true,
  showLines: true,
  running: false,
  reviewCtrl: null,
  tab: 'summary',
  live: null,          // {fen, depth, lines, nps, done}
  liveCtrl: null,
  liveTimer: 0,
  hoverArrow: null,
  barScore: null,
  userHint: null,      // username used to load games (for auto orientation)
  games: [],
  retry: null,         // Rookie's retry challenge: {ply, fen, color, bestUci, ..., status}
};

const engines = { review: null, live: null, flavor: null };

// ------------------------------------------------------------------ helpers
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function isMate(score) { return score && score.mate !== undefined && score.mate !== null; }

function winPct(score) {
  if (!score) return null;
  if (isMate(score)) {
    if (score.mate === 0) return score.winner === 'white' ? 100 : score.winner === 'black' ? 0 : 50;
    return score.mate > 0 ? 100 : 0;
  }
  const cp = Math.max(-1000, Math.min(1000, score.cp || 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

function fmtScore(score) {
  if (!score) return '';
  if (isMate(score)) {
    if (score.mate === 0) return score.winner === 'white' ? '1-0' : score.winner === 'black' ? '0-1' : '#';
    return score.mate > 0 ? `M${score.mate}` : `-M${-score.mate}`;
  }
  const v = (score.cp || 0) / 100;
  return (v >= 0 ? '+' : '') + v.toFixed(2);
}

function fmtShort(score) {
  if (!score) return '';
  if (isMate(score)) {
    if (score.mate === 0) return score.winner === 'white' ? '1-0' : score.winner === 'black' ? '0-1' : '';
    return `M${Math.abs(score.mate)}`;
  }
  const v = Math.abs((score.cp || 0) / 100);
  return v >= 10 ? v.toFixed(0) : v.toFixed(1);
}

function chip(score) {
  if (!score) return '<span class="eval-chip">…</span>';
  const w = winPct(score);
  return `<span class="eval-chip ${w >= 50 ? 'w' : 'b'}">${esc(fmtScore(score))}</span>`;
}

function fenTurn(fen) { return String(fen).split(' ')[1] === 'b' ? 'b' : 'w'; }
function fenFullmove(fen) { return parseInt(String(fen).split(' ')[5], 10) || 1; }
function moveNumberLabel(fenBefore, color) {
  const n = fenFullmove(fenBefore);
  return color === 'w' ? `${n}.` : `${n}…`;
}

const termCache = new Map();
function terminalScore(fen) {
  if (termCache.has(fen)) return termCache.get(fen);
  let res = null;
  try {
    const b = new Board(fen);
    if (!b.legalMoves().length) {
      res = b.isCheckmate() ? { mate: 0, winner: b.turn === 'w' ? 'black' : 'white' } : { cp: 0, stalemate: true };
    }
  } catch { res = null; }
  if (termCache.size > 500) termCache.clear();
  termCache.set(fen, res);
  return res;
}

const cssColor = (cls) => CLASS_COLORS[cls] || '#fff';
const flavorName = () => `Stockfish 19${engines.flavor === 'full' ? '' : ' Lite'}`;

// ------------------------------------------------------------------ toasts
let lastToast = { msg: '', t: 0 };
function toast(msg, kind = 'error') {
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
const errMsg = (e) => (e && (e.message || String(e))) || 'Something went wrong.';

// ------------------------------------------------------------------ engines
function setEngineStatus(state, text) {
  $('engineStatus').dataset.state = state;
  $('engineStatusText').textContent = text;
}

function progressFraction(d) {
  if (!d || typeof d !== 'object') return null;
  if (typeof d.loaded === 'number' && typeof d.total === 'number' && d.total > 0) return Math.min(1, d.loaded / d.total);
  if (typeof d.progress === 'number') return Math.min(1, d.progress > 1 ? d.progress / 100 : d.progress);
  if (typeof d.percent === 'number') return Math.min(1, d.percent / 100);
  return null;
}

function currentFlavor() { return $('engineSelect').value === 'full' ? 'full' : 'lite'; }

function ensureFlavor(flavor) {
  if (engines.flavor === flavor) return;
  for (const k of ['review', 'live']) {
    if (engines[k]) { try { engines[k].terminate(); } catch { /* ignore */ } engines[k] = null; }
  }
  engines.flavor = flavor;
}

async function getEngine(kind, onProgress) {
  ensureFlavor(currentFlavor());
  if (!engines[kind]) engines[kind] = new Engine(engines.flavor);
  const eng = engines[kind];
  try {
    await eng.init(onProgress);
  } catch (e) {
    if (engines[kind] === eng) engines[kind] = null;
    try { eng.terminate(); } catch { /* ignore */ }
    throw e;
  }
  return eng;
}

// ------------------------------------------------------------------ board / graph
initThemes($('themeBtn'));   // before the board draws pieces: sets the piece style

// Desktop layout: the board size comes from a CSS formula, but fonts, zoom and display scaling
// make the real page a few pixels taller in some browsers, which shows a useless scrollbar.
// Measure the overflow and shrink the board by exactly that much (CSS var --fit).
function fitToWindow() {
  const root = document.documentElement;
  root.style.setProperty('--fit', '0px');
  if (window.innerWidth < 1000) return;                 // stacked mobile layout scrolls by design
  const over = Math.ceil(root.scrollHeight - window.innerHeight);
  if (over > 0) root.style.setProperty('--fit', `${over + 1}px`);
}
let fitTimer = null;
window.addEventListener('resize', () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitToWindow, 60); });
fitToWindow();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitToWindow);
window.addEventListener('load', fitToWindow);
const board = new BoardView($('board'), { onMove: (m, info) => playMove(m, info?.dragged) });

const graph = new EvalGraph($('graphWrap'), {
  onSeek: (i) => { if (!S.running && S.game) goTo(i); },
  label: (i) => {
    if (!S.game) return null;
    const sc = scoreAt(i);
    if (i === 0) return { title: 'Start position', value: fmtScore(sc) };
    const m = S.game.moves[i - 1];
    if (!m) return null;
    return { title: `${moveNumberLabel(m.fenBefore, m.color)} ${m.san}`, value: fmtScore(sc) };
  },
});

// ------------------------------------------------------------------ position helpers
const isOffline = () => !!(S.explore && S.explore.idx > 0);
const totalPlies = () => (S.game ? S.game.moves.length : 0);

function currentFen() {
  if (isOffline()) return S.explore.line[S.explore.idx - 1].fen;
  if (!S.game) return STARTPOS;
  return S.ply === 0 ? S.game.startFen : S.game.moves[S.ply - 1].fenAfter;
}

function scoreAt(i) {
  if (S.review) {
    if (i > 0 && S.review.moves[i - 1]?.scoreAfter) return S.review.moves[i - 1].scoreAfter;
    if (i === 0 && S.review.moves[0]?.scoreBefore) return S.review.moves[0].scoreBefore;
  }
  return S.evals[i] || null;
}

// ------------------------------------------------------------------ rendering
let lastRenderedFen = null;

function render({ animate = false } = {}) {
  const fen = currentFen();
  if (S.retry && fen !== S.retry.fen && fen !== S.retry.doneFen) endRetry();
  let lastMove = null, badge = null, moveSan = null, fenBefore = null;
  if (isOffline()) {
    const ex = S.explore;
    const m = ex.line[ex.idx - 1];
    lastMove = { from: m.from, to: m.to };
    moveSan = m.san;
    fenBefore = ex.idx > 1 ? ex.line[ex.idx - 2].fen
      : (ex.branch === 0 ? S.game.startFen : S.game.moves[ex.branch - 1].fenAfter);
  } else if (S.game && S.ply > 0) {
    const m = S.game.moves[S.ply - 1];
    lastMove = { from: m.from, to: m.to };
    moveSan = m.san;
    fenBefore = m.fenBefore;
    const rm = S.review?.moves[S.ply - 1];
    if (rm && rm.classification) badge = { square: m.to, cls: rm.classification };
  }
  let legal = null, inCheck = false;
  try {
    const b = new Board(fen);
    inCheck = b.inCheck();
    if (S.review && !S.running) legal = b.legalMoves();
  } catch { /* ignore */ }
  board.setPosition(fen, { lastMove, badge, animate, check: inCheck });
  // Sound only when the board moved forward by exactly one move (step, click, own move).
  if (moveSan && fenBefore && lastRenderedFen === fenBefore && fen !== lastRenderedFen) {
    let gameOver = false;
    try { gameOver = !!new Board(fen).outcome(); } catch { /* ignore */ }
    playMoveSound(moveSan, { gameOver });
    // Rookie and the board react to brilliant, great, mistaken and blundered moves.
    if (badge && REACT_CLASSES.has(badge.cls)) react(badge.cls, { rookieEl: rookieEl(), board, square: badge.square });
  }
  lastRenderedFen = fen;
  board.setLegal(legal);

  graph.setCursor(S.game ? (isOffline() ? S.explore.branch : S.ply) : null);
  renderPlayers();
  renderArrows();
  renderEvalBar();
  renderCoach();
  renderMoveHighlight();
  renderVariation();
  renderOpening();
  renderNavState();
  scheduleLive();
}

function rookieEl() { return document.querySelector('#coach .coach-id'); }

function renderArrows() {
  const arrows = [];
  if (retryWaiting()) { board.setArrows(arrows); return; }
  if (S.showBest) {
    if (isOffline()) {
      const l = S.live && S.live.fen === currentFen() && S.live.lines[0];
      if (l && l.pv && l.pv[0]) arrows.push({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), color: '#81b64c', opacity: 0.8 });
    } else if (S.review && S.ply > 0) {
      const rm = S.review.moves[S.ply - 1];
      if (rm && rm.bestUci && rm.bestUci !== rm.uci && !NO_ARROW.has(rm.classification)) {
        arrows.push({ from: rm.bestUci.slice(0, 2), to: rm.bestUci.slice(2, 4), color: '#81b64c', opacity: 0.8 });
      }
    }
  }
  if (S.hoverArrow) arrows.push({ ...S.hoverArrow, color: '#4f9fdc', opacity: 0.75 });
  board.setArrows(arrows);
}

function renderEvalBar() {
  const fen = currentFen();
  let score = null;
  if (!isOffline() && S.game) score = scoreAt(S.ply);
  if (!score && S.game) score = terminalScore(fen);
  if (!score && S.live && S.live.fen === fen && S.live.lines.length) score = S.live.lines[0].score;
  if (!score && !S.game) score = { cp: 0 };
  if (!score) score = S.barScore;            // keep the last value until the engine reports
  if (!score) score = { cp: 0 };
  S.barScore = score;
  const w = winPct(score);
  const bar = $('evalBar');
  bar.classList.toggle('flipped', S.orientation === 'black');
  $('evalFill').style.height = `${w}%`;
  const text = $('evalText');
  text.textContent = fmtShort(score);
  text.classList.toggle('on-white', w >= 50);
  text.classList.toggle('on-black', w < 50);
  bar.title = `Evaluation ${fmtScore(score)}`;
}

function materialDiff(fen) {
  const val = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let d = 0;
  for (const ch of String(fen).split(' ')[0]) {
    const v = val[ch.toLowerCase()];
    if (v === undefined) continue;
    d += ch === ch.toUpperCase() ? v : -v;
  }
  return d;
}

function headersFromText(text) {
  const h = {};
  const re = /^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]/gm;
  let m;
  while ((m = re.exec(text || ''))) h[m[1]] = m[2];
  return h;
}

function playerInfo(color) {
  const h = S.game?.headers || headersFromText($('pgnInput').value);
  const def = color === 'w' ? 'White' : 'Black';
  let name = color === 'w' ? h.White : h.Black;
  if (!name || name === '?') name = def;
  const elo = color === 'w' ? h.WhiteElo : h.BlackElo;
  return { name, elo: elo && elo !== '?' && elo !== '-' ? elo : '' };
}

function renderPlayers() {
  const diff = materialDiff(currentFen());
  const bar = (color) => {
    const { name, elo } = playerInfo(color);
    const mat = color === 'w' ? diff : -diff;
    const acc = S.review?.players?.[color === 'w' ? 'white' : 'black']?.accuracy;
    return `<span class="pavatar ${color}">${color === 'w' ? '♔' : '♚'}</span><span class="pname">${esc(name)}</span>`
      + (elo ? `<span class="pelo">(${esc(elo)})</span>` : '')
      + (mat > 0 ? `<span class="pmat">+${mat}</span>` : '')
      + '<span class="spacer"></span>'
      + (typeof acc === 'number' ? `<span class="pacc ${color}" title="Accuracy">${acc.toFixed(1)}</span>` : '');
  };
  const top = S.orientation === 'white' ? 'b' : 'w';
  $('playerTop').innerHTML = bar(top);
  $('playerBottom').innerHTML = bar(top === 'w' ? 'b' : 'w')
    + `<button type="button" class="board-flip" data-flip title="Flip board (F)" aria-label="Flip board">${uiIcon('flip')}<span>Flip</span></button>`;
}

// ---------------------------------------------------------------- coach
function coachHtml(head, body, extra = '') {
  return `<div class="bubble-head">${head}</div>${body ? `<p>${body}</p>` : ''}${extra}`;
}

function resultSentence() {
  const r = S.game?.result || S.game?.headers?.Result;
  if (r === '1-0') return 'White won.';
  if (r === '0-1') return 'Black won.';
  if (r === '1/2-1/2') return 'The game was drawn.';
  return '';
}

function renderCoach() {
  const el = $('coachBubble');
  if (S.running) {
    el.innerHTML = coachHtml('<span class="bh-title">Analysing your game…</span>',
      'Stockfish 19 is checking every move. The graph fills in as it goes.');
    return;
  }
  if (!S.game || !S.review) { el.innerHTML = coachHtml('<span class="bh-title">Ready when you are</span>', ''); return; }
  const fen = currentFen();
  if (S.retry) { el.innerHTML = retryBubble(); return; }

  if (isOffline()) {
    const live = S.live && S.live.fen === fen ? S.live : null;
    const term = terminalScore(fen);
    const sc = term || (live && live.lines[0]?.score);
    let body;
    if (term) body = term.mate === 0 ? `Checkmate. ${term.winner === 'white' ? 'White' : 'Black'} wins.` : 'Stalemate: the game would be drawn.';
    else if (live && live.lines[0]?.pvSan?.length) body = `You're exploring a side line. The engine likes <b>${esc(live.lines[0].pvSan[0])}</b> here.`;
    else body = "You're exploring a side line. Thinking…";
    el.innerHTML = coachHtml(`<span class="bh-title">Exploring</span><span class="spacer"></span>${sc ? chip(sc) : ''}`, body);
    return;
  }

  if (S.ply === 0) {
    const p = S.review.players || {};
    const wa = p.white?.accuracy, ba = p.black?.accuracy;
    const opening = S.review.opening;
    const body = !totalPlies() ? 'This game has no moves to review.'
      : `White accuracy <b>${typeof wa === 'number' ? wa.toFixed(1) : '–'}</b> vs Black <b>${typeof ba === 'number' ? ba.toFixed(1) : '–'}</b>.`
        + (opening ? ` Opening: <b>${esc(opening)}</b>.` : '') + ` ${resultSentence()}`;
    el.innerHTML = coachHtml('<span class="bh-title">Game summary</span>', body);
    return;
  }

  const rm = S.review.moves[S.ply - 1];
  if (!rm) { el.innerHTML = coachHtml(`<span class="bh-title">${esc(S.game.moves[S.ply - 1]?.san || '')}</span>`, ''); return; }
  const cls = rm.classification;
  const head = `${icon(cls, 24)}<span class="bh-title"><b style="color:${cssColor(cls)}">${esc(rm.san)}</b> ${esc(PHRASE[cls] || '')}</span>`
    + `<span class="spacer"></span>${chip(rm.scoreAfter)}`;
  let extra = '';
  if (rm.bestSan && rm.bestUci !== rm.uci && !NO_ARROW.has(cls)) {
    const line = (rm.bestPvSan && rm.bestPvSan.length ? rm.bestPvSan : [rm.bestSan]).slice(0, 6).join(' ');
    extra = `<div class="best-line">${icon('best', 16)}<span>Best line: <b>${esc(line)}</b></span></div>`;
  }
  if (RETRY_CLASSES.has(cls) && rm.bestUci) {
    extra += `<div class="coach-acts"><button type="button" class="btn-secondary coach-btn" data-act="retry" data-ply="${S.ply}">${uiIcon('flip', 15)} Retry with Rookie</button></div>`;
  }
  el.innerHTML = coachHtml(head, esc(rm.comment || ''), extra);
}

// ---------------------------------------------------------------- Rookie's retry challenge
const RETRY_DEPTH = 16;
const RETRY_LABEL = { inaccuracy: 'an inaccuracy', mistake: 'a mistake', miss: 'a missed win', blunder: 'a blunder' };
const PIECE_NAME = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };

function retryWaiting() { return !!(S.retry && (S.retry.status === 'waiting' || S.retry.status === 'checking')); }

function nextRetryPly(after, color) {
  const rm = S.review?.moves || [];
  for (let i = after; i < rm.length; i++) if (rm[i].color === color && RETRY_CLASSES.has(rm[i].classification) && rm[i].bestUci) return i + 1;
  return 0;
}

/** Leave retry mode, turning the board back if the retry turned it. */
function endRetry() {
  const R = S.retry;
  S.retry = null;
  board.setMarks(null);
  if (R && R.prevOrientation && R.prevOrientation !== S.orientation) {
    S.orientation = R.prevOrientation;
    board.setOrientation(S.orientation);
    renderPlayers();
    renderEvalBar();
  }
}

function startRetry(ply) {
  const rm = S.review?.moves[ply - 1], gm = S.game?.moves[ply - 1];
  if (!rm || !gm || !rm.bestUci || S.running) return;
  const prevOrientation = S.retry ? S.retry.prevOrientation : S.orientation;
  S.retry = null;
  board.setMarks(null);
  const fen = ply === 1 ? S.game.startFen : S.game.moves[ply - 2].fenAfter;
  S.retry = { ply, fen, color: rm.color, cls: rm.classification, bestUci: rm.bestUci, bestSan: rm.bestSan,
    bestPvSan: rm.bestPvSan || [], playedUci: rm.uci, playedSan: rm.san, winBefore: povWin(rm.winBefore, rm.color),
    status: 'waiting', msg: '', tries: 0, hinted: false, doneFen: null, prevOrientation };
  const want = rm.color === 'w' ? 'white' : 'black';
  if (S.orientation !== want) { S.orientation = want; board.setOrientation(want); }
  if (S.tab === 'summary') setTab('moves');
  goTo(ply - 1);
}

function stopRetry(backToGame = true) {
  const R = S.retry;
  endRetry();
  if (R && backToGame) goTo(R.ply); else render();
}

function retryBubble() {
  const R = S.retry, who = R.color === 'w' ? 'White' : 'Black';
  const btn = (act, label, primary = false) => `<button type="button" class="${primary ? 'btn-primary' : 'btn-secondary'} coach-btn" data-act="${act}">${label}</button>`;
  let head, body, acts = '';
  if (R.status === 'solved' || R.status === 'revealed') {
    head = `<span class="bh-title">${R.status === 'solved' ? 'Nicely done!' : 'Here\'s the answer'}</span>`;
    body = esc(R.msg);
    if (R.bestPvSan.length) body += `<div class="best-line">${icon('best', 16)}<span>Best line: <b>${esc(R.bestPvSan.slice(0, 6).join(' '))}</b></span></div>`;
    const nx = nextRetryPly(R.ply, R.color);
    acts = (nx ? btn('next', `Next ${who} mistake`, true) : '') + btn('stop', 'Back to the game');
  } else {
    head = `<span class="bh-title">Retry: find a better move for ${who}</span>`;
    body = R.msg ? esc(R.msg)
      : `In the game ${who} played <b>${esc(R.playedSan)}</b> here, ${RETRY_LABEL[R.cls] || 'an error'}. Play a better move on the board and I'll check it with Stockfish.`;
    if (R.status === 'checking') body = `<span class="spinner"></span> ${body}`;
    else acts = (R.hinted ? '' : btn('hint', 'Hint')) + btn('answer', 'Show answer') + btn('stop', 'Stop');
  }
  return coachHtml(head, body, acts ? `<div class="coach-acts">${acts}</div>` : '');
}

async function retryMove(m) {
  const R = S.retry;
  if (!R || R.status !== 'waiting') return;
  const b = new Board(R.fen);
  const mv = b.move(m.uci);
  if (!mv) return;
  const fenAfter = b.fen();
  R.tries++;
  let verdict;
  const base = { uci: mv.uci, san: mv.san, bestUci: R.bestUci, bestSan: R.bestSan, playedUci: R.playedUci };
  if (mv.uci === R.bestUci || mv.uci === R.playedUci) {
    verdict = judgeRetry(base);
  } else {
    R.status = 'checking';
    R.msg = `Let me check ${mv.san}…`;
    render();
    let lossPct = null;
    try {
      stopLive();
      let sc = terminalScore(fenAfter);
      if (!sc) {
        const eng = await getEngine('live');
        const lines = await eng.analyse(fenAfter, { depth: RETRY_DEPTH, multipv: 1 });
        sc = lines && lines[0] && lines[0].score;
      }
      if (sc) lossPct = Math.max(0, R.winBefore - povWin(winPct(sc), R.color));
    } catch (e) { console.error(e); }
    if (S.retry !== R) return;          // the user moved on meanwhile
    verdict = judgeRetry({ ...base, lossPct });
  }
  R.msg = verdict.text;
  if (verdict.solved) {
    R.status = 'solved';
    R.doneFen = fenAfter;
    board.setMarks(null);
    pushMove({ fen: fenAfter, san: mv.san, uci: mv.uci, from: mv.from, to: mv.to });
    render({ animate: true });
    react(verdict.grade === 'best' ? 'brilliant' : 'great', { rookieEl: rookieEl(), board, square: mv.to });
    return;
  }
  R.status = 'waiting';
  if (verdict.grade === 'bad' || verdict.grade === 'weak') reactRookie(rookieEl(), verdict.grade === 'bad' ? 'blunder' : 'mistake');
  if (R.tries >= 2 && !R.hinted) R.msg += ' Stuck? Try the hint.';
  render();
}

function retryHint() {
  const R = S.retry;
  if (!R || R.status !== 'waiting') return;
  const from = R.bestUci.slice(0, 2);
  let piece = 'piece';
  try { const p = new Board(R.fen).pieceAt(from); if (p) piece = PIECE_NAME[p[1]] || piece; } catch { /* ignore */ }
  R.hinted = true;
  R.msg = `Hint: it's a ${piece} move. Look at your ${piece} on ${from}.`;
  render();
  board.setMarks([from]);
}

function retryAnswer() {
  const R = S.retry;
  if (!R || R.status !== 'waiting') return;
  const b = new Board(R.fen);
  const mv = b.move(R.bestUci);
  if (!mv) return;
  R.status = 'revealed';
  R.doneFen = b.fen();
  R.msg = `The best move was ${mv.san}.`;
  board.setMarks(null);
  pushMove({ fen: R.doneFen, san: mv.san, uci: mv.uci, from: mv.from, to: mv.to });
  render({ animate: true });
}

function onCoachClick(e) {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const act = t.dataset.act;
  if (act === 'retry') startRetry(parseInt(t.dataset.ply, 10));
  else if (act === 'hint') retryHint();
  else if (act === 'answer') retryAnswer();
  else if (act === 'stop') stopRetry(true);
  else if (act === 'next') { const R = S.retry; const nx = R && nextRetryPly(R.ply, R.color); if (nx) startRetry(nx); }
}

// ---------------------------------------------------------------- Rookie's notes (summary)
function renderRookieNotes() {
  const el = $('rookieNotes');
  if (!el) return;
  if (!S.review || !S.game || !S.game.moves.length) { el.innerHTML = ''; return; }
  const { moments, tips } = rookieNotes(S.review, S.game, { w: playerInfo('w').name, b: playerInfo('b').name });
  if (!moments.length && !tips.length) { el.innerHTML = ''; return; }
  const items = moments.map((m) => `<li class="rn-item"><button type="button" class="rn-go" data-ply="${m.ply}" title="Go to this move">`
    + `${m.cls && CLASS_LABELS[m.cls] ? icon(m.cls, 20) : ''}<span>${esc(m.text)}</span></button>`
    + (m.retry ? `<button type="button" class="btn-secondary rn-retry" data-retry="${m.ply}">Retry</button>` : '') + '</li>').join('');
  el.innerHTML = `<div class="rn-head"><span class="rn-av">${coachSvg(30)}</span><span><b>Rookie's notes</b><small>Click a moment to jump to it</small></span></div>`
    + (items ? `<ul class="rn-list">${items}</ul>` : '')
    + (tips.length ? `<ul class="rn-tips">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
}

// ---------------------------------------------------------------- move list
function buildMoveList() {
  const el = $('moveList');
  if (!S.game || !S.game.moves.length) { el.innerHTML = '<div class="empty">No moves in this game.</div>'; return; }
  const rows = [];
  let row = null;
  for (const m of S.game.moves) {
    if (m.color === 'w' || !row) { row = { num: fenFullmove(m.fenBefore), w: null, b: null }; rows.push(row); }
    row[m.color] = m;
  }
  const cell = (m, placeholder) => {
    if (!m) return `<span class="mcell empty-cell">${placeholder ? '…' : ''}</span>`;
    const cls = S.review?.moves[m.ply - 1]?.classification;
    let ico = '', extra = '';
    if (cls && NOTABLE.has(cls)) ico = icon(cls, 18);
    else if (cls === 'book') { ico = icon('book', 18); extra = ' book'; }
    const color = cls && NOTABLE.has(cls) ? ` style="color:${cssColor(cls)}"` : '';
    return `<button type="button" class="mcell${extra}" data-ply="${m.ply}"><span class="mico">${ico}</span><span class="msan"${color}>${esc(m.san)}</span></button>`;
  };
  el.innerHTML = rows.map((r, i) => `<div class="mrow${i % 2 ? ' odd' : ''}"><span class="mnum">${r.num}.</span>${cell(r.w, true)}${cell(r.b, false)}</div>`).join('');
}

function renderMoveHighlight() {
  const el = $('moveList');
  const cur = isOffline() ? S.explore.branch : S.ply;
  for (const c of el.querySelectorAll('.mcell.active')) c.classList.remove('active', 'branch');
  if (cur <= 0) return;
  const active = el.querySelector(`.mcell[data-ply="${cur}"]`);
  if (!active) return;
  active.classList.add('active');
  if (isOffline()) active.classList.add('branch');
  if (!$('paneMoves').hidden) ensureVisible(active);
}

function ensureVisible(el) {
  const list = $('moveList');
  const box = list.scrollHeight > list.clientHeight + 1 ? list : $('panelBody');
  const br = box.getBoundingClientRect(), er = el.getBoundingClientRect();
  const margin = 40;
  if (er.top < br.top + margin) box.scrollTop -= (br.top + margin - er.top);
  else if (er.bottom > br.bottom - margin) box.scrollTop += (er.bottom - (br.bottom - margin));
}

function renderOpening() {
  const el = $('openingName');
  let name = null;
  if (S.review) {
    const upto = isOffline() ? S.explore.branch : S.ply;
    for (let i = Math.min(upto, S.review.moves.length) - 1; i >= 0; i--) {
      if (S.review.moves[i].opening) { name = S.review.moves[i].opening; break; }
    }
    if (!name) name = S.review.opening;
  }
  el.hidden = !name;
  el.innerHTML = name ? `${icon('book', 18)}<span>${esc(name)}</span>` : '';
}

function renderVariation() {
  const el = $('variation');
  if (!isOffline()) { el.hidden = true; el.innerHTML = ''; return; }
  const ex = S.explore;
  let fen = ex.branch === 0 ? S.game.startFen : S.game.moves[ex.branch - 1].fenAfter;
  const chips = ex.line.map((m, i) => {
    const color = fenTurn(fen);
    const num = color === 'w' || i === 0 ? `<span class="vnum">${moveNumberLabel(fen, color)}</span>` : '';
    fen = m.fen;
    return `${num}<button type="button" class="vmove${i === ex.idx - 1 ? ' active' : ''}" data-vidx="${i + 1}">${esc(m.san)}</button>`;
  }).join('');
  el.hidden = false;
  el.innerHTML = `<div class="variation-head"><span>Exploring a variation</span>`
    + `<button type="button" class="btn-secondary btn-small" data-act="back">${uiIcon('back', 14)} Back to game</button></div>`
    + `<div class="variation-moves">${chips}</div>`;
}

function renderNavState() {
  const n = totalPlies();
  const atStart = !isOffline() && S.ply === 0;
  const atEnd = isOffline() ? S.explore.idx >= S.explore.line.length : S.ply >= n;
  const off = S.running || !S.game;
  $('btnFirst').disabled = off || atStart;
  $('btnPrev').disabled = off || atStart;
  $('btnNext').disabled = off || atEnd;
  $('btnLast').disabled = off || (!isOffline() && S.ply >= n);
  $('btnBest').classList.toggle('on', S.showBest);
  $('btnBest').setAttribute('aria-pressed', String(S.showBest));
  $('btnLines').classList.toggle('on', S.showLines);
  $('btnLines').setAttribute('aria-pressed', String(S.showLines));
}

// ---------------------------------------------------------------- summary
function renderSummary() {
  const r = S.review;
  if (!r) return;
  const p = r.players || {};
  const card = (color) => {
    const key = color === 'w' ? 'white' : 'black';
    const { name } = playerInfo(color);
    const acc = p[key]?.accuracy, rating = p[key]?.rating;
    return `<div class="acc-card ${color}"><div class="acc-name"><span class="pavatar small ${color}">${color === 'w' ? '♔' : '♚'}</span><span>${esc(name)}</span></div>`
      + `<div class="acc-box">${typeof acc === 'number' ? acc.toFixed(1) : '–'}</div><div class="acc-label">Accuracy</div>`
      + `<div class="acc-rating">${rating != null ? `<span>Game rating</span><b>${esc(rating)}</b>` : ''}</div></div>`;
  };
  $('accCards').innerHTML = card('w') + card('b');
  renderRookieNotes();
  const wc = p.white?.counts || {}, bc = p.black?.counts || {};
  const countBtn = (n, cls, color) => `<button type="button" class="ccount${n ? '' : ' zero'}" data-cls="${cls}" data-color="${color}"${n ? ` style="color:${cssColor(cls)}"` : ''} ${n ? '' : 'disabled'}>${n}</button>`;
  $('classTable').innerHTML = `<thead><tr><th>${esc(playerInfo('w').name)}</th><th></th><th>${esc(playerInfo('b').name)}</th></tr></thead><tbody>`
    + CLASS_ORDER.map((cls) => `<tr><td>${countBtn(wc[cls] || 0, cls, 'w')}</td>`
      + `<td class="clabel"><span class="clabel-in">${icon(cls, 22)}<span>${CLASS_LABELS[cls]}</span></span></td>`
      + `<td>${countBtn(bc[cls] || 0, cls, 'b')}</td></tr>`).join('') + '</tbody>';
}

function setTab(tab) {
  S.tab = tab;
  $('tabSummary').classList.toggle('active', tab === 'summary');
  $('tabMoves').classList.toggle('active', tab === 'moves');
  $('tabExplain').classList.toggle('active', tab === 'explain');
  $('paneSummary').hidden = S.running || tab !== 'summary';
  $('paneMoves').hidden = S.running || tab !== 'moves';
  $('paneExplain').hidden = S.running || tab !== 'explain';
  if (tab !== 'explain') board.setMarks(null);
  $('panelBody').classList.toggle('moves-mode', !S.running && tab === 'moves' && !$('runView').hidden);
  if (tab === 'moves') { renderEngineLines(); renderMoveHighlight(); }
  if (tab === 'explain') renderExplain();
  scheduleLive();
}

// ---------------------------------------------------------------- navigation
function goTo(ply, { animate } = {}) {
  if (!S.game) return;
  const target = Math.max(0, Math.min(totalPlies(), ply));
  const prevPly = isOffline() ? -10 : S.ply;
  S.explore = null;
  S.ply = target;
  S.hoverArrow = null;
  if (S.review && target > 0 && S.tab === 'summary') setTab('moves');
  render({ animate: animate ?? Math.abs(target - prevPly) === 1 });
}

function prev() {
  if (S.running || !S.game) return;
  if (isOffline()) {
    S.explore.idx--;
    if (S.explore.idx === 0) { S.ply = S.explore.branch; S.explore = null; }
    S.hoverArrow = null;
    render({ animate: true });
    return;
  }
  if (S.ply > 0) goTo(S.ply - 1, { animate: true });
}

function next() {
  if (S.running || !S.game) return;
  if (isOffline()) {
    if (S.explore.idx < S.explore.line.length) { S.explore.idx++; S.hoverArrow = null; render({ animate: true }); }
    return;
  }
  if (S.ply < totalPlies()) goTo(S.ply + 1, { animate: true });
}

function backToGame() {
  if (S.explore) goTo(S.explore.branch, { animate: false });
}

// Adds one move to the exploration (or follows the game line). Returns nothing.
function pushMove(entry) {
  if (!isOffline()) {
    const nextMove = S.game.moves[S.ply];
    if (nextMove && nextMove.uci === entry.uci) { S.explore = null; S.ply++; return; }
    S.explore = { branch: S.ply, line: [], idx: 0 };
  }
  const ex = S.explore;
  if (ex.idx < ex.line.length && ex.line[ex.idx].uci === entry.uci) ex.idx++;
  else { ex.line.length = ex.idx; ex.line.push(entry); ex.idx++; }
}

function playMove(m, dragged) {
  if (!S.game || S.running) return;
  if (S.retry && currentFen() === S.retry.fen && S.retry.status !== 'solved' && S.retry.status !== 'revealed') {
    if (S.retry.status === 'waiting') retryMove(m);
    else render();
    return;
  }
  const b = new Board(currentFen());
  const played = b.move(m.uci);
  if (!played) return;
  pushMove({ fen: b.fen(), san: played.san || m.san, uci: played.uci || m.uci, from: played.from || m.from, to: played.to || m.to });
  S.hoverArrow = null;
  if (S.tab === 'summary') setTab('moves');
  render({ animate: !dragged });
}

function playLine(lineIdx, k) {
  const fen = currentFen();
  if (!S.live || S.live.fen !== fen) return;
  const line = S.live.lines[lineIdx];
  if (!line || !line.pv) return;
  const b = new Board(fen);
  for (let i = 0; i <= k && i < line.pv.length; i++) {
    const mv = b.move(line.pv[i]);
    if (!mv) break;
    pushMove({ fen: b.fen(), san: mv.san, uci: mv.uci, from: mv.from, to: mv.to });
  }
  S.hoverArrow = null;
  render({ animate: k === 0 });
}

// ---------------------------------------------------------------- live engine lines
function needLive() {
  if (!S.game || !S.review || S.running || document.hidden || retryWaiting()) return false;
  if (isOffline() || S.tab === 'explain') return true;
  return S.showLines && S.tab === 'moves';
}

function stopLive() {
  clearTimeout(S.liveTimer);
  if (S.liveCtrl) { S.liveCtrl.abort(); S.liveCtrl = null; }
}

function scheduleLive() {
  stopLive();
  const fen = currentFen();
  if (S.live && (S.live.fen !== fen || !S.live.done)) S.live = null;
  renderEngineLines();
  if (!needLive() || terminalScore(fen)) return;
  if (S.live && S.live.done && S.live.depth >= LIVE_DEPTH) return;   // already finished here
  S.liveTimer = setTimeout(() => startLive(fen), 120);
}

async function startLive(fen) {
  const ctrl = new AbortController();
  S.liveCtrl = ctrl;
  S.live = { fen, depth: 0, lines: [], nps: 0, done: false };
  renderEngineLines();
  try {
    let shown = false;
    const eng = await getEngine('live', (d) => {
      const f = progressFraction(d);
      if (!shown || f != null) {
        shown = true;
        setEngineStatus('loading', f != null ? `Loading Stockfish 19… ${Math.round(f * 100)}%` : 'Loading Stockfish 19…');
      }
    });
    if (ctrl.signal.aborted || S.liveCtrl !== ctrl) return;
    setEngineStatus('busy', `${flavorName()} thinking`);
    const onInfo = (info) => {
      if (S.liveCtrl !== ctrl || !S.live || S.live.fen !== fen) return;
      const merged = S.live.lines.slice();
      for (const l of info.lines || []) merged[(l.multipv || 1) - 1] = l;
      S.live = { ...S.live, depth: info.depth || S.live.depth, nps: info.nps || 0, lines: merged.filter(Boolean) };
      onLiveUpdate();
    };
    const final = await eng.analyse(fen, { depth: LIVE_DEPTH, multipv: 3, onInfo, signal: ctrl.signal });
    if (S.liveCtrl !== ctrl) return;
    S.liveCtrl = null;
    if (S.live && S.live.fen === fen) {
      if (Array.isArray(final) && final.length) S.live = { ...S.live, lines: final, depth: final[0].depth || S.live.depth };
      S.live.done = true;
    }
    setEngineStatus('ready', `${flavorName()} ready`);
    onLiveUpdate();
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    if (S.liveCtrl === ctrl) S.liveCtrl = null;
    console.error(e);
    setEngineStatus('error', 'Engine error');
    toast(`Engine lines unavailable: ${errMsg(e)}`);
  }
}

function onLiveUpdate() {
  renderEngineLines();
  renderExplain();
  if (isOffline()) { renderEvalBar(); renderCoach(); renderArrows(); }
  else if (!scoreAt(S.ply)) renderEvalBar();
}

// ---------------------------------------------------------------- explain tab
let explainKey = '';
function renderExplain() {
  const el = $('explainBox');
  if (!el || S.tab !== 'explain' || S.running || !S.review) return;
  if (retryWaiting()) { explainKey = ''; el.innerHTML = '<p class="ex-summary">Rookie is keeping the explanation hidden until you\'ve found your move.</p>'; return; }
  const fen = currentFen();
  const live = S.live && S.live.fen === fen && S.live.lines.length && (S.live.done || S.live.depth >= 10) ? S.live : null;
  const term = terminalScore(fen);
  const score = term || (live ? live.lines[0].score : (isOffline() ? null : scoreAt(S.ply)));
  const line = live ? live.lines[0] : (score ? { score, pv: [] } : null);
  const key = `${fen}|${live ? `${live.depth}:${(live.lines[0].pv || []).slice(0, 6).join(' ')}` : ''}|${score ? fmtScore(score) : ''}`;
  if (key === explainKey && el.innerHTML) return;
  explainKey = key;
  board.setMarks(null);
  const ex = explainPosition(fen, line);
  if (!ex) { el.innerHTML = '<p class="ex-summary">This position can\'t be explained.</p>'; return; }
  const SIDE = { w: 'White', b: 'Black' };
  const item = (r) => `<li class="ex-item" data-sq="${(r.squares || []).map(sqName).join(' ')}"><span class="ex-dot ${r.side}"></span><span>${esc(r.text)}</span></li>`;
  const list = (title, side, rs) => (rs.length
    ? `<h4 class="ex-h">${esc(title)}</h4><ul class="ex-list">${rs.map(item).join('')}</ul>` : '');
  let html = `<div class="ex-head">${score ? chip(score) : '<span class="eval-chip">…</span>'}<span class="ex-verdict">${esc(term ? (term.mate === 0 ? 'Checkmate' : 'Stalemate: a draw') : ex.verdict.text)}</span></div>`;
  if (!term) {
    html += `<div class="ex-rookie"><span class="ex-av">${coachSvg(30)}</span><p class="ex-summary">${esc(ex.summary)}</p></div>`;
    if (ex.side) {
      const o = ex.side === 'w' ? 'b' : 'w';
      html += list(`Why ${SIDE[ex.side]} is better`, ex.side, ex.pro);
      html += list(`What ${SIDE[o]} has`, o, ex.con);
    } else {
      html += list('White\'s pluses', 'w', ex.pro);
      html += list('Black\'s pluses', 'b', ex.con);
    }
    html += '<h4 class="ex-h">Stockfish\'s plan</h4>';
    if (ex.plan) {
      const turn = fenTurn(fen);
      let n = fenFullmove(fen), c = turn;
      const toks = ex.plan.san.map((m, k) => {
        let pre = '';
        if (c === 'w') pre = `${n}. `;
        else if (k === 0) pre = `${n}… `;
        if (c === 'b') n++;
        c = c === 'w' ? 'b' : 'w';
        return pre + esc(m);
      }).join(' ');
      html += `<p class="ex-plan">${esc(ex.plan.text)}</p><div class="ex-line">${toks}</div>`;
    } else {
      html += '<p class="ex-plan muted"><span class="spinner"></span>Stockfish is working out the main line…</p>';
    }
    if (ex.facts.length) html += `<ul class="ex-facts">${ex.facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`;
    html += '<p class="ex-note">These are rules of thumb read off the board. The number itself comes from Stockfish searching ahead, so the main line can matter more than any single factor. Point at a reason to see its squares.</p>';
  }
  el.innerHTML = html;
}
const SQ_FILES = 'abcdefgh';
function sqName(s) { return SQ_FILES[s & 7] + ((s >> 3) + 1); }

function renderEngineLines() {
  const el = $('engineLines');
  const show = !!(S.showLines && S.review && !S.running);
  el.hidden = !show;
  if (!show) { el.innerHTML = ''; return; }
  if (retryWaiting()) { el.innerHTML = '<div class="eline muted">Engine lines are hidden while you look for the move.</div>'; return; }
  const fen = currentFen();
  const live = S.live && S.live.fen === fen ? S.live : null;
  const head = `<div class="el-head"><span class="el-title">${uiIcon('chip', 14)} ${flavorName()}</span>`
    + `<span class="el-depth">${live && live.depth ? `depth ${live.depth}` : ''}${live && live.nps ? ` · ${Math.round(live.nps / 1000)} kN/s` : ''}</span></div>`;
  let body;
  const term = terminalScore(fen);
  if (term) {
    body = `<div class="eline muted">${term.mate === 0 ? `Checkmate · ${term.winner === 'white' ? 'White' : 'Black'} wins` : 'Stalemate · draw'}</div>`;
  } else if (!live || !live.lines.length) {
    body = '<div class="eline muted"><span class="spinner"></span>Calculating…</div>';
  } else {
    const turn = fenTurn(fen), num0 = fenFullmove(fen);
    body = live.lines.slice(0, 3).map((l, i) => {
      const sans = l.pvSan && l.pvSan.length ? l.pvSan : (l.pv || []);
      let n = num0, c = turn;
      const toks = sans.slice(0, 16).map((s, k) => {
        let pre = '';
        if (c === 'w') pre = `<span class="pvnum">${n}.</span>`;
        else if (k === 0) pre = `<span class="pvnum">${n}…</span>`;
        if (c === 'b') n++;
        c = c === 'w' ? 'b' : 'w';
        return `${pre}<span class="pvm" data-line="${i}" data-k="${k}">${esc(s)}</span>`;
      }).join(' ');
      return `<div class="eline" data-line="${i}">${chip(l.score)}<span class="pv">${toks}</span></div>`;
    }).join('');
  }
  el.innerHTML = head + body;
}

// ---------------------------------------------------------------- review run
function showView(v) {
  $('startView').hidden = v !== 'start';
  $('runView').hidden = v !== 'run';
  $('startFoot').hidden = v !== 'start';
  $('navFoot').hidden = v !== 'run';
  $('btnNew').hidden = v !== 'run';
  if (v !== 'run') $('panelBody').classList.remove('moves-mode');
  $('panelBody').scrollTop = 0;
}

function setRunning(on) {
  S.running = on;
  $('startBtn').disabled = on;
  $('progressBox').hidden = !on;
  $('tabs').hidden = on;
  if (on) { $('paneSummary').hidden = true; $('paneMoves').hidden = true; $('panelBody').classList.remove('moves-mode'); }
  $('cancelBtn').disabled = !on;
  document.body.classList.toggle('running', on);
}

function updateProgress(done, total, label) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  $('progressFill').style.width = `${pct}%`;
  $('progressPct').textContent = `${pct}%`;
  if (label) { $('progressText').textContent = label; return; }
  const n = total - 1;
  $('progressText').textContent = n <= 0 ? 'Analysing position…' : `Analysing move ${Math.min(Math.max(done, 1), n)} of ${n}`;
}

function graphValues() {
  if (S.review && Array.isArray(S.review.graph)) return S.review.graph;
  return S.evals.map((s) => (s ? winPct(s) : null));
}

async function startReview() {
  if (S.running) return;
  const text = $('pgnInput').value.trim();
  if (!text) { toast('Paste a PGN first, or load the sample game.', 'info'); $('pgnInput').focus(); return; }
  let game;
  try { game = parsePgn(text); } catch (e) { toast(`Couldn't read that PGN: ${errMsg(e)}`); return; }
  if (!game || !Array.isArray(game.moves)) { toast("Couldn't read that PGN."); return; }
  const depth = parseInt($('depthSelect').value, 10) || 14;

  stopLive();
  Object.assign(S, { live: null, game, review: null, explore: null, ply: 0, hoverArrow: null, barScore: null });
  S.evals = new Array(game.moves.length + 1).fill(null);
  if (S.userHint) {
    const u = S.userHint.toLowerCase();
    if ((game.headers?.Black || '').toLowerCase() === u) S.orientation = 'black';
    else if ((game.headers?.White || '').toLowerCase() === u) S.orientation = 'white';
    board.setOrientation(S.orientation);
  }

  const ctrl = new AbortController();
  S.reviewCtrl = ctrl;
  setRunning(true);
  showView('run');
  buildMoveList();
  graph.setMarkers([]);
  graph.setData(graphValues());
  updateProgress(0, S.evals.length, 'Loading Stockfish 19…');
  $('progressSub').textContent = currentFlavor() === 'full'
    ? 'Full strength: the first load downloads ~99 MB.' : 'Stockfish 19 Lite runs right here in your browser.';
  render();

  try {
    const eng = await getEngine('review', (d) => {
      if (S.reviewCtrl !== ctrl) return;
      const f = progressFraction(d);
      const label = f != null ? `Loading Stockfish 19… ${Math.round(f * 100)}%` : 'Loading Stockfish 19…';
      setEngineStatus('loading', label);
      $('progressText').textContent = label;
      if (f != null) { $('progressFill').style.width = `${Math.round(f * 100)}%`; $('progressPct').textContent = ''; }
    });
    if (S.reviewCtrl !== ctrl) return;
    setEngineStatus('busy', 'Reviewing game');
    updateProgress(0, S.evals.length);
    $('progressSub').textContent = `Depth ${depth} · ${flavorName()}`;
    const evals = await runReview(eng, game, {
      depth,
      signal: ctrl.signal,
      onProgress: (ev) => {
        if (S.reviewCtrl !== ctrl) return;
        S.evals[ev.index] = ev.score || null;
        updateProgress(ev.done, ev.total);
        graph.setData(graphValues());
        if (ev.index === S.ply) renderEvalBar();
      },
    });
    if (S.reviewCtrl !== ctrl) return;
    $('progressText').textContent = 'Classifying moves…';
    const review = reviewGame(game, evals);
    if (!review || !Array.isArray(review.moves)) throw new Error('The analysis returned no result.');
    S.review = review;
    S.reviewCtrl = null;
    finishReview();
    setEngineStatus('ready', `${flavorName()} ready`);
  } catch (e) {
    if (S.reviewCtrl !== ctrl) return;
    S.reviewCtrl = null;
    setRunning(false);
    if (e && e.name === 'AbortError') return;
    console.error(e);
    setEngineStatus('error', 'Engine error');
    toast(`Review failed: ${errMsg(e)}`);
    resetToStart();
  }
}

function cancelReview() {
  if (!S.reviewCtrl) return;
  S.reviewCtrl.abort();
  S.reviewCtrl = null;
  setRunning(false);
  setEngineStatus('idle', 'Review cancelled');
  toast('Review cancelled.', 'info');
  resetToStart();
}

function finishReview() {
  setRunning(false);
  graph.setData(graphValues());
  graph.setMarkers(S.review.moves
    .map((m, i) => ({ index: i + 1, cls: m.classification }))
    .filter((m) => GRAPH_MARKS.has(m.cls)));
  renderSummary();
  buildMoveList();
  S.ply = 0;
  S.explore = null;
  setTab('summary');
  render();
}

function resetToStart() {
  stopLive();
  Object.assign(S, { game: null, review: null, evals: [], explore: null, ply: 0, live: null, barScore: null, hoverArrow: null });
  showView('start');
  graph.setData([]);
  graph.setMarkers([]);
  graph.setCursor(null);
  previewInput();
}

// Show the pasted game's start position + names before a review starts.
function previewInput() {
  if (S.game) return;
  let fen = STARTPOS;
  const text = $('pgnInput').value.trim();
  if (text) {
    try { const g = parsePgn(text); if (g && g.startFen) fen = g.startFen; } catch { /* ignore while typing */ }
  }
  board.setPosition(fen, {});
  board.setLegal(null);
  board.setArrows([]);
  renderPlayers();
  renderEvalBar();
  renderNavState();
}

// ---------------------------------------------------------------- recent games
async function loadGames(ev) {
  ev?.preventDefault();
  const site = $('siteSelect').value;
  const user = $('userInput').value.trim();
  if (!user) { toast('Enter a username first.', 'info'); $('userInput').focus(); return; }
  const btn = $('loadGamesBtn');
  const list = $('gamesList');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';
  list.innerHTML = '<div class="games-empty"><span class="spinner"></span>Loading recent games…</div>';
  try {
    S.games = (await fetchRecentGames(site, user)) || [];
    S.userHint = user;
    renderGames(user);
  } catch (e) {
    list.innerHTML = '';
    toast(errMsg(e));
  } finally {
    btn.disabled = false;
    btn.textContent = 'Load';
  }
}

function resultFor(g, user) {
  const u = user.toLowerCase();
  const isW = (g.white || '').toLowerCase() === u, isB = (g.black || '').toLowerCase() === u;
  if (g.result === '1/2-1/2') return 'draw';
  if (!isW && !isB) return '';
  if (g.result === '1-0') return isW ? 'win' : 'loss';
  if (g.result === '0-1') return isB ? 'win' : 'loss';
  return '';
}

function renderGames(user) {
  const list = $('gamesList');
  if (!S.games.length) { list.innerHTML = '<div class="games-empty">No recent games found.</div>'; return; }
  const u = user.toLowerCase();
  const name = (n, elo) => `<span class="gname${(n || '').toLowerCase() === u ? ' me' : ''}">${esc(n || '?')}</span>${elo ? `<span class="gelo">(${esc(elo)})</span>` : ''}`;
  list.innerHTML = S.games.map((g, i) => {
    const res = resultFor(g, user);
    const resText = g.result === '1/2-1/2' ? '½-½' : esc(g.result || '*');
    return `<button type="button" class="game-item" data-i="${i}">`
      + `<span class="gres ${res}">${resText}</span>`
      + `<span class="gplayers"><span class="gline"><span class="pdot w"></span>${name(g.white, g.whiteElo)}</span>`
      + `<span class="gline"><span class="pdot b"></span>${name(g.black, g.blackElo)}</span></span>`
      + `<span class="gmeta"><span>${esc(g.date || '')}</span><span>${esc(g.timeControl || '')}</span></span></button>`;
  }).join('');
}

function pickGame(i) {
  const g = S.games[i];
  if (!g) return;
  $('pgnInput').value = g.pgn || '';
  for (const el of $('gamesList').querySelectorAll('.game-item')) el.classList.toggle('selected', el.dataset.i === String(i));
  if (S.userHint) {
    S.orientation = (g.black || '').toLowerCase() === S.userHint.toLowerCase() ? 'black' : 'white';
    board.setOrientation(S.orientation);
  }
  previewInput();
}

// ---------------------------------------------------------------- events
function flip() {
  S.orientation = S.orientation === 'white' ? 'black' : 'white';
  board.setOrientation(S.orientation);
  renderPlayers();
  renderEvalBar();
}

function toggleBest() {
  S.showBest = !S.showBest;
  renderArrows();
  renderNavState();
}

function bind() {
  $('brandLogo').innerHTML = logoSvg(30);
  $('headIcon').innerHTML = icon('best', 22);
  $('favicon').href = svgUrl(logoSvg(32));
  for (const el of document.querySelectorAll('[data-avatar]')) el.innerHTML = coachSvg(52);
  $('btnFirst').innerHTML = uiIcon('first');
  $('btnPrev').innerHTML = uiIcon('prev', 26);
  $('btnNext').innerHTML = uiIcon('next', 26);
  $('btnLast').innerHTML = uiIcon('last');
  $('btnFlip').innerHTML = uiIcon('flip');
  $('btnBest').innerHTML = uiIcon('arrow');
  $('btnLines').innerHTML = uiIcon('lines');

  $('startBtn').addEventListener('click', startReview);
  $('cancelBtn').addEventListener('click', cancelReview);
  $('sampleLink').addEventListener('click', () => {
    $('pgnInput').value = SAMPLE_PGN;
    S.userHint = null;
    for (const el of $('gamesList').querySelectorAll('.game-item.selected')) el.classList.remove('selected');
    previewInput();
  });
  $('clearLink').addEventListener('click', () => { $('pgnInput').value = ''; previewInput(); $('pgnInput').focus(); });
  let previewTimer = 0;
  $('pgnInput').addEventListener('input', () => { clearTimeout(previewTimer); previewTimer = setTimeout(previewInput, 250); });
  $('userForm').addEventListener('submit', loadGames);
  $('gamesList').addEventListener('click', (e) => {
    const b = e.target.closest('.game-item');
    if (b) pickGame(parseInt(b.dataset.i, 10));
  });
  $('gamesList').addEventListener('dblclick', (e) => { if (e.target.closest('.game-item')) startReview(); });
  $('engineSelect').addEventListener('change', () => {
    const d = $('depthSelect');
    if (currentFlavor() === 'full' && d.value === '14') d.value = '18';
    if (currentFlavor() === 'lite' && d.value === '18') d.value = '14';
  });

  $('btnNew').addEventListener('click', () => {
    if (S.reviewCtrl) { S.reviewCtrl.abort(); S.reviewCtrl = null; setRunning(false); }
    resetToStart();
  });
  const soundBtn = $('soundBtn');
  const renderSoundBtn = () => {
    const onNow = isSoundOn();
    soundBtn.classList.toggle('off', !onNow);
    soundBtn.title = onNow ? 'Move sounds on (M)' : 'Move sounds off (M)';
    soundBtn.setAttribute('aria-pressed', onNow ? 'true' : 'false');
  };
  const toggleSound = () => { setSoundOn(!isSoundOn()); renderSoundBtn(); };
  soundBtn.addEventListener('click', toggleSound);
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey
        && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) toggleSound();
  });
  renderSoundBtn();
  $('btnFirst').addEventListener('click', () => goTo(0));
  $('btnPrev').addEventListener('click', prev);
  $('btnNext').addEventListener('click', next);
  $('btnLast').addEventListener('click', () => goTo(totalPlies()));
  $('btnFlip').addEventListener('click', flip);
  $('playerBottom').addEventListener('click', (e) => { if (e.target.closest('[data-flip]')) flip(); });
  $('btnBest').addEventListener('click', toggleBest);
  $('btnLines').addEventListener('click', () => {
    S.showLines = !S.showLines;
    if (S.showLines && S.review && S.tab !== 'moves') setTab('moves');
    renderNavState();
    scheduleLive();
  });
  $('tabs').addEventListener('click', (e) => { const t = e.target.closest('.tab'); if (t) setTab(t.dataset.tab); });
  $('explainBox').addEventListener('mouseover', (e) => {
    const li = e.target.closest('.ex-item');
    board.setMarks(li && li.dataset.sq ? li.dataset.sq.split(' ') : null);
  });
  $('explainBox').addEventListener('mouseleave', () => board.setMarks(null));
  $('coachBubble').addEventListener('click', onCoachClick);
  $('rookieNotes').addEventListener('click', (e) => {
    const r = e.target.closest('[data-retry]');
    if (r) { startRetry(parseInt(r.dataset.retry, 10)); return; }
    const g = e.target.closest('[data-ply]');
    if (g) goTo(parseInt(g.dataset.ply, 10));
  });
  $('reviewMovesBtn').addEventListener('click', () => { setTab('moves'); if (S.ply === 0 && totalPlies()) goTo(1); });

  $('moveList').addEventListener('click', (e) => {
    const c = e.target.closest('.mcell[data-ply]');
    if (c) goTo(parseInt(c.dataset.ply, 10));
  });
  $('classTable').addEventListener('click', (e) => {
    const b = e.target.closest('.ccount');
    if (!b || !S.review) return;
    const { cls, color } = b.dataset;
    const cur = isOffline() ? S.explore.branch : S.ply;
    const hits = S.review.moves.filter((m) => m.classification === cls && m.color === color);
    if (!hits.length) return;
    goTo((hits.find((m) => m.ply > cur) || hits[0]).ply);
  });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-act="back"]')) backToGame(); });
  $('variation').addEventListener('click', (e) => {
    const b = e.target.closest('.vmove');
    if (!b || !S.explore) return;
    S.explore.idx = parseInt(b.dataset.vidx, 10);
    render({ animate: false });
  });

  const lines = $('engineLines');
  lines.addEventListener('click', (e) => {
    const m = e.target.closest('.pvm');
    if (m) playLine(parseInt(m.dataset.line, 10), parseInt(m.dataset.k, 10));
  });
  lines.addEventListener('mouseover', (e) => {
    const row = e.target.closest('.eline[data-line]');
    let arrow = null;
    if (row && S.live && S.live.fen === currentFen()) {
      const l = S.live.lines[parseInt(row.dataset.line, 10)];
      if (l && l.pv && l.pv[0]) arrow = { from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4) };
    }
    if (JSON.stringify(arrow) !== JSON.stringify(S.hoverArrow)) { S.hoverArrow = arrow; renderArrows(); }
  });
  lines.addEventListener('mouseleave', () => { if (S.hoverArrow) { S.hoverArrow = null; renderArrows(); } });

  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'f' || e.key === 'F') { flip(); return; }
    if ((e.key === 'e' || e.key === 'E') && S.review && !S.running && !$('runView').hidden) { setTab(S.tab === 'explain' ? 'moves' : 'explain'); return; }
    if (!S.game || $('runView').hidden) return;
    switch (e.key) {
      case 'ArrowLeft': e.preventDefault(); prev(); break;
      case 'ArrowRight': e.preventDefault(); next(); break;
      case 'ArrowUp': case 'Home': e.preventDefault(); if (!S.running) goTo(0); break;
      case 'ArrowDown': case 'End': e.preventDefault(); if (!S.running) goTo(totalPlies()); break;
      case ' ': e.preventDefault(); toggleBest(); break;
      default: break;
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLive();
    else if (S.review) scheduleLive();
  });
}

// ---------------------------------------------------------------- boot
bind();
showView('start');
setTab('summary');
previewInput();
