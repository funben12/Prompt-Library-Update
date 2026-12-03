/* Meta Prompt Architect engine [PRO].
   Pure logic, no DOM, no network. Turns a project (a stack of building blocks, blanks and optional
   choices) into one finished prompt, and checks the project for problems.
   Exposes window.PLMeta (and module.exports in Node, for tests/meta-architect). */
(function (root) {
    'use strict';
    const PE = {};

    /* ---------- vocabulary ---------- */
    PE.KINDS = {
        meta: {
            label: 'Meta prompt', icon: 'hub',
            plain: 'A prompt that writes other prompts for you.',
            example: 'Give it a job, such as cold emails, and it hands back a polished prompt for that job.',
            intro: 'You are an expert prompt writer. Write one finished, ready to use prompt that follows the brief below. Do not carry out the brief yourself, and do not add any commentary before the prompt.'
        },
        modular: {
            label: 'Modular prompt', icon: 'view_module',
            plain: 'A prompt made of pieces you can switch on, off or swap.',
            example: 'Keep a tone piece, a format piece and a rules piece, and mix them for each job.',
            intro: ''
        },
        framework: {
            label: 'Framework prompt', icon: 'account_tree',
            plain: 'A prompt built on a proven recipe such as CO-STAR.',
            example: 'Pick a recipe, fill in each part, and get a well structured prompt.',
            intro: ''
        },
        system: {
            label: 'System prompt', icon: 'settings_suggest',
            plain: 'Standing instructions that tell an AI how to behave in every chat.',
            example: 'A support agent, a coding helper or a friendly assistant that always follows your rules.',
            intro: 'Follow these instructions in every reply. If two instructions seem to conflict, the one that appears first wins.'
        }
    };
    PE.KIND_ORDER = ['meta', 'modular', 'framework', 'system'];

    // Building block types. help is the plain language hint shown to the person editing.
    PE.TYPES = {
        role: { label: 'Who it is', title: 'Role', tag: 'role', icon: 'person', hue: 'teal', help: 'Who should the AI act as? One or two sentences.', ph: 'You are a patient, expert writing coach.' },
        goal: { label: 'The job', title: 'Objective', tag: 'objective', icon: 'flag', hue: 'blue', help: 'What do you want done? Say it plainly.', ph: 'Write a friendly reply to the message below.' },
        context: { label: 'Background', title: 'Context', tag: 'context', icon: 'info', hue: 'indigo', help: 'Facts the AI needs to know before it starts.', ph: 'The reader is new to this topic.' },
        audience: { label: 'Who it is for', title: 'Audience', tag: 'audience', icon: 'groups', hue: 'cyan', help: 'Who will read or use the answer?', ph: 'Busy managers who want the short version.' },
        input: { label: 'What it is given', title: 'Input', tag: 'input', icon: 'input', hue: 'amber', help: 'Describe what you will paste in. Use a blank to mark the spot.', ph: 'The text to work on:\n{{text}}' },
        steps: { label: 'Steps to follow', title: 'Steps', tag: 'steps', icon: 'format_list_numbered', hue: 'purple', help: 'The order the AI should work in.', ph: '1. Read the input.\n2. Pick out the key points.\n3. Write the answer.' },
        rules: { label: 'Rules', title: 'Rules', tag: 'rules', icon: 'gavel', hue: 'orange', help: 'Things it must always do.', ph: '- Keep it under 200 words.\n- Use plain English.' },
        never: { label: 'Never do', title: 'Never do', tag: 'never', icon: 'block', hue: 'red', help: 'Hard limits. Things it must never do.', ph: '- Never invent facts or sources.' },
        tone: { label: 'Tone and style', title: 'Tone and style', tag: 'tone', icon: 'record_voice_over', hue: 'pink', help: 'How it should sound.', ph: 'Warm, clear and direct.' },
        format: { label: 'Answer layout', title: 'Answer format', tag: 'output_format', icon: 'view_list', hue: 'green', help: 'What the answer should look like.', ph: 'A short heading, then three bullet points.' },
        examples: { label: 'Examples', title: 'Examples', tag: 'examples', icon: 'lightbulb', hue: 'amber', help: 'Show one or two good examples. It copies the pattern.', ph: 'Input: ...\nOutput: ...' },
        checks: { label: 'Self check', title: 'Check before answering', tag: 'self_check', icon: 'fact_check', hue: 'green', help: 'What it should check before it replies.', ph: 'Before answering, check that every rule above is followed.' },
        ask: { label: 'Ask me first', title: 'Questions first', tag: 'clarify', icon: 'help', hue: 'blue', help: 'Tell it when to ask questions before answering.', ph: 'If anything is unclear, ask up to three short questions before you start.' },
        metaspec: { label: 'What the new prompt must contain', title: 'The prompt must include', tag: 'prompt_requirements', icon: 'checklist', hue: 'purple', help: 'The parts the finished prompt has to have.', ph: '- A clear role\n- The task\n- The answer format\n- Blanks for anything that changes' },
        text: { label: 'Free text', title: 'Notes', tag: 'notes', icon: 'notes', hue: 'teal', help: 'Anything else. Write it in your own words.', ph: '' },
        router: { label: 'Choices', title: 'How to choose a path', tag: 'routing', icon: 'alt_route', hue: 'orange', help: 'Different requests get different paths.', ph: '' }
    };
    PE.TYPE_ORDER = ['role', 'goal', 'context', 'audience', 'input', 'steps', 'rules', 'never', 'tone', 'format', 'examples', 'checks', 'ask', 'metaspec', 'text'];

    PE.VAR_KINDS = {
        text: 'Short text',
        long: 'Long text',
        choice: 'Pick from a list',
        yesno: 'Yes or no',
        number: 'Number'
    };

    PE.FORMATS = { markdown: 'Headings (Markdown)', xml: 'Tags (XML)', plain: 'Plain capitals' };

    /* ---------- small helpers ---------- */
    const uid = p => p + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 7);
    PE.uid = uid;
    const norm = s => String(s == null ? '' : s).trim().toLowerCase();
    const truthy = v => { const s = norm(v); return s !== '' && s !== 'no' && s !== 'false' && s !== '0' && s !== 'off'; };
    PE.truthy = truthy;
    const humanise = n => { const s = String(n).replace(/[_-]+/g, ' ').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; };
    PE.humanise = humanise;
    const slugTag = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'section';
    const unq = s => String(s || '').trim().replace(/^["'](.*)["']$/, '$1');
    const estTokens = s => Math.ceil(String(s || '').length / 4);
    PE.estTokens = estTokens;
    const cleanName = s => String(s || '').replace(/[{}|#\/]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    PE.cleanName = cleanName;

    /* ---------- factories ---------- */
    PE.newBlock = function (type, o) {
        const t = PE.TYPES[type] || PE.TYPES.text;
        return Object.assign({ id: uid('b'), type: PE.TYPES[type] ? type : 'text', title: t.title, body: '', on: true, when: { v: '', op: 'is', val: '' } }, o || {});
    };
    PE.newVar = function (name, o) {
        return Object.assign({ name: cleanName(name), label: humanise(name), kind: 'text', def: '', options: [], help: '', ph: '', required: false }, o || {});
    };
    PE.newRouter = function () {
        return { on: false, mode: 'runtime', pickVar: '', title: 'How to choose a path', intro: '', fallback: '', trace: false, routes: [] };
    };
    PE.newRoute = function (label) {
        return { id: uid('r'), label: label || 'New path', when: '', then: '', blockIds: [], on: true };
    };
    PE.newProject = function (kind, name) {
        const now = new Date().toISOString();
        return {
            id: uid('p'), name: name || 'Untitled prompt', kind: PE.KINDS[kind] ? kind : 'modular', goal: '', framework: '',
            format: 'markdown', blocks: [], vars: [], values: {}, router: PE.newRouter(),
            opts: { blanks: 'fill', intro: true, number: false, reply: true }, introText: '', created: now, updated: now
        };
    };

    // Coerce anything (storage, import, a starter) into a valid project.
    PE.normalise = function (r) {
        r = r && typeof r === 'object' ? r : {};
        const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
        const p = PE.newProject(r.kind, str(r.name, 120) || 'Untitled prompt');
        if (typeof r.id === 'string' && r.id) p.id = r.id.slice(0, 40);
        p.goal = str(r.goal, 2000);
        p.framework = str(r.framework, 40);
        p.format = PE.FORMATS[r.format] ? r.format : 'markdown';
        p.introText = str(r.introText, 4000);
        const o = r.opts && typeof r.opts === 'object' ? r.opts : {};
        p.opts = { blanks: o.blanks === 'keep' ? 'keep' : 'fill', intro: o.intro !== false, number: !!o.number, reply: o.reply !== false };
        p.created = str(r.created, 40) || p.created;
        p.updated = str(r.updated, 40) || p.updated;
        p.blocks = (Array.isArray(r.blocks) ? r.blocks : []).slice(0, 200).map(b => {
            b = b && typeof b === 'object' ? b : {};
            const nb = PE.newBlock(b.type);
            if (typeof b.id === 'string' && b.id) nb.id = b.id.slice(0, 40);
            nb.title = str(b.title, 120) || nb.title;
            nb.body = str(b.body, 60000);
            nb.on = b.on !== false;
            const w = b.when && typeof b.when === 'object' ? b.when : {};
            nb.when = { v: str(w.v, 40), op: ['is', 'isnot', 'has', 'empty'].includes(w.op) ? w.op : 'is', val: str(w.val, 200) };
            return nb;
        });
        p.vars = (Array.isArray(r.vars) ? r.vars : []).slice(0, 80).map(v => {
            v = v && typeof v === 'object' ? v : {};
            const nv = PE.newVar(str(v.name, 40) || 'blank');
            nv.label = str(v.label, 80) || nv.label;
            nv.kind = PE.VAR_KINDS[v.kind] ? v.kind : 'text';
            nv.def = str(v.def, 2000);
            nv.options = (Array.isArray(v.options) ? v.options : []).map(x => str(x, 80).trim()).filter(Boolean).slice(0, 40);
            nv.help = str(v.help, 300);
            nv.ph = str(v.ph, 300);
            nv.required = !!v.required;
            return nv;
        }).filter(v => v.name);
        p.values = {};
        if (r.values && typeof r.values === 'object') Object.keys(r.values).slice(0, 120).forEach(k => { if (typeof r.values[k] === 'string') p.values[k] = r.values[k].slice(0, 20000); });
        const rt = r.router && typeof r.router === 'object' ? r.router : {};
        p.router = Object.assign(PE.newRouter(), {
            on: !!rt.on, mode: rt.mode === 'variable' ? 'variable' : 'runtime', pickVar: str(rt.pickVar, 40),
            title: str(rt.title, 120) || 'How to choose a path', intro: str(rt.intro, 2000), fallback: str(rt.fallback, 2000), trace: !!rt.trace
        });
        p.router.routes = (Array.isArray(rt.routes) ? rt.routes : []).slice(0, 30).map(x => {
            x = x && typeof x === 'object' ? x : {};
            const nr = PE.newRoute(str(x.label, 80) || 'Path');
            if (typeof x.id === 'string' && x.id) nr.id = x.id.slice(0, 40);
            nr.when = str(x.when, 1000);
            nr.then = str(x.then, 4000);
            nr.blockIds = (Array.isArray(x.blockIds) ? x.blockIds : []).filter(i => typeof i === 'string').slice(0, 100);
            nr.on = x.on !== false;
            return nr;
        });
        // The choices block and the router switch always agree.
        const hasRouterBlock = p.blocks.some(b => b.type === 'router');
        if (p.router.on && !hasRouterBlock) p.blocks.push(PE.newBlock('router'));
        if (!p.router.on) p.blocks = p.blocks.filter(b => b.type !== 'router');
        if (hasRouterBlock) p.blocks = p.blocks.filter((b, i, a) => b.type !== 'router' || a.findIndex(x => x.type === 'router') === i);
        PE.syncVars(p);
        return p;
    };

    /* ---------- blanks: detect, sync, rename ---------- */
    const TAG_RE = /\{\{([^{}]*)\}\}/g;
    const condNames = c => {
        let s = String(c || '').trim().replace(/^not\s+/i, '');
        let m = /^(.+?)\s+is\s+not\s+.+$/i.exec(s) || /^(.+?)\s+is\s+.+$/i.exec(s);
        if (m) s = m[1];
        return cleanName(s);
    };
    // Every blank name used in a piece of text, in order of first use.
    PE.detectVars = function (text) {
        const out = [];
        const add = n => { n = cleanName(n); if (n && !out.includes(n)) out.push(n); };
        String(text || '').replace(TAG_RE, (m, inner) => {
            const t = inner.trim();
            if (/^#if\s/i.test(t)) add(condNames(t.slice(4)));
            else if (t === '/if' || /^else$/i.test(t) || t.startsWith('#') || t.startsWith('/')) { /* structure tag */ } else add(t.split('|')[0]);
            return m;
        });
        return out;
    };
    // Every piece of text in a project that can hold blanks.
    PE.texts = function (p) {
        const t = [p.introText];
        p.blocks.forEach(b => t.push(b.body));
        const r = p.router || {};
        t.push(r.intro, r.fallback);
        (r.routes || []).forEach(x => t.push(x.when, x.then));
        return t.filter(Boolean);
    };
    PE.usedVars = function (p) {
        const out = [];
        PE.texts(p).forEach(s => PE.detectVars(s).forEach(n => { if (!out.includes(n)) out.push(n); }));
        p.blocks.forEach(b => { if (b.when && b.when.v && !out.includes(b.when.v)) out.push(b.when.v); });
        if (p.router && p.router.mode === 'variable' && p.router.pickVar && !out.includes(p.router.pickVar)) out.push(p.router.pickVar);
        return out;
    };
    // Add a blank to the list for every name the text uses. Never removes one the person set up.
    PE.syncVars = function (p) {
        PE.usedVars(p).forEach(n => { if (!p.vars.some(v => v.name === n)) p.vars.push(PE.newVar(n)); });
        return p;
    };
    // Drop blanks that nothing uses and the person never set up. Keeps half typed names from piling up.
    PE.pruneVars = function (p) {
        const used = PE.usedVars(p);
        p.vars = p.vars.filter(v => used.includes(v.name) || v.kind !== 'text' || v.def || v.help || v.ph || v.options.length || v.required || v.label !== humanise(v.name) || (p.values && p.values[v.name]));
        return p;
    };
    // Rename a blank everywhere it is used.
    PE.renameVar = function (p, from, to) {
        to = cleanName(to);
        if (!to || to === from || p.vars.some(v => v.name === to)) return false;
        const mapTags = s => String(s || '').replace(TAG_RE, (m, inner) => {
            const t = inner.trim();
            if (/^#if\s/i.test(t)) {
                const cond = t.slice(4).trim();
                const neg = /^not\s+/i.test(cond);
                let rest = cond.replace(/^not\s+/i, '');
                const mm = /^(.+?)(\s+is(?:\s+not)?\s+.+)$/i.exec(rest);
                const name = mm ? mm[1].trim() : rest.trim();
                if (cleanName(name) !== from) return m;
                return '{{#if ' + (neg ? 'not ' : '') + to + (mm ? mm[2] : '') + '}}';
            }
            if (t.startsWith('#') || t.startsWith('/') || /^else$/i.test(t)) return m;
            const parts = t.split('|');
            if (cleanName(parts[0]) !== from) return m;
            parts[0] = to;
            return '{{' + parts.join('|') + '}}';
        });
        p.introText = mapTags(p.introText);
        p.blocks.forEach(b => { b.body = mapTags(b.body); if (b.when && b.when.v === from) b.when.v = to; });
        const r = p.router;
        r.intro = mapTags(r.intro); r.fallback = mapTags(r.fallback);
        if (r.pickVar === from) r.pickVar = to;
        r.routes.forEach(x => { x.when = mapTags(x.when); x.then = mapTags(x.then); });
        const v = p.vars.find(x => x.name === from);
        if (v) { v.name = to; if (v.label === humanise(from)) v.label = humanise(to); }
        if (Object.prototype.hasOwnProperty.call(p.values, from)) { p.values[to] = p.values[from]; delete p.values[from]; }
        return true;
    };

    /* ---------- templating ---------- */
    PE.values = function (p) {
        const out = {};
        (p.vars || []).forEach(v => {
            const raw = p.values && p.values[v.name];
            out[v.name] = raw != null && String(raw) !== '' ? String(raw) : (v.def || '');
        });
        return out;
    };
    function evalCond(str, vals) {
        let s = String(str || '').trim();
        let neg = false;
        if (/^not\s+/i.test(s)) { neg = true; s = s.replace(/^not\s+/i, ''); }
        let res, m;
        if ((m = /^(.+?)\s+is\s+not\s+(.+)$/i.exec(s))) res = norm(vals[cleanName(m[1])]) !== norm(unq(m[2]));
        else if ((m = /^(.+?)\s+is\s+(.+)$/i.exec(s))) res = norm(vals[cleanName(m[1])]) === norm(unq(m[2]));
        else res = truthy(vals[cleanName(s)]);
        return neg ? !res : res;
    }
    PE.evalCond = evalCond;
    function testWhen(w, vals) {
        if (!w || !w.v) return true;
        const cur = vals[w.v] || '';
        if (w.op === 'is') return norm(cur) === norm(w.val);
        if (w.op === 'isnot') return norm(cur) !== norm(w.val);
        if (w.op === 'has') return truthy(cur);
        if (w.op === 'empty') return !truthy(cur);
        return true;
    }
    PE.testWhen = testWhen;

    // Pick the right branch of every if tag. Nesting is allowed.
    function resolveIfs(t, vals, errs) {
        let out = '';
        let i = 0;
        for (;;) {
            const s = t.indexOf('{{#if ', i);
            if (s < 0) { out += t.slice(i); break; }
            out += t.slice(i, s);
            const e = t.indexOf('}}', s);
            if (e < 0) { errs.push('A show/hide tag is missing its closing brackets.'); out += t.slice(s); break; }
            const cond = t.slice(s + 6, e);
            let depth = 1, elseAt = -1, end = -1, m;
            const re = /\{\{(#if |\/if\}\}|else\}\})/g;
            re.lastIndex = e + 2;
            while ((m = re.exec(t))) {
                if (m[1] === '#if ') depth++;
                else if (m[1] === '/if}}') { depth--; if (depth === 0) { end = m.index; break; } }
                else if (depth === 1 && elseAt < 0) elseAt = m.index;
            }
            if (end < 0) { errs.push('The show/hide tag for "' + cond.trim() + '" has no matching end.'); out += t.slice(s); break; }
            const yes = t.slice(e + 2, elseAt < 0 ? end : elseAt);
            const no = elseAt < 0 ? '' : t.slice(elseAt + 8, end);
            out += resolveIfs(evalCond(cond, vals) ? yes : no, vals, errs);
            i = end + 7;
        }
        return out;
    }
    const tidy = s => String(s).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    // Resolve show/hide tags, then fill blanks (or keep them) according to the mode.
    PE.applyTpl = function (text, vals, mode, errs) {
        const e = errs || [];
        let t = resolveIfs(String(text || ''), vals, e);
        t = t.replace(TAG_RE, (m, inner) => {
            const raw = inner.trim();
            if (raw.startsWith('#') || raw.startsWith('/') || /^else$/i.test(raw)) return m;
            const parts = raw.split('|');
            const name = cleanName(parts[0]);
            if (mode === 'keep') return '{{' + name + '}}';
            const v = vals[name];
            if (v != null && String(v).trim() !== '') return String(v);
            if (parts.length > 1 && parts.slice(1).join('|').trim()) return parts.slice(1).join('|').trim();
            return '{{' + name + '}}';
        });
        return tidy(t);
    };

    /* ---------- compile ---------- */
    function renderSection(title, body, fmt, level, tag, num) {
        const head = (num ? num + '. ' : '') + title;
        if (fmt === 'xml') return '<' + tag + '>\n' + body + '\n</' + tag + '>';
        if (fmt === 'plain') return head.toUpperCase() + '\n' + body;
        return '#'.repeat(level) + ' ' + head + '\n\n' + body;
    }
    function activeRouteOf(p, vals) {
        const r = p.router;
        if (!r || !r.on || r.mode !== 'variable' || !r.pickVar) return null;
        const cur = norm(vals[r.pickVar]);
        if (!cur) return null;
        return (r.routes || []).find(x => x.on !== false && norm(x.label) === cur) || null;
    }
    PE.activeRoute = activeRouteOf;

    // Which blocks are in the output, in order, and which paths own which blocks.
    function plan(p, vals) {
        const owned = {};
        const r = p.router;
        if (r && r.on) (r.routes || []).forEach(x => (x.blockIds || []).forEach(id => { (owned[id] = owned[id] || []).push(x); }));
        const act = r && r.on && r.mode === 'variable' ? activeRouteOf(p, vals) : null;
        const list = [];
        p.blocks.forEach(b => {
            if (!b.on || !testWhen(b.when, vals)) return;
            if (b.type === 'router') { if (r && r.on) list.push(b); return; }
            if (owned[b.id]) {
                if (r.mode === 'runtime') return; // lives inside its path
                if (!owned[b.id].includes(act)) return; // not the chosen path
            }
            list.push(b);
        });
        return { list, owned, act };
    }

    function routerSection(p, vals, ctx, fmt, mode, errs) {
        const r = p.router;
        const T = s => PE.applyTpl(s, vals, mode, errs);
        const num = ctx.num;
        const routes = (r.routes || []).filter(x => x.on !== false);
        const inner = x => (x.blockIds || []).map(id => p.blocks.find(b => b.id === id)).filter(b => b && b.on && b.type !== 'router' && testWhen(b.when, vals))
            .map(b => ({ b, text: T(b.body) })).filter(o => o.text);
        if (r.mode === 'variable') {
            const act = ctx.act;
            if (!act) {
                const fb = T(r.fallback);
                return fb ? renderSection(T(r.title) || 'Approach', fb, fmt, 2, slugTag(r.title || 'approach'), num) : '';
            }
            const parts = [];
            const then = T(act.then);
            if (then) parts.push(then);
            const t = parts.join('\n\n');
            return t ? renderSection(T(act.label), t, fmt, 2, slugTag(act.label), num) : '';
        }
        // runtime: the AI picks from the paths
        const trace = r.trace ? ' Begin your reply with one line that names the path you chose, for example: Path: ' + (routes[0] ? routes[0].label : 'Name') + '.' : '';
        const intro = T(r.intro) || 'First read the request and decide which one path below fits it best. Then follow only that path.' + trace;
        const introFull = r.intro && r.trace ? intro + trace : intro;
        const chunks = [];
        routes.forEach((x, i) => {
            const lines = [];
            const when = T(x.when);
            const then = T(x.then);
            const kids = inner(x);
            if (fmt === 'xml') {
                let s = '<path name="' + String(x.label).replace(/"/g, '&quot;') + '">';
                if (when) s += '\n<use_when>' + when + '</use_when>';
                if (then) s += '\n<then>' + then + '</then>';
                kids.forEach(k => { const tg = slugTag(k.b.title); s += '\n<' + tg + '>\n' + k.text + '\n</' + tg + '>'; });
                chunks.push(s + '\n</path>');
            } else if (fmt === 'plain') {
                let s = 'PATH ' + (i + 1) + ': ' + x.label;
                if (when) s += '\nUse this when: ' + when;
                if (then) s += '\n' + then;
                kids.forEach(k => { s += '\n\n' + k.b.title + ':\n' + k.text; });
                chunks.push(s);
            } else {
                lines.push('### Path: ' + x.label);
                if (when) lines.push('**Use this when:** ' + when);
                if (then) lines.push(then);
                kids.forEach(k => lines.push('#### ' + k.b.title + '\n\n' + k.text));
                chunks.push(lines.join('\n\n'));
            }
        });
        const fb = T(r.fallback);
        if (fb) {
            if (fmt === 'xml') chunks.push('<fallback>\n' + fb + '\n</fallback>');
            else if (fmt === 'plain') chunks.push('IF NOTHING FITS\n' + fb);
            else chunks.push('### If nothing fits\n\n' + fb);
        }
        if (!chunks.length && !introFull) return '';
        const body = (fmt === 'xml' ? introFull + '\n' + chunks.join('\n') : introFull + '\n\n' + chunks.join('\n\n')).trim();
        return renderSection(T(r.title) || 'How to choose a path', body, fmt, 2, 'routing', num);
    }

    PE.compile = function (p) {
        const vals = PE.values(p);
        const errs = [];
        const mode = p.opts && p.opts.blanks === 'keep' ? 'keep' : 'fill';
        const fmt = p.format;
        const { list, act } = plan(p, vals);
        const sections = [];
        let n = 0;
        list.forEach(b => {
            let text;
            const num = p.opts && p.opts.number ? ++n : 0;
            if (b.type === 'router') text = routerSection(p, vals, { act, num }, fmt, mode, errs);
            else {
                const body = PE.applyTpl(b.body, vals, mode, errs);
                text = body ? renderSection(b.title, body, fmt, 2, slugTag(b.title), num) : '';
                if (!body && num) n--;
            }
            if (text) sections.push({ id: b.id, title: b.title, text, tokens: estTokens(text) });
        });
        const kind = PE.KINDS[p.kind] || PE.KINDS.modular;
        const parts = [];
        if (!p.opts || p.opts.intro !== false) {
            const intro = p.introText ? PE.applyTpl(p.introText, vals, mode, errs) : kind.intro;
            if (intro) parts.push(intro);
        }
        sections.forEach(s => parts.push(s.text));
        if (p.kind === 'meta' && (!p.opts || p.opts.reply !== false)) {
            const reply = 'Reply in this order:\n1. The finished prompt, in a single code block.\n2. A short list of any blanks the person still has to fill in, each written inside double curly brackets.\n3. One sentence on how to use it.';
            parts.push(renderSection('Your reply', reply, fmt, 2, 'your_reply', 0));
        }
        const text = parts.join('\n\n');
        const used = [];
        (text.match(TAG_RE) || []).forEach(m => { const n2 = cleanName(m.slice(2, -2)); if (n2 && !used.includes(n2)) used.push(n2); });
        return { text, tokens: estTokens(text), chars: text.length, words: (text.match(/\S+/g) || []).length, sections, blanksLeft: used, activeRoute: act, errors: errs };
    };

    /* ---------- checks ---------- */
    // level: fix (breaks the result), look (probably wrong), tip (could be better). Plain language only.
    PE.check = function (p) {
        const out = [];
        const add = (level, msg, blockId) => out.push({ level, msg, blockId: blockId || '' });
        const vals = PE.values(p);
        const real = p.blocks.filter(b => b.type !== 'router');
        const live = real.filter(b => b.on);
        if (!live.length) add('fix', 'Every block is switched off, so there is nothing to build. Switch one on or add a block.');
        live.forEach(b => {
            if (!String(b.body || '').trim()) add('look', 'The block "' + b.title + '" is empty, so it is left out.', b.id);
        });
        const titles = {};
        real.forEach(b => { const k = norm(b.title); titles[k] = (titles[k] || 0) + 1; });
        Object.keys(titles).forEach(k => { if (titles[k] > 1) add('look', 'Two blocks share the name "' + k + '". Rename one so the result is easy to read.'); });
        const errs = [];
        p.blocks.forEach(b => PE.applyTpl(b.body, vals, 'fill', errs));
        [...new Set(errs)].forEach(m => add('fix', m));
        const used = PE.usedVars(p);
        (p.vars || []).forEach(v => {
            if (!used.includes(v.name)) add('tip', 'The blank "' + v.label + '" is not used anywhere. You can delete it.');
            const cur = vals[v.name] || '';
            if (v.required && !String(cur).trim()) add('look', 'Please fill in "' + v.label + '".');
            if (v.kind === 'choice' && cur && v.options.length && !v.options.some(o => norm(o) === norm(cur))) add('look', 'The answer for "' + v.label + '" is not in its list.');
            if (v.kind === 'choice' && !v.options.length) add('look', 'The blank "' + v.label + '" is a list but has no options yet.');
        });
        if (p.router && p.router.on) {
            const r = p.router;
            const routes = (r.routes || []).filter(x => x.on !== false);
            if (!routes.length) add('look', 'Choices are on, but there are no paths yet.');
            const seen = {};
            routes.forEach(x => {
                const k = norm(x.label); seen[k] = (seen[k] || 0) + 1;
                if (r.mode === 'runtime' && !String(x.when || '').trim()) add('look', 'The path "' + x.label + '" does not say when to use it.');
                if (!String(x.then || '').trim() && !(x.blockIds || []).length) add('look', 'The path "' + x.label + '" has no instruction and no blocks.');
                (x.blockIds || []).forEach(id => { if (!p.blocks.some(b => b.id === id)) add('look', 'The path "' + x.label + '" uses a block that no longer exists.'); });
            });
            Object.keys(seen).forEach(k => { if (seen[k] > 1) add('look', 'Two paths are both called "' + k + '".'); });
            if (r.mode === 'variable') {
                const v = (p.vars || []).find(x => x.name === r.pickVar);
                if (!v) add('fix', 'Choose which blank decides the path.');
                else {
                    if (v.kind !== 'choice') add('look', 'The blank that decides the path works best as a list. Set "' + v.label + '" to "Pick from a list".');
                    if (!activeRouteOf(p, vals)) add('look', 'The current answer for "' + v.label + '" does not match any path' + (String(r.fallback || '').trim() ? ', so the fallback is used.' : '.'));
                }
            }
            if (r.mode === 'runtime' && !String(r.fallback || '').trim()) add('tip', 'Add a fallback so the AI knows what to do when no path fits.');
        }
        const kind = p.kind;
        if (kind === 'meta' && !live.some(b => b.type === 'metaspec' || b.type === 'goal')) add('tip', 'A meta prompt works best with a "The job" block that says what prompt to write.');
        if (kind === 'system' && !live.some(b => b.type === 'rules' || b.type === 'never')) add('tip', 'A system prompt is stronger with a "Rules" or "Never do" block.');
        if (kind !== 'meta' && live.length && !live.some(b => b.type === 'format')) add('tip', 'Add an "Answer layout" block so the answer comes back in the shape you want.');
        const res = PE.compile(p);
        if (res.tokens > 3000) add('look', 'The prompt is long (about ' + res.tokens.toLocaleString('en-GB') + ' tokens). Shorter prompts are usually followed more closely.');
        else if (live.length && res.tokens < 25) add('tip', 'The prompt is very short. More detail usually gives better answers.');
        return out;
    };

    /* ---------- building from frameworks and starters ---------- */
    // Turn a Prompt Forge framework into blocks and blanks, one per part of the recipe.
    PE.fromFramework = function (key, frameworks) {
        const fw = frameworks && frameworks[key];
        if (!fw) return null;
        const p = PE.newProject('framework', fw.label || key);
        p.framework = key;
        p.goal = fw.title || '';
        const used = {};
        (fw.fields || []).forEach((f, i) => {
            let name = cleanName(String(f.id || '').replace(/^forge/, '').replace(/([a-z])([A-Z])/g, '$1 $2')).toLowerCase() || 'part ' + (i + 1);
            while (used[name]) name += ' 2';
            used[name] = 1;
            p.blocks.push(PE.newBlock('text', { title: f.label || name, body: '{{' + name + '}}' }));
            p.vars.push(PE.newVar(name, { label: f.label || humanise(name), kind: (f.rows || 2) >= 3 ? 'long' : 'text', help: f.hint || '', ph: f.placeholder || '', required: !!f.required }));
        });
        return p;
    };
    // Turn a plain starter (data) into a project.
    PE.fromStarter = function (s) {
        const p = PE.newProject(s.kind, s.name);
        p.goal = s.blurb || '';
        if (s.format) p.format = s.format;
        if (s.opts) Object.assign(p.opts, s.opts);
        const ids = {};
        p.blocks = (s.blocks || []).map(b => {
            const nb = PE.newBlock(b.type, { title: b.title || (PE.TYPES[b.type] || PE.TYPES.text).title, body: b.body || '', on: b.on !== false });
            if (b.when) nb.when = Object.assign({ v: '', op: 'is', val: '' }, b.when);
            if (b.key) ids[b.key] = nb.id;
            return nb;
        });
        p.vars = (s.vars || []).map(v => PE.newVar(v.name, v));
        p.values = Object.assign({}, s.values || {});
        if (s.router) {
            p.router = Object.assign(PE.newRouter(), s.router, { on: true });
            p.router.routes = (s.router.routes || []).map(x => {
                const nr = PE.newRoute(x.label);
                nr.when = x.when || ''; nr.then = x.then || '';
                nr.blockIds = (x.blocks || []).map(k => ids[k]).filter(Boolean);
                return nr;
            });
            const at = s.router.at != null ? Math.min(s.router.at, p.blocks.length) : p.blocks.length;
            p.blocks.splice(at, 0, PE.newBlock('router', { title: p.router.title }));
        }
        PE.syncVars(p);
        return p;
    };
    // Stack blocks (and the blanks they use) from another project onto this one.
    PE.stack = function (p, other) {
        const src = PE.normalise(JSON.parse(JSON.stringify(other)));
        const idMap = {};
        const added = [];
        src.blocks.forEach(b => {
            if (b.type === 'router') return;
            const nb = Object.assign({}, b, { id: uid('b') });
            idMap[b.id] = nb.id;
            p.blocks.push(nb);
            added.push(nb);
        });
        src.vars.forEach(v => { if (!p.vars.some(x => x.name === v.name)) p.vars.push(v); });
        Object.keys(src.values || {}).forEach(k => { if (!(k in p.values)) p.values[k] = src.values[k]; });
        if (src.router && src.router.on && src.router.routes.length && !p.router.on) {
            p.router = Object.assign({}, src.router, { routes: src.router.routes.map(x => Object.assign({}, x, { id: uid('r'), blockIds: x.blockIds.map(i => idMap[i]).filter(Boolean) })) });
            p.blocks.push(PE.newBlock('router', { title: p.router.title }));
        }
        PE.syncVars(p);
        return added.length;
    };

    // Turn the router on or off, keeping the stack and the switch in step.
    PE.setRouter = function (p, on) {
        p.router.on = !!on;
        const has = p.blocks.some(b => b.type === 'router');
        if (on && !has) {
            const at = p.blocks.findIndex(b => b.type === 'format' || b.type === 'checks');
            p.blocks.splice(at < 0 ? p.blocks.length : at, 0, PE.newBlock('router', { title: p.router.title }));
        }
        if (!on) p.blocks = p.blocks.filter(b => b.type !== 'router');
    };

    // Shape used when saving to the library: variable_meta for the app's own variable types.
    PE.variableMeta = function (p) {
        const meta = {};
        (p.vars || []).forEach(v => {
            if (v.kind === 'long') meta[v.name] = { type: 'paragraph', default: v.def || '' };
            else if (v.kind === 'choice') meta[v.name] = { type: 'dropdown', default: v.def || '', options: v.options.slice() };
            else if (v.kind === 'yesno') meta[v.name] = { type: 'dropdown', default: v.def === 'yes' ? 'Yes' : '', options: ['Yes', 'No'] };
            else if (v.kind === 'number') meta[v.name] = { type: 'number', default: v.def || '' };
            else meta[v.name] = { type: 'text', default: v.def || '' };
        });
        return meta;
    };

    root.PLMeta = PE;
    if (typeof module !== 'undefined' && module.exports) module.exports = PE;
})(typeof window !== 'undefined' ? window : globalThis);
