#!/usr/bin/env python3
"""Aperçu WhatsApp d'UNE boutique : p/s/<id>/index.html (copie exacte de p/index.html, seuls le titre et l'aperçu changent)
et p/s/<id>/og.png (la carte « Vous devez » au nom de la boutique, montant caché : WhatsApp garde le premier aperçu
qu'il voit, un montant y serait faux dès le lendemain).

  python3 scripts/make-shop-preview.py <id> "<nom de la boutique>"

<id> = les 8 premiers caractères (hex) de l'identifiant de la boutique, comme l'app les met dans le lien.
Rien de secret ici : le jeton du client reste après « # », jamais dans l'adresse.
Il faut cairosvg (pip install cairosvg) ; police DM Sans si elle est installée, sinon celle du système.
Relancer après CHAQUE changement de p/index.html (scripts/check-payment-link.mjs le vérifie)."""
import html, re, sys, base64
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FONT = "'DM Sans Tabular', 'DM Sans', Inter, sans-serif"
MARK = ('<rect width="24" height="24" rx="6" fill="#5046E3"/><path d="M4.5 13.2h2.6c1.2 0 1.7.6 2.3 1.9.5 1.2 1.1 2.1 2 2.1 1 0 1.6-1 2.3-2.4l4.3-8.3" '
        'fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>')

def page_html(shop: str, sid: str) -> str:
    src = (ROOT / 'p/index.html').read_text()
    title = f'Votre compte chez {shop}'
    out = src.replace('<meta property="og:title" content="Votre compte, toujours à jour">',
                      f'<meta property="og:title" content="{html.escape(title, quote=True)}">')
    out = re.sub(r'<meta property="og:image" content="[^"]*">',
                 f'<meta property="og:image" content="https://patron.kolilink.com/p/s/{sid}/og.png?v=1">', out)
    assert out.count(html.escape(title, quote=True)) == 1 and f'/p/s/{sid}/og.png' in out, 'p/index.html a changé : mettre ce script à jour'
    return out

def card_svg(shop: str) -> str:
    size = 15 if len(shop) <= 22 else 13
    name = shop if len(shop) <= 27 else shop[:26].rstrip() + '…'
    initial = html.escape((shop.strip()[:1] or '?').upper())
    s = 2.6; w, h = 330, 180
    x0, y0 = (1200 - w * s) / 2, (630 - h * s) / 2
    t = lambda x, y, txt, size, wt, fill, anchor='start': (f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{wt}" fill="{fill}" '
                                                           f'text-anchor="{anchor}" font-family="{FONT}">{html.escape(txt)}</text>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#F6F4EF"/>'
            f'<g transform="translate({x0},{y0}) scale({s})">'
            f'<rect x="0" y="6" width="{w}" height="174" rx="18" fill="#1C1B1F" opacity=".05"/>'
            f'<rect x=".5" y=".5" width="{w-1}" height="173" rx="18" fill="#FFFEFB" stroke="#E5E0D6"/>'
            f'<circle cx="35" cy="35" r="17" fill="#ECE9F8"/>' + t(35, 40.5, initial, 15, 700, '#5046E3', 'middle') + t(62, 40.5, name, size, 600, '#1C1B1F') +
            f'<g transform="translate({w-40},24) scale(.9167)">{MARK}</g>' + t(18, 84, 'Vous devez', 13, 500, '#625D66') +
            '<rect x="18" y="96" width="74" height="26" rx="8" fill="#ECE9F8"/><rect x="100" y="96" width="112" height="26" rx="8" fill="#ECE9F8"/>'
            '<rect x="18" y="136" width="70" height="24" rx="12" fill="#E6F0E8"/><circle cx="31" cy="148" r="3.5" fill="#2E8B57"/>' +
            t(40, 152, 'À jour', 12, 600, '#1F5E3A') + '</g></svg>')

def main():
    if len(sys.argv) != 3 or not re.fullmatch(r'[0-9a-f]{8}', sys.argv[1]) or not sys.argv[2].strip():
        sys.exit(__doc__)
    sid, shop = sys.argv[1], sys.argv[2].strip()
    import cairosvg
    d = ROOT / 'p/s' / sid
    d.mkdir(parents=True, exist_ok=True)
    (d / 'index.html').write_text(page_html(shop, sid))
    cairosvg.svg2png(bytestring=card_svg(shop).encode(), write_to=str(d / 'og.png'))
    print(f'p/s/{sid}/ : « Votre compte chez {shop} »')

if __name__ == '__main__':
    main()
