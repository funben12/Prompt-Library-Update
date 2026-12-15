# Release 1.0.0: scope and checklist (target 31 December 2026)

**Status:** proposal for Eugene to approve
**Baseline:** `origin/main` at `8078a6d` (13 December 2026)
**Installer version:** `AppVersion` is already `1.0.0` in `PromptLibrary.iss`
**Confidence:** medium. The code is largely built. The unknown is Windows verification, which has not been run in the PyWebView window for most recent features.

---

## The idea in one line

Ship what is already on `main`, freeze new features, and spend the remaining time proving the installer works on Windows.

---

## Version 1 scope

### In (already on main)

- Library: prompts, folders, tags, categories, favourites, search, list and grid views
- Variables and the fill form, with the existing types
- Prompt Forge and Prompt X-Ray
- Prompt Components and Prompt Builder Pro (19 showcases)
- Meta Prompt Architect
- Context Bank and Skill Foundry
- Prompt Board, Batch Runner and Library Organiser
- Licence screen (first launch), backup, export
- Custom AI provider and the in-app AI tools

### Out (park until after 31 December)

Each of these is an open draft PR or an unmerged branch. None of them goes into 1.0.

| Item | Why it waits |
| :--- | :--- |
| PR #56 Prompt Switchboard | New workspace, not tested on Windows |
| PR #74 and #80 Prompt Pack Builder | Standalone app and integration, two drafts |
| PR #55 Prompt Rush | Mobile game, separate product |
| PR #49, #52, #60, #72 variable type work | Changes the variable model, needs phone sync |
| PR #77 and #83 components dedupe | Large data change, risks the showcases again |
| PR #78 project skills and CLAUDE.md revision | Process change, not product |
| PR #30 iOS companion (branch `Mar`) | Different platform |

**Rule for the window:** no new features on `main` until 1.0.0 is out. Bug fixes and release text only.

---

## Checklist

### Gate 1: code is merged

- [ ] Review and merge PR #90 (ship-readiness fix pack). It is still a draft.
- [ ] Decide the Settings panel height fix. Proposed in MEMORY.md (`max-height: 100vh` on `#configPanel`). Yes or no.
- [ ] Decide the API key storage note. Keys are kept in plain localStorage. Either disclose it in the listing or fix it before 1.0.0. Recommendation: disclose for 1.0.0, fix in 1.0.1.

### Gate 2: the installer builds

- [ ] Back up `PromptLibrary.db` and `PromptLibrary.db-journal` before any test run.
- [ ] On Windows: run `BUILD_INSTALLER.bat`.
- [ ] Confirm `installer/PromptLibraryPro_Setup_1.0.0.exe` exists.
- [ ] Install on a clean Windows user account, or a fresh data folder.

### Gate 3: smoke test on Windows (the main risk)

Run these in the installed app, not the browser. Tick each one:

- [ ] First launch shows the licence screen. A valid test key unlocks the app.
- [ ] Create, edit and delete a prompt. Restart the app. The prompt is still there.
- [ ] Fill a variable form and copy the filled prompt.
- [ ] Open Prompt Builder Pro and load one showcase. Check it shows no unfilled blanks.
- [ ] Open Meta Prompt Architect and save one prompt to the library.
- [ ] Export a backup and restore it into a fresh data folder.
- [ ] Save an AI provider key in Settings. Test connection shows a result.
- [ ] Note the console error "Cannot set property compilePrompt" if the dev console is open. It appeared on every load and was not investigated. Confirm it is harmless.

### Gate 4: listing and release

- [ ] Update the Payhip listing. Remove Snippets, Chains and Tone Calibrator from the feature list. They were removed from the app.
- [ ] Check the listing's "Free version available" line against the current rule: no free tier inside the app, a licence is needed after the first launch screen. Correct the wording.
- [ ] Confirm the licence key count is enough for launch sales. Keys are in `all_keys_to_load.txt`.
- [ ] Write short release notes for 1.0.0 (five bullet points, plain English).
- [ ] Tag `v1.0.0` on `main` and attach the installer.
- [ ] Publish the Payhip product with the new installer. Keep the pre-release installer as a fallback until the new one has run for a week.

---

## Timeline

Working back from 31 December. Christmas falls in the middle, so the buffer is deliberate.

| Dates | Work |
| :--- | :--- |
| Tue 15 to Wed 16 Dec | Gate 1: merge PR #90, make the two decisions |
| Thu 17 to Sun 20 Dec | Gate 2 and first half of Gate 3 on Windows |
| Mon 21 to Wed 23 Dec | Fix only what Gate 3 finds. Draft listing copy |
| Thu 24 to Sat 26 Dec | Buffer. Second smoke test, no new work |
| Sun 27 to Mon 28 Dec | Build the final installer, tag `v1.0.0` |
| Tue 29 to Thu 31 Dec | Publish on Payhip. Spare days for problems |

**If Gate 3 is not green by 23 December:** ship 1.0.0 with the items that passed and list the rest as known issues. Do not add scope to recover time.

---

## Risks

| Risk | Likelihood | Effect | Response |
| :--- | :--- | :--- | :--- |
| Installer or PyWebView window behaves differently from headless tests | Medium | High | Gate 3 on Windows, starting 17 December |
| A showcase or workspace breaks on a fresh data folder | Medium | Medium | Gate 3 uses a fresh folder. The validator in `tests/builder-showcases` runs first |
| API keys in plain localStorage | Known | Medium | Disclose for 1.0.0, fix in 1.0.1 |
| Narrow window layout not rechecked | Known | Low | Desktop minimum size is the test window |
| Listing copy promises features that were removed | Known | Medium | Gate 4 |

---

## Working notes

- This file is the only release document. Update the checklist ticks here as work finishes.
- Anything found that is not in Gate 1 to 4 goes into a "1.0.1" list below, not into 1.0.0.

### Post-release redesign (after 1.0.0)

- **Context Pack Builder:** it builds a Claude project folder, so the name and the UI need to change to match that purpose. Redesign and rename after release. It ships in 1.0.0 only if Eugene decides so (open question, not yet answered).

### 1.0.1 list (after release)

- Move AI provider keys out of plain localStorage.
- Check the Settings panel at short window heights, if the height fix is not in 1.0.0.
- Re-enable the parked PRs one at a time, each with its own test run.
