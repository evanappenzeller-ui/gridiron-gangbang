"""Blitz Breakout's sceneries from Evan's panoramas (Dec 1 2026, "Use these for the background scenery").

Writes img/blitz/scenes/<id>-v1.webp from his full-size panoramas (2172 x 724). Where the runner's feet go in each, and the
order they come in, is core/blitz.js SCENES. The smaller pictures he sent (a sheet of six sports-bar strips, 1536 x 1024,
and a 3 x 3 sheet of nine scenes) are too small to fill a phone's screen and are not used; a full-size one slots in
by adding it here and a line in SCENES. A changed picture gets a new version number.
Usage: python3 tools/blitz/scenes.py <locker.png> <practice.png> <stadium.png> <bar.png> <strip.png> <desert.png> <beach.png>
"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
IDS = ['locker', 'practice', 'stadium', 'bar', 'strip', 'desert', 'beach']

def main(paths):
    if len(paths) != len(IDS):
        sys.exit(__doc__)
    for sid, src in zip(IDS, paths):
        im = Image.open(src).convert('RGB')
        out = ROOT / 'img/blitz/scenes' / f'{sid}-v1.webp'
        im.save(out, 'WEBP', quality=86, method=6)
        print('wrote', out.relative_to(ROOT), im.size, out.stat().st_size, 'bytes')

if __name__ == '__main__':
    main(sys.argv[1:])
