/* Guided paths and "send my prompt there".
   PL_carry: puts the prompt you have open into the first text box of a workspace, without overwriting text already there.
   PL_paths: a few ready made routes through existing workspaces. A slim bar (#gpBar) carries your working prompt from step to step.
   Nothing here is saved. No schema change, no AI call. Opened from the workspace picker (workspace-picker.js).
   Exposes window.PL_carry, window.PL_paths, window.__gp (tests). Every id and class is prefixed gp. */
(function () {
    'use strict';
    const P = () => window.PLWS;
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ms = n => '<span class="material-symbols-outlined" aria-hidden="true">' + esc(n) + '</span>';
    const toast = (m, k) => { if (typeof window.PL_toast === 'function') { try { window.PL_toast(m, k || 'info'); } catch (e) { /* toast is optional */ } } };
    const words = t => (String(t || '').trim().match(/\S+/g) || []).length;
    const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || typeof Element.prototype.animate !== 'function';

    /* ---------- which workspaces can take a prompt, and where the working text sits ---------- */
    // in: the box a prompt goes into. out: where a finished result shows (read only). hint: text inside out that means "no result yet".
    const ADAPT = {
        openFillWorkspace: { in: '#qfSource' },
        openAuditWorkspace: { in: '#audInput' },
        openOptimizerWorkspace: { in: '#optPromptInput', out: '#optOutput', none: '.hint' },
        openRewriteWorkspace: { in: '#rwInput', out: '#rwText' },
        openCostWorkspace: { in: '#costInput' },
        openXrayWorkspace: { in: '#xrayInput' },
        openDiffWorkspace: { in: '#diffInputA' },
        openSpliceWorkspace: { in: '#splInputA' },
        openCompareWorkspace: { in: '#mcPromptInput' },
        openGauntletWorkspace: { in: '#gauntBuiltInput' },
        openBatchWorkspace: { in: '#brSource' },
        openGenWorkspace: { out: '#genOutput', none: '.hint' }
    };
    const nameOf = id => { const w = P() && P().get(id); return w ? w.name : 'That workspace'; };

    const carry = {
        can(id) { return !!(ADAPT[id] && ADAPT[id].in); },
        // The prompt open in the right hand panel, or null.
        openPrompt() {
            try {
                const p = typeof window.PL_openPrompt === 'function' ? window.PL_openPrompt() : null;
                return p && typeof p.content === 'string' && p.content.trim() ? { id: p.id, title: p.title || 'Untitled', content: p.content } : null;
            } catch (e) { return null; }
        },
        // Fills the workspace's prompt box. Returns 'filled', 'same', 'kept' (text already there) or 'none' (no such box).
        deliver(id, text) {
            const a = ADAPT[id], el = a && a.in ? document.querySelector(a.in) : null;
            if (!el) return 'none';
            const now = String(el.value || '').trim(), next = String(text || '').trim();
            if (now && now === next) return 'same';
            if (now) return 'kept';
            el.value = text;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
            return 'filled';
        },
        // The text a person is working on in a workspace: its finished result if there is one, else the prompt box.
        read(id) {
            const a = ADAPT[id];
            if (!a) return '';
            if (a.out) {
                const o = document.querySelector(a.out);
                if (o && !(a.none && o.querySelector(a.none))) { const t = (o.innerText || o.textContent || '').trim(); if (t) return t; }
            }
            const i = a.in ? document.querySelector(a.in) : null;
            return i ? String(i.value || '').trim() : '';
        },
        // Tell the person what happened, in one line.
        say(id, result) {
            if (result === 'filled') toast('Your prompt is in ' + nameOf(id), 'success');
            else if (result === 'kept') toast(nameOf(id) + ' already has text, so I left it as it is', 'info');
        }
    };

    /* ---------- the paths ---------- */
    // start: 'prompt' carries the open prompt in, 'idea' begins from a plain description. mode: Rewrite tab to open on.
    const PATHS = [
        { id: 'idea', icon: 'lightbulb', name: 'Turn a rough idea into a finished prompt', start: 'idea', steps: [
            { ws: 'openGenWorkspace', label: 'Draft', why: 'Describe the task and let it draft a prompt.' },
            { ws: 'openOptimizerWorkspace', label: 'Sharpen', why: 'Tighten the draft and see how it scores.' },
            { ws: 'openAuditWorkspace', label: 'Check', why: 'Find the weak spots before you rely on it.' },
            { ws: 'openFillWorkspace', label: 'Fill in', why: 'Fill the blanks and copy the finished prompt.' }] },
        { id: 'check', icon: 'fact_check', name: 'Check a prompt before you use it', start: 'prompt', steps: [
            { ws: 'openAuditWorkspace', label: 'Score', why: 'A rubric score with the weak spots named.' },
            { ws: 'openXrayWorkspace', label: 'Inspect', why: 'See how it is built: role, task, rules.' },
            { ws: 'openCostWorkspace', label: 'Cost', why: 'What it will cost to run.' }] },
        { id: 'shorter', icon: 'compress', name: 'Make a prompt shorter and cheaper', start: 'prompt', steps: [
            { ws: 'openRewriteWorkspace', mode: 'shorten', label: 'Shorten', why: 'Same behaviour with fewer words.' },
            { ws: 'openDiffWorkspace', label: 'Compare', why: 'Check nothing important was lost.' },
            { ws: 'openCostWorkspace', label: 'Cost', why: 'See what the shorter version saves.' }] },
        { id: 'anyai', icon: 'compare_arrows', name: 'Make a prompt work on another AI', start: 'prompt', steps: [
            { ws: 'openRewriteWorkspace', mode: 'adapt', label: 'Adapt', why: 'Rewrite it for another provider\u2019s habits.' },
            { ws: 'openCompareWorkspace', label: 'Compare', why: 'Run it on more than one AI and compare.' }] }
    ];
    const pathById = id => PATHS.find(p => p.id === id) || null;
    const usable = p => p.steps.every(s => P() && P().get(s.ws));

    let run = null;   // { path, i, text, title, note }
    let bar = null;

    function open(ws, mode) {
        if (!P()) return false;
        if (P().current() === ws) return true;
        try { if (mode && window.PL_rewrite && typeof window.PL_rewrite.hint === 'function') window.PL_rewrite.hint(mode); } catch (e) { /* the tab is a convenience */ }
        try { return P().open(ws); } catch (e) { console.warn('Guided path open failed', e); return false; }
    }

    function shut(ws) {
        const w = P() && P().get(ws), el = w && w.root ? document.querySelector(w.root) : null;
        if (el && el.classList.contains('open')) el.classList.remove('open');
    }
    // Moves to step i. dir (+1 or -1) says which way to look for the next usable step if one is locked.
    function goTo(i, dir) {
        if (!run) return;
        const steps = run.path.steps;
        if (i < 0 || i >= steps.length) return;
        // Take the text from the step being left before anything closes.
        const cur = steps[run.i], here = P() && P().current();
        if (here && cur && here === cur.ws) { const t = carry.read(cur.ws); if (t) run.text = t; }
        const s = steps[i];
        const ok = open(s.ws, s.mode);
        if (!ok) {
            toast(nameOf(s.ws) + ' needs the licence, so that step was skipped', 'warning');
            const j = i + (dir || 1);
            if (j >= 0 && j < steps.length) { run.i = i; goTo(j, dir || 1); } else { run.i = i; render(); }
            return;
        }
        // The step being left closes, so going back never shows a stale screen on top.
        if (cur && cur.ws !== s.ws) shut(cur.ws);
        run.i = i;
        run.note = '';
        if (run.text && carry.can(s.ws)) {
            const r = carry.deliver(s.ws, run.text);
            if (r === 'kept') { run.note = 'It already had text, so your prompt was not put in.'; carry.say(s.ws, r); }
        } else if (!carry.can(s.ws) && ADAPT[s.ws]) {
            run.note = 'Describe the task here. Its result carries on.';
        } else if (!run.text) {
            run.note = 'Paste a prompt, or use the library menu in this tool.';
        }
        render();
    }

    function start(id, opts) {
        const path = pathById(id);
        if (!path || !usable(path)) return false;
        opts = opts || {};
        const vp = path.start === 'prompt' ? (opts.prompt || carry.openPrompt()) : null;
        run = { path, i: -1, text: vp ? vp.content : '', title: vp ? vp.title : '', note: '' };
        ensureBar();
        // Step one: nothing to read from yet, so go straight in.
        const s = path.steps[0];
        if (!open(s.ws, s.mode)) { toast(nameOf(s.ws) + ' needs the licence, so this path cannot start', 'warning'); run = null; render(); return false; }
        run.i = 0;
        if (run.text && carry.can(s.ws)) { const r0 = carry.deliver(s.ws, run.text); if (r0 === 'kept') carry.say(s.ws, r0); }
        else run.note = !carry.can(s.ws) && ADAPT[s.ws] ? 'Describe the task here. Its result carries on.' : 'Paste a prompt, or use the library menu in this tool.';
        render();
        return true;
    }
    function leave() {
        run = null;
        if (!bar) return;
        const b = bar;
        document.body.classList.remove('gp-on');
        if (calm()) { b.hidden = true; return; }
        const a = b.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(12px)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' });
        a.onfinish = a.oncancel = () => { if (!run) b.hidden = true; try { a.cancel(); } catch (e) { /* done */ } };
    }

    /* ---------- the bar ---------- */
    function ensureBar() {
        if (bar && bar.isConnected) return bar;
        bar = document.createElement('div');
        bar.id = 'gpBar';
        bar.hidden = true;
        bar.setAttribute('role', 'region');
        bar.setAttribute('aria-label', 'Guided path');
        bar.addEventListener('click', onClick);
        document.body.appendChild(bar);
        return bar;
    }
    function hide() { if (bar) bar.hidden = true; document.body.classList.remove('gp-on'); }
    function render() {
        ensureBar();
        if (!run) { hide(); return; }
        const wasHidden = bar.hidden;
        const steps = run.path.steps, n = steps.length, s = steps[run.i] || steps[0];
        const last = run.i >= n - 1;
        const nextLabel = last ? 'Finish' : steps[run.i + 1].label;
        bar.innerHTML =
            '<div class="gp-head">' + ms(run.path.icon) +
                '<div class="gp-title"><span class="gp-path">' + esc(run.path.name) + '</span>' +
                '<span class="gp-why" id="gpWhy">Step ' + (run.i + 1) + ' of ' + n + '. ' + esc(s.why) + (run.note ? ' ' + esc(run.note) : '') + '</span></div>' +
                '<button type="button" class="gp-leave" data-gp="leave" aria-label="Leave this path" title="Leave this path">' + ms('close') + '</button></div>' +
            '<div class="gp-row"><ol class="gp-steps" aria-label="Steps">' + steps.map((st, i) =>
                '<li><button type="button" class="gp-step' + (i === run.i ? ' on' : '') + (i < run.i ? ' done' : '') + '" data-gp="go" data-i="' + i + '"' + (i === run.i ? ' aria-current="step"' : '') + '>' +
                '<span class="gp-num">' + (i < run.i ? ms('check') : (i + 1)) + '</span><span class="gp-lab">' + esc(st.label) + '</span></button></li>').join('') + '</ol>' +
                '<div class="gp-go">' + (run.text ? '<span class="gp-carry" title="The prompt being carried along">' + ms('description') + esc(run.title ? (run.title.length > 22 ? run.title.slice(0, 21).trim() + '\u2026' : run.title) : 'Your prompt') + ' \u00b7 ' + words(run.text) + ' words</span>' : '') +
                '<button type="button" class="gp-btn" data-gp="back"' + (run.i === 0 ? ' disabled' : '') + '>' + ms('arrow_back') + 'Back</button>' +
                '<button type="button" class="gp-btn primary" data-gp="next">' + (last ? ms('check') + 'Finish' : 'Next: ' + esc(nextLabel) + ms('arrow_forward')) + '</button></div></div>';
        bar.hidden = false;
        document.body.classList.add('gp-on');
        document.documentElement.style.setProperty('--gp-h', bar.offsetHeight + 'px');
        if (wasHidden && !calm()) bar.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    }
    function onClick(e) {
        const t = e.target.closest('[data-gp]');
        if (!t || !run) return;
        const act = t.dataset.gp;
        if (act === 'leave') { leave(); return; }
        if (act === 'back') { goTo(run.i - 1, -1); return; }
        if (act === 'next') {
            if (run.i >= run.path.steps.length - 1) {
                leave();
                toast('Path finished. The last tool is still open for you to copy or save.', 'success');
                return;
            }
            goTo(run.i + 1, 1); return;
        }
        if (act === 'go') { const i = +t.dataset.i; if (i === run.i && P() && P().current() === run.path.steps[i].ws) return; goTo(i, i < run.i ? -1 : 1); }
    }

    window.PL_carry = carry;
    window.PL_paths = { list() { return PATHS.filter(usable); }, get: pathById, start, leave, active() { return run ? { id: run.path.id, step: run.i, text: run.text } : null; } };
    window.__gp = { ADAPT, PATHS, carry, state: () => run };
})();
