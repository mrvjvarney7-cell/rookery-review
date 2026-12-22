// worker.js - Web Worker that runs Rookery2 (rookery2.wasm, a WASI module).
//
// The page sends the compiled WebAssembly.Module first, then UCI commands as strings; every
// line the engine prints comes back as a string. A search blocks this worker until its
// "bestmove", so there is no way to send "stop": engine.js replaces the worker instead.

let wasm = null;                 // the instance's exports
const partial = ['', '', ''];    // unfinished line per output (1 = stdout, 2 = stderr)
const decoders = [null, new TextDecoder(), new TextDecoder()];
const encoder = new TextEncoder();

const view = () => new DataView(wasm.memory.buffer);
const EBADF = 8;

function print(fd, bytes) {
  const lines = (partial[fd] + decoders[fd].decode(bytes, { stream: true })).split('\n');
  partial[fd] = lines.pop();
  for (const line of lines) {
    if (fd === 1) postMessage(line);
    else console.error(line);
  }
}

// The few system calls the engine makes. Anything else it is linked against (files, arguments,
// environment) reports "bad file descriptor".
const wasi = {
  clock_time_get(id, _precision, out) {
    const ms = id === 0 ? Date.now() : performance.now();
    view().setBigUint64(out, BigInt(Math.round(ms * 1e6)), true);
    return 0;
  },
  fd_write(fd, iovs, count, written) {
    if (fd !== 1 && fd !== 2) return EBADF;
    const v = view();
    let total = 0;
    for (let i = 0; i < count; i++) {
      const ptr = v.getUint32(iovs + i * 8, true), len = v.getUint32(iovs + i * 8 + 4, true);
      print(fd, new Uint8Array(wasm.memory.buffer, ptr, len));
      total += len;
    }
    v.setUint32(written, total, true);
    return 0;
  },
  random_get(ptr, len) {
    crypto.getRandomValues(new Uint8Array(wasm.memory.buffer, ptr, len));
    return 0;
  },
  environ_sizes_get(count, size) {
    view().setUint32(count, 0, true);
    view().setUint32(size, 0, true);
    return 0;
  },
  environ_get: () => 0,
  proc_exit(code) { throw new Error(`the engine exited (${code})`); },
};

function start(module) {
  const imports = {};
  for (const { module: from, name } of WebAssembly.Module.imports(module)) {
    (imports[from] ??= {})[name] = wasi[name] ?? (() => EBADF);
  }
  wasm = new WebAssembly.Instance(module, imports).exports;
  wasm._initialize();
}

onmessage = ({ data }) => {
  if (data instanceof WebAssembly.Module) { start(data); return; }
  const bytes = encoder.encode(data);
  const at = wasm.uci_buffer(bytes.length);
  new Uint8Array(wasm.memory.buffer, at, bytes.length).set(bytes);
  wasm.uci_command();
};
