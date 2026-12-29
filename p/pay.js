/* Page de paiement — patron.kolilink.com/p/#t=<jeton>
 * Statique (GitHub Pages) : le navigateur demande les chiffres EN DIRECT à la fonction Supabase
 * `payment-page`. Aucune donnée privée dans ce fichier. « Payer » demande une page de paiement à Djomy
 * (fonction `payment-pay`), qui demande le numéro et le moyen (Orange Money, MTN MoMo, PayCard). Au retour
 * (?r=<tentative>#t=<jeton>), la page demande à NOTRE serveur si Djomy a confirmé — l'adresse de retour ne
 * prouve rien. Même code testé par scripts/check-payment-link.mjs. */
(function (root) {
  'use strict';
  /* VITESSE (v339) : la page demande la base directement (clé publique, le jeton reste dans le CORPS). Si cette porte
     ne répond pas (absente, refusée, panne), on reprend l'ancienne fonction : la page marche dans tous les cas. */
  var FN = 'https://jnxpujsyvbenqgjbvifh.supabase.co/rest/v1/rpc/payment_page?apikey=sb_publishable_z2cta2M53RtwpGoWUV6LMQ_LoUkSjaD';
  var FN_EDGE = 'https://jnxpujsyvbenqgjbvifh.supabase.co/functions/v1/payment-page';
  var FN_PAY = 'https://jnxpujsyvbenqgjbvifh.supabase.co/functions/v1/payment-pay';
  /* v342 : le ticket Android (une fois par visite). Même porte que payment_page : text/plain, pas de « preflight ». */
  var FN_TICKET = 'https://jnxpujsyvbenqgjbvifh.supabase.co/rest/v1/rpc/link_ticket_for_page?apikey=sb_publishable_z2cta2M53RtwpGoWUV6LMQ_LoUkSjaD';
  var TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var STORE = 'patron_pay';
  var NB = ' ';
  /* Entre groupes de trois : une espace fine insécable (U+202F), dessinée fine dans nos polices : « 1 010 160 ». */
  var GAP = '\u202f';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* Chaque monnaie s'écrit comme dans l'application (src/utils/format.ts) : ses décimales (ISO 4217), sa marque
     décimale (« 1,60 € » mais « 1.60 USD »), et rien après la marque quand c'est rond (« 50 USD », jamais « 50,00 »).
     Avant le 29 déc., la page mettait une virgule et deux décimales pour toute monnaie qui n'était pas GNF, XOF, XAF,
     JPY ou KRW : « 50,00 USD », « 15 000,00 RWF ». Le jeu de codes doit rester celui de format.ts. */
  var ZERO_DEC = ' BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF ';
  var THREE_DEC = ' BHD IQD JOD KWD LYD OMR TND ';
  var COMMA = ' EUR CDF MAD DZD TND MRU CVE AOA MZN MGA HTG STN XAF XOF BRL ARS BOB COP CRC PYG UYU VES CLP RUB UAH BYN KZT GEL AZN TRY IDR VND PLN CZK DKK NOK SEK ISK HUF RON BGN RSD HRK BAM MKD ALL MDL ';
  function has(set, cur) { return set.indexOf(' ' + String(cur || '').toUpperCase() + ' ') !== -1; }
  /* Ce qu'on écrit après un montant, comme l'app (Seb, 29 déc., pour toutes les boutiques) : « FCFA », « € », « $ »,
     sinon le code (« GNF »). Même table que currencyLabel dans src/utils/format.ts. */
  var LABEL = { XOF: 'FCFA', XAF: 'FCFA', EUR: '€', USD: '$' };
  function currencyLabel(cur) { var c = String(cur || '').toUpperCase(); return LABEL[c] || c; }
  function decimalsOf(cur) { return has(ZERO_DEC, cur) ? 0 : has(THREE_DEC, cur) ? 3 : 2; }
  /* Montants exacts, en centimes (×100) comme dans la base ; jamais négatifs. `cur` : le code de la monnaie. */
  function formatAmount(cents, cur) {
    var n = Math.max(0, Math.round(Number(cents) || 0));
    var dec = decimalsOf(cur);
    if (dec === 0) n = Math.round(n / 100) * 100; /* une monnaie sans centimes : arrondi à l'unité, comme l'app */
    var whole = Math.floor(n / 100), frac = n % 100;
    var g = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, GAP);
    if (dec === 0 || frac === 0) return g;
    return g + (has(COMMA, cur) ? ',' : '.') + String(frac).padStart(2, '0') + (dec === 3 ? '0' : '');
  }
  function money(page, cents) {
    return formatAmount(cents == null ? page.balance_cents : cents, page.currency) + ' ' + esc(currencyLabel(page.currency));
  }
  /* La boutique peut demander moins que le total (?a=40000). Entier positif, strictement sous le Reste. */
  function requestedCents(page, raw) {
    if (!/^\d{1,12}$/.test(raw || '')) return null;
    var cents = Number(raw) * (page.decimals === 0 ? 100 : 1);
    return cents > 0 && cents < page.balance_cents ? cents : null;
  }
  /* Les marques des trois opérateurs, les mêmes tracés vectoriels que l'app (MethodLogo.tsx). */
  var LOGOS = [
    ['Orange Money', '0 0 44 24', 44 / 24, '<path d="M5 19 L17 6" stroke="#1A1A1A" stroke-width="4.2" stroke-linecap="round" fill="none"/><polyline points="7,5 17.5,5 17.5,15.5" stroke="#1A1A1A" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M39 5 L27 18" stroke="#FF7900" stroke-width="4.2" stroke-linecap="round" fill="none"/><polyline points="26.5,8.5 26.5,19 37,19" stroke="#FF7900" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'],
    ['MTN MoMo', '0 0 41 24', 41 / 24, '<rect width="41" height="24" rx="4" fill="#FFCB05"/><ellipse cx="20.5" cy="12" rx="17.5" ry="9" stroke="#1A1A1A" stroke-width="1.8" fill="none"/><text x="20.5" y="15.6" font-size="9.5" font-weight="900" fill="#1A1A1A" text-anchor="middle" font-family="Arial,Helvetica,sans-serif">MTN</text>'],
    ['PayCard', '95 112 954 536', 954 / 536, '<path d="M197 590 A267 267 0 1 1 365 647 L365 545 A165 165 0 1 0 197 380 Z" fill="#1A1A1A"/><path d="M1049 295 A268 268 0 1 0 1049 465 L938 465 A166 166 0 1 1 938 295 Z" fill="#1A1A1A"/>']
  ];
  function methods() {
    return '<div class="m">' + LOGOS.map(function (l) {
      var w = Math.round(l[2] * 26);
      return '<svg role="img" aria-label="' + l[0] + '" width="' + w + '" height="26" viewBox="' + l[1] + '">' + l[3] + '</svg>';
    }).join('') + '</div>';
  }
  function inactive() {
    return '<div class="card"><h1>Lien inactif</h1><p class="sub">Ce lien n’est plus actif. Demandez un nouveau lien à la boutique.</p></div>';
  }
  function unavailable() {
    return '<div class="card"><h1>Pas de connexion</h1><p class="sub">Réessayez dans un instant.</p><a class="btn" href="">Réessayer</a></div>';
  }
  /* « il y a 3 min » — pour dire au client ce qu'il a déjà payé. */
  /* Forcé en nombre entier : jamais un texte venu du serveur inséré tel quel dans la page. */
  function agoText(min) { var m = Math.max(0, Math.floor(Number(min) || 0)); return m < 1 ? 'à l’instant' : 'il y a ' + m + ' min'; }
  /* Un second paiement du MÊME montant juste après un paiement confirmé ressemble à un doublon : on demande une fois. */
  function looksLikeRepeat(page, targetCents) {
    var r = page && page.recent_payment;
    return !!(r && Number(r.amount_cents) === Number(targetCents));
  }
  function recentLine(page) {
    var r = page.recent_payment;
    return r ? '<p class="ok2">Vous avez payé ' + money(page, r.amount_cents) + ' ' + agoText(r.minutes_ago) + ' ✓</p>' : '';
  }
  function advanceText(page, shop) {
    return 'Vous avez une avance de ' + money(page, page.advance_cents) + ' chez ' + shop + '. Elle sera déduite de votre prochain achat, ou rendue par la boutique.';
  }
  /* ── Le compte du client (refonte du 7 déc., l'aperçu choisi par Seb) : ce qu'on doit, les 3 dernières lignes,
     « Tout voir » ouvre tout l'historique par mois. Encre sur papier, une seule couleur : la marque Patron. ── */
  var STORES = {
    ios: 'https://apps.apple.com/app/patron/id6772757310',
    android: 'https://play.google.com/store/apps/details?id=com.awall.patron&referrer=utm_source%3Dlien_compte'
  };
  /* La marque Patron dessinée en ligne : aucune image à télécharger. */
  var CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var MARK = '<svg class="mk" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#5046E3"/><path d="M4.5 13.2h2.6c1.2 0 1.7.6 2.3 1.9.5 1.2 1.1 2.1 2 2.1 1 0 1.6-1 2.3-2.4l4.3-8.3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  var MONTHS_LONG = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  var RECENT = 3;
  function ymd(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; }
  /* « Aujourd'hui », « Hier », puis « 12 nov. » (l'année seulement si ce n'est pas celle d'aujourd'hui).
     `today` vient du serveur (le jour de la boutique). */
  function dayLabel(d, today) {
    var t = ymd(d), n = ymd(today);
    if (!isFinite(t)) return '';
    if (isFinite(n)) {
      var diff = Math.round((n - t) / 86400000);
      if (diff === 0) return 'Aujourd’hui';
      if (diff === 1) return 'Hier';
    }
    var x = new Date(t), y = isFinite(n) ? new Date(n).getUTCFullYear() : x.getUTCFullYear();
    return x.getUTCDate() + ' ' + MONTHS[x.getUTCMonth()] + (x.getUTCFullYear() !== y ? ' ' + x.getUTCFullYear() : '');
  }
  /* « 80 000 payés le 2 déc. » / « … payés aujourd'hui » / « … payés hier ». */
  function paidOn(d, today) {
    var l = dayLabel(d, today);
    if (l === 'Aujourd’hui') return 'aujourd’hui';
    if (l === 'Hier') return 'hier';
    return l ? 'le ' + l : '';
  }
  var KIND = { credit: 'Crédit', paid: 'Paiement', refund: 'Remboursé', returned: 'Rendu', cancelled: 'Paiement annulé' };
  function cents(v) { return Math.abs(Math.trunc(Number(v) || 0)); }
  /* Les lignes : `lines` (serveur v337 : achats ET paiements, Reste après chaque ligne, articles) sinon l'ancien
     `last_lines` (les 3 derniers achats seulement). Un genre inconnu n'est jamais montré. */
  function linesOf(page) {
    if (Array.isArray(page.lines)) {
      return page.lines.filter(function (l) { return l && KIND[l.kind]; }).map(function (l) {
        return { kind: l.kind, cents: cents(l.amount_cents), day: l.day, at: l.at || '',
          reste: l.reste_cents == null ? null : cents(l.reste_cents),
          item: l.kind === 'credit' && l.item ? String(l.item) : '',
          items: l.kind === 'credit' && Array.isArray(l.items) ? l.items.filter(function (i) { return i && i.name; }) : [] };
      });
    }
    return (page.last_lines || []).map(function (l) {
      return { kind: 'credit', cents: cents(l.amount_cents), day: l.date, at: '', reste: null, item: l.item ? String(l.item) : '', items: [] };
    });
  }
  /* Taille du montant pour qu'il tienne sur UNE ligne (jamais coupé) ; plafonnée à la largeur de l'écran. */
  function amountSize(text) { var n = String(text).length; return n <= 7 ? 64 : n <= 9 ? 56 : n <= 11 ? 46 : n <= 14 ? 38 : 30; }
  function agoLong(ms) {
    var m = Math.max(0, Math.floor((Number(ms) || 0) / 60000));
    if (m < 1) return 'à l’instant';
    if (m < 60) return 'il y a ' + m + ' min';
    var h = Math.floor(m / 60);
    if (h < 24) return 'il y a ' + h + ' h';
    return 'il y a ' + Math.floor(h / 24) + ' j';
  }
  /* Quantité : « 2 », « 0,5 » (jamais « 2.00 »). */
  function qtyText(q) {
    var n = Number(q);
    if (!isFinite(n) || n <= 0) return '';
    return String(Math.round(n * 1000) / 1000).replace('.', ',');
  }
  function title(l) { return l.kind === 'credit' ? (l.item || KIND.credit) : KIND[l.kind]; }
  /* Les corrections d'un achat (serveur v357 : `fixes`, sans nom, avec la date de chaque changement). Une ligne est
     retrouvée par son `at` (l'heure où l'achat a été noté, la même valeur des deux côtés). Une faute de frappe
     corrigée tout de suite par la boutique, avant que rien ne soit parti, n'y est pas. Seb, 26 déc. : le client voit
     tous les changements. Sans `fixes` (serveur plus ancien) : rien de plus, comme avant. */
  function fixesOf(page) {
    var out = {};
    (Array.isArray(page && page.fixes) ? page.fixes : []).forEach(function (f) {
      var t = Date.parse(f && f.at);
      if (!isFinite(t) || !Array.isArray(f.steps)) return;
      var steps = f.steps.filter(function (st) { return st && isFinite(Date.parse(st.at)) && isFinite(Number(st.from)) && isFinite(Number(st.to)); })
        .map(function (st) { return { at: st.at, from: cents(st.from), to: cents(st.to) }; });
      if (steps.length) out[t] = steps;
    });
    return out;
  }
  function fixOf(page, l) {
    if (l.kind !== 'credit' || !l.at) return null;
    var steps = fixesOf(page)[Date.parse(l.at)];
    /* Remis à son premier montant : plus rien à barrer, donc rien à montrer (comme dans l'application). */
    if (!steps || steps[0].from === l.cents) return null;
    return { first: steps[0].from, steps: steps };
  }
  /* Une ligne : ce que c'est, le jour ; à droite le montant (« − » pour un paiement), et « Reste … » dans l'historique.
     Un achat avec ses articles s'ouvre d'un toucher. */
  function row(page, l, withReste) {
    var sign = l.kind === 'paid' ? '−' + NB : '';
    var fix = fixOf(page, l);
    var changes = fix ? '<span class="fx"><i>corrigé</i>' + fix.steps.map(function (st) {
      return '<small>' + esc(dayLabel(st.at, page.today)) + ' : ' + formatAmount(st.from, page.currency) + ' → ' + formatAmount(st.to, page.currency) + '</small>';
    }).join('') + '</span>' : '';
    var body = '<span class="mid"><b>' + esc(title(l)) + '</b><small>' + esc(dayLabel(l.day, page.today)) + '</small>' + changes + '</span>' +
      '<span class="num">' + (fix ? '<s>' + formatAmount(fix.first, page.currency) + '</s>' : '') + sign + formatAmount(l.cents, page.currency) +
      (withReste && l.reste != null ? '<small>Reste ' + formatAmount(l.reste, page.currency) + '</small>' : '') + '</span>';
    if (!l.items.length) return '<div class="row">' + body + '</div>';
    var items = l.items.map(function (i) {
      var q = qtyText(i.qty);
      return '<div><span>' + (q ? q + ' × ' : '') + esc(i.name) + '</span><span>' + formatAmount(cents(i.amount_cents), page.currency) + '</span></div>';
    }).join('');
    return '<button type="button" class="row" aria-expanded="false">' + body + '</button><div class="items">' + items + '</div>';
  }
  function lastPaid(ls) { for (var i = 0; i < ls.length; i++) if (ls[i].kind === 'paid') return ls[i]; return null; }
  /* Seb, 7 déc. : quand le téléphone de la boutique n'a rien envoyé depuis 1 h ou plus, ce qu'elle a noté depuis
     peut ne pas être encore ici : on dit à quand remonte sa dernière mise à jour. `shop_seen_minutes` vient du
     serveur (v340), jamais de l'horloge du téléphone du client. */
  var SHOP_SEEN_AFTER_MIN = 60;
  function shopSeen(page, fresh) {
    var m = Number(page.shop_seen_minutes);
    if (fresh && (fresh.offline || fresh.updating)) return '';
    if (page.shop_seen_minutes == null || !isFinite(m) || m < SHOP_SEEN_AFTER_MIN) return '';
    /* Une horloge et « 2 j » sur la ligne de la boutique, plus une phrase (Seb, 13 déc.) ; le texte entier reste pour les lecteurs d'écran. */
    var full = 'Mis à jour ' + agoLong(m * 60000);
    return '<span class="seen" role="img" aria-label="' + full + '" title="' + full + '">' + CLOCK + agoLong(m * 60000).replace(/^il y a /, '') + '</span>';
  }
  /* Le haut de la page : la boutique, ce qu'on doit (ou « Tout est payé » / l'avance), et une phrase dessous. */
  function card(page, ls, fresh) {
    var lab, amt, sub = '';
    if (page.state === 'clear' && page.advance_cents > 0) {
      lab = 'Votre avance'; amt = page.advance_cents; sub = 'Elle sera déduite de votre prochain achat, ou rendue par la boutique.';
    } else if (page.state === 'clear') {
      lab = 'Tout est payé'; amt = 0; sub = 'Merci.';
    } else {
      /* Plus de « 160 000 payés le 8 déc. » : c'est la 1re ligne de « Récent », juste dessous (Seb, 13 déc. : moins de texte en haut). */
      lab = 'Vous devez'; amt = page.balance_cents;
    }
    var a = formatAmount(amt, page.currency), px = amountSize(a + ' ' + currencyLabel(page.currency));
    return '<div class="shop">' + MARK + '<span>' + esc(page.shop_name) + '</span>' + shopSeen(page, fresh) + '</div>' +
      '<p class="lbl">' + lab + '</p>' +
      '<p class="amt"><strong style="font-size:min(' + px + 'px,' + (px / 3.6).toFixed(1) + 'vw)">' + a + '</strong><span>' + esc(currencyLabel(page.currency)) + '</span></p>' +
      (sub ? '<p class="last">' + sub + '</p>' : '') +
      (fresh && fresh.offline ? '<p class="last off">Hors ligne · ' + agoLong(fresh.ago) + '</p>' : '') +
      (fresh && fresh.updating ? '<p class="last off">Mise à jour…</p>' : '');
  }
  /* L'historique : Pris / Payé / Reste (seulement s'ils tombent juste), puis chaque mois, chaque ligne avec son Reste. */
  function sheet(page, ls) {
    var owed = Math.max(0, Number(page.balance_cents) || 0) - Math.max(0, Number(page.advance_cents) || 0);
    var took = Number(page.took_cents), gave = Number(page.paid_cents);
    var reste = formatAmount(page.state === 'clear' ? 0 : page.balance_cents, page.currency);
    var sum = isFinite(took) && isFinite(gave) && page.took_cents != null && page.paid_cents != null && took - gave === owed
      ? [['Pris', formatAmount(took, page.currency)], ['Payé', formatAmount(Math.max(0, gave), page.currency)], ['Reste', reste]]
      : [['Reste', reste]];
    var html = '', cur = '', y0 = isFinite(ymd(page.today)) ? new Date(ymd(page.today)).getUTCFullYear() : null;
    ls.forEach(function (l) {
      var t = ymd(l.day), k = '';
      if (isFinite(t)) { var d = new Date(t); k = MONTHS_LONG[d.getUTCMonth()] + (y0 !== null && d.getUTCFullYear() !== y0 ? ' ' + d.getUTCFullYear() : ''); }
      if (k !== cur || !html) { html += (html ? '</div>' : '') + (k ? '<p class="month">' + k + '</p>' : '') + '<div class="list">'; cur = k; }
      html += row(page, l, true);
    });
    if (html) html += '</div>';
    if (page.older) html += '<p class="note">Pour les plus anciennes, demandez à la boutique.</p>';
    return '<div class="scrim" id="scrim"></div><section class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="shT" inert>' +
      '<div class="grip"></div><div class="sh"><b id="shT">Historique</b><button type="button" class="x" id="close">Fermer</button></div>' +
      '<div class="sum">' + sum.map(function (s) { return '<div><small>' + s[0] + '</small><span>' + s[1] + '</span></div>'; }).join('') + '</div>' +
      '<div class="scroll" id="hist">' + html + '</div></section>';
  }
  /* « Suivre dans Patron » relie le client à la boutique dans Patron (v342, boutiques où c'est activé : page.follow).
     Android : Patron installé, il s'ouvre sur /invite/?p=<jeton> et la connexion se fait ; sinon le Play Store, avec
     un ticket à usage unique que Patron lit après l'installation. iPhone : pas de ticket d'installation, donc /p/suivre (connexion Apple sur la page, puis l'App Store) ; pour qui a déjà
     l'application, la bannière d'Apple (« Ouvrir ») : un lien du même domaine n'ouvre jamais l'application depuis Safari, et
     une page ne peut pas savoir si une application est installée. */
  var PKG = 'com.awall.patron';
  function playUrl(ticket) {
    return 'https://play.google.com/store/apps/details?id=' + PKG + '&referrer=' +
      encodeURIComponent('utm_source=lien_compte' + (TOKEN_RE.test(String(ticket || '')) ? '&patron_follow=' + ticket : ''));
  }
  function openIntent(t, ticket) {
    return 'intent://patron.kolilink.com/invite/?p=' + t + '#Intent;scheme=https;package=' + PKG +
      ';S.browser_fallback_url=' + encodeURIComponent(playUrl(ticket)) + ';end';
  }
  function connects(os, page, t) { return os === 'android' && !!page && page.follow === true && TOKEN_RE.test(String(t || '')); }
  function followHref(os, page, t, ticket) {
    if (connects(os, page, t)) return openIntent(t, ticket);
    /* iPhone, boutique reliée : l'App Store ne transmet rien, le client se connecte d'abord sur /p/suivre (Apple). */
    if (os === 'ios' && !!page && page.follow === true && TOKEN_RE.test(String(t || ''))) return '/p/suivre/#t=' + t;
    return os === 'ios' ? STORES.ios : STORES.android;
  }
  /* « Vos crédits et paiements avec <boutique> » (Seb, 23 déc.). Jamais coupé au milieu : sur une ligne si ça tient, sinon
     « avec <boutique> » passe entier à la ligne ; un nom plus long que la ligne entière finit par « … » (le nom complet est
     déjà en haut de la page). */
  function fwhy(page) {
    var shop = String(page.shop_name || '').trim();
    return '<p class="fwhy"><span>Vos crédits et paiements</span>' +
      (shop ? ' <span>avec ' + esc(shop) + '</span>' : '') + '</p>';
  }
  function follow(os, page, t, ticket) {
    /* Ce que la personne y gagne, pas le nom du produit (13 déc.) : la promesse seulement là où elle est vraie (page.follow :
       chaque achat ou paiement noté lui arrive en notification) ; sinon (secours sans follow) l'ancien bouton, sans phrase. */
    var real = !!page && page.follow === true;
    return (real ? fwhy(page) : '') +
      '<a class="cta" id="follow" href="' + esc(followHref(os, page, t, ticket)) + '" rel="noopener">' + (real ? 'Me prévenir' : 'Suivre dans Patron') + '</a>';
    /* Plus de second lien « J’ai déjà Patron · Ouvrir » (Seb, 26 déc. : un seul bouton). Android : ce bouton ouvre déjà
       Patron s'il est installé, sinon le Play Store. iPhone : la bannière d'Apple en haut (p/index.html) dit « Ouvrir »
       seulement quand Patron est installé ; le bouton mène à l'inscription puis à l'App Store. */
  }
  /* Le ticket : une demande par visite, jamais bloquante ; sans réponse, le bouton garde le Play Store simple. */
  async function mintTicket(fetchFn, t) {
    if (!TOKEN_RE.test(String(t || ''))) return null;
    try {
      var r = await fetchFn(FN_TICKET, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: t });
      if (!r || r.status !== 200) return null;
      var v = await r.json();
      return TOKEN_RE.test(String(v || '')) ? v : null;
    } catch (e) { return null; }
  }
  /* En bas : la page n'est que pour ce client (Seb, 8 déc. : « Cette page est seulement pour [prénom] »). */
  function privacy(page) {
    var n = String(page.first_name || '').trim();
    return '<p class="note">Cette page est seulement pour ' + (n ? esc(n) : 'vous') + '.</p>';
  }
  /* La page du client. Pas de bouton payer (Seb, 6 déc.). o = { os: 'ios'|'android', fresh: {ago, offline, updating} }
     « Tout voir » seulement s'il y a plus d'une ligne (Seb, 7 déc.). */
  function render(page, a, o) {
    o = o || {};
    if (!page || (page.state !== 'owing' && page.state !== 'clear')) return inactive();
    var ls = linesOf(page), all = Array.isArray(page.lines) && ls.length > 1;
    var recent = ls.length ? '<h2>Récent</h2><div class="list">' + ls.slice(0, RECENT).map(function (l) { return row(page, l, false); }).join('') +
      (all ? '<button type="button" class="all" id="seeAll">Tout voir</button>' : '') + '</div>' : '';
    /* Le bouton juste sous le montant, avec ce qu'il apporte (13 déc. : en bas de l'historique, 14 ouvertures Android sur 63
       liens et 1 seule connexion ; la page répond déjà à « combien je dois », il faut dire ce que Patron ajoute). */
    return card(page, ls, o.fresh) + follow(o.os, page, o.t, o.ticket) + recent + privacy(page) + (all ? sheet(page, ls) : '');
  }
  /* ── Les états d'une tentative de paiement (migration_v276). Seul « confirmed » a bougé de l'argent. ── */
  var REASONS = {
    insufficient_funds: 'Solde insuffisant.',
    wrong_code: 'Code secret incorrect.',
    operator_down: 'L’opérateur ne répond pas pour le moment.',
    refused: 'Le paiement a été refusé.'
  };
  /* at = { state, reason, amount_cents, balance_cents, min_cents } ; o = { waitedMs, demo } */
  function renderAttempt(page, at, o) {
    o = o || {};
    var shop = esc(page.shop_name), amt = at.amount_cents != null ? money(page, at.amount_cents) : '';
    var banner = o.demo ? '<p class="demo">EXEMPLE · aucun paiement réel</p>' : '';
    var head = banner + '<h1>' + shop + '</h1>';
    var again = '<a class="btn" href="' + esc(o.again || '') + '">Réessayer</a>';
    var verify = '<a class="btn" href="">Vérifier</a>';
    var body;
    switch (at.state) {
      case 'open':
        body = '<p class="sub">Confirmez avec votre code secret sur votre téléphone.</p><p class="big">' + amt + '</p>' +
          ((o.waitedMs || 0) >= 120000 ? verify : '<p class="note">En attente de votre confirmation…</p>');
        break;
      case 'confirmed':
        /* Le reçu dit EXACTEMENT ce qui a été reçu (le montant confirmé), jamais le montant demandé. */
        var got = at.confirmed_cents != null ? money(page, at.confirmed_cents) : amt;
        var left = at.advance_cents > 0 ? advanceText({ currency: page.currency, decimals: page.decimals, advance_cents: at.advance_cents }, shop)
          : at.balance_cents > 0 ? 'Il vous reste ' + money(page, at.balance_cents) + '.'
          : 'Vous ne devez plus rien à ' + shop + '. Merci !';
        body = '<p class="ok">Paiement reçu ✓</p><p class="big">' + got + '</p><p class="sub">' + left + '</p>' +
          '<p class="note">Faites une capture d’écran pour garder ce reçu.</p>';
        break;
      case 'failed':
        body = '<p class="sub">Le paiement n’est pas passé. Votre argent n’a pas bougé.</p>' +
          (REASONS[at.reason] ? '<p class="why">' + REASONS[at.reason] + '</p>' : '') + again;
        break;
      case 'expired':
        body = '<p class="sub">Toujours en attente. Si votre compte a été débité, la boutique le verra dès la confirmation.</p>' + verify;
        break;
      case 'busy':
        body = '<p class="sub">Un paiement est déjà en cours sur ce lien.</p>' + verify;
        break;
      case 'too_low':
        body = '<p class="sub">Minimum ' + money(page, at.min_cents) + ' par paiement.</p>';
        break;
      case 'too_high':
        body = '<p class="sub">Le montant à régler a changé.</p>' + again;
        break;
      case 'rate_limited':
        body = '<p class="sub">Trop d’essais pour le moment. Réessayez dans une heure.</p>';
        break;
      case 'clear':
        body = '<p class="sub">Tout est réglé. Merci pour votre confiance.</p>';
        break;
      case 'invalid':
        body = at.reason === 'payer'
          ? '<p class="sub">Ce numéro n’est pas valide. Entrez un numéro mobile guinéen Orange Money ou MTN MoMo (9 chiffres, il commence par 6).</p>' + again
          : '<p class="sub">Ce montant ne peut pas être payé en ligne.</p>' + again;
        break;
      default:
        return inactive();
    }
    return '<div class="card">' + head + body + '</div>';
  }
  /* ?demo=open|confirmed|failed|expired|busy|too_low — des écrans d'exemple, marqués comme tels, jamais de vraies données. */
  var DEMO_PAGE = { shop_name: 'Boutique Exemple', first_name: 'Client', currency: 'GNF', decimals: 0 };
  function demo(name, reason) {
    var states = ['open', 'confirmed', 'failed', 'expired', 'busy', 'too_low'];
    var banner = '<p class="demo">EXEMPLE · aucun paiement réel</p>';
    if (name === 'twice') {   /* il vient de payer 40 000 ; la page l'accueille avec « Vous avez payé… » */
      return banner + render({ state: 'owing', shop_name: 'Boutique Exemple', first_name: 'Client', currency: 'GNF', decimals: 0, balance_cents: 4500000,
        recent_payment: { amount_cents: 4000000, minutes_ago: 3 }, last_lines: [] }, '40000');
    }
    if (name === 'advance') {
      return banner + render({ state: 'clear', shop_name: 'Boutique Exemple', first_name: 'Client', currency: 'GNF', decimals: 0, balance_cents: 0, advance_cents: 3000000,
        recent_payment: { amount_cents: 8500000, minutes_ago: 1 }, last_lines: [] });
    }
    if (name === 'over') {
      return renderAttempt(DEMO_PAGE, { state: 'confirmed', amount_cents: 8500000, confirmed_cents: 8500000, balance_cents: 0, advance_cents: 3000000 }, { demo: true });
    }
    if (name === 'short') {
      return renderAttempt(DEMO_PAGE, { state: 'confirmed', amount_cents: 8500000, confirmed_cents: 8400000, balance_cents: 100000, advance_cents: 0 }, { demo: true });
    }
    if (states.indexOf(name) < 0) return null;
    return renderAttempt(DEMO_PAGE, { state: name, reason: reason || 'insufficient_funds', amount_cents: 4000000, balance_cents: 4500000, min_cents: 100000 },
      { demo: true, waitedMs: 0 });
  }
  /* SÉCURITÉ (couche 8) : le jeton vit APRÈS « # » dans l'adresse (#t=…). Un navigateur n'envoie jamais cette partie à
     un serveur : ni GitHub Pages, ni Supabase, ni un proxy, ni un en-tête Referer ne la voient. Les anciens liens ?t=…
     marchent encore. Dans les deux cas, le jeton part dans le CORPS d'une requête POST, jamais dans une adresse. */
  function tokenFrom(search, hash) {
    var h = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    var q = new URLSearchParams(search || '');
    return h.get('t') || q.get('t') || '';
  }
  /* Une seule façon d'appeler nos fonctions : POST, text/plain (requête « simple » : pas d'aller-retour CORS de plus en 2G). */
  function post(fetchFn, url, body) {
    return fetchFn(url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: body, referrerPolicy: 'no-referrer', cache: 'no-store' });
  }
  function answered(r) { return !!r && (r.status === 200 || r.status === 429); }
  function request(fetchFn, t) {
    var edge = function () { return post(fetchFn, FN_EDGE, t); };
    return post(fetchFn, FN, t).then(function (r) { return answered(r) ? r : edge(); }, edge);
  }
  function startBody(t, cents, payer) { return JSON.stringify({ op: 'start', t: t, amount_cents: cents, payer: payer || '' }); }
  /* Numéro mobile guinéen : 9 chiffres commençant par 6 (avec ou sans +224). Djomy refuse un paiement sans le numéro du payeur. */
  function cleanPayer(raw) {
    var d = String(raw || '').replace(/\D/g, '');
    if (d.indexOf('00224') === 0) d = d.slice(5); else if (d.indexOf('224') === 0 && d.length === 12) d = d.slice(3);
    return /^6\d{8}$/.test(d) ? d : '';
  }
  function checkBody(t, a) { return JSON.stringify({ op: 'check', t: t, a: a }); }
  function attemptFrom(search) { var r = new URLSearchParams(search || '').get('r') || ''; return UUID_RE.test(r) ? r : ''; }
  /* Si Djomy nous renvoie sans la partie « # », le jeton gardé sur CE téléphone au moment de « Payer ». */
  function remembered(storage, r) {
    try { var s = JSON.parse((storage && storage.getItem(STORE)) || 'null'); return s && s.r === r && TOKEN_RE.test(s.t) ? s.t : ''; } catch (e) { return ''; }
  }
  function homeHref(t) { return '/p/#t=' + t; }
  async function readJson(res) {
    if (!res || res.status === 429 || res.status >= 500) return null;
    try { return await res.json(); } catch (e) { return null; }
  }
  var FINAL = { confirmed: 1, failed: 1, inactive: 1 };
  /* Retour de Djomy : on demande à NOTRE serveur où en est la tentative. Un réseau qui hoquette = on attend encore. */
  async function checkOnce(fetchFn, page, t, r, waitedMs) {
    var at = null;
    try { at = await readJson(await post(fetchFn, FN_PAY, checkBody(t, r))); } catch (e) { at = null; }
    if (!at) return { html: renderAttempt(page, { state: 'open' }, { waitedMs: waitedMs, again: homeHref(t) }), done: false };
    return { html: renderAttempt(page, at, { waitedMs: waitedMs, again: homeHref(t) }), done: !!FINAL[at.state] };
  }
  /* « Payer » : la page de Djomy (adresse https), ou l'état à afficher. */
  async function startPay(fetchFn, page, t, cents, payer) {
    var res = null;
    try { res = await readJson(await post(fetchFn, FN_PAY, startBody(t, cents, payer))); } catch (e) { res = null; }
    if (!res) return { html: unavailable() };
    if (res.state === 'redirect' && /^https:\/\/[^/]*djomy\.africa\//.test(String(res.url)) && UUID_RE.test(String(res.attempt_id))) {
      return { go: res.url, r: res.attempt_id };
    }
    return { html: renderAttempt(page, res, { again: homeHref(t) }) };
  }
  var last = null;
  /* Rafraîchir sans rien casser : jamais pendant un paiement (bloc ouvert ou numéro tapé) ; sinon la carte se remet
     à jour, les nouvelles lignes portent « Nouveau ». Retourne le HTML à mettre, ou null (rien à changer). */
  async function refreshOnce(fetchFn, storage, env, busy) {
    if (!last || !last.t || last.r) return null;
    env = env || {};
    var now = env.now || Date.now(), page = null;
    try { var res = await request(fetchFn, last.t); if (res && res.status !== 429 && res.status < 500) page = await res.json(); } catch (e) { page = null; }
    if (!page || (page.state !== 'owing' && page.state !== 'clear')) {
      if (page && page.state === 'inactive') { last = null; return inactive(); }
      last.offline = true;
      return busy ? null : render(last.page, env.a, { os: env.os, t: last.t, ticket: env.ticket, fresh: { offline: true, ago: now - last.okAt } });
    }
    var before = last.page, changed = JSON.stringify(before) !== JSON.stringify(page), was = last.offline;
    last.page = page; last.okAt = now; last.offline = false;
    writeCache(storage, last.t, page, now);
    if (busy || (!changed && !was)) return null;
    return render(page, env.a, { os: env.os, t: last.t, ticket: env.ticket, fresh: { offline: false }, newAfter: changed ? newestAt(before) : '' });
  }
  /* search = location.search, hash = location.hash. Retourne le HTML à afficher ; ne lance jamais d'exception. */
  /* Le dernier compte vu sur CE téléphone (un seul) : montré hors ligne, et sert à marquer « Nouveau ». */
  var CACHE = 'patron_acct';
  function newestAt(page) { return linesOf(page || {}).reduce(function (m, l) { return l.at > m ? l.at : m; }, ''); }
  function readCache(storage, t) {
    try { var c = JSON.parse((storage && storage.getItem(CACHE)) || 'null'); return c && c.t === t && c.page && Number(c.at) > 0 ? c : null; } catch (e) { return null; }
  }
  function writeCache(storage, t, page, now) {
    try { if (storage) storage.setItem(CACHE, JSON.stringify({ t: t, page: page, at: now })); } catch (e) { /* navigation privée : tant pis */ }
  }
  function osOf(ua) { return /iPhone|iPad|iPod/i.test(String(ua || '')) ? 'ios' : 'android'; }
  /* VITESSE : si CE téléphone a déjà vu CE compte, on le montre tout de suite, marqué « Mise à jour… », pendant que
     la demande part ; la réponse le remplace. Jamais au retour d'un paiement (?r=) ni pour une démo. */
  function cachedFirst(search, hash, storage, env) {
    env = env || {};
    var q = new URLSearchParams(search || '');
    if (q.get('demo') || attemptFrom(search)) return null;
    var t = tokenFrom(search, hash);
    if (!TOKEN_RE.test(t)) return null;
    var c = readCache(storage, t);
    return c ? render(c.page, q.get('a'), { os: env.os, t: t, fresh: { updating: true } }) : null;
  }
  /* env = { os, now } (tests) */
  async function loadAndRender(fetchFn, search, hash, storage, env) {
    env = env || {};
    var now = env.now || Date.now();
    var q = new URLSearchParams(search || '');
    var d = q.get('demo') ? demo(q.get('demo'), q.get('reason')) : null;
    if (d) return d;
    var t = tokenFrom(search, hash);
    var r = attemptFrom(search);
    if (!TOKEN_RE.test(t) && r) t = remembered(storage, r);
    if (!TOKEN_RE.test(t)) return inactive();                 // un jeton mal formé ne part jamais au serveur
    var res;
    try {
      // la demande a déjà été lancée par index.html (même jeton) : on la reprend au lieu d'en refaire une
      var early = root.__pay && root.__pay.t === t ? root.__pay.p : null;
      res = early ? await early : null;
      if (!res) res = await request(fetchFn, t);   // pas de demande anticipée, ou elle a échoué : une seule reprise
    } catch (e) { res = null; }
    var page = null;
    if (res && res.status !== 429 && res.status < 500) { try { page = await res.json(); } catch (e) { page = null; } }
    if (!page) {
      /* Pas de réponse : le dernier compte vu ici, marqué « Hors ligne · il y a … », sans paiement. */
      var c0 = r ? null : readCache(storage, t);
      if (!c0) return unavailable();
      last = { page: c0.page, t: t, r: '', done: true, okAt: c0.at, offline: true };
      return render(c0.page, q.get('a'), { os: env.os, t: t, fresh: { offline: true, ago: now - c0.at } });
    }
    var prev = readCache(storage, t);
    last = { page: page, t: t, r: '', done: true, okAt: now, offline: false };
    if (page.state === 'owing' || page.state === 'clear') writeCache(storage, t, page, now);
    if (r && page && (page.state === 'owing' || page.state === 'clear')) {
      var c = await checkOnce(fetchFn, page, t, r, 0);
      last.r = r; last.done = c.done;
      return c.html;
    }
    return render(page, q.get('a'), { os: env.os, t: t, fresh: { offline: false }, newAfter: prev ? newestAt(prev.page) : '' });
  }

  var api = { fixOf: fixOf, dayLabel: dayLabel, paidOn: paidOn, qtyText: qtyText, linesOf: linesOf, amountSize: amountSize, agoLong: agoLong, osOf: osOf, readCache: readCache, CACHE: CACHE, cachedFirst: cachedFirst, refreshOnce: refreshOnce, cleanPayer: cleanPayer, FN_PAY: FN_PAY, startBody: startBody, checkBody: checkBody, attemptFrom: attemptFrom, remembered: remembered, checkOnce: checkOnce, startPay: startPay, STORE: STORE,
    lastState: function () { return last; }, tokenFrom: tokenFrom, request: request, looksLikeRepeat: looksLikeRepeat, agoText: agoText, renderAttempt: renderAttempt, demo: demo, REASONS: REASONS, formatAmount: formatAmount, currencyLabel: currencyLabel, requestedCents: requestedCents, render: render, followHref: followHref, mintTicket: mintTicket, playUrl: playUrl, FN_TICKET: FN_TICKET, inactive: inactive, unavailable: unavailable, loadAndRender: loadAndRender, esc: esc, FN: FN, FN_EDGE: FN_EDGE };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.PatronPay = api;
  var app = root.document && root.document.getElementById('app');
  if (!app) return;
  var fetchFn = function (u, init) { return root.fetch(u, init); };
  var storage = null;
  try { storage = root.localStorage; } catch (e) { storage = null; }
  var t0 = Date.now();
  /* Au retour de Djomy : on redemande toutes les 3 s pendant 2 min, puis « Vérifier » (qui recharge et reprend). */
  function poll() {
    setTimeout(function () {
      var w = Date.now() - t0;
      checkOnce(fetchFn, last.page, last.t, last.r, w).then(function (c) {
        app.innerHTML = c.html;
        if (!c.done && w < 120000) poll();
      });
    }, 3000);
  }
  var env = { os: osOf(root.navigator && root.navigator.userAgent), a: new URLSearchParams(root.location.search).get('a') };
  var doc = root.document, body = doc.body;
  /* Pas de rafraîchissement pendant que la personne lit : historique ouvert ou un achat déplié. */
  function busy() {
    var d = doc.getElementById('payd'), pn = doc.getElementById('pn');
    return !!((d && d.open) || (pn && pn.value) || body.classList.contains('sheetOn') || app.querySelector('.row.open'));
  }
  /* L'historique glisse du bas. Le bouton Retour du téléphone le ferme (une entrée d'historique, jamais le « # » :
     le jeton y vit). */
  function openSheet() {
    var sh = doc.getElementById('sheet');
    if (!sh || body.classList.contains('sheetOn')) return;
    sh.removeAttribute('inert');
    body.classList.add('sheetOn');
    try { root.history.pushState({ patronSheet: 1 }, ''); } catch (e) { /* tant pis : « Fermer » suffit */ }
    var x = doc.getElementById('close'); if (x) x.focus();
  }
  function closeSheet(fromBack) {
    var sh = doc.getElementById('sheet');
    if (!body.classList.contains('sheetOn')) return;
    body.classList.remove('sheetOn');
    if (sh) { sh.setAttribute('inert', ''); sh.style.transform = ''; }
    if (!fromBack && root.history.state && root.history.state.patronSheet) root.history.back();
    var b = doc.getElementById('seeAll'); if (b) b.focus();
  }
  root.addEventListener('popstate', function () { closeSheet(true); });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(false); });
  app.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    if (t.closest('#seeAll')) { openSheet(); return; }
    if (t.closest('#close') || t.closest('#scrim')) { closeSheet(false); return; }
    var r = t.closest('button.row');
    if (r) { var on = !r.classList.contains('open'); r.classList.toggle('open', on); r.setAttribute('aria-expanded', on ? 'true' : 'false'); }
  });
  /* Glisser vers le bas ferme l'historique (seulement quand la liste est déjà en haut). */
  var y0 = null;
  app.addEventListener('touchstart', function (e) {
    var sh = e.target && e.target.closest && e.target.closest('#sheet'), h = doc.getElementById('hist');
    y0 = sh && body.classList.contains('sheetOn') && (!h || h.scrollTop <= 0) ? e.touches[0].clientY : null;
  }, { passive: true });
  app.addEventListener('touchmove', function (e) {
    if (y0 === null) return;
    var dy = e.touches[0].clientY - y0, sh = doc.getElementById('sheet');
    if (sh) sh.style.transform = dy > 0 ? 'translateY(' + dy + 'px)' : '';
  }, { passive: true });
  app.addEventListener('touchend', function (e) {
    if (y0 === null) return;
    var dy = e.changedTouches[0].clientY - y0, sh = doc.getElementById('sheet');
    y0 = null;
    if (sh) sh.style.transform = '';
    if (dy > 110) closeSheet(false);
  });
  var timer = null;
  function tick() {
    if (root.document.visibilityState === 'hidden' || !last || last.r) return;
    refreshOnce(fetchFn, storage, env, busy()).then(function (h) { if (h) app.innerHTML = h; });
  }
  var first = cachedFirst(root.location.search, root.location.hash, storage, env);
  if (first) app.innerHTML = first;
  loadAndRender(fetchFn, root.location.search, root.location.hash, storage, env).then(function (h) {
    app.innerHTML = h;
    if (last && last.r && !last.done) { poll(); return; }
    /* Le compte reste vrai tant que la page est ouverte : toutes les 60 s, et dès qu'on revient sur la page. */
    if (last && !last.r) {
      /* Android, boutique reliée : le ticket arrive en fond et se glisse dans le bouton déjà affiché. */
      if (connects(env.os, last.page, last.t)) {
        var t1 = last.t;
        mintTicket(fetchFn, t1).then(function (k) {
          if (!k || !last || last.t !== t1) return;
          env.ticket = k;
          var f = doc.getElementById('follow');
          if (f) f.setAttribute('href', followHref(env.os, last.page, t1, k));
        });
      }
      timer = setInterval(tick, 60000);
      root.document.addEventListener('visibilitychange', function () { if (root.document.visibilityState === 'visible') tick(); });
    }
  });
  app.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('#pay') : null;
    if (!b || b.disabled || !last) return;
    if (b.getAttribute('data-repeat') === '1') { b.removeAttribute('data-repeat'); b.textContent = 'Touchez encore pour confirmer'; return; }
    var box = root.document.getElementById('pn'), payer = cleanPayer(box && box.value);
    if (!payer) { var er = root.document.getElementById('pnerr'); if (er) er.textContent = 'Entrez votre numéro mobile (9 chiffres, il commence par 6).'; if (box) box.focus(); return; }
    b.disabled = true;
    b.textContent = 'Ouverture…';
    startPay(fetchFn, last.page, last.t, Number(b.getAttribute('data-cents')), payer).then(function (s) {
      if (s.go) {
        try { if (storage) storage.setItem(STORE, JSON.stringify({ t: last.t, r: s.r })); } catch (er) { /* navigation privée : le # suffit */ }
        root.location.assign(s.go);
        return;
      }
      app.innerHTML = s.html;
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);

