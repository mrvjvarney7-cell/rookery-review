// engines.js - the page's two Stockfish workers: one for reviews, one for live lines.
//
//   const pool = new EnginePool();
//   pool.useFlavor('full');                  // when a review starts with the chosen strength
//   const eng = await pool.get('live', onLoadProgress);

import { Engine, flavorLabel } from './engine.js';

/** 0..1 from a wasm download progress object, or null when it carries no fraction. */
export function progressFraction(d) {
  if (!d || typeof d !== 'object') return null;
  if (typeof d.loaded === 'number' && typeof d.total === 'number' && d.total > 0) return Math.min(1, d.loaded / d.total);
  if (typeof d.progress === 'number') return Math.min(1, d.progress > 1 ? d.progress / 100 : d.progress);
  if (typeof d.percent === 'number') return Math.min(1, d.percent / 100);
  return null;
}

export class EnginePool {
  constructor(flavor = 'lite') {
    this.flavor = flavor;
    this.engines = { review: null, live: null };
  }

  /** "Stockfish 19" or "Stockfish 19 Lite". */
  get label() { return flavorLabel(this.flavor); }

  /** Switch to another strength. Both workers are stopped and dropped when it changes, so
   *  call this only where a new choice should take effect (a review starting). */
  useFlavor(flavor) {
    if (flavor === this.flavor) return;
    for (const kind of Object.keys(this.engines)) this._drop(kind);
    this.flavor = flavor;
  }

  _drop(kind) {
    const eng = this.engines[kind];
    this.engines[kind] = null;
    eng?.terminate();
  }

  /** The started engine of `kind` ('review' | 'live'), creating it if needed. A worker that
   *  has crashed is replaced, so one failure does not break every later analysis. */
  async get(kind, onProgress) {
    if (this.engines[kind]?.dead) this._drop(kind);
    if (!this.engines[kind]) this.engines[kind] = new Engine(this.flavor);
    const eng = this.engines[kind];
    try {
      await eng.init(onProgress);
    } catch (e) {
      if (this.engines[kind] === eng) this._drop(kind);
      throw e;
    }
    return eng;
  }
}
