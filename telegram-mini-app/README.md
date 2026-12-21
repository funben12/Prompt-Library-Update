# Prompt library Mini App (phase 1)

A static Telegram Mini App. No server, no database, no bot token in the code.

## What it does

- Browse, search, filter by category, save favourites.
- Open a prompt, fill its `[[blanks]]` (short text, long text, choice, number), copy the result.
- Add, edit and delete prompts.
- Saves on the phone (DeviceStorage, or localStorage on older clients) and mirrors every change to Telegram CloudStorage, so the library follows the user to a new phone.
- Export and import in Prompt Library Pro format (JSON or Markdown). Large libraries copy out in parts that each fit one Telegram message.
- Shows "N changes not backed up" until the user exports.

## Files

| File | Job |
|---|---|
| `index.html`, `css/app.css`, `fonts/` | Page, styles, Inter (SIL OFL licence included) |
| `js/core.js` | Pure logic: blanks, import and export, merge, search |
| `js/store.js` | The only storage code. Also holds `PLBackup.provider` (see Phase 2) |
| `js/app.js` | Screens |
| `tests/` | `node tests/core.test.js` (10 checks). `node tests/e2e.js` (18 checks, needs Playwright and Chromium) |

## Phase 2 (Telegram Serverless, waitlisted)

Replace `PLBackup.provider` in `js/store.js` with one that calls a Serverless endpoint (`sendDocument` into the chat) and restores from the saved file id. The Backup screen, the data format and CloudStorage mirroring stay as they are. The bot token stays on Telegram's side.

## Publish and attach to the bot

1. Merge the pull request into `main`.
2. GitHub, this repository, Settings, Pages, Source: choose **GitHub Actions**.
3. Open the Actions tab, run **Publish Telegram Mini App** (it also runs on every later change to this folder).
4. The address is `https://funben12.github.io/Prompt-Library-Update/`
5. In Telegram, open @BotFather, send `/mybots`, pick Playground Assistant, **Bot Settings**, **Menu Button**, **Configure menu button**, paste the address, give it a name such as "Library".

To undo, choose **Configure menu button** again and remove it. Nothing in the bot's own code changes.

## Not tested

Only a desktop Chromium with a Telegram stand in (`tests/mock-telegram.js`) has run. Not yet checked in real Telegram on iOS or Android: file download, the file picker, the clipboard, CloudStorage limits under load, native button colours.
