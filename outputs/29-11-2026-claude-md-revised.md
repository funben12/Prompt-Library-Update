# Prompt Library Pro

Local-first Windows desktop app for storing, organising and running AI prompts. No cloud, no accounts, no internet required.

The app may be shown to, or invested in by, an outside party (context set 2026-09-16, until told otherwise). Hold UI work to an investor demo bar: clear hierarchy, considered typography and spacing, tiles that differ in weight and size, nothing that reads as a default AI card grid.

## Working style

- Write code that reads like the surrounding code: match its naming, comment density and idiom.
- Prefer surgical changes to the live architecture over adding parallel systems. Before adding a workspace, check whether an existing one already does the job.
- Do not grow `static/app.js` or `static/index.html`. A new workspace of any real size gets its own `static/` file, as Prompt Builder Pro does. `app.js` only receives the hooks listed under Gotchas.
- Ask before: schema changes, new dependencies, deleting, renaming or replacing a whole file, and touching `PromptLibrary.db` or its journal. Editing a file in place is not "overwriting" and needs no confirmation.
- Before the first edit of a file on a given day, copy it to `_rollbacks/DD-MM-YYYY-name.ext`. MEMORY.md is exempt, git is its backup.
- After a substantial change (functionality, UX, architecture, persistence, licensing, an important bug, a decision), update `MEMORY.md` in the same change. Describe the resulting state, not the intention, and supersede stale lines.
- Visual work uses the real tokens in `static/app.css` (warm beige background, teal accent). Where `.impeccable.md` or older MEMORY.md lines disagree with `app.css`, `app.css` wins. `_design-system/` holds the token reference pages. The Windows design system folder only exists on Eugene's machine.
- Where things live: `MEMORY.md` and `_rollbacks/` are at the repo root, not under `.project/`. Generated outputs go in `outputs/DD-MM-YYYY-name.md`.

## Hard rules

1. **Never use Edit or Write on `static/app.js` or `static/index.html`.** The Edit/Write path once silently truncated these files and reported success. It may no longer reproduce, but it has not been re-verified. Edit them with bash and Python `content.replace()`, then verify independently (see `verify-change`).
2. **No schema changes, no new dependencies** without explicit approval.
3. **No accounts, authentication, free tier, `FREE_LIMITS` or upgrade toasts.** Both were removed. A licence screen (`#activationGate`) asks for the key on first launch and a valid key unlocks everything. `premium-locked` markup and `state.isPremium` checks are dead code kept for safety: do not extend them. Licence validation (`licence_api.py`, `licence_ui.js`) is separate from prompt CRUD.
4. **Cache busting is not automatic.** `python3 update_hash.py` covers `app.js`, `app.css`, `randomiser-motion.js`, `vartypes-3d.js`, `deck-shuffles.js`, `dice-rolls.js` and `combine-prompts.js`. Every file loaded through the inline bootstrap in `index.html` (Builder Pro, the workspace module list) and `builder-pro.css` carries a hand-set `?v=` that you must bump yourself, in every place it appears.
5. **Editing anything under `Prompt Library Interface Files/` is not shipping.** That folder is local to Eugene's machine and not in git. If it is missing, work from `static/`.

## Gotchas

- **New workspace hooks, in this order:** `openXxxWorkspace()`, then the nav route in `init()`'s `.nav-item[data-view]` handler, then `'#xxxWorkspace'` in `_escapeToLibrary()`, then `initXxxWorkspace()` from BOOTSTRAP, and only then the HTML. A `data-view` button with no handler fails silently.
- **CSS collisions fail silently.** The earlier block wins when two rules target the same id or class under different activation classes (`.ob-active` vs `.active`). Grep `app.css` before adding a selector. `.chain-step`, `.chain-step-num` and `.chain-step-body` belong to the chain search picker (a grid layout leaks into anything that reuses them). The Prompt Chain workspace uses `chainw-step*`.
- **Overlay and modal HTML** goes before `</body>` in this order: viewer, onboarding overlay, toast container. Never after the script tags.
- **Async loaders** need try/catch around every render call, or a failed fetch blanks the UI with no error.
- **Frozen and dev paths differ.** Use `get_data_dir()` and `get_static_dir()` in `app.py`, never paths relative to the source tree.
- **Startup race.** `Main.py` polls the socket until Flask is up before PyWebView loads the page. Do not remove the wait.
- **`PromptLibrary.db` and `PromptLibrary.db-journal`** are live SQLite files. A journal means an interrupted write. Never delete or overwrite them.
- **Prompt Forge** keeps the pre 2026-10-05 layout. The workbench redesign was rejected and reverted. Do not reapply it or its stylesheet version.
- **Prompt Components** graph persistence and existing graph rows must survive any change to that workspace. The goal is Figma or React Flow depth of interaction, not a node demo.
- **Orphan files:** `static/accounts.js` (the removed account layer), `static/app - v1.js` and `static/index - v1.html` are not loaded. Do not wire them in.
- **Windows file locks:** `update_hash.py` deletes then renames `index.html` because atomic replace fails under OneDrive. Do not "simplify" it.

## Randomiser motion (dice, card deck, random pick, random number)

These have degraded into a still flip more than once.
- The result is picked first with `_PL_rand` (crypto, rejection sampling). The animation only reveals it.
- Motion level is the app's own setting (Settings, Randomiser motion: Full, Short, Off, `localStorage` `pl.randomMotion`, default Full). Never gate it on `prefers-reduced-motion`. Windows "Animation effects" off is what flattened it before.
- Motion is Web Animations API in `vartypes-3d.js` and `randomiser-motion.js`, so the global reduced motion rule cannot kill it. Do not move it back to CSS transitions.
- Run `tests/randomiser` after touching any of this. `vartypes-3d.js` is shared with the phone, see `phone-sync`.

## Prompt Builder Pro

A Pro workspace in the launcher's My Favorites list: a node canvas that wires blocks and agent teams into one compiled prompt. Handover and source are in `docs/prompt-builder-pro/`, history in MEMORY.md. It does not live in `app.js`: `builder-pro-engine.js` (no DOM, exposes `window.PLBuilder`, do not edit it to add features), `builder-pro.js` (interface), `builder-pro.css`, `builder-pro-showcases.js` (check with `node tests/builder-showcases/validate.js`).

- Every id and class is prefixed `pbp-`, and every CSS rule sits under `#builderProWorkspace`.
- Colours come from `app.css` tokens only. No hex values, no blur (this applies to this canvas, not to the rest of the app).
- Listeners go on the workspace root. The one `document` keydown listener must return at once while the workspace is closed.
- AI access only through `window.PL_ai` (`info()`, `ask()`). Never read the key from `localStorage`.
- It shares the Component Library through `window.PL_galleryBorrow`. Never build a second dataset or edit `components-data.js` for it.
- New agent blocks and lessons go in `builder-pro.js` (`MORE_AGENTS`, `LESSONS`), not the engine. Keep a new agent to the one text field, because the engine only compiles fields its `blockText` knows.
- Saved flows are localStorage (`prompt-builder-pro.v5` and related keys). Tour and lesson flags are also stored through `window.PL_prefs` because WebView storage can reset. No schema change.
- The `body.is-premium` check at the top of `openBuilderProWorkspace` is a leftover and never refuses anyone after activation.

## Skills and agents

- Verification, tests, browser checks and "prompts not showing" triage: skill `verify-change`.
- Reviewing a diff against these rules: skill `review-change`.
- Android companion app and anything shared with it: skill `phone-sync`.
- Agents: `triage-debugger` (diagnose a broken app), `workspace-builder` (new workspace), `interface-porter` (port reference folder edits), `workspace-polish-reviewer` (UI review), `component-adder`, `dice-polish`, `card-polish`.
