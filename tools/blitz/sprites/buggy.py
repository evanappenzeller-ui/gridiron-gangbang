"""Blitz Breakout's buggy ride: Evan's buggy sprite sheet (Dec 1 2026) as one sprite atlas.

Source: tools/blitz/src/sprites/buggy.png (2172 x 724 RGBA, real transparency, no labels): a red and grey off-road buggy
with a bar of roof lights, driven by the player in red #7. Row 1: the empty buggy (frames 1, 2, 4), the player running
(3), climbing in (5), seated (6, 7). Row 2: driving, the dust growing (1-5), a fire boost behind it (6-7). Row 3: the
buggy going up a wooden ramp (1), airborne (2-5, loose rocks below), landing in dust (6-8). Row 4: effects: dust puffs
(a speck and four sizes), a burst of rocks, four fire bursts, a dirt arc and two sets of skid marks.

Writes img/blitz/sprites/buggy-v1.webp (one atlas, lossless while it stays under 1.5 MB) and buggy-v1.json ({sheet,
image, helmet, anims: {name: {fps, loop, frames: [{x, y, w, h, ax, ay}]}}}): x, y, w, h the frame's box in the atlas,
ax, ay its anchor in that box's own pixels. Animations: park (row 1 frame 1), runner (row 1 frame 3), mount (row 1
frames 5-7), drive (row 2 frames 1-5, loop), boost (row 2 frames 6-7, loop), launch (row 3 frame 1, the buggy cut off
its ramp), ramp (the ramp alone), air (row 3 frames 2-5, the loose rocks left out), touchdown (row 3 frames 6-8), and
the effects fxDust (5: the speck, then the four puffs), fxRocks (1), fxFire (4), fxArc (1), fxSkid (2: the two sets of
skid marks). Every animation of the player (and park and ramp, from mount and launch) also carries its own "helmet": the
sheet draws its people at different sizes (the runner and the player climbing in about 31 px, the seated driver 23-24
in rows 1-2 and 20-21 in row 3), and ramp carries "surface" (the slope's foot and lip, in its frame's px) and "launchAt" (where the sheet puts
launch's anchor, relative to ramp's anchor). Frames keep the sheet's own pixel size, trimmed to their content, packed in
shelves with PAD px of transparency round each.

How the frames were found (numpy and Pillow only):
  1. Haze: alpha under LOW (10), a cloud up to 15 px round every sprite (some of it pure red), goes to 0.
  2. Figures: 8-connected components (a run-based union-find) of alpha >= CUT (24), in the sheet's four rows (rows of
     the sheet with nothing in them part them). In rows 1-3 the components of CORE (5,000) px or more are the figures,
     left to right (7, 7 and 8, checked). Landing 6 and 7 touch through their dust: a component that falls into two
     CORE pieces at alpha >= SPLIT (60) is parted between them by growing both through it a pixel at a time. A smaller
     piece (a speed line, a pebble, a speck of dust) joins the figure whose box holds it, or one within JOIN (16) px; the
     ramp frame and the airborne frames take none (their rocks are left out). Row 4's pieces are sorted by colour:
     pale dust (each piece a puff), dark rocks (one burst), saturated fire (four cores, each spark joining the nearest),
     and brown to the right of the fire (the arc, then the two skid marks, specks joining the nearest).
  3. Soft edges: pixels of alpha LOW..CUT within GROW (3) px of a figure, grown out from its own pixels, are its own.
  4. Ground shadows: a flat dark grey ellipse under every grounded figure. Its top is found where it shows on its own (a
     short run at the frame's bottom with a gap above it); below that row, a pixel goes when it is shadow-coloured
     (dark grey, or the brownish grey where dust lies over it) and below its column's lowest near-black outline pixel
     (the median over 5 columns, so a gap in a tyre's outline leaves no notch), so tyres sunk into the shadow keep their
     round bottoms and the dust keeps its pale body. The runner's back foot stands on a grey slab (a contact shadow):
     RUNNER_SLAB clears it. Specks the cut leaves go.
  5. The ramp: the plank's top is fitted from its wood (orange tan) as a straight line; the ramp is everything from EDGE
     px above that line down (its dark top edge and soft rim) and the box at its top end, except what lies inside a near
     tyre (drawn over the edge); the buggy is the rest, less the dust thrown up at the ramp's foot (what lies apart from
     the buggy once its rear tyre is taken out). Where a tyre or the dust covered the ramp's top edge, each column's edge
     is redrawn from the nearest clean column of the slope, moved along it with sub-pixel (premultiplied) sampling. The
     ramp's ground shadow right of its box goes.
  6. Fringe: soft pixels (alpha < SOFT, 64) take the colour of the solid pixels next to them, ring by ring, so no red
     or light rim shows on any background; nothing hides under alpha 0 (the atlas is saved with exact transparency).
Anchor rule: the anchor is where the wheels meet the ground: horizontally the centre of the wheelbase (halfway between
the near rear and front wheels' centres), vertically the bottom of the tyres. The wheels are found by masked normalized
cross-correlation with the park frame's front wheel (WHEEL_REF, read off a 6x zoom with a 10 px grid; the rim and the
tyre's inner part, WHEEL_R) at scales 0.70 to 1.12, refined to 0.01 and a sub-pixel peak; a pair is two matches 80-190
px apart, level within 60 px, at a like scale. A frame's scale is its front wheel's (the rear one is often in dust or
fire). Grounded frames (park, mount, touchdown 2-3) put the anchor's height at the front tyre's bottom. The tyre's
radius at scale 1 (bottom less centre, over scale, the median of the grounded frames: 33.7 px) puts every airborne
frame's (launch, air, touchdown 1) at its wheels' midpoint plus that radius x its scale straight down: the point where
its tyres' bottoms are, so going from ground to air never jumps and a pitching buggy turns about its axles. The loops
(drive, boost) stand on their own tyres and are registered on the body across: vertically every frame's anchor is its
front tyre's bottom (the dust lying on the ground ends there too), so a loop never hovers or sinks and drive goes into
boost without a step; horizontally each frame's buggy (from half a tyre behind the rear wheel to a tyre past the front
one, down to the axles, without dust, fire or soft speed lines) is matched to the first frame's by NCC, each frame's
wheelbase centre is carried into the first frame by that shift, the loop takes the median and carries it back, so the
body never slides. Drive's body then holds within half a pixel over the ground; boost's second frame is drawn about 4%
larger than its first (wheelbase 123 px against 118, 155 px tall against 149), so over the same planted tyres its body
rises about 4 px and falls back: a rumble the art draws, which no anchor can take out without lifting a tyre off the
ground (split so neither tyre floats or sinks more than 1 px, it would still bob over 2 px). runner: the centre of the
player's red, at the soles. ramp: the centre of its base, on the ground. Effects: dust, arc and skid lie on the ground
(the bottom centre: the middle of the piece's width, its lowest solid row); rocks the alpha-weighted centre; fire the
centre of its white-hot core.
helmet: as runner.py measures it: the width (source px) of the red helmet shell from its crown down (facemask and outline
excluded; the crown the topmost red piece of 120+ px), the median over the 19 frames showing the player: 22.
Previews (strips on checker, grey and orange aligned on their anchors with a crosshair, and onion skins at 25%) go to
--previews=<dir>. A changed atlas gets a new version number.
Usage: python3 tools/blitz/sprites/buggy.py [--previews=<dir>]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / 'tools/blitz/src/sprites/buggy.png'
OUT = ROOT / 'img/blitz/sprites'
NAME = 'buggy'
VERSION = 1
PAD = 3

LOW = 10                 # alpha under this is haze
CUT = 24                 # components are found at this alpha
SPLIT = 60               # a component that falls apart at this alpha into two CORE pieces holds two frames
SOFT = 64                # soft pixels under this alpha take their solid neighbours' colour
CORE = 5000              # a component this big is a figure
JOIN = 16                # a small piece joins a figure within this many px
GROW = 3                 # soft edge kept round a figure
ROWS = [7, 7, 8]         # figures in sheet rows 1-3
# sheet row, frame (1-based) -> name; frames 2 and 4 of row 1 (the empty buggy again) are not used
LAYOUT = {
    (1, 1): ('park', 0), (1, 3): ('runner', 0), (1, 5): ('mount', 0), (1, 6): ('mount', 1), (1, 7): ('mount', 2),
    (2, 1): ('drive', 0), (2, 2): ('drive', 1), (2, 3): ('drive', 2), (2, 4): ('drive', 3), (2, 5): ('drive', 4),
    (2, 6): ('boost', 0), (2, 7): ('boost', 1),
    (3, 1): ('launch', 0), (3, 2): ('air', 0), (3, 3): ('air', 1), (3, 4): ('air', 2), (3, 5): ('air', 3),
    (3, 6): ('touchdown', 0), (3, 7): ('touchdown', 1), (3, 8): ('touchdown', 2),
}
NO_PIECES = {(3, 1), (3, 2), (3, 3), (3, 4), (3, 5)}      # the ramp frame and the airborne ones take no loose pieces
GROUNDED = {'park', 'runner', 'mount', 'drive', 'boost', 'touchdown'}
# The runner's back foot stands on a grey slab drawn under it (a contact shadow), sheet px: everything from row 161
# down, the slab left of the shoe (x <= 699) from row 156, and right of the shoe's toe (x >= 711) from row 159.
RUNNER_SLAB = [(683, 161, 840, 180), (683, 156, 699, 180), (711, 159, 840, 180)]
WHEEL_REF = (243.3, 137.5)   # the park frame's front wheel centre (sheet px)
WHEEL_R = 24                 # the template: the rim and the tyre's inner part (the outer tread is often in dust/fire)
EDGE = 8                     # the ramp plank's dark top edge (and its soft rim) above its wood
EDGE_IN = 5                  # and the wood's own top rows, redrawn with it
TYRE_GUESS = 34              # a tyre's radius at wheel scale 1 (33.7 measured below)
FAR = 20                     # the far-side wheel shows this far right of the near one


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


def segment(rgb, A, log):
    """Returns owner (sheet-sized int32: frame index + 1 per pixel, -1 for pixels left out) and frames: a list of
    dicts {name, k, row, col} in the order of their index."""
    H, W = A.shape
    strong = A >= CUT
    lab, n = label(strong)
    area, box = boxes(lab, n)
    bands = bands_of(strong)
    if len(bands) != 4:
        raise SystemExit('expected 4 rows of sprites, found %d: %s' % (len(bands), bands))
    log.append('rows: %s' % bands)
    band_of = {}
    for i in range(1, n + 1):
        cy = (box[i][1] + box[i][3]) / 2
        band_of[i] = next(r for r, (a, b) in enumerate(bands) if a <= cy <= b)
    owner = np.zeros((H, W), np.int32)
    frames = []
    fbox = []
    for r in range(3):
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
            name, k = LAYOUT.get(key, ('unused', c))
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
    fx = fx_groups(rgb, A, lab, area, box, [i for i in range(1, n + 1) if band_of[i] == 3], log)
    for name, groups in fx.items():
        for k, g in enumerate(groups):
            frames.append(dict(name=name, k=k, row=4, col=None))
            owner[np.isin(lab, g)] = len(frames)
    # soft edges: grown from each figure's own pixels
    owner = grow(owner, (A > 0) & (A < CUT), GROW)
    owner[(owner == 0) & (A > 0)] = -1
    return owner, frames


FX = ['fxDust', 'fxRocks', 'fxFire', 'fxArc', 'fxSkid']


def fx_kind(rgb, A, m):
    sel = m & (A >= 128)
    if not sel.any():
        sel = m
    r, g, b = [float(rgb[..., c][sel].mean()) for c in range(3)]
    mx, mn = max(r, g, b), min(r, g, b)
    sat = (mx - mn) / max(mx, 1)
    if sat >= 0.6 and r >= 180:
        return 'fire'
    if mx >= 150 and sat < 0.45:
        return 'dust'
    return 'brown'


def fx_groups(rgb, A, lab, area, box, ids, log):
    """Row 4: each piece classed by colour. Dust: a frame per piece (left to right: the speck, then the puffs). Fire:
    the four pieces of 1,000+ px, each spark joining the nearest. Brown pieces left of the fire are the rock burst (one
    frame); right of it the pieces of 1,500+ px are the arc (the first) and the two skid marks, specks joining the
    nearest."""
    kind = {}
    for i in ids:
        x0, y0, x1, y1 = box[i]
        kind[i] = fx_kind(rgb[y0:y1 + 1, x0:x1 + 1], A[y0:y1 + 1, x0:x1 + 1], lab[y0:y1 + 1, x0:x1 + 1] == i)
    cx = lambda i: (box[i][0] + box[i][2]) / 2
    dust = sorted([i for i in ids if kind[i] == 'dust' and area[i] >= 100], key=cx)
    fire_cores = sorted([i for i in ids if kind[i] == 'fire' and area[i] >= 1000], key=cx)
    if len(fire_cores) != 4:
        raise SystemExit('effects: expected 4 fires, found %d' % len(fire_cores))
    fx0, fx1 = box[fire_cores[0]][0], box[fire_cores[-1]][2]
    rocks = [i for i in ids if kind[i] == 'brown' and box[i][2] < fx0]
    right_cores = sorted([i for i in ids if kind[i] == 'brown' and box[i][0] > fx1 - 5 and area[i] >= 1500], key=cx)
    if len(right_cores) != 3:
        raise SystemExit('effects: expected an arc and two skid marks, found %d pieces' % len(right_cores))
    groups = {'fxDust': [[i] for i in dust], 'fxRocks': [rocks], 'fxFire': [[i] for i in fire_cores],
              'fxArc': [[right_cores[0]]], 'fxSkid': [[right_cores[1]], [right_cores[2]]]}
    used = set(dust) | set(rocks) | set(fire_cores) | set(right_cores)
    for i in ids:
        if i in used:
            continue
        pool = groups['fxFire'] if kind[i] == 'fire' else (groups['fxArc'] + groups['fxSkid'] if cx(i) > fx1 - 5 else [])
        if kind[i] == 'dust' or not pool:
            log.append('effects: left out piece %s (area %d, %s)' % (box[i], area[i], kind[i]))
            continue
        d = min((min(gap(box[i], box[j]) for j in g), t) for t, g in enumerate(pool))
        if d[0] <= 30:
            pool[d[1]].append(i)
        else:
            log.append('effects: left out piece %s (area %d)' % (box[i], area[i]))
    for k, gs in groups.items():
        log.append('%s: %d frames %s' % (k, len(gs), [[box[i] for i in sorted(g, key=lambda i: -area[i])][:1] + ['+%d' % (len(g) - 1)] for g in gs]))
    return groups


# ---------------------------------------------------------------- shadows
def shadowish(rgb):
    r, g, b = [rgb[..., c].astype(np.int16) for c in range(3)]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    return (mx < 100) & (mx - mn <= 40)              # dark grey, or the brownish grey where dust lies over it


def unshadow(rgb, A, m, log, tag):
    """Clear a grounded figure's ground shadow (m: the figure's mask in its box, changed in place). Returns the shadow's
    top row (box px) or None."""
    W = m.shape[1]
    solid = m & (A >= 128)
    if not solid.any():
        return None
    bottom = np.flatnonzero(m.any(axis=1))[-1]
    tops = []
    for x in range(W):
        ys = np.flatnonzero(m[:, x])
        if not ys.size or ys[-1] < bottom - 2:
            continue
        y = ys[-1]
        while y > 0 and m[y - 1, x]:
            y -= 1
        if ys[-1] - y + 1 > 12:
            continue
        if y >= 2 and (m[y - 2:y, x]).any():
            continue
        tops.append(y)
    if len(tops) < 10:
        log.append('%s: no ground shadow' % tag)
        return None
    top = int(np.percentile(tops, 3))
    dark = shadowish(rgb)
    r, g, b = [rgb[..., c].astype(np.int16) for c in range(3)]
    black = m & (A >= 128) & (np.maximum(np.maximum(r, g), b) < 22)
    low = np.array([(np.flatnonzero(black[:, x])[-1] if black[:, x].any() else -1) for x in range(W)])
    cut = 0
    for x in range(W):
        # the outline's lowest row here: the median over 5 columns, so a gap in a tyre's outline leaves no notch
        kk = int(np.median(low[max(x - 2, 0):x + 3]))
        lo = max(top, kk + 1)
        col = m[lo:, x] & dark[lo:, x]
        cut += int(col.sum())
        m[lo:, x] &= ~col
    # specks the cut left in the shadow's rows
    sub = m[top:]
    sl, sn = label(sub)
    sa, _ = boxes(sl, sn)
    for j in range(1, sn + 1):
        if sa[j] < 12:
            sub[sl == j] = False
    log.append('%s: ground shadow from row %d (%d free columns), %d px cleared' % (tag, top, len(tops), cut))
    return top


# ---------------------------------------------------------------- wheels
def fconv(I, K):
    """Valid-mode correlation of I with K, by FFT."""
    H, W = I.shape
    h, w = K.shape
    S = (H + h, W + w)
    return np.fft.irfft2(np.fft.rfft2(I, S) * np.fft.rfft2(K[::-1, ::-1], S), S)[h - 1:H, w - 1:W]


class Wheels:
    """Masked normalized cross-correlation with the park frame's front wheel (luminance, transparent = light)."""

    def __init__(self, rgb, A):
        self.rgb, self.A = rgb, A
        c = WHEEL_REF
        R = 50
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
        B = 60
        P = np.full((L.shape[0] + 2 * B, L.shape[1] + 2 * B), 230.0)
        P[B:-B, B:-B] = L
        peaks = []
        for s in np.round(np.arange(0.70, 1.121, 0.03), 2):
            R, r = self.ncc_map(P, float(s))
            R = R.copy()
            for _ in range(6):                       # a few local peaks per scale
                yy, xx = np.unravel_index(np.argmax(R), R.shape)
                v = R[yy, xx]
                if v < 0.3:
                    break
                peaks.append((float(v), float(s), xx + r, yy + r))
                R[max(yy - 20, 0):yy + 21, max(xx - 20, 0):xx + 21] = -1
        peaks.sort(reverse=True)
        best = None
        for i, a in enumerate(peaks[:60]):
            for b in peaks[i + 1:60]:
                dx, dy = abs(a[2] - b[2]), abs(a[3] - b[3])
                if 80 <= dx <= 190 and dy <= 60 and abs(a[1] - b[1]) <= 0.09:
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


def tyre_bottom(img, cx, half=8):
    """The lowest solid pixel's bottom edge within `half` px of a wheel's centre column (crop px)."""
    a = img[..., 3]
    c0, c1 = max(int(cx) - half, 0), min(int(cx) + half, a.shape[1] - 1)
    rows = np.flatnonzero((a[:, c0:c1 + 1] >= 128).any(axis=1))
    return float(rows[-1] + 1)


def body_lum(img):
    """Luminance of the buggy's own solid pixels (not dust, fire or speed lines: those are pale, or saturated orange,
    or soft); the rest a flat grey."""
    r, g, b, a = [img[..., i].astype(np.float64) for i in range(4)]
    L = lum(img[..., :3].astype(np.float64))
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    fire = (r >= 200) & (g >= 90) & (b <= 120) & (mx - mn >= 110)
    dust = (L >= 120) & (mx - mn <= 0.45 * mx) & (r > b)
    ok = (a >= 200) & ~fire & ~dust
    return np.where(ok, L, 128.0), ok


def register(d0, d1, tyre):
    """The shift (dx, dy) that puts frame d0's buggy body onto frame d1's: NCC of the body window (from half a tyre
    behind the rear wheel to a tyre past the front one, from the top down to the axles) of d0 searched round the
    front wheels' offset, to a sub-pixel peak."""
    (rx, ry, _, _), (fx, fy, fs, _) = d0['wheels']
    R = tyre * fs
    x0, x1 = int(rx - 0.5 * R), int(fx + R)
    y0, y1 = 0, int(max(ry, fy))
    L0, ok0 = body_lum(d0['img'])
    T = L0[y0:y1, x0:x1]
    M = ok0[y0:y1, x0:x1].astype(np.float64)
    L1, _ = body_lum(d1['img'])
    gx = d1['wheels'][1][0] - fx
    gy = d1['wheels'][1][1] - fy
    n = M.sum()
    Tz = (T - (T * M).sum() / n) * M
    best = None
    S = {}
    for dy in range(int(round(gy)) - 8, int(round(gy)) + 9):
        for dx in range(int(round(gx)) - 8, int(round(gx)) + 9):
            ya, xa = y0 + dy, x0 + dx
            if ya < 0 or xa < 0 or ya + T.shape[0] > L1.shape[0] or xa + T.shape[1] > L1.shape[1]:
                win = np.full(T.shape, 128.0)
                sy0, sx0 = max(ya, 0), max(xa, 0)
                sy1, sx1 = min(ya + T.shape[0], L1.shape[0]), min(xa + T.shape[1], L1.shape[1])
                if sy1 > sy0 and sx1 > sx0:
                    win[sy0 - ya:sy1 - ya, sx0 - xa:sx1 - xa] = L1[sy0:sy1, sx0:sx1]
            else:
                win = L1[ya:ya + T.shape[0], xa:xa + T.shape[1]]
            w = (win - (win * M).sum() / n) * M
            v = float((w * Tz).sum() / (np.sqrt((w ** 2).sum() * (Tz ** 2).sum()) + 1e-9))
            S[(dx, dy)] = v
            if best is None or v > best[0]:
                best = (v, dx, dy)
    v, dx, dy = best

    def para(a, c, b):
        den = a - 2 * c + b
        return float(np.clip(0.5 * (a - b) / den, -0.5, 0.5)) if den < 0 else 0.0
    ox = para(S.get((dx - 1, dy), v), v, S.get((dx + 1, dy), v))
    oy = para(S.get((dx, dy - 1), v), v, S.get((dx, dy + 1), v))
    return dx + ox, dy + oy


# ---------------------------------------------------------------- the player
def red_of(img):
    r, g, b, a = [img[..., i].astype(int) for i in range(4)]
    return (a >= 200) & (r >= 110) & (g * 100 < r * 45) & (b * 100 < r * 45)


def helmet_box(img):
    """runner.py's measure: the red helmet shell read row by row from its crown down: the left and right ends of the
    topmost red component of 120+ px (the roll cage's red-tinged edges are thinner), until the shoulder joins (an end
    jumps out by more than 5 px) or 24 rows. Returns (x0, x1, y0, y1) or None."""
    m = red_of(img)
    lab, n = label(m)
    area, box = boxes(lab, n)
    big = [i for i in range(1, n + 1) if area[i] >= 120]   # not the cage's one-pixel red edges
    if not big:
        return None
    crown = min(big, key=lambda i: box[i][1])
    comp = lab == crown
    top = int(np.flatnonzero(comp.any(1))[0])
    best, prev, last = None, None, top
    for y in range(top, min(top + 24, img.shape[0])):
        xs = np.flatnonzero(comp[y])
        if not xs.size:
            break
        x0, x1 = xs.min(), xs.max()
        if prev and y - top > 6 and (prev[0] - x0 > 5 or x1 - prev[1] > 5):
            break
        prev, last = (x0, x1), y
        if best is None or x1 - x0 > best[1] - best[0]:
            best = (x0, x1)
    if best is None or last - top < 10:
        return None
    return int(best[0]), int(best[1]), int(top), int(last)


# ---------------------------------------------------------------- the ramp
def wood_of(img):
    r, g, b, a = [img[..., i].astype(int) for i in range(4)]
    return (a >= 200) & (r >= 150) & (r - b >= 90) & (g >= 80) & (g * 100 <= r * 85) & (g * 100 >= r * 45)


def split_ramp(img, wheels, log):
    """The launch figure (crop) into (buggy mask, ramp RGBA, info): the plank's top line fitted to the topmost wood pixel
    of each column clear of the wheels; the ramp is from EDGE px above it down (less the near tyres) and the box at its
    top end, its top edge redrawn where a tyre or the dust covered it; the dust at the foot goes. info: the line (y = a0
    + b x, crop px), the slope's last column, the box's right post and the ground row."""
    a = img[..., 3]
    m = a > 0
    wood = wood_of(img)
    H, W = a.shape
    pts = []
    for x in range(W):
        if any(abs(x - w[0]) <= 40 * w[2] for w in wheels):
            continue                                 # tyres sit on the plank here
        ys = np.flatnonzero(wood[:, x])
        if ys.size:
            pts.append((x, ys[0]))
    P = np.array(pts, float)
    keep = np.ones(len(P), bool)
    for _ in range(4):
        b, a0 = np.polyfit(P[keep, 0], P[keep, 1], 1)
        res = P[:, 1] - (a0 + b * P[:, 0])
        keep = np.abs(res) <= max(1.5, 2.5 * np.median(np.abs(res[keep])))
    # the box at the top end: the columns right of the slope where the figure stands tall (its posts) or the wood is level
    tall = np.array([int((a[:, x] >= 128).sum()) for x in range(W)])
    xs = np.arange(W)
    line = a0 + b * xs
    xr = int(np.flatnonzero(tall >= 30)[-1])          # the box's right post
    # where the slope meets the box: the plank's last wood on the line
    on = [p for p, k in zip(P, keep) if k]
    xl = int(max(p[0] for p in on))
    log.append('ramp: plank top y = %.1f %+.4f x (crop px, %d columns, %d kept), slope ends at x %d, box to x %d'
               % (a0, b, len(P), int(keep.sum()), xl, xr))
    yy = np.arange(H)[:, None]
    # the tyres stand on the plank's dark top edge, drawn over it: inside them everything above the wood is the buggy's
    discs = np.zeros((H, W), bool)
    for cx, cy, sc, _ in wheels:                     # each near tyre (the far ones stop short of the plank)
        discs |= np.hypot(xs[None, :] - cx, yy - cy) <= TYRE_GUESS * sc
    ramp = m & (((yy >= line[None, :] - EDGE) & ~(discs & (yy < line[None, :]))) | (xs[None, :] > xl + 2))
    ramp[:, xr + 2:] = False                          # the shadow right of the box
    ground = int(np.flatnonzero((a[:, :xr] >= 128).any(axis=1))[-1])
    ramp[ground + 1:, :] = False                      # and under it
    buggy = m & ~ramp & (xs[None, :] <= xl + 2) & (yy <= ground)
    # the dust at the ramp's foot: apart from the buggy once the rear tyre is taken out
    rx, ry, rs, _ = wheels[0]
    disc = np.hypot(xs[None, :] - rx, yy - ry) <= (TYRE_GUESS + 4) * rs
    bl, bn = label(buggy & ~disc & (a >= CUT))
    ba, _ = boxes(bl, bn)
    main = int(np.argmax(ba[1:]) + 1)
    dust = np.zeros_like(m)
    L = lum(img[..., :3].astype(float))
    for j in range(1, bn + 1):
        if j == main:
            continue
        sel = bl == j
        if L[sel].mean() >= 95:                      # pale: dust (dark pieces are tyre past the disc)
            dust |= sel
    lab_d = np.where(dust, 1, 0).astype(np.int32)    # the dust's soft edge too
    lab_d = grow(lab_d, buggy & ~disc & (a < CUT), GROW + 1)
    buggy &= lab_d == 0
    log.append('ramp: dust at its foot left out (%d px)' % int((lab_d > 0).sum()))
    # the ramp's top edge where a tyre or the dust covered it: each such column's edge (EDGE rows above the wood, EDGE_IN
    # into it) copied from the nearest clean column, moved along the slope
    rimg = np.where(ramp[..., None], img, 0).astype(np.uint8)
    r_, g_, b_ = [img[..., c].astype(int) for c in range(3)]
    mx, mn = np.maximum(np.maximum(r_, g_), b_), np.minimum(np.minimum(r_, g_), b_)
    pale = (a >= 60) & (L >= 100) & ((mx - mn) <= 0.45 * mx)   # dust: light and greyish (the wood is orange)
    x_foot = int(np.flatnonzero(ramp.any(axis=0))[0])
    rear = min(w[0] for w in wheels)
    bad = []
    for x in range(x_foot, xl + 1):
        t = int(np.floor(line[x]))
        y0, y1 = max(t - EDGE, 0), min(t + EDGE_IN, H)
        hit = any(-TYRE_GUESS * sc - 2 <= x - cx <= TYRE_GUESS * sc + FAR for cx, cy, sc, _ in wheels) or pale[y0:y1, x].any() \
            or x_foot + 8 <= x < rear                # the dust's thin wisps between its puffs too (the tip stays)
        bad.append(hit)
    good = [x for x, h in zip(range(x_foot, xl + 1), bad) if not h and rear <= x <= xl - 10]   # the clean slope
    src = rimg.astype(np.float64)
    src[..., :3] *= src[..., 3:] / 255.0              # premultiplied, so the edge's soft rim interpolates cleanly
    fixed = 0
    for x, h in zip(range(x_foot, xl + 1), bad):
        if not h:
            continue
        ref = min(good, key=lambda g: (abs(g - x), g < x))
        d = line[x] - line[ref]                       # moved along the slope, sub-pixel
        t = int(np.floor(line[x]))
        for y in range(max(t - EDGE, 0), min(t + EDGE_IN, H)):
            sy = y - d
            y0 = int(np.floor(sy))
            f = sy - y0
            if y0 < 0 or y0 + 1 >= H:
                continue
            v = src[y0, ref] * (1 - f) + src[y0 + 1, ref] * f
            al = v[3]
            rimg[y, x, 3] = int(round(al))
            rimg[y, x, :3] = np.clip(np.round(v[:3] * 255.0 / al), 0, 255) if al > 0 else 0
        fixed += 1
    log.append('ramp: top edge redrawn in %d columns (tyres and dust)' % fixed)
    return buggy, rimg, (a0, b, xl, xr, ground)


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


FPS = {'park': (1, False), 'runner': (1, False), 'mount': (8, False), 'drive': (12, True), 'boost': (14, True),
       'launch': (1, False), 'ramp': (1, False), 'air': (8, False), 'touchdown': (10, False),
       'fxDust': (12, False), 'fxRocks': (1, False), 'fxFire': (16, True), 'fxArc': (1, False), 'fxSkid': (1, False)}
ORDER = ['park', 'runner', 'mount', 'drive', 'boost', 'launch', 'ramp', 'air', 'touchdown',
         'fxDust', 'fxRocks', 'fxFire', 'fxArc', 'fxSkid']
LOOPS = ('drive', 'boost')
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
        out.convert('RGB').save(d / ('%s-strip.png' % name))
        on = Image.new('RGBA', (cw, ch), (128, 128, 128, 255))
        for f in fr:
            arr = f['img'].copy()
            arr[..., 3] = (arr[..., 3].astype(np.float32) * 0.25).astype(np.uint8)
            on.alpha_composite(Image.fromarray(arr), (L - int(round(f['ax'])), U - int(round(f['ay']))))
        cross(ImageDraw.Draw(on), L, U)
        on = on.resize((cw * 2, ch * 2), Image.NEAREST)
        on.convert('RGB').save(d / ('%s-onion.png' % name))


def main():
    log = []
    try:
        build(log)
    finally:
        print('\n'.join(log))


def build(log):
    prev = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--previews=')), None)
    rgb, A = load()
    owner, frames = segment(rgb, A, log)
    wheels = Wheels(rgb, A)
    figs = {}                                        # name -> list of dicts (img, origin on the sheet)
    for idx, f in enumerate(frames, start=1):
        if f['name'] == 'unused':
            continue
        ys, xs = np.nonzero(owner == idx)
        box = (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))
        m = owner[box[1]:box[3] + 1, box[0]:box[2] + 1] == idx
        tag = '%s %d' % (f['name'], f['k'] + 1)
        if f['name'] == 'runner':
            for x0, y0, x1, y1 in RUNNER_SLAB:
                m[max(y0 - box[1], 0):max(y1 - box[1] + 1, 0), max(x0 - box[0], 0):max(x1 - box[0] + 1, 0)] = False
        if f['name'] in GROUNDED:
            unshadow(rgb[box[1]:box[3] + 1, box[0]:box[2] + 1], A[box[1]:box[3] + 1, box[0]:box[2] + 1], m, log, tag)
        img = crop_of(rgb, A, m, box)
        if f['name'] == 'launch':
            wl = wheels.find(img)
            bm, rimg, info = split_ramp(img, wl, log)
            figs.setdefault('ramp', []).append(dict(img=rimg, origin=box[:2], info=info))
            img = crop_of(rgb, A, bm, box)
        figs.setdefault(f['name'], []).append(dict(img=img, origin=box[:2], k=f['k']))
    for name in figs:
        figs[name].sort(key=lambda d: d.get('k', 0))
    # wheels and the tyre's radius
    buggies = ['park', 'mount', 'drive', 'boost', 'launch', 'air', 'touchdown']
    rad = []
    for name in buggies:
        for k, d in enumerate(figs[name]):
            w = wheels.find(d['img'])
            d['wheels'] = w
            d['scale'] = w[1][2]                     # the front wheel's (the rear one is often in dust or fire)
            d['grounded'] = name in GROUNDED and not (name == 'touchdown' and k == 0)
            line = '%s %d: wheels rear (%.1f, %.1f) s %.2f r %.3f, front (%.1f, %.1f) s %.2f r %.3f' % (
                name, k + 1, w[0][0], w[0][1], w[0][2], w[0][3], w[1][0], w[1][1], w[1][2], w[1][3])
            if d['grounded']:
                d['bottom'] = tyre_bottom(d['img'], w[1][0])
                rad.append((d['bottom'] - w[1][1]) / w[1][2])
                line += ', front tyre bottom %.1f (%.1f below its centre)' % (d['bottom'], d['bottom'] - w[1][1])
            log.append(line)
    tyre = float(np.median(rad))
    log.append('tyre radius at scale 1: %.2f px (median of %d grounded frames: %s)' % (tyre, len(rad), [round(r, 1) for r in rad]))
    # anchors
    for name in buggies:
        fr = figs[name]
        if name in LOOPS:
            # across: each frame's body registered on the first's (shift), the loop's own wheelbase centres brought to
            # the first frame's px and their median taken, then carried back by each shift (the body never slides);
            # down: each frame stands on its own tyres (the ground never moves, so the loop never hovers or sinks)
            sh = [(0.0, 0.0)] + [register(fr[0], d, tyre) for d in fr[1:]]
            own = [((d['wheels'][0][0] + d['wheels'][1][0]) / 2, d['bottom']) for d in fr]
            bx = float(np.median([o[0] - t[0] for o, t in zip(own, sh)]))
        for k, d in enumerate(fr):
            (rx, ry, _, _), (fx, fy, fs, _) = d['wheels']
            if name in LOOPS:
                d['ax'], d['ay'] = bx + sh[k][0], d['bottom']
                rise = (own[k][1] - own[0][1]) - sh[k][1]       # the body's rise over the ground since frame 1
                how = ('loop: body shift (%+.1f, %+.1f) from frame 1, body %+.1f px over the ground; this frame alone '
                       '(%.1f, %.1f)' % (sh[k] + (rise,) + own[k]))
            elif d['grounded']:
                d['ax'], d['ay'] = (rx + fx) / 2, d['bottom']
                how = 'on the ground'
            else:
                d['ax'], d['ay'] = (rx + fx) / 2, (ry + fy) / 2 + tyre * fs
                how = 'airborne: wheels + tyre radius x %.2f' % fs
            log.append('%s %d: anchor (%.1f, %.1f), %s' % (name, k + 1, d['ax'], d['ay'], how))
    d = figs['runner'][0]
    red = red_of(d['img'])
    ys, xs = np.nonzero(red)
    d['ax'] = float(xs.mean())
    d['ay'] = float(np.flatnonzero((d['img'][..., 3] >= 128).any(axis=1))[-1] + 1)
    log.append('runner: anchor (%.1f, %.1f)' % (d['ax'], d['ay']))
    # the ramp: its base's centre on the ground
    d = figs['ramp'][0]
    a0, b, xl, _, ground = d['info']
    ra = d['img'][..., 3]
    cols = np.flatnonzero((ra >= 128).any(axis=0))
    d['ax'] = (cols[0] + cols[-1] + 1) / 2
    d['ay'] = float(ground + 1)
    x_foot = float(cols[0])
    d['surface'] = [[x_foot, a0 + b * x_foot], [float(xl), a0 + b * xl]]   # the wood's top at the foot and the lip
    la = figs['launch'][0]
    d['launchAt'] = [la['origin'][0] + la['ax'] - (d['origin'][0] + d['ax']),
                     la['origin'][1] + la['ay'] - (d['origin'][1] + d['ay'])]
    log.append('ramp: anchor (%.1f, %.1f), surface %s, launch anchor at %s from it' % (
        d['ax'], d['ay'], [[round(v, 1) for v in p] for p in d['surface']], [round(v, 1) for v in d['launchAt']]))
    # effects
    for name in FX:
        for k, d in enumerate(figs[name]):
            img = d['img']
            a = img[..., 3].astype(np.float64)
            if name == 'fxRocks':
                yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
                d['ax'], d['ay'] = (xx * a).sum() / a.sum(), (yy * a).sum() / a.sum()
            elif name == 'fxFire':
                r, g, bb = [img[..., c].astype(int) for c in range(3)]
                hot = (a >= 200) & (r >= 245) & (g >= 225) & (bb >= 120)
                if hot.sum() < 5:
                    hot = (a >= 200) & (r >= 240) & (g >= 200)
                ys, xs = np.nonzero(hot)
                d['ax'], d['ay'] = float(xs.mean()), float(ys.mean())
            else:
                cols = np.flatnonzero((a >= 128).any(axis=0))
                d['ax'] = (cols[0] + cols[-1] + 1) / 2
                d['ay'] = float(np.flatnonzero((a >= 128).any(axis=1))[-1] + 1)
            log.append('%s %d: anchor (%.1f, %.1f)' % (name, k + 1, d['ax'], d['ay']))
    # helmets
    widths, per = [], {}
    for name in ['runner', 'mount', 'drive', 'boost', 'launch', 'air', 'touchdown']:
        for k, d in enumerate(figs[name]):
            hb = helmet_box(d['img'])
            if hb is None:
                log.append('%s %d: no helmet found' % (name, k + 1))
                continue
            wdt = hb[1] - hb[0] + 1
            widths.append(wdt)
            per.setdefault(name, []).append(wdt)
            log.append('%s %d: helmet x %d-%d y %d-%d, %d px' % (name, k + 1, hb[0], hb[1], hb[2], hb[3], wdt))
    helmet = int(np.median(widths))
    log.append('helmet: median %d px over %d frames (%d-%d); per animation %s' % (
        helmet, len(widths), min(widths), max(widths), {k: float(np.median(v)) for k, v in per.items()}))
    per['park'] = per['mount']                       # the same buggy, drawn at the same size as mount
    per['ramp'] = per.get('launch', per['air'])
    # finish, trim, pack
    anims = {}
    for name in ORDER:
        anims[name] = []
        for d in figs[name]:
            img = defringe(d['img'])
            img, ax, ay, _ = trim(img, d['ax'], d['ay'])
            anims[name].append(dict(img=img, ax=ax, ay=ay))
    # the ramp's surface in its trimmed frame's px
    d = figs['ramp'][0]
    ys, xs = np.nonzero(d['img'][..., 3])
    rx0, ry0 = int(xs.min()), int(ys.min())
    surface = [[round(p[0] - rx0, 1), round(p[1] - ry0, 1)] for p in d['surface']]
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
    doc = {'sheet': NAME, 'image': 'img/blitz/sprites/%s.webp' % stem, 'helmet': helmet, 'anims': {}}
    for an in ORDER:
        fps, loop = FPS[an]
        e = {'fps': fps, 'loop': loop}
        if an in per:
            e['helmet'] = float(np.median(per[an]))
        if an == 'ramp':
            e['surface'] = surface
            e['launchAt'] = [round(v, 1) for v in figs['ramp'][0]['launchAt']]
        e['frames'] = [{'x': f['x'], 'y': f['y'], 'w': int(f['img'].shape[1]), 'h': int(f['img'].shape[0]),
                        'ax': round(float(f['ax']), 1), 'ay': round(float(f['ay']), 1)} for f in anims[an]]
        doc['anims'][an] = e
    (OUT / (stem + '.json')).write_text(json.dumps(doc, separators=(',', ':')) + '\n')
    if prev:
        previews(anims, prev)


if __name__ == '__main__':
    main()
