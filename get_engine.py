#!/usr/bin/env python3
"""Download the Stockfish 19 WebAssembly engines (npm package stockfish@19.0.2,
stockfish.js by Nathan Rugg, GPL-3.0) into engine/.

Used for local preview and by the GitHub workflows, so the ~100 MB engine never has to be
committed. The package is checked against the sha512 that npm publishes for it
(registry.npmjs.org/stockfish/19.0.2, dist.integrity) before anything is unpacked.

    python get_engine.py
    python -m http.server 8000

Upgrading Stockfish: change VERSION and INTEGRITY together, then FILES, and ENGINE_FILES
and ENGINE_NAME in js/engine.js.
"""
import base64
import hashlib
import io
import pathlib
import tarfile
import urllib.request

VERSION = "19.0.2"
INTEGRITY = "sha512-07S8KS41u7LbhlI3cgdl//zeJtBk9/ul3Q2FId9gWXNRXCoNn3D+iURp8DxYDEZtXhrx8lk6MeZR/jg46/eKIA=="
URL = f"https://registry.npmjs.org/stockfish/-/stockfish-{VERSION}.tgz"
FILES = {
    "package/bin/stockfish-19-lite-single.js": "stockfish-19-lite-single.js",
    "package/bin/stockfish-19-lite-single.wasm": "stockfish-19-lite-single.wasm",
    "package/bin/stockfish-19-single.js": "stockfish-19-single.js",
    "package/bin/stockfish-19-single.wasm": "stockfish-19-single.wasm",
    "package/Copying.txt": "COPYING.txt",
}


def integrity_of(data: bytes) -> str:
    """npm's Subresource Integrity string for a tarball."""
    return "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode()


def main():
    out = pathlib.Path(__file__).resolve().parent / "engine"
    out.mkdir(exist_ok=True)
    print(f"Downloading {URL} ...")
    with urllib.request.urlopen(URL, timeout=300) as r:
        data = r.read()
    got = integrity_of(data)
    if got != INTEGRITY:
        raise SystemExit(f"Checksum mismatch for {URL}:\n  expected {INTEGRITY}\n  got      {got}")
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
