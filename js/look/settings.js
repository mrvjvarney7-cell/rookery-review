// settings.js - the user's preferences, kept in one localStorage entry and read on first use.
//
//   getSetting('sound') -> 'on' | 'off';  setSettings({ board: 'brown' });  SETTING_DEFAULTS

import { DEFAULT_SET } from './pieces.js';

const KEY = 'rookery-review-theme';            // the original key, so saved choices carry over
const OLD_SOUND_KEY = 'rookery-review-sound';  // where the sound switch used to be kept

export const SETTING_DEFAULTS = Object.freeze({ board: 'plum', set: DEFAULT_SET, app: 'dark', backdrop: 'plain', reactions: 'on', sound: 'on', voice: 'on', speaker: '', shortcuts: 'on' });

let current = null;

function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* private mode or bad JSON */ }
  if (saved.board === 'green') delete saved.board;      // the old default, since removed
  if (!saved.sound) {
    try { if (localStorage.getItem(OLD_SOUND_KEY) === 'off') saved.sound = 'off'; } catch { /* private mode */ }
  }
  return { ...SETTING_DEFAULTS, ...saved };
}

export function getSettings() {
  if (!current) current = load();
  return current;
}

export function getSetting(key) { return getSettings()[key]; }

/** Change some settings and remember them. */
export function setSettings(patch) {
  current = { ...getSettings(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode */ }
  return current;
}
