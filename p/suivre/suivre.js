/* Suivre sur iPhone — patron.kolilink.com/p/suivre/#t=<jeton> (puis le retour d'Apple sur /auth/apple/).
 * Sur iPhone, l'App Store ne transmet rien à l'application installée : le client se connecte donc ICI, avec Apple,
 * et la connexion à la boutique est faite tout de suite par la base (link_follow_by_token, via « page », v341).
 * Dans Patron, il choisit ensuite « Continuer avec Apple » : c'est le même compte, et « Connecté à … » l'attend.
 * Sécurité : le jeton du lien reste dans le stockage de CE site le temps de l'aller-retour chez Apple (15 min au plus),
 * jamais dans une adresse envoyée à Apple. Le jeton d'Apple est vérifié par le serveur (sign-in-with-provider, avec
 * le nonce de cette visite). La session ouverte pour faire la connexion est fermée aussitôt : la page ne garde rien.
 * Même code testé par scripts/check-suivre.mjs. */
(function (root) {
  'use strict';
  var BASE = 'https://jnxpujsyvbenqgjbvifh.supabase.co';
  var KEY = 'sb_publishable_z2cta2M53RtwpGoWUV6LMQ_LoUkSjaD';
  var APPLE_ID = 'com.awall.patron.web';
  var RETURN = 'https://patron.kolilink.com/auth/apple';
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

  /* L'adresse d'Apple : sans « scope », Apple accepte le retour dans le # (la page est statique, elle ne reçoit pas de POST). */
  function authorizeUrl(state, nonceHash) {
    return 'https://appleid.apple.com/auth/authorize?' + new URLSearchParams({
      client_id: APPLE_ID, redirect_uri: RETURN, response_type: 'code id_token', response_mode: 'fragment',
      state: state, nonce: nonceHash
    }).toString();
  }
  /* Le retour d'Apple : un id_token et le state de CETTE visite, sinon rien. */
  function parseReturn(hash, saved, now) {
    var h = hashParams(hash), err = h.get('error');
    if (err) return { cancelled: true };
    var idToken = h.get('id_token') || '', state = h.get('state') || '';
    if (!saved || !TOKEN_RE.test(String(saved.t || '')) || !HEX_RE.test(String(saved.raw || '')) || !saved.state) return null;
    if (!(now - Number(saved.at) >= 0 && now - Number(saved.at) < MAX_AGE)) return null;
    if (!idToken || idToken.length < 20 || idToken.length > 8192 || state !== saved.state) return null;
    return { idToken: idToken, raw: saved.raw, t: saved.t };
  }

  var MARK = '<svg class="mk" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#5046E3"/><path d="M4.5 13.2h2.6c1.2 0 1.7.6 2.3 1.9.5 1.2 1.1 2.1 2 2.1 1 0 1.6-1 2.3-2.4l4.3-8.3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var APPLE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9s-1.9-.9-3.2-.8C6.5 7.1 5 8.1 4.1 9.6c-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.3.8c1.4 0 2.2-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.7-1-2.7-4.1zM14 5.4c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z"/></svg>';

  function startView() {
    return '<div class="shop">' + MARK + '<span>Patron</span></div>' +
      '<h1>Suivez votre compte dans Patron</h1>' +
      '<p class="sub">Connectez-vous une fois ici. Dans Patron, votre compte vous attendra.</p>' +
      '<button type="button" class="cta" id="apple">' + APPLE + 'Continuer avec Apple</button>' +
      '<p class="note">Patron ne voit pas votre mot de passe Apple.</p>';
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
  function resultView(state, shop, t) {
    if (state === 'connected' || state === 'held') {
      var s = String(shop || '').trim();
      return '<div class="shop">' + MARK + '<span>Patron</span></div>' +
        '<h1>C’est fait ✓</h1>' +
        '<p class="sub">' + (s ? 'Votre compte chez ' + esc(s) + ' vous attend dans Patron.' : 'Votre compte vous attend dans Patron.') + '</p>' +
        '<ol class="steps"><li>Installez Patron.</li><li>Choisissez <b>Continuer avec Apple</b>.</li></ol>' +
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
    if (!r || r.status < 200 || r.status >= 300) throw new Error('http ' + (r && r.status));
    return r.status === 204 ? null : r.json();
  }
  /* Apple → compte Patron (même porte que l'application) → session le temps d'un appel → connexion → session fermée. */
  async function connect(fetchFn, got) {
    var s = await post(fetchFn, '/functions/v1/sign-in-with-provider', { provider: 'apple', idToken: got.idToken, rawNonce: got.raw });
    if (!s || typeof s.token_hash !== 'string') throw new Error('no token');
    var sess = await post(fetchFn, '/auth/v1/verify', { type: 'magiclink', token_hash: s.token_hash });
    var at = sess && sess.access_token;
    if (typeof at !== 'string') throw new Error('no session');
    try {
      var rows = await post(fetchFn, '/rest/v1/rpc/link_follow_by_token', { p_token: got.t, p_via: 'page' }, at);
      var row = Array.isArray(rows) ? rows[0] : rows;
      return { state: row && row.state, shop: row && row.shop_name };
    } finally {
      try { await post(fetchFn, '/auth/v1/logout?scope=local', {}, at); } catch (e) { /* la session expire seule */ }
    }
  }

  var api = { authorizeUrl: authorizeUrl, parseReturn: parseReturn, tokenFrom: tokenFrom, resultView: resultView, startView: startView, connect: connect, esc: esc, STORE: STORE, MAX_AGE: MAX_AGE };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  var doc = root.document, app = doc.getElementById('app'), storage = root.localStorage, crypto = root.crypto;
  function read() { try { return JSON.parse(storage.getItem(STORE) || 'null'); } catch (e) { return null; } }
  function forget() { try { storage.removeItem(STORE); } catch (e) { /* rien */ } }
  async function goApple(t) {
    var raw = randomHex(crypto, 32), state = randomHex(crypto, 16);
    try { storage.setItem(STORE, JSON.stringify({ t: t, raw: raw, state: state, at: Date.now() })); } catch (e) { /* navigation privée */ }
    root.location.assign(authorizeUrl(state, await sha256Hex(crypto, raw)));
  }
  function showStart(t) {
    if (!t) { app.innerHTML = resultView('invalid'); return; }
    app.innerHTML = startView();
    doc.getElementById('apple').addEventListener('click', function () { goApple(t); });
  }

  if (/^\/auth\/apple/.test(root.location.pathname)) {
    var saved = read(), got = parseReturn(root.location.hash, saved, Date.now());
    root.history.replaceState(null, '', root.location.pathname);   // le jeton d'Apple ne reste pas dans l'adresse
    if (!got || got.cancelled) {   // annulé chez Apple, trop tard, ou pas cette visite : on repart du début
      forget();
      if (saved && TOKEN_RE.test(String(saved.t || ''))) showStart(saved.t); else app.innerHTML = resultView('invalid');
      return;
    }
    app.innerHTML = busyView();
    connect(root.fetch.bind(root), got).then(function (r) {
      forget();
      app.innerHTML = resultView(r.state, r.shop, got.t);
    }, function () {
      app.innerHTML = resultView('failed');
      var b = doc.getElementById('again');
      if (b) b.addEventListener('click', function () { forget(); showStart(got.t); });
    });
    return;
  }
  showStart(tokenFrom(root.location.hash));
})(typeof window !== 'undefined' ? window : globalThis);
