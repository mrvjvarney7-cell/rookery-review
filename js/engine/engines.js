// engines.js - the page's two engine workers: one for reviews, one for live lines.
//
//   const pool = new EnginePool();
//   const eng = await pool.get('live');

import { Engine } from './engine.js';

export class EnginePool {
  constructor() {
    this.engines = { review: null, live: null };
  }

  _drop(kind) {
    const eng = this.engines[kind];
    this.engines[kind] = null;
    eng?.terminate();
  }

  /** The started engine of `kind` ('review' | 'live'), creating it if needed. A worker that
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

  /** Stop both workers. */
  close() {
    for (const kind of Object.keys(this.engines)) this._drop(kind);
  }
}
