/* ============================================================================
   LIBRARY CLEAN-UP
   Overview first: "N of your 400 look safe to remove" with one review and one
   confirm (extra copies keep the best copy, empty and unfinished prompts). Then
   "worth a look" prompts one at a time with keys (K keep, D delete, Z back),
   plus category suggestions for uncategorised prompts (no AI key). Lists for
   copies, never used, not used for 6 months and unfinished stay for browsing.
   Safety: you see what will go before it goes, favourites and locked prompts are
   never offered, Undo for 15 seconds, Recently deleted keeps prompts 30 days.
   Server side: /api/cleanup/* in app.py. Entry point: window.PL_openCleanup().
   ============================================================================ */
(function () {
    'use strict';

    const bridge = () => window.PL_libraryBridge || null;
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const PAGE = 100;
    const KEPT_KEY = 'pl.cleanupKept';
    const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));

    async function call(path, opts) {
        const init = Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts || {});
        if (init.body && typeof init.body !== 'string') init.body = JSON.stringify(init.body);
        const res = await fetch('/api' + path, init);
        let data = null;
        try { data = await res.json(); } catch (e) { data = null; }
        if (!res.ok) throw new Error((data && data.error) || ('Request failed (' + res.status + ')'));
        return data;
    }

    function toast(msg, kind) { const b = bridge(); if (b && b.toast) b.toast(msg, kind || 'success'); }

    function ago(value) {
        if (!value) return '';
        const t = Date.parse(String(value).replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(value)) ? '' : 'Z'));
        if (isNaN(t)) return '';
        const d = Math.max(0, Math.floor((Date.now() - t) / 86400000));
        if (d < 1) return 'today';
        if (d < 31) return d + ' day' + (d === 1 ? '' : 's') + ' ago';
        if (d < 365) { const m = Math.floor(d / 30); return m + ' month' + (m === 1 ? '' : 's') + ' ago'; }
        const y = Math.floor(d / 365); return y + ' year' + (y === 1 ? '' : 's') + ' ago';
    }

    function keptGet() { try { return new Set(JSON.parse(localStorage.getItem(KEPT_KEY) || '[]')); } catch (e) { return new Set(); } }
    function keptSet(set) { try { localStorage.setItem(KEPT_KEY, JSON.stringify(Array.from(set))); } catch (e) { /* storage can be off */ } }

    const S = { open: false, scan: null, bin: null, view: 'overview', picked: new Set(), shown: PAGE, last: null, shift: false, undo: null, undoSort: null,
        confirm: false, busy: false, expanded: new Set(), full: {}, q: null, edit: {}, rv: 'safe', kept: keptGet() };
    let root = null;          // the root being shown: the overlay or the one mounted inside the Library Organizer
    let ovRoot = null, emRoot = null;
    let undoTimer = null;

    // Views that fix many prompts at once: same Library Organizer rules, applied to a whole group after a preview
    const META = {
        sort: { field: 'categories', title: 'Suggested categories', kind: 'select', rail: 'Categories', miss: 'categories',
            hint: 'Worked out from your other prompts and plain keywords, no AI key needed. Change any category, untick any you do not want.' },
        tags: { field: 'tags', title: 'Suggested tags', kind: 'text', rail: 'Tags', miss: 'tags',
            hint: 'Copied from the most similar tagged prompt, or taken from the category. Edit any tag, untick any you do not want.' },
        desc: { field: 'description', title: 'Suggested descriptions', kind: 'text', rail: 'Descriptions', miss: 'desc',
            hint: 'The first sentence of each prompt, ready to edit. Plain text, no AI.' },
        stale: { field: 'updated_at', title: 'Not changed for 90 days', kind: 'none', rail: 'Not changed for 90 days', miss: null,
            hint: 'Mark them reviewed to clear them from the Library Organizer (their last changed date becomes today), or archive them. Both can be undone.' },
    };
    const META_KEYS = Object.keys(META);
    const metaList = v => (S.scan ? (v === 'sort' ? S.scan.sort : S.scan[v]) : []) || [];
    const metaValue = (v, x) => (S.edit[v] && S.edit[v][x.id] != null) ? S.edit[v][x.id] : (x.value != null ? x.value : x.category);
    const LISTS = ['exact', 'near', 'unused', 'dormant', 'unfinished'];

    /* ---------- build, open, close ---------- */
    function build(host) {
        const r = document.createElement('div');
        if (host) {
            r.className = 'clp-overlay clp-embedded open';
            r.setAttribute('role', 'region');
        } else {
            r.id = 'cleanupWorkspace';
            r.className = 'clp-overlay';
            r.setAttribute('role', 'dialog');
            r.setAttribute('aria-modal', 'true');
        }
        r.setAttribute('aria-label', 'Clean up library');
        root = r;
        root.innerHTML =
            '<div class="clp-box" tabindex="-1">' +
            '<header class="clp-head"><div><div class="clp-eyebrow">Library</div><h2 class="clp-title">Clean up</h2>' +
            '<p class="clp-sub" id="clpSub"></p></div>' +
            '<button type="button" class="icon-btn" id="clpClose" aria-label="Close clean up"><span class="material-symbols-outlined">close</span></button></header>' +
            '<div class="clp-main"><nav class="clp-rail" id="clpRail" aria-label="Clean-up sections"></nav>' +
            '<section class="clp-pane"><div class="clp-pane-head" id="clpPaneHead"></div><div class="clp-list" id="clpList"></div></section></div>' +
            '<footer class="clp-foot" id="clpFoot"></footer></div>';
        (host || document.body).appendChild(r);
        r.addEventListener('click', onClick);
        r.addEventListener('change', onChange);
        r.addEventListener('input', e => { const t = e.target.closest('input[data-edit]'); if (t) (S.edit[S.view] = S.edit[S.view] || {})[Number(t.dataset.edit)] = t.value; });
        if (host) emRoot = r; else ovRoot = r;
        return r;
    }

    // Same screen, living inside the Library Organizer instead of on top of it
    async function mount(host, startView) {
        if (!host) return;
        if (!emRoot || emRoot.parentNode !== host) { if (emRoot) emRoot.remove(); build(host); }
        root = emRoot;
        S.open = true; S.embedded = true; S.view = 'overview'; S.q = null; S.picked.clear(); S.confirm = false; S.expanded.clear(); S.shown = PAGE; S.last = null;
        S.kept = keptGet(); S.edit = {};
        await refresh();
        if (typeof startView === 'string' && (META[startView] || startView === 'overview' || group(startView))) goView(startView);
    }

    function unmount() {
        if (!S.embedded) return;
        S.open = false; S.embedded = false;
        if (ovRoot) root = ovRoot;
    }

    async function open(startView) {
        if (!ovRoot) build();
        root = ovRoot; S.embedded = false;
        S.open = true; S.view = 'overview'; S.q = null; S.picked.clear(); S.confirm = false; S.expanded.clear(); S.shown = PAGE; S.last = null;
        S.kept = keptGet(); S.edit = {};
        document.body.classList.add('clp-lock');
        root.classList.add('open');
        root.querySelector('.clp-box').focus({ preventScroll: true });
        await refresh();
        if (typeof startView === 'string' && (META[startView] || startView === 'overview' || group(startView))) goView(startView);
    }

    function close() {
        if (!root || S.embedded) return;
        S.open = false;
        root.classList.remove('open');
        document.body.classList.remove('clp-lock');
    }

    async function refresh() {
        S.busy = true;
        render();
        try {
            const [scan, bin] = await Promise.all([call('/cleanup/scan'), call('/cleanup/trash')]);
            S.scan = scan; S.bin = bin;
        } catch (e) {
            S.scan = null;
            toast(e.message || 'Could not scan the library', 'error');
        }
        S.busy = false;
        render();
    }

    /* ---------- data helpers ---------- */
    function group(key) { return S.scan && S.scan.groups.find(g => g.key === key); }
    function item(id) { return S.scan && S.scan.prompts[String(id)]; }
    function tickable(id) { const p = item(id); return !!p && !p.favourite && !p.locked; }
    const notKept = x => !S.kept.has(x.id);
    const safeList = () => (S.scan ? S.scan.safe : []).filter(notKept);
    const reviewList = () => (S.scan ? S.scan.review : []).filter(notKept);
        const reviewSet = () => (S.rv === 'safe' ? safeList() : reviewList().filter(x => x.kind === S.rv));
    const REVIEW_KINDS = { near: 'Near copies', dormant: 'Not used for 6 months', unused: 'Never used' };

    function whyText(x) {
        const ref = x.ref && item(x.ref);
        if (x.kind === 'copy') return 'Same text as \u201c' + (ref ? ref.title : 'another prompt') + '\u201d. That one stays.';
        if (x.kind === 'unfinished') return 'Empty or unfinished';
        if (x.kind === 'near') return 'Almost the same as \u201c' + (ref ? ref.title : 'another prompt') + '\u201d';
        const p = item(x.id) || {};
        if (x.kind === 'dormant') return 'Last used ' + ago(p.last_used);
        return 'Never used, saved ' + ago(p.created_at);
    }

    function rowsFor() {
        if (S.view === 'bin') return (S.bin ? S.bin.items : []).map(i => ({ kind: 'bin', e: i }));
        if (S.view === 'review') return reviewSet().map(x => ({ kind: 'row', id: x.id, why: whyText(x) }));
        if (META[S.view]) {
            const list = metaList(S.view).slice();
            if (S.view === 'sort') list.sort((a, b) => String(metaValue('sort', a)).localeCompare(String(metaValue('sort', b))) || a.id - b.id);
            return list.map(x => ({ kind: 'meta', x }));
        }
        const g = group(S.view);
        if (!g) return [];
        if (g.clusters) {
            const out = [];
            g.clusters.forEach((c, n) => { out.push({ kind: 'set', n: n + 1, size: c.length }); c.forEach(id => out.push({ kind: 'row', id, set: n })); });
            return out;
        }
        return (g.ids || []).map(id => ({ kind: 'row', id }));
    }

    function rowId(r) { return r.kind === 'row' ? r.id : r.kind === 'bin' ? r.e.id : r.kind === 'meta' ? r.x.id : null; }
    function canTick(id) { return S.view === 'bin' || !!META[S.view] || tickable(id); }

    /* ---------- render ---------- */
    function render() {
        if (!root) return;
        const total = S.scan ? S.scan.total : 0;
        root.querySelector('#clpSub').textContent = S.scan
            ? total.toLocaleString() + ' prompts checked. Deleted prompts stay in Recently deleted for ' + ((S.bin && S.bin.days) || 30) + ' days.'
            : (S.busy ? 'Checking your library\u2026' : 'Could not check the library.');
        let rail = '';
        if (S.scan) {
            const nav = (key, label, count, icon) => '<button type="button" class="clp-rail-item' + (S.view === key ? ' is-active' : '') + (count === 0 ? ' is-empty' : '') + '" data-view="' + key + '">' +
                '<span class="clp-rail-label">' + (icon ? '<span class="material-symbols-outlined" aria-hidden="true">' + icon + '</span>' : '') + esc(label) + '</span>' +
                (count == null ? '' : '<span class="clp-count">' + count + '</span>') + '</button>';
            rail += nav('overview', 'Overview', null, 'dashboard');
            rail += '<span class="clp-rail-sec">Browse</span>';
            S.scan.groups.forEach(g => { rail += nav(g.key, g.label, g.count); });
            rail += '<span class="clp-rail-sec">Tidy what stays</span>';
            META_KEYS.forEach(k => { rail += nav(k, META[k].rail, metaList(k).length); });
            rail += '<span class="clp-rail-gap"></span>' + nav('bin', 'Recently deleted', S.bin ? S.bin.items.length : 0, 'history');
        }
        root.querySelector('#clpRail').innerHTML = rail;
        renderPane();
        renderFoot();
    }

    function renderPane() {
        const head = root.querySelector('#clpPaneHead');
        const list = root.querySelector('#clpList');
        root.classList.toggle('is-quick', S.view === 'quick');
        if (!S.scan) { head.innerHTML = ''; list.innerHTML = '<div class="clp-empty">' + (S.busy ? 'Checking\u2026' : 'Nothing to show.') + '</div>'; return; }
        if (S.view === 'overview') { head.innerHTML = ''; list.innerHTML = overviewHtml(); return; }
        if (S.view === 'quick') { head.innerHTML = ''; list.innerHTML = quickHtml(); return; }
        const tools = (extra) => '<div class="clp-tools">' + extra + '<button type="button" class="btn btn-ghost btn-sm" data-act="pick-none">Untick all</button></div>';
        if (S.view === 'review') {
            const n = reviewSet().length;
            head.innerHTML = '<div><h3 class="clp-pane-title">' + (S.rv === 'safe' ? 'Review before deleting' : esc(REVIEW_KINDS[S.rv])) + '</h3><p class="clp-hint">All ' + plural(n, 'prompt') + ' start ticked so you can decide on the whole group. Untick any you want to keep, then delete. Favourites and locked prompts are never here.</p></div>' +
                tools('<button type="button" class="btn btn-ghost btn-sm" data-act="pick-all">Tick all</button>');
        } else if (META[S.view]) {
            const m = META[S.view];
            const have = metaList(S.view).length;
            const miss = m.miss && S.scan.missing ? S.scan.missing[m.miss] : null;
            head.innerHTML = '<div><h3 class="clp-pane-title">' + esc(m.title) + '</h3><p class="clp-hint">' + esc(m.hint) +
                (miss != null && miss > have ? ' ' + have + ' of the ' + miss + ' that are missing one have a suggestion. The rest need you.' : '') + '</p></div>' +
                tools('<button type="button" class="btn btn-ghost btn-sm" data-act="pick-all">Tick all</button>');
        } else if (S.view === 'bin') {
            head.innerHTML = '<div><h3 class="clp-pane-title">Recently deleted</h3><p class="clp-hint">Tick prompts to put them back. They are removed for good after ' + S.bin.days + ' days.</p></div>' +
                tools('<button type="button" class="btn btn-ghost btn-sm" data-act="pick-all">Tick all</button>');
        } else {
            const g = group(S.view);
            const dup = !!(g && g.clusters);
            head.innerHTML = '<div><h3 class="clp-pane-title">' + esc(g.label) + '</h3><p class="clp-hint">' + esc(g.hint) + (g.partial ? ' Large library: only the first part was compared.' : '') + '</p></div>' +
                tools(dup ? '<button type="button" class="btn btn-ghost btn-sm" data-act="pick-extras" title="In every set, tick all but the one worth keeping">Tick extra copies</button>' : '<button type="button" class="btn btn-ghost btn-sm" data-act="pick-all">Tick all ' + g.count + '</button>');
        }
        const rows = rowsFor();
        if (!rows.length) {
            list.innerHTML = '<div class="clp-empty"><span class="material-symbols-outlined" aria-hidden="true">' + (S.view === 'bin' ? 'inventory_2' : 'check_circle') + '</span>' +
                '<p>' + (S.view === 'bin' ? 'Nothing deleted recently.' : META[S.view] ? 'Nothing to suggest here.' : 'Nothing here. This list is clean.') + '</p></div>';
            return;
        }
        const slice = rows.slice(0, S.shown);
        let html = '', lastCat = null;
        slice.forEach(r => {
            if (r.kind === 'set') { html += '<div class="clp-set">Set ' + r.n + ' <span>' + plural(r.size, 'prompt') + '</span></div>'; return; }
            if (r.kind === 'bin') { html += binRow(r.e); return; }
            if (r.kind === 'meta') {
                if (S.view === 'sort') {
                    const cat = metaValue('sort', r.x);
                    if (cat !== lastCat) { lastCat = cat; html += '<div class="clp-set">' + esc(cat) + ' <span>' + metaList('sort').filter(y => metaValue('sort', y) === cat).length + '</span></div>'; }
                }
                html += metaRow(S.view, r.x); return;
            }
            html += promptRow(r.id, r.why);
        });
        if (rows.length > slice.length) html += '<button type="button" class="btn btn-ghost clp-more" data-act="more">Show ' + Math.min(PAGE, rows.length - slice.length) + ' more (' + (rows.length - slice.length) + ' left)</button>';
        list.innerHTML = html;
    }

    function overviewHtml() {
        const total = S.scan.total;
        const safe = safeList();
        const review = reviewList();
        const copies = safe.filter(x => x.kind === 'copy').length;
        const unfinished = safe.filter(x => x.kind === 'unfinished').length;
        let h = '<div class="clp-ov">';
        // step 1: the safe set
        h += '<section class="clp-ov-block"><div class="clp-bigline">' + (safe.length
            ? '<span class="clp-bignum">' + safe.length + '</span> of your ' + total.toLocaleString() + ' prompts look safe to remove'
            : 'Nothing looks obviously safe to remove') + '</div>';
        if (safe.length) {
            h += '<ul class="clp-reasons">' +
                (copies ? '<li><b>' + copies + '</b> extra ' + (copies === 1 ? 'copy' : 'copies') + '<span>Same text as another prompt. The best copy of each set stays.</span></li>' : '') +
                (unfinished ? '<li><b>' + unfinished + '</b> empty or unfinished<span>No real text yet, or still called Untitled.</span></li>' : '') + '</ul>' +
                '<div class="clp-ov-actions"><button type="button" class="btn btn-accent" data-act="start-review">Review ' + safe.length + ' and delete</button></div>' +
                '<p class="clp-fine">You see every prompt before anything goes. Favourites and locked prompts are never included. Undo works for 15 seconds, then Recently deleted keeps them for ' + ((S.bin && S.bin.days) || 30) + ' days.</p>';
        } else h += '<p class="clp-fine">Your copies and unfinished prompts are already tidy.</p>';
        h += '</section>';
        // step 2: worth a look
        h += '<section class="clp-ov-block"><h3 class="clp-ov-h">Worth a look' + (review.length ? ' <span>' + review.length + '</span>' : '') + '</h3>';
        if (review.length) {
            h += '<ul class="clp-reasons">';
            Object.keys(REVIEW_KINDS).forEach(k => {
                const n = review.filter(x => x.kind === k).length;
                if (n) h += '<li><b>' + n + '</b> ' + esc(REVIEW_KINDS[k].toLowerCase()) + '<button type="button" class="clp-link" data-rv="' + k + '">Review all ' + n + '</button><button type="button" class="clp-link" data-view="' + k + '">See list</button></li>';
            });
            h += '</ul><div class="clp-ov-actions"><button type="button" class="btn" data-act="start-quick">Go through ' + review.length + ' one at a time</button>' +
                '<span class="clp-keys"><kbd>K</kbd> keep <kbd>D</kbd> delete <kbd>Z</kbd> back</span></div>' +
                '<p class="clp-fine">Nothing is deleted while you decide. At the end you confirm once. Prompts you keep are not suggested again.</p>';
        } else h += '<p class="clp-fine">Nothing else needs a decision.</p>';
        h += '</section>';
        // step 3: tidy what stays
        const rows3 = META_KEYS.filter(k => metaList(k).length);
        h += '<section class="clp-ov-block"><h3 class="clp-ov-h">Tidy what stays</h3>';
        if (rows3.length) {
            h += '<ul class="clp-reasons">' + rows3.map(k => '<li><b>' + metaList(k).length + '</b> ' + esc({ sort: 'have no category', tags: 'have no tags', desc: 'have no description', stale: 'not changed for 90 days' }[k]) +
                '<button type="button" class="clp-link" data-view="' + k + '">' + (k === 'stale' ? 'Review together' : 'See suggestions') + '</button></li>').join('') + '</ul>' +
                '<p class="clp-fine">Suggestions are worked out on this computer. You preview them, apply the lot in one go, and can undo.</p>';
        } else h += '<p class="clp-fine">Every prompt has a category, tags and a description, or nothing matched well enough to suggest one.</p>';
        h += '</section></div>';
        return h;
    }

    function quickHtml() {
        const q = S.q;
        if (!q || !q.queue.length) return '<div class="clp-empty"><span class="material-symbols-outlined" aria-hidden="true">check_circle</span><p>Nothing to go through.</p></div>';
        if (q.i >= q.queue.length) {
            const n = S.picked.size;
            return '<div class="clp-empty clp-done"><span class="material-symbols-outlined" aria-hidden="true">task_alt</span><h3>All ' + q.queue.length + ' checked</h3>' +
                '<p>' + (n ? n + ' marked to delete, ' + (q.queue.length - n) + ' kept.' : 'You kept all of them.') + '</p>' +
                '<div class="clp-ov-actions">' + (n ? '<button type="button" class="btn btn-danger" data-act="delete">Delete ' + n + '</button>' : '') + '<button type="button" class="btn btn-ghost" data-act="q-back">Go back one</button></div></div>';
        }
        const x = q.queue[q.i];
        const p = item(x.id) || {};
        const ref = x.ref && item(x.ref);
        const body = S.full[x.id] != null ? S.full[x.id] : p.snippet;
        const marked = S.picked.has(x.id);
        return '<div class="clp-q">' +
            '<div class="clp-q-top"><span class="clp-q-count">' + (q.i + 1) + ' of ' + q.queue.length + '</span><span class="clp-q-bar"><i style="width:' + Math.round(q.i / q.queue.length * 100) + '%"></i></span></div>' +
            '<div class="clp-q-why"><span class="material-symbols-outlined" aria-hidden="true">info</span>' + esc(whyText(x)) + '</div>' +
            '<h3 class="clp-q-title">' + esc(p.title || 'Untitled') + '</h3>' +
            '<div class="clp-q-text">' + esc(body) + '</div>' +
            '<div class="clp-meta">' + esc((p.use_count ? 'Used ' + plural(p.use_count, 'time') + (p.last_used ? ', last ' + ago(p.last_used) : '') : 'Never used') + '  \u00b7  Saved ' + ago(p.created_at)) + '</div>' +
            (ref ? '<div class="clp-q-ref"><b>Kept instead:</b> ' + esc(ref.title) + '<span>' + esc(ref.snippet) + '</span></div>' : '') +
            '<div class="clp-q-actions"><button type="button" class="btn btn-ghost" data-act="q-keep"><kbd>K</kbd> Keep</button>' +
            '<button type="button" class="btn btn-danger-soft" data-act="q-del"><kbd>D</kbd> Delete</button>' +
            '<button type="button" class="btn btn-ghost" data-act="q-back"' + (q.i ? '' : ' disabled') + '><kbd>Z</kbd> Back</button></div>' +
            (marked ? '<div class="clp-fine">Marked to delete. You confirm at the end.</div>' : '') + '</div>';
    }

    function promptRow(id, why) {
        const p = item(id);
        if (!p) return '';
        const ok = tickable(id);
        const open = S.expanded.has(id);
        const meta = [];
        meta.push(p.use_count ? 'Used ' + plural(p.use_count, 'time') + (p.last_used ? ', last ' + ago(p.last_used) : '') : 'Never used');
        meta.push('Saved ' + ago(p.created_at));
        const full = open ? (S.full[id] != null ? S.full[id] : p.snippet) : p.snippet;
        return '<div class="clp-row' + (S.picked.has(id) ? ' is-picked' : '') + (ok ? '' : ' is-held') + '" data-id="' + id + '">' +
            '<label class="clp-check"><input type="checkbox" data-pick="' + id + '"' + (S.picked.has(id) ? ' checked' : '') + (ok ? '' : ' disabled') + ' aria-label="Select ' + esc(p.title) + '"></label>' +
            '<div class="clp-body"><div class="clp-line"><span class="clp-name">' + esc(p.title) + '</span>' +
            (p.favourite ? '<span class="clp-badge clp-badge-fav"><span class="material-symbols-outlined" aria-hidden="true">favorite</span>Favourite</span>' : '') +
            (p.locked ? '<span class="clp-badge"><span class="material-symbols-outlined" aria-hidden="true">lock</span>Locked</span>' : '') + '</div>' +
            (why ? '<div class="clp-why">' + esc(why) + '</div>' : '') +
            '<div class="clp-snip' + (open ? ' is-open' : '') + '">' + esc(full) + '</div>' +
            '<div class="clp-meta">' + esc(meta.join('  \u00b7  ')) + '</div></div>' +
            '<button type="button" class="icon-btn clp-peek" data-peek="' + id + '" aria-expanded="' + open + '" aria-label="' + (open ? 'Hide' : 'Show') + ' full text"><span class="material-symbols-outlined" aria-hidden="true">' + (open ? 'unfold_less' : 'unfold_more') + '</span></button></div>';
    }

    function metaRow(view, x) {
        const m = META[view];
        const v = metaValue(view, x);
        let editor = '';
        if (m.kind === 'select') {
            const cats = Array.from(new Set(metaList('sort').map(y => y.category).concat(Object.values(S.edit.sort || {})))).sort();
            editor = '<select class="clp-cat" data-edit="' + x.id + '" aria-label="Category for ' + esc(x.title) + '">' + cats.map(c => '<option' + (c === v ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>';
        } else if (m.kind === 'text') {
            editor = '<input type="text" class="clp-cat clp-edit" data-edit="' + x.id + '" value="' + esc(v) + '" aria-label="' + esc(m.title) + ' for ' + esc(x.title) + '">';
        }
        return '<div class="clp-row' + (S.picked.has(x.id) ? ' is-picked is-good' : '') + '" data-id="' + x.id + '">' +
            '<label class="clp-check"><input type="checkbox" data-pick="' + x.id + '"' + (S.picked.has(x.id) ? ' checked' : '') + ' aria-label="Apply to ' + esc(x.title) + '"></label>' +
            '<div class="clp-body"><div class="clp-line"><span class="clp-name">' + esc(x.title) + '</span></div>' +
            '<div class="clp-why">' + esc(x.why) + '</div>' + (view === 'desc' ? '' : '<div class="clp-snip">' + esc(x.snippet) + '</div>') + editor + '</div></div>';
    }

    function binRow(e) {
        const id = e.id;
        return '<div class="clp-row' + (S.picked.has(id) ? ' is-picked' : '') + '" data-id="' + id + '">' +
            '<label class="clp-check"><input type="checkbox" data-pick="' + id + '"' + (S.picked.has(id) ? ' checked' : '') + ' aria-label="Select ' + esc(e.title) + '"></label>' +
            '<div class="clp-body"><div class="clp-line"><span class="clp-name">' + esc(e.title) + '</span></div>' +
            '<div class="clp-snip">' + esc(e.snippet) + '</div><div class="clp-meta">Deleted ' + esc(ago(e.at)) + '</div></div></div>';
    }

    function renderFoot() {
        const foot = root.querySelector('#clpFoot');
        const n = S.picked.size;
        const note = t => '<span class="clp-note">' + t + '</span><span class="clp-spacer"></span>';
        const bar = S.undo
            ? '<div class="clp-undobar"><span class="clp-note"><span class="material-symbols-outlined" aria-hidden="true">check_circle</span>' + plural(S.undo.count, 'prompt') + ' deleted.</span><span class="clp-spacer"></span><button type="button" class="btn btn-ghost btn-sm" data-act="undo">Undo</button></div>'
            : S.undoSort
                ? '<div class="clp-undobar"><span class="clp-note"><span class="material-symbols-outlined" aria-hidden="true">check_circle</span>' + plural(S.undoSort.applied.length, 'prompt') + ' updated.</span><span class="clp-spacer"></span><button type="button" class="btn btn-ghost btn-sm" data-act="undo-sort">Undo</button></div>'
                : '';
        if (S.view === 'overview') { foot.innerHTML = bar + note('Nothing is deleted until you confirm it.'); return; }
        if (META[S.view]) {
            if (S.view === 'stale') {
                foot.innerHTML = bar + note(n ? plural(n, 'prompt') + ' ticked. Both actions can be undone.' : 'Tick prompts to review them') +
                    '<button type="button" class="btn btn-ghost" data-act="apply-archive"' + (n && !S.busy ? '' : ' disabled') + '>Archive' + (n ? ' ' + n : '') + '</button>' +
                    '<button type="button" class="btn btn-accent" data-act="apply-meta"' + (n && !S.busy ? '' : ' disabled') + '>Mark' + (n ? ' ' + n : '') + ' reviewed</button>';
                return;
            }
            foot.innerHTML = bar + note(n ? plural(n, 'prompt') + ' will be updated as shown. You can undo.' : 'Tick prompts to update them') +
                '<button type="button" class="btn btn-accent" data-act="apply-meta"' + (n && !S.busy ? '' : ' disabled') + '>Apply' + (n ? ' ' + n : '') + '</button>';
            return;
        }
        if (S.view === 'bin') {
            if (S.confirm) {
                foot.innerHTML = bar + note('Remove ' + (n || 'all') + ' for good? This cannot be undone.') +
                    '<button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button><button type="button" class="btn btn-danger" data-act="purge-yes">Remove for good</button>';
                return;
            }
            foot.innerHTML = bar + note(n ? n + ' ticked' : 'Tick prompts to restore them') +
                (S.bin && S.bin.items.length ? '<button type="button" class="btn btn-ghost" data-act="purge">' + (n ? 'Remove ticked for good' : 'Empty bin') + '</button>' : '') +
                '<button type="button" class="btn btn-accent" data-act="restore"' + (n && !S.busy ? '' : ' disabled') + '>Restore' + (n ? ' ' + n : '') + '</button>';
            return;
        }
        if (S.confirm) {
            foot.innerHTML = bar + note('Delete ' + plural(n, 'prompt') + '? You can restore them for ' + ((S.bin && S.bin.days) || 30) + ' days.') +
                '<button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button><button type="button" class="btn btn-danger" data-act="delete-yes"' + (S.busy ? ' disabled' : '') + '>Delete ' + n + '</button>';
            return;
        }
        if (S.view === 'quick') {
            foot.innerHTML = bar + note(n ? n + ' marked to delete' : 'Nothing marked yet') + '<button type="button" class="btn btn-danger" data-act="delete"' + (n ? '' : ' disabled') + '>Delete' + (n ? ' ' + n : '') + '</button>';
            return;
        }
        foot.innerHTML = bar + note(n ? n + ' ticked' : (S.view === 'review' ? 'Everything is unticked' : 'Tick prompts to delete them')) +
            '<button type="button" class="btn btn-danger" data-act="delete"' + (n ? '' : ' disabled') + '>Delete' + (n ? ' ' + n : '') + '</button>';
    }

    /* ---------- ticking ---------- */
    function orderedIds() { return rowsFor().slice(0, S.shown).map(rowId).filter(id => id != null); }

    function paintPicks() {
        root.querySelectorAll('.clp-row').forEach(row => {
            const id = Number(row.dataset.id);
            const on = S.picked.has(id);
            row.classList.toggle('is-picked', on);
            const cb = row.querySelector('input[data-pick]');
            if (cb) cb.checked = on;
        });
        renderFoot();
    }

    function onChange(e) {
        const sel = e.target.closest('select[data-edit]');
        if (sel) { (S.edit[S.view] = S.edit[S.view] || {})[Number(sel.dataset.edit)] = sel.value; renderPane(); return; }
        const cb = e.target.closest('input[data-pick]');
        if (!cb) return;
        const id = Number(cb.dataset.pick);
        const ids = orderedIds();
        if (S.shift && S.last != null && ids.includes(S.last)) {
            const a = ids.indexOf(S.last), b = ids.indexOf(id);
            ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(i => { if (canTick(i)) (cb.checked ? S.picked.add(i) : S.picked.delete(i)); });
        } else (cb.checked ? S.picked.add(id) : S.picked.delete(id));
        S.last = id; S.confirm = false;
        paintPicks();
    }

    function goView(v) {
        S.view = v; if (META[v]) S.edit[v] = S.edit[v] || {}; S.picked.clear(); S.confirm = false; S.shown = PAGE; S.last = null; S.expanded.clear();
        if (v === 'review') reviewSet().forEach(x => { if (tickable(x.id)) S.picked.add(x.id); });
        if (META[v]) { metaList(v).forEach(x => S.picked.add(x.id)); }
        render();
    }

    function startQuick() {
        const queue = reviewList();
        S.q = { queue, i: 0, trail: [] };
        S.view = 'quick'; S.picked.clear(); S.confirm = false;
        render();
        loadFull(queue[0]);
    }

    function loadFull(x) {
        if (!x || S.full[x.id] != null) return;
        call('/prompts/' + x.id).then(p => { S.full[x.id] = (p.content || '').slice(0, 4000); if (S.open && S.view === 'quick' && S.q && S.q.queue[S.q.i] === x) renderPane(); }).catch(() => { /* keep the snippet */ });
    }

    function qStep(action) {
        const q = S.q;
        if (!q || q.i >= q.queue.length) return;
        const x = q.queue[q.i];
        if (action === 'keep') { S.kept.add(x.id); keptSet(S.kept); S.picked.delete(x.id); }
        else S.picked.add(x.id);
        q.trail.push({ id: x.id, action });
        q.i += 1;
        S.confirm = false;
        renderPane(); renderFoot();
        loadFull(q.queue[q.i]);
    }

    function qBack() {
        const q = S.q;
        if (!q || !q.trail.length) return;
        const last = q.trail.pop();
        if (last.action === 'keep') { S.kept.delete(last.id); keptSet(S.kept); } else S.picked.delete(last.id);
        q.i = Math.max(0, q.i - 1);
        S.confirm = false;
        renderPane(); renderFoot();
    }

    function onKey(e) {
        if (!S.open) return;
        if (e.key === 'Escape') { if (!S.embedded) { e.stopPropagation(); close(); } return; }
        if (S.view !== 'quick' || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target.closest && e.target.closest('input, select, textarea')) return;
        const k = e.key.toLowerCase();
        if (k === 'k' || k === 'arrowright') { e.preventDefault(); qStep('keep'); }
        else if (k === 'd' || k === 'arrowleft') { e.preventDefault(); qStep('delete'); }
        else if (k === 'z' || k === 'backspace') { e.preventDefault(); qBack(); }
    }

    async function onClick(e) {
        if (e.target === root) { close(); return; }
        const cb = e.target.closest('input[data-pick]');
        if (cb) { S.shift = e.shiftKey; return; }
        if (e.target.closest('#clpClose')) { close(); return; }
        const v = e.target.closest('[data-view]');
        if (v) { goView(v.dataset.view); return; }
        const rv = e.target.closest('[data-rv]');
        if (rv) { S.rv = rv.dataset.rv; goView('review'); return; }
        const peek = e.target.closest('[data-peek]');
        if (peek) { await togglePeek(Number(peek.dataset.peek)); return; }
        const a = e.target.closest('[data-act]');
        if (!a) return;
        const act = a.dataset.act;
        if (act === 'more') { S.shown += PAGE; renderPane(); return; }
        if (act === 'start-review') { S.rv = 'safe'; goView('review'); return; }
        if (act === 'start-quick') { startQuick(); return; }
        if (act === 'q-keep') { qStep('keep'); return; }
        if (act === 'q-del') { qStep('delete'); return; }
        if (act === 'q-back') { qBack(); return; }
        if (act === 'pick-none') { S.picked.clear(); S.confirm = false; paintPicks(); return; }
        if (act === 'pick-all') {
            rowsFor().forEach(r => { const id = rowId(r); if (id != null && canTick(id)) S.picked.add(id); });
            S.confirm = false; paintPicks(); return;
        }
        if (act === 'pick-extras') { pickExtras(); return; }
        if (act === 'delete' || act === 'purge') { S.confirm = true; renderFoot(); return; }
        if (act === 'cancel') { S.confirm = false; renderFoot(); return; }
        if (act === 'delete-yes') { await doDelete(); return; }
        if (act === 'undo') { await doUndo(); return; }
        if (act === 'restore') { await doRestore(); return; }
        if (act === 'purge-yes') { await doPurge(); return; }
        if (act === 'apply-meta') { await doMeta('review'); return; }
        if (act === 'apply-archive') { await doMeta('archive'); return; }
        if (act === 'undo-sort') { await doUndoSort(); return; }
    }

    async function togglePeek(id) {
        if (S.expanded.has(id)) { S.expanded.delete(id); renderPane(); return; }
        S.expanded.add(id);
        renderPane();
        if (S.full[id] == null) {
            try { const p = await call('/prompts/' + id); S.full[id] = (p.content || '').slice(0, 4000); renderPane(); } catch (e) { /* keep the snippet */ }
        }
    }

    // In each set keep the best one (favourite, then most used, then oldest) and tick the rest
    function pickExtras() {
        const g = group(S.view);
        if (!g || !g.clusters) return;
        S.picked.clear();
        g.clusters.forEach(c => {
            const best = c.slice().sort((x, y) => {
                const a = item(x), b = item(y);
                return (b.favourite - a.favourite) || (b.use_count - a.use_count) || String(a.created_at).localeCompare(String(b.created_at));
            })[0];
            c.forEach(id => { if (id !== best && tickable(id)) S.picked.add(id); });
        });
        S.confirm = false; paintPicks();
    }

    /* ---------- actions ---------- */
    async function reloadLibrary(deletedIds) {
        const b = bridge();
        if (!b) return;
        try {
            const st = b.getState && b.getState();
            if (st && deletedIds && deletedIds.includes(st.detailId) && b.closeDetailPanel) b.closeDetailPanel();
            if (b.loadPrompts) await b.loadPrompts();
            if (b.loadFilterOptions) await b.loadFilterOptions();
        } catch (e) { /* the library list refreshes on its next load */ }
    }

    function armUndo(kind, data) {
        S.undo = null; S.undoSort = null;
        S[kind] = data;
        clearTimeout(undoTimer);
        undoTimer = setTimeout(() => { S.undo = null; S.undoSort = null; if (S.open) renderFoot(); }, 15000);
    }

    async function doDelete() {
        if (S.busy || !S.picked.size) return;
        const ids = Array.from(S.picked);
        S.busy = true; renderFoot();
        try {
            const res = await call('/cleanup/delete', { method: 'POST', body: { ids } });
            S.picked.clear(); S.confirm = false;
            const skipped = (res.skipped_favourite || []).length + (res.skipped_locked || []).length;
            if (skipped) toast(plural(skipped, 'favourite or locked prompt') + (skipped === 1 ? ' was' : ' were') + ' kept', 'warning');
            if (res.deleted.length) armUndo('undo', { batch: res.batch, count: res.deleted.length });
            S.view = 'overview'; S.q = null;
            await Promise.all([reloadLibrary(res.deleted), refresh()]);
            changed();
        } catch (e) { toast(e.message || 'Could not delete', 'error'); }
        S.busy = false; render();
    }

    async function doUndo() {
        if (!S.undo) return;
        const batch = S.undo.batch;
        try {
            const res = await call('/cleanup/restore', { method: 'POST', body: { batch } });
            toast(plural(res.restored.length, 'prompt') + ' restored');
        } catch (e) { toast(e.message || 'Could not undo', 'error'); }
        clearTimeout(undoTimer); S.undo = null;
        await Promise.all([reloadLibrary(), refresh()]);
        changed();
    }

    async function doRestore() {
        if (S.busy || !S.picked.size) return;
        S.busy = true; renderFoot();
        try {
            const res = await call('/cleanup/restore', { method: 'POST', body: { ids: Array.from(S.picked) } });
            toast(plural(res.restored.length, 'prompt') + ' restored');
            S.picked.clear();
            await Promise.all([reloadLibrary(), refresh()]);
            changed();
        } catch (e) { toast(e.message || 'Could not restore', 'error'); }
        S.busy = false; render();
    }

    async function doPurge() {
        try {
            await call('/cleanup/trash', { method: 'DELETE', body: { ids: Array.from(S.picked) } });
            S.picked.clear(); S.confirm = false;
            await refresh();
        } catch (e) { toast(e.message || 'Could not empty the bin', 'error'); }
    }

    async function doMeta(how) {
        if (S.busy || !S.picked.size) return;
        const view = S.view, m = META[view];
        let field = m.field, only_empty = true;
        const assignments = metaList(view).filter(x => S.picked.has(x.id)).map(x => {
            if (view === 'sort') return { id: x.id, value: [metaValue('sort', x)] };
            if (view === 'tags') return { id: x.id, value: String(metaValue('tags', x)).split(',').map(t => t.trim()).filter(Boolean) };
            if (view === 'desc') return { id: x.id, value: String(metaValue('desc', x)).trim() };
            if (how === 'archive') return { id: x.id, value: (x.categories || []).concat(['Archive']) };
            return { id: x.id, value: 'now' };
        });
        if (view === 'stale') { only_empty = false; if (how === 'archive') field = 'categories'; }
        S.busy = true; renderFoot();
        try {
            const res = await call('/cleanup/apply', { method: 'POST', body: { field, assignments, only_empty } });
            S.picked.clear(); S.edit[view] = {};
            if (res.applied.length) armUndo('undoSort', { field, applied: res.applied });
            else toast('Nothing changed. Those prompts already have a value.', 'info');
            S.view = 'overview';
            await Promise.all([reloadLibrary(), refresh()]);
            changed();
        } catch (e) { toast(e.message || 'Could not apply', 'error'); }
        S.busy = false; render();
    }

    async function doUndoSort() {
        if (!S.undoSort) return;
        const u = S.undoSort;
        try {
            await call('/cleanup/apply', { method: 'POST', body: { field: u.field, only_empty: false, assignments: u.applied.filter(a => a.before != null).map(a => ({ id: a.id, value: a.before })) } });
            toast('Put back');
        } catch (e) { toast(e.message || 'Could not undo', 'error'); }
        clearTimeout(undoTimer); S.undoSort = null;
        await Promise.all([reloadLibrary(), refresh()]);
        changed();
    }

    // Tells other screens (the Library Organizer) that prompts changed
    function changed() { try { window.dispatchEvent(new CustomEvent('pl:library-changed')); } catch (e) { /* older WebView */ } }

    document.addEventListener('keydown', onKey, true);
    window.PL_mountCleanup = mount;
    window.PL_unmountCleanup = unmount;
    window.PL_openCleanup = open;
    window.PL_closeCleanup = close;
    window.__clp = S;

    document.addEventListener('click', e => { if (e.target.closest('#cleanupBtn')) open(); });
})();
