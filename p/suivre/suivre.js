/* Suivre sur iPhone — patron.kolilink.com/p/suivre/#t=<jeton> (puis le retour d'Apple / de Google sur /auth/<porte>/).
 * Sur iPhone, l'App Store ne transmet rien à l'application installée : le client se connecte donc ICI (Apple, Google
 * ou un code par email : les mêmes portes que l'application), et la connexion à la boutique est faite tout de suite par
 * la base (link_follow_by_token, via « page », v341). Dans Patron, il choisit ensuite la même porte : même compte, et
 * « Connecté à … » l'attend.
 * Sécurité : le jeton du lien reste dans le stockage de CE site le temps de l'aller-retour chez Apple/Google (15 min au
 * plus), jamais dans une adresse envoyée à Apple ou Google. Leur jeton est vérifié par le serveur (sign-in-with-provider ;
 * pour Apple, avec le nonce de cette visite) ; le code email par email-sign-in. La session ouverte pour faire la
 * connexion est fermée aussitôt : la page ne garde rien.
 * Google : le bouton n'apparaît que si GOOGLE_ID (l'identifiant client WEB de Patron, accepté par GOOGLE_CLIENT_IDS) est
 * rempli et que https://patron.kolilink.com/auth/google est une adresse de retour autorisée de ce client.
 * Même code testé par scripts/check-suivre.mjs. */
(function (root) {
  'use strict';
  var BASE = 'https://jnxpujsyvbenqgjbvifh.supabase.co';
  var KEY = 'sb_publishable_z2cta2M53RtwpGoWUV6LMQ_LoUkSjaD';
  var APPLE_ID = 'com.awall.patron.web';
  var GOOGLE_ID = '445453491948-ghdo5vruc9f585fp6o4opoegmce4uiv4.apps.googleusercontent.com';
  var RETURN = { apple: 'https://patron.kolilink.com/auth/apple', google: 'https://patron.kolilink.com/auth/google' };
  var DOORS = { apple: 'Apple', google: 'Google', email: 'un email' };
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var APP_STORE = 'https://apps.apple.com/app/patron/id6772757310';
  var TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;
  var HEX_RE = /^[0-9a-f]{64}$/;
  var STORE = 'patron_suivre';
  var MAX_AGE = 15 * 60 * 1000;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function hashParams(hash) { return new URLSearchParams(String(hash || '').replace(/^#/, '')); }
  function tokenFrom(hash) { var t = hashParams(hash).get('t') || ''; return TOKEN_RE.test(t) ? t : null; }

  /* L'aller : Apple sans « scope » accepte le retour dans le # (la page est statique, elle ne reçoit pas de POST) ;
   * Google rend un id_token dans le # (flux implicite OpenID). */
  function authorizeUrl(provider, state, nonceHash) {
    if (provider === 'google') {
      return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: GOOGLE_ID, redirect_uri: RETURN.google, response_type: 'id_token', scope: 'openid email profile',
        state: state, nonce: nonceHash, prompt: 'select_account'
      }).toString();
    }
    return 'https://appleid.apple.com/auth/authorize?' + new URLSearchParams({
      client_id: APPLE_ID, redirect_uri: RETURN.apple, response_type: 'code id_token', response_mode: 'fragment',
      state: state, nonce: nonceHash
    }).toString();
  }
  /* Le retour : un id_token et le state de CETTE visite, par la porte de CETTE visite, sinon rien. */
  function parseReturn(hash, saved, now, provider) {
    var h = hashParams(hash), err = h.get('error');
    if (err) return { cancelled: true };
    var idToken = h.get('id_token') || '', state = h.get('state') || '';
    var p = provider || 'apple';
    if (!saved || !TOKEN_RE.test(String(saved.t || '')) || !HEX_RE.test(String(saved.raw || '')) || !saved.state) return null;
    if ((saved.p || 'apple') !== p) return null;
    if (!(now - Number(saved.at) >= 0 && now - Number(saved.at) < MAX_AGE)) return null;
    if (!idToken || idToken.length < 20 || idToken.length > 8192 || state !== saved.state) return null;
    return { provider: p, idToken: idToken, raw: saved.raw, t: saved.t };
  }

  var MARK = '<svg class="mk" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#5046E3"/><path d="M4.5 13.2h2.6c1.2 0 1.7.6 2.3 1.9.5 1.2 1.1 2.1 2 2.1 1 0 1.6-1 2.3-2.4l4.3-8.3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var APPLE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9s-1.9-.9-3.2-.8C6.5 7.1 5 8.1 4.1 9.6c-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.3.8c1.4 0 2.2-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.7-1-2.7-4.1zM14 5.4c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z"/></svg>';

  var GOOGLE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2.1-1.9 3.3-4.8 3.3-8.1z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.9A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7H2.1a11 11 0 0 0 0 10l3.7-2.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z"/></svg>';

  function head() { return '<div class="shop">' + MARK + '<span>Patron</span></div>'; }
  function startView() {
    return head() +
      '<h1>Suivez votre compte dans Patron</h1>' +
      '<p class="sub">Connectez-vous une fois ici. Dans Patron, votre compte vous attendra.</p>' +
      '<button type="button" class="cta" id="apple">' + APPLE + 'Continuer avec Apple</button>' +
      (GOOGLE_ID ? '<button type="button" class="cta next alt" id="google">' + GOOGLE + 'Continuer avec Google</button>' : '') +
      '<button type="button" class="cta next alt" id="email">Continuer avec un email</button>' +
      '<p class="note">Patron ne voit jamais votre mot de passe.</p>';
  }
  /* Email en deux pas, comme dans l'application : l'adresse, puis le code reçu. */
  function emailView(email, said) {
    return head() + '<h1>Votre email</h1>' +
      '<p class="sub">Nous vous envoyons un code à 6 chiffres.</p>' +
      '<form id="f" novalidate><input class="field" id="in" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="nom@exemple.com" value="' + esc(email || '') + '" aria-label="Votre email">' +
      (said ? '<p class="err" role="alert">' + esc(said) + '</p>' : '') +
      '<button class="cta" id="go">Recevoir le code</button></form>' +
      '<button type="button" class="open" id="back">Retour</button>';
  }
  function codeView(email, said) {
    return head() + '<h1>Le code reçu</h1>' +
      '<p class="sub">Envoyé à ' + esc(email) + '. Regardez aussi dans les courriers indésirables.</p>' +
      '<form id="f" novalidate><input class="field code" id="in" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="Le code à 6 chiffres">' +
      (said ? '<p class="err" role="alert">' + esc(said) + '</p>' : '') +
      '<button class="cta" id="go">Valider</button></form>' +
      '<button type="button" class="open" id="back">Renvoyer le code</button>';
  }
  function busyView() { return '<p class="sub">Connexion…</p>'; }
  /* Ce que la base a répondu. Seul « connected » / « held » est un succès. */
  var SAD = {
    taken: 'Ce compte est déjà suivi par une autre personne. Demandez un nouveau lien à la boutique.',
    removed: 'La boutique a retiré ce lien pour vous. Demandez-lui un nouveau lien.',
    own_shop: 'C’est le compte de votre propre boutique : rien à suivre.',
    busy: 'Trop d’essais. Réessayez dans quelques minutes.',
    invalid: 'Ce lien n’est plus actif. Demandez un nouveau lien à la boutique.'
  };
  function resultView(state, shop, t, via) {
    if (state === 'connected' || state === 'held') {
      var s = String(shop || '').trim(), v = via || { p: 'apple' };
      var door = '<b>Continuer avec ' + (DOORS[v.p] || DOORS.apple) + '</b>' + (v.p === 'email' && v.email ? ', avec ' + esc(v.email) : '');
      return head() +
        '<h1>C’est fait ✓</h1>' +
        '<p class="sub">' + (s ? 'Votre compte chez ' + esc(s) + ' vous attend dans Patron.' : 'Votre compte vous attend dans Patron.') + '</p>' +
        '<ol class="steps"><li>Installez Patron.</li><li>Choisissez ' + door + '.</li></ol>' +
        '<a class="cta" href="' + APP_STORE + '" rel="noopener">Installer Patron</a>' +
        (TOKEN_RE.test(String(t || '')) ? '<a class="open" href="patron://invite?p=' + t + '">J’ai déjà Patron · Ouvrir</a>' : '');
    }
    return '<h1>' + esc(SAD[state] || 'La connexion n’a pas abouti.') + '</h1>' +
      (SAD[state] ? '' : '<p class="sub">Vérifiez votre connexion et réessayez.</p><button type="button" class="cta" id="again">Réessayer</button>');
  }

  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  async function sha256Hex(crypto, s) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); }
  function randomHex(crypto, n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return hex(a.buffer); }

  async function post(fetchFn, path, body, bearer) {
    var r = await fetchFn(BASE + path, {
      method: 'POST', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + (bearer || KEY) },
      body: JSON.stringify(body)
    });
    if (!r || r.status < 200 || r.status >= 300) {
      var e = new Error('http ' + (r && r.status)), b = null;
      try { b = await r.json(); } catch (x) { /* pas de corps */ }
      /* Une phrase écrite par le serveur (« Code incorrect. Réessayez. ») se montre ; rien d'autre. */
      if (path.indexOf('/functions/') === 0 && b && typeof b.error === 'string' && b.error.length < 160 && r.status < 500) e.said = b.error;
      throw e;
    }
    return r.status === 204 ? null : r.json();
  }
  /* La porte de l'application qui ouvre le compte : Apple/Google, ou le code email. */
  function providerDoor(got) {
    var body = { provider: got.provider || 'apple', idToken: got.idToken };
    if (body.provider === 'apple') body.rawNonce = got.raw;
    return { fn: 'sign-in-with-provider', body: body };
  }
  function emailDoor(email, code, verificationId) {
    return { fn: 'email-sign-in', body: { email: email, code: code, verificationId: verificationId } };
  }
  async function sendCode(fetchFn, email) {
    var r = await post(fetchFn, '/functions/v1/send-email-otp', { email: email, purpose: 'signin' });
    if (!r || typeof r.verificationId !== 'string') throw new Error('no id');
    return r.verificationId;
  }
  /* Porte → compte Patron (comme l'application) → session le temps d'un appel → connexion → session fermée. */
  async function connect(fetchFn, t, door) {
    var s = await post(fetchFn, '/functions/v1/' + door.fn, door.body);
    if (!s || typeof s.token_hash !== 'string') throw new Error('no token');
    var sess = await post(fetchFn, '/auth/v1/verify', { type: 'magiclink', token_hash: s.token_hash });
    var at = sess && sess.access_token;
    if (typeof at !== 'string') throw new Error('no session');
    try {
      var rows = await post(fetchFn, '/rest/v1/rpc/link_follow_by_token', { p_token: t, p_via: 'page' }, at);
      var row = Array.isArray(rows) ? rows[0] : rows;
      return { state: row && row.state, shop: row && row.shop_name };
    } finally {
      try { await post(fetchFn, '/auth/v1/logout?scope=local', {}, at); } catch (e) { /* la session expire seule */ }
    }
  }

  var api = { authorizeUrl: authorizeUrl, parseReturn: parseReturn, tokenFrom: tokenFrom, resultView: resultView, startView: startView, emailView: emailView, codeView: codeView, connect: connect, sendCode: sendCode, providerDoor: providerDoor, emailDoor: emailDoor, esc: esc, STORE: STORE, MAX_AGE: MAX_AGE, GOOGLE_ID: GOOGLE_ID };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  var doc = root.document, app = doc.getElementById('app'), storage = root.localStorage, crypto = root.crypto;
  var fetchFn = root.fetch.bind(root);
  function $(id) { return doc.getElementById(id); }
  function read() { try { return JSON.parse(storage.getItem(STORE) || 'null'); } catch (e) { return null; } }
  function forget() { try { storage.removeItem(STORE); } catch (e) { /* rien */ } }
  async function goProvider(p, t) {
    var raw = randomHex(crypto, 32), state = randomHex(crypto, 16);
    try { storage.setItem(STORE, JSON.stringify({ p: p, t: t, raw: raw, state: state, at: Date.now() })); } catch (e) { /* navigation privée */ }
    root.location.assign(authorizeUrl(p, state, await sha256Hex(crypto, raw)));
  }
  function finish(t, door, via) {
    app.innerHTML = busyView();
    return connect(fetchFn, t, door).then(function (r) {
      forget();
      app.innerHTML = resultView(r.state, r.shop, t, via);
    }, function (e) {
      if (via.p === 'email' && e && e.said) { showCode(t, via.email, via.vid, e.said); return; }
      app.innerHTML = resultView('failed');
      var b = $('again');
      if (b) b.addEventListener('click', function () { forget(); showStart(t); });
    });
  }
  function onSubmit(fn) { $('f').addEventListener('submit', function (ev) { ev.preventDefault(); fn($('in').value); }); }
  function showEmail(t, email, said) {
    app.innerHTML = emailView(email, said);
    $('back').addEventListener('click', function () { showStart(t); });
    onSubmit(function (v) {
      var e = String(v || '').trim().toLowerCase();
      if (!EMAIL_RE.test(e)) { showEmail(t, v, 'Vérifiez l’adresse email.'); return; }
      $('go').disabled = true; $('go').textContent = 'Envoi…';
      sendCode(fetchFn, e).then(function (vid) { showCode(t, e, vid); },
        function (x) { showEmail(t, e, (x && x.said) || 'Le code n’est pas parti. Vérifiez votre connexion et réessayez.'); });
    });
    $('in').focus();
  }
  function showCode(t, email, vid, said) {
    app.innerHTML = codeView(email, said);
    $('back').addEventListener('click', function () { showEmail(t, email); });
    onSubmit(function (v) {
      var c = String(v || '').replace(/\D/g, '');
      if (c.length !== 6) { showCode(t, email, vid, 'Le code a 6 chiffres.'); return; }
      finish(t, emailDoor(email, c, vid), { p: 'email', email: email, vid: vid });
    });
    $('in').focus();
  }
  function showStart(t) {
    if (!t) { app.innerHTML = resultView('invalid'); return; }
    app.innerHTML = startView();
    $('apple').addEventListener('click', function () { goProvider('apple', t); });
    if ($('google')) $('google').addEventListener('click', function () { goProvider('google', t); });
    $('email').addEventListener('click', function () { showEmail(t); });
  }

  var back = /^\/auth\/(apple|google)/.exec(root.location.pathname);
  if (back) {
    var saved = read(), got = parseReturn(root.location.hash, saved, Date.now(), back[1]);
    root.history.replaceState(null, '', root.location.pathname);   // leur jeton ne reste pas dans l'adresse
    if (!got || got.cancelled) {   // annulé chez Apple/Google, trop tard, ou pas cette visite : on repart du début
      forget();
      if (saved && TOKEN_RE.test(String(saved.t || ''))) showStart(saved.t); else app.innerHTML = resultView('invalid');
      return;
    }
    finish(got.t, providerDoor(got), { p: got.provider });
    return;
  }
  showStart(tokenFrom(root.location.hash));
})(typeof window !== 'undefined' ? window : globalThis);
