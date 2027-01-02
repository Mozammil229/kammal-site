/* Permission timing (2027-01-02, Mozammil "lga de" idea 2):
   Notification permission aur PWA install prompt onboarding ke pehle
   minute mein nahi — pehla patch complete honay ke baad, jab user ko
   faida mil chuka ho. Install banner pehle patch tak chhupa rehta hai
   (Settings > Install tab manual rasta waisa hi khula hai).
   Native prompt sirf user ke button dabane par (browser usool).
   Hisaab sirf isi device par localStorage mein, server par kuch nahi. */
(function () {
  'use strict';
  var FIRST_PATCH = 'kamaal_first_patch_at';
  var STATE = 'kamaal_perm_prompt_state';
  var METRICS = 'kamaal_perm_metrics';
  var SUCCESS_TEXTS = ['Video Patched & Ready', 'Video Patch Ho Gayi',
    'ویڈیو پیچ ہو کر تیار ہے'];
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function bump(name) {
    try {
      var m = JSON.parse(get(METRICS) || '{}');
      m[name] = (m[name] || 0) + 1;
      m.updated_at = new Date().toISOString();
      set(METRICS, JSON.stringify(m));
    } catch (e) {}
  }
  function resolved() { return !!get(STATE); }
  function firstPatchDone() { return !!get(FIRST_PATCH); }

  /* Install banner gate: pehle patch + prompt faisla honay tak banner
     chhupao. Settings wala Install button ("Install App Now") aur modal
     ("Install App" / "Open Install Tab") is gate se bahar hain. */
  function gateBanner() {
    if (firstPatchDone() && resolved()) return;
    var btns = document.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var label = (btns[i].textContent || '').trim();
      if (label !== 'Install' && label !== 'Install Steps') continue;
      var row = btns[i].closest('div.flex');
      var host = row && row.parentElement;
      if (host && host.textContent &&
          /Install Kamaal|Home Screen|full-screen|quick access/i.test(host.textContent)) {
        host.style.display = 'none';
        host.setAttribute('data-kp-perm-gated', '1');
      }
    }
  }
  function ungateBanner() {
    document.querySelectorAll('[data-kp-perm-gated]').forEach(function (el) {
      el.style.display = '';
      el.removeAttribute('data-kp-perm-gated');
    });
  }

  function canNotify() {
    return typeof Notification !== 'undefined' && Notification.permission === 'default';
  }
  function canInstall() { return !!window.__kamaalDeferredInstall; }
  function isIos() { return /iphone|ipad|ipod/i.test(navigator.userAgent || ''); }
  function standalone() {
    return window.matchMedia && matchMedia('(display-mode: standalone)').matches;
  }

  function finish(outcome) {
    set(STATE, JSON.stringify({ outcome: outcome, at: new Date().toISOString() }));
    bump(outcome);
    var card = document.getElementById('kp-perm-card');
    if (card) card.remove();
    ungateBanner();
  }

  function showCard() {
    if (resolved() || document.getElementById('kp-perm-card')) return;
    var notify = canNotify();
    var install = canInstall() || (isIos() && !standalone());
    if (!notify && !install) { finish('nothing_to_ask'); return; }
    bump('shown_after_patch');
    var card = document.createElement('div');
    card.id = 'kp-perm-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Notifications and install');
    card.style.cssText = 'position:fixed;left:12px;right:12px;z-index:70;' +
      'bottom:calc(var(--kp-dock-h,78px) + env(safe-area-inset-bottom,0px) + 14px);' +
      'max-width:430px;margin-inline:auto;padding:16px;border-radius:24px;' +
      'background:var(--kp-surface-solid,#f7f9fc);color:var(--kp-ink,#0f172a);' +
      'border:1px solid var(--kp-glass-border,rgba(8,145,178,.25));' +
      'box-shadow:0 22px 50px -18px rgba(15,23,42,.45);font:inherit';
    var btn = 'min-height:44px;padding:10px 16px;border-radius:999px;border:0;' +
      'font-weight:700;font-size:14px;cursor:pointer';
    card.innerHTML =
      '<div style="font-weight:800;font-size:16px">Your video is ready</div>' +
      '<p style="margin:6px 0 12px;font-size:13px;line-height:1.45;color:var(--kp-muted,#475569)">' +
      'Want a daily reminder to prepare your next video, and quicker access from your home screen?</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
      (notify ? '<button type="button" data-kp="notify" style="' + btn +
        ';background:#0067d8;color:#fff">Enable notifications</button>' : '') +
      (install ? '<button type="button" data-kp="install" style="' + btn +
        ';background:rgba(8,145,178,.14);color:var(--kp-ink,#0f172a)">' +
        (canInstall() ? 'Install app' : 'Install steps') + '</button>' : '') +
      '<button type="button" data-kp="later" style="' + btn +
        ';background:transparent;color:var(--kp-muted,#475569)">Later</button></div>' +
      '<p data-kp="hint" style="display:none;margin:10px 0 0;font-size:13px;' +
      'color:var(--kp-muted,#475569)">On iPhone: tap Share, then "Add to Home Screen".</p>';
    document.body.appendChild(card);
    card.addEventListener('click', function (e) {
      var b = e.target.closest('[data-kp]');
      if (!b) return;
      var action = b.getAttribute('data-kp');
      if (action === 'later') { finish('dismissed'); return; }
      if (action === 'notify') {
        Notification.requestPermission().then(function (result) {
          if (result === 'granted') {
            try {
              var prefs = JSON.parse(get('kamaal_v2_prefs') || '{}');
              prefs.reminderEnabled = true;
              if (!prefs.reminderTime) prefs.reminderTime = '19:30';
              set('kamaal_v2_prefs', JSON.stringify(prefs));
            } catch (err) {}
            finish('notif_granted');
          } else {
            finish(result === 'denied' ? 'notif_denied' : 'dismissed');
          }
        }).catch(function () { finish('dismissed'); });
        return;
      }
      if (action === 'install') {
        var deferred = window.__kamaalDeferredInstall;
        if (!deferred) {
          card.querySelector('[data-kp="hint"]').style.display = 'block';
          bump('install_steps_shown');
          return;
        }
        deferred.prompt();
        deferred.userChoice.then(function (choice) {
          window.__kamaalDeferredInstall = null;
          finish(choice && choice.outcome === 'accepted'
            ? 'install_accepted' : 'install_dismissed');
        }).catch(function () { finish('install_dismissed'); });
      }
    });
  }

  var patchSeenThisLoad = false;
  function checkPatchSuccess() {
    if (patchSeenThisLoad) return;
    var text = document.body ? document.body.innerText || '' : '';
    for (var i = 0; i < SUCCESS_TEXTS.length; i++) {
      if (text.indexOf(SUCCESS_TEXTS[i]) !== -1) {
        patchSeenThisLoad = true;
        if (!firstPatchDone()) set(FIRST_PATCH, new Date().toISOString());
        setTimeout(showCard, 900);
        return;
      }
    }
  }

  function boot() {
    gateBanner();
    checkPatchSuccess();
    if ('MutationObserver' in window && document.body) {
      var tick = false;
      var mo = new MutationObserver(function () {
        if (tick) return;
        tick = true;
        requestAnimationFrame(function () {
          tick = false;
          gateBanner();
          checkPatchSuccess();
        });
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else { boot(); }
  /* Test hook: lab verification ke liye (public UI mein kuch nahi). */
  window.__kpPermissionTiming = { showCard: showCard, gateBanner: gateBanner };
})();
