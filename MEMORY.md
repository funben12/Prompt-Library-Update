# Prompt Library Pro — Memory

## Contacts

| Name | Role | Notes |
| :--- | :--- | :--- |
| Eugene Phillips | Solo developer & product owner | Building commercial Windows desktop app. Distribution via Payhip (not Gumroad). |

## Key Decisions

| Decision | Reasoning | Date |
| :--- | :--- | :--- |
| Chain Prompting reverted to detail panel tab | Standalone workspace was broken and over-engineered. Chain tab in right detail panel + Chain tab in prompt editor is simpler and fully functional. | 2026-05-17 |
| Standalone chain workspace removed | `#chainWorkspace` section, `chains` workspace switcher nav button, and all standalone chain JS functions deleted. Chain data still persists via `chain_ids` column in SQLite. | 2026-05-17 |
| **Correction (2026-09-19):** the row above is stale. `#chainWorkspace` exists live in `static/index.html` today (confirmed running, screenshotted, and redesigned this session — see History). It coexists with the separate detail-panel "Chain" tab described in Architecture below. Exact date/reason it was reinstated after 2026-05-17 is unknown; flagging rather than guessing. | Discovered while redesigning the workspace; line 167 of this file already said the nav for it was `✅ Live`, contradicting this row. | 2026-09-19 |
| Live variable preview added to detail panel | When filling variables in the detail panel, a live preview box shows the substituted prompt text in real time as the user types. | 2026-05-17 |
| Roles workspace kept as standalone | Roles workspace remains as a full-screen workspace switcher (sidebar nav button → takes over main area). | 2026-05-17 |
| Inno Setup for installer | Distribution pipeline: build.bat → build_installer.bat → single .exe via Inno Setup. ~50MB installer with Start Menu/Desktop shortcuts, Add/Remove Programs registration, optional DB cleanup on uninstall. | Prior |
| No cloud, no accounts | Fully local app. SQLite DB in user data directory. No internet required. | Prior |
| Onboarding tour — no video | Interactive spotlight tour only. Video-based onboarding was explicitly rejected. If onboarding is ever extended, do not add video. | 2026-06-04 |
| Randomiser motion follows the app's own setting, not the OS | Dice and card deck kept turning into a still flip because both apps skipped the motion whenever Windows or Android had reduced animations on. Desktop now uses the phone's 3D dice and riffle deck (shared `static/vartypes-3d.js`), random pick and random number get slot machine drums from the same shared file (the text reel stays as the fallback), results come from crypto, and Settings has Randomiser motion (Full, Short, Off). Guarded by `tests/randomiser`. | 2026-11-11 |
| Build.bat Error 5 / Access Denied | Fixed: (1) `taskkill /F /IM PromptLibrary.exe /T >nul 2>&1` + 2s wait before clean step; (2) `--noupx` on pyinstaller command — UPX triggers Windows Defender mid-build. Both fixes live in Build.bat. | 2026-05-18 |

## Architecture

- **UI shell:** Three-pane layout — collapsible sidebar, prompt list/feed pane, right detail panel. Cool-slate theme (hue 255 OKLCH, teal accent hue 198), Inter font, Material Symbols icons. Light mode: bg 92.5% / surface 96.5% — correct depth hierarchy. Dark mode: bg 15% / surface 19%. Middle pane: dense list/feed with sort bar, group-by-folder mode, sticky section headers, hover-revealed action buttons.
- **Prompt editor:** Textarea with variable syntax highlighting, live preview, variable meta editor. Autosave on change.
- **Variable system:** `[[name]]`, `{{name}}`, `((name))` syntax. Types: text, number, date, dropdown. Filled via form in detail panel with live preview. `variable_meta[v].sort_order` controls display order. Keyboard: Ctrl+N, Ctrl+F, Ctrl+T, Ctrl+K.
- **Chain Prompting:** Lives in right detail panel as "Chain" tab and in prompt editor modal. Chain steps stored as `chain_ids` on each prompt. Phase-based runner with role badges, persona prepend, per-phase variable fill, live preview. Functions: `startChainRunner`, `renderChainRunner`, `PL_copyChainPhase`, `PL_showOutputCapture`, `PL_captureAndNext`, `PL_skipCapture`, `PL_finishChain`, `PL_exportFullChain`, `PL_stopChain`, `_updateChainPreview`.
- **Roles workspace:** Standalone full-screen workspace (sidebar nav → takes over main area). `roles` table in SQLite. State: `_rolesState`. Three copy formats: Structured, XML, Prose. Role dropdown in prompt editor wires `role_id` on save.
- **Chat Format:** `#pane-chat` in prompt editor. Copy turns with format selector (Plain text / ChatML / OpenAI JSON) via `PL_copyChatTurns()`. Premium-gated tab.
- **Premium tier:** SHA-256 key validation. Licence stored in SQLite `settings` table (not localStorage). `state.isPremium` set on startup via `/licence/check`. On Pro: all `premium-locked` classes removed from DOM. Gated (24 features): command palette, chain workspace nav, all advanced workspaces (Forge/Lab/Playground/Components/Meta/Optimizer/ToneCal/ContextBank/Gallery/Snippets/TextExpansion), version history, analytics, duplicate, Markdown/CSV/bulk export, chat format, rating & notes, Ctrl+T, theme toggle.
- **Data storage:** Local SQLite via Flask API. Single `.db` in user data directory.
- **Distribution:** `build.bat` (MD5 hash injection) → `build_installer.bat` → `.exe` via Inno Setup.

## History

- **V1:** Monolith. app.js ~88KB, index.html ~76KB. Unmaintainable.
- **V2:** Rebuilt from scratch. Modular architecture, size limits, phased approval gates, MD5 cache-busting.
- **Meta Prompting:** Removed. Do not rebuild or reference.
- **Chain Prompting:** Was briefly a standalone workspace — reverted 2026-05-17. Now lives in detail panel tab. **Correction (2026-09-19):** the standalone `#chainWorkspace` is back and live (see Key Decisions correction above) — redesigned this session from a dashed-box/accordion-card layout to a "signal rail" (hairline spine, `IN`/`01`/`02` mono tags). It now coexists with the detail-panel Chain tab as two separate features.
- **Scorecard workspace:** Removed 2026-06-02. Do not rebuild or reference.
- **Collection Builder workspace:** Removed 2026-06-02. Do not rebuild or reference.

## Current State (2026-06-24)

- **Payhip launch (2026-06-24):** App is now live on Payhip at https://payhip.com/b/WKSLO. Launch discount code `PlaygroundRelease` gives 50% off — first 5 uses only. A second discount code (25% off) is planned pending sales momentum. YouTube tutorial planned. Feature screenshots to be shared to Telegram community over coming days.

- **Build hash:** `89c28185` (app.js) / `bfd143ad` (app.css) — updated 2026-07-25. Run `python update_hash.py` after every app.js change.
- **Starter templates:** `/api/starter-templates` seeds 10 curated prompts on empty library
- **Variable ordering:** `variable_meta[v].sort_order` — up/down via `PL_moveVar(v, dir)`. Falls back to alphabetical.
- **Variable preview:** `#variablePreview` live preview + `#copyFilledBtn` in `#usePromptSection`
- **Roles workspace:** One-page scrollable editor. `buildRolePrompt()` fixed (strict mode). `prependRole()` outputs full structured role block (identity→KB).
- **Config panel:** Sidebar footer button → slides up. CSS: `config-panel-header`, `config-panel-body`, `config-provider-tab`.
- **Prompt starter select:** 168 deduplicated options.
- **App icon:** Multi-size ICO (16–256px) from `app-icon.png`. Both `icon.ico` and `static/icon.ico` updated.
- **Roles agent fields:** 6 DB columns (`audience`, `output_format`, `constraints`, `domain`, `tasks`, `response_style`) in `app.py` + `_role_payload` + `serialize_role`.
- **Text Expansion workspace (corrected 2026-06-22):** ⚠️ PLANNED — fully unbuilt. Prior entry claiming a `shortcuts.db` API exists in app.py was checked and is FALSE — no `shortcuts` table, no `shortcut` string anywhere in app.py. Backend AND UI both need building from scratch.
- **Context Bank workspace:** Reworked 2026-11-13, see "Context Bank rework (2026-11-13)" at the end of this file. That section replaces every older Context Bank note.
- **Onboarding tour (fixed 2026-06-15):** 12-step spotlight tour. `initOnboarding()` now correctly called from BOOTSTRAP (was missing — tour never auto-launched). `promptlib.tourDone` localStorage key. Replay via sidebar footer "App tour" button (`#tourBtn`, onclick `PL_startOnboarding`). Old Components tutorial (`PL_startTutorial`, `#tutorialOverlay`) auto-launch disabled to prevent double-tour; still accessible if called directly. Tour step target IDs corrected: `#promptsContainer`, `#foldersList`, `#categoriesList`, `#workspacesToggle`. **Workspace previews (2026-06-15):** steps 6/7/9 now actually OPEN the workspace they describe (Agents→`openRolesWorkspace`, Power workspaces→`openForgeWorkspace`, Context Bank→`openContextBankWorkspace`) via a per-step `open` field + `_reconcileView()`. `_closeTourWorkspaces()` restores body scroll + nav state on library steps, finish, and Escape. Spotlight runs synchronously after `.open` (no rAF — throttles in background). Previews show for free users too (open-fns have no premium guard); nav buttons stay premium-locked outside the tour. **Preview polish (2026-06-15, hash 72411254):** workspace-preview steps (6/7/9) now set `target: null` and add `ob-preview` to `#onboardingOverlay`, whose CSS hides the dark `#onboardingSpotlight` so the real workspace shows fully (was: a pointless full-screen cutout that let the 70%-black dimmer sweep across the freshly-opened workspace). Step 8 ("The detail panel") now sets `openDetail: true` → `_openTourDetail()` opens the first library prompt's `#detailPanel` (was: spotlighted an empty/off-screen rail — the user saw nothing). Detail step keeps the dimmer + spotlight (panel is `z-index:20`, below the 9000 overlay; hole reveals it). Async/race-safe: `_openTourDetail()` returns `openDetail`'s promise, spotlight fires 380ms later (after the 0.32s slide) and only if `_step` is unchanged — else `_closeTourDetail()` removes the stray panel. `_closeTourDetail()` also runs on start/skip and on every workspace/library step. NOTE: the detail panel slide is transform-transition based and is *throttled/paused in headless preview* (Chromium) so it reads as `translateX(100%)` there; it runs normally in the visible WebView2 window — verify via DOM/`transition:none`, not headless screenshots. Verified end-to-end (DOM assertions): forward/back/Escape teardown clean, body scroll restored, one workspace open at a time, race handled.
- **Prompt Components workspace:** Live. Pre-expansion baseline (verified 2026-06-11): flat `BLOCKS` array (no `cat:` tags, no `CATEGORIES` array — uncategorised palette) + **23 `FRAMEWORKS`**: 5W2H, AIDA, APE, BAB, CARE, CO-STAR, COSTAR+, CSI+FBI, GROW, GRWC, META, OKR, PARA, PAS, PREP, RISEN, RODES, ROSES, RTF, SCQA, STAR, TRACE, ToT. `renderPalette()` targets `#pcwBlockGrid` / `#pcwFwList` (flat grid + list, no category pills/search). Drag-and-drop canvas, editable block cards, save to library. Sidebar nav (`data-view="components"`) + slide-out panel in New Prompt modal (`#promptComponentsPanel`, rendered separately by `_compPanelRender()`). Exposes `window._pcwBLOCKS` / `window._pcwFRAMEWORKS` globals (no `_pcwCATEGORIES` — not yet built). A 22-category/295-block/51-framework expansion (with new `#pcwCatPills`/`#pcwPaletteSearch`/`#pcwPaletteBody` palette UI) was built in `_rollbacks/app.js/app_20260611_110936.js` + `_rollbacks/index.html/index_20260611_110936.html` but never merged into live `static/` — reframed as planned future work, not yet scoped or scheduled.
- **Full-screen Prompt Viewer (fixed 2026-06-15):** `#promptViewer` overlay. `initPromptViewer()` now correctly called from BOOTSTRAP (was missing — close button and Escape key were broken). Opens via `window.PL_openViewer(id)`. Escape to close now works.
- **Prompt Optimizer workspace (corrected 2026-06-22):** ✅ LIVE, not planned — prior MEMORY.md entry was wrong. `#optimizerWorkspace` exists in index.html, `_optRunOptimize()` / `_optRunAnalyze()` in app.js call the shared `callAI()` helper. Pro-gated via `#optimizerNavBtn` (`premium-locked` + `data-premium="true"`).
- **Tone Calibrator workspace (built 2026-06-22):** ✅ LIVE. `#tonecalWorkspace`, mirrors Prompt Optimizer's structure. 6 tone presets (Formal/Casual/Persuasive/Concise/Friendly/Technical), calls shared `callAI()`, before/after panes, save-to-library. Pro-gated via `#tonecalNavBtn`. No new dependencies, no schema change.
- **Context Bank workspace (live):** `#contextBankWorkspace`. Left list panel + right editor. Category pills are built by JS from one list (`_ctxAllCats()`): the 11 starter categories (Persona, Company, Audience, Product, Style, Business, Writing, Coding, Marketing, Meta, Other), the user's own, and any category found on a block. **Own categories (2026-11-15, branch claude/context-bank-own-categories):** dashed Categories pill opens `#ctxCatManager` to add, rename and remove user made categories, stored in localStorage `pl_ctx_categories` (array of names, missing key = none, so no migration). Starter categories are fixed. Rename rewrites matching blocks; remove moves its blocks to Other (no block lost). Editor select `#ctxCategory` and the modal panel chips/quick add select read the same list; the editor select ends with `+ New category…` (value `__new__`, never saved). Fixed on the way: editing a Writing/Coding/Business/Marketing/Meta starter block used to save it as Other (no matching option), and `_ctxClose` threw `$$$ is not defined`. Note `#ctxPanelToggleBtn` has no button in index.html, so the modal side panel is unreachable from the UI (pre existing, not changed). `ctxSaveBtn`, `ctxCopyBtn`, `ctxDeleteBtn`. `_renderCtxList()` / `_openCtxEditor()`. Also available as side panel `#promptCtxPanel` in New Prompt modal.

- **Context Bank workspace (live):** `#contextBankWorkspace`, reworked 2026-11-13. See "Context Bank rework (2026-11-13)" at the end of this file.
- **Onboarding tour visual polish (2026-06-05):** Animated progress bar (`#obProgressBar`) fills as steps advance. Spotlight gets `ob-has-target` class → pulse animation when targeting an element. Card has accent glow border. `.ob-icon-wrap` has accent border and glow.
- **Cool-slate theme (2026-06-09):** Replaced warm-beige (hue 70) with cool-slate (hue 255) for both light and dark. Light: `--bg oklch(92.5% 0.007 255)`, `--surface oklch(96.5% 0.005 255)` — surface sits above bg, no depth inversion. Dark: `--bg oklch(15% 0.012 255)`. Accent is teal `oklch(40% 0.13 198)` light / `oklch(74% 0.13 198)` dark. CSS hash: `2083709d`.
- **Command palette redesign (2026-06-09):** Grouped sections (4 groups: Create/Navigate/Workspaces/Tools), 18 commands, icon tiles (`.cmd-ic`), subtitles (`.sub`), PRO chip in header (`.cmd-pro-chip`), keyboard hint footer. Now **Pro-gated** — free users see premium modal. `#cmdBtn` has `premium-locked` + `data-premium="true"`.
- **Pro-gating (confirmed 2026-06-15):** Internal `isPremium` guards on 8 open-functions. `#chainNavBtn` confirmed `premium-locked` + `data-premium="true"` in HTML (fixed 2026-06-15 — was missing). Chain tab in detail panel remains Free.
- **Dashboard workspace:** ⚠️ PLANNED — NOT IN LIVE FILES. `#dashboardWorkspace` has zero occurrences in `static/` files.
- **Template Gallery workspace:** ⚠️ PLANNED — NOT IN LIVE FILES. `#galleryWorkspace` has zero occurrences in `static/` files.
- **Snippets workspace (built 2026-06-22):** ✅ LIVE. `#snippetsWorkspace` — localStorage-backed (`pl_snippets`, mirrors Context Bank's `pl_ctx_blocks` pattern), categories Signatures/Disclaimers/Boilerplate/Greetings/Closings/Other, 6 starter snippets seeded on first open. Two surfaces: full CRUD workspace + `#promptSnippetsPanel` slide-out in the New Prompt modal (`#snipPanelToggleBtn`) for click-to-insert-at-cursor into `#promptContent` — inserts raw content with no wrapper text, unlike Context Bank's "--- Context: X ---" wrapping. Reuses `.ctx-*` CSS classes wholesale; only new CSS is the `#snippetsWorkspace` overlay rule. Pro-gated via `#snippetsNavBtn`. No new dependencies, no schema change.
- **Trash & Restore workspace:** ⚠️ PLANNED — NOT IN LIVE FILES. `#trashWorkspace` has zero occurrences in `static/` files.
- **Plan modal (fixed 2026-06-22):** Free column: 35 prompts, 8 folders, 5 tags & 8 categories per prompt, locked items listed. Pro column: 18 features accurately. Payhip CTA link live. Confirmed Pro stays one-off lifetime licence (not subscription).

## Current State (2026-07-25)

**Theme — correction.** The cool-slate (hue 255) entry below is WRONG. Live `static/app.css`
is warm beige + teal: `--bg oklch(93.5% 0.01 70)`, `--accent oklch(38% 0.14 190)`,
Fraunces display serif + Instrument Sans. Only two theme selectors exist:
`:root` (light) and `:root[data-theme="dark"]`. No `prefers-color-scheme` block.

**Snippets and Tone Calibrator workspaces were removed 2026-07-04** and replaced by the
7-workspace suite (Quick Fill, Auditor, Diff, Cost, Pulse, X-Ray, Splicer). The Snippets
*editor side panel* survives; only the standalone workspace died. Entries below still
listing them as live are stale.

### Library screen redesign (phase 1)
- Header cut from three stacked bars to two. Row 1: sidebar toggle, title block, search
  (the hero), `#cmdBtn`, `New prompt`. Row 2: `#filtersBtn` popover, sort, `#activeFilterPill`,
  and a right cluster (view toggle, group-by-folder, surprise-me). 180px -> 120px at desktop.
- `#filtersPop` holds Favourites + Rated. `#filtersCount` badge and the still-visible
  active pill keep filter state from hiding behind the popover. `window._syncFilterCount`
  is called from `refreshActivePill()`.
- `#viewTitle` was inheriting `--fs-2xl` (48px, the page-hero size); now `--fs-lg`.
  `#breadcrumb:empty { display: none }` — it reserved 20px on the library view.
- Cards: meta row muted to `--ink-4` and stripped of folder/clock glyphs (variable icon
  kept), chips capped at 2 cats + 2 tags with a `.card-tag.more` `+N`, category chips no
  longer borrow `--accent`. Bulk checkbox hover-reveals.
- Row 1 has `flex-wrap` plus a 1100px breakpoint dropping search to its own line —
  without it `#app`'s `overflow:hidden` clipped `New prompt`.

### Launcher (phase 2)
- `#launcherRecent` "Jump back in" strip, last 3 tools, localStorage `pl_ws_recent`,
  hidden while searching. Clicks are delegated and re-check `state.isPremium`.
- All 14 padlocks replaced by `.launcher-card-pro` gold chips.
- Group colour on icons only: build blue, refine purple, inspect orange, run green.
  This reclaimed `--accent`, which had been on all 17 card icons.
- `.launcher-grid > .launcher-card:first-child` is the lead card (34px icon).

### Batch Runner workspace (phase 3) — NEW, Pro
`#batchWorkspace`, `data-view="batch"`, icon `table_view`, in the launcher's Run group.
Runs one prompt across many input rows via `callAI`, sequentially.
- Three input modes: 1 variable = one value per line; 2+ variables = first line must be a
  CSV header naming them (`_brSplitCsv` handles quotes); no variables = each line is
  appended to the prompt as its input.
- `BR_MAX_ROWS` 50 (hard cap), `BR_WARN_ROWS` 25. Cost estimate reuses `COST_MODELS`.
- `_brCancel` flag checked between rows — `callAI` has no abort support and was NOT changed.
- A failed row does not halt the batch. Last template+rows persist to `pl_br_last`.
- Export CSV and Copy all go to the clipboard. Per-row Save posts to `/prompts`.

### Bugs fixed this session (all pre-existing)
- `.bulk-toolbar` set `display:flex`, which outranks the UA `[hidden]` rule — the toolbar
  held **49px of invisible dead space** above every prompt list at all times. Added
  `.bulk-toolbar[hidden] { display: none }`.
- Duplicate `#promptsContainer.list-view .card-actions` block set `opacity:1` after the
  hover rule, so the **card hover-reveal never worked**. Duplicates merged (Key Principle 14).
- Dark-theme `--c-blue` was authored at **hue 190** (teal's hue) while light uses 245, so
  the blue and teal **prompt colour labels were identical in dark mode**. Now hue 245.
- `Main.py` logging init had no try/except. A ReadOnly `error.log` crashed the app before
  launch. `_init_logging()` now falls back to the data dir, then to no file handler.

### Environment note (2026-07-25)
The whole working tree had the Windows **ReadOnly** attribute set — 1,910 files outside
`.git`, including `static/app.js`, `app.css`, `index.html`, `app.py`. This crashed the app
and would have blocked every edit. Also found: repo files dragged into a `New Folder/`,
an Explorer `desktop.ini`, and stale `app.js.tmp` / `index.html.tmp`. Cleared and cleaned.
Detect with: `Get-ChildItem -Force -File -Recurse | Where-Object { $_.Attributes -match 'ReadOnly' }`.

## Current State (2026-09-19)

- **Prompt Chain workspace redesign.** `#chainWorkspace` (the standalone step builder, see
  History correction above) redesigned from a dashed-box seed + circular-badge accordion
  cards to a "signal rail": one hairline spine runs through the seed and every step
  (`IN`, `01`, `02`... in mono type), no cards, shadows, or gradients. All functions/ids
  kept unchanged, only markup and CSS changed. Step markup classes renamed
  `chain-step`/`chain-step-num`/`chain-step-body` → `chainw-step`/`chainw-step-num`/
  `chainw-step-body` to fix a collision with an unrelated chain-search picker (see Gotchas
  in `CLAUDE.md`). Verified live via headless-browser screenshots in light and dark mode.
- **PR:** funben12/Prompt-Library-Update#8 (draft, being watched by this session).

## Feature Inventory — Free vs Pro

### Free (all users)
| Feature | Notes |
| :--- | :--- |
| Prompt library | Up to 35 prompts. Create, edit, delete, organise |
| Folders | Up to 8 folders |
| Tags & categories | Up to 5 tags & 8 categories per prompt |
| Variable system | `[[name]]` `{{name}}` `((name))` — text, number, date, dropdown |
| Variable live preview | Fill variables with live substitution preview |
| Chain prompting (detail panel) | Chain tab in right detail panel + prompt editor modal — NOT the nav workspace |
| Agents / Roles workspace | Full role builder — identity, voice, context, KB, skills |
| Copy formats (Structured / XML / Prose) | Role copy formats |
| Dashboard workspace | 🔲 Planned — not in static/ files |
| Trash & Restore workspace | 🔲 Planned — not in static/ files |
| Prompt starter (168 options) | Starter selector in prompt editor |
| Colour labels | Per-prompt colour coding |
| Favourites | Star/unstar prompts |
| Keyboard shortcuts | Ctrl+N, Ctrl+F, Ctrl+K |
| Import / Export (.plp pack) | Pack import/export |
| Starter templates | Auto-seeded on empty library |
| Dark theme | Fixed dark mode (cool-slate) |
| Onboarding tour | 13-step spotlight tour on first launch. Replay via "App tour" sidebar button. |

### Pro (licence required — SHA-256 key validation)
| Feature | Status | Notes |
| :--- | :--- | :--- |
| Unlimited prompts, folders, tags, categories | ✅ Live | Removes FREE_LIMITS caps |
| Command palette | ✅ Live | `#cmdBtn` + `Ctrl+K` — 18 commands, 4 groups. `premium-locked` |
| Prompt Chain workspace nav | ✅ Live | `#chainNavBtn` `premium-locked` — chain in detail panel stays Free |
| Playground workspace | ✅ Live | `#playgroundWorkspace` — run prompts live |
| Prompt Forge workspace | ✅ Live | `#forgeWorkspace` — structured prompt builder |
| Prompt Lab workspace | ✅ Live | `#labWorkspace` — A/B testing |
| Prompt Components workspace | ✅ Live | Flat block list + 23 frameworks (no categories yet). Drag-and-drop canvas |
| Metaprompting workspace | ✅ Live | `#metaWorkspace` — AI prompt rewriter |
| Prompt Optimizer workspace | ✅ Live | Pro-gated, calls shared `callAI()` helper. Corrected 2026-06-22 — was wrongly marked Planned |
| Tone Calibrator workspace | ✅ Live | Built 2026-06-22. Calls shared `callAI()`, mirrors Optimizer pattern |
| Context Bank workspace | ✅ Live | Reworked 2026-11-13: launcher card, Context button in New prompt, pills from data, wrap styles, saved copy in settings table |
| Template Gallery workspace | 🔲 Planned | Not in static/ files — described in prior sessions only |
| Snippets workspace | ✅ Live | Built 2026-06-22. localStorage-backed, mirrors Context Bank pattern + insert-at-cursor panel |
| Text Expansion workspace | 🔲 Planned | Fully unbuilt — no backend, no UI. Corrected 2026-06-22, prior `shortcuts.db` claim was false |
| Version history | ✅ Live | Per-prompt version log with restore |
| Analytics | ✅ Live | Usage stats, top prompts, tag clouds |
| Duplicate prompt | ✅ Live | One-click clone |
| Export — Markdown / CSV / Bulk | ✅ Live | Multiple export formats |
| Chat format tab | ✅ Live | Copy turns as Plain / ChatML / OpenAI JSON |
| Rating & notes | ✅ Live | Per-prompt star rating + private notes |
| Ctrl+T text case cycling | ✅ Live | Toggle case in prompt editor |
| Dark/light theme toggle | ✅ Live | User-switchable theme |
| In-app AI executor | ✅ Live | `callAI(systemPrompt, userMsg, maxTokens)` in app.js (~line 6997). Supports OpenAI, Anthropic, Gemini, OpenRouter. Corrected 2026-06-22 — was wrongly marked Planned |
| Version diff view | 🔲 Planned | Side-by-side diff between versions |

## Roadmap

### Pro — Planned
- **In-app AI executor (corrected 2026-06-22):** ✅ Already live, not planned. Shared `callAI()` helper in app.js, used by Prompt Optimizer, Metaprompting, Smart/AI tagging, Prompt Score, Roles AI persona generation. ⚠️ Key storage is plain `localStorage` (`pl_api_key_<provider>`), NOT DPAPI-encrypted as previously documented — this is a real gap if it matters for the security story, flagged but not yet fixed.
- **Version diff view:** Side-by-side diff between any two saved versions of a prompt. Complexity high — design TBD.
- **Text Expansion Layer 2 (system-wide):** Global keyboard hook via `pynput`/`keyboard`. Deferred — AV flag risk, requires explicit user opt-in. Do not build until Layer 1 is proven stable.

### Free — Planned
- **Bulk operations:** Checkbox-select multiple prompts → bulk tag, move, export, delete
- **Drag-and-drop folder assignment:** Drag prompt card onto folder in sidebar
- **Expanded keyboard shortcuts:** Additional shortcuts throughout app
- **Components panel drag-to-modal:** Drag blocks/frameworks from the modal side panel directly into the prompt textarea (approved 2026-06-02)
- **Interactive canvas (Components workspace):** Unlimited pan/zoom canvas, drag blocks to any position, moveable nodes, user-defined node connections (neural-link style). Approved direction 2026-06-02.

### Reference
- PRD exists covering full free/premium feature inventory, DB schema, API endpoints, licensing architecture, competitive positioning
---

## Current State (2026-10-06) — supersedes older state notes where they conflict

### Product architecture

Prompt Library Pro is currently a local-first Windows desktop prompt engineering application. The account-management experiment has been completely reverted. The product should again be treated as having no user accounts, no authentication, no account switching, no account memory, no password layer, and no account-specific licence state.

The SQLite database and Prompt Components graph core were deliberately preserved through the account-system reversion. Recent verification work focuses on database integrity and graph persistence rather than account functionality.

### Prompt Components canvas upgrade

The Prompt Components workspace has moved substantially beyond its earlier flat node editor baseline.

Current interaction work includes:

- Resizable component nodes, with stored resize state controlling rendered dimensions.
- Marquee selection and alignment controls.
- Improved selection and alignment feedback.
- Live edge previews while creating connections.
- Explicit connection endpoints.
- Endpoint reconnection.
- Connection inspector editing.
- Preservation of text-input focus while editing connection data.
- Continuous node dragging across canvas rerenders.
- Canvas navigation polish and restored node sizing.
- Improved graph prompt compilation for branches and convergence.

The strategic direction is a professional visual editor for prompt systems, with interaction depth approaching tools such as Figma, tldraw, or React Flow, while remaining purpose-built for prompt construction and graph compilation.

(Rule for this workspace is in CLAUDE.md, Prompt Components canvas.)

### Nearby share (v0.2 of the Android companion, 2026-10-06)

- `share_server.py` runs a second, tiny Flask app on fixed port **47800** (started in its own thread from `Main.py` after `init_db()`; failure there is logged and never stops the main app). It only serves `GET /share/hello`, `POST /share/offer`, `GET /share/offer/<id>`. Private network addresses only, 256KB body cap, offers expire after 180s, 10 offers a minute per IP, 20 pending max. It has no route to `/api` or the database.
- Accepting is local only: `GET /api/share/inbox`, `POST /api/share/inbox/<id>` (`{accept}`), `POST /api/share/settings` (`{receiving, name}`) in `app.py`, all refused unless the request is loopback. Accepted prompts go into a `Received` folder (created on first use) with notes "Received from <device>".
- Settings keys (existing `settings` table, no schema change): `device_id` (uuid hex, created on first boot), `device_name` (defaults to hostname), `share_receiving` ('1' default on).
- `app.py` now has `_insert_prompt(conn, data)`; `create_prompt` and the share accept route both use it.
- UI: incoming offers show as AirDrop style cards top right (`.nearby-stack` / `.nearby-card`, polled every 3s, code in the main IIFE). The receive switch and computer name live in the "Continue on phone" modal under NEARBY SHARE.
- Scope gotcha: `static/app.js` has four top level IIFEs (main ends near line 28322). Later IIFEs (onboarding, viewer, phone share) cannot see `toast`, `escapeHtml` or `loadAll`; the main IIFE exposes `window.PL_toast`. The phone share panel's "Link copied" toast was silently broken by this until now.
- `grep -c "<script" static/index.html` is **4**, not 3 (CLAUDE.md triage note is stale).
- Desktop icon changed 2026-10-06 to the teal hardcover book with a prompt label (same art as the Android app): `icon.ico`, `static/icon.ico`, `app-icon.png`, plus `<link rel="icon">` in index.html. Old icons backed up in `_rollbacks/` as `icon v1.ico` and `static-icon v1.ico`; the old `app-icon.png` is in git history only (`*.png` is gitignored). The in-app logos `static/logo-mark.png` (sidebar) and `static/logo.png` now use the same book, and `mac/app-icon.icns` (referenced by `mac/setup.py`, previously missing) is generated from it.
- Sending (v0.3): each prompt card has a paper plane button (`window.PL_sendNearby(id)`) that opens "Send to nearby". `GET /api/share/devices` scans this computer's /24 on port 47800 (64 threads, 0.8s timeout, about 4s, excludes its own device ID); `POST /api/share/send {ip, prompt_id}` offers the prompt; `GET /api/share/send/<ip>/<offerId>` reports pending, accepted, declined or expired. Sending uses `urllib` only and refuses non-private addresses. Works to phones (app open) and to other desktops (laptop to laptop).
- Discovery fix (2026-10-07, after a real test where the phone found the laptop but not the reverse): the desktop now scans every private IPv4 /24 it has (route guess plus `gethostbyname_ex`, link local skipped, max 4 networks, 96 threads), always probes peers that recently said hello or sent an offer (`_peers`, kept 24h; phones send `?from=&name=&type=` on hello), bypasses the Windows system proxy for local calls, and the Send modal has "Add by address" (`GET /api/share/devices?ip=`) plus the scanned networks in its empty state. Root causes covered: wrong adapter picked (WSL, Hyper-V, VPN), system proxy, phone app not on screen.
- Root cause of desktop not finding phones (2026-10-07, confirmed in the 0.7.0 APK bytecode): `MainActivity.handleShare` matched `/share/hello` exactly, so the desktop probe `/share/hello?from=&name=&type=` got a 404. `share_server.probe()` now retries the plain path on a 404, so already installed phone builds are found. The phone source now strips the query string; rebuild the APK to pick it up. Backup: `_rollbacks/share_server v-pre-hello-fix.py`.
- Phone side lives in `funben12/AI-App-Factory` `apps/app-003-prompt-library-mobile` (v0.3: sends and receives; it only receives while the app is on screen).

### Nearby share test harness (2026-10-13)

- `tests/nearby/` runs two real desktop instances (own `HOME`, share port bound to 127.0.0.2 and 127.0.0.3), a Python stub of the Android receiver (127.0.0.4) and the real phone `index.html` in headless Chromium. `test_desktop.py` passes 11 of 11: desktop to desktop and desktop to phone discovery, send, accept, decline, receive off, port isolation, rate limit all work. `test_phone.py` (9 tests) covers phone to desktop and phone to phone sender side and the Incoming sheet.
- Already in the code before this harness: phone to phone sending (the phone Send sheet lists any Prompt Library, phone or computer) and desktop to desktop sending. Neither had been run between two real devices.
- First run found three things, all fixed 2026-10-13 in AI-App-Factory `apps/app-003-prompt-library-mobile` (backups in its `_rollbacks/`, `*v-pre-parse-fix.js` and `index v-pre-nearby-copy.html`): `tools-board.js` had a misplaced `}` in a template string plus a stray duplicate `})();`, `tools-components.js` had a stray duplicate `})();`, so Prompt Board and Prompt Components never loaded; and the phone Send sheet empty state now says another phone or a computer. Harness now 11 of 11 desktop and 9 of 9 phone.
- Not covered by the harness: the Java receiver and real radios. Phone app folder `tests/README.md` items 14 to 21 still need two real devices.

### Nearby quick discovery and phone background receive (2026-11-11)

- Quick discovery: every Prompt Library answers a "who is here" question on **UDP 47800** (multicast group `224.0.0.168`, plus subnet and global broadcast). Question `{"app":"prompt-library","v":1,"kind":"query","deviceId"}`, answer `{"app","v","kind":"here","deviceId","name","type","receiving","port"}` sent back to the asker. The asker still says hello over HTTP to each answer, so the device list format is unchanged.
- Desktop: `share_server.start_discovery()` (started by `serve_forever`; failure is logged and never stops the app), `discover()`, `quick_scan()`. `GET /api/share/devices?quick=1` returns answering devices plus recent peers in about a second; the Send to nearby modal calls it first, then the full /24 scan, and merges. `SHARE_HOST` lets the test harness bind one loopback address per fake device. Stdlib only, no new dependency.
- Phone 0.9.0 (AI-App-Factory branch `claude/nearby-background`, built on the 0.8.0 branch): the receiver moved from `MainActivity` into `ShareHub.java`, shared by the screen and a new `ShareService` foreground service (`connectedDevice`). Manage, Nearby has "Receive with the app closed" (off by default). With it on, offers that arrive with the app closed become a notification; tapping opens the app on the Incoming sheet. Nothing is saved without Accept, same as before.
- Tests: `tests/nearby/test_desktop.py` 12 of 12 (new `test_01b_quick_discovery_both_ways`); phone stub answers discovery too. Not tested on real devices or Windows firewall (UDP 47800 may need the same private network allow as TCP 47800).

## Prompt Forge

The 2026-10-05 Prompt Forge workbench redesign and stylesheet cache refresh were reverted. The pre-redesign Prompt Forge layout is the current intended baseline. Do not reapply the reverted visual treatment unless explicitly requested.

### Prompt Forge frameworks and custom frameworks (2026-10-07)

- All framework definitions now live in `static/forge-frameworks.js` (`window.PL_FORGE_FRAMEWORKS`, 354 entries, each with `title` = the dropdown label). `app.js` builds `FORGE_FRAMEWORKS` from it (about 5,800 lines left app.js). The phone app ships a copy of the same file.
- Before this, 225 of the 354 dropdown options had no definition and silently did nothing. Every option now has fields; a Playwright check walks all 354 and confirms each renders and assembles.
- Loaded by its own `<script>` tag after components-data.js, so `grep -c "<script" static/index.html` is now 5. `mac/setup.py` lists the file.
- Custom frameworks: "+ New" beside the dropdown (or "+ New framework…" in it) opens an editor; typing an acronym makes one part per letter. Saved via `GET/POST /api/settings/forge-frameworks` into the settings key `forge_custom_frameworks` (JSON list, max 50, 12 parts each; no schema change). Shown first under "My frameworks" as keys `my_<id>`; Edit appears only for those. Same JSON shape as the phone's `forgeFrameworks`.
- Modal is built in JS, inserted before `#toastContainer`, z-index above the Forge workspace. `.btn` overrides `[hidden]`, so hidden buttons need an explicit `[hidden]{display:none}` rule.

### Workspace suite

A broader prompt engineering suite was added and wired into the existing launcher convention. Redundant evaluation/workflow workspaces were subsequently removed.

Current live specialised workspace IDs observed in static/index.html:

fill, audit, diff, cost, pulse, xray, splice, generate, example, adapter, simplify, tone, translate, gauntlet, batch.

Human-readable roles:

- Quick Fill
- Prompt Auditor
- Diff Lens
- Cost Lens
- Library Organizer
- Prompt X-Ray
- Prompt Splicer
- Prompt Generator
- Prompt from Example
- Model Adapter
- Prompt Simplifier
- Tone & Style Rewriter
- Prompt Translator
- Gauntlet Loop
- Batch Runner

The live files are authoritative. Older workspace descriptions in the historical changelog may describe experiments that were later removed.

### Recent stability and cleanup

October 5 work also included:

- app.py syntax repair after corruption around database initialisation.
- Removal of obsolete app - v1.py.
- Reversion of the account-management layer.
- Removal of account-lock styling and account-specific licence documentation.
- Database and graph smoke-test refocus.
- Fixes allowing remaining workspace dialogs to close.
- Workspace-suite refresh after workspace removal.
- Prompt Forge redesign and stylesheet cache refresh were reverted after review.
- Restoration of an existing premium licence key through the normal licence mechanism.

### Theme switch (2026-10-22)

- The sidebar footer dark mode control (`#themeToggleBtn`) is now a round illuminated push switch (`.theme-switch-btn`, `.rswitch`, `.rswitch-cap`, `.rswitch-mark`), modelled on the Evil Buttons RealisticSwitch props but built in vanilla HTML, CSS and JS. The shadcn/React component cannot be installed here: no React, no npm, no build step.
- Off is light mode, red `#ff0000` with a white sun. On is dark mode, blue `#2a4dff` (lighter than the original `#0000ff` so it reads on the dark sidebar), pressed in, with a white moon. Colour comes from `--rswitch-color` keyed on `[data-theme]`.
- `role="switch"` with `aria-checked` set in `applyTheme()`. The label stays "Dark mode" and the switch shows the state.
- `playSwitchClick()` makes a short click with Web Audio on user toggles only, not on load. No audio file.
- Backups: `_rollbacks/* v-pre-theme-switch.*`.

### Development direction

The current product priority is coherent prompt-engineering tooling rather than accumulating workspaces. New features should earn their place by providing a distinct job, should reuse existing launcher and workspace conventions, and should not create duplicate functionality.

Preserve the local-first architecture, SQLite data, graph persistence, existing licence system, and the established live-file workflow. Do not reintroduce the reverted account system unless explicitly requested.

### Gauntlet Loop prompt (2026-10-08)

The Gauntlet Loop workspace now generates the Gauntlet meta-prompt (goal, inspectable quality bar, Matt Shumer Claude of Duty style short agent prompt, builder and critic fan-out, blind A/B critique, live progress page, subagents and ultracode). Inputs are two textareas: Goal (required, `#gauntBuiltInput`) and References (optional, `#gauntRefsInput`). The old three-input AAA template and the language field were removed. Still client-side string templating, no AI call, no schema change. Backups: `_rollbacks/app v-pre-gauntlet-meta.js`, `_rollbacks/index v-pre-gauntlet-meta.html`.

### Variable types expansion (2026-10-08)

- Desktop fill sheet gained 8 types: Segmented, Stepper, Percentage, Date Range, Today, Title Case, Hashtags, List. Total is now 44. No schema change, `variable_meta` stays freeform JSON.
- Output formatting per type happens in `_readVarControlValue` via `_PL_formatVar` (title case, `#` hashtags, `- ` bullets, `%`, `a to b` dates). The input keeps the raw value, the preview and copy use the formatted one.
- Mobile companion (AI-App-Factory `apps/app-003-prompt-library-mobile`) now keeps `variable_meta` on import as `varMeta` and renders the right control per type through a new `vartypes.js`, with the same 8 new types. Types are set on desktop only, nearby share does not carry them yet (needs `MainActivity.java` offer JSON and `share_server.py` changes).
- Backups: `_rollbacks/app v-pre-var-types-2.js` and `.css`. Cache hashes refreshed with `update_hash.py`.
- Stage 2 (2026-10-08): per-variable `wrap` key in `variable_meta` (quotes, codefence, xml tag named after the variable), set in the variable editor row, applied in `_readVarControlValue`. New types Clipboard (paste button) and Library Prompt (inserts another prompt's content), 46 types total. `replaceVariables` is now single pass so inserted text is never re-expanded and `$` in values is safe. Backups: `_rollbacks/app v-pre-var-types-3.js` and `.css`.
- Mobile stage 2: editor has a Variable types section (type picker, options, wrap), plus Clipboard and Library prompt types. Phone saves `varMeta` with `wrap`.
- Nearby share now carries `variable_meta` both ways (2026-10-08). Desktop: `share_server._meta()` cleans incoming settings (50 vars, size caps, known keys only), `app.py` `/api/share/send` includes it, accept saves it through the normal prompt insert. Phone: `MainActivity.cleanVarMeta` on receive, `varMeta` sent as `variable_meta`. Backups: `_rollbacks/share_server v-pre-nearby-types.py`, `_rollbacks/app v-pre-nearby-types.py`. Phone Java change needs the APK rebuilt and reinstalled to take effect.
- Mobile parity (2026-10-08): the phone now renders every desktop variable type (added Range, Range Slider, Ranked List, Matrix, Emoji, Icon names, Duration, Timezone, Language) and its editor sets type, options, default, wrap, Show when filling and multi. Prompts can be written, typed and filled entirely on the phone. Icon Picker on the phone shows icon names as chips (no Material Symbols font on the phone). Paragraph `size` is not carried to the phone.
- Open: desktop live preview chains sequential replaces, copy output is correct.
- Phone companion state (2026-10-09, v0.7.1 in AI-App-Factory): Quick Fill redesigned (guided, all variable types), Prompt Components (stacked block builder, no AI key), Prompt Board, Gauntlet Loop on the desktop meta prompt, Library Organizer, Prompt Splicer (by part), Backup and restore with safety copy, Forge templates and tone. Boards travel in phone backups. Committed APK here is stale, use the AI-App-Factory workflow build. CLAUDE.md has a new Android companion section.
### BASELINE: the version to clean up from (2026-10-09)

Eugene chose the current main of both repos as the version to clean up from, after the variable type work below merges. Any clean up, trim or refactor starts from here. Do not clean up from older commits or older APKs.

- Desktop: `funben12/Prompt-Library-Update` main. Phone: `funben12/AI-App-Factory` main, app-003 Prompt Library Mobile `versionName 0.7.1` (`versionCode 10`). Read the merge commit of the PR that carries this section for the exact SHAs.
- Do not use the APK Eugene sent on 2026-10-09 (sha256 `4390e8e8...fa0d`, 894,623 bytes) as the reference. It is an older pre-cleanup build: it still has XY Pad, Color, Icon Picker, Persona Text, Clipboard and Library Prompt and lacks Dice Roll, Weighted Mix and every new type. The committed `PromptLibrary-Mobile-debug.apk` (sha256 `4efa097c...3335e`) is older still. The reference phone build is the latest "Build Prompt Library Mobile APK" release from AI-App-Factory main. Ask Eugene for a fresh APK from that release if a byte comparison is needed.
- Removed for good on both apps: XY Pad, Color, Icon Picker, Persona Text, Clipboard, Library Prompt, JSON. Old saved variables of those types open as a plain text field.
- Kept: Dice Roll, Weighted Mix. Do not remove them.
- The desktop and phone type lists must stay identical. (The rule to list and ask before cleaning is in CLAUDE.md, Working with Eugene.)

### Variable types cleanup and presets (2026-10-09)

This supersedes the 2026-10-08 notes above wherever they conflict.

- Removed for good from desktop and phone: XY Pad, Color, Icon Picker, Persona Text, Clipboard, Library Prompt. Dice Roll and Weighted Mix are KEPT (Eugene confirmed, do not remove them). Dead code removed too (`_PL_rollChoice`, `_PL_pasteClip`, `_PL_pickLibPrompt`, `_PL_selectIcon`, the `.var-icon-*`, `.var-clip`, `.var-lib-select` CSS). The phone's "paste a template" button in Quick Fill is a separate feature and stays.
- Random group (same on both apps): Dice Roll, Weighted Mix, plus new Coin Flip, Random Pick (uniform from options) and Random Number (options box takes `min, max`, whole numbers). One picker, `_PL_randomValue` (app.js) and `randomValue` (phone `vartypes.js`), defaults in `_PL_RANDOM_DEFAULTS` / `RANDOM`. Keep the two in step.
- New types, same on both apps: Combo Box (pick or type, options become suggestions), Number Scale (1 to 10 buttons), and six presets with built-in options that the user can override in the options box: Tone, Output Format (`outputformat`), Length, Audience, Priority, Sentiment. Presets render as single-select chips through the existing `var-toggle-group` path on desktop and `chips()` on the phone. Desktop editor has a new Presets group, Combo Box and Number Scale sit in Choice.
- Option sets live in `_PL_VAR_PRESETS` (app.js) and `PRESETS` (phone `vartypes.js`). Keep the two lists identical.
- Cards and controls (2026-10-09, same on both apps): Card Deck (`carddeck`, shuffle animation, draws without repeats until the deck is empty then reshuffles, cards come from the options box, five sample cards when blank), Card Carousel (`cardcarousel`, scroll snap row, prev and next arrows, tap to pick), Step Slider (`stepslider`, options are the steps in order, labels are tappable), and presets Agreement, Frequency, Importance, Difficulty. Card Deck sits in the Random group, Card Carousel and Step Slider in Choice, the new presets in Presets. Code: `_PL_drawCard`, `_PL_carouselNav`, `_PL_stepSlide` here, `data-vdraw`, `data-vccard`, `data-vss` handlers in the phone's `vartypes.js`.
- Verified headless: desktop detail panel renders all new types and the random buttons write into the live preview, phone `vartypes.js` renders and emits values at 390 px.


### Variable types trim and motion (2026-10-09, later)

This supersedes every earlier variable type note above wherever they conflict, including the "Kept" and presets notes.

- Eugene approved a cut to 22 types, identical on desktop and phone: Text (text, paragraph, code, list, language), Choice (dropdown, choicechips, choicecards, checkbox, combobox, stepslider), Number (number, percentage, slider, rangeslider), Date (date, daterange), Random (diceroll, weightedmix, carddeck, randompick, randomnumber). Everything else is removed: the 10 presets, matrix, ranked list, star rating, radio, segmented, yes/no/maybe, multiselect, togglegroup, yes/no toggle (boolean), card carousel, tags, number scale, currency, range pair, stepper, coin flip, title case, hashtags, password, email, url, phone, duration, timezone, today, datetime, month, week, emoji. Decided by two read-only audit agents plus Eugene. Eugene also confirmed the Yes / No toggle (`boolean`) goes. Old saved ones open as choice chips Yes and No (default true or yes becomes Yes).
- Old saved variables never break: `_PL_normMeta` (desktop) and `norm` (phone) map radio, segmented, yesno and boolean to choicechips (yesno with no options gets Yes, No, Maybe), multiselect and togglegroup to checkbox, anything else to text. No schema change, `variable_meta` stays freeform JSON.
- Dice Roll: a real CSS 3D die that tumbles and lands. Numeric d6 shows pips. Custom words or numbers in the options box show on the faces. New per-variable key `faces` (2 to 100, default 6) sets sides when options are blank. Code: `_PL_rollDice`, `_PL_dieHTML` (desktop), `rollDice`, `dieHtml` (phone).
- Weighted Mix: one slider per option, percentages always total 100 (moving one rescales the others), output is `Name 50%, Name 30%`. Options use `Name:weight`, rescaled to percentages. It no longer picks randomly. Code: `_PL_mixSlide`, `_PL_mixParse`.
- Card Deck: visible stacked pile that riffles, then the drawn card slides out and flips. No repeats until empty, then reshuffles. Code: `_PL_drawCard` / `drawCard`.
- Choice Chips vs Choice Cards: chips are compact label pills. Cards are real cards (title, optional description, tick mark), one option per line as `Title | description`, large grid. Both honour `multi`. Options box splits on newlines when present (or when a cards line has `|`), else commas.
- Settings: type, options, default, visible, wrap, size (paragraph), multi (chips and cards), faces (dice). Random types hide default and wrap in the editor. The editor shows settings per type through `_PL_applyVarTypeUI`, one shared `_PL_OPTION_TYPES` list replaces the two duplicated copies.
- Nearby share: `share_server._meta` now passes `faces` and allows option lines up to 160 chars. Phone `MainActivity.cleanVarMeta` does the same, so the phone APK must be rebuilt and reinstalled for faces and long card lines to survive a nearby share.
- Respects `prefers-reduced-motion`: animations skip and the value lands straight away.
- Verified headless (Chromium, disposable app copy): desktop fill panel and phone `vartypes.js` at 390 px, dice, mix, deck, cards, chips multi, legacy fallbacks, no console errors. Not run on a physical phone or in the PyWebView window.
- Backups: `_rollbacks/app v-pre-var-trim.js`, `.css`, `index v-pre-var-trim.html`, `share_server v-pre-var-trim.py`. Phone: `_rollbacks/vartypes v-pre-var-trim.js` in the app-003 folder.

- **Icon, favicon and logo swap (2026-10-11):** all three now use the cream squircle with the teal hardcover book (supplied art, dark background removed, transparent PNG). Regenerated: `icon.ico` and `static/icon.ico` (16 to 256), `app-icon.png` (512), `static/logo.png` (256), `static/logo-mark.png` (128, sidebar), `mac/app-icon.icns`. New: `static/favicon-32.png`, `static/apple-touch-icon.png`, with matching `<link>` tags in index.html. `.brand-mark` CSS no longer crops or borders the logo, since the squircle carries its own shape. Old files backed up in `_rollbacks/` (`icon v2.ico`, `static-icon v2.ico`, `app-icon v1.png`, `static-logo v1.png`, `static-logo-mark v1.png`, `mac-app-icon v1.icns`, `index v-pre-icon-swap.html`, `app v-pre-icon-swap.css`). Not verified in a browser or installer build. The Android app in AI-App-Factory still uses the previous book art.

### Variable types shared data and phone motion (2026-10-13)

- `static/variable-types-data.js` is the source of truth for every variable type (label, group, icon, option mode, hint, defaults, motion style, speed, intensity). The phone gets a byte identical copy through `scripts/sync-vartypes-data.js` in AI-App-Factory `apps/app-003-prompt-library-mobile`. Rerun the sync after any edit. The desktop does not read it yet (Phase 2).
- Phone: new `vartypes-motion.js` owns SVG dice (shape follows the sides: 4, 6, 8, 10, 12, 20, token for anything else, 1 to 6 dice, total when several numeric dice) and motion presets for chips, cards, checkbox list, sliders, step slider, weighted mix, number, percentage, random and deck. `vartypes.js` reads the data file and calls two hooks, with the old lists as fallback. Saved value formats are unchanged, except multi dice save `3, 5, 2 (total 10)`.
- Harness: `apps/app-003-prompt-library-mobile/tests/vartypes/` (regression against a golden snapshot, dice, motion). Not run on a physical phone. Backups in the app's `_rollbacks/` (`*v-pre-motion*`).
- Per variable motion overrides need a new `variable_meta` key, which the phone's Java `cleanVarMeta` and `share_server._meta` would drop until both are updated and the APK rebuilt. Parked.

### Backend bug fixes in app.py (2026-11-11)

- Saving a prompt (`PUT /api/prompts/<id>`) now merges: fields the caller leaves out keep their stored values. Before, the main editor, notes and rating panel, Prompt IDE and others blanked status, parent link, taxonomy, role or folder on every save.
- A version is saved only when title, content or description changes. Pruning (`_prune_prompt_versions`, also used by version restore) keeps the newest 20 ordinary versions and never deletes the baseline or a labelled version.
- Bulk delete now writes `fork_snapshot` into forks like single delete does (`_snapshot_parent_into_forks`).
- Restoring a backup runs `init_db()` afterwards, so an older backup gets the current columns straight away.
- Editing a local library (vault) prompt keeps every other front matter line (description, version and so on) and only renames the file when the title changes. Hand-written `[[Title]]` files keep their format (`_rewrite_vault_markdown`).
- Verified against a disposable copy over HTTP (scratch database and vault). Not clicked through in the PyWebView window. Backup: `_rollbacks/app v-pre-bugfix-five.py`.

### AI engine, Prompt Board rework and showcase folder (2026-11-11)

- One AI caller. `callAI(systemPrompt, userMsg, maxTokens, { json })` now serves the Agents role generator too (`PL_generateRoleWithAI` lost its own copy of the provider calls). `{ json: true }` asks OpenAI and Gemini for JSON and throws when the reply is cut off.
- Model per provider. `_aiDefaultModel(provider)` holds the defaults (same models as before), `_aiModel(provider)` returns the saved choice or the default. API settings shows a Model field for every provider. Choices live in localStorage (`pl_model_<provider>`, Open Router keeps `pl_openrouter_model`) and in the settings table through the new `/api/settings/ai-models` routes (keys `ai_model_<slug>`, no schema change). The same store keeps `second_opinion` and `active_provider`, restored at start because WebView storage can reset.
- Second opinion (Anthropic only, off by default, marked Beta). When on, calls of 1500 tokens or more go through `_aiAnthropicAdvised`: Anthropic advisor tool (`advisor_20260301`, beta header `advisor-tool-2026-03-01`, advisor `claude-opus-4-8`, one use, 2048 token cap), with `pause_turn` resume. Any error falls back to the normal call. Tested only against mocked replies, never against a live key.
- Prompt Board now follows Pinterest patterns in the app's own tokens: icon rail (Home, Boards, Favourites, Tags, New board), centred search pill, tag chips with the sort chip on the right, 236 px masonry pins (colour tile with the prompt text, title below), hover shows the last used board, Save, favourite and copy. Save goes straight to the last used board (`pl_pmb_last_board`), the chip opens the board picker. Pin close up is two columns with More like this below. Board covers are a collage of the first three pins. `_pmbState.pinMap` (board id to prompt ids) is loaded with one pins call per board.
- Pin from anywhere: `window.PL_pinToBoard(promptId, anchor)` opens the `.pin-pop` popover from library cards and `#panelPinBtn` in the detail panel. Pro only.
- Padlocks on Analytics, Prompt Board and the detail tabs no longer show for Pro users (`body.is-premium .nav-lock, .lock`, needs `!important` because the icon font sets display outside the layers).
- `showcase/`: 50 screens in `light/` and `dark/` plus `index.html` gallery, captured in headless Chromium against a disposable database. Eugene asked for Context Bank to be included and for Taxonomy and Version history to be left out.
- Hidden attribute fix (global): `app.css` ends with `[hidden] { display: none !important; }`. Before it, any rule that set `display` kept hidden elements on screen. Cleared in one go: the editor panels under the Prompt Forking picker, a stray "0" badge and empty filter pill in the Library header, the empty state and output section showing together in Prompt Chain, and the Stop button showing while Batch Runner was idle. Do not add per element `[hidden]` rules any more.
- Old Fork Workstation (`#forkWorkstation`, the earlier version of Prompt Forking) had no container styling, so it sat as a loose block at the bottom of the page. It now shares the standard hidden overlay rule. Nothing outside its own code opens it. Removing it for good needs Eugene's go ahead.
- Known bug, not fixed: the full screen prompt viewer never opens. Its IIFE reads `window.state.prompts`, which is never set.
- Stray files seen in `static/`, not touched: `accounts.js` (17 KB, account layer was removed) and `app` (1.1 MB, no extension). Neither is loaded by `index.html`.
- Verified in headless Chromium only, not in the PyWebView window. Backups: `_rollbacks/* v-pre-desktop-upgrade.*`.

### Prompt Builder Pro workspace and launcher lists (2026-11-13)

- New Pro workspace `#builderProWorkspace`, a native port of the standalone Prompt Builder Pro file (node canvas, 112 blocks, 13 templates, agent teams, Markdown import, trace). Source file and the Cowork handover are kept in `docs/prompt-builder-pro/`. All five phases of the handover are done (see the two later sections for phases 4 and 5).
- It lives in its own files, not in `app.js`: `static/builder-pro-engine.js` (compile engine and templates, lifted unchanged, no DOM, exposes `window.PLBuilder = { engine, templates }`), `static/builder-pro.js` (interface, exposes `window.openBuilderProWorkspace`, `window.PL_closeBuilderPro`, `window.__pb` for tests) and `static/builder-pro.css`.
- `index.html` holds one empty root div, one stylesheet link after `app.css`, and one line in the inline script that loads the two scripts at boot in order (`s.async = false`). All three carry a hand-set `?v=` value (currently `20261113c`). `update_hash.py` does not touch that value, so change it by hand whenever one of the three files changes.
- The markup is built once, while the page is idle after boot. The canvas measures the DOM, so the first paint happens on first open (`api.show()`). Measured open time from the launcher card: about 30 ms, no network request.
- Scoping rules to keep: every id and class is prefixed `pbp-`, every CSS rule sits under `#builderProWorkspace`, colours come from `app.css` tokens only (no hex, no blur), icons are Material Symbols (`ICONS` map in `builder-pro.js`, one name per block type). Shared pieces come from the app: `ws-header`, `btn`, `icon-btn`, `form-input`, `form-textarea`, `window.PL_toast`.
- Listeners sit on the workspace root. The one `document` keydown listener returns at once unless the workspace is open. Escape closes a dialog first, then deselects a block, then closes the workspace. Routine canvas actions (add, connect, remove) no longer raise a toast because the app toast is larger than the builder's old one.
- The saved canvas stays in localStorage under `prompt-builder-pro.v5`. No database or schema change.
- Pro gate: the launcher card has `data-premium="true"`. `showPremiumModal` and `state` are private to the `app.js` IIFE, so `openBuilderProWorkspace` checks `body.is-premium` and refuses with a toast when called directly by a free user.
- Deliberately not done: no nav route and no command palette entry (there is no `data-view` button, and `app.js` growth was kept to the `_escapeToLibrary` entry plus the launcher collapse). The phone layout from the standalone file (bottom tab bar under 960 px) was dropped because the desktop app does not run that narrow. `mac/setup.py` was not updated (its file list was already missing fonts and `gauntlet-suite.js`).
- Launcher: new first list `data-group="favorites"`, label "My Favorites", icon `bookmark_heart`, pink icons, holding the Prompt Builder Pro card. Eugene will name more cards later. The left nav Favorites view for starred prompts is a separate thing.
- Launcher: every list header is now a `button.launcher-group-label.launcher-group-toggle` with `aria-expanded` and a chevron. Collapsed lists get `.is-collapsed`, saved per list in localStorage `pl_ws_collapsed` (a map of group name to 1, default all open). While a search is typed, `#launcherGrid.is-searching` shows matches inside collapsed lists, and the collapsed state returns when the search is cleared. Code: `_launcherCollapsed`, `_applyLauncherCollapse` beside the launcher code in `app.js`.
- Found while checking the handover: `Prompt Library Interface Files/` does not exist in this repo although `CLAUDE.md` describes it, the Protect list has no icon colour rule (the CSS still names an old `organize` group), and `grep -c "<script" static/index.html` is 5.
- Verified in headless Chromium against a disposable database (scripted Playwright): launcher collapse by mouse and keyboard, persistence across reload, search with every list collapsed, all 36 launcher cards open, all 13 templates show "Ready to copy", wire drag, block drag, inspector focus, copy, import, trace, close, free user gate, light and dark at 1280, 1600 and 1920. Not run in the PyWebView window.
- Backups: `_rollbacks/* v-pre-builder-pro.*`.

### Prompt Builder Pro: Component Library connection and Workshop (2026-11-13)

This is handover phase 4, done.

- Prompt Builder Pro uses the existing Component Library. There is no second dataset and `static/components-data.js` was not touched. Its sidebar has a Workshop section above the Block library with an "Open library" button.
- Gallery switch, the only change to existing gallery code (`app.js`, 24 lines): `window.PL_galleryBorrow(host)` with `host = { label, onCheckout }`. Borrowing swaps `_galCart` with a spare kit (`_galSpareKit`), so the Prompt Components kit and the Workshop kit never mix, and sets the bar button to "Add all to <label>". `_galCheckout` hands the kit to `host.onCheckout` and returns before touching the Components canvas. The kit view button uses the same label. `PL_galleryBorrow(null)` swaps the kits back and restores "Add all to canvas".
- `builder-pro.js` moves the `#pcwGallery` element into `#builderProWorkspace` while it is borrowed and puts it back in its original slot when it closes. A MutationObserver on the gallery's `hidden` attribute and on the workspace's `class` does the hand-back, so it also happens when `_escapeToLibrary()` closes the workspace.
- Gallery handlers are only wired the first time `openComponentsWorkspace()` runs. If Components has never been opened, the builder calls it once and removes its `open` class in the same tick (nothing is painted). Do not "tidy" this away without moving the wiring out of `openComponentsWorkspace` first.
- The gallery inherits font size and line height, so `builder-pro.css` resets them on `#builderProWorkspace > .pcw-gallery` (`1rem`, `1.55`, the body values). A scripted check confirms the gallery renders identically in both workspaces and both themes.
- Workshop: list of `{ label, text, cat, icon, badge }` in localStorage `prompt-builder-pro.workshop.v1`. Items stay after use (Eugene's choice), exact duplicates are skipped and the toast says how many. Each item drags onto the canvas and has "Add to canvas" and remove buttons.
- Compatibility layer: one generic block type per prompt section, `component_<section>` for 14 sections, registered on the engine's `BLOCKS` when `builder-pro.js` loads. The engine file is unchanged. They are not in `LIBRARY`, so they do not show in the Block library. Node config is `{ title, content, original, source: { label, cat, icon, badge } }`.
- Section choice: `guessSection` matches the label first (`SECTION_BY_LABEL`), then the category (`SECTION_BY_CAT`), otherwise Task. The block settings have a "Prompt section" dropdown. Changing it changes the node's type and keeps its wires, because every component type has the same ports.
- Label strip: `stripOwnLabel` runs on a copy of the nodes inside `compile()` and the JSON download. It removes a leading label only when it matches the record's own label, the block name or the section heading. Stored text is never changed. Only about 19 dataset blocks start with their own label. Around 2,700 start with a different label (for example "Organization:"), which is content and is kept.
- `compile()` also removes role, task or output from the engine's "missing" list when a wired component sits in that section, because the engine checks by block type.
- Facts found: the `window._pcw*` globals are not the raw file. `app.js` merges the file with its inline blocks, removes duplicates and adds a colour per category, then reassigns them. The file has 3,784 blocks, 24 categories and 641 frameworks. Frameworks have no category or icon.
- Verified in headless Chromium (scripted Playwright, disposable database): the seven tests in the brief, kit separation both ways, clean hand-back, section change, label strip, wiring into and out of an agent block, Escape closing the library only, and the earlier launcher and workspace suites for regressions. Not run in the PyWebView window.
- Backups: `_rollbacks/* v-pre-workshop.*`.

### Prompt Builder Pro: sidebars, export formats, quick tour (2026-11-13)

Handover phase 5, done. All five phases of the Prompt Builder Pro handover are now complete. Eugene reviewed phases 1 to 4 and approved the look ("absolutely gorgeous"), so treat the current visual treatment as the baseline.

- Sidebars collapse on their own. A 14 px strip (`.pbp-rail`, a real button with `aria-expanded`) sits between each sidebar and the canvas. State lives on the root as `data-pbp-left-closed` and `data-pbp-right-closed`, widths come from `--pbp-left` and `--pbp-right` on `.pbp-body`, and every grid child has an explicit `grid-column` so a hidden sidebar cannot shift the others. Saved in localStorage `prompt-builder-pro.panes.v1`.
- Export: one Export menu in the prompt panel footer (`#pbp-export-menu`, opens upwards) with Text, Markdown, JSON and XML. `buildExport(kind)` builds each from the compiled prompt. JSON is the engine's Messages format and is run through `JSON.parse` before saving. XML is built in `builder-pro.js`, not by the engine: one `<prompt title="">` root, one child per section using the engine's section tags, text escaped, then parsed with `DOMParser`. A failed check saves nothing and says so. The old `.txt` and `.json` footer buttons are gone. "Export prompt (Markdown)" in the Workflow menu uses the same code.
- The XML tab in the live preview still shows the engine's XML (several top level tags, not escaped). That is for pasting into a chat, the XML export is the valid file. Do not confuse the two.
- Quick tour: five steps (`TOUR_STEPS`) with a ring around the target and a card beside it. It starts by itself the first time the workspace is opened, and the flag button in the header (`data-act="startTour"`) replays it. Seen flag in localStorage `prompt-builder-pro.tour.v1`. It opens collapsed sidebars while it runs and puts them back afterwards without saving that. Escape skips, the arrow keys step.
- Any `.pbp-menu` closes on an outside click or Escape (was only the Workflow menu).
- The three builder files now carry `?v=20261113c`.
- Verified in headless Chromium: all four sidebar combinations with wires still on their ports, keyboard toggles, state across a restart, the four exports including text with `&`, `<`, quotes, `]]>` and emoji, the tour by button and keys in light and dark and at 1280 wide, plus every earlier suite. Not run in the PyWebView window. File download from inside PyWebView is the part most worth checking by hand.
- Backups: `_rollbacks/* v-pre-phase5.*`.

### Dice cleanup: calmer cube (2026-11-15, branch desktop-combine-verify)

Only `static/vartypes-3d.js` dice section changed (card deck, drums, roll logic untouched). Dice stay a six faced cube. Changes: face shading lowered (max opacity 0.14, was 0.2), face stroke 1.5 with `paint-order:stroke` for even edges, pip radius 0.125 R on the same 3 by 3 grid, face text box 1.5 x inner radius with max size 22 (was 1.8 and 24) so words have padding, ground shadow softened with a small box-shadow spread at opacity 0.4. Backups: `_rollbacks/15-11-2026-vartypes-3d-pre-cleancube.js`, `-randomiser-motion-pre-cleancube.js`, `15-11-2026-MEMORY-pre-cleancube.md`. `static/vartypes-3d.js` now differs further from the phone's `assets/vartypes-3d.js`: copy it there too. Rolled result checked against the landed face (15 rolls, plain, 3 and 20 option lists). `tests/randomiser` passes.

### Library scope bar: favourites and folders above the list (2026-11-15)

- Eugene found the Library one long list. Favourites sat inside the Filters popover and the sidebar Folders section starts collapsed and sits under the licence panel, so folders were easy to miss.
- New row of chips above the list (`#libraryScopeBar`, `renderScopeBar()` in app.js, `.scope-*` rules in app.css): All, Favourites, then every folder A to Z with its count. A chip calls `PL_setView`, so it is the same view as the sidebar (title, breadcrumb, New in folder, Rename, Delete folder). Empty folders show faded. One line that scrolls sideways (mouse wheel works), the active chip scrolls into view. Hidden in local library (vault) mode and outside the Library views.
- `renderScopeBar()` runs from `updateCounts()` and `renderFolders()`, so stars, moves and new folders refresh it.
- `#contentHeader` got `min-width: 0` so a wide row can never push the page wider than the window.
- Known, not fixed: below about 500 px wide the library cards squash to a narrow column (card actions take the width). Same before this change.
- Verified in headless Chromium against a disposable database (160 prompts, 9 folders, 14 favourites) at 1366 and 390 px wide. Not checked in the PyWebView window. Backups: `_rollbacks/* v-pre-scope-bar.*`.
- JSON exports (`/api/export` and the JSON inside `/api/export/bulk`) now carry `folder` (the folder's name, empty when none) beside `folder_id`, so the phone app can show folders. Markdown exports unchanged, because the desktop Markdown importer would read a Folder line as prompt text. Backup: `_rollbacks/app v-pre-export-folder.py`.

### Combine two prompts instead of deleting a duplicate (2026-11-15)

- New `static/combine-prompts.js` and `static/combine-prompts.css` (own files, so app.js grows by one bridge object and two lines). Side by side view of two prompts: pick A, B or both per field (title, prompt, description, tags, categories, folder, favourite, notes) or edit the combined value. Fields that match are folded into one line. Variables follow the combined prompt text; when both prompts set up the same variable differently, a per variable A or B toggle picks the settings.
- Entry points: `#bulkCombineBtn` in the bulk toolbar (shows only with exactly 2 selected), `#panelCombineBtn` in the detail panel (opens a picker sorted by similarity, same Jaccard scorer as Library Organizer), and `window.PL_openCombine(idA, idB)` for other workspaces. Fires `pl:prompts-combined` on window after a combine or undo.
- `window.PL_libraryBridge` (end of the main IIFE) exposes api, toast, loadPrompts, loadFilterOptions, openDetail, closeDetailPanel, bulkDeselectAll, getState, getBulkSelection for files outside app.js.
- Backend: `POST /api/prompts/combine` inserts the combined prompt and removes both originals in one transaction (nothing is removed if the save fails). Carries over board pins, taxonomy use cases, related links and composition links, adds up use counts, keeps the latest last used, highest rating. Forks of a removed original get the usual parent snapshot. Locked prompts are refused (423). `POST /api/prompts/combine/undo` puts the originals back with their own ids, versions, usage log, pins and links, and removes the combined prompt. Undo snapshots live in memory (last 20), so undo ends when the app restarts. Undo returns 409 if the combined prompt was edited since, unless `force`.
- No schema change, no new dependency. Test: `python tests/combine/test_combine.py` (throwaway database).
- Library Organizer's duplicate card still offers only "Keep this, delete other"; the swipe organizer work is adding a Combine button that calls `PL_openCombine`.
- Verified in headless Chromium against a throwaway database only, not in the PyWebView window. Backups: `_rollbacks/* v-pre-combine.*`.

### Library organiser swipe deck (2026-11-15)

- Every pile in the Library organiser except Duplicates is now a swipe deck: one prompt card at a time. Right or the right arrow keeps, left or the left arrow archives, Delete or Backspace marks for deletion, Z undoes. Buttons do the same.
- Engine is `static/swipe-deck.js` (`window.PL_SwipeDeck.create(host, options)`), lazy loaded by `_pulseLoadDeck`, so `index.html` has no new script tag. The phone app carries a byte identical copy in its assets folder. Change both or neither. Motion uses the Web Animations API, so a reduced motion CSS rule cannot freeze it. Under reduced motion the timings shrink to 0.7.
- Archive is the category `Archive` (no schema change). Archived prompts drop out of the organiser piles. The main list still shows them: hiding them there is a follow up.
- Delete never removes straight away. Marked prompts sit in `_pulsePendingDel` until "Delete N now" or closing the organiser, and both ask first. Cancelling keeps them.
- New pile "Every prompt" lists everything not yet kept, oldest edit first. Kept ids live in localStorage `pl.organiserKept`, cleared by Start over.
- Duplicate pairs keep their side by side review. They get a Combine button only when `window.PL_openCombine` exists (combine flow, PR 67), and the organiser rescans on the `pl:prompts-combined` event.
- Touch bug fixed in the engine: on touch screens the browser holds the finger on the inner element, so a bubbled `lostpointercapture` cancelled every drag. The handler now only reacts when the event target is the card itself.
- Tested in headless Chromium on a scratch database at 1280 and 390 wide, 26 checks. Not tested in the PyWebView window or on Eugene's real database. Backups: `_rollbacks/* v-pre-swipe-deck.*`.

### Prompt Board masonry reads left to right (2026-11-15)
- `.pmb-masonry` feeds (Home, single board, More like this) are now laid out by `_pmbMasonry` in app.js: each pin goes into the shortest column, so the sort order runs along the top row like Pinterest. Before this, CSS `columns` filled each column top to bottom, so the newest pins stacked down the left column.
- Column width and gap still come from app.css (`columns: 236px`, 160px under 900px, 200px for More like this). The JS reads them with getComputedStyle and builds `.pmb-masonry-col` flex columns; a ResizeObserver relays when the column count or width changes. The CSS columns stay as the fallback if JS layout never runs.
- Backups: `_rollbacks/app v-pre-board-masonry.js`, `.css`.

### Prompt X-Ray views from Prompt Forge (2026-11-15)

- X-Ray has a View dropdown under the prompt box: Classic (the old six parts, unchanged), My frameworks, Popular (18 picks) and all 353 Prompt Forge layouts. Changing the view rebuilds the cards straight away; the choice is kept in localStorage `pl_xray_view`.
- Splitting for Forge views lives in `static/xray-views.js` (`window.PL_XRAY_VIEWS`), shared byte for byte with the phone app. It reads headings first (a `## Situation` section lands in Situation), otherwise scores each sentence: the classic part it looks like, matched to the Forge part whose name points at that classic part, plus words shared with the part's name and hint. Anything with no match goes to Unclassified. Offline, keyword scored, no AI.
- Copy and Save use the chosen view's part names as headings. Prompt Splicer still uses the classic six parts (`XRAY_PARTS`), untouched.
- Verified in headless Chromium against a disposable database (18 checks), not in the PyWebView window. Backups: `_rollbacks/* v-pre-xray-views.*`.

### Branch combine (2026-11-15)

- This branch is origin/main (Prompt Builder Pro, launcher My Favorites) plus 8 merged feature branches: library-scope-bar (favourites and folder chips), combine-duplicates, organiser-swipe-deck, pinterest-board, context-bank-own-categories, xray-forge-views, nearby-background, randomiser-motion.
- Conflicts were only `?v=` cache-bust lines and MEMORY.md; hashes regenerated with update_hash.py. `grep -c "<script" static/index.html` is now 5+ on main by design (the old "3" check is stale).
- Verified in headless Chromium: page loads, no console errors, libraryScopeBar and openBuilderProWorkspace present, new scripts served. Not yet clicked through each feature, not run in PyWebView.
- NOT merged, decisions needed: ccr-a045f841-s45c5q (Context Bank rework, direct clash with own-categories, needs hand merge); claude/sharp-ptolemy-1lwhno (removes variable types, overlaps randomiser-motion); feature/prompt-switchboard and three old variable-type branches (wizardly-ptolemy, variable-types-original, relaxed-gauss reldate) are unique but unmerged; Prompt Rush (sleepy-brown) is a separate game. Other branches were judged already in main or stale.
- Backups: `_rollbacks/*.15-11-2026-pre-combine`.


### Context Bank rework (2026-11-13)

- Ways in: launcher card in the Build group (`data-open="openContextBankWorkspace"`, Pro), `#ctxPanelToggleBtn` (Context) in the New prompt window, command palette, tour step. Before this the command palette was the only way in.
- Layout: find bar (`#ctxSearch`, pills in `#ctxCategoryRow`, `#ctxSort`), block tiles in `#ctxList`, editor in `#ctxEditorForm`. New classes use the `ctxb-` prefix. The old `.ctx-*` workspace rules are gone from `app.css`. The `.ctx-panel-*` rules stay, because the Snippets panel shares them.
- Block shape: `{id, title, category, content, created, updated, pinned}` in localStorage `pl_ctx_blocks`. Old blocks without `updated` or `pinned` load as they are.
- Categories are free text. Pills and the panel chips are built from the blocks with `_ctxCategories()`, known names first (`CTX_CAT_ORDER`), Other last. The editor select has a "New category" option.
- Wrap style: `pl_ctx_wrap` is `plain`, `labelled` (default, same text as before) or `xml` (`<context name="Title">`). `_ctxWrapText()` serves Copy, Use in new prompt and the panel insert. `_ctxInsertAt()` puts text at the cursor on its own lines.
- Unsaved changes: `_ctxGuard(next)` holds any action that would drop an edit behind the `#ctxGuard` bar (Save, Discard, Keep editing). Escape closes the bar first, then the workspace.
- Delete (`#ctxDeleteBtn`) sits in the editor top bar beside the pin, because toasts cover the bottom right corner. It shows a 7 second Undo toast (`_ctxUndoToast`), and Undo clears a filter that would hide the restored block. Duplicate, pin, sort by recent or name, word and token count, Ctrl+S.
- Export writes one JSON file (`type: prompt-library-context-bank`) through `/api/save-file`, with a browser download as fallback. Import takes that file or a bare array and skips blocks with the same title and content.
- Saved copy: `_ctxSave()` also posts the blocks to `/api/settings/context-bank` (settings key `context_bank_blocks`, no schema change). `_ctxSync()` runs at start: if `pl_ctx_blocks` is missing and a copy exists, the copy is restored, otherwise the copy is refreshed from localStorage. `openContextBankWorkspace` and the panel wait for it. If the read fails, `_ctxCopyUnread` stops seeding and pushing until a later read works, so the starters can never overwrite the copy.
- Seeding fix: `_ctxSeedTemplates` now adds the 60 starters after any blocks already stored. Before, it replaced them.
- The workspace has `tabindex="-1"` and `_ctxKeepFocus()` so Escape and Ctrl+S work after a focused button is hidden.
- Verified in headless Chromium at 1280 px against a disposable data folder, light and dark. Not run in the PyWebView window. The native Save As window for Export could not be opened there.
- Backups: `_rollbacks/* v-pre-context-bank.*`. Job files and screenshots: `jobs/context-bank/`.

### Branch combine follow-up (2026-11-15), supersedes the notes above where they differ

- Library scope bar (favourites and folder chips) REMOVED again: Eugene did not like how it looked on desktop. The JSON export folder name change from that branch stays. The launcher's My Favorites list from main is unchanged.
- Dice are always six sided on desktop. `static/vartypes-3d.js` is untouched (it must stay byte for byte with the phone). Instead `app.js` forces 6 faces, the variable editor Sides field is hidden and no longer saved, and `app.css` hides the sides stepper and presets (`.vd [data-vdk="sides"]`, `.vd .vd-presets`). Custom word faces still set their own face count.
- Context Bank rework (ccr-a045f841-s45c5q) is now merged: Pro launcher card, Context button and side panel in the New prompt window (`#ctxPanelToggleBtn`), category pills with counts, sort, pin, duplicate, saved copy through `/api/settings/context-bank`. It replaces the own-categories manager: rename and remove of custom categories is gone, new categories are made by typing one in the block editor. The dead own-categories code (`CTX_CATS_KEY`, `_ctxCatUI`, `_ctxRenderCatManager` and related) was deleted from `app.js`.
- Verified in headless Chromium (disposable data folder): launcher card present, workspace opens with 60 starter blocks and 12 pills, New prompt Context panel opens, no console errors. Not run in PyWebView, not clicked through block editing, pin or import.
- Backups: `_rollbacks/*.15-11-2026-pre-dice6` and `*.15-11-2026-pre-ctxbank`.
- Still unmerged: claude/sharp-ptolemy-1lwhno, feature/prompt-switchboard, three older variable-type branches.

### Branch working rules (moved)

Moved to CLAUDE.md, Working with Eugene: state the branch, name branches by purpose, one branch `newest-update`.

### Desktop combine verification (2026-11-15)

- Branch `desktop-combine-verify`, from `ccr-e4605b92-9rygdj`. Full report: `outputs/15-11-2026-desktop-verification.md`.
- Pinterest Prompt Board, X-Ray layouts (all 372 picker options), nearby share (quick then full scan merge, send and accept between two instances), Context Bank (launcher card, block CRUD, pin, duplicate, delete with Undo, import and export, saved copy restore, New prompt Context panel) and Prompt Builder Pro (launcher, wiring, compile, four exports, `PL_galleryBorrow`, My Favorites collapse) were clicked through in headless Chromium on a disposable data folder. All pass, no console or network errors, all 37 launcher cards open.
- No application file was changed, so no cache hash or Builder Pro `?v=` bump was needed.
- The `<script` count in `static/index.html` is now 8 (components-data, forge-frameworks, xray-views, qrcode.min, app.js, randomiser-motion, vartypes-3d, inline bootstrap). The 5 in `CLAUDE.md` is stale. Use 8 for the truncation check.
- `tests/randomiser` needs the Python `playwright` package and `CHROME` set. It passes (the phone drift check skips without `PHONE_ASSETS`).
- Still open: nearby share on real devices, committing the click through scripts as tests.
- `CLAUDE.md` updated 2026-11-15: the `<script` count is now 8 everywhere it appears (architecture line, gotchas, triage, corrections). Backup: `_rollbacks/15-11-2026-CLAUDE.md`.

### Dice cube only, card fit, shuffle styles (2026-11-15, branch desktop-combine-verify)

- Desktop dice are now always a 3D six faced cube, including custom option lists (a 20 option die used to draw a d20 solid). With more than six options the face that lands is rewritten with the rolled option, never the face already showing. Long option text wraps onto up to three lines on the face.
- The dealt card grows to fit its text (wider by the longest word, then taller, table makes room). Whole words are kept.
- Card shuffle styles: Riffle (default), Overhand, Fan out, Surprise me. Setting is in Settings, Randomiser motion, stored in localStorage `pl.shuffleStyle`.
- `static/vartypes-3d.js` NO LONGER matches the phone's copy byte for byte. The phone repo (AI-App-Factory, `assets/vartypes-3d.js`) needs the same change, or this file must be reconciled before the next phone sync. `tests/randomiser` only flags the drift when `PHONE_ASSETS` is set. Backups of the pre change files are in `_rollbacks/15-11-2026-*`.
- Open: Eugene asked (mid session) for a nicer look across all buttons and a replacement for the red glowing Dark mode orb in the sidebar. Not started, waiting on direction.

### Sub-agents for dice and card polish (2026-11-15)

- Added `.claude/agents/dice-polish.md` and `.claude/agents/card-polish.md`. Each owns the look of one randomiser (dice cube, card deck) in `static/vartypes-3d.js` and `static/randomiser-motion.js` only, never behaviour. They carry the fixed decisions (cube only, result chosen first, card fits its text, shuffle styles, no gradients) and require backups, scripted Playwright before and after screenshots, `tests/randomiser`, and a phone drift warning. Neither has been run yet.

## Card deck polish (2026-11-15)

Only the `.vc*` CSS block in `static/vartypes-3d.js` changed (markup, drawCard, fitCard, shuffles and motion untouched). Card and table radius now `--r-lg`, table border `--line-strong` with a faint inset shadow, deck cards carry `--shadow-sm` and the bottom card `--shadow-md` (shadow under the stack), dashed slot uses `--line-strong` on `--surface-sunk`, dealt face has 12px 11px padding, 16px type, `--shadow-md` and an inner `--accent-line` hairline frame (`.vc-face::before`), row spacing 12px. No gradients, no new colours. Checked: all three shuffle styles complete and deal, light and dark, 5, 3 and 20 option decks, "Chief AI Technology Officer", a 7 word option and "Internationalisation" fit with no clipping. `tests/randomiser` passes. Backups: `_rollbacks/15-11-2026-vartypes-3d-pre-cardpolish.js`, `15-11-2026-MEMORY-pre-cardpolish.md`. The phone's `assets/vartypes-3d.js` needs the same CSS edit (it already differs).

### Buttons 3D (2026-11-15, branch desktop-combine-verify)

- Every button family now shares one set of tokens in `app.css` (`--btn-edge`, `--btn-rest`, `--btn-hover`, `--btn-down`, `--btn-lift`, `--btn-sink`, `--btn-spring`, light and dark): soft top highlight, short bottom edge, small drop, 1px lift on hover, 1px sink on press, springy return, `--ring` focus, flat when disabled, reduced motion drops the transforms. No gradients, no blur, no new hex colours.
- Five areas were restyled by separate agents and merged: core `.btn` family (accent, primary and danger tint their edge through local `--be` and redefined shadow tokens; ghost stays flat; old `scale(0.96)` press and the `#contentHeader .btn` shadow override removed), sidebar rows, `.icon-btn` keycaps, `.chip`, sort select, view toggle, Forge tabs, `.panel-toggle-btn`, launcher cards (grid gap 3px to 7px) and component, framework, department, gallery and role cards, workspace picker buttons, Builder Pro (`builder-pro.css`), Prompt Board (`pmb-*`) and the randomiser buttons (CSS in `vartypes-3d.js` and `randomiser-motion.js`).
- Theme toggle: `#themeToggleBtn` is now a raised button with a sun or moon mark in the accent colour that rotates and fades on toggle. The red and blue orb and its `#ff0000` and `#2a4dff` are gone. `app.js` never sets `#themeLabel`, so CSS flips the visible label to "Light mode" in dark mode (the DOM text and `aria-checked` are unchanged).
- Builder Pro `?v=` bumped to `20261115a` (both places in `index.html`). `update_hash.py` run. Backups: `_rollbacks/15-11-2026-*pre-*`.
- `static/vartypes-3d.js` has drifted further from the phone's copy (now also button CSS). The phone repo needs the combined patch.
- Merge note: agents' worktrees were first cut from an old base, so each merged `desktop-combine-verify` before working. Shared scratchpad scripts can be overwritten by agents: use unique names.

### Rounder cube (2026-11-15)

- Dice faces are drawn inset and stroked with a round join, so every cube corner has a radius of `ROUND * R` (`ROUND = 0.2` in `faceSvg`, `static/vartypes-3d.js`). An outline underlay `.vd3-o` carries the edge colour, `.vd3-p` the face, `.vd3-s` the shade. The landed face turns its outline accent. Raise or lower `ROUND` to change the roundness. Phone copy of `vartypes-3d.js` still needs the combined patch. Backup: `_rollbacks/15-11-2026-vartypes-3d-pre-round.js`.

### Card deck shuffle types (2026-11-15, in progress)

- Each card shuffle is its own variable type: `deck_overhand`, `deck_riffle`, `deck_hindu`, `deck_strip`, `deck_wash`, `deck_faro`, `deck_mongean`, `deck_pile`, `deck_charlier`, `deck_cascade`, `deck_cut`, `deck_fan`, shown in the variable editor under "Card decks (one shuffle each)". The older `carddeck` type stays and follows Settings, Randomiser motion, Card shuffle style.
- Plumbing: `vartypes-3d.js` registers every `deck_*` type through `deckHtml` (the `.vc` element carries `data-shuffle`), keeps a registry `PL_MOTION.shuffles` and exposes `PL_MOTION.deck` helpers. New file `static/deck-shuffles.js` (script tag count is now 9, cache busted by `update_hash.py`) holds one marked section per shuffle. `app.js` has `_PL_DECK_STYLES`, `_PL_DECK_TYPES`, `_PL_isDeck`. A shuffle that is not written yet falls back to riffle. Backups: `_rollbacks/15-11-2026-*-pre-decktypes.*`.
- Phone: `variable-types-data.js`, the phone's `vartypes.js` and `vartypes-3d.js` need the new types and `deck-shuffles.js` (new shared file).

### Card deck shuffles written (2026-11-15)

- All 12 shuffles are written in `static/deck-shuffles.js` by four agents (A overhand, hindu, strip; B riffle with bridge, faro, cascade; C wash, pile, mongean; D charlier, cut, fan) and merged. Each `deck_<id>` type runs its own animation; `carddeck` follows Settings, Card shuffle style (riffle, overhand, fan, surprise me) and now gets the better registered versions of those three.
- Checked in a browser: 12 shuffles x 2 window widths (1440 and 900) x full and short motion = 48 draws, all complete, correct dealt value, no console errors. Full mode takes about 3.4 to 5.3 s per draw (two passes, gather, deal), short about 1.5 to 2.3 s. Card positions were sampled each frame: cascade (15 to 17px over the table top), wash (6px left) and mongean (2px) clipped, fixed (lower arch and lift, wider wash margin) and re-checked at 0px. Backup: `_rollbacks/15-11-2026-deck-shuffles-pre-clipfix.js`.
- Not done: phone port (`deck-shuffles.js`, `vartypes-3d.js`, `variable-types-data.js`, `vartypes.js` and `MainActivity.java` check), dice roll styles as separate types (waiting on Eugene's list), the checkbox of whether the long full mode passes feel too slow.

### Dice roll style types (2026-11-15, in progress)

- Same pattern as the decks: each roll style is its own variable type, `dice_tumble` (the existing `diceroll`), `dice_drop`, `dice_cup`, `dice_spin`, `dice_throw`, `dice_tray`, `dice_flip`, `dice_float`, in the editor under "Dice rolls (one style each)". `vartypes-3d.js` has `diceHtml` (the `.vd` carries `data-rollstyle`), the registry `PL_MOTION.rolls` (tumble is the existing `throwDie`) and `PL_MOTION.dice` helpers. New file `static/dice-rolls.js` (script tag count is now 10, cache busted by `update_hash.py`) holds one marked section per roll; a style not written yet falls back to the tumble. `app.js` has `_PL_DICE_STYLES`, `_PL_DICE_TYPES`, `_PL_isDice`. Backups: `_rollbacks/15-11-2026-*-pre-dicetypes.*`.

### Shared Context Bank picker (2026-11-15)

- `window.PL_ctxPicker(anchorEl, target, opts)` (in `app.js`, next to the New prompt Context panel code) opens a floating Context Bank list (search, category chips, wrap choice, Open Context Bank) under any button and inserts the chosen block at the cursor of `target` (a textarea or input, a selector, or a function returning one). `opts.onPick(block)` replaces the default insert. `window.PL_ctxList()` resolves to every block as `{ id, title, category, content, wrapped }`. Styles `.ctxpick*` at the end of `app.css`. Workspaces should use this, not a second picker. Backups: `_rollbacks/15-11-2026-app-pre-ctxpicker.*`.

### Dice rolls and Context Bank in workspaces written (2026-11-16)

- All 8 dice roll styles are written in `static/dice-rolls.js` by four agents (A drop, flip; B cup, float; C spin, tray; D hard throw) and merged. Each `dice_<id>` type rolls its own way, the plain `diceroll` stays the tumble. Checked with 1, 3 and 6 dice at once for all 8: no die or shadow leaves the stage (worst case 0.3px, six dice, spin and tray). `roll()` now clears stale `.win` highlights at the start of each roll (it used to leave several faces marked on non-list dice).
- Context Bank is inside the workspaces: 13 text workspaces have a header "Context" button (`data-ctx-pick="last"`, `data-ctx-default="<selector>"`, one delegated listener plus a `focusin` tracker before `_ctxPanelSaveNew` in `app.js`, Pro gated like the launcher card). Prompt Builder Pro has a Context button in the Workshop header that adds a `component_context` node (`window.PL_bpAddContext`), Prompt Components has a header Context button that adds a canvas block with category Context (`window.PL_pcwAddContext`), and the Context Bank editor footer has "Use in a workspace" (Builder Pro, Components, Forge, Quick Fill; the text ones copy the block to the clipboard). A new text workspace needs only a button with those two attributes. Builder Pro `?v=` is now `20261116a`.
- Verified after merging everything: Context Bank CRUD, undo, import and export, saved copy; Prompt Board; X-Ray; Builder Pro (all flows); 12 deck types; 8 dice types; buttons in light and dark; all 37 launcher cards; `tests/randomiser`, `tests/combine`, `tests/nearby`.
- Still open: the phone patch (new shared files `deck-shuffles.js`, `dice-rolls.js`, `vartypes-3d.js`, type data, `vartypes.js`, `MainActivity.java` check), whether full mode is too slow, the dice and deck feel in the real Windows app, and the launcher in dark mode.

### Fill form preview in the prompt editor (2026-11-16)

- New left hand side panel `#promptVarPreviewPanel` in the New / Edit prompt modal (first child of `#promptModalWrap`, opposite side to the right hand Components, Context, Snippets and Variables panels). Open a variable row in the Variables panel (`#promptVarsPanel`) and the preview shows that one variable drawn exactly as the reusable fill form draws it, live as type, options, default, wrap or multi change.
- Same builder, no second copy: `renderVariableFields(vars, meta, opts)` now takes `opts.target`. With a target it renders into that container, skips the detail panel live preview wiring and returns. Without it the fill form behaves as before. Dice, deck and drum controls work inside the preview (a die rolled to a value, no console errors).
- Logic in `app.js` just above `renderVarMetaList`: `_PL_pvSel` (selected variable name), `_PL_pvDismissed`, `_PL_pvOpen`, `_PL_pvSync`, `_PL_pvRefresh`, `initVarPreviewPanel` (called first in `initModalSidePanels`). A click on `summary.var-meta-summary` selects the variable (closing the selected row clears it), delegated `input` and `change` on `#varMetaList` refresh the preview, and a `MutationObserver` on `#promptVarsPanel` shows or hides the preview with that panel. The preview's own close button hides it until another variable is selected. A second `MutationObserver` on `#promptModal` resets everything when the modal closes. `renderVarMetaList` keeps the selected row open across rebuilds and clears the selection if the variable leaves the prompt.
- Width: `.modal-main-wrap.pvp-open` (1360px, class toggled by `_PL_pvOpen`) widens the modal so the main column keeps its 636px next to the Variables panel. The preview is not part of `_panelOpen`, but it only shows while the Variables panel is open, so opening Context, Components or Snippets closes both.
- CSS in `app.css` right after `.modal-side-panel-inner` (`#promptVarPreviewPanel`, `.pvp-*`). Fill form styles are global in `@layer components`, so they apply in the panel without changes.
- Known: the first row of the Variables panel opens by default and has no preview until it is closed and opened again. Parked. The Default value field in the Variables panel rows is clipped at the right edge (existing, from the Variables panel commit, not touched).
- Backups: `_rollbacks/app v-pre-var-preview.js`, `.css` and `index v-pre-var-preview.html` (taken before the merge with the Variables panel commit). Checked after the merge in headless Chromium at 1700 x 900 on a disposable data folder, no page errors. The first launch licence screen was cleared in the test browser only (no key available). No schema change, no new dependency.

### Shift+F3 case cycle and Components canvas contrast (2026-11-16)

- **Shift+F3 case cycle** lives in `static/app.js`, section "SHIFT+F3 CASE CYCLE", inside the main IIFE (the file has three IIFEs; `toast` is only visible in the first, so keep it there). One capture-phase `keydown` on `document`. Works on the selected text in any focused editable `<textarea>` or `<input>` of type text, search, url or tel. Read-only text and `contenteditable` are not handled (there is none in the app).
- Cycle order: Title Case, lowercase, UPPERCASE, Capitalised Each Word, Sentence case, then back to Title Case. Title Case keeps minor words lowercase (Chicago style list) except the first word, the last word and a word after `:` or a sentence end. A mode that would not change the text is skipped. The next press continues from the last mode only if the selection still holds the last result, otherwise it restarts at Title Case.
- `[[variable]]`, `{{variable}}` and `((variable))` placeholders are never changed, and count as words for first or last word rules. The edit uses `document.execCommand('insertText')`, so Ctrl+Z undoes it and the `input` event fires; falls back to `setRangeText`. The selection is kept after each press. A short toast names the mode. No selection gives a hint toast.
- Verified headless (Chromium, disposable data folder): 9 checks pass (cycle order, variables, partial selection, input field, no-op skip, undo, selection kept, no selection, input event) with no page errors. Not yet run in the real PyWebView window. Backup: `_rollbacks/app.js.16-11-2026-pre-casecycle`.
- **Components canvas contrast:** in light mode the canvas (`--bg`, 93.5%) and the cards (`--surface`, 95.2%) were 1.05:1 and the dot grid was almost invisible. New tokens in `app.css` (`--canvas-well`, `--canvas-edge`, `--canvas-dot`, `--canvas-text`, defined in `:root` and `:root[data-theme="dark"]`): light mode canvas is `--surface-3` (cards 1.23:1 against it, card and dashed border about 2.4:1, hint text 8.97:1); dark mode keeps its old values. Used by `.pcw-canvas`, `.pcw-drop-zone`, `.pcw-canvas-block`, `.pcw-view-tools`, `.pcw-drop-hint`, `.pcw-qs-label`; empty state text has a canvas coloured halo so dots do not cross it. Dot size went from 1px to 1.2px. Backup: `_rollbacks/app.css.16-11-2026-pre-canvascontrast`.

### Editor, licence, Context Bank, Combine and Components nodes (2026-11-16)

- **No free tier inside the app.** `#activationGate` (index.html, styled in app.css, logic `_gateOpen` / `_gateSubmit` next to `loadStoredLicence` in app.js) covers the app (`#app` is `inert`) until a valid key is saved: it validates with `/api/licence/validate`, saves the key to the database straight away, and fires `pl:licensed`. `FREE_LIMITS` and every "Free plan" toast are gone. The first run app tour waits for `pl:licensed`. Existing free users are asked for a key on the next launch. The pricing modal (with its Free card) and the `premium-locked` markup are dead code now. Global shortcuts do nothing while `body.gate-open`.
- **Variables panel.** The Variables tab left Advanced Settings: a `Variables` button (`#varsPanelToggleBtn`, with a count badge) sits beside Components, Context and Snippets and opens `#promptVarsPanel` (a fourth modal side panel). `#varMetaList`, Load template and Save as template moved into it with their ids unchanged. Advanced Settings now starts on Chain, and `switchEditorTab('variables')` maps to Chain.
- **Chain tab in the editor** shows the whole flow: this prompt as the first row, step cards with description and "Receives the output of ...", a missing prompt warning, a step count, a real empty state and aria labels. The search skips prompts already in the chain, shows descriptions, supports arrow keys and Enter (Enter never submits the form from that box).
- **Database backed preferences.** `GET/POST /api/settings/prefs` (app.py, stored under settings key `ui_prefs`, no schema change) and `window.PL_prefs` (`ready`, `get`, `set`, writes debounced 400 ms) exist because WebView `localStorage` can reset between launches. Used so far for the Context Bank wrap style and custom opener. Keys must match `[a-z0-9_.-]{1,40}`, values up to 2000 characters.
- **Context Bank "Insert as"** now has Plain, Labelled, XML tags, Markdown (`## Title`), Brackets (`[Title]`) and Custom. A small "Starts with" field under the buttons shows what the block starts with; on Custom it is editable and `{title}` becomes the block title (`\n` is a line break). Stored as prefs `ctx_wrap` and `ctx_wrap_custom`. The panel and workspace pickers have the same options (edit the custom text in the Context Bank workspace).
- **Combine was not loading.** The stylesheet link and script tag for `combine-prompts.css/js` had been lost from index.html in an earlier merge, so the detail panel and bulk Combine buttons did nothing. Restored, `combine-prompts.js` added to `update_hash.py`, a "Combine Prompts" card added to the launcher (Refine column, no PRO badge) and a command palette entry, plus a start screen in `combine-prompts.js` (`openStart`, `window.openCombineWorkspace`) with likely duplicate pairs and a search. Verified headless: detail button, launcher card, pair, side by side compare, combine, undo.
- **Components is now a node canvas** (`initComponentsWorkspace` in app.js, section "WIRES"). Every block has four connection points: two inputs on the left, two outputs on the right. The upper pair is the step flow, the lower pair draws a dashed "supports" wire; a wire stores `{from, to, fp, tp}` (output and input slot). Blocks have stable ids; wires live in `_canvasLinks`, saved in the `pl_pcw_draft` draft with the blocks. Drag from any point, drop on a block (nearest point by height) or a point; drag from an input wires backwards; the same pair again moves the wire; loops are refused; click a wire for its remove button, Delete removes the selected wire; removing a middle block rejoins its neighbours. The assembled prompt follows the wires (topological order, ties by reading order); blocks with no wire come last (`pcw-loose`); with no wires at all it reads top to bottom as before. Batches (quick start, frameworks, component cart) arrive laid out left to right, three to a row, and wired in order; AI Build wires as it goes. View tools gained Connect in order and Remove all wires. The board is endless: no border, the dot grid moves and scales with the view, zoom 10 to 300 percent, middle mouse pans. Tailwind's global `svg { max-width: 100% }` squeezes the wire layer to nothing, so `.pcw-wires` sets `max-width: none`.
- **Open finding, not changed:** `Main.py` calls `webview.start()` with no `private_mode=False` / `storage_path`. PyWebView defaults to private mode, which would explain why `localStorage` resets between launches. That also affects Builder Pro's saved flow and tour flag, the theme and the components draft. A one line fix is likely, but it cannot be tested here, so it was left for Eugene to approve.
- Verified headless (Chromium, disposable data folder): licence screen (wrong key, good key, saved, no gate on relaunch), Variables panel, Chain tab keyboard flow, Context Bank styles and survival of a storage reset, Combine flows, Components wires (4 ports, order, drag, loops, delete, bridge, restore, zoom range). Not run in the real PyWebView window. Backups in `_rollbacks/` end `16-11-2026-pre-vars-panel`, `pre-prefs`, `pre-combine-wire`, `pre-components-nodes`.

### Builder Pro: more agents, Learn tab, tour once; new app tour (2026-11-16)

- **Nine new multi-agent blocks** (registered from `static/builder-pro.js`, `MORE_AGENTS`, engine untouched): Proponent Agent, Red Team Agent, Audience Reviewer, Brainstormer Agent, Summariser Agent, Coder Agent, Tester Agent, Triage Agent and Debate Moderator (a coordinator, with "Add its agents and wire them" through `SPAWN`). The library now has 121 blocks. They compile like the other agents (hand-off lines, revision loops through a Feedback input) and show in the Guide table automatically.
- **Learn tab** on the right of the canvas (fourth tab beside Prompt, Checks and Trace, markup `#pbp-panel-learn`, logic in `mount()` under "Learn tab"). Ten hands-on lessons (`LESSONS`): two agents, revision loop, plan research write, Conductor, Router, debate, team lead and merge, human approval, dev team, stress test. Every step can be done by hand (it reads as done when the canvas matches) or with Show me. Lessons reuse your own matching blocks, add theirs to the right of your work, and "Remove lesson blocks" deletes only what the lesson made. A box shows what the compiled agent section says right now. Finished lessons are saved (`prompt-builder-pro.learn.v1` and `PL_prefs` key `builder_learn`).
- **The quick tour shows once.** Its flag is now also stored in the database (`PL_prefs` key `builder_tour`) and checked after `PL_prefs.ready`, so it stays away after a WebView storage reset. A "Learn by doing" step was added. Cache version for the three Builder Pro files is `20261116b`.
- **App tour rewritten** (app.js, `STEPS` in the onboarding section): 17 cards, steps numbered automatically. New: Combine similar prompts, Prompt Components, Prompt Builder Pro, Shift+F3, an updated Context Bank card (insert styles) and Variables mention; the old "Pro features" card became "Your licence". Components can now be opened by a tour step (`OPEN_FNS.components`). It runs once, mirrored in the database (`tour_done`), and waits for the licence screen.
- Verified headless: lessons (all ten build and read as done), Remove lesson blocks, tour once across a storage reset, nine blocks in the library, all 17 tour cards with their workspaces opening, plus the earlier suites. Not run in the real PyWebView window.

### Builder Pro Showcases (2026-11-16)

- The Learn tab has a Lessons or Showcases switch (`learn.mode`). Showcases are eight complete multi-agent workflows that the builder builds chapter by chapter: The Newsroom, Launch War Room, The Software Studio, The Support Desk, Due Diligence Lab, The Content Studio, The Board Room, The Course Builder (18 to 27 blocks each, 5 to 7 chapters). Between them they use all 28 agent blocks, plus logic, meta, safety, analysis, coding and evaluation blocks and 3 to 6 real Component Library records each (found by category and label in `window._pcwBLOCKS`, blanks filled, dataset untouched).
- Files: `static/builder-pro-showcases.js` (data and `PB.showcaseBuild`, loaded after `builder-pro.js` by the inline loader), player in `builder-pro.js` under "Showcases" (`exh` state, `showOpen`, `showChapter`, `showRun`, `renderShowDetail`, `showClear`), styles at the end of `builder-pro.css` (`.pbp-chip`, `.pbp-show-*`, `.pbp-node-new`). Builder Pro cache version is now `20261116i`. No schema change, no new dependency, engine untouched.
- Format: a showcase has `id`, `title`, `tagline`, `about` and `chapters` of `{ title, blurb, nodes, wires }`. A node is `{ k, type, at: [col, row], set }` or a component `{ k, comp: [cat, label, fills], section, at }`. A wire is `[fromKey, fromPort, toKey, toPort]`. `PB.showcaseBuild` pushes any block that would overlap the one above it in its column down (heights are estimated from port counts), so rows are a hint, not a grid.
- Player: Build chapter (blocks pop in one at a time, each block's wires draw as soon as both ends exist, the view follows the chapter), Play all (then pulls back to show the whole workflow), Stop, Back and Next, See the prompt, Remove showcase blocks (removes only what it made). Finished showcases are remembered in localStorage and `PL_prefs` (`builder_showcases`).
- Check: `node tests/builder-showcases/validate.js` loads the engine, the Component Library, `builder-pro.js` and the showcases in Node and, for each showcase, checks shape, port ids, text limits, no dash punctuation, unfilled component blanks, then compiles it and requires no errors or warnings, every block wired in and Ready to copy. It also reports any agent block no showcase uses (none today). Pass draft files to check one before adding it.
- How they were made: one worked example (The Newsroom) written by hand, then seven drafted in parallel by Haiku sessions against that example, a block and port catalogue and the validator. All eight reread and verified.
- Verified in headless Chromium on a disposable data folder: all eight build to the exact block and wire counts, zero overlapping blocks, zero unwired, Ready to copy, no console errors; Stop, Back, Next, Remove showcase blocks (own template of 7 blocks and 6 wires came back untouched). The first launch licence screen was cleared in the test browser only.
- Blocks a showcase makes carry `showcase: { id, k }` on the node, which survives the autosave. Reopening a showcase after a reload adopts them (chapters show as built, replaying builds nothing twice, Remove showcase blocks still works). A duplicated block drops the tag, so a copy is the user's own. Checked: build, reload, reopen, replay, remove leaves the user's own 7 blocks.
- Not done: the app tour card for Prompt Builder Pro (app.js) still points at the Workspaces button and does not open Builder Pro. Scenario names (Lantern Power, Brightjar, Quillmark Systems) are invented but not checked against real companies.
- Backups: `_rollbacks/builder-pro.js.16-11-2026-pre-showcases`, `builder-pro.css.` and `index.html.` with the same suffix.

### Components wiring made self-explanatory (2026-11-16, supersedes the wire notes above)

- Eugene and coworkers could not tell what the four dots did, and the lower pair had no real effect. New rules, one idea each: **top dots set the order** (a wire is `{from, to, kind: 'flow'}`), **lower dots attach background** (`kind: 'support'`, dashed). A background block that is not in the chain is placed right before the block it supports; a background wire from a block already in the chain changes nothing. Blocks with no wire at all go last and carry a "not wired" chip and a dashed outline. Old drafts migrate (`fp` / `tp` of 1 became `support`).
- The drag always makes the kind of the dot it started from; dropping on any part of a block works. Dragging the same pair with the other kind switches the wire. Loops are refused across both kinds.
- Every dot has a plain label on hover ("Previous step", "Next step (click to add)", "Background in", "Use as background"), wires end in an arrowhead (SVG marker with `context-stroke`), and the numbered badge is the place in the final prompt.
- **Click a top right dot** to open a small picker (six common blocks, search, "Browse the whole library") and add the next block already wired and placed to the right (`_pcwOpenPicker`, `_pcwAddAfter`). A drag under 5 px counts as a click.
- **New blocks join the end of the chain** by default (`_pcwAutoLink`, `_pcwTailId`; blocks dropped from the library keep the drop position, others land right of the chain end and the board pans only if the block is off screen). Switch it off with the checkbox in the help card.
- A **How wiring works** card (`#pcwHelp`, three lines with a key for each line style) shows until dismissed; the question mark button in the view tools brings it back. Choices are kept in the database prefs: `pcw_help` and `pcw_autolink`.
- Verified headless (46 checks in the Components suite, plus the other four suites unchanged): order versus background reading order, arrowheads, labels, picker, auto join on and off, saved choices, plus everything from the earlier node tests. Backups end `16-11-2026-pre-pcw-clarity`.

### Builder Pro: copy and export give the blocks back (2026-11-16)

- Copy (Markdown or XML view) and Export Markdown or XML now end with a hidden comment, `<!-- prompt-builder-pro:graph v1 {...} -->`, holding every block (type, settings, position, tags), every wire, the title, the section order and a fingerprint of the visible text. Import (Workflow menu, Import) restores exactly that canvas when the text is unchanged: same blocks, same wires, same ids. Code in `builder-pro.js` next to `copyPrompt`: `withBlocks`, `fingerprint`, `GRAPH_RE`, and at the top of `importText`.
- Panel switch "Keep blocks in copy" (`state.embed`, default on, saved with the canvas) turns the comment off for a clean prompt to paste into a model. The comment is plain compact JSON, about 3 KB for a 7 block flow and about 30 KB for a 27 block showcase, so turn it off when pasting into a model. Messages (JSON) view and Text export never get it.
- Two dashes cannot sit inside an HTML comment, so `--` is written as the escape `\u002d\u002d` and JSON reads it back unchanged. Text such as `-->` or `<!--` inside a block survives.
- If the visible text was edited after export (fingerprint differs), or the comment is damaged, Import falls back to the old heading-by-heading rebuild and adds a note in Checks ("The text was edited after it was exported, so the blocks were rebuilt from the text"). Plain Markdown with no comment imports exactly as before. The full canvas JSON backup is unchanged.
- Checked in headless Chromium: Markdown and XML round trips on a hand-built canvas with awkward text, on a template and on a 27 block showcase all return a byte identical canvas; switch off leaves no comment; edited and damaged cases fall back; plain Markdown still imports. Cache version `20261116h` (now `20261116i`).

### Builder Pro: eleven prompt-craft showcases and grouping (2026-11-16)

- Showcases are now 19 in five groups, listed in this order under headings in the Learn tab: Prompt engineering (Prompt Engineering Bench, Prompt Regression Lab), Meta prompting (Meta Prompt Factory, The Prompt Doctor, The Self-Improving Prompt), Modular prompts (Modular Prompt Assembly Line, Prompt Variant Generator), Templates (The Template Foundry, Template Family Builder, The Template Fill Desk, Template Migration Crew), Teams at work (the original eight). A showcase needs a `group` field, and the validator rejects any other value.
- The prompt-craft ones lean on the meta, core, output and control Component Library records (Prompt Improver, Prompt Critic, Prompt Template, Prompt A/B, Few-Shot Builder, Prompt Checklist and so on) and on meta_*, glossary, data_schema, input_parameters, structured_dataset, ab_testing and rubric blocks. The resolver (`fillText`) now fills `[[name]]` as well as `[name]` blanks and leaves tick boxes such as `[ ]` alone. Drafted by Haiku sessions against the validator, then all 19 rebuilt in the browser (exact counts, no overlaps, none unwired, Ready to copy, no console errors).
- `static/builder-pro-showcases.js` is now about 245 KB and loads at every app start. If startup time ever matters, load it only when the Learn tab first opens.
- Not hand-proofread in full: only titles, taglines and a few showcases were read line by line. Prompt Doctor and Modular Prompt Assembly Line use no meta_* blocks directly (they use the Component Library records for that).

### Builder Pro: retarget the blocks with AI (2026-11-16)

- A box at the top of Builder Pro (`#pbp-retarget-input`, left of the workflow title) takes a direction such as "make this a prompt engineering board room". Enter or the wand button opens `#pbp-retarget-dialog`: it shows how many blocks would be sent and a token estimate (about 2,150 in for the 23 block Board Room, output capped at 2,500), the provider and model from Settings, then Send. The reply comes back as JSON with only the changed blocks. A review list shows before and after for each, each ticked by default, and nothing changes until Apply. Undo (next to the box) restores the previous titles, text and workflow title for the blocks it changed.
- Token control: a fixed 600 character system prompt, one line per block (`id|kind|title|text`, text clipped to 400 characters), at most 40 blocks, "Only the selected block" scope, the output cap, and no second opinion call. It never sends wires, positions or the key (the key travels only in the provider request header).
- Safety rails in `retargetSend`: only existing block ids, only `title` and `text` (content), a rewrite that changes the set of `{{placeholders}}` or grows past 3 times the old length (or 4000 characters) is skipped and counted, a block whose old text was clipped is rewritten as a full replacement. Component blocks keep `original`, so Restore default text still returns the library text. Wires and block types are never touched.
- Code: `RT`, `rtPlan`, `rtRender`, `retargetOpen`, `retargetSend`, `retargetApply`, `retargetUndo` in `builder-pro.js`; bridge `window.PL_ai` in `app.js` just above `callAI` (`info()` for provider, model and whether a key exists, `ask()` for one JSON call). `callAI` gained `opts.plain`, which skips the Anthropic advisor model so a retarget never silently calls the pricier one. Cache versions: app.js hash refreshed, Builder Pro `20261116k`.
- Checked in headless Chromium with the provider call intercepted (no key was available): request had the configured Haiku model, `max_tokens` 2500, no tools, no key in the body; valid changes listed, an unknown id, an oversized rewrite and a dropped placeholder were skipped and counted; unticked changes stayed unapplied; wires unchanged; Undo restored a byte identical canvas; a non JSON reply and a missing key both show a clear message. Not run against a real provider yet.
- Not done: the workflow title is not set when a showcase is built, so a retarget on a freshly built showcase shows an unrelated old title in the title row.

## Workspace picker reorganisation (2026-11-16 and 2026-11-17)

Branch `desktop-combine-verify`, PR #71. Resulting state:

- **Registry:** `static/workspace-registry.js` (`window.PLWS`) reads the launcher cards as the workspace catalogue (42 entries) and stores workspace tags, categories, folders, favourites and recents in localStorage `pl.ws.org.v1` and copies the whole store to the settings table key `ws_org` through `/api/settings/ws-org` (newer `at` stamp wins on launch; saved on change and on pagehide). `moveFav(id, toIndex)` reorders favourites. No schema change. Contract and assumptions: `docs/workspace-picker/CONTRACT.md`.
- **Picker:** `workspace-picker.js/.css`. Full screen overlay with Tags, Categories and Folders tabs, filter rail, bento cards with live previews, Recent and Favourites rows, create, rename, delete with confirm, drag to folder plus an Organise dialog. Opens from the sidebar workspace button, the Workspaces nav item and **Ctrl+Shift+K**. Plain Ctrl+K stays the prompt command palette; the `app.js` Ctrl+K handler now ignores Shift.
- **Previews:** `workspace-previews.js/.css`, `PLWS_PREVIEW.html(id, {size:'card'|'small'})`, schematic miniatures drawn from each workspace's real markup, not clones. The picker currently asks for `card` everywhere.
- **Sidebar:** `workspace-sidebar.js/.css`. Workspace button under the brand, an organised Workspaces section (Categories, Tags, Folders switch), and a Library organiser cluster that moves the existing prompt Folders, Categories and Tags sections into one block with the same kind of switch (`PLWS.ui('sidebarLibGroup')`). All original ids and handlers are intact. `#sidebarScroll` keeps a 240px minimum and the sidebar scrolls as a whole.
- **New workspaces (Pro marked, localStorage only, self mounting, loaded by the inline loader in `index.html`):** Prompt Pack Builder, Prompt Workflow Studio, Context Pack Builder, each in `static/<name>.js/.css`. **Prompt Book Builder was removed from the app on 2026-11-17 at Eugene's request** (launcher card, stylesheet link, loader entry, escape root, registry seed and preview layout all taken out; its two files `static/prompt-book-builder.js/.css` are left unloaded pending confirmation to delete). Do not rewire it. Context Pack Builder imports from Context Bank read only through `PL_ctxList()`.
- **Cache busting:** the new files carry a hand-set `?v=` in `index.html` (currently `20261117a` for the loader line and sidebar CSS, `20261116m` for the other new stylesheet links). `update_hash.py` does not cover them.
- **Builder Pro fix:** the Showcases commit reused `.pbp-chips` for a grid list, which made the Block Library category buttons full width. The grid rule is now `ul.pbp-chips` only.
- **Not done:** glass tokens are absent from `app.css` (need My Design System `styles.css`); the picker is not yet checked inside the real PyWebView; Workflow Studio verification pending at the time of writing.
- **Workflow Studio close bug (fixed 2026-11-17):** commits before `f1dd4e8` called an undefined `closeWorkspace()`, so the X button and Esc did nothing. The fix is `window.PL_closePromptWorkflowStudio`. The loader `?v=` was bumped to `20261117b` so a cached copy is not reused.
- **Workspace tags, folders and categories are not the prompt ones.** The picker and the Workspaces sidebar section use `PLWS` (localStorage `pl.ws.org.v1`) and describe workspaces. The prompt Folders, Categories and Tags are the library's own (`/api/folders`, `/api/prompts`); the sidebar Library organiser only moves those existing sections into one block. **Library Browser** (`static/library-browser.js/.css`, added 2026-11-17, launcher Inspect group, also opened by the expand button in the sidebar Library organiser header) is the read only screen for browsing the prompts' own Folders, Categories and Tags with counts, search, an overview strip, list or grid, and open prompt. It reads only GET `/api/prompts`, `/api/folders`, `/api/prompts/filters`, never `PLWS`, and is not Pro gated. Rail counts were checked equal to the library API totals and to the sidebar sections. The `folders` table has no parent column, so folders are flat. localStorage `library-browser.v1` holds only tab and view.

## Export and save fix (2026-11-17)

Resulting state:

- **Root cause:** pywebview 5.x cancels every download unless `webview.settings['ALLOW_DOWNLOADS']` is True (default False, confirmed in pywebview 5.3.2 `edgechromium.py`). `Main.py` never set it, so every `<a download>` and every server attachment did nothing inside the desktop window, while the app still showed its "exported" toast. It still worked in a normal browser, which hid the bug. A second weak spot: blob URLs were revoked straight after `click()`.
- **Fix, desktop:** `Main.py` sets `ALLOW_DOWNLOADS = True` and `Api.save_file(filename, content, is_base64)` opens a real Save As dialog (`create_file_dialog(SAVE_DIALOG)`) and writes the file. It returns `{saved, path}`, `{saved:false}` on cancel, or `{saved:false, error}`.
- **Fix, frontend:** in `app.js`, `plSaveFile()` and `triggerDownload(blob, name, okMsg)` (exposed as `window.PL_saveBlob`) use the bridge when `window.pywebview.api.save_file` exists, otherwise a normal browser download (link kept in the page, revoked after 30 seconds). The old server side tkinter route `/api/save-file` is no longer called but is left in `app.py`. Success toasts now appear only after a real save: the bridge shows "Saved to <path>", the browser path shows the caller's message. All export sites use it: Export all (JSON, Markdown, CSV, ZIP), single prompt JSON and Markdown, Context Bank, Prompt Board (now fetch then save, not a navigation), Builder Pro (txt, md, json, xml), Prompt Pack Builder, Context Pack Builder, Prompt Workflow Studio. Those workspace files call `window.PL_saveBlob` first and keep their own anchor as a fallback.
- **Checked:** scripted Chromium against the app with a mocked save bridge: 38 of 38 export actions saved with the right file and content; as plain browser downloads: 18 of 18; Prompt Board export both ways. Python bridge unit test: `python -m unittest discover tests/exports` (5 tests, pywebview stubbed).
- **Not checked:** the real WebView2 window on Windows (no Windows here). Confirm on the installed build that Save As opens for each export and that the file lands where chosen.
- **Cache:** loader `?v=` is `20261117c`; `app.js` hash refreshed by `update_hash.py`.


## Prompt Stress Lab (2026-11-18, feature branch)

- A new Pro workspace, **Prompt Stress Lab**, is being introduced as a central QA layer alongside Prompt Auditor, Prompt Surgeon, Prompt Red Team and Gauntlet Loop. It complements those tools rather than replacing them.
- Files: `static/prompt-stress-lab.js`, `static/prompt-stress-lab.css`, and `docs/prompt-stress-lab/SPEC.md`. The existing `static/gauntlet-suite.js` loads the new module; `static/index.html` cache-busts that suite loader. The launcher card is injected into the Inspect group and discovered by the existing PLWS registry.
- Modes: QUICK (clarity, ambiguity, inputs, output), HARDEN (full structural set), CRITICAL (adds adversarial checks).
- Token policy: local heuristic scans are the default and use zero AI tokens. AI review is a separate explicit action, one request per run, bounded to 1,600 output tokens or 2,200 in CRITICAL. Optional Context Bank inclusion is off by default and capped at two blocks / 2,800 characters.
- Original prompts are not rewritten. Findings are advisory, and a structural scan is never represented as proof of runtime reliability.
- Recurring QA findings are stored separately in localStorage key `promptlib.stresslab.patterns.v1`, not written into Context Bank. Pattern history can be exported. Optional Context Bank blocks are read only for AI context.
- No database schema changes, new dependencies, cloud storage, account system or authentication changes.
- This work is on branch `feature/prompt-stress-lab` and is not merged. Browser and installed PyWebView verification are required before merge. Do not describe it as production-ready until those checks pass.


## Unified Prompt Testing Workspace (2026-11-19, current branch)

- Prompt Surgeon, Prompt Red Team and Prompt Stress Lab now share one full-screen workspace on `feature/prompt-stress-lab`. One prompt and one optional objective feed the selected specialist checks. Results are collected into one report.
- Automatic routing uses local keyword signals. Users can override with Surgeon, Red Team, Stress Lab or Full assessment. Local checks use no AI. Optional combined AI review makes one bounded request for the selected specialists.
- Stress Lab's QUICK, HARDEN and CRITICAL modes remain available. Optional Context Bank inclusion is off by default and capped at two relevant blocks / 2,800 characters. Recurring QA patterns remain in localStorage `promptlib.stresslab.patterns.v1` and can be exported.
- The old separate Surgeon and Red Team launcher cards and workspace markup have been removed. The shared launcher is in Inspect. Workspace registry tags and preview now describe the combined tool.
- Gauntlet Loop is explicitly separate and untouched. Do not merge it into this workspace.
- Files: `static/prompt-testing-workspace.js/.css`, `static/prompt-stress-lab.js` (analysis core export), `static/gauntlet-suite.js` (launcher delegation and specialist exports), `static/index.html`, `static/workspace-registry.js`, `static/workspace-previews.js`, and `docs/prompt-stress-lab/SPEC.md`.
- Verified so far: JavaScript syntax checks pass for the changed JS files; specialist engine smoke test returns Surgeon, Red Team and Stress Lab results; QUICK/HARDEN/CRITICAL each return the expected lens sets; static integration checks pass. Interactive browser and installed PyWebView checks remain outstanding. This branch is not merged.


## Alt-drag to duplicate a block (2026-11-23, feature branch)

- Holding Alt when you press a block and then dragging leaves the original where it is and drags a copy instead, as in Figma. Alt held at press time is what counts. Alt plus a plain click (no movement) does nothing extra.
- **Prompt Builder Pro** (`static/builder-pro.js`): `pointerdown` stores `copy: e.altKey` on the node drag. At the 3px movement threshold, `pointermove` clones the node through the new `cloneNode()` helper (deep copy of config, new id, `showcase` flag dropped), selects the copy and hands the drag to it. The Duplicate button in the inspector now uses the same helper, so it also respects `MAX_NODES` (it did not before).
- **Prompt Components** (`static/app.js`, header `mousedown` in `renderCanvas`): `copyOnDrag = e.altKey`. At the 4px threshold a JSON copy of the block (new `_pcwUid()`) is pushed at the original position, the canvas re-renders, and the drag continues on the copy's card. The restored Components screen has no wires or block ids, so the copy is simply appended (index `length - 1`) with a deep copy of label, text, category and collapsed state.
- Verified in headless Chromium against a disposable data folder: plain drag still moves a block in both workspaces; Alt-drag adds exactly one block, the original does not move, the copy lands at the drop point (Builder Pro snaps to 8px), text is copied, no stuck `dragging` class, no page errors; Alt-click adds nothing. Re-run after merging the remote branch (block studio and restored floating-block Components). Not checked: the real WebView2 window (on Windows, Alt may flash the menu bar in some hosts).
- Cache: Builder Pro loader `?v=20261123a`; `app.js` hash refreshed with `update_hash.py`. Backups: `_rollbacks/*.23-11-2026-pre-alt-drag`.
- The `compilePrompt` getter error seen before the merge no longer appears: the remote branch loads `builder-pro-custom-blocks.js` before `builder-pro.js`.

## Prompt Testing AI bridge and Block Studio (2026-11-22, feature branch)

### Combined AI review repaired

- Root cause: `gauntlet-suite.js`, `prompt-stress-lab.js` and `agent-workspace-refresh.js` call `window.PLBridge.callAI` (then `window.callAI`). Neither was ever defined. `callAI` in `app.js` is private to its IIFE and only `window.PL_ai` (JSON mode, no advisor) was exposed, so every AI step silently returned an empty string and showed a generic failure.
- Fix: `app.js` now defines `window.PLBridge = { callAI }` next to `window.PL_ai`. It is plain text and honours the Settings "second opinion" (advisor) toggle. This also repairs the Surgeon and Red Team AI steps and the agent workspace refresh.
- The workspace and Stress Lab toasts now show the real reason (for example "No API key") instead of a generic failure.
- Verified in headless Chromium with the provider endpoint mocked: with a key, one request is sent and the AI card renders; with no key, the reason is shown and the local report stays. Cache version for `gauntlet-suite.js` and its two children is `20261122a`.

### Block Studio and Your Blocks

- The earlier custom block script threw on load (`Cannot set property compilePrompt ... only a getter`), so the studio and its button never worked. Replaced by a new `static/builder-pro-custom-blocks.js` that never assigns to engine exports. Full design in `docs/prompt-builder-pro/block-creation-studio.md`.
- Users define inputs, outputs (name, key, type, description), settings (text, long text, number, dropdown), instruction text with `{{input:key}}`, `{{setting:key}}`, `{{output:key}}` tokens, an icon, and a role: standard, agent, reviewer or team coordinator. A coordinator lists the agent each output briefs, so "Add its agents and wire them" works for it.
- Storage: database via the existing `/api/components` routes (category `yours`, definition JSON in the packed description). localStorage `prompt-builder-pro.custom-blocks.v2` is only a cache. No schema change, no new dependency.
- "Your Blocks" is the first group in the Builder Pro library and the first department in the Component Library (`window.PL_setYourBlocks` in `app.js`). In the Component Library the text uses `[blank]` placeholders. A Your Blocks item added through the Builder Pro Workshop becomes the real custom block (Workshop items carry a `def` link).
- Builder Pro build now waits for `PLBlockStudio.ready` so a canvas restored after a browser storage reset keeps its custom blocks. Load order is engine, custom-blocks, builder-pro, showcases.
- `builder-pro.js` changes are integration points only: Your Blocks group and edit pencil, `compileNodes` hook (`PLBlockStudio.prepare`), shared `window.PLBuilderSpawn`, `refreshBlocks`, `usageOf`, glyph icon lookup.
- Bug found by testing and fixed: the studio focused the name field on a 30 ms timer, so text typed into another field inside that window landed in the name. It now focuses synchronously.
- Rule note: the studio sheet is `#pbp-block-studio` (its CSS is scoped there, not under `#builderProWorkspace`) because it also opens from the Component Library. Builder Pro hand-set cache value is now `20261122e` (loader and the custom-blocks stylesheet link).
- Verified (headless Chromium, disposable data folder): 19 create and use checks, 20 persistence, edit, delete and Component Library checks, light, dark and 390 px layouts, no page errors, showcase validator passes. Not checked: installed PyWebView on Windows.
- Backups: `_rollbacks/22-11-2026-*` (app.js, app.css, index.html, builder-pro.js/.css, the old custom-blocks files, MEMORY.md).

### Block Studio second pass (2026-11-22)

- Added to the studio: Draft with AI (`PL_ai.ask`, JSON), Try it (`PLBridge.callAI`, one plain request, answer not stored), Required input flag plus typed wire warnings in the Checks tab (`PLBlockStudio.diagnose`, merged into the engine diagnostics inside `compile()` in `builder-pro.js`), Duplicate, Export and Import (JSON, `prompt-builder-blocks` v1, imports always become new copies), and Team blocks.
- Team block = a saved canvas. Workflow menu "Save canvas as team block". Stored in `component_blocks` (definition kind `builder-team`, body is the compiled prompt, so it also shows in the Component Library as text). Placed with `placeGraph` in `builder-pro.js`, to the right of existing blocks, repeatable. Cache key `prompt-builder-pro.teams.v1`. Still no schema change or dependency.
- Port types remain warnings only, never blocks. Text is compatible with every type.
- Hand-set Builder Pro cache value is now `20261122f` (loader and the custom-blocks stylesheet link).
- Verified in headless Chromium on a fresh data folder: 32 new checks, plus the earlier 19 and 20, no page errors. AI calls were mocked at the provider endpoint. Not checked: installed PyWebView (file chooser for Import and the save dialog for Export need a look there).
- Backups: `_rollbacks/22-11-2026-*-pre-v2.*`.


## Parallel Execution, Merge, Components revert, one background (2026-11-22)

- **Prompt Components is back to the floating-block design. This supersedes the 2026-11-16 notes "Components is now a node canvas" and "Components wiring made self-explanatory".** The wiring layer is gone: no connection dots, wires, arrowheads, "How wiring works" card, Connect in order or Remove all wires. Blocks are cards on the endless canvas, dragged anywhere, numbered by reading order (top to bottom, ties left to right), assembled into the prompt in that order. Quick starts, the library kit, frameworks and AI Build add blocks the old way. Done by restoring the `initComponentsWorkspace` code from `_rollbacks/app.js.16-11-2026-pre-components-nodes` and carrying over only what was added since (Your Blocks, the Builder Workshop gallery link). Markup and CSS reverted the same way. Drafts saved with wires still open (extra fields are ignored).
- Not loaded and not used: `static/prompt-components-node.js/.css` (the older node canvas) and `static/accounts.js`. They were left in place, not deleted.
- **One background.** Builder's canvas now uses `--canvas-well` and `--canvas-dot`, the tokens Prompt Components paints with, instead of `--bg`. Light mode is the darker `--surface-3` (kept on purpose for bright screens), dark mode is `--bg`. Checked: computed colour of both canvases is identical in light (`oklch(0.885 0.015 70)`) and dark (`oklch(0.16 0.012 70)`).
- **Parallel Execution (`parallel_exec`) and Merge (`merge_n`)**, Logic and flow group and listed as "Included" in Your Blocks. Parallel Execution defaults to 2 inputs and 2 outputs, Merge to 2 inputs, both 2 to 8 with +/- controls in the settings panel (disabled at the limits, invalid saved values corrected, wires to removed ports taken off with a notice). Counts live in node config (`inputCount`, `outputCount`). The engine is unchanged: each block registers 8 ports and the canvas shows the first n. The older Parallel Split and Merge Outputs are untouched. Full detail in `docs/prompt-builder-pro/flow-blocks.md`.
- **Parallel execution setting** above the prompt: a switch (on, Parallel Execution blocks say run at once; off, in order) and Tracks (2 to 8, the starting count for new Parallel Execution blocks). Saved as `parallel` in `prompt-builder-pro.v5`.
- "Your Blocks" interpretation: the two blocks appear there as Included entries (same types, no edit pencil). They are not user-editable custom blocks, because the Block Studio has fixed port lists. Making port counts adjustable in the studio is the next step if wanted.
- Fixes found by testing: Wire loose blocks used a fixed `in` port (dropped by the engine for custom blocks), and the Yours filter showed "No blocks match" when only included or team blocks existed.
- Cache values: Builder Pro loader, custom-blocks stylesheet and `builder-pro.css` are `20261122h`.
- Verified in headless Chromium on clean data folders, no page errors: 41 checks for the new blocks, setting and background, 9 for the reverted Components screen, 33, 20 and 19 for the studio suites, all 13 built-in templates load, showcase validator passes, Stress Lab AI still works. Not checked: installed PyWebView on Windows.
- Backups: `_rollbacks/22-11-2026-*-pre-v3.*`.

### Block Studio adjustable port counts (2026-11-22)

- Each side of a custom block is now Fixed ports or an Adjustable count (name, type, fewest 1 or more, most up to 12, starts with). Same engine as Parallel Execution and Merge: ports are generated as `in_1..in_max` / `out_1..`, the canvas shows the first n, `+`/`-` controls appear in the block's settings, wires to hidden ports are taken off with a notice. Definition field `dynamic: { inputs, outputs }`. Full detail in `docs/prompt-builder-pro/block-creation-studio.md`.
- New tokens: `{{inputs}}`, `{{outputs}}` (ports with their wiring), `{{input_count}}`, `{{output_count}}`. Starters "Parallel tracks" and "Merge" are the editable versions of the built-in blocks. A team coordinator keeps fixed outputs.
- `builder-pro.js`: every adjustable side carries its own `key`, `min`, `max`, `def` (`dynamic` on the registered block, `sideCount`, `clampCount(v, fallback, min, max)`), so built-in blocks use 2 to 8 and custom blocks use their own range.
- The Fixed/Adjustable switch lives in its own bar (`#pbp-st-inputs-mode`, `#pbp-st-outputs-mode`) above each ports list, so the rows keep their positions.
- Cache value is `20261122j`. Verified: 37 new checks plus 19, 20, 33, 41 and 9 from earlier suites, all 13 templates load, Stress Lab AI still works, no page errors. Not checked: installed PyWebView.
- Backups: `_rollbacks/22-11-2026-*-pre-dyn.*`.
- Found while working, NOT yet fixed (awaiting approval): the Settings flyout `#configPanel` has no height limit, so with its current content (about 960 px) it grows past short windows, its header and close button go off-screen and the body cannot scroll. Proposed fix in `app.css`: `max-height: 100vh` on `#configPanel` and `min-height: 0` on `.config-panel-body`.


## Template block in the component library (2026-11-23, feature branch)

- One new Core block, **Template**, sits right after Input Template in `static/components-data.js` (icon `article`, 12 blanks: name, purpose, use when, three inputs, three sections, two rules, output). It is one library entry, not a new block type and not a new category.
- It shows in the Prompt Components library (Browse) and in Prompt Builder Pro's Component Library, because Builder Pro borrows the same `window._pcwBLOCKS` data through `PL_galleryBorrow`. No change to `builder-pro.js` or the Builder engine.
- Checked in headless Chromium: one block with label Template, category core, found by search in both libraries, the detail view shows the full text with "Add to kit", no page errors.
- `components-data.js` had no cache-bust on its script tag; `index.html` now loads it as `components-data.js?v=20261123b`. Bump that value when the file changes.
- The phone app takes this data through `scripts/build-components-data.js` in AI-App-Factory `apps/app-003-prompt-library-mobile`. Rerun it to bring the new block to the phone (not done here).
- Backup: `_rollbacks/components-data.js.23-11-2026-pre-template-block`.


## Template as a Your Block (2026-11-23, feature branch)

- Prompt Builder Pro now saves a starter **Template** Your Block once per install (`seedTemplate()` in `static/builder-pro-custom-blocks.js`, called at the end of `load()`). It is a normal `component_blocks` row (category `yours`), so it is editable and deletable, shows under Your Blocks in the Block Library, and shows in the Component Library's Your Blocks department. It has seven settings whose defaults match the Core library Template block, so the compiled text is the same skeleton.
- Not an "Included" block: Parallel Execution and Merge are `included: true` code blocks in `builder-pro.js` and only list in Builder's Your Blocks group. Template is a real saved block so it also reaches the Component Library.
- One-time flag: `PL_prefs` `builder_seed_template` plus localStorage `prompt-builder-pro.seed.template.v1`. Deleting the block does not bring it back. If the database is unreachable nothing is created and the next launch retries. A block deleted straight through the API while the localStorage cache still lists it gets re-saved by the existing cache migration in `load()`; deleting through the studio clears the cache entry, so this only affects hand-made API calls.
- Checked in headless Chromium against a fresh data folder: one row saved on first load, registered with all settings, drops on the canvas and compiles to the Template skeleton, listed in the Component Library under Your Blocks, no duplicate after reload, stays deleted after delete and reload, no page errors.
- Cache: Builder Pro loader `?v=20261123c`. Backup: `_rollbacks/builder-pro-custom-blocks.js.23-11-2026-pre-template-yours`.


## Settings panel scroll, model dropdown, twelve Block Studio starters (2026-11-23, feature branch)

- **Settings panel fix:** `#configPanel` in `static/app.css` is fixed to the bottom of the sidebar with no height cap, so on short windows its header and top rows sat off screen. It now has `max-height: 100vh` (and `100dvh`) and `.config-panel-body` has `min-height: 0`, so the header stays visible and the body scrolls. Checked at 1100 x 560: panel top is 0.
- **Model dropdown:** the Model row is now a `<select id="configModelSelect">` plus the original `#configModelInput`, which stays the saved value (the Save handler is unchanged). The select lists "Default (x)", a built-in shortlist per provider (`_CONFIG_MODELS` in `app.js`), the saved model if it is not in the list, and "Other model name…" which reveals the text field. Azure OpenAI and custom providers have no list and keep the text field only.
- **Refresh list** (button in the Model row) asks the provider for its current models with the same direct browser fetch transport as `callAI` (`_aiFetch`): OpenAI, Anthropic, Gemini, OpenRouter, Mistral, Groq, DeepSeek, xAI, Cohere. Perplexity has no list endpoint and keeps the shortlist. The result is cached in localStorage `pl_models_<provider>`; a saved model missing from a fetched list is marked "(no longer listed)". Needs a key in the field or saved (OpenRouter needs none).
- **Verified:** dropdown, custom option, no-key message, provider switch and a refresh against a mocked response (retired model marked). **Not verified:** real provider list calls, nothing was run against a live key. The shortlists are static and will go stale, Refresh list is the source of truth.
- **Block Studio starters:** `STARTERS` in `static/builder-pro-custom-blocks.js` went from 6 to 12 tiles (three rows of four). New: **Splitter** (1 to 2 inputs, 1 to 12 outputs, "Split by" setting), **Router** (Request in and Rules, 2 to 8 routes, "If no match" setting), **Summariser**, **Rewriter**, **Extractor** (JSON Data output plus Gaps), **Comparer** (2 to 8 options in, Comparison and Recommendation out). All standard blocks, no schema or engine change. Checked in headless Chromium: each loads, preview and compiled text render, the only check shown is the empty name.
- Cache: `app.js?v=32423549`, `app.css?v=f2729def` (update_hash.py), Builder Pro loader `?v=20261123d`.
- Backups: `_rollbacks/<file> v-pre-model-dropdown-and-starters.<ext>` for app.js, app.css, index.html, builder-pro-custom-blocks.js and .css.
- The local branch was 13 commits behind origin when this started, so it was fast-forwarded first.

## Skill Foundry workspace and favourites fix (2026-11-23, branch feature/prompt-stress-lab)

- **Skill Foundry** is a new self-contained workspace in the launcher's Build list (`openSkillFoundryWorkspace`, root `#skillFoundryWorkspace`, no Pro gate). It is the manual Skill Builder (from the standalone `skill-foundry.html`) moved into the app: create a skill, add files and folders, write `SKILL.md`, export a ZIP with the skill folder inside. Starter folders are `references`, `resources`, `examples`, `templates`.
- **Files:** `static/skill-foundry.js` (interface, storage, ZIP export and import, Markdown backup), `static/skill-foundry-review.js` (reviewer, no DOM), `static/skill-foundry.css` (every rule under `#skillFoundryWorkspace`, `app.css` tokens only). `index.html` holds only a stylesheet link, the launcher card and two names in the existing loader list. `app.js` only gained `'#skillFoundryWorkspace'` in `_escapeToLibrary()`. Cache busting is by hand: `?v=20261123a` in `index.html` (stylesheet link and the loader line, which also covers `workspace-registry.js`). `update_hash.py` does not touch these files.
- **Reviewer:** offline rules are plain data (`PATTERN_RULES` and `FILE_RULES` in `skill-foundry-review.js`) and run over every file, line by line. Security: instruction override, role swap, hiding actions from the user, API keys and private keys (masked in the panel), credentials, download and run, destructive commands, dynamic exec, credential files, `.env`, capture hosts, plain http, external urls, skipping confirmation, invisible characters, encoded blocks, hidden HTML comments, bundled scripts, `allowed-tools` wildcards. Weaknesses: frontmatter, name format and length, description placeholder, short or without a trigger, starter text left, thin body, no steps, no output format, no missing-input guidance, vague wording, shouting, very long SKILL.md, broken references, orphan files, empty and huge files. It runs live while typing. Export is blocked on invalid frontmatter and asks for confirmation when any high priority finding exists.
- **AI review** is optional and additional. It goes through `window.PL_ai` only (no key read in the workspace), asks before sending, wraps the skill as untrusted data, and shows an error while the offline results stay. The button is disabled with no key. Skill text goes to the user's chosen provider, which the confirmation says.
- **Storage:** skills live in localStorage (`skill-foundry.v1`) and in the `settings` table under key `skill_foundry` through new routes `GET` and `POST /api/skill-foundry` in `app.py` (whole JSON string, 8 MB cap, must parse as an object). The newer copy wins on start. No schema change. A failed save shows a visible state in the header.
- **Backups are Markdown** (`DD-MM-YYYY-skill-foundry-backup.md`): marker comment, one `## Skill:` section per skill with JSON-quoted slug, name, description and created, then `### Folder:` and `### File:` headings with each file in a code fence longer than any backtick run inside it. Restore adds skills, never overwrites, and makes export folder names unique. Old JSON backups can still be imported (kept deliberately for backups made in the standalone tool). ZIP import skips binary files, refuses unsafe paths, and caps entries and size.
- **Workspace picker favourites fix:** favourites were stored only in localStorage (`pl.ws.org.v1`), which the desktop WebView can reset on close, so they vanished on reopen. `static/workspace-registry.js` now mirrors the favourites list to the database through `PL_prefs` key `ws_favs` and reads it back on start (the database copy wins, a device-only list is pushed up once). Folders, tags and categories in the same store are still localStorage only and have the same weakness.
- **Verified (scripted Playwright, headless Chromium, disposable data folder):** favourites survive a localStorage wipe plus reload and stay removed once removed; Skill Foundry opens from the launcher card, creates and edits a skill, shows live findings, exports a ZIP that opens with a standard unzip tool, makes a Markdown backup, restores it and re-imports the ZIP with files identical, survives a localStorage wipe through the database copy, handles AI success, AI failure and no key, and closes on Escape. `node --check` passes for `app.js` and the new files, `python3 -m py_compile app.py` passes, `grep -c "<script" static/index.html` is 11.
- **Not verified:** installed PyWebView (the Save As bridge path), a real AI provider call, dark theme and narrow window appearance. The pre-existing console error "Cannot set property compilePrompt of #<Object> which has only a getter" appears on every page load, comes from Builder Pro files this work did not touch, and was not investigated.
- Backups taken before editing are in `_rollbacks/` (`index.23-11-2026-pre-skillfoundry.html`, `app.23-11-2026-pre-skillfoundry.js`, `workspace-registry.23-11-2026-pre-favs-db.js`).

## 2026-11-24 stale Skill Foundry files after the 23 Nov commit

- **Cause:** commit `a2bed67` changed `workspace-registry.js`, `skill-foundry.js`, `skill-foundry-review.js` and `skill-foundry.css` but left their hand-set `?v=20261123a` unchanged, so a client holding the old URL kept the old files. `update_hash.py` only covers `app.js`, `app.css` and the randomiser files, so these hand-set values are never refreshed for you.
- **Fix:** both places in `static/index.html` (the `skill-foundry.css` link and the inline loader line ending in `skill-foundry.js`) are now `?v=20261124a`. Backup: `_rollbacks/index.24-11-2026-pre-cache-bump.html`. `grep -c "<script"` is still 11.
- **Rule for next time:** whenever a file loaded with a hand-set `?v=` changes, bump that value in `index.html` in the same change. Other hand-set values currently live: `20261123d` (four builder-pro scripts), `20261122j` (builder-pro css), `20261123b` (components-data), `20261122a` (gauntlet-suite). `forge-frameworks.js`, `xray-views.js` and `qrcode.min.js` carry no `?v=` at all.
- **Where the work lives:** all of the above is on branch `prompt-builder-templates` (open PR #76 into `main`, not merged). A copy of the app that runs `main`, or has not pulled that branch, will not show any of it.

## Custom AI provider (2026-12-08, branch claude/project-thread-kc2sjt)

- Settings, Add another provider makes a custom provider tab (for example APInex). Its fields: key, service address (base, usually ending in /v1; the app adds /chat/completions, /messages or /models), request format (OpenAI or Anthropic compatible), model (Refresh list asks the service's /models).
- Test connection (every provider) sends one short message with the unsaved form values through `callAI(..., { provider, key, model, baseUrl, format })` and shows the service's own status and error text, plus the address used for custom providers.
- Custom providers call the service through `POST /api/ai/relay` in `app.py` (loopback only, refuses a foreign Origin, forwards only auth and content headers, logs nothing), so WebView cross-site rules can't hide errors. Azure OpenAI keeps its old full-URL path, unchanged.
- Storage: same as other providers. Key in settings `ai_apikey_<slug>` plus localStorage; address `ai_baseurl_<slug>`; new format setting `ai_format_<slug>` (`/api/settings/ai-formats`, localStorage `pl_api_format_<slug>`). No schema change, no new dependency (urllib).
- Checks: `tests/custom-provider` (unittest for the relay, jsdom click-through). Not yet run on Windows.
- Remove (same branch): custom tabs show "Remove <name>" under Add another provider. Confirm, then `DELETE /api/settings/ai-providers/<slug>` clears its key, address, format and model; if it was active, the AI tools go back to OpenAI. Built-in providers can't be removed (404). Saving a custom provider with a key but no address keeps the key but doesn't make it the active provider (that was the "add an endpoint" dead end).

## Meta Prompt Architect (2026-12-03)

Resulting state:

- **Branch and base:** built on branch `Meta-Engine`, copied from `stress-lab-prompt-builder-combined` (head of open PR 84, 97 commits ahead of `main`) because GitHub `main` (24 Nov 2026) was older. A first version on a `main` base is draft PR 85 on `claude/eloquent-franklin-57v2gk`. On this base the loader line sits after the Skill Foundry loader, and the stylesheet link after `context-pack-builder.css`. Merge it after PR 84, or it will not show on a copy that lacks the stress-lab work.

- **What it is:** a Pro workspace, launcher card in the Build group ("Meta Prompt Architect", icon `architecture`), opened by `window.openMetaArchitectWorkspace`. A prompt studio that makes four kinds of prompt: meta (writes prompts), modular, framework and system. Eugene asked for it on 2026-12-03 as a new tool. It is separate from the older "Meta Prompting" workspace (`#metaPromptingWorkspace`) and shares no code with it. The old memory line "Meta Prompting: Removed" is stale: that workspace is live, and this new one is its own thing.
- **Design brief:** advanced underneath, but simple enough for a coworker or a parent to use. Easy mode (default) is three steps: pick a starting point, fill in the blanks, copy the prompt. Advanced mode (header switch, remembered) adds blank definitions, "only include when" rules, choices (routing) and output options. UI words are plain: Block, Blank, Path. Do not add jargon to Easy mode.
- **Files (all new, none inside `app.js`):**
  - `static/meta-architect-engine.js`: pure logic, no DOM. `window.PLMeta`. Project model, compile, checks, framework and starter conversion, stacking, rename, prune, `variableMeta`.
  - `static/meta-architect-data.js`: `window.PLMetaData` with 14 starters (5 meta, 3 modular, 5 system, 1 framework) and 32 ready made blocks. Data only.
  - `static/meta-architect.js`: the interface. `window.openMetaArchitectWorkspace`, `window.PL_closeMetaArchitect`, `window.__mpa` (tests).
  - `static/meta-architect.css`: every rule under `#metaArchitectWorkspace`, `mpa-` prefix, `app.css` tokens only, no hex, no blur.
  - `tests/meta-architect/engine.test.js`: `node tests/meta-architect/engine.test.js` (21 checks).
- **Edits to existing files:** `index.html` (one stylesheet link, one launcher card, one loader line for the three scripts), `app.js` (`'#metaArchitectWorkspace'` in `_escapeToLibrary()`), `workspace-registry.js` (`openMetaArchitectWorkspace` seed: category Build, tags Workflow and Quality). The root element is created by the script, like Context Pack Builder. Backups are in `_rollbacks/` with the suffix `03-12-2026-pre-meta-architect`.
- **How a prompt is built:** a project is a stack of blocks (types: role, goal, context, audience, input, steps, rules, never, tone, format, examples, checks, ask, metaspec, text, plus one router block). Blanks are `{{name}}` or `{{name|default}}`, detected automatically and listed in "Fill in the blanks". Show or hide text uses `{{#if name}}...{{else}}...{{/if}}`, `{{#if name is value}}`, `{{#if not name}}`, nesting allowed. A block can also carry an "only include when" rule. Blank mode "Fill in my answers" substitutes answers and leaves empty blanks as `{{name}}`; "Keep blanks for later" keeps every blank so the prompt is reusable. Layouts: Markdown headings, XML tags, plain capitals. Meta prompts add an opening line and a "Your reply" section (worded without real braces so the library does not detect false variables).
- **Routing (choices):** one router block per project, switched on in Advanced. Two modes. Runtime: the compiled prompt tells the AI to pick one path, each path has "use this when" and "then do this", optional blocks that belong only to that path, a fallback, and an optional "say which path you chose" line. Variable: a choice blank decides, and only the matching path's text and blocks are written into the prompt.
- **Other behaviour:** undo (50 snapshots, typing coalesced), drag handle plus arrow buttons to reorder, stack a starter onto the current project, "My blocks" kept in localStorage, add blocks from library prompts (`PL_libraryBridge.getState().prompts`) and the Context Bank (`PL_ctxList`), framework picker over `window.PL_FORGE_FRAMEWORKS` (every Forge framework becomes blocks and blanks), export and import project JSON (schema `prompt-library-meta-architect`), copy, download through `PL_saveBlob`, save to library via `PL_libraryBridge.api('/prompts')` with `variable_meta` mapped to the app's own types. "Help me write this" on a block calls `PL_ai.ask` and only shows when a key is set. Checks panel gives plain language fixes, looks and tips.
- **Storage:** localStorage `meta-architect.v1` only (projects, My blocks, mode, first run note). No schema change, no new dependency, no network call of its own.
- **Cache:** the three scripts and the stylesheet carry a hand set `?v=20261203a` in `index.html`. `update_hash.py` does not touch them. Bump it whenever one changes.
- **Checked (scripted Chromium against Flask with a disposable HOME):** 52 of 52 end to end checks: launcher card, start screen, all four kinds, fill and keep blanks, new blank typed into a block, focus kept while typing, switches, move, delete, undo, drag and drop, Advanced panels, rename a blank everywhere, block conditions, route edit, add and delete path, variable routing, save to library (row appeared in `/api/prompts`), copy to clipboard, framework search and conversion, stack, picker, reload persistence, help dialog, Escape behaviour, import, and no horizontal overflow at 1100px and 390px. Engine: 21 of 21. Two real bugs were found and fixed on the way: a draggable `<button>` never starts a drag in Chromium (the grip is now a `<span>`), and a state class reused the name of the file input utility class so gated blocks vanished.
- **Not checked:** the real WebView2 window on Windows, a physical touch screen, and "Help me write this" against a live AI provider (the call path is written but was not run with a key).
- **Rules for this workspace:** keep the engine free of DOM, keep new copy in plain language with UK English and no dashes, add new starters to `meta-architect-data.js` and run the engine test (it checks every starter compiles, round trips and has no dash punctuation).

## Motion and UX pass: library list, prompt editor, Builder Pro (2026-12-29, branch claude/project-thread-ebercc)
- **Scope:** motion and people's needs only. Colours, fonts and layout are unchanged (the app is still the beige and teal look; Quiet Ink is not applied).
- **Library list:** cards rise in (first six, 40ms apart, 220ms) only when the view changes (`staggerCardsOnViewChange` in `renderPrompts`), never on a favourite, edit or search re-render. Row press shows as colour. Row actions no longer lift on hover, have a 36 by 40px hit area and Delete sits apart behind a divider.
- **Delete is now undoable:** `deletePromptById` removes the prompt from the list at once, shows `toastUndo` for 6s and only calls DELETE after 6.2s. No `confirm()` any more on the desktop path (the vault path still confirms). Quitting inside the window keeps the prompt. A reload inside the window (any `loadPrompts`) brings it back.
- **Editor (`#promptModal`):** `#promptForm` is `novalidate`. Empty title or prompt text now flags the field in place (`flagInvalid`, red edge, 360ms shake, message beside it, focus) instead of a toast or the browser bubble. Description is labelled Optional (it was starred but never required). Preview empty text explains blanks. Open 220ms, leave 150ms.
- **Builder Pro:** buttons no longer overshoot (`--btn-spring` scoped to the workspace), library rows, tabs and lessons do not lift on hover. Copy button cross-fades "Copy prompt" and "Copied" in one grid cell (no width jump) and the icon pops to a tick. A preview part whose text just changed glows once (`data-fresh`, at most 2 parts, at most once per 1.2s).
- **Cache:** `app.js` and `app.css` through `update_hash.py`; Builder Pro files `?v=20261229a` in both places in `index.html`.
- **Checked:** scripted Chromium before and after at 1440 by 900 against a seeded disposable data folder. Not checked: real WebView2, touch, reduced motion in a real OS setting (rules are written, not run).
- **Design pass (charles-design-laws, same day):** library row Copy is the one labelled action and first, Delete last; select box moved to the gutter so text aligns; meta icon hidden. Editor: Description moved below the prompt block (after Prompt, before Categories), caption under the heading hidden, tool buttons divided from Close. All CSS at the end of `app.css`, markup in `index.html`/`renderPromptCard`.
- **Builder Pro design pass (charles-design-laws):** the five prompt settings (Sample values, Keep blocks in copy, Follow wire order, Parallel execution, Tracks) sit behind one closed `Options` row (`<details id="pbp-options">`) under the format tabs, so the prompt starts higher. `Create block` is no longer an accent button, leaving Copy prompt as the one accent. Builder cache `?v=20261229b`.

## Prompt editor workbench (2026-12-29, branch claude/project-thread-hmeoxo, built on PR 95)
- **Structure:** `#promptModal` is now one fixed size (1180 by 780 max) with a head (title as a large input, optional description under it), a write column (System prompt / Conversation tabs, Insert buttons for Components, Context, Snippets, the prompt and live preview, a Blanks strip) and a right rail of details (Folder, Agent, Categories, Tags, Colour, then the closed More section for Chain, Rating and notes, Score, Tokens). Footer says what to do next (`#peNext`), shows Ctrl Enter to save, Cancel and the save button.
- **Panels:** Components, Context, Snippets, Variables and the fill preview now live inside `.pe-layout` and slide over the rail (220ms in, 150ms out, no opacity fade so the rail does not show through). The editor no longer changes width or squeezes when one opens. Opening a tool focuses its search box.
- **New JS (app.js, near `updateEditorPreview`):** `_peSync` renders blank chips (click opens the blanks panel) and the footer cue. Ctrl or Cmd Enter saves, Esc closes the open panel first then the editor (skipped inside the tag input). All ids are unchanged, so existing handlers still bind.
- **No dragging exists in this editor.** The only drag and drop is in the Prompt Components workspace (`pcw-*`), and Builder Pro's canvas. The `#promptContent.drag-over` CSS is a leftover.
- **CSS:** appended blocks headed "PROMPT EDITOR WORKBENCH" and "Editor tweaks" at the end of `app.css`, all under `#promptModal`. Colours and fonts are still the beige and teal look; the structure carries over to Quiet Ink.
- **Checked:** scripted Chromium at 1440 by 900 against a disposable data folder: create, edit, validation, Ctrl Enter, Esc order, blank chips, all four panels, no console errors. Not checked: real WebView2, narrow windows below 900px (single column fallback is written, not looked at).
## Library workspace (desk view), 2026-12-29
- **What:** the centre library is now a "desk" by default: cards on a recessed tray with a category colour band, title, the prompt's own first lines (blanks picked out), meta, and actions that rise into the footer on hover or focus. List and grid views stay (third toggle button, `pl.libMode` in localStorage). Edits in `app.js` are hooks only; the logic is in `static/library-workspace.js` (loaded by the inline loader in `index.html`, hand cache bust `?v=20261229c`, `update_hash.py` does not touch it). Styles are the last block in `app.css`.
- **Collection rail** (`#lwRail`, `lw-` prefix): All plus the top nine categories with counts and a hue per name, an ink pill that slides between chips. Uses `setFilterPill`/`clearFilterPill` through `window.PL_ctx`. Hidden outside desk view, outside the Library view and while searching.
- **Focus and dock:** selecting a card sets `.has-focus` (others recede), the card steps forward, and `body.detail-open` pads `#content` so the detail panel docks beside the desk (1100px and wider). Arrow keys move between cards by position, Enter opens, Escape closes. The card Copy button reads Fill when the prompt has blanks (it opens the detail panel to fill them).
- **Motion:** View Transitions API (`PL_LW.vt`) around view toggle, sort, rail click and panel dock, so cards glide; first 36 cards get transition names; skipped under reduced motion or when unsupported. Copy gives a ring and a Copied badge (`lw-copied`).
- **Contract with the editor:** nothing here touches `#promptModal`. Edit still calls `window.PL_editPrompt(id)`. The detail panel is unchanged.
- **Checked:** scripted Chromium, 480 seeded prompts: 22 of 22 checks (rail filter 193ms, arrows, Enter, Escape, three views, search, delete and undo, sort, reduced motion), plus meta-architect (21), combine and exports tests. `tests/builder-showcases/validate.js` fails as on main (PR 90). Not checked: real WebView2, touch.
- **Editor opens from the focused card and returns to it (2026-12-29, PR 96):** `_peOriginFromCard(id)` in app.js sets `#promptModalWrap` transform-origin to the card centre and adds `from-card` on `#promptModal`; `closePromptModal` now adds `leaving` for 160ms, then focuses the card again. New prompts and reduced motion get the plain open. Keyframes `pe-rise`, `pe-grow`, `pe-return` at the end of app.css (the earlier `.active` transition never ran because the overlay changes display, so the editor had no open animation before). Finding for the library thread: while a card is focused, the detail panel covers the header New prompt button.
- **Workshop pass on the editor (2026-12-29, PR 96):** a stage strip (Idea, Build, Blanks, Check, File) in the editor head shows what is done (filled circle), the live score and blank count, follows focus with a sliding mark, and each stage is a click target (`_peStages`, `_peStageAt`). Empty bench shows Start from chips (component, snippet, blank). `+ Blank` in the Blanks strip inserts `{{blank}}` with the word selected (`_peInsertBlank`). The old closed "More" section is gone: the rail has tabs File, Score, Tokens, Chain, Notes (`switchEditorTab` now defaults to `file`, premium-locked classes dropped from these tabs). A ghost of the chosen material flies in a 340ms arc to the prompt (`_peGhost`, skipped for reduced motion). Every control kept. Checked with scripted Chromium (22 workshop checks, 13 editor checks, joined library flow). Colours and fonts unchanged.

## Editor lag fix (2026-12-30)
Cause: opening the Components panel built about 15,000 tiles (one listener each, `indexOf` per tile) and laid them all out. Same cost on main, so not the redesign; the panel just made it easy to hit. Fix in `static/app.js` `_compPanelRender` and `static/app.css`: 48 tiles per category with a "Show all N" button (search still covers every block), one delegated click listener, a Map for indexes, and `content-visibility: auto` on `.cp-cat-section` and `.pcw-block-tile` inside `#promptModal`. Components panel first paint at 6x CPU slowdown: 28.4 s to 0.66 s (main 24.1 s). Typing and editor open were already cheap (about 12 ms per keystroke, about 0.75 s open).
Test gap closed (2026-12-30): `tests/randomiser` hung because the first launch licence screen left `#app` inert, so clicks waited out their 30 s timeouts. The test now clears the gate after load; 10 run, 9 pass, 1 skipped (phone copy check needs `PHONE_ASSETS`). Same hang on main, nothing from the editor work. Custom provider (9) and nearby desktop (12) pass. Nearby harness hardcodes port 5101, so stop other servers on it first. `jsdom-check.js` not run (jsdom not installed).

## Right panel redesign, 2026-12-30 (Use panel, branch claude/project-thread-liddtp, on top of PR 96)

`#detailPanel` is now a "Use" panel. Every previous control is kept, same ids.
- Header: Favourite, Edit, and a More menu (`#panelMoreMenu`: Fork, Save to board, Duplicate, Combine, Export JSON, Export Markdown, Delete). Tabs: Use, Notes, Chain, History (lock icons hidden).
- Use tab order: title and description (2 line clamp), Fill the blanks (numbered flat rows, progress count and bar), Template (`#detailTemplate`, folded when the prompt has blanks, open when it has none), one line of facts.
- Result dock (`.use-dock`, outside the scroll area, hidden on other tabs): collapsed Result strip (`#varPreviewWrap`, toggle `#varPreviewToggle`) and the single Copy button `#copyToClipboardBtn`. Label follows fill state ("Copy with N blanks open", "Copy filled prompt", "Copy prompt"), Ctrl+Enter copies, button shows "Copied" for 1.4 s. `#varCopyFilledBtn` is gone.
- Code: helpers `_setCopyLabel`, `_flashCopied`, `_closePanelMore`, `_initPanelMore` sit next to `switchDetailTab` in app.js. CSS is the "USE PANEL" block at the end of app.css. Dice and deck controls are untouched inside `.var-field-body`.
- Not measured on Windows. Cloud checks: 12 variables, none, 39 sections, 1000 px and 1440 px wide, no console errors.
## 2026-12-30 Dice landing pose (vartypes-3d.js)
- `facing()` now views the landed die from above (TARGET y +0.38) and turns it by YAW (-0.5 rad) about the face's own vertical edge, so a d6 shows top and one side instead of a flat square. Every roll style in dice-rolls.js uses `facing()`, so all pick it up.
- vartypes-3d.js is shared byte for byte with the phone: the phone copy (AI-App-Factory, app-003 assets/vartypes-3d.js) needs the same two edits before `tests/randomiser` test 8 passes with PHONE_ASSETS set. Phone repo not touched.
- Checked: tests/randomiser 10 run, 9 pass, 1 skipped (phone drift). 6 dice at 4x CPU throttle: median frame 16.7 ms.
- Same day, second pass (vartypes-3d.js): faces use a shared soft gradient (`#vd3-g`, defs injected after the style tag), stronger shade and highlight in `relight()`, radial contact shadow. The dealt card now presses, arcs up tilting, flips at the peak, drops with a squash and settles (DEAL = 1200 ms) with a shadow element `.vc-ds` under it. Keep the peak lift at or below 19 px or the table clips the card. Phone copy still needs the same file.
- Third pass (2026-12-30): the d6 is now drawn with WebGL (ray marched rounded cube, `glInit`, `glPaint` in vartypes-3d.js). One shared context renders every die and copies into a per-die canvas `.vd3-gl`. The DOM faces stay (hidden by `.vd3-gl-on`) because they carry the pose (cube CSS matrix), the winning face (`.win`) and the face text, which `glSheet` reads into a texture. No WebGL, or frames costing over 11 ms (software GL), step down to half size and then fall back to the flat DOM faces. Die row is about 60 px shorter (`dims()` and first-row margin). Card backs have a crosshatch and diamond, faces corner diamonds. Test headless with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. Phone copy needs the same file.
## Slim sidebar and Settings page (2026-12-30, branch claude/project-thread-sd7arw, built on claude/project-thread-hmeoxo)
- **Sidebar now:** brand, Library, Favourites, Workspaces, Library sources (`#vaultSwitcherSection`), the Folders and Tags organiser (`#wssPrompts`, Categories dropped: the library rail shows them), and one footer row `#settingsBtn` (Ctrl+,). Analytics and Prompt Board rows are gone (Board is in the workspace picker, analytics is in Settings). The workspace switcher button and the 43 row workspace list are no longer mounted: `workspace-sidebar.js` mounts only the organiser, and its list code is dead and can be deleted.
- **Settings:** `#settingsWorkspace` in `index.html` inside `<main>` (absolute, so the sidebar stays), `static/settings.js` and `static/settings.css` (prefix `st-`, loaded through the inline loader list, `?v=20261230a`, bump by hand). Sections: AI provider, Appearance, Licence, Library data, Phone, Help. Controls kept their ids and moved in place, so app.js handlers are unchanged: `#configPanel` (now the AI pane, no flyout), `#licenceStatus` and its ids, `#importBtn`, `#exportBtn`, `#themeToggleBtn`, `#phoneShareBtn`, `#tourBtn`. `randomiser-motion.js` injects Randomiser motion and Card shuffle style into `#stMotionSlot` (Appearance), not the API panel.
- **Licence:** same ids, same activation and `#activationGate` untouched. The sidebar collapse behaviour and `#licenceBtn` were removed from app.js. Tour steps for Export and Licence now point at `#settingsBtn`; the folders and tags steps point at `#wssPrompts` and `.lw-rail`.
- **Hooks:** app.js listens for `pl:settings-section` (detail `ai`) to run `loadConfigSettings`; `window.PL_openAnalytics` added; `#settingsWorkspace` is in `_escapeToLibrary`. Settings closes on any sidebar click, Esc, or the X. Opening clears the sidebar's active row and close restores it.
- **Tests changed:** `tests/randomiser` looks for the motion buttons under `#settingsWorkspace`; `tests/custom-provider/jsdom-check.js` clicks `#settingsBtn` (not run: no jsdom here).
- **Checked:** scripted Chromium 1440x900 and 390x844, no console errors; Ctrl+, , Esc, nav click, theme toggle, motion buttons present; `tests/randomiser` 10 pass, 1 skipped. Sidebar went from 32 visible controls and 345 elements to 9 and 75 (empty library). Not checked: the real Windows app, licence activation with a real key, Usage analytics with a licensed key.

## Combined branch state (2026-12-30)
`claude/project-thread-hmeoxo` now holds PRs 95, 96, 97, 98 (animation skills), 99 (Use panel), 100 (dice and card), 101 (slim sidebar and Settings). Rollback point before PRs 98 to 101: commit 9956d7e. Checked together: docked Use panel beside the slim sidebar, dice and deck rows inside the panel, Settings over an open card, first launch gate, lag fix still holds. Ctrl+, does nothing while the editor is open (editor stays on top).
Use panel follow-ups (2026-12-30): blanks in the Use panel now follow the prompt (`detectVariables` in app.js). `detectVariables` no longer sorts A to Z (that sort dated from v1): every screen, the editor chips included, now lists blanks in prompt order; `variablesInOrder` was folded into it. Using a dice, deck or drum field scrolls it into view above the Result bar (smooth, instant for reduced motion). `static/vartypes-3d.js` left alone, it is shared byte for byte with the phone.

## Living colour theme (2026-12-30, branch claude/project-thread-liddtp, on top of newest-update)
Eugene picked "Living colour" from three mock-ups. Beige and teal are gone: the `:root` and dark tokens in `static/app.css` are now Quiet Ink v2 (white or near black surfaces, violet 277 accent, Quiet Ink neutrals at hue 265).
- **Both sidebars take the open prompt's category colour.** One hue, `--lc`, is set on `#sidebar` and `#detailPanel` only (not the root, so a colour change does not restyle the page). Lightness and chroma are fixed in `static/living-colour.css`, so text contrast holds for any hue. No prompt open, or no category, means violet 277.
- **Files:** `static/living-colour.css`, `static/living-colour.js` (`window.PL_LC.open(p)` and `close()`, called from `renderDetailPanel` and `closeDetailPanel`). Both have a hand set `?v=` in `index.html`: bump it when either changes.
- **Category hues:** `hue()` in `library-workspace.js` gives each category the first free of 12 strong hues and stores it in localStorage `pl.catHues`. Hues 40 to 85 are left out because they turn brown when dark.
- **Motion (Web Animations API, transform and opacity only, off with reduced motion):** colour wipes in from the side of the card you opened, title and first fields settle, the sidebar marker glides, the blank you are on lights up in the result, a filled word lands.
- **New tokens:** `--accent-fill` and `--on-accent` for filled buttons, `--scrim` for every dialog veil. Veils used `--ink`, which turned them pale grey in dark mode.
- **Contrast measured on 120 hues, light and dark:** lowest pair in use is 4.88:1.
- **Checked in Chromium:** 56 workspace openers in light and dark with no page errors, 1000 px and 1440 px, reduced motion, tests/randomiser (9 pass, 1 skipped), combine, exports, meta-architect. builder-showcases passes once merged with newest-update. With 600 prompts at 4x CPU throttle the worst frame on a prompt switch is about 20 ms longer than before (about 125 against 100). Not checked in the real Windows app.
- **Dark mode die:** `.vd3-cell` gets light tokens in `living-colour.css`, so the WebGL cube is white on a dark table. `vartypes-3d.js` untouched.
- **Left alone:** page templates that Prompt Pack Builder, Book Builder and Workflow Studio export still use the old colours. `vartypes-3d.js` must stay equal to the phone copy.

## Ship-readiness fix pack (2026-12-13, branch claude/project-thread-l3tctr)

- **Builder Pro showcases repaired.** Commit `01b52ab` (components data expansion, 641 blocks in each of 24 categories) moved 934 records out of their old category, so 8 of 19 showcases lost blocks (for example Uncertainty Disclosure left `meta`). `builder-pro-showcases.js` now names each record by its current category. `findRecord` is exact category and label only, on purpose: a moved record must fail the validator, not quietly pick another copy (labels repeat across categories, for example Bug Report Template in core and coding). Three records switched to a copy in another category to keep the 3 category rule: Uncertainty Disclosure (guardrails) in meta-prompt-factory, Bug Report Template (coding) in template-foundry, Data Quality Audit (analysis) in template-fill-desk. Builder Pro loader `?v=20261213b`.
- **Validator now sees what the app sees.** The app's library is the inline `var BLOCKS = [` list in `app.js` first, then `components-data.js`, with duplicate text in a category dropped (first wins). So where both define the same category and label with different text, the inline text is what users get. `tests/builder-showcases/validate.js` now builds that same merged list. Doing so exposed 13 showcase blocks (Report Structure, Checklist, Persona, Assumption Audit, Empathy Response, Content Brief, Hook Generator) that showed unfilled blanks in the running app, because their fills were written for the `components-data.js` wording. Fills for the inline wording were added. 19 of 19 pass, and the running page shows no missing blocks and no unfilled blanks.
- **Randomiser test works again.** It predated the first launch licence screen, which makes `#app` inert on a fresh data folder, so every click failed. `open()` waits for the screen, lifts it and asserts the app is no longer inert (prints a note if the screen never opened). 10 of 10 pass with `PHONE_ASSETS` set, including the phone match (main already has the phone's `vartypes-3d.js` from PR 89).
- **Rule:** after any change to `static/components-data.js`, run `node tests/builder-showcases/validate.js`. Showcases name records by category and label.
- **Running Python tests in a cloud session:** `pip install playwright==1.63.0` in a venv and set `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`.
- Backups: `_rollbacks/*13-12-2026-pre-*`.
## Telegram Mini App, phase 1 (added 2026-12-21)

- A separate static app in `telegram-mini-app/` (own folder, not part of the desktop build, no new dependency, no schema change). Phone-first library for Telegram users: browse, search, save, fill `[[blanks]]`, copy, add and edit.
- Storage: DeviceStorage with localStorage fallback, mirrored to Telegram CloudStorage in 4000 character parts (`lib_0..lib_n`, index `lib_idx` written last). Export and import use the Prompt Library Pro shape (`{prompts:[...]}`, plus our `uid`), so a Mini App backup imports into the desktop `/api/import`. Markdown import mirrors the desktop parser.
- Phase 2 hook: `PLBackup.provider` in `js/store.js`. Serverless is waitlisted. No bot token anywhere in the code.
- Published by `.github/workflows/telegram-mini-app-pages.yml` (GitHub Pages, source set to GitHub Actions by hand). Address: `https://funben12.github.io/Prompt-Library-Update/`.
- Checked: `node tests/core.test.js` (10) and `node tests/e2e.js` (18, Chromium with a Telegram stand in). Not checked in real Telegram on iOS or Android.
- Third pass (2026-12-30): the d6 is now drawn with WebGL (ray marched rounded cube, `glInit`, `glPaint` in vartypes-3d.js). One shared context renders every die and copies into a per-die canvas `.vd3-gl`. The DOM faces stay (hidden by `.vd3-gl-on`) because they carry the pose (cube CSS matrix), the winning face (`.win`) and the face text, which `glSheet` reads into a texture. No WebGL, or frames costing over 11 ms (software GL), step down to half size and then fall back to the flat DOM faces. Die row is about 60 px shorter (`dims()` and first-row margin). Card backs have a crosshatch and diamond, faces corner diamonds. Test headless with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. Phone copy needs the same file.

## newest-update branch (2026-12-30)
`newest-update` is the branch for new work. It holds claude/project-thread-hmeoxo (PRs 95 to 101 and follow-ups: Use panel, slim sidebar and Settings, lag fix, blanks in prompt order), PR 90 (showcases 19 of 19, randomiser gate step), PRs 91 and 92 (1.0.0 release docs), PR 94 (Telegram Mini App phase 1, includes a Pages workflow file) and the rounded WebGL die from PR 102's branch. Left out on purpose: PR 93 (release/1.0.0, deletes Prompt Pack Builder, Workflow Studio, Context Pack Builder and Prompt Book Builder, so it is a release decision) and the older PRs from before December. Checks on this branch: showcases all pass, randomiser 9 pass 1 skipped (phone copy of vartypes-3d.js is not synced), custom provider, nearby, Meta Architect, combine, exports and Telegram core tests pass.
Living colour (PR 104) merged into newest-update 2026-12-30. Checks rerun on the result: no console errors in library, Use panel, Settings, editor and dice flows; Components panel under 1.1 s and typing about 14 ms at 6x slowdown.

## Workspace picker, sentence finder (2026-12-31, supersedes the card picker below)
- Eugene chose concept A ("Say it") with ideas from B after seeing three clickable concepts. `static/workspace-picker.js` and `.css` (same names, prefix `wsp`, root `#wsPickerOverlay`, stylesheet and loader `?v=20261231d`) are now the sentence finder. The card picker is archived in `_archive/workspace-picker-cards-2026-12-31/` (swap back: `git mv` both files into `static/` and keep the loader and stylesheet lines). The earlier archives `workspace-picker-2026-12-30/` and `workspace-bench-2026-12-30/` remain.
- Home: "I want to ..." sentence with a free typing field and verb chips (Write, Improve, Check, Compare, Test, Fill in, Share, Protect, Organise). A verb then a "how" shows one answer with a live preview and alternatives. Typing runs local keyword matching (`match()` in the file: names, descriptions, the verb table, synonyms), no cloud and no key; Enter opens the best match, arrows move through matches. Below: Your usuals (favourites, drag to reorder, x to unstar), Last time (recents), Your shelves (PLWS folders with their workspaces, New shelf, rename, delete; deleting a shelf never deletes workspaces).
- Browse all (button, or `B`): all 43 grouped by category, each with a star, a shelf select, and a peek panel. Filter by Everything, Favourites, a shelf or Not on a shelf. This is how shelves are filled.
- If the prompt viewer is open (`#promptViewer.active`, title read from `#pvTitle`) a strip offers six suggested actions. They only open the workspace, they do not carry the prompt text. With no prompt open the strip is absent and nothing else changes. Opening a workspace from the picker closes the viewer first (it sits at z-index 8000, so the picker is 8100).
- All data still comes from `window.PLWS`, no new keys, no schema change. Keys: `/` or `T` focus the sentence, `B` or `A` browse, Esc steps back, Ctrl+Shift+K toggles.
- Guided Paths, Share Check and saved paths in place of shelves were NOT built (Eugene has not decided). Checked in headless Chromium at 1440 and 700 px, not in the Windows app.

## Workspace picker, original improved (2026-12-30, supersedes the bench below)
- The Workspaces screen is the ORIGINAL full screen card picker again, improved: `static/workspace-picker.js` and `.css` (prefix `wsp`, root `#wsPickerOverlay`, stylesheet link `?v=20261230f`, loader line in `index.html`). The bench is archived in `_archive/workspace-bench-2026-12-30/`; to swap back, move those two files to `static/`, point the stylesheet link and the loader entry at them, and drop `workspace-picker.js`.
- Changes from the old picker: tags show only on hover (over the preview), cards are calmer (category and last opened only); Tags, Categories and Folders tabs became one filter list in the left rail (one active filter at a time, a plus button per list, new subfolder button on a folder row); starred cards sit in Favourites only and glide up there (FLIP), the star pops, cards lift on hover and press, results reflow smoothly, opening a card grows its preview over the window while the workspace opens under it.
- Round two: search always covers all workspaces (typing clears any filter, Enter opens the first hit); the left rail has quick views (All, Favourites, Recent jump to their rows), Categories open and Tags and Folders folded by default (state in `PLWS.ui('wsp.rc.<tab>')`); Recent is a compact strip; dropping any card on Favourites stars it, dropping on a favourite reorders (`PLWS.moveFav`).
- Shelves (round three): PLWS folders are shown as Shelves. Each top level shelf is its own row in the main view (cards on a shelf or in Favourites leave 'More workspaces'), an empty shelf is a drop zone, dropping a card on a shelf files it. Rail rows jump to Favourites, Recent and shelves. Keys inside the picker when no field has focus: `/` search, `F` favourites, `R` recent, `S` first shelf, `A` more workspaces, `[` and `]` previous or next section. Internal kind name stays `folder`. Plain labels: header sub line "Choose a tool to work in", search reads "Find a workspace by name or job ( / )", the left list has two headings (Jump to: Everything, Favourites, Recent, shelves; Filter by: Categories, Tags, Shelves), the sidebar Workspaces row tooltip names the Ctrl+Shift+K shortcut. Each shelf row has hover buttons for a sub shelf, rename and delete (delete asks first).
- Motion uses the Web Animations API and is skipped when the system asks for reduced motion. Dragging a card onto a folder row works whenever a folder exists. Pins, folders, tags, recents all still come from `window.PLWS`, nothing new is stored.
- Checked in headless Chromium at 1440 and 700 px: open, hover, star, filter, search, folder create and drag, open workspace, no console errors. Not checked in the real Windows app.

## Workspace bench (archived) (2026-12-30, branch claude/workspace-picker)
- The Workspaces screen is a new two column picker, not the old tile dashboard. Files: `static/workspace-bench.js` and `static/workspace-bench.css` (all ids and classes prefixed `wb`, rules under `#workspaceBench`, root built on first open). They carry a hand set `?v=` in `index.html` (stylesheet link and the loader line, `20261230c`). The old `workspace-picker.js` and `.css` are in `_archive/workspace-picker-2026-12-30/`.
- Layout: search field on top, left rail (All, Pinned, Recent, Jobs, Shelves), list grouped by job with a Pinned dock above it, detail panel on the right (preview, Open, Pin, last opened, shelf). The detail panel and icon tiles take the selected workspace's category hue (Living colour, `--lc`). Hover selects, click opens, Enter opens, Ctrl or Cmd D pins, Alt and arrows reorder pinned, Ctrl or Cmd Shift K opens from anywhere, Esc clears search then closes.
- It stores nothing itself. Catalogue, pins, shelves (PLWS folders, flat list), recents and last view (`PLWS.ui('wb.view')`) all come from `window.PLWS` in `workspace-registry.js`. It still reads the hidden launcher cards through PLWS, so `#workspacesLauncher` stays in the DOM as the catalogue and as the fallback if PLWS is missing. Do not delete it.
- Reordering pinned items needs `PLWS.moveFav(id, index)`, added by the favourites thread. Without it the dock cannot be reordered and the picker hides that hint.
- Checked in headless Chromium (light, dark, 820 px wide): open 33 to 37 ms, re-render about 6 ms for 43 workspaces, no console errors. Not checked in the real Windows app.

## Workspace favourites persistence (2026-12-30)
Cause of lost workspace organisation: `Main.py` called `webview.start()` with pywebview's default `private_mode=True`, which throws away all localStorage on every launch. Only favourites were mirrored to the database (`ui_prefs.ws_favs`, 400 ms debounce), so folders, categories, tags, assignments, recents and collapsed state vanished. Now `webview.start(private_mode=False, storage_path=<data dir>/webview)` and the registry mirrors its whole store to `ws_org`. Verified with fresh browser contexts against a real server (not on Windows WebView2). Old `ws_favs` is read once if no full copy exists. The launcher's static "My Favorites" group is still hardcoded markup, the picker rewrite owns replacing it. Other localStorage-only features (`pl_ws_recent`, `pl_ws_collapsed`, Builder Pro flows) are fixed by the private mode change but have no database copy.
## newest-update holds everything (2026-12-30)
Also merged: PR 106 (workspace picker, includes PR 105 favourites fix) on top of living colour. PR 107 (Prompt Components workbench) was merged and then reverted the same day at Eugene's request ("revert back to the old one"); the old Prompt Components screen is back unchanged. Branch claude/project-thread-xtxvs1 still holds the workbench if it is wanted again. Checked: picker, favourites in a fresh profile, editor, Use panel, dice, Settings, theme and lag timings (Components panel 0.76 s, typing 12 ms at 6x slowdown).

## Memory audit (30-12-2026)

Eugene approved all 11 fixes. Rules moved or deduplicated into CLAUDE.md, facts moved here. Backups: `_rollbacks/30-12-2026-CLAUDE-pre-memory-audit.md` and `30-12-2026-MEMORY-pre-memory-audit.md`.

- **Design state:** Eugene chose the original design system on 30-12-2026 (beige and teal on every screen, both sidebars). Living colour is removed. The change is made in the editor panel thread on `newest-update`. Quiet Ink and Living colour are not the look. Rule: do not change the design system unless he asks.
- **Price:** Eugene said the price must no longer show in the app (30-12-2026). Done on `newest-update`, see Price removed below. Rule is in CLAUDE.md.
- **Direction (5-10-2026, was in CLAUDE.md):** the account layer was fully reverted; the SQLite database and Prompt Components graph core were preserved; smoke tests focus on database integrity and graph persistence.
- **Components canvas (was in CLAUDE.md):** resizable nodes, marquee multi-select with alignment, live connection previews, reconnectable edge endpoints, a connection inspector that keeps text focus, continuous dragging across rerenders, restored node sizing, branch and convergence compilation.
- **Live workspace IDs (checked 6-10-2026, verify against the launcher):** fill, audit, diff, cost, pulse, xray, splice, generate, example, adapter, simplify, tone, translate, gauntlet, batch.
- **Stability fixes (Oct 2026):** app.py syntax repaired after database-init corruption, `app - v1.py` removed, workspace dialogs close, launcher refreshes after removal, an existing premium key restored through the licence system.
- **Phone baseline:** app-003 was v0.7.1 at the 9-10-2026 baseline.
- **Cache-bust values:** Builder Pro and Builder Pro custom blocks stylesheets, combine-prompts.css and the workspace bench stylesheet carry `?v=20261230e` (Meta Architect `20261203a`) in `static/index.html` on `newest-update`. The old values written in CLAUDE.md (`20261116k`, `20261203a`) were stale.
- **Script count:** `grep -c "<script" static/index.html` is 11 (checked 30-12-2026 on `newest-update`). History: 10 on 15-11-2026, back to 11 on 16-11-2026 when combine-prompts.js was restored.
- **Repo facts:** `Prompt Library Interface Files/` is not in this git repository and may exist only on Eugene's machine. It holds 29 screen folders. If missing, work from `static/`.
- **Not done:** the stacked "Current State" sections (2026-06-24, 07-25, 09-19, 10-06) are not archived yet.

## Colours back to the original (2026-12-30)
Living colour (PR 104) reverted on newest-update at Eugene's request ("fit with the original design system"): beige and teal tokens, fonts and theme as before. `static/living-colour.css` and `.js` were deleted by the revert commit. Undo with `git revert` of that revert commit. The workspace picker keeps its layout but its panel, tiles and selection use the app accent; only the small job dots keep a hue. Cache values for builder-pro, combine and the picker stylesheet bumped to 20261230e.

## Price removed (2026-12-30)
No price shows anywhere in the app. The plan cards in the premium dialog are gone, and a locked Pro feature now opens Settings, Licence (key field and the Buy link) through `showPremiumModal` in app.js, falling back to the small key dialog only if Settings is missing. Pro locking is unchanged. The first launch licence screen is untouched.

## Seeing the latest build on Windows (2026-12-30)
Static files are already served with no-store; the page itself (`/`) now is too, because `Main.py` runs WebView2 with a persistent profile (`private_mode=False`) so favourites and the saved theme (`promptlib.theme`, light or dark) survive restarts. Living colour stored nothing, so no saved setting can bring it back. `start.bat` runs `Main.py` from the source folder with the venv; it never launches an installed or built copy, so a copy installed with the Inno Setup installer is a separate app and will still show the old look. If port 5000 is held by an old running instance the new one takes another free port, so close old windows first. Update steps: `git fetch origin`, `git switch newest-update`, `git pull`, `.\start.bat`.

## Improved workspace picker merged (2026-12-30)
PR 109 (branch claude/project-thread-4w8laj) is in newest-update: the original-style picker (`workspace-picker.js/.css`) replaces the bench picker, which is archived in `_archive/workspace-bench-2026-12-30/`. Checked on the merged branch: original beige and teal, pins, folders, assignments and recents survive a fresh browser profile, Prompt Components opens the old screen, locked Pro opens Settings Licence with no price.

## Workspace picker round two merged (2026-12-30)
`newest-update` now holds the full picker redesign from `claude/project-thread-4w8laj`: search always covers all 43 workspaces, quick views for All, Favourites and Recent, a slim Recent strip, and drag to star, reorder or file into folders. Fix on top: tiles are draggable with no folders too (dragging to star used to need a folder). Checked in headless Chromium: search, views, drag to star, drag into folder, pins, folders and recents survive a fresh profile, beige and teal intact. Not tested in the Windows app.

## Automatic backup (2026-12-31)
On by default: every 24 hours (6, 12, 24, 72 or 168), keeps the last 10 automatic copies (3, 5, 10, 20 or 30), on this computer only. Backend in `app.py` (`run_auto_backup`, `auto_backup_start` called from `Main.py` `start_server`; checks 20 seconds after launch, then every 15 minutes). Files are `PromptLibrary_auto_<date>_<time>.db` in `Documents/PromptLibraryBackups`, or a folder chosen in Settings (`backup_folder`, must be outside `Documents/PromptLibrary`). Only automatic files are ever pruned; manual and pre-restore copies are never deleted. A copy is written as `.tmp`, integrity checked, then renamed. If the library has not changed since the last copy, nothing new is written. Disk space is checked first. Choices live in the settings table (`auto_backup`, `backup_folder`, no schema change); status lives in `auto_backup_status.json` in the data folder so writing it does not count as a library change. Restore now refuses a damaged snapshot before touching the library. UI: Settings, Library data (`static/auto-backup.js`, styles at the end of `settings.css`, loader line in `index.html` with `?v=20261231a`) plus a status strip in Backup & Restore; the snapshot list tags Automatic, Manual or Safety copy. Test: `python -m unittest discover tests/auto-backup` (11 pass). Not tested in the Windows app.

## Continue on phone, pairing and Home Screen (2026-12-31)

- A phone scans the QR, types the six digit code shown on the computer once, and is then a paired device. Paired device keys, the link token and the on/off state are kept in `settings` (`phone_devices`, `phone_token`, `phone_enabled`, no schema change), so pairing survives a restart. Code lasts 10 minutes, five wrong tries issue a new one. New code, Disconnect all and Turn off are in the Continue on phone dialog. Routes: `/pair`, `/phone/ping`, `/phone.webmanifest`, `/api/phone/{status,enable,disable,newcode,forget}` (the last five loopback only).
- A paired phone carries its key as `?k=` in the address and as cookie `plp_dev`. The `?k=` is deliberate: an iPhone Home Screen app does not share Safari's cookies, so the saved icon opens `/?k=...` through the manifest `start_url`.
- `static/phone-link.js` and `phone-link.css` (loaded from the inline bootstrap, `?v=20261231b`) run only off loopback: a "computer is not answering" screen from a ping every 8 seconds, and a one-time Add to Home Screen tip.
- Limits: a Home Screen icon opened while the PC sleeps shows the browser's own error page (no service worker on plain http). If the PC's address changes the icon breaks; the dialog shows a `hostname.local` link as a fallback (untested). Nothing is cached offline. Not yet tried on a real phone.

- 2026-12-31 repository tidy: stale root files, job runs, old blueprint, pre-v2 design pages and the old debug APK moved with git mv into `_archive/` (index in `_archive/README.md`). Nothing deleted, nothing in `static/`, `_rollbacks/`, `mac/`, `showcase/` or `telegram-mini-app/` touched. Py compile, JS check, script count 11 and the auto-backup, combine, exports, showcase and meta-architect tests pass after.

## Prompt Components simple view (2026-12-31)

- `#componentsWorkspace` now opens a three step view by default: 1 Pick parts (a shop: search, department chips, shop front with essentials and department tiles, frameworks, Preview and Add on every card, 36 cards at a time), 2 Your steps (edit text and name, arrows, drag by the grip, fold, copy, remove), 3 Your prompt (live text, blanks highlighted, Copy, Save as template). Starter recipes show while there are no steps. AI Build, Frameworks, Context Bank, Full library (the old gallery with its kit), Free canvas and Start again sit in a bar along the top.
- Files: `static/components-simple.js` and `.css` (all classes `pcs-`, rules under `#componentsWorkspace`, tokens only, `?v=20261231a` set by hand in `index.html`, loaded from the inline loader list). `app.js` only gained the `window.PL_pcw` bridge (before "Wire drop zone") and one `PL_pcwSimpleRefresh` call at the end of `renderCanvas`.
- Same data as the free canvas: one block list (`_canvasBlocks`, draft `pl_pcw_draft`). Order in the simple view is the canvas reading order. Reordering rewrites every block to x 60, y 60 + step * 240, so a hand arranged canvas layout is tidied into a column. Mode is `pl_pcw_mode` (simple or canvas). Free canvas is today's screen unchanged, with a Simple view button.
- Save as template posts to `/prompts` with tag `template`; with "Turn [blanks] into fill-in boxes" ticked (default when there are blanks) `[x]` becomes `{{x}}`, the library's own blank syntax.
- AI Build runs on the free canvas (it animates there), so its button switches to the canvas first; it asks for a licence when none is active.
- Old screen kept in `_archive/components-screen-2026-12-31/` with swap back steps. Checked in a browser against a disposable data folder: add, move, drag, edit, copy, fold, remove, search, frameworks, reload, canvas round trip, save as template, start again. Not tried in the Windows app, not with a licence (AI Build), not with a real Context Bank.

## Rewrite workspace (2026-12-31)

- Model Adapter, Prompt Simplifier, Tone and Style Rewriter and Prompt Translator are now one Pro workspace, **Rewrite**, with four tabs: Shorten, Change tone, Translate, Adapt for an AI. Same AI prompts, levels (3), tones (7), languages (11), providers (15) and save format as before, copied from the old code. The launcher shows 40 workspaces (was 43).
- Files: `static/rewrite-workspace.js` and `.css` (ids and classes `rw-`, every rule under `#rewriteWorkspace`, tokens only, `?v=20261231b` set by hand in `index.html`, link in the head and one loader line). Not in `app.js`; it reaches the AI through `window.PLBridge.callAI` and the library through `window.PL_libraryBridge`. Last tab and choices live in localStorage `pl.rewrite.v1`.
- Layout: tabs with a sliding ink line, prompt and options on the left, result on the right (before and after word counts, notes, Copy, Save to Library, Use as my prompt to chain jobs). One result slot per tab. No AI key shows a plain banner with Open Settings; the prompt is kept. Ctrl+Enter runs, arrows move between tabs.
- Old ways in still work: `openAdapterWorkspace`, `openSimplifyWorkspace`, `openToneWorkspace`, `openTranslateWorkspace` and the `data-view` routes open the matching tab; the command palette has four "Rewrite: ..." rows; `workspace-registry.js` migrates favourites, recents and organiser data from the old ids to `openRewriteWorkspace` (and seeds the tab once); `_launcherRecentList` does the same for launcher recents. The workspace finder (`workspace-picker.js`) keeps the four jobs by their own words and opens the right tab (`PL_rewrite.hint` and `.guess`).
- Old panels, cards, JS and CSS: `_archive/rewrite-tools-2026-12-31/` with swap back steps. `MA_PROVIDER_LABELS` stayed in `app.js` for Model Compare.
- Checked in headless Chromium against a disposable data folder with the AI call mocked: all four tabs, no key state, save format, old openers, palette, picker, favourites migration, narrow width. Not tried with a real AI key, not in the Windows app.
- Older entries above that say 43 workspaces are out of date: 40 now.
## Skill Foundry guided builder (2026-12-31, branch claude/project-thread-x0t684, draft PR into newest-update)

- **New Skill now opens a guided builder** (`static/skill-foundry-guide.js`, `window.PLSkillGuide`, ids and classes `sfg-`, rules appended to `skill-foundry.css`). Left: plain questions (name, what it does, when to use, steps, inputs, rules, output). Right: SKILL.md writing itself live, the line being edited highlighted, plus a validity strip. Two starts: From an idea, From a library prompt (reads `/api/prompts`, blanks become "What to ask for"). "Load an example" fills a worked skill. "Open in editor" or "Save and export ZIP" create the skill through `guideApi` in `skill-foundry.js`. The old editor is unchanged and one click away. Existing saved skills and the old new-skill dialog code are untouched (dialog stays as fallback if the guide file fails to load).
- **No key needed.** The optional AI button (`PL_ai.ask`, asks first, fills only empty answers) is disabled with no key.
- **Export fixes in `skill-foundry.js`:** names containing claude or anthropic and angle bracket tags in name or description now block export (checked against Claude platform docs); the ZIP folder is synced to the SKILL.md name at export; an install card shows after export (Claude app Settings, Capabilities, Skills; Claude Code `~/.claude/skills/`).
- Cache: `skill-foundry.css?v=20261231e` and the shared loader line `?v=20261231e` in `index.html`; `skill-foundry-guide.js` added to that loader list. Backups: `_rollbacks/skill-foundry.31-12-2026-pre-guide.{js,css}`, `index.31-12-2026-pre-sf-guide.html`.
- Verified with scripted Playwright (headless Chromium, disposable data): guide opens, live document, example, reserved name blocks export, library prompt path, ZIP downloads with matching folder and valid SKILL.md, install card, no console errors. Not tested: PyWebView save, dark theme, narrow window, a real AI call.
## Builder Pro readable start view (2026-12-31, `newest-update`)

- `fit()` in `builder-pro.js` now keeps the default view readable: zoom never goes below 80 percent, and a build too big for the canvas starts at its first block with a "N more blocks out of view, Show all" pill (`#pbp-offscreen`). The old behaviour (shrink to 35 percent to fit) is the "Show all" button and the `fitAll` action. Zoom is not saved between visits; saved builds load unchanged.
- Top bar now: title, template, Retarget (menu holding the AI input, Review changes and Undo, ids unchanged), Help menu (Quick tour, Guide), Workflow menu, Copy prompt, close. The retarget menu stays open while typing (`.pbp-menu-form`).
- Empty Workshop panel reworded as "A tray for blocks you plan to use".
- Builder Pro stylesheet and loader `?v=20261231a`. Checked: all 19 showcases validate, Prompt Components Free canvas opens, no console errors. Not tried in the Windows app.
## Removed from the picker, 2026-12-31

- Prompt IDE, Prompt Testing (Surgeon, Red Team, Stress Lab) and Playground are no longer in the Workspaces picker, palette, nav or previews. Their files are in `_archive/workspaces-removed-2026-12-31/` (index in `_archive/README.md`, restore steps there). No database tables, routes or saved data were removed.
- Prompt Lab is the one place to try and compare prompts.
- Settings, Library data, "Playground sessions", Export writes every old Playground session to `playground-sessions.json`.
- The inline Prompt IDE and Playground functions remain in `app.js` as unused code until the app has been run and checked by Eugene.
- Picker count is now 40 launcher cards.

- **Skill Foundry guide checked (2026-12-31):** dark theme and a 700 px window render correctly; at 390 px the guide overflowed sideways, fixed with a stacked layout under 900 px (`skill-foundry.css?v=20261231f`). The workspace header itself is still crowded at phone width (pre-existing, desktop app). Ideas noted from Anthropic's skill-creator, not built: test prompts list, description strength check, keep all "when to use" in the description.

- **Skill Foundry narrow fix 2 (2026-12-31):** the earlier stacked layout still overlapped (grid rows stayed half height, the preview sat over the questions). Under 900 px the guide is now a plain flex column (questions, then preview, sticky action bar), and the header keeps labelled buttons on a second row with the subtitle hidden. Checked at 1440, 1000, 700 and 390 px, light and dark, scrolled top, middle and bottom, with a measured overlap test (none). `skill-foundry.css?v=20261231g`, backup `_rollbacks/skill-foundry.31-12-2026-pre-narrow-fix.css`. Lesson: a sideways overflow check is not an overlap check, look at the pictures.

## Project Setup Kit (formerly Context Pack Builder), guided redesign (2026-12-31)

`static/context-pack-builder.js` and `.css` were rewritten as a guided flow: a start screen ("What are you setting up?" with six outcomes: Claude project, ChatGPT project or Custom GPT, Gemini Gem, Cursor, Copilot, plain Markdown), then four steps (About, Rules, Documents optional, Your files). The "Your files" step shows plain numbered instructions for where each file goes (`PLAT_UI` in the JS), a fit status, the files and a zip download. An Advanced switch in the header shows source tracking, stale flags, token counts, size bars, limits, splitting and section controls. The engine (`build`, `normalisePack`, `zipBytes`, platform profiles) and the pack format are unchanged, so old packs and exported JSON still open. New packs default to no source lines in knowledge files (Advanced setting). Limits: Claude, ChatGPT and Gemini wording checked against official help pages on 2026-12-31 (Cursor and Copilot not fully); budgets remain planning figures. Google says Gems on personal accounts move to skills from Nov 2026.
Persistence: packs are saved to localStorage and to the database through `/api/context-packs` (settings key `context_packs`, no schema change). The newer `at` stamp wins on load; a wiped browser store gets the database copy back; existing localStorage packs are pushed to the database on first load. Cloud test: two fresh Playwright contexts. Not tried in the Windows app.
The previous three panel version is in `_archive/context-pack-builder-2026-12-31/` with swap back steps in its README. Cache busting is by hand: stylesheet link and the loader line `?v=` in `index.html`. Renamed to "Project Setup Kit" on 2026-12-31 after Eugene said yes. Only labels changed: ids, files, function names, storage keys and API keep the Context Pack Builder name.

## Prompt Forge redesign (2026-12-31)
- `#forgeWorkspace` is now: header, a start strip (searchable framework picker `#forgePickBtn`/`#forgePicker` built from the hidden `#forgeFrameworkSelect`, plus Quick start chips), numbered fields on the left, and "Your prompt" on the right with format, tone, title, Copy and Save underneath.
- Styles are in `static/prompt-forge.css` (hand-set `?v=` in index.html, bump on change), scoped to `#forgeWorkspace`. All old element ids kept; custom frameworks still save through `/settings/forge-frameworks`.
- Old version and swap-back steps: `_archive/prompt-forge-before/`.
- Checked in headless Chromium at 1440 and 700 wide. Not tried in the Windows app.

## Guided Paths and Send my prompt there (2026-12-31)

- Files: `static/guided-paths.js` and `.css` (ids and classes `gp-`, rules under `#gpBar`, tokens only). Cache busting by hand: `?v=` in `index.html` (stylesheet link and its own loader line, currently `20261231b` css and `20261231c` js). `tests/guided-paths/paths.test.js` checks every path step and prompt box still exists.
- `window.PL_carry`: `openPrompt()` (the prompt in the right hand panel, via `window.PL_openPrompt` in app.js), `deliver(workspaceId, text)` (fills the workspace's prompt box, never overwrites text already there: returns filled, same, kept or none), `read(id)` (finished result first, else the box). The `ADAPT` table in guided-paths.js lists workspace, input and result selectors. A workspace not in the table cannot take a prompt. Add a row there to support one.
- Send my prompt there: the picker's "You have X open" strip now shows (it never did: `openPromptInfo` looked at `#promptViewer`, which `window.state` being undefined keeps closed. It now reads the right hand panel). Its pills carry the prompt (`data-carry`). Other picker routes do not carry.
- Guided paths: four paths in `PATHS` (idea to finished prompt, check before use, shorter and cheaper, another AI), listed on the picker home above Your usuals. `PL_paths.start(id)` opens step one and docks `#gpBar` at the bottom: step chips (click any to jump, so skip and back are free), Back, Next, leave. Moving on reads the working text from the step being left (result if it has one, else its box), closes that step's screen, opens the next with the text in. While a path runs `body.gp-on` and `--gp-h` stop open workspaces above the bar so it never covers their buttons.
- Locked step (no licence, `is-premium` missing): the step is skipped with a toast, a locked first step refuses to start.
- A path survives closing a workspace (bar stays, click the step to come back). Nothing is saved, a restart ends it. No schema change.
- Checked in headless Chromium only (wide 1280 and 420 wide), not in the Windows app. Gen to Optimizer carry reads `#genOutput` and `#optOutput`, tested with injected text, not a real AI run.
## Library clean-up (2026-12-31)
- Header button `#cleanupBtn` (broom, next to Group by folder) opens `static/cleanup.js` and `static/cleanup.css` (`clp-` prefix, token colours). Opens on an **Overview**: "N of your 400 prompts look safe to remove" (extra exact copies, best copy stays: favourite, then most used, then oldest; plus empty or unfinished), then one **Review N and delete**. The review list starts ticked so the whole group is one decision: untick exceptions, Delete, confirm in the footer. Each row says why ("Same text as X. That one stays.").
- **Worth a look:** near copies, not used for 6 months, never used. Each has "Review all N" (same ticked review list) and "See list" (browse, nothing ticked). "Go through N one at a time" is a keyboard view: K keep, D delete, Z back; deletes are only marked and confirmed once at the end; kept prompts are remembered in localStorage `pl.cleanupKept` and not suggested again.
- **Tidy what stays:** suggested categories for uncategorised prompts, no AI key: nearest categorised prompt by word overlap (18 percent or more), else plain keyword rules (`_CLEANUP_RULES` in app.py). Change any category in the row, Apply, Undo for 15 seconds. Only prompts with no category are touched.
- Favourites and locked prompts are never suggested or tickable, and the server skips them. Undo for 15 seconds after a delete, Recently deleted keeps prompts 30 days.
- Server (app.py): `GET /api/cleanup/scan` (groups, `safe`, `review`, `sort`), `POST /api/cleanup/delete`, `POST /api/cleanup/categorise`, `GET/DELETE /api/cleanup/trash`, `POST /api/cleanup/restore`. No schema change: the bin is settings key `prompt_trash` (prompt row plus saved versions, 30 days, newest 500). Single and bulk delete elsewhere also write to the bin. Restore keeps the original id and drops a missing folder link. Relationships, board pins and usage log rows are not restored.
- Near copies compare the first 2,500 prompts (85 percent word overlap, 4 second budget); category suggestions stop after 3 seconds. 3,000 prompts scan in about 2 seconds.
- The older **Library Organizer** workspace (`pulse`, swipe cards, issues like no tags or thin content) is separate and untouched. Clean up is the bulk route, the Organizer is the card by card route.
- Tests: `python tests/cleanup/test_cleanup.py` (throwaway DB). `tests/cleanup/seed_sample.py <db> <url>` seeds a 398 prompt sample into a throwaway server for screenshots. Measured on that sample (cloud, headless): first version needed 35 clicks to remove 164 prompts and had no sorting; this version needs 29 clicks including sorting 92 prompts; the one at a time route is 129 key presses plus 3 clicks. The sample text is templated, so category suggestions match more easily than real prompts will. Not tried in the Windows app or on a real library. `update_hash.py` handles `cleanup.js`; the stylesheet `?v=` is by hand (`20261231c`).

## Share Check (2026-12-31, branch claude/project-thread-19vhnd into newest-update)
- Before a file is saved, `static/share-check.js` (engine plus dialog, `window.PLShareCheck`) scans it for API keys, passwords, tokens, private keys, emails, card numbers, NI numbers, phone numbers and Windows user names. Local only, nothing stored or logged. Rules are in `RULES`; run `node tests/share-check/scan.test.js` after changing them.
- One gate: `plSaveFile` and the browser path of `triggerDownload` in `app.js` (both take a `skipCheck` flag). Every exporter that uses `PL_saveBlob` is covered: prompt exports, bulk JSON, Markdown and CSV, boards, Context Bank, Prompt Pack Builder, Skill Foundry and Project Setup Kit zips, Builder Pro, Meta Architect, Workflow Studio. Clean files get no dialog.
- Hiding changes the saved copy only (JSON is walked string by string so it stays valid). Packed zips cannot be edited, so the dialog only warns; the bulk zip is checked through its Markdown form.
- Not covered on purpose: automatic and manual backups (server side, own use), copy to clipboard, Nearby share to the person's own phone.
- Styles: `static/share-check.css` (rules under `#shareCheckDialog`). Cache busting by hand: `?v=` on the loader line in `index.html`. Checked in cloud Chromium at 1280 and 390 wide; not tried in the Windows app (PyWebView save dialog path untested).

## Recipes (2026-12-31, branch claude/project-thread-6dxjfa into newest-update)
- A recipe is a prompt plus ingredients (Context, Example, Style or tone, Rules, Output format, Another prompt, Code, Other). Only Code has a language. "Another prompt" copies the chosen prompt's text in at add time.
- Files: `static/recipes.js` and `recipes.css` (ids and classes `rp`, rules under `#recipeWorkspace` or `#rpEntry`, tokens only, hand set `?v=` in index.html, two places), routes `/api/recipes` GET, POST, PUT `<id>`, DELETE `<id>` in app.py. Test: `tests/recipes/e2e.js` (needs the app served on a fresh data folder, see header of the file).
- Storage: settings key `recipes` (JSON list), no schema change, so backup and restore carry it (checked). One recipe per prompt. Record holds prompt_id, title, a snapshot of the prompt text, ingredients.
- The recipe shows the prompt's live text; if the prompt is deleted it shows the saved copy. Clean-up scan and delete treat recipe prompts as protected (like Version Lock).
- Entry: a "Make recipe" or "Open recipe" button injected into the right hand panel's Use tab (`#rpEntry`, above the facts row) by a MutationObserver. No app.js edit. `#promptViewer` is dead, do not use it. No sidebar row.
- Copy format: prompt text, blank line, then `## Name (Type)` and content per ingredient. Code ingredients use a labelled fenced block whose fence is longer than any backtick run inside. Placeholders are never substituted.
- Motion: Web Animations API gated on prefers-reduced-motion at each call; keyboard actions (click detail 0) skip motion. First ever ingredient plays a skippable gather moment once (localStorage `pl.recipe.first`).
- Not done: a list of all recipes, library badge, drag reorder (Up and Down buttons instead). Not tried in the Windows app or pasted into Claude, Gemini or GPT.
## Library Organizer and Clean up together (2026-12-31)
- **Split of jobs:** Library Organizer (`pulse`, app.js) stays the card by card route (tag, category and description forms, swipe keep or archive, duplicate pairs, Every prompt pass). Clean up is the group route. Nothing was removed from the Organizer.
- The Organizer now has a "Fix many at once" band (`#pulseBulk`, `_pulseRenderBulk` in app.js, `.pulse-bulk*` in app.css) above its board. Buttons show the Organizer's own counts and open Clean up on the matching list through `window.PL_openCleanup(view)`: `sort` (categories), `tags`, `desc`, `stale`, `overview`. Its subtitle now reads "Fix whole groups at once, or go through prompts one at a time."
- Clean up got three more "Tidy what stays" lists using the Organizer's own rules (archived prompts skipped): suggested tags (tags of the most similar tagged prompt, else the category name), suggested descriptions (first sentence of the prompt), and prompts not changed for 90 days (Mark reviewed sets `updated_at` to now, or Archive adds the Archive category). All preticked, editable in the row, one Apply, Undo for 15 seconds. Server: generic `POST /api/cleanup/apply {field: categories|tags|description|updated_at, assignments:[{id,value}], only_empty}` returns old values for undo; `/api/cleanup/categorise` is a thin wrapper. `scan` also returns `tags`, `desc`, `stale`, `missing`.
- After any change Clean up fires `pl:library-changed`; the Organizer listens and rescans while open.
- Measured on the 396 prompt sample (cloud, headless): the Organizer needed 2 actions per prompt per fix (typed in 10 cards of each kind, rest extrapolated), so tags 211, categories 152, descriptions 250 is about 1,226 actions before the 167 old prompts. The group route needs 9 actions for categories, tags, descriptions and old prompts together (28 categories, 16 tags and 20 descriptions are left for the cards because nothing matched). Template text makes suggestions look better than real prompts will. Not tried in the Windows app.
- Recommendation for Eugene, not done: later fold the Organizer's card deck into Clean up as its one at a time mode so there is one place.

## Bulk deleting inside the Library Organizer (2027-01-01)
- Eugene meant the Organizer workspace by "easier to delete". Before this, the Organizer could only mark prompts one at a time (swipe deck, Delete then confirm, duplicate pairs with a native confirm box); safe-to-remove deleting lived only behind the library broom button.
- Now `#pulseWorkspace` opens on **Clean up in bulk**: the same Clean up screen mounted inside the Organizer (`window.PL_mountCleanup(host, view)` and `PL_unmountCleanup()` in cleanup.js, host `#pulseBulkHost`), so the rules are one set: safe-to-remove overview, review ticked, confirm once, favourites and locked never offered, Undo 15 seconds, Recently deleted 30 days, one at a time keys, category, tag, description and old prompt lists. A two button switch under the score ring (`#pulseMode`, `_pulseSetMode` in app.js) toggles **Card by card**, which is the old deck and its "Fix many at once" band; the band buttons now jump to the matching bulk list without leaving the Organizer.
- The card deck is not built while bulk mode shows (`_pulseRenderStack` returns early), and the Clean up key handler only runs while mounted or open. The broom button and the floating Clean up screen are unchanged. Embedded mode hides the Clean up header; Escape belongs to the Organizer.
- Measured on the 396 prompt sample: open the Organizer, Review 48, untick one exception, Delete, confirm is 4 actions, then Undo restored 396 exactly, favourites untouched. Not tried in the Windows app.
- Not done, for Eugene to decide: merge the two screens into one; the Organizer deck still uses a native confirm for its own deletes (they do land in Recently deleted now).

## Continue on phone: phone layout and saved places (2027-01-01)
- A phone opening the desktop library (non loopback host, `html.plk-remote`, up to 700px) has its own layout in `phone-link.css` and `phone-link.js`: thumb bar (Library, Favourites, New, Menu), compact cards with an always visible Copy or Fill button, full screen prompt sheet and editor. The desktop screens are unchanged. Wider tablets still get the desktop layout.
- Fixed: the phone had no `navigator.clipboard` on plain http, so buttons calling it directly failed there; `phone-link.js` stands in for it. The desktop app tour no longer starts on a phone.
- Places: settings key `phone_places` (JSON name and address, max 8, no schema change), `/api/phone/places` and `/places/remove` (computer only). The modal redraws link and QR when the address changes. Each place is its own origin, so a phone pairs once per place and keeps one Home Screen icon per place (manifest named after the place). Device keys are never put in links to other addresses.
- Checked in headless Chromium at 390 and 320 wide with a faked address change. Not tried on a real phone or in the Windows app. `tests/nearby/test_phone.py` has 4 errors both with and without this change.

## Prompt editor is one page, snippets are in the Context Bank (2027-01-01)

- `#promptModal` is now a sheet of paper that scrolls (`.pe-desk#peDesk` > `.pe-paper`) with a stage list on the left (`#peStages`: Idea, Write, Blanks, Check, File it, Extras). Each part carries `data-pe-sec`. This supersedes the top stage strip and the right rail with tabs (File, Score, Tokens, Chain, Notes): all five are sections on the page, nothing removed. `switchEditorTab` is gone, `_peToTop`, `_peGo` and `_peSpy` replace it.
- The live preview stays beside the text and stacks under it when the sheet is narrow (container query). Side panels slide over the right and the sheet makes room. Under 1000px the stage list becomes a strip on top. Original beige and teal tokens only.
- Snippets and the Context Bank are one thing (Eugene asked: "they're the same thing"). One Context Bank button, one panel. `_ctxMergeSnippets` copies `pl_snippets` into the Context Bank once (marker `ctx_snips_merged` in localStorage and `PL_prefs`, blocks carry `from: 'snippet'`). `pl_snippets` is left in place as a safety copy. Snippet categories always insert as written, never wrapped. They now also get the Context Bank's saved copy in the database, which the old snippets never had.
- Test: `BASE=http://127.0.0.1:5871 node tests/editor-page/e2e.js [shots-folder]`. Not run in the real Windows app.
