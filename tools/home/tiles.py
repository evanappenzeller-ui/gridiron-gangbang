"""Home's tile art (Dec 2 2026, the console dashboard: Evan, "Console dashboard (PlayStation 5, Xbox, Netflix)").

For every game in js/views/games.js GAMES, from its cover (its `art`, the owner's case art) this writes into img/games/tiles/:
  <stem>-v<n>.webp     456 x 608 (3:4), the game's tile and the hero's cover: the cover scaled to cover the tile (Lanczos)
                       and cropped, centred across and from the top down, so the title stays (a taller cover, Return Man's
                       and Keepfall's, loses only its foot); WebP q80, at most 75 KB.
  <stem>-bg-v<n>.webp  400 x 225, the hero's backdrop, blurred here so no phone pays for a blur: the cover scaled to 400
                       wide, blurred (Gaussian 14), a band of it from 28% down, brightness x0.62, saturation x1.1; WebP
                       q70, at most 4 KB. It is stretched over the hero card and washed over the top of Home behind
                       white text, so it must be dark, soft and carry no lettering.
The covers are no longer shown on Home; they stay as the record (and for phones still on an older build).
A changed tile or backdrop gets a new version number (`v` in TILES below, and the game's `tile` / `bg` in GAMES): the
service worker answers pictures from its cache first.

Usage: python3 tools/home/tiles.py                  write the files
       python3 tools/home/tiles.py --check          dimensions, budgets, that each is still its cover's picture, and that
                                                    every GAMES tile and bg is one of these
       python3 tools/home/tiles.py --sheet=<png>    also (with --check: only) a contact sheet of what is on disk, to look at
"""
import re
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageStat

ROOT = Path(__file__).resolve().parents[2]
GAMES_JS = ROOT / 'js/views/games.js'
OUT = 'img/games/tiles'

TILE = (456, 608)           # 3:4; the largest it is drawn is the hero's cover, 156 x 208 CSS px (x3 on a phone: 468 x 624)
BG = (400, 225)
TILE_MAX = 75_000           # bytes (the map's and the spec's KB are thousands)
BG_MAX = 4_000
TILE_Q, BG_Q = 80, 70
Q_FLOOR = 70                # a picture over its budget steps down a point at a time, never below this
BAND = .28                  # the backdrop's band starts this far down the cover
BLUR, DIM, SAT = 14, .62, 1.1
# What --check holds a file on disk to. LUMA_PEAK: no pixel of a backdrop brighter than the dimming leaves (255 x .62 = 158,
# and room for the codec), so the hero's white text keeps its contrast under the scrim. DRIFT: the most a file may differ
# (the mean, out of 255) from its picture made afresh from today's cover. The codec's own loss runs to 5.4 on a tile
# (Rivals' foil) and 1.4 on a backdrop; another crop is 17 and up on a tile and 4.7 and up on a backdrop (Keepfall's, nearly
# one colour), another cover 57 and 18.
LUMA_PEAK = 176
DRIFT = {'tile': 8, 'bg': 3}

# Game id -> its files. stem: the file's name (17-0's is seventeen, as its cover's); v: the version (1 unless given);
# ax, ay: where the tile's crop sits in what the scaled cover has to spare (0 = left / top, 1 = right / foot; .5 across
# and 0 down unless a cover's title needs otherwise: none does, Dec 2 2026); band: the backdrop's own start, for a cover
# whose lettering would read through the usual band (none does). A new game on Home needs its line here.
TILES = {
    'puzzles': {'stem': 'puzzles'},
    'dynasty': {'stem': 'dynasty'},
    '17-0': {'stem': 'seventeen'},
    'drill': {'stem': 'drill'},
    'kick': {'stem': 'kick'},
    'return': {'stem': 'return'},
    'blitz': {'stem': 'blitz'},     # (q79: at q80 its tile is 75,816 bytes)
    'keep': {'stem': 'keep'},
    'media': {'stem': 'media'},
}

def paths(t):
    v = t.get('v', 1)
    return f"{OUT}/{t['stem']}-v{v}.webp", f"{OUT}/{t['stem']}-bg-v{v}.webp"

def games():
    """GAMES as games.js has it, in its order: [{id, art, tile?, bg?, ...}], the quoted fields of each entry."""
    src = GAMES_JS.read_text(encoding='utf-8')
    m = re.search(r'export const GAMES = \[(.*?)\n\];', src, re.S)
    if not m:
        sys.exit('tiles.py: no GAMES list in js/views/games.js')
    # (its comments quote Evan, apostrophes and all: they go first, so only the entries' own strings are read)
    body = '\n'.join(l for l in m.group(1).splitlines() if not l.lstrip().startswith('//'))
    out = [{k: v for k, _, v in re.findall(r"(\w+):\s*(['\"])(.*?)\2", e)} for e in re.findall(r'\{[^{}]*\}', body, re.S)]
    out = [g for g in out if 'id' in g]
    if not out:
        sys.exit('tiles.py: GAMES has no entries this tool can read')
    return out

def cover_of(g):
    return Image.open(ROOT / g['art']).convert('RGB')

def tile_of(cover, t):
    w, h = cover.size
    s = max(TILE[0] / w, TILE[1] / h)
    sw, sh = max(TILE[0], round(w * s)), max(TILE[1], round(h * s))
    im = cover.resize((sw, sh), Image.LANCZOS)
    x = round((sw - TILE[0]) * t.get('ax', .5))
    y = round((sh - TILE[1]) * t.get('ay', 0))
    return im.crop((x, y, x + TILE[0], y + TILE[1]))

def bg_of(cover, t):
    w, h = cover.size
    sh = max(BG[1], round(h * BG[0] / w))
    # blurred whole, then cut: the band's edges take in what lies beyond them, not a smear of their own edge
    im = cover.resize((BG[0], sh), Image.LANCZOS).filter(ImageFilter.GaussianBlur(BLUR))
    y = min(round(sh * t.get('band', BAND)), sh - BG[1])
    im = im.crop((0, y, BG[0], y + BG[1]))
    im = ImageEnhance.Brightness(im).enhance(DIM)
    return ImageEnhance.Color(im).enhance(SAT)

def save(im, rel, q, cap):
    """Written at q; a picture over its budget there steps down to fit (said, so the step is seen)."""
    f = ROOT / rel
    while True:
        im.save(f, 'WEBP', quality=q, method=6)
        n = f.stat().st_size
        if n <= cap or q <= Q_FLOOR:
            break
        q -= 1
    print(f'wrote {rel}  {im.size[0]} x {im.size[1]}  {n} bytes  q{q}' + ('' if n <= cap else f'  OVER {cap}'))
    return n <= cap

def build():
    (ROOT / OUT).mkdir(parents=True, exist_ok=True)
    ok = True
    for g in games():
        t = TILES.get(g['id'])
        if not t:
            sys.exit(f"tiles.py: {g['id']} is in GAMES but has no line in TILES")
        cover = cover_of(g)
        tp, bp = paths(t)
        ok = save(tile_of(cover, t), tp, TILE_Q, TILE_MAX) and ok
        ok = save(bg_of(cover, t), bp, BG_Q, BG_MAX) and ok
    return 0 if ok else 1

def luma(im):
    return im.convert('RGB').convert('L', matrix=(.2126, .7152, .0722, 0))

def drift(a, b):
    return sum(ImageStat.Stat(ImageChops.difference(a.convert('RGB'), b.convert('RGB'))).mean) / 3

def check():
    bad = []
    seen = []
    listed = 0
    gs = games()
    for g in gs:
        t = TILES.get(g['id'])
        if not t:
            bad.append(f"{g['id']}: in GAMES but no line in TILES")
            continue
        cover = cover_of(g) if (ROOT / g.get('art', '')).is_file() else None
        if not cover:
            bad.append(f"{g['id']}: its cover {g.get('art')} is missing")
        want = dict(zip(('tile', 'bg'), paths(t)))
        for field, size, cap, make in (('tile', TILE, TILE_MAX, tile_of), ('bg', BG, BG_MAX, bg_of)):
            p = want[field]
            if field in g:
                listed += 1
                if g[field] != p:
                    bad.append(f"{g['id']}: GAMES {field} is {g[field]}, this tool writes {p}")
                    p = g[field]
            f = ROOT / p
            if not f.is_file():
                bad.append(f'{p}: missing')
                continue
            seen.append(f)
            im = Image.open(f)
            n = f.stat().st_size
            note = ''
            if im.format != 'WEBP':
                bad.append(f'{p}: {im.format}, not WebP')
            if im.size != size:
                bad.append(f'{p}: {im.size[0]} x {im.size[1]}, not {size[0]} x {size[1]}')
            elif cover:
                d = drift(im, make(cover, t))
                note += f'  drift {d:.1f}'
                if d > DRIFT[field]:
                    bad.append(f"{p}: not {g['art']}'s picture any more (drift {d:.1f}): build it again under a new version")
            if n > cap:
                bad.append(f'{p}: {n} bytes, over {cap}')
            if field == 'bg':
                l = luma(im)
                mean, peak = ImageStat.Stat(l).mean[0], l.getextrema()[1]
                note += f'  luma {mean:.0f} mean, {peak} peak'
                if peak > LUMA_PEAK:
                    bad.append(f'{p}: too bright for a backdrop (a pixel at {peak}, over {LUMA_PEAK})')
            print(f'{p}  {im.size[0]} x {im.size[1]}  {n} bytes{note}')
    fields = 2 * sum(1 for g in gs if g['id'] in TILES)
    if listed == 0:
        print('GAMES has no tile / bg fields yet: checked by the stems')
    elif listed < fields:
        bad.append(f'GAMES names {listed} of its {fields} tile / bg fields')
    extra = set(TILES) - {g['id'] for g in gs}
    if extra:
        bad.append('in TILES but not in GAMES: ' + ', '.join(sorted(extra)))
    print(f'{len(seen)} files, {sum(f.stat().st_size for f in seen)} bytes')
    for b in bad:
        print('FAIL', b)
    print('tiles: ' + (f'{len(bad)} FAILED' if bad else 'ok'))
    return 1 if bad else 0

def sheet(out):
    """What is on disk, side by side: each tile at full size over its backdrop, on the dashboard's dark."""
    ts = [TILES[g['id']] for g in games() if g['id'] in TILES]
    pad = 12
    bh = round(BG[1] * TILE[0] / BG[0])
    im = Image.new('RGB', (pad + len(ts) * (TILE[0] + pad), pad * 3 + TILE[1] + bh), (11, 15, 20))
    for i, t in enumerate(ts):
        tp, bp = paths(t)
        x = pad + i * (TILE[0] + pad)
        if (ROOT / tp).is_file():
            im.paste(Image.open(ROOT / tp).convert('RGB'), (x, pad))
        if (ROOT / bp).is_file():
            im.paste(Image.open(ROOT / bp).convert('RGB').resize((TILE[0], bh), Image.BICUBIC), (x, pad * 2 + TILE[1]))
    im.save(out)
    print('sheet', out, f'{im.size[0]} x {im.size[1]}')

def main(argv):
    out = next((a.split('=', 1)[1] for a in argv if a.startswith('--sheet=')), None)
    if [a for a in argv if a != '--check' and not a.startswith('--sheet=')]:
        sys.exit(__doc__)
    code = check() if '--check' in argv else build()
    if out:
        sheet(out)
    sys.exit(code)

if __name__ == '__main__':
    main(sys.argv[1:])
