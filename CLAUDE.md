# Rookery Review: guide for Claude

A static chess game-review site that runs the Rookery2 engine as WebAssembly in the visitor's
browser. No server, no build step, no dependencies. This repository and the site are **public**:
never put personal details, private paths or tokens in it.

Read `README.md` first: it has the code map, the engine and the deploy.

## Rules

- **A push to `main` goes live.** Commit locally as work is finished and ask before every push.
- Ask before adding a download, a library or an outside service.
- LF line endings, plain ES modules, short comments that say why.
- Artwork and voices need a licence that allows this use and an entry in `credits.html`.
- A new saved setting: add it to `SETTING_DEFAULTS`, mention it in `privacy.html` and update the
  test that lists the settings.

## Run and test

```
python -m http.server 8000 --bind 127.0.0.1
```

- Site: http://127.0.0.1:8000/. Tests: `/tests/tests.html`; the tab's title becomes "PASS n" or
  "FAIL n", and `window.testResults.failures` has the details. `?slow=1` adds the long engine test.
- Browsers keep old modules. After an edit, reload with Ctrl+F5, or use another port.
- 404s for `tests/pieces/...` come from the test page only.
- Look at visual changes on a wide screen and at phone width.
- After a push, wait for the GitHub Actions run, compare the live files with the commit and try the
  change on the live site.

## Decisions so far

- **Rookie** is the rook (the bird) who coaches; "she". She calls the players White and Black, but
  names top engines, and calls the site's own engine Rookery and treats it as hers.
- **RookieTV** has one show length. She shows what goes wrong on the board, not only in words, talks
  about sidelines only once the opening is under way, and doesn't count out faraway mates.
- **Voices:** the browser's own, or Alice (Kokoro), a 185 MB download the visitor chooses. It is kept
  in the browser's Cache Storage, so Ctrl+F5 doesn't remove it.
- **Move labels** have their own names, colours and badges (Stunner, Sharp, Sly and so on), so as not
  to copy Chess.com's. Sacrifices first marked as errors get a second, deeper look.
- **Reviews** share the game between up to six engines (`teamSize`). Labels were as reliable as with
  one engine, so the depth stayed the same. Live lines and "Play moves yourself" use one engine.
- **Backgrounds** are drawn in code (`js/look/backdrops.js`), faint enough for the text over them;
  Plain is the default.
