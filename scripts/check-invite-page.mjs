#!/usr/bin/env node
// Garde des textes de la page d'invitation — assertions portées depuis
// kolilink/Patron (__tests__/invite-share.test.ts, describe « landing page
// copy ») quand le site a déménagé dans ce repo (2026-10-18).
// Zéro dépendance : node scripts/check-invite-page.mjs (exit 1 si échec).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

let failures = 0;
const check = (label, ok) => {
  console.log(`${ok ? '✓' : '✗'} ${label}`);
  if (!ok) failures += 1;
};
const contains = (label, hay, needle) => check(label, hay.includes(needle));
const notMatches = (label, hay, re) => check(label, !re.test(hay));
const matches = (label, hay, re) => check(label, re.test(hay));

const html = read('invite/index.html');
const card = read('scripts/invite-og-card.py');

// Les textes exacts de la page (22 décembre 2026 : 17 minutes de plus chaque jour, comme la vidéo).
contains('titre sans nom : Patron', html, '<h1 id="title">Patron</h1>');
contains('titre sans nom (script) : Patron', html, ": \"Patron\";");
contains('promesse', html, '<p class="lede"><span class="em"><span class="one">1</span>7 minutes de plus</span> chaque jour pour penser plus grand et faire grandir votre commerce.</p>');
contains('promesse : « 17 minutes de plus » ne se coupe jamais', html, '.em {\n            display: block;\n            white-space: nowrap;\n');
contains('ce que fait Patron, et gratuit', html, '<p class="sub">Notez qui vous doit, gérez votre stock et vos dépenses. Patron est gratuit.</p>');
contains('bouton App Store', html, "Télécharger sur l'App Store");
contains('bouton Play Store', html, 'Télécharger sur Play Store');
contains('les boutons ne passent jamais sur deux lignes', html, "font: 600 clamp(15px, 4.6vw, 17px)/1.2 var(--head);\n            white-space: nowrap;");
contains('WhatsApp', html, '<a href="https://wa.me/16094454809">Écrivez-nous sur WhatsApp</a>');
// Seb, 20 déc. : « ça fait IA ». Ni lueur, ni dégradé, ni ombre, ni animation : un fond plein et du contraste.
notMatches('aucun effet « IA » (lueur, dégradé, ombre, flou, animation)', html, /gradient|box-shadow|text-shadow|blur\(|@keyframes|animation:/);
// Le nombre affiché est UNIQUEMENT celui lu en direct : la ligne naît
// invisible, sans nombre réel, et aucun repli ne peut écraser le direct.
contains('preuve : ligne invisible tant que le direct n\'a pas répondu', html, '<div class="proof pending" id="proof"><strong><span id="shop-count" class="num">0</span> commerçants</strong> utilisent déjà Patron</div>');
notMatches('preuve : aucun repli figé (ni minuterie, ni « baked »)', html, /baked|__rollProof|showCount/);
contains('preuve (lecture du nombre en direct)', html, 'public_shop_count');
matches('phrase nominative (nom nu, sans guillemets)', html, /name \+ ' vous invite sur Patron'/);
notMatches('anciennes accroches absentes', html, /On t'invite sur Patron|Ton carnet|Note chaque vente|et fait pour les vendeurs|Votre argent vous attend|Vous le méritez/);
notMatches('pas de meta description (dite une seule fois)', html, /name="description"/);
notMatches('aucun guillemet autour du nom', html, /\\u00AB ' \+ name/);
{
  const stores = html.slice(html.indexOf('<div id="stores"'), html.indexOf('</div>', html.indexOf('<div id="stores"')));
  notMatches('aucune icône dans les boutons des magasins', stores, /play-icon|<svg/);
}
notMatches('aucune ville ni fondateur sur la page publique', html, /Conakry|Madina|Guinée|fondateur|Sebasti/i);
notMatches('page légère : aucune image chargée hormis les icônes', html.replace(/<link rel="(icon|apple-touch-icon)"[^>]*>/g, '').replace('<img class="mark" src="/assets/patron-icon-180.png"', '').replace(/og\.png/g, ''), /<img|\.png|\.jpg|\.webp/);

// Le lien court ?s=<slug> (Patron, migration v251) : l'alphabet sans I L O 0 1, le RPC, le referrer Play avec l'id RÉSOLU,
// et la même arrivée unique (la carte se révèle quand la résolution est faite, ou au plafond de 400 ms).
contains('lien court : alphabet sans I L O 0 1', html, 'var SLUG_RE = /^[A-HJKMNP-Z2-9]{8}$/;');
contains('lien court : appelle preview_inviter_by_slug', html, 'preview_inviter_by_slug');
contains('lien court : le referrer Play porte l\u2019id résolu', html, 'setReferrer(resolved);');
contains('lien court : le chemin uuid reste (preview_inviter)', html, "fetch(SUPABASE_URL + '/rest/v1/rpc/preview_inviter',");
matches('lien court : la carte se révèle à la fin de la résolution (slug)', html, /preview_inviter_by_slug[\s\S]{0,900}reveal\(\)/);
contains('arrivée unique : plafond 400 ms conservé', html, 'setTimeout(reveal, 400);');
notMatches('ancienne accroche absente de la page', html, /Plus de page perdue/);
contains('promesse : le « 1 » de « 17 » resserré (sinon on lit « 1 7 »)', html, '.one {\n            letter-spacing: -.2em;\n        }');
notMatches('plus de « 3 heures » ni « chaque mois » (17 minutes par jour depuis le 22 déc.)', html + card, /3 heures|chaque mois/);

// Ce qui ne doit jamais revenir : bouton copier, flux à code/jeton.
notMatches('aucun flux presse-papiers ou code', html, /Copier le lien|Lien copié|J'ai déjà Patron|id="bridge"|preview_consumer_invite/);
notMatches('jamais le presse-papiers', html, /clipboard|execCommand/i);

// La carte sociale (source de invite/og.png, dessinée par scripts/invite-og-card.py) : les textes exacts, jamais « boutique ».
contains('carte : marque', card, "BRAND = 'Patron'");
contains('carte : titre', card, "TAGLINE = '17 minutes de plus'");
contains('carte : suite', card, "SUB_LINES = ['chaque jour pour penser plus grand', 'et faire grandir votre commerce.']");
notMatches('carte : vouvoiement, jamais « tu » ni « cadeau »', card, /Ton commerce|dans ta poche|Note qui te doit|cadeau/i);
notMatches('carte : anciennes accroches retirées', card, /Ton carnet|Note chaque vente|Votre argent vous attend|Plus de page perdue/);
notMatches('carte : jamais « boutique » (toute vendeuse n\u2019a pas de boutique)', card, /boutique/i);
{
  const png = readFileSync(join(root, 'invite/og.png'));
  check('og.png : un PNG', png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a');
  check('og.png : 1200×630', png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630);
  check('og.png : < 300 Ko', png.length < 300 * 1024);
}

// La carte sociale, sur la page et sur le 404.
for (const f of ['invite/index.html', '404.html']) {
  const h = read(f);
  contains(`${f} : og:title`, h, '<meta property="og:title" content="Patron" />');
  contains(`${f} : og:description vide`, h, '<meta property="og:description" content="" />');
  contains(`${f} : og:image (versionnée)`, h, '<meta property="og:image" content="https://patron.kolilink.com/invite/og.png?v=20261222b" />');
}
matches('404.html redirige vers /invite?i=', read('404.html'), /\/invite\?i=/);

if (failures > 0) {
  console.error(`\n${failures} vérification(s) en échec.`);
  process.exit(1);
}
console.log('\nPage d\u2019invitation : tous les textes sont en place.');
