#!/usr/bin/env python3
"""Black glass previews: blackglass-N.png and a numbered sheet (0 = Portal 6 for comparison) with 160/96/48 circles."""
import importlib.util, math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('bg', ROOT / 'scripts' / 'gen-icons-blackglass.py')
bg = importlib.util.module_from_spec(spec); spec.loader.exec_module(bg)
SRC = ROOT / 'assets' / 'icon-src'
OUT = Path('/workspace/agentlink-shots')

def tile(im, radius=0.225):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.size[0]-1, im.size[1]-1], radius=int(im.size[0]*radius), fill=255)
    o = Image.new('RGBA', im.size, (0, 0, 0, 0)); o.paste(im, (0, 0), m); return o

def circle(im):
    s = im.size[0]; i = s // 6
    c = im.crop((i, i, s-i, s-i)).resize((s, s), Image.LANCZOS)
    m = Image.new('L', (s, s), 0); ImageDraw.Draw(m).ellipse([0, 0, s-1, s-1], fill=255)
    o = Image.new('RGBA', (s, s), (0, 0, 0, 0)); o.paste(c, (0, 0), m); return o

def glyph_radius(p):
    a = Image.open(p).split()[-1]; px = a.load()
    return max((math.hypot(x-512, y-512) for y in range(0, 1024, 2) for x in range(0, 1024, 2) if px[x, y] > 20), default=0)

items = [('0', 'Portal 6 (current pick)', SRC / 'portal' / '6-inverted.png')]
for n, v in enumerate(bg.V, 1):
    items.append((str(n), v['name'], SRC / 'blackglass' / f"{v['id']}.png"))
    print(v['id'], 'glyph radius', round(glyph_radius(SRC / 'blackglass' / f"{v['id']}-foreground.png")), '(limit 313)')

f = lambda size: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', size)
cols = 3; rows = math.ceil(len(items) / cols)
sheet = Image.new('RGBA', (cols*560 + 80, rows*720 + 40), (58, 58, 64, 255)); d = ImageDraw.Draw(sheet)
for k, (num, name, path) in enumerate(items):
    full = Image.open(path).convert('RGBA'); t = tile(full)
    if num != '0': t.save(OUT / f'blackglass-{num}.png')
    x0 = 40 + (k % cols) * 560; y0 = 30 + (k // cols) * 720
    sheet.alpha_composite(t.resize((440, 440), Image.LANCZOS), (x0 + 30, y0))
    d.text((x0 + 30, y0 + 458), f'{num} · {name}', font=f(38), fill=(245, 245, 245, 255))
    cx = x0 + 30
    for size in (160, 96, 48):
        sheet.alpha_composite(circle(full).resize((size, size), Image.LANCZOS), (cx, y0 + 520 + (160 - size)))
        cx += size + 30
sheet.convert('RGB').save(OUT / 'blackglass-options.png')
mono = Image.open(SRC / 'blackglass' / '1-frosted-monochrome.png').convert('RGBA')
print('ok')
