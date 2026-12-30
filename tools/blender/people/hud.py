"""The oak, iron and old bronze that hold the screen together on phones and tablets. One lamp for all of it, high on the left.
python hud.py [sill dais life mana slot cluster coin stick knob plaque bezel frame close]
A unit is 100 pixels of the page. Three pixels are made for each of the page's.
sill    a low oak fence along the bottom, made so that its ends meet (border-image, repeated)
dais    three boards in an iron frame between the two gauges (border-image, cut into nine)
life, mana   the two wayside shrines of orbs.py, small: an iron sun on one, an iron moon on the other
slot    a place on the belt         coin    the rim of a small button        cluster the skills, all in one piece of tracery (src/ui/ui.css knows where each opening is)
stick, knob  what the left thumb pushes, and the leather boss on it          plaque  slate with a thin line of brass (nine pieces)        bezel   round the corner map
frame, close  round every page, and the way out of it"""

import sys, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from orbs import *

STONE = ('stone', dict(col='26272a', wear=0.55, wearc='6e6c69', dirt=1.0, sws=0.62, bump=0.006))
SLATE = ('stone', dict(col='24272b', wear=0.35, wearc='6a7078', dirt=0.8, sws=1.1, bump=0.002, mott=0.35))
BOARD = ('wood', dict(col='3b2716', wear=0.6, wearc='8e6a40', dirt=1.0, sws=0.55, bump=0.005))
PLANK = ('wood', dict(col='2a1c11', wear=0.5, wearc='6e5233', dirt=1.0, sws=0.55, bump=0.005))
IRON = ('iron', dict(col='2f2c2a', rough=0.52, wear=0.75, wearc='8c847a', dirt=0.9, rust=0.28, sws=0.4, bump=0.003))
PEWTER = ('iron', dict(col='4a4742', rough=0.44, wear=0.85, wearc='a89f90', dirt=0.95, rust=0.10, sws=0.4, bump=0.0025))
BRASS = ('gold', GO)
BONE = ('bone', dict(col='8f8674', wear=0.3, wearc='c2b89f', dirt=1.0))
HIDE = ('leather', dict(col='33231a', wear=0.55, wearc='7a5a3c', dirt=0.9, sws=0.5, bump=0.006))
m_ = lambda f, mat, *a, **kw: f(*a, mat=mat[0], **{**mat[1], **kw})


def ngon(c, r, n=96, a0=0):
    return np.array(
        [[c[0] + math.sin(a) * r, c[1] + math.cos(a) * r] for a in np.linspace(0, 2 * math.pi, n, endpoint=False) + a0]
    )


def rect(c, w, h, cut=0, n=1):
    """A rectangle with its corners cut (n=1), or hollowed out (n>1)."""
    x, y = w / 2, h / 2
    o = []
    for sx, sy in ((1, 1), (1, -1), (-1, -1), (-1, 1)):
        a = [(sx * (x - cut), sy * y), (sx * x, sy * (y - cut))]
        if n > 1:
            a = [(sx * (x - cut * math.sin(t)), sy * (y - cut * math.cos(t))) for t in np.linspace(math.pi / 2, 0, n)]
        o += a if sx * sy > 0 else a[::-1]
    return np.array(o) + c


def rim(p, prof, mat, **kw):
    """Runs a section [(outwards, forwards)] round a closed outline."""
    p = np.asarray(p, float)
    area = np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
    p = p if area < 0 else p[::-1]
    d = np.roll(p, -1, 0) - p
    d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
    nn = np.stack([-d[:, 1], d[:, 0]], 1)
    q = nn + np.roll(nn, 1, 0)
    q /= np.maximum((q * nn).sum(1, keepdims=True), 0.35)
    return dress(
        grid([[(*(a + b * o), z) for a, b in zip(np.r_[p, p[:1]], np.r_[q, q[:1]])] for o, z in prof], True),
        mat[0],
        **{**mat[1], **kw},
    )


def slab(p, z, mat, n=10, **kw):
    p = np.asarray(p, float)
    c = p.mean(0)
    q = np.r_[p, p[:1]]
    return dress(
        grid([[(*(c + (a - c) * k), z) for a in q] for k in np.linspace(1, 0, n)], True), mat[0], **{**mat[1], **kw}
    )


FLAT = lambda w, z=0.05, b=0.012: [(-0.002, -0.02), (-0.002, z - b), (b * 0.8, z), (w - b, z), (w, z - b), (w, -0.02)]


def rivet(x, y, z, r=0.018, mat=IRON):
    return m_(ball, mat, np.array([x, y, z]), r, n=6)


def thread(p, r, z, mat=BRASS):
    p = np.asarray(p)
    return m_(tube, mat, np.c_[np.r_[p, p[:1]], np.full(len(p) + 1, z)], r, n=8, cap=False)


def spike(a, b, r, mat=IRON):
    a, b = np.array(a, float), np.array(b, float)
    return m_(tube, mat, np.array([a + (b - a) * t for t in (0, 0.25, 1)]), [r, r * 0.8, 0.002], n=6)


def sill():
    f = []
    H = 0.44
    for k in range(-3, 13):
        x = (k + 0.5) * 0.24
        ys = np.linspace(0, 1, 40)
        bead = lambda t: (
            0.030
            + 0.016 * np.exp(-(((t - 0.5) / 0.10) ** 2))
            + 0.012 * np.exp(-(((t - 0.16) / 0.05) ** 2))
            + 0.012 * np.exp(-(((t - 0.84) / 0.05) ** 2))
        )
        f += [
            m_(tube, BOARD, [[x, 0.06 + 0.29 * t, 0.03] for t in ys], [bead(t) for t in ys], n=12),
            m_(box, PLANK, (x + 0.12, 0.19, -0.06), (0.222, 0.36, 0.05), b=0.10),
            rivet(x, H - 0.035, 0.086, 0.013, BRASS if k % 2 else IRON),
        ]
        f += [
            m_(
                box,
                BOARD,
                (x + 0.12, 0.352, 0.035),
                (0.052, 0.052, 0.05),
                np.array([[0.7071, -0.7071, 0], [0.7071, 0.7071, 0], [0, 0, 1.0]]),
                b=0.12,
            )
        ]
    f += [
        m_(box, PLANK, (1.2, 0.16, -0.12), (6, 0.5, 0.1), b=0.02),
        m_(box, BOARD, (1.2, 0.035, 0.02), (6, 0.09, 0.14), b=0.15, lie=1),
        m_(box, BOARD, (1.2, H - 0.035, 0.03), (6, 0.072, 0.11), b=0.20, lie=1),
    ]
    f += [m_(tube, BRASS, [[-1.8, y, z], [4.2, y, z]], 0.007, n=6) for y, z in ((H - 0.076, 0.075), (0.080, 0.085))]
    return f


def dais():
    o = rect((0, 0), 1.96, 1.16, 0.10)
    f = [
        m_(
            box,
            ((PLANK, BOARD, PLANK)[i][0], {**(PLANK, BOARD, PLANK)[i][1], 'lie': 1}),
            (0, (i - 1) * 0.345, -0.03 + 0.006 * (i == 1)),
            (1.90, 0.336, 0.07),
            b=0.07,
        )
        for i in range(3)
    ] + [m_(box, PLANK, (0, 0, -0.09), (1.88, 1.08, 0.05), b=0.03)]
    f += [
        rim(rect((0, 0), 1.76, 0.96, 0.07), FLAT(0.095, 0.075, 0.016), IRON),
        thread(rect((0, 0), 1.72, 0.92, 0.06), 0.009, 0.030),
        thread(rect((0, 0), 1.875, 1.075, 0.085), 0.006, 0.078),
    ]
    f += (
        [
            rivet(sx * x, sy * y, 0.078, 0.015)
            for sx in (1, -1)
            for sy in (1, -1)
            for x, y in ((0.80, 0.528), (0.60, 0.528), (0.40, 0.528), (0.20, 0.528), (0.928, 0.40), (0.928, 0.20))
        ]
        + [rivet(0, sy * 0.528, 0.078, 0.015) for sy in (1, -1)]
        + [rivet(sx * 0.928, 0, 0.078, 0.015) for sx in (1, -1)]
    )
    for sx in (1, -1):
        for sy in (1, -1):
            f += [
                rivet(sx * 0.775, sy * 0.385, 0.012, 0.026, BRASS),
                m_(ball, IRON, np.array([sx * 0.775, sy * 0.385, 0.034]), 0.010, n=5),
            ]
    return f


SMALL_ = dict(c=(0, 0), r=0.345, w=0.415, eave=0.475, foot=-0.44, th=math.radians(25), gap=0.432, k=0.55, fin=0.155)


def socket(kind):
    return (
        shrine(kind, **SMALL_)
        + [
            m_(
                box,
                PLANK,
                (0, -0.462, 0.02),
                (0.93, 0.075, 0.17),
                b=0.12,
                lie=1,
                **(dict(col='2a2622') if kind == 'mana' else {}),
            )
        ]
        + [m_(box, IRON, (x, -0.462, 0.02), (0.045, 0.085, 0.19), b=0.2) for x in (-0.36, 0.36)]
        + [m_(box, STONE, (0, -0.525, 0.0), (1.0, 0.06, 0.2), b=0.2)]
    )


def slot():
    q = rect((0, 0), 0.35, 0.35, 0.035)
    f = [rim(q, FLAT(0.044, 0.055, 0.014), IRON), thread(rect((0, 0), 0.352, 0.352, 0.036), 0.007, 0.040)]
    for sx in (1, -1):
        for sy in (1, -1):
            f.append(rivet(sx * 0.186, sy * 0.186, 0.058, 0.017, BRASS))
    return f


# where the openings of the cluster are, from its lower right corner: right, bottom, width, height (0: round). ui.css has the same numbers.
OPEN = [
    (4, 4, 72, 84),
    (84, 4, 46, 54),
    (17, 97, 46, 54),
    (138, 4, 46, 54),
    (138, 66, 46, 54),
    (73, 120, 46, 54),
    (84, 66, 46, 0),
]
CW, CH = 190, 196


def gothic(x, y, w, h, n=12):
    """A pointed opening with straight sides, as wide as w, h tall, its lower left corner at x, y."""
    hw = w / 2
    rise = min(hw * 1.18, h * 0.55)
    R_ = (hw * hw + rise * rise) / (2 * hw)
    t = np.linspace(0, math.asin(rise / R_), n)
    left = [(x + R_ - R_ * math.cos(a), y + h - rise + R_ * math.sin(a)) for a in t]
    return np.array([(x, y)] + left + [(2 * x + w - a, b) for a, b in left[:-1][::-1]] + [(x + w, y)])


def cluster():
    f = []
    tops = []
    for i, (r, b, w, h) in enumerate(OPEN):
        x, y, w, h = (CW - r - w) / 100, b / 100, w / 100, h / 100
        q = ngon((x + w / 2, y + w / 2), w / 2, 72) if not h else gothic(x, y, w, h, 16)
        f += [
            rim(q, FLAT(0.046, 0.055 + 0.012 * (i == 0), 0.015), PEWTER),
            thread(q, 0.0075, 0.038),
            rim(q, [(-0.004, 0.02), (-0.030, -0.06)], IRON),
        ]
        if h:
            tops.append((x + w / 2, y + h, i))
    for x, y, i in tops:
        if i in (0, 1, 3):
            f.append(m_(ball, BRASS, np.array([x, y + 0.022, 0.062]), 0.018, n=7))
            continue
        f += [
            spike((x, y + 0.02, 0.03), (x, y + 0.150, 0.03), 0.030, PEWTER),
            m_(ball, BRASS, np.array([x, y + 0.030, 0.070]), 0.019, n=7),
        ]
    P = lambda r, b: (CW - r) / 100 and ((CW - r) / 100, b / 100)
    for r, b in ((80, 8), (80, 30), (134, 8), (134, 24), (134, 89), (107, 62), (161, 62), (80, 89)):
        x, y = P(r, b)
        f.append(rivet(x, y, 0.064, 0.019, BRASS))
    for a, b in (((40, 90), (40, 96)), ((96, 114), (96, 118)), ((63, 122), (73, 134)), ((63, 108), (84, 100))):
        (x0, y0), (x1, y1) = P(*a), P(*b)
        f.append(m_(tube, IRON, [[x0, y0, 0.02], [x1, y1, 0.02]], 0.026, n=8))
    return f


def coin():
    q = ngon((0, 0), 0.128, 72)
    f = [rim(q, FLAT(0.036, 0.045, 0.013), PEWTER), thread(q, 0.0065, 0.034)]
    for a in np.arange(4) * math.pi / 2:
        f.append(m_(ball, PEWTER, np.array([math.sin(a) * 0.166, math.cos(a) * 0.166, 0.012]), 0.018, n=6))
    return f


def stick():
    f = [
        rim(
            ngon((0, 0), 0.485),
            [
                (-0.01, -0.03),
                (-0.01, 0.045),
                (0.012, 0.070),
                (0.06, 0.082),
                (0.108, 0.066),
                (0.125, 0.040),
                (0.125, -0.03),
            ],
            IRON,
        ),
        thread(ngon((0, 0), 0.487), 0.009, 0.062),
        thread(ngon((0, 0), 0.588), 0.007, 0.076),
    ]
    # the well: leather, sewn in eight, sinking to an iron cup
    f.append(
        dress(
            grid(
                [
                    [
                        (math.sin(a) * r, math.cos(a) * r, z + 0.010 * abs(math.sin(a * 4)) * (r / 0.48) ** 2)
                        for a in np.linspace(0, 2 * math.pi, 129)
                    ]
                    for r, z in (
                        (0.485, 0.015),
                        (0.44, 0.002),
                        (0.36, -0.022),
                        (0.27, -0.035),
                        (0.20, -0.038),
                        (0.0, -0.04),
                    )
                ],
                True,
            ),
            HIDE[0],
            **HIDE[1],
        )
    )
    f += [rim(ngon((0, 0), 0.215), [(-0.02, -0.05), (-0.01, -0.012), (0.012, -0.008), (0.022, -0.03)], IRON)]
    for i in range(8):
        a = i * math.pi / 4
        d = np.array([math.sin(a), math.cos(a)])
        s = np.array([d[1], -d[0]])
        for k in np.linspace(0.27, 0.45, 7):
            f.append(
                m_(
                    tube,
                    HIDE,
                    [
                        [*(d * k + s * 0.016), -0.012 + 0.04 * max(0, k - 0.36)],
                        [*(d * (k + 0.004)), 0.002 + 0.04 * max(0, k - 0.36)],
                        [*(d * k - s * 0.016), -0.012 + 0.04 * max(0, k - 0.36)],
                    ],
                    0.0045,
                    n=5,
                    col='8a6f4c',
                    wear=0.2,
                )
            )
        if i % 2 == 0:
            f += [
                m_(
                    tube,
                    BRASS,
                    [[*(d * 0.535 + s * 0.045), 0.080], [*(d * 0.580), 0.086], [*(d * 0.535 - s * 0.045), 0.080]],
                    [0.004, 0.011, 0.004],
                    n=6,
                ),
                m_(ball, BRASS, np.array([*(d * 0.530), 0.080]), 0.012, n=6),
            ]
        else:
            f.append(rivet(*(d * 0.540), 0.080, 0.022))
        for o in (-0.26, -0.13, 0.13, 0.26):
            e = np.array([math.sin(a + o), math.cos(a + o)])
            f.append(
                m_(tube, IRON, [[*(e * 0.515), 0.076], [*(e * 0.565), 0.079]], 0.007, n=5, col='14110f', wear=0.1)
            ) if i % 2 == 0 else None
    return f


def knob():
    f = [
        dress(
            grid(
                [
                    [(math.sin(a) * r, math.cos(a) * r, z) for a in np.linspace(0, 2 * math.pi, 73)]
                    for r, z in (
                        (0.225, 0.02),
                        (0.215, 0.07),
                        (0.185, 0.105),
                        (0.14, 0.125),
                        (0.09, 0.128),
                        (0.0, 0.124),
                    )
                ],
                True,
            ),
            HIDE[0],
            **HIDE[1],
        ),
        rim(
            ngon((0, 0), 0.212, 72),
            [(-0.012, 0.0), (-0.012, 0.075), (0.004, 0.088), (0.030, 0.080), (0.042, 0.055), (0.042, -0.02)],
            IRON,
        ),
        thread(ngon((0, 0), 0.204, 72), 0.007, 0.084),
    ]
    f += [
        rivet(math.sin(a) * 0.232, math.cos(a) * 0.232, 0.086, 0.013, BRASS)
        for a in np.arange(8) * math.pi / 4 + math.pi / 8
    ] + [
        rim(
            ngon((0, 0), 0.062, 48),
            [(-0.010, 0.10), (-0.006, 0.136), (0.008, 0.142), (0.020, 0.130), (0.022, 0.11)],
            IRON,
        ),
        m_(ball, BRASS, np.array([0, 0, 0.118]), 0.045, n=9, squash=(1, 1, 0.6)),
    ]
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        d = np.array([math.sin(a), math.cos(a)])
        f.append(
            m_(
                tube,
                HIDE,
                [[*(d * 0.085), 0.128], [*(d * 0.14), 0.126], [*(d * 0.195), 0.100]],
                [0.004, 0.009, 0.004],
                n=6,
                col='1c130d',
            )
        )
    return f


def plaque():
    f = [
        slab(rect((0, 0), 1.72, 0.36, 0.07, 7), 0.0, SLATE, 12),
        rim(
            rect((0, 0), 1.70, 0.34, 0.068, 7),
            [(-0.004, 0.0), (0.004, 0.022), (0.020, 0.034), (0.036, 0.026), (0.044, 0.0), (0.044, -0.02)],
            IRON,
        ),
        thread(rect((0, 0), 1.62, 0.26, 0.055, 7), 0.0055, 0.006),
    ]
    for sx in (1, -1):
        for sy in (1, -1):
            f += [m_(ball, BRASS, np.array([sx * 0.842, sy * 0.162, 0.024]), 0.017, n=6)]
    return f


def bezel():
    r = 0.50
    f = [
        rim(
            ngon((0, 0), r, 128),
            [(-0.012, -0.05), (-0.010, 0.040), (0.006, 0.060), (0.040, 0.058), (0.052, 0.040), (0.052, -0.04)],
            IRON,
        ),
        thread(ngon((0, 0), r - 0.006, 128), 0.0085, 0.055),
        thread(ngon((0, 0), r + 0.052, 128), 0.008, 0.045),
    ]
    for i in range(24):
        a0, a1 = (i + 0.03) / 24 * 2 * math.pi, (i + 0.97) / 24 * 2 * math.pi
        g = np.random.default_rng(i + 41)
        o = g.uniform(-0.016, 0.006)
        t = np.linspace(a0, a1, 6)
        w = r + 0.118 + o + g.uniform(-0.006, 0.006, 6)
        p = np.array(
            [[math.sin(a) * k, math.cos(a) * k] for a, k in zip(t, w)]
            + [[math.sin(a) * (r + 0.058), math.cos(a) * (r + 0.058)] for a in t[::-1]]
        )
        z = 0.034 + g.uniform(-0.008, 0.010)
        f += [slab(p, z, STONE, 5), rim(p, [(-0.001, z + 0.001), (0.005, z - 0.010), (0.005, -0.05)], STONE)]
    f += [
        rivet(math.sin(a) * (r + 0.025), math.cos(a) * (r + 0.025), 0.062, 0.012)
        for a in np.linspace(0, 2 * math.pi, 33)[:-1]
    ]
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        d = np.array([math.sin(a), math.cos(a), 0])
        s = np.array([d[1], -d[0], 0])
        f += [
            m_(
                tube,
                PEWTER,
                [d * (r + 0.02) + [0, 0, 0.05], d * (r + 0.10) + [0, 0, 0.075], d * (r + 0.185) + [0, 0, 0.04]],
                [0.036, 0.040, 0.003],
                n=6,
            ),
            m_(ball, BRASS, d * (r + 0.085) + [0, 0, 0.11], 0.018, n=7),
        ] + [
            m_(
                tube,
                PEWTER,
                curve(
                    [
                        d * (r + 0.045) + s * k * 0.02 + [0, 0, 0.055],
                        d * (r + 0.075) + s * k * 0.085 + [0, 0, 0.060],
                        d * (r + 0.030) + s * k * 0.135 + [0, 0, 0.050],
                    ],
                    10,
                ),
                [0.020, 0.014, 0.002],
                n=6,
            )
            for k in (1, -1)
        ]
    return f


def frame():
    e, i = 1.300, 1.120
    f = [
        rim(
            rect((0, 0), 2 * i, 2 * i, 0.02),
            [
                (-0.002, -0.02),
                (-0.002, 0.028),
                (0.012, 0.042),
                (0.030, 0.034),
                (0.034, 0.020),
                (0.146, 0.020),
                (0.150, 0.038),
                (0.164, 0.046),
                (0.178, 0.034),
                (0.180, -0.02),
            ],
            IRON,
        ),
        thread(rect((0, 0), 2 * i - 0.010, 2 * i - 0.010, 0.02), 0.0075, 0.028),
        thread(rect((0, 0), 2 * i + 0.306, 2 * i + 0.306, 0.05), 0.0065, 0.048),
    ]
    p = 2.645 * 340 / 640 / 4  # four studs to a length that repeats
    for sx in (1, -1):
        for k in (-1.5, -0.5, 0.5, 1.5):
            f += [rivet(sx * (i + 0.090), k * p, 0.026, 0.020), rivet(k * p, sx * (i + 0.090), 0.026, 0.020)]
        for sy in (1, -1):
            c = np.array([sx * (i + 0.062), sy * (i + 0.062)])
            q = ngon(c, 0.082, 64)
            f += [
                slab(ngon(c, 0.10, 64), 0.046, IRON, 6),
                rim(
                    q,
                    [(-0.006, 0.03), (-0.004, 0.066), (0.012, 0.080), (0.030, 0.070), (0.034, 0.04), (0.034, -0.02)],
                    PEWTER,
                ),
                thread(q, 0.007, 0.068),
                m_(ball, BRASS, np.array([*c, 0.062]), 0.030, n=9),
            ]
            f += [
                spike(
                    (*(c + np.array([math.sin(a), math.cos(a)]) * 0.036), 0.058),
                    (*(c + np.array([math.sin(a), math.cos(a)]) * 0.070), 0.052),
                    0.010,
                    BRASS,
                )
                for a in np.arange(8) * math.pi / 4
            ]
            for u, v in (((-sx, 0), (0, -sy)), ((0, -sy), (-sx, 0))):  # a thorn along either side
                u, v = np.array(u, float), np.array(v, float)
                at = lambda a, b, z: [*(c + u * a + v * b), z]
                f += [
                    m_(
                        tube,
                        PEWTER,
                        curve(
                            [
                                at(0.10, 0.030, 0.05),
                                at(0.18, 0.052, 0.060),
                                at(0.27, 0.030, 0.058),
                                at(0.36, 0.058, 0.046),
                            ],
                            16,
                        ),
                        [0.021, 0.018, 0.013, 0.002],
                        n=7,
                    ),
                    m_(
                        tube,
                        PEWTER,
                        curve([at(0.205, 0.046, 0.058), at(0.235, 0.085, 0.056), at(0.285, 0.108, 0.048)], 8),
                        [0.011, 0.008, 0.001],
                        n=6,
                    ),
                    m_(
                        tube,
                        PEWTER,
                        curve([at(0.285, 0.034, 0.056), at(0.310, 0.004, 0.054), at(0.350, -0.012, 0.046)], 8),
                        [0.009, 0.006, 0.001],
                        n=6,
                    ),
                ]
    return f


def close():
    q = ngon((0, 0), 0.122, 72)
    f = [
        slab(ngon((0, 0), 0.13, 48), -0.03, SLATE, 6),
        rim(q, FLAT(0.036, 0.045, 0.013), PEWTER),
        thread(q, 0.0065, 0.034),
    ]
    for a in (0.785, -0.785):
        d = np.array([math.sin(a), math.cos(a)])
        s = np.array([d[1], -d[0]])
        f.append(
            m_(
                tube,
                BONE,
                [[*(d * t), 0.010 + 0.012 * (a > 0)] for t in (-0.068, -0.03, 0.03, 0.068)],
                [0.013, 0.010, 0.010, 0.013],
                n=8,
            )
        )
        f += [
            m_(ball, BONE, np.array([*(d * k * 0.076 + s * o * 0.012), 0.012 + 0.012 * (a > 0)]), 0.0155, n=6)
            for k in (1, -1)
            for o in (1, -1)
        ]
    return f


# size in pixels of the page, the middle of the picture, how many made for each
VIEW = dict(
    sill=(240, 44, (1.2, 0.22), 3),
    dais=(200, 120, (0, 0), 3),
    life=(108, 124, (0, 0.095), 3.2),
    mana=(108, 124, (0, 0.095), 3.2),
    slot=(44, 44, (0, 0), 4),
    cluster=(CW, CH, (CW / 200, CH / 200), 3),
    coin=(38, 38, (0, 0), 4),
    stick=(126, 126, (0, 0), 3),
    knob=(54, 54, (0, 0), 4),
    plaque=(180, 44, (0, 0), 3),
    bezel=(142, 142, (0, 0), 4),
    frame=(264.5, 264.5, (0, 0), 640 / 264.5),
    close=(34, 34, (0, 0), 112 / 34),
)
MAKE = dict(
    sill=sill,
    dais=dais,
    life=lambda: socket('life'),
    mana=lambda: socket('mana'),
    slot=slot,
    cluster=cluster,
    coin=coin,
    stick=stick,
    knob=knob,
    plaque=plaque,
    bezel=bezel,
    frame=frame,
    close=close,
)
NAME = dict(life='seat_life', mana='seat_mana', knob='stick_knob')
if __name__ == '__main__':
    for kind in sys.argv[1:] or VIEW:
        w, h, at, k = VIEW[kind]
        name = NAME.get(kind, kind)
        if kind == 'sill':  # a little is made on either side, so that the ends can be melted together
            im = shoot(sill(), int((w + 60) * k), h * k, (at[0] - 0.0, at[1]), (w + 60) / 100, name, quality=0)
            a = np.asarray(im).astype(float)
            W, M = w * k, 30 * k
            o = a[:, M : M + W].copy()
            t = np.linspace(0, 1, M)[None, :, None]
            o[:, -M:] = o[:, -M:] * (1 - t) + a[:, :M] * t
            Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA').save(
                f'{OUT}/{name}.webp', quality=88, method=6
            )
        elif (
            kind == 'frame'
        ):  # the sides repeat, so the lamp may not fade along them: every side is evened out, and its end melted into its beginning
            from scipy.ndimage import gaussian_filter1d as soft

            a = np.asarray(shoot(frame(), 640, 640, at, w / 100, name, quality=0)).astype(float)
            D, A, B, M = 52, 150, 490, 24
            for turn in range(4):
                t = np.rot90(a, turn)
                strip = t[:D]
                al = strip[..., 3:] / 255
                lum = (strip[..., :3].mean(-1) * al[..., 0]).sum(0) / np.maximum(al[..., 0].sum(0), 1)
                lum = np.clip(lum, 0, np.percentile(lum[A:B], 75))
                low = soft(lum, 34, mode='nearest')
                strip[..., :3] = np.clip(
                    strip[..., :3] * np.clip(low[A:B].mean() / np.maximum(low, 1), 0.5, 2)[None, :, None], 0, 255
                )
                k = np.linspace(0, 1, M)[None, :, None]
                strip[:, B - M : B] = strip[:, B - M : B] * (1 - k) + strip[:, A + M - 1 : A - 1 : -1] * k
                a = np.rot90(t, -turn).copy()
            Image.fromarray(a.astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.webp', quality=88, method=6)
        else:
            shoot(
                MAKE[kind](),
                round(w * k),
                round(h * k),
                at,
                max(w, h) / 100,
                name,
                [(circle(0, 0, SMALL_['r'] - 0.003, 96), 0.2)] if kind in NAME and kind != 'knob' else (),
            )
