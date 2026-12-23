// alice.js - Alice, Rookie's natural voice: a speech model that runs in this browser, on the
// graphics card. It is a big download, so nothing is fetched until the user asks for it; the
// browser then keeps it (Cache storage). Nothing she says leaves the device.
//
//   await findAlice()   can she run here, and is she downloaded? Sets the state.
//   alice.state         'none' (can't run here) | 'offered' | 'loading' | 'ready' | 'failed'
//   alice.kept, alice.progress (0..1), alice.problem   onAlice(fn): called when any changes
//   loadAlice() -> true once ready   restAlice(): free the graphics card   removeAlice()
//   prepareLines(sentences)          make these next, in this order
//   await sayLine(parts, {rate, signal, onStart, onPart}) -> false if she couldn't

import { MODEL_ID } from './aliceFiles.js';
import { forSpeech } from './voice.js';

const MODEL_KEY = `https://huggingface.co/${MODEL_ID}/resolve/main/onnx/model.onnx`;   // where the library keeps it
const CACHES = ['transformers-cache', 'kokoro-voices'];
const TOO_SLOW = 0.8;
const LINE_TIMEOUT = 15000, KEEP_LINES = 40;

export const alice = { state: 'none', kept: false, progress: 0, problem: '' };
const listeners = new Set();
export const onAlice = (fn) => listeners.add(fn);
function set(patch) {
  Object.assign(alice, patch);
  for (const fn of listeners) fn();
}

/** Spelled so that she reads it right: "A 4" would be "uh four", and "Ruy" would be "rye". */
export const forAlice = (text) => forSpeech(text).replace(/\bA ([1-8])\b/g, 'A$1').replace(/\bRuy\b/g, 'Rooey');

async function isKept() {
  try { return await caches.has(CACHES[0]) && !!await (await caches.open(CACHES[0])).match(MODEL_KEY); } catch { return false; }
}

let found = null;
export function findAlice() {
  found ??= (async () => {
    // Phones have WebGPU too, but not the memory for this.
    const phone = navigator.userAgentData?.mobile ?? /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    const adapter = phone || !window.isSecureContext ? null : await navigator.gpu?.requestAdapter().catch(() => null);
    if (!adapter || adapter.info?.isFallbackAdapter || adapter.isFallbackAdapter) return;
    set({ state: 'offered', kept: await isKept() });
  })();
  return found;
}

// ---------------------------------------------------------------- the worker and its lines
let worker = null, starting = null, settle = null;
let nextId = 1, busy = null, wanted = [], slowInARow = 0;
const lines = new Map();        // key -> {parts, clip: Promise<{url, starts}|null>, resolve}
const keyOf = (parts) => parts.join('|');

function close() {
  worker?.terminate();
  worker = null;
  starting = busy = null;
  wanted = [];
  for (const line of lines.values()) { line.resolve(null); line.clip.then((c) => c && URL.revokeObjectURL(c.url)); }
  lines.clear();
  settle?.(false);
  settle = null;
}

function fail(problem) {
  console.warn('Alice:', problem);
  close();
  set({ state: 'failed', problem });
}

const SLOW = 'This graphics card is too slow for Alice to keep up';

function onMessage({ data }) {
  if (data.progress !== undefined) {
    // Whole percents only, so the page isn't redrawn for every chunk.
    if (Math.floor(data.progress * 100) > Math.floor(alice.progress * 100)) set({ progress: data.progress });
  } else if (data.failed) fail(/fetch|network|\d{3}$/i.test(data.failed) ? 'The download failed' : 'Alice doesn\'t run in this browser');
  else if (data.ready) {
    if (data.pace > TOO_SLOW) { fail(SLOW); return; }
    const loaded = worker;
    isKept().then((kept) => {
      if (worker !== loaded) return;
      set({ state: 'ready', kept, progress: 1 });
      settle?.(true);
      settle = null;
      work();
    });
  } else if (data.id === busy?.id) {
    const { line } = busy;
    busy = null;
    slowInARow = data.pace > 1 ? slowInARow + 1 : 0;
    if (data.error) { console.warn('Alice:', data.error); line.resolve(null); }
    else line.resolve({ url: URL.createObjectURL(new Blob([data.wav], { type: 'audio/wav' })), starts: data.starts });
    if (slowInARow >= 4) fail(SLOW); else work();
  }
}

/** Load her, downloading first if need be. */
export function loadAlice() {
  clearTimeout(resting);
  if (starting) return starting;
  if (alice.state === 'none') return Promise.resolve(false);
  starting = new Promise((resolve) => { settle = resolve; });
  const promise = starting;
  slowInARow = 0;
  set({ state: 'loading', progress: 0, problem: '' });
  worker = new Worker(new URL('./aliceWorker.js', import.meta.url), { type: 'module' });
  worker.onmessage = onMessage;
  worker.onerror = (e) => { e.preventDefault(); fail('Alice doesn\'t run in this browser'); };
  return promise;
}

/** Stop loading, or let go of her and the memory she uses. The download is kept. */
export function closeAlice() {
  clearTimeout(resting);
  if (!worker) return;
  close();
  set({ state: 'offered', progress: 0 });
}

let resting = 0;
/** Close her after a while, unless she is needed again. */
export function restAlice() {
  clearTimeout(resting);
  resting = setTimeout(() => { if (alice.state === 'ready') closeAlice(); }, 60000);
}

export async function removeAlice() {
  closeAlice();
  try { for (const name of CACHES) await caches.delete(name); } catch { /* storage is blocked: nothing was kept */ }
  set({ state: 'offered', kept: false, problem: '' });
}

/** Give the worker its next line; one at a time, so that a line needed now isn't stuck in a queue. */
function work() {
  if (busy || alice.state === 'none' || !worker) return;
  while (wanted.length) {
    const line = wanted.shift();
    if (line.asked) continue;
    line.asked = true;
    busy = { id: nextId++, line };
    worker.postMessage({ id: busy.id, parts: line.parts.map(forAlice) });
    return;
  }
}

function lineFor(parts) {
  const key = keyOf(parts);
  let line = lines.get(key);
  if (line) lines.delete(key);                // put back as the newest
  else {
    line = { parts, asked: false };
    line.clip = new Promise((resolve) => { line.resolve = resolve; });
  }
  lines.set(key, line);
  return line;
}

export function prepareLines(sentences) {
  if (!worker) return;
  wanted = sentences.map(lineFor).filter((line) => !line.asked);
  for (const [key, line] of lines) {
    if (lines.size <= KEEP_LINES) break;
    if (line === busy?.line || wanted.includes(line)) continue;
    lines.delete(key);
    line.resolve(null);
    line.clip.then((c) => c && URL.revokeObjectURL(c.url));
  }
  work();
}

const player = new Audio();     // one for all lines: browsers that ask for a click remember it per player

/** Say a sentence. `onPart(i)` is called as each part begins. */
export async function sayLine(parts, { rate = 1, signal, onStart, onPart }) {
  if (!worker) return false;
  const line = lineFor(parts);
  if (!line.asked) { wanted = [line, ...wanted.filter((l) => l !== line)]; work(); }
  let timer, stop;
  const stopped = new Promise((resolve) => { stop = () => resolve(null); signal?.addEventListener('abort', stop, { once: true }); });
  const late = new Promise((resolve) => { timer = setTimeout(resolve, LINE_TIMEOUT, null); });
  try {
    const clip = signal?.aborted ? null : await Promise.race([line.clip, stopped, late]);
    if (!clip || signal?.aborted) return false;
    player.src = clip.url;
    player.defaultPlaybackRate = player.playbackRate = rate;
    const ended = new Promise((resolve) => { player.onended = () => resolve(true); player.onerror = () => resolve(false); });
    try { await player.play(); } catch { return false; }
    onStart?.();
    let next = 0;
    const listen = () => { while (next < clip.starts.length && player.currentTime >= clip.starts[next] - 0.03) onPart?.(next++); };
    listen();
    const ear = setInterval(listen, 25);
    const stuck = new Promise((resolve) => { clearTimeout(timer); timer = setTimeout(resolve, ((player.duration || 30) * 1000) / rate + 3000); });
    await Promise.race([ended, stopped, stuck]);
    clearInterval(ear);
    if (signal?.aborted) return false;
    while (next < clip.starts.length) onPart?.(next++);
    return true;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
    if (signal?.aborted) player.pause();
  }
}
