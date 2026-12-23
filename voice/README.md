# Rookie's natural voice

Alice, a voice of the Kokoro text-to-speech model, run on the visitor's graphics card. Only
`js/look/aliceWorker.js` loads these files, and only once the visitor asks for the voice.

| File | What it is | Licence |
|---|---|---|
| `model.onnx.0`-`3`, `config.json`, `tokenizer*.json`, `bf_alice.bin` | [Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad, in the [ONNX version](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) by onnx-community. The model was modified by `tools/voice_model.py`, which says how; the rest is unmodified | Apache 2.0 |
| `kokoro.web.js` | [kokoro-js 1.2.1](https://www.npmjs.com/package/kokoro-js) from npm, unmodified. It contains Transformers.js 3.5.1 (Apache 2.0), ONNX Runtime Web (MIT) and phonemizer 1.2.1 (Apache 2.0), which contains **eSpeak NG (GPL-3.0-or-later)** compiled to WebAssembly | as a whole: GPL-3.0-or-later |
| `ort-wasm-simd-threaded.jsep.mjs`, `.wasm` | ONNX Runtime Web, as shipped with [Transformers.js 3.5.1](https://www.npmjs.com/package/@huggingface/transformers/v/3.5.1), unmodified | MIT, `LICENSE-onnxruntime.txt` |

Source code: [eSpeak NG](https://github.com/espeak-ng/espeak-ng),
[phonemizer.js](https://github.com/xenova/phonemizer.js) (with its build of eSpeak NG),
[kokoro](https://github.com/hexgrad/kokoro),
[Transformers.js](https://github.com/huggingface/transformers.js),
[ONNX Runtime](https://github.com/microsoft/onnxruntime).

The licence texts are in `../pieces/licenses/` (`Apache-2.0.txt`, `GPL-3.0.txt`).
