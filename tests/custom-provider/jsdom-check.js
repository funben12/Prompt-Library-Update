// Fallback check for the custom AI provider in Settings when no headless browser can be installed.
// Loads the real index.html and app.js in jsdom against the real app and a fake AI service.
//   JSDOM_PATH=<folder holding jsdom> node tests/custom-provider/jsdom-check.js
const { JSDOM, ResourceLoader, VirtualConsole } = require(require('path').join(process.env.JSDOM_PATH || '', 'jsdom'));
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

const HERE = __dirname;
const APP_PORT = 5881, AI_PORT = 5882, ORIGIN = `http://127.0.0.1:${APP_PORT}`;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'plcustom-js-'));
const env = Object.assign({}, process.env, { HOME: home, USERPROFILE: home, APPDATA: home, NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' });
delete env.HTTP_PROXY; delete env.http_proxy;
const kids = [
    spawn('python3', [path.join(HERE, 'serve_app.py'), String(APP_PORT)], { env, stdio: 'inherit' }),
    spawn('python3', [path.join(HERE, 'fake_service.py'), String(AI_PORT)], { env, stdio: 'inherit' })
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + (extra || ''))); if (!ok) failed++; };

class LocalOnly extends ResourceLoader {
    fetch(url, opts) { return url.startsWith(ORIGIN) ? super.fetch(url, opts) : Promise.resolve(Buffer.from('')); }
}

async function boot(storage) {
    const vc = new VirtualConsole();
    const errors = [];
    vc.on('jsdomError', e => errors.push(String(e.message || e)));
    const html = await (await fetch(ORIGIN + '/')).text();
    const dom = new JSDOM(html, {
        url: ORIGIN + '/', runScripts: 'dangerously', resources: new LocalOnly(), pretendToBeVisual: true, virtualConsole: vc,
        beforeParse(w) {
            w.fetch = (u, o) => fetch(new URL(u, ORIGIN).href, o);
            w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
            w.IntersectionObserver = w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
            w.scrollTo = () => {};
            w.HTMLElement.prototype.scrollIntoView = () => {};
            if (storage) Object.keys(storage).forEach(k => w.localStorage.setItem(k, storage[k]));
        }
    });
    await new Promise(r => dom.window.addEventListener('load', r));
    await sleep(1500);
    return { w: dom.window, d: dom.window.document, errors };
}

(async () => {
    await sleep(2500);
    let { w, d, errors } = await boot();
    const $ = s => d.querySelector(s);
    const click = s => $(s).dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    const set = (s, v) => { $(s).value = v; $(s).dispatchEvent(new w.Event('input', { bubbles: true })); $(s).dispatchEvent(new w.Event('change', { bubbles: true })); };
    const shown = s => { let el = $(s); while (el && el !== d.body) { if (el.style && el.style.display === 'none') return false; el = el.parentElement; } return !!$(s); };
    const waitFor = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(100); } return false; };
    const testResult = async () => { await waitFor(() => !$('#configTestBtn').disabled && !/Sending/.test($('#configTestResult').textContent)); return $('#configTestResult').textContent; };

    click('#configToggleBtn');
    w.prompt = () => 'APInex';
    click('#configAddProviderBtn');
    await waitFor(() => $('.config-provider-tab.active[data-provider="apinex"]'));
    check('custom tab added and selected', !!$('.config-provider-tab.active[data-provider="apinex"]'));
    check('address and format rows shown', shown('#configBaseUrlInput') && shown('#configFormatSelect'));
    check('refresh list offered for custom provider', shown('#configModelRefresh'));

    set('#configApiKeyInput', 'wrong-key');
    set('#configBaseUrlInput', `http://127.0.0.1:${AI_PORT}/v1`);
    set('#configModelInput', 'fake-small');
    click('#configTestBtn');
    let t = await testResult();
    check('bad key shows the service error text', /401: Invalid API key provided/.test(t) && /turned the key down/.test(t), t);

    set('#configBaseUrlInput', `http://127.0.0.1:${AI_PORT}/wrong`);
    set('#configApiKeyInput', 'good-key');
    click('#configTestBtn');
    t = await testResult();
    check('wrong address shows 404 and the address used', /replied 404/.test(t) && /Address used: http:\/\/127\.0\.0\.1:5882\/wrong\/chat\/completions/.test(t), t);

    set('#configBaseUrlInput', `http://127.0.0.1:${AI_PORT}/v1/`);
    click('#configModelRefresh');
    await waitFor(() => /models from/.test($('#configModelHint').textContent));
    const opts = [...d.querySelectorAll('#configModelSelect option')].map(o => o.value);
    check('refresh list reads the service model list', opts.includes('fake-small') && opts.includes('free/glm-5.3-flash') && shown('#configModelSelect'), opts.join(',') + ' / ' + $('#configModelHint').textContent);
    set('#configModelSelect', 'free/glm-5.3-flash');
    check('picking a listed model fills the saved value', $('#configModelInput').value === 'free/glm-5.3-flash');

    click('#configTestBtn');
    t = await testResult();
    check('good key connects', /Connected to APInex/.test(t) && /OK from chat/.test(t), t);

    set('#configFormatSelect', 'anthropic');
    click('#configTestBtn');
    t = await testResult();
    check('anthropic format connects', /OK from messages/.test(t) && /\/v1\/messages/.test(t), t);
    set('#configFormatSelect', 'openai');

    click('#configSaveBtn');
    await sleep(800);
    const reply = await w.PLBridge.callAI('sys', 'hello', 200);
    check('saved provider used by the AI tools', reply === 'OK from chat', reply);
    const get = async p => (await fetch(ORIGIN + p)).json();
    const saved = { keys: await get('/api/settings/ai-keys'), urls: await get('/api/settings/ai-baseurls'), fmts: await get('/api/settings/ai-formats'), models: await get('/api/settings/ai-models') };
    check('key, address, format and model kept in the database', saved.keys.apinex === 'good-key' && /5882\/v1/.test(saved.urls.apinex) && saved.fmts.apinex === 'openai' && saved.models.apinex === 'free/glm-5.3-flash' && saved.models.active_provider === 'apinex', JSON.stringify(saved));
    const pageErrors = errors.filter(e => !/Could not load|Not implemented|Could not parse CSS/.test(e));
    w.close();

    // Fresh start with empty storage: settings come back from the database
    ({ w, d, errors } = await boot());
    const $2 = s => d.querySelector(s);
    for (let i = 0; i < 50 && !w.localStorage.getItem('pl_api_format_apinex'); i++) await sleep(200);
    check('provider becomes active again after storage reset', w.localStorage.getItem('pl_ai_provider') === 'apinex' && w.localStorage.getItem('pl_base_url_apinex') && w.localStorage.getItem('pl_api_format_apinex') === 'openai');
    $2('#configToggleBtn').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await sleep(300);
    check('settings restored in the panel', $2('#configBaseUrlInput').value.includes('5882/v1') && $2('#configApiKeyInput').value === 'good-key', $2('#configBaseUrlInput').value);
    $2('.config-provider-tab[data-provider="openai"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    check('built-in provider hides the address row', $2('#configBaseUrlRow').style.display === 'none');
    $2('.config-provider-tab[data-provider="azure_openai"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    check('Azure keeps full endpoint field, no format choice', $2('#configBaseUrlRow').style.display === '' && $2('#configFormatRow').style.display === 'none' && $2('#configBaseUrlLabel').textContent === 'Endpoint URL');
    // Cancelling the name box leaves no blank provider
    const tabsBefore = d.querySelectorAll('.config-provider-tab').length;
    w.prompt = () => null;
    $2('#configAddProviderBtn').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await sleep(300);
    check('cancelling Add another provider leaves nothing behind', d.querySelectorAll('.config-provider-tab').length === tabsBefore);

    // A provider saved with a key but no address does not take over the AI tools
    w.prompt = () => 'Oops';
    $2('#configAddProviderBtn').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    for (let i = 0; i < 30 && !$2('.config-provider-tab.active[data-provider="oops"]'); i++) await sleep(100);
    $2('#configApiKeyInput').value = 'stray';
    $2('#configSaveBtn').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await sleep(500);
    check('half set up provider does not become active', w.localStorage.getItem('pl_ai_provider') === 'apinex' && /Add the service address/.test($2('#configStatus').textContent), w.localStorage.getItem('pl_ai_provider') + ' / ' + $2('#configStatus').textContent);
    check('Remove button shown for custom provider', $2('#configRemoveProviderBtn').style.display === '' && /Remove Oops/.test($2('#configRemoveProviderLabel').textContent));

    // Remove works on an unfinished provider even if an older version made it active
    w.localStorage.setItem('pl_ai_provider', 'oops');
    w.confirm = () => true;
    $2('#configRemoveProviderBtn').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await sleep(800);
    const after = { provs: await get('/api/settings/ai-providers'), keys: await get('/api/settings/ai-keys'), models: await get('/api/settings/ai-models') };
    check('Remove deletes the tab and everything saved for it', !$2('.config-provider-tab[data-provider="oops"]') && !after.provs.some(p => p.slug === 'oops') && !('oops' in after.keys) && !w.localStorage.getItem('pl_api_key_oops'), JSON.stringify(after));
    check('Remove hands the AI tools back to OpenAI', w.localStorage.getItem('pl_ai_provider') === 'openai' && after.models.active_provider === 'openai' && $2('.config-provider-tab.active').dataset.provider === 'openai');
    check('Remove button hidden on built-in tabs', $2('#configRemoveProviderBtn').style.display === 'none');
    check('APInex untouched', after.provs.some(p => p.slug === 'apinex') && after.keys.apinex === 'good-key');
    check('no script errors', pageErrors.length === 0 && errors.filter(e => !/Could not load|Not implemented|Could not parse CSS/.test(e)).length === 0, pageErrors.concat(errors).slice(0, 3).join(' | '));
    w.close();
})().catch(e => { console.error(e); failed++; }).finally(() => {
    kids.forEach(k => k.kill());
    console.log(failed ? failed + ' failed' : 'All checks passed');
    process.exit(failed ? 1 : 0);
});
