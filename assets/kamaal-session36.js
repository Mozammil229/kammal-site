/* Kamaal session nizam — shell 3.2.2-fix0101 / session36 (2026-12-31,
   Mozammil order: browser-adaptive Phase 1-6 shell ke andar asal):
   1) Screen on rahe (Wake Lock) jab app khuli ho, khaas patch par.
   2) Device pehchan: permanent device ID, har auth/authorize call
      ke saath server jata hai, server user se link karta hai.
      Login shuda user ko login screen dobara na aye — loading par
      splash, session refresh khamoshi se peeche (bundle ka rasta).
   3) Shak wali tabdeeli (device ID badla/gayab, server mel na
      khaye, fetch chherchhar) par session rok kar dobara login,
      saada message. Aam user ko tang nahi karna.
   4) New Year offer banner (server haalat se, 1-3 Jan roz 2 free).
   5) Capability module: backdrop/WebCodecs/Wake Lock/storage/install/
      pointer/visualViewport/reduced-motion/color-mix/:has — natija
      html data-cap-* par, CSS capability se chale, browser naam se nahi.
   6) Manifest shortcut hash (#patch/#checker/#wallet/#settings) khuli
      app mein bhi asal tab khole.
   Light+Pro Glass pehchan wahi — sirf chhota banner + splash. */
(function () {
  'use strict';
  var API = 'https://kamaal-fullstack-ten.vercel.app';
  var DEVICE_KEY = 'kamaal-device-id';
  var LINKED_KEY = 'kamaal_device_linked';
  var SNAP_KEY = 'kamaal_device_snapshot';

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  // --- Phase 2 adaptive engine: capability, browser naam nahi ---
  var SHELL_VERSION = '3.2.2-fix0101';
  var caps = {
    shell: SHELL_VERSION, backdrop: 'no', webcodecs: 'unknown',
    wakelock: 'no', storage: 'unknown', install: 'no',
    pointer: 'fine', hover: 'no', reducedMotion: 'no',
    colormix: 'no', has: 'no', standalone: 'no', keyboard: 'closed'
  };
  var storageBroken = false;
  var installPromptEvent = null;
  function setCap(name, value) {
    caps[name] = value;
    try {
      document.documentElement.setAttribute(
        'data-cap-' + name.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }),
        String(value));
    } catch (e) {}
  }
  function supportsCss(prop, value) {
    try {
      if (!window.CSS || !CSS.supports) return false;
      return value ? !!CSS.supports(prop, value) : !!CSS.supports(prop);
    } catch (e) { return false; }
  }
  try {
    setCap('backdrop', (supportsCss('backdrop-filter', 'blur(1px)')
      || supportsCss('-webkit-backdrop-filter', 'blur(1px)')) ? 'yes' : 'no');
    setCap('wakelock', ('wakeLock' in navigator) ? 'yes' : 'no');
    setCap('colormix', supportsCss('color', 'color-mix(in srgb, red 50%, blue)') ? 'yes' : 'no');
    setCap('has', supportsCss('selector(:has(*))', '') || supportsCss('selector', ':has(*)') ? 'yes' : 'no');
    var mq = function (q) { try { return window.matchMedia(q).matches; } catch (e) { return false; } };
    setCap('pointer', mq('(pointer: coarse)') ? 'coarse' : 'fine');
    setCap('hover', mq('(hover: hover)') ? 'yes' : 'no');
    setCap('reducedMotion', mq('(prefers-reduced-motion: reduce)') ? 'yes' : 'no');
    setCap('standalone', (mq('(display-mode: standalone)')
      || window.navigator.standalone === true) ? 'yes' : 'no');
    if (window.matchMedia) {
      var watch = function (q, fn) {
        try {
          var m = window.matchMedia(q);
          if (m.addEventListener) m.addEventListener('change', fn);
          else if (m.addListener) m.addListener(fn);
        } catch (e) {}
      };
      watch('(pointer: coarse)', function (e) { setCap('pointer', e.matches ? 'coarse' : 'fine'); });
      watch('(hover: hover)', function (e) { setCap('hover', e.matches ? 'yes' : 'no'); });
      watch('(prefers-reduced-motion: reduce)', function (e) {
        setCap('reducedMotion', e.matches ? 'yes' : 'no');
      });
    }
  } catch (e) {}
  // Storage asal test: likh kar parho. Gire to saada relogin wajah
  // (raw error kabhi nahi), session ho to banner boot par dikhega.
  try {
    var probeKey = 'kamaal_storage_probe';
    localStorage.setItem(probeKey, '1');
    var probeOk = localStorage.getItem(probeKey) === '1';
    localStorage.removeItem(probeKey);
    if (!probeOk) throw new Error('storage');
    setCap('storage', 'ok');
  } catch (e) {
    storageBroken = true;
    setCap('storage', 'broken');
  }
  // Storage permanent mango (Safari ITP / Brave safaai se hifazat).
  try {
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(function (persisted) {
        if (persisted) { setCap('storage', 'persisted'); return; }
        if (navigator.storage.persist) {
          navigator.storage.persist().then(function (granted) {
            setCap('storage', granted ? 'persisted' : 'ok');
          }).catch(function () {});
        }
      }).catch(function () {});
    }
  } catch (e) {}
  // WebCodecs encode asal config se check (hardware patch rasta).
  try {
    if (window.VideoEncoder && VideoEncoder.isConfigSupported) {
      VideoEncoder.isConfigSupported({
        codec: 'avc1.640028', width: 1080, height: 1920,
        bitrate: 8000000, framerate: 30, hardwareAcceleration: 'prefer-hardware'
      }).then(function (r) {
        setCap('webcodecs', (r && r.supported) ? 'yes' : 'no');
      }).catch(function () { setCap('webcodecs', 'no'); });
    } else { setCap('webcodecs', 'no'); }
  } catch (e) { setCap('webcodecs', 'no'); }
  // Install prompt pakro, bundle apna coachmark waisa hi rakhe.
  window.addEventListener('beforeinstallprompt', function (e) {
    installPromptEvent = e;
    setCap('install', 'yes');
  });
  window.addEventListener('appinstalled', function () {
    installPromptEvent = null;
    setCap('install', 'installed');
    setCap('standalone', 'yes');
  });
  // Keyboard (visualViewport): unchai CSS var par, input nazar mein.
  try {
    if (window.visualViewport) {
      var vv = window.visualViewport;
      var vvTick = false;
      var applyViewport = function () {
        vvTick = false;
        var h = Math.round(vv.height);
        document.documentElement.style.setProperty('--kp-vv-h', h + 'px');
        var kbOpen = (window.innerHeight - vv.height) > 120;
        document.documentElement.setAttribute('data-kb-open', kbOpen ? '1' : '0');
        setCap('keyboard', kbOpen ? 'open' : 'closed');
        if (kbOpen) {
          var ae = document.activeElement;
          if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName || '')) {
            try { ae.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
          }
        }
      };
      var onViewport = function () {
        if (!vvTick) { vvTick = true; requestAnimationFrame(applyViewport); }
      };
      vv.addEventListener('resize', onViewport);
      vv.addEventListener('scroll', onViewport);
      applyViewport();
    }
  } catch (e) {}
  window.__kamaalCaps = caps;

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
    d.setAttribute('role', 'status');
    d.setAttribute('aria-live', 'polite');
    d.setAttribute('aria-label', 'Kamaal load ho raha hai');
    var reducedMotion = caps.reducedMotion === 'yes';
    d.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;'
      + 'align-items:center;justify-content:center;flex-direction:column;gap:14px;'
      + 'padding:calc(var(--kp-safe-top,0px) + 16px) 16px calc(var(--kp-safe-bottom,0px) + 16px);'
      // Asal Dec 26 splash wali cyan/pink glow wapas (2027-01-01:
      // saada safed static splash par Mozammil ki shikayat). Rang/
      // keyframes bundle CSS .kamaal-splash walay hi hain.
      + 'background:radial-gradient(320px 240px at 42% 42%,rgba(34,211,238,.28),transparent 65%),'
      + 'radial-gradient(320px 240px at 60% 46%,rgba(236,72,153,.24),transparent 65%),#eceef2;'
      + 'color:#0f172a;font-family:system-ui,sans-serif;'
      + 'transition:opacity .35s ease';
    if (document.documentElement.classList.contains('dark')) {
      d.style.background = 'radial-gradient(320px 240px at 42% 42%,rgba(34,211,238,.28),transparent 65%),'
        + 'radial-gradient(320px 240px at 60% 46%,rgba(236,72,153,.24),transparent 65%),#0a0d14';
      d.style.color = '#e2e8f0';
    }
    d.innerHTML = '<style>'
      + '@keyframes kp-splash-in{0%{opacity:0;transform:scale(.68) translateY(14px);filter:drop-shadow(0 0 0 rgba(34,211,238,0))}'
      + '55%{opacity:1;transform:scale(1.06) translateY(0);filter:drop-shadow(-6px 0 18px rgba(34,211,238,.55)) drop-shadow(6px 0 18px rgba(236,72,153,.5))}'
      + '100%{opacity:1;transform:scale(1);filter:drop-shadow(-3px 0 10px rgba(34,211,238,.35)) drop-shadow(3px 0 10px rgba(236,72,153,.32))}}'
      // In-animation ke baad bhi harkat jari: breathe + halki glitch
      // drop-shadow, taake splash kabhi static na lage (5s tak bhi).
      + '@keyframes kp-splash-breathe{0%,100%{transform:scale(.97);filter:drop-shadow(-3px 0 10px rgba(34,211,238,.35)) drop-shadow(3px 0 10px rgba(236,72,153,.32))}'
      + '50%{transform:scale(1.03);filter:drop-shadow(-5px 0 14px rgba(34,211,238,.5)) drop-shadow(5px 0 14px rgba(236,72,153,.45))}}'
      + '@keyframes kp-splash-ring-in{0%{opacity:0;transform:scale(.82) rotate(-50deg)}60%{opacity:1}100%{opacity:1;transform:scale(1) rotate(0)}}'
      + '@keyframes kp-splash-orbit{0%{transform:rotate(0)}100%{transform:rotate(360deg)}}'
      + '@keyframes kp-splash-rise{0%{opacity:0;transform:translateY(12px)}100%{opacity:1;transform:translateY(0)}}'
      + '.kp-splash-box{position:relative;width:112px;height:112px;display:flex;align-items:center;justify-content:center}'
      + '.kp-splash-ring{position:absolute;inset:0;border-radius:28px;border:2px solid rgba(34,211,238,.25);'
      + 'border-top-color:#22d3ee;border-right-color:#ec4899;'
      + 'animation:kp-splash-ring-in 1.15s cubic-bezier(.45,.1,.55,.9) both,kp-splash-orbit 1.6s linear 1.15s infinite}'
      + '.kp-splash-logo{border-radius:20px;'
      + 'animation:kp-splash-in 1.15s cubic-bezier(.22,1,.36,1) both,kp-splash-breathe 2.2s cubic-bezier(.22,1,.36,1) 1.15s infinite}'
      + '.kp-splash-title{font-weight:800;letter-spacing:.02em;animation:kp-splash-rise .8s cubic-bezier(.22,1,.36,1) .18s both}'
      + '@media (prefers-reduced-motion:reduce){.kp-splash-logo,.kp-splash-ring,.kp-splash-title{animation:none}}</style>'
      + '<div class="kp-splash-box"><div class="kp-splash-ring" aria-hidden="true"></div>'
      + '<img class="kp-splash-logo" src="/icon.svg" alt="" width="88" height="88"></div>'
      + '<div class="kp-splash-title">Kamaal</div>';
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
      var minWait = reducedMotion ? 0 : 900;
      if ((inside && waited > minWait) || waited > 5000
        || (!hasSession() && waited > (reducedMotion ? 150 : 1100) && text.length > 10)) {
        clearInterval(timer);
        var removeSplash = function () {
          d.remove();
          // Glass backdrop snapshot mein splash ka ghost reh jata tha
          // (headless saboot 2026-12-31); resize par engine dobara
          // snapshot leta hai aur ghost saaf ho jata hai.
          try { window.dispatchEvent(new Event('resize')); } catch (e) {}
        };
        if (reducedMotion) { removeSplash(); return; }
        d.style.opacity = '0';
        d.style.pointerEvents = 'none';
        setTimeout(removeSplash, 380);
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
    bar.style.cssText = 'position:fixed;z-index:9998;'
      + 'left:calc(12px + var(--kp-safe-left,0px));right:calc(12px + var(--kp-safe-right,0px));'
      + 'bottom:var(--kp-banner-bottom,calc(72px + env(safe-area-inset-bottom,0px) + 16px));'
      + 'display:flex;gap:10px;align-items:center;justify-content:space-between;'
      + 'padding:12px 14px;border-radius:18px;background:rgba(8,145,178,.94);color:#fff;'
      + 'font:600 14px/1.35 system-ui,sans-serif;box-shadow:0 16px 36px -14px rgba(8,145,178,.6)';
    var span = document.createElement('span');
    span.textContent = text;
    var btn = document.createElement('button');
    btn.textContent = 'Theek hai';
    btn.style.cssText = 'flex:none;border:0;border-radius:999px;padding:7px 14px;'
      + 'min-height:44px;min-width:44px;cursor:pointer;'
      + 'background:rgba(255,255,255,.22);color:#fff;font:700 13px system-ui,sans-serif';
    btn.onclick = function () {
      if (dismissKey) lsSet(dismissKey, '1');
      bar.remove();
    };
    bar.appendChild(span); bar.appendChild(btn);
    document.body.appendChild(bar);
  }

  // --- Manifest shortcut hash: khuli app mein bhi asal tab khule ---
  // Dock order bundle mein pakka hai: patch, checker, wallet, settings.
  // Label zaban se badalta hai, is liye tartib (index) asal pehchan hai;
  // desktop drawer button (aria-current wala) doosra rasta hai.
  var HASH_TABS = { patch: 0, checker: 1, wallet: 2, settings: 3 };
  function visibleEl(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function openHashTab() {
    var name = (location.hash || '').replace(/^#\/?/, '').toLowerCase();
    if (!(name in HASH_TABS)) return false;
    var idx = HASH_TABS[name];
    var radios = Array.prototype.slice.call(
      document.querySelectorAll('nav.fixed [role="radio"]')).filter(visibleEl);
    var target = radios[idx] || null;
    if (!target) {
      var labels = { patch: 'patch', checker: 'checker', wallet: 'wallet', settings: 'settings' };
      var btns = Array.prototype.slice.call(
        document.querySelectorAll('nav button')).filter(visibleEl);
      target = btns.filter(function (b) {
        return (b.textContent || '').trim().toLowerCase().indexOf(labels[name]) === 0;
      })[0] || btns[idx] || null;
    }
    if (!target) return false;
    var already = target.getAttribute('aria-checked') === 'true'
      || target.getAttribute('aria-current') === 'page'
      || target.getAttribute('aria-selected') === 'true';
    if (!already) target.click();
    return true;
  }
  function armHashTab() {
    // Bundle dair se render ho to chand bar koshish, phir ruk jao.
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (openHashTab() || tries >= 20) clearInterval(timer);
    }, 300);
    if (openHashTab()) clearInterval(timer);
  }
  window.addEventListener('hashchange', armHashTab);

  function boot() {
    showSplash();
    acquireWakeLock();
    armHashTab();
    if (storageBroken && hasSession()) {
      setTimeout(function () {
        showBanner('Browser ne session save nahi rakha. Dobara sign in karen.',
          'kamaal-storage-banner', null);
      }, 700);
    }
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
          var upcoming = o.enabled !== false && !o.active && o.date >= '2026-12-31' && o.date < '2027-01-01';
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

  // --- FIX 2027-01-01 (session36): public zuban + Devices + duplicate ---
  // 1) Wallet History: backend description andar-wali zuban mein aata
  //    tha ("Credit deducted for video_patch (confirm-patch commit)").
  //    Display par saada label; purani rows bhi foran theek.
  function saadaLabel(tx) {
    var d = String((tx && (tx.description || tx.type)) || '');
    var low = d.toLowerCase();
    var amt = Number(tx && (tx.amount != null ? tx.amount : tx.credits));
    if (/video_patch|confirm-patch|request-recipe|patch/.test(low)
      && /deduct|kata|commit|charge/.test(low)) return 'Video patch par credit kata';
    if (/hold|reserve|roka/.test(low)) return 'Patch ke liye credit roka gaya';
    if (/refund|release|wapas|rollback|fail/.test(low)) return 'Credit wapas mila';
    if (/referral/.test(low)) return 'Referral par credit mila';
    if (/payment|purchase|package|approved/.test(low)) return 'Payment par credit mila';
    if (/promo|new year|free/.test(low)) return 'Free video offer mila';
    if (/admin|grant|bonus|gift/.test(low)) return 'Credit mila';
    if (/deduct|charge|spent|kata/.test(low)) return 'Credit kata';
    if (/credit|added|mila|topup|top-up/.test(low)) {
      return (amt < 0) ? 'Credit kata' : 'Credit mila';
    }
    // Andar-wala naam (underscore/commit/bracket) public ko kabhi nahi.
    if (/_|\(|\)|commit|api|server|mongo|jwt|token/.test(low)) {
      return (amt < 0) ? 'Credit kata' : 'Credit mila';
    }
    return d || ((amt < 0) ? 'Credit kata' : 'Credit mila');
  }
  // 2) Devices: backend displayId/model deta hai, UI name/deviceId
  //    parhta tha — naam khali rehta tha. Mapping yahin.
  function mapDevice(dev) {
    if (!dev || typeof dev !== 'object') return dev;
    var out = Object.assign({}, dev);
    if (!out.name) out.name = out.model || out.platform || 'Linked device';
    if (!out.deviceId) out.deviceId = out.displayId || '';
    return out;
  }
  var prevFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = '';
    try { url = typeof input === 'string' ? input : (input && input.url) || ''; } catch (e) {}
    var path = '';
    try { path = new URL(url, location.href).pathname; } catch (e) {}
    var promise = prevFetch.call(window, input, init);
    if (path === '/api/my/transactions' || path === '/api/my/devices') {
      return promise.then(function (res) {
        if (!res || !res.ok) return res;
        return res.clone().json().then(function (j) {
          try {
            if (j && Array.isArray(j.transactions)) {
              j.transactions = j.transactions.map(function (tx) {
                var o = Object.assign({}, tx);
                o.description = saadaLabel(tx);
                return o;
              });
            }
            if (j && Array.isArray(j.devices)) j.devices = j.devices.map(mapDevice);
            if (j && j.data && Array.isArray(j.data.transactions)) {
              j.data.transactions = j.data.transactions.map(function (tx) {
                var o = Object.assign({}, tx);
                o.description = saadaLabel(tx);
                return o;
              });
            }
            if (j && j.data && Array.isArray(j.data.devices)) {
              j.data.devices = j.data.devices.map(mapDevice);
            }
          } catch (e) {}
          return new Response(JSON.stringify(j), {
            status: res.status, statusText: res.statusText,
            headers: { 'Content-Type': 'application/json' }
          });
        }).catch(function () { return res; });
      });
    }
    // Login ke baad device link pakka karo (purani session wala masla).
    if ((path === '/api/pwa/auth/login' || path === '/api/auth/google'
      || path === '/api/pwa/auth/exchange')) {
      promise.then(function (res) {
        if (res && res.ok) setTimeout(function () { ensureDeviceLinked(true); }, 800);
      }).catch(function () {});
    }
    return promise;
  };

  // 3) Devices (0) fix: login shuda user ki device row na ho to
  //    puranay /api/device/register se bind karo (deviceHash wahi
  //    SHA-256 jo backend linkDevice banata hai). Row pehle se ho
  //    to haath nahi lagana (displayId overwrite na ho).
  var linkTried = false;
  function friendlyModel() {
    var ua = navigator.userAgent || '';
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua)) return 'iPad';
    if (/Android/.test(ua)) return 'Android phone';
    if (/Macintosh|Mac OS/.test(ua)) return 'Mac';
    if (/Windows/.test(ua)) return 'Windows PC';
    return 'Web browser';
  }
  function sha256Hex(text) {
    try {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
        .then(function (buf) {
          return Array.from(new Uint8Array(buf), function (b) {
            return b.toString(16).padStart(2, '0');
          }).join('');
        });
    } catch (e) { return Promise.reject(e); }
  }
  function ensureDeviceLinked(force) {
    try {
      var token = lsGet('kamaal_auth_token');
      if (!token) return;
      if (linkTried && !force) return;
      linkTried = true;
      var headers = { Authorization: 'Bearer ' + token };
      nativeFetch(API + '/api/my/devices', { headers: headers, credentials: 'include' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          var list = (j && (j.devices || (j.data && j.data.devices))) || null;
          if (!list || list.length > 0) return null; // pehle se link hai
          return sha256Hex(deviceId).then(function (hash) {
            return nativeFetch(API + '/api/device/register', {
              method: 'POST', credentials: 'include',
              headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
              body: JSON.stringify({
                deviceHash: hash, model: friendlyModel(),
                appVersion: 'PWA ' + SHELL_VERSION
              })
            });
          });
        }).catch(function () {});
    } catch (e) {}
  }
  setTimeout(function () { ensureDeviceLinked(false); }, 2500);

  // 4) Duplicate Simple/Pro: header wala global hai, Theme card wala
  //    doosra wahi switch hai — card wala chhupao, kaam header se.
  //    Saath Patch button row ko wrap class (text kata na ho).
  function fixDom() {
    try {
      var heads = document.querySelectorAll('h2');
      heads.forEach(function (h) {
        if ((h.textContent || '').trim() !== 'Theme & Colors') return;
        var card = h.closest('.ios-glass-card') || h.parentElement;
        if (!card) return;
        var seg = card.querySelector('[data-slot="segmented-control"]');
        if (seg && !seg.classList.contains('kp-dup-look')) {
          seg.classList.add('kp-dup-look');
        }
      });
      // Glass Highlight value Simple mein gayab thi (readout render
      // nahi hota) — value span joro, prefs/aria se taaza rakho.
      document.querySelectorAll('.lsl__head').forEach(function (head) {
        if (head.querySelector('.lsl__readout')) return;
        var val = head.querySelector('.kp-slider-value');
        if (!val) {
          val = document.createElement('span');
          val.className = 'kp-slider-value';
          head.appendChild(val);
        }
        var glow = 64;
        try {
          var prefs = JSON.parse(lsGet('kamaal_v2_prefs') || '{}');
          if (typeof prefs.glassGlow === 'number') glow = prefs.glassGlow;
        } catch (e) {}
        var track = head.parentElement
          && head.parentElement.querySelector('[role="slider"],.lsl__track');
        var now = track && track.getAttribute
          && track.getAttribute('aria-valuenow');
        if (now) glow = Number(now);
        var text = String(glow);
        if (val.textContent !== text) val.textContent = text;
      });
      document.querySelectorAll('button').forEach(function (btn) {
        var t = (btn.textContent || '').trim();
        if (/^Patch Video/.test(t) && btn.parentElement
          && !btn.parentElement.classList.contains('kp-btn-row')) {
          btn.parentElement.classList.add('kp-btn-row');
        }
      });
    } catch (e) {}
  }
  function bootFix() {
    fixDom();
    // Splash ka ghost glass snapshot mein reh jata tha — splash
    // hatne ke baad resize se engine dobara snapshot le.
    [1400, 2600, 4200].forEach(function (ms) {
      setTimeout(function () {
        try { window.dispatchEvent(new Event('resize')); } catch (e) {}
      }, ms);
    });
    try {
      var mo = new MutationObserver(function () { fixDom(); });
      mo.observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootFix);
  } else { bootFix(); }

  window.__kamaalDevice = {
    id: deviceId, wakeLock: wakeState, caps: caps, shell: SHELL_VERSION,
    openHashTab: openHashTab, saadaLabel: saadaLabel
  };
})();
