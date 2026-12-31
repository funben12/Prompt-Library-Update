# Context Pack Builder, version before the guided redesign (archived 2026-12-31)

`context-pack-builder.js` and `context-pack-builder.css` here are the three panel version (Packs, Editor, Output).
The newer version saves packs in the app database as well, through `/api/context-packs`. The old file only used localStorage.

## Swap back
1. Copy both files from this folder over `static/context-pack-builder.js` and `static/context-pack-builder.css`.
2. In `static/index.html` change the `?v=` on the stylesheet link and on the loader line (the line that lists `context-pack-builder.js`) to a new value, for example `20261231z`.
3. Packs made in the new version are stored in the same format, so the old version opens them from localStorage. Packs held only in the database come back only if the new version is running.
