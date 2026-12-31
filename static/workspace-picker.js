/* Workspace picker: say what you want to do and get the right workspace, or browse all of them.
   Reads everything from window.PLWS (workspace-registry.js). Previews come from window.PLWS_PREVIEW when it exists.
   Matching is local keyword scoring: no cloud, no API key. Shelves, favourites and recents are PLWS data, untouched.
   Root element #wsPickerOverlay is filled once on first open. Every id and class is prefixed wsp.
   Opens with window.PL_openWorkspacePicker(opts) or Ctrl+Shift+K (Cmd+Shift+K on a Mac). Closes with window.PL_closeWorkspacePicker(). */
(function () {
    'use strict';
    const ROOT_ID = 'wsPickerOverlay';
    const P = () => window.PLWS;
    const premium = () => document.body.classList.contains('is-premium');
    const toast = (msg, kind) => { if (typeof window.PL_toast === 'function') { try { window.PL_toast(msg, kind || 'info'); } catch (e) { /* toast is optional */ } } };
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ms = (name, cls) => '<span class="material-symbols-outlined' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + esc(name) + '</span>';
    const norm = s => String(s || '').toLowerCase().trim();
    const isMac = /Mac|iPhone|iPad/i.test((navigator.platform || '') + ' ' + (navigator.userAgent || ''));
    const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
    const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || typeof Element.prototype.animate !== 'function';

    /* ---------- what people want to do (verb, then how). Each answer names a workspace and a few alternatives ---------- */
    const TREE = [
        { v: 'Write', i: 'edit_note', o: [
            ['from a plain description', 'Prompt Generator', ['Prompt Forge', 'Prompt from Example'], 'Turns a sentence about your task into a complete prompt.'],
            ['with a proven framework', 'Prompt Forge', ['Prompt Components'], 'Builds it step by step from a framework such as RTF or CO-STAR.'],
            ['from an example I already like', 'Prompt from Example', ['Prompt Generator'], 'Paste good output and get back the prompt that would produce it.'],
            ['that writes other prompts', 'Meta Prompting', ['Meta Prompt Architect'], 'A reusable prompt that writes new prompts for you.'],
            ['for an AI teammate or agent', 'AI Teammate Studio', ['Agents', 'Prompt Builder Pro'], 'Give an AI a mission, memory, tools and boundaries.']] },
        { v: 'Improve', i: 'auto_fix_high', o: [
            ['so it works better', 'Prompt Optimizer', ['Prompt Auditor', 'Gauntlet Loop'], 'Applies techniques and scores the result.'],
            ['so it is shorter', 'Rewrite', ['Cost Lens'], 'Same behaviour with fewer words.', 'shorten'],
            ['by changing its tone', 'Rewrite', ['Prompt Optimizer'], 'Formal, casual, technical and more.', 'tone'],
            ['by translating it', 'Rewrite', ['Prompt Optimizer'], 'Another language, with blanks left untouched.', 'translate'],
            ['for a different AI', 'Rewrite', ['Model Compare'], 'Rewrites it for another provider\'s habits.', 'adapt']] },
        { v: 'Check', i: 'fact_check', o: [
            ['how good it is', 'Prompt Auditor', ['Prompt X-Ray', 'Prompt Testing Workspace'], 'A rubric score with the weak spots named.'],
            ['how it is built', 'Prompt X-Ray', ['Prompt Auditor'], 'Splits a prompt into role, task, rules and more.'],
            ['by stress testing it', 'Prompt Testing Workspace', ['Gauntlet Loop'], 'Challenge one prompt until it holds.'],
            ['what it will cost', 'Cost Lens', ['Rewrite'], 'Token and money estimates.']] },
        { v: 'Compare', i: 'compare_arrows', o: [
            ['two prompts line by line', 'Diff Lens', ['Combine Prompts'], 'See exactly what changed.'],
            ['by merging them into one', 'Combine Prompts', ['Prompt Splicer'], 'Keep the best of each.'],
            ['by branching and keeping history', 'Prompt Forking', ['Prompt Lab'], 'Branch, compare and evolve without losing lineage.'],
            ['as variants side by side', 'Prompt Lab', ['Model Compare'], 'A/B test wordings.']] },
        { v: 'Test', i: 'science', o: [
            ['on every AI I use', 'Model Compare', ['Prompt Lab'], 'One prompt, every provider, side by side.'],
            ['on a whole list of inputs', 'Batch Runner', ['Quick Fill'], 'Run it across a list and export the results.'],
            ['freely, with no plan', 'Playground', ['Prompt IDE'], 'A multi panel testing ground.'],
            ['what I ran before', 'Run History', ['Diff Lens'], 'Every run in one searchable list.']] },
        { v: 'Fill in', i: 'dynamic_form', o: [
            ['the blanks, fast', 'Quick Fill', ['Prompt Board'], 'One blank at a time, then copy.'],
            ['from a board of pinned prompts', 'Prompt Board', ['Quick Fill'], 'Curated boards of the prompts you use most.']] },
        { v: 'Share', i: 'ios_share', o: [
            ['as a pack for others', 'Prompt Pack Builder', ['Project Setup Kit'], 'Bundle prompts and export them.'],
            ['as context for an AI', 'Project Setup Kit', ['Context Bank'], 'Set up an AI project with the files it needs.'],
            ['as a Claude skill', 'Skill Foundry', ['Prompt Workflow Studio'], 'Build, review and export a skill.'],
            ['as a documented workflow', 'Prompt Workflow Studio', ['Prompt Chain'], 'Turn prompts into a reusable workflow.']] },
        { v: 'Protect', i: 'shield', o: [
            ['back up my library', 'Backup & Restore', ['Integrity Check'], 'Snapshot and restore in one click.'],
            ['lock a prompt', 'Version Lock', ['Backup & Restore'], 'Guard against accidental edits or deletes.'],
            ['check for damage', 'Integrity Check', ['Backup & Restore'], 'Finds orphaned rows and missing folders.'],
            ['see which keys are saved', 'Credential Vault', ['Integrity Check'], 'Which providers have a key, and clear any.']] },
        { v: 'Organise', i: 'collections_bookmark', o: [
            ['tidy duplicates and untagged', 'Library Organizer', ['Library Browser'], 'Find and fix duplicates and stale prompts.'],
            ['browse by tag or folder', 'Library Browser', ['Library Organizer'], 'Your prompts by tag, folder and category.'],
            ['pin into boards', 'Prompt Board', ['Library Browser'], 'Curated boards.'],
            ['chain steps together', 'Prompt Chain', ['Prompt Workflow Studio'], 'Multi step pipelines.']] }
    ];
    // Single words people type, mapped to workspace names (any name containing the text).
    const SYN = {
        shorten: ['Rewrite'], short: ['Rewrite'], shorter: ['Rewrite'], trim: ['Rewrite'], condense: ['Rewrite'], reduce: ['Rewrite'], fewer: ['Rewrite'], simplify: ['Rewrite'], rewrite: ['Rewrite'],
        translate: ['Rewrite'], translation: ['Rewrite'], language: ['Rewrite'], french: ['Rewrite'], german: ['Rewrite'], spanish: ['Rewrite'],
        backup: ['Backup'], restore: ['Backup'], safe: ['Backup', 'Lock'], recover: ['Backup'],
        cost: ['Cost Lens'], price: ['Cost Lens'], token: ['Cost Lens'], tokens: ['Cost Lens'], money: ['Cost Lens'], cheap: ['Cost Lens'],
        compare: ['Model Compare', 'Diff Lens'], versus: ['Model Compare', 'Diff Lens'], diff: ['Diff Lens'], difference: ['Diff Lens'], changed: ['Diff Lens'],
        tone: ['Rewrite'], style: ['Rewrite'], formal: ['Rewrite'], casual: ['Rewrite'], friendly: ['Rewrite'], voice: ['Rewrite'],
        blank: ['Quick Fill'], blanks: ['Quick Fill'], fill: ['Quick Fill'], variable: ['Quick Fill'], variables: ['Quick Fill'], placeholder: ['Quick Fill'],
        share: ['Pack Builder'], export: ['Pack Builder', 'Project Setup Kit'], pack: ['Pack Builder', 'Project Setup Kit'], bundle: ['Pack Builder'],
        skill: ['Skill Foundry'], agent: ['Agents', 'Teammate'], agents: ['Agents'], teammate: ['Teammate'], bot: ['Teammate', 'Agents'], assistant: ['Teammate'],
        tidy: ['Organizer'], duplicate: ['Organizer'], duplicates: ['Organizer'], clean: ['Organizer'], organise: ['Organizer', 'Browser'], organize: ['Organizer', 'Browser'],
        history: ['Run History'], past: ['Run History'], runs: ['Run History'], earlier: ['Run History'],
        key: ['Credential'], keys: ['Credential'], credential: ['Credential'], api: ['Credential'], password: ['Credential'],
        lock: ['Version Lock'], protect: ['Version Lock', 'Backup'], freeze: ['Version Lock'],
        damage: ['Integrity'], broken: ['Integrity'], repair: ['Integrity'], health: ['Integrity'], corrupt: ['Integrity'],
        score: ['Auditor'], audit: ['Auditor'], quality: ['Auditor'], grade: ['Auditor'], rate: ['Auditor'], review: ['Auditor'],
        structure: ['X-Ray'], breakdown: ['X-Ray'], xray: ['X-Ray'], anatomy: ['X-Ray'],
        batch: ['Batch Runner'], bulk: ['Batch Runner'], many: ['Batch Runner'], list: ['Batch Runner'], spreadsheet: ['Batch Runner'],
        chain: ['Prompt Chain'], pipeline: ['Prompt Chain'], steps: ['Prompt Chain'], sequence: ['Prompt Chain'],
        branch: ['Forking'], fork: ['Forking'], version: ['Forking', 'Version Lock'], lineage: ['Forking'],
        variant: ['Prompt Lab'], variants: ['Prompt Lab'], experiment: ['Prompt Lab'], ab: ['Prompt Lab'],
        merge: ['Combine'], combine: ['Combine', 'Splicer'], join: ['Combine'], splice: ['Splicer'], mix: ['Splicer', 'Combine'],
        create: ['Prompt Generator', 'Prompt Forge'], make: ['Prompt Generator', 'Prompt Forge'], new: ['Prompt Generator'], write: ['Prompt Generator', 'Prompt Forge'], draft: ['Prompt Generator'],
        better: ['Optimizer'], improve: ['Optimizer'], optimise: ['Optimizer'], optimize: ['Optimizer'], stronger: ['Optimizer'], fix: ['Optimizer', 'Integrity'],
        test: ['Testing Workspace', 'Playground', 'Gauntlet'], stress: ['Testing Workspace', 'Gauntlet'], loop: ['Gauntlet'],
        board: ['Prompt Board'], pin: ['Prompt Board'], favourite: ['Prompt Board'],
        context: ['Context Bank', 'Project Setup Kit'], setup: ['Project Setup Kit'], project: ['Project Setup Kit'], memory: ['Context Bank'],
        code: ['Prompt IDE'], edit: ['Prompt IDE'], ide: ['Prompt IDE'],
        framework: ['Prompt Forge'], template: ['Prompt Forge', 'Prompt Components'], block: ['Components', 'Builder Pro'], blocks: ['Components', 'Builder Pro'], canvas: ['Builder Pro', 'Components'], node: ['Builder Pro'],
        meta: ['Meta Prompt'], example: ['from Example'], provider: ['Rewrite', 'Model Compare'], model: ['Rewrite', 'Model Compare'], adapt: ['Rewrite'], chatgpt: ['Rewrite'], claude: ['Rewrite'], gemini: ['Rewrite'],
        workflow: ['Workflow Studio', 'Prompt Chain'], document: ['Workflow Studio'], browse: ['Library Browser'], find: ['Library Browser'], search: ['Library Browser']
    };
    const STOP = new Set('i want to a an the my me it its of for on in with and or is be do how can some something prompt prompts workspace workspaces please help need like would'.split(' '));
    // What to do with the prompt you have open. Only offered as suggestions.
    const OPEN_ACTS = [
        ['Fill in the blanks', 'dynamic_form', 'Quick Fill'], ['Check it', 'fact_check', 'Prompt Auditor'], ['Make it better', 'rocket_launch', 'Prompt Optimizer'],
        ['Make it shorter', 'compress', 'Rewrite', 'shorten'], ['Try it on every AI', 'compare_arrows', 'Model Compare'], ['Share it as a pack', 'ios_share', 'Prompt Pack Builder']
    ];

    const st = { open: false, view: 'home', verb: null, how: null, q: '', sel: 0, opener: null, layer: null, menuOpen: null, carryOn: false, browseQ: '', browseShelf: 'all', peek: null, dragFav: null };
    let root, shell, mainEl, titleSub, layerEl, browseBtn, searchSetup = false;

    /* ---------- catalogue helpers ---------- */
    const cat = () => (P() ? P().catalog() : []);
    const byName = n => { const t = norm(n); return cat().find(w => norm(w.name) === t) || null; };
    const nameHas = s => { const t = norm(s); return cat().filter(w => norm(w.name).indexOf(t) >= 0); };
    function previewHtml(id) {
        try {
            const api = window.PLWS_PREVIEW;
            if (api && typeof api.html === 'function') { const h = api.html(id, { size: 'card' }); return typeof h === 'string' ? h : (h && h.outerHTML) || ''; }
        } catch (e) { /* previews are decoration */ }
        return '';
    }
    function openPromptInfo() {
        try {
            const p = window.PL_carry && window.PL_carry.openPrompt();
            if (p && p.title && String(p.title).trim()) return { title: String(p.title).trim() };
        } catch (e) { /* no open prompt */ }
        return null;
    }

    /* ---------- local matching ---------- */
    function words(s) { return norm(s).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean); }
    function hit(wordList, tok) {
        for (let i = 0; i < wordList.length; i++) {
            const w = wordList[i];
            if (w.indexOf(tok) === 0) return true;
            if (tok.length >= 5 && w.length >= 4 && w.indexOf(tok.slice(0, 4)) === 0 && Math.abs(w.length - tok.length) <= 4) return true;
        }
        return false;
    }
    let docs = null;
    function buildDocs() {
        docs = new Map();
        cat().forEach(w => docs.set(w.id, { w, name: words(w.name), desc: words(w.desc), intent: [], syn: [] }));
        let n = 0;
        TREE.forEach(g => g.o.forEach(o => {
            const w = byName(o[1]); if (!w) return;
            const d = docs.get(w.id); d.intent.push.apply(d.intent, words(g.v + ' ' + o[0] + ' ' + o[3]));
            if (d.pos == null) d.pos = n++;
        }));
        Object.keys(SYN).forEach(k => SYN[k].forEach(s => nameHas(s).forEach(w => { const d = docs.get(w.id); if (d) d.syn.push(k); })));
    }
    // Returns [{w, score, why}] best first. Every meaningful word in the query must match something.
    function match(q) {
        if (!docs) buildDocs();
        let toks = words(q);
        const meaningful = toks.filter(t => !STOP.has(t));
        toks = meaningful.length ? meaningful : toks;
        if (!toks.length) return [];
        const out = [];
        docs.forEach(d => {
            let score = 0, matched = 0, why = '';
            toks.forEach(t => {
                let s = 0;
                if (hit(d.name, t)) s = 6;
                else if (d.intent.indexOf(t) >= 0) s = 6.5;
                else if (d.syn.some(x => x === t || (x.length >= 4 && t.indexOf(x) === 0))) s = 5;
                else if (hit(d.intent, t)) s = 3;
                else if (hit(d.desc, t)) s = 2;
                if (s) { matched++; score += s; }
            });
            if (!matched) return;
            if (norm(d.w.name).indexOf(norm(q)) >= 0) score += 6;
            if (P().isFav(d.w.id)) score += 0.5;
            score += 1 - (d.pos == null ? 60 : d.pos) / 100;
            out.push({ w: d.w, score });
        });
        out.sort((a, b) => b.score - a.score || a.w.name.localeCompare(b.w.name));
        const top = out.length ? out[0].score : 0;
        return out.filter(r => r.score >= top * 0.4).slice(0, 6);
    }
    function reasonFor(w) {
        const R = window.PL_rewrite, want = R && norm(st.q) ? R.guess(st.q) : null;
        let first = null;
        for (const g of TREE) for (const o of g.o) if (o[1] === w.name) { if (!first) first = o[3]; if (want && o[4] === want) return o[3]; }
        return first || w.desc;
    }

    /* ---------- open a workspace (the preview grows into the screen) ---------- */
    function growFrom(el, run) {
        const prev = el && (el.querySelector('.wsp-prev') || el.closest('.wsp-answer, .wsp-peek') && (el.closest('.wsp-answer, .wsp-peek').querySelector('.wsp-prev')));
        if (calm() || !prev) { run(); return; }
        const r = prev.getBoundingClientRect(), v = document.createElement('div');
        v.className = 'wsp-veil';
        v.innerHTML = prev.innerHTML;
        v.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
        document.body.appendChild(v);
        const grow = v.animate([
            { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: '12px' },
            { left: '0px', top: '0px', width: window.innerWidth + 'px', height: window.innerHeight + 'px', borderRadius: '0px' }
        ], { duration: 340, easing: EASE, fill: 'forwards' });
        let done = false;
        const finish = () => {
            if (done) return; done = true;
            run();
            const out = v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
            out.onfinish = out.oncancel = () => v.remove();
            setTimeout(() => v.remove(), 600);
        };
        grow.onfinish = finish; grow.oncancel = finish;
        setTimeout(finish, 700);
    }
    // Rewrite has four tabs. The way the person got here (a pick, a typed sentence or a button) says which one to open on.
    function applyRewriteHint(w) {
        const R = window.PL_rewrite;
        if (!R || !w || w.id !== 'openRewriteWorkspace') return;
        let mode = null;
        if (st.hintMode) mode = st.hintMode;
        else if (st.view === 'home' && st.verb != null && st.how != null && !norm(st.q)) mode = TREE[st.verb].o[st.how][4] || null;
        else if (norm(st.q)) mode = R.guess(st.q);
        st.hintMode = null;
        R.hint(mode);
    }
    function openWorkspace(id, from) {
        const w = P().get(id);
        if (!w) return;
        if (P().current() === id) { closePicker({ restore: false }); return; }
        // The open prompt is read now. Only the "ideas for your prompt" buttons carry it.
        const C = window.PL_carry, bring = st.carryOn && C && C.can(id) ? C.openPrompt() : null;
        st.carryOn = false;
        growFrom(from, () => {
            let ok = false;
            applyRewriteHint(w);
            try { ok = P().open(id); } catch (e) { console.warn('Workspace picker open failed', e); }
            if (!ok && !(w.pro && !premium())) toast('That workspace could not be opened', 'error');
            if (ok && bring) C.say(id, C.deliver(id, bring.content));
            closePicker({ restore: !ok });
        });
    }

    /* ---------- pieces of markup ---------- */
    function starBtn(id) {
        const on = P().isFav(id);
        return '<button type="button" class="wsp-star' + (on ? ' on' : '') + '" data-act="star" data-id="' + esc(id) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Remove from favourites' : 'Add to favourites') + '" title="' + (on ? 'Remove from favourites' : 'Add to favourites') + '">' + ms('star') + '</button>';
    }
    function answerCard(w, why, label) {
        return '<div class="wsp-answer">' +
            '<button type="button" class="wsp-card" data-act="open" data-id="' + esc(w.id) + '" data-fk="ans:' + esc(w.id) + '">' +
                '<span class="wsp-prev">' + previewHtml(w.id) + '</span>' +
                '<span class="wsp-card-body">' + (label ? '<span class="wsp-tag">' + esc(label) + '</span>' : '') + '<span class="wsp-name">' + ms(w.icon) + esc(w.name) + (w.pro ? '<span class="wsp-pro">Pro</span>' : '') + '</span>' +
                '<span class="wsp-why">' + esc(why || w.desc) + '</span></span>' +
            '</button>' + starBtn(w.id) + '</div>';
    }
    function alsoRow(names) {
        const list = names.map(byName).filter(Boolean);
        if (!list.length) return '';
        return '<div class="wsp-also"><span class="wsp-label">Also try</span>' + list.map(w => '<button type="button" class="wsp-pill" data-act="open" data-id="' + esc(w.id) + '">' + ms(w.icon) + esc(w.name) + '</button>').join('') + '</div>';
    }
    function shelfPath(f) {
        const all = P().folders(), parts = [f.name];
        let p = f.parentId, guard = 0;
        while (p && guard++ < 6) { const x = all.find(y => y.id === p); if (!x) break; parts.unshift(x.name); p = x.parentId; }
        return parts.join(' / ');
    }
    function shelvesSorted() {
        const all = P().folders();
        return all.slice().sort((a, b) => shelfPath(a).localeCompare(shelfPath(b)));
    }

    /* ---------- home ---------- */
    function sentenceHtml() {
        const verb = st.verb != null ? TREE[st.verb] : null;
        const val = st.q;
        return '<label class="wsp-label" for="wspSay">What brings you here?</label>' +
            '<div class="wsp-sentence"><span class="wsp-sent-lead">I want to</span>' +
            '<input id="wspSay" class="wsp-say" type="text" autocomplete="off" spellcheck="false" value="' + esc(val) + '" placeholder="write, check, share, fix\u2026" aria-label="What do you want to do? Type it in your own words" aria-describedby="wspSayHint"></div>' +
            '<p class="wsp-hint" id="wspSayHint">Type it in your own words, or pick one below. Press Enter to open the best match.</p>' +
            '<div class="wsp-verbs" role="group" aria-label="Or pick what you want to do">' + TREE.map((t, i) =>
                '<button type="button" class="wsp-verb" data-act="verb" data-i="' + i + '" aria-pressed="' + (verb === t) + '">' + ms(t.i) + esc(t.v) + '</button>').join('') + '</div>';
    }
    function verbResultHtml() {
        const g = TREE[st.verb];
        const rows = g.o.map((o, i) => '<button type="button" class="wsp-how' + (st.how === i ? ' on' : '') + '" data-act="how" data-i="' + i + '" data-fk="how:' + i + '">' + ms('subdirectory_arrow_right') + esc(o[0]) + '</button>').join('');
        let right = '<p class="wsp-quiet">Choose how, and the right workspace appears here.</p>';
        if (st.how != null) {
            const o = g.o[st.how], w = byName(o[1]);
            if (w) right = '<div class="wsp-in" data-k="' + st.verb + '-' + st.how + '">' + answerCard(w, o[3]) + alsoRow(o[2]) + '</div>';
        }
        return '<div class="wsp-split wsp-in"><div class="wsp-hows" role="group" aria-label="How">' + rows + '</div><div class="wsp-right">' + right + '</div></div>';
    }
    function typedResultHtml() {
        const res = match(st.q);
        if (!res.length) {
            return '<div class="wsp-none wsp-in"><p>Nothing matches \u201c' + esc(st.q.trim()) + '\u201d yet.</p><p class="wsp-quiet">Try a simpler word such as <em>shorter</em>, <em>backup</em> or <em>compare</em>, or look through everything.</p>' +
                '<button type="button" class="wsp-btn primary" data-act="browse">' + ms('apps') + 'Browse all ' + cat().length + '</button></div>';
        }
        st.sel = Math.min(st.sel, res.length - 1);
        const top = res[0].w, rest = res.slice(1);
        return '<div class="wsp-split wsp-in"><div class="wsp-list" role="listbox" aria-label="Matches">' + res.map((r, i) =>
            '<button type="button" role="option" aria-selected="' + (i === st.sel) + '" class="wsp-how wsp-match' + (i === st.sel ? ' on' : '') + '" data-act="sel" data-i="' + i + '" data-id="' + esc(r.w.id) + '" data-fk="m:' + i + '">' + ms(r.w.icon) +
            '<span class="wsp-match-t"><b>' + esc(r.w.name) + '</b><small>' + esc(reasonFor(r.w)) + '</small></span></button>').join('') + '</div>' +
            '<div class="wsp-right"><div class="wsp-in" data-k="t-' + esc(res[st.sel].w.id) + '">' + answerCard(res[st.sel].w, reasonFor(res[st.sel].w), i18nBest(st.sel)) + '</div></div></div>';
    }
    const i18nBest = i => (i === 0 ? 'Best match' : 'Match');
    function usualsHtml() {
        const favs = P().favourites();
        const rec = P().recent(4);
        let h = '';
        h += '<section class="wsp-sec" aria-labelledby="wspUsualsH"><div class="wsp-sec-h"><h3 id="wspUsualsH" class="wsp-label">Your usuals</h3></div>';
        if (favs.length) {
            h += '<div class="wsp-pills" id="wspFavs">' + favs.map(w => '<span class="wsp-fav" draggable="true" data-fav="' + esc(w.id) + '"><button type="button" class="wsp-pill" data-act="open" data-id="' + esc(w.id) + '" data-fk="fav:' + esc(w.id) + '">' + ms(w.icon) + esc(w.name) + '</button><button type="button" class="wsp-unstar" data-act="star" data-id="' + esc(w.id) + '" aria-label="Remove ' + esc(w.name) + ' from favourites" title="Remove from favourites">' + ms('close') + '</button></span>').join('') + '</div>';
        } else {
            h += '<p class="wsp-quiet">Star a workspace anywhere and it appears here, one click away.</p>';
        }
        h += '</section>';
        if (rec.length) {
            h += '<section class="wsp-sec" aria-labelledby="wspRecH"><div class="wsp-sec-h"><h3 id="wspRecH" class="wsp-label">Last time</h3></div><div class="wsp-pills">' + rec.map(r => '<button type="button" class="wsp-pill" data-act="open" data-id="' + esc(r.w.id) + '" data-fk="rec:' + esc(r.w.id) + '">' + ms('history') + esc(r.w.name) + '<span class="wsp-when">' + esc(ago(r.at)) + '</span></button>').join('') + '</div></section>';
        }
        return h;
    }
    function ago(t) {
        const m = Math.round((Date.now() - t) / 60000);
        if (m < 2) return 'just now';
        if (m < 60) return m + ' min ago';
        const h = Math.round(m / 60);
        if (h < 24) return h + ' hr ago';
        const d = Math.round(h / 24);
        return d === 1 ? 'yesterday' : d + ' days ago';
    }
    function shelvesHtml() {
        const shelves = shelvesSorted();
        let h = '<section class="wsp-sec" aria-labelledby="wspShelfH"><div class="wsp-sec-h"><h3 id="wspShelfH" class="wsp-label">Your shelves</h3><button type="button" class="wsp-link" data-act="shelf-new" data-fk="shelf:new">' + ms('add') + 'New shelf</button></div>';
        if (!shelves.length) {
            h += '<p class="wsp-quiet">Shelves are your own groups of workspaces, for example \u201cWeekly review\u201d. Create one, then file workspaces into it from Browse all.</p>';
        } else {
            h += '<div class="wsp-shelves">' + shelves.map(f => {
                const inside = P().inFolder(f.id);
                return '<div class="wsp-shelf" data-shelf="' + esc(f.id) + '"><div class="wsp-shelf-h"><b>' + esc(shelfPath(f)) + '</b><span class="wsp-count">' + inside.length + '</span>' +
                    '<span class="wsp-shelf-acts"><button type="button" class="wsp-ico" data-act="shelf-rename" data-id="' + esc(f.id) + '" aria-label="Rename ' + esc(f.name) + '" title="Rename">' + ms('edit') + '</button>' +
                    '<button type="button" class="wsp-ico" data-act="shelf-delete" data-id="' + esc(f.id) + '" aria-label="Delete shelf ' + esc(f.name) + '" title="Delete shelf">' + ms('delete') + '</button></span></div>' +
                    (inside.length ? '<div class="wsp-pills">' + inside.map(w => '<button type="button" class="wsp-pill" data-act="open" data-id="' + esc(w.id) + '">' + ms(w.icon) + esc(w.name) + '</button>').join('') + '</div>' : '<p class="wsp-quiet">Empty. File workspaces here from Browse all.</p>') + '</div>';
            }).join('') + '</div>';
        }
        return h + '</section>';
    }
    function promptStripHtml() {
        const p = openPromptInfo();
        if (!p) return '';
        const acts = OPEN_ACTS.map(a => ({ a, w: byName(a[2]) })).filter(x => x.w);
        return '<div class="wsp-strip"><div class="wsp-strip-t">' + ms('description') + '<span>You have <b>\u201c' + esc(p.title.length > 48 ? p.title.slice(0, 47) + '\u2026' : p.title) + '\u201d</b> open. Pick one and it opens with your prompt already in it, or ignore this and carry on:</span></div>' +
            '<div class="wsp-pills">' + acts.map(x => '<button type="button" class="wsp-pill" data-act="open" data-carry="1" data-id="' + esc(x.w.id) + '"' + (x.a[3] ? ' data-mode="' + esc(x.a[3]) + '"' : '') + '>' + ms(x.a[1]) + esc(x.a[0]) + '<span class="wsp-when">' + esc(x.w.name) + '</span></button>').join('') + '</div></div>';
    }
    /* ---------- guided paths (steps and bar live in guided-paths.js) ---------- */
    function pathsHtml() {
        const G = window.PL_paths;
        if (!G) return '';
        const list = G.list();
        if (!list.length) return '';
        const hasOpen = !!openPromptInfo();
        const act = G.active();
        return '<section class="wsp-sec" aria-labelledby="wspPathsH"><div class="wsp-sec-h"><h3 id="wspPathsH" class="wsp-label">Guided paths</h3></div>' +
            '<p class="wsp-quiet">A job from start to finish. You are taken through the right tools in order, and your prompt goes with you.</p>' +
            '<ul class="wsp-paths">' + list.map(p => {
                const needs = p.start === 'prompt';
                return '<li><button type="button" class="wsp-path' + (act && act.id === p.id ? ' on' : '') + '" data-act="path" data-id="' + esc(p.id) + '" data-fk="path:' + esc(p.id) + '">' + ms(p.icon) +
                    '<span class="wsp-path-t"><b>' + esc(p.name) + '</b><small>' + p.steps.map(s => esc(s.label)).join(' \u2192 ') + (needs ? (hasOpen ? ' \u00b7 starts with your open prompt' : ' \u00b7 open a prompt first, or paste one') : '') + '</small></span>' +
                    '<span class="wsp-path-go">' + ms('arrow_forward') + '</span></button></li>';
            }).join('') + '</ul></section>';
    }
    function startPath(id, from) {
        const G = window.PL_paths;
        if (!G || !G.get(id)) return;
        growFrom(from, () => {
            const ok = G.start(id);
            closePicker({ restore: !ok });
        });
    }
    function renderHome() {
        const typing = !!norm(st.q);
        let h = '<div class="wsp-center">' + (typing ? '' : promptStripHtml()) + sentenceHtml();
        if (typing) h += '<div class="wsp-results" id="wspResults">' + typedResultHtml() + '</div>';
        else if (st.verb != null) h += '<div class="wsp-results" id="wspResults">' + verbResultHtml() + '</div>';
        else h += '<div class="wsp-below">' + pathsHtml() + usualsHtml() + shelvesHtml() + '<p class="wsp-quiet wsp-allhint">Not sure what is there? <button type="button" class="wsp-link" data-act="browse">Browse all ' + cat().length + ' workspaces</button>, grouped by what they do.</p></div>';
        h += '</div>';
        return h;
    }

    /* ---------- browse all ---------- */
    function browseList() {
        const q = norm(st.browseQ), shelf = st.browseShelf;
        let list = cat().slice();
        if (shelf === 'fav') list = list.filter(w => P().isFav(w.id));
        else if (shelf === 'none') list = list.filter(w => !P().orgOf(w.id).folder);
        else if (shelf !== 'all') list = list.filter(w => P().orgOf(w.id).folder === shelf);
        if (q) list = list.filter(w => norm(w.name + ' ' + w.desc).indexOf(q) >= 0 || match(q).some(r => r.w.id === w.id));
        return list;
    }
    function shelfSelect(w) {
        const cur = P().orgOf(w.id).folder || '';
        return '<select class="wsp-shelfsel" data-act="shelfsel" data-id="' + esc(w.id) + '" aria-label="Shelf for ' + esc(w.name) + '"><option value=""' + (cur ? '' : ' selected') + '>No shelf</option>' +
            shelvesSorted().map(f => '<option value="' + esc(f.id) + '"' + (cur === f.id ? ' selected' : '') + '>' + esc(shelfPath(f)) + '</option>').join('') + '</select>';
    }
    function peekHtml(w) {
        if (!w) return '<div class="wsp-peek-empty">' + ms('visibility') + '<p>Hover or arrow to a workspace to peek inside it.</p></div>';
        const o = P().orgOf(w.id), shelf = o.folder ? P().folders().find(f => f.id === o.folder) : null;
        return '<div class="wsp-peek-in wsp-in" data-k="' + esc(w.id) + '"><span class="wsp-prev">' + previewHtml(w.id) + '</span><h3 class="wsp-peek-name">' + ms(w.icon) + esc(w.name) + (w.pro ? '<span class="wsp-pro">Pro</span>' : '') + '</h3><p>' + esc(reasonFor(w)) + '</p>' +
            (shelf ? '<p class="wsp-quiet">On shelf: ' + esc(shelfPath(shelf)) + '</p>' : '') + '<button type="button" class="wsp-btn primary" data-act="open" data-id="' + esc(w.id) + '">Open ' + esc(w.name) + '</button></div>';
    }
    function renderBrowse() {
        const list = browseList(), cats = P().categories();
        const shelves = shelvesSorted();
        const chips = [['all', 'Everything'], ['fav', 'Favourites']].concat(shelves.map(f => [f.id, shelfPath(f)]), [['none', 'Not on a shelf']]);
        let h = '<div class="wsp-browse"><div class="wsp-b-main"><div class="wsp-b-top"><div><h3 class="wsp-b-h">All ' + cat().length + ' workspaces</h3><p class="wsp-quiet">Grouped by what they do. Star the ones you use, and file them on shelves.</p></div>' +
            '<div class="wsp-b-find">' + ms('search') + '<input id="wspBFind" type="text" autocomplete="off" spellcheck="false" value="' + esc(st.browseQ) + '" placeholder="Filter by name" aria-label="Filter the list by name"></div></div>' +
            '<div class="wsp-chips" role="group" aria-label="Show">' + chips.map(c => '<button type="button" class="wsp-chip" data-act="bshelf" data-s="' + esc(c[0]) + '" aria-pressed="' + (st.browseShelf === c[0]) + '">' + esc(c[1]) + '</button>').join('') + '</div>';
        let shown = 0;
        const groups = cats.concat([{ id: null, name: 'Other' }]);
        groups.forEach(c => {
            const rows = list.filter(w => (P().orgOf(w.id).category || null) === c.id);
            if (!rows.length) return;
            shown += rows.length;
            h += '<section class="wsp-bgroup" aria-label="' + esc(c.name) + '"><h4 class="wsp-label">' + esc(c.name) + ' <span class="wsp-count">' + rows.length + '</span></h4><div class="wsp-brows">' + rows.map(w =>
                '<div class="wsp-brow' + (st.peek === w.id ? ' on' : '') + '" data-brow="' + esc(w.id) + '" draggable="false">' + starBtn(w.id) +
                '<button type="button" class="wsp-brow-open" data-act="open" data-id="' + esc(w.id) + '" data-fk="b:' + esc(w.id) + '">' + ms(w.icon) + '<span class="wsp-brow-t"><b>' + esc(w.name) + (w.pro ? '<span class="wsp-pro">Pro</span>' : '') + '</b><small>' + esc(w.desc) + '</small></span></button>' + shelfSelect(w) + '</div>').join('') + '</div></section>';
        });
        if (!shown) h += '<p class="wsp-quiet wsp-none-b">Nothing here yet. Pick Everything above to see all workspaces.</p>';
        h += '</div><aside class="wsp-peek" aria-label="Peek inside">' + peekHtml(st.peek ? P().get(st.peek) : null) + '</aside></div>';
        return h;
    }

    /* ---------- render ---------- */
    function render(keep) {
        if (!root) return;
        const active = document.activeElement, fk = active && active.dataset ? active.dataset.fk : null, id = active && active.id;
        const caret = active && active.id === 'wspSay' ? active.selectionStart : null;
        const top = mainEl.scrollTop;
        mainEl.innerHTML = st.view === 'browse' ? renderBrowse() : renderHome();
        mainEl.scrollTop = keep ? top : 0;
        browseBtn.innerHTML = st.view === 'browse' ? ms('arrow_back') + 'Back' : ms('apps') + 'Browse all ' + cat().length;
        browseBtn.setAttribute('aria-pressed', st.view === 'browse');
        titleSub.textContent = st.view === 'browse' ? 'Every workspace, with its peek and shelf.' : 'Tell it what you want to do and it finds the right workspace.';
        if (id && mainEl.querySelector('#' + id)) { const el = mainEl.querySelector('#' + id); el.focus({ preventScroll: true }); if (caret != null && el.setSelectionRange) el.setSelectionRange(caret, caret); }
        else if (fk) { const el = mainEl.querySelector('[data-fk="' + fk.replace(/["\\]/g, '\\$&') + '"]'); if (el) el.focus({ preventScroll: true }); }
    }
    function setPeek(id) {
        if (st.peek === id) return;
        st.peek = id;
        const aside = mainEl.querySelector('.wsp-peek');
        if (!aside) return;
        aside.innerHTML = peekHtml(id ? P().get(id) : null);
        mainEl.querySelectorAll('.wsp-brow').forEach(r => r.classList.toggle('on', r.dataset.brow === id));
    }

    /* ---------- dialogs (inside the overlay, never window.prompt) ---------- */
    function openLayer(html, cfg) {
        if (st.layer) closeLayer(false);
        const a = document.activeElement;
        st.layer = { restore: a && shell.contains(a) ? a : null, onSubmit: cfg.onSubmit };
        layerEl.innerHTML = '<div class="wsp-dlg-scrim" data-act="layer-dismiss"></div>' + html;
        layerEl.hidden = false; shell.inert = true;
        const f = layerEl.querySelector(cfg.focus || FOCUSABLE); if (f) f.focus();
    }
    function closeLayer(restore) {
        if (!st.layer) return;
        const r = st.layer.restore;
        st.layer = null; layerEl.hidden = true; layerEl.innerHTML = ''; shell.inert = false;
        if (restore !== false && r && r.isConnected) r.focus({ preventScroll: true });
    }
    function dlg(title, body, foot) {
        return '<form class="wsp-dlg" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="wsp-dlg-head"><h3>' + esc(title) + '</h3><button type="button" class="wsp-ico" data-act="layer-dismiss" aria-label="Close">' + ms('close') + '</button></div><div class="wsp-dlg-body">' + body + '</div><div class="wsp-dlg-foot">' + foot + '</div></form>';
    }
    function newShelfDialog() {
        const opts = shelvesSorted().map(f => '<option value="' + esc(f.id) + '">' + esc(shelfPath(f)) + '</option>').join('');
        openLayer(dlg('New shelf',
            '<label class="wsp-field"><span class="wsp-label">Name</span><input name="name" type="text" maxlength="40" autocomplete="off" placeholder="For example: Weekly review" required></label>' +
            (opts ? '<label class="wsp-field"><span class="wsp-label">Inside</span><select name="parent"><option value="">Top level</option>' + opts + '</select></label>' : '') +
            '<p class="wsp-dlg-err" id="wspErr" role="alert" hidden></p>',
            '<button type="button" class="wsp-btn" data-act="layer-dismiss">Cancel</button><button type="submit" class="wsp-btn primary">Create shelf</button>'),
            { focus: 'input[name=name]', onSubmit: fd => {
                const name = String(fd.get('name') || '').trim(), parent = fd.get('parent') || '';
                const err = layerEl.querySelector('#wspErr');
                if (!name) { err.textContent = 'Give the shelf a name.'; err.hidden = false; return false; }
                const f = P().create('folder', name, parent ? { parentId: parent } : undefined);
                if (!f) { err.textContent = 'A shelf with that name already exists there.'; err.hidden = false; return false; }
                return true;
            } });
    }
    function renameShelfDialog(id) {
        const f = P().folders().find(x => x.id === id); if (!f) return;
        openLayer(dlg('Rename shelf',
            '<label class="wsp-field"><span class="wsp-label">Name</span><input name="name" type="text" maxlength="40" autocomplete="off" value="' + esc(f.name) + '" required></label><p class="wsp-dlg-err" id="wspErr" role="alert" hidden></p>',
            '<button type="button" class="wsp-btn" data-act="layer-dismiss">Cancel</button><button type="submit" class="wsp-btn primary">Save name</button>'),
            { focus: 'input[name=name]', onSubmit: fd => {
                const ok = P().rename('folder', id, String(fd.get('name') || ''));
                if (!ok) { const e = layerEl.querySelector('#wspErr'); e.textContent = 'Give the shelf a name.'; e.hidden = false; return false; }
                return true;
            } });
    }
    function deleteShelfDialog(id) {
        const f = P().folders().find(x => x.id === id); if (!f) return;
        const n = P().inFolder(id).length;
        openLayer(dlg('Delete this shelf?',
            '<p class="wsp-dlg-text">The shelf <strong>' + esc(f.name) + '</strong> will go. ' + (n ? 'The ' + n + ' workspace' + (n === 1 ? '' : 's') + ' on it are not deleted; they simply stop being on a shelf.' : 'It is empty, so nothing else changes.') + '</p>',
            '<button type="button" class="wsp-btn" data-act="layer-dismiss">Keep it</button><button type="submit" class="wsp-btn danger">Delete shelf</button>'),
            { focus: 'button[type=submit]', onSubmit: () => { P().remove('folder', id); return true; } });
    }

    /* ---------- events ---------- */
    function onClick(e) {
        const t = e.target.closest('[data-act]');
        if (!t || !root.contains(t)) return;
        const act = t.dataset.act, id = t.dataset.id;
        if (act === 'close') { closePicker(); return; }
        if (act === 'layer-dismiss') { closeLayer(); return; }
        if (act === 'open') { st.hintMode = t.dataset.mode || null; st.carryOn = t.dataset.carry === '1'; openWorkspace(id, t); return; }
        if (act === 'path') { startPath(id, t); return; }
        if (act === 'star') { const on = P().toggleFav(id); announce((P().get(id) || {}).name + (on ? ' added to favourites' : ' removed from favourites')); render(true); return; }
        if (act === 'verb') {
            const i = +t.dataset.i;
            st.verb = st.verb === i ? null : i; st.how = null; st.q = ''; st.sel = 0;
            render(); return;
        }
        if (act === 'how') { st.how = +t.dataset.i; render(true); return; }
        if (act === 'sel') { st.sel = +t.dataset.i; render(true); return; }
        if (act === 'browse') { toggleBrowse(); return; }
        if (act === 'bshelf') { st.browseShelf = t.dataset.s; render(true); return; }
        if (act === 'shelf-new') { newShelfDialog(); return; }
        if (act === 'shelf-rename') { renameShelfDialog(id); return; }
        if (act === 'shelf-delete') { deleteShelfDialog(id); return; }
    }
    function onChange(e) {
        const t = e.target;
        if (t.dataset && t.dataset.act === 'shelfsel') {
            P().assign(t.dataset.id, { folder: t.value || null });
            announce('Filed ' + (P().get(t.dataset.id) || {}).name + (t.value ? ' on a shelf' : ' off its shelf'));
            render(true);
        }
    }
    function onInput(e) {
        if (e.target.id === 'wspSay') {
            const was = !!norm(st.q);
            st.q = e.target.value; st.verb = null; st.how = null; st.sel = 0;
            const res = mainEl.querySelector('#wspResults');
            // While typing only the answer area changes, so the input never loses its place.
            if (was && norm(st.q) && res) { res.dataset.still = '1'; res.innerHTML = typedResultHtml(); }
            else render(true);
        } else if (e.target.id === 'wspBFind') {
            st.browseQ = e.target.value; render(true);
        }
    }
    function onSubmit(e) {
        e.preventDefault();
        if (!st.layer || !st.layer.onSubmit) return;
        const ok = st.layer.onSubmit(new FormData(e.target));
        if (ok) { closeLayer(); render(true); }
    }
    function onHover(e) {
        const r = e.target.closest && e.target.closest('.wsp-brow');
        if (r && st.view === 'browse') setPeek(r.dataset.brow);
    }
    function onFocusRow(e) {
        const r = e.target.closest && e.target.closest('.wsp-brow');
        if (r && st.view === 'browse') setPeek(r.dataset.brow);
    }
    function onRootKey(e) {
        const k = e.key;
        if (e.target.id === 'wspSay') {
            const res = norm(st.q) ? match(st.q) : [];
            if (k === 'Enter') {
                e.preventDefault();
                if (res.length) openWorkspace(res[Math.min(st.sel, res.length - 1)].w.id, mainEl.querySelector('.wsp-card'));
                else if (st.verb != null && st.how != null) { const w = byName(TREE[st.verb].o[st.how][1]); if (w) openWorkspace(w.id, mainEl.querySelector('.wsp-card')); }
                return;
            }
            if ((k === 'ArrowDown' || k === 'ArrowUp') && res.length > 1) {
                e.preventDefault(); st.sel = (st.sel + (k === 'ArrowDown' ? 1 : res.length - 1)) % res.length; render(true); return;
            }
            return;
        }
        // Arrow keys step through lists of choices.
        if ((k === 'ArrowDown' || k === 'ArrowUp') && e.target.closest && e.target.closest('.wsp-hows, .wsp-list, .wsp-brows')) {
            const items = Array.prototype.filter.call(mainEl.querySelectorAll(e.target.closest('.wsp-brows') ? '.wsp-brow-open' : '.wsp-how'), b => b.offsetParent !== null);
            const i = items.indexOf(e.target);
            if (i >= 0) { e.preventDefault(); const n = items[i + (k === 'ArrowDown' ? 1 : -1)]; if (n) n.focus(); }
        }
    }
    function typingInField(e) { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable); }
    function onDocKey(e) {
        const key = e.key || '';
        const hot = (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && key.toLowerCase() === 'k';
        if (!st.open) {
            if (!hot) return;
            e.preventDefault(); e.stopPropagation();
            openPicker();
            return;
        }
        if (hot) { e.preventDefault(); e.stopPropagation(); closePicker(); return; }
        if (key === 'Escape') {
            e.preventDefault(); e.stopPropagation();
            if (st.layer) closeLayer();
            else if (st.view === 'browse') toggleBrowse();
            else if (st.q || st.verb != null) { st.q = ''; st.verb = null; st.how = null; render(); focusSay(); }
            else closePicker();
            return;
        }
        if (st.layer || typingInField(e) || e.ctrlKey || e.metaKey || e.altKey) return;
        if (key === '/' || key === 't') { if (st.view === 'browse') toggleBrowse(); e.preventDefault(); focusSay(); }
        else if (key === 'b' || key === 'a') { e.preventDefault(); toggleBrowse(); }
    }
    function onFocusIn(e) {
        if (!st.open || !root || root.contains(e.target)) return;
        const scope = st.layer ? layerEl : root;
        const f = scope.querySelector(FOCUSABLE);
        if (f) f.focus(); else root.focus();
    }
    function focusSay() { const el = mainEl && mainEl.querySelector('#wspSay'); if (el) el.focus({ preventScroll: true }); }
    function toggleBrowse() {
        st.view = st.view === 'browse' ? 'home' : 'browse';
        st.peek = null;
        render();
        if (st.view === 'home') focusSay(); else { const f = mainEl.querySelector('#wspBFind'); if (f) f.focus({ preventScroll: true }); }
    }
    function announce(msg) { const l = root && root.querySelector('#wspLive'); if (l) { l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 30); } }

    // Favourites reorder by dragging a pill onto another pill.
    function onDragStart(e) {
        const f = e.target.closest && e.target.closest('.wsp-fav');
        if (!f) return;
        st.dragFav = f.dataset.fav;
        try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', st.dragFav); } catch (x) { /* some webviews refuse */ }
        f.classList.add('dragging');
    }
    function onDragOver(e) { if (st.dragFav && e.target.closest && e.target.closest('.wsp-fav')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } }
    function onDrop(e) {
        const f = e.target.closest && e.target.closest('.wsp-fav');
        if (!f || !st.dragFav) return;
        e.preventDefault();
        const from = st.dragFav; st.dragFav = null;
        const order = P().favourites().map(w => w.id), to = order.indexOf(f.dataset.fav);
        if (from !== f.dataset.fav && to >= 0) { P().moveFav(from, to); render(true); }
    }
    function onDragEnd() { st.dragFav = null; root.querySelectorAll('.wsp-fav.dragging').forEach(x => x.classList.remove('dragging')); }

    /* ---------- open and close ---------- */
    function buildRoot() {
        let el = document.getElementById(ROOT_ID);
        if (!el) { el = document.createElement('div'); el.id = ROOT_ID; document.body.appendChild(el); }
        root = el;
        if (el.dataset.wspBuilt) { cacheRefs(); return; }
        el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'wspTitle'); el.tabIndex = -1;
        el.innerHTML =
            '<div class="wsp-shell" id="wspShell">' +
                '<header class="wsp-top"><div class="wsp-heading"><h2 class="wsp-title" id="wspTitle">Workspaces</h2><p class="wsp-sub" id="wspSub"></p></div>' +
                    '<div class="wsp-top-end"><button type="button" class="wsp-btn" id="wspBrowse" data-act="browse" aria-pressed="false"></button>' +
                    '<span class="wsp-kbd" title="Open the workspace picker from anywhere">' + (isMac ? '<kbd>Cmd</kbd>' : '<kbd>Ctrl</kbd>') + '<kbd>Shift</kbd><kbd>K</kbd></span>' +
                    '<button type="button" class="wsp-close" data-act="close" aria-label="Close workspace picker">' + ms('close') + '</button></div></header>' +
                '<div class="wsp-main" id="wspMain"></div>' +
            '</div><div class="wsp-layer" id="wspLayer" hidden></div><div class="wsp-live" id="wspLive" role="status" aria-live="polite"></div>';
        el.dataset.wspBuilt = '1';
        cacheRefs();
        el.addEventListener('click', onClick);
        el.addEventListener('change', onChange);
        el.addEventListener('input', onInput);
        el.addEventListener('submit', onSubmit);
        el.addEventListener('keydown', onRootKey);
        el.addEventListener('mouseover', onHover);
        el.addEventListener('focusin', onFocusRow);
        el.addEventListener('dragstart', onDragStart);
        el.addEventListener('dragover', onDragOver);
        el.addEventListener('drop', onDrop);
        el.addEventListener('dragend', onDragEnd);
        el.addEventListener('mousedown', e => { if (e.target === el || e.target === shell) e.preventDefault(); });
    }
    function cacheRefs() {
        shell = root.querySelector('#wspShell'); mainEl = root.querySelector('#wspMain'); titleSub = root.querySelector('#wspSub');
        layerEl = root.querySelector('#wspLayer'); browseBtn = root.querySelector('#wspBrowse');
    }
    function openPicker(opts) {
        opts = opts || {};
        if (!P()) { console.warn('Workspace picker needs workspace-registry.js'); return; }
        buildRoot();
        if (st.open) return;
        const a = document.activeElement;
        st.opener = opts.opener || (a && a !== document.body && !root.contains(a) ? a : null);
        st.open = true; docs = null;
        st.view = opts.view === 'browse' ? 'browse' : 'home';
        st.q = ''; st.verb = null; st.how = null; st.sel = 0; st.peek = null; st.browseQ = ''; st.browseShelf = 'all';
        render();
        root.classList.add('open');
        if (st.view === 'home') focusSay();
    }
    function closePicker(o) {
        if (!st.open) return;
        if (st.layer) closeLayer(false);
        st.open = false;
        root.classList.remove('open');
        const op = st.opener; st.opener = null;
        if (!(o && o.restore === false) && op && op.isConnected && typeof op.focus === 'function') op.focus({ preventScroll: true });
    }

    // Registry changes redraw only while open; the next open always starts from a full draw.
    document.addEventListener('plws:change', e => {
        if (!st.open) return;
        const what = e && e.detail && e.detail.what;
        if (what === 'ui') return;
        if (what === 'catalog') docs = null;
        if (st.layer) return;
        render(true);
    });
    document.addEventListener('keydown', onDocKey, true);
    document.addEventListener('focusin', onFocusIn);

    window.PL_openWorkspacePicker = openPicker;
    window.PL_closeWorkspacePicker = closePicker;
    window.__wsp = { st, match, TREE, render: () => render(true) };
})();
