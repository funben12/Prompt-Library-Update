// End to end check of the one page prompt editor. Run: BASE=http://127.0.0.1:5871 node tests/editor-page/e2e.js [shots-folder]
// Needs the app served on a disposable data folder. Uses the preinstalled Playwright.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5871';
const SHOTS = process.argv[2] || null;
let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const TEXT = "Summarise this week's report for {{audience}} in five bullet points.";

async function open(browser, o) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1440, height: 900 } }, o));
  await ctx.route('**/api/settings', async r => { const res = await r.fetch(); let j = {}; try { j = await res.json(); } catch (e) {} j.licence = 'x'; await r.fulfill({ response: res, json: j }); });
  await ctx.route('**/api/licence/check', r => r.fulfill({ json: { valid: true } }));
  const page = await ctx.newPage();
  page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
  return page;
}
async function load(page) {
  await page.goto(BASE + '/');
  await page.waitForTimeout(2500);
  await page.evaluate(() => { ['onboardingOverlay', 'activationGate'].forEach(i => document.getElementById(i)?.remove()); document.getElementById('app')?.removeAttribute('inert'); document.body.classList.remove('gate-open'); });
}
const shot = async (page, n) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + n + '.png' }); };
const active = page => page.evaluate(() => document.querySelector('.pe-stage.active')?.dataset.stage);

(async () => {
  const browser = await chromium.launch();
  let page = await open(browser);
  await page.addInitScript(() => { if (!localStorage.getItem('pl_snippets')) localStorage.setItem('pl_snippets', JSON.stringify([{ id: 's1', title: 'My own sign off', category: 'Signatures', content: 'Cheers,\nEugene' }])); });
  await load(page);
  await page.evaluate(() => window.PL_openNewPromptModal());
  await page.waitForTimeout(500);
  await shot(page, 'empty');
  await page.fill('#promptTitle', 'Weekly report summariser');
  await page.fill('#promptContent', TEXT);
  await page.waitForTimeout(400);
  await shot(page, 'write');
  ok(await page.locator('#peStageBlanks').innerText() === '1', 'blank count in the stage list');
  ok(await page.locator('#snipPanelToggleBtn').count() === 0, 'one Context Bank button');

  await page.click('#ctxPanelToggleBtn'); await page.waitForTimeout(900);
  await shot(page, 'context');
  await page.fill('#ctxPanelSearch', 'My own sign off'); await page.waitForTimeout(300);
  ok(await page.locator('#ctxPanelList .ctx-panel-block').count() === 1, 'saved snippet moved into the Context Bank once');
  await page.evaluate(() => { const t = document.querySelector('#promptContent'); t.setSelectionRange(t.value.length, t.value.length); });
  await page.locator('#ctxPanelList .ctx-panel-block').first().click(); await page.waitForTimeout(500);
  const v = await page.inputValue('#promptContent');
  ok(v.includes('Cheers,\nEugene') && !v.includes('Context:'), 'snippet goes in exactly as written');
  await page.click('#closeCtxPanel'); await page.fill('#promptContent', TEXT);

  for (const s of ['check', 'file', 'more', 'idea', 'build']) {
    await page.click('.pe-stage[data-stage="' + s + '"]'); await page.waitForTimeout(700);
    const seen = await page.evaluate(k => { const d = document.querySelector('#peDesk').getBoundingClientRect(), r = document.querySelector('[data-pe-sec="' + k + '"]').getBoundingClientRect(); return r.top < d.bottom - 60 && r.bottom > d.top; }, s);
    ok(seen && await active(page) === s, 'stage ' + s + ' scrolls into view');
    if (s === 'check' || s === 'more') await shot(page, s);
  }
  await page.click('.pe-stage[data-stage="blanks"]'); await page.waitForTimeout(700);
  ok(await page.locator('#promptVarsPanel.open').count() === 1, 'blanks opens its panel');
  await shot(page, 'blanks');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await page.locator('#promptModal.active').count() === 1, 'Escape closes the panel first');
  await page.evaluate(() => { document.querySelector('#peDesk').scrollTop = 99999; }); await page.waitForTimeout(700);
  ok(await active(page) === 'more', 'stage list follows scrolling');

  await page.fill('#promptNotes', 'Friday job'); await page.locator('.cat-chip[data-cat="Writing"]').click();
  await page.locator('#editorColourPicker .swatch.c-teal').click();
  await page.locator('#tagsTagInput input').fill('weekly'); await page.keyboard.press('Enter');
  await page.click('.prompt-block-tab[data-ptab="conversation"]'); await page.click('#addUserMsgBtn'); await page.waitForTimeout(200);
  await shot(page, 'conversation');
  await page.click('.prompt-block-tab[data-ptab="system"]');
  const [res] = await Promise.all([page.waitForResponse(r => /\/api\/prompts$/.test(r.url()) && r.request().method() === 'POST'), page.keyboard.press('Control+Enter')]);
  const id = (await res.json()).id;
  const p = await page.evaluate(async i => (await fetch('/api/prompts/' + i)).json(), id);
  ok(p.content === TEXT && p.notes === 'Friday job' && JSON.stringify(p).includes('weekly') && JSON.stringify(p).includes('Writing') && JSON.stringify(p).includes('teal'), 'everything saved');
  await page.waitForTimeout(700);
  await page.evaluate(i => window.PL_editPrompt(i), id); await page.waitForTimeout(700);
  ok(await page.inputValue('#promptNotes') === 'Friday job' && await page.evaluate(() => document.querySelector('#peDesk').scrollTop) === 0, 'editing fills the page and starts at the top');
  await shot(page, 'edit');
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await page.waitForTimeout(300); await shot(page, 'dark');
  ok(!page.errs.length, 'no page errors ' + page.errs.join(' | '));

  for (const w of [1100, 860, 390]) {
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(400); await shot(page, 'w' + w);
    const wide = await page.evaluate(() => { const d = document.querySelector('#peDesk'); return d.scrollWidth - d.clientWidth; });
    ok(wide <= 0, 'no sideways scroll at ' + w);
  }
  // storage reset: snippets must not come back twice
  const p2 = await open(browser); await load(p2);
  await p2.evaluate(() => window.PL_openNewPromptModal()); await p2.click('#ctxPanelToggleBtn'); await p2.waitForTimeout(1200);
  const n = await p2.evaluate(() => JSON.parse(localStorage.getItem('pl_ctx_blocks')).filter(b => b.from === 'snippet').map(b => b.title));
  ok(n.length === 1 && n[0] === 'My own sign off', 'after a storage reset snippets come back once: ' + n.join(', '));
  await browser.close();
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
