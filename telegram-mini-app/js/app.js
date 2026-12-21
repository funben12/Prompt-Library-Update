/* Interface. Eight screens: Library, Prompt, Fill blanks, Add or edit, Backup and restore, Import preview,
   first run explainer, category picker (inside Add or edit). Storage lives in store.js, logic in core.js. */
(function () {
  'use strict';
  var C = window.PLCore, S = window.PLStore, B = window.PLBackup;
  var tg = window.Telegram && window.Telegram.WebApp;
  var inTg = !!(tg && (tg.initData || (tg.platform && tg.platform !== 'unknown')));
  var $ = function (s) { return document.querySelector(s); };
  var root = $('#app');

  var lib = C.emptyLibrary(), meta = { dirty: 0, lastBackup: 0, seenIntro: false };
  var ui = { q: '', cat: 'all', scroll: 0 };
  var stack = [];
  var cur = { view: 'home', params: {} };
  var cleanup = null;

  function ver(v) { try { return !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(v)); } catch (e) { return false; } }

  /* ---------- small helpers ---------- */

  var ICONS = {
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    pencil: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>'
  };
  function icon(n) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'ic'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[n] || '';
    return s;
  }
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      if (Array.isArray(c)) { c.forEach(function (x) { el.appendChild(x); }); continue; }
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function when(t) { return t ? new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Never'; }

  var hap = {
    sel: function () { try { tg.HapticFeedback.selectionChanged(); } catch (e) { /* none */ } },
    tap: function () { try { tg.HapticFeedback.impactOccurred('light'); } catch (e) { /* none */ } },
    ok: function () { try { tg.HapticFeedback.notificationOccurred('success'); } catch (e) { /* none */ } },
    bad: function () { try { tg.HapticFeedback.notificationOccurred('error'); } catch (e) { /* none */ } }
  };

  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    if (t) t.remove();
    t = h('div', { id: 'toast', role: 'status', text: msg });
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, 3200);
  }

  function legacyCopy(t) {
    var ta = h('textarea', { readonly: true });
    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.top = '0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok ? Promise.resolve() : Promise.reject(new Error('copy failed'));
  }
  function copyText(t) {
    var p = (navigator.clipboard && navigator.clipboard.writeText) ? navigator.clipboard.writeText(t) : Promise.reject(new Error('no clipboard'));
    return p.catch(function () { return legacyCopy(t); });
  }

  function sheet(build) {
    var scrim = h('div', { class: 'scrim' });
    var box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' });
    scrim.appendChild(box);
    function close() { scrim.remove(); }
    build(box, close);
    scrim.addEventListener('click', function (e) { if (e.target === scrim) close(); });
    document.body.appendChild(scrim);
    var first = box.querySelector('button, textarea, input');
    if (first) first.focus();
    return close;
  }

  /* Hold-to-copy fallback when the client blocks the clipboard. */
  function manualCopy(text) {
    sheet(function (box, close) {
      var ta = h('textarea', { class: 'textarea', readonly: true });
      ta.value = text;
      box.appendChild(h('h2', { text: 'Copy by hand' }));
      box.appendChild(h('p', { text: 'This device blocked automatic copying. Press and hold the text, choose Select all, then Copy.' }));
      box.appendChild(ta);
      box.appendChild(h('div', { class: 'actions' }, h('button', { class: 'btn primary', text: 'Done', onclick: close })));
      setTimeout(function () { ta.select(); }, 50);
    });
  }

  function confirmBox(title, message, okText, destructive) {
    return new Promise(function (resolve) {
      if (inTg && tg.showPopup && ver('6.2')) {
        try {
          tg.showPopup({ title: title, message: message, buttons: [{ id: 'ok', type: destructive ? 'destructive' : 'default', text: okText }, { id: 'cancel', type: 'cancel' }] }, function (id) { resolve(id === 'ok'); });
          return;
        } catch (e) { /* fall through to in page sheet */ }
      }
      sheet(function (box, close) {
        box.appendChild(h('h2', { text: title }));
        box.appendChild(h('p', { text: message }));
        box.appendChild(h('div', { class: 'actions' },
          h('button', { class: 'btn' + (destructive ? ' danger' : ' primary'), text: okText, onclick: function () { close(); resolve(true); } }),
          h('button', { class: 'btn ghost', text: 'Cancel', onclick: function () { close(); resolve(false); } })));
      });
    });
  }

  /* ---------- bottom button: native MainButton in Telegram, a bar elsewhere ---------- */

  var Bottom = (function () {
    var bar = $('#bottomBar'), btn = bar.querySelector('button'), handler = null, flashTimer;
    function off() {
      if (handler && inTg && tg.MainButton) { try { tg.MainButton.offClick(handler); } catch (e) { /* none */ } }
      handler = null;
    }
    return {
      set: function (o) {
        off(); clearTimeout(flashTimer);
        handler = o.onClick;
        if (inTg && tg.MainButton) {
          tg.MainButton.setParams({ text: o.text, color: '#FFC107', text_color: '#000000', is_visible: true, is_active: !o.disabled });
          tg.MainButton.onClick(handler);
          document.body.style.setProperty('--bottom-space', '0px');
        } else {
          btn.textContent = o.text; btn.disabled = !!o.disabled; btn.className = '';
          btn.onclick = handler; bar.classList.remove('hidden');
          document.body.style.setProperty('--bottom-space', '88px');
        }
      },
      flash: function (text, resetText) {
        clearTimeout(flashTimer);
        if (inTg && tg.MainButton) tg.MainButton.setParams({ text: text, color: '#10B981', text_color: '#FFFFFF' });
        else { btn.textContent = text; btn.className = 'done'; }
        flashTimer = setTimeout(function () {
          if (inTg && tg.MainButton) tg.MainButton.setParams({ text: resetText, color: '#FFC107', text_color: '#000000' });
          else { btn.textContent = resetText; btn.className = ''; }
        }, 1500);
      },
      hide: function () {
        off(); clearTimeout(flashTimer);
        if (inTg && tg.MainButton) tg.MainButton.hide(); else { bar.classList.add('hidden'); btn.onclick = null; }
        document.body.style.setProperty('--bottom-space', '0px');
      }
    };
  })();

  /* ---------- theme ---------- */

  function applyTheme() {
    var dark = inTg ? tg.colorScheme === 'dark' : !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    if (!inTg) return;
    var tp = tg.themeParams || {};
    var ground = dark ? '#1a1a2e' : (tp.secondary_bg_color || '#efeff4');
    try { if (ver('6.1')) { tg.setHeaderColor(ground); tg.setBackgroundColor(ground); } } catch (e) { /* none */ }
    try { if (ver('7.10')) tg.setBottomBarColor(ground); } catch (e) { /* none */ }
  }

  /* ---------- state changes ---------- */

  function commit(mutate, opts) {
    var n = (opts && opts.changes) || 1;
    mutate(lib);
    meta.dirty = (meta.dirty || 0) + n;
    return S.save(lib).then(function () { return S.saveMeta(meta); }).then(function () { return true; }, function () {
      hap.bad();
      toast('Could not save on this device. Export a backup now.');
      return false;
    });
  }
  function markBackedUp() { meta.dirty = 0; meta.lastBackup = Date.now(); S.saveMeta(meta); }
  function find(id) { for (var i = 0; i < lib.prompts.length; i++) if (lib.prompts[i].id === id) return lib.prompts[i]; return null; }

  function toggleSaved(p) {
    return commit(function () { p.favorite = !p.favorite; p.updated = Date.now(); }).then(function () { hap.tap(); });
  }
  function removePrompt(p) {
    return commit(function (l) {
      l.prompts = l.prompts.filter(function (x) { return x.id !== p.id; });
      l.deleted[p.id] = Date.now();
    });
  }

  /* ---------- navigation ---------- */

  function go(view, params) {
    if (cleanup) { cleanup(); cleanup = null; }
    if (cur.view === 'home') ui.scroll = window.scrollY;
    stack.push(cur);
    cur = { view: view, params: params || {} };
    draw(true);
  }
  function back() {
    if (cleanup && cleanup.guard && !cleanup.guard()) return;
    if (cleanup) { cleanup(); cleanup = null; }
    if (!stack.length) return;
    cur = stack.pop();
    draw(false);
  }
  function resetHome() { stack = []; cleanup = null; cur = { view: 'home', params: {} }; draw(false); }

  function chrome() {
    if (!inTg) return;
    try {
      if (stack.length) tg.BackButton.show(); else tg.BackButton.hide();
    } catch (e) { /* none */ }
  }

  function draw(top) {
    Bottom.hide();
    var views = { home: homeView, prompt: promptView, fill: fillView, edit: editView, backup: backupView, preview: previewView };
    var el = (views[cur.view] || homeView)(cur.params);
    root.replaceChildren(el);
    chrome();
    window.scrollTo(0, top ? 0 : (cur.view === 'home' ? ui.scroll : 0));
  }

  function addBack(w) { var b = backLink(); if (b) w.appendChild(b); }
  function backLink() {
    if (inTg) return null;
    return h('button', { class: 'back', type: 'button', onclick: back }, icon('left'), 'Back');
  }

  /* ---------- prompt text with blanks ---------- */

  function promptNode(content, values) {
    var f = document.createDocumentFragment();
    C.segments(content).forEach(function (s) {
      if (s.t === 'text') { f.appendChild(document.createTextNode(s.v)); return; }
      var v = values && values[s.name];
      var filled = v !== undefined && v !== null && String(v).trim() !== '';
      f.appendChild(h('span', { class: 'blank' + (filled ? ' filled' : ''), text: filled ? String(v) : '[' + s.name + ']' }));
    });
    return f;
  }

  /* ---------- screen: library ---------- */

  function homeView() {
    var wrap = h('section', { class: 'screen' });
    var list = h('div', { class: 'list' });
    var chipsEl = h('div', { class: 'chips', role: 'group', 'aria-label': 'Categories' });

    function chip(label, key, count) {
      return h('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(ui.cat === key),
        onclick: function () { ui.cat = key; hap.sel(); drawChips(); drawList(); }
      }, label, count !== undefined ? h('span', { class: 'n', text: String(count) }) : null);
    }
    function drawChips() {
      var saved = lib.prompts.filter(function (p) { return p.favorite; }).length;
      chipsEl.replaceChildren(chip('All', 'all', lib.prompts.length), chip('Saved', 'saved', saved));
      C.categoriesOf(lib.prompts).forEach(function (c) { chipsEl.appendChild(chip(c.name, c.name, c.count)); });
    }
    function card(p) {
      var blanks = C.detectBlanks(p.content).length;
      var metaLine = h('div', { class: 'meta' });
      if (p.categories.length) metaLine.appendChild(document.createTextNode(p.categories.slice(0, 2).join(', ')));
      if (blanks) {
        if (p.categories.length) metaLine.appendChild(h('span', { class: 'sep', text: '|' }));
        metaLine.appendChild(document.createTextNode(plural(blanks, 'blank')));
      }
      return h('div', { class: 'card' },
        h('button', { class: 'card-main', type: 'button', onclick: function () { hap.sel(); go('prompt', { id: p.id }); } },
          h('h3', { text: p.title }),
          p.description ? h('p', { text: p.description }) : null,
          metaLine),
        h('button', {
          class: 'save-toggle', type: 'button', 'aria-pressed': String(p.favorite), 'aria-label': (p.favorite ? 'Remove from saved: ' : 'Save: ') + p.title,
          onclick: function () { toggleSaved(p).then(function () { drawChips(); drawList(); }); }
        }, icon('bookmark')));
    }
    function drawList() {
      list.replaceChildren();
      if (!lib.prompts.length) {
        list.appendChild(h('div', { class: 'empty' },
          h('h2', { text: 'Your library is empty' }),
          h('p', { text: 'Add a prompt, or import a backup from Prompt Library Pro.' }),
          h('div', { class: 'actions' },
            h('button', { class: 'btn primary', type: 'button', onclick: function () { go('edit', {}); } }, icon('plus'), 'Add prompt'),
            h('button', { class: 'btn', type: 'button', onclick: function () { go('backup', {}); } }, icon('upload'), 'Import'))));
        return;
      }
      var res = C.search(lib.prompts, ui.q, ui.cat);
      if (!res.length) {
        list.appendChild(h('div', { class: 'empty' },
          h('h2', { text: ui.cat === 'saved' && !ui.q ? 'Nothing saved yet' : 'No matches' }),
          h('p', { text: ui.cat === 'saved' && !ui.q ? 'Tap the bookmark on a prompt to keep it here.' : 'Try fewer words or another category.' }),
          h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', text: 'Clear filters', onclick: function () { ui.q = ''; ui.cat = 'all'; draw(false); } }))));
        return;
      }
      res.forEach(function (p) { list.appendChild(card(p)); });
    }

    wrap.appendChild(h('div', { class: 'row-top' },
      h('h1', { class: 'title', text: 'Prompt library' }),
      inTg ? null : h('button', { class: 'btn ghost', type: 'button', 'aria-label': 'Backup and restore', onclick: function () { go('backup', {}); } }, icon('download'))));
    wrap.appendChild(h('p', { class: 'sub', text: lib.prompts.length ? plural(lib.prompts.length, 'prompt') + ' on this device' : 'Saved on this device and in your Telegram account' }));

    if (meta.dirty > 0) {
      wrap.appendChild(h('button', { class: 'banner', type: 'button', onclick: function () { go('backup', {}); } },
        h('span', { class: 'dot' }), h('span', { class: 'grow', text: plural(meta.dirty, 'change') + ' not backed up' }), icon('right')));
    }
    var u = S.usage();
    if (u.ratio >= 0.6) {
      wrap.appendChild(h('button', { class: 'banner warn', type: 'button', onclick: function () { go('backup', {}); } },
        h('span', { class: 'dot' }), h('span', { class: 'grow', text: 'Telegram copy is ' + Math.round(u.ratio * 100) + '% full. Export a backup.' }), icon('right')));
    }

    var input = h('input', { type: 'search', placeholder: 'Search prompts', 'aria-label': 'Search prompts', value: ui.q, autocomplete: 'off', enterkeyhint: 'search' });
    input.addEventListener('input', function () { ui.q = input.value; drawList(); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') input.blur(); });
    var sticky = h('div', { class: 'sticky' }, h('div', { class: 'search' }, icon('search'), input), chipsEl);
    if (lib.prompts.length) wrap.appendChild(sticky);
    wrap.appendChild(list);
    drawChips(); drawList();

    Bottom.set({ text: 'Add prompt', onClick: function () { go('edit', {}); } });
    return wrap;
  }

  /* ---------- screen: prompt ---------- */

  function promptView(params) {
    var p = find(params.id);
    var wrap = h('section', { class: 'screen' });
    if (!p) { setTimeout(back, 0); return wrap; }
    var blanks = C.detectBlanks(p.content);
    addBack(wrap);
    wrap.appendChild(h('h1', { class: 'h-prompt', text: p.title }));
    if (p.description) wrap.appendChild(h('p', { class: 'sub', text: p.description }));
    if (p.categories.length) wrap.appendChild(h('div', { class: 'meta', text: p.categories.join(', ') }));
    var block = h('div', { class: 'block', id: 'promptText' });
    block.appendChild(promptNode(p.content, null));
    wrap.appendChild(block);
    if (p.tags.length) wrap.appendChild(h('div', { class: 'chips chips-wrap' }, p.tags.map(function (t) { return h('span', { class: 'chip', text: '#' + t }); })));
    var saveBtn = h('button', { class: 'btn', type: 'button', 'aria-pressed': String(p.favorite) }, icon('bookmark'), p.favorite ? 'Saved' : 'Save');
    saveBtn.addEventListener('click', function () { toggleSaved(p).then(function () { draw(false); }); });
    wrap.appendChild(h('div', { class: 'actions' },
      saveBtn,
      h('button', { class: 'btn', type: 'button', onclick: function () { go('edit', { id: p.id }); } }, icon('pencil'), 'Edit'),
      blanks.length ? h('button', { class: 'btn', type: 'button', onclick: function () { copyText(p.content).then(function () { hap.ok(); toast('Copied with blanks left in'); }, function () { manualCopy(p.content); }); } }, icon('copy'), 'Copy as is') : null,
      h('button', { class: 'btn danger', type: 'button', onclick: function () {
        confirmBox('Delete this prompt?', 'It will be removed from this device and your Telegram copy. Export a backup first if you may want it back.', 'Delete', true).then(function (ok) {
          if (ok) removePrompt(p).then(function () { toast('Prompt deleted'); resetHome(); });
        });
      } }, icon('trash'), 'Delete')));
    if (blanks.length) {
      Bottom.set({ text: 'Fill blanks', onClick: function () { go('fill', { id: p.id }); } });
    } else {
      Bottom.set({ text: 'Copy prompt', onClick: function () { doCopy(p.content, 'Copy prompt'); } });
    }
    return wrap;
  }

  function doCopy(text, label) {
    copyText(text).then(function () { hap.ok(); Bottom.flash('Copied', label); }, function () { manualCopy(text); });
  }

  /* ---------- screen: fill blanks ---------- */

  function fillView(params) {
    var p = find(params.id);
    var wrap = h('section', { class: 'screen' });
    if (!p) { setTimeout(back, 0); return wrap; }
    var names = C.detectBlanks(p.content);
    var values = {};
    names.forEach(function (n) { var m = p.meta[n]; if (m && m.default) values[n] = m.default; });
    var block = h('div', { class: 'block', 'aria-label': 'Preview' });
    function paint() { block.replaceChildren(promptNode(p.content, values)); }

    addBack(wrap);
    wrap.appendChild(h('h1', { class: 'h-prompt', text: p.title }));
    wrap.appendChild(h('p', { class: 'sub', text: 'Fill the blanks, then copy. Empty blanks stay as they are.' }));

    names.forEach(function (n, i) {
      var m = p.meta[n] || { type: 'text' };
      var id = 'f' + i;
      var field = h('div', { class: 'field' }, h('label', { for: id, text: n }));
      if (m.type === 'choice') {
        var row = h('div', { class: 'chips chips-wrap', role: 'group', 'aria-label': n });
        var drawRow = function () {
          row.replaceChildren();
          m.options.forEach(function (o) {
            row.appendChild(h('button', { class: 'chip', type: 'button', 'aria-pressed': String(values[n] === o), text: o, onclick: function () {
              values[n] = values[n] === o ? '' : o; hap.sel(); drawRow(); paint();
            } }));
          });
        };
        drawRow();
        field.replaceChild(h('span', { class: 'label', text: n, style: 'margin-top:0' }), field.firstChild);
        field.appendChild(row);
      } else {
        var inp = m.type === 'paragraph' ? h('textarea', { class: 'textarea', id: id }) : h('input', { class: 'input', id: id, type: 'text', inputmode: m.type === 'number' ? 'decimal' : 'text' });
        inp.value = values[n] || '';
        inp.addEventListener('input', function () { values[n] = inp.value; paint(); });
        field.appendChild(inp);
      }
      wrap.appendChild(field);
    });
    wrap.appendChild(h('span', { class: 'label', text: 'Preview' }));
    wrap.appendChild(block);
    paint();

    Bottom.set({ text: 'Copy prompt', onClick: function () {
      var r = C.fill(p.content, values);
      if (r.unfilled) toast(plural(r.unfilled, 'blank') + ' left empty');
      doCopy(r.text, 'Copy prompt');
    } });
    return wrap;
  }

  /* ---------- screen: add or edit ---------- */

  function editView(params) {
    var existing = params.id ? find(params.id) : null;
    var d = existing
      ? { title: existing.title, description: existing.description, content: existing.content, categories: existing.categories.join(', '), tags: existing.tags.join(', '), meta: JSON.parse(JSON.stringify(existing.meta || {})) }
      : { title: '', description: '', content: '', categories: '', tags: '', meta: {} };
    var start = JSON.stringify(d);
    var wrap = h('section', { class: 'screen' });
    var errEl = h('p', { class: 'err hidden', role: 'alert' });
    var blankBox = h('div');

    function field(label, id, el, hint) {
      return h('div', { class: 'field' }, h('label', { for: id, text: label }), el, hint ? h('p', { class: 'hint', text: hint }) : null);
    }
    var title = h('input', { class: 'input', id: 'e-title', type: 'text', maxlength: '200', value: d.title });
    var desc = h('input', { class: 'input', id: 'e-desc', type: 'text', maxlength: '300', value: d.description });
    var content = h('textarea', { class: 'textarea tall', id: 'e-content' });
    content.value = d.content;
    var cats = h('input', { class: 'input', id: 'e-cats', type: 'text', value: d.categories, autocomplete: 'off' });
    var tags = h('input', { class: 'input', id: 'e-tags', type: 'text', value: d.tags, autocomplete: 'off' });
    var catChips = h('div', { class: 'chips chips-wrap' });

    function drawCatChips() {
      var have = C.list(cats.value).map(function (x) { return x.toLowerCase(); });
      catChips.replaceChildren();
      C.categoriesOf(lib.prompts).slice(0, 12).forEach(function (c) {
        var on = have.indexOf(c.name.toLowerCase()) >= 0;
        catChips.appendChild(h('button', { class: 'chip', type: 'button', 'aria-pressed': String(on), text: c.name, onclick: function () {
          var now = C.list(cats.value);
          cats.value = (on ? now.filter(function (x) { return x.toLowerCase() !== c.name.toLowerCase(); }) : now.concat([c.name])).join(', ');
          hap.sel(); drawCatChips();
        } }));
      });
    }
    function drawBlanks() {
      var names = C.detectBlanks(content.value);
      blankBox.replaceChildren();
      if (!names.length) return;
      blankBox.appendChild(h('span', { class: 'label', text: 'Blanks' }));
      names.forEach(function (n, i) {
        var m = d.meta[n] || { type: 'text' };
        var sel = h('select', { class: 'select', id: 'b-t' + i, 'aria-label': 'Type of ' + n });
        [['text', 'Short text'], ['paragraph', 'Long text'], ['choice', 'Choice'], ['number', 'Number']].forEach(function (o) {
          var op = h('option', { value: o[0], text: o[1] }); if (m.type === o[0]) op.selected = true; sel.appendChild(op);
        });
        var opts = h('input', { class: 'input', type: 'text', placeholder: 'Options, separated by commas', 'aria-label': 'Options for ' + n, value: (m.options || []).join(', ') });
        var def = h('input', { class: 'input', type: 'text', placeholder: 'Default (optional)', 'aria-label': 'Default for ' + n, value: m.default || '' });
        function store() {
          var e = { type: sel.value };
          var o = C.list(opts.value);
          if (e.type === 'choice' && o.length) e.options = o; else if (e.type === 'choice') e.type = 'text';
          if (def.value.trim()) e.default = def.value.trim();
          d.meta[n] = e;
        }
        function showOpts() { opts.classList.toggle('hidden', sel.value !== 'choice'); }
        sel.addEventListener('change', function () { showOpts(); store(); });
        opts.addEventListener('input', store); def.addEventListener('input', store);
        showOpts();
        blankBox.appendChild(h('div', { class: 'group' }, h('h2', { text: n }), h('div', { class: 'field' }, sel), h('div', { class: 'field' }, opts), h('div', { class: 'field', style: 'margin:0' }, def)));
      });
    }
    content.addEventListener('input', function () { clearTimeout(content._t); content._t = setTimeout(drawBlanks, 300); });
    cats.addEventListener('input', drawCatChips);

    addBack(wrap);
    wrap.appendChild(h('h1', { class: 'title', text: existing ? 'Edit prompt' : 'Add prompt' }));
    wrap.appendChild(field('Title', 'e-title', title));
    wrap.appendChild(field('Short description', 'e-desc', desc));
    wrap.appendChild(field('Prompt', 'e-content', content, 'Write a blank as [[topic]]. Each blank becomes a field when you fill the prompt.'));
    wrap.appendChild(blankBox);
    wrap.appendChild(field('Categories', 'e-cats', cats, 'Separate with commas.'));
    wrap.appendChild(catChips);
    wrap.appendChild(field('Tags', 'e-tags', tags, 'Separate with commas.'));
    wrap.appendChild(errEl);
    drawCatChips(); drawBlanks();

    function current() {
      return JSON.stringify({ title: title.value, description: desc.value, content: content.value, categories: cats.value, tags: tags.value, meta: d.meta });
    }
    var startNow = JSON.stringify({ title: title.value, description: desc.value, content: content.value, categories: cats.value, tags: tags.value, meta: d.meta });
    void start;
    cleanup = function () { /* nothing to release */ };
    cleanup.guard = function () {
      if (current() === startNow) return true;
      confirmBox('Discard changes?', 'What you typed on this screen will be lost.', 'Discard', true).then(function (ok) { if (ok) { cleanup.guard = null; back(); } });
      return false;
    };

    Bottom.set({ text: 'Save prompt', onClick: function () {
      if (!content.value.trim()) { errEl.textContent = 'Add the prompt text first.'; errEl.classList.remove('hidden'); content.focus(); hap.bad(); return; }
      var names = C.detectBlanks(content.value);
      var m = C.normaliseMeta(d.meta, names);
      var now = Date.now();
      var fields = {
        title: title.value.trim() || 'Untitled', description: desc.value.trim(), content: content.value,
        categories: C.list(cats.value), tags: C.list(tags.value), meta: m
      };
      var target = existing;
      commit(function (l) {
        if (target) { Object.assign(target, fields); target.updated = now; }
        else { target = Object.assign({ id: C.uid(), favorite: false, created: now, updated: now }, fields); l.prompts.unshift(target); }
      }).then(function (ok) {
        if (!ok) return;
        hap.ok(); toast('Saved');
        cleanup = null;
        stack = []; cur = { view: 'home', params: {} };
        stack.push(cur); cur = { view: 'prompt', params: { id: target.id } };
        draw(true);
      });
    } });
    return wrap;
  }

  /* ---------- screen: backup and restore ---------- */

  function backupView() {
    var wrap = h('section', { class: 'screen' });
    var prov = B.provider;
    var st = S.status();
    var u = S.usage();

    addBack(wrap);
    wrap.appendChild(h('h1', { class: 'title', text: 'Backup and restore' }));
    wrap.appendChild(h('p', { class: 'sub', text: 'Your prompts stay with you. A spare copy is one tap away.' }));

    var cloudText = { ok: 'Up to date', syncing: 'Saving', error: 'Paused', off: 'Not available here' }[st.cloud] || 'Unknown';
    var statGroup = h('div', { class: 'group' },
      h('h2', { text: 'Where your prompts are' }),
      h('div', { class: 'stat' }, h('span', { text: 'Prompts' }), h('span', { class: 'mono', text: String(lib.prompts.length) })),
      h('div', { class: 'stat' }, h('span', { text: 'Not backed up' }), h('span', { class: 'mono', text: plural(meta.dirty || 0, 'change') })),
      h('div', { class: 'stat' }, h('span', { text: 'Last export' }), h('span', { class: 'mono', text: when(meta.lastBackup) })),
      h('div', { class: 'stat' }, h('span', { text: 'This device' }), h('span', { text: 'Saved' })),
      h('div', { class: 'stat' }, h('span', { text: 'Telegram account copy' }), h('span', { text: cloudText })));
    if (st.cloud !== 'off') {
      var pct = Math.min(100, Math.round(u.ratio * 100));
      var meter = h('div', { class: 'meter' + (u.ratio >= 0.6 ? ' hot' : ''), role: 'img', 'aria-label': 'Telegram copy ' + pct + ' percent full' }, h('i'));
      meter.firstChild.style.width = Math.max(2, pct) + '%';
      statGroup.appendChild(meter);
      statGroup.appendChild(h('p', { class: 'hint', text: 'Telegram copy ' + pct + '% full.' + (st.omitted ? ' ' + plural(st.omitted, 'prompt') + ' not in the copy. Export a backup.' : '') }));
      if (st.cloud === 'error') statGroup.appendChild(h('p', { class: 'err', text: 'The Telegram copy could not be updated. Your prompts are still saved on this device. It will retry on the next change.' }));
    }
    wrap.appendChild(statGroup);

    /* export */
    var exp = h('div', { class: 'group' }, h('h2', { text: 'Export backup' }));
    var empty = !lib.prompts.length;
    exp.appendChild(h('p', { text: empty ? 'Add a prompt first.' : 'A Prompt Library Pro file. It also imports straight into the desktop app.' }));
    var split = prov.parts(lib);
    var acts = h('div', { class: 'actions' });
    acts.appendChild(h('button', { class: 'btn primary', type: 'button', disabled: empty, onclick: function () {
      var text = prov.text(lib);
      try {
        var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        var a = h('a', { href: url, download: prov.fileName(lib) });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
        markBackedUp(); hap.ok(); toast('Backup file created. If nothing downloaded, use Copy.'); draw(false);
      } catch (e) { toast('This device blocked the download. Use Copy instead.'); }
    } }, icon('download'), 'Download file'));
    if (split.parts.length <= 1) {
      acts.appendChild(h('button', { class: 'btn', type: 'button', disabled: empty, onclick: function () {
        var t = split.parts[0];
        copyText(t).then(function () { markBackedUp(); hap.ok(); toast('Backup copied. Paste it into Saved Messages.'); draw(false); }, function () { manualCopy(t); });
      } }, icon('copy'), 'Copy text'));
    }
    exp.appendChild(acts);
    if (split.parts.length > 1) {
      exp.appendChild(h('p', { class: 'hint', text: 'Telegram messages hold 4096 characters, so the copy comes in ' + split.parts.length + ' parts. Paste each into Saved Messages, in order.' }));
      var done = {};
      var pa = h('div', { class: 'actions' });
      split.parts.forEach(function (t, i) {
        pa.appendChild(h('button', { class: 'btn', type: 'button', text: 'Copy part ' + (i + 1) + ' of ' + split.parts.length, onclick: function (ev) {
          copyText(t).then(function () {
            done[i] = 1; hap.sel(); ev.target.textContent = 'Part ' + (i + 1) + ' copied';
            if (Object.keys(done).length === split.parts.length) { markBackedUp(); toast('All parts copied'); }
          }, function () { manualCopy(t); });
        } }));
      });
      exp.appendChild(pa);
      if (split.oversize) exp.appendChild(h('p', { class: 'err', text: plural(split.oversize, 'prompt') + ' too long for one message. Use Download file for a full backup.' }));
    }
    wrap.appendChild(exp);

    /* import */
    var imp = h('div', { class: 'group' }, h('h2', { text: 'Import' }),
      h('p', { text: 'Paste a backup (or Markdown from Prompt Library Pro), or choose a file.' }));
    var ta = h('textarea', { class: 'textarea', 'aria-label': 'Backup text', placeholder: 'Paste here', id: 'importText' });
    var fileIn = h('input', { type: 'file', accept: '.json,.md,.txt,application/json,text/plain,text/markdown', class: 'sr', id: 'importFile', tabindex: '-1' });
    var msg = h('p', { class: 'err hidden', role: 'alert' });
    function preview(text) {
      var r = C.parseImport(text);
      if (r.error) { msg.textContent = r.error; msg.classList.remove('hidden'); hap.bad(); return; }
      var plan = C.planImport(lib, r.prompts);
      go('preview', { incoming: r.prompts, add: plan.add, dup: plan.dup, skipped: r.skipped, format: r.format });
    }
    fileIn.addEventListener('change', function () {
      var f = fileIn.files && fileIn.files[0];
      if (!f) return;
      if (f.size > 8 * 1024 * 1024) { msg.textContent = 'That file is over 8 MB.'; msg.classList.remove('hidden'); return; }
      var fr = new FileReader();
      fr.onload = function () { preview(String(fr.result || '')); };
      fr.onerror = function () { msg.textContent = 'Could not read that file. Paste the text instead.'; msg.classList.remove('hidden'); };
      fr.readAsText(f);
    });
    imp.appendChild(ta);
    imp.appendChild(msg);
    imp.appendChild(h('div', { class: 'actions' },
      h('button', { class: 'btn primary', type: 'button', onclick: function () { msg.classList.add('hidden'); preview(ta.value); } }, icon('upload'), 'Preview import'),
      h('button', { class: 'btn', type: 'button', onclick: function () { fileIn.click(); } }, 'Choose file'),
      fileIn));
    wrap.appendChild(imp);

    /* undo */
    var undo = h('div', { class: 'group hidden' }, h('h2', { text: 'Undo last import' }),
      h('p', { text: 'Put your library back as it was before the last import or replace.' }));
    undo.appendChild(h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', text: 'Restore previous library', onclick: function () {
      S.readSafety().then(function (prev) {
        if (!prev) return;
        confirmBox('Restore previous library?', 'This replaces what is on screen with the copy taken before the last import.', 'Restore', false).then(function (ok) {
          if (!ok) return;
          var restored = C.merge(C.emptyLibrary(), prev);
          Object.keys(lib.deleted).forEach(function () { /* keep tombstones below */ });
          var now = Date.now();
          var ids = {}; restored.prompts.forEach(function (p) { ids[p.id] = 1; p.updated = now; });
          var removed = lib.prompts.filter(function (p) { return !ids[p.id]; });
          commit(function (l) {
            removed.forEach(function (p) { l.deleted[p.id] = now; });
            restored.prompts.forEach(function (p) { delete l.deleted[p.id]; });
            l.prompts = restored.prompts;
          }).then(function () { toast('Previous library restored'); resetHome(); });
        });
      });
    } })));
    wrap.appendChild(undo);
    S.readSafety().then(function (prev) { if (prev && prev.prompts.length) undo.classList.remove('hidden'); });

    Bottom.hide();
    return wrap;
  }

  /* ---------- screen: import preview ---------- */

  function previewView(params) {
    var wrap = h('section', { class: 'screen' });
    var mode = 'merge';
    var add = params.add, dup = params.dup;
    addBack(wrap);
    wrap.appendChild(h('h1', { class: 'title', text: 'Import preview' }));
    wrap.appendChild(h('p', { class: 'sub', text: params.format === 'json' ? 'Read as a Prompt Library Pro backup.' : 'Read as Markdown.' }));
    var summary = h('div', { class: 'group' },
      h('div', { class: 'stat' }, h('span', { text: 'New prompts' }), h('span', { class: 'mono', text: String(add.length) })),
      h('div', { class: 'stat' }, h('span', { text: 'Already in your library' }), h('span', { class: 'mono', text: String(dup.length) })),
      h('div', { class: 'stat' }, h('span', { text: 'Skipped, no prompt text' }), h('span', { class: 'mono', text: String(params.skipped) })));
    wrap.appendChild(summary);
    var modeRow = h('div', { class: 'chips', role: 'group', 'aria-label': 'Import mode' });
    function drawMode() {
      modeRow.replaceChildren(
        h('button', { class: 'chip', type: 'button', 'aria-pressed': String(mode === 'merge'), text: 'Add to my library', onclick: function () { mode = 'merge'; hap.sel(); drawMode(); setBottom(); } }),
        h('button', { class: 'chip', type: 'button', 'aria-pressed': String(mode === 'replace'), text: 'Replace my library', onclick: function () { mode = 'replace'; hap.sel(); drawMode(); setBottom(); } }));
    }
    drawMode();
    if (lib.prompts.length) wrap.appendChild(modeRow);
    wrap.appendChild(h('span', { class: 'label', text: 'First prompts' }));
    var list = h('div', { class: 'list' });
    params.incoming.slice(0, 5).forEach(function (p) {
      list.appendChild(h('div', { class: 'card' }, h('h3', { text: p.title }), p.description ? h('p', { text: p.description }) : null, h('div', { class: 'meta', text: p.categories.join(', ') })));
    });
    wrap.appendChild(list);

    function setBottom() {
      var n = mode === 'merge' ? add.length : params.incoming.length;
      Bottom.set({
        text: mode === 'merge' ? (n ? 'Import ' + plural(n, 'prompt') : 'Nothing new to import') : 'Replace with ' + plural(n, 'prompt'),
        disabled: mode === 'merge' && !n,
        onClick: run
      });
    }
    function run() {
      var go2 = function () {
        S.keepSafety(lib).then(function () {
          var now = Date.now(), count;
          return commit(function (l) {
            if (mode === 'merge') { add.forEach(function (p) { l.prompts.unshift(p); }); count = add.length; }
            else {
              l.prompts.forEach(function (p) { l.deleted[p.id] = now; });
              var seen = {}, keep = [];
              params.incoming.forEach(function (p) { var k = C.contentKey(p); if (!seen[k]) { seen[k] = 1; delete l.deleted[p.id]; keep.push(p); } });
              l.prompts = keep; count = keep.length;
            }
          }).then(function (ok) { if (ok) { hap.ok(); toast('Imported ' + plural(count, 'prompt')); resetHome(); } });
        });
      };
      if (mode === 'replace' && lib.prompts.length) {
        confirmBox('Replace your library?', 'Your ' + plural(lib.prompts.length, 'prompt') + ' will be replaced. You can undo this from Backup and restore.', 'Replace', true).then(function (ok) { if (ok) go2(); });
      } else go2();
    }
    setBottom();
    return wrap;
  }

  /* ---------- first run ---------- */

  function intro() {
    if (meta.seenIntro) return;
    sheet(function (box, close) {
      var cloud = S.cloudAvailable();
      box.appendChild(h('h2', { text: 'Your prompts stay with you.' }));
      box.appendChild(h('p', { text: 'No sign-up and no outside servers. Your library is saved on this device' + (cloud ? ' and inside your own Telegram account, so it follows you to a new phone.' : '. This version of Telegram cannot keep a copy in your account, so export a backup now and then.') }));
      box.appendChild(h('p', { text: 'Want a spare copy? Tap Backup and restore any time.' }));
      box.appendChild(h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', text: 'Got it', onclick: function () { meta.seenIntro = true; S.saveMeta(meta); close(); } })));
    });
  }

  /* ---------- start ---------- */

  function start() {
    if (inTg) {
      try { tg.ready(); tg.expand(); } catch (e) { /* none */ }
      try { tg.onEvent('themeChanged', applyTheme); } catch (e) { /* none */ }
      try { tg.BackButton.onClick(back); } catch (e) { /* none */ }
      try { if (tg.SettingsButton) { tg.SettingsButton.show(); tg.SettingsButton.onClick(function () { if (cur.view !== 'backup') go('backup', {}); }); } } catch (e) { /* none */ }
    }
    applyTheme();
    if (!inTg && window.matchMedia) { try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) { /* none */ } }
    S.onStatus(function () { if (cur.view === 'backup') draw(false); });
    S.init().then(function (r) {
      lib = r.library; meta = r.meta;
      resetHome();
      if (r.note === 'restored') toast('Restored from your Telegram account');
      else if (r.note === 'merged') toast('Updated from your other device');
      intro();
    }, function () {
      resetHome();
      toast('Could not open saved prompts');
    });
  }

  window.__pl = { state: function () { return { lib: lib, meta: meta, cur: cur }; } };
  start();
})();
