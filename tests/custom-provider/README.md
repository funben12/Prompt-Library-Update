# Custom AI provider checks

Covers the custom provider in Settings (service address, request format, Test connection) and the local relay in `app.py` (`/api/ai/relay`).

- `python3 -m unittest discover tests/custom-provider` runs the server checks: format setting, relay pass-through of the service's own error, model list, refusal of other computers and other sites.
- `JSDOM_PATH=<folder holding jsdom> node tests/custom-provider/jsdom-check.js` loads the real `index.html` and `app.js` against the real app and `fake_service.py`, and clicks through the Settings panel.

`fake_service.py` speaks the OpenAI and Anthropic formats. Its good key is `good-key`. No real AI service is called.
