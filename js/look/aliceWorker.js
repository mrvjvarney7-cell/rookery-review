// aliceWorker.js - runs Alice, the natural voice (voice/README.md), on the graphics card.
//
//   in:  {id, parts: ['Reed plays ', 'knight f3, ', ...]}   one sentence, cut at its moves
//   out: {progress: 0..1} while loading, {ready, pace}, then for each request
//        {id, wav: ArrayBuffer, starts: [seconds at which each part begins], pace}
//        or {id, error};  {failed} when she can't be loaded
//   pace: time to make the speech / time to say it; above 1 she can't keep up

import { MODEL_ID, DOWNLOAD } from './aliceFiles.js';

const VOICE = new URL('../../voice/', import.meta.url).href;
const PARTS = 4, RATE = 24000, FRAME = 600;
const realFetch = self.fetch.bind(self);

// ---------------------------------------------------------------- loading
let loaded = 0;
/** The body of a response, reporting its progress. */
async function* chunks(response) {
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    loaded += value.length;
    postMessage({ progress: Math.min(1, loaded / DOWNLOAD) });
    yield value;
  }
}

async function get(file) {
  const r = await realFetch(VOICE + file);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return r;
}

const streamed = (iterator, headers) => new Response(new ReadableStream({
  async pull(c) {
    try {
      const { done, value } = await iterator.next();
      if (done) c.close(); else c.enqueue(value);
    } catch (e) { c.error(e); }
  },
}), { headers });

async function* wholeModel() {
  for (let i = 0; i < PARTS; i++) yield* chunks(await get(`model.onnx.${i}`));
}

// The library asks Hugging Face for its files. They are all on this site, so every request is
// answered from voice/ and nothing goes anywhere else.
self.fetch = async (request, options) => {
  const url = String(request?.url ?? request);
  if (/^(blob|data):/.test(url)) return realFetch(request, options);
  const file = url.split(/[?#]/)[0].split('/').pop();
  if (file === 'model.onnx') return streamed(wholeModel(), { 'Content-Type': 'application/octet-stream' });
  if (file.endsWith('.wasm')) return streamed(chunks(await get(file)), { 'Content-Type': 'application/wasm' });
  if (/\.(json|bin)$/.test(file)) return realFetch(VOICE + file);
  throw new Error(`Alice asked for ${url}`);
};

let tts, tokens = 0, durations = null, probing = false;

async function load() {
  const { KokoroTTS, env } = await import(`${VOICE}kokoro.web.js`);
  env.wasmPaths = VOICE;
  // "fp32" is how the model calculates, whatever its weights are: tools/voice_model.py.
  tts = await KokoroTTS.from_pretrained(MODEL_ID, { dtype: 'fp32', device: 'webgpu' });
  // Listen in on the two steps of generate(): how many tokens a text becomes, and how long
  // the model makes each of them last.
  const { tokenizer, model } = tts;
  tts.tokenizer = (phonemes, o) => {
    const r = tokenizer(phonemes, o);
    tokens = r.input_ids.dims.at(-1);
    if (probing) throw PROBED;
    return r;
  };
  tts.model = async (inputs) => {
    const out = await model(inputs);
    durations = out.durations.data;
    return out;
  };
}
const PROBED = new Error('only counting');

/** How many tokens come before the text that follows `text` (the end marker is not one). */
async function tokensOf(text) {
  if (!text.trim()) return 1;
  probing = true;
  try { await tts.generate(text, { voice: 'bf_alice' }); } catch (e) { if (e !== PROBED) throw e; } finally { probing = false; }
  return tokens - 1;
}

// ---------------------------------------------------------------- speaking
/** 16-bit mono WAV. */
function wav(samples) {
  const v = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return v.buffer;
}

async function say(parts) {
  const began = performance.now();
  const before = [];
  for (let i = 0; i < parts.length; i++) before.push(await tokensOf(parts.slice(0, i).join('')));
  const { audio } = await tts.generate(parts.join(''), { voice: 'bf_alice' });
  if (!audio.length || audio.some(Number.isNaN)) throw new Error('broken sound');
  // Cut the silence at both ends: the show has its own pauses.
  let from = 0, to = audio.length - 1;
  while (from < to && Math.abs(audio[from]) < 0.01) from++;
  while (to > from && Math.abs(audio[to]) < 0.01) to--;
  from = Math.max(0, from - 0.04 * RATE);
  const cut = audio.subarray(from, Math.min(audio.length, to + 0.12 * RATE));
  const starts = before.map((n) => {
    let frames = 0;
    for (let k = 0; k < Math.min(n, durations.length); k++) frames += Number(durations[k]);
    return Math.max(0, (frames * FRAME - from) / RATE);
  });
  return { wav: wav(cut), starts, pace: (performance.now() - began) / 1000 / (cut.length / RATE) };
}

const ready = (async () => {
  await load();
  // The first line is slow, because the graphics card's programs are built then.
  await say(['Caw caw!']);
  const { pace } = await say(['Hello, chess birds. Rookie here, live from my nest.']);
  postMessage({ ready: true, pace });
})().catch((e) => postMessage({ failed: String(e?.message || e) }));

self.onmessage = async ({ data: { id, parts } }) => {
  await ready;
  try {
    const line = await say(parts);
    postMessage({ id, ...line }, [line.wav]);
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
