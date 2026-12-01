"""Blitz Breakout's hero in flight, holding his jetpack's controls (Dec 1 2026, Evan: "The player looks like he's running mid
air when he flies. Make it look like he's holding onto/controlling the Jetpack mid air").

The sheet's flight loop (fly 1-8) is a running stride drawn in the air, and played as a loop it runs. Its takeoff ends
(takeoff 6) the way a jetpack flies: leaning into it, legs together trailing under him, his near fist down at his hip
right under the pack's front corner. This builds two frames from it and adds them to the runner's atlas:
  hover  takeoff 6 with a control arm: a dark steel bar from the pack's lower front corner down into his fist, its grip
         coming out of the front of his glove with a red throttle button on top. The glove is drawn back over the bar, so
         his hand closes round it. The sheet's own flame stays (he's thrusting).
  glide  the same with the flame and its glow taken off the nozzle (letting go: he falls, the jets off).
Both keep takeoff 6's anchor, so takeoff -> hover is seamless and the game can switch hover/glide as he presses and lets go.
Reads img/blitz/sprites/runner-v1.{webp,json} (tools/blitz/sprites/runner.py's cut of Evan's sheet) and writes runner-v2:
the same atlas with the two frames added below, the same animations plus hover and glide (one frame each).
Usage: python3 tools/blitz/sprites/runner_hover.py [--previews=<dir>]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
DIR = ROOT / 'img/blitz/sprites'
SRC, OUT = 'runner-v1', 'runner-v2'
K = 8  # supersampling for the drawn parts

# In takeoff 6's own pixels (its frame box in v1): where the bar leaves the pack, where it meets his fist, the fist (an
# ellipse: centre, radii) and the grip's front end. Read off an 8x zoom of the frame on a 10 px grid.
BAR_FROM = (50.0, 57.0)    # the pack's lower front corner, under the tanks
BAR_TO = (58.5, 64.0)      # inside his fist
FIST = ((60.5, 65.0), (7.2, 7.6))
GRIP_END = (74.0, 63.0)    # out the front of the glove
BUTTON = (70.0, 60.0)      # the throttle on the grip's top, just ahead of his knuckles
# The flame and its glow (glide): along the flame's own line out of the nozzle (FLAME_AXIS, its pixels within
# FLAME_R; the glow fading out to FLAME_FADE, so no edge shows), only the flame's colours (bright orange, yellow, the
# white-hot core) and its haze (a faint brown); never his outline (dark), pants (white) or socks and stripes (deep red).
FLAME_AXIS = ((48.0, 57.0), (21.0, 88.0))
FLAME_R, FLAME_FADE = 13.0, 24.0
NOZZLE_Y = 60.0  # the nozzle's mouth: above it, part of the pack


def lerp(a, b, u):
    return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)


def drawn_layer(size):
    """The control arm and the grip, drawn at K x and brought down: (bar layer: behind the glove; tip layer: in front)."""
    w, h = size
    bar = Image.new('RGBA', (w * K, h * K), (0, 0, 0, 0))
    tip = Image.new('RGBA', (w * K, h * K), (0, 0, 0, 0))
    S = lambda p: (p[0] * K, p[1] * K)
    db, dt = ImageDraw.Draw(bar), ImageDraw.Draw(tip)
    # the bar: an outline, its steel, a highlight along its top
    for d, col, wd in ((db, (18, 20, 26, 255), 6.6), (db, (112, 120, 134, 255), 4.4), (db, (205, 212, 224, 255), 1.5)):
        a, b = S(BAR_FROM), S(BAR_TO)
        off = (0, -0.9 * K) if wd == 1.5 else (0, 0)
        d.line([(a[0] + off[0], a[1] + off[1]), (b[0] + off[0], b[1] + off[1])], fill=col, width=int(wd * K))
    # the pivot where it meets the pack: a bolt
    c = S(BAR_FROM)
    db.ellipse([c[0] - 3.0 * K, c[1] - 3.0 * K, c[0] + 3.0 * K, c[1] + 3.0 * K], fill=(18, 20, 26, 255))
    db.ellipse([c[0] - 2.0 * K, c[1] - 2.0 * K, c[0] + 2.0 * K, c[1] + 2.0 * K], fill=(150, 158, 172, 255))
    db.ellipse([c[0] - 1.0 * K, c[1] - 1.2 * K, c[0] + 0.2 * K, c[1] - 0.2 * K], fill=(225, 230, 240, 255))
    # the grip out of the front of his fist: black rubber, rounded end, and the red throttle on top
    g0, g1 = S(lerp(FIST[0], GRIP_END, 0.25)), S(GRIP_END)
    dt.line([g0, g1], fill=(14, 14, 18, 255), width=int(5.6 * K))
    dt.ellipse([g1[0] - 2.6 * K, g1[1] - 2.6 * K, g1[0] + 2.6 * K, g1[1] + 2.6 * K], fill=(14, 14, 18, 255))
    dt.line([g0, g1], fill=(52, 54, 62, 255), width=int(3.4 * K))
    dt.ellipse([g1[0] - 1.6 * K, g1[1] - 1.6 * K, g1[0] + 1.6 * K, g1[1] + 1.6 * K], fill=(52, 54, 62, 255))
    dt.line([S(lerp(FIST[0], GRIP_END, 0.35)), S(lerp(FIST[0], GRIP_END, 0.95))], fill=(128, 132, 144, 255), width=int(1.0 * K))
    b = S(BUTTON)
    dt.ellipse([b[0] - 2.5 * K, b[1] - 1.9 * K, b[0] + 2.5 * K, b[1] + 1.9 * K], fill=(20, 8, 8, 255))
    dt.ellipse([b[0] - 1.8 * K, b[1] - 1.3 * K, b[0] + 1.8 * K, b[1] + 1.2 * K], fill=(226, 40, 46, 255))
    dt.ellipse([b[0] - 0.8 * K, b[1] - 0.8 * K, b[0] + 0.2 * K, b[1] - 0.1 * K], fill=(255, 150, 150, 255))
    down = lambda im: im.resize((w, h), Image.LANCZOS)
    return down(bar), down(tip)


def glove_mask(frame):
    """His glove: the light pixels inside the fist's ellipse (a soft edge), for drawing it back over the bar."""
    a = np.asarray(frame).astype(np.float32)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    (cx, cy), (rx, ry) = FIST
    inside = ((xx + 0.5 - cx) / rx) ** 2 + ((yy + 0.5 - cy) / ry) ** 2
    light = (a[..., :3].min(axis=2) > 150) & (a[..., 3] > 200)
    m = np.clip((1.15 - inside) / 0.3, 0, 1) * light
    # (the glove's dark creases and outline inside the ellipse go with it, so the hand reads whole)
    near = np.clip((0.85 - inside) / 0.2, 0, 1) * (a[..., 3] > 200)
    return Image.fromarray((np.maximum(m, near) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.35))


def without_flame(frame):
    a = np.asarray(frame).astype(np.float32).copy()
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w] + 0.5
    (ax, ay), (bx, by) = FLAME_AXIS
    vx, vy = bx - ax, by - ay
    t = np.clip(((xx - ax) * vx + (yy - ay) * vy) / (vx * vx + vy * vy), 0, 1)
    dist = np.hypot(xx - (ax + t * vx), yy - (ay + t * vy))
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    flame = (al > 100) & (r > 200) & (g > 124)                                   # orange, yellow, white-hot
    haze = (al < 205) & (r > 140) & (r < 235) & (g > 85) & (g < 150) & (b > 40) & (b < 100) & (r > g) & (g > b)
    core = dist < FLAME_R
    fade = np.clip((FLAME_FADE - dist) / (FLAME_FADE - FLAME_R), 0, 1)
    a[..., 3] = np.where(core & flame, 0, a[..., 3])
    a[..., 3] = np.where(haze, a[..., 3] * (1 - fade), a[..., 3])
    # the flame's lit edge round the nozzle's mouth (dark orange, opaque): below the mouth it goes; at the mouth it
    # turns the nozzle's own dark steel, so the nozzle stays whole
    warm = core & (al > 100) & (r > 120) & (r > g * 1.25) & (g > 55) & (b < g)
    mouth = yy < NOZZLE_Y
    a[..., 3] = np.where(warm & ~mouth, 0, a[..., 3])
    lum = (r * 0.3 + g * 0.5 + b * 0.2) * 0.55
    for i, k in enumerate((1.0, 1.04, 1.14)):
        a[..., i] = np.where(warm & mouth, lum * k, a[..., i])
    # what's left of the flame's own painted outline below the mouth: anything there not within 2 px of his body (the
    # white glove and pants, the deep red stripes, opaque) goes; his body's own outline stays with it
    body = (a[..., 3] > 200) & ((a[..., :3].min(axis=2) > 150) | ((r > 150) & (g < 95)))
    near = np.asarray(Image.fromarray((body * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
    a[..., 3] = np.where(core & ~mouth & ~near, 0, a[..., 3])
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')


def main():
    prev = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--previews=')), None)
    meta = json.loads((DIR / f'{SRC}.json').read_text())
    atlas = Image.open(DIR / f'{SRC}.webp').convert('RGBA')
    f = meta['anims']['takeoff']['frames'][5]
    base = atlas.crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h']))
    bar, tip = drawn_layer(base.size)
    glove = base.copy()
    glove.putalpha(Image.fromarray(np.minimum(np.asarray(base.split()[3]), np.asarray(glove_mask(base)))))
    hover = base.copy()
    hover.alpha_composite(bar)
    hover.alpha_composite(glove)
    hover.alpha_composite(tip)
    glide = without_flame(base)
    glide.alpha_composite(bar)
    glide.alpha_composite(glove)
    glide.alpha_composite(tip)
    # into the atlas, below what's there
    W, H = atlas.size
    pad = 3
    out = Image.new('RGBA', (max(W, 2 * f['w'] + 3 * pad), H + f['h'] + 2 * pad), (0, 0, 0, 0))
    out.paste(atlas, (0, 0))
    boxes = {}
    for i, (name, im) in enumerate((('hover', hover), ('glide', glide))):
        x, y = pad + i * (f['w'] + pad), H + pad
        out.paste(im, (x, y))
        boxes[name] = {'x': x, 'y': y, 'w': f['w'], 'h': f['h'], 'ax': f['ax'], 'ay': f['ay']}
    meta['image'] = f'img/blitz/sprites/{OUT}.webp'
    meta['anims']['hover'] = {'fps': 1, 'loop': True, 'frames': [boxes['hover']]}
    meta['anims']['glide'] = {'fps': 1, 'loop': True, 'frames': [boxes['glide']]}
    out.save(DIR / f'{OUT}.webp', 'WEBP', lossless=True, method=6)
    (DIR / f'{OUT}.json').write_text(json.dumps(meta, separators=(',', ':')))
    print('wrote', f'{OUT}.webp', out.size, f'{OUT}.json', 'hover', boxes['hover'], 'glide', boxes['glide'])
    if prev:
        p = Path(prev)
        p.mkdir(parents=True, exist_ok=True)
        tiles = [base, hover, glide]
        for bgc, nm in (((40, 60, 90, 255), 'navy'), ((128, 128, 128, 255), 'grey'), ((240, 140, 70, 255), 'sunset')):
            sheet = Image.new('RGBA', (sum(t.width for t in tiles) + 20 * len(tiles), f['h'] + 20), bgc)
            x = 10
            for t in tiles:
                sheet.alpha_composite(t, (x, 10))
                x += t.width + 20
            sheet.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST).save(p / f'hover-{nm}.png')
            sheet.resize((sheet.width // 1, sheet.height // 1)).save(p / f'hover-{nm}-1x.png')


if __name__ == '__main__':
    main()
