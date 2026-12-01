"""Blitz Breakout's eagle ride: Evan's eagle sprite sheet (Dec 1 2026) as one sprite atlas. (header: work in progress)"""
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
            if len(hold) == 1:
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


SHELL_ROWS = 15          # rows of the helmet measured from the top of its red, above the facemask and the shoulders


def helmet_of(img):
    """The rider's helmet in a figure (crop coords): the topmost blob of bright jersey red (wings and flames are darker
    or more orange). Returns (cx, top, width, row): the shell's centre and top, and its width with its dark outline at
    its widest row within SHELL_ROWS of the top (the facemask hangs lower, so it is never counted)."""
    r, g, b, a = [img[..., c].astype(np.int16) for c in range(4)]
    red = (a >= 128) & (r >= 185) & (r - g >= 110) & (r - b >= 90)
    lab, n = label(red)
    area, box = boxes(lab, n)
    cand = [i for i in range(1, n + 1) if area[i] >= 40]
    i = min(cand, key=lambda i: box[i][1])
    top = box[i][1]
    dark = (a >= 128) & (np.maximum(np.maximum(r, g), b) < 100)
    best = None
    for y in range(top, min(top + SHELL_ROWS, img.shape[0])):
        xs = np.flatnonzero(lab[y] == i)
        if not len(xs):
            continue
        x0, x1 = int(xs[0]), int(xs[-1])
        for _ in range(4):                       # the dark outline round the red
            if x0 > 0 and dark[y, x0 - 1]:
                x0 -= 1
            if x1 + 1 < img.shape[1] and dark[y, x1 + 1]:
                x1 += 1
        if best is None or x1 - x0 + 1 > best[1] - best[0] + 1:
            best = (x0, x1, y)
    x0, x1, y = best
    return (x0 + x1) / 2.0, top, x1 - x0 + 1, y


def main():
    log = []
    rgb, A = load()
    lab, area, box, figs, pieces = segment(rgb, A, log)
    figs.update(fx_groups(rgb, A, lab, area, box, pieces['fx'], log))
    print('\n'.join(log))
    src = np.dstack([rgb.astype(np.uint8), A])
    dbg = Image.fromarray(src).copy()
    bg = Image.new('RGBA', dbg.size, (128, 128, 128, 255)); bg.alpha_composite(dbg); dr = ImageDraw.Draw(bg)
    for s_ in COUNTS:
        for k, g in enumerate(figs[s_]):
            x0, y0, img = crop(rgb, A, lab, g, box)
            cx, top, w, row = helmet_of(img)
            print(s_, k + 1, x0 + cx, y0 + top, w, y0 + row)
            dr.line([x0 + cx - w / 2, y0 + row, x0 + cx + w / 2 - 1, y0 + row], fill=(0, 255, 0))
            dr.line([x0 + cx, y0 + top - 4, x0 + cx, y0 + top + 4], fill=(0, 255, 255))
    if len(sys.argv) > 1:
        bg.save(sys.argv[1])


if __name__ == '__main__':
    main()
