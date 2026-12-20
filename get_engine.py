#!/usr/bin/env python3
"""Download the Stockfish 19 WebAssembly engines (npm package stockfish@19.0.2,
stockfish.js by Nathan Rugg, GPL-3.0) into engine/ for local preview.

GitHub Pages deploys fetch the same files in .github/workflows/pages.yml, so the
~100 MB engine never has to be committed.

    python get_engine.py
    python -m http.server 8000
"""
import io
import pathlib
import tarfile
import urllib.request

VERSION = "19.0.2"
URL = f"https://registry.npmjs.org/stockfish/-/stockfish-{VERSION}.tgz"
FILES = {
    "package/bin/stockfish-19-lite-single.js": "stockfish-19-lite-single.js",
    "package/bin/stockfish-19-lite-single.wasm": "stockfish-19-lite-single.wasm",
    "package/bin/stockfish-19-single.js": "stockfish-19-single.js",
    "package/bin/stockfish-19-single.wasm": "stockfish-19-single.wasm",
    "package/Copying.txt": "COPYING.txt",
}


def main():
    out = pathlib.Path(__file__).resolve().parent / "engine"
    out.mkdir(exist_ok=True)
    print(f"Downloading {URL} ...")
    with urllib.request.urlopen(URL, timeout=300) as r:
        data = r.read()
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        for member, name in FILES.items():
            f = tar.extractfile(member)
            if f is None:
                raise SystemExit(f"missing {member} in package")
            (out / name).write_bytes(f.read())
            print(f"  engine/{name}")
    print("Done.")


if __name__ == "__main__":
    main()
