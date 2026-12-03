/* Meta Prompt Architect workspace [PRO].
   A prompt studio: stack building blocks, fill in blanks, add choices (routing) and compile one finished prompt.
   Makes meta prompts, modular prompts, framework prompts and system prompts.
   Easy mode shows three steps (pick, fill in, copy). Advanced mode adds blank definitions, conditions, routing and output options.
   Self contained: needs meta-architect-engine.js (window.PLMeta) and meta-architect-data.js (window.PLMetaData).
   Keeps everything in localStorage (key meta-architect.v1), makes no network call of its own.
   Exposes window.openMetaArchitectWorkspace, window.PL_closeMetaArchitect and window.__mpa (tests). */
(function () {
    'use strict';

    const PE = window.PLMeta;
    const DATA = window.PLMetaData || { STARTERS: [], SNIPPETS: [] };
    const KEY = 'meta-architect.v1';
    const ROOT_ID = 'metaArchitectWorkspace';
    const SCHEMA = 'prompt-library-meta-architect';

    const $ = (sel, el) => (el || document).querySelector(sel);
    const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ms = (name, cls) => `<span class="material-symbols-outlined${cls ? ' ' + cls : ''}" aria-hidden="true">${name}</span>`;
    const toast = (msg, kind) => { if (window.PL_toast) window.PL_toast(msg, kind || 'info'); };
    const fmt = n => Number(n || 0).toLocaleString('en-GB');
    const norm = s => String(s == null ? '' : s).trim().toLowerCase();
    const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'prompt';
    const clone = o => JSON.parse(JSON.stringify(o));

    if (!PE) {
        window.openMetaArchitectWorkspace = () => toast('Meta Prompt Architect could not load its engine.', 'error');
        return;
    }

    /* ---------- state ---------- */
    let store = null;
    let root = null;
    let saveTimer = 0;
    let resultTimer = 0;
    let opener = null;
    let lastResult = null;
    let savedLabel = '';
    const S = { view: 'start', startKind: null, stack: false, tab: 'build', open: new Set(), undo: [], undoKey: '', undoAt: 0, pickerTab: 'ready', pickerQ: '', pickerAfter: '', libItems: null, ctxItems: null, confirm: null, fwQ: '', varSig: '' };

    const cur = () => (store && store.projects.find(p => p.id === store.current)) || null;
    const isAdv = () => !!(store && store.ui.adv);

    function defaultStore() { return { v: 1, projects: [], current: '', mine: [], ui: { adv: false, seen: false } }; }
    function loadStore() {
        let r = null;
        try { r = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { r = null; }
        const s = defaultStore();
        if (r && typeof r === 'object') {
            if (Array.isArray(r.projects)) s.projects = r.projects.slice(0, 200).map(x => PE.normalise(x));
            if (typeof r.current === 'string' && s.projects.some(p => p.id === r.current)) s.current = r.current;
            if (Array.isArray(r.mine)) s.mine = r.mine.filter(m => m && typeof m.body === 'string').slice(0, 200).map(m => ({ id: String(m.id || PE.uid('m')), type: PE.TYPES[m.type] ? m.type : 'text', name: String(m.name || 'My block').slice(0, 80), title: String(m.title || '').slice(0, 80), body: m.body.slice(0, 60000) }));
            if (r.ui && typeof r.ui === 'object') s.ui = { adv: !!r.ui.adv, seen: !!r.ui.seen };
        }
        return s;
    }
    function writeStore() {
        try { localStorage.setItem(KEY, JSON.stringify(store)); savedLabel = 'Saved'; } catch (e) { savedLabel = 'Not saved: storage is full or blocked'; }
        const el = root && $('#mpa-saved', root);
        if (el) el.textContent = savedLabel;
    }
    function save() { clearTimeout(saveTimer); saveTimer = setTimeout(writeStore, 350); }
    function flushSave() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; writeStore(); } }

    // Undo: snapshots of the open project. Typing in the same place within two seconds shares one snapshot.
    function snap(key) {
        const p = cur();
        if (!p) return;
        const now = Date.now();
        if (key && key === S.undoKey && now - S.undoAt < 2000) { S.undoAt = now; return; }
        S.undoKey = key || ''; S.undoAt = now;
        S.undo.push(JSON.stringify(p));
        if (S.undo.length > 50) S.undo.shift();
        updateUndo();
    }
    function updateUndo() { const b = root && $('[data-act="undo"]', root); if (b) b.disabled = !S.undo.length; }
    function undo() {
        if (!S.undo.length) return;
        const p = PE.normalise(JSON.parse(S.undo.pop()));
        const i = store.projects.findIndex(x => x.id === p.id);
        if (i < 0) return;
        store.projects[i] = p;
        store.current = p.id;
        S.undoKey = '';
        updateUndo();
        S.view = 'build';
        touch({ all: true });
        toast('Undone', 'info');
    }

    function touch(o) {
        o = o || {};
        const p = cur();
        if (p) { p.updated = new Date().toISOString(); PE.pruneVars(p); PE.syncVars(p); }
        save();
        if (o.all) { renderAll(); return; }
        if (o.rail) renderRail();
        if (p) {
            const sig = p.vars.map(v => v.name + ':' + v.kind + ':' + v.options.join('|')).join(',');
            const changed = sig !== S.varSig;
            S.varSig = sig;
            if (o.fill || changed) { renderFill(); refreshVarSelects(); if (isAdv()) renderBlanksPanel(); }
        }
        refreshStates();
        scheduleResult();
    }

    /* ---------- copy and download ---------- */
    function copyText(text) {
        const fallback = () => {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
            document.body.appendChild(ta);
            ta.select();
            let ok = false;
            try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
            ta.remove();
            return ok;
        };
        if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true, () => fallback());
        return Promise.resolve(fallback());
    }
    function download(name, data, type, okMsg) {
        const blob = new Blob([data], { type: type || 'text/plain' });
        if (window.PL_saveBlob) return window.PL_saveBlob(blob, name, okMsg);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        if (okMsg) toast(okMsg, 'success');
    }

    /* ---------- project actions ---------- */
    function addProject(p, openView) {
        p = PE.normalise(p);
        store.projects.unshift(p);
        store.current = p.id;
        S.undo = []; S.undoKey = ''; S.open = new Set();
        if (p.blocks.length) S.open.add(p.blocks[0].id);
        S.view = openView === false ? S.view : 'build';
        S.tab = 'build';
        touch({ all: true });
        return p;
    }
    function startFromStarter(id) {
        const s = DATA.STARTERS.find(x => x.id === id);
        if (!s) return;
        if (S.stack && cur()) {
            snap();
            const n = PE.stack(cur(), PE.fromStarter(s));
            S.stack = false; S.view = 'build';
            touch({ all: true });
            return toast('Added ' + n + ' block' + (n === 1 ? '' : 's') + ' from "' + s.name + '"', 'success');
        }
        addProject(PE.fromStarter(s));
    }
    function startFramework(key) {
        const fw = window.PL_FORGE_FRAMEWORKS || {};
        const p = PE.fromFramework(key, fw);
        if (!p) return toast('That framework could not be found.', 'warning');
        if (S.stack && cur()) {
            snap();
            const n = PE.stack(cur(), p);
            S.stack = false; S.view = 'build';
            touch({ all: true });
            return toast('Added the ' + p.name + ' framework', 'success');
        }
        addProject(p);
    }
    function startBlank(kind) {
        const p = PE.newProject(kind || 'modular', 'Untitled ' + (PE.KINDS[kind || 'modular'].label.toLowerCase()));
        if (kind === 'meta') p.blocks = [PE.newBlock('goal', { body: '{{job}}' }), PE.newBlock('metaspec')];
        else if (kind === 'system') p.blocks = [PE.newBlock('role'), PE.newBlock('rules')];
        else p.blocks = [PE.newBlock('role'), PE.newBlock('goal')];
        addProject(p);
    }
    function duplicateProject(id) {
        const src = store.projects.find(p => p.id === id);
        if (!src) return;
        const c = clone(src);
        c.id = PE.uid('p'); c.name = src.name + ' copy';
        c.blocks.forEach(b => { const old = b.id; b.id = PE.uid('b'); c.router.routes.forEach(r => { r.blockIds = r.blockIds.map(i => (i === old ? b.id : i)); }); });
        c.router.routes.forEach(r => { r.id = PE.uid('r'); });
        addProject(c);
        toast('Copied', 'success');
    }
    function deleteProject(id) {
        const i = store.projects.findIndex(p => p.id === id);
        if (i < 0) return;
        store.projects.splice(i, 1);
        if (store.current === id) { store.current = store.projects[0] ? store.projects[0].id : ''; S.undo = []; }
        if (!store.current) S.view = 'start';
        touch({ all: true });
    }
    function exportProject(p) {
        download(slug(p.name) + '.meta-architect.json', JSON.stringify({ schema: SCHEMA, version: 1, project: p }, null, 2), 'application/json', 'Project saved as a file');
    }
    function importText(text) {
        let d;
        try { d = JSON.parse(text); } catch (e) { return toast('That file is not a Meta Prompt Architect project.', 'error'); }
        const list = d && d.schema === SCHEMA ? (d.project ? [d.project] : d.projects) : null;
        if (!Array.isArray(list) || !list.length) return toast('That file is not a Meta Prompt Architect project.', 'error');
        list.slice(0, 20).forEach(x => { const p = PE.normalise(x); p.id = PE.uid('p'); store.projects.unshift(p); store.current = p.id; });
        S.view = 'build'; S.open = new Set(); S.undo = [];
        touch({ all: true });
        toast('Imported ' + list.length + ' project' + (list.length === 1 ? '' : 's'), 'success');
    }

    /* ---------- block actions ---------- */
    const findBlock = id => { const p = cur(); return p ? p.blocks.find(b => b.id === id) : null; };
    function addBlock(type, o, after) {
        const p = cur();
        if (!p) return null;
        snap();
        const b = PE.newBlock(type, o);
        let at = p.blocks.length;
        const ref = after ? p.blocks.findIndex(x => x.id === after) : -1;
        if (ref >= 0) at = ref + 1;
        p.blocks.splice(at, 0, b);
        S.open.add(b.id);
        renderBlocks();
        touch();
        const el = $('[data-id="' + b.id + '"]', root);
        if (el) { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); const ta = $('textarea', el); if (ta) ta.focus({ preventScroll: true }); }
        return b;
    }
    function moveBlock(id, d) {
        const p = cur();
        const i = p.blocks.findIndex(b => b.id === id);
        const j = i + d;
        if (i < 0 || j < 0 || j >= p.blocks.length) return;
        snap();
        p.blocks.splice(j, 0, p.blocks.splice(i, 1)[0]);
        renderBlocks(); touch();
        const el = $('[data-id="' + id + '"] [data-act="' + (d < 0 ? 'up' : 'down') + '"]', root);
        if (el) el.focus({ preventScroll: true });
    }
    function reorder(fromId, toId, before) {
        const p = cur();
        const i = p.blocks.findIndex(b => b.id === fromId);
        if (i < 0 || fromId === toId) return;
        snap();
        const [b] = p.blocks.splice(i, 1);
        let j = p.blocks.findIndex(x => x.id === toId);
        if (j < 0) j = p.blocks.length; else if (!before) j++;
        p.blocks.splice(j, 0, b);
        renderBlocks(); touch();
    }
    function removeBlock(id) {
        const p = cur();
        const b = findBlock(id);
        if (!b) return;
        snap();
        p.blocks = p.blocks.filter(x => x.id !== id);
        p.router.routes.forEach(r => { r.blockIds = r.blockIds.filter(i => i !== id); });
        if (b.type === 'router') p.router.on = false;
        S.open.delete(id);
        renderBlocks(); renderAdvanced(); touch();
        toast('Block removed. Use Undo to bring it back.', 'info');
    }

    /* ---------- result ---------- */
    function scheduleResult() { clearTimeout(resultTimer); resultTimer = setTimeout(renderResult, 90); }
    function highlight(text) {
        return esc(text)
            .replace(/^(#{1,4} .*)$/gm, '<b class="mpa-h">$1</b>')
            .replace(/\{\{([^{}]*)\}\}/g, '<span class="mpa-blank">{{$1}}</span>');
    }
    function renderResult() {
        const p = cur();
        const body0 = $('#mpa-preview', root);
        if (!body0) return;
        if (!p) {
            lastResult = null;
            body0.innerHTML = '<span class="mpa-faint">Pick a starting point and your finished prompt appears here.</span>';
            ['#mpa-stats', '#mpa-blanknote'].forEach(sel => { const el = $(sel, root); if (el) el.textContent = ''; });
            const none = $('#mpa-checks', root);
            if (none) none.hidden = true;
            return;
        }
        const shown = $('#mpa-checks', root);
        if (shown) shown.hidden = false;
        const r = PE.compile(p);
        lastResult = r;
        const checks = PE.check(p);
        const fixes = checks.filter(c => c.level === 'fix').length;
        const looks = checks.filter(c => c.level === 'look').length;
        const stat = $('#mpa-stats', root);
        if (stat) stat.innerHTML = `<span class="mpa-mono">${fmt(r.words)}</span> words <span class="mpa-dot"></span> <span class="mpa-mono">~${fmt(r.tokens)}</span> tokens`;
        const body = $('#mpa-preview', root);
        if (body) body.innerHTML = r.text ? highlight(r.text) : `<span class="mpa-faint">Your prompt will appear here as you add blocks.</span>`;
        const cb = $('#mpa-checks', root);
        if (cb) {
            const n = fixes + looks;
            const head = n ? `${ms('warning')}<span>${n} thing${n === 1 ? '' : 's'} to look at</span>` : `${ms('check_circle')}<span>${checks.length ? 'Looks good, with a few tips' : 'Looks good'}</span>`;
            cb.dataset.tone = fixes ? 'fix' : looks ? 'look' : 'ok';
            cb.innerHTML = `<summary>${head}<span class="mpa-chev">${ms('expand_more')}</span></summary><ul class="mpa-check-list">${checks.length ? checks.map(c => `<li data-level="${c.level}">${ms(c.level === 'tip' ? 'lightbulb' : 'priority_high')}<span>${esc(c.msg)}</span></li>`).join('') : '<li data-level="tip">' + ms('done') + '<span>Nothing to fix.</span></li>'}</ul>`;
        }
        const left = r.blanksLeft.length;
        const note = $('#mpa-blanknote', root);
        if (note) note.textContent = p.opts.blanks === 'keep' ? 'Blanks stay in the prompt, so you can reuse it.' : (left ? left + ' blank' + (left === 1 ? ' is' : 's are') + ' still empty and stay in the prompt.' : 'Every blank is filled in.');
        $$('[data-f="blanks"]', root).forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.v === p.opts.blanks)); });
    }

    /* ---------- fill in the blanks ---------- */
    function fieldHtml(v) {
        const p = cur();
        const val = p.values[v.name] != null ? p.values[v.name] : '';
        const eff = val !== '' ? val : (v.def || '');
        const id = 'mpa-v-' + slug(v.name);
        let ctl;
        if (v.kind === 'long') ctl = `<textarea class="form-textarea" id="${id}" data-f="val" rows="3" placeholder="${esc(v.ph || v.def || '')}">${esc(val)}</textarea>`;
        else if (v.kind === 'choice') {
            const opts = v.options.map(o => `<option value="${esc(o)}"${norm(o) === norm(eff) ? ' selected' : ''}>${esc(o)}</option>`).join('');
            ctl = `<select class="form-input" id="${id}" data-f="val">${eff ? '' : '<option value="" selected>Choose one</option>'}${opts}</select>`;
        } else if (v.kind === 'yesno') {
            ctl = `<label class="mpa-switch mpa-switch-lg"><input type="checkbox" id="${id}" data-f="val" data-yn="1"${PE.truthy(eff) ? ' checked' : ''}><span class="mpa-switch-track"></span><span>${PE.truthy(eff) ? 'Yes' : 'No'}</span></label>`;
        } else ctl = `<input class="form-input" id="${id}" data-f="val" type="${v.kind === 'number' ? 'number' : 'text'}" value="${esc(val)}" placeholder="${esc(v.ph || v.def || '')}" autocomplete="off">`;
        return `<div class="mpa-field" data-vn="${esc(v.name)}"><label class="mpa-flabel" for="${id}"><span>${esc(v.label)}</span>${v.required ? '<em>needed</em>' : ''}</label>${v.help ? `<p class="mpa-hint">${esc(v.help)}</p>` : ''}${ctl}</div>`;
    }
    function renderFill() {
        const p = cur();
        const el = $('#mpa-fill', root);
        if (!el || !p) return;
        const used = PE.usedVars(p);
        const vars = p.vars.filter(v => used.includes(v.name));
        if (!vars.length) {
            el.innerHTML = `<div class="mpa-empty mpa-empty-flat"><b>No blanks yet</b><span>Type a blank like <code>{{topic}}</code> into any block and it will appear here for you to fill in.</span></div>`;
            return;
        }
        el.innerHTML = vars.map(fieldHtml).join('');
    }

    /* ---------- blocks ---------- */
    function whenHtml(b, p) {
        const w = b.when || { v: '', op: 'is', val: '' };
        const v = p.vars.find(x => x.name === w.v);
        const needVal = w.v && (w.op === 'is' || w.op === 'isnot');
        let valCtl = '';
        if (needVal) {
            valCtl = v && v.kind === 'choice' && v.options.length
                ? `<select class="form-input" data-f="whenVal" aria-label="Value">${v.options.map(o => `<option${norm(o) === norm(w.val) ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
                : `<input class="form-input" data-f="whenVal" value="${esc(w.val)}" placeholder="value" aria-label="Value" autocomplete="off">`;
        }
        return `<div class="mpa-when"><span class="mpa-label">Only include when</span>
          <select class="form-input" data-f="whenV" data-vsel="when" aria-label="Blank to test">${whenOptions(p, w.v)}</select>
          ${w.v ? `<select class="form-input" data-f="whenOp" aria-label="Test"><option value="is"${w.op === 'is' ? ' selected' : ''}>is</option><option value="isnot"${w.op === 'isnot' ? ' selected' : ''}>is not</option><option value="has"${w.op === 'has' ? ' selected' : ''}>has an answer</option><option value="empty"${w.op === 'empty' ? ' selected' : ''}>is empty</option></select>` : ''}
          ${valCtl}</div>`;
    }
    const whenOptions = (p, sel) => `<option value="">Always include this block</option>` + p.vars.map(v => `<option value="${esc(v.name)}"${v.name === sel ? ' selected' : ''}>${esc(v.label)}</option>`).join('');
    const aiReady = () => { try { return !!(window.PL_ai && window.PL_ai.info().hasKey); } catch (e) { return false; } };

    function blockHtml(b, i, n, p) {
        const t = PE.TYPES[b.type] || PE.TYPES.text;
        const open = S.open.has(b.id);
        const isRouter = b.type === 'router';
        const snip = isRouter ? (p.router.routes.length + ' path' + (p.router.routes.length === 1 ? '' : 's') + (p.router.mode === 'variable' ? ', chosen by a blank' : ', chosen by the AI')) : (String(b.body).replace(/\s+/g, ' ').trim().slice(0, 140) || 'Empty. Open this block to write in it.');
        const owner = isRouter ? null : p.router.on ? p.router.routes.filter(r => (r.blockIds || []).includes(b.id)).map(r => r.label) : [];
        let inner = '';
        if (open) {
            if (isRouter) inner = routerHtml(p);
            else {
                const blankOpts = p.vars.map(v => `<option value="${esc(v.name)}">${esc(v.label)}</option>`).join('');
                inner = `<p class="mpa-hint">${esc(t.help)}</p>
                  <textarea class="form-textarea mpa-text" data-f="body" rows="${Math.min(14, Math.max(4, String(b.body).split('\n').length + 1))}" placeholder="${esc(t.ph)}" aria-label="${esc(b.title)} text">${esc(b.body)}</textarea>
                  <div class="mpa-block-tools">
                    <span class="mpa-insert"><select class="form-input" data-act-change="insertBlank" aria-label="Put a blank into this block"><option value="">Put a blank here</option>${blankOpts}<option value="__new">A new blank</option></select></span>
                    ${isAdv() ? `<button type="button" class="btn btn-ghost mpa-xs" data-act="insertIf" title="Wraps the selected text so it only shows when a blank has an answer">${ms('rule')}<span>Show only if</span></button>` : ''}
                    ${aiReady() ? `<button type="button" class="btn btn-ghost mpa-xs" data-act="aiDraft">${ms('auto_awesome')}<span>Help me write this</span></button>` : ''}
                    <button type="button" class="btn btn-ghost mpa-xs" data-act="saveMine">${ms('bookmark_add')}<span>Keep in My blocks</span></button>
                  </div>
                  ${isAdv() ? whenHtml(b, p) : ''}`;
            }
        }
        const badges = [];
        if (owner && owner.length) badges.push(`<span class="mpa-badge">${ms('alt_route')}${esc(owner.join(', '))}</span>`);
        return `<article class="mpa-block${open ? ' mpa-open' : ''}${b.on ? '' : ' mpa-off'}" data-id="${b.id}" data-type="${b.type}" style="--hue:var(--c-${t.hue})">
          <div class="mpa-block-head">
            <span class="mpa-grip" draggable="true" data-grip="1" title="Drag to move. The arrow buttons also move a block.">${ms('drag_indicator')}</span>
            <span class="mpa-glyph" title="${esc(t.label)}">${ms(t.icon)}</span>
            <input class="mpa-title" data-f="title" value="${esc(b.title)}" aria-label="Block name" autocomplete="off" maxlength="120">
            <span class="mpa-badges" data-badges>${badges.join('')}</span>
            <label class="mpa-switch" title="Switch this block on or off"><input type="checkbox" data-f="on"${b.on ? ' checked' : ''} aria-label="Include ${esc(b.title)}"><span class="mpa-switch-track"></span></label>
            <span class="mpa-tools">
              <button type="button" class="icon-btn" data-act="up" aria-label="Move up"${i === 0 ? ' disabled' : ''}>${ms('arrow_upward')}</button>
              <button type="button" class="icon-btn" data-act="down" aria-label="Move down"${i === n - 1 ? ' disabled' : ''}>${ms('arrow_downward')}</button>
              <button type="button" class="icon-btn danger" data-act="del" aria-label="Remove ${esc(b.title)}">${ms('delete')}</button>
              <button type="button" class="icon-btn" data-act="toggleOpen" aria-expanded="${open}" aria-label="${open ? 'Close' : 'Open'} ${esc(b.title)}">${ms(open ? 'expand_less' : 'expand_more')}</button>
            </span>
          </div>
          ${open ? `<div class="mpa-block-body">${inner}</div>` : `<button type="button" class="mpa-snip" data-act="toggleOpen" tabindex="-1">${esc(snip)}</button>`}
        </article>`;
    }
    function renderBlocks() {
        const p = cur();
        const el = $('#mpa-blocks', root);
        if (!el || !p) return;
        if (!p.blocks.length) {
            el.innerHTML = `<div class="mpa-empty"><b>No blocks yet</b><span>A block is one part of your prompt, such as who it is or what to do. Add your first one below.</span></div>`;
            return;
        }
        el.innerHTML = p.blocks.map((b, i) => blockHtml(b, i, p.blocks.length, p)).join('');
        refreshStates();
    }
    // Shows which blocks the current answers switch off, without redrawing anything.
    function refreshStates() {
        const p = cur();
        if (!p || !root) return;
        const vals = PE.values(p);
        $$('.mpa-block', root).forEach(el => {
            const b = p.blocks.find(x => x.id === el.dataset.id);
            if (!b) return;
            const hidden = b.on && b.type !== 'router' && !PE.testWhen(b.when, vals);
            el.classList.toggle('mpa-gated', hidden);
            const holder = $('[data-badges]', el);
            if (!holder) return;
            let tag = $('.mpa-hide-badge', holder);
            if (hidden && !tag) holder.insertAdjacentHTML('beforeend', `<span class="mpa-badge mpa-hide-badge" data-tone="warn">${ms('visibility_off')}Hidden by your answers</span>`);
            else if (!hidden && tag) tag.remove();
        });
    }
    function refreshVarSelects() {
        const p = cur();
        if (!p) return;
        $$('select[data-vsel]', root).forEach(sel => {
            const keep = sel.value;
            if (sel.dataset.vsel === 'when') sel.innerHTML = whenOptions(p, keep);
            else if (sel.dataset.vsel === 'pick') sel.innerHTML = pickOptions(p, keep);
        });
    }

    /* ---------- choices (routing) ---------- */
    const pickOptions = (p, sel) => `<option value="">Choose a blank</option>` + p.vars.filter(v => v.kind === 'choice').map(v => `<option value="${esc(v.name)}"${v.name === sel ? ' selected' : ''}>${esc(v.label)}</option>`).join('');
    function routerHtml(p) {
        const r = p.router;
        const adv = isAdv();
        const pickVar = p.vars.find(v => v.name === r.pickVar);
        const real = p.blocks.filter(b => b.type !== 'router');
        const routes = r.routes.map((x, i) => `<div class="mpa-route" data-rid="${x.id}"${x.on === false ? ' data-off="1"' : ''}>
            <div class="mpa-route-head">
              <span class="mpa-route-num mpa-mono">${i + 1}</span>
              <input class="form-input mpa-route-label" data-f="rlabel" value="${esc(x.label)}" aria-label="Path name" list="mpa-dl-${x.id}" autocomplete="off">
              ${r.mode === 'variable' && pickVar ? `<datalist id="mpa-dl-${x.id}">${pickVar.options.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}
              <label class="mpa-switch" title="Switch this path on or off"><input type="checkbox" data-f="ron"${x.on === false ? '' : ' checked'} aria-label="Use path ${esc(x.label)}"><span class="mpa-switch-track"></span></label>
              <button type="button" class="icon-btn" data-act="routeUp" aria-label="Move path up"${i === 0 ? ' disabled' : ''}>${ms('arrow_upward')}</button>
              <button type="button" class="icon-btn" data-act="routeDown" aria-label="Move path down"${i === r.routes.length - 1 ? ' disabled' : ''}>${ms('arrow_downward')}</button>
              <button type="button" class="icon-btn danger" data-act="routeDel" aria-label="Delete path ${esc(x.label)}">${ms('delete')}</button>
            </div>
            ${r.mode === 'runtime' ? `<label class="mpa-field"><span class="mpa-label">Use this path when</span><textarea class="form-textarea" data-f="rwhen" rows="2" placeholder="The customer asks about money, invoices or refunds.">${esc(x.when)}</textarea></label>` : ''}
            <label class="mpa-field"><span class="mpa-label">Then do this</span><textarea class="form-textarea" data-f="rthen" rows="2" placeholder="Explain what you can see and offer to pass it to the right team.">${esc(x.then)}</textarea></label>
            ${real.length ? `<div class="mpa-field"><span class="mpa-label">Blocks that belong only to this path</span><div class="mpa-chips">${real.map(b => `<label class="mpa-chipcheck"><input type="checkbox" data-f="rblock" value="${b.id}"${(x.blockIds || []).includes(b.id) ? ' checked' : ''}><span>${esc(b.title)}</span></label>`).join('')}</div></div>` : ''}
          </div>`).join('');
        const diagram = adv ? `<div class="mpa-flow" aria-hidden="true">
            <span class="mpa-flow-node">${ms('chat')}Request</span><span class="mpa-flow-arrow">${ms('east')}</span>
            <span class="mpa-flow-node mpa-flow-pick">${ms('alt_route')}${r.mode === 'variable' ? 'Your blank decides' : 'The AI decides'}</span><span class="mpa-flow-arrow">${ms('east')}</span>
            <span class="mpa-flow-paths">${r.routes.filter(x => x.on !== false).slice(0, 6).map(x => `<span class="mpa-flow-node mpa-flow-path">${esc(x.label)}</span>`).join('') || '<span class="mpa-flow-node mpa-faint">No paths yet</span>'}</span><span class="mpa-flow-arrow">${ms('east')}</span>
            <span class="mpa-flow-node">${ms('check')}Answer</span></div>` : '';
        return `<div class="mpa-router">
          <p class="mpa-hint">Choices make one prompt behave in different ways. Each path says when it applies and what to do. ${r.mode === 'variable' ? 'Here a blank decides, and only the chosen path is written into the prompt.' : 'Here the AI reads the request and picks one path.'}</p>
          ${diagram}
          ${adv ? `<div class="mpa-row">
            <fieldset class="mpa-seg" aria-label="Who chooses the path"><legend class="mpa-label">Who chooses</legend>
              <label class="mpa-radio"><input type="radio" name="mpa-rmode" data-f="rmode" value="runtime"${r.mode === 'runtime' ? ' checked' : ''}><span>The AI reads the request</span></label>
              <label class="mpa-radio"><input type="radio" name="mpa-rmode" data-f="rmode" value="variable"${r.mode === 'variable' ? ' checked' : ''}><span>I choose, using a blank</span></label></fieldset>
            ${r.mode === 'variable' ? `<label class="mpa-field"><span class="mpa-label">Blank that decides</span><select class="form-input" data-f="rpick" data-vsel="pick">${pickOptions(p, r.pickVar)}</select></label>` : ''}
          </div>` : ''}
          <label class="mpa-field"><span class="mpa-label">${r.mode === 'variable' ? 'Heading' : 'How to choose'}</span>${r.mode === 'variable' ? `<input class="form-input" data-f="rtitle" value="${esc(r.title)}" autocomplete="off">` : `<textarea class="form-textarea" data-f="rintro" rows="2" placeholder="Read the request and pick the one path that fits best. Follow only that path.">${esc(r.intro)}</textarea>`}</label>
          <div class="mpa-routes">${routes || '<div class="mpa-empty mpa-empty-flat"><b>No paths yet</b><span>Add a path for each kind of request.</span></div>'}</div>
          <div class="mpa-block-tools">
            <button type="button" class="btn btn-ghost mpa-xs" data-act="routeAdd">${ms('add')}<span>Add a path</span></button>
            ${r.mode === 'variable' && pickVar && pickVar.options.length ? `<button type="button" class="btn btn-ghost mpa-xs" data-act="routeFromOptions">${ms('playlist_add')}<span>One path per option</span></button>` : ''}
          </div>
          <label class="mpa-field"><span class="mpa-label">If nothing fits</span><textarea class="form-textarea" data-f="rfallback" rows="2" placeholder="Ask one short question to find out what the person needs.">${esc(r.fallback)}</textarea></label>
          ${adv && r.mode === 'runtime' ? `<label class="mpa-check"><input type="checkbox" data-f="rtrace"${r.trace ? ' checked' : ''}><span>Ask the AI to say which path it chose</span></label>` : ''}
        </div>`;
    }

    /* ---------- advanced panels ---------- */
    function renderBlanksPanel() {
        const p = cur();
        const el = $('#mpa-blanks', root);
        if (!el || !p) return;
        const used = PE.usedVars(p);
        el.innerHTML = p.vars.length ? p.vars.map(v => `<div class="mpa-var" data-vn="${esc(v.name)}">
            <div class="mpa-var-head"><code class="mpa-code">{{${esc(v.name)}}}</code><span class="mpa-badge"${used.includes(v.name) ? '' : ' data-tone="warn"'}>${used.includes(v.name) ? 'In use' : 'Not used'}</span>
              <button type="button" class="icon-btn danger" data-act="varDel" aria-label="Delete blank ${esc(v.label)}"${used.includes(v.name) ? ' disabled title="Remove it from the blocks first"' : ''}>${ms('delete')}</button></div>
            <div class="mpa-grid2">
              <label class="mpa-field"><span class="mpa-label">Question to ask</span><input class="form-input" data-f="vlabel" value="${esc(v.label)}" autocomplete="off"></label>
              <label class="mpa-field"><span class="mpa-label">Name (used in the text)</span><input class="form-input" data-f="vname" value="${esc(v.name)}" autocomplete="off"></label>
              <label class="mpa-field"><span class="mpa-label">Type</span><select class="form-input" data-f="vkind">${Object.keys(PE.VAR_KINDS).map(k => `<option value="${k}"${v.kind === k ? ' selected' : ''}>${esc(PE.VAR_KINDS[k])}</option>`).join('')}</select></label>
              <label class="mpa-field"><span class="mpa-label">Starting answer</span><input class="form-input" data-f="vdef" value="${esc(v.def)}" autocomplete="off"></label>
              ${v.kind === 'choice' ? `<label class="mpa-field mpa-span2"><span class="mpa-label">Options, separated by commas</span><input class="form-input" data-f="vopts" value="${esc(v.options.join(', '))}" autocomplete="off"></label>` : ''}
              <label class="mpa-field mpa-span2"><span class="mpa-label">Help text</span><input class="form-input" data-f="vhelp" value="${esc(v.help)}" autocomplete="off"></label>
              <label class="mpa-check"><input type="checkbox" data-f="vreq"${v.required ? ' checked' : ''}><span>This answer is needed</span></label>
            </div></div>`).join('') : '<div class="mpa-empty mpa-empty-flat"><b>No blanks yet</b><span>Add one here, or type it into a block as <code>{{name}}</code>.</span></div>';
    }
    function renderAdvanced() {
        const p = cur();
        const el = $('#mpa-adv', root);
        if (!el) return;
        el.hidden = !isAdv() || !p;
        if (!p || !isAdv()) return;
        const o = p.opts;
        $('#mpa-adv-body', root).innerHTML = `
          <details class="mpa-panel" id="mpa-p-blanks" open><summary>${ms('data_object')}<span>Blanks</span><small>Define each blank: its question, type and options</small><span class="mpa-chev">${ms('expand_more')}</span></summary>
            <div class="mpa-panel-body"><div id="mpa-blanks"></div>
              <div class="mpa-addvar"><input class="form-input" id="mpa-newvar" placeholder="New blank name, such as audience" aria-label="New blank name" autocomplete="off"><button type="button" class="btn btn-ghost" data-act="varAdd">${ms('add')}<span>Add blank</span></button></div>
            </div></details>
          <details class="mpa-panel" id="mpa-p-choices"><summary>${ms('alt_route')}<span>Choices (routing)</span><small>Make the prompt behave differently for different requests</small><span class="mpa-chev">${ms('expand_more')}</span></summary>
            <div class="mpa-panel-body">
              <label class="mpa-check"><input type="checkbox" data-f="routerOn"${p.router.on ? ' checked' : ''}><span>Turn on choices for this prompt</span></label>
              <p class="mpa-hint">${p.router.on ? 'The choices block is in your stack. Open it there to edit the paths.' : 'When on, a Choices block is added to your stack. You can move it anywhere.'}</p>
              ${p.router.on ? `<button type="button" class="btn btn-ghost" data-act="openRouter">${ms('edit')}<span>Edit the paths</span></button>` : ''}
            </div></details>
          <details class="mpa-panel" id="mpa-p-output"><summary>${ms('tune')}<span>Output options</span><small>Layout, opening line and numbering</small><span class="mpa-chev">${ms('expand_more')}</span></summary>
            <div class="mpa-panel-body"><div class="mpa-grid2">
              <label class="mpa-field"><span class="mpa-label">Kind of prompt</span><select class="form-input" data-f="kind">${PE.KIND_ORDER.map(k => `<option value="${k}"${p.kind === k ? ' selected' : ''}>${esc(PE.KINDS[k].label)}</option>`).join('')}</select></label>
              <label class="mpa-field"><span class="mpa-label">Layout of the finished prompt</span><select class="form-input" data-f="format">${Object.keys(PE.FORMATS).map(k => `<option value="${k}"${p.format === k ? ' selected' : ''}>${esc(PE.FORMATS[k])}</option>`).join('')}</select></label>
              <label class="mpa-check"><input type="checkbox" data-f="optNumber"${o.number ? ' checked' : ''}><span>Number the sections</span></label>
              <label class="mpa-check"><input type="checkbox" data-f="optIntro"${o.intro ? ' checked' : ''}><span>Add an opening line</span></label>
              ${p.kind === 'meta' ? `<label class="mpa-check"><input type="checkbox" data-f="optReply"${o.reply ? ' checked' : ''}><span>Tell the AI how to reply</span></label>` : ''}
              <label class="mpa-field mpa-span2"><span class="mpa-label">Opening line (leave empty for the standard one)</span><textarea class="form-textarea" data-f="introText" rows="2" placeholder="${esc(PE.KINDS[p.kind].intro || 'No standard opening line for this kind.')}">${esc(p.introText)}</textarea></label>
            </div></div></details>`;
        renderBlanksPanel();
    }

    /* ---------- start screen ---------- */
    function startHtml() {
        const kind = S.startKind;
        const stack = S.stack && cur();
        const seen = store.ui.seen;
        const welcome = !seen ? `<div class="mpa-welcome" role="note"><div><b>Three steps. That is all.</b><span>1. Pick a starting point. 2. Fill in the blanks. 3. Copy your prompt.</span></div><button type="button" class="btn btn-ghost" data-act="seen">Got it</button></div>` : '';
        if (!kind && !stack) {
            return `${welcome}<div class="mpa-start">
              <h2 class="mpa-h1">What do you want to make?</h2>
              <p class="mpa-lead">Pick one. You can change your mind later.</p>
              <div class="mpa-kinds">${PE.KIND_ORDER.map(k => { const K = PE.KINDS[k]; return `<button type="button" class="mpa-kind" data-act="pickKind" data-kind="${k}">
                <span class="mpa-kind-icon">${ms(K.icon)}</span><span class="mpa-kind-name">${esc(K.label)}</span><span class="mpa-kind-plain">${esc(K.plain)}</span><span class="mpa-kind-ex">${esc(K.example)}</span></button>`; }).join('')}</div>
              ${store.projects.length ? `<button type="button" class="btn btn-ghost" data-act="backToWork">${ms('arrow_back')}<span>Back to my prompt</span></button>` : ''}</div>`;
        }
        const filter = stack ? (S.startKind || 'all') : kind;
        const list = DATA.STARTERS.filter(s => filter === 'all' || s.kind === filter);
        const K = PE.KINDS[kind || 'modular'];
        const chips = stack ? `<div class="mpa-chips"><button type="button" class="mpa-chip" data-act="pickKind" data-kind="all" aria-pressed="${filter === 'all'}">All</button>${PE.KIND_ORDER.map(k => `<button type="button" class="mpa-chip" data-act="pickKind" data-kind="${k}" aria-pressed="${filter === k}">${esc(PE.KINDS[k].label)}</button>`).join('')}</div>` : '';
        const fwBox = (filter === 'framework' || filter === 'all') && window.PL_FORGE_FRAMEWORKS ? fwHtml() : '';
        return `${welcome}<div class="mpa-start">
          <button type="button" class="btn btn-ghost mpa-back" data-act="${stack ? 'cancelStack' : 'startBack'}">${ms('arrow_back')}<span>${stack ? 'Cancel' : 'Back'}</span></button>
          <h2 class="mpa-h1">${stack ? 'Stack a starter onto "' + esc(cur().name) + '"' : esc(K.label) + ': pick a starting point'}</h2>
          <p class="mpa-lead">${stack ? 'Its blocks are added to the end of your stack. Nothing you have is changed.' : esc(K.plain)}</p>
          ${chips}
          <div class="mpa-starters">${list.map(s => { const n = s.blocks.length + (s.router ? 1 : 0); return `<button type="button" class="mpa-starter" data-act="useStarter" data-id="${s.id}">
            <span class="mpa-starter-icon">${ms(s.icon || PE.KINDS[s.kind].icon)}</span><span class="mpa-starter-name">${esc(s.name)}</span><span class="mpa-starter-blurb">${esc(s.blurb)}</span>
            <span class="mpa-starter-meta"><span class="mpa-badge">${esc(PE.KINDS[s.kind].label)}</span><span class="mpa-mono">${n} block${n === 1 ? '' : 's'}</span>${s.router ? `<span class="mpa-badge">${ms('alt_route')}Choices</span>` : ''}</span></button>`; }).join('')}
            ${stack ? '' : `<button type="button" class="mpa-starter mpa-starter-blank" data-act="useBlank" data-kind="${kind}"><span class="mpa-starter-icon">${ms('add')}</span><span class="mpa-starter-name">Start empty</span><span class="mpa-starter-blurb">Build it yourself, one block at a time.</span></button>`}
          </div>${fwBox}</div>`;
    }
    const POPULAR_FW = ['costar', 'ape', 'care', 'race', 'rtf', 'tag', 'crispe', 'bab', 'aida'];
    function fwHtml() {
        const fw = window.PL_FORGE_FRAMEWORKS;
        const q = norm(S.fwQ);
        const keys = Object.keys(fw).filter(k => k !== 'custom' && (!q || norm(fw[k].label + ' ' + fw[k].title).includes(q)));
        const shown = (q ? keys : POPULAR_FW.filter(k => fw[k])).slice(0, 36);
        return `<div class="mpa-fw"><h3 class="mpa-h3">${ms('account_tree')}Or use a proven recipe</h3>
          <p class="mpa-lead">Pick a framework and each of its parts becomes a block with a blank to fill in. There are ${Object.keys(fw).length - 1} to search.</p>
          <input class="form-input" type="search" data-f="fwq" placeholder="Search frameworks, such as CO-STAR or AIDA" aria-label="Search frameworks" value="${esc(S.fwQ)}" autocomplete="off">
          <div class="mpa-fw-list" id="mpa-fw-list">${fwItems(shown, fw)}</div></div>`;
    }
    const fwItems = (keys, fw) => keys.map(k => `<button type="button" class="mpa-fw-item" data-act="useFramework" data-key="${esc(k)}"><b>${esc(fw[k].label)}</b><span>${esc(String(fw[k].title || '').replace(/^.*?\u2014\s*/, ''))}</span></button>`).join('') || '<div class="mpa-empty mpa-empty-flat"><b>No match</b><span>Try another word.</span></div>';

    /* ---------- build screen ---------- */
    function buildHtml() {
        const p = cur();
        const K = PE.KINDS[p.kind];
        const seen = store.ui.seen;
        return `${!seen ? `<div class="mpa-welcome" role="note"><div><b>Three steps. That is all.</b><span>1. Fill in the blanks. 2. Change the blocks if you want to. 3. Copy your prompt on the right.</span></div><button type="button" class="btn btn-ghost" data-act="seen">Got it</button></div>` : ''}
          <section class="mpa-card mpa-namebar">
            <div class="mpa-name-row"><span class="mpa-kind-icon mpa-kind-sm">${ms(K.icon)}</span>
              <input class="mpa-pname" data-f="pname" value="${esc(p.name)}" aria-label="Prompt name" maxlength="120" autocomplete="off">
              <span class="mpa-tools">
                <button type="button" class="icon-btn" data-act="dupProject" aria-label="Make a copy">${ms('content_copy')}</button>
                <button type="button" class="icon-btn" data-act="exportProject" aria-label="Save this project as a file">${ms('download')}</button>
                <button type="button" class="icon-btn danger" data-act="delProject" aria-label="Delete this prompt">${ms('delete')}</button></span></div>
            <p class="mpa-hint">${esc(K.label)}. ${esc(K.plain)}${p.goal ? ' ' + esc(p.goal) : ''}</p>
          </section>
          <section class="mpa-card"><div class="mpa-card-head"><span class="mpa-step">1</span><div><h3 class="mpa-h3">Fill in the blanks</h3><p class="mpa-hint">These are the parts that change each time. Anything you leave empty stays as a blank in your prompt.</p></div></div>
            <div id="mpa-fill" class="mpa-fill"></div></section>
          <section class="mpa-card"><div class="mpa-card-head"><span class="mpa-step">2</span><div><h3 class="mpa-h3">Building blocks</h3><p class="mpa-hint">Each block is one part of the prompt. Switch blocks off, reorder them or open one to change the words.</p></div>
            <span class="mpa-spacer"></span><button type="button" class="btn btn-ghost mpa-xs" data-act="openAll">${ms('unfold_more')}<span>Open all</span></button><button type="button" class="btn btn-ghost mpa-xs" data-act="closeAll">${ms('unfold_less')}<span>Close all</span></button></div>
            <div id="mpa-blocks" class="mpa-blocks"></div>
            <div class="mpa-addrow"><button type="button" class="btn btn-accent" data-act="addBlock">${ms('add')}<span>Add a block</span></button><button type="button" class="btn btn-ghost" data-act="stackStarter">${ms('layers')}<span>Stack a starter</span></button></div>
          </section>
          <section class="mpa-adv" id="mpa-adv" hidden><div class="mpa-adv-head">${ms('science')}<h3 class="mpa-h3">Advanced</h3><span class="mpa-hint">Blank definitions, choices and output options</span></div><div id="mpa-adv-body"></div></section>`;
    }
    function railHtml() {
        const items = store.projects.map(p => `<div class="mpa-proj${p.id === store.current && S.view === 'build' ? ' mpa-on' : ''}" data-pid="${p.id}">
          <button type="button" class="mpa-proj-main" data-act="openProject" data-pid="${p.id}"><span class="mpa-proj-name">${esc(p.name)}</span><span class="mpa-proj-meta">${ms(PE.KINDS[p.kind].icon)}${esc(PE.KINDS[p.kind].label)}<span class="mpa-mono">${p.blocks.filter(b => b.type !== 'router').length} blocks</span></span></button></div>`).join('');
        return `<div class="mpa-rail-head"><span class="mpa-label">My prompts</span><span class="mpa-count mpa-mono">${store.projects.length}</span></div>
          <div class="mpa-proj-list">${items || '<div class="mpa-empty mpa-empty-flat"><b>None yet</b><span>Your prompts will be kept here.</span></div>'}</div>
          <div class="mpa-rail-foot"><button type="button" class="btn btn-accent" data-act="newProject">${ms('add')}<span>New prompt</span></button>
            <button type="button" class="btn btn-ghost" data-act="importFile">${ms('upload_file')}<span>Open a saved file</span></button></div>`;
    }
    function renderRail() { const el = $('#mpa-rail', root); if (el) el.innerHTML = railHtml(); }
    function renderBuild() {
        const el = $('#mpa-build', root);
        if (!el) return;
        const p = cur();
        if (S.view === 'start' || !p) { el.innerHTML = startHtml(); el.scrollTop = 0; return; }
        el.innerHTML = buildHtml();
        S.varSig = p.vars.map(v => v.name + ':' + v.kind + ':' + v.options.join('|')).join(',');
        renderFill(); renderBlocks(); renderAdvanced();
    }
    function renderHeaderState() {
        const adv = isAdv();
        $$('[data-act="mode"]', root).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.mode === 'adv') === adv)));
        root.classList.toggle('mpa-is-adv', adv);
        updateUndo();
    }
    function renderAll() {
        renderRail(); renderBuild(); renderResult(); renderHeaderState(); setTab(S.tab);
        const pane = $('.mpa-result-pane', root);
        if (pane) pane.classList.toggle('mpa-dim', !cur() || S.view === 'start');
    }
    function setTab(tab) {
        S.tab = tab;
        root.dataset.tab = tab;
        $$('.mpa-tab', root).forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === tab)));
    }

    /* ---------- dialogs ---------- */
    function confirmDialog(title, msg, okLabel, onYes) {
        const d = $('#mpa-confirm', root);
        $('#mpa-confirm-title', root).textContent = title;
        $('#mpa-confirm-msg', root).textContent = msg;
        $('#mpa-confirm-yes', root).textContent = okLabel || 'Delete';
        S.confirm = onYes;
        d.showModal();
    }
    function pickerList() {
        const q = norm(S.pickerQ);
        const tab = S.pickerTab;
        const addBtn = (key, extra) => `<button type="button" class="btn btn-ghost mpa-xs" data-act="pickAdd" data-key="${esc(key)}"${extra || ''}>${ms('add')}<span>Add</span></button>`;
        const item = (name, sub, body, type, key, extra) => `<div class="mpa-pick"><div class="mpa-pick-main"><b>${esc(name)}</b><span class="mpa-badge">${esc((PE.TYPES[type] || PE.TYPES.text).label)}</span><p>${esc(String(body).replace(/\s+/g, ' ').slice(0, 160))}</p></div>${addBtn(key, extra)}</div>`;
        let html = '';
        if (tab === 'ready') {
            const list = DATA.SNIPPETS.map((s, i) => Object.assign({ i }, s)).filter(s => !q || norm(s.name + ' ' + s.body + ' ' + PE.TYPES[s.type].label).includes(q));
            html = list.map(s => item(s.name, '', s.body, s.type, 'ready:' + s.i)).join('');
        } else if (tab === 'mine') {
            const list = store.mine.filter(m => !q || norm(m.name + ' ' + m.body).includes(q));
            html = list.map(m => item(m.name, '', m.body, m.type, 'mine:' + m.id)).join('') || '<div class="mpa-empty mpa-empty-flat"><b>Nothing kept yet</b><span>Open a block and choose "Keep in My blocks" to save it for later.</span></div>';
            if (list.length) html += `<div class="mpa-pick-foot"><button type="button" class="btn btn-ghost mpa-xs" data-act="mineClear">Remove all kept blocks</button></div>`;
        } else if (tab === 'library') {
            if (S.libItems == null) html = '<div class="mpa-empty mpa-empty-flat"><b>Loading</b></div>';
            else { const list = S.libItems.filter(m => !q || norm(m.title + ' ' + m.content).includes(q)).slice(0, 60); html = list.map(m => item(m.title, '', m.content, 'text', 'lib:' + m.id)).join('') || '<div class="mpa-empty mpa-empty-flat"><b>No prompts found</b><span>Your library prompts appear here.</span></div>'; }
        } else if (tab === 'ctx') {
            if (S.ctxItems == null) html = '<div class="mpa-empty mpa-empty-flat"><b>Loading</b></div>';
            else { const list = S.ctxItems.filter(m => !q || norm(m.title + ' ' + m.content).includes(q)).slice(0, 60); html = list.map(m => item(m.title, '', m.content, 'context', 'ctx:' + m.id)).join('') || '<div class="mpa-empty mpa-empty-flat"><b>No blocks found</b><span>Blocks saved in the Context Bank appear here.</span></div>'; }
        }
        return html;
    }
    async function openPicker(after) {
        S.pickerAfter = after || '';
        S.pickerQ = '';
        const d = $('#mpa-picker', root);
        $('#mpa-pick-q', root).value = '';
        $('#mpa-types', root).innerHTML = PE.TYPE_ORDER.map(t => `<button type="button" class="mpa-typebtn" data-act="newType" data-type="${t}" style="--hue:var(--c-${PE.TYPES[t].hue})">${ms(PE.TYPES[t].icon)}<span>${esc(PE.TYPES[t].label)}</span></button>`).join('');
        setPickerTab('ready');
        if (!d.open) d.showModal();
    }
    function setPickerTab(tab) {
        S.pickerTab = tab;
        $$('[data-ptab]', root).forEach(b => b.setAttribute('aria-selected', String(b.dataset.ptab === tab)));
        $('#mpa-pick-list', root).innerHTML = pickerList();
        if (tab === 'library' && S.libItems == null) {
            let list = [];
            try { const st = window.PL_libraryBridge && window.PL_libraryBridge.getState(); list = (st && st.prompts) || []; } catch (e) { list = []; }
            S.libItems = list.map(x => ({ id: x.id, title: x.title || 'Untitled', content: x.content || '' }));
            $('#mpa-pick-list', root).innerHTML = pickerList();
        }
        if (tab === 'ctx' && S.ctxItems == null) {
            const load = typeof window.PL_ctxList === 'function' ? window.PL_ctxList() : Promise.resolve([]);
            load.then(l => { S.ctxItems = (l || []).map(x => ({ id: x.id, title: x.title || 'Untitled', content: x.content || '' })); }, () => { S.ctxItems = []; }).then(() => { if (S.pickerTab === 'ctx') $('#mpa-pick-list', root).innerHTML = pickerList(); });
        }
    }
    function pickAdd(key) {
        const [kind, id] = key.split(':');
        let o = null;
        if (kind === 'ready') { const s = DATA.SNIPPETS[Number(id)]; o = s && { type: s.type, title: s.title || s.name, body: s.body }; }
        else if (kind === 'mine') { const m = store.mine.find(x => x.id === id); o = m && { type: m.type, title: m.title || m.name, body: m.body }; }
        else if (kind === 'lib') { const m = (S.libItems || []).find(x => String(x.id) === id); o = m && { type: 'text', title: m.title.slice(0, 80), body: m.content }; }
        else if (kind === 'ctx') { const m = (S.ctxItems || []).find(x => String(x.id) === id); o = m && { type: 'context', title: m.title.slice(0, 80), body: m.content }; }
        if (!o) return;
        addBlock(o.type, { title: o.title, body: o.body }, S.pickerAfter);
        $('#mpa-picker', root).close();
    }

    /* ---------- save to library ---------- */
    async function saveToLibrary() {
        const p = cur();
        if (!p || !lastResult || !lastResult.text) return toast('There is nothing to save yet.', 'warning');
        const bridge = window.PL_libraryBridge;
        if (!bridge || typeof bridge.api !== 'function') return toast('The library is not available here.', 'warning');
        const left = lastResult.blanksLeft;
        const meta = PE.variableMeta(p);
        const vm = {};
        left.forEach(n => { if (meta[n]) vm[n] = meta[n]; });
        try {
            await bridge.api('/prompts', { method: 'POST', body: { title: p.name, content: lastResult.text, description: PE.KINDS[p.kind].label + ', built with Meta Prompt Architect', tags: ['meta-architect', p.kind], categories: '', folder_id: null, variable_meta: vm } });
            toast('Saved "' + p.name + '" to your library', 'success');
            if (typeof bridge.loadPrompts === 'function') { try { bridge.loadPrompts(); } catch (e) { /* the list refreshes next time it opens */ } }
        } catch (e) {
            toast('Could not save to the library: ' + ((e && e.message) || 'unknown error'), 'error');
        }
    }
    async function aiDraft(blockId) {
        const p = cur();
        const b = findBlock(blockId);
        if (!b || !aiReady()) return;
        const btn = $('[data-id="' + blockId + '"] [data-act="aiDraft"]', root);
        if (btn) { btn.disabled = true; btn.querySelector('span:last-child').textContent = 'Writing'; }
        const t = PE.TYPES[b.type] || PE.TYPES.text;
        const sys = 'You write one building block of an AI prompt. Reply with JSON only, in the form {"text":"..."}. Write in UK English with plain wording and no dash punctuation. Keep any blanks written in double curly brackets that already exist, and add blanks only where something changes each time. Write the block text only, with no heading.';
        const user = 'Prompt kind: ' + PE.KINDS[p.kind].label + '\nPrompt name: ' + p.name + '\nBlock type: ' + t.label + ' (' + t.help + ')\nBlock name: ' + b.title + '\nCurrent text (may be empty):\n' + b.body + '\n\n' + (b.body.trim() ? 'Improve the current text and keep its meaning.' : 'Write a strong first version.');
        try {
            const raw = await window.PL_ai.ask(sys, user, 900);
            const a = String(raw).indexOf('{'), z = String(raw).lastIndexOf('}');
            if (a < 0 || z < a) throw new Error('The reply was not in the expected form. Try again.');
            const text = String(JSON.parse(String(raw).slice(a, z + 1)).text || '').trim();
            if (!text) throw new Error('The reply was empty. Try again.');
            snap();
            b.body = text.slice(0, 20000);
            renderBlocks(); touch();
            toast('Written. Use Undo if you prefer the old text.', 'success');
        } catch (e) {
            toast((e && e.message) || 'The AI help did not work.', 'error');
            if (btn) { btn.disabled = false; btn.querySelector('span:last-child').textContent = 'Help me write this'; }
        }
    }

    /* ---------- input handling ---------- */
    const blockOf = el => { const a = el.closest('[data-id]'); return a ? findBlock(a.dataset.id) : null; };
    const routeOf = el => { const a = el.closest('[data-rid]'); const p = cur(); return a && p ? p.router.routes.find(r => r.id === a.dataset.rid) : null; };
    const varOf = el => { const a = el.closest('[data-vn]'); const p = cur(); return a && p ? p.vars.find(v => v.name === a.dataset.vn) : null; };

    function onInput(e) {
        const t = e.target;
        const f = t.dataset && t.dataset.f;
        const p = cur();
        if (t.id === 'mpa-pick-q') { S.pickerQ = t.value; $('#mpa-pick-list', root).innerHTML = pickerList(); return; }
        if (f === 'fwq') { S.fwQ = t.value; const fw = window.PL_FORGE_FRAMEWORKS || {}; const q = norm(S.fwQ); const keys = Object.keys(fw).filter(k => k !== 'custom' && (!q || norm(fw[k].label + ' ' + fw[k].title).includes(q))); $('#mpa-fw-list', root).innerHTML = fwItems((q ? keys : POPULAR_FW.filter(k => fw[k])).slice(0, 36), fw); return; }
        if (!f || !p) return;
        if (f === 'pname') { snap('pname'); p.name = t.value; touch({ rail: true }); return; }
        if (f === 'title') { const b = blockOf(t); if (b) { snap('t' + b.id); b.title = t.value; touch(); } return; }
        if (f === 'body') { const b = blockOf(t); if (b) { snap('b' + b.id); b.body = t.value; touch(); } return; }
        if (f === 'val') { const v = varOf(t); if (v && t.type !== 'checkbox' && t.tagName !== 'SELECT') { snap('v' + v.name); p.values[v.name] = t.value; touch(); } return; }
        if (f === 'introText') { snap('intro'); p.introText = t.value; touch(); return; }
        if (f === 'rintro' || f === 'rfallback' || f === 'rtitle') { snap(f); p.router[{ rintro: 'intro', rfallback: 'fallback', rtitle: 'title' }[f]] = t.value; if (f === 'rtitle') { const rb = p.blocks.find(b => b.type === 'router'); if (rb) rb.title = t.value; } touch(); return; }
        if (['rlabel', 'rwhen', 'rthen'].includes(f)) { const r = routeOf(t); if (r) { snap(f + r.id); r[{ rlabel: 'label', rwhen: 'when', rthen: 'then' }[f]] = t.value; touch(); } return; }
        if (['vlabel', 'vdef', 'vhelp', 'vopts'].includes(f)) {
            const v = varOf(t);
            if (!v) return;
            snap(f + v.name);
            if (f === 'vlabel') v.label = t.value;
            else if (f === 'vdef') v.def = t.value;
            else if (f === 'vhelp') v.help = t.value;
            else v.options = t.value.split(',').map(x => x.trim()).filter(Boolean);
            save(); renderFill(); refreshVarSelects(); scheduleResult(); refreshStates();
            return;
        }
        if (f === 'whenVal') { const b = blockOf(t); if (b) { snap('w' + b.id); b.when.val = t.value; touch(); } }
    }
    function onChange(e) {
        const t = e.target;
        const f = t.dataset && t.dataset.f;
        const p = cur();
        if (t.id === 'mpa-file') { const file = t.files && t.files[0]; t.value = ''; if (file) file.text().then(importText, () => toast('That file could not be read.', 'error')); return; }
        if (t.dataset && t.dataset.actChange === 'insertBlank') { insertBlank(t); return; }
        if (!f || !p) return;
        if (f === 'on') { const b = blockOf(t); if (b) { snap(); b.on = t.checked; t.closest('.mpa-block').classList.toggle('mpa-off', !b.on); touch(); } return; }
        if (f === 'val') {
            const v = varOf(t); if (!v) return;
            snap('v' + v.name);
            if (t.dataset.yn) { p.values[v.name] = t.checked ? 'yes' : 'no'; const lab = t.closest('label').querySelector('span:last-child'); if (lab) lab.textContent = t.checked ? 'Yes' : 'No'; }
            else p.values[v.name] = t.value;
            touch(); return;
        }
        if (f === 'blanks') return;
        if (f === 'whenV') { const b = blockOf(t); if (b) { snap(); b.when.v = t.value; const v = p.vars.find(x => x.name === t.value); if (v && v.kind === 'choice') { b.when.op = 'is'; b.when.val = v.options[0] || ''; } else if (v) { b.when.op = 'has'; b.when.val = ''; } rerenderBlockBody(b); touch(); } return; }
        if (f === 'whenOp') { const b = blockOf(t); if (b) { snap(); b.when.op = t.value; rerenderBlockBody(b); touch(); } return; }
        if (f === 'whenVal') { const b = blockOf(t); if (b) { snap(); b.when.val = t.value; touch(); } return; }
        if (f === 'vkind') { const v = varOf(t); if (v) { snap(); v.kind = t.value; if (v.kind === 'yesno' && !v.def) v.def = 'no'; if (v.kind === 'choice' && !v.options.length) v.options = ['Option 1', 'Option 2']; renderBlanksPanel(); touch({ fill: true }); } return; }
        if (f === 'vreq') { const v = varOf(t); if (v) { snap(); v.required = t.checked; touch({ fill: true }); } return; }
        if (f === 'vname') { const v = varOf(t); if (!v) return; const nu = PE.cleanName(t.value); snap(); if (!nu || !PE.renameVar(p, v.name, nu)) { t.value = v.name; if (nu && nu !== v.name) toast('That name is already used by another blank.', 'warning'); return; } renderBlocks(); renderBlanksPanel(); touch({ fill: true }); return; }
        if (f === 'kind') { snap(); p.kind = t.value; touch({ all: true }); return; }
        if (f === 'format') { snap(); p.format = t.value; touch(); return; }
        if (f === 'optNumber') { snap(); p.opts.number = t.checked; touch(); return; }
        if (f === 'optIntro') { snap(); p.opts.intro = t.checked; touch(); return; }
        if (f === 'optReply') { snap(); p.opts.reply = t.checked; touch(); return; }
        if (f === 'routerOn') { snap(); PE.setRouter(p, t.checked); const rb = p.blocks.find(b => b.type === 'router'); if (rb && t.checked) S.open.add(rb.id); renderBlocks(); renderAdvanced(); touch(); return; }
        if (f === 'rmode') { snap(); p.router.mode = t.value; refreshRouterBlock(); touch(); return; }
        if (f === 'rpick') { snap(); p.router.pickVar = t.value; refreshRouterBlock(); touch(); return; }
        if (f === 'rtrace') { snap(); p.router.trace = t.checked; touch(); return; }
        if (f === 'ron') { const r = routeOf(t); if (r) { snap(); r.on = t.checked; t.closest('.mpa-route').toggleAttribute('data-off', !t.checked); touch(); } return; }
        if (f === 'rblock') { const r = routeOf(t); if (r) { snap(); r.blockIds = r.blockIds.filter(i => i !== t.value); if (t.checked) r.blockIds.push(t.value); renderBlocks(); touch(); } }
    }
    // Redraw only the "only include when" row of one block, so the text box keeps its focus.
    function rerenderBlockBody(b) {
        const el = $('[data-id="' + b.id + '"] .mpa-when', root);
        if (el) el.outerHTML = whenHtml(b, cur());
    }
    function refreshRouterBlock() {
        const p = cur();
        const rb = p.blocks.find(b => b.type === 'router');
        if (!rb) return;
        renderBlocks();
    }
    function insertBlank(sel) {
        const p = cur();
        const b = blockOf(sel);
        const v = sel.value;
        sel.value = '';
        if (!b || !v) return;
        const name = v === '__new' ? 'blank' : v;
        const ta = $('[data-id="' + b.id + '"] textarea[data-f="body"]', root);
        if (!ta) return;
        snap();
        const s = ta.selectionStart == null ? ta.value.length : ta.selectionStart;
        const e2 = ta.selectionEnd == null ? s : ta.selectionEnd;
        const tag = '{{' + name + '}}';
        ta.value = ta.value.slice(0, s) + tag + ta.value.slice(e2);
        ta.focus();
        if (v === '__new') ta.setSelectionRange(s + 2, s + 2 + name.length); else ta.setSelectionRange(s + tag.length, s + tag.length);
        b.body = ta.value;
        touch({ fill: true });
        if (v === '__new') toast('Type a name for the blank over the highlighted word.', 'info');
    }
    function insertIf(btn) {
        const b = blockOf(btn);
        const p = cur();
        const ta = $('[data-id="' + b.id + '"] textarea[data-f="body"]', root);
        if (!b || !ta) return;
        const name = p.vars[0] ? p.vars[0].name : 'blank';
        const s = ta.selectionStart, e = ta.selectionEnd;
        snap();
        const sel = ta.value.slice(s, e) || 'text that shows only sometimes';
        const ins = '{{#if ' + name + '}}' + sel + '{{/if}}';
        ta.value = ta.value.slice(0, s) + ins + ta.value.slice(e);
        ta.focus();
        ta.setSelectionRange(s + 6, s + 6 + name.length);
        b.body = ta.value;
        touch({ fill: true });
        toast('Change "' + name + '" to the blank that should decide. You can also write: ' + '{{#if name is value}}', 'info');
    }

    function onClick(e) {
        const t = e.target.closest('[data-act]');
        if (!t) return;
        const act = t.dataset.act;
        const p = cur();
        const blockEl = t.closest('[data-id]');
        const bid = blockEl && blockEl.dataset.id;
        switch (act) {
            case 'close': return closeWorkspace();
            case 'undo': return undo();
            case 'help': return $('#mpa-help', root).showModal();
            case 'helpClose': return $('#mpa-help', root).close();
            case 'seen': store.ui.seen = true; save(); return renderBuild();
            case 'mode': store.ui.adv = t.dataset.mode === 'adv'; save(); renderHeaderState(); if (S.view === 'build') { renderBlocks(); renderAdvanced(); } return;
            case 'tab': return setTab(t.dataset.tab);
            case 'newProject': S.view = 'start'; S.startKind = null; S.stack = false; setTab('build'); renderBuild(); renderRail(); return;
            case 'backToWork': S.view = 'build'; return renderAll();
            case 'pickKind': S.startKind = t.dataset.kind === 'all' ? 'all' : t.dataset.kind; return renderBuild();
            case 'startBack': S.startKind = null; return renderBuild();
            case 'cancelStack': S.stack = false; S.view = 'build'; return renderAll();
            case 'useStarter': return startFromStarter(t.dataset.id);
            case 'useFramework': return startFramework(t.dataset.key);
            case 'useBlank': return startBlank(t.dataset.kind);
            case 'stackStarter': S.stack = true; S.view = 'start'; S.startKind = 'all'; renderBuild(); return;
            case 'openProject': store.current = t.dataset.pid; S.view = 'build'; S.undo = []; S.open = new Set(); { const q = cur(); if (q && q.blocks[0]) S.open.add(q.blocks[0].id); } save(); setTab('build'); return renderAll();
            case 'importFile': return $('#mpa-file', root).click();
            case 'dupProject': return duplicateProject(p.id);
            case 'exportProject': return exportProject(p);
            case 'delProject': return confirmDialog('Delete this prompt?', '"' + p.name + '" and all of its blocks will be removed.', 'Delete', () => deleteProject(p.id));
            case 'toggleOpen': if (bid) { if (S.open.has(bid)) S.open.delete(bid); else S.open.add(bid); renderBlocks(); } return;
            case 'openAll': p.blocks.forEach(b => S.open.add(b.id)); return renderBlocks();
            case 'closeAll': S.open.clear(); return renderBlocks();
            case 'up': return moveBlock(bid, -1);
            case 'down': return moveBlock(bid, 1);
            case 'del': return removeBlock(bid);
            case 'addBlock': return openPicker(S.open.size === 1 ? [...S.open][0] : '');
            case 'newType': { addBlock(t.dataset.type, {}, S.pickerAfter); $('#mpa-picker', root).close(); return; }
            case 'pickAdd': return pickAdd(t.dataset.key);
            case 'pickerClose': return $('#mpa-picker', root).close();
            case 'mineClear': store.mine = []; save(); return setPickerTab('mine');
            case 'saveMine': { const b = findBlock(bid); if (!b || !b.body.trim()) return toast('Write something in the block first.', 'warning'); store.mine.unshift({ id: PE.uid('m'), type: b.type, name: b.title, title: b.title, body: b.body }); save(); return toast('Kept in My blocks. Find it under "Add a block".', 'success'); }
            case 'aiDraft': return aiDraft(bid);
            case 'insertIf': return insertIf(t);
            case 'varAdd': { const inp = $('#mpa-newvar', root); const name = PE.cleanName(inp.value); if (!name) return inp.focus(); if (p.vars.some(v => v.name === name)) return toast('That blank already exists.', 'warning'); snap(); p.vars.push(PE.newVar(name)); inp.value = ''; renderBlanksPanel(); touch({ fill: true }); return; }
            case 'varDel': { const v = varOf(t); if (v) { snap(); p.vars = p.vars.filter(x => x !== v); delete p.values[v.name]; renderBlanksPanel(); touch({ fill: true }); } return; }
            case 'openRouter': { const rb = p.blocks.find(b => b.type === 'router'); if (rb) { S.open.add(rb.id); renderBlocks(); const el = $('[data-id="' + rb.id + '"]', root); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } return; }
            case 'routeAdd': { snap(); p.router.routes.push(PE.newRoute('Path ' + (p.router.routes.length + 1))); renderBlocks(); touch(); return; }
            case 'routeFromOptions': { const v = p.vars.find(x => x.name === p.router.pickVar); if (!v) return; snap(); v.options.forEach(o => { if (!p.router.routes.some(r => norm(r.label) === norm(o))) p.router.routes.push(PE.newRoute(o)); }); renderBlocks(); touch(); return; }
            case 'routeDel': { const r = routeOf(t); if (r) { snap(); p.router.routes = p.router.routes.filter(x => x !== r); renderBlocks(); touch(); } return; }
            case 'routeUp': case 'routeDown': { const r = routeOf(t); if (!r) return; const i = p.router.routes.indexOf(r); const j = i + (act === 'routeUp' ? -1 : 1); if (j < 0 || j >= p.router.routes.length) return; snap(); p.router.routes.splice(j, 0, p.router.routes.splice(i, 1)[0]); renderBlocks(); touch(); return; }
            case 'copy': return doCopy();
            case 'saveLib': return saveToLibrary();
            case 'dlText': { if (!lastResult || !lastResult.text) return; download(slug(p.name) + (p.format === 'markdown' ? '.md' : '.txt'), lastResult.text, 'text/plain', 'Prompt downloaded'); return; }
            case 'blanksMode': p.opts.blanks = t.dataset.v; save(); renderResult(); return;
            case 'confirmYes': { const fn = S.confirm; S.confirm = null; $('#mpa-confirm', root).close(); if (fn) fn(); return; }
            case 'confirmNo': S.confirm = null; return $('#mpa-confirm', root).close();
            default: break;
        }
    }
    // The three-way buttons for fill or keep blanks carry data-f="blanks" and data-act="blanksMode".
    async function doCopy() {
        if (!lastResult || !lastResult.text) return toast('There is nothing to copy yet.', 'warning');
        const ok = await copyText(lastResult.text);
        const btn = $('[data-act="copy"]', root);
        if (btn) { const lab = btn.querySelector('span:last-child'); lab.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(() => { lab.textContent = 'Copy prompt'; }, 1600); }
        toast(ok ? 'Prompt copied' : 'Could not copy. Select the text and copy it by hand.', ok ? 'success' : 'error');
    }

    // Drag and drop to reorder blocks. Only the grip starts a drag.
    let dragId = '';
    function onDragStart(e) {
        const g = e.target.closest && e.target.closest('[data-grip]');
        if (!g) return;
        const card = g.closest('[data-id]');
        dragId = card.dataset.id;
        card.classList.add('mpa-dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', dragId); } catch (err) { /* some webviews refuse; the id is held locally */ }
    }
    function clearDrop() { $$('.mpa-drop-before, .mpa-drop-after, .mpa-dragging', root).forEach(el => el.classList.remove('mpa-drop-before', 'mpa-drop-after', 'mpa-dragging')); }
    function onDragOver(e) {
        if (!dragId) return;
        const card = e.target.closest && e.target.closest('.mpa-block');
        if (!card) return;
        e.preventDefault();
        const r = card.getBoundingClientRect();
        const before = e.clientY < r.top + r.height / 2;
        $$('.mpa-drop-before, .mpa-drop-after', root).forEach(el => el.classList.remove('mpa-drop-before', 'mpa-drop-after'));
        if (card.dataset.id !== dragId) card.classList.add(before ? 'mpa-drop-before' : 'mpa-drop-after');
    }
    function onDrop(e) {
        if (!dragId) return;
        const card = e.target.closest && e.target.closest('.mpa-block');
        if (!card) return;
        e.preventDefault();
        const r = card.getBoundingClientRect();
        const before = e.clientY < r.top + r.height / 2;
        const id = dragId;
        dragId = '';
        clearDrop();
        reorder(id, card.dataset.id, before);
    }
    function onKeydown(e) {
        if (e.key === 'Escape') {
            const open = $$('dialog[open]', root);
            if (open.length) return; // the dialog closes itself
            if (e.target.closest && e.target.closest('input, textarea, select')) { e.target.blur(); return; }
            e.stopPropagation();
            closeWorkspace();
            return;
        }
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !(e.target.closest && e.target.closest('input, textarea'))) { e.preventDefault(); undo(); }
    }

    /* ---------- markup ---------- */
    const MARKUP = `
<div class="ws-header mpa-header">
  <div class="ws-header-left">
    ${ms('hub', 'ws-header-icon')}
    <div><h2 class="ws-title">Meta Prompt Architect</h2><p class="ws-subtitle">Build meta, modular, framework and system prompts from blocks</p></div>
  </div>
  <div class="ws-header-actions">
    <span class="mpa-saved mpa-mono" id="mpa-saved" aria-live="polite"></span>
    <div class="mpa-mode" role="group" aria-label="Mode">
      <button type="button" data-act="mode" data-mode="easy" aria-pressed="true">Easy</button>
      <button type="button" data-act="mode" data-mode="adv" aria-pressed="false">Advanced</button>
    </div>
    <button class="icon-btn" type="button" data-act="undo" aria-label="Undo" title="Undo" disabled>${ms('undo')}</button>
    <button class="icon-btn" type="button" data-act="help" aria-label="How this works" title="How this works">${ms('help')}</button>
    <button class="icon-btn" type="button" data-act="close" aria-label="Close Meta Prompt Architect">${ms('close')}</button>
  </div>
</div>
<div class="mpa-tabs" role="tablist" aria-label="Panels">
  <button type="button" role="tab" class="mpa-tab" data-act="tab" data-tab="rail" aria-selected="false">${ms('inventory_2')}<span>Prompts</span></button>
  <button type="button" role="tab" class="mpa-tab" data-act="tab" data-tab="build" aria-selected="true">${ms('construction')}<span>Build</span></button>
  <button type="button" role="tab" class="mpa-tab" data-act="tab" data-tab="result" aria-selected="false">${ms('output')}<span>Result</span></button>
</div>
<div class="mpa-body">
  <aside class="mpa-rail" id="mpa-rail" aria-label="My prompts"></aside>
  <main class="mpa-build" id="mpa-build" aria-label="Build"></main>
  <section class="mpa-result-pane" aria-label="Your prompt">
    <div class="mpa-result-head">
      <div class="mpa-result-title"><span class="mpa-step mpa-step-out">3</span><h3 class="mpa-h3">Your prompt</h3><span class="mpa-stats" id="mpa-stats"></span></div>
      <div class="mpa-actions">
        <button type="button" class="btn btn-accent mpa-copy" data-act="copy">${ms('content_copy')}<span>Copy prompt</span></button>
        <button type="button" class="btn btn-ghost" data-act="saveLib">${ms('library_add')}<span>Save to library</span></button>
        <button type="button" class="icon-btn" data-act="dlText" aria-label="Download as a file" title="Download as a file">${ms('download')}</button>
      </div>
      <div class="mpa-segwrap"><div class="mpa-seg2" role="group" aria-label="Blanks in the prompt">
        <button type="button" data-act="blanksMode" data-f="blanks" data-v="fill" aria-pressed="true">Fill in my answers</button>
        <button type="button" data-act="blanksMode" data-f="blanks" data-v="keep" aria-pressed="false">Keep blanks for later</button></div>
        <span class="mpa-hint" id="mpa-blanknote"></span></div>
    </div>
    <div class="mpa-preview-wrap"><pre class="mpa-preview" id="mpa-preview" tabindex="0" aria-label="Finished prompt"></pre></div>
    <details class="mpa-checks" id="mpa-checks"></details>
  </section>
</div>
<input type="file" id="mpa-file" class="mpa-hidden" accept=".json,application/json" tabindex="-1" aria-hidden="true">

<dialog class="mpa-dialog" id="mpa-confirm" aria-labelledby="mpa-confirm-title">
  <div class="mpa-dlg-head"><span class="mpa-dlg-title" id="mpa-confirm-title">Confirm</span></div>
  <div class="mpa-dlg-body"><p id="mpa-confirm-msg"></p></div>
  <div class="mpa-dlg-foot"><button class="btn btn-ghost" type="button" data-act="confirmNo">Keep it</button><button class="btn btn-danger" type="button" data-act="confirmYes" id="mpa-confirm-yes">Delete</button></div>
</dialog>

<dialog class="mpa-dialog mpa-dialog-wide" id="mpa-picker" aria-labelledby="mpa-picker-title">
  <div class="mpa-dlg-head"><span class="mpa-dlg-title" id="mpa-picker-title">Add a block</span><button class="icon-btn" type="button" data-act="pickerClose" aria-label="Close">${ms('close')}</button></div>
  <div class="mpa-dlg-body">
    <span class="mpa-label">Start with an empty block</span>
    <div class="mpa-types" id="mpa-types"></div>
    <span class="mpa-label">Or use a ready made one</span>
    <div class="mpa-ptabs" role="tablist">
      <button type="button" role="tab" data-ptab="ready" data-act="ptab" aria-selected="true">Ready made</button>
      <button type="button" role="tab" data-ptab="mine" data-act="ptab" aria-selected="false">My blocks</button>
      <button type="button" role="tab" data-ptab="library" data-act="ptab" aria-selected="false">From my library</button>
      <button type="button" role="tab" data-ptab="ctx" data-act="ptab" aria-selected="false">Context Bank</button>
    </div>
    <input type="search" class="form-input" id="mpa-pick-q" placeholder="Search" aria-label="Search blocks" autocomplete="off">
    <div class="mpa-pick-list" id="mpa-pick-list"></div>
  </div>
</dialog>

<dialog class="mpa-dialog mpa-dialog-wide" id="mpa-help" aria-labelledby="mpa-help-title">
  <div class="mpa-dlg-head"><span class="mpa-dlg-title" id="mpa-help-title">How this works</span><button class="icon-btn" type="button" data-act="helpClose" aria-label="Close">${ms('close')}</button></div>
  <div class="mpa-dlg-body mpa-helpbody">
    <ol class="mpa-steps">
      <li><b>Pick a starting point.</b> Choose what you want to make, then a ready made example. Or start empty.</li>
      <li><b>Fill in the blanks.</b> These are the parts that change each time, such as the topic or who it is for.</li>
      <li><b>Copy your prompt.</b> It appears on the right as you work. Press Copy, or save it to your library.</li>
    </ol>
    <dl class="mpa-gloss">
      <dt>Block</dt><dd>One part of a prompt, such as who the AI is, what to do, or what never to do. Switch blocks on or off, and drag them to reorder.</dd>
      <dt>Blank</dt><dd>A gap that you fill in each time, written as <code>{{topic}}</code>. Type one into any block and a box for it appears.</dd>
      <dt>Path</dt><dd>One way the prompt can behave. With paths (Advanced mode, Choices), a support prompt can handle billing one way and complaints another.</dd>
      <dt>Meta prompt</dt><dd>A prompt that writes prompts.</dd>
      <dt>System prompt</dt><dd>Standing instructions for how an AI behaves in every chat.</dd>
    </dl>
    <p class="mpa-hint">Everything is saved on this computer as you go. Use Undo (top right) if you change your mind. Advanced mode adds blank settings, show and hide rules, choices and layout options.</p>
  </div>
  <div class="mpa-dlg-foot"><button class="btn btn-accent" type="button" data-act="helpClose">Got it</button></div>
</dialog>`;

    /* ---------- mount, open, close ---------- */
    function ensureRoot() {
        let el = document.getElementById(ROOT_ID);
        if (!el) { el = document.createElement('div'); el.id = ROOT_ID; document.body.appendChild(el); }
        return el;
    }
    function isOpen() { return !!root && root.classList.contains('open'); }
    function mount() {
        root = ensureRoot();
        if (root.dataset.mpaMounted) return;
        root.dataset.mpaMounted = '1';
        root.setAttribute('role', 'region');
        root.setAttribute('aria-label', 'Meta Prompt Architect');
        root.tabIndex = -1;
        root.innerHTML = MARKUP;
        root.addEventListener('click', e => { const pt = e.target.closest('[data-act="ptab"]'); if (pt) return setPickerTab(pt.dataset.ptab); onClick(e); });
        root.addEventListener('input', onInput);
        root.addEventListener('change', onChange);
        root.addEventListener('keydown', onKeydown);
        root.addEventListener('dragstart', onDragStart);
        root.addEventListener('dragover', onDragOver);
        root.addEventListener('drop', onDrop);
        root.addEventListener('dragend', () => { dragId = ''; clearDrop(); });
        // Dialogs close themselves on Escape, and the result panel's tools live outside the block list.
        window.addEventListener('pagehide', flushSave);
        if (savedLabel) $('#mpa-saved', root).textContent = savedLabel;
    }
    function ensure() {
        if (!store) store = loadStore();
        mount();
        return root;
    }
    function closeWorkspace() {
        if (!root) return;
        flushSave();
        $$('dialog[open]', root).forEach(d => d.close());
        root.classList.remove('open');
        document.querySelectorAll('.nav-item[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === 'library'));
        if (opener && document.contains(opener) && typeof opener.focus === 'function') opener.focus();
        opener = null;
    }

    window.openMetaArchitectWorkspace = function () {
        if (!document.body.classList.contains('is-premium')) return toast('Meta Prompt Architect is a Pro feature', 'warning');
        const wasOpen = isOpen();
        if (!wasOpen) opener = document.activeElement;
        ensure();
        if (!wasOpen) {
            S.view = cur() ? 'build' : 'start';
            S.startKind = null; S.stack = false;
            if (cur() && !S.open.size && cur().blocks[0]) S.open.add(cur().blocks[0].id);
        }
        renderAll();
        root.classList.add('open');
        document.querySelectorAll('.nav-item[data-view]').forEach(el => el.classList.remove('active'));
        root.focus({ preventScroll: true });
    };
    window.PL_closeMetaArchitect = closeWorkspace;
    Object.defineProperty(window, '__mpa', {
        configurable: true,
        get: () => ({ store, state: S, cur, PE, render: renderAll, last: () => lastResult, startFromStarter, importText, undo })
    });

    // Make sure the root element exists at load. The markup is built on first open.
    function init() { try { ensureRoot(); } catch (e) { console.warn('Meta Prompt Architect root failed:', e); } }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
