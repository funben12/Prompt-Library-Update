/* Storage module: the only file that talks to Telegram or browser storage.
   Working copy: DeviceStorage (localStorage on older clients).
   Automatic copy: Telegram CloudStorage, written in 4000 character parts.
   Backup: PLBackup.provider. Phase 1 is Export. Phase 2 swaps in a Serverless provider. */
(function () {
  'use strict';
  var C = window.PLCore;
  var tg = window.Telegram && window.Telegram.WebApp;

  var KEY_LIB = 'pl_library', KEY_META = 'pl_meta', KEY_SAFETY = 'pl_safety';
  var CLOUD_IDX = 'lib_idx', CLOUD_PART = 'lib_';
  var PART = 4000, MAX_KEYS = 1000, BUDGET = PART * MAX_KEYS;
  var TIMEOUT = 5000;

  var backend = 'local';      // 'device' or 'local'
  var cloudOn = false;
  var written = {};           // cloud parts written this session, to skip unchanged parts
  var timer = null, pending = null, running = null;
  var listeners = [];
  var status = { cloud: 'off', cloudChars: 0, omitted: 0, error: '' };

  function ver(v) { try { return !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(v)); } catch (e) { return false; } }
  function emit() { listeners.forEach(function (f) { try { f(status); } catch (e) { /* ignore */ } }); }

  function wait(fn) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; reject(new Error('Telegram storage did not answer')); } }, TIMEOUT);
      try {
        fn(function (err, val) {
          if (done) return;
          done = true; clearTimeout(t);
          if (err) reject(new Error(String(err))); else resolve(val);
        });
      } catch (e) { done = true; clearTimeout(t); reject(e); }
    });
  }

  /* ---------- device layer ---------- */

  function devGet(key) {
    if (backend === 'device') return wait(function (cb) { tg.DeviceStorage.getItem(key, cb); }).then(function (v) { return v || null; });
    try { return Promise.resolve(window.localStorage.getItem(key)); } catch (e) { return Promise.resolve(null); }
  }
  function devSet(key, val) {
    if (backend === 'device') return wait(function (cb) { tg.DeviceStorage.setItem(key, val, cb); });
    try { window.localStorage.setItem(key, val); return Promise.resolve(true); } catch (e) { return Promise.reject(e); }
  }

  function probeDevice() {
    if (!(tg && tg.DeviceStorage && ver('9.0'))) return Promise.resolve(false);
    return wait(function (cb) { tg.DeviceStorage.setItem('pl_probe', '1', cb); })
      .then(function () { return true; }, function () { return false; });
  }

  /* ---------- cloud layer ---------- */

  function cloudSet(k, v) { return wait(function (cb) { tg.CloudStorage.setItem(k, v, cb); }); }
  function cloudItems(keys) { return wait(function (cb) { tg.CloudStorage.getItems(keys, cb); }); }
  function cloudKeys() { return wait(function (cb) { tg.CloudStorage.getKeys(cb); }); }
  function cloudRemove(keys) { return wait(function (cb) { tg.CloudStorage.removeItems(keys, cb); }); }

  function readCloud() {
    if (!cloudOn) return Promise.resolve(null);
    return cloudItems([CLOUD_IDX]).then(function (r) {
      var raw = r && r[CLOUD_IDX];
      if (!raw) return null;
      var idx = JSON.parse(raw);
      if (!idx || !idx.n) return null;
      var keys = [];
      for (var i = 0; i < idx.n; i++) keys.push(CLOUD_PART + i);
      var groups = C.chunk(keys, 100);
      return groups.reduce(function (p, g) {
        return p.then(function (acc) { return cloudItems(g).then(function (r2) { return acc.concat(g.map(function (k) { return r2[k] || ''; })); }); });
      }, Promise.resolve([])).then(function (parts) {
        var text = parts.join('');
        if (text.length !== idx.len) throw new Error('Telegram copy is incomplete');
        return C.normaliseLibrary(JSON.parse(text));
      });
    });
  }

  function writeCloud(lib) {
    var fit = C.fitToBudget(lib, BUDGET);
    var text = JSON.stringify(fit.lib);
    var parts = C.chunk(text, PART);
    status.cloud = 'syncing'; status.omitted = fit.omitted; status.cloudChars = text.length; status.error = '';
    emit();
    var todo = [];
    parts.forEach(function (s, i) { var k = CLOUD_PART + i; if (written[k] !== s) todo.push([k, s]); });
    var groups = C.chunk(todo, 6);
    return groups.reduce(function (p, g) {
      return p.then(function () {
        return Promise.all(g.map(function (kv) { return cloudSet(kv[0], kv[1]).then(function () { written[kv[0]] = kv[1]; }); }));
      });
    }, Promise.resolve()).then(function () {
      var idx = { v: 1, n: parts.length, len: text.length, count: fit.lib.prompts.length, updated: lib.updated };
      return cloudSet(CLOUD_IDX, JSON.stringify(idx));
    }).then(function () {
      return cloudKeys();
    }).then(function (keys) {
      var stale = (keys || []).filter(function (k) {
        var m = /^lib_(\d+)$/.exec(k);
        return m && Number(m[1]) >= parts.length;
      });
      stale.forEach(function (k) { delete written[k]; });
      return stale.length ? cloudRemove(stale) : true;
    }).then(function () {
      status.cloud = 'ok'; emit();
    }, function (e) {
      status.cloud = 'error'; status.error = e && e.message ? e.message : 'Could not reach Telegram storage'; emit();
    });
  }

  function scheduleCloud(lib, immediate) {
    if (!cloudOn) return;
    pending = lib;
    clearTimeout(timer);
    timer = setTimeout(pump, immediate ? 0 : 1500);
  }
  function pump() {
    if (running || !pending) return running;
    var lib = pending; pending = null;
    running = writeCloud(lib).then(function () { running = null; if (pending) pump(); });
    return running;
  }
  function flush() { clearTimeout(timer); return pump() || Promise.resolve(); }

  /* ---------- public ---------- */

  function init() {
    return probeDevice().then(function (ok) {
      backend = ok ? 'device' : 'local';
      cloudOn = !!(tg && tg.CloudStorage && ver('6.9'));
      status.cloud = cloudOn ? 'ok' : 'off';
      return Promise.all([devGet(KEY_LIB), devGet(KEY_META)]);
    }).then(function (r) {
      var lib = C.emptyLibrary(), meta = { dirty: 0, lastBackup: 0, seenIntro: false };
      try { if (r[0]) lib = C.normaliseLibrary(JSON.parse(r[0])); } catch (e) { /* damaged copy: cloud may rescue it */ }
      try { if (r[1]) meta = Object.assign(meta, JSON.parse(r[1])); } catch (e) { /* defaults */ }
      var note = '';
      return readCloud().catch(function () { return null; }).then(function (cloud) {
        if (cloud && cloud.prompts.length + Object.keys(cloud.deleted).length) {
          if (!lib.prompts.length && !Object.keys(lib.deleted).length) { lib = cloud; note = 'restored'; }
          else if (cloud.updated > lib.updated) { lib = C.merge(lib, cloud); note = 'merged'; }
        }
        if (note) devSet(KEY_LIB, JSON.stringify(lib)).catch(function () { /* shown on next save */ });
        scheduleCloud(lib, false);
        return { library: lib, meta: meta, note: note, backend: backend, cloud: cloudOn };
      });
    });
  }

  function save(lib) {
    lib.updated = Date.now();
    return devSet(KEY_LIB, JSON.stringify(lib)).then(function () { scheduleCloud(lib, false); return true; });
  }
  function saveMeta(meta) { return devSet(KEY_META, JSON.stringify(meta)).catch(function () { return false; }); }

  /* One level of undo for imports and restores. */
  function keepSafety(lib) { return devSet(KEY_SAFETY, JSON.stringify(lib)).catch(function () { return false; }); }
  function readSafety() { return devGet(KEY_SAFETY).then(function (s) { try { return s ? C.normaliseLibrary(JSON.parse(s)) : null; } catch (e) { return null; } }); }

  function onStatus(f) { listeners.push(f); }
  function usage() { return { chars: status.cloudChars, budget: BUDGET, ratio: status.cloudChars / BUDGET }; }

  window.addEventListener('pagehide', function () { flush(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });

  window.PLStore = {
    init: init, save: save, saveMeta: saveMeta, keepSafety: keepSafety, readSafety: readSafety,
    flush: flush, onStatus: onStatus, status: function () { return status; }, usage: usage,
    backend: function () { return backend; }, cloudAvailable: function () { return cloudOn; }
  };

  /* ---------- backup provider (phase 1: Export) ----------
     Phase 2 replaces PLBackup.provider with one that calls a Serverless endpoint
     (sendDocument into the chat) and restores from the saved file id.
     The Backup screen only uses the members below. */
  window.PLBackup = {
    provider: {
      id: 'export',
      /* Plain text of the whole backup, or null when empty. */
      text: function (lib) { return lib.prompts.length ? C.exportText(lib) : null; },
      parts: function (lib) { return C.splitBackup(lib); },
      fileName: function (lib) {
        var d = new Date(); var p = function (n) { return ('0' + n).slice(-2); };
        return 'prompt-library-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + lib.prompts.length + '-prompts.json';
      }
    }
  };
})();
