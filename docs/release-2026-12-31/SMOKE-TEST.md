# Windows smoke test: 1.0.0 (about 15 minutes)

Run this after `BUILD_INSTALLER.bat` produces `installer/PromptLibraryPro_Setup_1.0.0.exe`. Test the installed app, not the browser.

**Before you start**

1. Back up `PromptLibrary.db` and `PromptLibrary.db-journal` from the repo root (copy them somewhere safe).
2. Use a Windows user account that has never run the app, or a fresh data folder. The data folder path is set by `get_data_dir()` in `app.py`.
3. Have a valid licence key ready.

Mark each line `PASS`, `FAIL` or `SKIP`. Write the reason for any FAIL or SKIP in the notes.

## Steps

1. **Install and first launch (2 min).** Run the installer, then open the app. Expected: the licence screen appears. Enter the key. Expected: the library opens with no locks or limits.
2. **Create, edit, delete (2 min).** Create a prompt with two variables, edit its title, then delete a second test prompt. Expected: each change shows at once.
3. **Restart persistence (1 min).** Close the app fully from the tray, then reopen it. Expected: the prompt from step 2 is still there, with its edited title.
4. **Fill and copy (2 min).** Open the variable fill form for that prompt, enter values, then copy. Paste into Notepad. Expected: the values appear, and no `{variable}` placeholders remain.
5. **Builder Pro showcase (2 min).** Open Prompt Builder Pro from My Favorites, open the Learn tab, then play one showcase. Expected: it builds with no unfilled blanks.
6. **Meta Prompt Architect save (2 min).** Open Meta Prompt Architect, make one simple prompt, then save it to the library. Expected: it appears in the library.
7. **Backup and restore (2 min).** Export a backup. Restore it into a fresh data folder, or after deleting the test prompts. Expected: the prompts come back.
8. **AI key in Settings (2 min).** Save a provider key in Settings, then run Test connection. Expected: a visible result, either success or a clear error such as "No API key".
9. **Key survives restart (1 min).** Close and reopen the app. Expected: the key is still in Settings. Keys are kept in both browser storage and the database, so this checks the copy that survives a reset.
10. **Console check (optional, 1 min).** If the dev console is open, look for `Cannot set property compilePrompt`. It appeared on every load. Record whether it appears and whether anything breaks.

## Result

- Steps passed: ___ of 10
- Blocking failures (any of steps 1 to 4, 7 or 9): ___
- Decision: if no blocking failures, 1.0.0 can proceed. If any blocking failure, stop and report it before fixing.

## Notes

Record the Windows version, the installer file date and any odd behaviour here or in a message to Lisa.
