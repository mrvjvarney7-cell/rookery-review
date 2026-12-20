// harness.js - a tiny test registry used by tests/*.test.js and run by tests/tests.html.
//
//   import { test, assert, assertEqual, assertDeepEqual, assertThrows, assertRejects } from './harness.js';
//   test('name', async () => { assertEqual(1 + 1, 2); }, { timeout: 30000 });

export const registry = [];
let currentModule = '?';
export function setModule(name) { currentModule = name; }

export function test(name, fn, { timeout = 10000 } = {}) {
  registry.push({ module: currentModule, name, fn, timeout });
}

function show(v) { try { return JSON.stringify(v); } catch { return String(v); } }

export function assert(cond, msg = 'assertion failed') {
  if (!cond) throw new Error(msg);
}

export function assertEqual(actual, expected, msg = '') {
  if (actual !== expected) throw new Error(`${msg ? msg + ': ' : ''}expected ${show(expected)}, got ${show(actual)}`);
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEqual(a[k], b[k]));
}

export function assertDeepEqual(actual, expected, msg = '') {
  if (!deepEqual(actual, expected)) throw new Error(`${msg ? msg + ': ' : ''}expected ${show(expected)}, got ${show(actual)}`);
}

export function assertThrows(fn, re, msg = '') {
  try { fn(); } catch (e) {
    if (re && !re.test(e.message)) throw new Error(`${msg ? msg + ': ' : ''}error "${e.message}" does not match ${re}`);
    return e;
  }
  throw new Error(`${msg ? msg + ': ' : ''}expected an exception`);
}

export async function assertRejects(promiseOrFn, re, msg = '') {
  try { await (typeof promiseOrFn === 'function' ? promiseOrFn() : promiseOrFn); } catch (e) {
    if (re && !re.test(`${e.name}: ${e.message}`)) throw new Error(`${msg ? msg + ': ' : ''}error "${e.name}: ${e.message}" does not match ${re}`);
    return e;
  }
  throw new Error(`${msg ? msg + ': ' : ''}expected a rejection`);
}
