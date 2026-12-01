"""Blitz Breakout's eagle ride: Evan's eagle sprite sheet (Dec 1 2026) as one sprite atlas.

Source: tools/blitz/src/sprites/eagle.png (1774 x 887 RGBA, real transparency): the player in red #7 riding a bald eagle
with a rocket booster strapped under it. Evan's labelled panels: RIDE / FLY CYCLE (8), BANK LEFT (4), BANK RIGHT (4),
BOOST / DASH (6), LAND / DISMOUNT (4) and FX / EFFECTS (flame puffs, smoke puffs, wind swirls, feathers).

Writes img/blitz/sprites/eagle-v1.webp (the atlas, lossless while it stays under 1.5 MB) and eagle-v1.json ({sheet,
image, helmet, anims: {name: {fps, loop, frames: [{x, y, w, h, ax, ay}]}}}): x, y, w, h the frame's box in the atlas,
ax, ay its anchor in that box's own pixels. Animations: ride (8, loop), bankL (4), bankR (4), boost (6, loop), land
(4), and the effects fxFlame (5: a puff burning down to a spark), fxSmoke (5: a puff growing, then breaking up),
fxWind (2), fxFeather (6: a tumbling feather), each looping as the panel's LOOPABLE says. Frames keep the sheet's own
pixel size, trimmed to their content, packed in shelves with PAD px of transparency round each.

How the frames were found (numpy and Pillow only):
  1. The haze: alpha under CUT (20), a red-tinted cloud round every sprite that viewers draw as a red fringe, goes to
     0, and so does pure red under alpha 40. The sprites' own soft edges (alpha 20+, within a pixel or two of the
     outline, and the boost's speed lines) stay.
  2. Labels: the dark banners are the rows holding an opaque run of 250+ px; each banner's box (and its soft edge) is
     cleared. The two divider lines are the long thin components and are cleared too. Each banner heads a panel that
     runs down to the next row of banners and sideways to a divider line. There are no frame numbers or shadows.
  3. Figures: 8-connected components (a run-based union-find) of what is left. In each panel the components of 3,000+
     px are the figures, left to right (the counts are checked). A smaller piece (a speed line, a flame tip) joins the
     figure whose box holds it, or one within 12 px; anything else is dropped. Loose wind swirls in the bank panels
     (drawn under bank left's eagles, not touching them) are left out (LOOSE_SWIRLS); swirls that touch the eagle
     (bank right, bank left 3-4's upper one, land 1's) stay. No frame ever takes a neighbour's pixels: a figure is its
     own components, never a box cut from the sheet.
  4. Effects: each piece of the FX panel is classed by its mean colour (red quill, orange fire, pale blue swirl, warm
     grey smoke); pieces under 400 px join the nearest piece of their kind within 10 px (a spark joins its flame, the
     last smoke frame's four little puffs make one frame).
Anchor rule: the anchor is the bottom centre of the eagle's body, where its belly (the rocket strapped under it) would
touch a floor: horizontally halfway from the rocket's nozzle to the tip of the beak, vertically the rocket's bottom.
On the side-on frames (ride, boost, land) the nozzle is the right end of the biggest white-hot flame and the rocket's
axis the flame's mean height there; the rocket's bottom is the axis plus its radius below it (18 px, measured on the
ride frames whose wings are up, so the belly is the figure's bottom). The loops are smoothed: the frames wobble (the
rider ducks behind a raised wing, the head and rocket bob with the wing beat), so each frame's body is placed by three
landmarks, the helmet, the beak and the rocket, each at its own fixed offset from the body; the offsets and the body are
found by alternating medians, so one wandering landmark moves nothing; the anchor then sits at that body plus the loop's
median offset to the measured bottom centre. Land 1 is still flying (its own measurement); land 2-4 stand in the dust,
so their anchor is where the talons meet the ground (the lowest solid pixel within 50 px of the body's centre that is
not pale dust), horizontally the body's centre (land 3-4 have no flame: the helmet and beak at their ride offsets). The
turned bank frames have no side-on nozzle or beak, so their bottom centre (same definition: rocket's far end to the
front of the head or chest, bottom of rocket and belly) was read off a 4x zoom with a 10 px grid (BANK_BODY).
Effects: the anchor is the piece's alpha-weighted centre.
helmet: the median width (source px) of the rider's helmet over the side-on frames (ride, boost, land, bank left 1-2):
a circle fitted to the shell's outline from its top to 12 rows below the top of its red (above the facemask and the
shoulders), its diameter. The helmet itself is the topmost blob of bright jersey red.
Previews (strips on checker, grey and orange aligned on their anchors with a crosshair, and onion skins at 25%) go to
--previews=<dir>. A changed atlas gets a new version number.
Usage: python3 tools/blitz/sprites/eagle.py [--previews=<dir>]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / 'tools/blitz/src/sprites/eagle.png'
OUT = ROOT / 'img/blitz/sprites'
NAME = 'eagle'
VERSION = 1
PAD = 3

CUT = 20                 # alpha under this is the haze round every sprite
SECTIONS = ['ride', 'bankL', 'bankR', 'boost', 'land', 'fx']   # the labelled panels, in reading order
COUNTS = {'ride': 8, 'bankL': 4, 'bankR': 4, 'boost': 6, 'land': 4}
CORE = 3000              # a component this big is a figure (the eagle and its rider)
JOIN = 12                # a smaller piece joins the figure whose box holds it, or one within this many px
LOOSE_SWIRLS = False     # bank frames: a wind swirl drawn apart from the eagle (not touching it) is left out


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
    dx = max(a[0] - b[2], b[0] - a[2], 0)
    dy = max(a[1] - b[3], b[1] - a[3], 0)
    return max(dx, dy)


def inside(p, b):
    return b[0] <= p[0] <= b[2] and b[1] <= p[1] <= b[3]


# ---------------------------------------------------------------- the sheet
def load():
    im = np.array(Image.open(SRC).convert('RGBA'))
    rgb = im[..., :3].astype(np.int16)
    A = im[..., 3].copy()
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    A[A < CUT] = 0
    A[(A < 40) & (R >= 180) & (G <= 60) & (B <= 60)] = 0      # pure-red haze a little above the cut
    return rgb, A


def find_banners(A):
    """The dark label banners: rows with an opaque run of 250+ px, grouped into boxes (two can share a row)."""
    H, W = A.shape
    m = A >= 128
    pad = np.zeros((H, W + 2), np.int8)
    pad[:, 1:-1] = m
    d = np.diff(pad, axis=1)
    long = {}
    for y in range(H):
        s = np.flatnonzero(d[y] == 1)
        e = np.flatnonzero(d[y] == -1) - 1
        runs = [(int(a), int(b)) for a, b in zip(s, e) if b - a + 1 >= 250]
        if runs:
            long[y] = runs
    out = []
    for y in sorted(long):
        for a, b in long[y]:
            for bx in out:
                if bx[3] >= y - 1 and a <= bx[2] and b >= bx[0]:
                    bx[0], bx[2], bx[3] = min(bx[0], a), max(bx[2], b), y
                    break
            else:
                out.append([a, y, b, y])
    return [tuple(b) for b in out if b[3] - b[1] >= 20]


def segment(rgb, A, log):
    H, W = A.shape
    bans = find_banners(A)
    for x0, y0, x1, y1 in bans:
        A[max(y0 - 2, 0):y1 + 4, max(x0 - 3, 0):x1 + 4] = 0     # its soft edge too
    lab, n = label(A > 0)
    area, box = boxes(lab, n)
    lines, rest = [], []
    for i in range(1, n + 1):
        x0, y0, x1, y1 = box[i]
        if x1 - x0 <= 5 and y1 - y0 >= 80:
            lines.append(i)
        else:
            rest.append(i)
    bans.sort(key=lambda b: (b[1] // 60, b[0]))
    if len(bans) != len(SECTIONS):
        raise SystemExit('expected %d banners, found %d' % (len(SECTIONS), len(bans)))
    for i in lines:
        A[lab == i] = 0
    log.append('banners: %s; divider lines: %s' % (bans, [box[i] for i in lines]))
    # each panel: below its banner down to the next row of banners; split sideways at a divider line
    rows = sorted(set(b[1] // 60 for b in bans))
    panels = {}
    for si, bb in enumerate(bans):
        bx0, by0, bx1, by1 = bb
        r = rows.index(by0 // 60)
        nxt = [b[1] for b in bans if b[1] // 60 == (rows[r + 1] if r + 1 < len(rows) else -1)]
        bottom = min(nxt) - 2 if nxt else H - 1
        same = sorted([b for b in bans if b[1] // 60 == rows[r]], key=lambda b: b[0])
        k = same.index(bb)
        left, right = 0, W - 1
        for L in lines:
            lx = (box[L][0] + box[L][2]) // 2
            if box[L][1] < bottom and box[L][3] > by1:
                if k > 0 and same[k - 1][2] < lx < bx0:
                    left = lx + 1
                if k + 1 < len(same) and bx1 < lx < same[k + 1][0]:
                    right = lx - 1
        panels[SECTIONS[si]] = (left, by1 + 4, right, bottom)
    log.append('panels: %s' % panels)
    pieces = {s: [] for s in SECTIONS}
    for i in rest:
        x0, y0, x1, y1 = box[i]
        c = ((x0 + x1) // 2, (y0 + y1) // 2)
        for s, p in panels.items():
            if inside(c, p):
                pieces[s].append(i)
                break
        else:
            log.append('dropped piece outside every panel: %s area %d' % (box[i], area[i]))
    figs = {}
    for s, want in COUNTS.items():
        cores = sorted([i for i in pieces[s] if area[i] >= CORE], key=lambda i: box[i][0])
        if len(cores) != want:
            raise SystemExit('%s: expected %d figures, found %d' % (s, want, len(cores)))
        groups = [[i] for i in cores]
        for i in pieces[s]:
            if area[i] >= CORE:
                continue
            c = ((box[i][0] + box[i][2]) // 2, (box[i][1] + box[i][3]) // 2)
            hold = [k for k, g in enumerate(groups) if inside(c, box[g[0]])]
            if not hold:
                d = [(gap(box[i], box[g[0]]), k) for k, g in enumerate(groups)]
                dd, k = min(d)
                hold = [k] if dd <= JOIN else []
            if len(hold) == 1 and s in ('bankL', 'bankR') and not LOOSE_SWIRLS and fx_kind(rgb, A, lab == i) == 'fxWind':
                log.append('%s %d: left out a loose swirl %s (area %d)' % (s, hold[0] + 1, box[i], area[i]))
            elif len(hold) == 1:
                groups[hold[0]].append(i)
                log.append('%s %d: joined piece %s (area %d)' % (s, hold[0] + 1, box[i], area[i]))
            else:
                log.append('%s: dropped piece %s (area %d)' % (s, box[i], area[i]))
        figs[s] = groups
    return lab, area, box, figs, pieces


FX_KINDS = ['fxFlame', 'fxSmoke', 'fxWind', 'fxFeather']


def fx_kind(rgb, A, m):
    """What an effect piece is, from the mean colour of its opaque pixels."""
    sel = m & (A >= 128)
    if not sel.any():
        sel = m
    r, g, b = [float(rgb[..., c][sel].mean()) for c in range(3)]
    mx, mn = max(r, g, b), min(r, g, b)
    sat = (mx - mn) / max(mx, 1)
    if sat >= 0.45 and g < 0.45 * r:
        return 'fxFeather'                       # red quill
    if sat >= 0.45:
        return 'fxFlame'                         # orange / yellow fire
    if b >= r - 4:
        return 'fxWind'                          # pale blue-white swirl
    return 'fxSmoke'                             # warm grey puff


def fx_groups(rgb, A, lab, area, box, ids, log):
    """The effects panel: each piece classed by colour; tiny pieces (a spark, a wisp) join the nearest piece of their
    kind within 10 px, and a cluster of small puffs is one frame. Frames in each kind run left to right."""
    kinds = {i: fx_kind(rgb, A, lab == i) for i in ids}
    groups = [[i] for i in sorted(ids, key=lambda i: -area[i])]
    merged = True
    while merged:
        merged = False
        for g in groups:
            if sum(area[i] for i in g) >= 400:
                continue
            gb = (min(box[i][0] for i in g), min(box[i][1] for i in g), max(box[i][2] for i in g), max(box[i][3] for i in g))
            best = None
            for h in groups:
                if h is g or kinds[h[0]] != kinds[g[0]]:
                    continue
                d = min(gap(gb, box[i]) for i in h)
                if d <= 10 and (best is None or d < best[0]):
                    best = (d, h)
            if best:
                best[1].extend(g)
                groups.remove(g)
                merged = True
                break
    out = {k: [] for k in FX_KINDS}
    for g in groups:
        out[kinds[g[0]]].append(g)
    for k in out:
        out[k].sort(key=lambda g: min(box[i][0] for i in g))
        log.append('%s: %d frames %s' % (k, len(out[k]), [[box[i] for i in g] for g in out[k]]))
    return out


# ---------------------------------------------------------------- the rider's helmet
def crop(rgb, A, lab, group, box, pad=0):
    """A figure cut out: (x0, y0, RGBA uint8) with only its own pieces' pixels."""
    x0 = min(box[i][0] for i in group) - pad
    y0 = min(box[i][1] for i in group) - pad
    x1 = max(box[i][2] for i in group) + pad
    y1 = max(box[i][3] for i in group) + pad
    H, W = A.shape
    cx0, cy0, cx1, cy1 = max(x0, 0), max(y0, 0), min(x1, W - 1), min(y1, H - 1)
    out = np.zeros((y1 - y0 + 1, x1 - x0 + 1, 4), np.uint8)
    sub = lab[cy0:cy1 + 1, cx0:cx1 + 1]
    m = np.isin(sub, group)
    t = out[cy0 - y0:cy1 - y0 + 1, cx0 - x0:cx1 - x0 + 1]
    t[..., :3] = np.where(m[..., None], rgb[cy0:cy1 + 1, cx0:cx1 + 1], 0)
    t[..., 3] = np.where(m, A[cy0:cy1 + 1, cx0:cx1 + 1], 0)
    return x0, y0, out


def helmet_of(img):
    """The rider's helmet in a figure (crop coords): the topmost blob of bright jersey red (wings and flames are darker
    or more orange). Returns (cx, top, width): the shell's centre and top, and its width (see shell_width)."""
    r, g, b, a = [img[..., c].astype(np.int16) for c in range(4)]
    red = (a >= 128) & (r >= 185) & (r - g >= 110) & (r - b >= 90)
    lab, n = label(red)
    area, box = boxes(lab, n)
    i = min([i for i in range(1, n + 1) if area[i] >= 40], key=lambda i: box[i][1])
    top = box[i][1]
    xs = np.flatnonzero((lab[top:top + 8] == i).any(axis=0))
    cx = (xs[0] + xs[-1]) / 2.0
    return cx, top, shell_width(a, cx, top)


def shell_width(a, cx, top):
    """The helmet shell's width with its outline: a circle fitted (least squares, outliers dropped) to the outer edge of
    the opaque helmet on the rows from its top to 12 rows below the top of its red, where nothing but the shell is (the
    facemask and the shoulders start lower). Edges more than 24 px from the centre column met something else and are
    left out."""
    pts = []
    H, W = a.shape
    c = int(round(cx))
    for y in range(max(top - 4, 0), min(top + 12, H)):
        row = a[y] >= 96
        if not row[c]:
            continue
        x = c
        while x > 0 and row[x - 1]:
            x -= 1
        if c - x <= 24:
            pts.append((x - 0.5, y))
        x = c
        while x + 1 < W and row[x + 1]:
            x += 1
        if x - c <= 24:
            pts.append((x + 0.5, y))
    col = np.flatnonzero(a[:, c] >= 96)
    pts.append((c, col[0] - 0.5))
    P = np.array(pts, float)
    keep = np.ones(len(P), bool)
    for _ in range(3):
        Q = P[keep]
        M = np.c_[2 * Q[:, 0], 2 * Q[:, 1], np.ones(len(Q))]
        sol, *_ = np.linalg.lstsq(M, (Q ** 2).sum(1), rcond=None)
        x0, y0 = sol[0], sol[1]
        r = np.sqrt(sol[2] + x0 * x0 + y0 * y0)
        res = np.abs(np.hypot(P[:, 0] - x0, P[:, 1] - y0) - r)
        keep = res <= max(1.5, 2.5 * np.median(res[keep]))
    return 2 * r


def beak_of(img):
    """The eagle's beak, seen side on: the rightmost blob of beak yellow. Returns (tip x, mean y) or None."""
    r, g, b, a = [img[..., c].astype(np.int16) for c in range(4)]
    yel = (a >= 128) & (r >= 200) & (g >= 120) & (b <= 90) & (r - b >= 130)
    lab, n = label(yel)
    area, box = boxes(lab, n)
    cand = [i for i in range(1, n + 1) if area[i] >= 60]
    if not cand:
        return None
    i = max(cand, key=lambda i: box[i][2])
    ys, xs = np.nonzero(lab == i)
    return float(box[i][2]), float(ys.mean())


def rocket_of(img, helmet_cx):
    """The rocket under the eagle, side on: where its flame leaves the nozzle. The flame is the biggest blob of white-hot
    yellow; its right end is the nozzle and the mean height of its last 12 columns the rocket's axis. A 'flame' that
    is not well behind the rider (gold armour on a landed eagle) is no rocket. Returns (nozzle x, axis y) or None."""
    r, g, b, a = [img[..., c].astype(np.int16) for c in range(4)]
    fl = (a >= 60) & (r >= 235) & (g >= 150) & (b <= 200) & (r - b >= 60)
    lab, n = label(fl)
    area, box = boxes(lab, n)
    cand = [i for i in range(1, n + 1) if area[i] >= 30]
    if not cand:
        return None
    i = max(cand, key=lambda i: area[i])
    x1 = box[i][2]
    if x1 > helmet_cx - 50:
        return None
    ys, xs = np.nonzero(lab == i)
    sel = xs >= x1 - 11
    return float(x1), float(ys[sel].mean())


def ground_of(img, cx):
    """Where a landed eagle's talons meet the ground: the lowest row, within 50 px of the body's centre column, holding
    a solid pixel that is not dust (dust is pale and grey; talons are gold and outlined in black)."""
    r, g, b, a = [img[..., c].astype(np.int16) for c in range(4)]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    sat = (mx - mn) / np.maximum(mx, 1)
    solid = (a >= 200) & ((sat >= 0.35) | (mx < 90))
    c0, c1 = max(int(cx) - 50, 0), min(int(cx) + 50, img.shape[1] - 1)
    rows = np.flatnonzero(solid[:, c0:c1 + 1].any(axis=1))
    return float(rows[-1] + 1)        # the bottom edge of that row


# ---------------------------------------------------------------- anchors
# The turned bank frames (the eagle seen from behind or from the front, rider's back to us) have no side-on beak or
# nozzle to measure, so their body's bottom centre was read off a 4x zoom with a 10 px grid (sheet px): horizontally
# halfway from the rocket's far end to the front of the head (or chest), vertically the bottom of the rocket and belly.
BANK_BODY = {
    'bankL': [(137, 445), (347, 434), (552, 432), (770, 432)],
    'bankR': [(996, 436), (1246, 431), (1466, 423), (1670, 431)],
}
LOOPS = ('ride', 'boost')


def robust_track(marks):
    """Loop smoothing. marks[f] = landmark positions (None when missing) for frame f along one axis. Each landmark L is
    taken to sit at body_f + off_L (plus the drawing's wobble); body_f and off_L are found by alternating medians, so one
    landmark that wanders in a frame (a rider ducking behind a wing) does not move the body. Returns body_f."""
    F, L = len(marks), len(marks[0])
    have = [[m is not None for m in row] for row in marks]
    body = [np.mean([m for m in row if m is not None]) for row in marks]
    for _ in range(20):
        off = [np.median([marks[f][l] - body[f] for f in range(F) if have[f][l]]) for l in range(L)]
        body = [np.median([marks[f][l] - off[l] for l in range(L) if have[f][l]]) for f in range(F)]
    return body


def anchors_of(meas, log):
    """meas[(anim, k)] = dict(origin, helmet, beak, rocket, bottom, img), all in the figure's own px (origin: its
    top-left on the sheet). Returns {(anim, k): (ax, ay)} in the figure's own px."""
    out = {}
    # the rocket's radius below its axis: frames whose wings are up show the belly as the figure's bottom
    up = [m['bottom'] - m['rocket'][1] for (an, k), m in meas.items() if an == 'ride' and m['rocket']
          and m['bottom'] - m['rocket'][1] <= 25]
    R = float(np.median(up))
    log.append('rocket bottom below its axis: %.1f px (ride frames with the wings up: %s)' % (R, [round(u, 1) for u in up]))

    def body_meas(m):          # body bottom centre: halfway nozzle to beak tip, the rocket's bottom
        if not m['rocket'] or not m['beak']:
            return None
        return ((m['rocket'][0] + m['beak'][0]) / 2.0, m['rocket'][1] + R)
    side = [m for (an, k), m in meas.items() if an == 'ride' and body_meas(m)]
    dH = float(np.median([body_meas(m)[0] - m['helmet'][0] for m in side]))
    dB = float(np.median([body_meas(m)[0] - m['beak'][0] for m in side]))
    log.append('body centre from the helmet %+.1f px, from the beak tip %+.1f px (ride medians)' % (dH, dB))
    for an in LOOPS:
        ks = sorted(k for (a, k) in meas if a == an)
        ms = [meas[(an, k)] for k in ks]
        mx = [[m['helmet'][0], m['beak'][0] if m['beak'] else None, m['rocket'][0] if m['rocket'] else None] for m in ms]
        my = [[m['helmet'][1], m['beak'][1] if m['beak'] else None, m['rocket'][1] if m['rocket'] else None] for m in ms]
        bx, by = robust_track(mx), robust_track(my)
        bm = [body_meas(m) for m in ms]
        kx = float(np.median([b[0] - x for b, x in zip(bm, bx) if b]))
        ky = float(np.median([b[1] - y for b, y in zip(bm, by) if b]))
        for k, m, x, y, b in zip(ks, ms, bx, by, bm):
            out[(an, k)] = (x + kx, y + ky)
            log.append('%s %d: anchor (%.1f, %.1f), this frame alone %s' % (an, k + 1, x + kx, y + ky,
                       '(%.1f, %.1f)' % b if b else '-'))
    for an, pts in BANK_BODY.items():                 # read in sheet px
        for k, p in enumerate(pts):
            ox, oy = meas[(an, k)]['origin']
            out[(an, k)] = (p[0] - ox, p[1] - oy)
    for k in range(COUNTS['land']):
        m = meas[('land', k)]
        b = body_meas(m)
        if b:
            x = b[0]
        else:
            xs = [m['helmet'][0] + dH] + ([m['beak'][0] + dB] if m['beak'] else [])
            x = float(np.mean(xs))
        if k == 0:
            y = b[1]                                  # still flying
        else:
            y = ground_of(m['img'], x)                # talons down in the dust
        out[('land', k)] = (x, y)
        log.append('land %d: anchor (%.1f, %.1f)%s' % (k + 1, x, y, ' on the ground' if k else ''))
    return out


# ---------------------------------------------------------------- atlas, json, previews
FPS = {'ride': (12, True), 'bankL': (10, False), 'bankR': (10, False), 'boost': (14, True), 'land': (8, False),
       'fxFlame': (14, True), 'fxSmoke': (10, True), 'fxWind': (10, True), 'fxFeather': (10, True)}
ORDER = ['ride', 'bankL', 'bankR', 'boost', 'land', 'fxFlame', 'fxSmoke', 'fxWind', 'fxFeather']
ATLAS_W = 2048


def trim(img, ax, ay):
    ys, xs = np.nonzero(img[..., 3])
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    return img[y0:y1 + 1, x0:x1 + 1], ax - x0, ay - y0


def pack(frames):
    """Shelf packing in animation order, PAD px of transparency round every frame. Returns (W, H, [(x, y)])."""
    x, y, shelf, pos = PAD, PAD, 0, []
    for img in frames:
        h, w = img.shape[:2]
        if x + w + PAD > ATLAS_W:
            x, y, shelf = PAD, y + shelf + 2 * PAD, 0
        pos.append((x, y))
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
            im = Image.fromarray(f['img']).copy()
            al = np.array(im)[..., 3].astype(np.float32) * 0.25
            arr = np.array(im)
            arr[..., 3] = al.astype(np.uint8)
            on.alpha_composite(Image.fromarray(arr), (L - int(round(f['ax'])), U - int(round(f['ay']))))
        cross(ImageDraw.Draw(on), L, U)
        on = on.resize((cw * 2, ch * 2), Image.NEAREST)
        on.convert('RGB').save(d / ('%s-onion.png' % name))


def main():
    log = []
    prev = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--previews=')), None)
    rgb, A = load()
    lab, area, box, figs, pieces = segment(rgb, A, log)
    figs.update(fx_groups(rgb, A, lab, area, box, pieces['fx'], log))
    meas, helmets = {}, []
    for an in COUNTS:
        for k, g in enumerate(figs[an]):
            x0, y0, img = crop(rgb, A, lab, g, box)
            hx, ht, hw = helmet_of(img)
            beak = beak_of(img)
            rocket = rocket_of(img, hx)
            meas[(an, k)] = dict(origin=(x0, y0), helmet=(hx, ht), beak=beak, rocket=rocket, img=img,
                                 bottom=float(np.flatnonzero(img[..., 3].any(axis=1))[-1] + 1))
            side = an in ('ride', 'boost', 'land') or (an == 'bankL' and k < 2)
            if side:
                helmets.append(hw)
            log.append('%s %d at %s: helmet (%.1f, %d) w %.1f%s, beak %s, rocket %s' % (an, k + 1, (x0, y0), hx, ht, hw,
                       '' if side else ' (not side on)', beak and tuple(round(v, 1) for v in beak),
                       rocket and tuple(round(v, 1) for v in rocket)))
    helmet = float(np.median(helmets))
    log.append('helmet: median shell width %.1f px over %d side-on frames' % (helmet, len(helmets)))
    anc = anchors_of(meas, log)
    anims = {}
    for an in COUNTS:
        anims[an] = []
        for k in range(len(figs[an])):
            m = meas[(an, k)]
            ax, ay = anc[(an, k)]
            img, ax, ay = trim(m['img'], ax, ay)
            anims[an].append(dict(img=img, ax=ax, ay=ay))
    for an in FX_KINDS:
        anims[an] = []
        for g in figs[an]:
            x0, y0, img = crop(rgb, A, lab, g, box)
            al = img[..., 3].astype(np.float64)
            ys, xs = np.mgrid[0:img.shape[0], 0:img.shape[1]]
            ax, ay = (xs * al).sum() / al.sum(), (ys * al).sum() / al.sum()
            img, ax, ay = trim(img, ax, ay)
            anims[an].append(dict(img=img, ax=ax, ay=ay))
    flat = [f for an in ORDER for f in anims[an]]
    for f in flat:                                   # nothing hides under zero alpha
        f['img'][f['img'][..., 3] == 0] = 0
    W, H, pos = pack([f['img'] for f in flat])
    atlas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for f, (x, y) in zip(flat, pos):
        atlas.paste(Image.fromarray(f['img']), (x, y))
        f['x'], f['y'] = x, y
    OUT.mkdir(parents=True, exist_ok=True)
    stem = '%s-v%d' % (NAME, VERSION)
    webp = OUT / (stem + '.webp')
    atlas.save(webp, 'WEBP', lossless=True, method=6, exact=False)
    if webp.stat().st_size > 1_500_000:
        atlas.save(webp, 'WEBP', quality=90, alpha_quality=100, method=6)
    log.append('atlas %dx%d, %s %d bytes' % (W, H, webp.name, webp.stat().st_size))
    doc = {'sheet': NAME, 'image': 'img/blitz/sprites/%s.webp' % stem, 'helmet': round(helmet, 1), 'anims': {}}
    for an in ORDER:
        fps, loop = FPS[an]
        doc['anims'][an] = {'fps': fps, 'loop': loop, 'frames': [
            {'x': f['x'], 'y': f['y'], 'w': int(f['img'].shape[1]), 'h': int(f['img'].shape[0]),
             'ax': round(float(f['ax']), 1), 'ay': round(float(f['ay']), 1)} for f in anims[an]]}
    (OUT / (stem + '.json')).write_text(json.dumps(doc, separators=(',', ':')) + '\n')
    if prev:
        previews(anims, prev)
    print('\n'.join(log))


if __name__ == '__main__':
    main()
