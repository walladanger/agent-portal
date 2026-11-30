#!/usr/bin/env python3
"""Flat BG4 icon, plus one tinted variant per color scheme.

A flat tile, a flat portal outline and a flat dot — no specular highlight,
no inner glow, no glass shading. Writes to assets/icon-src/schemes/:
  {id}.svg/png, {id}-foreground, {id}-background, {id}-monochrome,
  {id}-color (single-color glyph), plus 48 px previews and a safe-zone report.

Colors must stay in sync with lib/backgrounds/schemes.ts.
"""
from pathlib import Path
import math
import shutil
import cairosvg
from PIL import Image

S = 1024
SAFE_R = 313  # 66 dp of 108 dp on a 1024 canvas
CX = CY = S // 2
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'icon-src' / 'schemes'
OUT.mkdir(parents=True, exist_ok=True)
IMAGES = Path(__file__).resolve().parent.parent / 'assets' / 'images'

# Portal 6 geometry: single-contour arch so rims never cross the doorway.
ARCH = 'M352 724 V458 A160 160 0 0 1 672 458 V724 H612 V472 A84 84 0 0 0 444 472 V724 Z'
DOT = (528, 652, 42)  # slightly larger than the original 38 so it holds at 48 px
RIM_W = 18
DOT_FILL = '#ececec'

# Keep in sync with lib/backgrounds/schemes.ts (paletteFromHighlight).
SCHEMES = {
    'red':    dict(accent='#ff3b3b', mid='#5c1515', base='#1a0909', tile='#2e0b0b'),
    'portal': dict(accent='#ff7a45', mid='#5c2c19', base='#1a0e0a', tile='#2e160c'),
    'yellow': dict(accent='#ffd24a', mid='#5c4b1a', base='#1a160a', tile='#2e260d'),
    'green':  dict(accent='#6ee7b7', mid='#1a5c42', base='#0a1a14', tile='#122e23'),
    'blue':   dict(accent='#7fb0ff', mid='#1a335c', base='#0a101a', tile='#121d2e'),
    'purple': dict(accent='#b4acff', mid='#201a5c', base='#0b0a1a', tile='#15122e'),
    'grey':   dict(accent='#d5d8de', mid='#363738', base='#141414', tile='#272829'),
}

def svg(body, defs=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}"><defs>{defs}</defs>{body}</svg>'

def tile_body(tile):
    return f'<rect width="{S}" height="{S}" fill="{tile}"/>'

def portal_outline(accent):
    """Flat stroked arch + flat dot. No fill, gloss, or inner shading."""
    cx, cy, r = DOT
    return (
        f'<path d="{ARCH}" fill="none" stroke="{accent}" stroke-width="{RIM_W}" '
        f'stroke-linejoin="round" stroke-linecap="round"/>'
        f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{DOT_FILL}"/>'
    )

def glyph(color):
    """Single-color filled arch + dot (themed / monochrome glyph)."""
    cx, cy, r = DOT
    return (
        f'<path d="{ARCH}" fill-rule="evenodd" fill="{color}"/>'
        f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{color}"/>'
    )

def render(mark, path, size=S):
    cairosvg.svg2png(bytestring=mark.encode(), write_to=str(path), output_width=size, output_height=size)

def safe_ok(png_path):
    """Every non-transparent pixel of the foreground must sit inside r = SAFE_R."""
    im = Image.open(png_path).convert('RGBA')
    px = im.load()
    outside = 0
    farthest = 0
    for y in range(S):
        for x in range(S):
            if px[x, y][3] < 16:
                continue
            d = math.hypot(x + 0.5 - CX, y + 0.5 - CY)
            if d > farthest:
                farthest = d
            if d > SAFE_R + 0.5:
                outside += 1
    return outside, farthest

def assert_flat(png_path, expected, tol=2):
    """The icon tile must be a single flat color (no sheen or gradient)."""
    im = Image.open(png_path).convert('RGB')
    # Sample the four corners and the center-top field, well outside the glyph.
    samples = [(32, 32), (S - 33, 32), (32, S - 33), (S - 33, S - 33), (S // 2, 80), (80, S // 2)]
    er, eg, eb = (int(expected[1:3], 16), int(expected[3:5], 16), int(expected[5:7], 16))
    for x, y in samples:
        r, g, b = im.getpixel((x, y))
        if max(abs(r - er), abs(g - eg), abs(b - eb)) > tol:
            raise SystemExit(f'{png_path.name} is not flat at {(x, y)}: got {(r,g,b)} expected {expected}')

if __name__ == '__main__':
    report = []
    for sid, sch in SCHEMES.items():
        accent, tile = sch['accent'], sch['tile']
        full = svg(tile_body(tile) + portal_outline(accent))
        fg = svg(portal_outline(accent))
        bg = svg(tile_body(tile))
        files = {
            '': full,
            '-foreground': fg,
            '-background': bg,
            '-monochrome': svg(glyph('#ffffff')),
            '-color': svg(glyph(accent)),
        }
        for suffix, mark in files.items():
            (OUT / f'{sid}{suffix}.svg').write_text(mark)
            render(mark, OUT / f'{sid}{suffix}.png')
        render(full, OUT / f'{sid}-48.png', 48)
        assert_flat(OUT / f'{sid}.png', tile)
        assert_flat(OUT / f'{sid}-background.png', tile)
        outside, farthest = safe_ok(OUT / f'{sid}-foreground.png')
        report.append((sid, outside, farthest))
        print(f'{sid}: safe-zone outside={outside} farthest={farthest:.1f} (limit {SAFE_R})')
        if outside:
            raise SystemExit(f'{sid} fails the adaptive safe-zone check')

    # Ship the flat grey BG4 as the default launcher / adaptive / themed / splash / favicon.
    # Portal orange is an activity-alias used only when "Match app icon to color" is on.
    shutil.copyfile(OUT / 'grey.png', IMAGES / 'icon.png')
    shutil.copyfile(OUT / 'grey-foreground.png', IMAGES / 'adaptive-icon.png')
    shutil.copyfile(OUT / 'grey-background.png', IMAGES / 'adaptive-icon-background.png')
    shutil.copyfile(OUT / 'grey-monochrome.png', IMAGES / 'adaptive-icon-monochrome.png')
    shutil.copyfile(OUT / 'grey.png', IMAGES / 'splash-icon.png')
    render(svg(tile_body(SCHEMES['grey']['tile']) + portal_outline(SCHEMES['grey']['accent'])), IMAGES / 'favicon.png', 48)
    print('shipped grey default icon to', IMAGES)
    print('wrote', OUT)
