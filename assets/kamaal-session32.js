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
  var rawFetch = window.fetch ? window.fetch.bind(window) : null;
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
    deviceWasNew = true;
    return id;
  }
  var deviceWasNew = false;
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
        var store = open.result.transaction('kv', 'readwrite').objectStore('kv');
        var getReq = store.get(DEVICE_KEY);
        getReq.onsuccess = function () {
          var stored = getReq.result;
          // AUDIT: LS+cookie saaf hon to purani ID IndexedDB se wapas,
          // naya ID bana kar jhoota device-mismatch na ho.
          if (stored && stored !== deviceId && deviceWasNew
            && !sessionStorage.getItem('kamaal_device_restored')) {
            try { sessionStorage.setItem('kamaal_device_restored', '1'); } catch (e) {}
            lsSet(DEVICE_KEY, stored);
            try { sessionStorage.setItem(SNAP_KEY, stored); } catch (e) {}
            location.reload();
            return;
          }
          try { store.put(deviceId, DEVICE_KEY); } catch (e) {}
        };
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
      // AUDIT: httpOnly cookie session server par bhi band karo,
      // warna bundle auto-restore karke relogin bekaar kar deta tha.
      var reloaded = false;
      var go = function () { if (!reloaded) { reloaded = true; location.reload(); } };
      setTimeout(go, 1500);
      try {
        rawFetch(API + '/api/pwa/auth/logout', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Kamaal-Device-Id': deviceId },
          body: '{}'
        }).then(go).catch(go);
      } catch (e) { go(); }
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

  // --- Wake Lock mazboot (2026-12-31 audit): screen band bilkul na ho ---
  // App khultay hi acquire, patch/verification par dobara pakka, release
  // ho to foran dobara, nakami par backoff retry, visibility/pageshow/
  // focus/pehle touch par dobara. Wake Lock na mile to sirf patch ke
  // doran khamosh chhoti video loop (battery khayal), patch khatam = band.
  // User ko kabhi error nahi dikhana.
  var wakeLock = null;
  var wakePending = false;
  var wakeRetryTimer = null;
  var wakeRetryMs = 1000;
  var patchActive = false;
  var patchSeenBar = false;
  var patchStartedAt = 0;
  var fallbackVideo = null;
  var wakeState = {
    supported: !!('wakeLock' in navigator), active: false,
    fallback: false, patchActive: false
  };
  window.__kamaalWakeLock = wakeState;

  function scheduleWakeRetry() {
    if (wakeRetryTimer || document.visibilityState !== 'visible') return;
    var wait = wakeRetryMs;
    wakeRetryMs = Math.min(wakeRetryMs * 2, 30000);
    wakeRetryTimer = setTimeout(function () {
      wakeRetryTimer = null;
      acquireWakeLock();
    }, wait);
  }
  function startFallback() {
    if (!patchActive || wakeState.active || fallbackVideo) return;
    try {
      var v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      v.setAttribute('aria-hidden', 'true');
      v.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0;'
        + 'pointer-events:none;left:0;top:0;z-index:-1';
      v.src = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAMXbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAkF0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAIAAAACAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPoAAAAAAABAAAAAAG5bWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAQABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABZG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAASRzdGJsAAAAwHN0c2QAAAAAAAAAAQAAALBhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAIAAgBIAAAASAAAAAAAAAABFUxhdmM2My4yNC4xMDAgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAANmF2Y0MBZAAK/+EAGWdkAAqs2V+IiMBEAAADAAQAAAMACDxIllgBAAZo6+PLIsD9+PgAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAFigAAAAAAAAAGHN0dHMAAAAAAAAAAQAAAAEAAEAAAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAABAAAAAQAAABRzdHN6AAAAAAAAAsUAAAABAAAAFHN0Y28AAAAAAAAAAQAAA0cAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYzLjE2LjEwMAAAAAhmcmVlAAACzW1kYXQAAAKtBgX//6ncRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MSByZWY9MyBkZWJsb2NrPTE6MDowIGFuYWx5c2U9MHgzOjB4MTEzIG1lPWhleCBzdWJtZT03IHBzeT0xIHBzeV9yZD0xLjAwOjAuMDAgbWl4ZWRfcmVmPTEgbWVfcmFuZ2U9MTYgY2hyb21hX21lPTEgdHJlbGxpcz0xIDh4OGRjdD0xIGNxbT0wIGRlYWR6b25lPTIxLDExIGZhc3RfcHNraXA9MSBjaHJvbWFfcXBfb2Zmc2V0PS0yIHRocmVhZHM9MSBsb29rYWhlYWRfdGhyZWFkcz0xIHNsaWNlZF90aHJlYWRzPTAgbnI9MCBkZWNpbWF0ZT0xIGludGVybGFjZWQ9MCBibHVyYXlfY29tcGF0PTAgY29uc3RyYWluZWRfaW50cmE9MCBiZnJhbWVzPTMgYl9weXJhbWlkPTIgYl9hZGFwdD0xIGJfYmlhcz0wIGRpcmVjdD0xIHdlaWdodGI9MSBvcGVuX2dvcD0wIHdlaWdodHA9MiBrZXlpbnQ9MjUwIGtleWludF9taW49MSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAABBliIQAFf/+98nvwKbr29+B';
      (document.body || document.documentElement).appendChild(v);
      fallbackVideo = v;
      var p = v.play();
      if (p && p.then) {
        p.then(function () { wakeState.fallback = true; })
          .catch(function () { wakeState.fallback = false; });
      } else { wakeState.fallback = true; }
    } catch (e) { /* khamoshi */ }
  }
  function stopFallback() {
    if (!fallbackVideo) return;
    try { fallbackVideo.pause(); fallbackVideo.removeAttribute('src'); fallbackVideo.load(); } catch (e) {}
    try { fallbackVideo.remove(); } catch (e) {}
    fallbackVideo = null;
    wakeState.fallback = false;
  }
  function acquireWakeLock() {
    if (document.visibilityState !== 'visible') return;
    if (wakeLock || wakePending) return;
    if (!wakeState.supported) { startFallback(); return; }
    wakePending = true;
    try {
      navigator.wakeLock.request('screen').then(function (lock) {
        wakePending = false;
        wakeLock = lock;
        wakeState.active = true;
        wakeRetryMs = 1000;
        stopFallback(); // asal lock mil gaya, video band (battery)
        lock.addEventListener('release', function () {
          if (wakeLock === lock) wakeLock = null;
          wakeState.active = false;
          // Release ho to foran dobara; patch par fallback bhi saath.
          if (document.visibilityState === 'visible') {
            startFallback();
            setTimeout(acquireWakeLock, 100);
          }
        });
      }).catch(function () {
        // Battery saver / ijazat nahi: patch par fallback, phir retry.
        wakePending = false;
        wakeState.active = false;
        startFallback();
        scheduleWakeRetry();
      });
    } catch (e) {
      wakePending = false;
      startFallback();
      scheduleWakeRetry();
    }
  }
  function setPatchActive(on) {
    if (on) {
      patchActive = true;
      patchStartedAt = Date.now();
      wakeState.patchActive = true;
      wakeRetryMs = 1000;
      acquireWakeLock();
      // Lock pehle se active ho tab bhi pakka: release par foran wapas.
      if (!wakeState.active) startFallback();
    } else if (patchActive) {
      patchActive = false;
      patchSeenBar = false;
      wakeState.patchActive = false;
      stopFallback();
      acquireWakeLock(); // app khuli hai, screen on waisa hi rahe
    }
  }
  wakeState.acquire = acquireWakeLock;
  wakeState.setPatchActive = setPatchActive;
  // Patch screen ki pehchan: progressbar dikhe to patch chal raha hai.
  setInterval(function () {
    try {
      var bar = document.querySelector('[role="progressbar"]');
      if (bar) {
        if (!patchActive) setPatchActive(true);
        patchSeenBar = true;
        if (!wakeState.active) { acquireWakeLock(); startFallback(); }
      } else if (patchActive && patchSeenBar) {
        setPatchActive(false);
      } else if (patchActive && Date.now() - patchStartedAt > 15 * 60 * 1000) {
        setPatchActive(false); // hifazati hadd, fallback hamesha nahi chalega
      }
    } catch (e) {}
  }, 2000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      wakeRetryMs = 1000;
      acquireWakeLock();
      if (patchActive && !wakeState.active) startFallback();
    }
  });
  window.addEventListener('pageshow', acquireWakeLock);
  window.addEventListener('focus', acquireWakeLock);
  window.addEventListener('online', acquireWakeLock);
  ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      acquireWakeLock();
      if (patchActive && !wakeState.active) startFallback();
    }, { passive: true, capture: true });
  });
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
      var isApi = false;
      try { isApi = new URL(url, location.href).origin === API; } catch (e) {}
      if (isApi) {
        init = Object.assign({}, init || {}); // caller ka object na badlo
        var path0 = new URL(url, location.href).pathname;
        var headers = new Headers(init.headers || (typeof input !== 'string' ? input.headers : undefined) || {});
        headers.set('X-Kamaal-Device-Id', deviceId);
        headers.delete('Content-Length');
        init.headers = headers;
        var path = path0;
        if (path === '/api/authorize-patch' || path === '/api/confirm-patch') {
          setPatchActive(true); // patch/verification: screen pakka on
        }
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
    // Mozammil shikayat 2026-12-31: splash gayab lagti thi — ab har
    // user ko har load par KP logo splash animation dikhegi.
    if (document.getElementById('kamaal-session-splash')) return;
    var d = document.createElement('div');
    d.id = 'kamaal-session-splash';
    d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;'
      + 'align-items:center;justify-content:center;flex-direction:column;gap:14px;'
      + 'background:#eceef2;color:#0f172a;font-family:system-ui,sans-serif';
    if (document.documentElement.classList.contains('dark')) {
      d.style.background = '#0a0d14'; d.style.color = '#e2e8f0';
    }
    d.innerHTML = '<style>@keyframes kp-splash{0%{transform:scale(.82);opacity:0;filter:drop-shadow(3px 0 0 rgba(34,211,238,.8)) drop-shadow(-3px 0 0 rgba(236,72,153,.8))}55%{transform:scale(1.06);opacity:1}100%{transform:scale(1);opacity:1;filter:none}}'
      + '.kp-splash-logo{animation:kp-splash .9s cubic-bezier(.34,1.56,.64,1) both;border-radius:20px}</style>'
      + '<img class="kp-splash-logo" src="/icon.svg" alt="" width="88" height="88">'
      + '<div style="font-weight:800;letter-spacing:.02em">Kamaal</div>';
    (document.body || document.documentElement).appendChild(d);
    var started = Date.now();
    var timer = setInterval(function () {
      var root = document.getElementById('root');
      var text = root ? (root.innerText || '') : '';
      var inside = text.length > 40 && text.indexOf('Welcome back') === -1
        && text.indexOf('Sign in with your Kamaal account') === -1;
      var waited = Date.now() - started;
      // Session ho to andar ki screen tak, warna logo animation ke
      // baad (900ms) app dikha do — splash phansi na rahe.
      if ((inside && waited > 900) || waited > 12000
        || (!hasSession() && waited > 1100 && text.length > 10)) {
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
          if (!o) return;
          // Offer 1-3 Jan hai; 31 Dec ko elaan dikhao taake offer
          // gayab na lage (Mozammil shikayat 2026-12-31).
          var upcoming = !o.active && o.date >= '2026-12-31' && o.date < '2027-01-01';
          if (!o.active && !upcoming) return;
          var left = (typeof o.remainingToday === 'number' && o.active)
            ? ' Aaj ' + o.remainingToday + ' free bachi hain.' : '';
          showBanner((upcoming ? 'New Year Offer kal se: ' : 'New Year Offer: ')
            + '1-3 January roz 2 free video.' + left,
            'kamaal-newyear-banner', 'kamaal_newyear_banner_' + o.date);
        }).catch(function () {});
    } catch (e) {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else { boot(); }

  window.__kamaalDevice = { id: deviceId, wakeLock: wakeState };
})();
