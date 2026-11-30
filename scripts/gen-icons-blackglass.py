#!/usr/bin/env python3
"""'Black glass' Portal icon set. For each variation writes, in assets/icon-src/blackglass/:
  {id}.svg/png (full icon), {id}-foreground.svg/png, {id}-background.svg/png (Android adaptive layers)
  and {id}-monochrome.svg/png (single-color themed icon). Glyph stays inside r = 313 px (66dp of 108dp)."""
from pathlib import Path
import cairosvg

S = 1024
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'icon-src' / 'blackglass'
OUT.mkdir(parents=True, exist_ok=True)
ORANGE, CREAM = '#ff5a1f', '#f6f1ea'

# Portal 6 geometry (refined): arch with an offset opening (evenodd hole) and a dot.
# One contour (outer arch, across the right foot, up and over the opening, across the left foot) so rims never cross the doorway.
ARCH = 'M352 724 V458 A160 160 0 0 1 672 458 V724 H612 V472 A84 84 0 0 0 444 472 V724 Z'
HOLE = 'M444 724 V472 A84 84 0 0 1 612 472 V724 Z'
DOT = (528, 652, 38)

def svg(body, defs=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}"><defs>{defs}</defs>{body}</svg>'

def glass_bg(top='#1d1d22', bottom='#040405', glow=None, haze=0.0):
    """Glossy black glass tile: vertical depth, top specular bloom, a soft diagonal sheen, optional accent glow."""
    defs = f'''<linearGradient id="bgD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/><stop offset="1" stop-color="{bottom}"/></linearGradient>
<radialGradient id="bgSpec" cx="0.5" cy="0.02" r="0.62"><stop offset="0" stop-color="#ffffff" stop-opacity="0.20"/><stop offset="0.6" stop-color="#ffffff" stop-opacity="0.04"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
<linearGradient id="bgSheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0.30" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.42" stop-color="#ffffff" stop-opacity="0.07"/><stop offset="0.52" stop-color="#ffffff" stop-opacity="0"/></linearGradient>'''
    body = f'<rect width="{S}" height="{S}" fill="url(#bgD)"/>'
    if glow:
        defs += f'<radialGradient id="bgGlow" cx="0.5" cy="0.74" r="0.48"><stop offset="0" stop-color="{glow}" stop-opacity="0.42"/><stop offset="1" stop-color="{glow}" stop-opacity="0"/></radialGradient>'
        body += f'<rect width="{S}" height="{S}" fill="url(#bgGlow)"/>'
    if haze:
        body += f'<rect width="{S}" height="{S}" fill="#9aa0aa" fill-opacity="{haze}"/>'
    body += f'<rect width="{S}" height="{S}" fill="url(#bgSheen)"/><rect width="{S}" height="{S}" fill="url(#bgSpec)"/>'
    return defs, body

GLOSS_DEFS = '''<clipPath id="portalClip"><path d="''' + ARCH + '''" clip-rule="evenodd" fill-rule="evenodd"/></clipPath>
<linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.55"/><stop offset="0.38" stop-color="#ffffff" stop-opacity="0.10"/><stop offset="0.39" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
<radialGradient id="dotGloss" cx="0.38" cy="0.3" r="0.6"><stop offset="0" stop-color="#ffffff" stop-opacity="0.75"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>'''

def portal(fill, rim=None, rim_w=0, gloss=True, opacity=1.0):
    s = f'<path d="{ARCH}" fill-rule="evenodd" fill="{fill}" fill-opacity="{opacity}"'
    s += f' stroke="{rim}" stroke-width="{rim_w}" stroke-linejoin="round"/>' if rim else '/>'
    if gloss:
        s += f'<rect x="330" y="280" width="364" height="460" fill="url(#gloss)" clip-path="url(#portalClip)"/>'
    return s

def dot(fill, gloss=True, r=DOT[2]):
    cx, cy, _ = DOT
    s = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}"/>'
    if gloss: s += f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="url(#dotGloss)"/>'
    return s

def grad(id_, a, b, x2='0', y2='1'):
    return f'<linearGradient id="{id_}" x1="0" y1="0" x2="{x2}" y2="{y2}"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'

V = []
def add(vid, name, desc, bg, fg_defs, fg_body):
    V.append(dict(id=vid, name=name, desc=desc, bg=bg, fg_defs=fg_defs, fg=fg_body))

add('1-frosted', 'Frosted', 'Black glass tile with a frosted, semi-clear white portal and a glossy white dot.',
    glass_bg(), GLOSS_DEFS + grad('frost', '#ffffff', '#c9ccd3'),
    portal('url(#frost)', rim='#ffffff', rim_w=6, opacity=0.78) + dot('#ffffff'))
add('2-orange-glass', 'Orange glass', 'Black glass tile with a glossy Portal 6 orange glass portal glowing from below, and an off-white dot.',
    glass_bg(glow=ORANGE), GLOSS_DEFS + grad('og', '#ff7a45', '#d8440f'),
    portal('url(#og)') + dot(CREAM))
add('3-off-white', 'Off-white', 'Black glass tile with a solid off-white portal under a top gloss band, and an orange dot.',
    glass_bg(), GLOSS_DEFS + grad('cr', '#fbf8f3', '#e4dccf'),
    portal('url(#cr)') + dot(ORANGE))
add('4-smoked', 'Smoked', 'Smoked grey glass tile, with the portal etched in as darker glass with a light rim, and a frosted dot.',
    glass_bg(top='#3a3a40', bottom='#141417', haze=0.04), GLOSS_DEFS + grad('sm', '#101013', '#2a2a30'),
    portal('url(#sm)', rim='#cfd2d8', rim_w=14, opacity=0.92) + dot('#e8e9ec'))
add('5-orange-rim', 'Orange rim', 'All black: a black glass portal outlined with a thin Portal 6 orange rim, and a glowing orange dot.',
    glass_bg(), GLOSS_DEFS + grad('bk', '#26262b', '#060607'),
    portal('url(#bk)', rim=ORANGE, rim_w=14) + dot(ORANGE))
add('6-ember-door', 'Ember door', 'Off-white glass portal whose opening glows orange from inside, like light through a door.',
    glass_bg(), GLOSS_DEFS + grad('cr2', '#fbf8f3', '#ddd3c4') +
    '<radialGradient id="ember" cx="0.5" cy="0.8" r="0.75"><stop offset="0" stop-color="#ffb070"/><stop offset="0.5" stop-color="#ff5a1f"/><stop offset="1" stop-color="#7a2206"/></radialGradient>',
    f'<path d="{HOLE}" fill="url(#ember)"/>' + portal('url(#cr2)') + dot(CREAM))
add('7-chrome', 'Chrome', 'Black glass tile with a polished silver portal (a mirror band across the arch) and an orange dot.',
    glass_bg(), GLOSS_DEFS +
    '<linearGradient id="chr" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#f4f5f7"/><stop offset="0.45" stop-color="#9ea3ab"/><stop offset="0.5" stop-color="#e9ebee"/><stop offset="1" stop-color="#5d626a"/></linearGradient>',
    portal('url(#chr)', gloss=False) + dot(ORANGE))
add('8-orange-tile', 'Orange tile', 'Orange glass tile (Portal 6 inverted into glass) with a frosted off-white portal and dot, under a black-glass gloss.',
    ('''<linearGradient id="bgO" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a45"/><stop offset="1" stop-color="#b8360a"/></linearGradient>
<radialGradient id="bgSpec" cx="0.5" cy="0.02" r="0.62"><stop offset="0" stop-color="#ffffff" stop-opacity="0.30"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>''',
     f'<rect width="{S}" height="{S}" fill="url(#bgO)"/><rect width="{S}" height="{S}" fill="url(#bgSpec)"/>'),
    GLOSS_DEFS, portal(CREAM, opacity=0.95) + dot(CREAM))

MONO = svg(f'<path d="{ARCH}" fill-rule="evenodd" fill="#ffffff"/><circle cx="{DOT[0]}" cy="{DOT[1]}" r="{DOT[2]}" fill="#ffffff"/>')

def render(m, p): cairosvg.svg2png(bytestring=m.encode(), write_to=str(p), output_width=S, output_height=S)

if __name__ == '__main__':
    for v in V:
        bdefs, bbody = v['bg']
        files = {
            '': svg(bbody + v['fg'], bdefs + v['fg_defs']),
            '-foreground': svg(v['fg'], v['fg_defs']),
            '-background': svg(bbody, bdefs),
            '-monochrome': MONO,
        }
        for suffix, m in files.items():
            (OUT / f"{v['id']}{suffix}.svg").write_text(m); render(m, OUT / f"{v['id']}{suffix}.png")
    print('wrote', OUT)
