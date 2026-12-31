// Checks the Share Check engine: finds keys and personal details, ignores placeholders, and hides safely in JSON.
// Usage: node tests/share-check/scan.test.js
const assert = require('assert');
const SC = require('../../static/share-check.js');
let passed = 0;
const t = (n, f) => { try { f(); passed++; } catch (e) { console.error('FAIL: ' + n + '\n  ' + (e.stack || e.message)); process.exitCode = 1; } };
const rules = s => SC.scan(s).findings.map(f => f.rule);

t('anthropic and openai keys', () => {
    assert.deepStrictEqual(rules('key sk-ant-api03-abcdefghijklmnopqrstuvwx and sk-proj-abcdefghijklmnopqrstuvwxyz0123456789'), ['anthropic', 'openai']);
});
t('github, aws, google, stripe, slack', () => {
    const r = rules('ghp_' + 'a'.repeat(36) + ' AKIAABCDEFGHIJKLMNOP AIza' + 'b'.repeat(35) + ' sk_live_' + 'c'.repeat(20) + ' xoxb-1234567890-abcdef');
    assert.deepStrictEqual(r, ['github', 'aws', 'google', 'stripe', 'slack']);
});
t('private key block', () => assert.deepStrictEqual(rules('-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----'), ['privkey']));
t('assignment finds real values only', () => {
    assert.deepStrictEqual(rules('password = hunter2hunter'), ['assign']);
    assert.deepStrictEqual(rules('api_key: {{api_key}}'), []);
    assert.deepStrictEqual(rules('password: your_password_here'), []);
    assert.deepStrictEqual(rules('The password should be strong'), []);
});
t('url credentials and bearer', () => {
    assert.deepStrictEqual(rules('postgres://admin:s3cretPass@db.local/x'), ['urlcred']);
    assert.deepStrictEqual(rules('Authorization: Bearer abcdefghijklmnopqrstuvwxyz123'), ['bearer']);
});
t('email: real found, placeholders ignored', () => {
    assert.deepStrictEqual(rules('write to jane.smith@acme.co.uk'), ['email']);
    assert.deepStrictEqual(rules('user@example.com and your.name@gmail.com'), []);
});
t('card needs luhn', () => {
    assert.deepStrictEqual(rules('card 4111 1111 1111 1111'), ['card']);
    assert.deepStrictEqual(rules('number 1234 5678 9012 3456'), []);
});
t('phone needs a plus or leading zero with separators; dates and ids are ignored', () => {
    assert.deepStrictEqual(rules('call +44 7700 900123'), ['phone']);
    assert.deepStrictEqual(rules('call 07700 900123'), ['phone']);
    assert.deepStrictEqual(rules('on 2026-12-31 id 1234567890'), []);
});
t('windows user name', () => assert.deepStrictEqual(rules('C:\\Users\\Eugene\\Documents'), ['winuser']));
t('nothing found in ordinary prompt text', () => {
    assert.deepStrictEqual(rules('Write a friendly email to {{name}} about the {{product}} launch on Friday. Keep it under 120 words.'), []);
});
t('JSON: hide keeps the file valid and names the prompt', () => {
    const src = JSON.stringify([{ title: 'Deploy helper', content: 'Use token ghp_' + 'a'.repeat(36) + ' then\nemail ops@acme.io', notes: 'fine' }], null, 2);
    const res = SC.scan(src);
    assert.strictEqual(res.findings.length, 2);
    assert.ok(res.findings[0].where.includes('Deploy helper'));
    const out = SC.hide(res, res.findings.map(f => f.id));
    const back = JSON.parse(out);
    assert.ok(back[0].content.includes('[API KEY REMOVED]') && back[0].content.includes('[EMAIL ADDRESS REMOVED]'));
    assert.ok(!out.includes('ghp_') && !out.includes('ops@acme.io'));
    assert.strictEqual(back[0].notes, 'fine');
});
t('JSON: hiding one leaves the other', () => {
    const src = JSON.stringify([{ title: 'a', content: 'ops@acme.io and ghp_' + 'a'.repeat(36) }]);
    const res = SC.scan(src);
    const out = SC.hide(res, [res.findings.find(f => f.rule === 'github').id]);
    assert.ok(out.includes('ops@acme.io') && !out.includes('ghp_'));
});
t('plain text hide', () => {
    const res = SC.scan('call me on jane@acme.io please');
    assert.strictEqual(SC.hide(res, [0]), 'call me on [EMAIL ADDRESS REMOVED] please');
});
t('mask never shows the whole secret', () => {
    const f = SC.scan('sk-ant-api03-abcdefghijklmnopqrstuvwx').findings[0];
    assert.ok(!SC.mask(f).includes('abcdefgh'));
});
t('no dash punctuation in dialog copy', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../../static/share-check.js'), 'utf8');
    (src.match(/'[^'\n]*(?:Check before|Cancel|Save|Hide|packed)[^'\n]*'/g) || []).forEach(s => assert.ok(!/[\u2013\u2014]| - /.test(s), s));
});
console.log(passed + ' passed');
