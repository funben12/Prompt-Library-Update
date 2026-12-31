# Prompt Components, the free canvas screen as it was on 2026-12-31

Kept so the screen can be swapped back. Last commit with only this screen: `9effb87` on `newest-update`.

- `markup.html`: the `#componentsWorkspace` block from `static/index.html`, unchanged.
- The canvas code (`initComponentsWorkspace` in `static/app.js`) and its CSS in `static/app.css` were not removed. The simple view sits on top of them in `static/components-simple.js` and `static/components-simple.css`.

## Swap back to the old screen

1. In `static/index.html`, delete the line `<link rel="stylesheet" href="/static/components-simple.css?v=...">`.
2. In the same file, delete `, "components-simple.js"` from the loader list that ends with `"auto-backup.js"`.
3. Restart the app. The canvas screen opens as before. The `PL_pcw` bridge in `app.js` and the one `PL_pcwSimpleRefresh` line in `renderCanvas` do nothing without the script.

Or keep both: the **Free canvas** button in the simple view opens the old screen as it was, with a **Simple view** button to go back. The choice is remembered in localStorage `pl_pcw_mode`.

Saved prompts, drafts (`pl_pcw_draft`), Your Blocks and the gallery are shared by both views, so nothing is lost either way.
