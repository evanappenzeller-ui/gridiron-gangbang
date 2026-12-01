"""Blitz Breakout's truck ride: Evan's truck sprite sheet (Dec 1 2026) as one sprite atlas.

Source: tools/blitz/src/sprites/truck.png (2172 x 724 RGBA, real transparency, no labels): a red pickup truck with white
stripes, a black roll cage and a bar of four amber roof lights, no driver showing. Row 1: the truck standing (1), then
driving with its dust growing (2-7; in 5-7 it rides a little higher, bouncing). Row 2: boost: the truck plain (1), a jet
flame from the back (2-3), then blue speed lines and smoke with the flame (4-5) and without it (6). Row 3: a ramp alone
(1: grey concrete, a yellow and black striped slope and deck), the truck airborne (2: leaving, dust under it; 3-5 nose
up, loose rocks falling), landing in dust (6: still ~20 px above its dust's base, 7: down). Row 4: drifting, a
three-quarter view with a wave of dust thrown up behind it (1-4), and a spark burst from the rear tyre (5). Each frame
draws the truck at its own size (the sheet's cells hold wider and wider dust): from 0.94 to 1.12 of the typical one.

Writes img/blitz/sprites/truck-v1.webp (one atlas, lossless while it stays under 1.5 MB) and truck-v1.json ({sheet,
image, helmet, height, anims: {name: {fps, loop, frames: [{x, y, w, h, ax, ay, s}]}}}): x, y, w, h the frame's box in
the atlas, ax, ay its anchor in that box's own pixels, s the size the truck is drawn at in that frame (below). Animations:
idle (row 1 frame 1), drive (row 1 frames 2-7, loop), boost (row 2, loop; its first frame has no flame), ramp (row 3
frame 1), air (row 3 frames 2-5, the loose rocks left out), touchdown (row 3 frames 6-7), drift (row 4 frames 1-4), spark
(row 4 frame 5). Dust, smoke, flame, sparks and speed lines attached to a frame stay with it. There is no player:
"helmet" is null and "height" (source px) sizes the truck: from the tyres' bottom to the top of the cab's roof, the roof
lights and their bar excluded, for a truck of size 1 (the median of the side-on frames on the ground). A frame's truck
is height x s px tall: a game drawing every frame at one size scales it by 1 / s about its anchor (the previews'
"-onion-s" images do). ramp carries "surface" instead: its top as a polyline in its frame's px (where the slope's line
meets the ground, the slope's top end, the deck's right end: its cap's outer edge); its anchor is its base line's centre
on the ground. Frames keep the sheet's own pixel size, trimmed to their content, packed in shelves with PAD px of
transparency round each.

How the frames were found (numpy and Pillow only):
  1. Haze: alpha under LOW (10), a cloud a few px round every sprite (much of it pure red), goes to 0.
  2. Figures: 8-connected components (a run-based union-find) of alpha >= CUT (24), in the sheet's four rows (rows of the
     sheet with nothing in them part them). The components of CORE (5,000) px or more are the figures, left to right (7,
     6, 7 and 5; a component that falls into two CORE pieces at alpha >= SPLIT would be parted between them; none does
     on this sheet). A smaller piece (a speck of dust, a spark) joins the figure whose box holds it, or one within JOIN
     (16) px; the ramp and the airborne frames take none, so their loose rocks and the faint shadow streaks under them
     are left out (dust that touches the truck stays).
  3. Soft edges: pixels of alpha LOW..CUT within GROW (3) px of a figure, grown out from its own pixels, are its own.
  4. Ground shadows: a flat dark-grey band under every truck on the ground (and under the dust of air 1 and touchdown 1).
     Its top is the 3rd percentile of the tops of the short (<= 12 px), translucent (median alpha < 225) runs that end a
     column within NEAR_BOTTOM (8) px of the figure's bottom with a gap above (where the band shows on its own). Below
     that row, and below the column's lowest near-black outline pixel (the median over 5 columns, so the tyres keep
     their round bottoms), a pixel goes when it is the shadow's colour (dark grey) or dust the shadow darkens (brownish,
     luminance under DUSK); under a column's first such pixel, or a neighbour's within EVEN (3) px, everything goes, so
     the dust's base ends in an even line rather than a comb. Pieces then left wholly below the band's top under CRUMB
     (150) px go. The ramp keeps everything above its black base line (the deck's black-capped right end overhangs the
     base by ~5 px and stays whole); in the base line's rows only the columns where that line is solid, down to the soft
     row under it (the shadow's tail past the foot and its streak past the box, on the line's rows, go).
  5. Fringe: soft pixels (alpha < SOFT, 64) take the colour of the solid pixels next to them, ring by ring, so no red or
     light rim shows on any background; nothing hides under alpha 0 (the atlas is saved with exact transparency).
Anchor rule: the anchor is where the wheels meet the ground: horizontally the centre of the wheelbase (halfway between the
near rear and front wheels' centres), vertically the bottom of the tyres (the near front tyre's: in the drift's
three-quarter view the lowest one). The wheels are found by masked normalized cross-correlation (NCC) with the idle
frame's front wheel (WHEEL_REF, read off a 10x zoom with a 5 px grid; the rim and the tyre's inner part, WHEEL_R) at
scales 0.70 to 1.15, refined to 0.01 and a sub-pixel peak; a pair is two matches PAIR px apart, level within 45 px, at a
like scale. Drift 1's rear rim is a narrow ellipse half in dust, which the round template misses: WHEEL_FIX gives it,
read by eye. A frame's scale is its front wheel's (the rear one is often in dust, smoke or sparks). On the ground the
anchor's height is the front tyre's bottom (its lowest solid pixel). The tyre's radius at scale 1 (bottom less centre,
over scale, the median of idle, touchdown 2, the drift and spark: 26.4 px) puts every airborne frame's anchor (air,
touchdown 1) at its axles' midpoint plus that radius x its scale straight down: where its tyres' bottoms would be, so
going from ground to air never jumps and a pitching truck turns about its axles (pitched nose up, its rear tyres reach
~16 px below the anchor).
Bodies: register() finds the similarity (scale and shift) that puts one frame's truck on another's: the body window
(half a tyre behind the rear wheel to a tyre past the front one, top down to the tyres' bottom; dust, smoke, flame and
speed lines masked out) scaled by SCALES and matched by masked NCC (FFT) within SEARCH px of where the front wheels put
it, the best scale and position refined by parabolas. The loops' frames (drive, boost) are registered on the loop's
first frame, which is registered on idle, and so are touchdown and spark; drift 3-4 on drift 2. In a loop (and drift
2-4) each frame's own anchor is carried into the first frame's px, the median taken and carried back by each frame's
similarity, so the anchor is fixed to the body and the onion is steady (drive's bounce is held: the truck keeps its
anchor and the dust moves). Where a rear wheel is lost (NCC under REAR_OK), the wheelbase centre is carried over from
the frame it is registered on.
Sizes (s): a registered frame's body scale times its reference's (chained to idle); drift 1-2 (a view no side-on frame
matches) by their roof's height over idle's; the airborne frames (pitched) by their wheels' scale over idle's. height:
idle's tyres-to-roof (the cab's roof is the first row of red under the amber lights, the roof's red trim, less its 1 px
outline: 107 px) times the median size of the side-on frames on the ground; s = size x idle's height / height.
Previews (--previews=<dir>): per animation a strip on its anchors (crosshair) over a checkerboard, mid grey and sunset
orange (ramp: its surface in magenta), an onion skin (every frame at 25% on its anchor) and, for several frames, the
onion with each frame scaled by 1 / s. A changed atlas gets a new version number.
Usage: python3 tools/blitz/sprites/truck.py [--previews=<dir>]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / 'tools/blitz/src/sprites/truck.png'
OUT = ROOT / 'img/blitz/sprites'
NAME = 'truck'
VERSION = 1
PAD = 3

LOW = 10                 # alpha under this is haze
CUT = 24                 # components are found at this alpha
SPLIT = 60               # a component that falls apart at this alpha into two CORE pieces holds two frames
SOFT = 64                # soft pixels under this alpha take their solid neighbours' colour
CORE = 5000              # a component this big is a figure
JOIN = 16                # a small piece joins a figure within this many px
GROW = 3                 # soft edge kept round a figure
EVEN = 3                 # px either side a column's shadow cut reaches
CRUMB = 150              # a piece left wholly in the shadow's rows smaller than this goes
DUSK = 150               # below the shadow's top, dust darker than this is the shadow showing through
NEAR_BOTTOM = 8          # a shadow shows on its own in columns ending this close to the figure's bottom (smoke goes lower)
ROWS = [7, 6, 7, 5]      # figures in sheet rows 1-4
LAYOUT = {(1, 1): ('idle', 0)}
LAYOUT.update({(1, c): ('drive', c - 2) for c in range(2, 8)})
LAYOUT.update({(2, c): ('boost', c - 1) for c in range(1, 7)})
LAYOUT.update({(3, 1): ('ramp', 0)})
LAYOUT.update({(3, c): ('air', c - 2) for c in range(2, 6)})
LAYOUT.update({(3, 6): ('touchdown', 0), (3, 7): ('touchdown', 1)})
LAYOUT.update({(4, c): ('drift', c - 1) for c in range(1, 5)})
LAYOUT.update({(4, 5): ('spark', 0)})
NO_PIECES = {(3, 1), (3, 2), (3, 3), (3, 4), (3, 5)}      # the ramp and the airborne frames take no loose pieces
TRUCKS = ['idle', 'drive', 'boost', 'air', 'touchdown', 'drift', 'spark']
WHEEL_REF = (197.5, 137.5)   # the idle frame's front wheel centre (sheet px)
WHEEL_R = 16                 # the template: the rim and the tyre's inner part (the outer tread is often in dust/smoke)
PAIR = (45, 170)             # a wheel pair's spacing (px)
SCALES = np.round(np.arange(0.80, 1.161, 0.02), 2)   # relative scales tried when registering one frame on another
SEARCH = 12                  # px searched round the expected position
SIDE_ON = ['idle', 'drive', 'boost', 'touchdown', 'spark']   # side-on views, for the height
SIDE = SIDE_ON[1:]           # registered on idle's body
REAR_OK = 0.6                # a rear wheel matched worse than this is lost in dust, smoke or sparks
WHEEL_FIX = {('drift', 0): {0: (137.0, 671.5)}}   # sheet px: drift 1's rear rim (a narrow ellipse half in dust), by eye


# ---------------------------------------------------------------- components (numpy only)
def label(mask):
    """8-connected components of a boolean mask: runs per row joined with a union-find. Returns (labels, count)."""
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
    """Per label: area and box (x0, y0, x1, y1 inclusive)."""
    ys, xs = np.nonzero(lab)
    ls = lab[ys, xs]
    area = np.bincount(ls, minlength=n + 1)
    big = np.iinfo(np.int32).max
    x0 = np.full(n + 1, big); x1 = np.full(n + 1, -1); y0 = np.full(n + 1, big); y1 = np.full(n + 1, -1)
    np.minimum.at(x0, ls, xs); np.maximum.at(x1, ls, xs); np.minimum.at(y0, ls, ys); np.maximum.at(y1, ls, ys)
    return area, [(int(x0[i]), int(y0[i]), int(x1[i]), int(y1[i])) for i in range(n + 1)]


def gap(a, b):
    """Gap in px between two boxes (0 when they touch or overlap)."""
    return max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3], 0)


def shift(v, dy, dx, fill=0):
    out = np.full_like(v, fill)
    H, W = v.shape[:2]
    out[max(dy, 0):H + min(dy, 0), max(dx, 0):W + min(dx, 0)] = v[max(-dy, 0):H + min(-dy, 0), max(-dx, 0):W + min(-dx, 0)]
    return out


NB8 = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def grow(owner, into, steps):
    """Grow the positive labels of owner into the pixels of `into` (unlabelled), a pixel ring at a time."""
    for _ in range(steps):
        free = into & (owner == 0)
        if not free.any():
            break
        new = owner.copy()
        for dy, dx in NB8:
            s = shift(owner, dy, dx)
            take = free & (new == 0) & (s > 0)
            new[take] = s[take]
        if (new == owner).all():
            break
        owner = new
    return owner


# ---------------------------------------------------------------- the sheet
def load():
    im = np.array(Image.open(SRC).convert('RGBA'))
    rgb = im[..., :3].copy()
    A = im[..., 3].copy()
    A[A < LOW] = 0
    return rgb, A


def bands_of(mask):
    rows = mask.any(axis=1)
    out, y, H = [], 0, len(rows)
    while y < H:
        if rows[y]:
            s = y
            while y < H and rows[y]:
                y += 1
            out.append((s, y - 1))
        y += 1
    merged = []
    for b in out:                                    # rows a few px apart belong to one band
        if merged and b[0] - merged[-1][1] <= 5:
            merged[-1] = (merged[-1][0], b[1])
        else:
            merged.append(b)
    return merged


def lum(rgb):
    return 0.3 * rgb[..., 0] + 0.59 * rgb[..., 1] + 0.11 * rgb[..., 2]


def segment(A, log):
    """Returns owner (sheet-sized int32: frame index + 1 per pixel, -1 for pixels left out) and frames: a list of
    dicts {name, k, row, col} in the order of their index."""
    H, W = A.shape
    strong = A >= CUT
    lab, n = label(strong)
    area, box = boxes(lab, n)
    bands = bands_of(strong)
    if len(bands) != len(ROWS):
        raise SystemExit('expected %d rows of sprites, found %d: %s' % (len(ROWS), len(bands), bands))
    log.append('rows: %s' % bands)
    band_of = {}
    for i in range(1, n + 1):
        cy = (box[i][1] + box[i][3]) / 2
        band_of[i] = next(r for r, (a, b) in enumerate(bands) if a <= cy <= b)
    owner = np.zeros((H, W), np.int32)
    frames = []
    fbox = []
    for r in range(len(ROWS)):
        cores = sorted([i for i in range(1, n + 1) if band_of[i] == r and area[i] >= CORE], key=lambda i: box[i][0])
        figs = []                                    # (mask of the figure's pixels inside its box, box)
        for i in cores:
            x0, y0, x1, y1 = box[i]
            m = lab[y0:y1 + 1, x0:x1 + 1] == i
            sl, sn = label(m & (A[y0:y1 + 1, x0:x1 + 1] >= SPLIT))
            sa, sb = boxes(sl, sn)
            big = [j for j in range(1, sn + 1) if sa[j] >= CORE]
            if len(big) < 2:
                figs.append((m, (x0, y0, x1, y1)))
                continue
            seed = np.zeros(m.shape, np.int32)
            for t, j in enumerate(sorted(big, key=lambda j: sb[j][0])):
                seed[sl == j] = t + 1
            seed = grow(seed, m, 10 ** 4)
            log.append('row %d: component %s parted into %d frames' % (r + 1, box[i], len(big)))
            for t in range(len(big)):
                mm = seed == t + 1
                ys, xs = np.nonzero(mm)
                figs.append((mm[ys.min():ys.max() + 1, xs.min():xs.max() + 1],
                             (x0 + xs.min(), y0 + ys.min(), x0 + xs.max(), y0 + ys.max())))
        figs.sort(key=lambda f: f[1][0])
        if len(figs) != ROWS[r]:
            raise SystemExit('row %d: expected %d figures, found %d' % (r + 1, ROWS[r], len(figs)))
        for c, (m, b) in enumerate(figs):
            key = (r + 1, c + 1)
            idx = len(frames) + 1
            name, k = LAYOUT[key]
            frames.append(dict(name=name, k=k, row=r + 1, col=c + 1))
            fbox.append(b)
            sub = owner[b[1]:b[3] + 1, b[0]:b[2] + 1]
            sub[m] = idx
        # the small pieces of this row
        base = len(frames) - ROWS[r]
        for i in range(1, n + 1):
            if band_of[i] != r or area[i] >= CORE:
                continue
            cx, cy = (box[i][0] + box[i][2]) / 2, (box[i][1] + box[i][3]) / 2
            cand = []
            for t in range(ROWS[r]):
                f = frames[base + t]
                if (f['row'], f['col']) in NO_PIECES:
                    continue
                b = fbox[base + t]
                g = 0 if (b[0] <= cx <= b[2] and b[1] <= cy <= b[3]) else gap(box[i], b)
                cand.append((g, t))
            cand.sort()
            if cand and cand[0][0] <= JOIN:
                owner[lab == i] = base + cand[0][1] + 1
            else:
                owner[lab == i] = -1
                if area[i] >= 20:
                    log.append('row %d: left out piece %s (area %d)' % (r + 1, box[i], area[i]))
    # soft edges: grown from each figure's own pixels
    owner = grow(owner, (A > 0) & (A < CUT), GROW)
    owner[(owner == 0) & (A > 0)] = -1
    return owner, frames


# ---------------------------------------------------------------- shadows
def shadowish(rgb):
    r, g, b = [rgb[..., c].astype(np.int16) for c in range(3)]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    return (mx < 100) & (mx - mn <= 40)              # dark grey, or the brownish grey where dust lies over it


def unshadow(rgb, A, m, log, tag):
    """Clear a figure's ground shadow (m: the figure's mask in its box, changed in place). Returns the shadow's top row
    (box px) or None."""
    W = m.shape[1]
    solid = m & (A >= 128)
    if not solid.any():
        return None
    bottom = np.flatnonzero(m.any(axis=1))[-1]
    tops = []
    for x in range(W):
        ys = np.flatnonzero(m[:, x])
        if not ys.size or ys[-1] < bottom - NEAR_BOTTOM:
            continue
        y = ys[-1]
        while y > 0 and m[y - 1, x]:
            y -= 1
        if ys[-1] - y + 1 > 12:
            continue
        if y >= 2 and (m[y - 2:y, x]).any():
            continue
        if np.median(A[y:ys[-1] + 1, x]) >= 225:   # the shadow is translucent; a tyre's edge or a speck of dust is not
            continue
        tops.append(y)
    if len(tops) < 10:
        log.append('%s: no ground shadow' % tag)
        return None
    top = int(np.percentile(tops, 3))
    r, g, b = [rgb[..., c].astype(np.int16) for c in range(3)]
    # the shadow's colour, or dust darkened where it lies over the shadow (brownish; the pale dust above the ground
    # stays)
    dark = shadowish(rgb) | ((lum(rgb.astype(np.float64)) < DUSK) & (r - b >= 25))
    black = m & (A >= 128) & (np.maximum(np.maximum(r, g), b) < 22)
    low = np.array([(np.flatnonzero(black[:, x])[-1] if black[:, x].any() else -1) for x in range(W)])
    H = m.shape[0]
    los, first = np.zeros(W, int), np.full(W, H)
    before = int(m.sum())
    for x in range(W):
        # the outline's lowest row here: the median over 5 columns, so a gap in a tyre's outline leaves no notch
        kk = int(np.median(low[max(x - 2, 0):x + 3]))
        lo = los[x] = max(top, kk + 1)
        col = m[lo:, x] & dark[lo:, x]
        if col.any():
            first[x] = lo + int(np.flatnonzero(col)[0])
        m[lo:, x] &= ~col
    # under the first shadowed pixel of a column (or of a neighbour within EVEN px, so the dust's base ends in an even
    # line, not a comb) nothing stays
    for x in range(W):
        c = max(int(first[max(x - EVEN, 0):x + EVEN + 1].min()), los[x])
        m[c:, x] = False
    cut = before - int(m.sum())
    # what the cut left in the shadow's rows on its own (specks, streaks, crumbs of shadowed dust): pieces lying wholly
    # below the shadow's top, under CRUMB px
    sl, sn = label(m)
    sa, sb = boxes(sl, sn)
    for j in range(1, sn + 1):
        if sb[j][1] >= top and sa[j] < CRUMB:
            m[sl == j] = False
    log.append('%s: ground shadow from row %d (%d free columns, tops %s), %d px cleared' % (
        tag, top, len(tops), np.percentile(tops, [3, 25, 50, 75]).round(1).tolist(), cut))
    return top


# ---------------------------------------------------------------- wheels
def fconv(I, K):
    """Valid-mode correlation of I with K, by FFT."""
    H, W = I.shape
    h, w = K.shape
    S = (H + h, W + w)
    return np.fft.irfft2(np.fft.rfft2(I, S) * np.fft.rfft2(K[::-1, ::-1], S), S)[h - 1:H, w - 1:W]


class Wheels:
    """Masked normalized cross-correlation with the idle frame's front wheel (luminance, transparent = light)."""

    def __init__(self, rgb, A):
        c = WHEEL_REF
        R = 40
        x0, y0 = int(round(c[0])) - R, int(round(c[1])) - R
        sub = self.lum(rgb[y0:y0 + 2 * R + 1, x0:x0 + 2 * R + 1], A[y0:y0 + 2 * R + 1, x0:x0 + 2 * R + 1])
        self.ref = Image.fromarray(sub.astype(np.float32), mode='F')
        self.ref_c = (c[0] - x0, c[1] - y0)
        self.cache = {}

    @staticmethod
    def lum(rgb, A):
        return np.where(A >= 128, lum(rgb.astype(np.float64)), 230.0)

    def template(self, s):
        if s in self.cache:
            return self.cache[s]
        r = int(np.ceil(WHEEL_R * s)) + 1
        n = 2 * r + 1
        # sample the reference so the wheel centre lands on the template's centre pixel
        cx, cy = self.ref_c
        T = np.array(self.ref.transform((n, n), Image.AFFINE, (1 / s, 0, cx - r / s, 0, 1 / s, cy - r / s),
                                        resample=Image.BILINEAR))
        yy, xx = np.mgrid[0:n, 0:n]
        M = (np.hypot(yy - r, xx - r) <= WHEEL_R * s).astype(np.float64)
        self.cache[s] = (T.astype(np.float64), M, r)
        return self.cache[s]

    def ncc_map(self, P, s):
        T, M, r = self.template(s)
        n = M.sum()
        Tz = (T - (T * M).sum() / n) * M
        num = fconv(P, Tz)
        s1 = fconv(P, M)
        s2 = fconv(P * P, M)
        var = np.maximum(s2 - s1 * s1 / n, 1e-3)
        return num / (np.sqrt(var) * np.sqrt((Tz ** 2).sum())), r

    def ncc_at(self, P, s, x, y):
        """NCC with the template at scale s centred on P[y, x] (integers)."""
        T, M, r = self.template(s)
        win = P[y - r:y + r + 1, x - r:x + r + 1]
        if win.shape != T.shape:
            return -1.0
        n = M.sum()
        Tz = (T - (T * M).sum() / n) * M
        w = win * M
        wz = (win - w.sum() / n) * M
        return float((wz * Tz).sum() / (np.sqrt((wz ** 2).sum() * (Tz ** 2).sum()) + 1e-9))

    def find(self, img):
        """img: a figure's RGBA crop. Returns [(cx, cy, scale, score)] for the rear and the front wheel (crop px)."""
        L = self.lum(img[..., :3], img[..., 3])
        B = 50
        P = np.full((L.shape[0] + 2 * B, L.shape[1] + 2 * B), 230.0)
        P[B:-B, B:-B] = L
        peaks = []
        for s in np.round(np.arange(0.70, 1.151, 0.03), 2):
            R, r = self.ncc_map(P, float(s))
            R = R.copy()
            for _ in range(6):                       # a few local peaks per scale
                yy, xx = np.unravel_index(np.argmax(R), R.shape)
                v = R[yy, xx]
                if v < 0.3:
                    break
                peaks.append((float(v), float(s), xx + r, yy + r))
                R[max(yy - 15, 0):yy + 16, max(xx - 15, 0):xx + 16] = -1
        peaks.sort(reverse=True)
        best = None
        for i, a in enumerate(peaks[:60]):
            for b in peaks[i + 1:60]:
                dx, dy = abs(a[2] - b[2]), abs(a[3] - b[3])
                if PAIR[0] <= dx <= PAIR[1] and dy <= 45 and abs(a[1] - b[1]) <= 0.09:
                    sc = a[0] + b[0]
                    if best is None or sc > best[0]:
                        best = (sc, a, b)
        if best is None:
            raise SystemExit('no wheel pair found')
        out = []
        for v, s, x, y in sorted(best[1:], key=lambda p: p[2]):
            # refine: scale to 0.01, then position, then a parabola through the peak
            bs, bx, by, bv = s, int(x), int(y), v
            for _ in range(3):
                for s2 in np.round(np.arange(bs - 0.03, bs + 0.031, 0.01), 2):
                    for yy in range(by - 2, by + 3):
                        for xx in range(bx - 2, bx + 3):
                            q = self.ncc_at(P, float(s2), xx, yy)
                            if q > bv:
                                bs, bx, by, bv = float(s2), xx, yy, q
            f = lambda xx, yy: self.ncc_at(P, bs, xx, yy)
            c0 = bv
            l, rr = f(bx - 1, by), f(bx + 1, by)
            u, d = f(bx, by - 1), f(bx, by + 1)
            ox = 0.5 * (l - rr) / (l - 2 * c0 + rr) if (l - 2 * c0 + rr) < 0 else 0.0
            oy = 0.5 * (u - d) / (u - 2 * c0 + d) if (u - 2 * c0 + d) < 0 else 0.0
            out.append((bx + float(np.clip(ox, -0.5, 0.5)) - B, by + float(np.clip(oy, -0.5, 0.5)) - B, bs, bv))
        return out


def tyre_bottom(img, cx, half=6):
    """The lowest solid pixel's bottom edge within `half` px of a wheel's centre column (crop px)."""
    a = img[..., 3]
    c0, c1 = max(int(cx) - half, 0), min(int(cx) + half, a.shape[1] - 1)
    rows = np.flatnonzero((a[:, c0:c1 + 1] >= 128).any(axis=1))
    return float(rows[-1] + 1)


def body_lum(img):
    """Luminance of the truck's own solid pixels (not dust, smoke, flame or speed lines: those are pale, or saturated
    orange, or blue, or soft); the rest a flat grey."""
    r, g, b, a = [img[..., i].astype(np.float64) for i in range(4)]
    L = lum(img[..., :3].astype(np.float64))
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    fire = (r >= 200) & (g >= 90) & (b <= 120) & (mx - mn >= 110)
    pale = (L >= 120) & (mx - mn <= 0.45 * mx)       # dust, smoke (and the truck's white and chrome, in both frames)
    blue = (b > r + 15) & (L >= 80)                  # speed lines
    ok = (a >= 200) & ~fire & ~pale & ~blue
    return np.where(ok, L, 128.0), ok


def register(d0, d1, tyre):
    """The similarity (scale s, shift tx, ty: a point p of frame d0 lies at s p + t in frame d1) that puts frame d0's truck
    body onto frame d1's (the sheet draws the truck a few percent larger or smaller from frame to frame). The body window
    (from half a tyre behind the rear wheel to a tyre past the front one, from the top down to the tyres' bottom; dust,
    smoke, flame and speed lines masked out) of d0 is scaled by s (SCALES) and matched over d1 by masked NCC (FFT), the
    peak searched within SEARCH px of where the front wheels' offset puts it; the best scale and position are refined by
    parabolas. Returns (s, tx, ty, score)."""
    (rx, ry, _, _), (fx, fy, fs, _) = d0['wheels']
    R = tyre * fs
    x0, x1 = max(int(rx - 0.5 * R), 0), min(int(fx + R), d0['img'].shape[1])
    y0, y1 = 0, min(int(max(ry, fy) + R), d0['img'].shape[0])
    L0, ok0 = body_lum(d0['img'])
    T0 = Image.fromarray(L0[y0:y1, x0:x1].astype(np.float32), mode='F')
    M0 = Image.fromarray(ok0[y0:y1, x0:x1].astype(np.float32), mode='F')
    L1, _ = body_lum(d1['img'])
    B = 40
    P = np.full((L1.shape[0] + 2 * B, L1.shape[1] + 2 * B), 128.0)
    P[B:-B, B:-B] = L1
    (_, _, _, _), (gx1, gy1, gs1, _) = d1['wheels']
    res = []
    for s in SCALES:
        w, h = max(int(round((x1 - x0) * s)), 8), max(int(round((y1 - y0) * s)), 8)
        T = np.array(T0.resize((w, h), Image.BILINEAR), np.float64)
        M = (np.array(M0.resize((w, h), Image.BILINEAR)) >= 0.5).astype(np.float64)
        n = M.sum()
        Tz = (T - (T * M).sum() / n) * M
        num = fconv(P, Tz)
        s1 = fconv(P, M)
        s2 = fconv(P * P, M)
        var = np.maximum(s2 - s1 * s1 / n, 1e-3)
        Rm = num / (np.sqrt(var) * np.sqrt((Tz ** 2).sum()))
        # where the window's corner should land: the front wheel of d0 (at fx - x0, fy - y0 in the window, scaled) on d1's
        ex, ey = gx1 - (fx - x0) * s + B, gy1 - (fy - y0) * s + B
        ya, xa = int(round(ey)) - SEARCH, int(round(ex)) - SEARCH
        sub = np.full((2 * SEARCH + 1, 2 * SEARCH + 1), -1.0)
        sy0, sx0 = max(ya, 0), max(xa, 0)
        sy1, sx1 = min(ya + sub.shape[0], Rm.shape[0]), min(xa + sub.shape[1], Rm.shape[1])
        sub[sy0 - ya:sy1 - ya, sx0 - xa:sx1 - xa] = Rm[sy0:sy1, sx0:sx1]
        yy, xx = np.unravel_index(np.argmax(sub), sub.shape)
        v = float(sub[yy, xx])

        def para(a, c, b):
            den = a - 2 * c + b
            return float(np.clip(0.5 * (a - b) / den, -0.5, 0.5)) if den < 0 else 0.0
        ox = para(sub[yy, xx - 1], v, sub[yy, xx + 1]) if 0 < xx < sub.shape[1] - 1 else 0.0
        oy = para(sub[yy - 1, xx], v, sub[yy + 1, xx]) if 0 < yy < sub.shape[0] - 1 else 0.0
        # the scaled window's corner on d1 (crop px): its pixel u shows d0's pixel x0 + (u + .5) / s - .5
        cx, cy = xa + xx + ox - B, ya + yy + oy - B
        res.append((v, s, cx, cy))
    k = int(np.argmax([r[0] for r in res]))
    v, s, cx, cy = res[k]
    if 0 < k < len(res) - 1:                         # the scale between the steps, the corner taken with it
        a, c, b = res[k - 1][0], v, res[k + 1][0]
        den = a - 2 * c + b
        f = float(np.clip(0.5 * (a - b) / den, -0.5, 0.5)) if den < 0 else 0.0
        o = res[k + 1] if f > 0 else res[k - 1]
        s = s + f * (SCALES[1] - SCALES[0])
        cx, cy = cx + abs(f) * (o[2] - cx), cy + abs(f) * (o[3] - cy)
    # a point p of d0: its window coordinate (p - corner0 + .5) scaled by s lands at corner1 + that - .5
    tx = cx + s * (0.5 - x0) - 0.5
    ty = cy + s * (0.5 - y0) - 0.5
    return s, tx, ty, v


# ---------------------------------------------------------------- the roof (height)
def amber_of(img):
    r, g, b, a = [img[..., i].astype(int) for i in range(4)]
    return (a >= 200) & (r >= 200) & (g >= 140) & (b <= 120) & (r - b >= 110)


def red_of(img):
    r, g, b, a = [img[..., i].astype(int) for i in range(4)]
    return (a >= 200) & (r >= 110) & (g * 100 < r * 50) & (b * 100 < r * 50)


def roof_top(img):
    """The top row of the cab's roof (crop px): in the columns of the roof lights, the first row of red below them (the
    roof's red trim; the median over those columns), less its 1 px outline. None without lights."""
    am = amber_of(img)
    lab, n = label(am)
    area, box = boxes(lab, n)
    big = [i for i in range(1, n + 1) if area[i] >= 6]
    if not big:
        return None
    top = min(box[i][1] for i in big)
    lights = np.zeros_like(am)
    for i in big:
        if box[i][1] <= top + 8:                    # the bar's lamps, not an amber headlight lower down
            lights |= lab == i
    cols = np.flatnonzero(lights.any(axis=0))
    red = red_of(img)
    rows = []
    for x in cols:
        y0 = int(np.flatnonzero(lights[:, x])[-1]) + 1
        ys = np.flatnonzero(red[y0:y0 + 20, x])
        if ys.size:
            rows.append(y0 + int(ys[0]))
    if len(rows) < 5:
        return None
    return float(np.median(rows)) - 1, (int(cols[0]), int(cols[-1]), top)


# ---------------------------------------------------------------- the ramp
def ramp_clean(rgb, A, m, log):
    """The ramp stands on a black base line with its ground shadow round it (a soft tail past the slope's foot, a streak
    right of the box, a faint band under it). Everything above the base line is the ramp's own (the deck's black-capped
    right end overhangs the base line by ~5 px and stays whole). In the base line's rows (its near-black rows, from the
    soft row over them, where the streak starts) only the columns where the base line is solid (alpha >= 180 in its two
    lowest rows) stay, with 1 px either side; below the soft row under it nothing stays. m: the ramp's mask in its box,
    changed in place. Returns the base line's solid columns (x0, x1)."""
    a = np.where(m, A, 0)
    wide = (a >= 200).sum(axis=1)
    base = int(np.flatnonzero(wide >= 0.5 * wide.max())[-1])      # the base line's lowest solid row
    cols = np.flatnonzero((a[base - 1:base + 1] >= 180).all(axis=0))
    x0, x1 = int(cols[0]), int(cols[-1])
    dark = (a >= 180) & (rgb.max(axis=2) < 40)
    top = base                                                     # the base line's top: its near-black rows
    while top > 0 and dark[top - 1, x0:x1 + 1].mean() >= 0.5:
        top -= 1
    lo = top - 1                                                   # the shadow's soft edge reaches a row above it
    before = int(m.sum())
    m[base + 2:] = False
    m[lo:, :max(x0 - 1, 0)] = False
    m[lo:, x1 + 2:] = False
    log.append('ramp: base line rows %d-%d, columns %d-%d; %d px of shadow cleared from row %d down' % (
        top, base, x0, x1, before - int(m.sum()), lo))
    return x0, x1


def ramp_surface(img, log):
    """The ramp's top as a polyline (crop px): the slope's top edge fitted as a straight line to the topmost solid pixel of
    each slope column; its foot where that line meets the ground, its top end where it meets the deck, the deck's right
    end. Returns (points, ground row)."""
    a = img[..., 3]
    H, W = a.shape
    solid = a >= 128
    cols = np.flatnonzero(solid.any(axis=0))
    tops = np.array([int(np.flatnonzero(solid[:, x])[0]) if solid[:, x].any() else H for x in range(W)])
    ground = int(np.flatnonzero(solid.any(axis=1))[-1]) + 1
    deck = int(tops[cols].min())                       # the deck's top
    deck_cols = np.flatnonzero(tops <= deck + 1)
    xl = int(deck_cols[0])
    # the deck's right end: the outer edge of its black cap (its top corner rounds off, so not where the top row ends):
    # the last column whose median alpha over the deck's first rows is at least a quarter, plus that column's coverage
    med = np.median(a[deck:deck + 12].astype(float), axis=0)
    xe = int(np.flatnonzero(med >= 64)[-1])
    xr = xe + med[xe] / 255
    # the slope: columns from a tenth of the way along to just before the deck
    x_a = int(cols[0] + 0.1 * (xl - cols[0]))
    xs = np.arange(x_a, xl - 3)
    ys = tops[xs].astype(float)
    keep = np.ones(len(xs), bool)
    for _ in range(4):
        b, a0 = np.polyfit(xs[keep], ys[keep], 1)
        res = ys - (a0 + b * xs)
        keep = np.abs(res) <= max(1.5, 2.5 * np.median(np.abs(res[keep])))
    x_foot = (ground - a0) / b
    x_lip = (deck - a0) / b
    log.append('ramp: slope top y = %.1f %+.4f x (crop px, %d of %d columns), deck at row %d from x %d to %.1f, ground row %d'
               % (a0, b, int(keep.sum()), len(xs), deck, xl, xr, ground))
    return [[x_foot, float(ground)], [x_lip, float(deck)], [float(xr), float(deck)]], ground


# ---------------------------------------------------------------- finishing
def defringe(img):
    """Soft pixels (alpha < SOFT) take the mean colour of their solid neighbours, ring by ring outwards."""
    rgb = img[..., :3].astype(np.float64)
    a = img[..., 3]
    done = a >= SOFT
    todo = (a > 0) & ~done
    for _ in range(12):
        if not todo.any():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros(a.shape)
        for dy, dx in NB8:
            sd = shift(done, dy, dx, False)
            acc += np.where(sd[..., None], shift(rgb, dy, dx), 0)
            cnt += sd
        take = todo & (cnt > 0)
        rgb[take] = acc[take] / cnt[take][:, None]
        done = done | take
        todo = todo & ~take
    out = img.copy()
    out[..., :3] = np.clip(np.round(rgb), 0, 255).astype(np.uint8)
    out[a == 0] = 0
    return out


def crop_of(rgb, A, mask, box):
    """RGBA of the pixels in mask (box-sized, box = (x0, y0, x1, y1) on the sheet)."""
    x0, y0, x1, y1 = box
    img = np.zeros((y1 - y0 + 1, x1 - x0 + 1, 4), np.uint8)
    img[..., :3] = rgb[y0:y1 + 1, x0:x1 + 1]
    img[..., 3] = np.where(mask, A[y0:y1 + 1, x0:x1 + 1], 0)
    img[img[..., 3] == 0] = 0
    return img


def trim(img, ax, ay):
    ys, xs = np.nonzero(img[..., 3])
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    return img[y0:y1 + 1, x0:x1 + 1], ax - x0, ay - y0, (int(x0), int(y0))


FPS = {'idle': (1, False), 'drive': (12, True), 'boost': (14, True), 'ramp': (1, False), 'air': (8, False),
       'touchdown': (10, False), 'drift': (10, False), 'spark': (1, False)}
ORDER = ['idle', 'drive', 'boost', 'ramp', 'air', 'touchdown', 'drift', 'spark']
GROUPS = {'drive': [0, 1, 2, 3, 4, 5], 'boost': [0, 1, 2, 3, 4, 5], 'drift': [1, 2, 3]}   # one anchor on the body
ATLAS_W = 2048


def pack(frames):
    """Shelf packing, tallest first, PAD px of transparency round every frame. Returns (W, H, [(x, y)])."""
    order = sorted(range(len(frames)), key=lambda i: -frames[i].shape[0])
    x, y, shelf, pos = PAD, PAD, 0, [None] * len(frames)
    for i in order:
        h, w = frames[i].shape[:2]
        if x + w + PAD > ATLAS_W:
            x, y, shelf = PAD, y + shelf + 2 * PAD, 0
        pos[i] = (x, y)
        x += w + 2 * PAD
        shelf = max(shelf, h)
    return ATLAS_W, y + shelf + PAD, pos


def checker(w, h, s=8):
    yy, xx = np.mgrid[0:h, 0:w]
    c = np.where(((yy // s) + (xx // s)) % 2 == 0, 205, 245).astype(np.uint8)
    return Image.fromarray(np.dstack([c, c, c, np.full_like(c, 255)]))


def cross(dr, x, y, r=9):
    """The anchor: a cyan crosshair outlined in black, readable on any background."""
    for c, w in (((0, 0, 0, 255), 3), ((0, 230, 255, 255), 1)):
        dr.line([(x - r, y), (x + r, y)], fill=c, width=w)
        dr.line([(x, y - r), (x, y + r)], fill=c, width=w)


def previews(anims, d):
    d = Path(d)
    d.mkdir(parents=True, exist_ok=True)
    for name in ORDER:
        fr = anims[name]
        L = max(int(np.ceil(f['ax'])) for f in fr) + 6
        R = max(int(np.ceil(f['img'].shape[1] - f['ax'])) for f in fr) + 6
        U = max(int(np.ceil(f['ay'])) for f in fr) + 6
        D = max(int(np.ceil(f['img'].shape[0] - f['ay'])) for f in fr) + 6
        cw, ch = L + R, U + D
        rows = []
        for bg in ('checker', (128, 128, 128, 255), (240, 138, 75, 255)):
            strip = checker(cw * len(fr), ch) if bg == 'checker' else Image.new('RGBA', (cw * len(fr), ch), bg)
            dr = ImageDraw.Draw(strip)
            for i, f in enumerate(fr):
                ox, oy = i * cw + L - int(round(f['ax'])), U - int(round(f['ay']))
                strip.alpha_composite(Image.fromarray(f['img']), (ox, oy))
                cross(dr, i * cw + L, U)
                dr.line([(i * cw, 0), (i * cw, ch)], fill=(0, 0, 0, 90))
            rows.append(strip)
        out = Image.new('RGBA', (cw * len(fr), ch * 3))
        for i, r in enumerate(rows):
            out.paste(r, (0, ch * i))
        if name == 'ramp' and 'surface' in fr[0]:       # the slope and deck the game drives on, in magenta
            for r in range(3):
                pts = [(L - fr[0]['ax'] + px, U - fr[0]['ay'] + py + ch * r) for px, py in fr[0]['surface']]
                ImageDraw.Draw(out).line(pts, fill=(255, 0, 255, 255), width=1)
        out.convert('RGB').save(d / ('%s-strip.png' % name))
        on = Image.new('RGBA', (cw, ch), (128, 128, 128, 255))
        for f in fr:
            arr = f['img'].copy()
            arr[..., 3] = (arr[..., 3].astype(np.float32) * 0.25).astype(np.uint8)
            on.alpha_composite(Image.fromarray(arr), (L - int(round(f['ax'])), U - int(round(f['ay']))))
        cross(ImageDraw.Draw(on), L, U)
        on = on.resize((cw * 2, ch * 2), Image.NEAREST)
        on.convert('RGB').save(d / ('%s-onion.png' % name))
        if len(fr) > 1 and all(f.get('s') for f in fr):
            # the same with each frame scaled by 1 / s about its anchor (as a game evening out the sizes would draw it)
            on = Image.new('RGBA', (cw, ch), (128, 128, 128, 255))
            for f in fr:
                k = 1 / f['s']
                im = Image.fromarray(f['img']).resize((max(1, round(f['img'].shape[1] * k)), max(1, round(f['img'].shape[0] * k))),
                                                      Image.BILINEAR)
                arr = np.array(im)
                arr[..., 3] = (arr[..., 3].astype(np.float32) * 0.25).astype(np.uint8)
                on.alpha_composite(Image.fromarray(arr), (L - int(round(f['ax'] * k)), U - int(round(f['ay'] * k))))
            cross(ImageDraw.Draw(on), L, U)
            on.resize((cw * 2, ch * 2), Image.NEAREST).convert('RGB').save(d / ('%s-onion-s.png' % name))


def main():
    log = []
    try:
        build(log)
    finally:
        print('\n'.join(log))


def build(log):
    prev = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--previews=')), None)
    rgb, A = load()
    owner, frames = segment(A, log)
    wheels = Wheels(rgb, A)
    figs = {}                                        # name -> list of dicts (img, origin on the sheet)
    for idx, f in enumerate(frames, start=1):
        ys, xs = np.nonzero(owner == idx)
        box = (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))
        m = owner[box[1]:box[3] + 1, box[0]:box[2] + 1] == idx
        tag = '%s %d' % (f['name'], f['k'] + 1)
        base_cols = None
        if f['name'] == 'ramp':
            base_cols = ramp_clean(rgb[box[1]:box[3] + 1, box[0]:box[2] + 1], A[box[1]:box[3] + 1, box[0]:box[2] + 1], m, log)
        else:
            unshadow(rgb[box[1]:box[3] + 1, box[0]:box[2] + 1], A[box[1]:box[3] + 1, box[0]:box[2] + 1], m, log, tag)
        img = crop_of(rgb, A, m, box)
        figs.setdefault(f['name'], []).append(dict(img=img, origin=box[:2], k=f['k'], base_cols=base_cols))
    for name in figs:
        figs[name].sort(key=lambda d: d['k'])
    # wheels and the tyre's radius
    rad = []
    for name in TRUCKS:
        for k, d in enumerate(figs[name]):
            w = wheels.find(d['img'])
            for t, (sx, sy) in WHEEL_FIX.get((name, k), {}).items():
                ox, oy = d['origin']
                w[t] = (sx - ox, sy - oy, w[t][2], 1.0)
                log.append('%s %d: %s wheel read by eye at (%.1f, %.1f)' % (name, k + 1, ('rear', 'front')[t], sx - ox, sy - oy))
            d['wheels'] = w
            d['grounded'] = not (name == 'air' or (name == 'touchdown' and k == 0))
            d['bottom'] = tyre_bottom(d['img'], w[1][0])
            line = '%s %d: wheels rear (%.1f, %.1f) s %.2f r %.3f, front (%.1f, %.1f) s %.2f r %.3f, front tyre bottom %.1f (%.1f below its centre)' % (
                name, k + 1, w[0][0], w[0][1], w[0][2], w[0][3], w[1][0], w[1][1], w[1][2], w[1][3],
                d['bottom'], d['bottom'] - w[1][1])
            if name in ('idle', 'touchdown', 'drift', 'spark') and d['grounded']:
                rad.append((d['bottom'] - w[1][1]) / w[1][2])
            log.append(line)
    tyre = float(np.median(rad))
    log.append('tyre radius at scale 1: %.2f px (median of %d frames on the ground: %s)' % (tyre, len(rad), [round(r, 1) for r in rad]))
    # bodies: each side-on frame registered on a reference body (a loop's on its first frame, which is clean; that one
    # and the single frames on idle's), each drift frame on drift 2: scale and shift
    ref = figs['idle'][0]
    (irx, _, irs, _), (ifx, _, ifs, _) = ref['wheels']
    ref['reg'], ref['ref'], ref['size'] = (1.0, 0.0, 0.0, 1.0), ref, 1.0
    for name in SIDE + ['drift']:
        fr = figs[name]
        grp = GROUPS.get(name, [])
        for k, d in enumerate(fr):
            on = fr[grp[0]] if k in grp and k != grp[0] else (ref if name in SIDE else None)
            if on is None:
                continue
            d['reg'], d['ref'] = register(on, d, tyre), on
            log.append('%s %d: on %s: scale %.3f, shift (%+.1f, %+.1f), ncc %.3f' % (
                (name, k + 1, 'idle' if on is ref else '%s %d' % (name, grp[0] + 1)) + d['reg']))

    def own(d):
        """A frame's own anchor: its wheels' midpoint (its reference body's carried over when the rear wheel is lost in
        dust, smoke or sparks), the front tyre's bottom on the ground or the tyres' bottom (axles + radius) in the air."""
        (rx, ry, _, rv), (fx, fy, fs, _) = d['wheels']
        lost = rv < REAR_OK and 'reg' in d and d['ref'] is not d
        if lost:
            (qx, _, _, _), (px, _, _, _) = d['ref']['wheels']
            x, wy = d['reg'][0] * (qx + px) / 2 + d['reg'][1], fy
        else:
            x, wy = (rx + fx) / 2, (ry + fy) / 2
        return (x, d['bottom'] if d['grounded'] else wy + tyre * fs), not lost
    # anchors
    for name in TRUCKS:
        fr = figs[name]
        grp = GROUPS.get(name, [])
        if grp:
            # the group's own anchors brought into its first frame's px by each frame's registration, the median taken,
            # then carried back: one anchor fixed to the body
            g0 = grp[0]
            sh = {k: (1.0, 0.0, 0.0, 1.0) if k == g0 else fr[k]['reg'] for k in grp}
            mine = {k: own(fr[k])[0] for k in grp}
            bx = float(np.median([(mine[k][0] - sh[k][1]) / sh[k][0] for k in grp]))
            by = float(np.median([(mine[k][1] - sh[k][2]) / sh[k][0] for k in grp]))
        for k, d in enumerate(fr):
            (rx, ry, _, _), (fx, fy, fs, _) = d['wheels']
            (ox, oy), both = own(d)
            if k in grp:
                d['ax'], d['ay'] = sh[k][0] * bx + sh[k][1], sh[k][0] * by + sh[k][2]
                how = 'body: scale %.3f shift (%+.1f, %+.1f) ncc %.3f on frame %d; this frame alone (%.1f, %.1f)' % (
                    sh[k] + (g0 + 1, ox, oy))
            else:
                d['ax'], d['ay'] = ox, oy
                how = 'on the ground' if d['grounded'] else 'airborne: axles + tyre radius x %.2f' % fs
            if not both:
                how += ' (rear wheel lost: the wheelbase carried over)'
            log.append('%s %d: anchor (%.1f, %.1f), %s' % (name, k + 1, d['ax'], d['ay'], how))
    # each frame's size against idle's: a registered frame's body scale times its reference's size (the loops through
    # their first frame); drift 1 and 2 (a view no side-on frame matches) by their roof's height over idle's; the
    # airborne frames (pitched) by their wheels' scale (the mean of both) over idle's
    rt = roof_top(ref['img'])
    h_idle = ref['ay'] - rt[0]
    log.append('idle: roof at row %.1f (lights x %d-%d from row %d), height %.1f' % (rt[0], rt[1][0], rt[1][1], rt[1][2], h_idle))

    def size_of(d):
        if 'size' not in d:
            if 'reg' in d:
                d['size'] = d['reg'][0] * size_of(d['ref'])
            elif d['grounded']:
                d['size'] = (d['ay'] - roof_top(d['img'])[0]) / h_idle
            else:
                (_, _, rs, _), (_, _, fs, _) = d['wheels']
                d['size'] = (rs + fs) / (irs + ifs)
        return d['size']
    for name in TRUCKS:
        for d in figs[name]:
            size_of(d)
    # the ramp: its base's centre on the ground
    d = figs['ramp'][0]
    surface, ground = ramp_surface(d['img'], log)
    x0, x1 = d['base_cols']                         # the base line's solid columns (the deck's cap overhangs it)
    d['ax'] = (x0 + x1 + 1) / 2
    d['ay'] = float(ground)
    d['surface'] = surface
    log.append('ramp: anchor (%.1f, %.1f), surface %s' % (d['ax'], d['ay'], [[round(float(v), 1) for v in p] for p in surface]))
    # the truck's height: tyre bottom (anchor) to the cab's roof, the lights excluded, measured on idle and carried to
    # every frame by its size; "height" is the median over the side-on frames on the ground, "s" each frame's size on it
    for name in SIDE_ON + ['drift']:
        for k, d in enumerate(figs[name]):
            r2 = roof_top(d['img'])
            if r2 is not None and d['grounded']:
                log.append('%s %d: roof measured %.1f, by its size %.1f' % (name, k + 1, d['ay'] - r2[0], h_idle * d['size']))
    hs = [h_idle * d['size'] for name in SIDE_ON for d in figs[name] if d['grounded']]
    height = float(np.median(hs))
    log.append('height: median %.1f px over %d frames (%.1f-%.1f)' % (height, len(hs), min(hs), max(hs)))
    for name in TRUCKS:
        for d in figs[name]:
            d['s'] = h_idle * d['size'] / height
        log.append('%s: sizes %s' % (name, [round(float(d['s']), 3) for d in figs[name]]))
    # finish, trim, pack
    anims = {}
    for name in ORDER:
        anims[name] = []
        for d in figs[name]:
            img = defringe(d['img'])
            img, ax, ay, (x0, y0) = trim(img, d['ax'], d['ay'])
            anims[name].append(dict(img=img, ax=ax, ay=ay, off=(x0, y0), s=d.get('s')))
    off = anims['ramp'][0]['off']
    surface = [[round(float(p[0] - off[0]), 1), round(float(p[1] - off[1]), 1)] for p in figs['ramp'][0]['surface']]
    anims['ramp'][0]['surface'] = surface
    flat = [f for an in ORDER for f in anims[an]]
    W, H, pos = pack([f['img'] for f in flat])
    atlas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for f, (x, y) in zip(flat, pos):
        atlas.paste(Image.fromarray(f['img']), (x, y))
        f['x'], f['y'] = x, y
    OUT.mkdir(parents=True, exist_ok=True)
    stem = '%s-v%d' % (NAME, VERSION)
    webp = OUT / (stem + '.webp')
    atlas.save(webp, 'WEBP', lossless=True, method=6, exact=True)   # transparent px stay (0, 0, 0, 0)
    if webp.stat().st_size > 1_500_000:
        atlas.save(webp, 'WEBP', quality=90, alpha_quality=100, method=6)
    log.append('atlas %dx%d, %s %d bytes' % (W, H, webp.name, webp.stat().st_size))
    doc = {'sheet': NAME, 'image': 'img/blitz/sprites/%s.webp' % stem, 'helmet': None, 'height': round(height, 1),
           'anims': {}}
    for an in ORDER:
        fps, loop = FPS[an]
        e = {'fps': fps, 'loop': loop}
        if an == 'ramp':
            e['surface'] = surface
        e['frames'] = []
        for f in anims[an]:
            fr = {'x': f['x'], 'y': f['y'], 'w': int(f['img'].shape[1]), 'h': int(f['img'].shape[0]),
                  'ax': round(float(f['ax']), 1), 'ay': round(float(f['ay']), 1)}
            if f['s'] is not None:
                fr['s'] = round(float(f['s']), 3)
            e['frames'].append(fr)
        doc['anims'][an] = e
    (OUT / (stem + '.json')).write_text(json.dumps(doc, separators=(',', ':')) + '\n')
    if prev:
        previews(anims, prev)


if __name__ == '__main__':
    main()
