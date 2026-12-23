// voice.js - Rookie's voice: the browser's own speech. She uses a voice that runs on the
// device unless the user picks an online one, because the browser sends the words of an online
// voice to the company that makes it (privacy.html says so).
//
//   canSpeak()  isVoiceOn()  setVoiceOn(bool)
//   voiceList() -> [{id, name, online}]   currentVoice() -> one of them | null   setVoice(id)
//   await speak(text, { rate, signal, cue: {index, fn} })
//     resolves when the text has been said; fn is called as the word at `index` is reached

import { getSetting, setSettings } from './settings.js';

const synth = window.speechSynthesis;
let current = null;                          // kept referenced: some browsers drop it mid-sentence

synth?.getVoices();                          // the list loads in the background

const REGION = { GB: 'UK', US: 'US', AU: 'Australia', CA: 'Canada', IE: 'Ireland', IN: 'India', NZ: 'New Zealand', ZA: 'South Africa' };
// Rookie is a she. Browsers don't say who a voice sounds like, so go by the usual names.
const HERS = /female|hazel|susan|zira|libby|sonia|maisie|aria|jenny|michelle|samantha|serena|kate|martha|moira|karen|tessa|fiona|catherine|heera/i;

const regionOf = (v) => (/[-_]([A-Z]{2})\b/i.exec(v.lang)?.[1] || '').toUpperCase();

/** "Hazel (UK)" for "Microsoft Hazel - English (United Kingdom)". */
export function voiceName(v) {
  const name = v.name.replace(/^(Microsoft|Google|Apple)\s+/i, '').replace(/\s+-\s+.*$/, '')
    .replace(/\s*(Online\s*)?\((Natural|Enhanced|Premium)\)/i, '').replace(/\s+(Online|Desktop|Mobile)$/i, '').trim();
  const region = regionOf(v);
  return /english/i.test(name) || !region ? name : `${name} (${REGION[region] || region})`;
}

/** How well a voice suits Rookie: hers, British, and the better-sounding kinds first. */
export function voiceScore(v) {
  return (HERS.test(v.name) ? 4 : 0) + (/natural|enhanced|premium|siri/i.test(v.name) ? 3 : 0) + (regionOf(v) === 'GB' ? 2 : 0) + (v.default ? 1 : 0);
}

const english = () => (synth?.getVoices() || []).filter((v) => /^en/i.test(v.lang)).sort((a, b) => voiceScore(b) - voiceScore(a));

function voice() {
  const all = english(), chosen = getSetting('speaker');
  return all.find((v) => v.voiceURI === chosen) || all.find((v) => v.localService) || null;
}

const entry = (v) => ({ id: v.voiceURI, name: voiceName(v), online: !v.localService });
export const voiceList = () => english().map(entry);
export const currentVoice = () => { const v = voice(); return v && entry(v); };
export const setVoice = (id) => setSettings({ speaker: id });

export const canSpeak = () => !!voice();
export const isVoiceOn = () => getSetting('voice') !== 'off';
export const setVoiceOn = (on) => setSettings({ voice: on ? 'on' : 'off' });

/** Call `fn` when the browser's voices become known. */
export const onVoices = (fn) => synth?.addEventListener?.('voiceschanged', fn);

/** Squares are read letter by letter: "a4" is "A 4", not "a four". */
export const forSpeech = (text) => text.replace(/\b([a-h])([1-8])\b/g, (_, f, r) => `${f.toUpperCase()} ${r}`);

export function speak(text, { rate = 1, signal, cue = null } = {}) {
  return new Promise((resolve) => {
    const v = voice();
    if (!v || signal?.aborted) { resolve(); return; }
    const u = new SpeechSynthesisUtterance(forSpeech(text));
    u.voice = v;
    u.lang = v.lang;
    // A little expression: excited sentences are quicker and higher, questions a touch higher.
    // A big change of pitch is what makes built-in voices sound tinny, so it stays small.
    const loud = /!["']?$/.test(text);
    u.rate = rate * (loud ? 1.06 : 1);
    u.pitch = (v.localService ? 1.15 : 1.08) + (loud ? 0.1 : /\?$/.test(text) ? 0.06 : 0);
    let cueTimer = 0;
    const reached = () => { clearTimeout(cueTimer); cue?.fn(); cue = null; };
    const at = cue ? forSpeech(text.slice(0, cue.index)).length : 0;
    // Most voices report each word as they get to it; for the others, estimate.
    u.onstart = () => { if (cue) cueTimer = setTimeout(reached, (at * 70) / rate); };
    u.onboundary = (e) => { if (cue && e.charIndex >= at) reached(); };
    const done = () => {
      clearTimeout(timer);
      clearTimeout(cueTimer);
      signal?.removeEventListener('abort', stop);
      if (current === u) current = null;
      resolve();
    };
    const stop = () => { cue = null; synth.cancel(); done(); };
    const timer = setTimeout(stop, 4000 + (text.length * 160) / rate);   // a voice that never ends
    u.onend = done;
    u.onerror = done;
    signal?.addEventListener('abort', stop, { once: true });
    current = u;
    synth.speak(u);
  });
}
