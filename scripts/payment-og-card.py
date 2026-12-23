"""Carte d'aperçu WhatsApp du lien client (p/og.png, 1200x630).

Générique : le robot de WhatsApp ne lit pas le jeton, donc ni nom ni montant.
Lancer : python3 scripts/payment-og-card.py p/og.png  (police Inter installée)
Changer la carte = changer aussi ?v= de og:image (WhatsApp garde l'ancienne image par adresse).
"""
import sys
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
VIOLET = (80, 70, 227)
PAPER = (255, 253, 248)
INK = (28, 25, 23)
MUTED = (120, 113, 108)
BAR = (231, 226, 218)
GREEN = (22, 128, 61)
F = '/usr/share/fonts/opentype/inter/Inter-{}.otf'


def font(weight, size):
    return ImageFont.truetype(F.format(weight), size)


S = 2  # dessin à 2x puis réduit : bords nets
img = Image.new('RGB', (W * S, H * S), VIOLET)
d = ImageDraw.Draw(img)


def rr(box, r, fill):
    d.rounded_rectangle([v * S for v in box], radius=r * S, fill=fill)


def text(xy, s, f, fill, anchor='la'):
    d.text((xy[0] * S, xy[1] * S), s, font=font(f[0], f[1] * S), fill=fill, anchor=anchor)


def tick(cx, cy, fill):
    d.ellipse([(cx - 17) * S, (cy - 17) * S, (cx + 17) * S, (cy + 17) * S], fill=fill)
    d.line([((cx - 8) * S, cy * S), ((cx - 2) * S, (cy + 6) * S), ((cx + 9) * S, (cy - 7) * S)],
           fill=PAPER, width=5 * S, joint='curve')


# Le reçu : ce que le client va voir, en blanc sur le violet.
x0, y0, x1, y1 = 84, 92, 526, 538
rr((x0 + 6, y0 + 10, x1 + 6, y1 + 10), 30, (64, 55, 196))
rr((x0, y0, x1, y1), 30, PAPER)
text((x0 + 40, y0 + 42), 'Vos paiements', ('Bold', 34), INK)
rr((x0 + 40, y0 + 98, x0 + 220, y0 + 116), 9, BAR)
rows = [('Crédit', None), ('Paiement', GREEN), ('Paiement', GREEN), ('Crédit', None)]
y = y0 + 170
for label, mark in rows:
    d.line([((x0 + 40) * S, (y - 26) * S), ((x1 - 40) * S, (y - 26) * S)], fill=BAR, width=2 * S)
    if mark:
        tick(x0 + 57, y + 18, mark)
        text((x0 + 90, y), label, ('SemiBold', 30), INK)
    else:
        text((x0 + 40, y), label, ('SemiBold', 30), INK)
    rr((x1 - 170, y + 8, x1 - 40, y + 30), 11, BAR)
    y += 72

# Le message : pourquoi ouvrir.
tx = 590
text((tx, 178), 'Tout est noté.', ('Bold', 76), PAPER)
text((tx, 290), 'Vos crédits et vos paiements,', ('Medium', 38), (232, 230, 252))
text((tx, 340), 'au même endroit.', ('Medium', 38), (232, 230, 252))
bx, by = tx, 432
rr((bx, by, bx + 372, by + 76), 38, PAPER)
text((bx + 186, by + 38), 'Voir mes paiements', ('Bold', 32), VIOLET, anchor='mm')

img = img.resize((W, H), Image.LANCZOS)
img.save(sys.argv[1] if len(sys.argv) > 1 else 'og.png', optimize=True)
