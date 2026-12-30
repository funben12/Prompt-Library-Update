const assert = require('assert');
const C = require('../js/core.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('blanks: three syntaxes, ordered, unique', () => {
  assert.deepStrictEqual(C.detectBlanks('Hi [[name]], {{topic}} and ((tone)) then [[name]]'), ['name', 'topic', 'tone']);
  assert.deepStrictEqual(C.detectBlanks('no blanks [] {} ()'), []);
  assert.deepStrictEqual(C.detectBlanks('[[ spaced ]]'), ['spaced']);
});
t('fill: replaces all, empty stays', () => {
  const r = C.fill('A [[x]] B [[x]] C {{y}}', { x: '1', y: '' });
  assert.strictEqual(r.text, 'A 1 B 1 C {{y}}'); assert.strictEqual(r.unfilled, 1);
  assert.strictEqual(C.fill('[[a]]', { a: '$&' }).text, '$&');
});
t('markdown import', () => {
  const md = '# Board\n---\n## Write email\n> Clear email\nCategories: Writing, Business\nTags: email, work\nWrite to [[person]].\n---\n## Two\nBody two\n```\n# not a heading\n```';
  const r = C.parseImport(md);
  assert.strictEqual(r.format, 'markdown'); assert.strictEqual(r.prompts.length, 2);
  assert.deepStrictEqual(r.prompts[0].categories, ['Writing', 'Business']);
  assert.strictEqual(r.prompts[0].description, 'Clear email');
  assert.ok(r.prompts[1].content.includes('# not a heading'));
});
t('desktop export json maps fields', () => {
  const json = JSON.stringify({ prompts: [{ id: 7, title: 'T', content: 'C [[a]]', categories: 'X, Y', tags: ['t1'], is_favorite: 1, variable_meta: '{"a":{"type":"select","options":["p","q"],"default":"p"}}', folder: 'F' }, { title: 'empty', content: ' ' }] });
  const r = C.parseImport(json);
  assert.strictEqual(r.prompts.length, 1); assert.strictEqual(r.skipped, 1);
  const p = r.prompts[0];
  assert.ok(/^p_/.test(p.id)); assert.strictEqual(p.favorite, true); assert.deepStrictEqual(p.meta.a, { type: 'choice', options: ['p', 'q'], default: 'p' });
  assert.strictEqual(p.folder, 'F');
});
t('round trip keeps uid and detects duplicates', () => {
  const lib = C.emptyLibrary();
  lib.prompts = ['one', 'two', 'three'].map((x, i) => C.toPrompt({ title: x, content: x + ' [[b]]', categories: ['c'] }, 1000 + i));
  const again = C.parseImport(C.exportText(lib));
  assert.deepStrictEqual(again.prompts.map(p => p.id), lib.prompts.map(p => p.id));
  const plan = C.planImport(lib, again.prompts);
  assert.strictEqual(plan.dup.length, 3); assert.strictEqual(plan.add.length, 0);
  const other = C.parseImport(JSON.stringify([{ title: 'one', content: 'ONE   [[b]]' }, { title: 'new', content: 'x' }]));
  const p2 = C.planImport(lib, other.prompts);
  assert.strictEqual(p2.dup.length, 1); assert.strictEqual(p2.add.length, 1);
});
t('split backup parts each parse and recombine', () => {
  const lib = C.emptyLibrary();
  for (let i = 0; i < 40; i++) lib.prompts.push(C.toPrompt({ title: 'P' + i, content: 'x'.repeat(300) + ' "quote" {brace} \\ ' + i, tags: ['a'] }, 1000 + i));
  const s = C.splitBackup(lib, 3800);
  assert.ok(s.parts.length > 2); assert.strictEqual(s.oversize, 0);
  s.parts.forEach(p => assert.ok(p.length <= 3800));
  for (const glue of ['', '\n', '\n\n  ']) {
    const r = C.parseImport(s.parts.join(glue));
    assert.strictEqual(r.prompts.length, 40, 'glue ' + JSON.stringify(glue));
  }
  const lossy = C.parseImport(s.parts[0] + s.parts[1].slice(0, -20));
  assert.ok(lossy.error, 'truncated part reported');
});
t('merge: newest wins, deletes stick, old tombstones expire', () => {
  const a = { v: 1, updated: 5, prompts: [{ id: 'p_a', updated: 10, content: 'old' }, { id: 'p_b', updated: 10, content: 'b' }], deleted: {} };
  const b = { v: 1, updated: 9, prompts: [{ id: 'p_a', updated: 20, content: 'new' }], deleted: { p_b: 15 } };
  const m = C.merge(a, b, 100);
  assert.deepStrictEqual(m.prompts.map(p => p.id + ':' + p.content), ['p_a:new']);
  assert.strictEqual(m.deleted.p_b, 15);
  const old = C.merge(a, { v: 1, updated: 1, prompts: [], deleted: { p_z: 1 } }, 1 + 91 * 86400000);
  assert.ok(!('p_z' in old.deleted));
});
t('search and categories', () => {
  const ps = [C.toPrompt({ title: 'Email writer', content: 'draft', categories: ['Writing'], tags: ['mail'] }, 1), C.toPrompt({ title: 'Code review', content: 'review code for email bugs', categories: ['Code'], is_favorite: 1 }, 2)];
  assert.strictEqual(C.search(ps, 'email', 'all')[0].title, 'Email writer');
  assert.strictEqual(C.search(ps, 'email', 'Code').length, 1);
  assert.strictEqual(C.search(ps, '', 'saved').length, 1);
  assert.strictEqual(C.search(ps, 'mail writer', 'all').length, 1);
  assert.deepStrictEqual(C.categoriesOf(ps).map(c => c.name), ['Code', 'Writing']);
});
t('fitToBudget keeps saved first and chunking round trips', () => {
  const lib = C.emptyLibrary();
  for (let i = 0; i < 20; i++) lib.prompts.push(C.toPrompt({ title: 'P' + i, content: 'y'.repeat(900), is_favorite: i === 19 ? 1 : 0 }, 1000 + i));
  const f = C.fitToBudget(lib, 5000);
  assert.ok(f.omitted > 0); assert.ok(f.lib.prompts.some(p => p.title === 'P19'));
  assert.ok(JSON.stringify(f.lib).length <= 5000);
  const txt = JSON.stringify(lib);
  assert.strictEqual(C.chunk(txt, 4000).join(''), txt);
});
t('bad input errors, no throw', () => {
  assert.ok(C.parseImport('').error); assert.ok(C.parseImport('{"prompts":').error); assert.ok(C.parseImport('# only heading').error);
});
console.log(n + ' tests passed');
