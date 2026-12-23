// engines.js - the page's engine workers: for reviews, live lines and the moves of side lines.
// Each is started the first time it is needed.
//
//   const pool = new EnginePool();
//   const eng = await pool.get('live');
//   const team = await pool.team(); ... pool.disband();   // several engines for one review

import { Engine } from './engine.js';

const MOST = 6;
const HELPER_HASH_MB = 32;

/** How many engines share a review: one for every two of the processor's threads, as the
 *  other half adds little, and fewer where memory is short (each needs about 60 MB). */
export function teamSize({ hardwareConcurrency: threads = 2, deviceMemory: gb = 8 } = navigator) {
  return Math.max(1, Math.min(MOST, Math.floor(threads / 2), gb <= 2 ? 2 : gb <= 4 ? 4 : MOST));
}

export class EnginePool {
  constructor() {
    this.helpers = [];
    this.engines = { review: null, live: null, line: null };
  }

  _drop(kind) {
    const eng = this.engines[kind];
    this.engines[kind] = null;
    eng?.terminate();
  }

  /** The started engine of `kind` ('review' | 'live' | 'line'), creating it if needed. A worker that
   *  has crashed is replaced, so one failure does not break every later analysis. */
  async get(kind) {
    if (this.engines[kind]?.dead) this._drop(kind);
    if (!this.engines[kind]) this.engines[kind] = new Engine();
    const eng = this.engines[kind];
    try {
      await eng.init();
    } catch (e) {
      if (this.engines[kind] === eng) this._drop(kind);
      throw e;
    }
    return eng;
  }

  /** The review engine and as many helpers as this computer has room for. A helper that
   *  cannot start is left out. */
  async team(size = teamSize()) {
    this.disband();
    const helpers = Array.from({ length: size - 1 }, () => new Engine({ hashMb: HELPER_HASH_MB }));
    this.helpers = helpers;
    const [first, ...others] = await Promise.all([this.get('review'),
      ...helpers.map((e) => e.init().then(() => e, () => { e.terminate(); return null; }))]);
    return [first, ...others.filter(Boolean)];
  }

  /** Stop the helpers, to give their memory back. */
  disband() {
    for (const e of this.helpers) e.terminate();
    this.helpers = [];
  }

  /** Stop the workers. */
  close() {
    this.disband();
    for (const kind of Object.keys(this.engines)) this._drop(kind);
  }
}
