/* Kamaal session nizam (2026-12-31, Mozammil order):
   1) Screen on rahe (Wake Lock) jab app khuli ho, khaas patch par.
   2) Device pehchan: permanent device ID, har auth/authorize call
      ke saath server jata hai, server user se link karta hai.
      Login shuda user ko login screen dobara na aye — loading par
      splash, session refresh khamoshi se peeche (bundle ka rasta).
   3) Shak wali tabdeeli (device ID badla/gayab, server mel na
      khaye, fetch chherchhar) par session rok kar dobara login,
      saada message. Aam user ko tang nahi karna.
   4) New Year offer banner (server haalat se, 1-3 Jan roz 2 free).
   Design/look nahi badla — sirf chhota banner + splash. */
(function () {
  'use strict';
  var API = 'https://kamaal-fullstack-ten.vercel.app';
  var DEVICE_KEY = 'kamaal-device-id';
  var LINKED_KEY = 'kamaal_device_linked';
  var SNAP_KEY = 'kamaal_device_snapshot';

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  // --- Chherchhar ki pehli nishani: fetch pehle se badla hua ho ---
  var fetchTampered = false;
  try {
    fetchTampered = !/\[native code\]/.test(String(window.fetch));
  } catch (e) { fetchTampered = false; }

  // --- Device ID: maujooda wahi, warna crypto UUID permanent ---
  function ensureDeviceId() {
    var id = lsGet(DEVICE_KEY);
    if (id) return id;
    // Cookie backup se wapas lao (localStorage saaf ho gaya ho to).
    try {
      var m = (document.cookie || '').match(/(?:^|;\s*)kamaal_device_id=([^;]+)/);
      if (m) { id = decodeURIComponent(m[1]); lsSet(DEVICE_KEY, id); return id; }
    } catch (e) {}
    try {
      id = 'KML-DEV-' + (crypto.randomUUID ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)),
            function (b) { return b.toString(16).padStart(2, '0'); }).join(''));
    } catch (e) {
      id = 'KML-DEV-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    }
    lsSet(DEVICE_KEY, id);
    return id;
  }
  var deviceId = ensureDeviceId();
  try {
    document.cookie = 'kamaal_device_id=' + encodeURIComponent(deviceId)
      + '; Max-Age=' + (5 * 365 * 24 * 3600) + '; Path=/; SameSite=Lax'
      + (location.protocol === 'https:' ? '; Secure' : '');
  } catch (e) {}
  // IndexedDB backup (best-effort).
  try {
    var open = indexedDB.open('kamaal-device-session', 1);
    open.onupgradeneeded = function () { open.result.createObjectStore('kv'); };
    open.onsuccess = function () {
      try {
        var tx = open.result.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(deviceId, DEVICE_KEY);
      } catch (e) {}
    };
  } catch (e) {}

  function deviceInfo() {
    return {
      platform: (navigator && navigator.platform) || 'web',
      userAgent: ((navigator && navigator.userAgent) || '').slice(0, 200),
      screen: (window.screen ? screen.width + 'x' + screen.height : '')
    };
  }

  function hasSession() {
    return !!(lsGet('kamaal_auth_user') || lsGet('kamaal_auth_token'));
  }

  function forceRelogin(message) {
    lsDel('kamaal_auth_token');
    lsDel('kamaal_auth_user');
    lsDel(LINKED_KEY);
    try { sessionStorage.removeItem(SNAP_KEY); } catch (e) {}
    lsSet('kamaal_relogin_message', message || 'Dobara sign in karen.');
    if (!sessionStorage.getItem('kamaal_relogin_done')) {
      try { sessionStorage.setItem('kamaal_relogin_done', '1'); } catch (e) {}
      location.reload();
    }
  }

  // Shak: pehle linked device tha, ab ID badli/gayab, ya fetch chhera gaya.
  try {
    var snap = sessionStorage.getItem(SNAP_KEY);
    if (snap && snap !== deviceId && hasSession()) {
      forceRelogin('Device badla hua lag raha hai. Dobara sign in karen.');
    }
    sessionStorage.setItem(SNAP_KEY, deviceId);
  } catch (e) {}
  if (fetchTampered && hasSession() && lsGet(LINKED_KEY)) {
    forceRelogin('Browser mein tabdeeli mili hai. Dobara sign in karen.');
  }

  // --- Wake Lock: screen band na ho ---
  var wakeLock = null;
  var wakeState = { supported: !!('wakeLock' in navigator), active: false };
  window.__kamaalWakeLock = wakeState;
  function acquireWakeLock() {
    if (!wakeState.supported || document.visibilityState !== 'visible') return;
    if (wakeLock) return;
    try {
      navigator.wakeLock.request('screen').then(function (lock) {
        wakeLock = lock;
        wakeState.active = true;
        lock.addEventListener('release', function () {
          wakeLock = null;
          wakeState.active = false;
          // Patch chal raha ho ya app khuli ho to dobara lo.
          if (document.visibilityState === 'visible') setTimeout(acquireWakeLock, 300);
        });
      }).catch(function () { /* supported nahi / battery saver — khamoshi */ });
    } catch (e) { /* khamoshi se fallback */ }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') acquireWakeLock();
  });
  document.addEventListener('click', acquireWakeLock, { passive: true });
  document.addEventListener('touchstart', acquireWakeLock, { passive: true });
  acquireWakeLock();

  // --- Fetch par device pehchan joro (sirf apna backend) ---
  var nativeFetch = window.fetch.bind(window);
  var DEVICE_BODY_PATHS = [
    '/api/pwa/auth/login', '/api/pwa/auth/refresh', '/api/pwa/auth/logout',
    '/api/pwa/auth/exchange', '/api/auth/google', '/api/auth/login',
    '/api/authorize-patch', '/api/promo/claim'
  ];
  window.fetch = function (input, init) {
    try {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.indexOf(API) === 0) {
        init = init || {};
        var headers = new Headers(init.headers || (typeof input !== 'string' ? input.headers : undefined) || {});
        headers.set('X-Kamaal-Device-Id', deviceId);
        init.headers = headers;
        var path = url.slice(API.length).split('?')[0];
        if (DEVICE_BODY_PATHS.indexOf(path) !== -1 && typeof init.body === 'string') {
          try {
            var body = JSON.parse(init.body);
            if (body && typeof body === 'object') {
              if (!body.deviceId) body.deviceId = deviceId;
              if (!body.deviceInfo) body.deviceInfo = deviceInfo();
              init.body = JSON.stringify(body);
            }
          } catch (e) {}
        }
        return nativeFetch(input, init).then(function (res) {
          try {
            if ((path === '/api/pwa/auth/login' || path === '/api/auth/google') && res.ok) {
              lsSet(LINKED_KEY, '1');
            }
            if (path === '/api/pwa/auth/logout' && res.ok) lsDel(LINKED_KEY);
            if (path === '/api/pwa/auth/refresh' && res.status === 401) {
              res.clone().json().then(function (j) {
                if (j && j.code === 'DEVICE_MISMATCH') {
                  forceRelogin('Device ka mel nahi khaya. Dobara sign in karen.');
                }
              }).catch(function () {});
            }
          } catch (e) {}
          return res;
        });
      }
    } catch (e) {}
    return nativeFetch(input, init);
  };

  // --- Login screen ki jhalak na aye: session ho to splash ---
  function showSplash() {
    if (!hasSession()) return;
    var d = document.createElement('div');
    d.id = 'kamaal-session-splash';
    d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;'
      + 'align-items:center;justify-content:center;flex-direction:column;gap:14px;'
      + 'background:#eceef2;color:#0f172a;font-family:system-ui,sans-serif';
    if (document.documentElement.classList.contains('dark')) {
      d.style.background = '#0a0d14'; d.style.color = '#e2e8f0';
    }
    d.innerHTML = '<img src="/icon.svg" alt="" width="72" height="72">'
      + '<div style="font-weight:800;letter-spacing:.02em">Kamaal</div>';
    (document.body || document.documentElement).appendChild(d);
    var started = Date.now();
    var timer = setInterval(function () {
      var root = document.getElementById('root');
      var text = root ? (root.innerText || '') : '';
      var inside = text.length > 40 && text.indexOf('Welcome back') === -1
        && text.indexOf('Sign in with your Kamaal account') === -1;
      if (inside || Date.now() - started > 12000 || !hasSession()) {
        clearInterval(timer);
        d.remove();
      }
    }, 150);
  }

  // --- Saada message (relogin) + New Year banner ---
  function showBanner(text, id, dismissKey) {
    if (document.getElementById(id)) return;
    if (dismissKey && lsGet(dismissKey)) return;
    var bar = document.createElement('div');
    bar.id = id;
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:92px;z-index:9998;'
      + 'display:flex;gap:10px;align-items:center;justify-content:space-between;'
      + 'padding:12px 14px;border-radius:18px;background:rgba(8,145,178,.94);color:#fff;'
      + 'font:600 14px/1.35 system-ui,sans-serif;box-shadow:0 16px 36px -14px rgba(8,145,178,.6)';
    var span = document.createElement('span');
    span.textContent = text;
    var btn = document.createElement('button');
    btn.textContent = 'Theek hai';
    btn.style.cssText = 'flex:none;border:0;border-radius:999px;padding:7px 12px;'
      + 'background:rgba(255,255,255,.22);color:#fff;font:700 13px system-ui,sans-serif';
    btn.onclick = function () {
      if (dismissKey) lsSet(dismissKey, '1');
      bar.remove();
    };
    bar.appendChild(span); bar.appendChild(btn);
    document.body.appendChild(bar);
  }

  function boot() {
    showSplash();
    acquireWakeLock();
    var msg = lsGet('kamaal_relogin_message');
    if (msg) {
      lsDel('kamaal_relogin_message');
      setTimeout(function () { showBanner(msg, 'kamaal-relogin-banner', null); }, 600);
    }
    // New Year offer: server haalat, front sirf dikhaye.
    try {
      var headers = {};
      var token = lsGet('kamaal_auth_token');
      if (token) headers.Authorization = 'Bearer ' + token;
      nativeFetch(API + '/api/promo/status', { headers: headers, credentials: 'include' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var o = j && j.newYearOffer;
          if (!o || !o.active) return;
          var left = (typeof o.remainingToday === 'number')
            ? ' Aaj ' + o.remainingToday + ' free bachi hain.' : '';
          showBanner('New Year Offer: 1-3 January roz 2 free video.' + left,
            'kamaal-newyear-banner', 'kamaal_newyear_banner_' + o.date);
        }).catch(function () {});
    } catch (e) {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else { boot(); }

  window.__kamaalDevice = { id: deviceId, wakeLock: wakeState };
})();
