"""Blitz Breakout's hero: Evan's runner sprite sheet (Dec 1 2026) as one sprite atlas.

Source: tools/blitz/src/sprites/runner.png (2172 x 724 RGBA, real transparency), Evan's sheet of the hero (red #7
jersey, white pants with red stripes, red helmet) in labelled rows: RUN CYCLE (8, no jetpack), JETPACK PICKUP (4:
running; the jetpack lying on its own, glowing, with a crouched player reaching for it; hunched putting it on;
standing wearing it), JETPACK TAKEOFF (6), JETPACK FLIGHT LOOP (8), JETPACK LANDING (6), LANDING RECOVERY (4, no pack).

Writes img/blitz/sprites/runner-v1.webp (one lossless atlas) and runner-v1.json: {sheet, image, helmet, anims: {name:
{fps, loop, frames: [{x, y, w, h, ax, ay}]}}}, x, y, w, h the frame's box in the atlas, ax, ay its anchor in that box's
own pixels. Animations: run (8, loop), runpack (8, loop: the run wearing the jetpack), stance (takeoff 1: crouched,
wearing it), takeoff (6), fly (8, loop), land (6), recover (4), recoverpack (4: the recovery wearing the jetpack),
pickup (pickup 1, 3, 4), reach (the crouched player of pickup 2, an extra), pack (the jetpack alone from pickup 2,
its glow taken off). Frames keep the sheet's pixel size, trimmed to their content, 3 px of air round each.

How the frames were found (numpy and Pillow only):
  1. Haze: alpha 1-4 (a cloud round every sprite, mostly pure red, that viewers show as a red fringe) goes to 0.
  2. Labels: the divider lines are the long thin components. Each section's banner is the long solid run near its
     band's top; its rows and its light bottom border are cleared, and under it a pixel of the fade stays only over a
     column that is solid below. Landing 1's helmet touched the banner: its top (4 rows) is drawn back from a circle
     fitted to the helmet's outline under the cut.
  3. Ground shadows: one flat grey (warm grey in the pickup) ellipse per figure, all of a section on one ground line
     (the ellipses' centre row less one, where the soles end; per section, between the vertical dividers). Below the
     ground line everything goes; above it each column is cleared upwards while it is the shadow's colour (or faint),
     the heights smoothed along the row, so soles, knees and gloves stay whole and the dust ends in a clean edge.
  4. Figures: 8-connected components (a run-based union-find, no scipy) of alpha >= 31. The 37 big ones are the
     figures, in reading order (FIGURES); a small piece joins the figure whose pixels it lies within 14 px of, unless
     it sits below the shadows (the frame numbers); the rest (numbers, banner and shadow leftovers) are dropped. The
     soft edges (alpha 5-30) are grown out from each figure's own pixels through alpha >= 5 only.
  5. Fringe: soft pixels (alpha < 48) take the colour of the solid pixels next to them, ring by ring, so no red or
     light rim shows on any background.
Anchor rule: the anchor is where the feet meet the ground, at the soles' bottom edge. Horizontally it is the centre of
the player's red (jersey, helmet: not the jetpack, flame, dust or skin), so the torso never slides between frames or
animations. Vertically: on the ground (run, stance, takeoff 1-2, land 2-6, recover, pickup, reach) the section's
ground line; in the air the bottom of the body (the white of the lowest shoe and its outline). The fly loop is
smoothed: its anchor sits a fixed distance below the body's centre (the loop's mean bottom), so the loop never jumps;
the air frames of takeoff (3-6) and land 1 ease from their own bottom (next to the ground) to that distance (next to
the loop), so lift-off, the switch into the loop and the switch out of it stay smooth. runpack and recoverpack keep
the anchors of run and recover.
runpack / recoverpack: the worn jetpack is cut out of pickup 4 (standing, wearing it, no flame) along WORN, an outline
traced by eye, less the jersey showing past its front. For each frame it is carried from pickup 4's torso onto that
frame's (helmet centre, and the spine from the jersey's top to the helmet: turned with the lean) and drawn over his
back, with his bare arms, gloves and white pants drawn back over it, as the sheet's own pack frames layer it. No flame.
NUDGE takes a hand correction per frame (none needed).
pack: the solid body of the glowing jetpack (alpha >= 232), its gold rim turned to the pack's grey and a dark outline.
helmet: the median width (source px) of the red helmet shell, facemask and outline excluded, over all 36 player
frames (side views): 30.
Previews (--previews=<dir>): per animation a strip on its anchors (crosshair) over a checkerboard, mid grey and
sunset orange, an onion skin (every frame at 25% on its anchor), and the run, runpack, recoverpack and fly loops at
the game's size (70, 90 and 110 px tall). A changed atlas gets a new version number.
Usage: python3 tools/blitz/sprites/runner.py [--previews=<dir>]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / 'tools/blitz/src/sprites/runner.png'
OUT = ROOT / 'img/blitz/sprites'
NAME = 'runner'
VERSION = 1
PAD = 3

# Reading order of the 37 figures on the sheet (bands top to bottom, left to right).
FIGURES = (['run%d' % i for i in range(1, 9)] + ['pickup1', 'pack', 'reach', 'pickup3', 'pickup4']
           + ['takeoff%d' % i for i in range(1, 7)] + ['fly%d' % i for i in range(1, 9)]
           + ['land%d' % i for i in range(1, 7)] + ['recover%d' % i for i in range(1, 5)])


# ---------------------------------------------------------------- components (no scipy)
def label(mask):
    """8-connected components of a boolean mask: runs per row, joined with a union-find. Returns (labels, count)."""
    H, W = mask.shape
    pad = np.zeros((H, W + 2), np.int8)
    pad[:, 1:-1] = mask
    d = np.diff(pad, axis=1)
    runs, start = [], [0] * (H + 1)
    for y in range(H):
        s = np.flatnonzero(d[y] == 1)
        e = np.flatnonzero(d[y] == -1) - 1
        start[y] = len(runs)
        runs.extend((y, int(a), int(b)) for a, b in zip(s, e))
    start[H] = len(runs)
    parent = list(range(len(runs)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for y in range(1, H):
        j, p1 = start[y - 1], start[y]
        for i in range(start[y], start[y + 1]):
            _, a, b = runs[i]
            while j < p1 and runs[j][2] < a - 1:
                j += 1
            k = j
            while k < p1 and runs[k][1] <= b + 1:
                ra, rb = find(i), find(k)
                if ra != rb:
                    parent[ra] = rb
                k += 1
    lab = np.zeros((H, W), np.int32)
    ids = {}
    for i, (y, a, b) in enumerate(runs):
        r = find(i)
        if r not in ids:
            ids[r] = len(ids) + 1
        lab[y, a:b + 1] = ids[r]
    return lab, len(ids)


def boxes(lab, n):
    """Per label: area, x0, x1, y0, y1 (inclusive)."""
    ys, xs = np.nonzero(lab)
    ls = lab[ys, xs]
    area = np.bincount(ls, minlength=n + 1)
    big = np.iinfo(np.int32).max
    x0 = np.full(n + 1, big); x1 = np.full(n + 1, -1); y0 = np.full(n + 1, big); y1 = np.full(n + 1, -1)
    np.minimum.at(x0, ls, xs); np.maximum.at(x1, ls, xs); np.minimum.at(y0, ls, ys); np.maximum.at(y1, ls, ys)
    return area, x0, x1, y0, y1


def shift(m, dy, dx):
    out = np.zeros_like(m)
    H, W = m.shape[:2]
    out[max(dy, 0):H + min(dy, 0), max(dx, 0):W + min(dx, 0)] = m[max(-dy, 0):H + min(-dy, 0), max(-dx, 0):W + min(-dx, 0)]
    return out


def dilate(m, r=1):
    out = m.copy()
    for _ in range(r):
        cur = out.copy()
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy or dx:
                    out |= shift(cur, dy, dx)
    return out


# ---------------------------------------------------------------- cleaning the sheet
def bands_of(A):
    """The sheet's three bands, between the full-width horizontal divider lines."""
    lab, n = label(A >= 31)
    area, x0, x1, y0, y1 = boxes(lab, n)
    H, W = A.shape
    cuts = sorted(int(y0[i]) for i in range(1, n + 1) if x1[i] - x0[i] > W * .8 and y1[i] - y0[i] <= 6)
    edges = [0] + cuts + [H]
    out = []
    for a, b in zip(edges, edges[1:]):
        out.append((a + (6 if a else 0), b - 1))
    return out, lab, n, (area, x0, x1, y0, y1)


def clear_lines(A, lab, n, bx):
    """Divider lines (horizontal and vertical) and their soft edges."""
    area, x0, x1, y0, y1 = bx
    vertical = []
    for i in range(1, n + 1):
        w, h = x1[i] - x0[i] + 1, y1[i] - y0[i] + 1
        if (w <= 8 and h >= 60) or (h <= 8 and w >= 60 and area[i] > 1.5 * w):
            if h <= 8 and w < 300:
                continue  # a short flat piece is a shadow, not a divider
            A[max(y0[i] - 3, 0):y1[i] + 4, max(x0[i] - 3, 0):x1[i] + 4] = 0
            if w <= 8:
                vertical.append(((x0[i] + x1[i]) / 2, y0[i], y1[i]))
    return vertical


def clear_banners(A, band, log):
    """Each section's banner: rows near the band's top crossed by a long, solid run. Returns the heads it cut."""
    y0, y1 = band
    cut = []
    rows = {}
    for y in range(y0, min(y0 + 70, y1)):
        m = A[y] >= 31
        pad = np.zeros(m.size + 2, np.int8); pad[1:-1] = m
        d = np.diff(pad)
        for s, e in zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1)):
            if e - s >= 250 and np.median(A[y, s:e]) > 150:
                rows.setdefault(y, []).append((int(s), int(e)))
    if not rows:
        return cut
    # group the long runs into banners by x overlap
    banners = []
    for y in sorted(rows):
        for s, e in rows[y]:
            for b in banners:
                if s < b['e'] and e > b['s']:
                    b['s'], b['e'], b['y1'] = min(b['s'], s), max(b['e'], e), y
                    break
            else:
                banners.append({'s': s, 'e': e, 'y0': y, 'y1': y})
    for b in banners:
        s, e, top, bot = b['s'] - 4, b['e'] + 4, b['y0'], b['y1']
        bot += 1                                      # its light bottom border
        A[max(top - 4, 0):bot + 1, s:e] = 0          # the banner, its border and the fade above it
        # the fade under it: a pixel stays only over a column that is solid below
        solid = A[bot + 4, s - 1:e + 1] >= 200
        solid = solid[:-2] | solid[1:-1] | solid[2:]
        for yy in range(bot + 1, bot + 4):
            A[yy, s:e][~solid] = 0
        heads = []
        m = A[bot + 1, s:e] >= 120
        pad = np.zeros(m.size + 2, np.int8); pad[1:-1] = m
        d = np.diff(pad)
        for a0, a1 in zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1)):
            if a1 - a0 >= 6:
                heads.append((bot + 1, s + int(a0), s + int(a1) - 1))
        log.append('banner x %d-%d y %d-%d, heads under it: %s' % (s, e, top, bot, heads))
        cut += heads
    return cut


def restore_cap(A, rgb, y, xa, xb, log):
    """A helmet whose top a banner covered: fit a circle to its outline below the cut and draw the missing cap
    (the outline colour at its edge, the colour under the cut inside)."""
    pts, prev = [], None
    for yy in range(y + 1, y + 14):
        m = A[yy] >= 128
        x = (xa + xb) // 2
        if not m[x]:
            break
        left = x
        while left > 0 and m[left - 1]:
            left -= 1
        if prev is not None and abs(left - prev) > 3:
            break                                    # the helmet met something (the jetpack): stop there
        pts.append((left, yy))
        prev = left
    pts.append((xa, y)); pts.append((xb, y))
    P = np.array(pts, float)
    # algebraic circle fit: x^2 + y^2 + D x + E y + F = 0
    M = np.c_[P[:, 0], P[:, 1], np.ones(len(P))]
    rhs = -(P[:, 0] ** 2 + P[:, 1] ** 2)
    D, E, F = np.linalg.lstsq(M, rhs, rcond=None)[0]
    cx, cy = -D / 2, -E / 2
    r = np.sqrt(cx * cx + cy * cy - F)
    top = int(np.floor(cy - r))
    log.append('helmet cap at x %d-%d y %d: circle c=(%.1f, %.1f) r=%.1f, rows %d-%d drawn' % (xa, xb, y, cx, cy, r, top, y - 1))
    # outline colour: the darkest opaque pixels along the helmet's left edge below the cut
    edge = [rgb[int(py), int(px)] for px, py in pts[:-2] if A[int(py), int(px)] > 200]
    dark = np.array(sorted(edge, key=lambda c: c.sum())[:3]).mean(0) if edge else np.array([40, 20, 20])
    for yy in range(top, y):
        for xx in range(int(cx - r) - 1, int(cx + r) + 2):
            # coverage by 4x4 supersampling
            sx = xx + (np.arange(4) + .5) / 4 - .5
            sy = yy + (np.arange(4) + .5) / 4 - .5
            gx, gy = np.meshgrid(sx, sy)
            cov = ((gx - cx) ** 2 + (gy - cy) ** 2 <= r * r).mean()
            if cov <= 0:
                continue
            dist = r - np.hypot(xx - cx, yy - cy)   # how far inside the circle
            below = rgb[y, min(max(xx, xa), xb)]
            t = np.clip((dist - .5) / 1.8, 0, 1)    # outline for the outer ~2 px, then the colour under the cut
            rgb[yy, xx] = (dark * (1 - t) + below * t).astype(rgb.dtype)
            A[yy, xx] = max(A[yy, xx], int(round(255 * cov * .98)))


def shadow_rows(A, rgb, band):
    """Rows of the band's ground shadows: rows full of greyish pixels."""
    y0, y1 = band
    mx, mn, lum = rgb.max(2), rgb.min(2), rgb.mean(2)
    sh = (mx - mn <= 25) & (lum > 45) & (lum < 140) & (A >= 60)
    cnt = sh[y0:y1 + 1].sum(1)
    rows = np.flatnonzero(cnt >= 250) + y0
    return int(rows.min()) - 3, int(rows.max()) + 2


def clear_shadows(A, rgb, band, dividers, log, block=24):
    """Take the ground ellipses off, keeping soles, knees, gloves and dust that stand in them.
    The shadows are one flat colour per place (grey, or warm grey in the pickup), centred on the ground line:
    below the ground line (the ellipse's centre row less one, where the soles end) everything goes; above it each
    column is cleared upwards while its pixels are the shadow's colour (or faint), the cleared heights smoothed
    along the row so dust over the shadow ends in a clean edge."""
    sy0, sy1 = shadow_rows(A, rgb, band)
    H, W = A.shape
    seg = rgb[sy0:sy1 + 1].astype(float)
    a = A[sy0:sy1 + 1]
    mx, mn, lum = seg.max(2), seg.min(2), seg.mean(2)
    cand = (mx - mn <= 40) & (lum >= 50) & (lum <= 140) & (a >= 100)
    nb = (W + block - 1) // block
    rows = seg.shape[0]
    shade = np.zeros((rows, nb, 3)); have = np.zeros(nb, bool); centre = np.zeros(nb)
    for k in range(nb):
        c = cand[:, k * block:(k + 1) * block]
        if c.sum() < 40:
            continue
        have[k] = True
        ys = np.nonzero(c)[0]
        w = a[:, k * block:(k + 1) * block][c].astype(float)
        centre[k] = (ys * w).sum() / w.sum()
        for i in range(rows):
            ci = c[i]
            shade[i, k] = np.median(seg[i, k * block:(k + 1) * block][ci], axis=0) if ci.sum() >= 4 else np.nan
    for k in range(nb):                      # blocks without a shadow borrow the nearest one's
        if not have[k]:
            j = min(np.flatnonzero(have), key=lambda j: abs(j - k))
            shade[:, k], centre[k] = shade[:, j], centre[j]
    for i in range(rows):                    # rows without enough samples borrow the nearest row's
        for k in range(nb):
            if np.isnan(shade[i, k]).any():
                good = [r for r in range(rows) if not np.isnan(shade[r, k]).any()]
                shade[i, k] = shade[min(good, key=lambda r: abs(r - i)), k]
    sh = np.repeat(shade, block, axis=1)[:, :W]
    # the ground line: the shadows' centre less one (the soles' bottom row), steady along a section
    cuts = [0] + sorted(int(x) for x, d0, d1 in dividers if d0 < band[1] and d1 > band[0]) + [W]
    ground = np.zeros(W, int)                # band-relative row of the soles' bottom, one per section
    for c0, c1 in zip(cuts, cuts[1:]):
        ks = [k for k in range(nb) if have[k] and c0 <= k * block + block / 2 < c1]
        ground[c0:c1] = int(np.floor(np.median(centre[ks]) + .5)) - 1
    S = (np.abs(seg - sh).max(2) <= 28) | (a < 31)
    # below the ground line: nothing
    yy = np.arange(rows)[:, None]
    a[yy > ground[None, :]] = 0
    # above it: clear upwards while it is shadow
    h = np.zeros(W, int)
    for x in range(W):
        g = ground[x]
        n = 0
        while g - n >= 0 and S[g - n, x]:
            n += 1
        h[x] = n
    hs = h.copy()                            # a median along the row takes the comb off dust edges
    for x in range(W):
        hs[x] = int(np.median(h[max(x - 2, 0):x + 3]))
    for x in range(W):
        g = ground[x]
        a[max(g - hs[x] + 1, 0):g + 1, x] = 0
    log.append('shadows: rows %d-%d, ground line rows %s' % (sy0, sy1, sorted(set((ground + sy0).tolist()))))
    return sy0, sy1, ground + sy0


def grow(core_lab, soft, steps=24):
    """Spread figure labels from their solid pixels into the soft pixels (alpha 5-30) they touch, step by step."""
    lab = core_lab.copy()
    for _ in range(steps):
        free = soft & (lab == 0)
        if not free.any():
            break
        nxt = lab.copy()
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy or dx:
                    s = shift(lab, dy, dx)
                    take = free & (nxt == 0) & (s > 0)
                    nxt[take] = s[take]
        if (nxt == lab).all():
            break
        lab = nxt
    return lab


def segment(log):
    """The cleaned sheet (rgb, alpha) and a label map with one label per figure, named in FIGURES order."""
    im = np.array(Image.open(SRC).convert('RGBA'))
    rgb = im[..., :3].copy()
    A = im[..., 3].astype(np.int32)
    A[A < 5] = 0                                         # 1. the haze
    bands, lab, n, bx = bands_of(A)
    dividers = clear_lines(A, lab, n, bx)                # 2. dividers
    caps = []
    for band in bands:
        caps += clear_banners(A, band, log)              # 2. banners
    for y, xa, xb in caps:
        restore_cap(A, rgb, y, xa, xb, log)
    grounds = [clear_shadows(A, rgb, band, dividers, log) for band in bands]   # 3. shadows
    lab, n = label(A >= 31)                              # 4. figures
    area, x0, x1, y0, y1 = boxes(lab, n)
    big = [i for i in range(1, n + 1) if area[i] >= 2500]
    band_of = lambda i: sum((y0[i] + y1[i]) / 2 > b0 for b0, _ in bands[1:])
    big.sort(key=lambda i: (band_of(i), x0[i]))
    if len(big) != len(FIGURES):
        for i in big:
            print('big', i, area[i], x0[i], x1[i], y0[i], y1[i])
        raise SystemExit('expected %d figures, found %d' % (len(FIGURES), len(big)))
    fig = np.zeros(n + 1, np.int32)
    for k, i in enumerate(big):
        fig[i] = k + 1
    # small pieces: join the figure they lie within 14 px of (bounding boxes), else drop
    dropped = []
    for i in range(1, n + 1):
        if fig[i]:
            continue
        best, bd = 0, 1e9
        for j in big:
            dx = max(x0[j] - x1[i], x0[i] - x1[j], 0)
            dy = max(y0[j] - y1[i], y0[i] - y1[j], 0)
            d = max(dx, dy)
            if d < bd:
                best, bd = j, d
        below = y0[i] > grounds[band_of(i)][0] - 2
        if bd <= 14 and not below and area[i] < 2500:
            # the piece must really touch the figure's pixels (not just its box) within 14 px
            m = lab == i
            near = dilate(m[max(y0[i] - 15, 0):y1[i] + 16, max(x0[i] - 15, 0):x1[i] + 16], 14)
            win = lab[max(y0[i] - 15, 0):y1[i] + 16, max(x0[i] - 15, 0):x1[i] + 16]
            if (near & (win == best)).any():
                fig[i] = fig[best]
                log.append('piece %d (area %d at %d,%d) joins %s' % (i, area[i], x0[i], y0[i], FIGURES[fig[best] - 1]))
                continue
        if area[i] >= 20:
            dropped.append(int(area[i]))
    log.append('dropped %d pieces (frame numbers, banner and shadow leftovers): %d-%d px' % (len(dropped), min(dropped), max(dropped)))
    core = fig[lab]
    figlab = grow(core, (A >= 5) & (A < 31))
    A[figlab == 0] = 0
    ground_at = np.zeros(A.shape, int)            # each pixel's ground line row (its band's, its section's)
    for (b0, b1), (_, _, g) in zip(bands, grounds):
        ground_at[max(b0 - 6, 0):b1 + 1] = g[None, :]
    return rgb, A, figlab, grounds, bands, ground_at


# ---------------------------------------------------------------- measuring a figure
def crop(rgb, A, figlab, k):
    """Figure k as an RGBA array trimmed to its pixels, and its box's top-left on the sheet."""
    ys, xs = np.nonzero(figlab == k)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    a = np.where(figlab[y0:y1, x0:x1] == k, A[y0:y1, x0:x1], 0)
    return np.dstack([rgb[y0:y1, x0:x1], a]).astype(np.uint8), (int(x0), int(y0))


def red_of(px):
    """The jersey, helmet, socks and stripes: opaque, strongly red (not flame, dust, skin or the jetpack)."""
    r, g, b, a = [px[..., i].astype(int) for i in range(4)]
    return (a >= 200) & (r >= 110) & (g * 100 < r * 45) & (b * 100 < r * 45)


def shoes_of(px):
    """White and light grey, opaque: shoes, pants, gloves, facemask (not dust, which is tan, or flame)."""
    r, g, b, a = [px[..., i].astype(int) for i in range(4)]
    mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
    return (a >= 220) & (mx - mn <= 32) & ((r + g + b) >= 3 * 150)


def erode(m, r=1):
    return ~dilate(~m, r)


def helmet_box(px):
    """The red helmet shell, read row by row from its crown (the topmost red) down: the left and right ends of the
    red component holding the crown (its highlights and stripe are holes inside it, so they don't count), until the
    shoulder or the jetpack joins (an end jumps out by more than 5 px) or 24 rows. The facemask is grey, so the width
    is the shell's. Returns (x0, x1, y0, y1) or None."""
    r, g, b, a = [px[..., i].astype(int) for i in range(4)]
    m = (a >= 160) & (r - g >= 50) & (r - b >= 45)
    rows = np.flatnonzero(m.sum(1) >= 3)
    if not rows.size:
        return None
    top = rows[0]
    lab, n = label(m)
    area = np.bincount(lab.ravel(), minlength=n + 1)
    near = np.unique(lab[top:top + 5][lab[top:top + 5] > 0])
    crown = max(near, key=lambda i: area[i])        # the biggest red piece at the top (not a stray speck)
    comp = lab == crown
    top = int(np.flatnonzero(comp.any(1))[0])
    best, prev, last = None, None, top
    for y in range(top, min(top + 24, px.shape[0])):
        xs = np.flatnonzero(comp[y])
        if not xs.size:
            break
        x0, x1 = xs.min(), xs.max()
        if prev and y - top > 6 and (prev[0] - x0 > 5 or x1 - prev[1] > 5):
            break                                   # the shoulder or the jetpack joined
        prev, last = (x0, x1), y
        if best is None or x1 - x0 > best[1] - best[0]:
            best = (x0, x1)
    if best is None or last - top < 10:
        return None
    return int(best[0]), int(best[1]), int(top), int(last)


def helmet_width(px):
    hb = helmet_box(px)
    return None if hb is None else int(hb[1] - hb[0] + 1)


def measure(px):
    """Red centre (the torso and helmet: the body's centre) and the lowest row of the shoes."""
    m = red_of(px)
    ys, xs = np.nonzero(m)
    cx, cy = xs.mean(), ys.mean()
    s = shoes_of(px)
    rows = np.flatnonzero(s.sum(1) >= 3)
    return cx, cy, int(rows.max()) if rows.size else px.shape[0] - 1


# ---------------------------------------------------------------- finishing a frame
def boxsum(v, r):
    """Sum over a (2r+1)^2 window (zero outside), for 2-D or 3-D arrays."""
    out = np.zeros_like(v)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out += shift(v, dy, dx)
    return out


def bleed(px, solid=48, rounds=6):
    """Soft pixels (alpha under `solid`) take the colour of the solid pixels round them, spreading outwards a ring
    at a time, so a soft edge is the sprite's own colour and never a red or dark rim."""
    px = px.copy()
    a = px[..., 3].astype(float)
    rgb = px[..., :3].astype(float)
    known = a >= solid
    for _ in range(rounds):
        todo = (a > 0) & ~known
        if not todo.any():
            break
        w = np.where(known, np.maximum(a, 1), 0.0)
        num = boxsum(rgb * w[..., None], 1)
        den = boxsum(w, 1)
        fill = todo & (den > 0)
        rgb[fill] = num[fill] / den[fill][:, None]
        known = known | fill
    px[..., :3] = np.clip(np.round(rgb), 0, 255).astype(np.uint8)
    px[..., :3][px[..., 3] == 0] = 0
    return px


def trim(px):
    ys, xs = np.nonzero(px[..., 3])
    y0, x0 = ys.min(), xs.min()
    return px[y0:ys.max() + 1, x0:xs.max() + 1], int(x0), int(y0)


# ---------------------------------------------------------------- the jetpack
def fill_holes(m):
    """Fill the holes of a mask: whatever the outside can't reach."""
    H, W = m.shape
    pad = np.zeros((H + 2, W + 2), bool)
    pad[1:-1, 1:-1] = m
    lab, n = label(~pad)
    outside = lab == lab[0, 0]
    return ~outside[1:-1, 1:-1]


def soft_mask(m):
    """A hard mask with a one-pixel anti-aliased edge (3x3 average)."""
    f = m.astype(float)
    return boxsum(f, 1) / 9.0


def pack_item(px, log):
    """The jetpack lying on its own (pickup 2) without its golden glow: its solid body (alpha >= 232, holes filled),
    a soft one-pixel edge, and the glowing gold rim round it darkened to an outline like the worn pack's."""
    a = px[..., 3].astype(int)
    lab, n = label(a >= 232)
    area = np.bincount(lab.ravel(), minlength=n + 1); area[0] = 0
    body = fill_holes(lab == area.argmax())
    body = erode(dilate(body, 1), 1)
    rgb = px[..., :3].astype(float)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    glow = (r > 120) & (g > 70) & (r - b > 50)                           # gold / yellow light
    # how deep inside the body each pixel is (0 at the edge)
    depth = np.zeros(body.shape, int)
    cur = body.copy()
    for i in range(1, 9):
        cur = erode(cur, 1)
        depth[cur] = i
    out = rgb.copy()
    dark = np.array([34, 30, 28], float)
    lum = rgb.mean(2, keepdims=True)
    metal = np.clip(lum * .62, 30, 150) * np.array([1.0, .98, .97])      # the pack's own grey for lit gold
    t = np.clip((depth - 1) / 6.0, 0, 1)[..., None]                       # 0 at the rim .. 1 seven px in
    lit = (glow & (depth <= 6))[..., None]
    out = np.where(lit, metal * (1 - t) + rgb * t, out)
    out[body & (depth == 0)] = dark
    alpha = np.where(body, soft_mask(body) * 255, 0)
    alpha = np.where(body, np.maximum(alpha, 160), 0)
    res = np.dstack([np.clip(out, 0, 255), alpha]).astype(np.uint8)
    res, _, _ = trim(res)
    log.append('pack: body %d px, rim darkened' % body.sum())
    return res


# The worn jetpack's outline in pickup 4 (standing, wearing it, no flame), traced by eye in that figure's own crop
# (x, y): round its top and back by the pack's dark outline, then down its front where the shoulder and the near arm
# cover it. Everything inside is the pack.
WORN = [(10, 52), (13, 41), (19, 31), (26, 24), (33, 19), (41, 15.5), (50, 13.5), (58, 13.5), (65, 15.5), (70, 19),
        (72, 23), (66, 27.5), (61, 30), (57.5, 34.5), (54.5, 40), (52, 46), (50, 52), (49.5, 58), (48.5, 64),
        (44, 67.5), (36, 70.5), (28, 70.5), (20, 68.5), (14, 64.5), (10.5, 58.5)]


def poly_cover(poly, H, W, ss=4):
    """Coverage (0..1) of a polygon over an H x W grid, by ss x ss supersampling (even-odd rule)."""
    ys = (np.arange(H * ss) + .5) / ss - .5
    xs = (np.arange(W * ss) + .5) / ss - .5
    X, Y = np.meshgrid(xs, ys)
    inside = np.zeros(X.shape, bool)
    P = list(poly)
    for (x1, y1), (x2, y2) in zip(P, P[1:] + P[:1]):
        if y1 == y2:
            continue
        cond = (Y >= min(y1, y2)) & (Y < max(y1, y2))
        xint = x1 + (Y - y1) * (x2 - x1) / (y2 - y1)
        inside ^= cond & (X < xint)
    return inside.reshape(H, ss, W, ss).mean(axis=(1, 3))


def torso(px):
    """The torso's pose: the helmet's centre H and the centre J of the red below it (the jersey's top 50 rows: the
    back the pack sits on). The spine runs J -> H."""
    hb = helmet_box(px)
    H = np.array([(hb[0] + hb[1]) / 2, (hb[2] + hb[3]) / 2])
    r, g, b, a = [px[..., i].astype(int) for i in range(4)]
    red = (a >= 200) & (r >= 60) & (g * 100 < r * 55) & (b * 100 < r * 55)
    yy = np.arange(px.shape[0])[:, None]
    ys, xs = np.nonzero(red & (yy > hb[3] + 2) & (yy < hb[3] + 50))
    return H, np.array([xs.mean(), ys.mean()])


NUDGE = {}   # per frame (dx, dy, degrees) on top of the measured torso, e.g. 'runpack3': (1, 0, -4)


def worn_pack(ref):
    """The jetpack as pickup 4 wears it (RGBA, pickup 4's crop) and that figure's torso pose."""
    cov = poly_cover(WORN, ref.shape[0], ref.shape[1])
    r, g, b = [ref[..., i].astype(int) for i in range(3)]
    # the jersey showing past the pack's front (red or maroon: blue about level with green, unlike the pack's
    # orange-gold trim), only on the pack's front half
    jersey = (r >= 60) & (g * 100 < r * 55) & (b * 100 < r * 55) & (b * 100 > g * 60)
    jersey[:, :38] = False
    cov[dilate(jersey, 1) & (cov > 0)] *= 0
    pk = ref.copy()
    pk[..., 3] = np.round(ref[..., 3] * cov).astype(np.uint8)
    return pk, torso(ref)


def frame_of(pose):
    """A torso's frame: its origin (the helmet's centre: the pack's top sits just behind it), the unit vector up the
    spine (J -> helmet) and the one across it."""
    H, J = pose
    u = (H - J) / np.linalg.norm(H - J)
    return H, u, np.array([u[1], -u[0]])


def limbs_of(px):
    """What stays in front of the pack: bare arms (skin), gloves and pants (white), with their outlines."""
    r, g, b, a = [px[..., i].astype(int) for i in range(4)]
    skin = (r >= 140) & (g >= 80) & (g <= 205) & (b >= 40) & (b <= 170) & (r - b >= 50) & (r - g >= 25) & (g - b >= 10)
    white = shoes_of(px)
    m = (skin | white) & (a >= 128)
    lab, n = label(m)
    area = np.bincount(lab.ravel(), minlength=n + 1); area[0] = 0
    m = np.isin(lab, np.flatnonzero(area >= 12))      # no specks (highlights)
    m = dilate(m, 1) & (a > 0)                          # and their outline
    return soft_mask(m)


def wear(px, pack, ref_pose, nudge=(0, 0, 0)):
    """Put the jetpack on a figure: carried from pickup 4's torso onto this one's (helmet centre and spine direction),
    plus a hand nudge (dx, dy px, degrees), drawn over his back with his arms, gloves and pants back over it.
    Returns the new RGBA and where the old (0, 0) went."""
    H0, u0, v0 = frame_of(ref_pose)
    H1, u1, v1 = frame_of(torso(px))
    rot = np.radians(nudge[2])
    c, s_ = np.cos(rot), np.sin(rot)
    u1, v1 = np.array([c * u1[0] - s_ * u1[1], s_ * u1[0] + c * u1[1]]), np.array([c * v1[0] - s_ * v1[1], s_ * v1[0] + c * v1[1]])
    H1 = H1 + np.array(nudge[:2], float)
    # where the pack's pixels land: p -> H1 + a u1 + b v1, with a, b its coordinates in pickup 4's torso frame
    ys, xs = np.nonzero(pack[..., 3])
    pts = np.c_[xs, ys].astype(float)
    a = (pts - H0) @ u0
    b = (pts - H0) @ v0
    dst = H1 + a[:, None] * u1 + b[:, None] * v1
    lo = np.floor(np.minimum(dst.min(0), [0, 0])).astype(int) - 2
    hi = np.ceil(np.maximum(dst.max(0), [px.shape[1], px.shape[0]])).astype(int) + 2
    Wn, Hn = hi[0] - lo[0], hi[1] - lo[1]
    # inverse map every output pixel back into pickup 4 (bilinear, premultiplied)
    gy, gx = np.mgrid[0:Hn, 0:Wn].astype(float)
    q = np.dstack([gx + lo[0], gy + lo[1]]) - H1
    aa = q @ u1
    bb = q @ v1
    src = H0 + aa[..., None] * u0 + bb[..., None] * v0
    sx, sy = src[..., 0], src[..., 1]
    x0 = np.floor(sx).astype(int); y0 = np.floor(sy).astype(int)
    fx, fy = sx - x0, sy - y0
    pm = pack.astype(float)
    pm[..., :3] *= pm[..., 3:4] / 255.0
    def tap(yi, xi):
        ok = (yi >= 0) & (yi < pack.shape[0]) & (xi >= 0) & (xi < pack.shape[1])
        out = np.zeros(yi.shape + (4,))
        out[ok] = pm[yi[ok], xi[ok]]
        return out
    acc = (tap(y0, x0) * ((1 - fx) * (1 - fy))[..., None] + tap(y0, x0 + 1) * (fx * (1 - fy))[..., None]
           + tap(y0 + 1, x0) * ((1 - fx) * fy)[..., None] + tap(y0 + 1, x0 + 1) * (fx * fy)[..., None])
    pack_pm = acc                                     # premultiplied pack
    fig = np.zeros((Hn, Wn, 4))
    fig[-lo[1]:-lo[1] + px.shape[0], -lo[0]:-lo[0] + px.shape[1]] = px
    fig[..., :3] *= fig[..., 3:4] / 255.0
    front = np.zeros((Hn, Wn, 1))
    front[-lo[1]:-lo[1] + px.shape[0], -lo[0]:-lo[0] + px.shape[1], 0] = limbs_of(px)
    over = lambda top, bottom: top + bottom * (1 - top[..., 3:4] / 255.0)
    out = over(fig * front, over(pack_pm, fig))       # the pack over his back, his arms, gloves and legs over it
    alpha = out[..., 3:4]
    rgb = np.where(alpha > 0, out[..., :3] * 255.0 / np.maximum(alpha, 1e-6), 0)
    res = np.dstack([rgb, alpha]).clip(0, 255).round().astype(np.uint8)
    return res, (-lo[0], -lo[1])


# ---------------------------------------------------------------- the atlas
ANIMS = [  # name, frames (figures), fps, loop
    ('run', ['run%d' % i for i in range(1, 9)], 14, True),
    ('runpack', ['runpack%d' % i for i in range(1, 9)], 14, True),
    ('stance', ['takeoff1'], 1, False),
    ('takeoff', ['takeoff%d' % i for i in range(1, 7)], 14, False),
    ('fly', ['fly%d' % i for i in range(1, 9)], 12, True),
    ('land', ['land%d' % i for i in range(1, 7)], 14, False),
    ('recover', ['recover%d' % i for i in range(1, 5)], 12, False),
    ('recoverpack', ['recoverpack%d' % i for i in range(1, 5)], 12, False),
    ('pickup', ['pickup1', 'pickup3', 'pickup4'], 6, False),
    ('reach', ['reach'], 1, False),
    ('pack', ['pack'], 1, False),
]


def pack_rects(sizes, width=2048):
    """Shelf packing, tallest first: (x, y) per size and the atlas size. Each box keeps PAD px of air round it."""
    order = sorted(range(len(sizes)), key=lambda i: (-sizes[i][1], -sizes[i][0]))
    pos = [None] * len(sizes)
    x = y = shelf = 0
    used_w = 0
    for i in order:
        w, h = sizes[i][0] + 2 * PAD, sizes[i][1] + 2 * PAD
        if x + w > width:
            x, y, shelf = 0, y + shelf, 0
        pos[i] = (x + PAD, y + PAD)
        x += w
        used_w = max(used_w, x)
        shelf = max(shelf, h)
    return pos, (used_w, y + shelf)


# ---------------------------------------------------------------- previews
def checker(w, h, s=8):
    yy, xx = np.mgrid[0:h, 0:w]
    v = np.where(((yy // s) + (xx // s)) % 2, 205, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([v, v, v, np.full_like(v, 255)]), 'RGBA')


def cells(frames, margin=6):
    """A common cell for frames aligned on their anchors: (width, height, anchor x, anchor y)."""
    L = max(ax for _, ax, _ in frames); R = max(p.shape[1] - ax for p, ax, _ in frames)
    U = max(ay for _, _, ay in frames); D = max(p.shape[0] - ay for p, _, ay in frames)
    return int(np.ceil(L + R)) + 2 * margin, int(np.ceil(U + D)) + 2 * margin, int(round(L)) + margin, int(round(U)) + margin


def cross(d, x, y, col, r=5):
    d.line((x - r, y, x + r, y), fill=col)
    d.line((x, y - r, x, y + r), fill=col)


def preview(name, frames, out):
    """Strip of the frames on their anchors over a checkerboard, mid grey and sunset orange; an onion skin."""
    W, H, cx, cy = cells(frames)
    n = len(frames)
    bgs = [None, (128, 128, 128, 255), (240, 138, 75, 255)]
    strip = Image.new('RGBA', (W * n, H * 3), 'white')
    for row, bg in enumerate(bgs):
        for i, (p, ax, ay) in enumerate(frames):
            cell = checker(W, H) if bg is None else Image.new('RGBA', (W, H), bg)
            cell.alpha_composite(Image.fromarray(p), (int(round(cx - ax)), int(round(cy - ay))))
            d = ImageDraw.Draw(cell)
            d.line((0, cy, W, cy), fill=(0, 160, 255, 90))
            cross(d, cx, cy, (0, 90, 255, 255))
            strip.paste(cell, (i * W, row * H))
    strip.save(out / ('%s-strip.png' % name))
    onion = Image.new('RGBA', (W, H), (255, 255, 255, 255))
    for p, ax, ay in frames:
        q = p.copy()
        q[..., 3] = (q[..., 3].astype(int) * 64 // 255).astype(np.uint8)
        onion.alpha_composite(Image.fromarray(q), (int(round(cx - ax)), int(round(cy - ay))))
    cross(ImageDraw.Draw(onion), cx, cy, (255, 0, 0, 255), 8)
    onion.save(out / ('%s-onion.png' % name))


def game_size(name, frames, out, heights=(70, 90, 110), full=150):
    """The frames at the sizes the game shows the hero (~70-110 px tall), on the anchors, over sky and orange."""
    rows = []
    for hgt in heights:
        s = hgt / full
        small = []
        for p, ax, ay in frames:
            im = Image.fromarray(p)
            w, h = max(1, round(p.shape[1] * s)), max(1, round(p.shape[0] * s))
            small.append((np.array(im.resize((w, h), Image.LANCZOS)), ax * s, ay * s))
        W, H, cx, cy = cells(small, 4)
        for bg in [(120, 180, 235, 255), (240, 138, 75, 255)]:
            row = Image.new('RGBA', (W * len(small), H), bg)
            for i, (p, ax, ay) in enumerate(small):
                row.alpha_composite(Image.fromarray(p), (i * W + int(round(cx - ax)), int(round(cy - ay))))
            rows.append(row)
    sheet = Image.new('RGBA', (max(r.width for r in rows), sum(r.height for r in rows)), 'white')
    y = 0
    for r in rows:
        sheet.paste(r, (0, y)); y += r.height
    sheet.save(out / ('%s-game.png' % name))


# ---------------------------------------------------------------- main
AIRBORNE = set(['takeoff%d' % i for i in range(3, 7)] + ['fly%d' % i for i in range(1, 9)] + ['land1'])
AIR_BLEND = {'takeoff3': 0, 'takeoff4': 1 / 3, 'takeoff5': 2 / 3, 'takeoff6': 1, 'land1': .5}


def build(log):
    rgb, A, figlab, grounds, bands, ground_at = segment(log)
    figs = {}
    for k, name in enumerate(FIGURES, 1):
        px, (x0, y0) = crop(rgb, A, figlab, k)
        ground = int(ground_at[y0 + px.shape[0] // 2, x0 + px.shape[1] // 2]) - y0     # its section's, in the crop
        figs[name] = {'px': px, 'x0': x0, 'y0': y0, 'ground': ground}
    # measures
    for name, f in figs.items():
        if name == 'pack':
            continue
        f['cx'], f['cy'], f['sb'] = measure(f['px'])
    offset = int(round(np.median([f['ground'] - f['sb'] for n, f in figs.items() if n != 'pack' and n not in AIRBORNE
                                  and f['ground'] - f['sb'] <= 3])))
    log.append('soles: the outline under the white of a shoe is %d px' % offset)
    for name, f in figs.items():
        if name == 'pack':
            continue
        f['ax'] = f['cx']
        f['ay'] = ((f['sb'] + offset) if name in AIRBORNE else f['ground']) + 1     # the soles' bottom edge
    # the flight loop: the anchor a fixed distance below the body's centre (the loop's mean)
    fly = ['fly%d' % i for i in range(1, 9)]
    drop = np.mean([figs[n]['sb'] + offset + 1 - figs[n]['cy'] for n in fly])
    for n in fly:
        figs[n]['ay'] = figs[n]['cy'] + drop
    # the air frames of takeoff and landing ease from the body's bottom (next to the ground) to the loop's offset
    # (next to the loop), so neither the lift-off, the switch into the loop nor the switch out of it jumps
    for n, w in AIR_BLEND.items():
        f = figs[n]
        f['ay'] = (1 - w) * f['ay'] + w * (f['cy'] + drop)
    widths = [helmet_width(f['px']) for n, f in figs.items() if n != 'pack']
    widths = [w for w in widths if w]
    helmet = int(np.median(widths))
    log.append('helmet: median %d px over %d frames (%d-%d)' % (helmet, len(widths), min(widths), max(widths)))
    # wearing the pack: the run cycle and the recovery
    pack, ref = worn_pack(figs['pickup4']['px'])
    for src, dst in [('run', 'runpack'), ('recover', 'recoverpack')]:
        n = 9 if src == 'run' else 5
        for i in range(1, n):
            f = figs['%s%d' % (src, i)]
            px, (ox, oy) = wear(f['px'], pack, ref, NUDGE.get('%s%d' % (dst, i), (0, 0, 0)))
            figs['%s%d' % (dst, i)] = dict(f, px=px, ax=f['ax'] + ox, ay=f['ay'] + oy)
    log.append('worn pack: %d px from pickup 4, carried onto run 1-8 and recover 1-4' % (pack[..., 3] > 0).sum())
    # the pack on its own
    item = pack_item(figs['pack']['px'], log)
    figs['pack'].update(px=item, ax=item.shape[1] / 2, ay=item.shape[0])          # lying on the ground
    return figs, helmet


def finish(px, ax, ay):
    """Bleed the soft edge, trim, and move the anchor with the trim."""
    px = bleed(px)
    t, x0, y0 = trim(px)
    return t, ax - x0, ay - y0


def main(args):
    previews = None
    for a in args:
        if a.startswith('--previews='):
            previews = Path(a.split('=', 1)[1])
    log = []
    figs, helmet = build(log)
    frames = {}          # name -> (px, ax, ay)
    for name, f in figs.items():
        frames[name] = finish(f['px'], f['ax'], f['ay'])
    anims = {anim: (names, fps, loop) for anim, names, fps, loop in ANIMS}
    # atlas
    keys = sorted({n for names, _, _ in anims.values() for n in names}, key=lambda n: list(frames).index(n))
    sizes = [(frames[k][0].shape[1], frames[k][0].shape[0]) for k in keys]
    pos, (AW, AH) = pack_rects(sizes)
    atlas = np.zeros((AH, AW, 4), np.uint8)
    box = {}
    for k, (x, y) in zip(keys, pos):
        p = frames[k][0]
        atlas[y:y + p.shape[0], x:x + p.shape[1]] = p
        box[k] = (x, y, p.shape[1], p.shape[0])
    OUT.mkdir(parents=True, exist_ok=True)
    img = OUT / ('%s-v%d.webp' % (NAME, VERSION))
    Image.fromarray(atlas, 'RGBA').save(img, 'WEBP', lossless=True, method=6)
    meta = {'sheet': NAME, 'image': 'img/blitz/sprites/%s' % img.name, 'helmet': helmet, 'anims': {}}
    for anim, (names, fps, loop) in anims.items():
        meta['anims'][anim] = {'fps': fps, 'loop': loop, 'frames': [
            {'x': box[n][0], 'y': box[n][1], 'w': box[n][2], 'h': box[n][3],
             'ax': round(float(frames[n][1]), 1), 'ay': round(float(frames[n][2]), 1)} for n in names]}
    js = OUT / ('%s-v%d.json' % (NAME, VERSION))
    with open(js, 'w') as fh:
        json.dump(meta, fh, separators=(',', ':'))
        fh.write('\n')
    log.append('wrote %s (%dx%d, %d bytes) and %s' % (img.relative_to(ROOT), AW, AH, img.stat().st_size, js.relative_to(ROOT)))
    if previews:
        previews.mkdir(parents=True, exist_ok=True)
        for anim, (names, fps, loop) in anims.items():
            preview(anim, [frames[n] for n in names], previews)
        for anim in ('run', 'runpack', 'recoverpack', 'fly'):
            if anim in anims:
                game_size(anim, [frames[n] for n in anims[anim][0]], previews)
    print('\n'.join(log))


if __name__ == '__main__':
    main(sys.argv[1:])
