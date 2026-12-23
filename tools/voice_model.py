#!/usr/bin/env python3
"""Make voice/model.onnx.0-3, the model of Rookie's natural voice, from Kokoro's model_fp16.onnx.

    python tools/voice_model.py path/to/model_fp16.onnx

Source: https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX (Apache 2.0). Changes:
  - the weights stay half precision, but every calculation is done in full precision: on
    WebGPU the original overflows and gives broken sound
  - a second output, "durations": how long each token lasts, in frames of 600 samples
  - cut into parts, because GitHub refuses files over 100 MB
Edits the protobuf directly, so no packages are needed.
"""
import pathlib
import struct, sys
from array import array
from collections import Counter
sys.setrecursionlimit(5000); stats = Counter()

def rv(b, i):
    r = s = 0
    while True:
        c = b[i]; i += 1; r |= (c & 127) << s; s += 7
        if c < 128: return r, i
def wv(n):
    o = bytearray()
    while n > 127: o.append(n & 127 | 128); n >>= 7
    o.append(n); return bytes(o)
def fields(b):
    i = 0; out = []
    while i < len(b):
        k, i = rv(b, i); f, w = k >> 3, k & 7
        if w == 0: v, i = rv(b, i)
        elif w == 2: n, i = rv(b, i); v = b[i:i + n]; i += n
        elif w == 5: v = b[i:i + 4]; i += 4
        else: v = b[i:i + 8]; i += 8
        out.append((f, w, v))
    return out
def pack(fs):
    o = []
    for f, w, v in fs:
        o.append(wv(f << 3 | w))
        if w == 0: o.append(wv(v))
        else:
            if w == 2: o.append(wv(len(v)))
            o.append(bytes(v))
    return b''.join(o)
get = lambda fs, n, d=None: next((v for f, _, v in fs if f == n), d)

def tensor(b):
    fs = fields(b)
    if get(fs, 2) != 10: return b
    raw = get(fs, 9)
    if raw is None:                     # half floats kept as integers
        ints = []
        for f, w, v in fs:
            if f == 5:
                if w == 0: ints.append(v)
                else:
                    i = 0
                    while i < len(v): n, i = rv(v, i); ints.append(n)
        raw = struct.pack(f'<{len(ints)}H', *ints)
    vals = struct.unpack(f'<{len(raw) // 2}e', raw); stats['small tensors widened'] += 1
    return pack([(f, w, 1 if f == 2 else v) for f, w, v in fs if f not in (5, 9)] + [(9, 2, array('f', vals).tobytes())])
def typ(b):       # ValueInfoProto
    def tt(t): return pack([(f, w, 1 if f == 1 and v == 10 else v) for f, w, v in fields(t)])
    return pack([(f, w, pack([(g, x, tt(y) if g == 1 else y) for g, x, y in fields(v)]) if f == 2 else v) for f, w, v in fields(b)])
def attr(b):
    fs = fields(b); name = bytes(get(fs, 1, b''))
    out = []
    for f, w, v in fs:
        if f == 3 and name in (b'to', b'dtype') and v == 10: v = 1; stats['casts changed'] += 1
        if f == 5: v = tensor(v)
        if f in (6, 11): v = graph(v)
        out.append((f, w, v))
    return pack(out)
def node(b): return pack([(f, w, attr(v) if f == 5 else v) for f, w, v in fields(b)])
def graph(b):
    casts, rest = [], []
    for f, w, v in fields(b):
        if f == 1: v = node(v)
        elif f in (11, 12): v = typ(v)
        elif f == 13: continue          # optional shape notes, worked out again on loading
        elif f == 5:
            fs = fields(v)
            if get(fs, 2) == 10 and len(get(fs, 9, b'')) > 4096:
                n = bytes(get(fs, 8)); stats['weights kept half size'] += 1
                v = pack([(g, x, n + b'_half' if g == 8 else y) for g, x, y in fs])
                to = pack([(1, 2, b'to'), (3, 0, 1), (20, 0, 2)])
                casts.append((1, 2, pack([(1, 2, n + b'_half'), (2, 2, n), (3, 2, n + b'_widen'), (4, 2, b'Cast'), (5, 2, to)])))
            else: v = tensor(v)
        rest.append((f, w, v))
    return pack(casts + rest)

def with_durations(g):
    """The graph with its per-token lengths as a second output."""
    copy = pack([(1, 2, b'/encoder/Clip_output_0'), (2, 2, b'durations'), (3, 2, b'durations'), (4, 2, b'Identity')])
    info = pack([(1, 2, b'durations'), (2, 2, pack([(1, 2, pack([(1, 0, 1)]))]))])
    return bytes(g) + pack([(1, 2, copy), (12, 2, info)])


PARTS = 4
if __name__ == '__main__':
    b = memoryview(open(sys.argv[1], 'rb').read())
    out = pack([(f, w, with_durations(graph(v)) if f == 7 else v) for f, w, v in fields(b)])
    step = -(-len(out) // PARTS)
    folder = pathlib.Path(__file__).resolve().parent.parent / 'voice'
    for i in range(PARTS):
        (folder / f'model.onnx.{i}').write_bytes(out[i * step:(i + 1) * step])
    print(f'{len(out)} bytes in {PARTS} parts;', dict(stats))
