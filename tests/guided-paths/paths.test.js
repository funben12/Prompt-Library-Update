// Checks every guided path points at a real workspace and every prompt box it fills exists. Run: node tests/guided-paths/paths.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..', '..', 'static');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const win = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
const ctx = { window: win, document: { createElement() {}, body: {} }, console, Element: { prototype: {} }, Event: function () {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'guided-paths.js'), 'utf8'), ctx);
const gp = win.__gp;
let bad = 0;
const fail = m => { bad++; console.log('FAIL ' + m); };
const opens = new Set([...html.matchAll(/data-open="(open\w+)"/g)].map(m => m[1]));
Object.entries(gp.ADAPT).forEach(([ws, a]) => {
  if (!opens.has(ws)) fail('adapter for ' + ws + ' has no launcher card');
  [a.in, a.out].filter(Boolean).forEach(sel => { if (!html.includes('id="' + sel.slice(1) + '"') && !fs.readFileSync(path.join(root, 'rewrite-workspace.js'), 'utf8').includes('id="' + sel.slice(1) + '"')) fail(ws + ': ' + sel + ' not found in the markup'); });
});
gp.PATHS.forEach(p => {
  if (p.steps.length < 2 || p.steps.length > 4) fail(p.id + ' should have 2 to 4 steps');
  p.steps.forEach((s, i) => {
    if (!opens.has(s.ws)) fail(p.id + ' step ' + (i + 1) + ': ' + s.ws + ' has no launcher card');
    if (!gp.ADAPT[s.ws]) fail(p.id + ' step ' + (i + 1) + ': ' + s.ws + ' has no adapter');
    if (p.start === 'prompt' && i === 0 && !(gp.ADAPT[s.ws] && gp.ADAPT[s.ws].in)) fail(p.id + ': first step cannot take a prompt');
  });
});
console.log(bad ? bad + ' failed' : gp.PATHS.length + ' paths and ' + Object.keys(gp.ADAPT).length + ' adapters ok');
process.exit(bad ? 1 : 0);
