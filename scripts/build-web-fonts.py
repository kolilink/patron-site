# Builds p/fonts/dm-sans-{400,500,600}.woff2 for the client page (2026-12-23).
# Natural-width digits (DM Sans's own proportional figures, so « 1 » is narrow), the same characters as before, plus
# U+202F (narrow no-break space), drawn as a thin gap between groups of three: « 1 010 160 ».
# Source: the DM Sans .ttf files (OFL), e.g. node_modules/@expo-google-fonts/dm-sans in the Patron app.
# Usage: python3 scripts/build-web-fonts.py <folder with 400Regular/ 500Medium/ 600SemiBold/>
import sys
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph
from fontTools import subset

THIN = 0.8  # the group gap, as a share of the font's own space: one clear, single gap (0.62 ran groups together)

src = sys.argv[1]
for w, d in (('400', '400Regular/DMSans_400Regular.ttf'), ('500', '500Medium/DMSans_500Medium.ttf'), ('600', '600SemiBold/DMSans_600SemiBold.ttf')):
    out = f'p/fonts/dm-sans-{w}.woff2'
    keep = set(TTFont(out).getBestCmap())  # the characters the page already had
    f = TTFont(f'{src}/{d}')
    cm = f.getBestCmap()
    if 0x202F not in cm:
        name = 'uni202F'
        f.setGlyphOrder(f.getGlyphOrder() + [name])
        f['glyf'].glyphs[name] = Glyph()
        f['hmtx'].metrics[name] = (round(f['hmtx'][cm[0x20]][0] * THIN), 0)
        for t in f['cmap'].tables:
            if t.isUnicode():
                t.cmap[0x202F] = name
        f['maxp'].numGlyphs = len(f.getGlyphOrder())
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['kern', 'liga', 'calt', 'ccmp', 'locl']
    s = subset.Subsetter(opts)
    s.populate(unicodes=keep | {0x202F})
    s.subset(f)
    f.flavor = 'woff2'
    f.save(out)
    print(out)
