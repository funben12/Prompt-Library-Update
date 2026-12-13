---
name: review-change
description: Use when reviewing a diff, or before committing or presenting changes to static/, app.py or the licence files in Prompt Library Pro, to catch breaches of this project's own rules.
---

# Review a change against project rules

General bug hunting belongs to `/code-review`. This checklist covers what only this project knows. Report findings by severity with `file:line`. Do not fix anything unless asked.

## Structure and safety

- Diff of app.js or index.html shows large deletions or a shortened end of file: possible truncation. Run `verify-change`.
- Schema change (`CREATE`, `ALTER`, new table in `init_db()`), new dependency (`requirements.txt`, new CDN script): needs explicit approval. Flag it even if it works.
- Reintroduced accounts, authentication, `FREE_LIMITS`, upgrade toasts, or new `premium-locked` / `state.isPremium` checks.
- Licence logic mixed into prompt CRUD, or the other way round.
- Hardcoded paths in `app.py` instead of `get_data_dir()` / `get_static_dir()`.
- Edits to `PromptLibrary.db` or its journal.

## Front end

- Every new selector is grepped against `app.css`: no reuse of `.chain-step*`, no second block for the same id or class under another activation class.
- Overlay and modal markup sits after the viewer and onboarding overlay and before the toast container, not after the script tags.
- New workspace: all four hooks present and in order, and it lives in its own `static/` file unless it is tiny.
- Render calls inside async loaders are wrapped in try/catch.
- Cache bust done for every changed file, including the hand-set `?v=` ones.

## Area rules

- Randomiser: result picked first by `_PL_rand`, animation only reveals it; no gate on `prefers-reduced-motion`; no CSS transitions for the motion; `vartypes-3d.js` identical to the phone copy.
- Builder Pro: ids and classes prefixed `pbp-`, every rule under `#builderProWorkspace`, colours from `app.css` tokens only, no hex, no blur, engine file untouched, no second component dataset, AI reached only through `window.PL_ai`, document keydown listener returns at once when closed.
- Touches `components-data.js`, `forge-frameworks.js`, `xray-views.js`, `variable_meta`, `share_server.py`, `_gauntTemplate`: run `phone-sync`.
- Visual work: uses real tokens from `static/app.css`, does not approximate them.

## Housekeeping

- MEMORY.md updated in the same change if the change was substantial, describing the resulting state.
- Backup copy exists in `_rollbacks/` for files edited, dated `DD-MM-YYYY`.
