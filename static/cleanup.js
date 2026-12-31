/* ============================================================================
   LIBRARY CLEAN-UP
   One screen to find clutter (copies, never used, not used for 6 months,
   unfinished), tick what to remove, delete in one go, and get anything back
   from Recently deleted for 30 days. Nothing is ticked for you. Favourites and
   locked prompts cannot be ticked. Server side: /api/cleanup/* in app.py.
   Entry point: window.PL_openCleanup() (library header button).
   ============================================================================ */
(function () {
    'use strict';

    const bridge = () => window.PL_libraryBridge || null;
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const PAGE = 100;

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

    const S = { open: false, scan: null, bin: null, view: 'exact', picked: new Set(), shown: PAGE, last: null, undo: null, confirm: false, busy: false, expanded: new Set(), full: {} };
    let root = null;
    let undoTimer = null;

    function build() {
        root = document.createElement('div');
        root.id = 'cleanupWorkspace';
        root.className = 'clp-overlay';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', 'Clean up library');
        root.innerHTML =
            '<div class="clp-box" tabindex="-1">' +
            '<header class="clp-head"><div><div class="clp-eyebrow">Library</div><h2 class="clp-title">Clean up</h2>' +
            '<p class="clp-sub" id="clpSub"></p></div>' +
            '<button type="button" class="icon-btn" id="clpClose" aria-label="Close clean up"><span class="material-symbols-outlined">close</span></button></header>' +
            '<div class="clp-main"><nav class="clp-rail" id="clpRail" aria-label="Clean-up lists"></nav>' +
            '<section class="clp-pane"><div class="clp-pane-head" id="clpPaneHead"></div><div class="clp-list" id="clpList"></div></section></div>' +
            '<footer class="clp-foot" id="clpFoot"></footer></div>';
        document.body.appendChild(root);
        root.addEventListener('click', onClick);
        root.addEventListener('change', onChange);
        document.addEventListener('keydown', e => { if (S.open && e.key === 'Escape') { e.stopPropagation(); close(); } }, true);
    }

    async function open() {
        if (!root) build();
        S.open = true; S.view = 'exact'; S.picked.clear(); S.confirm = false; S.expanded.clear(); S.shown = PAGE; S.last = null;
        document.body.classList.add('clp-lock');
        root.classList.add('open');
        root.querySelector('.clp-box').focus({ preventScroll: true });
        await refresh();
    }

    function close() {
        if (!root) return;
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
            // land on the first list that has something in it
            const first = scan.groups.find(g => g.count > 0);
            if (first && !(S.scan.groups.find(g => g.key === S.view) || {}).count && S.view !== 'bin') S.view = first.key;
        } catch (e) {
            S.scan = null;
            toast(e.message || 'Could not scan the library', 'error');
        }
        S.busy = false;
        render();
    }

    function group(key) { return S.scan && S.scan.groups.find(g => g.key === key); }
    function item(id) { return S.scan && S.scan.prompts[String(id)]; }

    // rows for the current view: [{kind:'set', n, size} | {kind:'row', id}] or bin entries
    function rowsFor() {
        if (S.view === 'bin') return (S.bin ? S.bin.items : []).map(i => ({ kind: 'bin', e: i }));
        const g = group(S.view);
        if (!g) return [];
        if (g.clusters) {
            const out = [];
            g.clusters.forEach((c, n) => { out.push({ kind: 'set', n: n + 1, size: c.length }); c.forEach(id => out.push({ kind: 'row', id, set: n })); });
            return out;
        }
        return (g.ids || []).map(id => ({ kind: 'row', id }));
    }

    function tickable(id) { const p = item(id); return !!p && !p.favourite && !p.locked; }

    function render() {
        if (!root) return;
        const total = S.scan ? S.scan.total : 0;
        root.querySelector('#clpSub').textContent = S.scan
            ? total.toLocaleString() + ' prompts checked. Nothing is ticked for you, and deleted prompts stay in Recently deleted for ' + ((S.bin && S.bin.days) || 30) + ' days.'
            : (S.busy ? 'Checking your library…' : 'Could not check the library.');
        // rail
        let rail = '';
        if (S.scan) {
            S.scan.groups.forEach(g => {
                rail += '<button type="button" class="clp-rail-item' + (S.view === g.key ? ' is-active' : '') + (g.count ? '' : ' is-empty') + '" data-view="' + g.key + '">' +
                    '<span class="clp-rail-label">' + esc(g.label) + '</span><span class="clp-count">' + g.count + '</span></button>';
            });
            const bn = S.bin ? S.bin.items.length : 0;
            rail += '<span class="clp-rail-gap"></span><button type="button" class="clp-rail-item' + (S.view === 'bin' ? ' is-active' : '') + '" data-view="bin">' +
                '<span class="clp-rail-label"><span class="material-symbols-outlined" aria-hidden="true">history</span>Recently deleted</span><span class="clp-count">' + bn + '</span></button>';
        }
        root.querySelector('#clpRail').innerHTML = rail;
        renderPane();
        renderFoot();
    }

    function renderPane() {
        const head = root.querySelector('#clpPaneHead');
        const list = root.querySelector('#clpList');
        if (!S.scan) { head.innerHTML = ''; list.innerHTML = '<div class="clp-empty">' + (S.busy ? 'Checking…' : 'Nothing to show.') + '</div>'; return; }
        const rows = rowsFor();
        if (S.view === 'bin') {
            head.innerHTML = '<div><h3 class="clp-pane-title">Recently deleted</h3><p class="clp-hint">Tick prompts to put them back. They are removed for good after ' + S.bin.days + ' days.</p></div>' +
                '<div class="clp-tools"><button type="button" class="btn btn-ghost btn-sm" data-act="pick-all">Tick all</button><button type="button" class="btn btn-ghost btn-sm" data-act="pick-none">Clear</button></div>';
        } else {
            const g = group(S.view);
            const dup = !!(g && g.clusters);
            head.innerHTML = '<div><h3 class="clp-pane-title">' + esc(g.label) + '</h3><p class="clp-hint">' + esc(g.hint) + (g.partial ? ' Large library: only the first part was compared.' : '') + '</p></div>' +
                '<div class="clp-tools">' + (dup ? '<button type="button" class="btn btn-ghost btn-sm" data-act="pick-extras" title="In every set, tick all but the one worth keeping">Tick extra copies</button>' : '<button type="button" class="btn btn-ghost btn-sm" data-act="pick-all">Tick all ' + g.count + '</button>') +
                '<button type="button" class="btn btn-ghost btn-sm" data-act="pick-none">Clear</button></div>';
        }
        if (!rows.length) {
            list.innerHTML = '<div class="clp-empty"><span class="material-symbols-outlined" aria-hidden="true">' + (S.view === 'bin' ? 'inventory_2' : 'check_circle') + '</span>' +
                '<p>' + (S.view === 'bin' ? 'Nothing deleted recently.' : 'Nothing here. This list is clean.') + '</p></div>';
            return;
        }
        const slice = rows.slice(0, S.shown);
        let html = '';
        slice.forEach(r => {
            if (r.kind === 'set') { html += '<div class="clp-set">Set ' + r.n + ' <span>' + r.size + ' prompts</span></div>'; return; }
            if (r.kind === 'bin') { html += binRow(r.e); return; }
            html += promptRow(r.id);
        });
        if (rows.length > slice.length) html += '<button type="button" class="btn btn-ghost clp-more" data-act="more">Show ' + Math.min(PAGE, rows.length - slice.length) + ' more (' + (rows.length - slice.length) + ' left)</button>';
        list.innerHTML = html;
    }

    function promptRow(id) {
        const p = item(id);
        if (!p) return '';
        const ok = tickable(id);
        const open = S.expanded.has(id);
        const meta = [];
        meta.push(p.use_count ? 'Used ' + p.use_count + (p.use_count === 1 ? ' time' : ' times') + (p.last_used ? ', last ' + ago(p.last_used) : '') : 'Never used');
        meta.push('Saved ' + ago(p.created_at));
        const full = open ? (S.full[id] != null ? S.full[id] : p.snippet) : p.snippet;
        return '<div class="clp-row' + (S.picked.has(id) ? ' is-picked' : '') + (ok ? '' : ' is-held') + '" data-id="' + id + '">' +
            '<label class="clp-check"><input type="checkbox" data-pick="' + id + '"' + (S.picked.has(id) ? ' checked' : '') + (ok ? '' : ' disabled') + ' aria-label="Select ' + esc(p.title) + '"></label>' +
            '<div class="clp-body"><div class="clp-line"><span class="clp-name">' + esc(p.title) + '</span>' +
            (p.favourite ? '<span class="clp-badge clp-badge-fav"><span class="material-symbols-outlined" aria-hidden="true">favorite</span>Favourite</span>' : '') +
            (p.locked ? '<span class="clp-badge"><span class="material-symbols-outlined" aria-hidden="true">lock</span>Locked</span>' : '') + '</div>' +
            '<div class="clp-snip' + (open ? ' is-open' : '') + '">' + esc(full) + '</div>' +
            '<div class="clp-meta">' + esc(meta.join('  ·  ')) + '</div></div>' +
            '<button type="button" class="icon-btn clp-peek" data-peek="' + id + '" aria-expanded="' + open + '" aria-label="' + (open ? 'Hide' : 'Show') + ' full text"><span class="material-symbols-outlined" aria-hidden="true">' + (open ? 'unfold_less' : 'unfold_more') + '</span></button></div>';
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
        if (S.undo) {
            foot.innerHTML = '<span class="clp-note"><span class="material-symbols-outlined" aria-hidden="true">check_circle</span>' + S.undo.count + ' prompt' + (S.undo.count === 1 ? '' : 's') + ' deleted.</span>' +
                '<span class="clp-spacer"></span><button type="button" class="btn btn-ghost" data-act="undo">Undo</button>';
            return;
        }
        if (S.view === 'bin') {
            if (S.confirm) {
                foot.innerHTML = '<span class="clp-note">Remove ' + (n || 'all') + ' for good? This cannot be undone.</span><span class="clp-spacer"></span>' +
                    '<button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button><button type="button" class="btn btn-danger" data-act="purge-yes">Remove for good</button>';
                return;
            }
            foot.innerHTML = '<span class="clp-note">' + (n ? n + ' ticked' : 'Tick prompts to restore them') + '</span><span class="clp-spacer"></span>' +
                (S.bin && S.bin.items.length ? '<button type="button" class="btn btn-ghost" data-act="purge">' + (n ? 'Remove ticked for good' : 'Empty bin') + '</button>' : '') +
                '<button type="button" class="btn btn-accent" data-act="restore"' + (n && !S.busy ? '' : ' disabled') + '>Restore' + (n ? ' ' + n : '') + '</button>';
            return;
        }
        if (S.confirm) {
            foot.innerHTML = '<span class="clp-note">Delete ' + n + ' prompt' + (n === 1 ? '' : 's') + '? You can restore them for ' + ((S.bin && S.bin.days) || 30) + ' days.</span><span class="clp-spacer"></span>' +
                '<button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button><button type="button" class="btn btn-danger" data-act="delete-yes"' + (S.busy ? ' disabled' : '') + '>Delete ' + n + '</button>';
            return;
        }
        foot.innerHTML = '<span class="clp-note">' + (n ? n + ' ticked' : 'Tick prompts to delete them') + '</span><span class="clp-spacer"></span>' +
            '<button type="button" class="btn btn-danger" data-act="delete"' + (n ? '' : ' disabled') + '>Delete' + (n ? ' ' + n : '') + '</button>';
    }

    function pickOnly(id, on) { if (on) S.picked.add(id); else S.picked.delete(id); }

    function orderedIds() {
        return rowsFor().filter(r => r.kind === 'row' || r.kind === 'bin').slice(0, S.shown).map(r => r.kind === 'row' ? r.id : r.e.id);
    }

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
        const cb = e.target.closest('input[data-pick]');
        if (!cb) return;
        const id = Number(cb.dataset.pick);
        const ids = orderedIds();
        if (S.shift && S.last != null && ids.includes(S.last)) {
            const a = ids.indexOf(S.last), b = ids.indexOf(id);
            ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(i => { if (S.view === 'bin' || tickable(i)) pickOnly(i, cb.checked); });
        } else pickOnly(id, cb.checked);
        S.last = id; S.confirm = false;
        paintPicks();
    }

    async function onClick(e) {
        if (e.target === root) { close(); return; }
        const cb = e.target.closest('input[data-pick]');
        if (cb) { S.shift = e.shiftKey; return; }
        if (e.target.closest('#clpClose')) { close(); return; }
        const v = e.target.closest('[data-view]');
        if (v) { S.view = v.dataset.view; S.picked.clear(); S.confirm = false; S.shown = PAGE; S.last = null; S.expanded.clear(); render(); return; }
        const peek = e.target.closest('[data-peek]');
        if (peek) { await togglePeek(Number(peek.dataset.peek)); return; }
        const a = e.target.closest('[data-act]');
        if (!a) return;
        const act = a.dataset.act;
        if (act === 'more') { S.shown += PAGE; renderPane(); return; }
        if (act === 'pick-none') { S.picked.clear(); S.confirm = false; paintPicks(); return; }
        if (act === 'pick-all') {
            rowsFor().forEach(r => { const id = r.kind === 'row' ? r.id : r.kind === 'bin' ? r.e.id : null; if (id != null && (S.view === 'bin' || tickable(id))) S.picked.add(id); });
            S.confirm = false; paintPicks(); return;
        }
        if (act === 'pick-extras') { pickExtras(); return; }
        if (act === 'delete') { S.confirm = true; renderFoot(); return; }
        if (act === 'purge') { S.confirm = true; renderFoot(); return; }
        if (act === 'cancel') { S.confirm = false; renderFoot(); return; }
        if (act === 'delete-yes') { await doDelete(); return; }
        if (act === 'undo') { await doUndo(); return; }
        if (act === 'restore') { await doRestore(); return; }
        if (act === 'purge-yes') { await doPurge(); return; }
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

    async function doDelete() {
        if (S.busy || !S.picked.size) return;
        const ids = Array.from(S.picked);
        S.busy = true; renderFoot();
        try {
            const res = await call('/cleanup/delete', { method: 'POST', body: { ids } });
            S.picked.clear(); S.confirm = false;
            const skipped = (res.skipped_favourite || []).length + (res.skipped_locked || []).length;
            if (skipped) toast(skipped + ' favourite or locked prompt' + (skipped === 1 ? ' was' : 's were') + ' kept', 'warning');
            if (res.deleted.length) {
                S.undo = { batch: res.batch, count: res.deleted.length };
                clearTimeout(undoTimer);
                undoTimer = setTimeout(() => { S.undo = null; if (S.open) renderFoot(); }, 15000);
            }
            await Promise.all([reloadLibrary(res.deleted), refresh()]);
        } catch (e) { toast(e.message || 'Could not delete', 'error'); }
        S.busy = false; render();
    }

    async function doUndo() {
        if (!S.undo) return;
        const batch = S.undo.batch;
        try {
            const res = await call('/cleanup/restore', { method: 'POST', body: { batch } });
            toast(res.restored.length + ' prompt' + (res.restored.length === 1 ? '' : 's') + ' restored');
        } catch (e) { toast(e.message || 'Could not undo', 'error'); }
        clearTimeout(undoTimer); S.undo = null;
        await Promise.all([reloadLibrary(), refresh()]);
    }

    async function doRestore() {
        if (S.busy || !S.picked.size) return;
        S.busy = true; renderFoot();
        try {
            const res = await call('/cleanup/restore', { method: 'POST', body: { ids: Array.from(S.picked) } });
            toast(res.restored.length + ' prompt' + (res.restored.length === 1 ? '' : 's') + ' restored');
            S.picked.clear();
            await Promise.all([reloadLibrary(), refresh()]);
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

    window.PL_openCleanup = open;
    window.PL_closeCleanup = close;
    window.__clp = S;

    document.addEventListener('click', e => { if (e.target.closest('#cleanupBtn')) open(); });
})();
