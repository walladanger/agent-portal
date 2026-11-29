#!/usr/bin/env python3
"""Portal icon variations (round-2 concept 3). Writes assets/icon-src/portal/{id}[-foreground|-background].svg/png.
Glyphs stay inside the adaptive-icon safe zone (r = 0.3056 x 1024 = 313 px)."""
from pathlib import Path
import cairosvg

S = 1024
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'icon-src' / 'portal'
OUT.mkdir(parents=True, exist_ok=True)
ORANGE, CREAM, INK, CHAR = '#ff5a1f', '#f6f1ea', '#141414', '#17171a'

def svg(body): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">{body}</svg>'
def solid(c): return f'<rect width="{S}" height="{S}" fill="{c}"/>'
def arch(x1, x2, cy, bottom, fill='none', extra=''):
    r = (x2 - x1) / 2
    return f'<path d="M{x1} {bottom} V{cy} A{r} {r} 0 0 1 {x2} {cy} V{bottom} Z" fill="{fill}" {extra}/>'
def arch_line(x1, x2, cy, bottom, color, w):
    r = (x2 - x1) / 2
    return f'<path d="M{x1} {bottom} V{cy} A{r} {r} 0 0 1 {x2} {cy} V{bottom}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round"/>'
def dot(cx, cy, r, c, ring=None, rw=0):
    s = f' stroke="{ring}" stroke-width="{rw}"' if ring else ''
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{c}"{s}/>'
def portal(arch_c, hole_c, dot_c):
    """Original geometry (round 2, concept 3)."""
    return arch(352, 672, 470, 740, arch_c) + arch(436, 616, 500, 740, hole_c) + dot(540, 668, 40, dot_c)
def refined(arch_c, hole_c, dot_c):
    """Optically centred (the glyph's visual mass sits on the canvas centre), even 86-96 px walls, dot centred in the opening."""
    return arch(352, 672, 458, 724, arch_c) + arch(444, 612, 472, 724, hole_c) + dot(528, 652, 38, dot_c)

V = [
    ('1-original', 'Original', 'Round-2 concept 3 as it was: orange arch, opening set to the right, orange dot inside, on off-white.', CREAM, portal(ORANGE, CREAM, ORANGE)),
    ('2-refined', 'Refined', 'Same idea with better balance: the glyph is optically centred, the walls are more even and the dot sits centred in the opening.', CREAM, refined(ORANGE, CREAM, ORANGE)),
    ('3-chunky', 'Chunky', 'Heavier arch with a narrow opening and a bigger dot. The boldest at 48 px.', CREAM,
        arch(332, 692, 466, 730, ORANGE) + arch(468, 616, 500, 730, CREAM) + dot(542, 664, 42, ORANGE)),
    ('4-line', 'Line', 'Thin, elegant outline arch with an inner arch outline offset to the right and a solid dot.', CREAM,
        arch_line(362, 662, 470, 724, ORANGE, 34) + arch_line(452, 602, 506, 724, ORANGE, 26) + '<path d="M330 724 H694" stroke="#ff5a1f" stroke-width="26" stroke-linecap="round"/>' + dot(527, 646, 36, ORANGE)),
    ('5-mid-step', 'Mid-step', 'Refined arch with the dot caught halfway through the doorway edge, outlined in off-white so it reads as stepping out.', CREAM,
        refined(ORANGE, CREAM, ORANGE).rsplit('<circle', 1)[0] + dot(446, 640, 44, ORANGE, CREAM, 16)),
    ('6-inverted', 'Inverted', 'Off-white portal and dot on solid orange.', ORANGE, refined(CREAM, ORANGE, CREAM)),
    ('7-dark', 'Dark', 'Orange portal on charcoal; the opening is cut through to the dark background.', CHAR, refined(ORANGE, CHAR, ORANGE)),
    ('8-black-dot', 'Black dot', 'Two-tone: orange arch with a black dot, on off-white.', CREAM, refined(ORANGE, CREAM, INK)),
    ('9-rounded-square', 'Rounded square', 'The doorway as a soft rounded-square frame instead of an arch, with the same offset opening and dot.', CREAM,
        '<rect x="342" y="302" width="340" height="422" rx="110" fill="#ff5a1f"/><path d="M436 724 V470 Q436 396 510 396 H544 Q618 396 618 470 V724 Z" fill="#f6f1ea"/><rect x="330" y="700" width="364" height="24" fill="#f6f1ea"/>' + dot(527, 646, 38, ORANGE)),
    ('10-nested', 'Nested', 'Two nested arches, orange outside and black inside, with the dot in the innermost opening.', CREAM,
        arch(340, 684, 456, 724, ORANGE) + arch(410, 650, 480, 724, CREAM) + arch(450, 630, 498, 724, INK) + arch(500, 620, 520, 724, CREAM) + dot(560, 664, 30, ORANGE)),
]

def render(m, p): cairosvg.svg2png(bytestring=m.encode(), write_to=str(p), output_width=S, output_height=S)

if __name__ == '__main__':
    for vid, name, desc, bg, fg in V:
        for suffix, m in (('', svg(solid(bg) + fg)), ('-foreground', svg(fg)), ('-background', svg(solid(bg)))):
            (OUT / f'{vid}{suffix}.svg').write_text(m); render(m, OUT / f'{vid}{suffix}.png')
    print('wrote', OUT)
