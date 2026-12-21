# Rookery Review

Chess game review in the browser with Stockfish 19 (WebAssembly). Paste a PGN or load
recent games by Chess.com / Lichess username, and every move is classified (Brilliant,
Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder), with accuracy,
an estimated game rating, an eval graph, a coach, Rookie the rook, who lets you retry your mistakes and writes notes on each game, an Explain tab that gives plain-English reasons for the evaluation and live engine lines.

It is a static site: no server, no build step.

## Run locally

```
python get_engine.py            # fetch the Stockfish 19 WASM files once
python -m http.server 8000      # then open http://localhost:8000/
```

Tests: http://localhost:8000/tests/tests.html

## Deploy

`.github/workflows/pages.yml` publishes the site to GitHub Pages on every push to `main`,
downloading the engine files during the deploy (they are ~100 MB, so they are not
committed). In the repository settings, set Pages > Source to "GitHub Actions".

## Credits

Analysis by [Stockfish 19](https://stockfishchess.org) (GPL-3.0) through
[stockfish.js](https://github.com/nmrugg/stockfish.js). The 21 piece sets in `pieces/` are
open-licensed artwork from the [Lichess project](https://github.com/lichess-org/lila), each under its
own licence: see `credits.html` and `pieces/README.md`. Accuracy uses Lichess's public formula; the
rest is original.
