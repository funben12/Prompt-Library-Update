/* Library workspace: the centre panel as a desk of prompt cards.
   Adds a collection rail, card focus, arrow key movement and view transitions on top of the existing library.
   Reads the library through window.PL_ctx (set in app.js) and never writes to the database.
   Every id and class is prefixed lw- so nothing here can collide with the list and grid views. */
(function () {
    'use strict';

    const RAIL_MAX = 9;
    const VT_MAX = 36;
    const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = () => window.PL_ctx;
    const $ = (s, r) => (r || document).querySelector(s);
    const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    // Twelve hues that stay vivid when darkened (yellows turn brown, so there are none). A category takes the first free one and keeps it.
    const HUES = [252, 150, 18, 308, 205, 348, 135, 32, 328, 230, 175, 292];
    let hueMap = {};
    try { hueMap = JSON.parse(localStorage.getItem('pl.catHues') || '{}') || {}; } catch (e) { hueMap = {}; }
    function hue(name) {
        if (Object.prototype.hasOwnProperty.call(hueMap, name) && HUES.includes(hueMap[name])) return hueMap[name];
        let h = 7;
        for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
        const used = new Set(Object.values(hueMap));
        let v = HUES[h % HUES.length];
        for (let i = 0; i < HUES.length; i++) { const t = HUES[(h + i) % HUES.length]; if (!used.has(t)) { v = t; break; } }
        hueMap[name] = v;
        try { localStorage.setItem('pl.catHues', JSON.stringify(hueMap)); } catch (e) { /* storage off: colours still work this session */ }
        return v;
    }

    // Runs fn inside a view transition when the browser has them and motion is allowed, so cards glide to their new places.
    function vt(fn) {
        if (!document.startViewTransition || reduced()) { fn(); return; }
        nameCards();
        try { document.startViewTransition(() => { fn(); nameCards(); }); } catch (e) { fn(); }
    }

    // Only the first cards on screen get names: each name costs a snapshot, and a large library must stay quick.
    function nameCards() {
        $$('#promptsContainer .prompt-card').forEach((c, i) => {
            c.style.viewTransitionName = i < VT_MAX ? 'lw-card-' + c.dataset.id : '';
        });
    }

    function isDesk() { const c = ctx(); return !!c && c.state.viewMode === 'desk'; }

    /* ---------- collection rail ---------- */
    function railData() {
        const c = ctx();
        const cats = (c.state.filters.categories || []).slice().sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
        return { cats: cats.slice(0, RAIL_MAX), more: Math.max(0, cats.length - RAIL_MAX) };
    }

    function ensureRail() {
        let rail = $('#lwRail');
        if (!rail) {
            const box = $('#promptsContainer');
            if (!box || !box.parentNode) return null;
            rail = document.createElement('nav');
            rail.id = 'lwRail';
            rail.className = 'lw-rail';
            rail.setAttribute('aria-label', 'Collections');
            box.parentNode.insertBefore(rail, box);
            rail.addEventListener('click', e => {
                const b = e.target.closest('[data-lw-cat]');
                if (!b) return;
                const v = b.dataset.lwCat;
                const x = ctx();
                const on = x.state.filterPill && x.state.filterPill.type === 'category' && x.state.filterPill.value === v;
                vt(() => { if (!v || on) x.clearFilterPill(); else x.setFilterPill({ type: 'category', value: v }); });
            });
        }
        return rail;
    }

    function renderRail() {
        const c = ctx();
        const rail = ensureRail();
        if (!rail) return;
        const show = isDesk() && c.state.view === 'library' && !c.state.search.trim();
        rail.hidden = !show;
        if (!show) return;
        const d = railData();
        const pill = c.state.filterPill;
        const active = pill && pill.type === 'category' ? pill.value : '';
        const total = c.state.prompts.length;
        rail.innerHTML = '<span class="lw-ink" aria-hidden="true"></span>' +
            `<button type="button" class="lw-chip${active ? '' : ' is-on'}" data-lw-cat="" aria-pressed="${active ? 'false' : 'true'}"><span class="lw-chip-name">All</span><span class="lw-chip-n">${total}</span></button>` +
            d.cats.map(k => `<button type="button" class="lw-chip${k.value === active ? ' is-on' : ''}" data-lw-cat="${esc(k.value)}" aria-pressed="${k.value === active}" style="--ch:${hue(k.value)}"><i class="lw-dot"></i><span class="lw-chip-name">${esc(k.value)}</span><span class="lw-chip-n">${k.count}</span></button>`).join('') +
            (d.more ? `<span class="lw-more" title="Use the sidebar for the other ${d.more} categories">+${d.more} more</span>` : '');
        moveInk(rail, false);
    }

    // The ink is one pill that slides to the chip that is on, so the change reads as one movement.
    function moveInk(rail, animate) {
        const ink = $('.lw-ink', rail), on = $('.lw-chip.is-on', rail);
        if (!ink || !on) return;
        const prev = rail._inkX;
        const x = on.offsetLeft, w = on.offsetWidth;
        if (!animate || prev == null || reduced()) ink.style.transition = 'none';
        else ink.style.transition = '';
        if (prev != null && animate) { ink.style.transform = `translateX(${prev.x}px)`; ink.style.width = prev.w + 'px'; void ink.offsetWidth; ink.style.transition = ''; }
        ink.style.transform = `translateX(${x}px)`;
        ink.style.width = w + 'px';
        rail._inkX = { x, w };
    }

    /* ---------- cards ---------- */
    function decorate(container) {
        $$('.prompt-card', container).forEach(card => {
            const cat = card.dataset.cat;
            if (cat && !card.style.getPropertyValue('--ch')) card.style.setProperty('--ch', hue(cat));
        });
    }

    function afterRender(container) {
        container = container || $('#promptsContainer');
        if (!container) return;
        const c = ctx();
        container.classList.toggle('has-focus', !!(c && c.state.detailId));
        decorate(container);
        renderRail();
        if (document.startViewTransition) nameCards();
    }

    /* ---------- focus, detail dock, copy feedback ---------- */
    // keep the detail panel below the header so New prompt, search and the toggles stay reachable
    function syncHeader() {
        const h = $('#contentHeader');
        if (h) document.documentElement.style.setProperty('--lw-hdr', h.offsetHeight + 'px');
    }
    (function () {
        const h = document.getElementById('contentHeader');
        if (h && window.ResizeObserver) new ResizeObserver(syncHeader).observe(h);
        window.addEventListener('resize', syncHeader);
        syncHeader();
    })();

    function detailChanged(open) {
        syncHeader();
        const was = document.body.classList.contains('detail-open');
        if (was === open) return;
        vt(() => document.body.classList.toggle('detail-open', open));
    }

    function focusCard(id) {
        const box = $('#promptsContainer');
        if (!box) return;
        box.classList.add('has-focus');
        const card = $(`.prompt-card[data-id="${id}"]`, box);
        if (card && isDesk()) card.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
    }

    function blurCards() {
        const box = $('#promptsContainer');
        if (box) box.classList.remove('has-focus');
    }

    function flash(id) {
        const card = $(`.prompt-card[data-id="${id}"]`);
        if (!card) return;
        card.classList.remove('lw-copied');
        void card.offsetWidth;
        card.classList.add('lw-copied');
        setTimeout(() => card.classList.remove('lw-copied'), 1400);
    }

    /* ---------- keyboard: arrows move between cards by position ---------- */
    document.addEventListener('keydown', e => {
        const card = e.target && e.target.closest && e.target.closest('#promptsContainer .prompt-card');
        if (!card || e.target !== card) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); return; }
        const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!dir || e.altKey || e.ctrlKey || e.metaKey) return;
        const cards = $$('#promptsContainer .prompt-card');
        const r = card.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        let best = null, bestScore = Infinity;
        cards.forEach(o => {
            if (o === card) return;
            const q = o.getBoundingClientRect();
            const dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
            const along = dx * dir[0] + dy * dir[1];
            if (along <= 4) return;
            const across = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
            const score = along + across * 2.5;
            if (score < bestScore) { bestScore = score; best = o; }
        });
        if (best) { e.preventDefault(); best.focus(); best.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); }
    });

    window.addEventListener('resize', () => { const r = $('#lwRail'); if (r && !r.hidden) moveInk(r, false); });

    window.PL_LW = { afterRender, vt, hue, detailChanged, focusCard, blurCards, flash };
    // app.js may have drawn the library before this file arrived.
    if (ctx()) afterRender();
})();
