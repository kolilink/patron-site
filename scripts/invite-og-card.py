"""Carte d'aperçu WhatsApp de la page d'accueil (invite/og.png, 1200x630).

Même allure que la page : fond plein, texte clair, la promesse. Aucun effet.
Lancer : python3 scripts/invite-og-card.py invite/og.png
Police : DM Sans 600 (p/fonts/dm-sans-600.woff2, décompressée par fontTools + brotli).
Changer la carte = changer aussi ?v= de og:image (WhatsApp garde l'ancienne image par adresse).
"""
import io
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H, S = 1200, 630, 2  # dessin à 2x puis réduit : bords nets

BG = (12, 11, 16)
INK = (244, 242, 236)
SUB = (160, 158, 160)

BRAND = 'Patron'
TAGLINE = '17 minutes de plus'
SUB_LINES = ['chaque jour pour penser plus grand', 'et faire grandir votre commerce.']


def dm_sans(size):
    f = TTFont(ROOT / 'p/fonts/dm-sans-600.woff2')
    f.flavor = None
    buf = io.BytesIO()
    f.save(buf)
    buf.seek(0)
    return ImageFont.truetype(buf, size * S)


img = Image.new('RGB', (W * S, H * S), BG)

d = ImageDraw.Draw(img)
X = 88

# La marque : la vraie icône de l'app.
icon = Image.open(ROOT / 'assets/patron-icon-180.png').convert('RGBA').resize((56 * S, 56 * S), Image.LANCZOS)
mask = Image.new('L', icon.size, 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, icon.size[0] - 1, icon.size[1] - 1], radius=13 * S, fill=255)
img.paste(icon, (X * S, 72 * S), mask)
d.text(((X + 76) * S, 100 * S), BRAND, font=dm_sans(36), fill=INK, anchor='lm')

# La promesse.
big = dm_sans(104)
# Le « 1 » a une marge à gauche dans la police : on l'aligne à l'encre, pas à la boîte.
mid = dm_sans(54)
shift = big.getmask(TAGLINE).getbbox()[0] - mid.getmask(SUB_LINES[0]).getbbox()[0]
# Les chiffres de DM Sans sont tous aussi larges : sans resserrer, « 17 » se lit « 1 7 ».
tight = big.getlength('1') - 0.2 * 104 * S if TAGLINE.startswith('1') else 0
if tight:
    d.text((X * S - shift, 300 * S), '1', font=big, fill=INK, anchor='ls')
    d.text((X * S - shift + tight, 300 * S), TAGLINE[1:], font=big, fill=INK, anchor='ls')
else:
    d.text((X * S - shift, 300 * S), TAGLINE, font=big, fill=INK, anchor='ls')
for i, line in enumerate(SUB_LINES):
    d.text((X * S, (390 + i * 70) * S), line, font=mid, fill=INK, anchor='ls')

d.text((X * S, 560 * S), 'Gratuit  ·  iPhone et Android', font=dm_sans(28), fill=SUB, anchor='ls')

out = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / 'invite/og.png')
img.resize((W, H), Image.LANCZOS).save(out, optimize=True)
print('ok', out)
