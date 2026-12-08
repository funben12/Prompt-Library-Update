---
name: phone-sync
description: Use when changing components-data.js, forge-frameworks.js, xray-views.js, vartypes-3d.js, variable_meta, share_server.py or the Gauntlet Loop text, or when asked about the Android companion app Prompt Library Mobile.
---

# Keep desktop and phone in step

The phone app is a separate repo, `funben12/AI-App-Factory`, folder `apps/app-003-prompt-library-mobile`. It is not part of this build. Read its `specification.md` and `architecture.md` before touching anything below. Attach the repo with `add_repo` if the session does not have it.

Phone rules that do not bend: no AI key and no account on the phone. Workspaces that call an AI on desktop are not ported. Tools that only build text are. Quick Fill and Prompt Components are redesigned for the phone, not copied.

## What must match

| Desktop file or thing | Phone side | Action |
| :--- | :--- | :--- |
| `static/components-data.js` | built into the phone | rerun `scripts/build-components-data.js` in the phone app folder |
| `static/forge-frameworks.js` | `forge-frameworks.js` | copy |
| `static/xray-views.js` | `xray-views.js` | copy, byte for byte |
| `static/vartypes-3d.js` | `assets/vartypes-3d.js` | edit on the phone side, copy here, then `python3 update_hash.py` |
| `variable_meta` (type, default, options, visible, multi, wrap) and `share_server.py`, `/api/share/send` | `vartypes.js`, `MainActivity.java` | check both after any change |
| `_gauntTemplate` in app.js | `tools-build.js` | word for word |

`tests/randomiser` fails if the two `vartypes-3d.js` copies differ. Set `PHONE_ASSETS` to the phone's assets folder.

## Baseline

Compare against current main of both repos and the latest "Build Prompt Library Mobile APK" release from AI-App-Factory main. APKs committed to either repo are older builds and are not the reference. See BASELINE in MEMORY.md.

## Phone gotchas

- The Android WebView has no Material Symbols font: icons are inline SVG.
- Phone data is IndexedDB `prompt-library` (prompts only) and localStorage (boards, drafts, custom frameworks).
- Library Organizer deletes by writing IndexedDB directly.
- Backup restore keeps a safety copy in IndexedDB `prompt-library-safety`.

## Verification

Headless Chromium at 390 x 844 against the phone's `assets/index.html`. It has not been run on a physical phone yet, so say so.
