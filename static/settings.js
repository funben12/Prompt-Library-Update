/* Settings: one page for the AI provider, appearance, licence, library data, phone and help.
   The controls live in #settingsWorkspace in index.html with their original ids, so app.js still wires them.
   Public: window.openSettingsWorkspace(section), window.PL_closeSettings(). Test hook: window.__st.
   Fires 'pl:settings-section' (detail: section id) whenever a section is shown. */
(function () {
    'use strict';
    const KEY = 'pl.settingsSection';
    const SECTIONS = ['ai', 'look', 'licence', 'data', 'phone', 'help'];
    const $ = (s, r) => (r || document).querySelector(s);
    const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
    let root, nav, tabs, panes, btn, current = '', hadActive = null;

    function saved() {
        try { const v = localStorage.getItem(KEY); return SECTIONS.includes(v) ? v : 'ai'; } catch (e) { return 'ai'; }
    }
    function isOpen() { return !!root && root.classList.contains('open'); }

    // The mark follows the selected tab, so it needs the tab's position inside the nav.
    function moveMark(tab) {
        if (!tab || !nav) return;
        nav.style.setProperty('--st-y', tab.offsetTop + 'px');
        nav.style.setProperty('--st-h', tab.offsetHeight + 'px');
    }

    function show(name, animate) {
        if (!SECTIONS.includes(name)) name = 'ai';
        tabs.forEach(t => {
            const on = t.dataset.st === name;
            t.setAttribute('aria-selected', on ? 'true' : 'false');
            t.tabIndex = on ? 0 : -1;
            if (on) moveMark(t);
        });
        panes.forEach(p => {
            const on = p.id === 'stPane-' + name;
            p.hidden = !on;
            p.classList.remove('st-enter');
            if (on && animate) {
                // Children rise one after another, capped so long forms do not drag.
                Array.from(p.children).forEach((c, i) => c.style.setProperty('--st-i', Math.min(i, 6)));
                void p.offsetWidth;
                p.classList.add('st-enter');
            }
        });
        const changed = name !== current;
        current = name;
        try { localStorage.setItem(KEY, name); } catch (e) { /* ignore */ }
        if (changed || animate) document.dispatchEvent(new CustomEvent('pl:settings-section', { detail: name }));
    }

    function open(name) {
        if (!root) return;
        const first = !isOpen();
        if (first) {
            // The page replaces the view, so no sidebar row should claim to be current.
            const a = $('#sidebar .nav-item[data-view].active');
            hadActive = a ? a.dataset.view : null;
            if (a) a.classList.remove('active');
        }
        root.classList.add('open');
        show(name || saved(), true);
        if (btn) btn.setAttribute('aria-current', 'page');
        // The mark needs real sizes, which only exist once the page is displayed.
        if (first) requestAnimationFrame(() => moveMark($('.st-tab[aria-selected="true"]', root)));
        const t = $('.st-tab[aria-selected="true"]', root);
        if (t) t.focus({ preventScroll: true });
    }

    function close() {
        if (!isOpen()) return;
        root.classList.remove('open');
        if (btn) btn.removeAttribute('aria-current');
        if (hadActive) {
            const a = $('#sidebar .nav-item[data-view="' + hadActive + '"]');
            if (a && !$('#sidebar .nav-item[data-view].active')) a.classList.add('active');
        }
        hadActive = null;
    }

    // Anything else that closes the page (another view, a workspace) also clears the sidebar row.
    function syncButton() {
        if (!btn) return;
        if (isOpen()) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    }

    function busy() {
        return !!document.querySelector('.modal-overlay.active, .modal-overlay.open, [id$="Workspace"].open:not(#settingsWorkspace), #workspacePicker.open');
    }

    // Saves every old Playground session to one JSON file. Read-only: the database rows stay.
    async function exportPlaygroundSessions() {
        const toastIt = (msg, kind) => { if (typeof window.PL_toast === 'function') window.PL_toast(msg, kind); };
        try {
            const list = await (await fetch('/api/playground/sessions')).json();
            if (!Array.isArray(list) || !list.length) { toastIt('No Playground sessions to export', 'warning'); return; }
            const sessions = [];
            for (const s of list) {
                const r = await fetch('/api/playground/sessions/' + s.id);
                if (r.ok) sessions.push(await r.json());
            }
            const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), sessions }, null, 2)], { type: 'application/json' });
            if (typeof window.PL_saveBlob === 'function') window.PL_saveBlob(blob, 'playground-sessions.json', 'Playground sessions exported');
        } catch (e) { toastIt('Export failed: ' + e.message, 'error'); }
    }

    function init() {
        root = document.getElementById('settingsWorkspace');
        if (!root) return;
        btn = document.getElementById('settingsBtn');
        nav = $('.st-nav', root);
        tabs = $$('.st-tab', root);
        panes = $$('.st-pane', root);

        if (btn) btn.addEventListener('click', () => { if (isOpen()) close(); else open(); });
        $('#settingsCloseBtn', root).addEventListener('click', close);
        nav.addEventListener('click', e => {
            const t = e.target.closest('.st-tab');
            if (t) show(t.dataset.st, true);
        });
        nav.addEventListener('keydown', e => {
            const t = e.target.closest('.st-tab');
            if (!t) return;
            const i = tabs.indexOf(t);
            let n = -1;
            if (e.key === 'ArrowDown' || e.key === 'ArrowRight') n = (i + 1) % tabs.length;
            else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') n = (i + tabs.length - 1) % tabs.length;
            else if (e.key === 'Home') n = 0;
            else if (e.key === 'End') n = tabs.length - 1;
            if (n < 0) return;
            e.preventDefault();
            show(tabs[n].dataset.st, true);
            tabs[n].focus();
        });

        // Rows that open another part of the app
        const go = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', () => { if (typeof window[fn] === 'function') window[fn](); }); };
        go('stAnalyticsBtn', 'PL_openAnalytics');
        const bk = document.getElementById('stBackupBtn');
        if (bk) bk.addEventListener('click', () => { if (typeof window.openBackupWorkspace === 'function') window.openBackupWorkspace(); });
        const pgx = document.getElementById('stPlaygroundExportBtn');
        if (pgx) pgx.addEventListener('click', exportPlaygroundSessions);

        // Going anywhere through the sidebar leaves Settings.
        const sb = document.getElementById('sidebar');
        if (sb) sb.addEventListener('click', e => { if (isOpen() && !e.target.closest('#settingsBtn')) close(); }, true);

        document.addEventListener('keydown', e => {
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === ',') {
                if (document.getElementById('activationGate') && !document.getElementById('activationGate').hidden) return;
                if (busy()) return;
                e.preventDefault();
                if (isOpen()) close(); else open();
                return;
            }
            if (e.key === 'Escape' && isOpen() && !e.defaultPrevented && !busy()) { e.preventDefault(); close(); }
        });

        new MutationObserver(syncButton).observe(root, { attributes: true, attributeFilter: ['class'] });
        window.addEventListener('resize', () => { if (isOpen()) moveMark($('.st-tab[aria-selected="true"]', root)); });
        show(saved(), false);
        syncButton();
    }

    window.openSettingsWorkspace = open;
    window.PL_closeSettings = close;
    Object.defineProperty(window, '__st', { configurable: true, get: () => ({ open, close, show, isOpen, section: () => current }) });

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
})();
