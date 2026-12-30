"""Sixteen stuffs that things are made of: a hand's breadth or a stride of each, modelled and photographed like the grounds.
Colour is stored against its own average, so that a model keeps the paint it was given and gains the grain, the weave or the rust.
python stuffs.py [names...] [--size 512]      then      python stuffs.py --sheet      puts them on two sheets, four by four"""

import sys, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from grounds import grit, stones

G = lambda v: np.array([v, v, v], float)
one = np.ones(3)


def flat(F, h, col, ro):
    return h, np.asarray(col), np.broadcast_to(np.asarray(ro, float), h.shape)


def plain(F, s):
    a, b = F.noise(0.3, slope=2.0), F.noise(0.03, slope=1.2)
    s.ground(0.0012 * a + 0.0006 * b, G(0.5) * (1 + 0.08 * a + 0.05 * b)[..., None], np.clip(0.7 + 0.06 * b, 0, 1))


def scratches(F, n, long, wide):  # each one a thin line that wraps
    out = np.zeros_like(F.X)
    r = F.rng
    R = F.R
    for _ in range(n):
        x, y, a, l = (
            r.random() * R,
            r.random() * R,
            r.normal(0.5, 0.5) + (r.random() < 0.25) * 1.6,
            long * r.random() ** 2 * R / F.T,
        )
        t = np.arange(0, max(3, l))
        i = (x + np.cos(a) * t + 0.00015 * t * t * r.normal()).astype(int) % R
        j = (y + np.sin(a) * t).astype(int) % R
        v = r.random() * np.sin(np.linspace(0.15, 3.0, len(t)))
        for w in range(wide):
            out[(j + w) % R, i] = np.maximum(out[(j + w) % R, i], v)
    return out


def metal(F, s):
    e, i, p = F.cells(420, 2, 0.012, 0.1)
    d = np.minimum(e / 0.018, 1)
    a, b, c = F.noise(0.25, slope=2.2), F.noise(0.05, slope=2.0), F.noise(0.012, slope=1.0)
    sc = scratches(F, 520, 0.22, 1)
    pit = step(1.5, 2.5, F.noise(0.03, slope=1.1))
    s.ground(
        0.0016 * (1 - (1 - d) ** 2) + 0.0014 * a + 0.0005 * b - 0.0008 * pit - 0.0007 * sc + 0.00012 * c,
        np.clip(
            0.5
            * (1 + 0.1 * a + 0.09 * b + 0.05 * c - 0.4 * pit + 0.45 * sc)[..., None]
            * (one + np.array([0.06, 0, -0.07]) * np.clip(a, -1, 1)[..., None]),
            0,
            1,
        ),
        np.clip(0.5 + 0.13 * b + 0.1 * a + 0.25 * pit - 0.12 * sc, 0.1, 1),
    )


def iron(F, s):
    a, b, c = F.noise(0.3, slope=2.0), F.noise(0.06, slope=1.7), F.noise(0.012, slope=1.0)
    rust = step(0.1, 1.2, 0.7 * a + 0.6 * b)
    fl = step(1.0, 1.9, F.noise(0.05, slope=1.6)) * rust
    s.ground(
        0.0022 * a + 0.0013 * b + 0.0004 * c * (1 + rust) + 0.0014 * rust - 0.0018 * fl,
        mix(
            G(0.44) * (1 + 0.1 * b + 0.06 * c)[..., None],
            srgb('a0663c') * 1.9 * (1 + 0.16 * b + 0.12 * c)[..., None],
            0.62 * rust,
        )
        * (1 - 0.4 * fl)[..., None],
        np.clip(0.42 + 0.4 * rust + 0.05 * c, 0.1, 1),
    )


def mail(F, s):  # rings through rings
    n, m = 12, 14
    w, hh = F.T / n, F.T / m
    t = np.linspace(0, TAU, 22)
    s.ground(0 * F.X - 0.02, np.broadcast_to(G(0.1), F.X.shape + (3,)), 0 * F.X + 0.9)
    V, Fc, at = [], [], 0
    R = w * 0.72
    r = F.rng
    for j in range(-2, m + 3):
        for i in range(-2, n + 3):
            tilt = 0.42 * (1 if j % 2 else -1)
            q = np.stack([np.cos(t) * R, np.sin(t) * R * 0.92, 0 * t], 1)
            q = np.stack([q[:, 0], q[:, 1] * math.cos(tilt), q[:, 1] * math.sin(tilt) + q[:, 0] * 0.12], 1) + [
                (i + 0.5 * (j % 2)) * w,
                (j + 0.5) * hh,
                0,
            ]
            v, f = tube(q, 0 * t + w * 0.135, 8)
            V.append(v)
            Fc.append(f + at)
            at += len(v)
    V = np.concatenate(V)
    c = np.ones((len(V), 4))
    c[:, :3] = 0.42 + 5 * np.clip(V[:, 2:3], -0.02, 0.02)
    c[:, 3] = 0.42
    s.material('strewn')
    s.mesh('rings', V, np.concatenate(Fc), bpy.data.materials['strewn'], c)


def leather(F, s):
    e, i, p = F.cells(1500, 1, 0.006, 0.05)
    pore = np.minimum(e / 0.0045, 1) ** 0.7
    a, b, c = F.noise(0.3, slope=2.2), F.noise(0.07, slope=2.0), F.noise(0.01, slope=1.0)
    cr = 1 - np.minimum(np.abs(F.noise(0.16, slope=2.2)) / 0.09, 1)
    cr *= step(-0.3, 0.9, F.noise(0.3, slope=2.0))
    sc = scratches(F, 90, 0.16, 1)
    s.ground(
        0.0009 * pore + 0.003 * a + 0.0012 * b - 0.0022 * cr,
        0.5
        * (1 + 0.14 * a + 0.1 * b + 0.04 * c - 0.3 * cr + 0.3 * sc - 0.14 * (1 - pore))[..., None]
        * (one + np.array([0.09, 0.0, -0.08]) * np.clip(b, -1, 1)[..., None]),
        np.clip(0.58 - 0.1 * a + 0.12 * (1 - pore) + 0.2 * cr, 0.2, 1),
    )


def cloth(F, s):  # over and under, with the odd thick thread
    n = 44
    r = F.rng
    u, v = (F.X + 0.0006 * F.noise(0.08)) / F.T * n, (F.Y + 0.0006 * F.noise(0.08)) / F.T * n
    iu, iv = np.floor(u).astype(int) % n, np.floor(v).astype(int) % n
    x, y = u % 1 - 0.5, v % 1 - 0.5
    ka, kb = r.normal(1, 0.16, n)[iu], r.normal(1, 0.16, n)[iv]
    over = (iu + iv) % 2
    warp = np.sqrt(np.maximum(1 - (x / (0.5 * ka)) ** 2, 0)) * (
        0.55 + 0.45 * np.cos(y * math.pi) * np.where(over, 1, -1)
    )
    weft = np.sqrt(np.maximum(1 - (y / (0.5 * kb)) ** 2, 0)) * (
        0.55 - 0.45 * np.cos(x * math.pi) * np.where(over, 1, -1)
    )
    h = np.maximum(warp, weft)
    up = warp > weft
    a, b = F.noise(0.12, slope=2.0), F.noise(0.004, slope=0.6)
    tone = np.where(up, r.normal(0, 0.09, n)[iu], r.normal(0, 0.09, n)[iv])
    s.ground(
        0.0022 * h + 0.0028 * a,
        0.5 * (0.72 + 0.34 * h + tone + 0.05 * a + 0.04 * b)[..., None] * one,
        np.clip(0.9 + 0.04 * b, 0, 1),
    )
    s.strew('lint', [twig(r)], F.scatter(120), r.uniform(0.008, 0.022, 120), G(0.6)[None], 0.95, up=0.12, tilt=0.1)


def skin(F, s):
    e, i, p = F.cells(2600, 1, 0.003, 0.04)
    a, b, c = F.noise(0.2, slope=2.0), F.noise(0.04, slope=1.8), F.noise(0.008, slope=1.0)
    s.ground(
        0.00045 * np.minimum(e / 0.003, 1) + 0.0012 * a + 0.0005 * b,
        0.5
        * (1 + 0.07 * a + 0.07 * b + 0.04 * c)[..., None]
        * (one + np.array([0.06, -0.03, -0.05]) * np.clip(0.7 * a + 0.5 * b, -1.5, 1.5)[..., None]),
        np.clip(0.5 + 0.07 * b - 0.06 * a, 0.2, 1),
    )


def strands(F, s, n, long, wide, lean, dark, tuft=0.0, wave=0.12):  # hair and fur, lying down along y
    r = F.rng
    s.ground(0 * F.X, np.broadcast_to(G(dark), F.X.shape + (3,)), 0 * F.X + 0.9)
    K = []
    for _ in range(18):
        t = np.linspace(0, 1, 9)
        x = wave * np.sin(t * r.uniform(2, 6) + r.uniform(0, 6)) * t
        w = wide * (1 - 0.85 * t**2)
        z = lean * np.sin(np.minimum(t * 1.5, 1.57)) * (1 - 0.35 * t)
        V = np.concatenate(
            [
                np.stack([x - w, -t, z - w * 0.5], 1),
                np.stack([x, -t, z + w * 0.4], 1),
                np.stack([x + w, -t, z - w * 0.5], 1),
            ]
        )
        K.append(
            (
                V,
                np.array(
                    [
                        q
                        for j in (0, 9)
                        for i in range(8)
                        for q in ((j + i, j + i + 1, j + i + 9), (j + i + 1, j + i + 10, j + i + 9))
                    ]
                ),
                np.clip(np.concatenate([t, t, t]) * 0.8 + 0.1, 0, 1),
            )
        )
    p = F.scatter(n)
    return r, K, p


def hair(F, s):
    r, K, p = strands(F, s, 9000, 0.3, 0.008, 0.05, 0.1)
    turn(s, 'hair', K, p, r.uniform(0.2, 0.34, len(p)), 0.07, 0.16, 0.5)


def fur(F, s):
    r, K, p = strands(F, s, 12000, 0.12, 0.02, 0.3, 0.12, wave=0.2)
    clump = F.at(F.noise(0.12, slope=2.0), p) * 0.5
    turn(s, 'fur', K, p, r.uniform(0.06, 0.11, len(p)), 0.3, 0.28, 0.85, clump)


def turn(s, name, K, p, size, spread, vary, rough, lean=0.0):  # like strew, but combed one way
    r = s.F.rng
    keep = r.uniform
    q = r.normal(0, spread, len(p)) + lean
    r2 = np.random.default_rng(5)
    real = s.F.rng

    class Comb:  # hands strew the angles we want, in place of any angle
        def __getattr__(c, k):
            return getattr(real, k)

        def uniform(c, a=0.0, b=1.0, n=None):
            return (
                q
                if a == 0
                and b == TAU
                and n == len(p)
                and not c.__dict__.setdefault('used', False)
                and not c.__dict__.__setitem__('used', True)
                else real.uniform(a, b, n)
            )

    s.F.rng = Comb()
    s.strew(
        name,
        K,
        p,
        size,
        np.stack([G(0.5), G(0.62), G(0.38)]),
        rough,
        tilt=0.0,
        shade=(0.45, 1.25),
        vary=vary,
        jitter=0.004,
    )
    s.F.rng = real


def wood(F, s):  # boards' worth of grain along y, with knots
    r = F.rng
    X, Y = F.X, F.Y
    d = 0 * X
    ring = 0 * X
    for _ in range(7):
        x, y, k = r.random() * F.T, r.random() * F.T, r.uniform(0.012, 0.026)
        u, v = (X - x + F.T / 2) % F.T - F.T / 2, (Y - y + F.T / 2) % F.T - F.T / 2
        q = np.exp(-((u / (k * 2.2)) ** 2) - (v / (k * 5)) ** 2)
        d += q * 0.035 * np.sign(u) * 1.0
        ring += np.exp(-((u / k) ** 2) - (v / (k * 1.5)) ** 2)
    st = lambda big, sl: (
        np.fft.ifft2(
            np.fft.fft2(np.random.default_rng(r.integers(1 << 30)).normal(size=X.shape))
            * np.exp(-((np.abs(np.fft.fftfreq(F.R, F.T / F.R))[:, None] * big) ** 2))
            * np.maximum(np.abs(np.fft.fftfreq(F.R, F.T / F.R))[None], 0.5) ** -sl
        ).real
    )
    g1, g2 = st(0.5, 0.9), st(0.22, 0.25)
    g1, g2 = g1 / g1.std(), g2 / g2.std()
    w = np.sin((X + d + 0.004 * g1 * 2 + 0.01 * F.noise(0.9, slope=2.6)) / F.T * TAU * 26)
    crack = step(1.9, 2.7, st(0.3, 0.4) / st(0.3, 0.4).std())
    a = F.noise(0.5, slope=2.0)
    h = 0.0014 * w + 0.0012 * g1 + 0.0007 * g2 + 0.0016 * a - 0.005 * crack + 0.002 * ring
    s.ground(
        h,
        0.5
        * (1 + 0.13 * w + 0.12 * g1 + 0.09 * g2 + 0.1 * a - 0.55 * crack - 0.45 * np.clip(ring, 0, 1))[..., None]
        * (one + np.array([0.07, 0.0, -0.07]) * w[..., None] * 0.7),
        np.clip(0.74 - 0.07 * w + 0.15 * crack, 0.2, 1),
    )


def bone_(F, s):
    a, b, c = F.noise(0.25, slope=2.2), F.noise(0.05, slope=1.9), F.noise(0.01, slope=1.0)
    pit = step(1.2, 2.3, F.noise(0.02, slope=1.1))
    cr = 1 - np.minimum(np.abs(F.noise(0.22, slope=2.0)) / 0.03, 1)
    s.ground(
        0.002 * a + 0.001 * b - 0.0014 * pit - 0.0013 * cr,
        0.5
        * (1 + 0.1 * a + 0.1 * b + 0.04 * c - 0.35 * pit - 0.4 * cr)[..., None]
        * (one + np.array([0.03, 0.0, -0.09]) * np.clip(-a, -1, 1)[..., None]),
        np.clip(0.55 + 0.08 * b + 0.2 * pit, 0.2, 1),
    )


def stone(F, s):
    a, b, c, d = F.noise(0.9, slope=2.4), F.noise(0.2, slope=2.1), F.noise(0.05, slope=1.8), F.noise(0.014, slope=1.0)
    e, i, p = F.cells(240, 1, 0.04, 0.3)
    chip = F.rng.normal(0, 0.004, len(p))[i] * np.minimum(e / 0.02, 1)
    pit = step(1.1, 2.2, F.noise(0.05, slope=1.5))
    lic = step(1.1, 1.7, F.noise(0.22, slope=1.9) + 0.25 * c)
    cr = (1 - np.minimum(np.abs(F.noise(0.8, slope=2.0)) / 0.012, 1)) * step(0.2, 0.9, F.noise(0.6, slope=2.0))
    s.ground(
        0.009 * a + 0.0055 * b + 0.0028 * c + 0.0008 * d + chip - 0.005 * pit - 0.009 * cr + 0.0012 * lic,
        mix(
            0.48
            * (1 + 0.1 * a + 0.11 * b + 0.08 * c + 0.06 * d - 0.25 * pit - 0.45 * cr)[..., None]
            * (one + np.array([0.05, 0.0, -0.06]) * np.clip(b, -1.2, 1.2)[..., None]),
            np.array([0.66, 0.69, 0.52]) * (1 + 0.1 * d)[..., None],
            0.55 * lic,
        ),
        np.clip(0.84 + 0.05 * c + 0.08 * lic, 0.2, 1),
    )
    grit(s, 700, 0.003, 0.009, np.stack([G(0.5), G(0.4)]), 0.05 + pit)


def bark(F, s):  # long plates, split as the tree grew
    r = F.rng
    sq = Field(F.T, F.R, 77)
    p = np.stack([r.random(170) * F.T, r.random(170) * F.T], 1)
    k = 3.2
    q = np.concatenate([np.stack([p[:, 0], p[:, 1] / k + j * F.T / k], 1) for j in range(1)])
    x = (F.X + 0.018 * sq.noise(0.3, slope=2.0)) % F.T
    t = cKDTree(np.stack([p[:, 0], p[:, 1] / k], 1), boxsize=[F.T, F.T / k])
    d, i = t.query(np.stack([x.ravel(), (F.Y / k).ravel() % (F.T / k)], 1), k=2)
    w = np.maximum(d[:, 1] - d[:, 0], 0).reshape(F.X.shape)
    i = i[:, 0].reshape(F.X.shape)
    pl = np.clip(w / 0.045, 0, 1) ** 0.55
    a, b, c = F.noise(0.3, slope=2.0), F.noise(0.06, slope=1.8), F.noise(0.014, slope=1.0)
    fine = np.abs(np.sin((F.X + 0.01 * a) / F.T * TAU * 42 + 2 * b))
    lic = step(1.0, 1.7, F.noise(0.2, slope=1.8) + 0.3 * c) * pl
    s.ground(
        pl * (0.03 + 0.008 * r.random(170)[i]) + 0.004 * b + 0.0022 * fine * pl + 0.001 * c,
        mix(
            0.5
            * (0.32 + 0.75 * pl + 0.12 * b + 0.08 * c - 0.12 * fine)[..., None]
            * (one + np.array([0.07, 0.0, -0.08]) * np.clip(b, -1, 1)[..., None]),
            np.array([0.52, 0.6, 0.42]) * 1.1 * (1 + 0.12 * c)[..., None],
            0.6 * lic,
        ),
        np.clip(0.93 - 0.06 * pl, 0.2, 1),
    )


def foliage(F, s):
    from grounds import moss

    a = F.noise(0.2)
    r = F.rng
    s.ground(0.01 * a, np.broadcast_to(G(0.12), F.X.shape + (3,)), 0 * a + 0.9)
    L = [leaf(r, 1) for _ in range(8)]
    [
        s.strew(
            'l%d' % k,
            L,
            F.scatter(n),
            r.uniform(0.05, 0.085, n),
            np.stack([[0.40, 0.52, 0.30], [0.5, 0.56, 0.3], [0.33, 0.45, 0.28], [0.6, 0.55, 0.3]]) * (0.55 + 0.3 * k),
            0.55,
            tilt=0.5,
            up=u,
            jitter=0.03,
            vary=0.2,
        )
        for k, (n, u) in enumerate(((900, 0.1), (800, 0.5), (420, 1.0)))
    ]


def thatch(F, s):
    r, K, p = strands(F, s, 7000, 0.4, 0.016, 0.06, 0.1, wave=0.05)
    turn(s, 'straw', K, p, r.uniform(0.25, 0.45, len(p)), 0.13, 0.24, 0.8)


def masonry(F, s):  # rough courses of a wall, lime between
    from grounds import slabs

    r = F.rng
    e, i, x, y, k = slabs(F, 4, 7)
    a, b, c = F.noise(0.3, slope=2.0), F.noise(0.07, slope=1.9), F.noise(0.016, slope=1.1)
    q = e - 0.006 * np.abs(F.noise(0.1, slope=2.0))
    m = step(0.006, 0.02, q)
    s.ground(
        m
        * (
            0.03
            + r.normal(0, 0.007, k)[i]
            + 0.012 * np.minimum(np.maximum(q, 0) / 0.05, 1) ** 0.6
            + 0.004 * a
            + 0.0032 * b
            + 0.0009 * c
        )
        + (1 - m) * (0.012 + 0.003 * b),
        mix(
            np.array([0.52, 0.49, 0.43]) * (1 + 0.1 * b + 0.06 * c)[..., None],
            0.5
            * (r.normal(1, 0.15, k)[i] + 0.09 * a + 0.09 * b + 0.05 * c)[..., None]
            * (one + r.normal(0, 0.05, (k, 1))[i] * np.array([1, 0.1, -1])),
            m,
        ),
        np.clip(0.88 + 0.05 * b, 0.3, 1),
    )


ALL = [
    ('plain', plain, 0.5),
    ('metal', metal, 0.55),
    ('mail', mail, 0.26),
    ('leather', leather, 0.4),
    ('cloth', cloth, 0.24),
    ('skin', skin, 0.3),
    ('hair', hair, 0.3),
    ('fur', fur, 0.34),
    ('wood', wood, 0.9),
    ('bone', bone_, 0.45),
    ('stone', stone, 1.5),
    ('bark', bark, 0.9),
    ('foliage', foliage, 0.8),
    ('iron', iron, 0.5),
    ('thatch', thatch, 0.9),
    ('masonry', masonry, 2.2),
]
TMP = os.path.join(tempfile.gettempdir(), 'velnias-stuffs')


def sheet():
    from PIL import Image

    A, B, R = None, None, None
    for k, (n, _, T) in enumerate(ALL):
        q = np.load(f'{TMP}/{n}.npz')
        R = R or q['z'].shape[0]
        if A is None:
            A, B = np.zeros((R * 4, R * 4, 4), np.float32), np.zeros((R * 4, R * 4, 4), np.float32)
        c = q['col']
        c = c / np.maximum(c.mean((0, 1)).mean(), 1e-4) * 0.25
        z = q['z']
        lo, hi = np.percentile(z, [0.5, 99.5])
        nn = q['nrm'] / np.linalg.norm(q['nrm'], axis=2, keepdims=True)
        y, x = k // 4 * R, k % 4 * R
        A[y : y + R, x : x + R, :3] = enc(c)
        A[y : y + R, x : x + R, 3] = np.clip((z - lo) / max(hi - lo, 1e-5), 0, 1)
        B[y : y + R, x : x + R] = np.dstack([nn[..., 0] * 0.5 + 0.5, nn[..., 1] * 0.5 + 0.5, q['rough'], q['ao']])
    for f, m in (('stuff', A), ('stuff_n', B)):
        Image.fromarray((np.clip(m, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(
            f'{ROOT}/public/tex/{f}.webp', quality=84, method=6, exact=True, alpha_quality=80
        )


if __name__ == '__main__':
    a = sys.argv[1:]
    os.makedirs(TMP, exist_ok=True)
    if '--sheet' in a:
        sheet()
        sys.exit()
    R = int(a[a.index('--size') + 1]) if '--size' in a else 512
    for k, (n, f, T) in enumerate(ALL):
        if n in a or not [x for x in a if x in {q[0] for q in ALL}]:
            F = Field(T, R, 41 + k)
            s = Stage(F, 48, ao=T * 0.1)
            f(F, s)
            np.savez_compressed(f'{TMP}/{n}.npz', **{k: np.asarray(v, np.float32) for k, v in s.shoot().items()})
            print(n, flush=True)
