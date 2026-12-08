"""Regenerate the outlined startup wordmark (requires fonttools)."""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

root = Path(__file__).resolve().parents[2]
font = instantiateVariableFont(
    TTFont(root / 'assets/branding/fonts/Outfit-Variable.ttf'), {'wght': 800}
)
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
names = [cmap[ord(char)] for char in 'DucklingPOS']
bounds = []
for name in names:
    pen = BoundsPen(glyphs)
    glyphs[name].draw(pen)
    bounds.append(pen.bounds)
top, bottom = max(b[3] for b in bounds) + 20, min(b[1] for b in bounds) - 20
scale, x, paths = .1, 0, []
for text, color in [('Duckling', '#193f28'), ('POS', '#b76a06')]:
    for char in text:
        name = cmap[ord(char)]
        pen = SVGPathPen(glyphs)
        glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x * scale, top * scale)))
        paths.append(f'<path fill="{color}" d="{pen.getCommands()}"/>')
        x += font['hmtx'][name][0]
    x += 65
width, height = (x - 65) * scale, (top - bottom) * scale
svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:g} {height:g}">' + ''.join(paths) + '</svg>\n'
(root / 'assets/branding/wordmark.svg').write_text(svg, encoding='utf-8')
print(f'Wordmark: {width:g} × {height:g}, Outfit ExtraBold outlined.')
