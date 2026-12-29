#!/usr/bin/env node
// Garde de la page de paiement statique /p/?t=<jeton> : rendu, états, aperçu WhatsApp générique.
// Zéro dépendance : node scripts/check-payment-link.mjs (exit 1 si échec).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const P = createRequire(import.meta.url)(join(root, 'p/pay.js'));
const html = readFileSync(join(root, 'p/index.html'), 'utf8');
const js = readFileSync(join(root, 'p/pay.js'), 'utf8');
const png = readFileSync(join(root, 'p/og.png'));

let failures = 0;
const check = (label, ok) => { console.log(`${ok ? '✓' : '✗'} ${label}`); if (!ok) failures += 1; };
const NB = ' ';
// Entre groupes de trois chiffres : l'espace fine insécable (U+202F), fine dans nos polices (23 déc.).
const GAP = '\u202f';
const TOKEN = 'k7q2xAbCdEfGhIjKlMnOpQ';
const owing = { state: 'owing', shop_name: 'Boutique Mariama', first_name: 'Aminata', currency: 'GNF', decimals: 0, balance_cents: 8_500_000,
  last_lines: [{ date: '2026-11-08', item: 'Riz +2', amount_cents: 2_500_000 }] };

// ── montants
check('85 000 GNF', P.formatAmount(8_500_000, 'GNF') === `85${GAP}000`);
check('euro : les centimes restent, avec une virgule', P.formatAmount(123_456, 'EUR') === `1${GAP}234,56`);
check('dollar : les centimes restent, avec un point (comme l’app)', P.formatAmount(123_456, 'USD') === `1${GAP}234.56`);
check('un montant rond ne montre pas « ,00 »', P.formatAmount(5_000, 'USD') === '50' && P.formatAmount(5_000, 'EUR') === '50');
check('franc rwandais : pas de décimales (pas seulement GNF/XOF)', P.formatAmount(1_500_000, 'RWF') === `15${GAP}000`);
check('dinar tunisien : trois décimales', P.formatAmount(150, 'TND') === '1,500');
check('jamais négatif', P.formatAmount(-5, 'GNF') === '0');
check('après le montant : FCFA, €, $, sinon le code (comme l’app)', P.currencyLabel('XOF') === 'FCFA' && P.currencyLabel('XAF') === 'FCFA' && P.currencyLabel('EUR') === '€' && P.currencyLabel('USD') === '$' && P.currencyLabel('GNF') === 'GNF');
check('le montant du haut écrit FCFA', P.render({ ...owing, currency: 'XOF', balance_cents: 1_500_000 }).includes('</strong><span>FCFA'));
check('?a=40000 respecté sous le Reste', P.requestedCents(owing, '40000') === 4_000_000);
check('?a= égal ou au-dessus du Reste ignoré', P.requestedCents(owing, '85000') === null && P.requestedCents(owing, '999999') === null);
check('?a= absurde ignoré', ['', '-5', '1e3', '40000.5', 'abc', '0', "1'or'1"].every((x) => P.requestedCents(owing, x) === null));

// ── page
const out = P.render(owing, '40000');
check('haut de page : boutique, « Vous devez », montant ; aucune pastille', out.includes('Boutique Mariama') && out.includes('Vous devez') && out.includes(`85${GAP}000`) && !out.includes('pill') && !out.includes('À jour'));
check('carte seule : aucun bouton Payer, aucun champ, aucun bloc de paiement, même avec ?a=', !out.includes('id="pay"') && !out.includes('<input') && !out.includes('payd') && !out.includes('Payer'));
check('ancien serveur (last_lines) : « Récent » avec l’achat et son article, sans « Tout voir » ni historique', out.includes('Récent') && out.includes('Riz +2') && !out.includes('Tout voir') && !out.includes('id="sheet"'));
check('valeurs hostiles échappées', !P.render({ ...owing, shop_name: '<script>alert(1)</script>', first_name: '"><img src=x>' }).match(/<script>alert|<img src=x>/));
const clear = P.render({ ...owing, state: 'clear', balance_cents: 0 });
check('rien dû : « Tout est payé », « Merci. », pas de paiement', clear.includes('Tout est payé') && clear.includes('Merci.') && !clear.includes('id="pay"') && !clear.includes('Vous devez'));
const dead = P.render({ state: 'inactive' });
check('inactif : une phrase générique, aucune donnée', dead.includes('n’est plus actif') && !dead.includes('Boutique'));

// ── chargement (fetch simulé)
const resp = (status, body) => async () => ({ status, json: async () => body });
const seen = [];
const inits = [];
const spy = (f) => (u, init) => { seen.push(u); inits.push(init); return f(u, init); };
check('jeton mal formé : jamais envoyé au serveur', (await P.loadAndRender(spy(resp(200, owing)), '?t=abc')).includes('Lien inactif') && seen.length === 0);
check('sans jeton : lien inactif', (await P.loadAndRender(spy(resp(200, owing)), '')).includes('Lien inactif') && seen.length === 0);
check('ancien lien ?t= : marche encore, et le jeton part dans le CORPS, pas dans l’adresse', (await P.loadAndRender(spy(resp(200, owing)), `?t=${TOKEN}&a=40000`)).includes('Boutique Mariama') && seen[0] === P.FN && inits[0].method === 'POST' && inits[0].body === TOKEN);
check('lien inconnu / désactivé : lien inactif', (await P.loadAndRender(resp(200, { state: 'inactive' }), `?t=${TOKEN}`)).includes('Lien inactif'));
for (const s of [429, 500, 503]) check(`serveur ${s} : « Pas de connexion » + Réessayer`, (await P.loadAndRender(resp(s, {}), `?t=${TOKEN}`)).includes('Réessayer'));
check('réseau coupé : « Pas de connexion », sans exception', (await P.loadAndRender(async () => { throw new Error('x'); }, `?t=${TOKEN}`)).includes('Pas de connexion'));
check('réponse illisible : « Pas de connexion »', (await P.loadAndRender(async () => ({ status: 200, json: async () => { throw new Error('x'); } }), `?t=${TOKEN}`)).includes('Pas de connexion'));

// ── vitesse (v339) : la base directement, l'ancienne fonction seulement si la base ne répond pas
const tried = async (first) => { const urls = []; const f = async (u) => { urls.push(u); if (u === P.FN) return first(); return { status: 200, json: async () => owing }; };
  const h = await P.loadAndRender(f, '', `#t=${TOKEN}`); return { h, urls }; };
check('la page demande la base directement (clé publique dans l’adresse, jeton jamais dans l’adresse)', P.FN.includes('/rest/v1/rpc/payment_page?apikey=sb_publishable_') && !P.FN.includes(TOKEN) && P.FN_EDGE.endsWith('/functions/v1/payment-page'));
check('base OK : une seule demande, pas d’ancienne fonction', await (async () => { const r = await tried(async () => ({ status: 200, json: async () => owing })); return r.h.includes('Boutique Mariama') && r.urls.join() === P.FN; })());
check('base trop sollicitée (429) : pas de 2e demande, « Pas de connexion »', await (async () => { const r = await tried(async () => ({ status: 429, json: async () => ({}) })); return r.h.includes('Pas de connexion') && r.urls.join() === P.FN; })());
for (const [label, first] of [['absente (404)', async () => ({ status: 404, json: async () => ({}) })], ['clé refusée (401)', async () => ({ status: 401, json: async () => ({}) })], ['réseau coupé', async () => { throw new Error('x'); }]]) {
  check(`base ${label} : l’ancienne fonction prend le relais, la page s’affiche`, await (async () => { const r = await tried(first); return r.h.includes('Boutique Mariama') && r.urls.join() === `${P.FN},${P.FN_EDGE}`; })());
}
check('index.html : même porte directe et même relais que pay.js', html.includes(P.FN) && html.includes(P.FN_EDGE));
// ── vitesse : la demande part dès le HTML, pay.js la reprend
check('index.html lance la demande des chiffres avant pay.js, avec le même jeton et la même adresse', html.indexOf('window.__pay') > -1 && html.indexOf('window.__pay') < html.indexOf('<script src="/p/pay.js') && html.includes(P.FN) && html.includes('^[A-Za-z0-9_-]{22}$'));
globalThis.__pay = { t: TOKEN, p: Promise.resolve({ status: 200, json: async () => owing }) };
let called = 0;
check('pay.js reprend la demande anticipée : aucune 2e demande', (await P.loadAndRender(async () => { called += 1; return { status: 200, json: async () => owing }; }, `?t=${TOKEN}`)).includes('Boutique Mariama') && called === 0);
globalThis.__pay = { t: TOKEN, p: Promise.resolve(null) };
check('demande anticipée échouée : une seule reprise normale', (await P.loadAndRender(async () => { called += 1; return { status: 200, json: async () => owing }; }, `?t=${TOKEN}`)).includes('Boutique Mariama') && called === 1);
globalThis.__pay = { t: 'autre'.padEnd(22, 'x'), p: Promise.resolve({ status: 200, json: async () => ({ state: 'inactive' }) }) };
check('demande anticipée d\'un autre jeton ignorée', (await P.loadAndRender(async () => ({ status: 200, json: async () => owing }), `?t=${TOKEN}`)).includes('Boutique Mariama'));
delete globalThis.__pay;

// ── aperçu WhatsApp (page statique : générique, jamais de nom)
check('og : titre, description, image', html.includes('og:title" content="Vos crédits et paiements, à jour"') && !html.includes('og:description') && html.includes('https://patron.kolilink.com/p/og.png?v='));
check('aucune donnée de client dans la page statique', !/Aminata|Mariama|Diallo/.test(html + js));
check('noindex, pas de référent', html.includes('noindex') && html.includes('no-referrer'));
check('en bas : « Cette page est seulement pour <prénom> » (prénom échappé), sans prénom la phrase reste juste', P.render(owing).includes('Cette page est seulement pour Aminata.')
  && P.render({ ...owing, first_name: '' }).includes('Cette page est seulement pour vous.') && P.render({ ...owing, first_name: '<b>' }).includes('seulement pour &lt;b&gt;.'));
check('la phrase « seulement pour » n’est jamais dans le HTML statique (le prénom n’arrive qu’avec le compte)', !html.includes('seulement pour') && !P.inactive().includes('seulement pour'));
const fontFiles = readdirSync(join(root, 'p/fonts')).filter((f) => f.endsWith('.woff2'));
const fontBytes = fontFiles.reduce((n, f) => n + readFileSync(join(root, 'p/fonts', f)).length, 0);
check('léger : < 100 Ko, aucun script tiers ; la police vient de NOTRE site (3 fichiers, < 60 Ko en tout)', html.length + js.length < 100_000 && !/<script src="https?:/.test(html)
  && (html.match(/url\(([^)]*)\)/g) || []).every((u) => /^url\(\/p\/fonts\/dm-sans-\d{3}\.woff2\)$/.test(u)) && fontFiles.length === 3 && fontBytes < 60_000
  && existsSync(join(root, 'p/fonts/OFL.txt')));
check('og.png : vrai PNG 1200×630 sous 300 Ko', png[1] === 0x50 && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630 && png.length < 300 * 1024);

// ── les états d'une tentative (layer 5)
const at = (state, extra = {}) => P.renderAttempt(owing, { state, amount_cents: 4_000_000, balance_cents: 4_500_000, min_cents: 100_000, ...extra });
check('en attente : phrase simple, pas de bouton Payer, pas de Vérifier tout de suite', at('open').includes('Confirmez avec votre code secret') && !at('open').includes('Vérifier') && !at('open').includes('Payer'));
check('en attente > 2 min : « Vérifier », jamais un second « Payer »', P.renderAttempt(owing, { state: 'open', amount_cents: 1 }, { waitedMs: 130_000 }).includes('Vérifier') && !at('open', {}).includes('Payer'));
check('payé en partie : reçu + nouveau Reste', at('confirmed').includes('Paiement reçu') && at('confirmed').includes(`45${GAP}000`));
check('payé en entier : « Vous ne devez plus rien »', at('confirmed', { balance_cents: 0 }).includes('Vous ne devez plus rien à Boutique Mariama'));
check('échec : « Votre argent n’a pas bougé » + Réessayer', at('failed').includes('Votre argent n’a pas bougé') && at('failed').includes('Réessayer'));
for (const r of Object.keys(P.REASONS)) check(`échec « ${r} » : une raison en clair`, at('failed', { reason: r }).includes(P.REASONS[r]));
check('échec : raison inconnue ou hostile = aucune raison affichée', !at('failed', { reason: '<img src=x>' }).includes('<img') && !at('failed', { reason: 'other' }).includes('class="why"'));
check('expiré : « Toujours en attente… » + Vérifier', at('expired').includes('Toujours en attente') && at('expired').includes('Vérifier'));
check('déjà un paiement en cours : Vérifier', at('busy').includes('déjà en cours') && at('busy').includes('Vérifier'));
check('sous le minimum : le minimum est dit', at('too_low').includes(`Minimum 1${GAP}000 GNF`));
check('état inconnu : lien inactif', P.renderAttempt(owing, { state: 'weird' }).includes('Lien inactif'));
check('aucun état n’appelle le serveur ni ne contient de script', ['open', 'confirmed', 'failed', 'expired', 'busy', 'too_low'].every((s) => !/<script|fetch\(/.test(at(s))));
// exemples : chaque état s'ouvre avec ?demo=, clairement marqué, sans aucune vraie donnée
for (const s of ['open', 'confirmed', 'failed', 'expired', 'busy', 'too_low']) {
  const h = await P.loadAndRender(async () => { throw new Error('jamais'); }, `?demo=${s}`);
  check(`démo « ${s} » : marquée EXEMPLE, boutique fictive, aucun appel réseau`, h.includes('EXEMPLE') && h.includes('Boutique Exemple') && !/Mariama|Aminata/.test(h));
}
check('démo inconnue : ignorée (jeton absent = lien inactif)', (await P.loadAndRender(resp(200, owing), '?demo=hack')).includes('Lien inactif'));
check('les phrases de la page ont un seul ton : aucun mot d’alerte (« erreur », « échoué », « impayé »)', !/erreur|échoué|impay/i.test(Object.values(P.REASONS).join(' ') + at('failed') + at('expired')));

// ── ce que la page dit d'un paiement déjà fait (v278) : plus de doublon par doute
const recent = { ...owing, balance_cents: 4_500_000, recent_payment: { amount_cents: 4_000_000, minutes_ago: 3 }, advance_cents: 0 };
check('paiement récent : aucune ligne « Vous avez payé », aucun « Payer encore »', !P.render(recent).includes('Vous avez payé') && !P.render(recent, '40000').includes('Payer'));
check('à l’instant si moins d’une minute', P.agoText(0) === 'à l’instant' && P.agoText(7) === 'il y a 7 min');
check('autre montant : bouton normal, pas d’avertissement', !P.render(recent).includes('Payer encore') && !P.render(recent, '10000').includes('touchez encore'));
check('rien payé récemment : aucune ligne « Vous avez payé »', !P.render(owing).includes('Vous avez payé'));
check('looksLikeRepeat tolère l’absence de donnée', P.looksLikeRepeat(null, 5) === false && P.looksLikeRepeat({}, 5) === false && P.looksLikeRepeat({ recent_payment: { amount_cents: '5' } }, 5) === true);
const adv = P.render({ ...owing, state: 'clear', balance_cents: 0, advance_cents: 3_000_000, recent_payment: null });
check('avance : jamais « Tout est payé », mais l’avance et ce qu’on en fait', adv.includes('Votre avance') && adv.includes(`30${GAP}000`) && adv.includes('déduite de votre prochain achat') && !adv.includes('Tout est payé'));
const rec = (extra) => P.renderAttempt(owing, { state: 'confirmed', amount_cents: 8_500_000, confirmed_cents: 8_500_000, balance_cents: 0, advance_cents: 0, ...extra });
check('reçu : le montant CONFIRMÉ, pas le montant demandé', rec({ confirmed_cents: 8_400_000, balance_cents: 100_000 }).includes(`84${GAP}000`) && !rec({ confirmed_cents: 8_400_000, balance_cents: 100_000 }).includes(`85${GAP}000 GNF</p>`));
check('reçu trop payé : la phrase de l’avance', rec({ advance_cents: 3_000_000 }).includes('déduite de votre prochain achat'));
check('reçu soldé : « Vous ne devez plus rien »', rec({}).includes('Vous ne devez plus rien'));
for (const d of ['twice', 'advance', 'over', 'short']) {
  const h = await P.loadAndRender(async () => { throw new Error('jamais'); }, `?demo=${d}`);
  check(`démo « ${d} » : EXEMPLE, boutique fictive, aucun appel réseau`, h.includes('EXEMPLE') && h.includes('Boutique Exemple') && !/Mariama|Aminata/.test(h));
}

// ── SÉCURITÉ (couche 8)
const crypto = await import('node:crypto');
// ── couche 9 : « Payer » (Djomy) et le retour
const ATT = '6f1c2a40-1b2c-4d5e-8f90-a1b2c3d4e5f6';
const json = (body, status = 200) => async () => ({ status, json: async () => body });
check('startBody / checkBody : JSON, jamais de montant ni d’état dans une vérification', JSON.parse(P.startBody(TOKEN, 4_000_000)).amount_cents === 4_000_000
  && Object.keys(JSON.parse(P.checkBody(TOKEN, ATT))).sort().join() === 'a,op,t');
check('Payer → la page de Djomy (https, djomy.africa) seulement', (await P.startPay(json({ state: 'redirect', attempt_id: ATT, url: 'https://pay.djomy.africa/x' }), owing, TOKEN, 1)).go === 'https://pay.djomy.africa/x');
for (const url of ['http://pay.djomy.africa/x', 'https://evil.example/x', 'https://djomy.africa.evil.com/x', 'javascript:alert(1)']) {
  check(`Payer : une adresse de redirection non-Djomy n’est jamais suivie (${url})`, !(await P.startPay(json({ state: 'redirect', attempt_id: ATT, url }), owing, TOKEN, 1)).go);
}
check('Payer : l’appel part vers payment-pay, en POST text/plain, sans jeton dans l’adresse', await (async () => {
  seen.length = 0; inits.length = 0;
  await P.startPay(spy(json({ state: 'busy' })), owing, TOKEN, 4_000_000);
  return seen[0] === P.FN_PAY && !seen[0].includes(TOKEN) && inits[0].method === 'POST' && inits[0].headers['content-type'] === 'text/plain';
})());
check('Payer refusé : l’état est dit (déjà en cours, minimum, montant changé, trop d’essais)', (await P.startPay(json({ state: 'busy' }), owing, TOKEN, 1)).html.includes('déjà en cours')
  && (await P.startPay(json({ state: 'too_low', min_cents: 1_000_000 }), owing, TOKEN, 1)).html.includes(`Minimum 10${GAP}000 GNF`)
  && (await P.startPay(json({ state: 'too_high' }), owing, TOKEN, 1)).html.includes('a changé')
  && (await P.startPay(json({ state: 'rate_limited' }), owing, TOKEN, 1)).html.includes('Trop d’essais'));
check('Payer : Djomy indisponible → « Le paiement n’est pas passé. Votre argent n’a pas bougé » + Réessayer vers le lien', (await P.startPay(json({ state: 'failed', reason: 'operator_down' }), owing, TOKEN, 1)).html.includes('Votre argent n’a pas bougé')
  && (await P.startPay(json({ state: 'failed', reason: 'operator_down' }), owing, TOKEN, 1)).html.includes(`href="/p/#t=${TOKEN}"`));
check('Payer : serveur ou réseau en panne → « Pas de connexion », sans exception', (await P.startPay(async () => { throw new Error('x'); }, owing, TOKEN, 1)).html.includes('Pas de connexion')
  && (await P.startPay(json({}, 503), owing, TOKEN, 1)).html.includes('Pas de connexion'));
check('retour de Djomy (?r=…#t=…) : la page demande à NOTRE serveur, puis montre le reçu', await (async () => {
  const urls = [];
  const f = async (u) => { urls.push(u); return u === P.FN ? { status: 200, json: async () => owing } : { status: 200, json: async () => ({ state: 'confirmed', amount_cents: 4_000_000, confirmed_cents: 4_000_000, balance_cents: 4_500_000 }) }; };
  const h = await P.loadAndRender(f, `?r=${ATT}&status=success`, `#t=${TOKEN}`);
  return h.includes('Paiement reçu') && urls.join() === `${P.FN},${P.FN_PAY}` && P.lastState().done === true;
})());
check('retour : « status=success » dans l’adresse ne prouve rien — en attente tant que le serveur ne dit pas « confirmed »', await (async () => {
  const f = async (u) => u === P.FN ? { status: 200, json: async () => owing } : { status: 200, json: async () => ({ state: 'open', amount_cents: 4_000_000 }) };
  const h = await P.loadAndRender(f, `?r=${ATT}&status=success&amount=999999`, `#t=${TOKEN}`);
  return !h.includes('Paiement reçu') && h.includes('Confirmez') && P.lastState().done === false;
})());
check('retour sans « # » : le jeton gardé sur ce téléphone pour CETTE tentative seulement', await (async () => {
  const store = { getItem: () => JSON.stringify({ t: TOKEN, r: ATT }) };
  const f = async (u) => u === P.FN ? { status: 200, json: async () => owing } : { status: 200, json: async () => ({ state: 'failed' }) };
  const ok = (await P.loadAndRender(f, `?r=${ATT}`, '', store)).includes('n’est pas passé');
  const other = (await P.loadAndRender(f, '?r=11111111-1b2c-4d5e-8f90-a1b2c3d4e5f6', '', store)).includes('Lien inactif');
  const broken = (await P.loadAndRender(f, `?r=${ATT}`, '', { getItem: () => '{oops' })).includes('Lien inactif');
  return ok && other && broken;
})());
check('retour : une tentative mal formée est ignorée (page normale)', P.attemptFrom('?r=abc') === '' && P.attemptFrom(`?r=${ATT}`) === ATT);
check('retour : réseau coupé pendant l’attente = on attend encore (jamais « échec »)', await (async () => {
  const c = await P.checkOnce(async () => { throw new Error('x'); }, owing, TOKEN, ATT, 0);
  return c.done === false && c.html.includes('Confirmez');
})());
check('la page ne fabrique jamais de « Paiement reçu » : il vient seulement de la réponse du serveur', !/Paiement reçu[^']*'\s*\+[^;]*status=/.test(js));

check('nouveau lien #t= : lu après « # », envoyé en POST text/plain, l’adresse appelée ne contient jamais le jeton', await (async () => {
  seen.length = 0; inits.length = 0;
  const h = await P.loadAndRender(spy(resp(200, owing)), '', `#t=${TOKEN}`);
  return h.includes('Boutique Mariama') && seen.length === 1 && !seen[0].includes(TOKEN) && inits[0].method === 'POST'
    && inits[0].body === TOKEN && inits[0].headers['content-type'] === 'text/plain' && inits[0].referrerPolicy === 'no-referrer';
})());
check('« # » gagne sur « ? » ; un jeton mal formé après « # » ne part jamais', P.tokenFrom(`?t=${'a'.repeat(22)}`, `#t=${TOKEN}`) === TOKEN && await (async () => {
  seen.length = 0; const h = await P.loadAndRender(spy(resp(200, owing)), '', '#t=abc'); return h.includes('Lien inactif') && seen.length === 0;
})());
check('aucune adresse construite par la page ne contient « ?t= » (le jeton n’est jamais dans une URL de requête)', !/FN \+ '\?t='|payment-page\?t=/.test(js + html));
const inline = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const sha = crypto.createHash('sha256').update(inline, 'utf8').digest('base64');
const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
check('CSP présente : rien par défaut, nos scripts seulement, seule la fonction Supabase joignable', /default-src 'none'/.test(csp) && /script-src 'self' 'sha256-/.test(csp) && /connect-src https:\/\/jnxpujsyvbenqgjbvifh\.supabase\.co;/.test(csp) && /base-uri 'none'/.test(csp) && /form-action 'none'/.test(csp));
check('CSP : l’empreinte autorise EXACTEMENT le script en ligne actuel (sinon la page casse en silence)', csp.includes(`'sha256-${sha}'`));
check('CSP : jamais unsafe-inline / unsafe-eval pour les scripts', !/script-src[^;]*unsafe/.test(csp));
check('un seul script en ligne (tout autre script serait bloqué par la CSP)', (html.match(/<script>/g) || []).length === 1);
// La page ne demande JAMAIS un code secret : aucun champ de saisie, sur aucun écran, y compris les démos.
const screens = [P.render(owing), P.render(owing, '40000'), P.render({ ...owing, state: 'clear', balance_cents: 0, advance_cents: 3_000_000 }),
  P.inactive(), P.unavailable(), ...['open', 'confirmed', 'failed', 'expired', 'busy', 'too_low'].map((st) => P.renderAttempt(owing, { state: st, amount_cents: 1, balance_cents: 1, min_cents: 1 })),
  ...['twice', 'advance', 'over', 'short', 'open', 'confirmed'].map((d) => P.demo(d))];
// Seule exception : le numéro MOBILE du payeur (Djomy le exige), un seul champ type=tel, sur l'écran « il vous reste à régler ».
const inputs = (h) => (h.match(/<input[^>]*>/gi) || []);
const onlyPhone = (h) => inputs(h).every((i) => /id="pn"/.test(i) && /type="tel"/.test(i) && !/password|pin|code|otp/i.test(i.replace(/placeholder="[^"]*"/, '')));
check('aucun champ de saisie sauf le numéro mobile (un seul, type=tel) ; jamais <textarea>/<form> ; jamais de champ code/PIN/mot de passe',
  screens.every((h) => onlyPhone(h) && inputs(h).length <= 1 && !/<textarea|<form/i.test(h)) && !/<textarea|<form/i.test(html) && inputs(html).length === 0);
check('seul l’écran « montant à régler » demande le numéro ; aucun écran d’état (échec, confirmé, attente…) n’a de champ', screens.filter((h) => inputs(h).length).every((h) => h.includes('id="pay"')));
// Chaque champ venant du serveur est échappé, sur chaque écran (une boutique ou un article piégé ne peut rien injecter).
const evil = '"><img src=x onerror=alert(1)><script>alert(1)</script>';
const hostile = { ...owing, shop_name: evil, first_name: evil, currency: evil, last_lines: [{ date: evil, item: evil, amount_cents: 1 }],
  recent_payment: { amount_cents: 1, minutes_ago: evil } };
const hostileLines = { ...hostile, today: evil, took_cents: evil, paid_cents: evil, lines: [
  { kind: 'credit', amount_cents: evil, day: evil, at: evil, reste_cents: evil, item: evil, items: [{ name: evil, qty: evil, amount_cents: evil }] },
  { kind: 'paid', amount_cents: 1, day: evil, at: evil, reste_cents: 1, item: evil, items: [{ name: evil }] }] };
const hostileScreens = [P.render(hostile), P.render({ ...hostile, state: 'clear', advance_cents: 5 }), P.render(hostileLines), P.render({ ...hostileLines, state: 'clear' }),
  ...['open', 'confirmed', 'failed', 'expired', 'busy', 'too_low'].map((st) => P.renderAttempt(hostile, { state: st, reason: evil, amount_cents: 1, balance_cents: 1, min_cents: 1, advance_cents: 1 }))];
check('valeurs hostiles échappées sur TOUS les écrans (boutique, prénom, devise, article, date, raison, minutes)', hostileScreens.every((h) => !/<img|<script/i.test(h)));
check('« il y a N min » : un texte hostile devient un nombre', P.agoText('<b>') === 'à l’instant' && P.agoText('7') === 'il y a 7 min' && P.agoText(-3) === 'à l’instant');


// ── compte vivant (6 déc.) : historique, jours, fraîcheur, hors ligne, rafraîchissement
const live = { ...owing, today: '2026-12-06', last_lines: undefined, lines: [
  { kind: 'credit', amount_cents: 10_000_000, day: '2026-12-06', at: '2026-12-06T10:00:00Z' },
  { kind: 'paid', amount_cents: 5_000_000, day: '2026-11-30', at: '2026-11-30T09:00:00Z' },
  { kind: 'credit', amount_cents: 40_000_000, day: '2026-11-25', at: '2026-11-25T09:00:00Z' },
  { kind: 'refund', amount_cents: -100, day: '2025-12-31', at: '2025-12-31T09:00:00Z' },
  { kind: 'hack', amount_cents: 1, day: '2026-12-06', at: '2026-12-06T11:00:00Z' }], balance_cents: 45_000_000 };
const lv = P.render(live, null, { os: 'android' });
const recentPart = lv.slice(lv.indexOf('Récent'), lv.indexOf('id="seeAll"'));
check('« Récent » : les 3 plus récentes seulement (achat, paiement « − », achat), puis « Tout voir »', lv.includes(`450${GAP}000`) && (recentPart.match(/class="row"/g) || []).length === 3
  && recentPart.includes(`−${NB}50${GAP}000`) && !recentPart.includes('Remboursé') && lv.includes('Tout voir'));
check('sous le montant : plus de « … payés le … » (c’est la 1re ligne de Récent, Seb 13 déc.)', !lv.includes('payés le') && !/Payé \d/.test(lv));
check('« payés aujourd’hui » / « payés hier », jamais « le Aujourd’hui »', P.paidOn('2026-12-06', '2026-12-06') === 'aujourd’hui' && P.paidOn('2026-12-05', '2026-12-06') === 'hier' && P.paidOn('2026-12-02', '2026-12-06') === 'le 2 déc.');
const one = P.render({ ...live, lines: [live.lines[0]] });
// ── corrections (serveur v357 : `fixes`, sans nom) : premier montant barré, « corrigé », chaque changement avec sa date
const fixed = { ...live, fixes: [
  { at: '2026-11-25T09:00:00+00:00', steps: [
    { at: '2026-11-26T08:00:00+00:00', from: 50_000_000, to: 45_000_000 },
    { at: '2026-11-27T08:00:00+00:00', from: 45_000_000, to: 40_000_000 }] },
  { at: '2026-12-06T10:00:00+00:00', steps: [{ at: '2026-12-06T10:30:00+00:00', from: 9_000_000, to: 10_000_000 }] },
  { at: '2026-12-01T00:00:00Z', steps: [{ at: 'x', from: 1, to: 2 }] }, { at: '<b>', steps: '<b>' }, null] };
const fx = P.render(fixed, null, { os: 'android' });
check('correction : premier montant barré au-dessus du montant', fx.includes(`<s>500${GAP}000</s>`) && fx.includes(`<s>90${GAP}000</s>`));
check('correction : « corrigé » et chaque changement avec sa date, du plus ancien au plus récent',
  fx.includes('<i>corrigé</i>') && fx.indexOf(`26 nov. : 500${GAP}000 → 450${GAP}000`) > -1
  && fx.indexOf(`27 nov. : 450${GAP}000 → 400${GAP}000`) > fx.indexOf(`26 nov. : 500${GAP}000 → 450${GAP}000`)
  && fx.includes(`Aujourd’hui : 90${GAP}000 → 100${GAP}000`));
check('correction : retrouvée par l’heure de l’achat, même écrite autrement (Z / +00:00)', P.fixOf(fixed, { kind: 'credit', at: '2026-11-25T09:00:00Z', cents: 40_000_000 }) !== null);
check('correction : jamais sur un paiement, ni sans `at`, ni remis au premier montant',
  P.fixOf(fixed, { kind: 'paid', at: '2026-11-25T09:00:00Z', cents: 1 }) === null && P.fixOf(fixed, { kind: 'credit', at: '', cents: 1 }) === null
  && P.fixOf(fixed, { kind: 'credit', at: '2026-11-25T09:00:00Z', cents: 50_000_000 }) === null);
check('correction : aucun nom ; une entrée abîmée est ignorée', (fx.match(/<i>corrigé<\/i>/g) || []).length === 4 /* 2 achats, dans Récent et dans l’historique */ && !fx.includes('corrigé par'));
check('sans `fixes` (serveur ancien) : rien de plus', !lv.includes('corrigé') && !lv.includes('<s>'));
check('une seule ligne : pas de « Tout voir » ni d’historique (Seb, 7 déc.)', one.includes('Récent') && !one.includes('Tout voir') && !one.includes('id="sheet"'));
const two = P.render({ ...live, lines: live.lines.slice(0, 2) });
check('deux lignes ou plus : « Tout voir » et l’historique', two.includes('Tout voir') && two.includes('id="sheet"'));
check('aucun paiement encore : pas de phrase sous le montant', !P.render({ ...live, lines: [live.lines[0]] }).includes('payés'));
const sh = lv.slice(lv.indexOf('id="sheet"'));
check('historique : toutes les lignes connues (4), par mois, l’année quand ce n’est pas celle-ci, « Remboursé » compris', (sh.match(/class="row"/g) || []).length === 4
  && sh.includes('>Décembre<') && sh.includes('>Novembre<') && sh.includes('>Décembre 2025<') && sh.includes('Remboursé'));
check('historique : fermé au départ (inert), titre « Historique », bouton « Fermer »', /id="sheet"[^>]*inert/.test(lv) && sh.includes('Historique') && sh.includes('Fermer'));
check('genre de ligne inconnu : jamais affiché', P.linesOf(live).length === 4);
check('jours : Aujourd’hui, Hier, puis la date (pas de jour de semaine)', P.dayLabel('2026-12-06', '2026-12-06') === 'Aujourd’hui' && P.dayLabel('2026-12-05', '2026-12-06') === 'Hier'
  && P.dayLabel('2026-11-30', '2026-12-06') === '30 nov.' && P.dayLabel('2026-11-25', '2026-12-06') === '25 nov.' && P.dayLabel('2025-12-31', '2026-12-06') === '31 déc. 2025'
  && P.dayLabel('pas une date', '2026-12-06') === '' && P.dayLabel('2026-11-25', undefined) === '25 nov.');
check('montant : la taille baisse avec la longueur (une seule ligne, jamais coupé)', P.amountSize('85 000 GNF') === 46 && P.amountSize('5 000 GNF') === 56 && P.amountSize('123 456 789 GNF') === 30 && P.amountSize('1 234 567 890,00 EUR') === 30 && P.amountSize('500 GNF') === 64);
check('devise à 2 décimales dans le montant et les lignes, sans « ,00 » quand c’est rond', (() => { const h = P.render({ ...live, currency: 'EUR', decimals: 2, balance_cents: 123_456 }); return h.includes(`1${GAP}234,56</strong><span>€`) && h.includes(`100${GAP}000`) && !h.includes(`100${GAP}000,00`); })());
check('« Suivre dans Patron » : App Store sur iPhone, Play Store ailleurs', P.render(live, null, { os: 'ios' }).includes('apps.apple.com') && lv.includes('play.google.com') && P.osOf('Mozilla (iPhone; CPU iPhone OS 17)') === 'ios' && P.osOf('Android 13') === 'android');
check('aucun bloc « Payer par mobile money »', !lv.includes('payd') && !P.render(live, '40000').includes('payd'));
check('jamais de « Nouveau » (pas de lignes)', !P.render(live, null, { newAfter: '2026-12-01T00:00:00Z' }).includes('Nouveau'));
check('boutique sans nouvelles depuis 3 h : horloge + « 3 h » sur la ligne boutique, texte entier pour lecteur d’écran', (() => { const h = P.render(Object.assign({}, live, { shop_seen_minutes: 185 }), null, {}); const hd = h.slice(0, h.indexOf('</div>')); return hd.includes('class="seen"') && hd.includes('aria-label="Mis à jour il y a 3 h"') && hd.includes('</svg>3 h</span>'); })());
check('boutique vue il y a 20 min : pas de ligne', !P.render(Object.assign({}, live, { shop_seen_minutes: 20 }), null, {}).includes('Mis à jour il y'));
check('sans le champ (ancien serveur) : pas de ligne', !P.render(live, null, {}).includes('Mis à jour il y'));
check('hors ligne ou en mise à jour : la ligne boutique se tait', !P.render(Object.assign({}, live, { shop_seen_minutes: 600 }), null, { fresh: { offline: true, ago: 5 } }).includes('Mis à jour il y') && !P.render(Object.assign({}, live, { shop_seen_minutes: 600 }), null, { fresh: { updating: true } }).includes('Mis à jour il y'));
check('hors ligne : « Hors ligne · il y a 2 h » sous le montant, aucun paiement', (() => { const h = P.render(live, null, { fresh: { offline: true, ago: 2 * 3600e3 + 5 } }); return h.includes('Hors ligne · il y a 2 h') && !h.includes('id="pay"'); })());
check('il y a : min, h, j', P.agoLong(30e3) === 'à l’instant' && P.agoLong(5 * 60e3) === 'il y a 5 min' && P.agoLong(26 * 3600e3) === 'il y a 1 j' && P.agoLong('x') === 'à l’instant');
check('avance : « Votre avance » + son montant, jamais « Vous devez »', (() => { const h = P.render({ ...live, state: 'clear', balance_cents: 0, advance_cents: 3_000_000 }); return h.includes('Votre avance') && h.includes(`30${GAP}000`) && !h.includes('Vous devez'); })());
const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
const ok200 = (body) => async () => ({ status: 200, json: async () => body });
check('page reçue : gardée sur le téléphone ; réseau coupé ensuite → le même compte « Hors ligne », sans paiement', await (async () => {
  const st = mem();
  await P.loadAndRender(ok200(live), '', `#t=${TOKEN}`, st, { os: 'android', now: 1_000_000 });
  const h = await P.loadAndRender(async () => { throw new Error('x'); }, '', `#t=${TOKEN}`, st, { os: 'android', now: 1_000_000 + 3 * 3600e3 });
  return h.includes(`450${GAP}000`) && h.includes('Hors ligne · il y a 3 h') && !h.includes('id="pay"');
})());
check('hors ligne : le compte d’un AUTRE lien n’est jamais montré', await (async () => {
  const st = mem();
  await P.loadAndRender(ok200(live), '', `#t=${TOKEN}`, st, { now: 1 });
  return (await P.loadAndRender(async () => { throw new Error('x'); }, '', `#t=${'Z'.repeat(22)}`, st, { now: 2 })).includes('Pas de connexion');
})());
check('déjà vu sur ce téléphone : le compte s’affiche AVANT la réponse, marqué « Mise à jour… » ; jamais un autre lien, ni au retour d’un paiement, ni sans compte gardé', await (async () => {
  const st = mem();
  if (P.cachedFirst('', `#t=${TOKEN}`, st) !== null) return false;
  await P.loadAndRender(ok200(live), '', `#t=${TOKEN}`, st, { now: 1 });
  const h = P.cachedFirst('', `#t=${TOKEN}`, st, { os: 'android' });
  const fresh = await P.loadAndRender(ok200(live), '', `#t=${TOKEN}`, st, { now: 2 });
  return h && h.includes(`450${GAP}000`) && h.includes('Mise à jour…') && !fresh.includes('Mise à jour')
    && P.cachedFirst('', `#t=${'Z'.repeat(22)}`, st) === null
    && P.cachedFirst('?r=11111111-1111-4111-8111-111111111111', `#t=${TOKEN}`, st) === null
    && P.cachedFirst('?demo=open', `#t=${TOKEN}`, st) === null;
})());
check('lien désactivé : rien n’est gardé ni montré hors ligne', await (async () => {
  const st = mem();
  await P.loadAndRender(ok200({ state: 'inactive' }), '', `#t=${TOKEN}`, st, { now: 1 });
  return st.getItem(P.CACHE) === null;
})());
check('rafraîchir : nouvel achat → nouvelle carte ; rien de changé → rien à refaire', await (async () => {
  const st = mem();
  await P.loadAndRender(ok200({ ...live, lines: live.lines.slice(1), balance_cents: 35_000_000 }), '', `#t=${TOKEN}`, st, { now: 1 });
  const h = await P.refreshOnce(ok200(live), st, { now: 60_001 }, false);
  const same = await P.refreshOnce(ok200(live), st, { now: 120_001 }, false);
  return h && h.includes(`450${GAP}000`) && same === null;
})());
check('rafraîchir pendant un paiement (bloc ouvert ou numéro tapé) : la page ne bouge pas', await (async () => {
  const st = mem();
  await P.loadAndRender(ok200(live), '', `#t=${TOKEN}`, st, { now: 1 });
  return (await P.refreshOnce(ok200({ ...live, balance_cents: 1 }), st, { now: 2 }, true)) === null && (await P.refreshOnce(async () => { throw new Error('x'); }, st, { now: 3 }, true)) === null;
})());
check('rafraîchir sans réseau : « Hors ligne · il y a … » depuis la dernière bonne réponse ; réseau revenu → plus de « Hors ligne »', await (async () => {
  const st = mem();
  await P.loadAndRender(ok200(live), '', `#t=${TOKEN}`, st, { now: 1 });
  const off = await P.refreshOnce(async () => { throw new Error('x'); }, st, { now: 1 + 10 * 60e3 }, false);
  const back = await P.refreshOnce(ok200(live), st, { now: 11 * 60e3 }, false);
  return off.includes('Hors ligne · il y a 10 min') && back && !back.includes('Hors ligne');
})());
check('rafraîchir : lien coupé par la boutique entre-temps → « Lien inactif »', await (async () => {
  const st = mem();
  await P.loadAndRender(ok200(live), '', `#t=${TOKEN}`, st, { now: 0 });
  return (await P.refreshOnce(ok200({ state: 'inactive' }), st, { now: 1 }, false)).includes('n’est plus actif');
})());


// ── historique complet (serveur v337) : Reste, Pris / Payé / Reste, articles
const hist = { ...owing, today: '2026-12-07', balance_cents: 13_000_000, took_cents: 59_800_000, paid_cents: 46_800_000, older: false, last_lines: [], lines: [
  { kind: 'credit', amount_cents: 5_000_000, day: '2026-12-05', at: '2026-12-05T10:00:00Z', reste_cents: 13_000_000, item: 'Oignons 10 kg', items: [{ name: 'Oignons 10 kg', qty: '1.00', amount_cents: 5_000_000 }] },
  { kind: 'paid', amount_cents: 8_000_000, day: '2026-12-02', at: '2026-12-02T10:00:00Z', reste_cents: 8_000_000, item: null, items: [] },
  { kind: 'credit', amount_cents: 6_000_000, day: '2026-11-29', at: '2026-11-29T10:00:00Z', reste_cents: 16_000_000, item: 'Savon +1', items: [{ name: 'Savon', qty: '12.00', amount_cents: 3_600_000 }, { name: 'Tomate concentrée · 70 g', qty: '0.5', amount_cents: 2_400_000 }] },
  { kind: 'credit', amount_cents: 1_000_000, day: '2026-11-20', at: '2026-11-20T10:00:00Z', reste_cents: 10_000_000, item: null, items: [] }] };
const hh = P.render(hist);
check('un achat avec articles s’ouvre : « 12 × Savon », « 0,5 × Tomate concentrée · 70 g », jamais « 12.00 »', hh.includes('aria-expanded="false"') && hh.includes('12 × Savon') && hh.includes('0,5 × Tomate concentrée · 70 g') && !hh.includes('12.00'));
check('crédit sans article (dette du carnet) : « Crédit » (la page ne montre que les crédits et les paiements, Seb 23 déc.), une ligne simple, rien à ouvrir', /<div class="row"><span class="mid"><b>Crédit<\/b>/.test(hh) && !hh.includes('<b>Achat</b>'));
check('historique : « Reste … » sous chaque montant ; jamais dans « Récent »', (hh.match(/Reste /g) || []).length === 4 && !hh.slice(0, hh.indexOf('id="sheet"')).includes('Reste '));
check('Pris / Payé / Reste quand ils tombent juste', hh.includes(`<small>Pris</small><span>598${GAP}000`) && hh.includes(`<small>Payé</small><span>468${GAP}000`) && hh.includes(`<small>Reste</small><span>130${GAP}000`));
check('Pris / Payé qui ne tombent pas juste (ou absents) : seulement le Reste', (() => { const a = P.render({ ...hist, paid_cents: 1 }), b = P.render({ ...hist, took_cents: undefined });
  return !a.includes('<small>Pris</small>') && a.includes('<small>Reste</small>') && !b.includes('<small>Pris</small>'); })());
check('trop d’historique : « Pour les plus anciennes, demandez à la boutique. »', P.render({ ...hist, older: true }).includes('demandez à la boutique') && !hh.includes('demandez à la boutique'));
check('aucune ligne : ni « Récent » ni historique', (() => { const h = P.render({ ...hist, lines: [] }); return !h.includes('Récent') && !h.includes('id="sheet"') && h.includes('Suivre dans Patron'); })());
check('le « # » n’est jamais réécrit (le jeton y vit) : l’historique se ferme par une entrée d’historique, pas par l’adresse', !/location\.hash\s*=[^=]/.test(js) && js.includes('pushState'));
check('« Suivre dans Patron » : un bouton encre sans icône, une seule couleur sur la page (la marque)', (() => { const f = hh.slice(hh.indexOf('id="follow"') - 30, hh.indexOf('Suivre dans Patron'));
  return f.includes('class="cta"') && !f.includes('<svg') && (hh.match(/#5046E3/g) || []).length === 1; })());

// ── pages d'aperçu par boutique (p/s/<id>/) : copie EXACTE de p/index.html, seuls le titre et l'image changent
// ── v342 : le bouton relie le client à la boutique (boutiques où c'est activé, Android)
const fl = Object.assign({}, live, { follow: true });
const href = (h) => (/id="follow" href="([^"]*)"/.exec(h) || [])[1] || '';
const andr = href(P.render(fl, null, { os: 'android', t: TOKEN }));
check('relié, Android : ouvre Patron sur /invite/?p=<jeton>, sinon le Play Store', andr.startsWith(`intent://patron.kolilink.com/invite/?p=${TOKEN}#Intent;scheme=https;package=com.awall.patron;S.browser_fallback_url=`)
  && andr.endsWith(';end') && decodeURIComponent(andr.split('S.browser_fallback_url=')[1].replace(/;end$/, '')).startsWith('https://play.google.com/store/apps/details?id=com.awall.patron&referrer='));
const withTicket = href(P.render(fl, null, { os: 'android', t: TOKEN, ticket: 'TkTkTkTkTkTkTkTkTk_-99' }));
check('relié, Android : le ticket voyage dans le referrer du Play Store', decodeURIComponent(decodeURIComponent(withTicket.split('S.browser_fallback_url=')[1])).includes('patron_follow=TkTkTkTkTkTkTkTkTk_-99'));
check('relié, iPhone : la connexion Apple sur /p/suivre, le jeton après #', href(P.render(fl, null, { os: 'ios', t: TOKEN })) === '/p/suivre/#t=' + TOKEN);
check('non relié, iPhone : l’App Store, comme avant', href(P.render({ ...fl, follow: false }, null, { os: 'ios', t: TOKEN })).includes('apps.apple.com'));
check('un seul bouton (Seb, 26 déc.) : plus de lien « J’ai déjà Patron » à côté', ['ios', 'android'].every((os) => {
  const h = P.render(fl, null, { os, t: TOKEN });
  return !h.includes('J’ai déjà Patron') && !h.includes('patron://') && (h.match(/class="cta"/g) || []).length === 1;
}));
check('iPhone : la bannière d’Apple dit « Ouvrir » quand Patron est installé, et l’ouvre sur ce compte (jeton vérifié avant)',
  html.includes('<meta name="apple-itunes-app" content="app-id=6772757310, app-argument=patron://invite?p=\' + t + \'">\')')
  && /if \(\/iPhone\|iPad\|iPod\/i\.test\(navigator\.userAgent\) && \/\^\[A-Za-z0-9_-\]\{22\}\$\/\.test\(t\)\)/.test(html));
check('pas relié (ou réponse de secours sans follow) : le Play Store simple', href(P.render(live, null, { os: 'android', t: TOKEN })).startsWith('https://play.google.com/')
  && !href(P.render(live, null, { os: 'android', t: TOKEN })).includes('patron_follow'));
check('jeton mal formé : jamais dans le bouton', !href(P.render(fl, null, { os: 'android', t: 'abc' })).includes('intent://'));
check('« Vos crédits et paiements avec <boutique> » : nom échappé, jamais coupé au milieu (deux morceaux insécables), sans nom la phrase seule (Seb, 23 déc.)',
  P.render({ ...fl, shop_name: '<b>' }, null, { os: 'android', t: TOKEN }).includes('<span>avec &lt;b&gt;</span>')
  && P.render({ ...fl, shop_name: '  ' }, null, { os: 'android', t: TOKEN }).includes('<p class="fwhy"><span>Vos crédits et paiements</span></p>')
  && !js.includes('Rien n’est noté'));
{ const css = readFileSync(new URL('../p/index.html', import.meta.url), 'utf8');
  check('« fwhy » : chaque morceau reste sur sa ligne, un nom trop long finit par « … »', css.includes('.fwhy span{display:inline-block;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'));
  check('la phrase de « Suivre » a un style à elle seule (un nom partagé l’a fait chevaucher, 13 déc.)', (css.match(/\.fwhy\{/g) || []).length === 1 && P.render(fl, null, { os: 'android', t: TOKEN }).includes('class="fwhy"')); }
check('relié : « Me prévenir » + la promesse ; sans follow : l’ancien bouton, sans promesse', P.render(fl, null, { os: 'android', t: TOKEN }).includes('>Me prévenir</a>') && P.render(fl, null, { os: 'android', t: TOKEN }).includes('<p class="fwhy"><span>Vos crédits et paiements</span> <span>avec Boutique Mariama</span></p>') && P.render(live, null, { os: 'android', t: TOKEN }).includes('>Suivre dans Patron</a>') && !P.render(live, null, { os: 'android', t: TOKEN }).includes('fwhy'));
{
  const sent = [];
  const ok = await P.mintTicket(async (u, init) => { sent.push([u, init]); return { status: 200, json: async () => 'TkTkTkTkTkTkTkTkTk_-99' }; }, TOKEN);
  check('ticket : text/plain, le jeton seul dans le corps (pas de « preflight »)', ok === 'TkTkTkTkTkTkTkTkTk_-99' && sent[0][0] === P.FN_TICKET && sent[0][1].body === TOKEN && sent[0][1].headers['content-type'] === 'text/plain');
  const none = await P.mintTicket(async () => ({ status: 200, json: async () => null }), TOKEN);
  const down = await P.mintTicket(async () => { throw new Error('réseau'); }, TOKEN);
  const bad = await P.mintTicket(async () => { throw new Error('jamais appelé'); }, 'abc');
  check('ticket : pas de réponse, refus ou jeton mal formé → aucun ticket, jamais d’erreur', none === null && down === null && bad === null);
}
const shopDir = join(root, 'p/s');
const shopIds = existsSync(shopDir) ? readdirSync(shopDir).filter((d) => !d.startsWith('.')) : [];
for (const id of shopIds) {
  const page = readFileSync(join(shopDir, id, 'index.html'), 'utf8');
  const strip = (h) => h.replace(/<meta property="og:(title|image)" content="[^"]*">/g, '');
  // Anciens liens /p/s/<id>/ : la même page, le même aperçu.
  check(`ancien lien boutique ${id} : même page que p/index.html`, page === html);
}
const notFound = readFileSync(join(root, '404.html'), 'utf8');
check('404 : un lien /p/… inconnu revient sur la page du compte en gardant le jeton (#)', notFound.includes("window.location.replace('/p/' + window.location.search + window.location.hash)"));

if (failures) { console.error(`\n${failures} vérification(s) en échec`); process.exit(1); }
console.log('\ntout est vert');

