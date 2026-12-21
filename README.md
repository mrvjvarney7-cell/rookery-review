# Rookery Review

Chess game review in the browser with Stockfish 19 (WebAssembly). Paste a PGN or load
recent games by Chess.com / Lichess username, and every move is classified (Brilliant,
Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder), with accuracy,
an estimated game rating, an eval graph and live engine lines. Rookie the rook coaches: it
writes notes on each game, lets you retry your mistakes, and its Explain tab gives
plain-English reasons for the evaluation.

It is a static site: no server, no build step.

## Run locally

```
python get_engine.py            # fetch the Stockfish 19 WASM files once
python -m http.server 8000      # then open http://localhost:8000/
```

Tests: http://localhost:8000/tests/tests.html (add `?slow=1` for the long engine test,
`?only=chess` for one module). `python tools/run_tests.py` runs them headless with
Playwright, as CI does.

## Code map

`js/app.js` is the entry point. The folders build on each other in this order:

| Folder | What lives there |
|---|---|
| `js/chess/` | Rules and notation: `fen.js`, `chess.js` (`Board`: moves, SAN, perft), `pgn.js`, `words.js` (English for moves), `games.js` (Chess.com / Lichess) |
| `js/engine/` | `engine.js` (Stockfish worker, `runReview`), `engines.js` (the page's two workers), `score.js` (win%, score text) |
| `js/review/` | `analysis.js` (classification, accuracy), `classes.js`, `comments.js`, `exchange.js`, `openings.js` + `data/openings.txt` |
| `js/rookie/` | `rookie.js` (notes, retry rules), `explain.js` + `mainline.js` (Explain tab) |
| `js/look/` | `board.js`, `graph.js`, `icons.js`, `pieces.js`, `themes.js`, `settings.js`, `sounds.js`, `reactions.js` |
| `js/ui/` | `state.js`, `position.js`, `nav.js`, `reviewRun.js` and one module per panel (`boardPanel`, `coach`, `retry`, `moveList`, `live`, `explainView`, `summaryView`, `gamesView`) |

## Deploy

`.github/workflows/pages.yml` runs the tests (`tests.yml`) and then publishes the site to
GitHub Pages on every push to `main`, downloading the engine files during the deploy (they
are ~100 MB, so they are not committed; `get_engine.py` checks npm's published checksum). In the repository settings, set Pages > Source to "GitHub Actions".

## Credits

Analysis by [Stockfish 19](https://stockfishchess.org) (GPL-3.0) through
[stockfish.js](https://github.com/nmrugg/stockfish.js). The 21 piece sets in `pieces/` are
open-licensed artwork from the [Lichess project](https://github.com/lichess-org/lila), each under its
own licence: see `credits.html` and `pieces/README.md`. Accuracy uses Lichess's public formula; the
rest is original.
