// PHONE LINK -- runs only on a phone or tablet that opened the library from the computer.
// Shows a plain message when the computer stops answering, and a one-time Add to Home Screen tip.
(function () {
    'use strict';
    var h = location.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1') return;

    // Turns on the phone layout in phone-link.css
    document.documentElement.classList.add('plk-remote');

    // Browsers hide the clipboard on a plain http address, so stand in for it
    if (!navigator.clipboard) {
        var writeText = function (text) {
            return new Promise(function (resolve, reject) {
                var ta = el('textarea');
                ta.value = text;
                ta.readOnly = true;
                ta.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px';
                document.body.appendChild(ta);
                ta.focus({ preventScroll: true });
                ta.setSelectionRange(0, ta.value.length);
                var ok = document.execCommand('copy');
                ta.remove();
                if (ok) resolve(); else reject(new Error('copy refused'));
            });
        };
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: writeText } });
    }

    // Thumb bar: each button presses a control the library already has
    var TABS = [
        ['library', 'menu_book', 'Library', '.nav-item[data-view="library"]'],
        ['favorites', 'star', 'Favourites', '.nav-item[data-view="favorites"]'],
        ['new', 'add', 'New', '#newPromptBtn'],
        ['menu', 'menu', 'Menu', '#sidebarToggleBtn']
    ];
    function tabBar() {
        var bar = el('nav', 'plk-bar');
        bar.setAttribute('aria-label', 'Phone');
        TABS.forEach(function (t) {
            var b = el('button', 'plk-tab plk-tab-' + t[0],
                '<span class="material-symbols-outlined" aria-hidden="true">' + t[1] + '</span><span>' + t[2] + '</span>');
            b.type = 'button';
            b.onclick = function (e) {
                e.stopPropagation();
                var target = document.querySelector(t[3]);
                if (target) target.click();
            };
            bar.appendChild(b);
        });
        document.body.appendChild(bar);
        var items = document.querySelectorAll('.nav-item[data-view="library"], .nav-item[data-view="favorites"]');
        function paint() {
            ['library', 'favorites'].forEach(function (v) {
                var nav = document.querySelector('.nav-item[data-view="' + v + '"]');
                var on = !!nav && nav.classList.contains('active');
                var tab = bar.querySelector('.plk-tab-' + v);
                tab.classList.toggle('is-on', on);
                if (on) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
            });
        }
        var watch = new MutationObserver(paint);
        items.forEach(function (n) { watch.observe(n, { attributes: true, attributeFilter: ['class'] }); });
        paint();
    }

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
        tabBar();
        // iPhone names the Home Screen icon from this tag, so give each place its own name
        fetch('/phone.webmanifest', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (m) {
            var meta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
            if (meta && m.short_name) meta.content = m.short_name;
        }).catch(function () {});
        check(false);
        loop();
        setTimeout(homeTip, 2500);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) check(false); });
        window.addEventListener('online', function () { check(false); });
        window.addEventListener('offline', function () { show('away'); });
    }

    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
