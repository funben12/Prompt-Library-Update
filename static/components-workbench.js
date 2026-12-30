/* Prompt Components workbench: shelf (materials), bench (pieces joined in order), output (the result).
   Layers on the live workspace in app.js through window.PL_pcw. Exposes window.PL_pcwBench. */
(function () {
  'use strict';

  var KEY_MODE = 'pl_pcw_mode';
  var KEY_RECENT = 'pl_pcw_recent';
  var PAGE = 48;
  var WS, PC, bench, ready = false;
  var mode = 'stack';
  var held = false;
  var markAfter = null; // null = end, 'start' = top, or the block the next piece joins after
  var fresh = [];
  var undoStack = [];
  var redoStack = [];
  var noteTimer = null;
  var typingSnap = null;
  var typingPushed = false;
  var shelf = { cat: null, q: '', limit: PAGE, idx: null, idxLen: 0, lcLabel: null, lcText: null, timer: null };
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  try { mode = localStorage.getItem(KEY_MODE) === 'board' ? 'board' : 'stack'; } catch (e) { /* default */ }

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function eff() { return held ? 'board' : mode; }
  function BLOCKS() { return PC.blocks(); }

  /* ───────── order, positions ───────── */

  function ordObjs() { return PC.ordered().map(function (o) { return o.b; }); }
  function sameOrder(want) {
    var o = ordObjs();
    return o.length === want.length && want.every(function (b, i) { return b === o[i]; });
  }
  function renormalise(list) {
    list.forEach(function (b, i) { b.x = 60; b.y = 60 + i * 300; });
  }
  function place(rest, b, slot) {
    var prev = rest[slot - 1], next = rest[slot];
    if (prev && next) { b.x = (prev.x + next.x) / 2; b.y = (prev.y + next.y) / 2; }
    else if (prev) { b.x = prev.x; b.y = prev.y + (prev.collapsed ? 72 : 260); }
    else if (next) { b.x = next.x; b.y = next.y - 260; }
    else { b.x = 60; b.y = 60; }
    var want = rest.slice();
    want.splice(slot, 0, b);
    if (!sameOrder(want)) renormalise(want);
  }
  function insertIndex(rest) {
    if (markAfter === 'start') return 0;
    if (markAfter && markAfter !== 'end') {
      var k = rest.indexOf(markAfter);
      if (k >= 0) return k + 1;
    }
    return rest.length;
  }
  function reorder(order) {
    var pos = PC.ordered().map(function (o) { return { x: o.b.x, y: o.b.y }; });
    order.forEach(function (b, k) { b.x = pos[k].x; b.y = pos[k].y; });
    if (!sameOrder(order)) renormalise(order);
  }

  /* ───────── undo ───────── */

  function snapJson(exclude) {
    return JSON.stringify(PC.list().filter(function (b) { return b !== exclude; }));
  }
  function pushUndo(json) {
    if (undoStack.length && undoStack[undoStack.length - 1] === json) return;
    undoStack.push(json);
    if (undoStack.length > 60) undoStack.shift();
    redoStack = [];
    syncUndo();
  }
  function snap(exclude) { pushUndo(snapJson(exclude)); }
  function syncUndo() {
    var u = $('#pcwWbUndo'), r = $('#pcwWbRedo');
    if (u) u.disabled = !undoStack.length;
    if (r) r.disabled = !redoStack.length;
  }
  function restore(json) {
    PC.setList(JSON.parse(json));
    markAfter = null;
    PC.render();
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapJson());
    restore(undoStack.pop());
    syncUndo();
    setNote('Undone', 2200);
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapJson());
    restore(redoStack.pop());
    syncUndo();
    setNote('Redone', 2200);
  }

  /* ───────── note line ───────── */

  function setNote(html, ttl) {
    var n = $('#pcwWbNote');
    if (!n) return;
    clearTimeout(noteTimer);
    n.innerHTML = html;
    n.classList.add('is-flash');
    if (ttl) noteTimer = setTimeout(function () { n.classList.remove('is-flash'); statusNote(); }, ttl);
  }
  function statusNote() {
    var n = $('#pcwWbNote');
    if (!n || n.classList.contains('is-flash')) return;
    if (eff() !== 'stack') { n.innerHTML = '<span class="pcw-wb-note-dim">Free layout. Reading order is top to bottom, left to right.</span>'; return; }
    var ord = ordObjs();
    if (!ord.length) { n.innerHTML = ''; return; }
    if (markAfter && markAfter !== 'end' && (markAfter === 'start' || ord.indexOf(markAfter) >= 0)) {
      var where = markAfter === 'start' ? 'at the top' : 'after ' + (ord.indexOf(markAfter) + 1) + ' · ' + esc(markAfter.label);
      n.innerHTML = 'Next piece joins <strong>' + where + '</strong> <button type="button" class="pcw-wb-link" data-wb="end">Back to the end</button>';
    } else {
      n.innerHTML = '<span class="pcw-wb-note-dim">Next piece joins at the end</span>';
    }
  }

  /* ───────── bench rendering ───────── */

  function pieceHtml(o, k, total) {
    var b = o.b, i = o.i;
    var blanks = PC.blanks(b.text);
    var folded = !!b.collapsed;
    var snip = esc(String(b.text).replace(/\s+/g, ' ').slice(0, 120));
    return '<article class="pcw-piece' + (folded ? ' is-folded' : '') + '" data-i="' + i + '" data-k="' + k + '" style="--blk-color:' + PC.catColor(b.cat) + '">' +
      '<div class="pcw-node" aria-hidden="true"><span>' + (k + 1) + '</span></div>' +
      '<div class="pcw-plate">' +
      '<header class="pcw-plate-head">' +
      '<span class="pcw-grip" draggable="true" title="Drag to move this piece" aria-label="Drag to reorder"><span class="material-symbols-outlined">drag_indicator</span></span>' +
      '<button type="button" class="pcw-plate-label" data-wb="fold" title="Fold or unfold" aria-expanded="' + (!folded) + '">' + esc(b.label) + '</button>' +
      (blanks ? '<button type="button" class="pcw-plate-blanks" data-wb="blank" title="Jump to the next blank">' + blanks + (blanks === 1 ? ' blank' : ' blanks') + '</button>' : '') +
      '<span class="pcw-plate-snip">' + snip + '</span>' +
      '<span class="pcw-plate-actions">' +
      '<button type="button" class="pcw-act" data-wb="up" title="Move up (Alt+Up)" aria-label="Move up"' + (k === 0 ? ' disabled' : '') + '><span class="material-symbols-outlined">arrow_upward</span></button>' +
      '<button type="button" class="pcw-act" data-wb="down" title="Move down (Alt+Down)" aria-label="Move down"' + (k === total - 1 ? ' disabled' : '') + '><span class="material-symbols-outlined">arrow_downward</span></button>' +
      '<button type="button" class="pcw-act" data-wb="split" title="Split in two at the cursor" aria-label="Split"><span class="material-symbols-outlined">content_cut</span></button>' +
      '<button type="button" class="pcw-act" data-wb="dup" title="Duplicate" aria-label="Duplicate"><span class="material-symbols-outlined">content_copy</span></button>' +
      '<button type="button" class="pcw-act pcw-act-remove" data-wb="remove" title="Take off the bench" aria-label="Remove"><span class="material-symbols-outlined">close</span></button>' +
      '</span></header>' +
      '<div class="pcw-plate-body"><textarea rows="1" spellcheck="false" data-i="' + i + '" aria-label="' + esc(b.label) + '">' + esc(b.text) + '</textarea></div>' +
      '</div></article>';
  }

  function slotHtml(k, ord) {
    var above = ord[k - 1], below = ord[k];
    var isMark = false;
    if (markAfter === 'start') isMark = k === 0;
    else if (markAfter && markAfter !== 'end') isMark = above && above.b === markAfter;
    else isMark = k === ord.length;
    var ca = above ? PC.catColor(above.b.cat) : 'transparent';
    var cb = below ? PC.catColor(below.b.cat) : 'transparent';
    return '<div class="pcw-slot' + (isMark ? ' is-mark' : '') + (!above ? ' is-first' : '') + (!below ? ' is-last' : '') + '" data-slot="' + k + '" style="--above:' + ca + ';--below:' + cb + '">' +
      '<span class="pcw-joint"></span>' +
      '<span class="pcw-slot-body">' +
      '<button type="button" class="pcw-slot-pick" data-wb="mark" title="Next piece joins here"><span class="material-symbols-outlined">add</span><span class="pcw-slot-label">' + (isMark ? 'Next piece joins here' : 'Insert here') + '</span></button>' +
      (above && below ? '<button type="button" class="pcw-slot-fuse" data-wb="fuse" title="Fuse these two pieces into one"><span class="material-symbols-outlined">join_inner</span> Fuse</button>' : '') +
      '</span></div>';
  }

  function emptyHtml() {
    return '<div class="pcw-bench-empty">' +
      '<div class="pcw-bench-empty-mark" aria-hidden="true"><span></span><span></span><span></span></div>' +
      '<h3>The bench is clear</h3>' +
      '<p>Take a piece from the shelf and it lands here. Pieces join in the order they sit, and the result builds on the right.</p>' +
      '<div class="pcw-bench-recipes">' +
      '<button type="button" data-qs="essential"><strong>Essential structure</strong><small>Role, Context, Task, Output Format</small></button>' +
      '<button type="button" data-qs="reasoning"><strong>Reasoning prompt</strong><small>Six pieces, with step by step thinking</small></button>' +
      '<button type="button" data-qs="frameworks"><strong>Start from a framework</strong><small>Ready-made prompt structures</small></button>' +
      '<button type="button" data-wb-open="ai"><strong>Describe it, let AI build</strong><small>Watch the pieces assemble</small></button>' +
      '</div></div>';
  }

  function sizeAreas() {
    var tas = $$('textarea', bench).filter(function (t) { return !t.closest('.is-folded'); });
    tas.forEach(function (t) { t.style.height = 'auto'; });
    tas.forEach(function (t) { t.style.height = Math.min(t.scrollHeight + 2, 420) + 'px'; });
  }

  var pending = null;
  // Many adds in one go (a framework, the kit) draw once, after the last one
  function render() {
    if (!ready) return;
    if (!pending) {
      var before = new Map();
      $$('.pcw-piece', bench).forEach(function (el) {
        var b = PC.list()[+el.dataset.i];
        if (b) before.set(b, el.getBoundingClientRect().top);
      });
      pending = before;
      Promise.resolve().then(flush);
    }
  }
  function flush() {
    if (!pending) return;
    var before = pending;
    pending = null;
    drawBench(before);
  }
  function drawBench(before) {
    var scroller = bench.parentNode;
    var top = scroller ? scroller.scrollTop : 0;
    var ord = PC.ordered();
    var html = '';
    if (!ord.length) {
      html = emptyHtml();
    } else {
      ord.forEach(function (o, k) { html += slotHtml(k, ord) + pieceHtml(o, k, ord.length); });
      html += slotHtml(ord.length, ord);
    }
    bench.innerHTML = html;
    sizeAreas();
    if (scroller) scroller.scrollTop = top;

    var list = PC.list();
    var landed = fresh.slice();
    fresh = [];
    $$('.pcw-piece', bench).forEach(function (el) {
      var b = list[+el.dataset.i];
      if (!b) return;
      if (landed.indexOf(b) >= 0) {
        el.classList.add('is-landing');
        var s = el.previousElementSibling;
        if (s) s.classList.add('is-snap');
      } else if (!reduced && before.has(b)) {
        var d = before.get(b) - el.getBoundingClientRect().top;
        if (Math.abs(d) > 2 && el.animate) {
          el.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'translateY(0)' }], { duration: 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
        }
      }
    });
    if (landed.length && !reduced) {
      var last = $('.pcw-piece.is-landing:last-of-type', bench) || $$('.pcw-piece.is-landing', bench).pop();
      if (last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    var fb = $('#pcwWbFold');
    if (fb) {
      var allFolded = list.length && list.every(function (b) { return b.collapsed; });
      fb.querySelector('.material-symbols-outlined').textContent = allFolded ? 'unfold_more' : 'unfold_less';
      fb.title = allFolded ? 'Unfold every piece' : 'Fold every piece';
    }
    syncUndo();
    statusNote();
  }

  /* ───────── actions ───────── */

  function pieceFrom(el) {
    var p = el.closest('.pcw-piece');
    return p ? { el: p, b: PC.list()[+p.dataset.i], k: +p.dataset.k } : null;
  }
  function commit() { PC.render(); flush(); }

  function move(b, dir) {
    var ord = ordObjs();
    var k = ord.indexOf(b), t = k + dir;
    if (k < 0 || t < 0 || t >= ord.length) return;
    snap();
    ord.splice(k, 1);
    ord.splice(t, 0, b);
    reorder(ord);
    commit();
  }
  function moveToSlot(b, slot) {
    var ord = ordObjs();
    var k = ord.indexOf(b);
    if (k < 0 || slot === k || slot === k + 1) return;
    snap();
    ord.splice(k, 1);
    ord.splice(slot > k ? slot - 1 : slot, 0, b);
    reorder(ord);
    commit();
  }
  function remove(b, el) {
    var go = function () {
      snap();
      var list = PC.list();
      list.splice(list.indexOf(b), 1);
      if (markAfter === b) markAfter = null;
      commit();
      setNote('Took off <strong>' + esc(b.label) + '</strong> <button type="button" class="pcw-wb-link" data-wb="undo">Undo</button>', 7000);
    };
    if (reduced || !el) { go(); return; }
    el.classList.add('is-leaving');
    setTimeout(go, 170);
  }
  function duplicate(b) {
    snap();
    var c = JSON.parse(JSON.stringify(b));
    PC.list().push(c);
    var rest = ordObjs().filter(function (x) { return x !== c; });
    place(rest, c, rest.indexOf(b) + 1);
    fresh.push(c);
    commit();
  }
  function split(b, el) {
    var ta = $('textarea', el);
    var text = ta.value, at = ta.selectionStart;
    var cut = -1;
    if (at > 0 && at < text.length) cut = at;
    else {
      var m = /\n\s*\n/.exec(text);
      if (m) cut = m.index + m[0].length;
    }
    var head = cut > 0 ? text.slice(0, cut).replace(/\s+$/, '') : '';
    var tail = cut > 0 ? text.slice(cut).replace(/^\s+/, '') : '';
    if (!head || !tail) { setNote('Put the cursor where the piece should split', 3500); ta.focus(); return; }
    snap();
    b.text = head;
    var c = JSON.parse(JSON.stringify(b));
    c.text = tail;
    c.label = b.label + ' (2)';
    PC.list().push(c);
    var rest = ordObjs().filter(function (x) { return x !== c; });
    place(rest, c, rest.indexOf(b) + 1);
    fresh.push(c);
    commit();
  }
  function fuse(k) {
    var ord = ordObjs();
    var a = ord[k - 1], c = ord[k];
    if (!a || !c) return;
    snap();
    a.text = (a.text.replace(/\s+$/, '') + '\n\n' + c.text.replace(/^\s+/, '')).trim();
    if (a.label !== c.label) a.label = a.label + ' + ' + c.label;
    var list = PC.list();
    list.splice(list.indexOf(c), 1);
    if (markAfter === c) markAfter = a;
    commit();
    var el = $$('.pcw-piece', bench).filter(function (x) { return PC.list()[+x.dataset.i] === a; })[0];
    if (el) el.classList.add('is-fused');
    setNote('Fused into one piece <button type="button" class="pcw-wb-link" data-wb="undo">Undo</button>', 6000);
  }
  function foldAll() {
    var list = PC.list();
    var allFolded = list.length && list.every(function (b) { return b.collapsed; });
    list.forEach(function (b) { b.collapsed = !allFolded; });
    commit();
  }

  function blankRe() { return /\[[^\[\]\n]{1,60}\]/g; }
  function selectBlank(ta, n) {
    var m, count = 0, v = ta.value, re = blankRe(), pick = null;
    if (n == null) {
      var from = document.activeElement === ta ? ta.selectionEnd : 0;
      var first = null;
      while ((m = re.exec(v))) {
        if (!first) first = m;
        if (m.index >= from) { pick = m; break; }
      }
      pick = pick || first;
    } else {
      while ((m = re.exec(v))) { if (count++ === n) { pick = m; break; } }
    }
    if (!pick) return;
    ta.focus();
    ta.setSelectionRange(pick.index, pick.index + pick[0].length);
    if (ta.scrollIntoView) ta.scrollIntoView({ block: 'nearest' });
  }
  function jumpBlank(b, n) {
    if (b.collapsed) { b.collapsed = false; commit(); }
    var el = $$('.pcw-piece', bench).filter(function (x) { return PC.list()[+x.dataset.i] === b; })[0];
    if (!el) return;
    selectBlank($('textarea', el), n);
  }

  function setMark(k) {
    var ord = PC.ordered();
    if (k >= ord.length) markAfter = null;
    else if (k === 0) markAfter = 'start';
    else markAfter = ord[k - 1].b;
    render();
  }

  /* landing hook used by app.js addBlock */
  function landed(b) {
    var rest = ordObjs().filter(function (x) { return x !== b; });
    snap(b);
    var slot = insertIndex(rest);
    place(rest, b, slot);
    fresh.push(b);
    if (markAfter && markAfter !== 'end') markAfter = b;
  }

  /* ───────── bench events ───────── */

  function onBenchClick(e) {
    var rec = e.target.closest('[data-qs],[data-wb-open]');
    if (rec && rec.dataset.wbOpen === 'ai') { var ai = $('#pcwAiBuildBtn'); if (ai) ai.click(); return; }
    var t = e.target.closest('[data-wb]');
    if (!t) return;
    var what = t.dataset.wb;
    if (what === 'undo') { undo(); return; }
    if (what === 'end') { markAfter = null; render(); return; }
    var slot = t.closest('.pcw-slot');
    if (slot) {
      var k = +slot.dataset.slot;
      if (what === 'mark') setMark(k);
      else if (what === 'fuse') fuse(k);
      return;
    }
    var p = pieceFrom(t);
    if (!p || !p.b) return;
    if (what === 'fold') { p.b.collapsed = !p.b.collapsed; commit(); }
    else if (what === 'blank') jumpBlank(p.b, null);
    else if (what === 'up') move(p.b, -1);
    else if (what === 'down') move(p.b, 1);
    else if (what === 'dup') duplicate(p.b);
    else if (what === 'split') split(p.b, p.el);
    else if (what === 'remove') remove(p.b, p.el);
  }

  function onBenchFocusIn(e) {
    var ta = e.target;
    if (ta.tagName !== 'TEXTAREA') return;
    typingSnap = snapJson();
    typingPushed = false;
  }
  function onBenchInput(e) {
    var ta = e.target;
    if (ta.tagName !== 'TEXTAREA') return;
    var b = PC.list()[+ta.dataset.i];
    if (!b) return;
    if (!typingPushed && typingSnap) { pushUndo(typingSnap); typingPushed = true; }
    b.text = ta.value;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight + 2, 420) + 'px';
    var plate = ta.closest('.pcw-piece');
    var n = PC.blanks(b.text);
    var chip = $('.pcw-plate-blanks', plate);
    if (chip) {
      if (n) chip.textContent = n + (n === 1 ? ' blank' : ' blanks'); else chip.remove();
    } else if (n) {
      var c = document.createElement('button');
      c.type = 'button'; c.className = 'pcw-plate-blanks'; c.dataset.wb = 'blank'; c.title = 'Jump to the next blank';
      c.textContent = n + (n === 1 ? ' blank' : ' blanks');
      $('.pcw-plate-label', plate).after(c);
    }
    $('.pcw-plate-snip', plate).textContent = String(b.text).replace(/\s+/g, ' ').slice(0, 120);
    PC.save();
    PC.preview();
    PC.stats();
  }

  /* drag and drop onto the bench */
  var dragPiece = null;
  function slotFromY(y) {
    var els = $$('.pcw-piece', bench);
    for (var k = 0; k < els.length; k++) {
      var r = els[k].getBoundingClientRect();
      if (y < r.top + r.height / 2) return k;
    }
    return els.length;
  }
  function showDrop(k) {
    $$('.pcw-slot.drop-here', bench).forEach(function (s) { s.classList.remove('drop-here'); });
    var s = $('.pcw-slot[data-slot="' + k + '"]', bench);
    if (s) s.classList.add('drop-here');
  }
  function clearDrop() {
    bench.classList.remove('is-receiving');
    $$('.pcw-slot.drop-here', bench).forEach(function (s) { s.classList.remove('drop-here'); });
  }
  function kinds(e) {
    var t = Array.prototype.slice.call(e.dataTransfer.types || []);
    return { move: t.indexOf('pcw-move') >= 0, block: t.indexOf('pcw-block') >= 0, fw: t.indexOf('pcw-fw') >= 0 };
  }
  function onDragOver(e) {
    var k = kinds(e);
    if (!k.move && !k.block && !k.fw) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = k.move ? 'move' : 'copy';
    bench.classList.add('is-receiving');
    // Long benches: carrying near the top or bottom edge scrolls
    var sc = bench.parentNode, r = sc.getBoundingClientRect(), edge = 72;
    if (e.clientY < r.top + edge) sc.scrollTop -= Math.ceil((r.top + edge - e.clientY) / 4);
    else if (e.clientY > r.bottom - edge) sc.scrollTop += Math.ceil((e.clientY - (r.bottom - edge)) / 4);
    showDrop(slotFromY(e.clientY));
  }
  function onDrop(e) {
    var k = kinds(e);
    if (!k.move && !k.block && !k.fw) return;
    e.preventDefault();
    var slot = slotFromY(e.clientY);
    clearDrop();
    if (k.move) {
      if (dragPiece) moveToSlot(dragPiece, slot);
      return;
    }
    var ord = PC.ordered();
    markAfter = slot >= ord.length ? null : slot === 0 ? 'start' : ord[slot - 1].b;
    if (k.block) {
      var b = BLOCKS()[parseInt(e.dataTransfer.getData('pcw-block'), 10)];
      if (b) { remember(b); PC.add(b.label, b.text, b.cat); }
    } else {
      var f = PC.frameworks()[parseInt(e.dataTransfer.getData('pcw-fw'), 10)];
      if (f) PC.addFw(f);
    }
  }
  function onGripDragStart(e) {
    var grip = e.target.closest && e.target.closest('.pcw-grip');
    if (!grip) return;
    var p = pieceFrom(grip);
    if (!p || !p.b) return;
    dragPiece = p.b;
    e.dataTransfer.setData('pcw-move', String(p.k));
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setDragImage(p.el, 24, 20); } catch (err) { /* default image */ }
    requestAnimationFrame(function () { p.el.classList.add('is-lifted'); });
  }
  function onGripDragEnd() {
    dragPiece = null;
    $$('.pcw-piece.is-lifted', bench).forEach(function (el) { el.classList.remove('is-lifted'); });
    clearDrop();
  }

  /* output: pieces and blanks echo the bench */
  function decorate(pre) {
    PC = PC || window.PL_pcw;
    var ord = PC.ordered();
    var any = ord.some(function (o) { return (o.b.text || '').trim(); });
    if (!any) { pre.textContent = ''; return; }
    pre.textContent = '';
    var first = true;
    ord.forEach(function (o) {
      var t = (o.b.text || '').trim();
      if (!t) return;
      if (!first) pre.appendChild(document.createTextNode('\n\n'));
      first = false;
      var seg = document.createElement('span');
      seg.className = 'pcw-out-seg';
      seg.dataset.i = o.i;
      seg.style.setProperty('--blk-color', PC.catColor(o.b.cat));
      var re = blankRe(), last = 0, m, n = 0;
      while ((m = re.exec(t))) {
        if (m.index > last) seg.appendChild(document.createTextNode(t.slice(last, m.index)));
        var bl = document.createElement('span');
        bl.className = 'pcw-out-blank';
        bl.dataset.n = n++;
        bl.textContent = m[0];
        seg.appendChild(bl);
        last = m.index + m[0].length;
      }
      if (last < t.length) seg.appendChild(document.createTextNode(t.slice(last)));
      pre.appendChild(seg);
    });
  }
  function echo(el, on) {
    var seg = el.closest('.pcw-out-seg');
    var piece = el.closest('.pcw-piece');
    if (seg) {
      var p = $('.pcw-piece[data-i="' + seg.dataset.i + '"]', bench);
      if (p) p.classList.toggle('is-echo', on);
    } else if (piece) {
      var s = $('#pcwPreviewText .pcw-out-seg[data-i="' + piece.dataset.i + '"]');
      if (s) s.classList.toggle('is-echo', on);
    }
  }
  function onOutClick(e) {
    var bl = e.target.closest('.pcw-out-blank');
    if (!bl) return;
    var seg = bl.closest('.pcw-out-seg');
    var b = PC.list()[+seg.dataset.i];
    if (!b) return;
    if (eff() !== 'stack') { setNote('Switch to the bench to fill a blank in place', 3000); return; }
    jumpBlank(b, +bl.dataset.n);
  }

  /* ───────── shelf ───────── */

  function recents() {
    try { return JSON.parse(localStorage.getItem(KEY_RECENT) || '[]') || []; } catch (e) { return []; }
  }
  function remember(b) {
    var r = recents().filter(function (x) { return !(x.l === b.label && x.c === b.cat); });
    r.unshift({ l: b.label, c: b.cat });
    try { localStorage.setItem(KEY_RECENT, JSON.stringify(r.slice(0, 16))); } catch (e) { /* storage full */ }
  }
  function buildIndex() {
    var B = BLOCKS();
    if (shelf.idx && shelf.idxLen === B.length) return;
    shelf.idx = {};
    shelf.idxLen = B.length;
    shelf.lcLabel = null;
    shelf.lcText = null;
    B.forEach(function (b, i) { (shelf.idx[b.cat] = shelf.idx[b.cat] || []).push(i); });
  }
  function recentIdx() {
    buildIndex();
    var out = [];
    recents().forEach(function (r) {
      var list = shelf.idx[r.c] || [];
      for (var i = 0; i < list.length; i++) {
        var b = BLOCKS()[list[i]];
        if (b.label === r.l) { out.push(list[i]); break; }
      }
    });
    return out;
  }
  function catMeta(id) {
    return PC.cats().filter(function (c) { return c.id === id; })[0];
  }

  function rowHtml(gi) {
    var b = BLOCKS()[gi];
    var n = PC.blanks(b.text);
    return '<div class="pcw-shelf-row" role="listitem" tabindex="0" draggable="true" data-wb-block="' + gi + '" style="--blk-color:' + PC.catColor(b.cat) + '">' +
      '<span class="pcw-shelf-row-main"><span class="pcw-shelf-row-top"><span class="pcw-shelf-row-label">' + esc(b.label) + '</span>' +
      (n ? '<span class="pcw-shelf-row-n" title="' + n + ' blanks to fill">' + n + '</span>' : '') + '</span>' +
      '<span class="pcw-shelf-row-snip">' + esc(String(b.text).replace(/\s+/g, ' ').slice(0, 90)) + '</span></span>' +
      '<button type="button" class="pcw-shelf-peek" data-wb-peek="' + gi + '" title="Read it first" aria-label="Preview ' + esc(b.label) + '"><span class="material-symbols-outlined">visibility</span></button>' +
      '<span class="material-symbols-outlined pcw-shelf-add" aria-hidden="true">add</span></div>';
  }
  function fwRowHtml(fi) {
    var f = PC.frameworks()[fi];
    return '<div class="pcw-shelf-row pcw-shelf-fw" role="listitem" tabindex="0" draggable="true" data-wb-fw="' + fi + '">' +
      '<span class="pcw-shelf-badge">' + esc(f.badge) + '</span>' +
      '<span class="pcw-shelf-row-main"><span class="pcw-shelf-row-top"><span class="pcw-shelf-row-label">' + esc(f.name) + '</span></span>' +
      '<span class="pcw-shelf-row-snip">' + esc(f.desc || '') + '</span></span>' +
      '<span class="material-symbols-outlined pcw-shelf-add" aria-hidden="true">add</span></div>';
  }

  function searchHits(q) {
    var B = BLOCKS();
    buildIndex();
    if (!shelf.lcLabel) shelf.lcLabel = B.map(function (b) { return String(b.label).toLowerCase(); });
    if (!shelf.lcText) shelf.lcText = B.map(function (b) { return String(b.text).toLowerCase(); });
    var byLabel = [], byText = [];
    for (var i = 0; i < B.length; i++) {
      if (shelf.lcLabel[i].indexOf(q) >= 0) byLabel.push(i);
      else if (shelf.lcText[i].indexOf(q) >= 0) byText.push(i);
    }
    var fw = [];
    PC.frameworks().forEach(function (f, fi) {
      if (String(f.badge).toLowerCase().indexOf(q) >= 0 || String(f.name).toLowerCase().indexOf(q) >= 0 || String(f.desc || '').toLowerCase().indexOf(q) >= 0) fw.push(fi);
    });
    return { blocks: byLabel.concat(byText), fw: fw };
  }

  function renderShelf() {
    if (!ready) return;
    buildIndex();
    var list = $('#pcwShelfList');
    var q = shelf.q.trim().toLowerCase();
    var html = '', total = 0, shown = 0, title = '';
    if (q.length >= 2) {
      var h = searchHits(q);
      total = h.blocks.length + h.fw.length;
      title = 'Results';
      var fwShown = h.fw.slice(0, 6);
      fwShown.forEach(function (fi) { html += fwRowHtml(fi); });
      var room = Math.max(0, shelf.limit - fwShown.length);
      h.blocks.slice(0, room).forEach(function (gi) { html += rowHtml(gi); });
      shown = fwShown.length + Math.min(room, h.blocks.length);
      if (!total) html = '<div class="pcw-shelf-empty">Nothing matches &ldquo;' + esc(shelf.q.trim()) + '&rdquo;.<br>Try a shorter word.</div>';
    } else if (shelf.cat === '__fw') {
      var fws = PC.frameworks();
      total = fws.length;
      for (var i = 0; i < Math.min(total, shelf.limit); i++) html += fwRowHtml(i);
      shown = Math.min(total, shelf.limit);
    } else if (shelf.cat === '__recent') {
      var r = recentIdx();
      total = r.length;
      r.forEach(function (gi) { html += rowHtml(gi); });
      shown = total;
      if (!total) html = '<div class="pcw-shelf-empty">Pieces you use show up here, within reach.</div>';
    } else {
      var arr = shelf.idx[shelf.cat] || [];
      total = arr.length;
      arr.slice(0, shelf.limit).forEach(function (gi) { html += rowHtml(gi); });
      shown = Math.min(total, shelf.limit);
      if (!total) html = '<div class="pcw-shelf-empty">Nothing on this shelf yet.</div>';
    }
    if (shown < total) {
      html += '<button type="button" class="pcw-shelf-more" data-wb-more="1">Show ' + Math.min(PAGE, total - shown) + ' more <span>' + shown + ' of ' + total + '</span></button>';
    }
    list.innerHTML = html;
    var catBtn = $('#pcwShelfCatBtn');
    if (catBtn) catBtn.classList.toggle('is-searching', q.length >= 2);
    paintCatBtn(q.length >= 2 ? total : null);
  }

  function paintCatBtn(resultCount) {
    var name = $('#pcwShelfCatName'), dot = $('#pcwShelfCatDot'), cnt = $('#pcwShelfCatCount');
    var label, color, count;
    if (resultCount != null) { label = 'Search results'; color = 'var(--ink-3)'; count = resultCount; }
    else if (shelf.cat === '__fw') { label = 'Frameworks'; color = 'var(--accent)'; count = PC.frameworks().length; }
    else if (shelf.cat === '__recent') { label = 'Recently used'; color = 'var(--accent)'; count = recents().length; }
    else { var m = catMeta(shelf.cat); label = m ? m.label : 'Pieces'; color = m ? m.color : 'var(--accent)'; count = (shelf.idx[shelf.cat] || []).length; }
    name.textContent = label;
    dot.style.background = color;
    cnt.textContent = count.toLocaleString();
  }

  function renderCats() {
    buildIndex();
    var box = $('#pcwShelfCats');
    var h = '';
    function item(id, label, color, count, icon) {
      return '<button type="button" class="pcw-shelf-cat' + (shelf.cat === id ? ' is-on' : '') + '" data-wb-cat="' + id + '" style="--cat-color:' + color + '">' +
        '<span class="pcw-shelf-dot"></span><span class="pcw-shelf-cat-name">' + esc(label) + '</span><span class="pcw-shelf-cat-count">' + count.toLocaleString() + '</span></button>';
    }
    var rc = recents().length;
    if (rc) h += item('__recent', 'Recently used', 'var(--accent)', rc);
    PC.cats().forEach(function (c) {
      var n = (shelf.idx[c.id] || []).length;
      h += item(c.id, c.label, c.color, n);
    });
    h += item('__fw', 'Frameworks', 'var(--accent)', PC.frameworks().length);
    box.innerHTML = h;
  }

  function toggleCats(open) {
    var box = $('#pcwShelfCats'), btn = $('#pcwShelfCatBtn');
    if (open == null) open = box.hidden;
    if (open) renderCats();
    box.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    WS.classList.toggle('pcw-cats-open', open);
  }
  function pickCat(id) {
    shelf.cat = id;
    shelf.limit = PAGE;
    shelf.q = '';
    $('#pcwShelfSearch').value = '';
    toggleCats(false);
    renderShelf();
    $('#pcwShelfList').scrollTop = 0;
  }

  function addFromShelf(gi, row) {
    var b = BLOCKS()[gi];
    if (!b) return;
    remember(b);
    PC.add(b.label, b.text, b.cat);
    if (row) {
      row.classList.add('is-taken');
      setTimeout(function () { row.classList.remove('is-taken'); }, 420);
    }
  }

  function onShelfClick(e) {
    var more = e.target.closest('[data-wb-more]');
    if (more) { shelf.limit += PAGE; renderShelf(); return; }
    var peek = e.target.closest('[data-wb-peek]');
    if (peek) {
      var b = BLOCKS()[+peek.dataset.wbPeek];
      if (b && typeof window.openPreviewModal === 'function') {
        window.openPreviewModal({
          icon: b.icon, title: b.label, text: b.text, insertLabel: 'Add to bench',
          onInsert: function (text) { remember(b); PC.add(b.label, text, b.cat); }
        });
      }
      return;
    }
    var row = e.target.closest('[data-wb-block]');
    if (row) { addFromShelf(+row.dataset.wbBlock, row); return; }
    var fw = e.target.closest('[data-wb-fw]');
    if (fw) {
      var f = PC.frameworks()[+fw.dataset.wbFw];
      if (f) PC.addFw(f);
    }
  }
  function onShelfKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var row = e.target.closest && e.target.closest('.pcw-shelf-row');
    if (!row || e.target.closest('button')) return;
    e.preventDefault();
    row.click();
  }
  function onShelfDragStart(e) {
    var row = e.target.closest && e.target.closest('.pcw-shelf-row');
    if (!row) return;
    if (row.dataset.wbBlock != null) e.dataTransfer.setData('pcw-block', row.dataset.wbBlock);
    else e.dataTransfer.setData('pcw-fw', row.dataset.wbFw);
    e.dataTransfer.effectAllowed = 'copy';
    row.classList.add('is-carried');
    if (eff() === 'stack') bench.classList.add('is-receiving');
  }
  function onShelfDragEnd(e) {
    var row = e.target.closest && e.target.closest('.pcw-shelf-row');
    if (row) row.classList.remove('is-carried');
    clearDrop();
  }

  /* ───────── mode ───────── */

  function applyMode() {
    var m = eff();
    WS.dataset.pcwMode = m;
    $$('[data-wb-mode]', WS).forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.wbMode === mode)); });
  }
  function setMode(m) {
    mode = m;
    try { localStorage.setItem(KEY_MODE, m); } catch (e) { /* storage blocked */ }
    applyMode();
    PC.render();
    if (m === 'board') requestAnimationFrame(function () { PC.fit(); });
    statusNote();
  }
  function hold(on) {
    held = !!on;
    if (!ready) return;
    applyMode();
    if (!on) PC.render();
  }

  /* ───────── wiring ───────── */

  function wire() {
    bench.addEventListener('click', onBenchClick);
    bench.addEventListener('focusin', onBenchFocusIn);
    bench.addEventListener('input', onBenchInput);
    bench.addEventListener('dragstart', onGripDragStart);
    bench.addEventListener('dragend', onGripDragEnd);
    bench.addEventListener('dragover', onDragOver);
    bench.addEventListener('dragleave', function (e) { if (!bench.contains(e.relatedTarget)) clearDrop(); });
    bench.addEventListener('drop', onDrop);
    bench.addEventListener('mouseover', function (e) { var t = e.target.closest('.pcw-piece'); if (t) echo(t, true); });
    bench.addEventListener('mouseout', function (e) { var t = e.target.closest('.pcw-piece'); if (t) echo(t, false); });

    var out = $('#pcwPreviewText');
    out.addEventListener('click', onOutClick);
    out.addEventListener('mouseover', function (e) { var s = e.target.closest('.pcw-out-seg'); if (s) echo(s, true); });
    out.addEventListener('mouseout', function (e) { var s = e.target.closest('.pcw-out-seg'); if (s) echo(s, false); });

    var sh = $('#pcwShelf');
    sh.addEventListener('click', onShelfClick);
    sh.addEventListener('keydown', onShelfKey);
    sh.addEventListener('dragstart', onShelfDragStart);
    sh.addEventListener('dragend', onShelfDragEnd);
    $('#pcwShelfCatBtn').addEventListener('click', function () { toggleCats(); });
    $('#pcwShelfCats').addEventListener('click', function (e) {
      var c = e.target.closest('[data-wb-cat]');
      if (c) pickCat(c.dataset.wbCat);
    });
    var input = $('#pcwShelfSearch');
    input.addEventListener('input', function () {
      clearTimeout(shelf.timer);
      shelf.timer = setTimeout(function () {
        shelf.q = input.value;
        shelf.limit = PAGE;
        if (shelf.q.trim().length >= 2 && !$('#pcwShelfCats').hidden) toggleCats(false);
        renderShelf();
        $('#pcwShelfList').scrollTop = 0;
      }, 130);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && input.value) {
        e.stopPropagation();
        input.value = '';
        shelf.q = '';
        renderShelf();
      }
    });

    WS.addEventListener('click', function (e) {
      var m = e.target.closest('[data-wb-mode]');
      if (m) { setMode(m.dataset.wbMode); return; }
      var o = e.target.closest('[data-wb-open="gallery"]');
      if (o) PC.gallery();
    });
    $('#pcwWbUndo').addEventListener('click', undo);
    $('#pcwWbRedo').addEventListener('click', redo);
    $('#pcwWbFold').addEventListener('click', foldAll);
    $('#pcwWbShelfToggle').addEventListener('click', function () { WS.classList.toggle('pcw-shelf-open'); });
    var clear = $('#pcwClearBtn');
    if (clear) clear.addEventListener('click', function () { if (PC.list().length) snap(); }, true);

    WS.addEventListener('keydown', function (e) {
      var t = e.target;
      var typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && !typing && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if (!typing && e.key === '/') { e.preventDefault(); $('#pcwShelfSearch').focus(); return; }
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && eff() === 'stack') {
        var p = t.closest && pieceFrom(t);
        if (p && p.b) {
          e.preventDefault();
          var ta = $('textarea', p.el), at = ta ? ta.selectionStart : 0;
          move(p.b, e.key === 'ArrowUp' ? -1 : 1);
          var again = $$('.pcw-piece', bench).filter(function (x) { return PC.list()[+x.dataset.i] === p.b; })[0];
          if (again) { var nt = $('textarea', again); nt.focus(); nt.setSelectionRange(at, at); }
        }
      }
    });
  }

  function init() {
    if (ready) return true;
    WS = document.getElementById('componentsWorkspace');
    PC = window.PL_pcw;
    bench = document.getElementById('pcwBench');
    if (!WS || !PC || !bench || !document.getElementById('pcwShelf')) return false;
    ready = true;
    wire();
    var rc = recents().length;
    shelf.cat = rc ? '__recent' : 'core';
    return true;
  }

  function onOpen() {
    if (!init()) return;
    applyMode();
    renderShelf();
    PC.render();
    if (eff() === 'board') requestAnimationFrame(function () { PC.fit(); });
  }

  window.PL_pcwBench = {
    active: function () { return ready && eff() === 'stack'; },
    render: render,
    landed: landed,
    hold: hold,
    decorate: decorate
  };

  var ws0 = document.getElementById('componentsWorkspace');
  if (ws0) {
    var wasOpen = ws0.classList.contains('open');
    new MutationObserver(function () {
      var now = ws0.classList.contains('open');
      if (now && !wasOpen) onOpen();
      wasOpen = now;
    }).observe(ws0, { attributes: true, attributeFilter: ['class'] });
  }
})();
