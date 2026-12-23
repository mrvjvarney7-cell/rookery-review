// engine.js - Rookery2 (WebAssembly) in a Web Worker, plus the review runner.
//
//   const eng = new Engine();
//   await eng.init();
//   const lines = await eng.analyse(fen, {depth: 18, multipv: 3, onInfo, signal});
//   const evals = await runReview([eng], game, {depth: 14, onProgress, signal});
//
// Scores leaving this module are White's point of view (score.js), in centipawns on the
// scale the page expects (CP_SCALE).
// Searches are queued: one search at a time per Engine.
// Upgrading Rookery2: README.md, "The engine".

import { Board } from '../chess/chess.js';
import { sanLine } from '../chess/pgn.js';
import { terminalScore } from './score.js';

/** The engine's name as the page shows it. */
export const ENGINE_NAME = 'Rookery2';

const HASH_MB = 64;

/** The win% curve, the move classes and the verdicts in words are tuned to Stockfish's
 *  centipawns. Rookery2's run about a third larger for the same position (median over 240
 *  positions at depth 14), so its scores are multiplied by this. */
const CP_SCALE = 0.75;

const abortError = () => new DOMException('The operation was aborted.', 'AbortError');

let modulePromise = null;

/** Download and compile the engine: once for all workers, again only if that failed. */
function loadModule() {
  modulePromise ??= (async () => {
    const r = await fetch(new URL('./rookery2.wasm', import.meta.url));
    if (!r.ok) throw new Error(`${ENGINE_NAME} could not be downloaded (HTTP ${r.status})`);
    return WebAssembly.compile(await r.arrayBuffer());
  })().catch((e) => { modulePromise = null; throw e; });
  return modulePromise;
}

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

const pageScale = (score) => ('cp' in score ? { cp: Math.round(score.cp * CP_SCALE) || 0 } : score);

export class Engine {
  constructor({ hashMb = HASH_MB } = {}) {
    this._hashMb = hashMb;
    this._worker = null;
    this._handlers = new Set();
    this._chain = Promise.resolve();
    this._multipv = null;
    this._initPromise = null;
    this._dead = null;
    this.name = null;
  }

  /** Start the worker (once). */
  init() {
    this._initPromise ??= this._start();
    return this._initPromise;
  }

  async _start() {
    const module = await loadModule();
    if (this._dead) throw this._dead;        // terminated while downloading
    const worker = new Worker(new URL('./worker.js', import.meta.url));
    this._worker = worker;
    worker.onmessage = ({ data: line }) => {
      if (this._worker !== worker) return;   // a last message from a replaced worker
      if (line.startsWith('id name ')) this.name = line.slice(8).trim();
      for (const h of [...this._handlers]) h(line);
    };
    worker.onerror = (ev) => {
      ev.preventDefault?.();
      if (this._worker !== worker) return;
      this._fail(new Error(`${ENGINE_NAME} stopped working (${ev.message || 'worker error'})`));
    };
    worker.postMessage(module);
    this._send('uci');
    await this._waitFor((l) => l === 'uciok', 60000);
    this._send(`setoption name Hash value ${this._hashMb}`);
    await this._ready();
  }

  /** Stop the running search. The worker is busy until its search ends, so it cannot be told
   *  to stop: it is replaced by a new one (quick, the engine is already compiled), which
   *  starts with an empty hash table. */
  _restart() {
    if (this._dead) return;
    this._worker?.terminate();
    this._worker = null;
    this._multipv = null;
    this._initPromise = this._start();
    this._initPromise.catch((e) => this._fail(e));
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
      if (timeoutMs) timer = setTimeout(() => { done(); reject(new Error(`${ENGINE_NAME} did not answer in time`)); }, timeoutMs);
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
   *  Aborting `signal` during the search stops it and resolves with what is there;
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
    if (signal?.aborted) throw abortError();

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
        const entry = { multipv: info.multipv, depth: info.depth || 0, score: toWhitePov(pageScale(info.score), stm),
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
      const onAbort = () => { cleanup(); this._restart(); resolve(null); };
      this._handlers.add(h);
      signal?.addEventListener('abort', onAbort, { once: true });
    });

    let go = `go depth ${Math.max(1, depth | 0)}`;
    if (movetime) go += ` movetime ${movetime | 0}`;
    this._send(go);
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

/** What reviewGame needs to know about one position: {lines: [{multipv, depth, score, pv,
 *  pvSan}] (<= 2, best first, White POV)} or, without legal moves, {lines: [], terminal:
 *  {result, reason}, score} with score {mate: 0, winner} (checkmate) or {cp: 0} (stalemate).
 *  Throws an AbortError when `signal` is aborted. */
export async function evalPosition(engine, fen, { depth = 14, movetime = 5000, signal } = {}) {
  if (signal?.aborted) throw abortError();
  const board = new Board(fen);
  const score = terminalScore(board);
  if (score) {
    const { result, reason } = board.outcome();
    return { lines: [], terminal: { result, reason }, score };
  }
  const lines = await engine.analyse(fen, { depth, multipv: 2, movetime, signal });
  if (signal?.aborted) throw abortError();
  if (!lines.length) throw new Error(`${ENGINE_NAME} returned no analysis for ${fen}`);
  return { lines: lines.slice(0, 2) };
}

/** The positions 0..total-1 in stretches of neighbours, the last stretch first. One engine
 *  gets the whole game as one stretch. Several get `perEngine` stretches each on average, so
 *  that an engine whose stretch was easy has more to do. */
function stretches(total, engineCount, perEngine) {
  const count = Math.min(total, engineCount === 1 ? 1 : engineCount * perEngine);
  return Array.from({ length: count }, (_, k) => ({
    from: Math.floor((total * (count - 1 - k)) / count),
    to: Math.floor((total * (count - k)) / count) - 1,
  }));
}

/** Analyse every position of `game` (from parsePgn), sharing them between `engines`: position
 *  i = before ply i+1, position N = final. Returns evals[0..N] as evalPosition gives them.
 *  onProgress({index, done, total, score}) after each position, in no fixed order when there
 *  are several engines.
 *  An engine that fails hands its work to the others; the review fails with the last one.
 *  Throws an AbortError when `signal` is aborted. */
export async function runReview(engines, game, { depth = 14, onProgress, signal, perEngine = 2 } = {}) {
  const fens = [game.startFen, ...game.moves.map((m) => m.fenAfter)];
  const total = fens.length;
  const todo = stretches(total, engines.length, perEngine);
  const evals = new Array(total);
  let done = 0, working = engines.length;

  // Each stretch is analysed from its final position backwards, keeping the hash table between
  // positions: what the engine learns about later positions (deep tactics, promotions) is then
  // reused when it searches the earlier positions that lead to them.
  async function work(engine) {
    let part = null, i = -1;
    try {
      await engine.newGame();
      while ((part = todo.shift())) {
        for (i = part.to; i >= part.from; i--) {
          evals[i] = await evalPosition(engine, fens[i], { depth, signal });
          const score = evals[i].score ?? evals[i].lines[0].score;
          done++;
          if (onProgress) {
            try { onProgress({ index: i, done, total, score }); } catch (e) { console.error(e); }
          }
        }
      }
    } catch (e) {
      working--;
      if (signal?.aborted) throw abortError();
      if (!working) throw e;
      if (part) todo.unshift({ from: part.from, to: i });
      console.warn(`${ENGINE_NAME}: one engine stopped, the others carry on`, e);
    }
  }

  if (signal?.aborted) throw abortError();
  await Promise.all(engines.map(work));
  // work handed back after the others had finished
  while (done < total) await work(engines.find((e) => !e.dead) ?? engines[0]);
  return evals;
}
