---
name: verify-change
description: Use when finishing an edit to static/, app.py, share_server.py or the licence files, before saying a change works, or when prompts or a workspace go blank, a nav button does nothing, or Flask will not start.
---

# Verify a change

A change is unverified until the check has run and you have read its output. Say which checks ran and which did not.

## Checks, in order. Stop at the first failure and report it.

1. `node --check static/app.js`, then `tail -c 20 static/app.js` must end in `})();`.
2. Truncation and NUL bytes:
   - `grep -c "<script" static/index.html` must equal `git show HEAD:static/index.html | grep -c "<script"` (11 on 2026-11-29). If you added or removed a script tag on purpose, say so.
   - `grep -caP '\x00' static/app.js static/index.html` must print 0 for both.
   - After any Python write to app.js or index.html, `wc -l` must not be lower than before unless you removed lines.
3. `python3 -m py_compile app.py` (add `share_server.py`, `licence_api.py` if touched).
4. `python3 update_hash.py`, then confirm the tags moved: `grep -o "app.js?v=[a-f0-9]*" static/index.html`. It covers app.js, app.css, randomiser-motion, vartypes-3d, deck-shuffles, dice-rolls and combine-prompts.
5. Files loaded by the inline bootstrap in index.html (Builder Pro, `builder-pro.css`, and the workspace module list) carry a hand-set `?v=`. `update_hash.py` does not touch them. Bump the value everywhere the changed file is referenced: `grep -n "?v=2026" static/index.html`.

## Tests by area (there is no general suite)

| Touched | Run |
| :--- | :--- |
| Dice, card deck, random pick or number, `randomiser-motion.js`, `vartypes-3d.js` | `CHROME=/opt/pw-browsers/chromium python -m unittest discover tests/randomiser` (add `PHONE_ASSETS=<phone assets folder>` to check drift) |
| Combine prompts | `python tests/combine/test_combine.py` |
| Exports, save bridge, `Main.py` webview settings | `python -m unittest discover tests/exports` |
| `share_server.py`, nearby share, variable_meta | see `tests/nearby/README.md` |
| Builder Pro showcases | `node tests/builder-showcases/validate.js` |

The tests need `flask`, `waitress` and `playwright`. They start the real app on a throwaway data folder. Never point a check at the real `PromptLibrary.db`.

## Browser check

- Local session: Playwright MCP tools only.
- Cloud session: the MCP tools have not been tried there. Use scripted Playwright with headless Chromium (`/opt/pw-browsers/chromium`, `--no-sandbox`) against a disposable data folder, as `tests/randomiser/test_randomiser.py` does. Read the console and network, not only the screenshot.

## "Prompts not showing" or blank workspace

Run checks 1 to 3, then:
1. Every render call inside an async loader sits in try/catch, or a failed fetch blanks the UI silently.
2. A new workspace has all four hooks (see CLAUDE.md, new workspaces). A `data-view` button with no handler fails with no console error.
3. The cache-bust value matches the file (checks 4 and 5). A stale hash makes a fix look like it did not work.
4. A duplicate CSS block under a different activation class is overriding the new one.
