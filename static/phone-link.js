// PHONE LINK -- runs only on a phone or tablet that opened the library from the computer.
// Shows a plain message when the computer stops answering, and a one-time Add to Home Screen tip.
(function () {
    'use strict';
    var h = location.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1') return;

    var root = null, misses = 0, shown = '', timer = null, busy = false;
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function el(tag, cls, html) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (html != null) n.innerHTML = html;
        return n;
    }

    function ensureRoot() {
        if (root) return root;
        root = el('div', 'plk-away');
        root.setAttribute('role', 'alertdialog');
        root.setAttribute('aria-live', 'polite');
        root.hidden = true;
        document.body.appendChild(root);
        return root;
    }

    function show(kind) {
        if (shown === kind) return;
        shown = kind;
        var r = ensureRoot();
        var gone = kind === 'unpaired';
        r.innerHTML =
            '<div class="plk-away-box">' +
            '<span class="material-symbols-outlined plk-away-ic" aria-hidden="true">' + (gone ? 'link_off' : 'desktop_access_disabled') + '</span>' +
            '<h2>' + (gone ? 'This phone is no longer connected' : 'Your computer is not answering') + '</h2>' +
            '<p>' + (gone
                ? 'Scan the code on your computer again to reconnect. Your prompts are still safe there.'
                : 'Check that it is switched on and awake, on the same Wi-Fi, with Prompt Library open. Everything you saved before is safe on your computer.') + '</p>' +
            (gone ? '' : '<p class="plk-away-wait"><span class="plk-dot" aria-hidden="true"></span>Checking again every few seconds</p>' +
                '<button type="button" class="btn btn-accent plk-retry">Try again now</button>') +
            '</div>';
        var b = r.querySelector('.plk-retry');
        if (b) b.onclick = function () { check(true); };
        r.hidden = false;
        r.classList.remove('plk-leave');
        void r.offsetWidth;
        r.classList.add('plk-in');
    }

    function hide() {
        if (!shown || !root) return;
        var was = shown;
        shown = '';
        root.classList.remove('plk-in');
        if (calm) { root.hidden = true; } else {
            root.classList.add('plk-leave');
            setTimeout(function () { if (!shown) root.hidden = true; }, 180);
        }
        if (was === 'away' && window.PL_toast) window.PL_toast('Back online');
    }

    function check(now) {
        if (busy) return;
        busy = true;
        var ctl = window.AbortController ? new AbortController() : null;
        var t = setTimeout(function () { if (ctl) ctl.abort(); }, 3000);
        fetch('/phone/ping?_=' + Date.now(), { cache: 'no-store', credentials: 'same-origin', signal: ctl ? ctl.signal : undefined })
            .then(function (r) {
                if (r.status === 403) { misses = 0; show('unpaired'); return; }
                if (r.ok) { misses = 0; hide(); return; }
                throw new Error('bad');
            })
            .catch(function () { misses += 1; if (misses >= 2 || now) show('away'); })
            .then(function () { clearTimeout(t); busy = false; });
    }

    function loop() {
        clearTimeout(timer);
        timer = setTimeout(function () { if (!document.hidden) check(false); loop(); }, shown === 'away' ? 4000 : 8000);
    }

    // One-time tip on how to keep the library on the Home Screen
    function homeTip() {
        var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;
        if (standalone) return;
        try { if (localStorage.getItem('plp.homeTip')) return; } catch (e) { return; }
        var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        var tip = el('div', 'plk-tip');
        tip.setAttribute('role', 'region');
        tip.setAttribute('aria-label', 'Add to Home Screen');
        tip.innerHTML =
            '<span class="material-symbols-outlined plk-tip-ic" aria-hidden="true">add_to_home_screen</span>' +
            '<div class="plk-tip-text"><strong>Keep it on your Home Screen</strong>' +
            '<span>' + (ios ? 'Tap Share, then Add to Home Screen.' : 'Tap the menu, then Add to Home screen.') + '</span></div>' +
            '<button type="button" class="plk-tip-x" aria-label="Dismiss"><span class="material-symbols-outlined">close</span></button>';
        tip.querySelector('.plk-tip-x').onclick = function () {
            try { localStorage.setItem('plp.homeTip', '1'); } catch (e) {}
            tip.classList.add('plk-tip-out');
            setTimeout(function () { tip.remove(); }, calm ? 0 : 180);
        };
        document.body.appendChild(tip);
    }

    function start() {
        check(false);
        loop();
        setTimeout(homeTip, 2500);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) check(false); });
        window.addEventListener('online', function () { check(false); });
        window.addEventListener('offline', function () { show('away'); });
    }

    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
