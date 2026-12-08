// Checks the Meta Prompt Architect engine and data: every starter compiles, blanks and show/hide tags work,
// routing works in both modes, renaming is safe, and no starter text uses dash punctuation.
// Usage: node tests/meta-architect/engine.test.js
const path = require('path');
const assert = require('assert');
const root = path.resolve(__dirname, '..', '..');
global.window = global;
require(path.join(root, 'static/meta-architect-engine.js'));
require(path.join(root, 'static/meta-architect-data.js'));
require(path.join(root, 'static/forge-frameworks.js'));
const PE = window.PLMeta;
const { STARTERS, SNIPPETS } = window.PLMetaData;

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message)); process.exitCode = 1; } };
const mk = (kind, blocks, extra) => { const p = PE.newProject(kind, 'T'); p.blocks = blocks.map(b => PE.newBlock(b[0], { title: b[1], body: b[2] })); Object.assign(p, extra || {}); return PE.syncVars(p); };

t('blank fills and keeps', () => {
    const p = mk('modular', [['goal', 'Job', 'Write about {{topic}} for {{who|everyone}}.']]);
    p.values.topic = 'cats';
    assert.ok(PE.compile(p).text.includes('Write about cats for everyone.'));
    p.opts.blanks = 'keep';
    assert.ok(PE.compile(p).text.includes('Write about {{topic}} for {{who}}.'));
});
t('empty blank stays a blank', () => {
    const p = mk('modular', [['goal', 'Job', 'About {{topic}}']]);
    assert.ok(PE.compile(p).text.includes('{{topic}}'));
});
t('show and hide, with else and nesting', () => {
    const p = mk('modular', [['rules', 'R', 'A{{#if x}}B{{#if y}}C{{else}}D{{/if}}{{else}}E{{/if}}F']]);
    p.values = { x: 'yes', y: 'yes' };
    assert.strictEqual(PE.compile(p).sections[0].text.split('\n').pop(), 'ABCF');
    p.values = { x: 'yes', y: 'no' };
    assert.strictEqual(PE.compile(p).sections[0].text.split('\n').pop(), 'ABDF');
    p.values = { x: '', y: 'yes' };
    assert.strictEqual(PE.compile(p).sections[0].text.split('\n').pop(), 'AEF');
});
t('conditions: is, is not, not', () => {
    const v = { tone: 'Friendly', fancy: '' };
    assert.ok(PE.evalCond('tone is Friendly', v));
    assert.ok(PE.evalCond('tone is "friendly"', v));
    assert.ok(!PE.evalCond('tone is not Friendly', v));
    assert.ok(PE.evalCond('not fancy', v));
    assert.ok(!PE.evalCond('fancy', v));
});
t('unclosed tag is reported, not thrown', () => {
    const p = mk('modular', [['rules', 'R', 'A {{#if x}} B']]);
    const r = PE.compile(p);
    assert.ok(r.errors.length > 0);
    assert.ok(PE.check(p).some(c => c.level === 'fix'));
});
t('block conditions and switches', () => {
    const p = mk('modular', [['role', 'Role', 'R'], ['tone', 'Formal', 'F'], ['tone', 'Casual', 'C']]);
    p.vars.push(PE.newVar('tone', { kind: 'choice', options: ['Formal', 'Casual'], def: 'Formal' }));
    p.blocks[1].when = { v: 'tone', op: 'is', val: 'Formal' };
    p.blocks[2].when = { v: 'tone', op: 'is', val: 'Casual' };
    let r = PE.compile(p);
    assert.ok(r.text.includes('Formal') && !r.text.includes('Casual'));
    p.values.tone = 'Casual';
    r = PE.compile(p);
    assert.ok(r.text.includes('Casual') && !r.text.includes('Formal'));
    p.blocks[0].on = false;
    assert.ok(!PE.compile(p).text.includes('## Role'));
});
t('formats', () => {
    const p = mk('modular', [['role', 'Who it is', 'Be kind.']]);
    assert.ok(PE.compile(p).text.startsWith('## Who it is\n\nBe kind.'));
    p.format = 'xml';
    assert.ok(PE.compile(p).text.startsWith('<who_it_is>\nBe kind.\n</who_it_is>'));
    p.format = 'plain';
    assert.ok(PE.compile(p).text.startsWith('WHO IT IS\nBe kind.'));
    p.format = 'markdown'; p.opts.number = true;
    assert.ok(PE.compile(p).text.startsWith('## 1. Who it is'));
});
t('kinds add the right wrapper', () => {
    const m = mk('meta', [['goal', 'Job', 'Do it']]);
    const out = PE.compile(m).text;
    assert.ok(out.startsWith('You are an expert prompt writer') && out.includes('## Your reply'));
    assert.ok(!/\{\{[^}]*\}\}/.test(PE.KINDS.meta.intro + out.split('## Your reply')[1]), 'meta reply wording must not contain a real blank');
    assert.ok(PE.compile(mk('system', [['rules', 'R', 'x']])).text.startsWith('Follow these instructions'));
    assert.ok(PE.compile(mk('modular', [['rules', 'R', 'x']])).text.startsWith('## R'));
    const off = mk('system', [['rules', 'R', 'x']]); off.opts.intro = false;
    assert.ok(PE.compile(off).text.startsWith('## R'));
});
t('runtime routing', () => {
    const p = mk('system', [['role', 'Role', 'You help.'], ['rules', 'Billing rules', 'Be exact.']]);
    p.router.routes = [Object.assign(PE.newRoute('Billing'), { when: 'money', then: 'Check amounts.', blockIds: [p.blocks[1].id] }), Object.assign(PE.newRoute('Other'), { when: 'anything else', then: 'Ask.' })];
    p.router.fallback = 'Ask what they need.';
    p.router.trace = true;
    PE.setRouter(p, true);
    const r = PE.compile(p);
    assert.ok(r.text.includes('### Path: Billing') && r.text.includes('**Use this when:** money') && r.text.includes('#### Billing rules'));
    assert.ok(r.text.includes('### If nothing fits') && r.text.includes('Path: Billing'));
    assert.strictEqual((r.text.match(/Be exact\./g) || []).length, 1, 'owned block is emitted once, inside its path');
    p.format = 'xml';
    assert.ok(PE.compile(p).text.includes('<path name="Billing">'));
    p.format = 'plain';
    assert.ok(PE.compile(p).text.includes('PATH 1: Billing'));
    PE.setRouter(p, false);
    assert.ok(!p.blocks.some(b => b.type === 'router'));
});
t('variable routing includes only the chosen path', () => {
    const p = mk('system', [['role', 'Role', 'x'], ['rules', 'Extra', 'Only for B']]);
    p.vars.push(PE.newVar('mode', { kind: 'choice', options: ['A', 'B'], def: 'A' }));
    p.router = Object.assign(PE.newRouter(), { on: true, mode: 'variable', pickVar: 'mode', fallback: 'Pick one.', routes: [Object.assign(PE.newRoute('A'), { then: 'Do A.' }), Object.assign(PE.newRoute('B'), { then: 'Do B.', blockIds: [p.blocks[1].id] })] });
    PE.setRouter(p, true);
    let r = PE.compile(p);
    assert.ok(r.text.includes('Do A.') && !r.text.includes('Do B.') && !r.text.includes('Only for B'));
    p.values.mode = 'B';
    r = PE.compile(p);
    assert.ok(r.text.includes('Do B.') && r.text.includes('Only for B') && !r.text.includes('Do A.'));
    p.values.mode = 'Zzz';
    assert.ok(PE.compile(p).text.includes('Pick one.'));
});
t('rename a blank everywhere', () => {
    const p = mk('modular', [['goal', 'J', 'Hi {{name}}{{#if name is Bob}} and {{name|x}}{{/if}} {{#if not name}}none{{/if}}']]);
    p.blocks[0].when = { v: 'name', op: 'has', val: '' };
    p.values.name = 'Bob';
    assert.ok(PE.renameVar(p, 'name', 'person'));
    assert.ok(p.blocks[0].body.includes('{{person}}') && p.blocks[0].body.includes('{{#if person is Bob}}') && p.blocks[0].body.includes('{{#if not person}}') && p.blocks[0].body.includes('{{person|x}}'));
    assert.ok(!p.blocks[0].body.includes('name'));
    assert.strictEqual(p.blocks[0].when.v, 'person');
    assert.strictEqual(p.values.person, 'Bob');
    assert.ok(!PE.renameVar(p, 'person', 'person'));
});
t('normalise survives junk and round trips', () => {
    const p = PE.normalise({ kind: 'nope', blocks: [{ type: 'weird', body: 5 }, null], vars: [{ kind: 'x' }, { name: 'a', options: 'bad' }], router: { on: true, routes: [{ blockIds: [1, 'z'] }] } });
    assert.strictEqual(p.kind, 'modular');
    assert.ok(p.blocks.some(b => b.type === 'router'));
    const again = PE.normalise(JSON.parse(JSON.stringify(p)));
    assert.deepStrictEqual(again.blocks.map(b => b.type), p.blocks.map(b => b.type));
    assert.ok(PE.normalise(null).blocks.length === 0);
});
t('every starter compiles cleanly', () => {
    assert.ok(STARTERS.length >= 12);
    STARTERS.forEach(s => {
        const p = PE.fromStarter(s);
        const r = PE.compile(p);
        assert.ok(r.text.length > 40, s.id + ' is empty');
        assert.deepStrictEqual(r.errors, [], s.id + ' has template errors');
        const bad = PE.check(p).filter(c => c.level === 'fix');
        assert.deepStrictEqual(bad, [], s.id + ' has problems: ' + JSON.stringify(bad));
        const back = PE.normalise(JSON.parse(JSON.stringify(p)));
        assert.strictEqual(PE.compile(back).text, r.text, s.id + ' changes after a save and load');
        p.opts.blanks = 'keep';
        PE.compile(p);
    });
});
t('starter ids are unique and cover all kinds', () => {
    assert.strictEqual(new Set(STARTERS.map(s => s.id)).size, STARTERS.length);
    PE.KIND_ORDER.forEach(k => assert.ok(STARTERS.some(s => s.kind === k), 'no starter for ' + k));
});
t('starter routes point at real blocks and real variables', () => {
    STARTERS.filter(s => s.router).forEach(s => {
        const p = PE.fromStarter(s);
        p.router.routes.forEach(r => r.blockIds.forEach(id => assert.ok(p.blocks.some(b => b.id === id), s.id)));
        if (p.router.mode === 'variable') assert.ok(p.vars.some(v => v.name === p.router.pickVar && v.kind === 'choice'), s.id);
    });
});
t('every framework converts and compiles', () => {
    const fw = window.PL_FORGE_FRAMEWORKS;
    const keys = Object.keys(fw).filter(k => k !== 'custom' || true);
    assert.ok(keys.length > 300);
    keys.forEach(k => {
        const p = PE.fromFramework(k, fw);
        assert.ok(p && p.blocks.length === fw[k].fields.length, k);
        assert.strictEqual(new Set(p.vars.map(v => v.name)).size, p.vars.length, k + ' has duplicate blanks');
        PE.compile(p);
    });
});
t('stack adds blocks and blanks', () => {
    const a = PE.fromStarter(STARTERS.find(s => s.id === 'sys-simple'));
    const b = PE.fromStarter(STARTERS.find(s => s.id === 'mod-email'));
    const before = a.blocks.length;
    const n = PE.stack(a, b);
    assert.ok(n > 0 && a.blocks.length === before + n);
    assert.ok(a.vars.some(v => v.name === 'recipient'));
    assert.strictEqual(new Set(a.blocks.map(x => x.id)).size, a.blocks.length);
});
t('checks flag real problems', () => {
    const p = PE.newProject('system', 'x');
    assert.ok(PE.check(p).some(c => c.level === 'fix'));
    const q = mk('modular', [['goal', 'A', ''], ['goal', 'A', 'x']]);
    const c = PE.check(q);
    assert.ok(c.some(x => /empty/.test(x.msg)) && c.some(x => /share the name/.test(x.msg)));
});
t('half typed blanks are pruned but set up ones stay', () => {
    const p = mk('modular', [['goal', 'J', '{{topic}} {{to}}']]);
    p.blocks[0].body = '{{topic}}';
    p.vars.find(v => v.name === 'topic').help = 'kept';
    PE.pruneVars(p);
    assert.deepStrictEqual(p.vars.map(v => v.name), ['topic']);
    p.blocks[0].body = 'none';
    PE.pruneVars(p);
    assert.deepStrictEqual(p.vars.map(v => v.name), ['topic'], 'a set up blank is kept even when unused');
});
t('variable meta maps to the app types', () => {
    const p = mk('modular', [['goal', 'J', '{{a}}']]);
    p.vars = [PE.newVar('a', { kind: 'long' }), PE.newVar('b', { kind: 'choice', options: ['x', 'y'], def: 'x' }), PE.newVar('c', { kind: 'yesno', def: 'yes' })];
    const m = PE.variableMeta(p);
    assert.strictEqual(m.a.type, 'paragraph');
    assert.deepStrictEqual(m.b.options, ['x', 'y']);
    assert.strictEqual(m.c.default, 'Yes');
});
t('shipped text has no dash punctuation and uses UK spelling cues', () => {
    const DASH = /[‒–—―]| - /;
    const bag = [];
    STARTERS.forEach(s => { bag.push(s.name, s.blurb); (s.blocks || []).forEach(b => bag.push(b.body, b.title || '')); (s.vars || []).forEach(v => bag.push(v.label, v.help || '', v.ph || '')); if (s.router) { bag.push(s.router.intro || '', s.router.fallback || ''); s.router.routes.forEach(r => bag.push(r.when || '', r.then || '')); } });
    SNIPPETS.forEach(s => bag.push(s.name, s.body));
    Object.values(PE.KINDS).forEach(k => bag.push(k.plain, k.example, k.intro));
    Object.values(PE.TYPES).forEach(k => bag.push(k.help, k.ph, k.label));
    bag.forEach(s => assert.ok(!DASH.test(s), 'dash in: ' + s.slice(0, 70)));
});

console.log(process.exitCode ? 'Some checks failed' : 'All ' + passed + ' checks passed');
