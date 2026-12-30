"""Eight sprigs to hang on trees and bushes: a yew spray, a grass tuft, a fern frond, an oak twig with last year's leaves, a dead
umbel, a bramble, hanging lichen and bare twigs. Each is built leaf by leaf and photographed flat with nothing behind it.
Colour with the outline in alpha, on one sheet of four by two: public/tex/sprigs.webp. Sprigs grow from the middle of the bottom edge."""

import sys, time
from lib import *
from PIL import Image
from scipy.ndimage import distance_transform_edt

R = int(sys.argv[1]) if len(sys.argv) > 1 else 512
C = lambda *h: np.array([srgb(q) for q in h])


def path(r, p, a, L, n=9, wob=0.12, curl=0.0):
    q = [np.array(p, float)]
    for i in range(n - 1):
        a += r.normal(0, wob) + curl / n
        q.append(q[-1] + np.array([math.cos(a), math.sin(a), 0]) * L / (n - 1))
    return np.array(q)


class Sheet:
    def __init__(s, seed):
        s.F = Field(1.0, R * 2, seed)
        s.s = Stage(s.F, 24)
        s.s.c.render.film_transparent = True
        s.r = s.F.rng
        s.V, s.T, s.C, s.n = [], [], [], 0

    def add(s, v, f, col, rough=0.8):
        v = np.asarray(v)
        s.V.append(v)
        s.T.append(np.asarray(f) + s.n)
        s.n += len(v)
        c = np.ones((len(v), 4))
        c[:, :3] = col
        c[:, 3] = rough
        s.C.append(np.clip(c, 0, 1))

    def stem(s, pts, r0, r1, col, z=0.0):
        v, f = tube(np.asarray(pts) + [0, 0, z], np.linspace(r0, r1, len(pts)), 7)
        s.add(v, f, col * s.r.uniform(0.8, 1.15) * (0.8 + 0.4 * s.r.random(len(v)))[:, None])

    def put(s, kind, p, a, size, col, tilt=0.35, z=0.0, shade=(0.65, 1.2)):
        v, f, k = kind
        x, y = s.r.normal(0, tilt, 2)
        m = v.copy()
        m[:, 2] += m[:, 0] * x * 0.6 + m[:, 1] * y
        ca, sa = math.cos(a), math.sin(a)
        q = np.stack([m[:, 0] * ca - m[:, 1] * sa, m[:, 0] * sa + m[:, 1] * ca, m[:, 2]], 1) * size + [p[0], p[1], z]
        s.add(q, f, col[None] * (shade[0] + (shade[1] - shade[0]) * k)[:, None])

    def done(s):
        s.s.material('strewn')
        s.s.mesh('sprig', np.concatenate(s.V), np.concatenate(s.T), bpy.data.materials['strewn'], np.concatenate(s.C))
        o = s.s.shoot()
        A = np.clip(o['a'], 0, 1)
        c = o['col'] * (0.45 + 0.55 * np.clip(o['ao'], 0, 1))[..., None]
        on = A > 0.6
        i = distance_transform_edt(~on, return_distances=False, return_indices=True)
        c = c[i[0], i[1]]  # colour runs on past the outline, so that small copies keep clean edges
        h = lambda q: q.reshape(R, 2, R, 2, -1).mean((1, 3))
        return np.concatenate([enc(h(c)), h(A)], -1)


def based(k):
    v, f, s = k
    v = v.copy()
    v[:, 0] += 0.5
    return v, f, s


def yew():
    s = Sheet(1)
    r = s.r
    G = C('2c3a1c', '39491f', '4a5a28', '22301a')
    B = C('5a3a26')[0]
    need = [
        (
            np.array(
                [[0, -0.055, 0], [0.55, -0.07, 0.05], [1, 0, 0.02], [0.55, 0.07, 0.05], [0, 0.055, 0], [0.5, 0, 0.11]]
            ),
            np.array([[0, 1, 5], [1, 2, 5], [2, 3, 5], [3, 4, 5], [4, 0, 5]]),
            np.array([0.3, 0.5, 0.9, 0.5, 0.3, 1.0]),
        )
    ]

    def shoot(p, a, L, d):
        q = path(r, p, a, L, 12, 0.05)
        s.stem(q, 0.0045 if d == 0 else 0.0028, 0.0012, B if d < 2 else G[1])
        if d < 2:
            n = 11 if d == 0 else 5
            for i in range(n):
                t = 0.1 + 0.85 * i / n + r.uniform(0, 0.05)
                k = q[min(11, int(t * 11))]
                shoot(
                    k,
                    a + (1 if i % 2 else -1) * r.uniform(0.75, 1.05),
                    L * (0.62 if d == 0 else 0.5) * (1.05 - 0.75 * t) * r.uniform(0.8, 1.1),
                    d + 1,
                )
        m = int(L * 150)
        for i in range(m):
            t = (i + 0.5) / m
            j = t * 10.99
            k = q[int(j)] * (1 - j % 1) + q[int(j) + 1] * (j % 1)
            s.put(
                need[0],
                k,
                a + (1 if i % 2 else -1) * r.uniform(0.8, 1.25) * (1 - 0.4 * t),
                r.uniform(0.026, 0.038) * (1 - 0.3 * t),
                G[r.integers(4)] * r.uniform(0.8, 1.5 if t > 0.85 else 1.1),
                0.2,
                z=r.uniform(0, 0.012),
            )

    shoot([0.5, 0, 0], math.pi / 2, 0.93, 0)
    return s.done()


def grass():
    s = Sheet(2)
    r = s.r
    G = C('5b5a2c', '7d7040', '3f4a22', '8f7f4c', '6a6530', '4c5226')
    for _ in range(105):
        a = math.pi / 2 + r.normal(0, 0.28)
        L = r.uniform(0.4, 0.97)
        q = path(r, [0.5 + r.normal(0, 0.07), 0, 0], a, L, 12, 0.03, (a - math.pi / 2) * r.uniform(1.0, 3.2))
        t = np.linspace(0, 1, 12)
        w = 0.0065 * r.uniform(0.6, 1.3) * (1 - t**1.6) + 0.0006
        d = np.gradient(q, axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None]
        n = np.stack([-d[:, 1], d[:, 0], 0 * t], 1)
        z = r.uniform(0, 0.05)
        v = np.concatenate([q + n * w[:, None] + [0, 0, z], q - n * w[:, None] + [0, 0, z + 0.004]])
        f = [x for i in range(11) for x in ((i, i + 1, 12 + i), (i + 1, 13 + i, 12 + i))]
        c = G[r.integers(6)] * r.uniform(0.75, 1.2)
        s.add(v, f, c[None] * np.tile(0.5 + 0.75 * t, 2)[:, None])
        if r.random() < 0.16:  # seed head
            for k in range(16):
                s.put(
                    (
                        np.array([[0, -0.3, 0], [1, 0, 0.1], [0, 0.3, 0]]),
                        np.array([[0, 1, 2]]),
                        np.array([0.4, 1, 0.6]),
                    ),
                    q[-1] + (q[-3] - q[-1]) * k / 11,
                    a + (1 if k % 2 else -1) * 0.5,
                    0.02,
                    G[3] * 1.15,
                    z=z,
                )
    return s.done()


def fern():
    s = Sheet(3)
    r = s.r
    G = C('46562a', '5a6a30', '6e6a34', '37481f')
    t = np.linspace(0, 1, 7)
    w = np.sin(t * math.pi) ** 0.6 * 0.3 * (1 - 0.35 * t)
    leafl = (
        np.concatenate(
            [np.stack([t, w, 0 * t], 1), np.stack([t, -w, 0 * t], 1), np.stack([t, 0 * t, 0.07 + 0 * t], 1)]
        ),
        np.array(
            [
                x
                for i in range(6)
                for x in ((i, i + 1, 14 + i), (i + 1, 15 + i, 14 + i), (7 + i, 14 + i, 8 + i), (8 + i, 14 + i, 15 + i))
            ]
        ),
        np.concatenate([0.7 + 0 * t, 0.5 + 0 * t, 1 + 0 * t]),
    )
    q = path(r, [0.5, 0, 0], math.pi / 2, 0.97, 20, 0.012)
    s.stem(q, 0.006, 0.0015, C('6b5a30')[0], 0.01)
    n = 27
    for i in range(n):
        u = 0.1 + 0.88 * i / n
        k = q[int(u * 19)]
        L = 0.43 * math.sin(math.pi * min(1, (u * 0.82 + 0.13))) ** 1.15 * (1 - 0.15 * u)
        for sg in (1, -1):
            a = math.pi / 2 + sg * (1.28 - 0.45 * u)
            p = path(r, k, a, L, 9, 0.03, -sg * 0.25)
            s.stem(p, 0.0022, 0.0008, G[1], 0.008)
            m = max(4, int(L * 48))
            c = G[r.integers(4)] * r.uniform(0.8, 1.15)
            for j in range(m):
                for e in (1, -1):
                    v = (j + 0.6) / m
                    s.put(
                        leafl,
                        p[int(v * 8)] * (1 - (v * 8) % 1) + p[min(8, int(v * 8) + 1)] * ((v * 8) % 1),
                        a + e * 1.15 * (1 - 0.3 * v),
                        0.052 * (1 - 0.75 * v) * (0.5 + L * 1.4),
                        c * r.uniform(0.9, 1.1),
                        0.12,
                    )
    return s.done()


def oak(green=False):
    s = Sheet(4)
    r = s.r
    B = C('4c4238')[0]
    D = C('7a4e22', '8f6230', '5d3a1c', '9a7a3a', '6b5a2a', '4e4a20')
    K = [based(leaf(r, 0)) for _ in range(8)]

    def go(p, a, L, d):
        q = path(r, p, a, L, 10, 0.13 if d else 0.04)
        s.stem(q, [0.0085, 0.005, 0.003][d], [0.003, 0.002, 0.0015][d], B)
        if d < 2:
            for i in range(7 if d == 0 else 4):
                t = 0.18 + 0.78 * i / (7 if d == 0 else 4)
                go(
                    q[int(t * 9)],
                    a + (1 if i % 2 else -1) * r.uniform(0.5, 1.0),
                    L * r.uniform(0.38, 0.58) * (1.1 - 0.5 * t),
                    d + 1,
                )
        if d:
            for i in range(5 if d == 2 else 3):
                u = r.uniform(0.45, 1)
                s.put(
                    K[r.integers(8)],
                    q[int(u * 9)],
                    a + r.normal(0, 0.9),
                    r.uniform(0.085, 0.135),
                    D[r.integers(6)] * r.uniform(0.7, 1.15),
                    0.5,
                    z=r.uniform(0, 0.05),
                )

    go([0.5, 0, 0], math.pi / 2, 0.84, 0)
    return s.done()


def umbel():
    s = Sheet(5)
    r = s.r
    B = C('7c684a', '5f4d35', '8d7a58')

    def one(x, L, a0):
        q = path(r, [x, 0, 0], a0, L, 12, 0.05)
        c = B[r.integers(3)]
        s.stem(q, 0.006, 0.003, c)
        for t, k in ((1, 1.0), (0.72, 0.6), (0.5, 0.5)):
            p = q[int(t * 11)]
            a1 = a0 + (0 if t == 1 else (1 if r.random() < 0.5 else -1) * 0.7)
            if t < 1:
                e = path(r, p, a1, L * 0.32, 7, 0.05)
                s.stem(e, 0.003, 0.002, c)
                p = e[-1]
            for i in range(13):
                a = a1 + (i - 6) * 0.165
                l = 0.11 * k * r.uniform(0.85, 1.1)
                e = path(r, p, a, l, 5, 0.05, -(i - 6) * 0.05)
                s.stem(e, 0.0016, 0.001, c)
                for j in range(9):
                    b = a + (j - 4) * 0.3
                    g = e[-1] + np.array([math.cos(b), math.sin(b), 0]) * 0.024 * k
                    s.stem(np.array([e[-1], (e[-1] + g) / 2, g]), 0.0009, 0.0007, c)
                    v, f = ico(1)
                    s.add(v * [0.0052, 0.0036, 0.0036] + g + [0, 0, 0.004], f, B[r.integers(3)] * r.uniform(0.5, 1.0))

    one(0.5, 0.82, math.pi / 2 + 0.02)
    one(0.44, 0.56, math.pi / 2 + 0.3)
    one(0.57, 0.46, math.pi / 2 - 0.36)
    return s.done()


def bramble():
    s = Sheet(6)
    r = s.r
    G = C('2f3f1e', '40502a', '55301f', '4a4a22', '263518')
    B = C('5b3030')[0]
    t = np.linspace(0, 1, 11)
    w = np.sin(np.minimum(1, t * 1.02) * math.pi) ** 0.62 * 0.36 * (1 - 0.25 * t) + 0.022 * np.where(
        np.arange(11) % 2, 1, -1
    ) * (t > 0.02) * (t < 0.98)
    z = 0.05 * np.abs(np.sin(t * 15))
    L = (
        np.concatenate([np.stack([t, w, z], 1), np.stack([t, 0 * t, 0 * t], 1), np.stack([t, -w, z], 1)]),
        np.array(
            [
                x
                for j in (0, 11)
                for i in range(10)
                for x in ((j + i, j + 11 + i, j + i + 1), (j + i + 1, j + 11 + i, j + 12 + i))
            ]
        ),
        np.concatenate([0.9 + 0 * t, 0.25 + 0 * t, 0.75 + 0 * t]),
    )
    for x, a0, Lg in ((0.5, math.pi / 2, 0.9), (0.48, math.pi / 2 + 0.34, 0.66), (0.52, math.pi / 2 - 0.36, 0.6)):
        q = path(r, [x, 0, 0], a0, Lg, 14, 0.07, (a0 - math.pi / 2) * 0.8)
        s.stem(q, 0.008, 0.003, B)
        for i in range(1, 14):
            p = q[i]
            sg = 1 if i % 2 else -1
            a = a0 + sg * r.uniform(0.8, 1.2)
            e = path(r, p, a, 0.055, 5, 0.05)
            s.stem(e, 0.0025, 0.0018, B)
            c = G[r.integers(5)] * r.uniform(0.75, 1.2)
            for k in (-1.05, 0, 1.05):
                s.put(
                    L,
                    e[-1],
                    a + k,
                    r.uniform(0.085, 0.12) * (1.1 if k == 0 else 0.85),
                    c * r.uniform(0.9, 1.1),
                    0.35,
                    z=r.uniform(0.01, 0.05),
                )
    return s.done()


def lichen():
    s = Sheet(7)
    r = s.r
    G = C('8a9070', '727a58', '9aa084', '5d6446')
    for _ in range(170):
        x = 0.5 + r.normal(0, 0.13)
        q = path(
            r,
            [x, 1.0, 0],
            -math.pi / 2 + r.normal(0, 0.12),
            r.uniform(0.25, 0.97) * math.exp(-(((x - 0.5) / 0.26) ** 2)),
            16,
            0.16,
            r.normal(0, 0.5),
        )
        s.stem(q, 0.0032, 0.001, G[r.integers(4)], r.uniform(0, 0.04))
        [
            s.stem(
                path(r, q[int(r.integers(3, 14))], -math.pi / 2 + r.normal(0, 0.8), r.uniform(0.03, 0.11), 6, 0.25),
                0.0015,
                0.0007,
                G[r.integers(4)],
                0.02,
            )
            for _ in range(5)
        ]
    return s.done()


def twigs():
    s = Sheet(8)
    r = s.r
    B = C('4a4138', '3a332c', '5a5044')

    def go(p, a, L, d):
        q = path(r, p, a, L, 10, 0.13 if d else 0.04)
        s.stem(q, [0.011, 0.006, 0.0035, 0.002][d], [0.004, 0.0025, 0.0016, 0.001][d], B[r.integers(3)], d * 0.004)
        if d < 3:
            n = [8, 6, 4][d]
            for i in range(n):
                t = 0.15 + 0.8 * i / n
                go(
                    q[int(t * 9)],
                    a + (1 if (i + d) % 2 else -1) * r.uniform(0.45, 1.0),
                    L * r.uniform(0.4, 0.6) * (1.08 - 0.5 * t),
                    d + 1,
                )

    go([0.5, 0, 0], math.pi / 2, 0.78, 0)
    return s.done()


if __name__ == '__main__':
    t = time.time()
    T = [f() for f in (yew, grass, fern, oak, umbel, bramble, lichen, twigs)]
    T = [q[::-1] for q in T]  # bottom edge at the bottom of the picture
    im = np.concatenate([np.concatenate(T[:4], 1), np.concatenate(T[4:], 1)], 0)
    im = Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    im.save(os.path.join(ROOT, 'public/tex/sprigs.webp'), quality=84, alpha_quality=90, exact=True)
    print('sprigs', im.size, f'{time.time() - t:.0f}s')
    if os.environ.get('SEE'):
        b = Image.new('RGBA', im.size, (120, 130, 140, 255))
        b.alpha_composite(im)
        b.convert('RGB').save(os.environ['SEE'])
