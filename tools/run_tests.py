#!/usr/bin/env python3
"""Run tests/tests.html in headless Chromium and exit non-zero if any test fails.

Used by .github/workflows/tests.yml. Needs the engine (python get_engine.py) and
Playwright (pip install playwright && playwright install chromium).

    python tools/run_tests.py            # the normal suite
    python tools/run_tests.py --slow     # also the long engine test
"""
import functools
import http.server
import pathlib
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
TIMEOUT_MS = 10 * 60 * 1000


def serve():
    """Serve the site from a background thread; returns the server."""
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def main():
    server = serve()
    url = f"http://127.0.0.1:{server.server_port}/tests/tests.html" + ("?slow=1" if "--slow" in sys.argv else "")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        page.on("pageerror", lambda e: print(f"page error: {e}"))
        page.goto(url)
        page.wait_for_function("/^(PASS|FAIL)/.test(document.title)", timeout=TIMEOUT_MS)
        results = page.evaluate("window.testResults")
        browser.close()
    server.shutdown()
    print(f"{results['pass']} passed, {results['fail']} failed")
    for f in results["failures"]:
        print(f"  FAIL {f}")
    sys.exit(1 if results["fail"] else 0)


if __name__ == "__main__":
    main()
