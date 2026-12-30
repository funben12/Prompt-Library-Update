/* Living colour: gives both sidebars the colour of the open prompt, and owns their motion.
   app.js calls PL_LC.open(prompt) and PL_LC.close(). Styles are in living-colour.css.
   Only transform and opacity move, and --lc is set on the two sidebars, not the page, so large libraries stay quick. */
(function () {
    'use strict';

    const BASE_HUE = 277;
    const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
    const $ = s => document.querySelector(s);
    const $$ = s => Array.from(document.querySelectorAll(s));
    const still = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const side = $('#sidebar'), panel = $('#detailPanel');
    if (!side || !panel) return;

    let hue = BASE_HUE, shownId = null;

    function setHue(h) {
        hue = h;
        side.style.setProperty('--lc', h);
        panel.style.setProperty('--lc', h);
    }

    // The new colour arrives from the card side: the old one stays on top and shrinks away to the right
    function wipe(old) {
        [$('#detailPanel .detail-header'), $('#detailPanel .detail-tabs'), $('#detailPanel .use-hero')].forEach(el => {
            if (!el) return;
            el.querySelectorAll(':scope > .lc-wipe').forEach(w => w.remove());
            const w = document.createElement('i');
            w.className = 'lc-wipe';
            w.style.background = old;
            el.prepend(w);
            const a = w.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 300, easing: EASE, fill: 'forwards' });
            a.onfinish = a.oncancel = () => w.remove();
        });
    }

    // Title first, then the first few blanks just after it
    function settle() {
        [$('#detailTitle'), $('#detailDesc')].concat($$('#variableFields .var-field')).slice(0, 7).forEach((el, i) => {
            if (el) el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
                { duration: 220, delay: i * 25, easing: EASE, fill: 'backwards' });
        });
    }

    function open(p) {
        const cat = (p.categories || []).filter(Boolean)[0];
        const next = cat && window.PL_LW ? window.PL_LW.hue(cat) : BASE_HUE;
        const wasOpen = panel.classList.contains('open');
        const switched = wasOpen && p.id !== shownId && !still();
        const old = switched && next !== hue ? getComputedStyle($('#detailPanel .detail-header')).backgroundColor : null;
        setHue(next);
        if (old) wipe(old);
        if (switched) settle();
        shownId = p.id;
        filled = filledNames();
        light(null);
    }

    function close() { shownId = null; setHue(BASE_HUE); }

    /* ---------- left: the marker glides and stretches between items ---------- */
    const nav = side.querySelector('.nav-section[aria-label="Main"]');
    const glide = document.createElement('span');
    glide.className = 'lc-glide';
    glide.setAttribute('aria-hidden', 'true');
    if (nav) nav.prepend(glide);
    let y = null;

    function place() {
        const on = nav.querySelector('.nav-item.active');
        glide.hidden = !on;
        if (!on) { y = null; return; }
        const to = on.offsetTop, h = on.offsetHeight;
        if (h) glide.style.height = h + 'px';
        if (to === y) return;
        glide.style.transform = `translateY(${to}px)`;
        if (y !== null && !still()) glide.animate([
            { transform: `translateY(${y}px)` },
            { transform: `translateY(${(y + to) / 2}px) scaleY(1.2)`, offset: 0.4 },
            { transform: `translateY(${to}px)` }], { duration: 240, easing: EASE });
        y = to;
    }
    if (nav) {
        new MutationObserver(place).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
        if (window.ResizeObserver) new ResizeObserver(place).observe(nav);
        place();
    }

    /* ---------- right: the result follows the blank being edited ---------- */
    let filled = new Set();
    const box = () => $('#varPreviewBox');
    const marks = () => $$('#varPreviewBox [data-v]');
    const nameOf = t => { const f = t && t.closest && t.closest('.var-field'); return f ? f.dataset.varfield : null; };
    function filledNames() { return new Set(marks().filter(m => m.classList.contains('var-preview-slot')).map(m => m.dataset.v)); }

    function light(name) {
        let first = null;
        marks().forEach(m => {
            const on = name != null && m.dataset.v === name;
            m.classList.toggle('lc-on', on);
            if (on && !first) first = m;
        });
        const b = box();
        if (!first || !b) return;
        // Bring the word into the strip when it sits outside it
        const r = first.getBoundingClientRect(), q = b.getBoundingClientRect();
        if (r.top < q.top || r.bottom > q.top + Math.min(q.height, 26)) b.scrollTop += r.top - q.top - 3;
    }

    function landed(name) {
        const now = filledNames();
        if (now.has(name) && !filled.has(name) && !still()) {
            marks().filter(m => m.dataset.v === name).slice(0, 4).forEach(m => {
                m.style.display = 'inline-block';
                const a = m.animate([{ transform: 'translateY(5px) scale(0.92)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: EASE });
                a.onfinish = () => { m.style.display = ''; };
            });
        }
        filled = now;
    }

    // Runs after app.js has redrawn the result for this input
    function changed(e) {
        const name = nameOf(e.target);
        if (name == null || !e.target.closest('#variableFields')) return;
        light(name);
        landed(name);
    }
    panel.addEventListener('focusin', e => { if (e.target.closest('#variableFields')) light(nameOf(e.target)); });
    panel.addEventListener('focusout', e => { if (!e.relatedTarget || nameOf(e.relatedTarget) == null) light(null); });
    panel.addEventListener('input', changed);
    panel.addEventListener('change', changed);

    window.PL_LC = { open, close };
    if (window.PL_ctx && window.PL_ctx.state.detailId) setHue(hue);
})();
