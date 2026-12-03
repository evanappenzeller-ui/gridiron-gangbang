"""Blitz Breakout's second set of sprites (Dec 3 2026, Evan: "Update Breakout Blitz using new sprites", with eight sheets).

Sources in tools/blitz/src/sprites/ (each 1774 x 887 RGBA, labelled rows; alpha is clean, but the colour under the
low-alpha haze round every figure is red, pink or grey, which shows as a fringe):
  runner3.png  the red #7 hero: run, jump, slide, tackle, jetpack takeoff / flight / landing, celebration, hit, pickup,
               stun, idle, directions, effects.
  rides3.png   the rides: a mount row, the Off-Road ATV (drive, boost), the Muscle Car (drive, burnout), the Warhawk
               (flap, thrust), the Jet Bike (hover, boost), vehicle effects.
  caped.png, holiday.png, purple.png, rodeo.png  four more players (the shop's Players): a caped hero, a Santa-hatted
               #1, a purple #18 and a cowboy-hatted strongman, each with a run, idle, jetpack takeoff / flight /
               landing and a hit.
  fx3.png, skins3.png  kept as sent (an effects and power-up sheet, a sheet of skins on an opaque backdrop): not cut.

Writes img/blitz/sprites/<name>-v<N>.webp (one lossless atlas) and .json in the format views/blitz-sprites.js reads:
{sheet, image, helmet?, anims: {name: {fps, loop, frames: [{x, y, w, h, ax, ay, nz?}]}}}; ax, ay is the frame's anchor
(the feet on the ground, or the wheels / talons), nz [x, y, angle] where a flight frame's jet flame leaves the pack
(in the frame's own pixels; the angle the flame points, radians, canvas axes).

How a frame is found: each animation is a box on the sheet (under its banner). In it, the 8-connected components of
alpha >= 128 (runner.py's union-find, no scipy) of at least BIG pixels are the frames, left to right (their count must
be the animation's); every smaller piece in the box (dust, a detached flame, stars) joins the nearest frame. A frame
keeps its solid pixels and the soft ones (alpha >= 40) within 2 px of them; every pixel under alpha 200 takes the
colour of the solid pixels round it (runner.py bleed), so no red, pink or grey rim is left.
Anchors: ax is the median x of the body (solid pixels that are neither flame nor dust nor speed lines); on the ground
(run, idle, takeoff, land, hit, the rides on wheels) ay is the animation row's ground line (the median of its frames'
lowest solid row); in the air (flight, the flying rides) ay sits a fixed distance (`drop`, as a share of the run's
height) under the body's middle, so the loop never jumps and he flies where he ran.
glide: each flight frame with its jet flame and speed lines taken off (flame-coloured pieces behind his middle), for a
flight with the shop's flame drawn instead or the jets off; nz is where that flame met the pack.
Each player also gets the shop's picture, <name>-icon-v1.webp (his stance, 96 px tall).
Usage: python3 tools/blitz/sprites/sheets_v3.py [sheet ...] [--previews=<dir>]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from runner import label, boxes, bleed, pack_rects, dilate  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / 'tools/blitz/src/sprites'
OUT = ROOT / 'img/blitz/sprites'
SOLID, SOFT, BIG = 128, 40, 2200

# down: the hit's frame where he lies (held while the run is over); pack, packed: his jetpack on the ground (below);
# clear: boxes of the sheet emptied first (a label touching a frame). Holiday Hauler carries his gift sack on the ground
# already: no tanks for him
# (anim, box x0, y0, x1, y1, frames, fps, loop, kind): kind 'ground' (anchor on the row's ground line), 'air' (under
# the body's middle), 'wing' (a flying ride: under its middle too), 'take' (on the ground line, the air frames too)
G, AIR, TAKE = 'ground', 'air', 'take'
PLAYERS = {
    'runner': {'src': 'runner3.png', 'ver': 4, 'pack': 2, 'packed': [4, 5], 'down': 4, 'anims': [
        ('run', 8, 50, 662, 180, 8, 14, True, G),
        ('takeoff', 600, 240, 1112, 380, 6, 14, False, TAKE),
        ('fly', 1132, 240, 1768, 362, 6, 14, True, AIR),
        ('land', 8, 436, 600, 564, 6, 14, False, TAKE),
        ('celebrate', 618, 436, 1185, 564, 6, 8, True, G),
        ('hit', 1218, 436, 1768, 564, 5, 10, False, G),
        ('idle', 812, 622, 1192, 748, 4, 6, True, G),
        ('jump', 676, 48, 1208, 180, 6, 12, False, TAKE),
        ('slide', 1232, 78, 1768, 180, 4, 10, False, G)]},
    'caped': {'src': 'caped.png', 'ver': 2, 'pack': 5, 'packed': [4, 5], 'down': 3, 'anims': [
        ('run', 10, 44, 1215, 182, 8, 14, True, G),
        ('idle', 1238, 40, 1768, 182, 4, 6, True, G),
        ('takeoff', 8, 190, 835, 364, 6, 14, False, TAKE),
        ('fly', 845, 226, 1768, 364, 6, 14, True, AIR),
        ('land', 8, 420, 700, 550, 6, 14, False, TAKE),
        ('hit', 8, 604, 480, 724, 4, 10, False, G),
        ('celebrate', 1030, 600, 1768, 724, 6, 8, True, G)]},
    'holiday': {'src': 'holiday.png', 'ver': 2, 'clear': [(260, 0, 480, 38)], 'down': 0, 'anims': [
        ('run', 262, 20, 1600, 170, 8, 14, True, G),
        ('idle', 255, 222, 690, 358, 4, 6, True, G),
        ('takeoff', 6, 440, 592, 586, 6, 14, False, TAKE),
        ('fly', 598, 440, 1190, 556, 5, 14, True, AIR),
        ('land', 1198, 440, 1768, 588, 6, 14, False, TAKE),
        ('hit', 1560, 598, 1705, 738, 1, 10, False, G)]},
    'purple': {'src': 'purple.png', 'ver': 2, 'pack': 3, 'packed': [], 'down': 3, 'anims': [
        ('run', 275, 45, 1212, 196, 8, 14, True, G),
        ('idle', 1245, 45, 1768, 196, 4, 6, True, G),
        ('takeoff', 8, 220, 600, 404, 6, 14, False, TAKE),
        ('fly', 612, 262, 1196, 364, 6, 14, True, AIR),
        ('land', 1222, 250, 1768, 406, 6, 14, False, TAKE),
        ('hit', 1228, 450, 1768, 562, 6, 10, False, G)]},
    'rodeo': {'src': 'rodeo.png', 'ver': 2, 'pack': 6, 'packed': [3], 'down': 4, 'anims': [
        ('idle', 10, 5, 440, 200, 3, 6, True, G),
        ('run', 440, 25, 1140, 200, 5, 12, True, G),
        ('takeoff', 6, 200, 700, 410, 6, 14, False, TAKE),
        ('fly', 705, 198, 1440, 345, 4, 12, True, AIR),
        ('land', 0, 420, 690, 560, 4, 12, False, TAKE),
        ('hit', 20, 560, 1115, 700, 6, 10, False, G)]},
    # Dec 3 2026's second message ("Insert these as well"): the blue #11 (team11.png, 1536 x 1024): no hit and no idle
    # loop on his sheet, so he stands as the jetpack's equip ends (the pack on) and is knocked down as the others
    # without one (views/blitz.js: his stance, turned); the jetpack's landing is his landing
    'eleven': {'src': 'team11.png', 'ver': 2, 'pack': 5, 'packed': [2, 3, 4], 'down': 0, 'warm': True, 'anims': [
        ('run', 8, 38, 712, 156, 8, 14, True, G),
        ('equip', 14, 200, 292, 326, 4, 6, False, G),
        ('takeoff', 300, 200, 712, 326, 6, 14, False, TAKE),
        ('fly', 712, 214, 1176, 322, 6, 14, True, AIR),
        ('land', 1178, 200, 1528, 326, 5, 14, False, TAKE)],
        'alias': {'idle': ('equip', [3])}},
}
WING = 'wing'
# the rides keep the game's names (core/blitz.js VEHICLES): the Off-Road ATV is the buggy, the Muscle Car the truck, the
# Warhawk the eagle; the Jet Bike flies as the eagle does (views/blitz.js picks one or the other per crate). The car's
# burnout and the Jet Bike's boost run into each other on the sheet (smoke and jets join the frames), so they're not cut.
RIDES = {
    'buggy': {'src': 'rides3.png', 'ver': 2, 'anims': [
        ('drive', 270, 214, 1012, 312, 8, 14, True, G),
        ('boost', 1018, 214, 1768, 312, 6, 14, True, G)],
        'alias': {'air': ('drive', [0]), 'touchdown': ('drive', [0, 1]), 'park': ('drive', [0])}},
    'truck': {'src': 'rides3.png', 'ver': 2, 'anims': [
        ('drive', 274, 384, 1014, 478, 8, 14, True, G)],
        'alias': {'air': ('drive', [0]), 'touchdown': ('drive', [0, 1]), 'idle': ('drive', [0])}},
    'eagle': {'src': 'rides3.png', 'ver': 2, 'anims': [
        ('ride', 268, 544, 1050, 634, 8, 12, True, WING),
        ('boost', 1062, 538, 1770, 634, 6, 14, True, WING)],
        'alias': {'land': ('ride', [0])}},
    'jetbike': {'src': 'rides3.png', 'ver': 1, 'anims': [
        ('ride', 274, 694, 1040, 778, 8, 12, True, WING)],
        'alias': {'boost': ('ride', list(range(8))), 'land': ('ride', [0])}},
}


def build_ride(name, cfg, log):
    px = load(cfg['src'])
    frames, meta = {}, {}
    for anim, x0, y0, x1, y1, count, fps, loop, kind in cfg['anims']:
        fr = cut(px, (x0, y0, x1, y1), count, log, '%s.%s' % (name, anim))
        ground = int(np.median([Y + f.shape[0] for f, X, Y in fr]))
        bodies = []
        for f, X, Y in fr:
            body, _, _ = body_of(f)
            ys, xs = np.nonzero(body)
            bodies.append((xs, ys))
        low = float(np.median([ys.max() - ys.mean() for xs, ys in bodies]))
        front = float(np.median([np.percentile(xs, 98) - (np.percentile(xs, 5) + np.percentile(xs, 95)) / 2 for xs, ys in bodies]))
        out = []
        for (f, X, Y), (xs, ys) in zip(fr, bodies):
            # the middle of the ride (wheels to roof, or wingtip to wingtip), not the rider's lean
            ax = float((np.percentile(xs, 5) + np.percentile(xs, 95)) / 2)
            if kind == WING:  # (the wings flap: steady on the head)
                ax = float(np.percentile(xs, 98)) - front
            ay = float(ys.mean() + low) if kind == WING else float(ground - Y)
            out.append((finish(f), ax, ay))
        frames[anim] = out
        meta[anim] = (fps, loop)
    for anim, (src, ids) in cfg.get('alias', {}).items():
        frames[anim] = [frames[src][i] for i in ids]
        meta[anim] = (meta[src][0], len(ids) > 1)
    w = np.median([f[0].shape[1] for f in frames[cfg['anims'][0][0]]])
    log.append('%s: %s frames %d px wide' % (name, cfg['anims'][0][0], w))
    return frames, meta, {}


def load(name):
    return np.array(Image.open(SRC / name).convert('RGBA'))


def hsv(px):
    rgb = px[..., :3].astype(float) / 255
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn
    s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.zeros_like(mx)
    dd = np.maximum(d, 1e-6)
    h = np.where(mx == r, ((g - b) / dd) % 6, h)
    h = np.where(mx == g, (b - r) / dd + 2, h)
    h = np.where(mx == b, (r - g) / dd + 4, h)
    return h * 60, s, mx


def kinds(px):
    """Per pixel: flame (hot orange to yellow-white), blue jet / speed lines, dust (pale, unsaturated, warm or grey)."""
    h, s, v = hsv(px)
    flame = (((h >= 16) & (h <= 62) & (s > 0.55) & (v > 0.78)) | ((s < 0.3) & (v > 0.94) & (h >= 30) & (h <= 70)))
    blue = (h >= 185) & (h <= 235) & (s > 0.45) & (v > 0.6)
    dust = (s < 0.42) & (v > 0.5) & (v < 0.93) & ((h >= 18) & (h <= 50) | (s < 0.12))
    return flame, blue, dust


def cut(px, box, count, log, name):
    # the box picks pieces by their middle; a piece reaching out of it is taken whole (the crop has a margin)
    bx, by, ex, ey = box
    H, W = px.shape[:2]
    x0, y0, x1, y1 = max(0, bx - 80), by, min(W, ex + 80), ey
    ix0, iy0, ix1, iy1 = bx - x0, by - y0, ex - x0, ey - y0
    sub = px[y0:y1, x0:x1]
    a = sub[..., 3].copy()
    # labels and banners (dark plates, wide and low, with their words) go first
    ll, ln = label(a >= SOLID)
    la, lx0, lx1, ly0, ly1 = boxes(ll, ln)
    _, _, vv = hsv(sub)
    for i in range(1, ln + 1):
        w, h = lx1[i] - lx0[i] + 1, ly1[i] - ly0[i] + 1
        if h <= 48 and w >= 3 * h and w >= 60 and (vv[ll == i] < 0.3).mean() > 0.45:
            a[max(0, ly0[i] - 2):ly1[i] + 3, max(0, lx0[i] - 2):lx1[i] + 3] = 0
    sub = sub.copy()
    sub[..., 3] = a
    # the frames are the biggest pieces (a dust cloud big enough to count isn't one); where dust joins neighbours into
    # one piece, the pieces without the dust
    for m in (a >= SOLID, (a >= SOLID) & ~kinds(sub)[2]):
        lab, n = label(m)
        area, bx0, bx1, by0, by1 = boxes(lab, n)
        inside = [i for i in range(1, n + 1) if ix0 <= (bx0[i] + bx1[i]) / 2 < ix1 and iy0 <= (by0[i] + by1[i]) / 2 < iy1]
        big = sorted((i for i in inside if area[i] >= BIG), key=lambda i: -area[i])[:count]
        if len(big) == count:
            break
    if len(big) == count and m is not None and not (m == (a >= SOLID)).all():
        # pieces of the dust (solid, outside m) join by the nearest frame below
        dl, dn = label((a >= SOLID) & ~m)
        lab = lab.copy()
        lab[dl > 0] = dl[dl > 0] + n
        n2 = n + dn
        area, bx0, bx1, by0, by1 = boxes(lab, n2)
        inside += [i for i in range(n + 1, n2 + 1) if ix0 <= (bx0[i] + bx1[i]) / 2 < ix1 and iy0 <= (by0[i] + by1[i]) / 2 < iy1]
        n = n2
    big.sort(key=lambda i: (bx0[i] + bx1[i]) / 2)
    if len(big) != count:
        raise SystemExit('%s: %d frames found, %d wanted (areas %s)' % (name, len(big), count, sorted(int(area[i]) for i in big)))
    owner = {i: k for k, i in enumerate(big)}
    for i in inside:
        if i in owner or area[i] < 12:
            continue
        w, h = bx1[i] - bx0[i] + 1, by1[i] - by0[i] + 1
        if h <= 10 and w >= 3 * h:
            continue  # a ground shadow
        if lab_mean_sat(sub, lab == i) < 0.18 and sub[..., 3][lab == i].mean() < 200 and h <= 14:
            continue
        # the nearest frame by box gap
        def gap(j):
            dx = max(0, bx0[j] - bx1[i], bx0[i] - bx1[j])
            dy = max(0, by0[j] - by1[i], by0[i] - by1[j])
            return dx * dx + dy * dy
        j = min(big, key=gap)
        if gap(j) <= 40 * 40:
            owner[i] = owner[j]
    frames = []
    for k in range(count):
        ids = [i for i, o in owner.items() if o == k]
        solid = np.isin(lab, ids)
        soft = dilate(solid, 2) & (a >= SOFT)
        # a neighbour's soft edge isn't this frame's
        others = dilate(np.isin(lab, [i for i in owner if owner[i] != k]), 2)
        keep = solid | (soft & ~others)
        f = sub.copy()
        f[..., 3] = np.where(keep, f[..., 3], 0)
        ys, xs = np.nonzero(keep)
        fy0, fy1, fx0, fx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        frames.append((f[fy0:fy1, fx0:fx1], x0 + fx0, y0 + fy0))
    return frames


def lab_mean_sat(px, m):
    _, s, _ = hsv(px[m][None])
    return float(s.mean())


def finish(f):
    """Soft pixels and the solid edge take the solid colours round them (no fringe); returns the frame."""
    px = f.copy()
    a = px[..., 3]
    # pixels between SOFT and 200 are recoloured from the solid core (bleed treats alpha < solid as unknown)
    px = bleed(px, solid=200, rounds=4)
    px[..., 3] = a
    return px


def body_of(px):
    flame, blue, dust = kinds(px)
    solid = px[..., 3] >= SOLID
    return solid & ~flame & ~blue & ~dust, flame, blue


def strip_flame(px, cx, warm=False):
    """The frame without its jet flame and speed lines, and the point where the flame met the pack with the flame's
    direction (nz). The body is the biggest piece of solid pixels that aren't flame or blue; a piece of flame or blue
    goes when most of it lies outside the body (the plume; the pack's yellow tanks lie inside its outline and stay),
    and so does anything left that isn't next to what stays (the glow's faint bits)."""
    body, flame, blue = body_of(px)
    if warm:  # (a blue player: his blue isn't a jet; only the fire and its smoke go)
        body = (px[..., 3] >= SOLID) & ~flame & ~kinds(px)[2]
        blue = np.zeros_like(blue)
    lab, n = label(body)
    if not n:
        return px.copy(), None
    area = np.bincount(lab.ravel())
    area[0] = 0
    main = lab == int(area.argmax())
    near = dilate(main, 2)
    h, sa, v = hsv(px)
    hot = (flame | blue | (0 if warm else ((h >= 175) & (h <= 255) & (sa > 0.12) & (v > 0.35)))
           | ((h >= 8) & (h <= 62) & (sa > 0.5) & (v > 0.5))) & (px[..., 3] > 0)
    if warm:  # (the smoke behind his feet too)
        hot |= kinds(px)[2] & (px[..., 3] > 0)
    hl, hn = label(hot)
    gone = np.zeros(hot.shape, bool)
    for i in range(1, hn + 1):
        m = hl == i
        if m.sum() >= 12 and (m & ~near).sum() > 0.4 * m.sum():
            gone |= m
    keep = (px[..., 3] > 0) & ~gone
    keep &= dilate(main | (keep & near), 1)
    kl, kn = label(keep)
    if kn:
        ka = np.bincount(kl.ravel()); ka[0] = 0
        keep = kl == int(ka.argmax())
        keep = dilate(keep, 1) & (px[..., 3] > 0) & ~gone
    out = px.copy()
    out[..., 3] = np.where(keep, out[..., 3], 0)
    if not gone.any():
        return out, None
    ys, xs = np.nonzero(gone & dilate(main, 3))
    if not len(xs):
        ys, xs = np.nonzero(gone)
    gy, gx = np.nonzero(gone)
    nx, ny = float(xs.mean()), float(ys.mean())
    ang = float(np.arctan2(gy.mean() - ny, gx.mean() - nx))
    return out, [round(nx, 1), round(ny, 1), round(ang, 3)]


# His jetpack on the ground (Dec 3 2026, Evan: "the player should be wearing a Jetpack even when they are running on the
# ground"): the sheets draw the pack only once he takes off, so the run and the landing's last frames go without one.
# teams32.png's bottom row has seven packs on their own (twin tanks: blue, red, gold, purple, green, steel, chrome); each
# player wears the one most like his own (`pack`, an index), its flames taken off, narrowed to read side-on, tilted with
# his back and tucked behind it (`runpack`, and `landpack` for the landing frames listed in `packed`).
PACK_ROW = (1080, 860, 1536, 960)
_PACKS = []


def packs(log):
    if _PACKS:
        return _PACKS
    px = load('teams32.png')
    for f, X, Y in cut(px, PACK_ROW, 7, log, 'packs'):
        flame, _, _ = kinds(f)
        h, sa, v = hsv(f)
        hot = (flame | ((h >= 8) & (h <= 62) & (sa > 0.5) & (v > 0.75))) & (f[..., 3] > 0)
        ys = np.arange(f.shape[0])[:, None]
        g = f.copy()
        g[..., 3] = np.where(hot & (ys > f.shape[0] * 0.72), 0, g[..., 3])  # (the flames under the nozzles)
        lab, n = label(g[..., 3] >= SOLID)
        area = np.bincount(lab.ravel()); area[0] = 0
        keep = dilate(lab == int(area.argmax()), 1) & (g[..., 3] > 0)
        g[..., 3] = np.where(keep, g[..., 3], 0)
        yy, xx = np.nonzero(g[..., 3])
        _PACKS.append(finish(g[yy.min():yy.max() + 1, xx.min():xx.max() + 1]))
    return _PACKS


def wear_pack(f, ax, ay, pack, H):
    """The frame (facing right) with the pack behind his back; returns (frame, ax, ay) on the grown canvas."""
    a = f[..., 3] >= SOLID
    rows = np.nonzero(a.any(1))[0]
    yt = int(rows.min())
    def back(y):
        y = int(min(max(y, 0), f.shape[0] - 1))
        xs = np.nonzero(a[y])[0]
        return float(xs.min()) if len(xs) else None
    y1, y2 = yt + 0.24 * H, yt + 0.5 * H
    b1, b2 = back(y1), back(y2)
    if b1 is None or b2 is None:
        return f, ax, ay
    lean = float(np.degrees(np.arctan2(b1 - b2, y2 - y1)))  # (forward: the top of his back further on)
    ph = 0.44 * H
    q = Image.fromarray(pack, 'RGBA')
    q = q.resize((max(1, round(q.width * ph / q.height * 0.5)), max(1, round(ph))), Image.LANCZOS)
    q = q.rotate(-lean, resample=Image.BICUBIC, expand=True)
    bm = (b1 + b2) / 2
    px0 = round(bm + 0.3 * q.width - q.width)
    py0 = round(yt + 0.16 * H - (q.height - ph) / 2)
    L, T = max(0, -px0), max(0, -py0)
    W = max(f.shape[1] + L, px0 + L + q.width)
    Hh = max(f.shape[0] + T, py0 + T + q.height)
    canvas = Image.new('RGBA', (W, Hh), (0, 0, 0, 0))
    canvas.alpha_composite(q, (px0 + L, py0 + T))
    canvas.alpha_composite(Image.fromarray(f, 'RGBA'), (L, T))
    return np.array(canvas), ax + L, ay + T


def build_player(name, cfg, log):
    px = load(cfg['src'])
    for x0, y0, x1, y1 in cfg.get('clear', []):  # (a label touching a frame: the holiday run's first)
        px[y0:y1, x0:x1, 3] = 0
    raw = {}
    for anim, x0, y0, x1, y1, count, fps, loop, kind in cfg['anims']:
        raw[anim] = cut(px, (x0, y0, x1, y1), count, log, '%s.%s' % (name, anim))
    frames, meta = {}, {}
    # the run's height and the body's middle in it: every air frame hangs that far under its own middle
    run = raw['run']
    hts, mids = [], []
    for f, X, Y in run:
        body, _, _ = body_of(f)
        ys, _ = np.nonzero(body)
        hts.append(f.shape[0])
        mids.append(f.shape[0] - ys.mean())
    drop = float(np.median(mids))
    for anim, x0, y0, x1, y1, count, fps, loop, kind in cfg['anims']:
        fr = raw[anim]
        ground = int(np.median([Y + f.shape[0] for f, X, Y in fr]))
        out = []
        for k, (f, X, Y) in enumerate(fr):
            body, _, _ = body_of(f)
            ys, xs = np.nonzero(body)
            ax = float(np.median(xs)) if len(xs) else f.shape[1] / 2
            if kind == AIR:
                ay = float(ys.mean()) + drop
            else:
                ay = float(ground - Y)
            out.append((finish(f), ax, ay))
        frames[anim] = out
        meta[anim] = (fps, loop)
    # glide: the flight without its flame, and where the flame leaves the pack
    gl, nzs = [], []
    for f, ax, ay in frames['fly']:
        g, nz = strip_flame(f, ax, cfg.get('warm', False))
        gl.append((g, ax, ay))
        nzs.append(nz)
    frames['glide'] = gl
    meta['glide'] = meta['fly']
    for anim in ('fly', 'glide'):
        frames[anim] = [(f, ax, ay, nz) for (f, ax, ay), nz in zip(frames[anim], nzs)]
    for anim, (src, ids) in cfg.get('alias', {}).items():
        frames[anim] = [frames[src][i] for i in ids]
        meta[anim] = (meta[src][0], len(ids) > 1)
    frames['stance'] = [frames['idle'][0]]
    meta['stance'] = (1, False)
    if cfg.get('pack') is not None:
        pk = packs(log)[cfg['pack']]
        H = float(np.median(hts))
        for anim, which in (('run', 'all'), ('land', cfg.get('packed', []))):
            frames[anim + 'pack'] = [wear_pack(f, ax, ay, pk, H) if which == 'all' or k in which else (f, ax, ay)
                                     for k, (f, ax, ay) in enumerate(frames[anim])]
            meta[anim + 'pack'] = meta[anim]
    log.append('%s: run %d px tall, body middle %.1f px up' % (name, int(np.median(hts)), drop))
    return frames, meta, {'height': int(np.median(hts)), 'down': cfg['down']}


def write(name, ver, frames, meta, extra, log, previews=None):
    keys, flat = [], []
    for anim, fr in frames.items():
        for k, f in enumerate(fr):
            keys.append((anim, k))
            flat.append(f)
    # trim every frame to its pixels (moving the anchor)
    trimmed = []
    for f in flat:
        p = f[0]
        ys, xs = np.nonzero(p[..., 3])
        ty0, tx0 = ys.min(), xs.min()
        q = p[ty0:ys.max() + 1, tx0:xs.max() + 1]
        nz = f[3] if len(f) > 3 else None
        trimmed.append((q, f[1] - tx0, f[2] - ty0, nz and [round(nz[0] - tx0, 1), round(nz[1] - ty0, 1), nz[2]]))
    sizes = [(t[0].shape[1], t[0].shape[0]) for t in trimmed]
    pos, (AW, AH) = pack_rects(sizes)
    atlas = np.zeros((AH, AW, 4), np.uint8)
    box = []
    for t, (x, y) in zip(trimmed, pos):
        atlas[y:y + t[0].shape[0], x:x + t[0].shape[1]] = t[0]
        box.append((x, y, t[0].shape[1], t[0].shape[0]))
    OUT.mkdir(parents=True, exist_ok=True)
    img = OUT / ('%s-v%d.webp' % (name, ver))
    Image.fromarray(atlas, 'RGBA').save(img, 'WEBP', lossless=True, method=6)
    out = {'sheet': name, 'image': 'img/blitz/sprites/%s' % img.name, **extra, 'anims': {}}
    for (anim, k), t, b in zip(keys, trimmed, box):
        A = out['anims'].setdefault(anim, {'fps': meta[anim][0], 'loop': meta[anim][1], 'frames': []})
        fr = {'x': b[0], 'y': b[1], 'w': b[2], 'h': b[3], 'ax': round(float(t[1]), 1), 'ay': round(float(t[2]), 1)}
        if t[3]:
            fr['nz'] = t[3]
        A['frames'].append(fr)
    js = OUT / ('%s-v%d.json' % (name, ver))
    js.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    log.append('wrote %s (%dx%d, %d KB)' % (img.relative_to(ROOT), AW, AH, img.stat().st_size // 1024))
    if previews:
        preview(name, frames, trimmed, keys, previews)


def preview(name, frames, trimmed, keys, out):
    """Each animation on its anchors (a crosshair, the nozzle in cyan) over grey and dark blue."""
    out.mkdir(parents=True, exist_ok=True)
    rows = {}
    for (anim, k), t in zip(keys, trimmed):
        rows.setdefault(anim, []).append(t)
    cw = max(t[0].shape[1] for t in trimmed) + 20
    ch = max(t[0].shape[0] for t in trimmed) + 20
    W = cw * max(len(v) for v in rows.values())
    for bg, tag in (((128, 128, 128), 'grey'), ((18, 26, 52), 'navy'), ((240, 150, 70), 'sunset')):
        sheet = Image.new('RGBA', (W, ch * len(rows)), bg + (255,))
        from PIL import ImageDraw
        d = ImageDraw.Draw(sheet)
        for r, (anim, ts) in enumerate(rows.items()):
            base = r * ch + ch - 10
            d.line([(0, base), (W, base)], fill=(255, 255, 0, 255))
            d.text((3, r * ch + 2), anim, fill=(255, 255, 255, 255))
            for c, (q, ax, ay, nz) in enumerate(ts):
                ox, oy = int(c * cw + cw / 2 - ax), int(base - ay)
                sheet.alpha_composite(Image.fromarray(q, 'RGBA'), (ox, oy))
                X, Y = ox + ax, oy + ay
                d.line([(X - 5, Y), (X + 5, Y)], fill=(255, 0, 255, 255))
                d.line([(X, Y - 5), (X, Y + 5)], fill=(255, 0, 255, 255))
                if nz:
                    d.ellipse([ox + nz[0] - 3, oy + nz[1] - 3, ox + nz[0] + 3, oy + nz[1] + 3], outline=(0, 255, 255, 255))
        sheet.save(out / ('%s-%s.png' % (name, tag)))


def icon(name, px, log):
    """The shop's picture of a player: his stance, 96 px tall, trimmed (img/blitz/sprites/<name>-icon-v1.webp)."""
    ys, xs = np.nonzero(px[..., 3])
    q = Image.fromarray(px[ys.min():ys.max() + 1, xs.min():xs.max() + 1], 'RGBA')
    q = q.resize((max(1, round(q.width * 96 / q.height)), 96), Image.LANCZOS)
    out = OUT / ('%s-icon-v1.webp' % name)
    q.save(out, 'WEBP', quality=90, method=6)
    log.append('wrote %s' % out.relative_to(ROOT))


# the 32 NFL team skins on team11.png (two rows of 16 run frames, in the teams' alphabetical order, ARI ... WAS: core/blitz-shop.js
# TEAMS): the shop's pictures of the team uniforms, one strip of 32 cells TEAM_CELL px square (img/blitz/sprites/teams-icon-v1.webp)
TEAM_ROWS = [(8, 384, 1530, 512), (8, 520, 1530, 650)]
TEAM_CELL = 72


def team_icons(log, previews=None):
    px = load('team11.png')
    frames = []
    for k, box in enumerate(TEAM_ROWS):
        frames += cut(px, box, 16, log, 'teams.%d' % k)
    strip = Image.new('RGBA', (TEAM_CELL * len(frames), TEAM_CELL), (0, 0, 0, 0))
    for k, (f, X, Y) in enumerate(frames):
        q = Image.fromarray(finish(f), 'RGBA')
        sc = (TEAM_CELL - 4) / max(q.width, q.height)
        q = q.resize((max(1, round(q.width * sc)), max(1, round(q.height * sc))), Image.LANCZOS)
        strip.alpha_composite(q, (k * TEAM_CELL + (TEAM_CELL - q.width) // 2, TEAM_CELL - 2 - q.height))
    out = OUT / 'teams-icon-v1.webp'
    strip.save(out, 'WEBP', quality=90, method=6)
    log.append('wrote %s (%d teams)' % (out.relative_to(ROOT), len(frames)))
    if previews:
        bg = Image.new('RGBA', strip.size, (128, 128, 128, 255))
        bg.alpha_composite(strip)
        previews.mkdir(parents=True, exist_ok=True)
        bg.save(previews / 'teams-icon.png')


def main(args):
    previews = None
    only = []
    for a in args:
        if a.startswith('--previews='):
            previews = Path(a.split('=', 1)[1])
        else:
            only.append(a)
    log = []
    for name, cfg in PLAYERS.items():
        if only and name not in only:
            continue
        frames, meta, extra = build_player(name, cfg, log)
        write(name, cfg['ver'], frames, meta, extra, log, previews)
        icon(name, frames['stance'][0][0], log)
    if not only or 'teams' in only:
        team_icons(log, previews)
    for name, cfg in RIDES.items():
        if only and name not in only:
            continue
        frames, meta, extra = build_ride(name, cfg, log)
        write(name, cfg['ver'], frames, meta, extra, log, previews)
    print('\n'.join(log))


if __name__ == '__main__':
    main(sys.argv[1:])
