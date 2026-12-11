/* Entschlüsselt die Inhalte im Browser (AES-256-GCM, Schlüssel per PBKDF2 aus dem Passwort). */
(function () {
  'use strict';
  var KEY = 'sop-pw';
  var lock = document.getElementById('lock'), msg = document.getElementById('lockmsg'), pwIn = document.getElementById('pw'), btn = document.getElementById('pwbtn');
  function start() { lock.remove(); document.getElementById('searchform').hidden = false; window.SOP_START(); }
  if (window.SOP_DATA) { start(); return; }
  var E = window.SOP_ENC;
  function b64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function clean(p) { return p.replace(/[\s-]+/g, '').toLowerCase(); }
  function decrypt(pw) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(clean(pw)), 'PBKDF2', false, ['deriveKey']).then(function (k) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(E.salt), iterations: E.iter, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    }).then(function (key) {
      window.SOP_KEY = key;
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(E.iv) }, key, b64(E.ct));
    }).then(function (buf) { window.SOP_DATA = JSON.parse(new TextDecoder().decode(buf)); });
  }
  function remember(pw) { try { sessionStorage.setItem(KEY, pw); } catch (e) {} }
  function saved() { try { return sessionStorage.getItem(KEY); } catch (e) { return null; } }
  function forget() { try { sessionStorage.removeItem(KEY); } catch (e) {} }
  function show() { lock.hidden = false; pwIn.focus(); }
  if (!E || !window.crypto || !crypto.subtle) { lock.hidden = false; msg.textContent = 'Dieser Browser kann die Inhalte nicht entschlüsseln. Bitte einen aktuellen Browser verwenden.'; btn.disabled = true; return; }
  lock.addEventListener('submit', function (e) {
    e.preventDefault(); msg.textContent = ''; btn.disabled = true; btn.textContent = 'Wird entsperrt …';
    var pw = pwIn.value;
    decrypt(pw).then(function () { remember(pw); start(); }, function () {
      btn.disabled = false; btn.textContent = 'Entsperren'; msg.textContent = 'Das Passwort stimmt nicht.'; pwIn.select();
    });
  });
  var s = saved();
  if (s) decrypt(s).then(start, function () { forget(); show(); }); else show();
})();
