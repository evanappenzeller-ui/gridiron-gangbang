"""Blitz Breakout's case from Evan's art (Dec 1 2026, his picture of the case: tools/blitz/src/case-source.png).

Cuts the front cover, the back cover and the disc out of the photo and writes them under img/games/:
  blitz-cover-v2.webp  808 x 1040, the front un-warped (the photo leans: its left edge goes out toward the foot); the
                       shelf shows its middle 0.67 (the whole title), up close all of it.
  blitz-back-v1.webp   808 x 1202 (the printed back's slot on the shelf, 0.672): the back un-warped to the full width,
                       the room above and below a gradient out of its own edge colours, darkening away; more below,
                       since up close (0.777) the slot keeps the top and loses the foot.
  blitz-disc-v2.webp   706 x 706, round, its middle hole see-through.
The booklet inside the lid is our own (tools/blitz/case-art.cjs), not the pamphlet in the photo.
A changed cut gets a new version number (and its paths in views/games.js and sw.js).
Usage: python3 tools/blitz/case_crop.py
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'tools/blitz/src/case-source.png'
OUT = ROOT / 'img/games'
V = {'cover': 'v2', 'back': 'v1', 'disc': 'v2'}

# The art's corners in the photo (UL, LL, LR, UR: PIL's QUAD order), a pixel or two inside the case's rails and the
# clear edge's highlight (measured: the green rails' inner lines, fitted; the slanted edges from where the rails end).
FRONT = [(97, 29), (78, 576), (508, 573.5), (508, 26.5)]
BACK = [(563, 27), (569, 577.5), (1036, 575), (1015, 25.6)]
# The disc: its rim's circle, and the hole in its middle (its own centre, a little off the rim's).
DISC_C, DISC_R = (1283, 307), 218
HOLE_C, HOLE_R = (1285, 309), 34


def unwarp(src, quad, size):
    flat = [c for p in quad for c in p]
    return src.transform(size, Image.QUAD, flat, resample=Image.BICUBIC)


def sharpen(im):
    return im.filter(ImageFilter.UnsharpMask(radius=1.4, percent=60, threshold=2))


def cover(src):
    # 2x the photo's own pixels, then down to the case's size: the bicubic warp at 2x keeps the edges cleaner
    w = round((508 - 87.5) * 2); h = round(w / 0.777)
    im = unwarp(src, FRONT, (w, h)).resize((808, 1040), Image.LANCZOS)
    return sharpen(im)


def back(src):
    W, H = 808, 1202
    art = unwarp(src, BACK, (920, 1102)).resize((W, round(W * 1102 / 920)), Image.LANCZOS)
    art = sharpen(art)
    top = 64
    bottom = H - top - art.height
    canvas = Image.new('RGB', (W, H), (10, 16, 40))
    canvas.paste(art, (0, top))

    def fill(row, height, down):
        # a gradient out of the art's own edge (its colours across, blurred), darkening away from the art
        edge = row.resize((W, 1), Image.BOX).filter(ImageFilter.GaussianBlur(20)).resize((W, height), Image.NEAREST)
        dark = Image.new('RGB', (W, height), (6, 10, 26))
        ramp = Image.linear_gradient('L').resize((W, height))
        if not down:
            ramp = ramp.transpose(Image.FLIP_TOP_BOTTOM)
        return Image.composite(dark, edge, ramp)

    canvas.paste(fill(art.crop((0, 0, W, 4)), top, False), (0, 0))
    canvas.paste(fill(art.crop((0, art.height - 4, W, art.height)), bottom, True), (0, top + art.height))
    # soften the seams: a short blend from each fill into the art
    for y0, y1, into in ((top - 1, top + 10, 1), (top + art.height - 10, top + art.height + 1, -1)):
        band = canvas.crop((0, y0, W, y1)).filter(ImageFilter.GaussianBlur(3))
        canvas.paste(band, (0, y0))
    return canvas


def disc(src):
    cx, cy = DISC_C
    r = DISC_R
    size = 706
    k = size / (2 * r)
    box = (cx - r, cy - r, cx + r, cy + r)
    im = src.crop(box).resize((size, size), Image.LANCZOS).convert('RGBA')
    im = Image.fromarray(__import__('numpy').asarray(sharpen(im.convert('RGB')))).convert('RGBA')
    # the round edge and the hole, drawn 4x and brought down for smooth edges
    S = size * 4
    m = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(m)
    d.ellipse((2 * 4, 2 * 4, S - 2 * 4, S - 2 * 4), fill=255)
    hx = (HOLE_C[0] - (cx - r)) * k * 4
    hy = (HOLE_C[1] - (cy - r)) * k * 4
    hr = HOLE_R * k * 4
    d.ellipse((hx - hr, hy - hr, hx + hr, hy + hr), fill=0)
    m = m.resize((size, size), Image.LANCZOS)
    im.putalpha(ImageChops.multiply(im.getchannel('A'), m))
    return im


def main():
    src = Image.open(SRC).convert('RGB')
    for name, fn in (('cover', cover), ('back', back), ('disc', disc)):
        im = fn(src)
        path = OUT / f'blitz-{name}-{V[name]}.webp'
        im.save(path, 'WEBP', quality=88, method=6)
        print('wrote', path.relative_to(ROOT), im.size, path.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
