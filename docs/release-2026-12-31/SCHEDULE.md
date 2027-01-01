# Release 1.0.0: dated schedule

Times are UK. Each step has one owner and one exit test. Nothing here is scheduled automatically: each work session starts when Eugene asks.

| Dates | Step | Owner | Exit test |
| :--- | :--- | :--- | :--- |
| Tue 15 Dec | Approve the three drafts in this folder. Decide the Settings height fix (yes or no) | Eugene | Decisions written in PR 91 |
| Wed 16 Dec | Mark PR 90 ready and merge it if its checks are green. Merge PR 91 (scope doc) | Eugene, with Lisa checking | `main` builds and `tests/builder-showcases/validate.js` shows 19 of 19 |
| Thu 17 Dec | Run `BUILD_INSTALLER.bat` on Windows. Back up the database first | Eugene | Installer file exists |
| Fri 18 to Sun 20 Dec | Smoke test steps 1 to 5 on a fresh Windows account | Eugene | Steps 1 to 5 marked in SMOKE-TEST.md |
| Mon 21 to Tue 22 Dec | Fix only what the smoke test finds. Approve the Payhip copy | Eugene, Lisa drafts fixes | Fixes merged, copy approved |
| Wed 23 Dec | Gate 3 cut-off: smoke test complete | Eugene | All 10 steps marked, or known issues listed |
| Thu 24 to Sat 26 Dec | Buffer. Second full smoke test. No new work | Eugene | Second run passes blocking steps |
| Sun 27 to Mon 28 Dec | Build final installer, tag `v1.0.0`, attach installer | Eugene | Tag exists, installer in release |
| Tue 29 to Wed 30 Dec | Update the Payhip listing and publish | Eugene | Listing live with corrected copy |
| Thu 31 Dec | Spare day. Keep the pre-release installer as fallback | Eugene | Release closed |

## After release

| Date | Step |
| :--- | :--- |
| Week of 4 Jan 2027 | Start the 1.0.1 list: encrypted AI key storage, then the Settings height fix if still open |
| Week of 4 Jan 2027 | Decide whether to add a `private_mode=False` fix in `Main.py` so saved settings persist between launches (open finding in MEMORY.md) |
