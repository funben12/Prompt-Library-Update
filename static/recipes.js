/* Recipes: a saved prompt plus the ingredients it needs (context, examples, style, rules, format, another prompt, code).
   Entry point is a "Make recipe" button added to the open prompt in the right hand panel. Saved through /api/recipes (settings table, no schema change).
   Motion is Web Animations API, gated on prefers-reduced-motion at every call. Exposes window.PL_recipes (tests). Every id and class is prefixed rp. */
(function () {
    'use strict';
    const TYPES = [
        { id: 'context', label: 'Context', icon: 'info' },
        { id: 'example', label: 'Example', icon: 'format_quote' },
        { id: 'style', label: 'Style or tone', icon: 'palette' },
        { id: 'rules', label: 'Rules', icon: 'rule' },
        { id: 'format', label: 'Output format', icon: 'view_list' },
        { id: 'prompt', label: 'Another prompt', icon: 'chat' },
        { id: 'code', label: 'Code', icon: 'code' },
        { id: 'other', label: 'Other', icon: 'more_horiz' }
    ];
    const TYPE = Object.fromEntries(TYPES.map(t => [t.id, t]));
    const EASE_IN = 'cubic-bezier(0.16, 1, 0.3, 1)';
    const EASE_OUT = 'cubic-bezier(0.4, 0, 1, 1)';
    const EASE_MOVE = 'cubic-bezier(0.65, 0, 0.35, 1)';
    const FIRST_KEY = 'pl.recipe.first';

    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ms = n => '<span class="material-symbols-outlined" aria-hidden="true">' + esc(n) + '</span>';
    const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || typeof Element.prototype.animate !== 'function';
    const wide = () => !!(window.matchMedia && window.matchMedia('(min-width: 720px)').matches);
    const kb = e => !!e && e.detail === 0;
    const toast = (m, k) => { if (typeof window.PL_toast === 'function') { try { window.PL_toast(m, k || 'info'); } catch (e) { /* toast is optional */ } } };
    const uid = () => Math.random().toString(36).slice(2, 12);

    async function api(method, url, body) {
        const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
        let data = null;
        try { data = await r.json(); } catch (e) { /* empty body */ }
        if (!r.ok) throw new Error((data && data.error) || ('HTTP ' + r.status));
        return data;
    }

    /* ---------- the plain text a recipe copies as ---------- */
    function fenceFor(text) {
        const runs = String(text).match(/`+/g) || [];
        return '`'.repeat(Math.max(3, runs.reduce((m, r) => Math.max(m, r.length), 0) + 1));
    }
    function recipeText(promptText, ings) {
        const parts = [String(promptText == null ? '' : promptText).replace(/\s+$/, '')];
        (ings || []).forEach(ing => {
            const t = TYPE[ing.type] || TYPE.other;
            const name = (ing.name || '').trim() || t.label;
            const head = '## ' + name + (name.toLowerCase() === t.label.toLowerCase() ? '' : ' (' + t.label + ')');
            const body = String(ing.content || '').replace(/\s+$/, '');
            if (ing.type === 'code') {
                const f = fenceFor(body);
                parts.push(head + '\n' + f + (ing.language || '').trim() + '\n' + body + '\n' + f);
            } else {
                parts.push(head + '\n' + body);
            }
        });
        return parts.join('\n\n');
    }

    /* ---------- state ---------- */
    const S = { rec: null, promptTitle: '', promptText: '', deleted: false, ings: [], full: false, sheet: null, saveVer: 0, savedVer: 0, saving: false, snack: null, focusBack: null, delArm: 0, library: null };
    let root = null, sheetAnims = [], copyTimer = 0, snackTimer = 0, firstAnims = [];

    function el(sel) { return root ? root.querySelector(sel) : null; }

    function build() {
        if (root) return;
        root = document.createElement('div');
        root.id = 'recipeWorkspace';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-labelledby', 'rpHeading');
        root.hidden = true;
        root.innerHTML =
            '<div class="rp-bar">' +
              '<button type="button" class="rp-btn rp-quiet" data-act="back" aria-label="Back to the prompt">' + ms('arrow_back') + '<span>Back</span></button>' +
              '<div class="rp-bar-title"><h2 id="rpHeading">Recipe</h2><div class="rp-status" id="rpStatus" role="status" aria-live="polite"></div></div>' +
              '<button type="button" class="rp-btn rp-quiet rp-danger" data-act="del-recipe">' + ms('delete') + '<span class="rp-wide">Delete recipe</span></button>' +
            '</div>' +
            '<div class="rp-scroll" id="rpScroll"><div class="rp-col" id="rpCol"></div></div>' +
            '<div class="rp-dock"><div class="rp-dock-in">' +
              '<div id="rpCopyErr"></div>' +
              '<button type="button" class="btn btn-accent rp-btn rp-copy" id="rpCopy" data-act="copy">' +
                '<span class="rp-ico"><span class="material-symbols-outlined rp-clip" aria-hidden="true">content_copy</span><span class="material-symbols-outlined rp-tick" aria-hidden="true">check</span></span>' +
                '<span id="rpCopyLabel">Copy recipe</span></button>' +
              '<div class="rp-meta" id="rpMeta"></div>' +
            '</div></div>' +
            '<div class="rp-scrim" id="rpScrim" data-act="sheet-cancel"></div>' +
            '<div class="rp-sheet" id="rpSheet" role="dialog" aria-modal="true" aria-labelledby="rpSheetTitle" hidden inert></div>' +
            '<div id="rpSnackHost"></div>';
        document.body.appendChild(root);
        root.addEventListener('click', onClick);
        root.addEventListener('input', onInput);
        root.addEventListener('change', onChange);
        root.addEventListener('submit', e => e.preventDefault());
        document.addEventListener('keydown', onKey, true);
    }

    /* ---------- entry button in the open prompt's panel ---------- */
    let entryTimer = 0, recipesCache = null;
    async function loadRecipes(force) {
        if (!recipesCache || force) recipesCache = api('GET', '/api/recipes').catch(() => []);
        return recipesCache;
    }
    function currentPrompt() { return typeof window.PL_openPrompt === 'function' ? window.PL_openPrompt() : null; }

    function ensureEntry() {
        let box = document.getElementById('rpEntry');
        if (box) return box;
        const pane = document.getElementById('tab-prompt');
        if (!pane) return null;
        box = document.createElement('div');
        box.id = 'rpEntry';
        const facts = pane.querySelector('.use-facts');
        pane.insertBefore(box, facts || null);
        box.addEventListener('click', e => {
            const b = e.target.closest('[data-rp-open]');
            if (!b) return;
            const p = currentPrompt();
            if (p) openRecipe(p.id, b);
        });
        return box;
    }
    async function refreshEntry() {
        const box = ensureEntry();
        if (!box) return;
        const p = currentPrompt();
        if (!p) { box.hidden = true; return; }
        const list = await loadRecipes();
        const now = currentPrompt();
        if (!now || now.id !== p.id) return;
        const rec = (list || []).find(r => r.prompt_id === p.id);
        box.hidden = false;
        if (rec) {
            const n = (rec.ingredients || []).length;
            box.innerHTML = '<button type="button" class="btn btn-ghost rp-entry-btn" data-rp-open>' + ms('menu_book') + '<span>Open recipe</span></button>' +
                '<p class="rp-entry-note">' + n + (n === 1 ? ' ingredient' : ' ingredients') + ' with this prompt</p>';
        } else {
            box.innerHTML = '<button type="button" class="btn btn-ghost rp-entry-btn" data-rp-open>' + ms('restaurant_menu') + '<span>Make recipe</span></button>' +
                '<p class="rp-entry-note">Add the extras this prompt needs, then copy everything in one go.</p>';
        }
    }
    function scheduleEntry() { clearTimeout(entryTimer); entryTimer = setTimeout(refreshEntry, 60); }
    function watchPanel() {
        const panel = document.getElementById('detailPanel');
        if (!panel) return false;
        const mo = new MutationObserver(scheduleEntry);
        mo.observe(panel, { attributes: true, attributeFilter: ['class'] });
        const title = document.getElementById('detailTitle');
        if (title) mo.observe(title, { childList: true, characterData: true, subtree: true });
        ensureEntry();
        scheduleEntry();
        return true;
    }

    /* ---------- open and close the recipe screen ---------- */
    async function openRecipe(promptId, originBtn) {
        build();
        const btn = originBtn && originBtn.querySelector ? originBtn : null;
        if (btn) { btn.disabled = true; const sp = btn.querySelector('span:not(.material-symbols-outlined)'); if (sp) sp.textContent = 'Opening'; }
        try {
            const list = await loadRecipes(true);
            let rec = (list || []).find(r => r.prompt_id === promptId);
            if (!rec) { rec = await api('POST', '/api/recipes', { prompt_id: promptId }); recipesCache = null; }
            let live = null;
            try { live = await api('GET', '/api/prompts/' + promptId); } catch (e) { live = null; }
            S.rec = rec;
            S.deleted = !live || !live.id;
            S.promptTitle = (live && live.title) || rec.title || 'Untitled';
            S.promptText = live && live.id ? (live.content || '') : (rec.snapshot || '');
            S.ings = (rec.ingredients || []).map(i => Object.assign({}, i));
            S.full = false; S.saveVer = S.savedVer = 0; S.saving = false; S.delArm = 0;
            S.focusBack = btn;
            renderAll(true);
            root.hidden = false;
            root.classList.add('rp-open');
            setStatus('');
                        setTimeout(() => { const first = el('[data-act="copy"]'); if (first) first.focus({ preventScroll: true }); }, 0);
            document.documentElement.dataset.rpOpen = '1';
        } catch (err) {
            toast('Could not open the recipe: ' + err.message, 'error');
        } finally {
            if (btn) { btn.disabled = false; refreshEntry(); }
        }
    }

    function closeRecipe(fast) {
        if (!root || !root.classList.contains('rp-open')) return;
        if (S.sheet) closeSheet(true);
        clearTimeout(snackTimer); const sh = el('#rpSnackHost'); if (sh) sh.innerHTML = '';
        const done = () => {
            root.classList.remove('rp-open'); root.hidden = true;
            delete document.documentElement.dataset.rpOpen;
            recipesCache = null; refreshEntry();
            const back = S.focusBack && document.contains(S.focusBack) ? S.focusBack : document.querySelector('#rpEntry button');
            if (back) back.focus({ preventScroll: true });
        };
        const col = el('#rpCol');
        if (!fast && !calm() && col) {
            const a = col.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: EASE_OUT, fill: 'forwards' });
            a.onfinish = () => { a.cancel(); done(); };
            a.oncancel = () => {};
        } else done();
    }

    /* ---------- rendering ---------- */
    function setStatus(kind) {
        const s = el('#rpStatus'); if (!s) return;
        s.classList.toggle('rp-bad', kind === 'failed');
        if (kind === 'saving') s.textContent = 'Saving';
        else if (kind === 'saved') s.textContent = 'Saved';
        else if (kind === 'failed') s.innerHTML = 'Not saved. <button type="button" class="rp-btn rp-quiet" data-act="retry">Try again</button>';
        else s.textContent = '';
    }

    function blanksIn(text) {
        const m = String(text || '').match(/\[\[[^\]]+\]\]|\{\{[^}]+\}\}|\(\([^)]+\)\)/g) || [];
        return Array.from(new Set(m));
    }

    function itemHtml(ing, i, n) {
        const t = TYPE[ing.type] || TYPE.other;
        const name = (ing.name || '').trim() || t.label;
        const lang = ing.type === 'code' && ing.language ? ' · ' + esc(ing.language) : '';
        return '<li class="rp-item" data-id="' + esc(ing.id) + '">' +
            '<div class="rp-item-head"><span class="rp-type">' + ms(t.icon) + esc(t.label) + lang + '</span><span class="rp-item-name">' + esc(name) + '</span></div>' +
            '<p class="rp-item-body' + (ing.type === 'code' ? ' rp-code' : '') + '">' + esc(ing.content) + '</p>' +
            '<div class="rp-item-tools">' +
              '<span>' +
              '<button type="button" class="rp-btn rp-quiet" data-act="up" aria-label="Move ' + esc(name) + ' up"' + (i === 0 ? ' disabled' : '') + '>' + ms('arrow_upward') + '<span>Up</span></button>' +
              '<button type="button" class="rp-btn rp-quiet" data-act="down" aria-label="Move ' + esc(name) + ' down"' + (i === n - 1 ? ' disabled' : '') + '>' + ms('arrow_downward') + '<span>Down</span></button>' +
              '</span><span>' +
              '<button type="button" class="rp-btn rp-quiet" data-act="edit" aria-label="Edit ' + esc(name) + '">' + ms('edit') + '<span>Edit</span></button>' +
              '<button type="button" class="rp-btn rp-quiet rp-danger" data-act="remove" aria-label="Remove ' + esc(name) + '">' + ms('close') + '<span>Remove</span></button>' +
              '</span></div></li>';
    }

    function renderAll(animateOpen) {
        const col = el('#rpCol'); if (!col) return;
        const blanks = blanksIn(S.promptText);
        const long = S.promptText.split('\n').length > 8 || S.promptText.length > 600;
        col.innerHTML =
            '<section aria-labelledby="rpPromptLabel"><h3 class="rp-label" id="rpPromptLabel">' + ms('chat') + 'Prompt</h3>' +
              '<div class="rp-prompt" id="rpPrompt"><p class="rp-prompt-name">' + esc(S.promptTitle) + '</p>' +
              '<pre class="rp-text' + (S.full ? ' rp-full' : '') + '" id="rpPromptText">' + esc(S.promptText) + '</pre>' +
              (long ? '<button type="button" class="rp-btn rp-quiet rp-more" data-act="toggle-full" aria-expanded="' + S.full + '">' + ms(S.full ? 'expand_less' : 'expand_more') + '<span>' + (S.full ? 'Show less' : 'Show all') + '</span></button>' : '') +
              (blanks.length ? '<p class="rp-note">Blanks stay exactly as written: ' + blanks.map(esc).join(', ') + '</p>' : '') +
              (S.deleted ? '<p class="rp-note">The original prompt was deleted. This is the saved copy.</p>' : '') +
              '</div></section>' +
            '<section aria-labelledby="rpIngLabel"><h3 class="rp-label" id="rpIngLabel">' + ms('list') + 'Ingredients <span class="rp-count">' + S.ings.length + '</span></h3>' +
              '<div id="rpFirst"></div>' +
              (S.ings.length
                ? '<ul class="rp-list" id="rpList">' + S.ings.map((g, i) => itemHtml(g, i, S.ings.length)).join('') + '</ul>'
                : '<div class="rp-empty" id="rpEmpty"><strong>No ingredients yet</strong>Add what this prompt needs to work well: audience, tone, an example, rules, code.</div>') +
              '<button type="button" class="rp-btn rp-add" data-act="add">' + ms('add') + '<span>Add ingredient</span></button>' +
            '</section>';
        const meta = el('#rpMeta');
        if (meta) meta.textContent = 'Prompt + ' + S.ings.length + (S.ings.length === 1 ? ' ingredient' : ' ingredients') + ' copied together as plain text';
        const h = el('#rpHeading'); if (h) h.textContent = 'Recipe: ' + S.promptTitle;
        if (animateOpen && !calm()) {
            Array.from(col.querySelectorAll('.rp-item')).slice(0, 6).forEach((li, i) => {
                li.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: i * 40, easing: EASE_IN, fill: 'backwards' });
            });
        }
    }

    /* ---------- saving ---------- */
    async function persist() {
        S.saveVer++;
        if (S.saving) return;
        S.saving = true; setStatus('saving');
        while (S.savedVer < S.saveVer) {
            const v = S.saveVer;
            try { await api('PUT', '/api/recipes/' + encodeURIComponent(S.rec.id), { ingredients: S.ings }); S.savedVer = v; }
            catch (err) { S.saving = false; setStatus('failed'); toast('Recipe not saved: ' + err.message, 'error'); return; }
        }
        S.saving = false; recipesCache = null; setStatus('saved');
    }

    /* ---------- list changes with motion that says what moved ---------- */
    function tops() { const m = {}; root.querySelectorAll('.rp-item').forEach(li => { m[li.dataset.id] = li.getBoundingClientRect().top; }); return m; }
    function flip(before) {
        if (calm()) return;
        root.querySelectorAll('.rp-item').forEach(li => {
            const b = before[li.dataset.id];
            if (b == null) return;
            const d = b - li.getBoundingClientRect().top;
            if (Math.abs(d) > 1) li.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], { duration: 240, easing: EASE_MOVE });
        });
    }
    function rise(id) {
        const li = root.querySelector('.rp-item[data-id="' + id + '"]');
        if (!li) return null;
        li.animate([{ opacity: 0, transform: calm() ? 'none' : 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: calm() ? 100 : 220, easing: EASE_IN });
        return li;
    }

    function move(id, dir, fast) {
        const i = S.ings.findIndex(g => g.id === id), j = i + dir;
        if (i < 0 || j < 0 || j >= S.ings.length) return;
        const before = fast ? null : tops();
        const [x] = S.ings.splice(i, 1); S.ings.splice(j, 0, x);
        renderAll(false);
        if (before) flip(before);
        const b = root.querySelector('.rp-item[data-id="' + id + '"] [data-act="' + (dir < 0 ? 'up' : 'down') + '"]') || root.querySelector('.rp-item[data-id="' + id + '"] [data-act="' + (dir < 0 ? 'down' : 'up') + '"]');
        if (b) b.focus({ preventScroll: true });
        announce('Moved ' + ((x.name || '').trim() || (TYPE[x.type] || TYPE.other).label) + ' to position ' + (j + 1) + ' of ' + S.ings.length);
        persist();
    }
    function announce(msg) { const s = el('#rpStatus'); if (s && !S.saving) { s.classList.remove('rp-bad'); s.textContent = msg; } }

    function removeIng(id, fast) {
        const i = S.ings.findIndex(g => g.id === id); if (i < 0) return;
        const gone = S.ings[i];
        const li = root.querySelector('.rp-item[data-id="' + id + '"]');
        const commit = () => {
            const before = fast ? null : tops();
            S.ings.splice(i, 1);
            renderAll(false);
            if (before) flip(before);
            const add = el('[data-act="add"]'); if (add) add.focus({ preventScroll: true });
            persist();
            showSnack('Removed ' + (((gone.name || '').trim()) || (TYPE[gone.type] || TYPE.other).label), () => {
                const before2 = tops();
                S.ings.splice(Math.min(i, S.ings.length), 0, gone);
                renderAll(false); flip(before2); rise(gone.id); persist();
            });
        };
        if (li && !fast && !calm()) {
            const a = li.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: EASE_OUT, fill: 'forwards' });
            a.onfinish = commit;
        } else commit();
    }

    function showSnack(msg, onUndo) {
        const host = el('#rpSnackHost'); if (!host) return;
        clearTimeout(snackTimer);
        host.innerHTML = '<div class="rp-snack" role="status"><span>' + esc(msg) + '</span><button type="button" data-act="undo">Undo</button></div>';
        S.snack = onUndo;
        snackTimer = setTimeout(() => { host.innerHTML = ''; S.snack = null; }, 7000);
        const s = host.firstChild;
        if (s && !calm()) s.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: EASE_IN });
    }

    /* ---------- the add and edit panel ---------- */
    function sheetHtml(d, editing) {
        const t = TYPE[d.type] || TYPE.other;
        return '<form class="rp-sheet-form" novalidate style="display:flex;flex-direction:column;min-height:0;flex:1">' +
          '<div class="rp-sheet-head"><h3 id="rpSheetTitle">' + (editing ? 'Edit ingredient' : 'Add ingredient') + '</h3>' +
            '<button type="button" class="rp-btn rp-quiet" data-act="sheet-cancel" aria-label="Close">' + ms('close') + '</button></div>' +
          '<div class="rp-sheet-body">' +
            '<fieldset class="rp-field" style="border:0;padding:0;margin:0"><span>Type</span><div class="rp-types" role="radiogroup">' +
              TYPES.map(x => '<label><input type="radio" name="rpType" value="' + x.id + '"' + (x.id === d.type ? ' checked' : '') + '><span class="rp-chip">' + ms(x.icon) + esc(x.label) + '</span></label>').join('') +
            '</div></fieldset>' +
            '<div class="rp-field" id="rpPickWrap"' + (d.type === 'prompt' ? '' : ' hidden') + '><span>Pick a prompt from your library</span>' +
              '<input type="search" id="rpPickSearch" placeholder="Search your prompts" autocomplete="off"><ul class="rp-pick-list" id="rpPickList"></ul></div>' +
            '<label class="rp-field"><span>Name</span><input type="text" id="rpName" maxlength="120" placeholder="' + esc(t.label) + '" value="' + esc(d.name) + '"></label>' +
            '<label class="rp-field" id="rpLangWrap"' + (d.type === 'code' ? '' : ' hidden') + '><span>Language</span><input type="text" id="rpLang" list="rpLangs" maxlength="30" placeholder="html, css, python" value="' + esc(d.language || '') + '"></label>' +
            '<datalist id="rpLangs"><option value="html"><option value="css"><option value="javascript"><option value="typescript"><option value="python"><option value="sql"><option value="json"><option value="bash"></datalist>' +
            '<label class="rp-field"><span>Content</span><textarea id="rpContent" class="' + (d.type === 'code' ? 'rp-mono' : '') + '" placeholder="Paste or type it here">' + esc(d.content) + '</textarea></label>' +
            '<div class="rp-inline-error" id="rpSheetErr" role="alert"></div>' +
          '</div>' +
          '<div class="rp-sheet-foot"><button type="button" class="rp-btn" data-act="sheet-cancel">Cancel</button>' +
            '<button type="button" class="btn btn-accent rp-btn" data-act="sheet-save">' + ms('check') + '<span>' + (editing ? 'Save changes' : 'Add ingredient') + '</span></button></div></form>';
    }

    function openSheet(draft, origin, fast) {
        const sheet = el('#rpSheet'), scrim = el('#rpScrim');
        S.sheet = { draft: Object.assign({ type: 'context', name: '', content: '', language: '' }, draft), editing: !!(draft && draft.id), origin: origin || null, picked: null };
        sheet.innerHTML = sheetHtml(S.sheet.draft, S.sheet.editing);
        ['.rp-bar', '.rp-scroll', '.rp-dock'].forEach(s => { const n = el(s); if (n) n.inert = true; });
        sheet.hidden = false; sheet.inert = false;
        sheet.classList.add('rp-show'); scrim.classList.add('rp-show');
        runSheet(true, origin, fast);
        const first = sheet.querySelector('input[name="rpType"]:checked'); if (first) first.focus();
        if (S.sheet.draft.type === 'prompt') loadPickList();
    }

    function closeSheet(fast) {
        const sheet = el('#rpSheet'), scrim = el('#rpScrim');
        if (!S.sheet || !sheet) return;
        const origin = S.sheet.origin;
        S.sheet = null;
        ['.rp-bar', '.rp-scroll', '.rp-dock'].forEach(s => { const n = el(s); if (n) n.inert = false; });
        sheet.inert = true;
        const finish = () => { sheet.classList.remove('rp-show'); scrim.classList.remove('rp-show'); sheet.hidden = true; sheet.innerHTML = ''; };
        runSheet(false, origin, fast, finish);
        const back = origin && document.contains(origin) ? origin : el('[data-act="add"]');
        if (back) back.focus({ preventScroll: true });
    }

    function runSheet(show, origin, fast, onDone) {
        const sheet = el('#rpSheet'), scrim = el('#rpScrim');
        const cs = getComputedStyle(sheet);
        const cur = sheetAnims.length ? { t: cs.transform, o: cs.opacity } : null;
        sheetAnims.forEach(a => { a.onfinish = null; a.cancel(); }); sheetAnims = [];
        if (fast) { if (onDone) onDone(); return; }
        const dur = calm() ? 100 : (show ? (wide() ? 200 : 300) : (wide() ? 150 : 220));
        let kf;
        if (calm()) {
            kf = [{ opacity: cur ? cur.o : (show ? 0 : 1) }, { opacity: show ? 1 : 0 }];
        } else if (wide()) {
            if (origin && origin.getBoundingClientRect) {
                const r = origin.getBoundingClientRect(), s = sheet.getBoundingClientRect();
                sheet.style.transformOrigin = Math.round(r.left + r.width / 2 - s.left) + 'px ' + Math.round(r.top + r.height / 2 - s.top) + 'px';
            }
            kf = [{ transform: cur ? cur.t : (show ? 'scale(0.96)' : 'none'), opacity: cur ? cur.o : (show ? 0 : 1) }, { transform: show ? 'none' : 'scale(0.96)', opacity: show ? 1 : 0 }];
        } else {
            kf = [{ transform: cur ? cur.t : (show ? 'translateY(100%)' : 'none') }, { transform: show ? 'none' : 'translateY(100%)' }];
        }
        const a = sheet.animate(kf, { duration: dur, easing: show ? EASE_IN : EASE_OUT, fill: 'forwards' });
        const b = scrim.animate([{ opacity: show ? 0 : 1 }, { opacity: show ? 1 : 0 }], { duration: dur, easing: show ? EASE_IN : EASE_OUT, fill: 'forwards' });
        sheetAnims = [a, b];
        a.onfinish = () => { sheetAnims.forEach(x => { x.onfinish = null; x.cancel(); }); sheetAnims = []; if (onDone) onDone(); };
    }

    async function loadPickList() {
        const list = el('#rpPickList'); if (!list) return;
        if (!S.library) {
            list.innerHTML = '<li style="padding:10px">Loading</li>';
            try { const all = await api('GET', '/api/prompts'); S.library = (Array.isArray(all) ? all : (all.prompts || [])).filter(p => p && p.id !== (S.rec && S.rec.prompt_id)); }
            catch (e) { list.innerHTML = '<li style="padding:10px">Could not load your prompts.</li>'; return; }
        }
        paintPick();
    }
    function paintPick() {
        const list = el('#rpPickList'); if (!list || !S.library) return;
        const q = ((el('#rpPickSearch') || {}).value || '').toLowerCase().trim();
        const rows = S.library.filter(p => !q || ((p.title || '') + ' ' + (p.content || '')).toLowerCase().includes(q)).slice(0, 40);
        list.innerHTML = rows.length ? rows.map(p => '<li><button type="button" data-act="pick" data-pid="' + p.id + '">' + esc(p.title || 'Untitled') + '<small>' + esc(String(p.content || '').replace(/\s+/g, ' ').slice(0, 90)) + '</small></button></li>').join('') : '<li style="padding:10px">No prompts match.</li>';
    }

    function onChange(e) {
        if (e.target.name === 'rpType' && S.sheet) {
            const type = e.target.value;
            S.sheet.draft.type = type;
            const lw = el('#rpLangWrap'), pw = el('#rpPickWrap'), ta = el('#rpContent'), nm = el('#rpName');
            if (lw) lw.hidden = type !== 'code';
            if (pw) pw.hidden = type !== 'prompt';
            if (ta) ta.classList.toggle('rp-mono', type === 'code');
            if (nm) nm.placeholder = (TYPE[type] || TYPE.other).label;
            if (type === 'prompt') loadPickList();
        }
    }
    function onInput(e) { if (e.target.id === 'rpPickSearch') paintPick(); }

    function saveSheet() {
        if (!S.sheet) return;
        const typeEl = root.querySelector('input[name="rpType"]:checked');
        const type = typeEl ? typeEl.value : 'other';
        const content = (el('#rpContent') || {}).value || '';
        const err = el('#rpSheetErr');
        if (!content.trim()) { if (err) err.textContent = 'Add some content first.'; const ta = el('#rpContent'); if (ta) ta.focus(); return; }
        const ing = {
            id: S.sheet.draft.id || uid(), type,
            name: ((el('#rpName') || {}).value || '').trim() || (TYPE[type] || TYPE.other).label,
            content
        };
        if (type === 'code') ing.language = ((el('#rpLang') || {}).value || '').trim();
        if (type === 'prompt' && S.sheet.picked) ing.source_id = S.sheet.picked;
        const editing = S.sheet.editing, kbd = S.sheet.kbd;
        const before = editing ? tops() : null;
        if (editing) { const i = S.ings.findIndex(g => g.id === ing.id); if (i >= 0) S.ings[i] = ing; else S.ings.push(ing); }
        else S.ings.push(ing);
        closeSheet(kbd);
        renderAll(false);
        if (before) flip(before);
        if (!editing) addedMoment(ing.id);
        else rise(ing.id);
        persist();
    }

    /* ---------- the first ingredient ever added: a short, skippable moment ---------- */
    async function addedMoment(id) {
        let first = false;
        try { first = !localStorage.getItem(FIRST_KEY); } catch (e) { first = false; }
        if (first) {
            const list = await loadRecipes(true);
            const total = (list || []).reduce((n, r) => n + (r.id === S.rec.id ? 0 : (r.ingredients || []).length), 0);
            first = total === 0 && S.ings.length === 1;
        }
        if (!first) { rise(id); return; }
        try { localStorage.setItem(FIRST_KEY, '1'); } catch (e) { /* storage may be unavailable */ }
        const box = el('#rpFirst');
        if (box) box.innerHTML = '<div class="rp-first" role="status"><strong>Your first recipe is ready.</strong> Copy recipe puts the prompt and its ingredients together in one go.</div>';
        if (calm()) return;
        const li = root.querySelector('.rp-item[data-id="' + id + '"]'), pr = el('#rpPrompt');
        const skip = () => { firstAnims.forEach(a => { try { a.finish(); } catch (e) { /* done */ } }); firstAnims = []; };
        if (li) firstAnims.push(li.animate([{ opacity: 0, transform: 'translateY(26px) scale(0.96)' }, { opacity: 1, transform: 'translateY(30px) scale(0.95)', offset: 0.2 }, { opacity: 1, transform: 'none' }], { duration: 500, easing: EASE_MOVE }));
        if (pr) firstAnims.push(pr.animate([{ transform: 'translateY(-10px)' }, { transform: 'translateY(-12px)', offset: 0.2 }, { transform: 'none' }], { duration: 500, easing: EASE_MOVE }));
        root.addEventListener('pointerdown', skip, { once: true });
        document.addEventListener('keydown', skip, { once: true });
    }

    /* ---------- copy ---------- */
    async function writeClipboard(text) {
        try {
            if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
        } catch (e) { /* fall through to the older route */ }
        try {
            const ta = document.createElement('textarea');
            ta.value = text; ta.style.cssText = 'position:fixed;left:-9999px;top:0';
            document.body.appendChild(ta); ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return !!ok;
        } catch (e) { return false; }
    }
    function fullText() { return recipeText(S.promptText, S.ings); }

    async function copyRecipe() {
        const btn = el('#rpCopy'), label = el('#rpCopyLabel'), errBox = el('#rpCopyErr');
        if (!btn) return;
        errBox.innerHTML = '';
        const text = fullText();
        const ok = await writeClipboard(text);
        clearTimeout(copyTimer);
        if (ok) {
            btn.classList.add('rp-done'); label.textContent = 'Copied';
            if (!calm()) {
                const tick = btn.querySelector('.rp-tick'), clip = btn.querySelector('.rp-clip');
                tick.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: EASE_IN });
                clip.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: EASE_IN });
            }
            const s = el('#rpStatus'); if (s) { s.classList.remove('rp-bad'); s.textContent = 'Copied the prompt and ' + S.ings.length + (S.ings.length === 1 ? ' ingredient' : ' ingredients') + ' to the clipboard'; }
            copyTimer = setTimeout(() => {
                if (!calm()) {
                    const tick = btn.querySelector('.rp-tick'), clip = btn.querySelector('.rp-clip');
                    tick.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: EASE_OUT });
                    clip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: EASE_OUT });
                }
                btn.classList.remove('rp-done'); label.textContent = 'Copy recipe';
            }, 2000);
        } else {
            errBox.innerHTML = '<div class="rp-error" role="alert"><strong>Copy failed.</strong> The clipboard is blocked here. The full text is below, already selected: copy it by hand.<textarea class="rp-fallback form-textarea" readonly aria-label="Recipe text">' + esc(text) + '</textarea></div>';
            const ta = errBox.querySelector('textarea'); if (ta) { ta.focus(); ta.select(); }
            if (!calm()) btn.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)', offset: 0.3 }, { transform: 'translateX(6px)', offset: 0.7 }, { transform: 'translateX(0)' }], { duration: 300, easing: EASE_MOVE });
        }
    }

    /* ---------- events ---------- */
    async function onClick(e) {
        const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
        const act = b.dataset.act, fast = kb(e);
        const li = b.closest('.rp-item'), id = li ? li.dataset.id : null;
        if (act !== 'del-recipe') S.delArm = 0;
        switch (act) {
            case 'back': closeRecipe(fast); break;
            case 'copy': copyRecipe(); break;
            case 'retry': persist(); break;
            case 'toggle-full': S.full = !S.full; renderAll(false); { const nb = el('[data-act="toggle-full"]'); if (nb) nb.focus({ preventScroll: true }); } break;
            case 'add': openSheet({ type: 'context' }, b, fast); S.sheet.kbd = fast; break;
            case 'edit': { const g = S.ings.find(x => x.id === id); if (g) { openSheet(g, b, fast); S.sheet.kbd = fast; if (g.source_id) S.sheet.picked = g.source_id; } break; }
            case 'up': move(id, -1, fast); break;
            case 'down': move(id, 1, fast); break;
            case 'remove': removeIng(id, fast); break;
            case 'undo': { const f = S.snack; S.snack = null; clearTimeout(snackTimer); const h = el('#rpSnackHost'); if (h) h.innerHTML = ''; if (f) f(); break; }
            case 'sheet-cancel': closeSheet(fast); break;
            case 'sheet-save': saveSheet(); break;
            case 'pick': {
                const p = (S.library || []).find(x => String(x.id) === b.dataset.pid);
                if (p && S.sheet) {
                    S.sheet.picked = p.id;
                    const nm = el('#rpName'), ta = el('#rpContent');
                    if (nm) nm.value = p.title || 'Another prompt';
                    if (ta) ta.value = p.content || '';
                    const er = el('#rpSheetErr'); if (er) er.textContent = 'Copied the text of "' + (p.title || 'Untitled') + '". Later changes to that prompt will not change this recipe.';
                    if (ta) ta.focus();
                }
                break;
            }
            case 'del-recipe': {
                if (!S.delArm) {
                    S.delArm = Date.now();
                    const sp = b.querySelector('span:not(.material-symbols-outlined)'); if (sp) { sp.classList.remove('rp-wide'); sp.textContent = 'Tap again to delete'; }
                    setTimeout(() => { if (S.delArm) { S.delArm = 0; const s2 = b.querySelector('span:not(.material-symbols-outlined)'); if (s2) { s2.className = 'rp-wide'; s2.textContent = 'Delete recipe'; } } }, 4000);
                } else {
                    try { await api('DELETE', '/api/recipes/' + encodeURIComponent(S.rec.id)); recipesCache = null; closeRecipe(true); toast('Recipe deleted. The prompt is untouched.', 'success'); }
                    catch (err) { toast('Could not delete the recipe: ' + err.message, 'error'); }
                    S.delArm = 0;
                }
                break;
            }
        }
    }

    function onKey(e) {
        if (!root || !root.classList.contains('rp-open')) return;
        if (e.key === 'Escape') {
            e.stopPropagation(); e.preventDefault();
            if (S.sheet) closeSheet(true); else closeRecipe(true);
        } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && S.sheet) {
            e.preventDefault(); S.sheet.kbd = true; saveSheet();
        }
    }

    function start() {
        if (!watchPanel()) { setTimeout(start, 400); return; }
        window.PL_recipes = { text: recipeText, fence: fenceFor, open: openRecipe, close: closeRecipe, refresh: refreshEntry, state: S };
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
