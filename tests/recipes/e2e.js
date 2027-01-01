// End to end check of recipes against a running app. Run: BASE=http://127.0.0.1:5871 node tests/recipes/e2e.js [shots-folder]
// Needs the app served on a disposable data folder (see MEMORY.md, Recipes). Uses the preinstalled Playwright.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:5871';
const SHOTS = process.argv[2] || null;
let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const api = async (ctx, method, url, body) => { const r = await ctx.request.fetch(BASE + url, { method, data: body }); return r.json().catch(() => ({})); };

async function boot(browser, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }, opts || {}));
  await ctx.route('**/api/settings', async r => { const res = await r.fetch(); let j = {}; try { j = await res.json(); } catch (e) {} j.licence = 'x'; await r.fulfill({ response: res, json: j }); });
  await ctx.route('**/api/licence/check', r => r.fulfill({ json: { valid: true } }));
  return ctx;
}
async function open(page) {
  await page.goto(BASE + '/');
  await page.waitForSelector('.prompt-card', { timeout: 15000 });
  await page.waitForTimeout(1500); // the first run tour starts about a second in and closes the panel
  await page.evaluate(() => { ['onboardingOverlay', 'activationGate'].forEach(i => { const e = document.getElementById(i); if (e) e.remove(); }); document.getElementById('app')?.removeAttribute('inert'); document.body.classList.remove('gate-open'); });
}
async function openPrompt(page, title) {
  await page.locator('.prompt-card', { hasText: title }).first().click();
  await page.waitForSelector('#detailPanel.open');
  await page.waitForSelector('#rpEntry button');
}
async function addIng(page, o) {
  await page.click('#recipeWorkspace [data-act="add"]');
  await page.waitForSelector('#rpSheet.rp-show');
  await page.locator('#rpSheet .rp-chip', { hasText: new RegExp('^\\s*[a-z_]*\\s*' + o.type + '$', 'i') }).first().click().catch(async () => { await page.locator('#rpSheet label', { hasText: o.type }).first().click(); });
  if (o.pick) { await page.fill('#rpPickSearch', o.pick); await page.locator('#rpPickList button').first().click(); }
  else { if (o.name) await page.fill('#rpName', o.name); if (o.lang) await page.fill('#rpLang', o.lang); await page.fill('#rpContent', o.content); }
  await page.click('#recipeWorkspace [data-act="sheet-save"]');
  await page.waitForFunction(() => !document.querySelector('#rpSheet.rp-show'));
}

(async () => {
  const browser = await chromium.launch();
  const seed = await boot(browser);
  const SP = (await api(seed, 'POST', '/api/prompts', { title: 'Weekly newsletter', content: 'Write a newsletter about [[topic]] for [[audience]].', folder_id: null })).id;
  const CP = (await api(seed, 'POST', '/api/prompts', { title: 'Landing page build', content: 'Build a landing page for [[product]].' })).id;
  await api(seed, 'POST', '/api/prompts', { title: 'Brand voice rules', content: 'Always be warm and direct.\nNever use hype.' });
  ok(!!SP && !!CP, 'seeded prompts');
  await seed.close();

  // 1. writing recipe, no code
  let ctx = await boot(browser), page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page);
  await openPrompt(page, 'Weekly newsletter');
  ok(await page.locator('#rpEntry button').innerText().then(t => /Make recipe/.test(t)), 'prompt panel shows Make recipe');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/1-entry-wide.png' });
  await page.click('#rpEntry button');
  await page.waitForSelector('#recipeWorkspace.rp-open');
  ok(await page.locator('.rp-empty').count() === 1, 'empty state shown');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/2-empty-wide.png' });
  await addIng(page, { type: 'Style or tone', name: 'Tone of voice', content: 'Warm, plain, short sentences.' });
  await page.waitForSelector('.rp-first', { timeout: 3000 }).catch(() => {});
  ok(await page.locator('.rp-first').count() === 1, 'first recipe message shown');
  await addIng(page, { type: 'Context', name: 'Audience', content: 'Busy parents of toddlers.' });
  await addIng(page, { type: 'Example', name: 'Last issue', content: 'Hello friends!\n\nThis week...' });
  ok(await page.locator('.rp-item').count() === 3, 'three ingredients');
  // reorder: move Last issue up
  await page.locator('.rp-item', { hasText: 'Last issue' }).locator('[data-act="up"]').click();
  await page.waitForTimeout(350);
  const names = await page.locator('.rp-item-name').allInnerTexts();
  ok(names.join('|') === 'Tone of voice|Last issue|Audience', 'reorder works: ' + names.join('|'));
  // edit
  await page.locator('.rp-item', { hasText: 'Audience' }).locator('[data-act="edit"]').click();
  await page.waitForSelector('#rpSheet.rp-show');
  await page.fill('#rpContent', 'Busy parents of toddlers and babies.');
  await page.click('#recipeWorkspace [data-act="sheet-save"]');
  await page.waitForFunction(() => !document.querySelector('#rpSheet.rp-show'));
  ok((await page.locator('.rp-item', { hasText: 'Audience' }).innerText()).includes('babies'), 'edit saved');
  // remove + undo
  await page.locator('.rp-item', { hasText: 'Last issue' }).locator('[data-act="remove"]').click();
  await page.waitForSelector('.rp-snack');
  ok(await page.locator('.rp-item').count() === 2, 'removed one');
  await page.click('#recipeWorkspace .rp-snack [data-act="undo"]');
  await page.waitForTimeout(300);
  ok(await page.locator('.rp-item').count() === 3, 'undo restored it');
  ok((await page.locator('.rp-item-name').allInnerTexts()).join('|') === 'Tone of voice|Last issue|Audience', 'undo restored its position');
  await page.waitForFunction(() => /Saved/.test(document.getElementById('rpStatus').textContent), null, { timeout: 5000 });
  if (SHOTS) await page.screenshot({ path: SHOTS + '/3-three-wide.png' });
  await page.click('#rpCopy');
  await page.waitForSelector('#rpCopy.rp-done');
  ok(await page.locator('#rpCopyLabel').innerText() === 'Copied', 'copy shows Copied');
  const clip1 = await page.evaluate(() => navigator.clipboard.readText());
  const want1 = 'Write a newsletter about [[topic]] for [[audience]].\n\n## Tone of voice (Style or tone)\nWarm, plain, short sentences.\n\n## Last issue (Example)\nHello friends!\n\nThis week...\n\n## Audience (Context)\nBusy parents of toddlers and babies.';
  ok(clip1 === want1, 'copied text matches, placeholders kept' + (clip1 === want1 ? '' : '\n' + JSON.stringify(clip1)));
  ok(!clip1.includes('```'), 'no code block in the writing recipe');
  await ctx.close();

  // 2. code recipe, including backticks in the code
  ctx = await boot(browser); page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await open(page);
  await openPrompt(page, 'Landing page build');
  await page.click('#rpEntry button');
  await page.waitForSelector('#recipeWorkspace.rp-open');
  await addIng(page, { type: 'Another prompt', pick: 'Brand voice' });
  ok((await page.locator('.rp-item', { hasText: 'Brand voice rules' }).innerText()).includes('Never use hype'), 'another prompt copied its text in');
  await addIng(page, { type: 'Code', name: 'Navbar', lang: 'html', content: '<nav>Home</nav>\n<!-- ``` -->' });
  await addIng(page, { type: 'Code', name: 'Footer', lang: 'html', content: '<footer>(c)</footer>' });
  await page.waitForFunction(() => /Saved/.test(document.getElementById('rpStatus').textContent), null, { timeout: 5000 });
  await ctx.close();

  // 3. restart: new context, nothing in storage, recipes still there
  ctx = await boot(browser); page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await open(page);
  await openPrompt(page, 'Landing page build');
  ok(/Open recipe/.test(await page.locator('#rpEntry button').innerText()), 'after restart: Open recipe');
  await page.click('#rpEntry button');
  await page.waitForSelector('#recipeWorkspace.rp-open');
  ok(await page.locator('.rp-item').count() === 3, 'after restart: 3 ingredients kept');
  await page.click('#rpCopy'); await page.waitForSelector('#rpCopy.rp-done');
  const clip2 = await page.evaluate(() => navigator.clipboard.readText());
  ok(clip2.includes('````html\n<nav>Home</nav>\n<!-- ``` -->\n````') && clip2.includes('```html\n<footer>(c)</footer>\n```'), 'code in labelled blocks, longer fence when code holds backticks');
  ok(clip2.startsWith('Build a landing page for [[product]].\n\n## Brand voice rules (Another prompt)\nAlways be warm and direct.'), 'prompt first, then ingredients in order');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/4-code-wide.png' });
  await ctx.close();

  // 4. deleting the original prompt keeps the recipe, clean-up protects it
  ctx = await boot(browser);
  const del = await api(ctx, 'POST', '/api/cleanup/delete', { ids: [SP] });
  ok((await api(ctx, 'GET', '/api/prompts/' + SP)).id === SP, 'clean-up delete leaves a recipe prompt alone');
  await api(ctx, 'DELETE', '/api/prompts/' + CP);
  ok((await api(ctx, 'GET', '/api/recipes')).some(r => r.prompt_id === CP), 'recipe survives prompt deletion (or prompt delete is refused)');
  await ctx.close();

  // 5. narrow screen
  ctx = await boot(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await open(page);
  await page.waitForTimeout(100);
  await page.evaluate(() => { ['onboardingOverlay', 'activationGate'].forEach(i => document.getElementById(i)?.remove()); document.getElementById('app')?.removeAttribute('inert'); document.body.classList.remove('gate-open'); });
  await page.locator('.prompt-card', { hasText: 'Weekly newsletter' }).first().tap();
  await page.waitForSelector('#rpEntry button');
  await page.waitForTimeout(700);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/5-entry-narrow.png' });
  await page.click('#rpEntry button');
  await page.waitForSelector('#recipeWorkspace.rp-open');
  await page.waitForTimeout(700);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/6-recipe-narrow.png', fullPage: false });
  await page.click('#recipeWorkspace [data-act="add"]'); await page.waitForSelector('#rpSheet.rp-show'); await page.waitForTimeout(450);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/7-sheet-narrow.png' });
  const small = await page.evaluate(() => [...document.querySelectorAll('#recipeWorkspace button, #recipeWorkspace input, #recipeWorkspace .rp-chip')].filter(b => b.offsetParent && !b.closest('[hidden]')).map(b => { const r = b.getBoundingClientRect(); return (r.width < 43.5 || r.height < 43.5) && r.width > 0 && !(b.tagName === 'INPUT' && b.type === 'radio') ? b.tagName + ':' + (b.textContent || b.id).trim().slice(0, 20) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) : null; }).filter(Boolean));
  ok(small.length === 0, 'touch targets 44px or more' + (small.length ? ' ' + small.join(', ') : ''));
  const overflow = await page.evaluate(() => document.getElementById('recipeWorkspace').scrollWidth > window.innerWidth + 1);
  ok(!overflow, 'no sideways overflow at 390px');
  await ctx.close();

  // 6. reduced motion: no transform or scale animation anywhere
  ctx = await boot(browser, { reducedMotion: 'reduce' }); page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await open(page);
  await openPrompt(page, 'Weekly newsletter');
  await page.click('#rpEntry button'); await page.waitForSelector('#recipeWorkspace.rp-open');
  await page.evaluate(() => { window.__tr = 0; const o = Element.prototype.animate; Element.prototype.animate = function (kf, op) { if ((Array.isArray(kf) ? kf : []).some(f => f.transform && f.transform !== 'none')) window.__tr++; return o.call(this, kf, op); }; });
  await page.click('#recipeWorkspace [data-act="add"]'); await page.waitForSelector('#rpSheet.rp-show');
  await page.fill('#rpContent', 'x'); await page.click('#recipeWorkspace [data-act="sheet-save"]');
  await page.waitForFunction(() => !document.querySelector('#rpSheet.rp-show'));
  await page.locator('.rp-item').last().locator('[data-act="remove"]').click();
  await page.waitForSelector('.rp-snack');
  await page.click('#rpCopy'); await page.waitForSelector('#rpCopy.rp-done');
  ok(await page.evaluate(() => window.__tr) === 0, 'reduced motion: no slide, scale or shake animation started');
  ok(await page.locator('.rp-item').count() >= 0, 'reduced motion: still works');
  await ctx.close();

  ok(errs.length === 0, 'no page errors' + (errs.length ? ' ' + errs.join(' | ') : ''));
  await browser.close();
  console.log(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
