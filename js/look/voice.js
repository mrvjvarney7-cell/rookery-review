// voice.js - Rookie's voice: the browser's own speech, with voices that run on the device
// only, so what Rookie says is never sent anywhere.
//
//   canSpeak()  isVoiceOn()  setVoiceOn(bool)
//   await speak(text, { rate, signal })   resolves when the sentence has been said

import { getSetting, setSettings } from './settings.js';

const synth = window.speechSynthesis;
let current = null;                          // kept referenced: some browsers drop it mid-sentence

synth?.getVoices();                          // the list loads in the background

function voice() {
  const mine = (synth?.getVoices() || []).filter((v) => v.localService && /^en/i.test(v.lang));
  return mine.find((v) => /en[-_]GB/i.test(v.lang)) || mine.find((v) => v.default) || mine[0] || null;
}

export const canSpeak = () => !!voice();
export const isVoiceOn = () => getSetting('voice') !== 'off';
export const setVoiceOn = (on) => setSettings({ voice: on ? 'on' : 'off' });

/** Call `fn` when the browser's voices become known. */
export const onVoices = (fn) => synth?.addEventListener?.('voiceschanged', fn);

/** Squares are read letter by letter: "a4" is "A 4", not "a four". */
export const forSpeech = (text) => text.replace(/\b([a-h])([1-8])\b/g, (_, f, r) => `${f.toUpperCase()} ${r}`);

export function speak(text, { rate = 1, signal } = {}) {
  return new Promise((resolve) => {
    const v = voice();
    if (!v || signal?.aborted) { resolve(); return; }
    const u = new SpeechSynthesisUtterance(forSpeech(text));
    u.voice = v;
    u.lang = v.lang;
    u.rate = rate;
    u.pitch = 1.4;
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      if (current === u) current = null;
      resolve();
    };
    const stop = () => { synth.cancel(); done(); };
    const timer = setTimeout(stop, 4000 + (text.length * 160) / rate);   // a voice that never ends
    u.onend = done;
    u.onerror = done;
    signal?.addEventListener('abort', stop, { once: true });
    current = u;
    synth.speak(u);
  });
}
