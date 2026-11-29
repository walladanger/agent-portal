#!/usr/bin/env python3
"""Generates Agent Portal icon concepts (SVG sources + PNGs).

Each concept = background layer (deep base + soft indigo/violet glow, full bleed)
and foreground layer (one glyph inside the Android adaptive-icon safe zone: a
circle of radius ~0.305 x canvas, i.e. 66dp of 108dp). Run: python3 scripts/gen-icons.py
"""
from pathlib import Path
import cairosvg

S = 1024
C = S / 2
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'icon-src'
OUT.mkdir(parents=True, exist_ok=True)

BG = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">
  <defs>
    <linearGradient id="base" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#0b0a2a"/>
      <stop offset="0.55" stop-color="#121038"/>
      <stop offset="1" stop-color="#1a1446"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.86" cy="0.92" r="0.78">
      <stop offset="0" stop-color="#6d5cff" stop-opacity="0.78"/>
      <stop offset="0.45" stop-color="#5b4be0" stop-opacity="0.32"/>
      <stop offset="1" stop-color="#6d5cff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="rim" cx="0.12" cy="0.08" r="0.55">
      <stop offset="0" stop-color="#a78bfa" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#a78bfa" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="{S}" height="{S}" fill="url(#base)"/>
  <rect width="{S}" height="{S}" fill="url(#glow)"/>
  <rect width="{S}" height="{S}" fill="url(#rim)"/>
</svg>'''

INK = '''<linearGradient id="ink" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#c9bfff"/>
    </linearGradient>'''


def fg(body: str, defs: str = '') -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">
  <defs>
    {INK}
    {defs}
  </defs>
  {body}
</svg>'''


# A: two interlocking chain links (the "link"), diagonal, with the top link crossing over.
link = lambda x: f'<rect x="{x}" y="-78" width="250" height="156" rx="78" fill="none" stroke="url(#ink)" stroke-width="58"/>'
A = fg(f'''<g transform="translate({C} {C}) rotate(-45) scale(1.14)">
    {link(-215)}
    {link(-35)}
    <g clip-path="url(#over)">{link(-215)}</g>
  </g>''', defs='<clipPath id="over"><rect x="-10" y="-120" width="90" height="120"/></clipPath>')

# B: phone and desktop joined by an arc with a bright node.
B = fg(f'''<g fill="none" stroke="url(#ink)" stroke-linecap="round" stroke-linejoin="round">
    <rect x="300" y="470" width="150" height="250" rx="34" stroke-width="40"/>
    <rect x="520" y="500" width="230" height="160" rx="26" stroke-width="40"/>
    <path d="M590 735 H680" stroke-width="40"/>
    <path d="M375 440 C 400 300, 620 300, 635 470" stroke-width="36"/>
  </g>
  <circle cx="503" cy="335" r="34" fill="#ffffff"/>
  <circle cx="503" cy="335" r="62" fill="#ffffff" fill-opacity="0.18"/>''')

# C: a chat bubble with a four-point spark cut in.
spark = 'M512 400 C 524 470, 542 488, 612 500 C 542 512, 524 530, 512 600 C 500 530, 482 512, 412 500 C 482 488, 500 470, 512 400 Z'
C_ = fg(f'''<g transform="translate(512 512) scale(0.94) translate(-512 -512)"><path d="M512 270 C 668 270, 760 360, 760 490 C 760 620, 668 710, 512 710 C 474 710, 440 705, 410 695 L 318 748 C 304 756, 290 744, 296 729 L 322 660 C 286 618, 264 558, 264 490 C 264 360, 356 270, 512 270 Z" fill="url(#ink)"/>
  <path d="{spark}" fill="#2a1f86"/></g>''')

CONCEPTS = {'A': A, 'B': B, 'C': C_}


def png(svg: str, path: Path, size: int = S):
    cairosvg.svg2png(bytestring=svg.encode(), write_to=str(path), output_width=size, output_height=size)


def composite(fg_svg: str) -> str:
    inner_fg = fg_svg.split('>', 1)[1].rsplit('</svg>', 1)[0]
    inner_bg = BG.split('>', 1)[1].rsplit('</svg>', 1)[0]
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">{inner_bg}{inner_fg}</svg>'


def mono(fg_svg: str) -> str:
    # Themed (monochrome) icon: same glyph, solid white; the spark cut-out in C stays transparent.
    return fg_svg.replace('url(#ink)', '#ffffff').replace('fill="#2a1f86"', 'fill="#000000" style="mix-blend-mode:normal"').replace('fill="#ffffff" fill-opacity="0.18"', 'fill="none"')


if __name__ == '__main__':
    (OUT / 'background.svg').write_text(BG)
    png(BG, OUT / 'background.png')
    for key, svg in CONCEPTS.items():
        (OUT / f'concept-{key}-foreground.svg').write_text(svg)
        full = composite(svg)
        (OUT / f'concept-{key}.svg').write_text(full)
        png(svg, OUT / f'concept-{key}-foreground.png')
        png(full, OUT / f'concept-{key}.png')
    print('wrote', OUT)
