#!/usr/bin/env python3
"""Refined BG4 (Smoked) icon, plus one tinted variant per color scheme.

Softer tile shading than the original BG4, a stronger portal rim so the glyph
still reads at 48 px, and a faint accent glow at the foot of the tile so the
icon and the in-app gradient share a color. Writes to assets/icon-src/schemes/:
  {id}.svg/png, {id}-foreground, {id}-background, {id}-monochrome,
  plus 48 px previews and a safe-zone report.

Colors must stay in sync with lib/backgrounds/schemes.ts.
"""
from pathlib import Path
import math
import cairosvg
from PIL import Image, ImageChops, ImageDraw, ImageFont

S = 1024
SAFE_R = 313  # 66 dp of 108 dp on a 1024 canvas
CX = CY = S // 2
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'icon-src' / 'schemes'
OUT.mkdir(parents=True, exist_ok=True)
IMAGES = Path(__file__).resolve().parent.parent / 'assets' / 'images'

# Portal 6 geometry: single-contour arch so rims never cross the doorway.
ARCH = 'M352 724 V458 A160 160 0 0 1 672 458 V724 H612 V472 A84 84 0 0 0 444 472 V724 Z'
DOT = (528, 652, 42)  # slightly larger than the original 38 so it holds at 48 px
# Stronger rim than original BG4's 14 px.
RIM_W = 18

# Keep in sync with lib/backgrounds/schemes.ts
SCHEMES = {
    'portal': dict(accent='#ff5a1f', mid='#4a1f0e', base='#1a0c08', rim='#ff7a45', tile_top='#2c221f', tile_bot='#120a08'),
    'ember':  dict(accent='#c2410c', mid='#3a1408', base='#140805', rim='#e05a28', tile_top='#2a1c18', tile_bot='#0e0706'),
    'blue':   dict(accent='#3b82f6', mid='#0c1f45', base='#040d20', rim='#7fb0ff', tile_top='#1a2433', tile_bot='#070b14'),
    'purple': dict(accent='#8f82ff', mid='#1a1446', base='#0b0a2a', rim='#b4acff', tile_top='#222033', tile_bot='#0a0a18'),
    'green':  dict(accent='#34d399', mid='#0d2a18', base='#05140c', rim='#6ee7b7', tile_top='#1a2a22', tile_bot='#07140c'),
    'grey':   dict(accent='#c8cbd0', mid='#2a2a30', base='#121214', rim='#d5d8de', tile_top='#2c2c30', tile_bot='#18181b'),
}

def svg(body, defs=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}"><defs>{defs}</defs>{body}</svg>'

def glass_defs(scheme):
    # Softer vertical shading than original BG4 (#3a3a40 → #141417): the two stops sit closer.
    # Weaker sheen/specular so the gradient is less pronounced. A tight accent glow at the
    # bottom matches the in-app "brightest at the bottom" backdrop.
    top, bot, accent = scheme['tile_top'], scheme['tile_bot'], scheme['accent']
    return f'''
<linearGradient id="bgD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/><stop offset="1" stop-color="{bot}"/></linearGradient>
<radialGradient id="bgSpec" cx="0.5" cy="0.04" r="0.55"><stop offset="0" stop-color="#ffffff" stop-opacity="0.10"/><stop offset="0.55" stop-color="#ffffff" stop-opacity="0.02"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
<linearGradient id="bgSheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0.34" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.46" stop-color="#ffffff" stop-opacity="0.035"/><stop offset="0.56" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
<radialGradient id="bgGlow" cx="0.5" cy="0.92" r="0.55"><stop offset="0" stop-color="{accent}" stop-opacity="0.38"/><stop offset="0.55" stop-color="{accent}" stop-opacity="0.10"/><stop offset="1" stop-color="{accent}" stop-opacity="0"/></radialGradient>
<clipPath id="portalClip"><path d="{ARCH}" clip-rule="evenodd" fill-rule="evenodd"/></clipPath>
<linearGradient id="etch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141416"/><stop offset="1" stop-color="#0a0a0c"/></linearGradient>
<linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.32"/><stop offset="0.34" stop-color="#ffffff" stop-opacity="0.06"/><stop offset="0.36" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
<radialGradient id="dotGloss" cx="0.38" cy="0.3" r="0.6"><stop offset="0" stop-color="#ffffff" stop-opacity="0.7"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
'''

def tile_body():
    return f'''<rect width="{S}" height="{S}" fill="url(#bgD)"/>
<rect width="{S}" height="{S}" fill="url(#bgGlow)"/>
<rect width="{S}" height="{S}" fill="url(#bgSheen)"/>
<rect width="{S}" height="{S}" fill="url(#bgSpec)"/>'''

def portal(rim, rim_w=RIM_W):
    cx, cy, r = DOT
    return f'''<path d="{ARCH}" fill-rule="evenodd" fill="url(#etch)" stroke="{rim}" stroke-width="{rim_w}" stroke-linejoin="round"/>
<rect x="330" y="280" width="364" height="460" fill="url(#gloss)" clip-path="url(#portalClip)"/>
<circle cx="{cx}" cy="{cy}" r="{r}" fill="#ececec"/>
<circle cx="{cx}" cy="{cy}" r="{r}" fill="url(#dotGloss)"/>'''

def mono():
    cx, cy, r = DOT
    return svg(f'<path d="{ARCH}" fill-rule="evenodd" fill="#ffffff"/><circle cx="{cx}" cy="{cy}" r="{r}" fill="#ffffff"/>')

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

if __name__ == '__main__':
    report = []
    for sid, sch in SCHEMES.items():
        defs = glass_defs(sch)
        full = svg(tile_body() + portal(sch['rim']), defs)
        fg = svg(portal(sch['rim']), defs)
        bg = svg(tile_body(), defs)
        files = {'': full, '-foreground': fg, '-background': bg, '-monochrome': mono()}
        for suffix, mark in files.items():
            (OUT / f'{sid}{suffix}.svg').write_text(mark)
            render(mark, OUT / f'{sid}{suffix}.png')
        # 48 px readability proof (full icon, as a launcher would draw it)
        render(full, OUT / f'{sid}-48.png', 48)
        outside, farthest = safe_ok(OUT / f'{sid}-foreground.png')
        report.append((sid, outside, farthest))
        print(f'{sid}: safe-zone outside={outside} farthest={farthest:.1f} (limit {SAFE_R})')
        if outside:
            raise SystemExit(f'{sid} fails the adaptive safe-zone check')

    # Ship the default (Portal) as the main launcher / adaptive / splash / favicon.
    import shutil
    shutil.copyfile(OUT / 'portal.png', IMAGES / 'icon.png')
    shutil.copyfile(OUT / 'portal-foreground.png', IMAGES / 'adaptive-icon.png')
    shutil.copyfile(OUT / 'portal-background.png', IMAGES / 'adaptive-icon-background.png')
    shutil.copyfile(OUT / 'portal-monochrome.png', IMAGES / 'adaptive-icon-monochrome.png')
    shutil.copyfile(OUT / 'portal.png', IMAGES / 'splash-icon.png')
    render(svg(tile_body() + portal(SCHEMES['portal']['rim']), glass_defs(SCHEMES['portal'])), IMAGES / 'favicon.png', 48)
    print('shipped portal icon to', IMAGES)
    print('wrote', OUT)
