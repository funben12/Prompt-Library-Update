/* Prompt Components, simple view: a shop (1), your steps (2) and the live prompt (3).
   It reads and writes the same block list as the free canvas, through window.PL_pcw. */
(function boot() {
    'use strict';
    var ws = document.getElementById('componentsWorkspace');
    // wait for app.js to publish the bridge
    if (!ws || !window.PL_pcw) {
        if ((boot.tries = (boot.tries || 0) + 1) < 200) setTimeout(boot, 100);
        return;
    }
    if (window.__pcsLoaded) return;
    window.__pcsLoaded = true;

    var MODE_KEY = 'pl_pcw_mode';
    var SUB_SIMPLE = 'Build a prompt from ready-made parts. Fill in the blanks when you use it.';
    var ESSENTIALS = ['Role', 'Context', 'Task', 'Goal', 'Scope', 'Audience', 'Tone', 'Constraints', 'Output Format', 'Examples', 'Step-by-step', 'Success Criteria'];
    var RECIPES = [
        { name: 'Get something done', icon: 'task_alt', parts: ['Role', 'Task', 'Constraints', 'Output Format'] },
        { name: 'Explain something', icon: 'school', parts: ['Role', 'Audience', 'Task', 'Tone'] },
        { name: 'Think it through', icon: 'psychology', parts: ['Context', 'Task', 'Step-by-step', 'Success Criteria'] }
    ];
    var PAGE = 36;

    var view = { mode: 'home', cat: '', q: '', page: 1 };
    var justAdded = -1;
    var subText = '';
    var dragFrom = -1;
    var clearTimer = null;

    function P() { return window.PL_pcw; }
    function $(s, r) { return (r || ws).querySelector(s); }
    function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function icon(n) { return '<span class="material-symbols-outlined" aria-hidden="true">' + n + '</span>'; }
    function blanksHtml(t) { return esc(t).replace(/\[[^\[\]\n]{1,60}\]/g, function(m) { return '<span class="pcs-blank">' + m + '</span>'; }); }
    function blanksIn(t) { var m = String(t).match(/\[[^\[\]\n]{1,60}\]/g); return m ? m.length : 0; }
    function snippet(t, n) { var s = String(t).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s; }
    function byLabel(l) { var a = P().all(); for (var i = 0; i < a.length; i++) if (a[i].label === l) return a[i]; return null; }
    function catOf(id) { var c = P().cats(); for (var i = 0; i < c.length; i++) if (c[i].id === id) return c[i]; return null; }
    function colourOf(id) { var c = catOf(id); return c ? c.color : 'var(--accent)'; }
    function pop(el) {
        if (!el) return;
        el.classList.remove('pcs-pop');
        void el.offsetWidth;
        el.classList.add('pcs-pop');
    }

    /* ---------- markup ---------- */
    var root = document.createElement('div');
    root.id = 'pcwSimple';
    root.className = 'pcs-root';
    root.innerHTML =
        '<div class="pcs-tools" role="toolbar" aria-label="Tools">' +
        '<button type="button" class="pcs-tool" data-tool="ai" title="Describe your prompt and let the AI pick the parts">' + icon('auto_awesome') + '<span>AI Build</span></button>' +
        '<button type="button" class="pcs-tool" data-tool="fw" title="Ready-made structures such as CO-STAR">' + icon('extension') + '<span>Frameworks</span></button>' +
        '<button type="button" class="pcs-tool" data-tool="ctx" title="Add something you saved in the Context Bank">' + icon('database') + '<span>Context Bank</span></button>' +
        '<button type="button" class="pcs-tool" data-tool="lib" title="The full component library, with a kit basket">' + icon('storefront') + '<span>Full library</span></button>' +
        '<button type="button" class="pcs-tool" data-tool="canvas" title="Place parts anywhere, with zoom">' + icon('dashboard') + '<span>Free canvas</span></button>' +
        '<span class="pcs-grow"></span>' +
        '<button type="button" class="pcs-tool pcs-tool-quiet" data-tool="clear" title="Remove every step">' + icon('restart_alt') + '<span>Start again</span></button>' +
        '</div>' +
        '<div class="pcs-cols">' +
        '<section class="pcs-col pcs-shop" aria-label="Pick parts">' +
        '<div class="pcs-ch"><span class="pcs-num">1</span><h3>Pick parts</h3><span class="pcs-hint">Press Add on any part</span></div>' +
        '<label class="pcs-search">' + icon('search') + '<input type="search" id="pcsSearch" placeholder="Search all parts and frameworks" autocomplete="off" aria-label="Search parts"></label>' +
        '<div class="pcs-depts" id="pcsDepts" role="tablist" aria-label="Departments"></div>' +
        '<div class="pcs-shop-body" id="pcsShop"></div>' +
        '</section>' +
        '<section class="pcs-col pcs-steps" aria-label="Your steps">' +
        '<div class="pcs-ch"><span class="pcs-num">2</span><h3>Your steps</h3><span class="pcs-hint" id="pcsStepsHint">In this order</span></div>' +
        '<div class="pcs-steps-body" id="pcsSteps"></div>' +
        '</section>' +
        '<section class="pcs-col pcs-prompt" aria-label="Your prompt">' +
        '<div class="pcs-ch"><span class="pcs-num pcs-num-dim" id="pcsNum3">3</span><h3>Your prompt</h3><span class="pcs-hint">Updates as you build</span></div>' +
        '<div class="pcs-prompt-body" id="pcsPrompt" aria-live="polite"></div>' +
        '<div class="pcs-prompt-foot"><div class="pcs-stats" id="pcsStats"></div>' +
        '<div class="pcs-actions"><button type="button" class="btn btn-ghost" id="pcsCopy">' + icon('content_copy') + ' Copy</button>' +
        '<button type="button" class="btn btn-accent" id="pcsSaveOpen">' + icon('bookmark_add') + ' Save as template</button></div></div>' +
        '<div class="pcs-save" id="pcsSave" hidden role="dialog" aria-label="Save as template">' +
        '<h4>Save as template</h4>' +
        '<label for="pcsName">Name</label><input type="text" id="pcsName" class="form-input" placeholder="For example, Explain a topic to a reader">' +
        '<label for="pcsFolder">Folder</label><select id="pcsFolder" class="form-input"></select>' +
        '<label class="pcs-check"><input type="checkbox" id="pcsConvert" checked> Turn [blanks] into fill-in boxes</label>' +
        '<p class="pcs-note" id="pcsSaveNote"></p>' +
        '<div class="pcs-save-actions"><button type="button" class="btn btn-ghost" id="pcsSaveCancel">Cancel</button><button type="button" class="btn btn-accent" id="pcsSaveGo">' + icon('bookmark_add') + ' Save</button></div>' +
        '</div>' +
        '</section>' +
        '</div>';
    var wsBody = ws.querySelector('.ws-body');
    ws.insertBefore(root, wsBody);

    /* header: button back from the canvas, and the subtitle */
    var hdrActions = ws.querySelector('.ws-header-actions');
    var backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-ghost pcs-back';
    backBtn.id = 'pcsBackToSimple';
    backBtn.innerHTML = icon('view_agenda') + ' Simple view';
    backBtn.title = 'Back to the simple view';
    if (hdrActions) hdrActions.insertBefore(backBtn, hdrActions.firstChild);
    var subEl = ws.querySelector('.ws-subtitle');
    if (subEl) subText = subEl.textContent;

    function setMode(m) {
        var simple = m === 'simple';
        ws.classList.toggle('pcw-simple', simple);
        try { localStorage.setItem(MODE_KEY, m); } catch (e) { /* storage unavailable */ }
        if (subEl) subEl.textContent = simple ? SUB_SIMPLE : subText;
        if (simple) refresh();
        else setTimeout(function() { if (P()) { P().render(); P().fit(); } }, 60);
    }

    /* ---------- shop ---------- */
    function counts() {
        var c = {};
        P().all().forEach(function(b) { c[b.cat] = (c[b.cat] || 0) + 1; });
        return c;
    }

    function renderDepts() {
        var cats = P().cats();
        var c = counts();
        var h = '<button type="button" role="tab" class="pcs-chip' + (view.mode === 'home' ? ' on' : '') + '" data-go="home">Shop front</button>';
        cats.forEach(function(ct) {
            if (ct.id === 'yours' && !c.yours) return;
            var on = view.mode === 'dept' && view.cat === ct.id;
            h += '<button type="button" role="tab" class="pcs-chip' + (on ? ' on' : '') + '" data-cat="' + esc(ct.id) + '" style="--c:' + ct.color + '">' + esc(ct.label) + '</button>';
        });
        h += '<button type="button" role="tab" class="pcs-chip' + (view.mode === 'fw' ? ' on' : '') + '" data-go="fw">Frameworks</button>';
        $('#pcsDepts').innerHTML = h;
        var on = $('#pcsDepts .on');
        if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    function usedCount(label) {
        return P().blocks().filter(function(b) { return b.label === label; }).length;
    }

    function cardHtml(b, i, kind) {
        var col = colourOf(b.cat);
        var used = usedCount(b.label);
        return '<article class="pcs-card" style="--c:' + col + '" data-kind="' + kind + '" data-i="' + i + '">' +
            '<div class="pcs-card-top">' + icon(/^[a-z0-9_]+$/.test(b.icon || '') ? b.icon : 'widgets') + '<b>' + esc(b.label) + '</b>' +
            (used ? '<span class="pcs-used" title="Already in your steps">' + used + '</span>' : '') + '</div>' +
            '<p class="pcs-card-text">' + blanksHtml(snippet(b.text, 120)) + '</p>' +
            '<div class="pcs-card-full">' + blanksHtml(b.text) + '</div>' +
            '<div class="pcs-card-foot"><button type="button" class="pcs-link" data-act="peek" aria-expanded="false">Preview</button>' +
            '<button type="button" class="pcs-add" data-act="add" aria-label="Add ' + esc(b.label) + '">' + icon('add') + ' Add</button></div></article>';
    }

    var shown = []; // blocks behind the cards on screen, by data-i

    function fwParts(fw) {
        if (!fw.blocks) return [{ label: fw.name, text: fw.text || '' }];
        var out = [];
        fw.blocks.forEach(function(l) { var b = byLabel(l); if (b) out.push(b); });
        return out;
    }

    function fwCardHtml(f, i) {
        var parts = fwParts(f);
        var names = f.blocks ? f.blocks.join(', ') : 'One block of text';
        return '<article class="pcs-card pcs-fw" style="--c:var(--accent)" data-kind="fw" data-i="' + i + '">' +
            '<div class="pcs-card-top">' + icon('extension') + '<b>' + esc(f.badge || f.name) + '</b></div>' +
            '<p class="pcs-fw-name">' + esc(f.name || '') + '</p>' +
            '<p class="pcs-card-text">' + esc(snippet(f.desc || '', 90)) + '</p>' +
            '<div class="pcs-card-full">' + (f.text ? blanksHtml(f.text) : esc(names)) + '</div>' +
            '<div class="pcs-card-foot"><button type="button" class="pcs-link" data-act="peek" aria-expanded="false">Preview</button>' +
            '<button type="button" class="pcs-add" data-act="add" aria-label="Add framework ' + esc(f.badge || f.name) + '">' + icon('add') + ' Add ' + (parts.length > 1 ? parts.length + ' parts' : '') + '</button></div></article>';
    }

    function renderShop() {
        var box = $('#pcsShop');
        var h = '';
        shown = [];
        var all = P().all();
        if (view.mode === 'home') {
            h += '<h4 class="pcs-h">Essentials</h4><p class="pcs-sub">The parts most prompts are built from.</p><div class="pcs-grid">';
            ESSENTIALS.slice(0, view.essAll ? ESSENTIALS.length : 4).forEach(function(l) {
                var b = byLabel(l);
                if (b) { shown.push(b); h += cardHtml(b, shown.length - 1, 'b'); }
            });
            h += '</div>' + (view.essAll ? '' : '<button type="button" class="btn btn-ghost pcs-more" data-ess="1">Show the other ' + (ESSENTIALS.length - 4) + ' essentials</button>') + '<h4 class="pcs-h">Departments</h4><p class="pcs-sub">' + all.length.toLocaleString('en-GB') + ' parts, sorted by what they do.</p><div class="pcs-depts-grid">';
            var c = counts();
            P().cats().forEach(function(ct) {
                if (ct.id === 'yours' && !c.yours) return;
                h += '<button type="button" class="pcs-dept" style="--c:' + ct.color + '" data-cat="' + esc(ct.id) + '">' + icon(ct.icon || 'category') + '<b>' + esc(ct.label) + '</b><small>' + esc(ct.desc || '') + '</small><em>' + (c[ct.id] || 0) + ((c[ct.id] || 0) === 1 ? ' part' : ' parts') + '</em></button>';
            });
            h += '<button type="button" class="pcs-dept" style="--c:var(--accent)" data-go="fw">' + icon('extension') + '<b>Frameworks</b><small>Complete ready-made structures</small><em>' + P().fws().length + ' frameworks</em></button></div>';
        } else if (view.mode === 'dept') {
            var ct = catOf(view.cat) || { label: view.cat, desc: '' };
            var list = all.filter(function(b) { return b.cat === view.cat; });
            var n = Math.min(list.length, view.page * PAGE);
            h += '<div class="pcs-crumb"><button type="button" class="pcs-link" data-go="home">' + icon('arrow_back') + ' Shop front</button></div>';
            h += '<h4 class="pcs-h">' + esc(ct.label) + '</h4><p class="pcs-sub">' + esc(ct.desc || '') + ' ' + list.length + ' parts.</p><div class="pcs-grid">';
            for (var i = 0; i < n; i++) { shown.push(list[i]); h += cardHtml(list[i], i, 'b'); }
            h += '</div>';
            if (n < list.length) h += '<button type="button" class="btn btn-ghost pcs-more" data-more="1">Show ' + Math.min(PAGE, list.length - n) + ' more</button>';
        } else if (view.mode === 'fw') {
            var fws = P().fws();
            var m = Math.min(fws.length, view.page * PAGE);
            h += '<div class="pcs-crumb"><button type="button" class="pcs-link" data-go="home">' + icon('arrow_back') + ' Shop front</button></div>';
            h += '<h4 class="pcs-h">Frameworks</h4><p class="pcs-sub">Ready-made structures. Add one and it becomes steps you can edit. ' + fws.length + ' frameworks.</p><div class="pcs-grid">';
            for (var j = 0; j < m; j++) h += fwCardHtml(fws[j], j);
            h += '</div>';
            if (m < fws.length) h += '<button type="button" class="btn btn-ghost pcs-more" data-more="1">Show ' + Math.min(PAGE, fws.length - m) + ' more</button>';
        } else if (view.mode === 'search') {
            var q = view.q.toLowerCase();
            var hit = all.filter(function(b) { return b.label.toLowerCase().indexOf(q) !== -1 || b.text.toLowerCase().indexOf(q) !== -1; });
            hit.sort(function(a, b) {
                var x = a.label.toLowerCase().indexOf(q) === 0 ? 0 : (a.label.toLowerCase().indexOf(q) !== -1 ? 1 : 2);
                var y = b.label.toLowerCase().indexOf(q) === 0 ? 0 : (b.label.toLowerCase().indexOf(q) !== -1 ? 1 : 2);
                return x - y;
            });
            var fh = P().fws().filter(function(f) { return String(f.badge).toLowerCase().indexOf(q) !== -1 || String(f.name).toLowerCase().indexOf(q) !== -1 || String(f.desc || '').toLowerCase().indexOf(q) !== -1; });
            var k = Math.min(hit.length, view.page * PAGE);
            h += '<div class="pcs-crumb"><button type="button" class="pcs-link" data-go="home">' + icon('arrow_back') + ' Shop front</button></div>';
            h += '<h4 class="pcs-h">Results for “' + esc(view.q) + '”</h4><p class="pcs-sub">' + hit.length + ' parts and ' + fh.length + ' frameworks.</p>';
            if (!hit.length && !fh.length) h += '<div class="pcs-empty">Nothing matches. Try a shorter word, such as “tone” or “checklist”.</div>';
            if (fh.length) {
                h += '<div class="pcs-grid">';
                fh.slice(0, 6).forEach(function(f) { h += fwCardHtml(f, P().fws().indexOf(f)); });
                h += '</div>';
            }
            if (hit.length) {
                h += '<div class="pcs-grid">';
                for (var z = 0; z < k; z++) { shown.push(hit[z]); h += cardHtml(hit[z], z, 'b'); }
                h += '</div>';
                if (k < hit.length) h += '<button type="button" class="btn btn-ghost pcs-more" data-more="1">Show ' + Math.min(PAGE, hit.length - k) + ' more</button>';
            }
        }
        box.innerHTML = h;
        renderDepts();
    }

    function go(mode, cat) {
        view = { mode: mode, cat: cat || '', q: view.q, page: 1 };
        if (mode !== 'search') { var s = $('#pcsSearch'); if (s) s.value = ''; view.q = ''; }
        renderShop();
        $('#pcsShop').scrollTop = 0;
    }

    /* ---------- add ---------- */
    function addPart(b) {
        justAdded = P().blocks().length;
        P().add(b.label, b.text, b.cat);
    }

    function addFw(f) {
        var parts = fwParts(f);
        if (!parts.length) return;
        parts.forEach(function(b, i) {
            justAdded = P().blocks().length;
            P().add(b.label, b.text, b.cat || null);
        });
    }

    /* ---------- steps ---------- */
    function moveTo(from, to) {
        var arr = P().ordered();
        if (to < 0 || to >= arr.length || from === to) return;
        var item = arr.splice(from, 1)[0];
        arr.splice(to, 0, item);
        arr.forEach(function(o, k) { o.b.x = 60; o.b.y = 60 + k * 240; });
        P().render();
    }

    function renderSteps() {
        var box = $('#pcsSteps');
        var arr = P().ordered();
        var hint = $('#pcsStepsHint');
        if (hint) hint.textContent = arr.length ? 'Drag, or use the arrows' : 'In this order';
        if (!arr.length) {
            var h = '<div class="pcs-empty-steps"><h4>Start with a recipe, or press Add on a part.</h4><p>A recipe adds a few parts for you. You can change everything afterwards.</p>';
            RECIPES.forEach(function(r, i) {
                h += '<button type="button" class="pcs-recipe" data-recipe="' + i + '"><span class="pcs-recipe-ic">' + icon(r.icon) + '</span><span><b>' + esc(r.name) + '</b><small>' + esc(r.parts.join(', ')) + '</small></span>' + icon('arrow_forward') + '</button>';
            });
            box.innerHTML = h + '</div>';
            return;
        }
        var out = '';
        arr.forEach(function(o, n) {
            var b = o.b;
            var nb = blanksIn(b.text);
            out += '<div class="pcs-step' + (b.collapsed ? ' closed' : '') + (o.i === justAdded ? ' pcs-new' : '') + '" data-n="' + n + '" data-i="' + o.i + '" style="--c:' + colourOf(b.cat) + '">' +
                '<div class="pcs-step-top"><span class="pcs-grip" draggable="true" title="Drag to move" aria-hidden="true">' + icon('drag_indicator') + '</span>' +
                '<span class="pcs-num">' + (n + 1) + '</span>' +
                '<input type="text" class="pcs-label" value="' + esc(b.label || '') + '" aria-label="Step name">' +
                (nb ? '<span class="pcs-blank-count" title="Blanks to fill in later">' + nb + (nb === 1 ? ' blank' : ' blanks') + '</span>' : '') +
                '<span class="pcs-tools-row">' +
                '<button type="button" class="pcs-ib" data-act="up" aria-label="Move up"' + (n === 0 ? ' disabled' : '') + '>' + icon('arrow_upward') + '</button>' +
                '<button type="button" class="pcs-ib" data-act="down" aria-label="Move down"' + (n === arr.length - 1 ? ' disabled' : '') + '>' + icon('arrow_downward') + '</button>' +
                '<button type="button" class="pcs-ib" data-act="fold" aria-label="' + (b.collapsed ? 'Open' : 'Fold') + '" aria-expanded="' + (!b.collapsed) + '">' + icon(b.collapsed ? 'expand_more' : 'expand_less') + '</button>' +
                '<button type="button" class="pcs-ib" data-act="dup" aria-label="Duplicate">' + icon('content_copy') + '</button>' +
                '<button type="button" class="pcs-ib pcs-del" data-act="del" aria-label="Remove">' + icon('close') + '</button></span></div>' +
                '<textarea class="pcs-text" rows="3" aria-label="Text of ' + esc(b.label || 'step') + '" spellcheck="false">' + esc(b.text) + '</textarea></div>';
        });
        out += '<div class="pcs-drop-end" data-end="1">Add another part from the shop</div>';
        box.innerHTML = out;
        box.querySelectorAll('.pcs-text').forEach(autosize);
        if (justAdded >= 0) {
            var nw = box.querySelector('.pcs-new');
            if (nw && nw.scrollIntoView) nw.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }

    function autosize(t) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 320) + 'px'; }

    /* ---------- prompt ---------- */
    function renderPrompt(skipNew) {
        var arr = P().ordered().filter(function(o) { return (o.b.text || '').trim(); });
        var box = $('#pcsPrompt');
        var num = $('#pcsNum3');
        if (num) num.classList.toggle('pcs-num-dim', !arr.length);
        if (!arr.length) {
            box.innerHTML = '<p class="pcs-ghost">Your prompt appears here and grows as you add parts.</p><p class="pcs-ghost">Parts with <span class="pcs-blank">[square brackets]</span> are blanks. You fill them in each time you use the prompt.</p>';
        } else {
            box.innerHTML = arr.map(function(o) {
                return '<div class="pcs-seg' + (!skipNew && o.i === justAdded ? ' pcs-new' : '') + '">' + blanksHtml(o.b.text.trim()) + '</div>';
            }).join('');
        }
        var text = P().assemble();
        var words = text.trim() ? text.trim().split(/\s+/).length : 0;
        var bl = blanksIn(text);
        $('#pcsStats').textContent = arr.length + (arr.length === 1 ? ' part' : ' parts') + ' · ' + words + ' words · ' + bl + (bl === 1 ? ' blank' : ' blanks') + ' · about ' + Math.round(text.length / 4) + ' tokens';
        $('#pcsCopy').disabled = !arr.length;
        $('#pcsSaveOpen').disabled = !arr.length;
    }

    function refresh() {
        if (!ws.classList.contains('pcw-simple') || !P()) return;
        renderSteps();
        renderPrompt(false);
        if (view.mode !== 'search') {
            // keep the used-count badges honest without resetting the scroll
            var sb = $('#pcsShop');
            var top = sb.scrollTop;
            renderShop();
            sb.scrollTop = top;
        } else {
            var top2 = $('#pcsShop').scrollTop;
            renderShop();
            $('#pcsShop').scrollTop = top2;
        }
        justAdded = -1;
    }
    window.PL_pcwSimpleRefresh = refresh;

    /* ---------- events ---------- */
    root.addEventListener('click', function(e) {
        var t = e.target.closest('button, article, .pcs-dept, .pcs-chip');
        if (!t) return;

        var tool = t.getAttribute('data-tool');
        if (tool) { runTool(tool, t); return; }

        if (t.hasAttribute('data-go')) { go(t.getAttribute('data-go')); return; }
        if (t.hasAttribute('data-cat')) { go('dept', t.getAttribute('data-cat')); return; }
        if (t.hasAttribute('data-ess')) { view.essAll = true; var te = $('#pcsShop').scrollTop; renderShop(); $('#pcsShop').scrollTop = te; return; }
        if (t.hasAttribute('data-more')) { view.page++; var top = $('#pcsShop').scrollTop; renderShop(); $('#pcsShop').scrollTop = top; return; }

        if (t.hasAttribute('data-recipe')) {
            var r = RECIPES[parseInt(t.getAttribute('data-recipe'), 10)];
            r.parts.forEach(function(l) { var b = byLabel(l); if (b) addPart(b); });
            return;
        }

        var card = e.target.closest('.pcs-card');
        if (card) {
            var act = t.getAttribute('data-act');
            if (act === 'add') {
                var i = parseInt(card.getAttribute('data-i'), 10);
                if (card.getAttribute('data-kind') === 'fw') addFw(P().fws()[i]);
                else addPart(shown[i]);
                return;
            }
            if (act === 'peek') {
                var open = card.classList.toggle('open');
                t.setAttribute('aria-expanded', open);
                t.textContent = open ? 'Hide' : 'Preview';
                return;
            }
            return;
        }

        var step = e.target.closest('.pcs-step');
        if (step && t.hasAttribute('data-act')) {
            var n = parseInt(step.getAttribute('data-n'), 10);
            var idx = parseInt(step.getAttribute('data-i'), 10);
            var a = t.getAttribute('data-act');
            var blocks = P().blocks();
            if (a === 'up') moveTo(n, n - 1);
            else if (a === 'down') moveTo(n, n + 1);
            else if (a === 'fold') { blocks[idx].collapsed = !blocks[idx].collapsed; P().touch(); refresh(); }
            else if (a === 'dup') {
                var src = blocks[idx];
                blocks.push({ label: src.label, text: src.text, cat: src.cat || null, collapsed: false, x: 60, y: 1e7 });
                var total = P().ordered().length;
                justAdded = blocks.length - 1;
                moveTo(total - 1, n + 1);
            } else if (a === 'del') { blocks.splice(idx, 1); P().render(); }
        }
    });

    root.addEventListener('input', function(e) {
        var t = e.target;
        if (t.id === 'pcsSearch') {
            var v = t.value.trim();
            clearTimeout(t._d);
            t._d = setTimeout(function() {
                if (v.length >= 2) { view = { mode: 'search', cat: '', q: v, page: 1 }; renderShop(); }
                else if (!v) go('home');
            }, 140);
            return;
        }
        var step = t.closest('.pcs-step');
        if (!step) return;
        var b = P().blocks()[parseInt(step.getAttribute('data-i'), 10)];
        if (!b) return;
        if (t.classList.contains('pcs-text')) {
            b.text = t.value;
            autosize(t);
            var nb = blanksIn(b.text);
            var chip = step.querySelector('.pcs-blank-count');
            if (chip) { chip.textContent = nb + (nb === 1 ? ' blank' : ' blanks'); chip.hidden = !nb; }
            P().touch();
            renderPrompt(true);
        } else if (t.classList.contains('pcs-label')) {
            b.label = t.value;
            P().touch();
        }
    });

    /* drag to reorder, from the grip only */
    root.addEventListener('dragstart', function(e) {
        var g = e.target.closest && e.target.closest('.pcs-grip');
        if (!g) return;
        var step = g.closest('.pcs-step');
        dragFrom = parseInt(step.getAttribute('data-n'), 10);
        step.classList.add('pcs-dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', 'step'); } catch (err) { /* some webviews refuse */ }
    });
    root.addEventListener('dragover', function(e) {
        if (dragFrom < 0) return;
        var step = e.target.closest('.pcs-step, .pcs-drop-end');
        if (!step) return;
        e.preventDefault();
        root.querySelectorAll('.pcs-over').forEach(function(x) { x.classList.remove('pcs-over'); });
        step.classList.add('pcs-over');
    });
    root.addEventListener('drop', function(e) {
        if (dragFrom < 0) return;
        var step = e.target.closest('.pcs-step, .pcs-drop-end');
        if (!step) return;
        e.preventDefault();
        var to = step.hasAttribute('data-end') ? P().ordered().length - 1 : parseInt(step.getAttribute('data-n'), 10);
        var from = dragFrom;
        dragFrom = -1;
        moveTo(from, to);
    });
    root.addEventListener('dragend', function() {
        dragFrom = -1;
        root.querySelectorAll('.pcs-dragging, .pcs-over').forEach(function(x) { x.classList.remove('pcs-dragging', 'pcs-over'); });
    });

    /* ---------- tools ---------- */
    function runTool(tool, btn) {
        if (tool === 'fw') { go('fw'); return; }
        if (tool === 'lib') { var b = document.getElementById('pcwBrowseBtn'); if (b) b.click(); return; }
        if (tool === 'ctx') {
            if (window.PL_ctxPicker && window.PL_pcwAddContext) window.PL_ctxPicker(btn, null, { onPick: window.PL_pcwAddContext });
            else P().toast('Context Bank is not available yet', 'warning');
            return;
        }
        if (tool === 'canvas') { setMode('canvas'); return; }
        if (tool === 'ai') {
            // AI Build animates on the free canvas, so it opens there
            setMode('canvas');
            setTimeout(function() { var a = document.getElementById('pcwAiBuildBtn'); if (a) a.click(); }, 120);
            return;
        }
        if (tool === 'clear') {
            if (!P().blocks().length) return;
            var lab = btn.querySelector('span:last-child');
            if (btn.classList.contains('armed')) {
                clearTimeout(clearTimer);
                btn.classList.remove('armed');
                lab.textContent = 'Start again';
                P().clear();
            } else {
                btn.classList.add('armed');
                lab.textContent = 'Click again to clear';
                clearTimer = setTimeout(function() { btn.classList.remove('armed'); lab.textContent = 'Start again'; }, 3000);
            }
        }
    }
    backBtn.addEventListener('click', function() { setMode('simple'); });

    /* ---------- copy and save ---------- */
    $('#pcsCopy').addEventListener('click', function() {
        var text = P().assemble();
        if (!text) return;
        var done = function() { P().toast('Prompt copied', 'success'); pop($('#pcsCopy')); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function() { P().toast('Could not copy', 'error'); });
        else { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (err) { P().toast('Could not copy', 'error'); } ta.remove(); }
    });

    var savePanel = $('#pcsSave');
    function closeSave() { savePanel.hidden = true; }
    $('#pcsSaveOpen').addEventListener('click', function() {
        var sel = $('#pcsFolder');
        sel.innerHTML = '<option value="">No folder</option>' + P().folders().map(function(f) { return '<option value="' + f.id + '">' + esc(f.name) + '</option>'; }).join('');
        var bl = blanksIn(P().assemble());
        $('#pcsSaveNote').textContent = bl ? bl + (bl === 1 ? ' blank becomes a fill-in box' : ' blanks become fill-in boxes') + ' each time you use this template.' : 'This prompt has no blanks yet.';
        $('#pcsConvert').checked = bl > 0;
        savePanel.hidden = false;
        $('#pcsName').focus();
    });
    $('#pcsSaveCancel').addEventListener('click', closeSave);
    $('#pcsSaveGo').addEventListener('click', async function() {
        var name = $('#pcsName').value.trim();
        if (!name) { P().toast('Give the template a name first', 'warning'); $('#pcsName').focus(); return; }
        var btn = this;
        btn.disabled = true;
        try {
            await P().save({ title: name, folder: $('#pcsFolder').value ? parseInt($('#pcsFolder').value, 10) : null, convert: $('#pcsConvert').checked, tags: 'template' });
            P().toast('Saved to your library as a template', 'success');
            closeSave();
            $('#pcsName').value = '';
        } catch (err) {
            P().toast('Could not save: ' + (err && err.message ? err.message : 'unknown error'), 'error');
        }
        btn.disabled = false;
    });
    root.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && !savePanel.hidden) { e.stopPropagation(); closeSave(); }
        if (e.key === 'Enter' && e.target.id === 'pcsName') $('#pcsSaveGo').click();
    }, true);

    /* ---------- start ---------- */
    var saved = null;
    try { saved = localStorage.getItem(MODE_KEY); } catch (e) { /* storage unavailable */ }
    setMode(saved === 'canvas' ? 'canvas' : 'simple');
    window.__pcs = { go: go, setMode: setMode, refresh: refresh };
})();
