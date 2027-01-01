/* Automatic backup: Settings, Library data controls, plus a status strip in Backup & Restore.
   Talks to /api/backup/auto. All ids and classes start with ab-. */
(function () {
  'use strict';
  var API = '/api/backup/auto';
  var HOURS = { 6: 'Every 6 hours', 12: 'Every 12 hours', 24: 'Every day', 72: 'Every 3 days', 168: 'Every week' };
  var data = null;
  var $ = function (id) { return document.getElementById(id); };
  function say(msg, kind) { if (window.PL_toast) window.PL_toast(msg, kind); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function when(iso) {
    var d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return '';
    var time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    var today = new Date();
    var yest = new Date(today.getTime() - 86400000);
    if (d.toDateString() === today.toDateString()) return 'today at ' + time;
    if (d.toDateString() === yest.toDateString()) return 'yesterday at ' + time;
    return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) + ' at ' + time;
  }

  function call(method, body) {
    var opts = { method: method, headers: { 'Content-Type': 'application/json' } };
    if (body) opts.body = JSON.stringify(body);
    return fetch(API + (method === 'RUN' ? '/run' : ''), method === 'RUN' ? { method: 'POST' } : opts)
      .then(function (r) {
        return r.json().then(function (j) {
          if (!r.ok) throw new Error(j && j.error ? j.error : 'Request failed');
          return j;
        });
      });
  }

  function summary(d) {
    var s = d.status || {}, c = d.config;
    if (s.error) return { bad: true, text: 'The last backup failed: ' + s.error + ' Your library is not protected until this is fixed.' };
    if (!c.enabled) return { text: 'Off. Your library is only backed up when you do it yourself.' };
    if (s.last_ok_at) {
      var extra = (s.last_check_at && s.last_check_at > s.last_ok_at) ? ' Nothing has changed since.' : '';
      return { ok: true, text: 'Last backup ' + when(s.last_ok_at) + '.' + extra };
    }
    return { text: 'On. The first backup runs a few seconds after the app opens.' };
  }

  function paint() {
    if (!data) return;
    var c = data.config;
    var en = $('abEnabled');
    if (!en) return;
    en.checked = c.enabled;
    $('abEnabledText').textContent = c.enabled ? 'On' : 'Off';
    $('abDetail').classList.toggle('ab-off', !c.enabled);
    $('abEvery').value = String(c.every_hours);
    $('abKeep').value = String(c.keep);
    var f = $('abFolder');
    if (document.activeElement !== f) f.value = data.folder || '';
    f.placeholder = data.default_folder || '';
    var sum = summary(data);
    var st = $('abStatus');
    st.className = 'ab-status' + (sum.bad ? ' is-bad' : sum.ok ? ' is-ok' : '');
    st.querySelector('.material-symbols-outlined').textContent = sum.bad ? 'error' : sum.ok ? 'check_circle' : 'schedule';
    st.querySelector('span:last-child').textContent = sum.text;
    var where = data.folder_error ? 'Folder problem: ' + data.folder_error : data.count + ' automatic ' + (data.count === 1 ? 'copy' : 'copies') + ' kept in ' + (data.effective_folder || data.default_folder);
    $('abWhere').textContent = where;
    $('abSummary').textContent = c.enabled ? (HOURS[c.every_hours] + ', keeping the last ' + c.keep + '. Copies you make yourself are never deleted.') : 'Keeps a safety copy of the whole library on this computer.';
    paintStrip();
  }

  function paintStrip() {
    var ws = $('backupWorkspace');
    if (!ws || !data) return;
    var body = ws.querySelector('.backup-body');
    if (!body) return;
    var strip = $('abStrip');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'abStrip';
      strip.className = 'ab-strip';
      body.insertBefore(strip, body.firstChild);
    }
    var sum = summary(data);
    strip.className = 'ab-strip' + (sum.bad ? ' is-bad' : sum.ok ? ' is-ok' : '');
    strip.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">' + (sum.bad ? 'error' : sum.ok ? 'event_available' : 'schedule') + '</span>' +
      '<span><strong>Automatic backup.</strong> ' + esc(sum.text) + ' Change this in Settings, Library data.</span>';
  }

  function load() {
    return call('GET').then(function (d) { data = d; paint(); }).catch(function (e) {
      var st = $('abStatus');
      if (st) { st.className = 'ab-status is-bad'; st.querySelector('span:last-child').textContent = 'Could not read backup settings: ' + e.message; }
    });
  }

  function save(patch) {
    return call('POST', patch).then(function (d) { data = d; paint(); return d; }).catch(function (e) {
      say(e.message, 'error');
      return load();
    });
  }

  function init() {
    var en = $('abEnabled');
    if (!en || en.dataset.ready) return;
    en.dataset.ready = '1';
    var every = $('abEvery'), keep = $('abKeep');
    every.innerHTML = Object.keys(HOURS).map(function (h) { return '<option value="' + h + '">' + HOURS[h] + '</option>'; }).join('');
    keep.innerHTML = [3, 5, 10, 20, 30].map(function (n) { return '<option value="' + n + '">Last ' + n + ' copies</option>'; }).join('');
    en.addEventListener('change', function () { save({ enabled: en.checked }); });
    every.addEventListener('change', function () { save({ every_hours: Number(every.value) }); });
    keep.addEventListener('change', function () { save({ keep: Number(keep.value) }); });
    $('abFolder').addEventListener('change', function () { save({ folder: $('abFolder').value }); });
    $('abDefault').addEventListener('click', function () { $('abFolder').value = ''; save({ folder: '' }); });
    var pick = $('abPick');
    if (!(window.pywebview && window.pywebview.api && window.pywebview.api.pick_folder)) pick.hidden = true;
    pick.addEventListener('click', function () {
      if (!(window.pywebview && window.pywebview.api && window.pywebview.api.pick_folder)) return;
      window.pywebview.api.pick_folder().then(function (p) { if (p) { $('abFolder').value = p; save({ folder: p }); } });
    });
    $('abNow').addEventListener('click', function () {
      var b = $('abNow'); b.disabled = true;
      call('RUN').then(function (d) {
        data = d; paint();
        say(d.status.error ? 'Backup failed: ' + d.status.error : 'Backup saved', d.status.error ? 'error' : 'success');
      }).catch(function (e) {
        say('Backup failed: ' + e.message, 'error');
      }).then(function () { b.disabled = false; });
    });
    var pane = $('stPane-data');
    if (pane) new MutationObserver(function () { if (!pane.hidden) load(); }).observe(pane, { attributes: true, attributeFilter: ['hidden'] });
    var bw = $('backupWorkspace');
    if (bw) new MutationObserver(function () { if (bw.classList.contains('open')) load(); }).observe(bw, { attributes: true, attributeFilter: ['class'] });
    load();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
