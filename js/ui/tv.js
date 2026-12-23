// tv.js - RookieTV: Rookie presents the whole game like a video. The script comes from
// rookie/show.js; this plays it: moves on the board, captions, Rookie's voice, the controls.
//
// S.show = {beats, chapters, title, i: the beat being played, ctrl: AbortController while
//           playing (null = paused), speed, arrows, score: of a line that wasn't played}
// While S.show is set the board belongs to the show: nav.js, live.js, lineReview.js and
// boardPanel.js look at it.

import { Board } from '../chess/chess.js';
import { buildShow, canShow } from '../rookie/show.js';
import { reactRookie } from '../look/reactions.js';
import { studioSvg, uiIcon } from '../look/icons.js';
import { canSpeak, isVoiceOn, setVoiceOn, speak, onVoices } from '../look/voice.js';
import { S, stage } from './state.js';
import { fenAtPly, isExploring, playerInfo } from './position.js';
import { render, setTab } from './nav.js';
import { shownHeaders } from './boardPanel.js';
import { stopLive } from './live.js';
import { clearRetry } from './retry.js';
import { showView } from './reviewRun.js';
import { $, esc, toast } from './dom.js';

const ARROW = { good: { color: '#4fc98a', opacity: 0.85 } };
const SPEEDS = [1, 1.25, 1.5, 2];
let speed = 1;

export const tvRookieEl = () => $('tvRookie');

/** Resolves after `ms` at the chosen speed; rejects when the show is paused or skipped. */
function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const stop = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms / speed);
    signal.addEventListener('abort', stop, { once: true });
  });
}

const readingTime = (text) => 700 + text.length * 58;

async function say(sentences, signal) {
  for (const text of sentences) {
    $('tvCaption').textContent = text;
    tvRookieEl().classList.add('talking');
    const start = performance.now();
    if (isVoiceOn() && canSpeak()) await speak(text, { rate: 1.05 * speed, signal });
    // Without a voice, or with one that failed, leave time to read the caption.
    const left = readingTime(text) - (performance.now() - start) * speed;
    if (left > readingTime(text) / 2) await sleep(left, signal);
    if (signal.aborted) throw signal.reason;
    tvRookieEl().classList.remove('talking');
    await sleep(220, signal);
  }
}

/** Show game position `ply`, off any side line. */
function showPly(ply, animate = true) {
  if (S.ply === ply && !isExploring(S)) { render(); return; }
  S.explore = null;
  S.ply = ply;
  render({ animate });
}

async function playMoves({ at, plies, text }, signal) {
  const total = text.reduce((ms, t) => ms + readingTime(t), 0);
  const gap = Math.max(650, Math.min(1500, (total * 0.7) / plies));
  for (let k = 1; k <= plies; k++) {
    await sleep(k === 1 ? 350 : gap, signal);
    showPly(at + k);
  }
}

/** Try moves that weren't played, one by one, as a side line of the game. */
async function playLine({ at, line }, signal) {
  const b = new Board(fenAtPly(S.game, at));
  const moves = [];
  for (const san of line.sans) {
    const m = b.move(san);
    if (!m) break;
    moves.push({ fen: b.fen(), san: m.san, uci: m.uci, from: m.from, to: m.to });
  }
  S.show.score = line.score;
  await sleep(1300, signal);
  S.show.arrows = [];
  S.explore = { branch: at, line: moves, idx: 0 };
  for (let k = 1; k <= moves.length; k++) {
    S.explore.idx = k;
    render({ animate: true });
    await sleep(1150, signal);
  }
}

async function playBeat(beat, signal) {
  S.show.score = null;
  S.show.arrows = beat.arrows.map(({ from, to, kind }) => ({ from, to, ...ARROW[kind] }));
  showPly(beat.at);
  stage.board.setMarks(beat.marks);
  if (beat.mood) reactRookie(beat.mood, tvRookieEl());
  await Promise.all([say(beat.text, signal),
    beat.plies ? playMoves(beat, signal) : beat.line ? playLine(beat, signal) : null]);
  if (beat.wait) {
    $('tvStage').classList.add('thinking');
    try { await sleep(beat.wait, signal); } finally { $('tvStage').classList.remove('thinking'); }
  }
  await sleep(beat.line ? 700 : 250, signal);
}

async function play() {
  const show = S.show;
  if (!show || show.ctrl) return;
  if (show.i >= show.beats.length) show.i = 0;
  const ctrl = new AbortController();
  const { signal } = ctrl;
  show.ctrl = ctrl;
  renderControls();
  try {
    for (; show.i < show.beats.length; show.i++) {
      renderProgress();
      await playBeat(show.beats[show.i], signal);
    }
    show.ctrl = null;
    renderControls();
  } catch (e) {
    if (signal.aborted) return;            // paused, skipped or closed
    console.error(e);
    show.ctrl = null;
    renderControls();
    toast('RookieTV lost its picture. Press play to carry on.');
  }
}

export function pauseShow() {
  const show = S.show;
  if (!show?.ctrl) return;
  show.ctrl.abort();
  show.ctrl = null;
  tvRookieEl().classList.remove('talking');
  renderControls();
}

export const togglePlay = () => (S.show?.ctrl ? pauseShow() : play());

/** Jump to beat `i`, carrying on if the show was playing. */
function seek(i) {
  const show = S.show;
  if (!show) return;
  const playing = !!show.ctrl;
  pauseShow();
  show.i = Math.max(0, Math.min(show.beats.length - 1, i));
  if (playing) { play(); return; }
  const beat = show.beats[show.i];
  show.arrows = [];
  show.score = null;
  showPly(beat.at, false);
  stage.board.setMarks(null);
  $('tvCaption').textContent = beat.text[0] ?? '';
  renderProgress();
  renderControls();
}

export const skip = (n) => seek((S.show?.i ?? 0) + n);

// ---------------------------------------------------------------- the studio
function chapterNow() {
  const { chapters, i } = S.show;
  return chapters.findLastIndex((c) => c.beat <= i);
}

function renderProgress() {
  const { beats, chapters, i } = S.show;
  const now = chapterNow();
  $('tvBarFill').style.width = `${(100 * Math.min(i, beats.length)) / beats.length}%`;
  $('tvBar').setAttribute('aria-valuenow', String(i + 1));
  $('tvBar').setAttribute('aria-valuetext', chapters[now]?.title ?? '');
  for (const [k, b] of $('tvChapters').querySelectorAll('button').entries()) {
    b.classList.toggle('active', k === now);
    if (k === now) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  }
}

function renderControls() {
  const show = S.show;
  if (!show) return;
  const playing = !!show.ctrl, ended = !playing && show.i >= show.beats.length;
  const label = playing ? 'Pause' : ended ? 'Watch again' : 'Play';
  $('tvStage').classList.toggle('paused', !playing);
  $('tvPlay').innerHTML = uiIcon(playing ? 'pause' : 'play', 24);
  $('tvPlay').setAttribute('aria-label', label);
  $('tvPlay').title = `${label} (Space)`;
  $('tvBack').disabled = show.i <= 0;
  $('tvNext').disabled = show.i >= show.beats.length - 1;
  $('tvSpeed').textContent = `${speed}×`;
  $('tvSpeed').setAttribute('aria-label', `Speed: ${speed} times`);
  const can = canSpeak(), on = can && isVoiceOn();
  $('tvVoice').disabled = !can;
  $('tvVoice').classList.toggle('on', on);
  $('tvVoice').setAttribute('aria-pressed', String(on));
  $('tvVoice').title = can ? `Rookie's voice ${on ? 'on' : 'off'}` : 'This browser has no built-in English voice, so Rookie uses captions';
}

export function startShow() {
  if (S.running || !canShow(S.review)) { toast('RookieTV needs a finished game with every move checked.', 'info'); return; }
  const name = (c) => playerInfo(shownHeaders(), c).name;
  stopShow();
  clearRetry();
  stopLive();
  S.hoverArrow = null;
  S.show = { ...buildShow(S.review, S.game, { w: name('w'), b: name('b') }), i: 0, ctrl: null, arrows: [], score: null };
  const { board } = stage;
  if (board.drawing) board.setDrawing(false);
  if (!$('tvStage').firstElementChild) $('tvStage').innerHTML = `${studioSvg()}<div class="tv-think" aria-hidden="true"><i></i><i></i><i></i></div>`;
  $('tvTitle').textContent = S.show.title;
  $('tvBar').setAttribute('aria-valuemax', String(S.show.beats.length));
  $('tvChapters').innerHTML = S.show.chapters.map((c, k) =>
    `<li><button type="button" data-beat="${c.beat}"><span>${k + 1}</span>${esc(c.title)}</button></li>`).join('');
  showView('tv');
  play();
}

/** End the show without drawing anything (another view takes over). */
export function stopShow() {
  if (!S.show) return;
  S.show.ctrl?.abort();
  S.show = null;
  $('tvStage').classList.remove('thinking');
  tvRookieEl()?.classList.remove('talking');
  stage.board.setMarks(null);
}

/** Back to the review, at the game move the show had reached. */
export function leaveShow() {
  if (!S.show) return;
  if (isExploring(S)) S.ply = S.explore.branch;
  S.explore = null;
  stopShow();
  showView('run');
  setTab(S.ply ? 'moves' : 'summary');
  render();
}

export function bindTv() {
  $('tvPlay').addEventListener('click', togglePlay);
  $('tvStage').addEventListener('click', togglePlay);
  $('tvBack').addEventListener('click', () => skip(-1));
  $('tvNext').addEventListener('click', () => skip(1));
  $('tvExit').addEventListener('click', leaveShow);
  $('tvSpeed').addEventListener('click', () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; renderControls(); });
  $('tvVoice').addEventListener('click', () => {
    const playing = !!S.show?.ctrl;
    pauseShow();
    setVoiceOn(!isVoiceOn());
    renderControls();
    if (playing) play();
  });
  $('tvChapters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-beat]');
    if (b) seek(parseInt(b.dataset.beat, 10));
  });
  onVoices(renderControls);
}
