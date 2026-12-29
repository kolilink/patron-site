/* Vitrine Patron — page statique ; les données viennent de la fonction vitrine-page (migrations v292, v293).
   SÉCURITÉ : le jeton est lu après « # » (jamais envoyé au serveur de ce site) et part dans le CORPS d'un POST.
   Aucun texte reçu n'est inséré comme HTML : tout passe par textContent / attributs.
   Ce que veut l'acheteur : voir vite, choisir sans réfléchir, envoyer un message qu'il aurait écrit lui-même. */
(function () {
  var API = 'https://jnxpujsyvbenqgjbvifh.supabase.co/functions/v1/vitrine-page';
  var JOIN = 'https://patron.kolilink.com/';
  var app = document.getElementById('app');
  var foot = document.getElementById('foot');
  var t = new URLSearchParams(location.hash.replace(/^#/, '')).get('t') || '';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function buzz() { try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { /* not every phone */ } }

  // The one promotion on the page: credited to the shop that sent the visitor (its owner's invite slug, v251/v293).
  function joinLink(slug) {
    foot.textContent = '';
    // Small, bottom right, one phrase: what SHE gains, not our name (founder ruling 2026-11-16).
    var a = el('a', 'join');
    a.href = slug && /^[A-HJKMNP-Z2-9]{8}$/.test(slug) ? 'https://patron.kolilink.com/invite/?s=' + slug : JOIN;
    a.rel = 'noopener';
    a.appendChild(el('b', '', 'Crée ta boutique gratuite ›'));
    foot.appendChild(a);
  }

  function closed(title, text) {
    app.textContent = '';
    var c = el('div', 'card'); c.appendChild(el('h2', '', title)); c.appendChild(el('p', '', text)); app.appendChild(c);
    joinLink(null);
  }

  // Instant: the shape of the shop is on screen before the first byte arrives.
  (function skeleton() {
    var hd = el('div', 'hd'); hd.appendChild(el('h1', '', ' '));
    var g = el('div', 'grid');
    for (var i = 0; i < 6; i++) { var s = el('div', 'sk'); s.appendChild(el('div', 'ph')); s.appendChild(el('div', 'l')); g.appendChild(s); }
    app.appendChild(hd); app.appendChild(g);
  })();

  if (!/^[A-Za-z0-9_-]{22}$/.test(t)) { closed('Boutique introuvable', 'Ce lien ne mène à aucune boutique. Demandez le bon lien au commerçant.'); return; }

  // Search appears only where scrolling stops being faster (founder ruling 2026-11-29: from 12 products).
  var SEARCH_FROM = 12;
  // « Pagné », « PAGNE » and « pagne » are the same word to a customer typing fast on a small keyboard.
  function fold(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }

  // One field, filtering as she types: no button, no filters, no results page. It rides under the shop's name, then
  // sticks to the top as a slim bar (name left, 🔍 right) once the name scrolls away. The basket survives every search.
  // A search that finds nothing is never a dead end: one tap asks the shop for it on WhatsApp, and everything else shows.
  function searchBar(d, count, phone) {
    var bar = el('div', 'sb');
    var mini = el('span', 'sbn', d.name); mini.setAttribute('aria-hidden', 'true');
    var box = el('label', 'sbx');
    var icon = el('span', 'sbi', ''); icon.setAttribute('aria-hidden', 'true');
    var input = el('input'); input.type = 'search'; input.enterKeyHint = 'search'; input.autocomplete = 'off';
    input.setAttribute('autocorrect', 'off'); input.spellcheck = false;
    input.placeholder = 'Chercher parmi ' + count + ' produits';
    input.setAttribute('aria-label', 'Chercher un produit');
    var clear = el('button', 'sbc', '×'); clear.type = 'button'; clear.setAttribute('aria-label', 'Effacer'); clear.hidden = true;
    box.appendChild(icon); box.appendChild(input); box.appendChild(clear);
    bar.appendChild(mini); bar.appendChild(box);
    app.appendChild(bar);

    // The slim state: only once the big name has scrolled away, and never while she is typing or has a search on.
    var hd = app.querySelector('.hd');
    var away = false;
    function slim() { bar.classList.toggle('mini', away && !input.value && document.activeElement !== input); }
    if (hd && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { away = !es[0].isIntersecting; bar.classList.toggle('stuck', away); slim(); }).observe(hd);
    }
    icon.addEventListener('click', function () { if (bar.classList.contains('mini')) { bar.classList.remove('mini'); input.focus(); } });
    input.addEventListener('focus', slim);
    input.addEventListener('blur', slim);

    var grid, cards, none;
    function run() {
      var q = fold(input.value), words = q ? q.split(' ') : [], hits = 0;
      clear.hidden = !input.value;
      cards.forEach(function (c) {
        var ok = words.every(function (w) { return c.key.indexOf(w) !== -1; });
        c.card.hidden = !ok; if (ok) hits++;
      });
      none.textContent = '';
      if (words.length && !hits) {
        // Nothing matches: say so plainly, turn it into a question to the shop, then show the whole shop again.
        none.appendChild(el('p', 'nt', 'Pas de « ' + input.value.trim() + ' » ici pour le moment.'));
        if (phone) {
          var ask = el('a', 'ask', 'Demander « ' + input.value.trim() + ' » à ' + d.name);
          ask.href = 'https://wa.me/' + phone + '?text=' + encodeURIComponent('Bonjour ' + d.name + ' 👋\nJ’ai vu votre boutique en ligne. Avez-vous « ' + input.value.trim() + ' » ? Merci !');
          ask.target = '_blank'; ask.rel = 'noopener noreferrer';
          none.appendChild(ask);
        }
        none.appendChild(el('p', 'all', 'Voici tout ce que nous avons'));
        cards.forEach(function (c) { c.card.hidden = false; });
      }
      none.hidden = !none.firstChild;
      // A shorter list must not leave her staring at empty space below where it used to end.
      var top = bar.getBoundingClientRect().top + window.scrollY;
      if (window.scrollY > top) window.scrollTo(0, top);
      slim();
    }
    input.addEventListener('input', run);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
      if (e.key === 'Escape') { input.value = ''; run(); }
    });
    clear.addEventListener('click', function () { input.value = ''; run(); input.focus(); });

    return {
      attach: function (g, cs) {
        grid = g; cards = cs;
        none = el('div', 'none'); none.hidden = true; none.setAttribute('aria-live', 'polite');
        grid.parentNode.insertBefore(none, grid);
      },
    };
  }

  /* Chaque monnaie s'écrit comme dans l'application (src/utils/format.ts, même jeu de codes que p/pay.js) : ses
     décimales, sa marque décimale (« 1,60 EUR », « 1.60 USD »), rien après la marque quand c'est rond. */
  var ZERO_DEC = ' BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF ';
  var THREE_DEC = ' BHD IQD JOD KWD LYD OMR TND ';
  var COMMA = ' EUR CDF MAD DZD TND MRU CVE AOA MZN MGA HTG STN XAF XOF BRL ARS BOB COP CRC PYG UYU VES CLP RUB UAH BYN KZT GEL AZN TRY IDR VND PLN CZK DKK NOK SEK ISK HUF RON BGN RSD HRK BAM MKD ALL MDL ';
  function has(set, cur) { return set.indexOf(' ' + String(cur || '').toUpperCase() + ' ') !== -1; }
  function money(cents, cur) {
    var n = Math.max(0, Math.round(Number(cents) || 0));
    var dec = has(ZERO_DEC, cur) ? 0 : has(THREE_DEC, cur) ? 3 : 2;
    if (dec === 0) n = Math.round(n / 100) * 100;
    var whole = Math.floor(n / 100), frac = n % 100;
    var s = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    if (dec > 0 && frac !== 0) s += (has(COMMA, cur) ? ',' : '.') + String(frac).padStart(2, '0') + (dec === 3 ? '0' : '');
    var label = { XOF: 'FCFA', XAF: 'FCFA', EUR: '€', USD: '$' }[String(cur || '').toUpperCase()] || cur; /* comme l'app */
    return s + ' ' + label;
  }

  fetch(API, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: t, referrerPolicy: 'no-referrer', cache: 'no-store' })
    .then(function (r) { return r.status === 429 ? { state: 'busy' } : r.json(); })
    .then(render)
    .catch(function () { closed('Connexion lente', 'La boutique n’a pas pu s’ouvrir. Réessayez dans un instant.'); });

  function render(d) {
    if (!d || d.state === 'busy') { closed('Beaucoup de visites', 'Réessayez dans un instant.'); return; }
    if (d.state !== 'open') { closed('Fermé pour le moment', 'Cette boutique n’est pas ouverte en ligne en ce moment. Revenez bientôt.'); return; }
    document.title = d.name + ' · Boutique';
    app.textContent = '';
    // Only what can be bought (the server already filters; an older answer is filtered here too).
    var products = (d.products || []).filter(function (p) { return p && p.available !== false && p.price_cents > 0; });
    var phone = String(d.phone || '').replace(/\D/g, '');

    var hd = el('div', 'hd');
    hd.appendChild(el('h1', '', d.name));
    var tag = el('span', 'tag');
    if (phone) { tag.appendChild(el('span', 'dot')); tag.appendChild(document.createTextNode('Ouvert · Commandez sur WhatsApp')); }
    else tag.textContent = 'Nos produits et nos prix';
    hd.appendChild(tag);
    app.appendChild(hd);

    if (!products.length) {
      var c = el('div', 'card'); c.appendChild(el('h2', '', 'Nouveautés en route')); c.appendChild(el('p', '', 'La boutique prépare ses produits. Revenez bientôt.')); app.appendChild(c);
      joinLink(d.invite); return;
    }

    var search = products.length >= SEARCH_FROM ? searchBar(d, products.length, phone) : null;
    var grid = el('div', 'grid'); app.appendChild(grid);
    var cards = [];
    var order = {};
    var bar = el('div', 'bar'); var btn = el('a', 'btn dis', 'Choisissez vos produits'); bar.appendChild(btn);
    btn.target = '_blank'; btn.rel = 'noopener noreferrer';
    if (phone) document.body.appendChild(bar);

    // The message a customer would have written: a greeting, the lines with their prices, the total, and a question
    // that invites the shop to answer — the conversation starts by itself.
    function message() {
      var lines = [], total = 0;
      products.forEach(function (p, i) {
        var q = order[i] || 0;
        if (q) { lines.push('• ' + q + ' × ' + p.name + ' — ' + money(q * p.price_cents, d.currency)); total += q * p.price_cents; }
      });
      return 'Bonjour ' + d.name + ' 👋\nJ’ai vu votre boutique en ligne. Je voudrais commander :\n' + lines.join('\n') +
        '\n\nTotal : ' + money(total, d.currency) + '\nC’est disponible ? Merci !';
    }

    function update() {
      var total = 0, count = 0;
      products.forEach(function (p, i) { var q = order[i] || 0; total += q * p.price_cents; count += q; });
      btn.textContent = '';
      if (!count) { btn.className = 'btn dis'; btn.textContent = 'Choisissez vos produits'; btn.removeAttribute('href'); return; }
      btn.className = 'btn';
      // Never wraps on a small phone: the total stacked over the count, a short verb on the right (the green and the
      // header already say WhatsApp).
      var sum = el('span', 'sum');
      sum.appendChild(el('span', 'tot', money(total, d.currency)));
      sum.appendChild(el('span', 'cnt', count + (count > 1 ? ' articles' : ' article')));
      btn.appendChild(sum);
      btn.appendChild(el('span', 'go', 'Commander ›'));
      btn.setAttribute('aria-label', 'Commander sur WhatsApp, ' + count + (count > 1 ? ' articles, ' : ' article, ') + money(total, d.currency));
      btn.href = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message());
    }

    products.forEach(function (p, i) {
      var card = el('div', 'p'); card.setAttribute('role', 'button'); card.tabIndex = 0;
      card.setAttribute('aria-label', p.name + ', ' + money(p.price_cents, d.currency));
      var ph = el('div', 'ph');
      if (p.photo) {
        var img = el('img'); img.alt = ''; img.loading = i < 6 ? 'eager' : 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
        img.onload = function () { img.className = 'in'; };
        img.onerror = function () { img.remove(); ph.insertBefore(el('div', 'cover', p.name), ph.firstChild); };
        img.src = p.photo; ph.appendChild(img);
      } else ph.appendChild(el('div', 'cover', p.name));
      if (p.low) ph.appendChild(el('span', 'low', 'Bientôt épuisé'));
      var badge = el('span', 'badge', ''); badge.hidden = true; ph.appendChild(badge);
      // « − » rides on the photo (top left, opposite the count), so the price keeps its whole line.
      var minus = el('span', 'minus', '−'); minus.setAttribute('role', 'button'); minus.setAttribute('aria-label', 'Un de moins'); minus.hidden = true;
      if (phone) ph.appendChild(minus);
      card.appendChild(ph);

      var body = el('div', 'body');
      body.appendChild(el('span', 'n', p.name));
      var row = el('div', 'row');
      row.appendChild(el('span', 'pr', money(p.price_cents, d.currency)));
      var add = el('span', 'add', '+'); add.setAttribute('aria-hidden', 'true');
      if (phone) row.appendChild(add);
      body.appendChild(row); card.appendChild(body);

      function show(popped) {
        var q = order[i] || 0;
        card.className = 'p' + (q ? ' on' : '') + (popped ? ' pop' : '');
        badge.hidden = !q; badge.textContent = q ? String(q) : '';
        minus.hidden = !q;
        update();
      }
      if (phone) {
        var inc = function () { order[i] = Math.min(99, (order[i] || 0) + 1); buzz(); card.className = 'p on'; void card.offsetWidth; show(true); };
        card.addEventListener('click', inc);
        card.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inc(); } });
        minus.addEventListener('click', function (e) { e.stopPropagation(); order[i] = Math.max(0, (order[i] || 0) - 1); buzz(); show(false); });
      }
      grid.appendChild(card);
      cards.push({ card: card, key: fold(p.name) });
    });
    if (search) search.attach(grid, cards);
    update();
    joinLink(d.invite);
  }
})();
