#!/usr/bin/env python3
"""Builds rounded-square previews (icon-A/B/C.png) and a side-by-side sheet with small sizes and safe zone."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

SRC = Path(__file__).resolve().parent.parent / 'assets' / 'icon-src'
OUT = Path('/workspace/agentlink-shots')
S = 1024

def squircle(im: Image.Image, radius=0.225) -> Image.Image:
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, im.size[0] - 1, im.size[1] - 1], radius=int(im.size[0] * radius), fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), mask); return out

def circle(im: Image.Image) -> Image.Image:
    # Android launcher circle mask on the 108dp canvas shows the inner 72dp (2/3).
    s = im.size[0]; inset = s // 6
    crop = im.crop((inset, inset, s - inset, s - inset)).resize((s, s), Image.LANCZOS)
    mask = Image.new('L', (s, s), 0); ImageDraw.Draw(mask).ellipse([0, 0, s - 1, s - 1], fill=255)
    out = Image.new('RGBA', (s, s), (0, 0, 0, 0)); out.paste(crop, (0, 0), mask); return out

try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 44)
    small = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 26)
except OSError:
    font = small = ImageFont.load_default()

names = {'A': 'A · Link loop', 'B': 'B · Phone ↔ desktop', 'C': 'C · Chat spark'}
sheet = Image.new('RGBA', (3 * 600 + 80, 1000), (12, 11, 30, 255))
d = ImageDraw.Draw(sheet)
for i, k in enumerate('ABC'):
    full = Image.open(SRC / f'concept-{k}.png').convert('RGBA')
    sq = squircle(full); sq.save(OUT / f'icon-{k}.png')
    x0 = 40 + i * 600
    sheet.alpha_composite(sq.resize((520, 520), Image.LANCZOS), (x0 + 20, 40))
    d.text((x0 + 20, 590), names[k], font=font, fill=(236, 233, 255, 255))
    # adaptive circle mask + small sizes
    cx = x0 + 20
    for size in (192, 96, 48):
        c = circle(full).resize((size, size), Image.LANCZOS)
        sheet.alpha_composite(c, (cx, 670 + (192 - size)))
        cx += size + 28
    d.text((x0 + 20, 890), 'adaptive circle · 192 / 96 / 48 px', font=small, fill=(170, 165, 210, 255))
sheet.convert('RGB').save(OUT / 'icon-options.png')
print('ok')
