# AI provider key disclosure: draft for 1.0.0

**Status:** draft for Eugene to approve. Not published.

## Where keys are kept (checked in code, 15 December 2026)

- Browser storage: `localStorage` keys `pl_api_key_<provider>` (static/app.js).
- Local database: settings rows `ai_apikey_<provider>` in `PromptLibrary.db` (app.py).
- Neither copy is encrypted. Anyone who can open your Windows user account or copy the data folder can read them.

## Listing text (draft)

> **AI provider keys:** If you add an AI provider key, the app saves it on your computer as plain text, in the app's local data and browser storage. It is not encrypted. Keys are sent only to the provider you choose, and only when you use an AI feature. Remove a key at any time in Settings. Do not add keys on a computer that other people can access.

## Release notes line (draft)

> AI keys are stored unencrypted on this computer. Encrypted storage is planned for version 1.0.1.

## Version 1.0.1 fix (for the 1.0.1 list)

1. Store keys with Windows DPAPI, or with the Windows Credential Manager, instead of plain text.
2. Remove the plain text copy in `PromptLibrary.db` after migration.
3. Test: add a key, restart, check the key still works, and confirm the database no longer holds the plain text value.

Note: the 1.0.1 change touches key storage in static/app.js and app.py. Both need the usual backup in `_rollbacks/`.

## Decision needed

Recommendation: disclose for 1.0.0 (this text), fix in 1.0.1. A fix before 31 December is possible but would touch the key path during the release window.
