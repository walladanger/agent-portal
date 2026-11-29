#!/usr/bin/env python3
"""Round 2 Agent Portal icon concepts: six different styles and palettes (none on the app gradient).

Each concept is a solid/flat background layer plus one glyph kept inside the Android
adaptive-icon safe zone (circle r = 0.3056 x canvas, i.e. 66dp of 108dp).
Writes assets/icon-src/round2/{id}.svg, {id}-foreground.svg, {id}-background.svg and PNGs.
"""
from pathlib import Path
import cairosvg

S = 1024
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'icon-src' / 'round2'
OUT.mkdir(parents=True, exist_ok=True)

def svg(body: str, defs: str = '') -> str:
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}"><defs>{defs}</defs>{body}</svg>'

def solid(color: str) -> str:
    return f'<rect width="{S}" height="{S}" fill="{color}"/>'

CONCEPTS = [
    {
        'id': '1-monogram', 'name': 'Monogram A', 'bg': solid('#f3ead8'),
        'desc': 'A bold black geometric "A": a solid rounded triangle with an arched doorway cut in as the counter and a red-orange dot above it. Warm cream background.',
        'fg': '''<path d="M512 292 L716 690 Q724 706 706 706 L318 706 Q300 706 308 690 Z" fill="#141414" stroke="#141414" stroke-width="24" stroke-linejoin="round"/>
<path d="M452 718 V612 A60 60 0 0 1 572 612 V718 Z" fill="#f3ead8"/>
<circle cx="512" cy="488" r="38" fill="#ff4b1f"/>''',
    },
    {
        'id': '2-pulse', 'name': 'Pulse', 'bg': solid('#17181a'),
        'desc': 'Two solid nodes joined by a sharp signal pulse, electric lime on charcoal.',
        'fg': '''<circle cx="318" cy="512" r="52" fill="#c6ff3d"/>
<circle cx="706" cy="512" r="52" fill="#c6ff3d"/>
<polyline points="370,512 432,512 476,392 548,640 592,512 654,512" fill="none" stroke="#c6ff3d" stroke-width="46" stroke-linejoin="round" stroke-linecap="round"/>''',
    },
    {
        'id': '3-portal', 'name': 'Portal', 'bg': solid('#f6f1ea'),
        'desc': 'An orange arched doorway with an off-white opening set to one side, and a small orange dot stepping through. Orange on off-white.',
        'fg': '''<path d="M352 740 V470 A160 160 0 0 1 672 470 V740 Z" fill="#ff5a1f"/>
<path d="M436 740 V500 A90 90 0 0 1 616 500 V740 Z" fill="#f6f1ea"/>
<circle cx="540" cy="668" r="40" fill="#ff5a1f"/>''',
    },
    {
        'id': '4-prompt-wave', 'name': 'Prompt wave', 'bg': solid('#062a2e'),
        'desc': 'A terminal prompt where the ">" stays crisp and the "_" turns into a signal wave. Cyan on deep teal.',
        'fg': '''<polyline points="318,392 438,512 318,632" fill="none" stroke="#3de8ff" stroke-width="58" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M494 620 C 530 560, 566 560, 602 620 S 674 680, 710 620" fill="none" stroke="#3de8ff" stroke-width="50" stroke-linecap="round"/>''',
    },
    {
        'id': '5-orbit', 'name': 'Orbit relay', 'bg': solid('#e63027'),
        'desc': 'A white core with a tilted orbit ring that passes in front of it and a relay satellite on the ring. White on solid red.',
        'defs': '<clipPath id="front"><rect x="0" y="512" width="1024" height="512"/></clipPath>',
        'fg': '''<g transform="rotate(-24 512 512)">
  <ellipse cx="512" cy="512" rx="262" ry="118" fill="none" stroke="#ffffff" stroke-width="30"/>
</g>
<circle cx="512" cy="512" r="98" fill="#ffffff"/>
<g transform="rotate(-24 512 512)" clip-path="url(#front)">
  <ellipse cx="512" cy="512" rx="262" ry="118" fill="none" stroke="#e63027" stroke-width="58"/>
  <ellipse cx="512" cy="512" rx="262" ry="118" fill="none" stroke="#ffffff" stroke-width="30"/>
</g>
<circle cx="700" cy="368" r="44" fill="#ffffff" stroke="#e63027" stroke-width="16"/>''',
    },
    {
        'id': '6-iso-block', 'name': 'Iso block', 'bg': solid('#ffd23f'),
        'desc': 'A crisp isometric cube (white top, black and graphite sides) with a yellow socket cut into the top, like a plug-in module. Black, white and graphite on sunflower yellow.',
        'fg': '''<path d="M512 300 L694 405 L512 510 L330 405 Z" fill="#ffffff"/>
<path d="M330 405 L512 510 L512 722 L330 617 Z" fill="#141414"/>
<path d="M512 510 L694 405 L694 617 L512 722 Z" fill="#3b3b3b"/>
<path d="M512 352 L604 405 L512 458 L420 405 Z" fill="#ffd23f"/>
<path d="M420 405 L512 458 L512 480 L420 427 Z" fill="#c99b10"/>''',
    },
]

def render(markup: str, path: Path, size: int = S):
    cairosvg.svg2png(bytestring=markup.encode(), write_to=str(path), output_width=size, output_height=size)

if __name__ == '__main__':
    for c in CONCEPTS:
        defs = c.get('defs', '')
        full = svg(c['bg'] + c['fg'], defs)
        fg = svg(c['fg'], defs)
        bg = svg(c['bg'])
        for name, markup in ((c['id'], full), (f"{c['id']}-foreground", fg), (f"{c['id']}-background", bg)):
            (OUT / f'{name}.svg').write_text(markup)
            render(markup, OUT / f'{name}.png')
    print('wrote', OUT)
