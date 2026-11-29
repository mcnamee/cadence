"""Trace Cadence brand JPEGs to clean single-colour SVGs.
Usage: python3 -I trace_brand.py <design/brand dir> <out dir>
Requires: pip install potracer pillow
"""
import sys, os
from PIL import Image, ImageFilter
import potrace

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)

def trace(path, name, crop=None, invert=False, split_first_glyph=False):
    im = Image.open(path).convert('L')
    if crop: im = im.crop(crop)
    # upscale 2x + slight blur before threshold = smoother curves from JPEG edges
    im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
    ink = (lambda p: p > 128) if invert else (lambda p: p < 128)
    bw = im.point(lambda p: 255 if ink(p) else 0).convert('1')
    bbox = bw.getbbox()
    bw = bw.crop(bbox)
    w, h = bw.size
    data = [[bw.getpixel((x, y)) == 0 for x in range(w)] for y in range(h)]
    bmp = potrace.Bitmap(data)
    plist = bmp.trace(turdsize=20, alphamax=1.0, opticurve=True, opttolerance=0.2)
    def path_d(curve):
        s = curve.start_point
        d = [f'M{s.x:.1f},{s.y:.1f}']
        for seg in curve.segments:
            if seg.is_corner:
                d.append(f'L{seg.c.x:.1f},{seg.c.y:.1f}L{seg.end_point.x:.1f},{seg.end_point.y:.1f}')
            else:
                d.append(f'C{seg.c1.x:.1f},{seg.c1.y:.1f} {seg.c2.x:.1f},{seg.c2.y:.1f} {seg.end_point.x:.1f},{seg.end_point.y:.1f}')
        return ''.join(d) + 'Z'
    curves = list(plist)
    d_all = ''.join(path_d(c) for c in curves)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img" aria-label="Cadence">'
           f'<path fill="currentColor" fill-rule="evenodd" d="{d_all}"/></svg>\n')
    open(os.path.join(out, name), 'w').write(svg)
    print(name, 'viewBox', w, h, 'aspect', round(w / h, 2), 'curves', len(curves))
    if split_first_glyph:
        # first glyph ("C") = the outline with the smallest left edge (glyphs overlap in x because of the italic)
        def xs(c): return [c.start_point.x] + [s.end_point.x for s in c.segments]
        first = min(curves, key=lambda c: min(xs(c)))
        firsts = [first]
        gap = int(max(xs(first))) + 2
        d1 = ''.join(path_d(c) for c in firsts)
        svg1 = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {gap} {h}" role="img" aria-label="Cadence">'
                f'<path fill="currentColor" fill-rule="evenodd" d="{d1}"/></svg>\n')
        open(os.path.join(out, 'c-glyph.svg'), 'w').write(svg1)
        print('c-glyph.svg viewBox', gap, h)

trace(os.path.join(src, 'logo-long-bw.jpg'), 'cadence-wordmark.svg', crop=(0, 0, 672, 756))
trace(os.path.join(src, 'logo-short-cdnc.jpg'), 'cdnc-mark.svg', split_first_glyph=True)
