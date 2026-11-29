#!/usr/bin/env python3
"""Portal icons in OpenCode's own palette, taken from anomalyco/opencode (formerly sst/opencode):
- logo-ornate-dark.svg wordmark: #4B4646 (inner/dark blocks), #B7B1B1 (outer blocks), #F1ECEC (light blocks)
- desktop theme oc-2 (dark): neutral #1f1f1f, surface #1C1C1C / raised #232323, border #282828,
  grey-1100 #161616, grey-1200 #080808, text-strong #EDEDED, text-base #A0A0A0.
Writes assets/icon-src/opencode/{id}[-foreground|-background|-monochrome].svg/png. Safe zone r = 313 px."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('bg', ROOT / 'scripts' / 'gen-icons-blackglass.py')
bg = importlib.util.module_from_spec(spec); spec.loader.exec_module(bg)
OUT = ROOT / 'assets' / 'icon-src' / 'opencode'
OUT.mkdir(parents=True, exist_ok=True)
S = bg.S
DARK, MID, LIGHT, INK = '#4B4646', '#B7B1B1', '#F1ECEC', '#0e0e0f'
ARCH, HOLE, (DX, DY, DR) = bg.ARCH, bg.HOLE, bg.DOT

def flat_bg(): return '', f'<rect width="{S}" height="{S}" fill="{INK}"/><rect width="{S}" height="{S}" fill="url(#vig)"/>', \
    '<radialGradient id="vig" cx="0.5" cy="0.35" r="0.75"><stop offset="0" stop-color="#1f1f1f"/><stop offset="1" stop-color="#1f1f1f" stop-opacity="0"/></radialGradient>'

PIXEL = [  # 7 x 9 grid: '#' outer block, 'o' opening (dark, like the logo counters), 'd' dot, '.' empty
    '.#####.',
    '#######',
    '###oo##',
    '##oooo#',
    '##oooo#',
    '##oooo#',
    '##oddo#',
    '##oddo#',
    '##oooo#',
]

def pixel_portal(cell=46):
    """The Portal drawn on a square grid with stepped corners, like the OpenCode pixel wordmark."""
    x0 = 512 - 7 * cell / 2; y0 = 512 - 9 * cell / 2
    colors = {'#': MID, 'o': DARK, 'd': LIGHT}
    out = []
    for j, row in enumerate(PIXEL):
        for i, ch in enumerate(row):
            if ch in colors:
                out.append(f'<rect x="{x0 + i * cell}" y="{y0 + j * cell}" width="{cell}" height="{cell}" fill="{colors[ch]}"/>')
    return ''.join(out)

V = []
vd, vb, vdefs = flat_bg()
V.append(dict(id='1-oc-grey', name='OpenCode grey',
    desc='Flat two-tone Portal in the OpenCode wordmark greys: a #B7B1B1 arch, a #4B4646 opening like the logo counters and a #F1ECEC dot, on near-black #0e0e0f.',
    bg=(vdefs, vb), fg_defs='', fg=f'<path d="{HOLE}" fill="{DARK}"/><path d="{ARCH}" fill="{MID}"/><circle cx="{DX}" cy="{DY}" r="{DR}" fill="{LIGHT}"/>'))
gd, gb = bg.glass_bg(top='#232323', bottom='#080808')
V.append(dict(id='2-oc-glass', name='OpenCode glass',
    desc='Black glass in the OpenCode palette (#232323 to #080808): a frosted warm-grey glass portal with a dark #4B4646 glass opening and an off-white dot.',
    bg=(gd, gb), fg_defs=bg.GLOSS_DEFS + bg.grad('ocg', '#d6d1d1', '#8f8989'),
    fg=f'<path d="{HOLE}" fill="{DARK}" fill-opacity="0.85"/>' + bg.portal('url(#ocg)', rim='#F1ECEC', rim_w=4, opacity=0.92) + bg.dot(LIGHT)))
V.append(dict(id='3-oc-pixel', name='OpenCode pixel',
    desc='The Portal redrawn on a square pixel grid, like the OpenCode pixel wordmark: #B7B1B1 blocks, a #4B4646 opening and a 2x2 #F1ECEC block as the dot, on near-black.',
    bg=(vdefs, vb), fg_defs='', fg=pixel_portal()))

def mono_for(v):
    fg = v['fg'] if v['id'] == '3-oc-pixel' else ''
    if fg:  # pixel: keep the blocks, drop the opening (transparent), all white
        return bg.svg(fg.replace(f'fill="{DARK}"', 'fill="none"').replace(f'fill="{MID}"', 'fill="#ffffff"').replace(f'fill="{LIGHT}"', 'fill="#ffffff"'))
    return bg.MONO

if __name__ == '__main__':
    for v in V:
        bdefs, bbody = v['bg']
        files = {'': bg.svg(bbody + v['fg'], bdefs + v['fg_defs']), '-foreground': bg.svg(v['fg'], v['fg_defs']),
                 '-background': bg.svg(bbody, bdefs), '-monochrome': mono_for(v)}
        for suffix, m in files.items():
            (OUT / f"{v['id']}{suffix}.svg").write_text(m); bg.render(m, OUT / f"{v['id']}{suffix}.png")
    print('wrote', OUT)
