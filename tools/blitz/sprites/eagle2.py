"""Blitz Breakout's rocket eagle, sheet 2: Evan's second eagle sprite sheet (Dec 1 2026) as one sprite atlas.

Source: tools/blitz/src/sprites/eagle2.png (2172 x 724 RGBA): an alternative eagle ride, a mechanical bald eagle on
wheels with a blue rocket jet, ridden by the player in red #7. Evan's labelled panels: PICKUP / MOUNT (6: the glowing
eagle alone, the player standing, climbing on, the eagle lifting), IDLE (4), TAKEOFF (labelled 8, drawn 9), FLIGHT LOOP
(8), LANDING (8) and EFFECTS / EXTRAS (blue flames, a white smoke puff and a tan dust puff, rocks, speed lines).
Unlike the other sheets it has no clean transparency: the background is a light grey haze (alpha 60-250, brighter
and whiter round every sprite), with dark label banners and light divider lines.

Writes img/blitz/sprites/eagle2-v1.webp (the atlas, lossless while it stays under 1.5 MB) and eagle2-v1.json ({sheet,
image, helmet, anims: {name: {fps, loop, frames: [{x, y, w, h, ax, ay}]}}}): x, y, w, h the frame's box in the atlas,
ax, ay its anchor in that box's own pixels. Animations: mount (6), idle (4, loop), takeoff (9), fly (8, loop), land
(8), and the effects fxJet (3: the flame from big to small), fxSmoke (2: the white puff, the tan dust), fxRocks (4)
and fxLines (4 speed lines, top to bottom). Frames keep the sheet's own pixel size, trimmed to their content, packed
in shelves with PAD px of transparency round each.

How the frames were found (numpy and Pillow only):
  1. The background keyed out (key(), whose docstring has the details): a flood fill from the see-through haze through
     light, neutral, smooth pixels finds the background; the sprites' dark outlines and the shading inside smoke stop
     it, so white feathers, smoke and the jets' white-hot cores stay. The halo just outside each outline fades to
     nothing by colour-to-alpha against the local background colour; anti-aliased outline pixels get the share of
     their outline they hold; the jets' and the pickup's glow fade by how far they are from the haze; every partly
     see-through pixel is unmixed from the grey, so no fringe is left on any backdrop.
  2. Labels: the dark banners (rows with a dark run of 150+ px) are cleared with their soft edge, and so is the thin
     light line that runs from three of them down to a helmet (drop_stubs). Divider lines: rows (or columns within a
     band of rows) darker than the rows 3 px either side along most of their length, cleared 3 px either side. Each
     banner heads a panel: between the divider rows, and between divider columns where a row has two.
  3. Pieces: 8-connected components of what is visible. In each panel the pieces holding 150+ px of jersey or wing red
     are the figures, left to right (the counts are checked); every other piece (dust, a smoke puff, a pebble) joins
     the figure it lies under, or the nearest within 40 px. A frame is its own pieces' pixels, never a box of the sheet.
  4. Ground shadows (drop_shadow): mount 5 and 6 hover over a flat slate-grey ellipse of its own, dropped; mount 2-4,
     takeoff 1-2 and landing 4-8 stand on one, found as 150+ px of slate grey below the figure's black bottom outline
     and cleared column by column from the bottom up, with the blur below it.
  5. Effects: the panel's pieces are told apart by their cores (alpha 0.3+; the speed lines' glows touch) and classed
     by colour and shape: blue and tall a jet flame, blue and wide a speed line, dark a rock, the rest smoke.
Anchor rule: for the eagle, the bottom of its wheels, horizontally the middle of its wheelbase (the rear and the front
wheel); for the player alone (mount 2), the bottom of his boots, between them. Idle 1 is the reference: its wheel
centres were read off a 6x zoom (REF_WHEELS), its wheels' bottom is its lowest black tyre pixel. Every other frame is
placed by its body: a template of the eagle's lower body, wheels and head (not the rider, the wing tips or the jet) is
matched, turned and scaled, against the frame (normalised cross-correlation), and the reference anchor carried over.
The rows are drawn at different sizes (flight and landing about 0.8 of idle) and with slightly different eagles, so
takeoff 1, fly 5 and landing 8 are matched against idle 1 and the rest of each row against its own reference. A frame
on the ground (idle, mount 3-4, takeoff 1-2, landing 4-8: their wheels as low as their row's lowest) has its anchor on
its own wheels' bottom (mount 3-4: the boots, the eagle crouching among them); the airborne frames keep the anchor where
the match puts it, the same place on the body as in the ground frames, so the loops hold steady (the onion previews
show the eagle's head and wheels still and the rider bobbing) and ground to air never jumps. Mount 1 floats in its
glow, its anchor (matched) on the flash under it. Effects: the jet flames hang from their top (the anchor is the top
centre, where the nozzle is); the rest at their alpha-weighted centre.
helmet: the median (source px) over every frame with the rider of the diameter of a circle fitted to his red helmet
shell's crown and sides (outline and facemask left out). It varies by row as the rows' sizes do: mount and idle 30-40,
takeoff 37 down to 21, fly 26-30, landing 20-28.
Previews (--previews=<dir>): per animation a strip on its anchors (crosshair) over a checkerboard, mid grey and sunset
orange, and an onion skin (every frame at 25% on its anchor). A changed atlas gets a new version number.
Usage: python3 tools/blitz/sprites/eagle2.py [--previews=<dir>]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / 'tools/blitz/src/sprites/eagle2.png'
OUT = ROOT / 'img/blitz/sprites'
NAME = 'eagle2'
VERSION = 1
PAD = 3

LUMA = np.array([.299, .587, .114], np.float32)


# ---------------------------------------------------------------- small image tools (numpy only)
def label(mask, conn=8):
    """Connected components of a boolean mask (4- or 8-connected): runs per row joined with a union-find.
    Returns (labels, count)."""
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
    k8 = 1 if conn == 8 else 0
    for y in range(1, H):
        j, p1 = start[y - 1], start[y]
        for i in range(start[y], start[y + 1]):
            _, a, b = runs[i]
            while j < p1 and runs[j][2] < a - k8:
                j += 1
            k = j
            while k < p1 and runs[k][1] <= b + k8:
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


def shift(m, dy, dx, fill=False):
    """m moved by (dy, dx), the uncovered edge filled with `fill` (no wrap-around)."""
    out = np.full_like(m, fill)
    H, W = m.shape[:2]
    ys, yd = (slice(0, H - dy), slice(dy, H)) if dy >= 0 else (slice(-dy, H), slice(0, H + dy))
    xs, xd = (slice(0, W - dx), slice(dx, W)) if dx >= 0 else (slice(-dx, W), slice(0, W + dx))
    out[yd, xd] = m[ys, xs]
    return out


def disc(r):
    return [(dy, dx) for dy in range(-r, r + 1) for dx in range(-r, r + 1) if dy * dy + dx * dx <= r * r]


def dilate(m, r):
    o = m.copy()
    for dy, dx in disc(r):
        o |= shift(m, dy, dx)
    return o


def erode(m, r):
    o = m.copy()
    for dy, dx in disc(r):
        o &= shift(m, dy, dx, True)
    return o


def boxsum(x, r):
    """Sum over the (2r+1)^2 window round every pixel (zero outside the image)."""
    c = np.cumsum(np.cumsum(np.pad(x, ((r + 1, r), (r + 1, r))), 0), 1)
    return c[2 * r + 1:, 2 * r + 1:] - c[:-2 * r - 1, 2 * r + 1:] - c[2 * r + 1:, :-2 * r - 1] + c[:-2 * r - 1, :-2 * r - 1]


# ---------------------------------------------------------------- keying the light background out
BG_CHROMA = 20     # background: neutral (max - min channel under this; BG_TINT where lighter than 200: the haze
BG_TINT = 40       #   takes a pink tint next to the red jersey) ...
BG_LUMA = 160      # ... and light (luma over this) ...
SMOOTH = 5.0       # ... and smooth (luma std over 5x5 under this; smoke puffs and feathers are shaded), reachable
SEED_ALPHA = 190   # pixels this transparent are background whatever their colour
BARRIER = 0.2      # how much darker than the background a pixel must be to wall a region in (outlines, shading)
RIM = 5            # px: light pixels this close to the background, not walled in, are the halo round a sprite
GLOW_REACH = 12    # px: glow is pale tint this near its source (the pickup's open yellow)
GLOW_GAIN = 3.0    # a glow's pale haze further out than RIM keeps this many times its colour-to-alpha opacity
MIX_RESID = 35     # an edge pixel this far (RGB) off the line from the background to its outline is no mix of the two
FLOOR = 0.04       # soft pixels fainter than this are haze: nothing
GLOW_FLOOR = 0.1   # glow fainter than this (after the gain) is grain in the haze: nothing
HAZE_L = (150, 212)   # haze walled in (between the thighs, under a wing): light but shaded (smoke is lighter) ...
HAZE_CHROMA = 18      # ... and neutral ...
HAZE_STEP = 8         # ... and within this much luma of the haze pixel next to it (an outline or shading is a step)
HAZE_NEXT_SHADOW = 185   # haze next to a ground shadow is at least this light (a puff's grey outline is darker)
JET_LIT = 215      # a jet's blue channel at least this (it shines; the eagle's navy and its glow-lit metal are darker)
JET_SRC = 60       # a jet's saturated blue: blue less red at least this (and chroma as much)
JET_B0 = 40        # blueness (blue less red) of the haze tinted by a jet's glow at most: no jet ...
JET_B1 = 130       # ... and at which the jet is solid; in between its opacity rises ...
JET_GAMMA = 1.5    # ... as this power of the share, so the pale glow among the streaks stays faint
JET_REACH = 6      # px: the pale haze this near a jet is its glow (keyed by blueness: mostly to nothing) ...
JET_TINT = 12      # ... where at least this blue, also beyond the rim (smoke is neutral or warm: it stays)
JET_SPECK = 0.35   # the faint glow (under this opacity) is no more opaque than its 3x3 mean
JET_WALL = 0.5     # a pocket walled in all round is the jet's when this share of its wall is blue (not smoke's)
CORE_SRC = 130     # the deep blue right round a white-hot core (blue less red; the streaks' tips are paler) ...
CORE_REACH = 10    # px: ... which lies this near on both sides of the core (along any of 4 axes)
CORE_RIM = 4       # px: a cyan rim up to twice this wide between the core and the blue is filled in
CORE_G = (243, 251)   # the core's opacity rises with its green from just above the haze's to white's (white, cyan-white)


def ground_shadows(C, A):
    """The ground shadows on the raw sheet: slate-grey pieces (8-connected, 40+ px, mostly opaque) at least 3 times as
    wide as they are tall: the flat ellipses under the standing frames (the eagle's own slate greys are not flat)."""
    px = np.dstack([C, A[..., None] / 255.0])
    sl = slate(px) & (A > 200)
    lab, n = label(sl, 8)
    area, bx = boxes(lab, n)
    flat = [i for i in range(1, n + 1) if area[i] >= 40 and bx[i][2] - bx[i][0] + 1 >= 3 * (bx[i][3] - bx[i][1] + 1)]
    return np.isin(lab, flat)


def inner_haze(R, shadow, L, chroma):
    """Haze the flood fill cannot reach: walled in by outlines that nearly close (between the player's thighs, beside
    his arm) or by a ground shadow (between a boot and the eagle's foot, under a wing between the dust and a wheel),
    too narrow or too close to an outline to pass for smooth. Grown from the background and the ground shadows through
    light, neutral pixels (HAZE_L, HAZE_CHROMA), each within HAZE_STEP of the luma of the neighbour it is reached
    from: the haze is a smooth gradient, while an outline, a fold's shading or a puff's edge is a step. Next to a
    shadow (as dark as an outline) a pixel joins on its colour alone if it is as light as haze (HAZE_NEXT_SHADOW).
    Returns the pixels to add to the background."""
    hz = (L >= HAZE_L[0]) & (L <= HAZE_L[1]) & (chroma < HAZE_CHROMA) & ~R & ~shadow
    new = np.zeros_like(R)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        new |= shift(shadow, dy, dx, False) & (L >= HAZE_NEXT_SHADOW)
        new |= shift(R, dy, dx, False) & (np.abs(L - shift(L, dy, dx, 0)) <= HAZE_STEP)
    new &= hz
    grown = new.copy()
    while new.any():
        nxt = np.zeros_like(new)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nxt |= shift(new, dy, dx, False) & (np.abs(L - shift(L, dy, dx, 0)) <= HAZE_STEP)
        new = nxt & hz & ~grown
        grown |= new
    return grown


def sandwiched(m, reach):
    """Pixels with m on both sides within reach px, along a row, a column or either diagonal."""
    out = np.zeros_like(m)
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        a = np.zeros_like(m)
        b = np.zeros_like(m)
        for k in range(1, reach + 1):
            a |= shift(m, dy * k, dx * k, False)
            b |= shift(m, -dy * k, -dx * k, False)
        out |= a & b
    return out


def key(im, dbg=None):
    """The sheet's light background keyed out. Returns (rgb float32 straight colour, alpha float32 0..1).

    1. Background region R: every pixel reachable (4-connected) from the clearly see-through haze (alpha under
       SEED_ALPHA) and the sheet's edge through light, neutral, smooth pixels (luma over BG_LUMA, chroma under
       BG_CHROMA, luma std over 5x5 under SMOOTH: the haze is a smooth gradient, smoke and feathers are shaded). The
       dark outline round every sprite stops the fill, and the shading inside a light smoke puff stops it where its
       grey outline has a gap, so the eagle's white feathers and the smoke stay in; the halo just outside the outline
       is part of R or of the rim below. Then the haze walled in by outlines or a ground shadow joins R (inner_haze).
    2. B: the background colour round each pixel, the mean colour of the R pixels nearby (3 px, wider where there
       are none), so each pixel is judged against its own patch of haze.
    3. dark: how far a pixel is darker than B (colour to alpha towards black: max over channels of (B - c) / B).
       Pixels at least BARRIER dark are walls. Regions not walled off from R are 'soft': light pixels within RIM px of R
       by steps round the walls (the halo and the outer half of each anti-aliased outline; not a puff's light fill
       just behind its outline) and, further in, the pickup's glow: pale yellow
       within GLOW_REACH of its open yellow burst. Everything else of the sprite (walls and what they enclose) is solid.
    4. Alpha: solid pixels 1, except a solid pixel on the edge (next to soft or R) that lies on the line from B to
       the most different solid pixel within 2 px (its outline): its alpha is how far along that line it is. Soft
       pixels: dark (the halo and anti-aliasing fade to nothing); the glow further than RIM: GLOW_GAIN x dark. R: 0.
    5. The blue jets (and the speed lines) are light, not paint, so they are keyed by their own colour: the jet is
       every pixel that shines (its blue channel at least JET_LIT: not the eagle's navy or its glow-lit metal)
       outside the black and navy outlines (reachable from R without crossing dark pixels that do not) joined to a
       saturated blue streak (JET_SRC) through pixels at least JET_B0 blue (blue less red): its opacity rises with
       its blueness from 0 at JET_B0 to 1 at JET_B1 (JET_GAMMA), so streaks fade out at their tips and edges as
       drawn and the pale haze among them goes; white and cyan-white are as opaque as they are white (below). Of what
       the plain key found solid it takes the bright blue walls and the pockets mostly walled by them (JET_WALL),
       not a smoke puff the glow tints. The white-hot core, between deep
       blue (CORE_SRC) on both sides within CORE_REACH, and the white or cyan-white joined to it, is as opaque as it
       is white by its green (CORE_G), its thin rim to the blue filled in (CORE_RIM), so it joins the blue with no
       seam. A jet keeps its own colour (light, not paint: unmixed
       from the grey it would come out dark).
    6. Colour: every partly see-through pixel is unmixed from its background, (c - (1 - a) B) / a, so nothing of the
       grey haze is left in it on any backdrop; a jet's keeps its own colour (it is light, not paint: unmixed from the
       grey it comes out dark and muddy on a light backdrop, from white a dull blue on orange).
    """
    a = np.asarray(im, np.float32)
    C, A = a[..., :3], a[..., 3]
    H, W = A.shape
    L = C @ LUMA
    chroma = C.max(2) - C.min(2)
    L64 = (C.astype(np.float64) @ LUMA.astype(np.float64)) - 200
    m1, m2 = boxsum(L64, 2) / 25, boxsum(L64 * L64, 2) / 25
    texture = np.sqrt(np.maximum(m2 - m1 * m1, 0))
    bgc = ((chroma < BG_CHROMA) | ((chroma < BG_TINT) & (L > 200))) & (L > BG_LUMA) & (texture < SMOOTH)
    seed = A < SEED_ALPHA
    seed[0, :] = seed[-1, :] = True
    seed[:, 0] = seed[:, -1] = True
    lab, _ = label(bgc | seed, 4)
    keep = np.unique(lab[seed])
    R = np.isin(lab, keep[keep > 0])
    R |= inner_haze(R, ground_shadows(C, A), L, chroma)
    S = ~R
    # the background colour round each pixel
    w = R.astype(np.float32)
    B = np.zeros_like(C)
    got = np.zeros((H, W), bool)
    for r in (3, 8, 20, 60):
        ws = boxsum(w, r)
        ok = (ws >= 3) & ~got
        for c in range(3):
            B[..., c][ok] = boxsum(C[..., c] * w, r)[ok] / ws[ok]
        got |= ok
    B[~got] = C[~got]
    dark = np.clip((B - C) / np.maximum(B, 1), 0, 1).max(2)
    dark[R] = 0
    wall = S & (dark >= BARRIER)
    # distance from R up to RIM, stepping round the walls (not through an outline into a light puff behind it)
    near = R.copy()
    for _ in range(RIM):
        near |= dilate(near, 1) & ~wall
    Rr, Gg, Bb = C[..., 0], C[..., 1], C[..., 2]
    lab, _ = label((S & ~wall) | R, 4)
    touch = np.unique(lab[R])
    open_ = np.isin(lab, touch[touch > 0]) & S & ~wall
    # glow: pale yellow near saturated yellow out in the open (the pickup's burst; the beak and the gold trim are
    # outlined, so they are no source)
    yellow_src = (Rr > 200) & (Gg > 150) & (Rr - Bb > 90) & dilate(open_, 2)
    glow_tint = (L > 225) & ((Rr + Gg) / 2 - Bb >= 25) & dilate(yellow_src, GLOW_REACH)
    soft = open_ & (near | glow_tint)
    solid = S & ~soft
    # anti-aliased edge of the solid part: unmix against its outline
    edge = np.zeros((H, W), bool)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        edge |= ~shift(solid, dy, dx, False)
    edge &= solid & wall
    con = ((C - B) ** 2).sum(2)
    con[~solid] = -1
    best, F = con.copy(), C.copy()
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            cs, Cs = shift(con, dy, dx, -1), shift(C, dy, dx, 0)
            m = cs > best
            best[m] = cs[m]
            F[m] = Cs[m]
    d = F - B
    t = ((C - B) * d).sum(2) / np.maximum((d * d).sum(2), 1)
    resid = np.sqrt(((C - B - np.clip(t, 0, 1)[..., None] * d) ** 2).sum(2))
    alpha = np.zeros((H, W), np.float32)
    alpha[solid] = 1
    mix = edge & (resid < MIX_RESID)
    alpha[mix] = np.clip(t, 0, 1)[mix]
    alpha[soft] = np.clip((dark[soft] - FLOOR) / (1 - FLOOR), 0, 1)
    # the pickup's glow: judged on the 3x3 mean colour (the haze is grainy), above a higher noise floor
    Cs = np.dstack([boxsum(C[..., c], 1) / 9 for c in range(3)])
    dark_s = np.clip((B - Cs) / np.maximum(B, 1), 0, 1).max(2)
    g = np.clip(dark_s * GLOW_GAIN, 0, 1)
    g = np.clip((g - GLOW_FLOOR) / (1 - GLOW_FLOOR), 0, 1)
    glow = soft & glow_tint & ~near
    alpha[glow] = g[glow]
    # the jets: by their blueness (and the white-hot core by its whiteness), outside the black outlines
    blue = Bb - Rr
    src = (blue >= JET_SRC) & (chroma >= JET_SRC)
    lit = Bb >= JET_LIT                                # a jet's blue is bright; the eagle's navy is not
    ink = (L < 90) & ((blue < 40) | ~lit)              # outlines (black or navy), tyres, the nozzle's metal
    lab, _ = label(~ink, 4)
    touch = np.unique(lab[R])
    outside = np.isin(lab, touch[touch > 0]) & ~ink
    lab, _ = label(outside & lit & (blue >= JET_B0), 8)
    hit = np.unique(lab[src])
    zone = np.isin(lab, hit[hit > 0])
    core = sandwiched(src & (blue >= CORE_SRC), CORE_REACH) & outside
    a_blue = np.clip((blue - JET_B0) / (JET_B1 - JET_B0), 0, 1) ** JET_GAMMA
    a_core = np.clip((Gg - CORE_G[0]) / (CORE_G[1] - CORE_G[0]), 0, 1)
    lab, _ = label(outside & (a_core > 0), 8)          # and the white and cyan-white joined to it
    hit = np.unique(lab[core & (a_core > 0.5)])
    core |= np.isin(lab, hit[hit > 0])
    # pockets the plain key walled in (solid): the jet's when mostly walled by blue (light between streaks), not
    # when by a smoke puff's grey outline or the eagle's
    pocket = S & ~wall & ~open_
    plab, pn = label(pocket, 4)
    tot = np.zeros(pn + 1)
    bl = np.zeros(pn + 1)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nb = shift(plab, dy, dx, 0)
        m = wall & (nb > 0)
        tot += np.bincount(nb[m], minlength=pn + 1)
        bl += np.bincount(nb[m & lit & (blue >= JET_B0)], minlength=pn + 1)
    jet_pocket = np.flatnonzero(bl >= JET_WALL * np.maximum(tot, 1))
    in_pocket = np.isin(plab, jet_pocket[jet_pocket > 0]) & outside
    near_jet = dilate(zone | core, JET_REACH) & outside
    jet = (near_jet & (~solid | (wall & (blue >= JET_B0)) | (open_ & (blue >= JET_TINT))) | in_pocket) & lit
    aj = np.maximum(a_blue, a_core)
    # the core's rim (cyan-white between the white and the blue, paler than either test) closed over, CORE_RIM px
    shut = aj.copy()
    for dy, dx in disc(CORE_RIM):
        shut = np.maximum(shut, shift(aj, dy, dx, 0))
    grown = shut.copy()
    for dy, dx in disc(CORE_RIM):
        grown = np.minimum(grown, shift(shut, dy, dx, 1))
    rim = core & dilate(core & (a_core > 0.5), 2 * CORE_RIM)
    aj = np.where(rim, np.maximum(aj, grown), aj)
    # the faint glow no grainier than its 3x3 mean (the haze's grain leaves lone specks of a little blue)
    faint = aj < JET_SPECK
    aj[faint] = np.minimum(aj, boxsum(aj * jet, 1) / 9)[faint]
    alpha[jet] = aj[jet]
    if dbg is not None:
        dbg.update(R=R, wall=wall, open_=open_, soft=soft, solid=solid, zone=zone, core=core, jet=jet,
                   in_pocket=in_pocket, outside=outside, B=B)
    rgb = C.copy()
    m = (alpha > 0.003) & (alpha < 1) & ~jet
    rgb[m] = np.clip(B[m] + (C[m] - B[m]) / alpha[m][:, None], 0, 255)
    rgb[alpha <= 0.003] = 0
    return rgb, alpha


# ---------------------------------------------------------------- labels, dividers, panels
PANELS = ['mount', 'idle', 'takeoff', 'fly', 'land', 'fx']   # the labelled panels, in reading order
COUNTS = {'mount': 6, 'idle': 4, 'takeoff': 9, 'fly': 8, 'land': 8}   # takeoff: labelled 8, drawn 9
VISIBLE = 0.02     # alpha under this counts as nothing when finding pieces
RED_FIG = 150      # a piece with this many jersey/wing red pixels is a figure (the eagle, or the player on foot)
JOIN = 40          # a loose piece (dust, a puff, a pebble) joins the figure it lies under, or one within this many px


def find_banners(rgb, alpha):
    """The dark label banners: boxes of rows holding a dark (luma < 100) opaque run of 150+ px (the rows through the
    white lettering break the run, so rows up to 30 apart join)."""
    H, W = alpha.shape
    m = (alpha > 0.5) & (rgb @ LUMA < 100)
    pad = np.zeros((H, W + 2), np.int8)
    pad[:, 1:-1] = m
    d = np.diff(pad, axis=1)
    out = []
    for y in range(H):
        s = np.flatnonzero(d[y] == 1)
        e = np.flatnonzero(d[y] == -1) - 1
        for a, b in zip(s, e):
            if b - a + 1 < 150:
                continue
            for bx in out:
                if bx[3] >= y - 30 and a <= bx[2] and b >= bx[0]:
                    bx[0], bx[2], bx[3] = min(bx[0], a), max(bx[2], b), y
                    break
            else:
                out.append([int(a), y, int(b), y])
    return [tuple(b) for b in out if b[3] - b[1] >= 15]


STUB_ROWS = 8      # rows under a banner where a thin link from the banner down to a helmet can be left


def drop_stubs(rgb, alpha, region, log):
    """A banner's glow sometimes runs down to the helmet under it as a thin light line (idle 1, fly 1, landing 1).
    In the rows under the cleared banner, a light run (luma over 110) of opaque pixels at most 4 px wide in the
    region's top 2 rows is such a line, and so is one right under it; a column is done at the first other run (the
    helmet's dark outline). The faint pixels beside a dropped one go with it."""
    x0, y0, x1, y1 = region
    sub = alpha[y0:y1, x0:x1]
    light = rgb[y0:y1, x0:x1] @ LUMA
    done = np.zeros(sub.shape[1], bool)
    stub = np.zeros(sub.shape[1], bool)
    n = 0
    for y in range(sub.shape[0]):
        row = sub[y] >= 0.5
        d = np.diff(np.r_[0, row.astype(np.int8), 0])
        for a, b in zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1)):
            if done[a:b].any():
                continue
            if b - a <= 4 and light[y, a:b].mean() > 110 and (y <= 1 or stub[a:b].any()):
                sub[y, a:b] = 0
                for c in (a - 1, b):
                    if 0 <= c < sub.shape[1] and sub[y, c] < 0.5:
                        sub[y, c] = 0
                stub[a:b] = True
                n += b - a
            else:
                done[a:b] = True
    if n:
        log.append('dropped %d px of a thin line under the banner at %s' % (n, (x0, y0)))


def find_dividers(im):
    """The thin divider lines, from the raw sheet: a row (or a column within a band of rows) darker than the rows 3 px
    either side along most of its length. Returns (rows, [(x, y0, y1) vertical lines])."""
    L = np.asarray(im, np.float32)[..., :3] @ LUMA
    H, W = L.shape
    d = L[3:-3] - (L[:-6] + L[6:]) / 2
    frac = (d < -8).mean(1)
    rows = []
    for y in np.flatnonzero(frac > 0.9) + 3:
        if not rows or y > rows[-1][-1] + 1:
            rows.append([y])
        else:
            rows[-1].append(y)
    rows = [int(round(float(np.mean(r)))) for r in rows]
    bands = [0] + rows + [H]
    cols = []
    for y0, y1 in zip(bands[:-1], bands[1:]):
        dc = L[y0:y1, 3:-3] - (L[y0:y1, :-6] + L[y0:y1, 6:]) / 2
        fc = (dc < -8).mean(0)
        for x in np.flatnonzero(fc > 0.6) + 3:
            if cols and cols[-1][1] == y0 and x <= cols[-1][0] + 2:
                continue
            cols.append((int(x), y0, y1))
    return rows, cols


def segment(im, rgb, alpha, log):
    """Labels and dividers cleared, the pieces found and sorted into panels and frames. Returns (alpha, lab, area,
    box, figs: {panel: [[piece ids], ...]}, panels: {name: (x0, y0, x1, y1)})."""
    H, W = alpha.shape
    alpha = alpha.copy()
    bans = find_banners(rgb, alpha)
    for x0, y0, x1, y1 in bans:
        alpha[max(y0 - 4, 0):y1 + 5, max(x0 - 8, 0):x1 + 9] = 0     # its soft edge too (8 px at the pointed ends)
        drop_stubs(rgb, alpha, (max(x0 - 4, 0), y1 + 5, x1 + 5, y1 + 5 + STUB_ROWS), log)
    rows, cols = find_dividers(im)
    log.append('banners %s; divider rows %s; divider columns %s' % (bans, rows, cols))
    if len(bans) != len(PANELS):
        raise SystemExit('expected %d banners, found %d' % (len(PANELS), len(bans)))
    for y in rows:
        alpha[max(y - 3, 0):y + 4] = 0
    for x, y0, y1 in cols:
        alpha[y0:y1, max(x - 3, 0):x + 4] = 0
    lab, n = label(alpha >= VISIBLE, 8)
    area, box = boxes(lab, n)
    # panels: the rectangle between divider rows (and columns) holding each banner
    ys = [0] + rows + [H]
    panels = {}
    bans.sort(key=lambda b: (b[1] // 50, b[0]))
    for name, (bx0, by0, bx1, by1) in zip(PANELS, bans):
        top = max(y for y in ys if y <= by0)
        bot = min(y for y in ys if y > by1)
        left, right = 0, W
        for x, c0, c1 in cols:
            if c0 <= by0 < c1:
                if x < bx0:
                    left = max(left, x)
                else:
                    right = min(right, x)
        panels[name] = (left, top, right, bot)        # its banner is cleared already
    log.append('panels %s' % panels)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    red = (alpha > 0.5) & (r > 150) & (r - g > 90) & (r - b > 70)
    reds = np.bincount(lab[red], minlength=n + 1)
    pieces = {p: [] for p in PANELS}
    for i in range(1, n + 1):
        x0, y0, x1, y1 = box[i]
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        for p, (px0, py0, px1, py1) in panels.items():
            if px0 <= cx < px1 and py0 <= cy < py1:
                pieces[p].append(i)
                break
        else:
            log.append('dropped a piece outside every panel: %s, %d px' % (box[i], area[i]))
    figs = {}
    for p, want in COUNTS.items():
        cores = sorted([i for i in pieces[p] if reds[i] >= RED_FIG], key=lambda i: box[i][0])
        if len(cores) != want:
            raise SystemExit('%s: expected %d figures, found %d %s' % (p, want, len(cores), [box[i] for i in cores]))
        groups = [[i] for i in cores]
        for i in pieces[p]:
            if i in cores:
                continue
            x0, x1 = box[i][0], box[i][2]
            over = [min(x1, box[c][2]) - max(x0, box[c][0]) for c in cores]
            k = int(np.argmax(over))
            if over[k] < 0:
                gaps = [max(box[c][0] - x1, x0 - box[c][2]) for c in cores]
                k = int(np.argmin(gaps))
                if gaps[k] > JOIN:
                    log.append('%s: dropped a loose piece %s, %d px' % (p, box[i], area[i]))
                    continue
            groups[k].append(i)
        figs[p] = groups
    return alpha, lab, area, box, figs, panels


# ---------------------------------------------------------------- frames
def cut(rgb, alpha, lab, box, group):
    """A frame cut out: its own pieces' pixels only (never a box of the sheet). Returns (RGBA float32, (x0, y0))."""
    x0 = min(box[i][0] for i in group)
    y0 = min(box[i][1] for i in group)
    x1 = max(box[i][2] for i in group) + 1
    y1 = max(box[i][3] for i in group) + 1
    a = np.where(np.isin(lab[y0:y1, x0:x1], group), alpha[y0:y1, x0:x1], 0)
    return np.dstack([rgb[y0:y1, x0:x1], a]), (x0, y0)


def trim(px, org):
    """Trimmed to its visible pixels, after dropping specks: bits of haze or glow on their own (under 30 px with
    nothing in them more than 25% opaque)."""
    lab, n = label(px[..., 3] >= VISIBLE, 8)
    if n > 1:
        area = np.bincount(lab.ravel(), minlength=n + 1)
        peak = np.zeros(n + 1)
        np.maximum.at(peak, lab.ravel(), px[..., 3].ravel())
        specks = np.flatnonzero((area < 30) & (peak < 0.25))
        px[np.isin(lab, specks[specks > 0])] = 0
    ys, xs = np.nonzero(px[..., 3] >= VISIBLE)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    px = px[y0:y1, x0:x1].copy()
    px[px[..., 3] < VISIBLE] = 0
    return px, (org[0] + int(x0), org[1] + int(y0))


def slate(px):
    """Ground-shadow grey: the dark slate blue-grey of the ground shadows (not the black soles and tyre outlines, the
    white boots, the light smoke or the eagle's warmer greys)."""
    r, b = px[..., 0], px[..., 2]
    L = px[..., :3] @ LUMA
    ch = px[..., :3].max(2) - px[..., :3].min(2)
    return (ch <= 32) & (L >= 45) & (L <= 125) & (b >= r + 4)


SHADOW_ROWS = 8    # px: a ground shadow lies within this many rows of a figure's bottom
SHADOW_MIN = 150   # px of shadow grey below the figure's black bottom outline: a frame standing on a shadow


def drop_shadow(px, log, name):
    """A ground shadow out (mount 2-4, takeoff 1-2 and landing 4-8 stand on one; mount 5 and 6 hover over one).
    A piece that is mostly shadow grey (or faint) and flat goes. A frame has a shadow under it when its bottom
    SHADOW_ROWS rows hold SHADOW_MIN+ px of shadow grey below its black bottom outline (column by column: the soles,
    the tyres, the chassis are outlined in black; a flying eagle has a few px of anti-aliasing there, the idle
    frames' smoke 50-90). Then everything below the shadow's lowest row (its blur) goes, and in each column, from
    that row up, shadow grey and faint pixels are cleared for up to SHADOW_ROWS rows until something else is met (a
    black sole or tyre outline, the dust's light). Scraps left cut off at the bottom go too."""
    a = px[..., 3]
    vis = a >= VISIBLE
    lab, n = label(vis, 8)
    area, bx = boxes(lab, n)
    sl = slate(px) | (a < 0.5)
    for i in range(1, n + 1):
        x0, y0, x1, y1 = bx[i]
        m = lab == i
        if (sl & m).sum() >= 0.8 * area[i] and (x1 - x0) >= 3 * (y1 - y0) and area[i] >= 30:
            px[m] = 0
            log.append('%s: dropped a shadow %s' % (name, bx[i]))
    a = px[..., 3]
    H, W = a.shape
    yb = int(np.flatnonzero((a >= VISIBLE).any(1))[-1])
    black = (a >= 0.5) & (px[..., :3] @ LUMA < 45)
    sl = slate(px) & (a >= 0.3)
    under = np.zeros((H, W), bool)
    for x in range(W):
        ys = np.flatnonzero(black[:, x])
        top = max(ys[-1] + 1 if ys.size else 0, yb - SHADOW_ROWS + 1)
        under[top:yb + 1, x] = sl[top:yb + 1, x]
    if under.sum() < SHADOW_MIN:
        return px
    ye = int(np.flatnonzero(under.sum(1) >= 10)[-1])
    px[ye + 1:] = 0                                     # the shadow's blur below it
    a = px[..., 3]
    sl = slate(px) | (a < 0.5)
    cleared = 0
    for x in range(W):
        for y in range(ye, ye - SHADOW_ROWS, -1):
            if a[y, x] < VISIBLE:
                continue
            if not sl[y, x]:
                break
            px[y, x] = 0
            cleared += 1
    lab, n = label(px[..., 3] >= VISIBLE, 8)
    area, bx = boxes(lab, n)
    big = int(np.argmax(area[1:])) + 1
    for i in range(1, n + 1):
        if i != big and bx[i][1] >= ye - SHADOW_ROWS and area[i] < 200:
            px[lab == i] = 0
    log.append('%s: cut its ground shadow out (%d px under the outline; rows to %d, %d px cleared, %d below)'
               % (name, under.sum(), ye, cleared, yb - ye))
    return px


# ---------------------------------------------------------------- the effects panel
FX_CORE = 0.3      # effects pieces are told apart by their cores (alpha this high): the speed lines' glows touch
FX_GROW = 4        # px: each core takes the fainter pixels round it this far out


def fx_pieces(rgb, alpha, panel, log):
    """The EFFECTS / EXTRAS panel split into its pieces, each classed by colour and shape: blue and taller than wide
    a jet flame, blue and wide a speed line, neutral and light a smoke puff, warm and light a dust puff, dark a rock.
    Returns {kind: [(RGBA, org), ...]} left to right (top to bottom for the lines)."""
    x0, y0, x1, y1 = panel
    a = alpha[y0:y1, x0:x1]
    c = rgb[y0:y1, x0:x1]
    core, n = label(a >= FX_CORE, 8)
    area, bx = boxes(core, n)
    ids = [i for i in range(1, n + 1) if area[i] >= 20]
    own = np.where(np.isin(core, ids), core, 0)
    for _ in range(FX_GROW):                 # grow the cores into the faint pixels, nearest first
        grown = own.copy()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            s = shift(own, dy, dx, 0)
            take = (grown == 0) & (s > 0) & (a >= VISIBLE)
            grown[take] = s[take]
        own = grown
    out = {'fxJet': [], 'fxSmoke': [], 'fxRocks': [], 'fxLines': []}
    for i in ids:
        m = own == i
        ys, xs = np.nonzero(m)
        px = np.dstack([c, np.where(m, a, 0)])[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        org = (x0 + int(xs.min()), y0 + int(ys.min()))
        sel = px[..., 3] >= 0.5
        r, g, b = [float(px[..., k][sel].mean()) for k in range(3)]
        w, h = px.shape[1], px.shape[0]
        if b - r >= 40:
            kind = 'fxJet' if h > w else 'fxLines'
        elif (r + g + b) / 3 < 130:
            kind = 'fxRocks'
        else:
            kind = 'fxSmoke'
        out[kind].append(trim(px, org))
    for k in out:
        out[k].sort(key=lambda f: (f[1][1], f[1][0]) if k == 'fxLines' else (f[1][0], f[1][1]))
        log.append('%s: %d frames at %s, sizes %s' % (k, len(out[k]), [f[1] for f in out[k]],
                                                     [(f[0].shape[1], f[0].shape[0]) for f in out[k]]))
    return out


# ---------------------------------------------------------------- where each eagle frame's body is
REF = ('idle', 0)                 # the reference pose: idle 1, standing on its wheels, side on
TPL_TOP, TPL_LEFT = 0.45, 0.3     # the template: the reference eagle below this share of its height, right of this share
ANGLES = np.arange(-30, 31, 3.0)  # coarse search: tilt in degrees ...
SCALES = np.arange(0.66, 1.15, 0.05)   # ... and size against the reference


def jet_of(px):
    """The blue jet flame (and its glow) of a frame."""
    r, b = px[..., 0], px[..., 2]
    return (b - r >= 40) & (b >= 140) | ((px[..., 3] < 0.9) & (b - r >= 12))


def feats(px):
    """Matching features: colour on mid grey, jets and the faint fringe left out."""
    w = ((px[..., 3] >= 0.5) & ~jet_of(px)).astype(np.float32)
    return (px[..., :3] - 128) * w[..., None], w


def warp(img, ang, s, centre):
    """img (h, w, k) turned by ang degrees and scaled by s about centre, bilinear. Returns (out, f) with f(x, y) the
    forward map from img's pixel coords to out's."""
    t = np.deg2rad(ang)
    c, sn = np.cos(t), np.sin(t)
    h, w = img.shape[:2]
    cx, cy = centre
    corners = np.array([[0, 0], [w, 0], [0, h], [w, h]], np.float64) - (cx, cy)
    fx = s * (c * corners[:, 0] - sn * corners[:, 1])
    fy = s * (sn * corners[:, 0] + c * corners[:, 1])
    ox, oy = -np.floor(fx.min()), -np.floor(fy.min())
    W, H = int(np.ceil(fx.max() + ox)) + 1, int(np.ceil(fy.max() + oy)) + 1
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float64)
    u, v = (xx - ox) / s, (yy - oy) / s
    sx = c * u + sn * v + cx            # the inverse turn
    sy = -sn * u + c * v + cy
    x0, y0 = np.floor(sx).astype(int), np.floor(sy).astype(int)
    fxr, fyr = sx - x0, sy - y0
    out = np.zeros((H, W) + img.shape[2:], np.float32)
    for dy in (0, 1):
        for dx in (0, 1):
            xi, yi = x0 + dx, y0 + dy
            ok = (xi >= 0) & (xi < w) & (yi >= 0) & (yi < h)
            wt = (fxr if dx else 1 - fxr) * (fyr if dy else 1 - fyr) * ok
            val = img[np.clip(yi, 0, h - 1), np.clip(xi, 0, w - 1)]
            out += val * (wt[..., None] if img.ndim == 3 else wt)

    def f(x, y):
        X, Y = x - cx, y - cy
        return s * (c * X - sn * Y) + ox, s * (sn * X + c * Y) + oy
    return out, f


class Matcher:
    """Normalised cross-correlation of a masked template against a frame, through the FFT."""

    def __init__(self, px, pad):
        F, w = feats(px)
        F = np.pad(F, ((pad, pad), (pad, pad), (0, 0)))
        self.shape = F.shape[:2]
        self.FI = [np.fft.rfft2(F[..., c]) for c in range(3)]
        self.FI2 = [np.fft.rfft2(F[..., c] ** 2) for c in range(3)]

    def best(self, T, M):
        H, W = self.shape
        h, w = M.shape
        if h >= H or w >= W:
            return -1, (0, 0)
        n = M.sum()
        Tm = [(T[..., c] - (T[..., c] * M).sum() / n) * M for c in range(3)]
        FM = np.conj(np.fft.rfft2(M, (H, W)))
        num = 0
        var = 0
        tt = 0
        for c in range(3):
            FT = np.conj(np.fft.rfft2(Tm[c], (H, W)))
            num = num + np.fft.irfft2(self.FI[c] * FT, (H, W))
            s1 = np.fft.irfft2(self.FI[c] * FM, (H, W))
            s2 = np.fft.irfft2(self.FI2[c] * FM, (H, W))
            var = var + s2 - s1 * s1 / n
            tt += (Tm[c] ** 2).sum()
        ncc = num[:H - h + 1, :W - w + 1] / np.sqrt(np.maximum(var[:H - h + 1, :W - w + 1], 1e-3) * tt)
        k = int(np.argmax(ncc))
        dy, dx = divmod(k, ncc.shape[1])
        return float(ncc[dy, dx]), (dx, dy)


def half(px):
    """Half size (2x2 means of the premultiplied colour), for the coarse search."""
    h, w = px.shape[0] // 2 * 2, px.shape[1] // 2 * 2
    p = px[:h, :w].copy()
    p[..., :3] *= p[..., 3:]
    q = (p[0::2, 0::2] + p[1::2, 0::2] + p[0::2, 1::2] + p[1::2, 1::2]) / 4
    q[..., :3] /= np.maximum(q[..., 3:], 1e-3)
    return q


def register(rf, frames, log):
    """Each frame's pose against a reference frame rf: the template (rf's body below TPL_TOP of its height and right
    of TPL_LEFT of its width: the eagle's lower body, wheels and head, not the rider or the wing tips) is turned and
    scaled over a coarse grid at half size, then a fine one (1 deg, 0.01) round the best at full size, and slid over
    the frame (normalised cross-correlation of the colours on mid grey, jets left out). Returns per frame
    (to_frame, (score, angle, scale)), to_frame mapping rf's pixel coords to that frame's."""
    ys, xs = np.nonzero(rf['body'])
    bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    tpl_box = (int(bx0 + TPL_LEFT * (bx1 - bx0)), int(by0 + TPL_TOP * (by1 - by0)), int(bx1), int(by1))
    ref_px, ref_body = rf['px'], rf['body']
    x0, y0, x1, y1 = tpl_box
    ref = ref_px.copy()
    ref[~ref_body] = 0
    TPX = ref[y0:y1, x0:x1]
    out = []
    for name, px in frames:
        best = None
        for level in (2, 1):
            tp = half(TPX) if level == 2 else TPX
            fp = half(px) if level == 2 else px
            T, M = feats(tp)
            TM = np.dstack([T, M[..., None]])
            centre = (tp.shape[1] / 2, tp.shape[0] / 2)
            pad = max(tp.shape[:2]) // 4
            mt = Matcher(fp, pad)
            if level == 2:
                grid = [(a, s) for a in ANGLES for s in SCALES]
            else:
                a0, s0 = best[1], best[2]
                grid = [(a, s) for a in np.arange(a0 - 2, a0 + 2.01, 1.0) for s in np.arange(s0 - 0.03, s0 + 0.031, 0.01)]
                best = None
            for ang, s in grid:
                WT, f = warp(TM, ang, s, centre)
                sc, (dx, dy) = mt.best(WT[..., :3], WT[..., 3])
                if best is None or sc > best[0]:
                    best = (sc, ang, s, (dx, dy), f, pad)
        sc, ang, s, (dx, dy), f, pad = best

        def to_frame(x, y, f=f, dx=dx, dy=dy, pad=pad):
            u, v = f(x - x0, y - y0)
            return u + dx - pad, v + dy - pad
        out.append((to_frame, (sc, ang, s)))
    return out


# ---------------------------------------------------------------- anchors and scale
REF_WHEELS = ((1417, 162), (1461, 174))   # idle 1's rear and front wheel centres (sheet px), read off a 6x zoom, 5 px grid
WHEEL_WIN = 40     # px (reference size): the wheels lie this far either side of the wheelbase centre
ROW_REF = {'takeoff': 0, 'fly': 4, 'land': 7}   # each row's reference, side on: takeoff 1, fly 5, landing 8 (matched
#                       against idle 1); idle and mount frames are matched against idle 1 itself
GROUND = {'idle': range(4), 'mount': (2, 3)}   # frames standing on the ground (by index; mount 1 floats in its glow,
#                                                 whose flash is the ground); takeoff/land: found below
ROW_GROUND = {'takeoff': True, 'fly': False, 'land': True}
DUST_GROUND = 3    # px: takeoff and landing frames whose wheels come this near the row's lowest stand on the ground


def wheel_bottom(f, ax, scale):
    """The bottom edge of the wheels: the lowest black (tyre outline: dark and neutral, not the jet's navy rim) pixel
    of the body within WHEEL_WIN of ax."""
    px = f['px']
    black = f['body'] & (px[..., :3] @ LUMA < 60) & (px[..., :3].max(2) - px[..., :3].min(2) < 40) \
        & (px[..., 2] - px[..., 0] < 25)
    return lowest(black, ax - WHEEL_WIN * scale, ax + WHEEL_WIN * scale)


def body_of(px, core):
    """The eagle (or the player): the figure's own core piece, opaque, without its jet flame or glow."""
    return core & (px[..., 3] >= 0.5) & ~jet_of(px)


def lowest(body, x0=None, x1=None):
    """The bottom edge (row below the last) of a body mask, optionally only between columns x0 and x1."""
    m = body if x0 is None else body[:, max(int(x0), 0):max(int(x1), 0) + 1]
    rows = np.flatnonzero(m.any(1))
    return float(rows[-1] + 1) if rows.size else None


HELMET_ROWS = 12   # rows of the helmet's red, from its crown, that a circle is fitted to (above the facemask and shoulders)


def helmet_width(px):
    """The red helmet shell's width (outline and facemask left out, as the runner sheet measures it): the red piece
    holding the crown (the topmost red); a circle fitted (least squares, outliers dropped) to its crown and its left
    and right ends on its top HELMET_ROWS rows, each side only until something joins it (below its 4 top rows, an end
    jumping out by more than 3 px: a shoulder, a wing); the circle's diameter."""
    r, g, b, a = [px[..., i] * (255 if i == 3 else 1) for i in range(4)]
    m = (a >= 160) & (r - g >= 50) & (r - b >= 45)
    rows = np.flatnonzero(m.sum(1) >= 3)
    if not rows.size:
        return None
    top = rows[0]
    lab, n = label(m)
    area = np.bincount(lab.ravel(), minlength=n + 1)
    near = np.unique(lab[top:top + 5][lab[top:top + 5] > 0])
    comp = lab == max(near, key=lambda i: area[i])
    top = int(np.flatnonzero(comp.any(1))[0])
    pts = []
    left = right = None
    for y in range(top, min(top + HELMET_ROWS, px.shape[0])):
        xs = np.flatnonzero(comp[y])
        if not xs.size:
            break
        if left is not None and (left is False or (y - top >= 4 and left - xs.min() > 3)):
            left = False                     # a shoulder or wing joined on the left: no more left ends
        else:
            left = xs.min()
            pts.append((xs.min() - 0.5, y + 0.5))
        if right is not None and (right is False or (y - top >= 4 and xs.max() - right > 3)):
            right = False
        else:
            right = xs.max()
            pts.append((xs.max() + 0.5, y + 0.5))
    xs = np.flatnonzero(comp[top])
    pts.append(((xs.min() + xs.max() + 1) / 2.0, top))
    P = np.array(pts, float)
    keep = np.ones(len(P), bool)
    for _ in range(4):
        Q = P[keep]
        M = np.c_[2 * Q[:, 0], 2 * Q[:, 1], np.ones(len(Q))]
        sol = np.linalg.lstsq(M, (Q ** 2).sum(1), rcond=None)[0]
        x0, y0 = sol[0], sol[1]
        rad = np.sqrt(sol[2] + x0 * x0 + y0 * y0)
        res = np.abs(np.hypot(P[:, 0] - x0, P[:, 1] - y0) - rad)
        keep = res <= max(1.5, 2.5 * np.median(res[keep]))
    return float(2 * rad)


def feet_of(body):
    """A player standing: the bottom edge of his boots and the middle between his outer heel and toe (the leftmost and
    rightmost body pixels in his bottom 6 rows)."""
    yb = lowest(body)
    xs = np.flatnonzero(body[int(yb) - 6:int(yb)].any(0))
    return (xs[0] + xs[-1] + 1) / 2.0, yb


# ---------------------------------------------------------------- the build
ANIMS = {   # name: (panel, fps, loop)
    'mount': ('mount', 8, False),
    'idle': ('idle', 6, True),
    'takeoff': ('takeoff', 12, False),
    'fly': ('fly', 12, True),
    'land': ('land', 10, False),
}
FX = {'fxJet': (12, True), 'fxSmoke': (6, False), 'fxRocks': (1, False), 'fxLines': (1, False)}


def build(log):
    im = Image.open(SRC).convert('RGBA')
    rgb, alpha = key(im)
    alpha, lab, area, box, figs, panels = segment(im, rgb, alpha, log)
    frames = {}
    for p, groups in figs.items():
        fr = []
        for k, g in enumerate(groups):
            g = [g[0]] + [i for i in g[1:] if area[i] >= 6]      # specks of a pixel or two are left out
            px, org = cut(rgb, alpha, lab, box, g)
            core = lab[org[1]:org[1] + px.shape[0], org[0]:org[0] + px.shape[1]] == g[0]
            px = drop_shadow(px, log, '%s %d' % (p, k + 1))
            px2, org2 = trim(px, org)
            dx, dy = org2[0] - org[0], org2[1] - org[1]
            core = core[dy:dy + px2.shape[0], dx:dx + px2.shape[1]] & (px2[..., 3] >= VISIBLE)
            fr.append({'name': '%s %d' % (p, k + 1), 'px': px2, 'org': org2, 'body': body_of(px2, core)})
        frames[p] = fr
    # where each eagle's body is: every frame matched against its row's reference, each reference against idle 1
    ref = frames[REF[0]][REF[1]]
    ref['ax'] = (REF_WHEELS[0][0] + REF_WHEELS[1][0]) / 2 - ref['org'][0]
    ref['ay'] = wheel_bottom(ref, ref['ax'], 1.0)
    ref['pose'] = (1.0, 0.0, 1.0)
    log.append('idle 1 (the reference): wheelbase centre %.1f (sheet %.1f), wheels\' bottom %.1f (sheet %.1f)'
               % (ref['ax'], ref['ax'] + ref['org'][0], ref['ay'], ref['ay'] + ref['org'][1]))
    row_refs = [frames[p][k] for p, k in ROW_REF.items()]
    direct = [f for f in frames['mount'] if f['name'] != 'mount 2'] + frames['idle'][1:] + row_refs
    for f, (to_frame, info) in zip(direct, register(ref, [(f['name'], f['px']) for f in direct], log)):
        f['ax'], f['ay'] = to_frame(ref['ax'], ref['ay'])
        f['pose'] = info
    for p, k in ROW_REF.items():
        f = frames[p][k]
        log.append('%s (reference for its row): matched anchor %.1f, %.1f; its own wheels\' bottom %.1f'
                   % (f['name'], f['ax'], f['ay'], wheel_bottom(f, f['ax'], f['pose'][2])))
    for p, k in ROW_REF.items():
        rf = frames[p][k]
        rest = [f for f in frames[p] if f is not rf]
        for f, (to_frame, info) in zip(rest, register(rf, [(f['name'], f['px']) for f in rest], log)):
            f['ax'], f['ay'] = to_frame(rf['ax'], rf['ay'])
            f['pose'] = (info[0], info[1] + rf['pose'][1], info[2] * rf['pose'][2])
    # on the ground: the anchor goes onto the wheels' (or boots') own bottom
    for p in ANIMS:
        on_ground = GROUND.get(p)
        if p in ROW_REF:            # takeoff, landing: the frames whose wheels are as low as the row's lowest
            on_ground = []
            if ROW_GROUND[p]:
                wys = [(wheel_bottom(f, f['ax'], f['pose'][2]) or -999) + f['org'][1] for f in frames[p]]
                on_ground = [k for k, w in enumerate(wys) if w >= max(wys) - DUST_GROUND]
        for k in on_ground:
            f = frames[p][k]
            if f['name'] in ('mount 3', 'mount 4'):
                y = lowest(f['body'])        # crouched among the player's boots: the boots are on the ground
            else:
                y = wheel_bottom(f, f['ax'], f['pose'][2])
            log.append('%s on the ground: anchor y %.1f -> %.1f' % (f['name'], f['ay'], y))
            f['ay'] = y
    for p in ANIMS:
        for f in frames[p]:
            if 'pose' in f:
                log.append('%s: anchor %.1f, %.1f (sheet %.1f, %.1f), match %.3f at %+.0f deg, scale %.2f'
                           % (f['name'], f['ax'], f['ay'], f['ax'] + f['org'][0], f['ay'] + f['org'][1], *f['pose']))
    # the player on foot (mount 2): the middle of his boots, their bottom
    m2 = frames['mount'][1]
    m2['ax'], m2['ay'] = feet_of(m2['body'])
    log.append('mount 2 (the player alone): boots centre %.1f, bottom %.1f' % (m2['ax'], m2['ay']))
    # sizes: each frame's eagle against idle 1's (the match's scale), a loop's the median of its frames (the artist
    # meant one size; the match wobbles a percent or two), a row that changes size (takeoff shrinking as it climbs
    # away, landing growing) smoothed 1-2-1 along the row
    for p in ANIMS:
        raw = [f['pose'][2] if 'pose' in f else None for f in frames[p]]
        known = [r for r in raw if r is not None]
        if ANIMS[p][2]:
            sz = [float(np.median(known))] * len(raw)
        else:
            fill = [r if r is not None else float(np.median(known)) for r in raw]
            sz = [(fill[max(i - 1, 0)] + 2 * fill[i] + fill[min(i + 1, len(fill) - 1)]) / 4 for i in range(len(fill))]
        for f, r, v in zip(frames[p], raw, sz):
            f['s'] = v if r is not None else None
    # helmet: every frame with the rider, each brought to idle 1's size (its width over its s)
    per = {p: [(w, f) for f in frames[p] if f['name'] != 'mount 1' for w in [helmet_width(f['px'])] if w]
           for p in ANIMS}
    norm = [w / f['s'] for ws in per.values() for w, f in ws if f['s']]
    helmet = float(np.median(norm))
    # the player alone (mount 2): his helmet against the rider's in the frames he climbs on in (mount 3-6)
    m2['s'] = helmet_width(m2['px']) / float(np.median([w / f['s'] for w, f in per['mount'] if f is not m2]))
    log.append('helmet: median %.1f px at idle 1\'s size over %d frames (%.1f-%.1f); as drawn by animation %s' % (
        helmet, len(norm), min(norm), max(norm),
        ', '.join('%s %s' % (p, '/'.join('%.0f' % w for w, _ in ws)) for p, ws in per.items())))
    log.append('sizes (s): %s' % '; '.join('%s %s' % (p, ' '.join('%.3f' % f['s'] for f in frames[p])) for p in ANIMS))
    # effects
    fx = fx_pieces(rgb, alpha, panels['fx'], log)
    for kind, items in fx.items():
        fr = []
        for k, (px, org) in enumerate(items):
            a = px[..., 3]
            if kind == 'fxJet':      # the flame hangs from its top: the anchor is the top centre, where the nozzle is
                rows = np.flatnonzero((a >= 0.5).any(1))
                y0 = rows[0]
                band = a[y0:y0 + 6]
                xs = np.arange(a.shape[1])
                ax, ay = float((band.sum(0) * xs).sum() / band.sum()) + 0.5, float(y0)
            else:                    # the rest: the alpha-weighted centre
                yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
                ax, ay = float((a * xx).sum() / a.sum()) + 0.5, float((a * yy).sum() / a.sum()) + 0.5
            fr.append({'name': '%s %d' % (kind, k + 1), 'px': px, 'org': org, 'ax': ax, 'ay': ay})
        frames[kind] = fr
    return frames, helmet


def pack(items, width=2048):
    """Shelf packing, tallest first, PAD px of transparency round each frame. Returns (atlas size, positions)."""
    order = sorted(range(len(items)), key=lambda i: (-items[i].shape[0], -items[i].shape[1]))
    pos = [None] * len(items)
    x = y = PAD
    shelf = 0
    used = 0
    for i in order:
        h, w = items[i].shape[:2]
        if x + w + PAD > width:
            x, y = PAD, y + shelf + 2 * PAD
            shelf = 0
        pos[i] = (x, y)
        x += w + 2 * PAD
        shelf = max(shelf, h)
        used = max(used, x)
    return (used - PAD, y + shelf + PAD), pos


def to_u8(px):
    a = np.clip(np.round(px[..., 3] * 255), 0, 255)
    c = np.where(a[..., None] > 0, np.clip(np.round(px[..., :3]), 0, 255), 0)
    return np.dstack([c, a]).astype(np.uint8)


def write(frames, helmet, log):
    names = list(ANIMS) + list(FX)
    flat = [(n, f) for n in names for f in frames[n]]
    imgs = [to_u8(f['px']) for _, f in flat]
    (W, H), pos = pack(imgs)
    atlas = np.zeros((H, W, 4), np.uint8)
    for (x, y), img in zip(pos, imgs):
        atlas[y:y + img.shape[0], x:x + img.shape[1]] = img
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / ('%s-v%d.webp' % (NAME, VERSION))
    Image.fromarray(atlas).save(path, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    if path.stat().st_size > 1.5e6:
        Image.fromarray(atlas).save(path, 'WEBP', quality=90, method=6, exact=True)
    log.append('atlas %dx%d, %s, %d bytes' % (W, H, path.name, path.stat().st_size))
    meta = {'sheet': NAME, 'image': 'img/blitz/sprites/%s' % path.name, 'helmet': round(helmet, 1), 'anims': {}}
    k = 0
    for n in names:
        fps, loop = (ANIMS[n][1], ANIMS[n][2]) if n in ANIMS else FX[n]
        out = []
        for f in frames[n]:
            x, y = pos[k]
            h, w = imgs[k].shape[:2]
            fr = {'x': x, 'y': y, 'w': w, 'h': h, 'ax': round(float(f['ax']), 1), 'ay': round(float(f['ay']), 1)}
            if f.get('s'):
                fr['s'] = round(float(f['s']), 3)
            out.append(fr)
            k += 1
        meta['anims'][n] = {'fps': fps, 'loop': loop, 'frames': out}
    (OUT / ('%s-v%d.json' % (NAME, VERSION))).write_text(json.dumps(meta, separators=(',', ':')))
    return atlas, pos, imgs


# ---------------------------------------------------------------- previews
def checker(w, h, s=8):
    yy, xx = np.mgrid[0:h, 0:w]
    v = np.where(((yy // s) + (xx // s)) % 2 == 0, 205, 150).astype(np.uint8)
    return Image.fromarray(np.dstack([v, v, v, np.full_like(v, 255)]))


def cross(d, x, y, col=(0, 255, 255, 255), r=6):
    d.line([(x - r, y), (x + r, y)], fill=col)
    d.line([(x, y - r), (x, y + r)], fill=col)


def as_drawn(f):
    """A frame as the game draws it, brought to idle 1's size (scaled by 1 / s about its anchor, premultiplied so no
    fringe comes in). Returns (PIL RGBA image, ax, ay)."""
    im = Image.fromarray(to_u8(f['px']))
    k = 1 / f['s'] if f.get('s') else 1.0
    if abs(k - 1) < 1e-3:
        return im, f['ax'], f['ay']
    w, h = max(1, int(round(im.width * k))), max(1, int(round(im.height * k)))
    im = im.convert('RGBa').resize((w, h), Image.BICUBIC).convert('RGBA')
    return im, f['ax'] * w / f['px'].shape[1], f['ay'] * h / f['px'].shape[0]


def previews(frames, outdir, log):
    """Per animation a strip on the anchors (crosshair) over a checkerboard, mid grey and sunset orange, and an onion
    skin (every frame at 25% on its anchor), each frame as the game draws it (brought to idle 1's size by its s);
    and sizes.png: the frames where one animation hands over to the next, side by side on one ground line."""
    from PIL import ImageDraw
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    for n in list(ANIMS) + list(FX):
        drawn = [as_drawn(f) for f in frames[n]]
        imgs = [d[0] for d in drawn]
        axs = [d[1] for d in drawn]
        ays = [d[2] for d in drawn]
        L = max(axs)
        R = max(i.width - x for i, x in zip(imgs, axs))
        U = max(ays)
        D = max(i.height - y for i, y in zip(imgs, ays))
        cw, ch = int(np.ceil(L + R)) + 16, int(np.ceil(U + D)) + 16
        rows = []
        for bg in ('checker', (128, 128, 128, 255), (240, 138, 75, 255)):
            strip = checker(cw * len(imgs), ch) if bg == 'checker' else Image.new('RGBA', (cw * len(imgs), ch), bg)
            d = ImageDraw.Draw(strip)
            for k, (i, ax, ay) in enumerate(drawn):
                strip.alpha_composite(i, (int(round(k * cw + 8 + L - ax)), int(round(8 + U - ay))))
                cross(d, k * cw + 8 + L, 8 + U)
                d.line([(k * cw, 0), (k * cw, ch)], fill=(255, 255, 255, 80))
            rows.append(strip)
        sheet = Image.new('RGBA', (rows[0].width, sum(r.height for r in rows)))
        y = 0
        for r in rows:
            sheet.paste(r, (0, y))
            y += r.height
        sheet.save(outdir / ('%s-strip.png' % n))
        onion = Image.new('RGBA', (cw, ch), (128, 128, 128, 255))
        for i, ax, ay in drawn:
            a = np.array(i)
            a[..., 3] = (a[..., 3].astype(np.float32) * 0.25).astype(np.uint8)
            layer = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
            layer.paste(Image.fromarray(a), (int(round(8 + L - ax)), int(round(8 + U - ay))))
            onion.alpha_composite(layer)
        cross(ImageDraw.Draw(onion), 8 + L, 8 + U, (255, 0, 0, 255), 10)
        onion = onion.resize((cw * 2, ch * 2), Image.NEAREST)
        onion.save(outdir / ('%s-onion.png' % n))
    # hand-overs: mount's last, idle's first and last, takeoff's first and last, fly's first, land's first and last
    picks = [('mount', -1), ('idle', 0), ('idle', -1), ('takeoff', 0), ('takeoff', -1), ('fly', 0), ('land', 0),
             ('land', -1), ('idle', 0)]
    drawn = [as_drawn(frames[n][k]) for n, k in picks]
    U = max(d[2] for d in drawn)
    D = max(d[0].height - d[2] for d in drawn)
    W = sum(d[0].width for d in drawn) + 12 * (len(drawn) + 1)
    out = Image.new('RGBA', (W, int(U + D) + 24), (128, 128, 128, 255))
    d = ImageDraw.Draw(out)
    x = 12
    for i, ax, ay in drawn:
        out.alpha_composite(i, (int(round(x)), int(round(12 + U - ay))))
        cross(d, x + ax, 12 + U)
        x += i.width + 12
    d.line([(0, 12 + U), (W, 12 + U)], fill=(255, 255, 0, 160))
    out.save(outdir / 'sizes.png')
    log.append('previews in %s' % outdir)


def main():
    log = []
    outdir = None
    for a in sys.argv[1:]:
        if a.startswith('--previews='):
            outdir = a.split('=', 1)[1]
    frames, helmet = build(log)
    write(frames, helmet, log)
    if outdir:
        previews(frames, outdir, log)
    print('\n'.join(log))


if __name__ == '__main__':
    main()
