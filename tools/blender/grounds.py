"""The thirteen grounds, each built as a small landscape and photographed from above by Cycles.
python grounds.py [names...] [--size 1024] [--out dir]"""

import sys, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *

C = lambda *h: np.array([srgb(q) for q in h])
GRASS = C('4b4a26', '6a6233', '7d7040', '3c4222', '8a7b4c')
DEAD = C('6b5636', '7c6540', '4d3b25', '8b7650', '5a4129')
EARTH = C('4a3a2b', '3a2d22', '5b4836')
STONE = C('77736b', '8a857a', '5e5b57', '6d665a')
BONE = C('b8a987', 'a5936f', 'cabd9d', '8c7a58')


def soil(F, dark=1.0, wet=0, seed_big=1.2):
    """Trodden earth: broad swells, clods, grit."""
    a, b, c, d = F.noise(seed_big), F.noise(0.25), F.noise(0.06), F.noise(0.02, slope=1.2)
    e, i, p = F.cells(int(260 * F.T**2), 1, 0.03, 0.12)
    clod = step(0, 0.03, e) * F.rng.random(len(p))[i]
    h = a * 0.014 + b * 0.007 + c * 0.0035 + d * 0.0012 + clod * 0.012
    t = np.clip(0.5 + 0.22 * b + 0.16 * d + 0.12 * a, 0, 1)
    col = mix(EARTH[1], EARTH[2], t) * (0.8 + 0.22 * np.clip(c, -1.5, 1.5) * 0.5 + 0.12 * clod)[..., None] * dark
    return h, col, np.clip(0.95 - wet * step(0.2, -0.8, a + b * 0.4), 0.1, 1)


def grit(s, n, lo, hi, colors=STONE, where=None, **k):
    r = s.F.rng
    s.strew(
        'grit%d' % len(bpy.data.objects),
        [pebble(r, 1) for _ in range(8)],
        s.F.scatter(n, where),
        lo * (hi / lo) ** (r.random(n) ** 2.2),
        colors,
        sink=0.25,
        **k,
    )


def stones(s, n, lo, hi, colors=STONE, where=None, sink=0.35, sub=3, **k):
    r = s.F.rng
    s.strew(
        'stone%d' % len(bpy.data.objects),
        [pebble(r, sub) for _ in range(10)],
        s.F.scatter(n, where),
        lo * (hi / lo) ** (r.random(n) ** 1.8),
        colors,
        sink=sink,
        **k,
    )


def paving(F, n, gap, relax=3, dome=0.012, warp=0.02, tilt=0.03, wear=1.0):
    """Stones laid by hand: which stone, how far to its edge, and its own height, lean and dome."""
    e, i, p = F.cells(n, relax, warp, 0.5)
    r = F.rng
    edge = step(gap * 0.35, gap * 1.9, e + 0.0028 * F.noise(0.12, slope=2.2) * wear)
    dx = (F.X - p[i][..., 0] + F.T / 2) % F.T - F.T / 2
    dy = (F.Y - p[i][..., 1] + F.T / 2) % F.T - F.T / 2
    m = len(p)
    up = (
        r.normal(0, 0.006, m)[i]
        + r.normal(0, tilt, m)[i] * dx
        + r.normal(0, tilt, m)[i] * dy
        + dome * np.clip(e / 0.12, 0, 1) ** 0.6
    )
    return e, i, edge, up, r.random(m)[i], r.random(m)[i]


# ---- each returns a stage ready to be photographed
def heath(F, s):
    h, col, ro = soil(F)
    g = step(-0.7, 0.6, F.noise(0.9))
    s.ground(h, col, ro)
    r = F.rng
    grit(s, 2600, 0.004, 0.016)
    stones(s, 26, 0.03, 0.09)
    s.strew(
        'dead',
        [blades(r, 16, 0.13, 0.0035, 1.3) for _ in range(12)],
        F.scatter(1500),
        r.uniform(0.6, 1.3, 1500),
        DEAD,
        0.9,
        tilt=0.3,
    )
    s.strew(
        'grass',
        [blades(r, 18, 0.17, 0.004, 0.9) for _ in range(14)],
        F.scatter(3400, 0.12 + 0.88 * g),
        r.uniform(0.6, 1.25, 3400),
        GRASS,
        0.85,
        tilt=0.25,
        vary=0.22,
    )
    s.strew(
        'straw',
        [
            (
                np.array([[-0.5, 0, 0], [0.5, 0.06, 0], [0.5, 0.075, 0.01], [-0.5, 0.014, 0.01]]),
                np.array([[0, 1, 2], [0, 2, 3]]),
                np.full(4, 0.7),
            )
        ],
        F.scatter(1300),
        r.uniform(0.05, 0.16, 1300),
        DEAD * 1.2,
        0.8,
        tilt=0.12,
        up=0.06,
    )


def dirt(F, s):
    h, col, ro = soil(F, 1.1)
    rut = np.exp(-(((np.abs(np.sin(F.X / F.T * TAU + 0.4 * F.noise(2.0) * 0.3)) - 0.5) / 0.18) ** 2))
    s.ground(h - rut * 0.012, col * (1 - 0.12 * rut)[..., None], ro)
    grit(s, 9000, 0.003, 0.02)
    stones(s, 130, 0.015, 0.06, sink=0.4)
    r = F.rng
    s.strew(
        'twig',
        [twig(r) for _ in range(6)],
        F.scatter(70),
        r.uniform(0.05, 0.16, 70),
        DEAD * 0.8,
        0.85,
        tilt=0.08,
        up=0.02,
    )
    s.strew(
        'bits', [leaf(r, 1) for _ in range(5)], F.scatter(90), r.uniform(0.02, 0.04, 90), DEAD, 0.8, tilt=0.3, up=0.1
    )


def leaves(F, s):
    h, col, ro = soil(F, 0.7)
    s.ground(h, col, ro)
    r = F.rng
    pal = C('7a4a22', '8f5f2c', '5c3a1f', '6b4a2a', '9a7238', '4a2f1c', '7d3d1c')
    L = [leaf(r, k) for k in (0, 0, 0, 0, 1, 1, 1, 1, 1, 2)]
    for i, (n, up) in enumerate(((5200, 0.05), (4200, 0.25), (2600, 0.5))):
        s.strew(
            'l%d' % i,
            L,
            F.scatter(n),
            r.uniform(0.055, 0.115, n),
            pal * (0.62 + 0.22 * i),
            0.72,
            tilt=0.38,
            up=up,
            jitter=0.02,
            vary=0.28,
        )
    s.strew(
        'twig',
        [twig(r) for _ in range(8)],
        F.scatter(130),
        r.uniform(0.09, 0.34, 130),
        DEAD * 0.75,
        0.85,
        tilt=0.1,
        up=0.15,
        jitter=0.03,
    )
    s.strew(
        'fern',
        [blades(r, 10, 0.13, 0.004, 1.1) for _ in range(6)],
        F.scatter(260, step(0.3, 1.4, F.noise(0.8)) + 0.02),
        r.uniform(0.6, 1.1, 260),
        GRASS,
        0.8,
    )


def mud(F, s):
    a = F.noise(1.1)
    h, col, ro = soil(F, 0.62, 0)
    e, i, p = F.cells(240, 1, 0.05, 0.3)
    pool = step(-0.1, -0.75, a + 0.35 * F.noise(0.3))
    h = h * (1 - 0.7 * pool) + a * 0.012 + 0.008 * F.noise(0.12) * (1 - pool)
    print_ = np.zeros_like(h)
    s.ground(h, col * (1 - 0.35 * pool)[..., None], np.clip(0.62 - 0.5 * pool, 0.06, 1))
    r = F.rng
    grit(s, 2200, 0.003, 0.014, STONE * 0.7)
    s.strew(
        'reed',
        [blades(r, 12, 0.2, 0.0045, 1.2) for _ in range(10)],
        F.scatter(620, 1.02 - pool),
        r.uniform(0.6, 1.2, 620),
        GRASS * 0.75,
        0.6,
    )
    s.strew(
        'rot',
        [leaf(r, k) for k in (1, 2, 2)],
        F.scatter(500),
        r.uniform(0.03, 0.08, 500),
        DEAD * 0.55,
        0.4,
        tilt=0.1,
        up=0.05,
    )


def slag(F, s):
    h, col, ro = soil(F, 0.55)
    s.ground(h, col * np.array([1.1, 0.95, 0.9]), ro)
    pal = C('3a3432', '2b2829', '4d3d33', '5b3a28', '1f1d20')
    grit(s, 12000, 0.004, 0.02, pal)
    r = F.rng
    s.strew(
        'clinker',
        [shard(r) for _ in range(12)] + [pebble(r, 2) for _ in range(6)],
        F.scatter(2600),
        0.012 * 6 ** (r.random(2600) ** 1.7),
        pal,
        0.55,
        tilt=0.6,
        sink=0.2,
        vary=0.3,
    )
    stones(s, 60, 0.04, 0.11, pal, sink=0.3)


def cobble(F, s):
    e, i, m, up, a, b = paving(F, int(26 * F.T**2), 0.011, 5, 0.034, 0.012, 0.09)
    own = np.array(C('57565a', '6b655c', '45454b', '7b7264', '5d5148', '393a40', '685a50'))[F.rng.integers(0, 7, 4000)][
        i
    ]
    n1, n2 = F.noise(0.12), F.noise(0.025, slope=1.1)
    h = m * (0.045 + up + 0.0022 * n1 + 0.0008 * n2) + (1 - m) * (0.012 + 0.004 * n2)
    col = own * ((0.8 + 0.35 * a) * (0.86 + 0.12 * n1 + 0.07 * n2))[..., None]
    col = mix(EARTH[1] * 0.8, col, step(0.2, 0.9, m))
    s.ground(h, col, np.clip(0.93 - 0.3 * m * step(0.03, 0.06, e), 0.3, 1))
    joint = step(0.012, 0.003, e)
    grit(s, 5200, 0.003, 0.009, EARTH * 1.3, joint + 0.03)
    r = F.rng
    s.strew(
        'weed',
        [blades(r, 7, 0.05, 0.0025, 1.0) for _ in range(6)],
        F.scatter(420, joint * step(-0.2, 1, F.noise(0.8)) + 1e-4),
        r.uniform(0.5, 1.1, 420),
        GRASS,
        0.85,
    )


def slabs(F, n, rows=None):
    """Sawn slabs in courses of uneven width."""
    r = F.rng
    rows = rows or 6
    hgt = F.T / rows
    wx, wy = F.X + 0.004 * F.noise(0.3), F.Y + 0.004 * F.noise(0.3)
    row = np.floor((wy % F.T) / hgt).astype(int) % rows
    e = np.full(F.X.shape, 9.0, np.float32)
    idx = np.zeros(F.X.shape, int)
    k = 0
    cx = np.zeros_like(e)
    for q in range(rows):
        m = max(3, int(round(n + r.integers(-1, 2))))
        w = r.uniform(0.75, 1.3, m)
        c = np.concatenate([[0], np.cumsum(w / w.sum())]) * F.T
        off = r.uniform(0, F.T)
        on = row == q
        x = (wx[on] - off) % F.T
        j = np.clip(np.searchsorted(c, x, 'right') - 1, 0, m - 1)
        y = (wy[on] % F.T) - q * hgt
        e[on] = np.minimum(np.minimum(x - c[j], c[j + 1] - x), np.minimum(y, hgt - y))
        idx[on] = k + j
        cx[on] = x - (c[j] + c[j + 1]) / 2
        k += m
    return e, idx, cx, (wy % hgt) - hgt / 2, k


def flags(F, s):
    r = F.rng
    e, i, x, y, k = slabs(F, 5, 6)
    chip = 0.006 * np.maximum(F.noise(0.2, slope=2.2) - 0.4, 0) ** 2 * step(0.12, 0, e) + 0.0012 * F.noise(0.05)
    q = e - chip
    m = step(0.003, 0.011, q)
    n1, n2, n3 = F.noise(0.5), F.noise(0.09), F.noise(0.02, slope=1.1)
    ce, ci, _ = F.cells(26, 1, 0.12, 0.5)
    has = (r.random(k) < 0.4)[i]
    crack = step(0.0045, 0.0005, ce) * has * step(-0.3, 0.5, F.noise(0.7))
    wear = 0.008 * np.exp(-(x**2 + y**2) / 0.09) * r.random(k)[i]
    h = (
        m
        * (
            0.05
            + r.normal(0, 0.005, k)[i]
            + r.normal(0, 0.012, k)[i] * x
            + r.normal(0, 0.012, k)[i] * y
            + 0.0015 * n1
            + 0.0011 * n2
            + 0.0005 * n3
            - wear
            + 0.004 * step(0.005, 0.03, q)
        )
        - 0.012 * crack
        + (1 - m) * (0.018 + 0.003 * n2)
    )
    col = (
        mix(STONE[2] * 0.95, STONE[1] * 0.95, np.clip(r.random(k)[i] * 0.8 + 0.1 * n1, 0, 1))
        * (0.88 + 0.07 * n1 + 0.07 * n2 + 0.03 * n3)[..., None]
    )
    col = mix(col, C('4f4a33')[0] * 0.8, 0.5 * step(0.4, 1.8, n1 + 0.4 * n2))
    col = mix(EARTH[1] * 0.7, col, step(0.2, 0.9, m) * (1 - 0.8 * crack))
    s.ground(h, col, np.clip(0.86 - 0.28 * m * step(0.03, 0.12, q) + 0.06 * n2, 0.35, 1))
    grit(s, 5200, 0.002, 0.01, STONE * 0.8, step(0.02, 0, e) + 0.06)
    stones(s, 40, 0.012, 0.035, STONE * 0.9, step(0.05, 0, e) + 0.02, sub=2)


def tiles(F, s):
    r = F.rng
    n = 14
    u, v = F.X / F.T * n, F.Y / F.T * n
    iu, iv = np.floor(u).astype(int) % n, np.floor(v).astype(int) % n
    x, y = u % 1 - 0.5, v % 1 - 0.5
    k = iu * n + iv
    w = F.T / n
    e = (0.5 - np.maximum(np.abs(x), np.abs(y))) * w
    n1, n2 = F.noise(0.3), F.noise(0.03, slope=1.2)
    gone = (r.random(n * n) < 0.05)[k]
    m = step(0.0025, 0.006, e + 0.002 * np.minimum(F.noise(0.06), 0)) * (1 - gone)
    rr = np.hypot(x, y)
    a = np.arctan2(y, x)
    quarter = (iu + iv) % 2
    ring = step(0.045, 0.02, np.abs(rr - 0.36)) + step(0.03, 0.012, np.abs(np.cos(a * 4)) * rr) * (rr < 0.33)
    cor = step(0.03, 0.012, np.abs(np.hypot(np.abs(x) - 0.5, np.abs(y) - 0.5) - 0.42))
    pat = np.clip(np.where(quarter, ring, cor), 0, 1) * step(-1.6, 0.2, F.noise(0.5) + 0.8)
    base = (
        np.where(quarter[..., None], C('6b2f1d')[0], C('2c3a35')[0])
        * (r.uniform(0.75, 1.2, n * n)[k] * (0.92 + 0.08 * n1))[..., None]
    )
    col = mix(base, C('a88a52')[0], pat * 0.8)
    col = mix(C('4a4036')[0], col, m)
    worn = step(0.6, 1.8, F.noise(0.7) + 0.3 * n2)
    col = mix(col, C('7a5a42')[0], worn * 0.6 * m)
    h = m * (
        0.03
        + r.normal(0, 0.0022, n * n)[k]
        + (r.normal(0, 0.02, n * n)[k] * x + r.normal(0, 0.02, n * n)[k] * y) * w * 2
        + 0.0004 * n2
        - 0.0008 * pat
    ) + (1 - m) * (0.02 + 0.002 * n2)
    s.ground(h, col, np.clip(0.32 + 0.35 * worn + 0.5 * (1 - m) + 0.05 * n2, 0.12, 1))
    grit(s, 3600, 0.002, 0.008, EARTH * 1.4, 0.1 + 3 * gone)
    stones(s, 24, 0.01, 0.03, STONE, 0.02 + gone * 1.0, sub=2)


def basalt(F, s):
    e, i, m, up, a, b = paving(F, int(9 * F.T**2), 0.007, 14, 0.0, 0.004, 0.05)
    n1, n2 = F.noise(0.3), F.noise(0.03, slope=1.2)
    stp = F.rng.normal(0, 0.03, int(9 * F.T**2))[i]
    h = m * (0.08 + stp + up + 0.002 * n1 + 0.0008 * n2 + 0.006 * step(0.004, 0.02, e))
    col = mix(C('2b2a2f')[0], C('45424a')[0], np.clip(a + 0.1 * n1, 0, 1)) * (0.9 + 0.1 * n2)[..., None]
    col = mix(C('1a1412')[0], col, m)
    s.ground(h, col, np.clip(0.62 - 0.22 * m + 0.1 * n2, 0.25, 1))
    grit(s, 3000, 0.003, 0.012, C('3a3638', '55463c'), step(0.02, 0, e) + 0.05)


def rock(F, s):
    # shelves of stone: tilted plates, broken along cracks, worn round
    r = F.rng
    e, i, p = F.cells(30, 2, 0.05, 0.9)
    dx = (F.X - p[i][..., 0] + F.T / 2) % F.T - F.T / 2
    dy = (F.Y - p[i][..., 1] + F.T / 2) % F.T - F.T / 2
    m = len(p)
    plate = r.normal(0, 0.03, m)[i] + r.normal(0, 0.11, m)[i] * dx + r.normal(0, 0.11, m)[i] * dy
    e2, i2, p2 = F.cells(190, 1, 0.03, 0.4)
    chip = r.normal(0, 0.006, len(p2))[i2] + 0.004 * np.minimum(e2 / 0.03, 1)
    a, b, c, d = F.noise(1.2, slope=2.6), F.noise(0.35, slope=2.4), F.noise(0.09, slope=2.0), F.noise(0.02, slope=1.2)
    gap = step(0.035, 0, e)
    h = 0.028 * a + plate + chip + 0.009 * b + 0.0035 * c + 0.0011 * d - 0.045 * gap
    low = step(-0.1, -1.1, a + 0.4 * b) + 0.7 * gap
    col = mix(
        C('4c4741')[0],
        C('80776a')[0],
        np.clip(0.45 + 0.5 * (r.random(m)[i] - 0.5) + 0.14 * b + 0.1 * c + 0.05 * d, 0, 1),
    )
    col = mix(col, C('5d4a35')[0], 0.55 * step(0.1, 1.3, F.noise(0.6, slope=2.0)))
    col = mix(col, EARTH[1], np.clip(low, 0, 1) * 0.75) * (0.92 + 0.06 * d)[..., None]
    s.ground(h, col, np.clip(0.82 + 0.05 * c - 0.1 * step(0, 1.2, b), 0.3, 1))
    where = np.clip(low, 0, 1) + 0.03
    grit(s, 4600, 0.003, 0.014, STONE * 0.85, where)
    stones(s, 100, 0.015, 0.06, STONE * 0.85, where)


def bones(F, s):
    h, col, ro = soil(F, 0.75)
    s.ground(h, col, ro)
    r = F.rng
    grit(s, 5200, 0.004, 0.016, np.concatenate([BONE * 0.8, STONE * 0.7]))
    s.strew(
        'bone',
        [bone(r) for _ in range(6)],
        F.scatter(150),
        r.uniform(0.2, 0.5, 150),
        BONE * 0.7,
        0.6,
        tilt=0.14,
        up=0.03,
        jitter=0.04,
        vary=0.2,
    )
    s.strew(
        'rib',
        [
            (
                lambda t: (lambda v, f: (v, f, np.full(len(v), 0.7)))(
                    *tube(np.stack([0.5 * np.cos(t), 0.5 * np.sin(t), 0.06 * np.sin(t * 2)], 1), 0.02 + 0 * t, 6)
                )
            )(np.linspace(0, 2.3, 14))
        ],
        F.scatter(60),
        r.uniform(0.24, 0.44, 60),
        BONE * 0.62,
        0.6,
        tilt=0.3,
        jitter=0.04,
        vary=0.2,
    )
    s.strew(
        'chip',
        [shard(r) for _ in range(9)],
        F.scatter(700),
        0.014 * 3.5 ** r.random(700),
        BONE * 0.6,
        0.65,
        tilt=0.4,
        vary=0.25,
    )
    s.strew(
        'skull',
        [turned(skull(r), a) for a in (-1.35, -1.1, -0.8, -1.3, -0.2)],
        F.scatter(15),
        r.uniform(0.11, 0.135, 15),
        BONE * 0.78,
        0.55,
        tilt=0.22,
        sink=-0.35,
        vary=0.12,
    )


def skull(r):
    v, f = ico(4)
    q = v * np.array([1.18, 0.82, 0.86])
    front = np.clip(v[:, 0], 0, 1)
    q[:, 1] *= 1 - 0.28 * front**2
    q[:, 2] -= 0.12 * front
    for y in (-0.36, 0.36):
        d = np.linalg.norm(q - np.array([0.98, y, 0.02]), axis=1)
        q -= (np.maximum(0.33 - d, 0) * 1.5)[:, None] * np.array([1, 0, 0])
    d = np.linalg.norm(q - np.array([1.08, 0, -0.3]), axis=1)
    q -= (np.maximum(0.2 - d, 0) * 1.5)[:, None] * np.array([1, 0, 0])
    return (
        q,
        f,
        np.clip(
            0.75
            + 0.3 * v[:, 2]
            - 0.5 * ((np.abs(np.abs(q[:, 1]) - 0.36) < 0.2) & (np.abs(q[:, 2]) < 0.2) & (v[:, 0] > 0.6)),
            0,
            1,
        ),
    )


def turned(m, a):
    v, f, c = m
    q = v.copy()
    q[:, 0] = v[:, 0] * math.cos(a) + v[:, 2] * math.sin(a)
    q[:, 2] = -v[:, 0] * math.sin(a) + v[:, 2] * math.cos(a)
    return q, f, c  # face to the sky


def moss(F, s):
    h, col, ro = soil(F, 0.7)
    e, i, p = F.cells(320, 1, 0.05, 0.2)
    pad = np.clip(e / 0.05, 0, 1) ** 0.5 * step(-1.2, 0.3, F.noise(0.6))
    h = h + pad * (0.022 + 0.014 * F.rng.random(320)[i])
    n = F.noise(0.012, slope=0.8)
    pal = C('3d4a1e', '586628', '2c3818', '6b7434')
    col = mix(col, mix(pal[2], pal[1], np.clip(0.5 + 0.2 * n + 0.3 * (F.rng.random(320)[i] - 0.5), 0, 1)), pad)
    s.ground(h + pad * 0.003 * n, col, ro)
    r = F.rng
    tuft = [blades(r, 26, 0.02, 0.0014, 1.1, 3) for _ in range(10)]
    s.strew('tuft', tuft, F.scatter(11000, pad), r.uniform(0.6, 1.3, 11000), pal * 1.15, 0.95, tilt=0.3, vary=0.25)
    stones(s, 40, 0.02, 0.07, STONE * 0.9, 1.02 - pad)
    grit(s, 1500, 0.003, 0.01, STONE, 1.02 - pad)


def vein(F, s):  # gold in the dark: only the seams matter, the rock beneath shows through where there are none
    x = np.abs(F.noise(1.6, 0.05))
    y = np.abs(F.noise(0.7, 0.03))
    n = F.noise(0.04)
    g = np.maximum(step(0.10, 0.015, x + 0.02 * n), 0.7 * step(0.05, 0.01, y) * step(-0.2, 0.9, F.noise(1.2)))
    s.ground(
        0.02 * g + 0.004 * n * g,
        mix(C('8a5a1c')[0], C('e0a848')[0], np.clip(0.5 + 0.25 * n, 0, 1)),
        np.clip(0.35 + 0.1 * n, 0.1, 1),
    )
    s.mask = g


ALL = dict(
    heath=heath,
    dirt=dirt,
    leaves=leaves,
    mud=mud,
    slag=slag,
    cobble=cobble,
    flags=flags,
    tiles=tiles,
    basalt=basalt,
    rock=rock,
    bones=bones,
    moss=moss,
    vein=vein,
)
SIZE = dict(vein=3.0, tiles=2.8, basalt=3.2, rock=3.2)  # metres of ground in one picture; the rest are 2.6


def shoot(name, R=1024, samples=48):
    t0 = time.time()
    F = Field(SIZE.get(name, 2.6), R, 11 + list(ALL).index(name))
    s = Stage(F, samples)
    ALL[name](F, s)
    t1 = time.time()
    q = s.shoot()
    q['T'] = F.T
    q['mask'] = getattr(s, 'mask', None)
    print(name, 'built in %.0fs, photographed in %.0fs' % (t1 - t0, time.time() - t1), flush=True)
    return q


def save(name, q, out, web):
    """<name>.webp: colour, and height where the see-through part would be. <name>_n.webp: normal x and y, roughness, open sky."""
    from PIL import Image

    z = q['z']
    lo, hi = np.percentile(z, [0.5, 99.5])
    hgt = np.clip((z - lo) / max(hi - lo, 1e-4), 0, 1)
    n = q['nrm'] / np.maximum(np.linalg.norm(q['nrm'], axis=2, keepdims=True), 1e-6)
    if q['mask'] is not None:
        hgt = q['mask']
    a = np.dstack([enc(q['col']), hgt])
    b = np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, np.clip(q['rough'], 0, 1), np.clip(q['ao'], 0, 1)])
    im = lambda m: Image.fromarray((np.clip(m, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    os.makedirs(out, exist_ok=True)
    im(a).save(f'{out}/{name}.webp', quality=web, method=6, exact=True, alpha_quality=80)
    im(b).save(f'{out}/{name}_n.webp', quality=web, method=6, exact=True, alpha_quality=80)


if __name__ == '__main__':
    a = sys.argv[1:]
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    R = int(opt('--size', 1024))
    out = opt('--out', os.path.join(ROOT, 'public/tex'))
    names = [x for x in a if x in ALL] or list(ALL)
    for n in names:
        q = shoot(n, R, int(opt('--samples', 48)))
        np.savez_compressed(
            os.path.join(tempfile.gettempdir(), 'ground_' + n + '.npz'),
            **{k: np.asarray(v, np.float32) for k, v in q.items() if v is not None},
        )
        save(n, q, out, int(opt('--quality', 82)))
