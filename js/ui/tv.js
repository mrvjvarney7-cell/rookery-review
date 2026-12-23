// tv.js - RookieTV: Rookie presents the whole game like a video. The script comes from
// rookie/show.js; this plays it: moves on the board, captions, Rookie's voice, the controls.
//
// S.show = {beats, chapters, title, deep, i: the beat being played, ctrl: AbortController while
//           playing (null = paused), arrows, score: of a line that wasn't played}
// While S.show is set the board belongs to the show: nav.js, live.js, lineReview.js and
// boardPanel.js look at it.

import { Board } from '../chess/chess.js';
import { buildShow, canShow, MOVE } from '../rookie/show.js';
import { Phrasebook } from '../rookie/phrases.js';
import { reactRookie } from '../look/reactions.js';
import { studioSvg, studioBoard, uiIcon } from '../look/icons.js';
import { pieceUrl } from '../look/pieces.js';
import { getSetting } from '../look/settings.js';
import { canSpeak, isVoiceOn, setVoiceOn, speak, onVoices, voiceList, currentVoice, setVoice } from '../look/voice.js';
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
const phrases = new Phrasebook();     // kept, so the next show starts with other lines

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

const readingTime = (text) => 450 + text.length * 58;
const MOVE_TIME = 1000;     // the least time a move stands on the board before the next

/** A sentence cut at its moves: [{text, cue}], where the board makes a move as Rookie gets to
 *  `cue` in the part's text (null: no move). Words before the first move belong to its part. */
function partsOf(sentence) {
  const [lead, ...moves] = sentence.split(MOVE);
  if (!moves.length) return [{ text: lead, cue: null }];
  return moves.map((text, i) => (i ? { text, cue: 0 } : { text: lead + text, cue: lead.length }));
}

/** Say one sentence, calling `step` as each of its moves is named. */
async function saySentence(sentence, step, signal) {
  const parts = partsOf(sentence);
  $('tvCaption').innerHTML = `<span>${parts.map((p) => `<span class="tv-part">${esc(p.text)}</span>`).join('')}</span>`;
  const spans = $('tvCaption').querySelectorAll('.tv-part');
  for (const [i, { text, cue }] of parts.entries()) {
    if (parts.length > 1) spans.forEach((el, k) => el.classList.toggle('now', k === i));
    tvRookieEl().classList.add('talking');
    const start = performance.now(), voiced = isVoiceOn() && canSpeak();
    let made = cue === null ? Infinity : 0;
    const move = () => { if (!made && !signal.aborted) { made = performance.now(); step(); } };
    if (voiced) await speak(text, { rate: speed, signal, cue: made ? null : { index: cue, fn: move } });
    else if (cue) await sleep(cue * 58, signal);
    if (signal.aborted) throw signal.reason;
    move();
    // Without a voice, or with one that failed, leave time to read the caption.
    const left = readingTime(text) - (performance.now() - start) * speed;
    if (left > readingTime(text) / 2) await sleep(left, signal);
    const stood = (performance.now() - made) * speed;
    if (cue !== null && stood < MOVE_TIME) await sleep(MOVE_TIME - stood, signal);
    if (i === parts.length - 1) tvRookieEl().classList.remove('talking');
  }
  await sleep(260, signal);
}

/** Show game position `ply`, off any side line. */
function showPly(ply, animate = true) {
  if (S.ply !== ply || isExploring(S)) {
    S.explore = null;
    S.ply = ply;
    render({ animate });
  } else render();
  watchBoard();
}

/** One function per move of the beat, making it on the board. */
function movesOf({ at, plies, line }) {
  if (!line) return Array.from({ length: plies }, (_, k) => () => showPly(at + k + 1));
  // Moves that weren't played are shown as a side line of the game.
  const b = new Board(fenAtPly(S.game, at)), moves = [];
  for (const san of line.sans) {
    const m = b.move(san);
    if (!m) break;
    moves.push({ fen: b.fen(), san: m.san, uci: m.uci, from: m.from, to: m.to });
  }
  return moves.map((_, k) => () => {
    S.show.arrows = [];
    S.show.score = line.score;
    S.explore = { branch: at, line: moves, idx: k + 1 };
    render({ animate: true });
    watchBoard();
  });
}

async function playBeat(beat, signal) {
  S.show.score = null;
  S.show.arrows = beat.arrows.map(({ from, to, kind }) => ({ from, to, ...ARROW[kind] }));
  showPly(beat.at);
  stage.board.setMarks(beat.marks);
  // Rookie turns her eye to the viewer when she isn't talking about the board.
  tvRookieEl().classList.toggle('to-you', !!beat.mood && !beat.plies);
  if (beat.mood) reactRookie(beat.mood, tvRookieEl());
  const moves = movesOf(beat);
  const step = () => moves.shift()?.();
  for (const sentence of beat.text) await saySentence(sentence, step, signal);
  while (moves.length) { step(); await sleep(MOVE_TIME, signal); }
  if (beat.wait) {
    $('tvStage').classList.add('thinking');
    try { await sleep(beat.wait, signal); } finally { $('tvStage').classList.remove('thinking'); }
  }
  if (beat.line) await sleep(700, signal);
}

/** The studio's screen shows the position on the board, and Rookie's eye follows the move. */
function watchBoard() {
  const last = isExploring(S) ? S.explore.line[S.explore.idx - 1] : S.game.moves[S.ply - 1];
  const fen = isExploring(S) ? last.fen : fenAtPly(S.game, S.ply);
  $('tvScreen').innerHTML = studioBoard(fen, last ? [last.from, last.to] : [], (code) => pieceUrl(code, getSetting('set')));
  const rank = last ? Number(last.to[1]) : 4.5;
  tvRookieEl().style.setProperty('--gaze', `${(4.5 - rank) * 0.9}px`);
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
  $('tvCaption').textContent = (beat.text[0] ?? '').replaceAll(MOVE, '');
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

/** The list of voices; online ones are kept apart, with a note on what choosing one means. */
function renderVoices() {
  const all = voiceList(), now = currentVoice();
  const group = (label, list) => (list.length ? `<optgroup label="${label}">${list.map((v) =>
    `<option value="${esc(v.id)}"${v.id === now?.id ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</optgroup>` : '');
  $('tvSpeaker').innerHTML = group('On this device', all.filter((v) => !v.online)) + group('Online, more natural', all.filter((v) => v.online))
    || '<option>Captions only</option>';
  $('tvSpeaker').disabled = !all.length;
  if (all.length && !now) $('tvSpeaker').selectedIndex = -1;
  $('tvSpeakerNote').hidden = !now?.online;
}

/** Start the show over the finished review; `deep` for the deep dive. */
export function startShow({ deep = false } = {}) {
  if (S.running || !canShow(S.review)) { toast('RookieTV needs a finished game with every move checked.', 'info'); return; }
  const name = (c) => playerInfo(shownHeaders(), c).name;
  stopShow();
  clearRetry();
  stopLive();
  S.hoverArrow = null;
  S.show = { ...buildShow(S.review, S.game, { w: name('w'), b: name('b') }, { deep, book: phrases }), deep, i: 0, ctrl: null, arrows: [], score: null };
  const { board } = stage;
  if (board.drawing) board.setDrawing(false);
  if (!$('tvStage').firstElementChild) $('tvStage').innerHTML = `${studioSvg()}<div class="tv-think" aria-hidden="true"><i></i><i></i><i></i></div>`;
  $('tvTitle').textContent = `${deep ? 'DEEP DIVE: ' : ''}${S.show.title}`;
  for (const b of $('tvLength').children) b.setAttribute('aria-pressed', String((b.dataset.deep === '1') === deep));
  renderVoices();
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
  $('tvSpeaker').addEventListener('change', (e) => {
    const playing = !!S.show?.ctrl;
    pauseShow();
    setVoice(e.target.value);
    setVoiceOn(true);
    renderVoices();
    renderControls();
    if (playing) play();
  });
  $('tvLength').addEventListener('click', (e) => {
    const b = e.target.closest('[data-deep]');
    if (b && S.show && (b.dataset.deep === '1') !== S.show.deep) startShow({ deep: b.dataset.deep === '1' });
  });
  onVoices(() => { if (S.show) { renderVoices(); renderControls(); } });
}
