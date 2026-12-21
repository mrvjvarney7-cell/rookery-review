// engine.js - Stockfish 19 (WebAssembly, stockfish.js) in a Web Worker, plus the review runner.
//
//   const eng = new Engine('lite');            // 'lite' (~2 MB) | 'full' (~99 MB)
//   await eng.init(onLoadProgress);            // every caller's callback hears the download
//   const lines = await eng.analyse(fen, {depth: 18, multipv: 3, onInfo, signal});
//   const evals = await runReview(eng, game, {depth: 14, onProgress, signal});
//
// Scores leaving this module are White's point of view (score.js).
// Searches are queued: one search at a time per Engine.
// Upgrading Stockfish: get_engine.py (version, files, hash), ENGINE_FILES and ENGINE_NAME.

import { Board } from '../chess/chess.js';
import { sanLine } from '../chess/pgn.js';
import { terminalScore } from './score.js';

/** The engine's name as the page shows it. */
export const ENGINE_NAME = 'Stockfish 19';
export const flavorLabel = (flavor) => `${ENGINE_NAME}${flavor === 'full' ? '' : ' Lite'}`;

const ENGINE_FILES = {
  lite: '../../engine/stockfish-19-lite-single.js',
  full: '../../engine/stockfish-19-single.js',
};
const HASH_MB = { lite: 64, full: 128 };

const abortError = () => new DOMException('The operation was aborted.', 'AbortError');

/** Parse a UCI "info" line. Returns null unless it carries a score and a pv.
 *  Score is side-to-move POV here. */
export function parseInfo(line) {
  const t = line.trim().split(/\s+/);
  if (t[0] !== 'info') return null;
  const out = { depth: null, multipv: 1, score: null, bound: null, nodes: null, nps: null, pv: [] };
  const NUM = ['depth', 'seldepth', 'multipv', 'nodes', 'nps', 'time', 'hashfull', 'tbhits',
    'currmovenumber', 'cpuload', 'sbhits'];
  for (let i = 1; i < t.length;) {
    const k = t[i];
    if (k === 'string') return null;
    if (k === 'pv') { out.pv = t.slice(i + 1); break; }
    if (NUM.includes(k)) {
      const v = parseInt(t[i + 1], 10);
      if (k in out && Number.isFinite(v)) out[k] = v;
      i += 2; continue;
    }
    if (k === 'score') {
      const kind = t[i + 1], v = parseInt(t[i + 2], 10);
      if ((kind === 'cp' || kind === 'mate') && Number.isFinite(v)) out.score = { [kind]: v };
      i += 3; continue;
    }
    if (k === 'lowerbound') { out.bound = 'lower'; i++; continue; }
    if (k === 'upperbound') { out.bound = 'upper'; i++; continue; }
    if (k === 'wdl') { i += 4; continue; }
    if (k === 'currmove') { i += 2; continue; }
    if (k === 'refutation' || k === 'currline') break;
    i++;
  }
  if (!out.score || !out.pv.length) return null;
  return out;
}

export function toWhitePov(score, stm) {
  if (stm === 'w') return { ...score };
  return 'cp' in score ? { cp: -score.cp || 0 } : { mate: -score.mate || 0 };
}

export class Engine {
  constructor(flavor = 'lite') {
    this.flavor = flavor === 'full' ? 'full' : 'lite';
    this.url = new URL(ENGINE_FILES[this.flavor], import.meta.url);
    this._worker = null;
    this._handlers = new Set();
    this._chain = Promise.resolve();
    this._multipv = null;
    this._initPromise = null;
    this._progress = new Set();
    this._dead = null;
    this.name = null;
  }

  /** Start the worker (once). `onLoadProgress` gets the wasm download's progress objects;
   *  callers that arrive while it is still loading are added to the listeners. */
  init(onLoadProgress) {
    if (onLoadProgress) this._progress.add(onLoadProgress);
    if (!this._initPromise) {
      this._initPromise = this._start();
      this._initPromise.catch(() => {}).finally(() => this._progress.clear());
    }
    return this._initPromise;
  }

  async _start() {
    this._worker = new Worker(this.url);
    this._worker.onmessage = (ev) => {
      const d = ev.data;
      if (typeof d !== 'string') {           // wasm download progress objects
        if (d && typeof d === 'object') {
          for (const cb of this._progress) { try { cb(d); } catch (e) { console.error(e); } }
        }
        return;
      }
      for (const line of d.split('\n')) {
        if (!line) continue;
        if (line.startsWith('id name ')) this.name = line.slice(8).trim();
        for (const h of [...this._handlers]) h(line);
      }
    };
    this._worker.onerror = (ev) => {
      this._fail(new Error(`Stockfish stopped working (${ev.message || 'worker error'})`));
      ev.preventDefault?.();
    };
    this._send('uci');
    await this._waitFor((l) => l === 'uciok', 120000);
    this._send(`setoption name Hash value ${HASH_MB[this.flavor]}`);
    await this._ready();
  }

  /** True once the worker has crashed or been terminated: it will never answer again. */
  get dead() { return this._dead != null; }

  _fail(err) {
    if (this._dead) return;
    this._dead = err;
    for (const h of [...this._handlers]) h(null, err);
  }

  _send(cmd) {
    if (this._dead) throw this._dead;
    if (!this._worker) throw new Error('engine not started');
    this._worker.postMessage(cmd);
  }

  /** Resolve with the first line for which pred(line) is true. */
  _waitFor(pred, timeoutMs) {
    return new Promise((resolve, reject) => {
      if (this._dead) { reject(this._dead); return; }
      let timer = null;
      const h = (line, err) => {
        if (err) { done(); reject(err); return; }
        if (pred(line)) { done(); resolve(line); }
      };
      const done = () => { this._handlers.delete(h); if (timer) clearTimeout(timer); };
      this._handlers.add(h);
      if (timeoutMs) timer = setTimeout(() => { done(); reject(new Error('Stockfish did not answer in time')); }, timeoutMs);
    });
  }

  async _ready() {
    const p = this._waitFor((l) => l === 'readyok', 60000);
    this._send('isready');
    await p;
  }

  _enqueue(fn) {
    const run = this._chain.then(fn, fn);
    this._chain = run.catch(() => {});
    return run;
  }

  newGame() {
    return this._enqueue(async () => {
      await this.init();
      this._send('ucinewgame');
      await this._ready();
    });
  }

  /** Analyse fen. Resolves with [{multipv, depth, score, pv, pvSan}] sorted by multipv.
   *  Aborting `signal` during the search sends "stop" and resolves with what is there;
   *  aborting before the search starts rejects with an AbortError.
   *  Positions without legal moves are not sent to the engine (resolves []). */
  analyse(fen, { depth = 18, multipv = 1, movetime, onInfo, signal } = {}) {
    return this._enqueue(async () => {
      if (signal?.aborted) throw abortError();
      await this.init();
      if (signal?.aborted) throw abortError();
      const board = new Board(fen);           // throws on a bad FEN
      if (!board.legalMoves({ san: false }).length) return [];
      return this._search(board.fen(), board.turn, { depth, multipv, movetime, onInfo, signal });
    });
  }

  async _search(fen, stm, { depth, multipv, movetime, onInfo, signal }) {
    multipv = Math.max(1, Math.min(5, multipv | 0 || 1));
    if (multipv !== this._multipv) {
      this._send(`setoption name MultiPV value ${multipv}`);
      this._multipv = multipv;
    }
    this._send(`position fen ${fen}`);
    await this._ready();

    const exact = new Map(), bounded = new Map();
    let nodes = 0, nps = 0, maxDepth = 0;
    let lastSent = 0, pending = null, timer = null;
    const snapshot = () => ({ depth: maxDepth, lines: merged(), nodes, nps });
    const merged = () => {
      const m = new Map(bounded);
      for (const [k, v] of exact) m.set(k, v);
      return [...m.keys()].sort((a, b) => a - b).map((k) => m.get(k));
    };
    const flush = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (pending && onInfo) { const s = pending; pending = null; lastSent = Date.now(); try { onInfo(s); } catch (e) { console.error(e); } }
    };

    const finished = new Promise((resolve, reject) => {
      const h = (line, err) => {
        if (err) { cleanup(); reject(err); return; }
        if (line.startsWith('bestmove')) { cleanup(); resolve(line.split(/\s+/)[1] || null); return; }
        const info = parseInfo(line);
        if (!info) return;
        if (info.nodes != null) nodes = info.nodes;
        if (info.nps != null) nps = info.nps;
        const entry = { multipv: info.multipv, depth: info.depth || 0, score: toWhitePov(info.score, stm),
          pv: info.pv, pvSan: null };
        if (info.bound) { if (!exact.has(info.multipv)) bounded.set(info.multipv, entry); return; }
        exact.set(info.multipv, entry);
        bounded.delete(info.multipv);
        maxDepth = Math.max(maxDepth, entry.depth);
        if (onInfo) {
          for (const l of exact.values()) if (!l.pvSan) l.pvSan = sanLine(fen, l.pv);
          pending = snapshot();
          const wait = 125 - (Date.now() - lastSent);
          if (wait <= 0) flush();
          else if (!timer) timer = setTimeout(flush, wait);
        }
      };
      const cleanup = () => { this._handlers.delete(h); signal?.removeEventListener('abort', onAbort); };
      const onAbort = () => { try { this._send('stop'); } catch { /* dead */ } };
      this._handlers.add(h);
      signal?.addEventListener('abort', onAbort, { once: true });
    });

    let go = `go depth ${Math.max(1, depth | 0)}`;
    if (movetime) go += ` movetime ${movetime | 0}`;
    this._send(go);
    if (signal?.aborted) this._send('stop');
    await finished;
    const lines = merged();
    for (const l of lines) if (!l.pvSan) l.pvSan = sanLine(fen, l.pv);
    if (onInfo) {
      if (timer) { clearTimeout(timer); timer = null; }
      if (lines.length) { pending = { depth: maxDepth, lines, nodes, nps }; flush(); }
    }
    return lines;
  }

  /** Stop the worker on purpose. Searches still waiting reject with an AbortError, as when
   *  their own signal is aborted, so callers do not report it as an engine failure. */
  terminate() {
    if (this._worker) { this._worker.terminate(); this._worker = null; }
    this._fail(abortError());
  }
}

/** Analyse every position of `game` (from parsePgn): position i = before ply i+1, position N
 *  = final. Returns evals[0..N] = {lines: [{multipv, depth, score, pv, pvSan}] (≤ 2, best
 *  first, White POV)} or, for a final position without legal moves,
 *  {lines: [], terminal: {result, reason}, score} with score {mate: 0, winner} (checkmate)
 *  or {cp: 0} (stalemate).
 *  onProgress({index, done, total, score}) after each position.
 *  Throws an AbortError when `signal` is aborted. */
export async function runReview(engine, game, { depth = 14, onProgress, signal } = {}) {
  await engine.init();
  if (signal?.aborted) throw abortError();
  await engine.newGame();
  const fens = [game.startFen, ...game.moves.map((m) => m.fenAfter)];
  const total = fens.length;
  // Analyse from the final position backwards, keeping the hash table between positions:
  // what the engine learns about later positions (deep tactics, promotions) is then reused
  // when it searches the earlier positions that lead to them.
  const evals = new Array(total);
  let done = 0;
  for (let i = total - 1; i >= 0; i--) {
    if (signal?.aborted) throw abortError();
    const board = new Board(fens[i]);
    const term = terminalScore(board);
    let entry, score;
    if (term) {
      const { result, reason } = board.outcome();
      entry = { lines: [], terminal: { result, reason }, score: term };
      score = term;
    } else {
      const lines = await engine.analyse(fens[i], { depth, multipv: 2, movetime: 5000, signal });
      if (signal?.aborted) throw abortError();
      if (!lines.length) throw new Error(`Stockfish returned no analysis for position ${i}`);
      entry = { lines: lines.slice(0, 2) };
      score = lines[0].score;
    }
    evals[i] = entry;
    done++;
    if (onProgress) {
      try { onProgress({ index: i, done, total, score }); } catch (e) { console.error(e); }
    }
  }
  return evals;
}
