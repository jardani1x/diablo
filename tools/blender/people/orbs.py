"""The oak and bronze along the bottom of the screen.
python orbs.py [life mana shelf bell]
life, mana  two wayside shrines, as they stand at a fork in the road: a box of old oak under a shingled gable, with a round window in it.
            An iron sun stands on the ridge of one and an iron moon on the other (440 by 480). hud.py makes smaller ones with the same function.
shelf       the bar between them: two tall windows and four small ones, a frame for a bell, two knobs, the level with a groove on either side (1328 by 360; hud.ts knows where each hole is)
bell        what hangs in the frame, with the window in it shut and open (bell_shut, bell_open: 236 by 260)
The holes are left clear; the page draws glass and light behind them. What phones have instead is in hud.py."""

import sys, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, numpy as np, studio, stuff
from wardrobe import *
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/ui')
BEAM = dict(col='3b2716', wear=0.55, wearc='8e6a40', dirt=1.0, sws=0.9, bump=0.005)
ST = dict(col='2b2b2d', wear=0.5, wearc='76736e', dirt=1.0, sws=0.9, bump=0.004)
GO = dict(col='7a5c2c', rough=0.46, wear=0.6, wearc='c9a35c', dirt=1.0, dirtc='17130b', mott=0.4)


def rope(P, t, turns, mat='wood', closed=False, **kw):
    """Two strands laid round each other along a line of points in the plane of the screen."""
    P = np.asarray(P, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    u = np.linspace(0, d[-1], max(60, int(turns * 15)))
    Q = np.stack([np.interp(u, d, P[:, i]) for i in range(3)], 1)
    T = np.gradient(Q, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    S_ = np.stack([-T[:, 1], T[:, 0], T[:, 2] * 0], 1)
    a = u / d[-1] * turns * 2 * np.pi
    return [
        tube(
            Q + (S_ * np.cos(a + q)[:, None] + np.array([0, 0, 1.0]) * np.sin(a + q)[:, None]) * t * 0.85,
            t,
            mat,
            7,
            not closed,
            **kw,
        )
        for q in (0, np.pi)
    ]


def flower(o, r, mat, back):
    """Six petals in a ring, as they are cut into spinning wheels and gravestones."""
    o = np.asarray(o, float)
    f = [
        tube(
            np.array([[o[0] + math.sin(a) * r, o[1] + math.cos(a) * r, o[2]] for a in np.linspace(0, 2 * np.pi, 33)]),
            r * 0.125,
            'wood',
            6,
            False,
            **back,
        )
    ]
    for i in range(6):
        a = i * math.pi / 3
        R_ = np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1.0]])
        f.append(
            ball(
                o + np.array([math.sin(a), math.cos(a), 0]) * r * 0.49,
                r * 0.49,
                'wood',
                6,
                squash=(0.40, 1, 0.35),
                R=R_,
                **mat,
            )
        )
    return f


def teeth(a, b, t, mat):
    """A row of points hanging under an edge."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = np.linalg.norm(b - a)
    u = (b - a) / L
    F = np.stack([u, np.array([-u[1], u[0], 0]), [0, 0, 1.0]], 1) @ np.array(
        [[0.7071, -0.7071, 0], [0.7071, 0.7071, 0], [0, 0, 1.0]]
    )
    z = max(3, round(L / (t * 1.76)))
    return [box(a + u * (i + 0.5) * L / z, (t, t, t * 1.2), F, 'wood', 0.10, **mat) for i in range(z)]


def lancet(cx, y0, hw, sy, n=10):
    e = hw * 0.5
    r = hw + e
    a = np.pi - np.arange(1, n + 1) / n * math.acos(e / r)
    o = [[cx - hw, y0], [cx - hw, sy]] + [[cx + e + r * math.cos(t), sy + r * math.sin(t)] for t in a]
    return np.array(o + [[2 * cx - x, y] for x, y in o[:-1][::-1]])


# where things are along the shelf, in hundreds of pixels from its middle; hud.ts has the same numbers.
# two tall lights for the two hands, four small ones for the rest, the lantern between them, a knob at either end
TALL, SMALL, KNOBS = (-2.17, -1.21), (0.95, 1.44, 1.93, 2.42), (-2.93, 2.93)
T_ = (0.232, 0.382, 0.69)
S_ = (0.445, 0.205, 0.69)
K_ = (0.64, 0.203)
BAY = 0.62


def shelf():
    """A shelf of old oak, with a bell-frame standing in the middle of it. What hangs in the frame is bell()."""
    f = []
    z3 = lambda p, z: np.c_[p, np.full(len(p), z)]
    OAK = dict(col='2b1e14', wear=0.5, wearc='77593a', dirt=1.0, sws=1.2, bump=0.004)
    s_ = lambda c, d, lie=0, b=0.12: box(c, d, mat='wood', b=b, **{**BEAM, 'lie': lie})
    g = np.random.default_rng(4)
    upright = lambda x0, x1, y0, y1, z, n: [
        box(
            ((x0 + (i + 0.5) * (x1 - x0) / n), (y0 + y1) / 2, z + g.uniform(-0.006, 0.006)),
            ((x1 - x0) / n * 0.975, y1 - y0, 0.12),
            mat='wood',
            b=0.08,
            **{**BEAM, 'col': ('2a1c11', '332213', '241810')[i * 2 % 3]},
        )
        for i in range(n)
    ]
    f += upright(-3.22, 3.22, 0.18, 1.02, -0.12, 26) + [
        box((0, 0.60, -0.20), (6.40, 0.84, 0.06), mat='wood', b=0.02, col='120c08'),
        s_((0, 0.09, 0.02), (6.58, 0.21, 0.30), 1, 0.06),
    ]
    for a, b in ((-3.29, -2.62), (-0.76, -0.56), (0.56, 3.29)):
        f += [
            s_(((a + b) / 2, 1.035, 0.02), (b - a, 0.06, 0.30), 1, 0.15),
            tube([[a, 1.075, 0.175], [b, 1.075, 0.175]], 0.014, 'gold', 8, **GO),
            tube([[a, 1.000, 0.150], [b, 1.000, 0.150]], 0.008, 'gold', 8, **GO),
        ]
    for a, b in ((-3.17, -2.70), (0.72, 3.17)):
        f += teeth((a, 0.995, 0.10), (b, 0.995, 0.10), 0.036, BEAM)
    for y, z, r in ((0.200, 0.175, 0.012), (-0.004, 0.175, 0.012)):
        f.append(tube([[-3.27, y, z], [3.27, y, z]], r, 'gold', 8, **GO))
    # the two tall lights break through the cornice under gables of their own
    for x in TALL:
        y0, hw, sy = T_
        f += [
            tube(z3(lancet(x, y0 - 0.014, hw + 0.020, sy), 0.05), 0.024, 'gold', 8, False, **GO),
            tube(z3(lancet(x, y0 - 0.026, hw + 0.056, sy), 0.02), 0.024, 'black', 8, False, wear=0.8),
        ]
        q = lancet(x, sy - 0.02, hw + 0.100, sy)
        f += [
            tube(z3(q, 0.00), 0.040, 'wood', 6, False, **BEAM),
            *rope(z3(q, 0.055), 0.019, 13, **{**BEAM, 'wear': 0.8}),
            plate(
                lambda u, v, q=q, x=x: np.array(
                    [*(np.array([x, 0.8]) + (q[int(round(u * (len(q) - 1)))] - [x, 0.8]) * v), -0.03]
                ),
                len(q),
                5,
                'wood',
                0.02,
                **BEAM,
            ),
        ]
        top = sy + 1.414 * (hw + 0.1)
        f += [
            tube([[x, top - 0.01, 0.03], [x, top + 0.035, 0.03]], [0.052, 0.040], 'wood', 6, **BEAM),
            tube([[x, top + 0.035, 0.03], [x, top + 0.055, 0.03]], [0.062, 0.062], 'gold', 10, **GO),
        ]
        for sx in (1, -1):
            f.append(ball(np.array([x + sx * (hw + 0.10), sy - 0.03, 0.075]), 0.024, 'gold', 6, **GO))
    for x in (-2.66, -1.69, -0.73):  # buttresses between them, with little finials
        f += [
            s_((x, 0.50, 0.045), (0.058, 0.58, 0.12)),
            s_((x, 0.245, 0.05), (0.085, 0.07, 0.16)),
            tube(
                [[x, 0.78 + 0.22 * i / 11, 0.045] for i in range(12)],
                [0.030, 0.044, 0.030, 0.024, 0.034, 0.046, 0.044, 0.030, 0.020, 0.024, 0.018, 0.004],
                'wood',
                12,
                **BEAM,
            ),
            ball(np.array([x, 0.76, 0.115]), 0.017, 'gold', 6, **GO),
        ]
    # four small lights over a row of tablets
    for x in SMALL:
        y0, hw, sy = S_
        f += [
            tube(z3(lancet(x, y0 - 0.010, hw + 0.013, sy - 0.004), 0.03), 0.016, 'gold', 8, False, **GO),
            tube(z3(lancet(x, y0 - 0.018, hw + 0.030, sy - 0.004), 0.005), 0.014, 'black', 8, False, wear=0.8),
            s_((x, 0.318, 0.02), (0.44, 0.16, 0.06), 1, 0.1),
        ]
    for x in (0.70, 1.195, 1.685, 2.175, 2.67):
        f += [s_((x, 0.56, 0.03), (0.030, 0.72, 0.10)), ball(np.array([x, 0.40, 0.09]), 0.012, 'gold', 5, **GO)]
    # prickets: whatever is ready has a flame standing on it, and the page puts it there
    for x in SMALL + KNOBS:
        f += [
            tube([[x, 1.07, 0.06], [x, 1.105, 0.06]], [0.030, 0.020], 'black', 8, wear=0.8),
            tube([[x, 1.105, 0.06], [x, 1.122, 0.06]], [0.046, 0.046], 'gold', 10, **GO),
        ]
    for x in KNOBS:
        y, r = K_
        f += [
            tube(
                np.array([[x + np.sin(a) * k, y + np.cos(a) * k, z] for a in np.linspace(0, 2 * np.pi, 48)]),
                t,
                m,
                8,
                False,
                **kw,
            )
            for k, t, z, m, kw in (
                (r + 0.029, 0.026, 0.02, 'black', dict(wear=0.8)),
                (r + 0.005, 0.011, 0.045, 'gold', GO),
            )
        ]
        for a in np.arange(4) * np.pi / 2 + np.pi / 4:
            f.append(ball(np.array([x + math.sin(a) * 0.275, y + math.cos(a) * 0.275, 0.03]), 0.018, 'gold', 6, **GO))
    # the bell-frame: two posts, braces, the headstock they carry, and the wheel behind it
    f += upright(-0.60, 0.60, 0.17, 1.07, -0.10, 5)
    for sx in (1, -1):
        x = sx * BAY
        f += [
            box((x, 0.86, 0.06), (0.095, 1.32, 0.16), mat='wood', b=0.12, **OAK),
            s_((x, 0.28, 0.06), (0.15, 0.16, 0.22)),
            box((x, 0.62, 0.06), (0.108, 0.035, 0.175), mat='black', b=0.2, wear=0.7),
            box((x, 1.18, 0.06), (0.108, 0.035, 0.175), mat='black', b=0.2, wear=0.7),
        ] + [ball(np.array([x, y, 0.155]), 0.014, 'gold', 5, **GO) for y in (0.62, 1.18)]
        f += [tube([[x - sx * 0.02, 1.16, 0.03], [x - sx * 0.20, 1.49, 0.03]], [0.034, 0.034], 'wood', 6, **OAK)]
        f += [
            tube(
                [[sx * 0.80, 1.585, 0.06], [sx * 0.90, 1.585, 0.06], [sx * 0.97, 1.585, 0.06]],
                [0.050, 0.040, 0.010],
                'black',
                8,
                wear=0.8,
            )
        ]
    f += (
        [box((0, 1.585, 0.06), (1.60, 0.20, 0.20), mat='wood', b=0.16, **OAK, lie=1)]
        + teeth((-0.76, 1.478, 0.10), (0.76, 1.478, 0.10), 0.040, OAK)
        + [flower((x, 1.585, 0.163), 0.066, {**BEAM, 'wear': 0.9}, OAK)[i] for x in (-0.36, 0, 0.36) for i in range(7)]
        + [
            tube([[-0.79, 1.690, 0.16], [0.79, 1.690, 0.16]], 0.001, 'gold', 4),
            tube([[-0.79, 1.690, 0.16], [0.79, 1.690, 0.16]], 0.010, 'gold', 6, **GO),
            tube([[-0.79, 1.480, 0.16], [0.79, 1.480, 0.16]], 0.010, 'gold', 6, **GO),
        ]
    )
    for x in (-0.70, 0.70):
        f += [
            box((x, 1.585, 0.06), (0.050, 0.215, 0.215), mat='black', b=0.2, wear=0.7),
            ball(np.array([x, 1.585, 0.175]), 0.018, 'gold', 6, **GO),
        ]
    wh = lambda r, t, m, z=-0.10, **k: tube(
        np.array([[np.sin(a) * r, 0.93 + np.cos(a) * r, z] for a in np.linspace(0, 2 * np.pi, 72)]), t, m, 8, False, **k
    )
    f += [wh(0.80, 0.030, 'wood', **OAK), wh(0.80, 0.012, 'gold', -0.062, **GO), wh(0.70, 0.012, 'black', wear=0.8)]
    for i in range(16):
        d = np.array([math.sin(i * math.pi / 8), math.cos(i * math.pi / 8), 0])
        c = np.array([0, 0.93, -0.10])
        if d[1] > -0.3:
            f.append(tube([c + d * 0.3, c + d * 0.80], 0.018, 'wood', 6, **OAK))
        if d[1] > 0.05 and i % 2:
            f.append(tube([c + d * 0.82, c + d * 0.90], [0.022, 0.003], 'gold', 6, **GO))
    # at each end a turned post
    for x in (-3.24, 3.24):
        f += (
            [
                tube(
                    [[x, 0.19 + 1.13 * i / 44, 0.08] for i in range(45)],
                    [
                        0.060
                        + 0.018 * math.exp(-(((i / 44 - 0.5) / 0.10) ** 2))
                        + 0.014 * sum(math.exp(-(((i / 44 - o) / 0.025) ** 2)) for o in (0.08, 0.24, 0.76, 0.92))
                        - 0.012 * sum(math.exp(-(((i / 44 - o) / 0.03) ** 2)) for o in (0.16, 0.84))
                        for i in range(45)
                    ],
                    'wood',
                    14,
                    **BEAM,
                )
            ]
            + [tube([[x, y - 0.012, 0.08], [x, y + 0.012, 0.08]], 0.080, 'black', 12, wear=0.7) for y in (0.26, 1.25)]
            + [ball(np.array([x, 1.385, 0.08]), 0.058, 'gold', 9, **GO)]
        )
    # the plate with the level on it, under the lantern; wind on one side of it and learning on the other
    q = np.array([[-0.44, 0.0], [0.44, 0.0], [0.53, 0.10], [0.44, 0.205], [-0.44, 0.205], [-0.53, 0.10]])
    q = np.r_[q, q[:1]]
    f += [
        box((0, 0.10, 0.16), (0.94, 0.185, 0.06), mat='black', b=0.2, wear=0.4),
        tube(z3(q, 0.205), 0.017, 'gold', 8, False, **GO),
    ]
    for a, b in GROOVES:
        f.append(
            tube(
                z3(np.array([[a, 0.055], [b, 0.055], [b, 0.145], [a, 0.145], [a, 0.055]]), 0.175),
                0.009,
                'gold',
                6,
                False,
                **GO,
            )
        )
    return f


GROOVES = ((-3.12, -0.62), (0.62, 3.12))
BRONZE = dict(col='3f3120', rough=0.42, wear=0.7, wearc='b08c50', dirt=1.0, dirtc='1b2420', mott=0.5)
WIN = (0.52, 0.225, 0.80)  # the opening in the bell: its foot, half its width, where its arch begins
SLITS = [(sx * 0.118, y) for y in (0.578, 0.690, 0.802, 0.914) for sx in (1, -1)]


def bell(open_=False):
    """The Ember burns where the clapper used to be: a parish bell with a window cut in it, hung in the frame of shelf().
    Shut, its two leaves are pierced, and the page draws the light behind the holes. Open, they stand out to either side."""
    P = [
        (0.0, 1.245),
        (0.10, 1.245),
        (0.19, 1.225),
        (0.265, 1.165),
        (0.300, 1.08),
        (0.312, 0.96),
        (0.325, 0.82),
        (0.345, 0.68),
        (0.380, 0.56),
        (0.430, 0.46),
        (0.480, 0.385),
        (0.500, 0.345),
        (0.492, 0.315),
        (0.455, 0.305),
        (0.44, 0.33),
    ]
    P = curve(np.array([(r, y, 0) for r, y in P]), 40)[:, :2]
    f = [
        dress(
            grid(
                [
                    [
                        (math.sin(a) * max(r, 0.001), y, math.cos(a) * max(r, 0.001))
                        for a in np.linspace(0, 2 * math.pi, 73)
                    ]
                    for r, y in P
                ],
                True,
            ),
            'gold',
            **BRONZE,
        )
    ]
    R_ = lambda y: float(np.interp(-y, -P[:, 1][:34], P[:, 0][:34]))
    for y, t in ((1.150, 0.010), (1.120, 0.006), (0.455, 0.010), (0.425, 0.006), (0.375, 0.012)):
        f.append(
            tube(
                np.array(
                    [
                        [math.sin(a) * (R_(y) + 0.003), y, math.cos(a) * (R_(y) + 0.003)]
                        for a in np.linspace(0, 2 * math.pi, 64)
                    ]
                ),
                t,
                'gold',
                6,
                False,
                **GO,
            )
        )
    # the crown it hangs by
    f += (
        [
            tube(
                curve(
                    [[sx * 0.055, 1.23, 0.06], [sx * 0.13, 1.31, 0.06], [sx * 0.11, 1.41, 0.06], [0, 1.45, 0.06]], 14
                ),
                0.026,
                'gold',
                8,
                **BRONZE,
            )
            for sx in (1, -1)
        ]
        + [
            tube([[0, 1.22, 0.02], [0, 1.52, 0.02]], 0.036, 'gold', 8, **BRONZE),
            box((0, 1.475, 0.08), (0.30, 0.045, 0.12), mat='black', b=0.2, wear=0.7),
        ]
        + [ball(np.array([x, 1.475, 0.15]), 0.013, 'gold', 5, **GO) for x in (-0.11, 0.11)]
    )
    y0, hw, sy = WIN
    Z = 0.52
    z3 = lambda p, z: np.c_[p, np.full(len(p), z)]
    f += [
        tube(z3(lancet(0, y0 - 0.012, hw + 0.016, sy), Z), 0.020, 'black', 8, False, wear=0.85),
        tube(z3(lancet(0, y0 - 0.012, hw + 0.036, sy), Z - 0.02), 0.014, 'gold', 8, False, **GO),
    ]
    for sx in (1, -1):
        for y in (0.60, 0.82):
            f.append(
                tube(
                    [[sx * (hw + 0.018), y - 0.030, Z + 0.01], [sx * (hw + 0.018), y + 0.030, Z + 0.01]],
                    0.022,
                    'black',
                    8,
                    wear=0.85,
                )
            )
    e = hw * 0.5
    r = hw + e
    arch = lambda x: (
        sy + math.sqrt(max(0, r * r - (abs(x) + e) ** 2)) if abs(x) < hw else sy
    )  # how high the opening is, so far from its middle
    leaf = lambda sx, at: plate(
        lambda u, v: at(sx, u, y0 + (arch(sx * hw * (1 - u)) - y0) * v),
        9,
        12,
        'black',
        0.012,
        wear=0.75,
        wearc='7d6a4c',
    )
    if not open_:
        f += (
            [leaf(sx, lambda sx, u, y: np.array([sx * hw * (1 - u), y, Z - 0.015])) for sx in (1, -1)]
            + [tube([[0, y0, Z], [0, arch(0), Z]], 0.009, 'gold', 6, **GO)]
            + [
                tube(
                    np.array(
                        [
                            [sx * 0.036 + math.sin(a) * 0.020, 0.746 + math.cos(a) * 0.020, Z + 0.01]
                            for a in np.linspace(0, 2 * math.pi, 16)
                        ]
                    ),
                    0.006,
                    'gold',
                    5,
                    False,
                    **GO,
                )
                for sx in (1, -1)
            ]
        )
    else:
        t = 2.45  # how far round they have swung
        at = lambda sx, u, y: np.array(
            [sx * (hw + 0.022 - math.cos(t) * hw * 1.12 * u), y, Z + 0.012 + math.sin(t) * hw * u]
        )
        f += [leaf(sx, at) for sx in (1, -1)]
        for sx in (1, -1):
            f.append(
                tube(
                    [
                        at(sx, u, y) + [0, 0, 0.012]
                        for u, y in [(0, y0)] + [(1, y0)] + [(u, arch(hw * (1 - u))) for u in np.linspace(1, 0, 9)]
                    ],
                    0.008,
                    'gold',
                    6,
                    **GO,
                )
            )
            f += [ball(at(sx, 0.5, y) + [0, 0, 0.02], 0.013, 'gold', 5, **GO) for y in (0.60, 0.74, 0.88)]
    return f


def slit(x, y, w=0.046, h=0.050):
    return [
        (x - w, y),
        (x, y - h * 0.8),
        (x + w, y),
        (x + w * 0.72, y + h * 0.5),
        (x, y + h),
        (x - w * 0.72, y + h * 0.5),
    ]


def shrine(kind, c, r, w, eave, foot, th, gap, k, fin):
    """c, r: the middle of the window and its radius. w: half the width of the box; eave: how far out the roof comes; foot: what it stands on.
    th, gap: how steep the roof is, and how far from the middle of the window it passes. k: how thick everything is. fin: how large the iron on the ridge."""
    f = []
    cx, cy = c
    day = kind == 'life'
    g = np.random.default_rng(3 if day else 8)
    si, co = math.sin(th), math.cos(th)
    line = lambda x, d: cy + (d - abs(x) * si) / co
    OAK = dict(
        col='3b2716' if day else '322d28', wear=0.6, wearc='8e6a40' if day else '867d6e', dirt=1.0, sws=0.8, bump=0.005
    )
    DARK = {**OAK, 'col': '21160d' if day else '1f1c19'}
    LIE = {**OAK, 'lie': 1}
    TONE = [{**OAK, 'col': x} for x in (('3b2716', '442e1b', '322012') if day else ('322d28', '3b352e', '2a2622'))]
    IRON = dict(col='5a5550', rough=0.42, wear=0.9, wearc='b9b1a5', dirt=0.7, rust=0.08, bump=0.002)
    N = 7
    ring = lambda q, t, z, mat, **kw: tube(
        np.array([[cx + math.sin(a) * q, cy + math.cos(a) * q, z] for a in np.linspace(0, 2 * np.pi, 97)]),
        t,
        mat,
        12,
        False,
        **kw,
    )
    # the box: seven upright boards, none quite like the next, and the dark behind them
    f.append(
        plate(
            lambda u, v: np.array([cx + lerp(-w, w, u) * 0.99, lerp(foot, line(lerp(-w, w, u), gap), v), -0.11 * k]),
            15,
            9,
            'wood',
            0.02 * k,
            **DARK,
        )
    )
    for i in range(N):
        x0, x1 = -w + 2 * w * (i + 0.02) / N, -w + 2 * w * (i + 0.98) / N
        z = -0.05 * k + g.uniform(-0.008, 0.008) * k
        f.append(
            plate(
                lambda u, v, x0=x0, x1=x1, z=z: np.array(
                    [
                        cx + lerp(x0, x1, u),
                        lerp(foot, line(lerp(x0, x1, u), gap + 0.02 * k), v),
                        z + 0.010 * k * math.sin(math.pi * u) ** 0.5,
                    ]
                ),
                7,
                22,
                'wood',
                0.03 * k,
                **TONE[i * 2 % 3],
            )
        )
    # two posts at its corners: turned for the day, twisted for the night
    for sx in (1, -1):
        x = cx + sx * (w + 0.01 * k)
        y0, y1 = foot, line(w, gap) - 0.01 * k
        H = y1 - y0
        ys = np.linspace(0, 1, 90)
        if day:
            bead = lambda t: (
                0.052
                + 0.020 * np.exp(-(((t - 0.10) / 0.030) ** 2))
                + 0.020 * np.exp(-(((t - 0.90) / 0.030) ** 2))
                + 0.024 * np.exp(-(((t - 0.5) / 0.11) ** 2))
                + 0.014 * np.exp(-(((t - 0.27) / 0.022) ** 2))
                + 0.014 * np.exp(-(((t - 0.73) / 0.022) ** 2))
                - 0.012 * np.exp(-(((t - 0.19) / 0.03) ** 2))
                - 0.012 * np.exp(-(((t - 0.81) / 0.03) ** 2))
            )
            f.append(tube([[x, y0 + H * t, 0.05 * k] for t in ys], [bead(t) * k for t in ys], 'wood', 14, **OAK))
        else:
            f += [
                tube(
                    [
                        [x + math.cos(t * 15 + q) * 0.026 * k, y0 + H * t, 0.05 * k + math.sin(t * 15 + q) * 0.026 * k]
                        for t in ys
                    ],
                    0.034 * k,
                    'wood',
                    9,
                    **OAK,
                )
                for q in (0, math.pi)
            ]
            f += [
                tube([[x, y0 + H * t0, 0.05 * k], [x, y0 + H * t0 + 0.06 * k, 0.05 * k]], 0.070 * k, 'wood', 14, **OAK)
                for t0 in (0.0, 0.93)
            ]
        for t in (0.06, 0.94) if day else (0.10, 0.90):
            f.append(
                tube(
                    [[x, y0 + H * t - 0.008 * k, 0.05 * k], [x, y0 + H * t + 0.008 * k, 0.05 * k]],
                    0.076 * k,
                    'black',
                    14,
                    wear=0.7,
                )
            )
    # round the window: a dark moulding, a rope carved on it, a lip of bell-bronze, and a nail for each of the eight hours
    q = r + 0.088 * k
    f += [
        ring(r + 0.060 * k, 0.062 * k, 0.0, 'wood', **DARK),
        ring(r + 0.012 * k, 0.017 * k, 0.058 * k, 'gold', **GO),
        ring(q + 0.042 * k, 0.012 * k, 0.045 * k, 'gold', **GO),
    ]
    f += rope(
        [[cx + math.sin(a) * q, cy + math.cos(a) * q, 0.055 * k] for a in np.linspace(0, 2 * np.pi, 361)],
        0.020 * k,
        round(q / k * 66),
        closed=True,
        **{**OAK, 'wear': 0.8},
    )
    for i in range(8):
        a = i * math.pi / 4
        e = 1.35 if i == 0 else 1
        f += [
            ball(
                np.array([cx + math.sin(a) * q, cy + math.cos(a) * q, 0.078 * k]),
                0.034 * k * e,
                'gold',
                8,
                squash=(1, 1, 0.7),
                **GO,
            ),
            ball(
                np.array([cx + math.sin(a) * q, cy + math.cos(a) * q, 0.102 * k]), 0.012 * k * e, 'black', 5, wear=0.8
            ),
        ]
    # a flower with six petals cut into either lower corner
    for sx in (1, -1):
        f += flower((cx + sx * (w - 0.150 * k), foot + 0.135 * k, -0.018 * k), 0.088 * k, {**OAK, 'wear': 0.9}, DARK)
    # the roof: two boards that meet, shingles along the top of them, teeth along the foot, and a turned drop at either end
    for sx in (1, -1):
        u, n = np.array([sx * co, -si, 0]), np.array([sx * si, co, 0])
        F = np.stack([u * sx, n, [0, 0, 1.0]], 1)
        L = eave / co
        mid = np.array([cx, cy, 0])
        at = lambda s, d, z: mid + np.array([0, gap / co, 0]) + u * s + n * d + np.array([0, 0, z])
        f += [
            box(at(L / 2, 0.052 * k, 0.06 * k), (L, 0.100 * k, 0.15 * k), F, 'wood', 0.10, **LIE),
            tube(
                [at(0.03 * k, 0.080 * k, 0.140 * k), at(L - 0.02 * k, 0.080 * k, 0.140 * k)], 0.007 * k, 'gold', 6, **GO
            ),
            box(at(L / 2, 0.118 * k, 0.02 * k), (L * 1.01, 0.030 * k, 0.24 * k), F, 'wood', 0.10, **DARK),
        ]
        m = max(5, round(L / (0.135 * k)))
        f += [ball(at((i + 0.5) * L / m, 0.040 * k, 0.136 * k), 0.013 * k, 'gold', 5, **GO) for i in range(m)]
        for i in range(m):
            t = -0.17 * sx
            R2 = F @ np.array([[math.cos(t), -math.sin(t), 0], [math.sin(t), math.cos(t), 0], [0, 0, 1.0]])
            f.append(
                box(
                    at((i + 0.55) * L / m, 0.150 * k + g.uniform(-0.004, 0.004), 0.03 * k),
                    (L / m * 1.30, 0.034 * k, (0.28 + g.uniform(-0.02, 0.02)) * k),
                    R2,
                    'wood',
                    0.12,
                    **TONE[i % 3],
                )
            )
        f += teeth(at(0.04 * k, 0, 0.075 * k), at(L - 0.03 * k, 0, 0.075 * k), 0.050 * k, OAK)
        e = at(L - 0.05 * k, -0.01 * k, 0.06 * k)
        f += [
            tube(
                [e, e - [0, 0.05 * k, 0], e - [0, 0.085 * k, 0], e - [0, 0.13 * k, 0], e - [0, 0.175 * k, 0]],
                [0.020 * k, 0.022 * k, 0.038 * k, 0.020 * k, 0.003 * k],
                'wood',
                10,
                **OAK,
            )
        ]
    top = cy + gap / co
    f += [
        box((cx, top + 0.035 * k, 0.06 * k), (0.10 * k, 0.16 * k, 0.20 * k), mat='wood', b=0.12, **DARK),
        ball(np.array([cx, top + 0.035 * k, 0.165 * k]), 0.026 * k, 'gold', 7, **GO),
    ]
    # what stands on the ridge is wrought iron
    y0 = top + 0.115 * k
    o = np.array([cx, y0 + 0.56 * fin, 0.05 * k])
    iron = lambda p, t, n=8, cap=True: tube(p, t, 'iron', n, cap, **IRON)
    f += [
        iron([[cx, y0, 0.05 * k], [cx, o[1] - 0.2 * fin, 0.05 * k]], [0.030 * k, 0.018 * k]),
        tube([[cx, y0 + 0.01 * k, 0.05 * k], [cx, y0 + 0.035 * k, 0.05 * k]], 0.042 * k, 'gold', 10, **GO),
    ]
    P = lambda a, d: o + np.array([math.sin(a) * d, math.cos(a) * d, 0]) * fin
    if day:
        f += [
            iron([P(a, 0.20) for a in np.linspace(0, 2 * np.pi, 49)], 0.036 * fin, 8, False),
            ball(o, 0.095 * fin, 'gold', 9, squash=(1, 1, 0.5), **GO),
        ]
        for i in range(12):
            a = i * math.pi / 6
            f.append(
                iron([P(a, 0.22), P(a, 0.38), P(a, 0.54)], [0.040 * fin, 0.030 * fin, 0.004])
                if i % 2 == 0
                else iron(
                    [P(a + math.sin(t * 6.28) * 0.10, 0.22 + 0.24 * t) for t in np.linspace(0, 1, 14)],
                    [0.026 * fin, 0.022 * fin, 0.004],
                    6,
                )
            )
    else:
        b = np.linspace(0.85, 2 * np.pi - 0.85, 60) + math.pi / 2
        f += [
            iron(
                [P(a, 0.34) for a in b],
                [0.006 * fin, 0.060 * fin, 0.092 * fin, 0.100 * fin, 0.092 * fin, 0.060 * fin, 0.006 * fin],
                10,
            ),
            iron([P(math.pi, 0.34), P(math.pi, 0.44)], 0.03 * fin),
        ]
        s = o + np.array([0.07 * fin, 0, 0])
        f += [
            tube(
                [
                    s - np.array([math.sin(a), math.cos(a), 0]) * 0.13 * fin,
                    s,
                    s + np.array([math.sin(a), math.cos(a), 0]) * 0.13 * fin,
                ],
                [0.004 * fin, 0.032 * fin, 0.004 * fin],
                'gold',
                6,
                **GO,
            )
            for a in np.arange(4) * math.pi / 4
        ]
    return f


def footing(w, y, k, col='2a1c11'):
    """What a shrine stands on: a course of field stones, and an oak sill held by iron."""
    f = []
    g = np.random.default_rng(5)
    n = 7
    o = np.sort(np.r_[-w, np.linspace(-w, w, n + 1)[1:-1] + g.uniform(-0.03, 0.03, n - 1) * w, w])
    f += [
        box(
            ((a + b) / 2, y + 0.045 * k, 0.02),
            (b - a - 0.008, (0.100 + g.uniform(-0.006, 0.006)) * k, 0.34 * k),
            mat='stone',
            b=0.28,
            **ST,
        )
        for a, b in zip(o, o[1:])
    ]
    f += [
        box(
            (0, y + 0.145 * k, 0.02),
            (w * 1.86, 0.105 * k, 0.30 * k),
            mat='wood',
            b=0.10,
            col=col,
            wear=0.6,
            wearc='7d6a50',
            dirt=1.0,
            sws=0.8,
            bump=0.004,
            lie=1,
        )
    ] + [
        box((x, y + 0.145 * k, 0.02), (0.055 * k, 0.118 * k, 0.33 * k), mat='black', b=0.2, wear=0.7)
        for x in (-w * 0.80, w * 0.80)
    ]
    return f


BIG = dict(c=(0, 0.845), r=0.60, w=0.80, eave=0.985, foot=0.19, th=math.radians(36), gap=0.765, k=1.0, fin=0.50)


def hole(sc, pts, z=0.02):
    """A hole clean through: pts is an outline in x, y."""
    me = bpy.data.meshes.new('hole')
    me.from_pydata([(x, -z, y) for x, y in pts], [], [tuple(range(len(pts)))])
    o = bpy.data.objects.new('hole', me)
    sc.collection.objects.link(o)
    m = bpy.data.materials.new('hole')
    m.use_nodes = True
    m.node_tree.nodes.clear()
    a, b = m.node_tree.nodes.new('ShaderNodeHoldout'), m.node_tree.nodes.new('ShaderNodeOutputMaterial')
    m.node_tree.links.new(a.outputs[0], b.inputs[0])
    me.materials.append(m)


circle = lambda x, y, r, n=72: [
    (x + math.sin(a) * r, y + math.cos(a) * r) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)
]


def shoot(f, W, H, at, span, out, holes=(), samples=40, quality=88):
    """Pieces to a clear picture, W by H, `span` units across its longer side."""
    orient(f)
    sc = studio.clear()
    mats = {}
    for i, m in enumerate(f):
        stuff.curve(m)
        k = stuff.key(m.mat)
        if k not in mats:
            mats[k] = stuff.build(m.mat)[0]
        studio.add(m, f'p{i}', mats[k])
    for h in holes:
        hole(sc, *h)
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.30, 0.34, 0.45, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.55
    x0, y0 = at
    to = (x0, 0, y0)
    k = max(1, span / 6.64) if span > 3 else 0.42
    [
        studio.light('AREA', (x0 + x * k, y * k, y0 + z * k), e * k * k, c, s_ * k, to)
        for x, y, z, e, c, s_ in (
            (-3.4, -4.2, 2.65, 620, (1, 0.84, 0.64), 2.0),
            (3.6, -1.2, 2.65, 260, (0.55, 0.7, 1), 1.5),
            (0, -4.5, -3.95, 170, (1, 0.7, 0.45), 2.4),
        )
    ]
    for l in sc.objects:
        if l.type == 'LIGHT':
            l.visible_camera = False
    cam = bpy.data.cameras.new('c')
    cam.type = 'ORTHO'
    cam.ortho_scale = span
    o = bpy.data.objects.new('c', cam)
    o.location = (x0, -8, y0)
    o.rotation_euler = (math.pi / 2, 0, 0)
    sc.collection.objects.link(o)
    sc.camera = o
    sc.render.resolution_x, sc.render.resolution_y = W, H
    sc.render.film_transparent = True
    sc.cycles.samples = samples
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    p = os.path.join(os.environ.get('S', '/tmp'), f'hud_{out}.png')
    sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    im = Image.open(p).convert('RGBA')
    quality and im.save(f'{OUT}/{out}.webp', quality=quality, method=6)
    print(out, W, H, quality and os.path.getsize(f'{OUT}/{out}.webp') // 1024, 'kB')
    return im


if __name__ == '__main__':
    for kind in sys.argv[1:] or ('life', 'mana', 'shelf', 'bell'):
        if kind == 'shelf':
            shoot(
                shelf(),
                1328,
                360,
                (0, 0.88),
                6.64,
                'shelf',
                [(lancet(x, *T_), 0.012) for x in TALL]
                + [(lancet(x, *S_), 0.006) for x in SMALL]
                + [(circle(x, *K_), 0.012) for x in KNOBS]
                + [
                    ([(a + 0.008, 0.063), (b - 0.008, 0.063), (b - 0.008, 0.137), (a + 0.008, 0.137)], 0.1745)
                    for a, b in GROOVES
                ],
            )
        elif kind == 'bell':
            for o in (False, True):
                shoot(
                    bell(o),
                    236,
                    260,
                    (0, 0.90),
                    1.30,
                    'bell_open' if o else 'bell_shut',
                    [(lancet(0, *WIN), 0.519)] if o else [(slit(x, y), 0.521) for x, y in SLITS],
                )
        else:
            shoot(
                shrine(kind, **BIG) + footing(0.86, 0.0, 1.0, '2a1c11' if kind == 'life' else '2a2622'),
                440,
                480,
                (0, 1.235),
                2.52,
                'orb_' + kind,
                [(circle(0, BIG['c'][1], BIG['r'] - 0.004, 96), 0.2)],
            )
