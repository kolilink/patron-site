"""Carte d'aperçu WhatsApp de la page d'accueil (invite/og.png, 1200x630).

Même allure que la page : encre de nuit, un seul violet, la promesse.
Lancer : python3 scripts/invite-og-card.py invite/og.png
Police : DM Sans 600 (p/fonts/dm-sans-600.woff2, décompressée par fontTools + brotli).
Changer la carte = changer aussi ?v= de og:image (WhatsApp garde l'ancienne image par adresse).
"""
import io
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H, S = 1200, 630, 2  # dessin à 2x puis réduit : bords nets

BG = (12, 11, 16)
INK = (244, 242, 236)
SUB = (160, 158, 160)
VIOLET = (173, 168, 247)
FILL = (80, 70, 227)

BRAND = 'Patron'
TAGLINE = '3 heures de plus'
SUB_LINES = ['chaque mois pour penser plus grand', 'et faire grandir votre commerce.']


def dm_sans(size):
    f = TTFont(ROOT / 'p/fonts/dm-sans-600.woff2')
    f.flavor = None
    buf = io.BytesIO()
    f.save(buf)
    buf.seek(0)
    return ImageFont.truetype(buf, size * S)


img = Image.new('RGB', (W * S, H * S), BG)

# La lueur violette en haut à droite, comme sur la page.
glow = Image.new('L', (W * S, H * S), 0)
ImageDraw.Draw(glow).ellipse([700 * S, -420 * S, 1500 * S, 330 * S], fill=120)
glow = glow.filter(ImageFilter.GaussianBlur(160 * S))
img.paste(Image.new('RGB', img.size, (90, 81, 232)), (0, 0), glow)

d = ImageDraw.Draw(img)
X = 88

# La marque.
d.rounded_rectangle([X * S, 72 * S, (X + 56) * S, 128 * S], radius=13 * S, fill=FILL)
pts = [(30, 76), (52, 76), (66, 76), (70, 86), (78, 100), (86, 116), (96, 124), (108, 112), (124, 94), (140, 66), (157, 40)]
k = 56 / 180
d.line([((X + px * k) * S, (72 + py * k) * S) for px, py in pts], fill=(255, 255, 255), width=round(13 * k * S), joint='curve')
d.text(((X + 76) * S, 100 * S), BRAND, font=dm_sans(36), fill=INK, anchor='lm')

# La promesse.
big = dm_sans(104)
d.text((X * S, 300 * S), TAGLINE, font=big, fill=VIOLET, anchor='ls')
# L'horloge : un quart rempli.
tw = big.getlength(TAGLINE) / S
cx, cy, r = X + tw + 62, 266, 38
d.ellipse([(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S], outline=VIOLET, width=9 * S)
d.pieslice([(cx - r + 4) * S, (cy - r + 4) * S, (cx + r - 4) * S, (cy + r - 4) * S], -90, 0, fill=VIOLET)
d.line([(cx * S, cy * S), ((cx + r - 12) * S, cy * S)], fill=INK, width=9 * S)

mid = dm_sans(54)
for i, line in enumerate(SUB_LINES):
    d.text((X * S, (390 + i * 70) * S), line, font=mid, fill=INK, anchor='ls')

d.text((X * S, 560 * S), 'Gratuit  ·  iPhone et Android', font=dm_sans(28), fill=SUB, anchor='ls')

out = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / 'invite/og.png')
img.resize((W, H), Image.LANCZOS).save(out, optimize=True)
print('ok', out)
