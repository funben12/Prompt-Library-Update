# Four rewriting tools, retired 2026-12-31

Model Adapter, Prompt Simplifier, Tone and Style Rewriter and Prompt Translator became one workspace, **Rewrite** (`static/rewrite-workspace.js` and `.css`, root `#rewriteWorkspace`). The AI prompts, options, save format (title, tags, description, notes) and the AI call are the same. This folder holds what was cut out, byte for byte.

| File | Was in |
|---|---|
| `index-html-four-panels.html` | `static/index.html`, the four workspace panels (before the Gauntlet Loop panel) |
| `index-html-launcher-cards.html` | `static/index.html`, the four launcher cards in the Refine list |
| `app-js-four-workspaces.js` | `static/app.js`, the four modules (before the Gauntlet Loop module) |
| `app-css-four-workspaces.css` | `static/app.css`, the four workspace blocks |

Also changed, and not stored here (see git history of the same commit): the four `data-view` routes and the command palette rows in `app.js`, the two `_escapeToLibrary` lists, `_launcherRecentList`, the `init...Workspace()` calls in the bootstrap, the `:hover` transform list in `app.css`, the four preview layouts in `workspace-previews.js`, the id migration in `workspace-registry.js` and the Rewrite hints in `workspace-picker.js`.

`MA_PROVIDER_LABELS` stayed in `app.js` because Model Compare uses it.

## Swap back

Easiest: revert the commit that added this folder (`git revert <sha>`). By hand:

1. In `static/index.html` paste `index-html-four-panels.html` back before the Gauntlet Loop panel, and `index-html-launcher-cards.html` over the Rewrite card in the Refine list. Remove the `rewrite-workspace.css` link and the `rewrite-workspace.js` loader line.
2. In `static/app.js` paste `app-js-four-workspaces.js` back before the Gauntlet Loop banner (delete the lone `MA_PROVIDER_LABELS` block that stayed behind, it is inside the pasted code), restore the four `init...Workspace()` calls in the bootstrap, and put the four palette rows, `data-view` routes and `_escapeToLibrary` ids back (swap `#rewriteWorkspace` for the four old ids).
3. In `static/app.css` paste `app-css-four-workspaces.css` back where the Gauntlet Loop block starts.
4. Delete `static/rewrite-workspace.js` and `.css` (they also define the old opener names, which would otherwise win).
5. Run `node --check static/app.js` and `python3 update_hash.py`.

Favourites, shelves and recents that were moved to Rewrite stay on Rewrite after a swap back.
