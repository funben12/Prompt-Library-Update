/* Workspace bench: the screen for choosing a workspace. Replaces the old tile dashboard.
   Reads the catalogue, pins, shelves (folders) and recents from window.PLWS (workspace-registry.js), and keeps no storage of its own.
   Every id and class is prefixed wb. The root #workspaceBench is built on first open.
   Opens with window.PL_openWorkspacePicker() or Ctrl+Shift+K (Cmd+Shift+K on a Mac). Closes with window.PL_closeWorkspacePicker(). */
(function () {
    'use strict';
    const ROOT_ID = 'workspaceBench';
    // Category colour name to a hue for the Living colour tint.
    const HUE = { teal: 195, blue: 245, purple: 295, orange: 55, green: 150, pink: 350, indigo: 270, red: 25, amber: 75, cyan: 210, violet: 305, magenta: 330, lime: 125, yellow: 95 };
    const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]';

    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ms = (n, c) => '<span class="material-symbols-outlined' + (c ? ' ' + c : '') + '" aria-hidden="true">' + esc(n) + '</span>';
    const norm = s => String(s || '').toLowerCase().trim();
    const P = () => window.PLWS;
    const isMac = /Mac|iPhone|iPad/i.test((navigator.platform || '') + ' ' + (navigator.userAgent || ''));
    const reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const calm = () => !!(reduceMq && reduceMq.matches);

    const st = { open: false, view: 'all', q: '', sel: null, opener: null, drag: null, rename: null, confirmDel: null, newShelf: false, nav: [], idx: 0 };
    let root, searchEl, railEl, mainEl, detailEl, liveEl, scrollEl, swapTimer = 0, lastRender = 0;

    /* ---------- data ---------- */
    function metaOf(w) {
        const o = P().orgOf(w.id);
        const cat = P().categories().find(c => c.id === o.category) || null;
        const folder = P().folders().find(f => f.id === o.folder) || null;
        const tags = o.tags.map(t => P().tags().find(x => x.id === t)).filter(Boolean);
        return { w, cat, folder, tags, hue: cat ? (HUE[cat.color] || 277) : 277 };
    }
    function ago(t) {
        const s = Math.max(0, (Date.now() - t) / 1000);
        if (s < 60) return 'just now';
        const m = Math.floor(s / 60);
        if (m < 60) return m + ' min ago';
        const h = Math.floor(m / 60);
        if (h < 24) return h + ' h ago';
        const d = Math.floor(h / 24);
        if (d < 7) return d + (d === 1 ? ' day ago' : ' days ago');
        try { return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); } catch (e) { return d + ' days ago'; }
    }
    function openedAt(id) {
        const r = (P().data().recent || []).find(x => x.id === id);
        return r ? r.at : 0;
    }
    function score(m, q) {
        const name = norm(m.w.name);
        if (name === q) return 100;
        if (name.startsWith(q)) return 90;
        if (name.split(/\s+/).some(p => p.startsWith(q))) return 80;
        if (name.includes(q)) return 70;
        const hay = norm([m.w.desc, m.cat && m.cat.name, m.folder && m.folder.name].concat(m.tags.map(t => t.name)).join(' '));
        if (hay.includes(q)) return 40;
        const words = q.split(/\s+/).filter(Boolean);
        if (words.length > 1 && words.every(x => name.includes(x) || hay.includes(x))) return 30;
        return 0;
    }
    const canReorder = () => typeof P().moveFav === 'function';
    function pinned() { return P().favourites().map(metaOf); }

    // What the main column shows for the current view and search.
    function plan() {
        const all = P().catalog().map(metaOf);
        if (st.q) {
            const q = norm(st.q);
            const hits = all.map(m => ({ m, s: score(m, q) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.m);
            return { kind: 'flat', title: hits.length + (hits.length === 1 ? ' result' : ' results'), items: hits, showJob: true };
        }
        const v = st.view;
        if (v === 'pinned') return { kind: 'flat', title: 'Pinned', items: pinned(), showJob: true, hint: canReorder() ? 'Drag to reorder, or hold Alt and press the arrow keys.' : '', empty: 'pinned' };
        if (v === 'recent') {
            const items = P().recent(12).map(r => metaOf(r.w));
            return { kind: 'flat', title: 'Recent', items, showJob: true, when: true, empty: 'recent' };
        }
        if (v.indexOf('folder:') === 0) {
            const f = P().folders().find(x => x.id === v.slice(7));
            if (f) return { kind: 'flat', title: f.name, shelf: f, items: all.filter(m => m.folder && m.folder.id === f.id), showJob: true, empty: 'shelf' };
        }
        if (v.indexOf('cat:') === 0) {
            const c = P().categories().find(x => x.id === v.slice(4));
            if (c) return { kind: 'flat', title: c.name, items: all.filter(m => m.cat && m.cat.id === c.id), empty: 'none' };
        }
        // All: pinned dock, then one section per job.
        const sections = P().categories().map(c => ({ cat: c, items: all.filter(m => m.cat && m.cat.id === c.id) })).filter(s => s.items.length);
        const other = all.filter(m => !m.cat);
        if (other.length) sections.push({ cat: { id: '', name: 'Other', color: 'blue' }, items: other });
        return { kind: 'all', dock: pinned(), sections };
    }

    /* ---------- markup ---------- */
    function pinBtn(m) {
        const on = P().isFav(m.w.id);
        return '<button type="button" class="wb-pin' + (on ? ' is-on' : '') + '" tabindex="-1" data-pin="' + esc(m.w.id) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Unpin ' : 'Pin ') + esc(m.w.name) + '" title="' + (on ? 'Unpin' : 'Pin') + '">' + ms('star') + '</button>';
    }
    function iconHtml(m) { return '<span class="wb-ic">' + ms(m.w.icon || 'grid_view') + '</span>'; }
    function nowId() { try { return P().current(); } catch (e) { return null; } }
    function rowHtml(m, opts) {
        const id = m.w.id, when = opts.when ? openedAt(id) : 0, now = nowId() === id;
        return '<div class="wb-row" role="option" id="wbr-' + esc(id) + '" data-id="' + esc(id) + '" draggable="true" aria-selected="false" style="--lc:' + m.hue + '">' +
            iconHtml(m) +
            '<span class="wb-txt"><span class="wb-name">' + esc(m.w.name) + '</span><span class="wb-desc">' + esc(m.w.desc) + '</span></span>' +
            (now ? '<span class="wb-aux wb-now">Open now</span>' : when ? '<span class="wb-aux">' + esc(ago(when)) + '</span>' : (opts.showJob && m.cat ? '<span class="wb-aux">' + esc(m.cat.name) + '</span>' : '')) +
            pinBtn(m) + '</div>';
    }
    function tileHtml(m) {
        const id = m.w.id;
        return '<div class="wb-tile" role="option" id="wbd-' + esc(id) + '" data-id="' + esc(id) + '" data-dock="1" draggable="true" aria-selected="false" style="--lc:' + m.hue + '">' +
            iconHtml(m) + '<span class="wb-tname">' + esc(m.w.name) + '</span>' + pinBtn(m) + '</div>';
    }
    function emptyHtml(kind) {
        const msg = {
            pinned: ['Nothing pinned yet', 'Hover a workspace and press the star, or select one and press ' + (isMac ? 'Cmd' : 'Ctrl') + ' D. Pinned workspaces wait at the top of All.'],
            recent: ['Nothing opened yet', 'Workspaces you open show up here, newest first.'],
            shelf: ['This shelf is empty', 'Select a workspace and choose this shelf in its details, or drag one onto the shelf in the list on the left.'],
            none: ['Nothing here', 'No workspaces in this group.']
        }[kind] || ['Nothing here', ''];
        return '<div class="wb-empty-state"><strong>' + msg[0] + '</strong><span>' + msg[1] + '</span></div>';
    }

    function renderMain() {
        const p = plan();
        let html = '';
        if (p.kind === 'all') {
            html += '<section class="wb-dock-wrap" aria-label="Pinned"><div class="wb-sec-head"><h2>Pinned</h2>' + (p.dock.length ? '<span class="wb-count">' + p.dock.length + '</span>' : '') + '</div>';
            html += p.dock.length
                ? '<div class="wb-dock" role="presentation">' + p.dock.map(tileHtml).join('') + '</div>'
                : '<p class="wb-dock-empty">Pin the workspaces you use most. Hover one and press the star.</p>';
            html += '</section>';
            p.sections.forEach(s => {
                const hue = HUE[s.cat.color] || 277;
                html += '<section class="wb-sec" style="--lc:' + hue + '"><div class="wb-sec-head"><span class="wb-dot"></span><h2>' + esc(s.cat.name) + '</h2><span class="wb-count">' + s.items.length + '</span></div>' + s.items.map(m => rowHtml(m, {})).join('') + '</section>';
            });
        } else {
            html += '<section class="wb-sec"><div class="wb-sec-head wb-sec-head-lg">';
            if (p.shelf && st.rename === p.shelf.id) html += '<input class="wb-title-input" id="wbRenameInput" value="' + esc(p.shelf.name) + '" maxlength="40" aria-label="Shelf name">';
            else html += '<h2>' + esc(p.title) + '</h2>';
            if (!st.q) html += '<span class="wb-count">' + p.items.length + '</span>';
            if (p.shelf && st.rename !== p.shelf.id) {
                html += '<span class="wb-sec-actions"><button type="button" class="wb-link" data-act="rename-shelf">Rename</button><button type="button" class="wb-link wb-link-danger" data-act="ask-delete">Delete shelf</button></span>';
            }
            html += '</div>';
            if (p.shelf && st.confirmDel === p.shelf.id) html += '<div class="wb-confirm" role="alert"><span>Delete the shelf “' + esc(p.shelf.name) + '”? Its workspaces stay in the list.</span><button type="button" class="wb-btn wb-btn-danger" data-act="do-delete">Delete shelf</button><button type="button" class="wb-btn" data-act="keep">Keep</button></div>';
            if (p.hint && p.items.length > 1) html += '<p class="wb-hint-line">' + esc(p.hint) + '</p>';
            if (p.items.length) html += p.items.map(m => rowHtml(m, { showJob: p.showJob, when: p.when })).join('');
            else if (st.q) html += '<div class="wb-empty-state"><strong>No workspace matches “' + esc(st.q) + '”</strong><button type="button" class="wb-btn" data-act="clear-search">Clear search</button></div>';
            else html += emptyHtml(p.empty);
            html += '</section>';
        }
        mainEl.innerHTML = html;
        st.nav = Array.prototype.map.call(mainEl.querySelectorAll('[role="option"]'), el => el);
        const ids = st.nav.map(el => el.dataset.id);
        if (!st.sel || ids.indexOf(st.sel) < 0) st.sel = ids.indexOf(nowId()) >= 0 ? nowId() : (ids[0] || null);
        st.idx = Math.max(0, ids.indexOf(st.sel));
        // The row wins over its pinned tile when both exist, so the highlight sits where you will look.
        const rowIdx = st.nav.findIndex(el => el.dataset.id === st.sel && el.classList.contains('wb-row'));
        if (rowIdx >= 0 && !st.fromDock) st.idx = rowIdx;
        paintSel(false);
        const ri = document.getElementById('wbRenameInput');
        if (ri) { ri.focus(); ri.select(); }
    }

    function renderRail() {
        const cats = P().categories(), folders = P().folders(), cat = P().catalog().map(metaOf);
        const item = (key, icon, label, count, hue, extra) => '<button type="button" class="wb-rail-item' + (st.view === key && !st.q ? ' is-active' : '') + '" data-view="' + esc(key) + '"' + (extra || '') + (st.view === key && !st.q ? ' aria-current="true"' : '') + '>' +
            (hue != null ? '<span class="wb-dot" style="--lc:' + hue + '"></span>' : ms(icon)) + '<span class="wb-rail-label">' + esc(label) + '</span><span class="wb-rail-count">' + count + '</span></button>';
        let h = '<div class="wb-rail-group">' + item('all', 'apps', 'All workspaces', cat.length) + item('pinned', 'star', 'Pinned', P().favourites().length) + item('recent', 'history', 'Recent', P().recent(12).length) + '</div>';
        h += '<div class="wb-rail-group"><div class="wb-rail-title">Jobs</div>' + cats.map(c => item('cat:' + c.id, '', c.name, cat.filter(m => m.cat && m.cat.id === c.id).length, HUE[c.color] || 277)).join('') + '</div>';
        h += '<div class="wb-rail-group"><div class="wb-rail-title">Shelves<button type="button" class="wb-rail-add" data-act="new-shelf" aria-label="New shelf" title="New shelf">' + ms('add') + '</button></div>';
        h += folders.map(f => item('folder:' + f.id, 'folder', f.name, cat.filter(m => m.folder && m.folder.id === f.id).length, null, ' data-shelf="' + esc(f.id) + '"')).join('');
        if (st.newShelf) h += '<input class="wb-rail-input" id="wbShelfInput" placeholder="Shelf name" maxlength="40" aria-label="New shelf name">';
        else if (!folders.length) h += '<p class="wb-rail-note">Make a shelf to group workspaces your own way.</p>';
        h += '</div>';
        railEl.innerHTML = h;
        const inp = document.getElementById('wbShelfInput');
        if (inp) inp.focus();
    }

    function previewHtml(id) {
        try {
            const api = window.PLWS_PREVIEW;
            if (api && typeof api.html === 'function') { const h = api.html(id, { size: 'small' }); return typeof h === 'string' ? h : (h && h.outerHTML) || ''; }
        } catch (e) { /* the icon stands in */ }
        return '';
    }

    function renderDetail() {
        const w = st.sel && P().get(st.sel);
        if (!w) { detailEl.innerHTML = '<div class="wb-detail-empty">Select a workspace to see what it does.</div>'; return; }
        const m = metaOf(w), on = P().isFav(w.id), at = openedAt(w.id), folders = P().folders();
        detailEl.style.setProperty('--lc', m.hue);
        const prev = previewHtml(w.id);
        let h = '<div class="wb-detail-in" data-for="' + esc(w.id) + '">';
        h += '<div class="wb-d-head"><span class="wb-d-ic">' + ms(w.icon || 'grid_view') + '</span><div><h2 class="wb-d-name">' + esc(w.name) + '</h2>' +
            '<div class="wb-d-job">' + (m.cat ? esc(m.cat.name) : 'Workspace') + (m.tags.length ? ' · ' + m.tags.slice(0, 3).map(t => esc(t.name)).join(', ') : '') + '</div></div></div>';
        h += '<p class="wb-d-desc">' + esc(w.desc) + '</p>';
        h += '<div class="wb-d-prev" aria-hidden="true">' + (prev || ms(w.icon || 'grid_view')) + '</div>';
        h += '<div class="wb-d-actions"><button type="button" class="wb-open" data-act="open">Open workspace<kbd>Enter</kbd></button>' +
            '<button type="button" class="wb-btn wb-pinbtn' + (on ? ' is-on' : '') + '" data-pin="' + esc(w.id) + '" aria-pressed="' + on + '">' + ms('star') + (on ? 'Pinned' : 'Pin') + '</button></div>';
        h += '<dl class="wb-d-meta"><div><dt>Last opened</dt><dd>' + (at ? esc(ago(at)) : 'Not opened yet') + '</dd></div>';
        h += '<div><dt><label for="wbShelfSel">Shelf</label></dt><dd><select id="wbShelfSel" class="wb-select" data-shelf-for="' + esc(w.id) + '"><option value="">None</option>' +
            folders.map(f => '<option value="' + esc(f.id) + '"' + (m.folder && m.folder.id === f.id ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select></dd></div></dl>';
        h += '</div>';
        detailEl.innerHTML = h;
        try { if (window.PLWS_PREVIEW && typeof window.PLWS_PREVIEW.attach === 'function') window.PLWS_PREVIEW.attach(detailEl); } catch (e) { /* previews are optional */ }
    }

    function renderAll() {
        renderRail(); renderMain(); renderDetail();
        searchEl.setAttribute('aria-expanded', 'true');
    }

    /* ---------- selection ---------- */
    function elFor(id) { const c = st.nav[st.idx]; return c && c.dataset.id === id ? c : (st.nav.find(el => el.dataset.id === id) || null); }
    function paintSel(scroll) {
        const cur = st.nav[st.idx];
        st.nav.forEach(el => { const on = el === cur; el.classList.toggle('is-sel', on); el.setAttribute('aria-selected', String(on)); });
        const el = cur && cur.dataset.id === st.sel ? cur : null;
        if (el) {
            searchEl.setAttribute('aria-activedescendant', el.id);
            if (scroll) el.scrollIntoView({ block: 'nearest' });
        } else searchEl.removeAttribute('aria-activedescendant');
    }
    function select(id, scroll, el) {
        const at = el ? st.nav.indexOf(el) : st.nav.findIndex(x => x.dataset.id === id);
        if (at < 0 || at === st.idx) return;
        const same = id === st.sel;
        st.idx = at; st.sel = id;
        paintSel(scroll);
        if (same) return;
        // Hovering across rows should not rebuild the detail 60 times a second.
        if (swapTimer) return;
        swapTimer = setTimeout(() => { swapTimer = 0; renderDetail(); }, 40);
    }
    function step(d) {
        if (!st.nav.length) return;
        const next = st.nav[Math.max(0, Math.min(st.nav.length - 1, st.idx + d))];
        if (next) { st.fromDock = next.classList.contains('wb-tile'); select(next.dataset.id, true, next); }
    }

    /* ---------- actions ---------- */
    function say(msg) { if (liveEl) { liveEl.textContent = ''; setTimeout(() => { liveEl.textContent = msg; }, 30); } }
    function launch(id) {
        const w = P().get(id);
        if (!w) return;
        closePicker({ restore: false, quiet: true });
        P().open(id);
    }
    // Keep each tile where it was, then let it glide to its new place.
    function snapshot() {
        const map = new Map();
        mainEl.querySelectorAll('.wb-tile').forEach(t => map.set(t.dataset.id, t.getBoundingClientRect()));
        return map;
    }
    function glide(before, origin) {
        if (calm() || !before) return;
        let n = 0;
        mainEl.querySelectorAll('.wb-tile').forEach(t => {
            const id = t.dataset.id, a = before.get(id), b = t.getBoundingClientRect();
            if (!a) {
                // A new pin leaves the star it was pressed on and lands in its slot, on an arc.
                const o = origin;
                if (!o || !t.animate) return;
                const dx = o.x - (b.left + b.width / 2), dy = o.y - (b.top + b.height / 2);
                t.animate([
                    { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(0.45)', opacity: 0 },
                    { transform: 'translate(' + (dx * 0.28) + 'px,' + (dy * 0.12 - 14) + 'px) scale(1.06)', opacity: 1, offset: 0.62 },
                    { transform: 'none', opacity: 1 }
                ], { duration: 340, easing: 'cubic-bezier(0.22, 0.9, 0.3, 1)' });
                return;
            }
            const dx = a.left - b.left, dy = a.top - b.top;
            if (!dx && !dy) return;
            t.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 240, delay: Math.min(n++ * 18, 90), easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' });
        });
    }
    function togglePin(id, origin) {
        const w = P().get(id);
        if (!w) return;
        const before = snapshot();
        const on = P().toggleFav(id);
        refresh();
        glide(before, on ? origin : null);
        const star = mainEl.querySelector('[data-pin="' + CSS.escape(id) + '"]') || detailEl.querySelector('.wb-pinbtn');
        if (on && star && star.animate && !calm()) star.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45) rotate(-12deg)', offset: 0.4 }, { transform: 'scale(0.92)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(0.34, 1.4, 0.5, 1)' });
        say(w.name + (on ? ' pinned' : ' unpinned'));
    }
    function moveTo(id, index) {
        if (!canReorder()) return;
        const before = snapshot();
        P().moveFav(id, index);
        refresh();
        glide(before, null);
        const el = elFor(id) || null;
        if (el) { st.sel = id; paintSel(true); }
    }
    function refresh() {
        const y = scrollEl.scrollTop;
        renderRail(); renderMain(); renderDetail();
        scrollEl.scrollTop = y;
    }
    function setView(v) {
        st.view = v; st.q = ''; searchEl.value = ''; st.rename = null; st.confirmDel = null;
        try { P().ui('wb.view', v); } catch (e) { /* remembering the view is optional */ }
        st.sel = null;
        renderAll();
        scrollEl.scrollTop = 0;
        if (!calm() && mainEl.animate) mainEl.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    }
    function viewExists(v) {
        if (v === 'all' || v === 'pinned' || v === 'recent') return true;
        if (v.indexOf('cat:') === 0) return P().categories().some(c => c.id === v.slice(4));
        if (v.indexOf('folder:') === 0) return P().folders().some(f => f.id === v.slice(7));
        return false;
    }
    function createShelf(name) {
        const f = P().create('folder', name);
        const inp = document.getElementById('wbShelfInput');
        if (!f) { if (inp) { inp.setAttribute('aria-invalid', 'true'); inp.title = 'Choose a name that is not already used'; if (inp.animate && !calm()) inp.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 220 }); } return; }
        st.newShelf = false;
        setView('folder:' + f.id);
        say('Shelf ' + f.name + ' created');
    }

    /* ---------- drag ---------- */
    function dockIndex(x, y) {
        const tiles = Array.prototype.filter.call(mainEl.querySelectorAll('.wb-tile'), t => t.dataset.id !== st.drag);
        let idx = tiles.length;
        for (let i = 0; i < tiles.length; i++) {
            const r = tiles[i].getBoundingClientRect();
            if (y < r.top - 4) { idx = i; break; }
            if (y <= r.bottom + 4 && x < r.left + r.width / 2) { idx = i; break; }
        }
        return { idx, tiles };
    }
    function showBar(x, y) {
        const dock = mainEl.querySelector('.wb-dock');
        if (!dock) return;
        let bar = dock.querySelector('.wb-dropbar');
        if (!bar) { bar = document.createElement('span'); bar.className = 'wb-dropbar'; dock.appendChild(bar); }
        const { idx, tiles } = dockIndex(x, y);
        const dr = dock.getBoundingClientRect();
        const ref = tiles[idx] || tiles[tiles.length - 1];
        if (!ref) { bar.style.display = 'none'; return; }
        const r = ref.getBoundingClientRect();
        bar.style.display = 'block';
        bar.style.top = (r.top - dr.top) + 'px'; bar.style.height = r.height + 'px';
        bar.style.left = ((tiles[idx] ? r.left : r.right) - dr.left + (tiles[idx] ? -4 : 3)) + 'px';
    }
    function endDrag() {
        st.drag = null;
        root.classList.remove('is-dragging');
        root.querySelectorAll('.is-dragged, .is-over').forEach(e => e.classList.remove('is-dragged', 'is-over'));
        const bar = mainEl.querySelector('.wb-dropbar'); if (bar) bar.remove();
    }

    /* ---------- events ---------- */
    function onMainClick(e) {
        const pin = e.target.closest('[data-pin]');
        if (pin) { e.stopPropagation(); const r = pin.getBoundingClientRect(); togglePin(pin.dataset.pin, { x: r.left + r.width / 2, y: r.top + r.height / 2 }); return; }
        const act = e.target.closest('[data-act]');
        if (act) {
            const a = act.dataset.act, p = plan();
            if (a === 'rename-shelf' && p.shelf) { st.rename = p.shelf.id; renderMain(); return; }
            if (a === 'ask-delete' && p.shelf) { st.confirmDel = p.shelf.id; renderMain(); return; }
            if (a === 'keep') { st.confirmDel = null; renderMain(); return; }
            if (a === 'do-delete' && p.shelf) { const name = p.shelf.name; P().remove('folder', p.shelf.id); st.confirmDel = null; setView('all'); say('Shelf ' + name + ' deleted'); return; }
            if (a === 'clear-search') { st.q = ''; searchEl.value = ''; renderAll(); searchEl.focus(); return; }
        }
        const row = e.target.closest('[role="option"]');
        if (row) launch(row.dataset.id);
    }
    function onMainOver(e) {
        const row = e.target.closest('[role="option"]');
        if (row) { st.fromDock = row.classList.contains('wb-tile'); select(row.dataset.id, false, row); }
    }
    function onDetailClick(e) {
        const pin = e.target.closest('[data-pin]');
        if (pin) { const r = pin.getBoundingClientRect(); togglePin(pin.dataset.pin, { x: r.left + 20, y: r.top + r.height / 2 }); return; }
        if (e.target.closest('[data-act="open"]') && st.sel) launch(st.sel);
    }
    function onDetailChange(e) {
        const s = e.target.closest('[data-shelf-for]');
        if (!s) return;
        const id = s.dataset.shelfFor;
        P().assign(id, { folder: s.value || null });
        const f = P().folders().find(x => x.id === s.value);
        say((P().get(id) || {}).name + (f ? ' moved to ' + f.name : ' removed from its shelf'));
        refresh();
    }
    function onRailClick(e) {
        const add = e.target.closest('[data-act="new-shelf"]');
        if (add) { st.newShelf = true; renderRail(); return; }
        const it = e.target.closest('.wb-rail-item');
        if (it) setView(it.dataset.view);
    }
    function onRailKey(e) {
        if (!e.target.matches('#wbShelfInput')) return;
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); createShelf(e.target.value); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); st.newShelf = false; renderRail(); searchEl.focus(); }
    }
    function onRailBlur(e) {
        if (e.target.matches('#wbShelfInput') && st.newShelf && !e.target.value.trim()) { st.newShelf = false; setTimeout(renderRail, 0); }
    }
    function onMainKey(e) {
        if (!e.target.matches('#wbRenameInput')) return;
        const p = plan();
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (p.shelf) P().rename('folder', p.shelf.id, e.target.value); st.rename = null; refresh(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); st.rename = null; renderMain(); searchEl.focus(); }
    }

    function onKey(e) {
        if (!st.open) return;
        const t = e.target, typing = t === searchEl;
        if (e.key === 'Tab') {
            const f = Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), x => x.offsetParent !== null);
            if (!f.length) return;
            const first = f[0], last = f[f.length - 1];
            if (e.shiftKey && (t === first || !root.contains(t))) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && (t === last || !root.contains(t))) { e.preventDefault(); first.focus(); }
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            if (st.q) { st.q = ''; searchEl.value = ''; renderAll(); } else closePicker();
            return;
        }
        if (t.matches && t.matches('#wbShelfInput, #wbRenameInput, select')) return;
        if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'd' || e.key === 'D')) {
            e.preventDefault();
            if (st.sel) { const el = elFor(st.sel), r = el ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 }; togglePin(st.sel, { x: r.left + r.width - 24, y: r.top + r.height / 2 }); }
            return;
        }
        if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            const favs = P().favourites().map(w => w.id), i = favs.indexOf(st.sel);
            if (i >= 0 && canReorder()) { e.preventDefault(); moveTo(st.sel, i + (e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1)); }
            return;
        }
        if (e.key === 'ArrowDown') { e.preventDefault(); step(1); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); return; }
        if (e.key === 'Enter' && (typing || t === root || t === document.body) && st.sel) { e.preventDefault(); launch(st.sel); return; }
        // Typing anywhere goes to the search box.
        if (!typing && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !t.matches('button, input, select, textarea')) searchEl.focus();
    }

    function bind() {
        root.addEventListener('keydown', onKey);
        searchEl.addEventListener('input', () => { st.q = searchEl.value.trim(); st.sel = null; renderAll(); scrollEl.scrollTop = 0; });
        root.querySelector('.wb-close').addEventListener('click', () => closePicker());
        mainEl.addEventListener('click', onMainClick);
        mainEl.addEventListener('mouseover', onMainOver);
        mainEl.addEventListener('keydown', onMainKey);
        detailEl.addEventListener('click', onDetailClick);
        detailEl.addEventListener('change', onDetailChange);
        railEl.addEventListener('click', onRailClick);
        railEl.addEventListener('keydown', onRailKey);
        railEl.addEventListener('focusout', onRailBlur);
        // Drag: rows and tiles go onto Pinned, a shelf, or a place in the dock.
        root.addEventListener('dragstart', e => {
            const el = e.target.closest && e.target.closest('[role="option"]');
            if (!el) return;
            st.drag = el.dataset.id;
            try { e.dataTransfer.setData('text/plain', st.drag); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* some webviews refuse */ }
            requestAnimationFrame(() => { el.classList.add('is-dragged'); root.classList.add('is-dragging'); });
        });
        root.addEventListener('dragend', endDrag);
        root.addEventListener('dragover', e => {
            if (!st.drag) return;
            const dock = e.target.closest('.wb-dock-wrap'), item = e.target.closest('.wb-rail-item');
            root.querySelectorAll('.is-over').forEach(x => x.classList.remove('is-over'));
            if (dock && canReorder() && mainEl.querySelector('.wb-dock')) { e.preventDefault(); dock.classList.add('is-over'); showBar(e.clientX, e.clientY); return; }
            if (dock && !mainEl.querySelector('.wb-dock')) { e.preventDefault(); dock.classList.add('is-over'); return; }
            if (item && (item.dataset.shelf || item.dataset.view === 'pinned')) { e.preventDefault(); item.classList.add('is-over'); }
        });
        root.addEventListener('drop', e => {
            if (!st.drag) return;
            const id = st.drag, dock = e.target.closest('.wb-dock-wrap'), item = e.target.closest('.wb-rail-item');
            if (dock) {
                e.preventDefault();
                const dockEl = mainEl.querySelector('.wb-dock');
                const idx = dockEl ? dockIndex(e.clientX, e.clientY).idx : 0;
                endDrag();
                if (!P().isFav(id)) { const before = snapshot(); P().toggleFav(id); refresh(); glide(before, null); }
                if (canReorder()) moveTo(id, idx);
                return;
            }
            if (item && item.dataset.shelf) { e.preventDefault(); endDrag(); P().assign(id, { folder: item.dataset.shelf }); say((P().get(id) || {}).name + ' moved to a shelf'); refresh(); return; }
            if (item && item.dataset.view === 'pinned') { e.preventDefault(); endDrag(); if (!P().isFav(id)) togglePin(id, null); return; }
            endDrag();
        });
        document.addEventListener('plws:change', () => { if (st.open && Date.now() - lastRender > 30) { lastRender = Date.now(); if (!document.getElementById('wbRenameInput') && !document.getElementById('wbShelfInput')) refresh(); } });
    }

    function buildRoot() {
        if (root) return;
        root = document.createElement('div');
        root.id = ROOT_ID;
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', 'Workspaces');
        root.tabIndex = -1;
        root.innerHTML =
            '<div class="wb-shell">' +
            '<header class="wb-top"><h1 class="wb-title">Workspaces</h1>' +
            '<label class="wb-search">' + ms('search') + '<input id="wbSearch" type="text" role="combobox" aria-expanded="true" aria-controls="wbMain" aria-autocomplete="list" placeholder="Find a workspace, or say what you want to do" autocomplete="off" spellcheck="false" aria-label="Search workspaces"></label>' +
            '<button type="button" class="wb-close" aria-label="Close Workspaces">' + ms('close') + '</button></header>' +
            '<div class="wb-body"><nav class="wb-rail" id="wbRail" aria-label="Browse workspaces"></nav>' +
            '<div class="wb-scroll" id="wbScroll"><main class="wb-main" id="wbMain" role="listbox" aria-label="Workspaces"></main></div>' +
            '<aside class="wb-detail" id="wbDetail" aria-label="Selected workspace"></aside></div>' +
            '<div class="wb-live" aria-live="polite" role="status"></div></div>';
        document.body.appendChild(root);
        searchEl = root.querySelector('#wbSearch'); railEl = root.querySelector('#wbRail'); mainEl = root.querySelector('#wbMain');
        detailEl = root.querySelector('#wbDetail'); liveEl = root.querySelector('.wb-live'); scrollEl = root.querySelector('#wbScroll');
        bind();
    }

    /* ---------- open and close ---------- */
    function openPicker(opts) {
        opts = opts || {};
        if (!window.PLWS) { if (typeof window.openWorkspacesLauncher === 'function') window.openWorkspacesLauncher(); return; }
        buildRoot();
        if (st.open) { searchEl.focus(); return; }
        const a = document.activeElement;
        st.opener = a && a !== document.body && !root.contains(a) ? a : null;
        st.open = true;
        st.q = ''; searchEl.value = ''; st.rename = null; st.confirmDel = null; st.newShelf = false; st.sel = null;
        let v = opts.view || P().ui('wb.view') || 'all';
        if (!viewExists(v)) v = 'all';
        st.view = v;
        document.querySelectorAll('.nav-item[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === 'workspaces'));
        renderAll();
        root.classList.remove('leaving');
        root.classList.add('open');
        scrollEl.scrollTop = 0;
        const cur = elFor(st.sel);
        if (cur && nowId() === st.sel) cur.scrollIntoView({ block: 'center' });
        searchEl.focus({ preventScroll: true });
    }
    function closePicker(o) {
        if (!st.open) return;
        o = o || {};
        st.open = false; st.drag = null;
        const done = () => { root.classList.remove('open', 'leaving'); };
        if (calm()) done();
        else { root.classList.add('leaving'); setTimeout(() => { if (!st.open) done(); }, 140); }
        if (!o.quiet) document.querySelectorAll('.nav-item[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === 'library'));
        const op = st.opener;
        st.opener = null;
        if (o.restore !== false && op && op.isConnected && typeof op.focus === 'function') op.focus({ preventScroll: true });
    }

    window.PL_openWorkspacePicker = openPicker;
    window.PL_closeWorkspacePicker = closePicker;
    document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'K' || e.key === 'k')) { e.preventDefault(); if (st.open) closePicker(); else openPicker(); }
    });
})();
