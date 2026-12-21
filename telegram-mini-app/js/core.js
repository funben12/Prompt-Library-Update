/* Pure logic: no DOM, no Telegram. Runs in the browser and in Node tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PLCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BLANK_RE = /\[\[(.+?)\]\]|\{\{(.+?)\}\}|\(\((.+?)\)\)/g;
  var TYPES = ['text', 'paragraph', 'choice', 'number'];

  function uid() {
    var a = '';
    var c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto : null;
    if (c) {
      var b = new Uint8Array(8);
      c.getRandomValues(b);
      for (var i = 0; i < b.length; i++) a += ('0' + b[i].toString(16)).slice(-2);
    } else {
      a = Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-8);
    }
    return 'p_' + a;
  }

  function list(v) {
    if (Array.isArray(v)) v = v.map(function (x) { return String(x); });
    else if (typeof v === 'string') v = v.split(',');
    else return [];
    var seen = {}, out = [];
    v.forEach(function (x) {
      x = x.trim();
      var k = x.toLowerCase();
      if (x && !seen[k]) { seen[k] = 1; out.push(x); }
    });
    return out;
  }

  /* ---------- blanks ---------- */

  function segments(content) {
    var out = [], last = 0, m;
    BLANK_RE.lastIndex = 0;
    content = String(content || '');
    while ((m = BLANK_RE.exec(content))) {
      var name = (m[1] || m[2] || m[3] || '').trim();
      if (!name) continue;
      if (m.index > last) out.push({ t: 'text', v: content.slice(last, m.index) });
      out.push({ t: 'blank', v: m[0], name: name });
      last = m.index + m[0].length;
    }
    if (last < content.length) out.push({ t: 'text', v: content.slice(last) });
    return out;
  }

  function detectBlanks(content) {
    var seen = {}, out = [];
    segments(content).forEach(function (s) {
      if (s.t === 'blank' && !seen[s.name]) { seen[s.name] = 1; out.push(s.name); }
    });
    return out;
  }

  /* Fill blanks. Empty values leave the original token in place. */
  function fill(content, values) {
    var unfilled = 0;
    var text = segments(content).map(function (s) {
      if (s.t === 'text') return s.v;
      var v = values && values[s.name];
      if (v === undefined || v === null || String(v).trim() === '') { unfilled++; return s.v; }
      return String(v);
    }).join('');
    return { text: text, unfilled: unfilled };
  }

  function normaliseMeta(meta, names) {
    if (typeof meta === 'string') { try { meta = JSON.parse(meta); } catch (e) { meta = {}; } }
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) meta = {};
    var out = {};
    names.forEach(function (n) {
      var m = meta[n];
      if (!m || typeof m !== 'object') return;
      var type = String(m.type || 'text').toLowerCase();
      var options = Array.isArray(m.options) ? m.options.map(String).filter(Boolean) : [];
      if (type === 'select' || type === 'dropdown' || type === 'choice' || type === 'chips') type = options.length ? 'choice' : 'text';
      if (TYPES.indexOf(type) < 0) type = (type === 'textarea' || type === 'multiline') ? 'paragraph' : 'text';
      if (type === 'choice' && !options.length) type = 'text';
      var e = { type: type };
      if (options.length && type === 'choice') e.options = options;
      if (m.default !== undefined && m.default !== null && m.default !== '') e.default = String(m.default);
      out[n] = e;
    });
    return out;
  }

  /* ---------- prompts ---------- */

  function toTime(v, fallback) {
    if (typeof v === 'number' && isFinite(v)) return v;
    if (typeof v === 'string' && v) { var t = Date.parse(v.indexOf('T') < 0 ? v.replace(' ', 'T') + 'Z' : v); if (isFinite(t)) return t; }
    return fallback;
  }

  /* Turn any raw object (our backup, desktop export, hand written) into a prompt, or null. */
  function toPrompt(raw, now) {
    if (!raw || typeof raw !== 'object') return null;
    var content = typeof raw.content === 'string' ? raw.content : (typeof raw.prompt === 'string' ? raw.prompt : '');
    if (!content.trim()) return null;
    now = now || Date.now();
    var names = detectBlanks(content);
    var title = String(raw.title || '').trim() || 'Untitled';
    var cats = list(raw.categories !== undefined ? raw.categories : raw.category);
    var p = {
      id: (typeof raw.uid === 'string' && /^p_[0-9a-z]+$/.test(raw.uid)) ? raw.uid : uid(),
      title: title.slice(0, 200),
      description: String(raw.description || '').slice(0, 1000),
      content: content,
      categories: cats,
      tags: list(raw.tags),
      favorite: !!(raw.is_favorite === 1 || raw.is_favorite === true || raw.favorite === true || raw.favourite === true),
      meta: normaliseMeta(raw.variable_meta || raw.meta, names),
      created: toTime(raw.created_at !== undefined ? raw.created_at : raw.created, now),
      updated: toTime(raw.updated_at !== undefined ? raw.updated_at : raw.updated, now)
    };
    if (typeof raw.folder === 'string' && raw.folder.trim()) p.folder = raw.folder.trim();
    return p;
  }

  function contentKey(p) {
    return (String(p.title).trim().toLowerCase() + '\u0001' + String(p.content).replace(/\s+/g, ' ').trim().toLowerCase());
  }

  function emptyLibrary() { return { v: 1, updated: 0, prompts: [], deleted: {} }; }

  function normaliseLibrary(raw) {
    var lib = emptyLibrary();
    if (!raw || typeof raw !== 'object') return lib;
    (Array.isArray(raw.prompts) ? raw.prompts : []).forEach(function (p) {
      if (!p || typeof p.id !== 'string' || typeof p.content !== 'string') return;
      lib.prompts.push(p);
    });
    if (raw.deleted && typeof raw.deleted === 'object') lib.deleted = raw.deleted;
    lib.updated = typeof raw.updated === 'number' ? raw.updated : 0;
    return lib;
  }

  /* Merge two libraries: newest copy of each prompt wins, deletions are remembered for 90 days. */
  function merge(a, b, now) {
    now = now || Date.now();
    var byId = {}, deleted = {}, k;
    [a.deleted || {}, b.deleted || {}].forEach(function (d) {
      for (k in d) if (!deleted[k] || d[k] > deleted[k]) deleted[k] = d[k];
    });
    [a.prompts, b.prompts].forEach(function (arr) {
      arr.forEach(function (p) { if (!byId[p.id] || p.updated > byId[p.id].updated) byId[p.id] = p; });
    });
    var prompts = [];
    for (k in byId) {
      var p = byId[k];
      if (deleted[k] && deleted[k] >= p.updated) continue;
      prompts.push(p);
    }
    var cutoff = now - 90 * 86400000;
    for (k in deleted) if (deleted[k] < cutoff) delete deleted[k];
    prompts.sort(function (x, y) { return y.updated - x.updated; });
    return { v: 1, updated: Math.max(a.updated || 0, b.updated || 0), prompts: prompts, deleted: deleted };
  }

  /* ---------- Prompt Library Pro format ---------- */

  function isoOf(t) { return new Date(t).toISOString(); }

  function exportPrompt(p) {
    var o = {
      uid: p.id,
      title: p.title,
      description: p.description || '',
      content: p.content,
      categories: p.categories || [],
      tags: p.tags || [],
      folder: p.folder || '',
      is_favorite: p.favorite ? 1 : 0,
      variable_meta: p.meta || {},
      created_at: isoOf(p.created),
      updated_at: isoOf(p.updated)
    };
    return o;
  }

  function exportLibrary(lib, now) {
    return {
      app: 'prompt-library-telegram',
      version: 1,
      exported_at: isoOf(now || Date.now()),
      prompts: lib.prompts.map(exportPrompt)
    };
  }

  function exportText(lib, now) { return JSON.stringify(exportLibrary(lib, now), null, 2); }

  /* Compact backup split into self contained parts that each fit one Telegram message. */
  function splitBackup(lib, maxChars, now) {
    maxChars = maxChars || 3800;
    var head = { app: 'prompt-library-telegram', version: 1, exported_at: isoOf(now || Date.now()) };
    var parts = [], cur = [], oversize = 0;
    function build(items) { return JSON.stringify({ app: head.app, version: 1, exported_at: head.exported_at, prompts: items }); }
    lib.prompts.forEach(function (p) {
      var item = exportPrompt(p);
      var trial = cur.concat([item]);
      if (cur.length && build(trial).length > maxChars) { parts.push(build(cur)); cur = [item]; }
      else cur = trial;
    });
    if (cur.length) parts.push(build(cur));
    parts.forEach(function (s) { if (s.length > 4096) oversize++; });
    return { parts: parts, oversize: oversize };
  }

  /* Read one JSON value, or several pasted one after another. */
  function jsonSequence(text) {
    var out = [], i = 0, n = text.length;
    while (i < n) {
      while (i < n && /\s/.test(text[i])) i++;
      if (i >= n) break;
      var open = text[i];
      if (open !== '{' && open !== '[') throw new Error('Not JSON');
      var depth = 0, inStr = false, esc = false, j = i;
      for (; j < n; j++) {
        var ch = text[j];
        if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
        if (ch === '"') inStr = true;
        else if (ch === '{' || ch === '[') depth++;
        else if (ch === '}' || ch === ']') { depth--; if (depth === 0) { j++; break; } }
      }
      if (depth !== 0) throw new Error('The text ends part way through. A part may be missing.');
      out.push(JSON.parse(text.slice(i, j)));
      i = j;
    }
    return out;
  }

  /* ---------- Markdown import (same shape as Prompt Library Pro) ---------- */

  function parseMarkdown(md) {
    var prompts = [];
    var t = String(md).trim();
    var fm = t.match(/^```[a-zA-Z]*\n([\s\S]*)\n```$/);
    var lines = (fm ? fm[1] : String(md)).replace(/\r\n/g, '\n').split('\n');
    var cur = null, inCode = false;
    function flush() {
      if (cur) {
        var content = cur.lines.join('\n').trim();
        if (cur.title && content) prompts.push({ title: cur.title, description: cur.description, content: content, categories: cur.categories, tags: cur.tags });
      }
      cur = null;
    }
    lines.forEach(function (line) {
      var tr = line.trim();
      if (/^```/.test(tr)) { inCode = !inCode; return; }
      if (inCode) { if (cur) cur.lines.push(line); return; }
      if (/^#{1,2}\s+/.test(line)) { flush(); cur = { title: line.replace(/^#{1,2}\s+/, '').trim(), description: '', categories: '', tags: '', lines: [] }; return; }
      if (/^[-=]{3,}$/.test(tr)) { flush(); return; }
      if (!cur) return;
      if (!cur.description && /^\*[^*].*[^*]\*$/.test(tr)) { cur.description = tr.replace(/^\*|\*$/g, '').trim(); return; }
      if (!cur.description && /^>\s?/.test(tr)) { cur.description = tr.replace(/^>\s?/, '').trim(); return; }
      var cm = /^(\*\*Categories\*\*:|\*\*Categories:\*\*|Categories:)/i;
      if (cm.test(tr)) { cur.categories = tr.replace(cm, '').trim(); return; }
      var tm = /^(\*\*Tags\*\*:|\*\*Tags:\*\*|Tags:)/i;
      if (tm.test(tr)) { cur.tags = tr.replace(tm, '').trim(); return; }
      cur.lines.push(line);
    });
    flush();
    return prompts;
  }

  /* Read pasted or uploaded text. Returns {prompts, skipped, format, error}. */
  function parseImport(text, now) {
    text = String(text || '').replace(/^\uFEFF/, '').trim();
    var res = { prompts: [], skipped: 0, format: '', error: '' };
    if (!text) { res.error = 'Nothing to import.'; return res; }
    var raws = [];
    if (text[0] === '{' || text[0] === '[') {
      res.format = 'json';
      try {
        jsonSequence(text).forEach(function (v) {
          if (Array.isArray(v)) raws = raws.concat(v);
          else if (v && Array.isArray(v.prompts)) raws = raws.concat(v.prompts);
          else if (v && typeof v === 'object') raws.push(v);
        });
      } catch (e) { res.error = e.message === 'Not JSON' ? 'This does not look like a backup.' : 'Could not read this backup. ' + e.message; return res; }
    } else {
      res.format = 'markdown';
      raws = parseMarkdown(text);
    }
    raws.forEach(function (r) {
      var p = toPrompt(r, now);
      if (p) res.prompts.push(p); else res.skipped++;
    });
    if (!res.prompts.length) res.error = 'No prompts found in this text.';
    return res;
  }

  /* Decide what an import adds. Duplicates match on id, or on title plus text. */
  function planImport(lib, incoming) {
    var ids = {}, keys = {}, add = [], dup = [];
    lib.prompts.forEach(function (p) { ids[p.id] = 1; keys[contentKey(p)] = 1; });
    incoming.forEach(function (p) {
      var k = contentKey(p);
      if (ids[p.id] || keys[k]) { dup.push(p); return; }
      ids[p.id] = 1; keys[k] = 1; add.push(p);
    });
    return { add: add, dup: dup };
  }

  /* ---------- search ---------- */

  function categoriesOf(prompts) {
    var counts = {};
    prompts.forEach(function (p) { (p.categories || []).forEach(function (c) { counts[c] = (counts[c] || 0) + 1; }); });
    return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); })
      .map(function (c) { return { name: c, count: counts[c] }; });
  }

  function search(prompts, q, cat) {
    var words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
    return prompts.filter(function (p) {
      if (cat === 'saved' && !p.favorite) return false;
      if (cat && cat !== 'all' && cat !== 'saved' && (p.categories || []).indexOf(cat) < 0) return false;
      if (!words.length) return true;
      var hay = [p.title, p.description, p.content, (p.categories || []).join(' '), (p.tags || []).join(' ')].join('\n').toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    }).sort(function (a, b) {
      if (words.length) {
        var at = words.every(function (w) { return a.title.toLowerCase().indexOf(w) >= 0; }) ? 1 : 0;
        var bt = words.every(function (w) { return b.title.toLowerCase().indexOf(w) >= 0; }) ? 1 : 0;
        if (at !== bt) return bt - at;
      }
      return b.updated - a.updated;
    });
  }

  /* ---------- storage helpers ---------- */

  function chunk(str, size) {
    var out = [];
    for (var i = 0; i < str.length; i += size) out.push(str.slice(i, i + size));
    return out;
  }

  /* Pick whole prompts that fit a character budget: saved first, then newest. */
  function fitToBudget(lib, budget) {
    var order = lib.prompts.slice().sort(function (a, b) {
      if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
      return b.updated - a.updated;
    });
    var used = JSON.stringify({ v: 1, updated: lib.updated, deleted: lib.deleted, prompts: [] }).length + 8;
    var keep = [], omitted = 0;
    order.forEach(function (p) {
      var len = JSON.stringify(p).length + 1;
      if (used + len <= budget) { keep.push(p); used += len; } else omitted++;
    });
    /* Stable order (oldest first) so a new prompt only changes the last parts. */
    keep.sort(function (a, b) { return a.created - b.created || (a.id < b.id ? -1 : 1); });
    return { lib: { v: 1, updated: lib.updated, deleted: lib.deleted, prompts: keep }, omitted: omitted, used: used };
  }

  return {
    TYPES: TYPES, uid: uid, list: list, segments: segments, detectBlanks: detectBlanks, fill: fill,
    normaliseMeta: normaliseMeta, toPrompt: toPrompt, contentKey: contentKey, emptyLibrary: emptyLibrary,
    normaliseLibrary: normaliseLibrary, merge: merge, exportPrompt: exportPrompt, exportLibrary: exportLibrary,
    exportText: exportText, splitBackup: splitBackup, jsonSequence: jsonSequence, parseMarkdown: parseMarkdown,
    parseImport: parseImport, planImport: planImport, categoriesOf: categoriesOf, search: search,
    chunk: chunk, fitToBudget: fitToBudget
  };
});
