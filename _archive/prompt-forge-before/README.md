# Prompt Forge, before the redesign (2026-12-31)

Old markup: `markup.html`. Old JS section: `forge-section-of-app.js` (reference only).

Swap back, simplest way: `git revert` the commit titled "Prompt Forge: redesign".
By hand: restore the `#forgeWorkspace` block in `static/index.html` from `markup.html`, delete the `prompt-forge.css` link and file, then `git checkout <commit before> -- static/app.js` and run `python3 update_hash.py`.
Saved data is untouched either way (custom frameworks live in the settings table).
