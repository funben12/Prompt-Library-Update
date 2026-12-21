/* Run: node tests/e2e.js  (needs playwright and Chromium; serves the app on a local port) */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const assert = require('assert');
const C = require('../js/core.js');
const ROOT = path.join(__dirname, '..');
const OUT = process.env.SHOTS || path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
});
const cloud = {};
let passed = 0;
const ok = (n) => { passed++; console.log('ok', n); };

async function open(browser, url, { telegram, scheme } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'], colorScheme: scheme || 'light', acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('https://telegram.org/js/telegram-web-app.js', route => telegram
    ? route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'mock-telegram.js'), 'utf8') })
    : route.fulfill({ contentType: 'text/javascript', body: 'window.Telegram={WebApp:{initData:"",platform:"unknown",MainButton:{},BackButton:{}}};' }));
  await page.exposeFunction('__nodeCloud', (op, a) => {
    if (op === 'set') { cloud[a[0]] = a[1]; return true; }
    if (op === 'get') { const o = {}; a[0].forEach(k => { o[k] = cloud[k] || ''; }); return o; }
    if (op === 'keys') return Object.keys(cloud);
    if (op === 'remove') { a[0].forEach(k => delete cloud[k]); return true; }
  });
  await page.goto(url);
  return { ctx, page, errors };
}
const btn = (page, name) => page.getByRole('button', { name, exact: false }).first();

(async () => {
  await new Promise(r => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port + '/index.html';
  const browser = await chromium.launch();

  /* ---- 1. Plain browser: whole journey ---- */
  {
    const { ctx, page, errors } = await open(browser, base);
    await page.getByText('Your prompts stay with you.').waitFor();
    assert.ok((await page.locator('.sheet').innerText()).includes('saved on this device'));
    await page.waitForTimeout(350);
    await page.screenshot({ path: OUT + '/01-intro-light.png' });
    await btn(page, 'Got it').click();
    await page.getByText('Your library is empty').waitFor(); ok('first open explainer, empty state');

    await btn(page, 'Add prompt').first().click();
    await page.fill('#e-title', 'Email writer');
    await page.fill('#e-desc', 'Write a clear email');
    await page.fill('#e-content', 'Write an email to [[person]] about [[topic]]. Tone: [[tone]].');
    await page.fill('#e-cats', 'Writing, Business');
    await page.fill('#e-tags', 'email, work');
    await page.locator('#b-t2').waitFor();
    await page.selectOption('#b-t2', 'choice');
    await page.fill('input[aria-label="Options for tone"]', 'Friendly, Formal, Short');
    await page.fill('input[aria-label="Default for person"]', 'Sam');
    await page.waitForTimeout(350);
    await page.screenshot({ path: OUT + '/02-edit-light.png', fullPage: true });
    await page.locator('#bottomBar button').click();
    await page.getByText('Email writer').first().waitFor({ timeout: 5000 }).catch(async e => { await page.waitForTimeout(350); await page.screenshot({ path: OUT + '/fail.png', fullPage: true }); console.log(errors, await page.locator('.err').allInnerTexts()); throw e; });
    assert.ok((await page.locator('#promptText .blank').count()) === 3);
    await page.waitForTimeout(350);
    await page.screenshot({ path: OUT + '/03-detail-light.png' }); ok('add prompt with blank types, detail shows 3 blanks');

    assert.strictEqual((await page.locator('#bottomBar button').innerText()), 'Fill blanks');
    await page.locator('#bottomBar button').click();
    assert.strictEqual(await page.inputValue('#f0'), 'Sam');
    await page.fill('#f1', 'the Q3 launch');
    await btn(page, 'Formal').click();
    assert.ok((await page.locator('.block').innerText()).includes('Write an email to Sam about the Q3 launch. Tone: Formal.'));
    await page.waitForTimeout(350);
    await page.screenshot({ path: OUT + '/04-fill-light.png', fullPage: true });
    await page.locator('#bottomBar button').click();
    await page.waitForFunction(() => document.querySelector('#bottomBar button').textContent === 'Copied');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    assert.strictEqual(clip, 'Write an email to Sam about the Q3 launch. Tone: Formal.'); ok('fill blanks and copy exact text');

    await btn(page, 'Back').click(); await btn(page, 'Back').click();
    await page.getByText('1 change not backed up').waitFor(); ok('not backed up badge');

    // more prompts via markdown import
    await btn(page, 'Backup and restore').click();
    await page.fill('#importText', '# Board\n## Code review\n> Review code\nCategories: Code\nTags: dev\nReview [[language]] code for bugs.\n---\n## Summarise\nSummarise: [[text]]');
    await btn(page, 'Preview import').click();
    await page.getByText('Import preview').waitFor();
    assert.ok((await page.locator('.group').innerText()).includes('2'));
    await page.waitForTimeout(350);
    await page.screenshot({ path: OUT + '/05-import-preview-light.png' });
    await page.locator('#bottomBar button').click();
    await page.getByText('Imported 2 prompts').waitFor();
    assert.strictEqual(await page.locator('.card h3').count(), 3); ok('markdown import adds 2');

    // duplicates skipped on re-import
    await btn(page, 'Backup and restore').click();
    await page.fill('#importText', '## Summarise\nSummarise: [[text]]');
    await btn(page, 'Preview import').click();
    assert.ok((await page.locator('#bottomBar button').innerText()).includes('Nothing new'));
    await btn(page, 'Back').click();

    // export download
    const [dl] = await Promise.all([page.waitForEvent('download'), btn(page, 'Download file').click()]);
    const file = await dl.path(); const text = fs.readFileSync(file, 'utf8');
    const parsed = C.parseImport(text);
    assert.strictEqual(parsed.prompts.length, 3); assert.ok(/prompt-library-\d{4}-\d\d-\d\d-3-prompts\.json/.test(dl.suggestedFilename()));
    const raw = JSON.parse(text); assert.ok(raw.prompts[0].title && raw.prompts[0].content && Array.isArray(raw.prompts[0].categories));
    await page.getByText('0 changes').first().waitFor();
    await page.waitForTimeout(350);
    await page.screenshot({ path: OUT + '/06-backup-light.png', fullPage: true }); ok('export file imports back (3 prompts), badge reset');

    // replace import then undo
    await page.fill('#importText', JSON.stringify({ prompts: [{ title: 'Only one', content: 'solo' }] }));
    await btn(page, 'Preview import').click();
    await btn(page, 'Replace my library').click();
    await page.locator('#bottomBar button').click();
    await btn(page, 'Replace').last().click().catch(() => {});
    await page.locator('.sheet button.danger, .sheet button:has-text("Replace")').first().click();
    await page.getByText('Imported 1 prompt').waitFor();
    assert.strictEqual(await page.locator('.card h3').count(), 1);
    await btn(page, 'Backup and restore').click();
    await btn(page, 'Restore previous library').click();
    await page.locator('.sheet button:has-text("Restore")').first().click();
    await page.getByText('Previous library restored').waitFor();
    assert.strictEqual(await page.locator('.card h3').count(), 3); ok('replace then undo');

    // search, saved, categories
    await page.fill('input[type=search]', 'review');
    assert.strictEqual(await page.locator('.card h3').count(), 1);
    await page.fill('input[type=search]', '');
    await page.locator('.save-toggle').first().click();
    await btn(page, 'Saved').click();
    assert.strictEqual(await page.locator('.card h3').count(), 1);
    await btn(page, 'Code').click();
    assert.strictEqual(await page.locator('.card h3').count(), 1);
    await page.fill('input[type=search]', 'zzzz'); await page.getByText('No matches').waitFor();
    ok('search, saved filter, categories, no match state');

    // persistence over reload
    await page.reload();
    await page.waitForSelector('.card');
    assert.strictEqual(await page.locator('.card h3').count(), 3);
    assert.strictEqual(await page.getByText('Your prompts stay with you.').count(), 0); ok('reload keeps library, explainer not repeated');

    // delete
    await page.locator('.card-main').first().click();
    await btn(page, 'Delete').click();
    await page.locator('.sheet button.danger').click();
    await page.getByText('Prompt deleted').waitFor();
    assert.strictEqual(await page.locator('.card h3').count(), 2); ok('delete with confirm');
    assert.deepStrictEqual(errors, []); ok('no console errors (browser mode)');
    await ctx.close();
  }

  /* ---- 2. Telegram mock: storage, native buttons, new phone ---- */
  {
    for (const k of Object.keys(cloud)) delete cloud[k];
    const { ctx, page, errors } = await open(browser, base + '?scheme=dark', { telegram: true, scheme: 'dark' });
    await page.getByText('Your prompts stay with you.').waitFor();
    assert.ok((await page.locator('.sheet').innerText()).includes('inside your own Telegram account'));
    await page.waitForTimeout(350);
    await page.screenshot({ path: OUT + '/10-intro-dark.png' });
    await btn(page, 'Got it').click();
    assert.strictEqual(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    assert.ok(await page.evaluate(() => window.__calls.some(c => c[0] === 'header' && c[1] === '#1a1a2e')));
    assert.ok(await page.evaluate(() => window.__settings.visible)); ok('theme, header colour, settings button');

    // seed 60 long prompts through import so the cloud mirror needs many parts
    const many = []; for (let i = 0; i < 60; i++) many.push({ title: 'Prompt ' + i, description: 'Desc ' + i, content: ('Line ' + i + ' [[x]] ').repeat(60) + '"quotes" \\ \n newline', categories: ['Cat' + (i % 4)], is_favorite: i === 5 ? 1 : 0 });
    await page.evaluate(() => window.__settings.handlers[0]());
    await page.fill('#importText', JSON.stringify({ prompts: many }));
    await btn(page, 'Preview import').click();
    assert.ok(await page.evaluate(() => window.__main.visible && window.__main.color === '#FFC107' && /^Import 60 prompts$/.test(window.__main.text)));
    await page.evaluate(() => window.__main.handlers.at(-1)());
    await page.getByText('Imported 60 prompts').waitFor();
    await page.waitForFunction(() => window.__main.text === 'Add prompt');
    await page.waitForTimeout(350);
    await page.screenshot({ path: OUT + '/11-home-dark.png' });
    await page.waitForTimeout(2500);
    const idx = JSON.parse(cloud.lib_idx);
    assert.ok(idx.n >= 2 && idx.count === 60, JSON.stringify(idx));
    let joined = ''; for (let i = 0; i < idx.n; i++) { assert.ok(cloud['lib_' + i].length <= 4096); joined += cloud['lib_' + i]; }
    assert.strictEqual(joined.length, idx.len); assert.strictEqual(JSON.parse(joined).prompts.length, 60);
    ok('cloud mirror written in ' + idx.n + ' parts, index last, 60 prompts');

    // detail uses native MainButton and the Back button
    await page.locator('.card-main').first().click();
    assert.ok(await page.evaluate(() => window.__back.visible && window.__main.text === 'Fill blanks'));
    await page.waitForTimeout(350);
    await page.screenshot({ path: OUT + '/12-detail-dark.png' });
    await page.evaluate(() => window.__main.handlers.at(-1)());
    await page.fill('#f0', 'hello');
    await page.evaluate(() => window.__main.handlers.at(-1)());
    await page.waitForFunction(() => window.__main.text === 'Copied' && window.__main.color === '#10B981');
    await page.waitForFunction(() => window.__main.text === 'Copy prompt', null, { timeout: 4000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: OUT + '/13-fill-dark.png', fullPage: true });
    await page.evaluate(() => window.__back.handlers[0]()); await page.evaluate(() => window.__back.handlers[0]());
    assert.ok(await page.evaluate(() => !window.__back.visible)); ok('native buttons: Main amber, Copied green then reset, Back hides at home');

    // add one prompt then check only the tail of the cloud copy is rewritten
    await page.waitForTimeout(500);
    const before = { ...cloud };
    assert.strictEqual(await page.evaluate(() => window.__main.text), 'Add prompt');
    await page.evaluate(() => window.__main.handlers.at(-1)());
    await page.fill('#e-title', 'Brand new');
    await page.fill('#e-content', 'fresh prompt');
    await page.evaluate(() => window.__main.handlers.at(-1)());
    await page.getByText('Brand new').first().waitFor();
    await page.waitForTimeout(2500);
    const changed = Object.keys(cloud).filter(k => cloud[k] !== before[k]);
    assert.ok(changed.length >= 1 && changed.length <= 3, 'changed ' + changed.join(','));
    assert.strictEqual(JSON.parse(cloud.lib_idx).count, 61);
    ok('new prompt rewrites ' + changed.length + ' of ' + Object.keys(cloud).length + ' cloud keys');
    assert.deepStrictEqual(errors, []); ok('no console errors (Telegram mode)');
    await ctx.close();

    // new phone: empty device, same Telegram account
    const p2 = await open(browser, base + '?scheme=light', { telegram: true });
    await p2.page.waitForSelector('.card');
    assert.strictEqual(await p2.page.locator('.card h3').count(), 61);
    await p2.page.getByText('Restored from your Telegram account').waitFor();
    assert.ok((await p2.page.locator('.card h3').allInnerTexts()).includes('Brand new'));
    await p2.page.screenshot({ path: OUT + '/14-home-light-restored.png' });
    ok('new phone restores 61 prompts from CloudStorage'); await p2.ctx.close();

    // old client: no CloudStorage, localStorage fallback
    const p3 = await open(browser, base + '?nocloud=1&old=1', { telegram: true });
    await p3.page.getByText('Your prompts stay with you.').waitFor();
    assert.ok((await p3.page.locator('.sheet').innerText()).includes('cannot keep a copy'));
    await btn(p3.page, 'Got it').click();
    await p3.page.getByText('Your library is empty').waitFor();
    await p3.page.evaluate(() => window.__settings.handlers[0]());
    assert.ok((await p3.page.locator('.group').first().innerText()).includes('Not available here'));
    ok('older client: honest explainer, no cloud claims'); await p3.ctx.close();
  }

  await browser.close(); server.close();
  console.log(passed + ' checks passed');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
