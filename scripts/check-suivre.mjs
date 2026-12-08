#!/usr/bin/env node
// Garde de /p/suivre (iPhone : connexion Apple sur la page, puis la connexion à la boutique) et de /auth/apple.
// Zéro dépendance : node scripts/check-suivre.mjs (exit 1 si échec).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const S = createRequire(import.meta.url)(join(root, 'p/suivre/suivre.js'));
let failures = 0;
const check = (label, ok) => { console.log(`${ok ? '✓' : '✗'} ${label}`); if (!ok) failures += 1; };
const T = 'k7q2xAbCdEfGhIjKlMnOpQ', RAW = 'a'.repeat(64), NOW = 1_800_000_000_000;
const saved = { t: T, raw: RAW, state: 'st8', at: NOW - 60_000 };
const ret = (h) => S.parseReturn(h, saved, NOW);

// ── l'aller chez Apple
const u = new URL(S.authorizeUrl('st8', 'b'.repeat(64)));
check('Apple : le Services ID du site et l’adresse de retour enregistrée', u.origin === 'https://appleid.apple.com' && u.searchParams.get('client_id') === 'com.awall.patron.web' && u.searchParams.get('redirect_uri') === 'https://patron.kolilink.com/auth/apple');
check('Apple : retour dans le # (page statique), sans scope', u.searchParams.get('response_mode') === 'fragment' && !u.searchParams.has('scope'));
check('Apple : le nonce envoyé est l’empreinte, jamais le jeton du lien', u.searchParams.get('nonce') === 'b'.repeat(64) && !u.toString().includes(T));

// ── le retour
const ok = ret('#code=c&id_token=' + 'x'.repeat(40) + '&state=st8');
check('retour valide : le jeton d’Apple, le nonce brut et le jeton du lien', ok && ok.idToken === 'x'.repeat(40) && ok.raw === RAW && ok.t === T);
check('state d’une autre visite : refusé', ret('#id_token=' + 'x'.repeat(40) + '&state=autre') === null);
check('sans visite enregistrée : refusé', S.parseReturn('#id_token=' + 'x'.repeat(40) + '&state=st8', null, NOW) === null);
check('visite de plus de 15 min : refusée', S.parseReturn('#id_token=' + 'x'.repeat(40) + '&state=st8', { ...saved, at: NOW - S.MAX_AGE - 1 }, NOW) === null);
check('annulé chez Apple : on le dit, rien n’est envoyé', ret('#error=user_cancelled_authorize&state=st8').cancelled === true);
check('jeton de lien mal formé dans la visite : refusé', S.parseReturn('#id_token=' + 'x'.repeat(40) + '&state=st8', { ...saved, t: 'court' }, NOW) === null);

// ── ce que la page dit
const done = S.resultView('connected', 'Alpha Boutique', T);
check('connecté : « C’est fait », la boutique, Continuer avec Apple, l’App Store, Ouvrir', done.includes('C’est fait') && done.includes('Alpha Boutique') && done.includes('Continuer avec Apple') && done.includes('apps.apple.com') && done.includes('patron://invite?p=' + T));
check('en attente de sa boutique : même écran', S.resultView('held', 'Alpha Boutique', T).includes('C’est fait'));
check('nom de boutique hostile échappé', !S.resultView('connected', '<img src=x>', T).includes('<img src=x>'));
check('déjà suivi par un autre : on le dit, aucun bouton d’installation', S.resultView('taken').includes('autre personne') && !S.resultView('taken').includes('apps.apple.com'));
check('échec réseau : Réessayer', S.resultView('failed').includes('id="again"'));

// ── la connexion : Apple → compte → session → lien → session fermée
const calls = [];
const fake = (answers) => async (url, o) => { calls.push({ url, o }); const a = answers.shift(); return { status: a[0], json: async () => a[1] }; };
const r = await S.connect(fake([[200, { token_hash: 'h1' }], [200, { access_token: 'AT' }], [200, [{ state: 'connected', shop_name: 'Alpha' }]], [204]]), { idToken: 'ID', raw: RAW, t: T });
check('connexion : la porte de l’application, avec le nonce brut', calls[0].url.endsWith('/functions/v1/sign-in-with-provider') && JSON.parse(calls[0].o.body).rawNonce === RAW && JSON.parse(calls[0].o.body).provider === 'apple');
check('connexion : le lien suivi « via page », avec la session de cette personne', calls[2].url.endsWith('/rest/v1/rpc/link_follow_by_token') && JSON.parse(calls[2].o.body).p_via === 'page' && calls[2].o.headers.authorization === 'Bearer AT');
check('connexion : la session est fermée aussitôt', calls[3].url.includes('/auth/v1/logout') && calls[3].o.headers.authorization === 'Bearer AT');
check('connexion : la réponse de la base', r.state === 'connected' && r.shop === 'Alpha');
calls.length = 0;
let threw = false;
try { await S.connect(fake([[200, { token_hash: 'h1' }], [200, { access_token: 'AT' }], [500, {}], [204]]), { idToken: 'ID', raw: RAW, t: T }); } catch { threw = true; }
check('échec du lien : la session est fermée quand même', threw && calls.some((c) => c.url.includes('/auth/v1/logout')));

// ── les deux pages : même script, CSP stricte, rien en ligne
for (const f of ['p/suivre/index.html', 'auth/apple/index.html']) {
  const h = readFileSync(join(root, f), 'utf8');
  const csp = (h.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  check(`${f} : CSP sans rien en ligne ni d’ailleurs`, /default-src 'none'/.test(csp) && /script-src 'self';/.test(csp) && /connect-src https:\/\/jnxpujsyvbenqgjbvifh\.supabase\.co;/.test(csp) && !/unsafe/.test(csp) && !/<script>/.test(h));
  check(`${f} : charge suivre.js`, h.includes('src="/p/suivre/suivre.js'));
}

if (failures) { console.error(`\n${failures} échec(s)`); process.exit(1); }
console.log('\nTout est bon.');
