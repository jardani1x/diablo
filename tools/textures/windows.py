"""One picture per skill, plus small ones for phials, shrines, ailments and menus.
   python3 tools/textures/windows.py [only,ids] [--glass] [--sheet out.png]
writes public/ui/seal.webp and src/ui/seal.json: struck metal, for the browser game. --glass writes gba/art/glass.webp and .json: stained glass, for the handheld."""

import json, math, sys, os
from multiprocessing import Pool

sys.path.insert(0, os.path.dirname(__file__))
from glass import Win, W, H, WET, pts, spline
from objects import *
from PIL import Image

P = dict(
    TEAL='1f6f78 2b8f92 175560 3aa7a0 14424f',
    SEA='1d4f86 2a6fa8 153a68 3b8cc0 1a6a8c',
    OLIVE='5d6a2c 7d8a3a 46521f a08a34 38552f',
    EMBER='7a1f1a a83220 5a1426 c8562a 6e2148',
    ICE='1d4a86 2f74b4 4f9ccc 17386c 7ab8da',
    VIOLET='3b2a78 543a9c 2a1d5a 7156bc 3a4aa0',
    BLOOD='7d1a1c 9c2a22 5c1418 b84a2c 6a2a2a',
    OCHRE='9a6a24 b98634 74491a c89a48 8a5030',
    SLATE='4a5560 5f6c78 38424c 76838c 54504c',
    ROYAL='1d3a8a 2a52b0 152a66 3c6ac4 233f7c',
    RUBY='8a1a2c a82a3a 64122a bc4434 7a2050',
    SKY='3a7ac0 5a9cd4 2a5ca0 8cc0e0 4a88b8',
    RUST='7a4a22 9a6430 5a3418 5e6a2c 8a3a20',
    MOSS='2a5a30 3a7a3c 1c4226 5a8a3a 24504a',
    STORMY='3a5a70 4c7488 2c4454 6a8e9c 46587c',
    PLUM='6a1f52 8a2e6a 4c163e a3407c 5a2a6a',
    INDIGO='241f52 332c70 1a173c 463c8c 2a3a6a',
    PITCH='8a3a18 a8521e 5e2414 6a2448 c07028',
)
P = {k: v.split() for k, v in P.items()}
sin = lambda d: math.sin(math.radians(d))
cos = lambda d: math.cos(math.radians(d))
D = {}


def win(*ids):
    def f(fn):
        for i in ids:
            D[i] = fn
        return fn

    return f


def fan(w, draw, angs, d, k, y0=1.2):
    for a in angs:
        w.at(sin(a) * d, y0 - cos(a) * d, k, a)
        draw(w)
    w.at()


def arcs(w, x, y, r0, a0, a1, c, n=2, dr=0.16, k=0.06):
    w.at(x, y)
    rings(w, c, n, r0, dr, k, a0, a1)
    w.at()


def land(w, c, y=0.75, bump=0.08, c2=None):
    w.at()
    w.poly(
        [
            (-1.2, y + bump),
            (-0.5, y),
            (0, y - bump * 0.4),
            (0.5, y + bump * 0.3),
            (1.2, y - bump * 0.3),
            (1.2, 1.4),
            (-1.2, 1.4),
        ],
        c,
    )
    c2 and w.poly([(-1.2, y + 0.34), (0, y + 0.24), (1.2, y + 0.36), (1.2, 1.4), (-1.2, 1.4)], c2)


def zig(w, p, k, c, glow=1.2, t=0.35):
    return w.line(p, k, c, 0, t, glow)


# ---------------------------------------------------------------- amazon
@win('splitshot')
def _(w):
    w.ground('rays', P['TEAL'], (0, 1.2), 22)
    fan(w, arrow, (-36, -18, 18, 36, 0), 1.24, 0.66)


@win('coalshaft')
def _(w):
    w.ground('shards', P['EMBER'] + P['TEAL'][:2], n=11)
    w.at(-0.2, 0.3, 0.92, 32)
    arrow(w)
    w.at(0.3, -0.42, 0.66, 14)
    flame(w)
    w.at()


@win('gullwing')
def _(w):
    w.ground('waves', P['TEAL'] + P['SEA'][:2], n=9)
    w.at(0, 0.2, 0.9)
    arrow(w)
    w.at(0, 0.02, 0.92)
    gull(w)
    w.at(0.5, -0.72, 0.22, -10)
    gull(w)
    w.at(-0.52, 0.84, 0.2, 8)
    gull(w)


@win('stitch')
def _(w):
    w.ground('lattice', P['TEAL'], n=8)
    [(w.at(-0.66 + i * 0.44, 0.1 + (0.24 if i % 2 else -0.2), 0.62), arrow(w)) for i in range(4)]
    w.at()
    w.line('-.95,.72 -.66,.32 -.44,.7 -.22,.5 .0,.28 .22,.34 .44,.72 .66,.62 .95,.3', 0.055, 'f0d9a0', 6, glow=0.6)


@win('blackrain')
def _(w):
    w.ground('stones', P['INDIGO'] + P['VIOLET'][:1], n=9)
    [
        (w.at(x, y, k, 186), arrow(w, '6b5a50', 'cdd6e2', '8a7a90'))
        for x, y, k in ((-0.6, 0.24, 0.52), (0.62, 0.1, 0.5), (-0.24, 0.72, 0.5), (0.3, 0.62, 0.56), (0.02, 0.0, 0.5))
    ]
    w.at(0, -0.72, 0.98)
    cloud(w, '4a4668', '6f6a92')
    land(w, '1c1830', 1.12)


@win('gore')
def _(w):
    w.ground('shards', P['BLOOD'] + P['SEA'][:2], n=12)
    w.at(-0.02, 0.02, 0.98, 38)
    spear(w)
    w.at(0.5, 0.46, 0.44)
    drop(w, 'c4241f')
    w.at(0.12, 0.84, 0.27)
    drop(w, 'c4241f')
    w.at()


@win('stormcast')
def _(w):
    w.ground('rays', P['SEA'], (-1.1, 1.1), 26)
    w.at(-0.55, -0.42, 0.5, 48)
    bolt(w, 'dff4ff', '7fc4f0')
    w.at(0.58, 0.62, 0.5, 48)
    bolt(w, 'dff4ff', '7fc4f0')
    w.at(0.02, 0.06, 1.08, 46)
    spear(w, 'eaf4fa', '8a5c34', '8fe0f0')
    w.at()


@win('vault')
def _(w):
    w.ground('rays', P['SKY'][:3] + P['SEA'], (0.5, 1.3), 20)
    w.line('-.98,.86 -.8,.3 -.44,-.2', 0.1, 'dff0f4', 6, 0.2, 0.6)
    w.at(0.06, -0.1, 1.02, 4)
    leaper(w)
    land(w, '1a3f5c', 0.96, 0.08, '122c44')


@win('undertow')
def _(w):
    w.ground('waves', P['SEA'], n=10)
    [
        w.line(
            [
                (cos(a) * (0.98 - i * 0.22) * 1.0, 0.16 + sin(a) * (0.98 - i * 0.22) * 0.86)
                for a in range(150 - i * 24, 420 - i * 16, 12)
            ],
            0.13 - i * 0.015,
            c,
            0,
            0.4,
            0.5,
        )
        for i, c in enumerate(('8fd4e8', '4fa6cc', 'd6f2f6'))
    ]
    w.at(-0.06, 0.34, 0.74, 76)
    spear(w)
    w.at()


@win('thunderhead')
def _(w):
    w.ground('stones', P['STORMY'] + P['SEA'][:2], n=8)
    w.at(0, 0.34, 0.92)
    bolt(w, 'fff6c8', 'ffcf5c')
    w.at(-0.6, 0.42, 0.5)
    bolt(w)
    w.at(0.62, 0.5, 0.46)
    bolt(w)
    w.at(0, -0.6, 1.02)
    cloud(w, '5b6b88', '94a8bc')
    w.at()


@win('keeneye')
def _(w):
    w.ground('rays', P['OLIVE'], (0, 0), 20)
    w.at(0, 0.02, 0.9)
    eye(w, i='d8a024')
    w.at()
    [
        w.poly(
            [
                (cos(a - 5) * 1.0, sin(a - 5) * 0.92),
                (cos(a) * 0.72, sin(a) * 0.66),
                (cos(a + 5) * 1.0, sin(a + 5) * 0.92),
            ],
            'ffd257',
            glow=0.9,
        )
        for a in (230, 270, 310, 50, 90, 130)
    ]


@win('strawsister')
def _(w):
    w.ground('lattice', P['OLIVE'] + P['TEAL'][:1], n=7)
    w.at(0, 0.08, 0.92, 5)
    doll(w)
    w.at()


@win('saltwalker')
def _(w):
    w.ground('waves', P['TEAL'] + P['OLIVE'][:1], n=8)
    w.at(-0.32, 0.2, 0.66, -12)
    foot(w)
    w.at(0.34, -0.18, 0.66, 12)
    foot(w)
    w.at()


@win('erne')
def _(w):
    w.ground('rays', ['c08a2a', 'd8a63c', '8a7a30', '5d6a2c', 'a86a24'], (0, 0.0), 18)
    w.at(0, 0.05, 0.95, 0)
    eagle(w, '6f4a30')
    w.at()


@win('through')
def _(w):
    w.ground('shards', P['OLIVE'], n=11)
    w.at(0, 0.06, 0.98, 90)
    arrow(w)
    w.at(-0.34, 0.02, 0.46)
    skull(w)
    w.at(0.3, 0.02, 0.46)
    skull(w)
    w.at()


# ---------------------------------------------------------------- sorcerer
@win('cinderbolt')
def _(w):
    w.ground('rays', P['EMBER'] + P['VIOLET'][:1], (0.45, 0.5), 18)
    w.at(0.0, 0.0, 1.02, -42)
    flame(w)
    w.at()
    w.ell(0.3, 0.36, 0.3, 0.3, '3a1418')
    w.ell(0.3, 0.36, 0.19, 0.19, 'ff7a2a', glow=1.3)


@win('candlewall')
def _(w):
    w.ground('stones', P['EMBER'] + P['VIOLET'][:2], n=8)
    [
        (w.at(x, y, k), candle(w, h=1.4))
        for x, y, k in ((-0.68, 0.26, 0.8), (0.68, 0.26, 0.8), (-0.23, 0.1, 0.95), (0.24, 0.1, 0.95))
    ]
    w.at()


@win('furnacebreath')
def _(w):
    w.ground('rays', P['EMBER'], (0, -0.4), 16)
    w.at(0, 0.42, 0.86, 180)
    flame(w)
    w.at(0, -0.46, 0.82)
    mouth(w, '6a2a1e', 'ff8a2a')
    w.at()


@win('bankedcoals')
def _(w):
    w.ground('stones', P['EMBER'], n=9)
    w.at(0, 0.02, 0.62)
    flame(w)
    w.at()
    [
        w.poly(
            [
                (
                    x + cos(a + q) * r * (1 + 0.18 * sin(a * 3 + x * 90)),
                    y + sin(a + q) * r * 0.8 * (1 + 0.18 * cos(a * 2 + y * 90)),
                )
                for a in range(0, 360, 40)
            ],
            c,
            0,
            g,
        )
        for x, y, r, c, q, g in (
            (-0.7, 0.62, 0.34, '3a1a1c', 10, 0.0),
            (0.7, 0.62, 0.34, '4a1c1a', 30, 0),
            (-0.36, 0.5, 0.34, 'e8501c', 0, 0.7),
            (0.38, 0.5, 0.34, 'c8361a', 20, 0.4),
            (0, 0.56, 0.36, 'ff9a2e', 5, 1.1),
            (-0.56, 0.96, 0.36, '5a201c', 40, 0.1),
            (0.54, 0.98, 0.36, '2e1618', 12, 0),
            (0, 0.98, 0.38, '7a2418', 0, 0.3),
        )
    ]
    w.draw('-.2,.5 0,.62 .16,.5', 0.04)
    w.draw('-.5,.42 -.36,.56 -.24,.44', 0.035)
    w.draw('.26,.44 .4,.56 .54,.44', 0.035)


@win('fallennoon')
def _(w):
    w.ground('rays', P['EMBER'] + ['c8862a'], (0.12, 0.1), 20)
    [
        w.poly([(x, -1.4), (x + 0.16, -1.4), (x2 + 0.06, y)], 'ff9a3a', glow=0.6)
        for x, x2, y in ((-0.75, -0.2, -0.2), (-0.42, 0.05, -0.4), (-0.1, 0.32, -0.3))
    ]
    w.at(0.12, 0.12, 0.8)
    sun(w)
    land(w, '2a0f16', 0.98, 0.1)
    w.draw('-.5,1.2 -.1,1.02 .12,.86 .3,1.04 .7,1.2', 0.05)


@win('rimeshard')
def _(w):
    w.ground('shards', P['ICE'], n=13)
    w.at(-0.02, 0.0, 1.02, 40)
    shard(w)
    w.at(-0.52, -0.44, 0.42, 34)
    shard(w)
    w.at(0.56, 0.56, 0.42, 46)
    shard(w)
    w.at()


@win('winterring')
def _(w):
    w.ground('rings', P['ICE'], n=9)
    w.at(0, 0.02, 0.62)
    snow(w)
    w.at()
    rings(w, 'e6f6ff', 1, 0.84, 0, 0.09, g=0.9)
    [
        w.poly(
            [
                (cos(a - 9) * 0.84, 0.0 + sin(a - 9) * 0.84),
                (cos(a) * 1.16, sin(a) * 1.16),
                (cos(a + 9) * 0.84, sin(a + 9) * 0.84),
            ],
            'bfe4f8',
            glow=0.6,
        )
        for a in range(15, 375, 45)
    ]


@win('coatofrime')
def _(w):
    w.ground('lattice', P['ICE'], n=7)
    w.at(0, 0.1, 0.88)
    coat(w)
    w.at(0, 0.42, 0.3)
    snow(w, 'ffffff', 0.13)
    w.at()


@win('hoarlantern')
def _(w):
    w.ground('rays', P['ICE'], (0, 0.1), 16)
    w.at(0, 0.06, 0.84)
    lantern(w, 'bfe8ff', '6a7f94')
    w.at(0, 0.12, 0.27)
    snow(w, 'ffffff', 0.15)
    [
        (w.at(x, y, 0.26, a), shard(w))
        for x, y, a in ((-0.8, -0.2, -60), (0.8, -0.2, 60), (-0.78, 0.7, -120), (0.78, 0.7, 120))
    ]
    w.at()


@win('longwinter')
def _(w):
    w.ground('waves', P['ICE'], n=8)
    w.at(0, -0.18, 0.72)
    snow(w)
    w.at()
    [
        w.ell(x, y, r, r, 'eef8ff', glow=0.8)
        for x, y, r in (
            (-0.78, 0.42, 0.08),
            (0.76, 0.3, 0.07),
            (-0.7, -0.78, 0.07),
            (0.7, -0.8, 0.08),
            (-0.86, -0.2, 0.06),
            (0.88, -0.3, 0.06),
            (-0.42, 0.66, 0.06),
            (0.1, -1.02, 0.06),
        )
    ]
    land(w, 'c4def0', 0.78, 0.1, 'eaf6ff')
    w.at()
    i = w.line('.36,1.0 .34,.5', 0.07, '22344e')
    w.line('.34,.66 .2,.44', 0.05, '22344e', same=i)
    w.line('.35,.6 .52,.36', 0.05, '22344e', same=i)


@win('static')
def _(w):
    w.ground('shards', P['VIOLET'], n=12)
    [
        (zig(w, p, 0.085, c), w.at(x, y, 0.24), star(w, 'f4ecff', 6), w.at())
        for p, c, x, y in (
            ('-1.1,.66 -.7,.36 -.55,.62 -.2,.4', 'c4b4ff', -0.12, 0.38),
            ('.0,1.1 .24,.78 .06,.6 .5,.34', 'a894ff', 0.56, 0.3),
            ('-.3,-.1 0,-.36 -.12,-.5 .28,-.76', 'dcd0ff', 0.32, -0.8),
            ('-1.1,-.3 -.8,-.5 -.76,-.3 -.5,-.5', 'a894ff', -0.46, -0.52),
        )
    ]


@win('forkedtongue')
def _(w):
    w.ground('rays', P['VIOLET'], (0, -1.1), 16)
    i = zig(w, '0,-1.25 .2,-.74 -.14,-.42 .08,.02', 0.17, 'd8ccff', 1.3, 0.8)
    [
        w.line(p, 0.13, 'd8ccff', 0, 0.12, 1.3, i)
        for p in ('.08,.02 -.2,.3 -.16,.54 -.5,.94', '.08,.02 .34,.26 .24,.56 .56,.98')
    ]
    w.at(0, 0.02, 0.26)
    star(w, 'ffffff', 6)
    w.at()


@win('skip')
def _(w):
    w.ground('rings', P['VIOLET'], (-0.45, 0.6), 9)
    w.at(-0.46, 0.54, 0.52, 20)
    foot(w, '6a5aa8')
    w.at(0.48, -0.5, 0.56, 20)
    foot(w, 'f0dcc0')
    w.at(0.02, 0.04, 0.62, 42)
    bolt(w)
    w.at()


@win('stormglass')
def _(w):
    w.ground('lattice', P['VIOLET'] + P['INDIGO'][:2], n=7)
    w.at(0, 0.1, 0.84)
    bottle(w, '7f9ad8')
    w.at(0, 0.36, 0.46)
    bolt(w, 'ffffff', 'e0d4ff')
    w.at()


@win('stormcrown')
def _(w):
    w.ground('rays', P['VIOLET'], (0, 0.5), 18)
    [
        (w.at(x, y, k, a), bolt(w))
        for x, y, k, a in ((-0.52, -0.5, 0.46, 160), (0, -0.66, 0.5, 180), (0.52, -0.5, 0.46, 200))
    ]
    w.at(0, 0.4, 0.86)
    crown(w)
    w.at()


# ---------------------------------------------------------------- barbarian
@win('cleave')
def _(w):
    w.ground('rays', P['BLOOD'], (-0.3, 0.9), 16)
    w.line([(-0.3 + cos(a) * 1.12, 0.62 + sin(a) * 1.3) for a in range(200, 350, 8)], 0.22, 'f0c8a0', 0, 0.2, 0.7)
    w.at(0.06, 0.16, 0.9, 34)
    axe(w, two=False)
    w.at()


@win('felldrop')
def _(w):
    w.ground('rays', P['BLOOD'] + P['OCHRE'][:1], (0, 0.9), 20)
    w.at(0, 0.8, 0.6)
    star(w, 'ffd080', 9, g=0.9)
    w.at(0, -0.06, 0.92, 180)
    axe(w)
    land(w, '3a1614', 1.0, 0.1)


@win('redhanded')
def _(w):
    w.ground('shards', P['OCHRE'], n=10)
    w.at(0, 0.06, 0.98)
    hand(w, 'b3201e')
    w.at(0.62, 0.72, 0.26)
    drop(w)
    w.at(-0.62, 0.82, 0.2)
    drop(w)
    w.at()


@win('threshing')
def _(w):
    w.ground('spiral', P['BLOOD'] + P['OCHRE'][:2])
    w.at(0, 0.02, 0.98, 12)
    wheel(w, 'd5dde6', 4)
    w.at()


@win('worldsplitter')
def _(w):
    w.ground('stones', P['BLOOD'] + P['SLATE'][:2], n=9)
    w.at(0, -0.42, 0.7, 180)
    axe(w)
    w.at()
    w.poly('-1.2,.42 -.16,.34 -.3,.62 -.1,.84 -.24,1.4 -1.2,1.4', '4a3a36')
    w.poly('1.2,.42 .16,.34 .1,.6 .3,.8 .2,1.4 1.2,1.4', '5a4640')
    w.poly('-.16,.34 .16,.34 .1,.6 .3,.8 .2,1.4 -.24,1.4 -.1,.84 -.3,.62', 'ff9a3a', glow=1.3)


@win('howl')
def _(w):
    w.ground('rings', P['OCHRE'], (0, 0.3), 11)
    [arcs(w, 0, 0.32, r, 205, 335, 'ffe2a0', 1, 0, 0.075) for r in (0.78, 1.02, 1.26)]
    w.at(0, 0.32, 0.72)
    mouth(w)
    w.at()


@win('gravesong')
def _(w):
    w.ground('rays', P['OCHRE'] + P['SLATE'][:1], (0.6, -0.7), 16)
    w.at(-0.06, 0.1, 0.94)
    horn(w)
    [arcs(w, 0.5, -0.6, r, 285, 365, 'ffe9b8', 1, 0, 0.07) for r in (0.34, 0.54)]
    land(w, '4a2c18', 1.02)


@win('thunderthroat')
def _(w):
    w.ground('rays', P['OCHRE'], (0, 0), 18)
    [
        (w.at(x, y, 0.46, a), bolt(w, 'fff2c0', 'ffc040'))
        for x, y, a in ((-0.66, -0.6, -40), (0.66, -0.6, 40), (-0.62, 0.8, 215), (0.62, 0.8, 145))
    ]
    w.at(0, 0.06, 0.78)
    mouth(w, '8a3a20')
    w.at()


@win('bloodtoll')
def _(w):
    w.ground('rings', P['BLOOD'] + P['OCHRE'][:2], n=9)
    w.at(0, -0.08, 0.84)
    bell(w, 'a8281f', 'e86a50')
    w.at(0, 0.9, 0.32)
    drop(w, 'd8301f')
    w.at()


@win('callkin')
def _(w):
    w.ground('rays', P['SLATE'] + P['OCHRE'][:2], (0, -0.5), 16)
    w.at(-0.52, 0.3, 0.74)
    granny(w, '5a6a80', 'b8ccd8')
    w.at(0.52, 0.3, 0.74)
    granny(w, '5a6a80', 'b8ccd8')
    w.at(0, 0.12, 0.98)
    granny(w)
    w.at()


@win('ironhide')
def _(w):
    w.ground('stones', P['SLATE'], n=8)
    w.at(0, -0.02, 0.92)
    heart(w, '8a96a2', 'c8d2dc')
    w.draw('-.4,-.3 .3,.36', 0.06)
    [w.draw([(x - 0.1, x * 0.94 + 0.14), (x + 0.1, x * 0.94 - 0.06)], 0.05) for x in (-0.3, -0.1, 0.1, 0.26)]
    w.at()


@win('weaponcraft')
def _(w):
    w.ground('lattice', P['SLATE'] + P['BLOOD'][:1], n=7)
    w.at(0.0, 0.04, 0.92, 42)
    sword(w)
    w.at(0, 0.04, 0.92, -42)
    axe(w, two=False)
    w.at()


@win('headhunter')
def _(w):
    w.ground('rays', P['SLATE'] + P['BLOOD'][:2], (0, 0), 14)
    w.at(0, 0.02, 0.9)
    skull(w)
    w.at(0, -0.52, 0.24)
    heart(w)
    w.at()


@win('unbroken')
def _(w):
    w.ground('shards', P['SLATE'], n=11)
    w.at(-0.6, 0.34, 0.56)
    flame(w)
    w.at(0.6, 0.34, 0.42)
    snow(w)
    w.at(0.3, -0.7, 0.44, 24)
    bolt(w)
    w.at()
    w.poly('-.3,.98 -.36,-.2 -.2,-.72 .06,-.84 .26,-.6 .34,0 .3,.98', 'a8a294', glow=0.15)
    w.poly('-.3,.98 -.36,-.2 -.2,-.72 -.06,-.6 -.1,.98', 'c8c2b0', glow=0.2)


@win('tooangry')
def _(w):
    w.ground('rays', P['BLOOD'] + P['SLATE'][:1], (0, 0.2), 16)
    w.at(0, -0.22, 0.98)
    flame(w)
    w.at(0, 0.26, 0.7)
    heart(w)
    w.at()


# ---------------------------------------------------------------- paladin
@win('litany')
def _(w):
    w.ground('rays', P['ROYAL'], (0, 0.9), 18)
    fan(w, sword, (-32, 32, 0), 0.98, 0.8, 1.02)


@win('charge')
def _(w):
    w.ground('waves', P['ROYAL'], n=11)
    [
        w.line([(-1.1, y), (x, y - 0.02)], 0.08, 'e8d49a', 0, 0.2, 0.7)
        for y, x in ((-0.5, -0.2), (-0.1, -0.42), (0.3, -0.36), (0.68, -0.1))
    ]
    w.at(0.2, 0.04, 0.84, 14)
    shield(w)
    w.at()


@win('censer')
def _(w):
    w.ground('spiral', P['ROYAL'] + P['RUBY'][:1])
    [w.line(p, 0.045, 'd9a23c', glow=0.4) for p in ('0,-1.25 -.3,-.1', '0,-1.25 .3,-.1', '0,-1.25 0,-.2')]
    w.ell(0, 0.22, 0.46, 0.4, 'd9a23c', glow=0.3)
    w.poly('-.46,.12 .46,.12 .34,-.14 0,-.28 -.34,-.14', 'b8862c')
    w.ell(0, 0.22, 0.3, 0.12, 'ff7a24', glow=1.3)
    w.poly('-.16,.6 .16,.6 .26,.78 -.26,.78', 'b8862c')
    [
        w.line(p, 0.11, 'c8c6d8', 6, 0.3, 0.3)
        for p in ('-.42,.1 -.72,-.1 -.6,-.42 -.86,-.7', '.42,.1 .74,-.08 .6,-.4 .84,-.66')
    ]


@win('bulwark')
def _(w):
    w.ground('rays', P['ROYAL'], (0, 0), 18)
    w.at(0, 0.02, 0.86)
    shield(w)
    w.at(0, -0.02, 0.34)
    star(w, 'ffe9a0', 8)
    w.at()


@win('executionbell')
def _(w):
    w.ground('rays', P['ROYAL'] + P['RUBY'][:1], (0, -1.2), 14)
    [w.line([(x, -1.3), (x, y)], 0.07, 'c8d4f0', 0, 1, 0.5) for x, y in ((-0.5, -0.6), (0.5, -0.6), (0, -0.8))]
    w.at(0, 0.14, 0.98, 6)
    bell(w)
    w.at()


@win('riteembers')
def _(w):
    w.ground('rays', P['RUBY'], (0, 0.2), 16)
    w.at(0, -0.12, 1.02)
    flame(w)
    w.at(0, 0.06, 0.92)
    sword(w, 'fff2d0', 'f0c890')
    w.at()


@win('ritevigil')
def _(w):
    w.ground('rings', P['RUBY'] + ['b98634'], n=9)
    w.at()
    rings(w, 'ffd257', 1, 0.8, 0, 0.07)
    w.at(0, 0.06, 0.94)
    candle(w, h=0.86)
    w.at()


@win('riteprocession')
def _(w):
    w.ground('stones', P['RUBY'], n=8)
    [
        (w.at(x, y, k), hood(w, c, 'fbe6b0', '7a2a1a'))
        for x, y, k, c in ((0.58, -0.28, 0.42, 'c88a3a'), (0.18, 0.0, 0.56, 'd89c44'), (-0.34, 0.34, 0.74, 'f0b858'))
    ]
    land(w, '4a1420', 1.08)


@win('ritepenance')
def _(w):
    w.ground('lattice', P['RUBY'], n=7)
    w.at(0, 0.06, 0.74)
    heart(w)
    w.at()
    [
        w.poly(
            [
                (cos(a - 7) * 0.8, 0.02 + sin(a - 7) * 0.8),
                (cos(a) * 1.06, 0.02 + sin(a) * 1.06),
                (cos(a + 7) * 0.8, 0.02 + sin(a + 7) * 0.8),
            ],
            '8f8a3c',
            glow=0.3,
        )
        for a in range(0, 360, 30)
    ]
    w.at(0, 0.02)
    rings(w, 'b8ae52', 1, 0.8, 0, 0.09, g=0.3)
    w.at()


@win('ritenoon')
def _(w):
    w.ground('rays', P['RUBY'] + ['c8862a'], (0, 0), 24)
    w.at(0, 0.02, 0.98)
    sun(w, n=16)
    w.at()


@win('sunlance')
def _(w):
    w.ground('rays', P['SKY'], (0.6, -0.8), 18)
    w.at(0.0, 0.0, 1.12, 38)
    spear(w, 'fff6cc', 'ffd257', 'ff9a3a')
    w.at(-0.46, 0.58, 0.3)
    sun(w, face=False, n=8)
    w.at()


@win('hallowedground')
def _(w):
    w.ground('rays', P['SKY'] + ['c8a24a'], (0, 0.5), 18)
    w.ell(0, 0.62, 0.96, 0.4, 'd9a23c', glow=0.5)
    w.ell(0, 0.62, 0.78, 0.3, 'fff0b8', glow=1.1)
    w.ell(0, 0.62, 0.44, 0.16, 'd9a23c', glow=0.6)
    w.at(0, -0.24, 0.6)
    star(w, 'fff4cc', 4, 1.2, 0.22)
    w.at()


@win('candleward')
def _(w):
    w.ground('rings', P['SKY'], n=9)
    [
        (w.at(sin(a) * 0.74, 0.5 - cos(a) * 0.8 + abs(a) / 360, 0.46), candle(w, h=1.1))
        for a in (-88, 88, -58, 58, -29, 29, 0)
    ]
    w.at()


@win('turndead')
def _(w):
    w.ground('rays', P['SKY'], (0, 0), 20)
    w.at(0, -0.05, 1.02)
    star(w, 'ffe9a0', 10, 1.05, 0.66, 0.7)
    w.at(0, 0.04, 0.72, 14)
    skull(w, 'b8d0dc', '1c2c44')
    w.at()


@win('daybreak')
def _(w):
    w.ground('rays', P['SKY'] + ['e0a040', 'e8c060'], (0, 0.5), 26)
    w.at(0, 0.36, 1.02)
    sun(w, n=16)
    land(w, '2a5a4a', 0.64, 0.06, '1c4238')


# ---------------------------------------------------------------- druid
@win('rend')
def _(w):
    w.ground('shards', P['RUST'] + P['BLOOD'][:2], n=11)
    w.at(0.04, 0.02, 0.98, 14)
    claws(w)
    w.at()


@win('maul')
def _(w):
    w.ground('rays', P['RUST'], (0, 0.1), 16)
    w.at(0, 0.08, 0.98)
    bear(w)
    w.at()


@win('moonrush')
def _(w):
    w.ground('waves', P['INDIGO'] + P['MOSS'][:2], n=8)
    w.at()
    w.ell(0.3, -0.5, 0.56, 0.56, 'eef0e0', glow=1)
    w.at(-0.06, 0.26, 0.84)
    wolf(w)
    w.at()


@win('thickblood')
def _(w):
    w.ground('lattice', P['RUST'], n=7)
    w.at(0, 0.0, 0.98)
    drop(w, 'a02018')
    w.at()
    [w.poly([(f * x, y) for x, y in pts('.46,.52 .98,.3 .9,-.2 .62,.06')], '6f8a3a', 5, 0.3) for f in (1, -1)]


@win('oldhunger')
def _(w):
    w.ground('rays', P['RUST'] + P['BLOOD'][:2], (0, 0.2), 14)
    w.at(0, 0.34, 0.92)
    mouth(w, '6a3a20', '1a0a0a')
    w.at()
    [
        w.poly([(f * x, y) for x, y in pts('.16,-.42 .4,-.72 .78,-.76 .62,-.46 .36,-.34')], 'ffb52e', 4, 1.3)
        for f in (1, -1)
    ]
    [w.draw([(f * 0.46, -0.72), (f * 0.44, -0.4)], 0.07) for f in (1, -1)]


@win('corpsebriar')
def _(w):
    w.ground('stones', P['MOSS'], n=8)
    w.at(0, -0.1, 0.98)
    root(w)
    w.at(0, 0.3, 0.62)
    skull(w)
    w.at()


@win('pack')
def _(w):
    w.ground('rays', P['MOSS'], (0, -0.6), 14)
    w.at(-0.48, -0.1, 0.54)
    wolf(w, '6a7a6a', 'a8b8a0')
    w.at(0.48, -0.1, 0.54)
    wolf(w, '6a7a6a', 'a8b8a0')
    w.at(0, 0.34, 0.74)
    wolf(w)
    w.at()


@win('strangleroot')
def _(w):
    w.ground('stones', P['MOSS'] + P['RUST'][:2], n=9)
    w.at(0, -0.28, 0.92, 4)
    foot(w)
    w.at(0, 0.06, 1)
    root(w)
    w.at()


@win('hartking')
def _(w):
    w.ground('rays', P['MOSS'], (0, -0.45), 18)
    w.at(0, 0.14, 0.98)
    stag(w)
    w.at()


@win('elderbramble')
def _(w):
    w.ground('shards', P['MOSS'], n=12)
    w.at()
    [
        w.line(
            [
                (cos(a + s) * (0.7 + 0.1 * sin(a * 3 + s)), 0.02 + sin(a + s) * (0.7 + 0.1 * sin(a * 3 + s)))
                for a in range(0, 361, 10)
            ],
            0.1,
            c,
            glow=0.2,
        )
        for s, c in ((0, '7a9a44'), (60, 'a9c65a'))
    ]
    [
        w.poly(
            [
                (cos(a - 6) * 0.72, 0.02 + sin(a - 6) * 0.72),
                (cos(a + 10) * 1.0, 0.02 + sin(a + 10) * 1.0),
                (cos(a + 6) * 0.72, 0.02 + sin(a + 6) * 0.72),
            ],
            'dfe8b0',
            glow=0.5,
        )
        for a in range(0, 360, 40)
    ]
    [w.ell(x, y, 0.13, 0.13, 'c4241f', glow=0.7) for x, y in ((-0.12, -0.12), (0.14, -0.02), (-0.04, 0.16))]


@win('landslip')
def _(w):
    w.ground('shards', P['STORMY'] + P['RUST'][:2], n=11)
    w.poly('-1.2,-.2 1.2,1.0 1.2,1.4 -1.2,1.4', '4a3a2a')
    w.at(0.02, -0.02, 0.74, 20)
    boulder(w)
    w.at()
    [w.line(p, 0.08, 'd8ccb0', 5, 0.3, 0.4) for p in ('-1.1,-.72 -.8,-.62 -.62,-.4', '-.9,-1.0 -.54,-.92 -.3,-.76')]
    w.at(-0.74, 0.3, 0.17, 50)
    boulder(w)
    w.at(-0.36, 0.66, 0.13)
    boulder(w)
    w.at()


@win('gale')
def _(w):
    w.ground('waves', P['STORMY'], n=10)
    w.at(-0.36, 0.1, 0.74, -6)
    tornado(w)
    w.at(0.52, 0.36, 0.48, 6)
    tornado(w)
    w.at()


@win('thunderwood')
def _(w):
    w.ground('rays', P['STORMY'] + P['MOSS'][:1], (0, -1.2), 16)
    w.at()
    i = w.line('0,1.2 0,.1', 0.2, '2c1f18', 0, 0.7)
    [
        w.line(p, 0.1, '2c1f18', 5, 0.35, same=i)
        for p in ('0,.4 -.3,.06 -.66,-.04', '0,.2 .34,-.12 .7,-.12', '0,.12 -.16,-.3 -.44,-.5', '0,.1 .12,-.24 .4,-.52')
    ]
    w.at(0, -0.42, 0.74)
    bolt(w, 'fffbe0', 'ffe070')
    land(w, '24402c', 1.04)


@win('skinningwind')
def _(w):
    w.ground('spiral', P['STORMY'])
    w.at(0, 0.02, 1.02)
    tornado(w, 'dfe9e6', '8fb0b4')
    w.at()
    [
        w.poly(
            [
                (x + (a * c - b * s) * 0.16, y + (a * s + b * c) * 0.16)
                for a, b in ((-1, 0), (0, -0.45), (1, 0), (0, 0.45))
            ],
            'c8a03a',
            glow=0.6,
        )
        for x, y, c, s in (
            (-0.72, -0.2, 0.8, 0.6),
            (0.74, 0.16, 0.5, -0.86),
            (-0.56, 0.62, 0.9, -0.4),
            (0.62, -0.78, 0.7, 0.7),
        )
    ]


@win('drowningseason')
def _(w):
    w.ground('stones', P['STORMY'] + P['SEA'][:2], n=8)
    w.at(0, 0)
    drops(w, n=9, y0=-0.3, y1=0.9)
    w.at(0, -0.62, 1.02)
    cloud(w, '56667e', '8a9ab0')
    w.at()
    [
        w.poly(
            spline(
                [
                    (-1.2, y + 0.06),
                    (-0.7, y - 0.06),
                    (-0.2, y + 0.06),
                    (0.3, y - 0.06),
                    (0.8, y + 0.06),
                    (1.2, y - 0.04),
                ],
                6,
                False,
            )
            + [(1.2, 1.4), (-1.2, 1.4)],
            c,
            glow=0.3,
        )
        for y, c in ((0.76, '3b8cc0'), (0.98, '2a6fa8'))
    ]


# ---------------------------------------------------------------- assassin
@win('twinfangs')
def _(w):
    w.ground('rays', P['PLUM'], (0, -1), 16)
    w.at(-0.34, 0.04, 0.94, 188)
    dagger(w)
    w.at(0.34, 0.04, 0.94, 172)
    dagger(w)
    w.at()


@win('fanofknives')
def _(w):
    w.ground('rays', P['PLUM'], (0, 1.1), 22)
    fan(w, dagger, (-60, -30, 60, 30, 0), 1.04, 0.62, 0.98)


@win('shadowstep')
def _(w):
    w.ground('rings', P['PLUM'] + P['INDIGO'][:1], (-0.4, 0.5), 9)
    w.at(-0.42, 0.5, 0.54, 18)
    foot(w, '2a1838')
    w.at(0.36, -0.34, 0.74, 18)
    foot(w)
    w.at()
    [w.line(p, 0.06, 'e0a8d0', 0, 0.2, 0.6) for p in ('-.62,-.1 -.2,-.62', '-.3,.0 .0,-.4')]


@win('hemlock')
def _(w):
    w.ground('lattice', P['PLUM'] + P['MOSS'][:1], n=7)
    w.at(0, 0.16, 0.8)
    bottle(w, '7ac04a')
    w.at(0, 0.52, 0.36)
    skull(w, 'e8f0c8', '2c4a1c')
    w.at()


@win('lastrites')
def _(w):
    w.ground('rays', P['PLUM'] + P['BLOOD'][:2], (0, 0.3), 16)
    w.at(0, 0.34, 0.74)
    heart(w)
    w.at(0, -0.18, 0.92, 180)
    dagger(w)
    w.at()


@win('cloakofash')
def _(w):
    w.ground('spiral', P['INDIGO'] + P['SLATE'][:1])
    r = w.r
    [
        w.ell(
            -0.5 + 1.2 * t + r.uniform(-0.2, 0.2), -0.1 - 0.9 * math.sqrt(t) + r.uniform(-0.22, 0.22), s, s, c, glow=0.3
        )
        for t, s, c in zip(
            [i / 15 for i in range(16)],
            [0.05 + 0.1 * (i * 0.37 % 1) for i in range(16)],
            ['b0a8b8', '8a8298', 'd8d0dc'] * 6,
        )
    ]
    w.at(-0.24, 0.52, 0.7, 16)
    hand(w, 'c8a8a0')
    w.at()


@win('hush')
def _(w):
    w.ground('rings', P['INDIGO'], (0, 0.3), 9)
    w.poly('-.78,.26 -.36,.02 -.12,.06 0,.12 .12,.06 .36,.02 .78,.26 .4,.56 0,.64 -.4,.56', 'b03a50', 5, 0.3)
    w.draw('-.72,.27 -.3,.3 0,.27 .3,.3 .72,.27', 0.05, 5)
    w.line('.0,1.3 .02,.6 0,-.42', 0.27, 'd9a88a', 0, 0.8, 0.15)
    w.draw('-.08,-.34 .08,-.34', 0.03)
    w.draw('-.11,.1 .11,.1', 0.04)
    w.poly('-.07,-.5 .07,-.5 .08,-.36 -.08,-.36', 'f4dcc8', 3, 0.4)


@win('duskmantle')
def _(w):
    w.ground('rays', P['INDIGO'], (0, -0.6), 16)
    w.at(0.0, -0.62, 0.56, -20)
    moon(w)
    w.at(0, 0.2, 0.9)
    hood(w, '2c2450', '0b0812', 'c8b0ff')
    w.at()


@win('sidelong')
def _(w):
    w.ground('shards', P['INDIGO'] + P['PLUM'][:1], n=11)
    w.at(0, 0.02, 0.9, -24)
    eye(w, 'd8d0e0', '9a6ae0')
    w.poly('-.98,0 -.45,-.42 0,-.55 .45,-.42 .98,0 .4,-.06 -.4,-.06', '4a3a78')
    w.at()


@win('otheryou')
def _(w):
    w.ground('lattice', P['INDIGO'], n=7)
    w.at(0.36, -0.08, 0.84)
    hood(w, '3a3468', '0b0812', 'ff7a9a')
    w.at(-0.3, 0.22, 0.84)
    hood(w, '8a3a78')
    w.at()


@win('firepot')
def _(w):
    w.ground('rays', P['PITCH'], (0.3, -0.6), 16)
    w.at(-0.06, 0.22, 0.92)
    pot(w)
    w.at()


@win('arclantern')
def _(w):
    w.ground('rays', P['PITCH'][:4] + P['VIOLET'][:2], (0, 0.1), 16)
    [
        (w.at(x, y, 0.42, a), bolt(w))
        for x, y, a in ((-0.74, -0.34, 60), (0.74, -0.34, -60), (-0.76, 0.56, 110), (0.76, 0.56, -110))
    ]
    w.at(0, 0.06, 0.8)
    lantern(w, 'd8ccff', '8a6434')
    w.at()


@win('reaperswheel')
def _(w):
    w.ground('spiral', P['PITCH'] + P['PLUM'][:1])
    arcs(w, 0, 0.02, 1.02, 200, 330, 'ffd9a0', 1, 0, 0.06)
    w.at(0, 0.06, 0.86, -14)
    wheel(w, 'd5dde6', 3)
    w.at()


@win('clockwork')
def _(w):
    w.ground('lattice', P['PITCH'], n=7)
    w.at(-0.24, -0.14, 0.7)
    gear(w)
    w.at(0.44, 0.5, 0.48, 14)
    gear(w, '9aa4ac', '3a424a', 8)
    w.at()


@win('funeralcharge')
def _(w):
    w.ground('rays', P['PITCH'] + P['PLUM'][:1], (0, 0), 18)
    w.at(0, 0.0, 1.0)
    star(w, 'ffb040', 12, 1.12, 0.7, 0.7)
    w.at(0, 0.06, 0.84, 10)
    coffin(w)
    w.at()


# ---------------------------------------------------------------- common
def phial(w, c):
    """A round flask in a pewter cage. The one place where a seal keeps its colour: what is in it has to be told at a glance."""
    w.ground('stones', P['SLATE'], n=6)
    w.at(0, 0.10, 0.98)
    w.poly(
        '-.17,-.78 .17,-.78 .17,-.34 .52,-.10 .68,.26 .56,.62 .30,.80 -.30,.80 -.56,.62 -.68,.26 -.52,-.10 -.17,-.34',
        '8f8a80',
        3,
    )
    w.poly('-.52,.06 -.2,.0 .2,.0 .52,.06 .56,.28 .46,.54 .24,.68 -.24,.68 -.46,.54 -.56,.28', c, 3, WET)
    w.poly('-.24,-.80 .24,-.80 .22,-.66 -.22,-.66', 'c79a45')
    w.poly('-.15,-1.0 .15,-1.0 .17,-.80 -.17,-.80', '6a5038')
    [w.line(p, 0.075, 'c79a45', 5) for p in ('-.30,-.24 .0,-.16 .30,-.24', '-.30,.80 .0,.72 .30,.80')]
    w.at()


@win('strike')
def _(w):
    w.ground('rays', P['SLATE'] + P['OCHRE'][:1], (0, 0), 16)
    w.at(-0.02, 0.06, 0.98, 36)
    sword(w)
    w.at(0.5, -0.56, 0.3)
    star(w, 'fff0c0', 6)
    w.at()


@win('dodge')
def _(w):
    if GLASS:
        w.ground('waves', P['STORMY'] + P['TEAL'][:2], n=11)
        [
            w.line([(-1.1, y), (x, y - 0.04)], 0.07, 'dfe9ee', 0, 0.2, 0.6)
            for y, x in ((-0.4, -0.36), (0, -0.3), (0.36, -0.24))
        ]
        w.at(0.14, 0.02, 0.92, 10)
        leaper(w, '6a5a8a', '8a2f28')
        w.at()
        return
    w.ground('stones', P['SLATE'], n=6)
    w.at(0.10, 0.02, 0.96)  # a boot with a wing at the ankle; all of it inside a circle
    w.poly('-.06,-.74 .50,-.80 .46,-.24 .50,.12 .74,.36 .84,.60 .78,.72 -.24,.72 -.22,.34 -.08,.02', 'cfc9bc', 4, 0.2)
    w.poly('-.30,.66 .86,.66 .84,.84 .26,.84 .20,.78 .02,.78 .02,.92 -.30,.92', '6a5e50')
    w.poly('-.14,-.90 .58,-.96 .55,-.68 -.10,-.62', 'c79a45', 0, 0.3)
    w.draw('.02,.10 .48,.02', 0.07)
    w.draw('-.10,.34 .60,.26', 0.07)
    for p, c in (
        ('.16,-.04 -.02,-.40 -.42,-.66 -1.02,-.72 -.78,-.42 -.38,-.14 .02,.10', 'dcb458'),
        ('.14,.06 -.24,-.14 -.96,-.26 -.68,.02 -.30,.16 .04,.20', 'c49a44'),
        ('.12,.16 -.22,.10 -.78,.18 -.48,.36 -.12,.36 .10,.28', 'a87f34'),
    ):
        w.poly(p, c, 5, 0.2)
    w.ell(0.08, 0.10, 0.12, 0.12, 'e2c068')
    w.at()


@win('dawn')
def _(w):
    w.ground('rays', ['e0a040', 'f0c060', 'c87a2a', 'e8b44c', 'd89030'], (0, 0), 24)
    w.at(0, 0.02, 1.02)
    sun(w, n=16)
    w.at()


@win('portal')
def _(w):
    w.ground('rays', P['INDIGO'] + P['OCHRE'][:2], (0, 0.1), 18)
    w.poly('-.52,1.0 -.52,-.2 -.3,-.62 0,-.86 .3,-.62 .52,-.2 .52,1.0', '7a6a58')
    w.poly('-.36,1.0 -.36,-.14 -.2,-.46 0,-.64 .2,-.46 .36,-.14 .36,1.0', 'ffd890', glow=1.4)
    w.poly('-.1,1.0 -.1,.3 .1,.3 .1,1.0', '5a3a1c')
    w.ell(0, 0.16, 0.1, 0.11, '5a3a1c')
    land(w, '2a2030', 0.98, 0.04)


@win('phial_red')
def _(w):
    if not GLASS:
        phial(w, '7e1216')
        return
    w.ground('lattice', P['BLOOD'], n=7)
    w.at(0, 0.06, 0.9)
    bottle(w, 'e0342c')
    w.at(-0.2, 0.36, 0.2)
    star(w, 'ffd0c0', 4)
    w.at()


@win('phial_blue')
def _(w):
    if not GLASS:
        phial(w, '1c3c7c')
        return
    w.ground('lattice', P['SEA'], n=7)
    w.at(0, 0.06, 0.9)
    bottle(w, '3a80e8')
    w.at(-0.2, 0.36, 0.2)
    star(w, 'd0e8ff', 4)
    w.at()


@win('freshskin')
def _(w):
    w.ground('rays', P['MOSS'] + P['RUST'][:1], (0, 0.2), 16)
    w.ell(0, 0.34, 0.42, 0.36, '6a4428', glow=0.1)
    [
        w.ell(x, y, 0.16, 0.2, '6a4428', a, 0.1)
        for x, y, a in ((-0.52, -0.12, -20), (-0.18, -0.36, -6), (0.18, -0.36, 6), (0.52, -0.12, 20))
    ]
    [
        w.poly([(x - 0.05, y), (x + 0.05, y), (x + dx, y - 0.26)], 'f4ead0', glow=0.5)
        for x, y, dx in ((-0.58, -0.28, -0.06), (-0.2, -0.54, -0.02), (0.2, -0.54, 0.02), (0.58, -0.28, 0.06))
    ]


@win('shrine_might')
def _(w):
    w.ground('rays', P['OCHRE'], (0, 0), 16)
    w.at(0, 0.02, 0.92)
    axe(w)
    w.at()


@win('shrine_haste')
def _(w):
    w.ground('waves', P['TEAL'], n=9)
    w.at(0, 0.02, 0.98, 28)
    feather(w)
    w.at()


@win('shrine_ward')
def _(w):
    w.ground('rings', P['SLATE'], n=9)
    w.at(0, 0.02, 0.86)
    shield(w)
    w.at()


@win('shrine_lantern')
def _(w):
    w.ground('rays', P['OCHRE'], (0, 0), 18)
    w.at(0, 0.02, 0.92)
    lantern(w)
    w.at()


@win('shrine_plenty')
def _(w):
    w.ground('lattice', P['MOSS'], n=7)
    [
        w.ell(x, y, 0.28, 0.28, c, glow=0.4)
        for x, y, c in (
            (-0.36, 0.46, 'd9a23c'),
            (0.36, 0.46, 'c8922c'),
            (0, 0.5, 'f2cf74'),
            (-0.2, 0.06, 'f2cf74'),
            (0.22, 0.06, 'd9a23c'),
            (0, -0.34, 'ffe08a'),
        )
    ]


@win('shrine_spirit')
def _(w):
    w.ground('rays', P['ICE'], (0, 0), 16)
    w.at(0, 0, 0.96)
    drop(w, '3a80e8', 'cfe6ff')
    w.at()


@win('shrine_ember')
def _(w):
    w.ground('rays', P['EMBER'], (0, 0.2), 16)
    w.at(0, 0.12, 0.98)
    flame(w)
    w.at()


@win('ail_chill')
def _(w):
    w.ground('shards', P['ICE'], n=9)
    w.at(0, 0, 0.86)
    snow(w, k=0.15)
    w.at()


@win('ail_burn')
def _(w):
    w.ground('shards', P['EMBER'], n=9)
    w.at(0, 0.14, 1.0)
    flame(w)
    w.at()


@win('ail_poison')
def _(w):
    w.ground('shards', P['MOSS'], n=9)
    w.at(0, 0.02, 0.92)
    skull(w, 'c8e070', '1c3a14')
    w.at()


@win('ail_bleed')
def _(w):
    w.ground('shards', P['BLOOD'], n=9)
    w.at(-0.16, 0, 0.92)
    drop(w)
    w.at(0.5, 0.5, 0.4)
    drop(w)
    w.at()


@win('ail_shock')
def _(w):
    w.ground('shards', P['VIOLET'], n=9)
    w.at(0, 0, 0.98)
    bolt(w)
    w.at()


@win('ail_slow')
def _(w):
    w.ground('waves', P['SLATE'], n=8)
    w.at(0, 0, 0.94)
    foot(w, 'a8b0b8')
    w.draw('-.4,.5 .4,.5', 0.1)
    w.draw('-.4,.7 .4,.7', 0.1)
    w.at()


@win('ail_root')
def _(w):
    w.ground('stones', P['MOSS'], n=8)
    w.at(0, -0.1, 1.0)
    root(w)
    w.at()


@win('ail_stun')
def _(w):
    w.ground('rings', P['OCHRE'], n=9)
    [(w.at(x, y, k), star(w, 'fff0b0', 5)) for x, y, k in ((0, -0.34, 0.44), (-0.46, 0.3, 0.36), (0.46, 0.34, 0.32))]
    w.at()


@win('menu_char')
def _(w):
    w.ground('rays', P['ROYAL'], (0, -0.3), 16)
    w.poly('-.86,1.1 -.7,.52 -.24,.3 .24,.3 .7,.52 .86,1.1', 'a87a34', 5, 0.2)
    w.poly('-.44,-.5 -.26,-.8 0,-.88 .26,-.8 .44,-.5 .46,.1 .22,.42 0,.5 -.22,.42 -.46,.1', 'b8c2cc', 5, 0.25)
    w.poly('-.34,-.2 .34,-.2 .3,-.04 .08,-.04 .06,.34 -.06,.34 -.08,-.04 -.3,-.04', '14141c')


@win('menu_inv')
def _(w):
    w.ground('lattice', P['RUST'], n=7)
    w.poly('-.2,-.42 -.56,-.86 -.2,-.74 0,-.92 .2,-.74 .56,-.86 .2,-.42', 'b98048', 4, 0.2)
    w.poly('-.2,-.36 .2,-.36 .66,.12 .74,.62 .46,.94 -.46,.94 -.74,.62 -.66,.12', '9a6430', 5, 0.15)
    w.poly('-.16,-.26 .0,-.26 -.1,.3 -.46,.5 -.5,.2', 'c89458', 4, 0.3)
    w.line('-.24,-.38 .24,-.38', 0.13, 'e8c050', glow=0.5)
    w.line('.2,-.36 .34,-.06', 0.07, 'e8c050', glow=0.5)
    w.ell(0.18, 0.42, 0.2, 0.2, 'd9a23c', glow=0.6)


@win('menu_skill')
def _(w):
    w.ground('shards', P['INDIGO'], n=9)
    [
        w.poly([(x - 0.2, 0.8), (x - 0.2, y), (x, y - 0.34), (x + 0.2, y), (x + 0.2, 0.8)], c, glow=0.7)
        for x, y, c in ((-0.5, -0.1, 'd8482c'), (0, -0.44, 'ffc83c'), (0.5, -0.1, '3c8cd8'))
    ]


@win('menu_journal')
def _(w):
    w.ground('shards', P['PLUM'], n=9)
    w.poly('0,-.5 -.3,-.62 -.9,-.56 -.9,.5 -.3,.44 0,.58', 'efe2bd', glow=0.4)
    w.poly('0,-.5 .3,-.62 .9,-.56 .9,.5 .3,.44 0,.58', 'dcc898', glow=0.3)
    [w.draw([(-0.74, y), (-0.18, y + 0.02)], 0.05) for y in (-0.3, -0.1, 0.1, 0.28)]
    [w.draw([(0.18, y + 0.02), (0.74, y)], 0.05) for y in (-0.1, 0.1, 0.28)]
    w.ell(0.44, -0.3, 0.12, 0.12, 'c4241f', glow=0.5)


@win('menu_map')
def _(w):
    w.ground('rays', P['TEAL'], (0, 0), 16)
    w.at(0, 0, 0.96)
    star(w, 'e8d49a', 4, 1.0, 0.24, 0.5)
    w.at(0, 0, 0.6, 45)
    star(w, 'b98634', 4, 1.0, 0.3, 0.3)
    w.at()
    w.ell(0, 0, 0.17, 0.17, 'c4241f', glow=0.7)


@win('menu_opt')
def _(w):
    w.ground('shards', P['SLATE'], n=9)
    w.at(0, 0, 1)
    gear(w)
    w.at()


@win('strike_bow')
def _(w):
    w.ground('rays', P['SLATE'], (-0.9, 0.9), 16)
    w.at(0.04, -0.04, 0.98, 42)
    w.line('-.92,.2 0,.86 .92,.2', 0.05, 'f0e8d4', 0, 1, 0.5)
    w.line('-.92,.2 -.86,-.02 -.6,-.24 -.3,-.36 0,-.4 .3,-.36 .6,-.24 .86,-.02 .92,.2', 0.17, 'a87a34', 6, 0.5, 0.4)
    arrow(w)
    w.at()


@win('strike_wand')
def _(w):
    w.ground('rays', P['SLATE'] + P['OCHRE'][:1], (0.45, -0.5), 16)
    w.at(-0.06, 0.1, 0.96, 38)
    w.line('0,1.02 0,-.5', 0.17, '8a5c34')
    w.line('-.13,-.42 .13,-.42', 0.1, 'd9a23c')
    w.at(0.46, -0.52, 0.5, 10)
    star(w, 'fff0c0', 8, g=1.1)
    w.at(-0.36, -0.62, 0.2)
    star(w, 'ffe08a', 4)
    w.at(0.74, 0.2, 0.17)
    star(w, 'ffe08a', 4)
    w.at()


GLASS = '--glass' in sys.argv


def render(i):
    w = Win(sum(ord(c) * (k + 3) for k, c in enumerate(i)) % 9973)
    D[i](w)
    return i, w.done() if GLASS else w.seal(i.startswith('menu_'))


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    ids = a[0].split(',') if a and not a[0].endswith('.png') else list(D)
    sheet = '--sheet' in sys.argv
    with Pool(4) as p:
        R = dict(p.imap_unordered(render, ids, 4))
    n = 12
    h = math.ceil(len(ids) / n)
    im = Image.new('RGB', (n * W, h * H), (12, 10, 12))
    m = {}
    for k, i in enumerate(ids):
        x, y = (k % n) * W, (k // n) * H
        im.paste(R[i], (x, y))
        m[i] = [x, y]
    if sheet:
        im.save(sys.argv[sys.argv.index('--sheet') + 1])
    else:
        root = os.path.join(os.path.dirname(__file__), '..', '..')
        pic, words = (
            ('gba/art/glass.webp', 'gba/art/glass.json') if GLASS else ('public/ui/seal.webp', 'src/ui/seal.json')
        )
        im.save(os.path.join(root, pic), quality=84, method=6)
        json.dump(
            dict(map=m, w=im.width, h=im.height, cw=W, ch=H),
            open(os.path.join(root, words), 'w'),
            separators=(',', ':'),
        )
    print(len(ids), im.size)
