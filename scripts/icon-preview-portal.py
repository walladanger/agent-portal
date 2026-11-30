#!/usr/bin/env python3
"""Round 2 previews: icon2-N.png (rounded tile) and a labeled sheet portal-options.png."""
import importlib.util, math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('r2', ROOT / 'scripts' / 'gen-icons-portal.py')
r2 = importlib.util.module_from_spec(spec); spec.loader.exec_module(r2)
SRC = ROOT / 'assets' / 'icon-src' / 'portal'
OUT = Path('/workspace/agentlink-shots')

def tile(im, radius=0.225):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.size[0]-1, im.size[1]-1], radius=int(im.size[0]*radius), fill=255)
    o = Image.new('RGBA', im.size, (0, 0, 0, 0)); o.paste(im, (0, 0), m); return o

def circle(im):
    s = im.size[0]; i = s // 6
    c = im.crop((i, i, s-i, s-i)).resize((s, s), Image.LANCZOS)
    m = Image.new('L', (s, s), 0); ImageDraw.Draw(m).ellipse([0, 0, s-1, s-1], fill=255)
    o = Image.new('RGBA', (s, s), (0, 0, 0, 0)); o.paste(c, (0, 0), m); return o

def safe_radius(fg_png):
    a = Image.open(fg_png).split()[-1]; px = a.load(); w, h = a.size
    return max((math.hypot(x-512, y-512) for y in range(0, h, 2) for x in range(0, w, 2) if px[x, y] > 20), default=0)

f = lambda size, bold=True: ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/DejaVuSans{'-Bold' if bold else ''}.ttf", size)
W, H = 5*560 + 80, 2*720 + 60
sheet = Image.new('RGBA', (W, H), (40, 40, 44, 255)); d = ImageDraw.Draw(sheet)
for n, c in enumerate([dict(id=v[0], name=v[1]) for v in r2.V]):
    full = Image.open(SRC / f"{c['id']}.png").convert('RGBA')
    t = tile(full); t.save(OUT / f'portal-{n+1}.png')
    print(c['id'], 'glyph radius', round(safe_radius(SRC / f"{c['id']}-foreground.png")), '(limit 313)')
    x0 = 40 + (n % 5) * 560; y0 = 30 + (n // 5) * 720
    sheet.alpha_composite(t.resize((440, 440), Image.LANCZOS), (x0 + 30, y0))
    d.text((x0 + 30, y0 + 458), f"{n+1} · {c['name']}", font=f(40), fill=(245, 245, 245, 255))
    cx = x0 + 30
    for size in (160, 96, 48):
        sheet.alpha_composite(circle(full).resize((size, size), Image.LANCZOS), (cx, y0 + 520 + (160 - size)))
        cx += size + 30
sheet.convert('RGB').save(OUT / 'portal-options.png')
print('ok')
