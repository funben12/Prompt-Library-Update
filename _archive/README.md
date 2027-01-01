# Archive

Things that are not part of the app as it is now. Nothing here is read by the app, the Windows build, the installer, start.bat or the tests. Moved with `git mv` on 2026-12-31, so history is kept. To restore one, move it back to the same place in the repository root.

## Earlier workspace pickers (moved 2026-12-30)

| Folder | What it was |
|---|---|
| `workspace-bench-2026-12-30/` | Earlier Workspaces picker (bench), kept so it can be swapped back |
| `workspace-picker-2026-12-30/` | Earlier Workspaces picker, kept so it can be swapped back |

## Moved 2026-12-31

| Now at | Was at | What it was, and why it moved |
|---|---|---|
| `old-scripts/Main - v1.py` | `Main - v1.py` | Old launcher copy. `Main.py` is the live one |
| `old-scripts/update_hash - v1.py` | `update_hash - v1.py` | Old cache-bust script. `update_hash.py` is the live one |
| `old-scripts/TEST_APP.bat` | `TEST_APP.bat` | One-line launcher. `start.bat` does the same and more |
| `old-docs/FINAL_STATUS.txt` | `FINAL_STATUS.txt` | June 2026 licence build report. Describes a free and Pro split that no longer exists |
| `old-docs/DEPLOYMENT_CHECKLIST.md` | `DEPLOYMENT_CHECKLIST.md` | Same era licence deployment checklist. README link removed |
| `old-docs/CLEANUP_AUDIT.md` | `CLEANUP_AUDIT.md` | September 2026 audit of a 746 file repository. Its findings are out of date |
| `old-docs/REFACTOR_SPEC.md` | `REFACTOR_SPEC.md` | May 2026 three workspace plan, replaced by the current workspace suite |
| `old-docs/PROMPT_LIBRARY_PRO_SPEC.md` | `PROMPT_LIBRARY_PRO_SPEC.md` | Early product spec. Only the old blueprint pointed at it |
| `old-docs/GPT.md`, `GPT-MEMORY.md` | repository root | ChatGPT companion notes. Claude's `CLAUDE.md` and `MEMORY.md` are the live ones |
| `old-docs/.audit_history` | `.audit_history` | June 2026 log of memory edits |
| `old-docs/forklab/SPEC.md` | `docs/forklab/SPEC.md` | Spec for a workspace that was never built into the app |
| `old-builds/PromptLibrary-Mobile-debug.apk` | `PromptLibrary-Mobile-debug.apk` | Old debug phone build. The reference build is the latest release from AI-App-Factory |
| `old-workflows/jobs/` | `jobs/` | November 2026 prompt-writing job runs (context bank, desktop upgrade) and their lint script |
| `old-workflows/outputs/` | `outputs/` | One verification note from 15 November 2026 |
| `old-workflows/project-blueprint/` | `.project/` | October 2026 Blueprint Before Build planning documents |
| `old-workflows/design-system-pre-v2/` | `_design-system/` | October 2026 design reference pages, before design system v2 |

## Left where they are, on purpose

`_rollbacks/` (recovery snapshots named in CLAUDE.md), `showcase/` (README images), `mac/` and `telegram-mini-app/` (their workflows use them), `docs/superpowers/` (`app.py` points at it), `Ideas.md`, `skills-lock.json`, `apps/prompt-pack-builder/`.

## Moved 2026-12-31 (Rewrite merge)

| Now at | What it was |
|---|---|
| `rewrite-tools-2026-12-31/` | Model Adapter, Prompt Simplifier, Tone and Style Rewriter and Prompt Translator (panels, launcher cards, JS and CSS), merged into the Rewrite workspace. Swap back steps in its README |
## Removed from the picker 2026-12-31: Prompt IDE, Prompt Testing, Playground

Folder: `workspaces-removed-2026-12-31/`. Removed from the picker, the palette, the nav, the previews and the Gauntlet Suite loader. No database tables, routes or saved data were deleted.

| Now at | What it was |
|---|---|
| `workspaces-removed-2026-12-31/static/prompt-testing-workspace.js` and `.css` | Prompt Testing Workspace (Surgeon, Red Team, Stress Lab routes). Was loaded by `gauntlet-suite.js` |
| `workspaces-removed-2026-12-31/static/prompt-stress-lab.js` and `.css` | Prompt Stress Lab, used only by Prompt Testing. Its QA patterns stay in localStorage `promptlib.stresslab.patterns.v1` |
| `workspaces-removed-2026-12-31/removed_promptide.html` | Prompt IDE panel markup (was `#promptIdeWorkspace` in `index.html`) |
| `workspaces-removed-2026-12-31/removed_playground.html` | Playground panel markup (was `#playgroundWorkspace` in `index.html`) |
| `workspaces-removed-2026-12-31/inline/prompt-ide-functions.js.txt` | Copy of the Prompt IDE functions from `app.js` (HEAD 917a203, lines 19597 to 19827) |
| `workspaces-removed-2026-12-31/inline/playground-functions.js.txt` | Copy of the Playground functions from `app.js` (HEAD 917a203, lines 7916 to 8310, approximate) |

The inline functions stay in `app.js` as unused code. Nothing calls them any more. Deleting them is a later step, once the app has been run.

**To bring one back:** move the two `static/` files back to `static/`, paste the markup back into `index.html` (before the toast container, rule 7), restore the launcher card, restore the palette row, nav branch and `init` call from `git show 917a203:static/app.js` and `git show 917a203:static/index.html`, and restore the loader entries in `gauntlet-suite.js`. Then bump the hashes.

**Playground sessions:** still in `PromptLibrary.db` (tables `playground_sessions` and `playground_panels`). Settings, Library data, Playground sessions, Export writes them all to one `playground-sessions.json` file.

