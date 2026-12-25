"""The app's fonts. Newsreader: the official variable fonts, cut down to the letters, weights and sizes Ọrọ̀ uses.

    python3 tools/make_fonts.py <folder with Newsreader[opsz,wght].woff2 and Newsreader-Italic[opsz,wght].woff2>

The originals are Production Type's own (github.com/productiontype/Newsreader, SIL Open Font License 1.1, kept in
assets/fonts/LICENSE-newsreader.txt). Needs fontTools and brotli. Writes assets/fonts/newsreader-*.woff2, which build.py
puts inside the app, so nothing is fetched. Upright: every optical size, so small headings are sturdy and big figures
fine. Italic: one size, for the small lines it sets.

Instrument Sans (already in assets/fonts) has no ọ, ẹ or ṣ, so the app's own name was borrowing letters from another font.
They're added here from its own o, e, s and full stop. Running this again leaves it as it is."""
import copy, sys, pathlib, unicodedata
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphComponent
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools import subset
from fontTools.varLib import instancer

DOT_BELOW = 0x323
# Yoruba letters the original leaves out: each is built like the letter beside it, with that letter's accent swapped
NEW = {0x1E63: (0x219, 'dotbelowcomb'), 0x1E62: (0x218, 'dotbelowcomb'), 0x1F9: (0x144, 'gravecomb'), 0x1F8: (0x143, 'gravecomb.case')}   # ṣ like ș, Ṣ like Ș, ǹ like ń, Ǹ like Ń
# Latin with every European and Vietnamese accent (ẹ ọ ṣ among them), tone marks and dots that sit on any letter, figures, money signs
LETTERS = [*range(0x20, 0x7F), *range(0xA0, 0x180), 0x192, 0x1F8, 0x1F9, *range(0x218, 0x21C), 0x2BC, 0x2C6, 0x2C7, *range(0x2D8, 0x2DE), *range(0x300, 0x305), *range(0x306, 0x30D), DOT_BELOW,
           0x1E62, 0x1E63, 0x1E9E, *range(0x1EA0, 0x1EFA), 0x2010, 0x2013, 0x2014, *range(0x2018, 0x201F), 0x2020, 0x2021, 0x2022, 0x2026, 0x2030, 0x2032, 0x2033, 0x2039, 0x203A, 0x2044, 0x20A6, 0x20AC, 0x2122, 0x2212, 0x2248, 0x2260, 0x2264, 0x2265]
FILES = [('Newsreader[opsz,wght].woff2', {'wght': (500, 700), 'opsz': (14, 72)}, 'newsreader-latin-opsz-wght-normal'),
         ('Newsreader-Italic[opsz,wght].woff2', {'wght': 400, 'opsz': 18}, 'newsreader-latin-400-italic')]


def works_like(font, new, old, code):
    """The new letter takes the old one's width, and its spacing beside other letters."""
    font['hmtx'][new] = font['hmtx'][old]
    widths = font['HVAR'].table.AdvWidthMap.mapping
    widths[new] = widths[old]
    font['GDEF'].table.GlyphClassDef.classDefs[new] = 1
    for table in font['cmap'].tables: table.cmap[code] = new
    for lookup in font['GPOS'].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            sub = getattr(sub, 'ExtSubTable', sub)
            if sub.LookupType != 2: continue
            first = old in sub.Coverage.glyphs
            if sub.Format == 1:   # pairs listed one by one
                for pairs in sub.PairSet:
                    for rec in [x for x in pairs.PairValueRecord if x.SecondGlyph == old]:
                        same = copy.deepcopy(rec); same.SecondGlyph = new; pairs.PairValueRecord.append(same)
                if first: sub.PairSet.append(copy.deepcopy(sub.PairSet[sub.Coverage.glyphs.index(old)]))
            else:
                for kinds in (sub.ClassDef1.classDefs, sub.ClassDef2.classDefs):
                    if old in kinds: kinds[new] = kinds[old]
            if first: sub.Coverage.glyphs.append(new)


def missing_letters(font):
    """Safari shows a letter the font lacks in another font altogether, so ṣ and ǹ need characters of their own."""
    cmap, glyf, gvar = font.getBestCmap(), font['glyf'], font['gvar'].variations
    for code, (like, accent) in NEW.items():
        old, new = cmap[like], f'uni{code:04X}'
        glyf[new] = copy.deepcopy(glyf[old])   # also adds it to the end of the glyph order
        glyf[new].components[1].glyphName = accent
        gvar[new] = copy.deepcopy(gvar[old])
        works_like(font, new, old, code)
    font.getReverseGlyphMap(rebuild=True)


def dotted_letters(font):
    """ọ ẹ ṣ and their capitals for Instrument Sans: the plain letter with the font's full stop centered below it, at every weight."""
    cmap, glyf, gvar = font.getBestCmap(), font['glyf'], font['gvar'].variations
    light, bold = (instancer.instantiateVariableFont(copy.deepcopy(font), {'wght': w})['glyf'] for w in (400, 700))
    middle = lambda shapes, glyph: (shapes[glyph].xMin + shapes[glyph].xMax) / 2
    at = lambda shapes, glyph, gap: (round(middle(shapes, glyph) - middle(shapes, 'period')), -gap - shapes['period'].yMax)
    for letter in 'ọẹṣỌẸṢ':
        code, old, new = ord(letter), cmap[ord(unicodedata.normalize('NFD', letter)[0])], f'uni{ord(letter):04X}'
        x, y = at(light, old, 68); x2, y2 = at(bold, old, 60)
        parts = []
        for glyph, dx, dy in ((old, 0, 0), ('period', x, y)):
            part = GlyphComponent(); part.glyphName, part.x, part.y, part.flags = glyph, dx, dy, 0x204 if glyph == old else 0x4
            parts.append(part)
        glyf[new] = Glyph(); glyf[new].numberOfContours, glyf[new].components = -1, parts
        gvar[new] = [TupleVariation({'wght': (0.0, 1.0, 1.0)}, [(0, 0), (x2 - x, y2 - y), *gvar[old][0].coordinates[-4:]])]
        works_like(font, new, old, code)
        glyf[new].recalcBounds(glyf)
        for lookup in font['GPOS'].table.LookupList.Lookup:   # a tone mark sits where it does on the plain letter
            for sub in lookup.SubTable:
                sub = getattr(sub, 'ExtSubTable', sub)
                if sub.LookupType != 4: continue
                sub.BaseArray.BaseRecord.append(copy.deepcopy(sub.BaseArray.BaseRecord[sub.BaseCoverage.glyphs.index(old)]))
                sub.BaseCoverage.glyphs.append(new); sub.BaseArray.BaseCount += 1
    font.getReverseGlyphMap(rebuild=True)


def tone_marks_everywhere(font):
    """The original places a typed tone mark on o and e, but not on ọ and ẹ or on any capital, so the marks of Ọrọ̀ or
    Ọ̀ṣun would drift. Capitals get the places they keep for the font's own capital marks; each dotted letter then gets its plain letter's."""
    cmap, order = font.getBestCmap(), font.getGlyphID
    split = {cmap[c]: unicodedata.normalize('NFD', chr(c)) for c in cmap}
    dotted = [(glyph, cmap[ord(d[0])]) for glyph, d in split.items() if len(d) == 2 and ord(d[1]) == DOT_BELOW and ord(d[0]) in cmap]
    for lookup in font['GPOS'].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            sub = getattr(sub, 'ExtSubTable', sub)
            if sub.LookupType != 4: continue
            kind = {mark: rec.Class for mark, rec in zip(sub.MarkCoverage.glyphs, sub.MarkArray.MarkRecord)}
            places = dict(zip(sub.BaseCoverage.glyphs, sub.BaseArray.BaseRecord))
            typed, capital = kind['gravecomb'], kind['gravecomb.case']
            for rec in places.values(): rec.BaseAnchor[typed] = rec.BaseAnchor[typed] or rec.BaseAnchor[capital]
            for glyph, plain in dotted: places.setdefault(glyph, places[plain])
            sub.BaseCoverage.glyphs = sorted(places, key=order)
            sub.BaseArray.BaseRecord = [places[g] for g in sub.BaseCoverage.glyphs]
            sub.BaseArray.BaseCount = len(places)


def main():
    src, out = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'fonts'
    for name, axes, to in FILES:
        font = TTFont(src / name, recalcTimestamp=False)
        missing_letters(font)
        tone_marks_everywhere(font)
        font = instancer.instantiateVariableFont(font, axes)
        opt = subset.Options()
        opt.layout_features, opt.name_IDs, opt.notdef_outline, opt.hinting = ['ccmp', 'locl', 'mark', 'mkmk', 'kern', 'liga', 'pnum', 'tnum', 'rvrn'], ['*'], True, False
        cut = subset.Subsetter(opt)
        cut.populate(unicodes=LETTERS)
        cut.subset(font)
        font.flavor = 'woff2'
        font.save(out / f'{to}.woff2')
        print(to, (out / f'{to}.woff2').stat().st_size, 'bytes,', len(font.getBestCmap()), 'letters')
    sans = out / 'instrument-sans-latin-wght-normal.woff2'
    font = TTFont(sans, recalcTimestamp=False)
    if ord('ọ') not in font.getBestCmap():
        dotted_letters(font)
        font.save(sans)
    print(sans.stem, sans.stat().st_size, 'bytes,', len(font.getBestCmap()), 'letters')


if __name__ == '__main__': main()
