/* Stand-in for telegram-web-app.js used only by tests. Cloud data lives in Node so it survives a new "phone". */
(function () {
  var q = new URLSearchParams(location.search);
  var dark = q.get('scheme') === 'dark';
  var listeners = {};
  var main = { text: '', color: '', visible: false, active: true, handlers: [] };
  var back = { visible: false, handlers: [] };
  var settings = { visible: false, handlers: [] };
  var dev = JSON.parse(localStorage.getItem('mockdevice') || '{}');
  function saveDev() { localStorage.setItem('mockdevice', JSON.stringify(dev)); }
  function cb(fn, err, val) { setTimeout(function () { fn && fn(err, val); }, 0); }
  window.__main = main; window.__back = back; window.__settings = settings; window.__calls = [];
  window.Telegram = { WebApp: {
    initData: 'mock', initDataUnsafe: {}, platform: 'android', colorScheme: dark ? 'dark' : 'light',
    themeParams: dark ? { secondary_bg_color: '#1a1a2e' } : { secondary_bg_color: '#efeff4', bg_color: '#ffffff', section_bg_color: '#ffffff', text_color: '#111114' },
    isVersionAtLeast: function () { return !q.get('old'); },
    ready: function () {}, expand: function () {},
    onEvent: function (n, f) { listeners[n] = f; },
    setHeaderColor: function (c) { window.__calls.push(['header', c]); },
    setBackgroundColor: function (c) { window.__calls.push(['bg', c]); },
    setBottomBarColor: function (c) { window.__calls.push(['bottom', c]); },
    HapticFeedback: { selectionChanged: function () {}, impactOccurred: function () {}, notificationOccurred: function () {} },
    MainButton: {
      setParams: function (p) { Object.assign(main, { text: p.text !== undefined ? p.text : main.text, color: p.color || main.color }); if ('is_visible' in p) main.visible = p.is_visible; if ('is_active' in p) main.active = p.is_active; },
      onClick: function (f) { main.handlers.push(f); }, offClick: function (f) { main.handlers = main.handlers.filter(function (x) { return x !== f; }); },
      hide: function () { main.visible = false; }, show: function () { main.visible = true; }
    },
    BackButton: { show: function () { back.visible = true; }, hide: function () { back.visible = false; }, onClick: function (f) { back.handlers.push(f); } },
    SettingsButton: { show: function () { settings.visible = true; }, hide: function () { settings.visible = false; }, onClick: function (f) { settings.handlers.push(f); } },
    DeviceStorage: {
      setItem: function (k, v, f) { dev[k] = v; saveDev(); cb(f, null, true); },
      getItem: function (k, f) { cb(f, null, k in dev ? dev[k] : ''); },
      removeItem: function (k, f) { delete dev[k]; saveDev(); cb(f, null, true); }
    },
    CloudStorage: q.get('nocloud') ? undefined : {
      setItem: function (k, v, f) { if (v.length > 4096) return cb(f, 'VALUE_TOO_LONG'); window.__nodeCloud('set', [k, v]).then(function () { f && f(null, true); }); },
      getItems: function (keys, f) { window.__nodeCloud('get', [keys]).then(function (r) { f(null, r); }); },
      getKeys: function (f) { window.__nodeCloud('keys', []).then(function (r) { f(null, r); }); },
      removeItems: function (keys, f) { window.__nodeCloud('remove', [keys]).then(function () { f && f(null, true); }); }
    }
  } };
})();
