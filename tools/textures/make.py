#!/usr/bin/env python3
"""Synthesises every ground texture in the game. Tileable 512px, RGB albedo + A height.
python3 tools/textures/make.py [name ...]      writes public/tex/<name>.webp"""

import sys, os, numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image

N = 512
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
U, V = X / N, Y / N
OUT = os.path.join(os.path.dirname(__file__), '../../public/tex')


def rgb(h):
    return np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def noise(seed, lo=2, hi=256, beta=1.8):
    """Periodic coloured noise, roughly 0..1. lo/hi: cycles per tile."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((N, N)))
    k = np.hypot(*np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N))
    k[0, 0] = 1
    a = np.where((k >= lo) & (k <= hi), k ** (-beta / 2 - 0.5), 0)
    g = np.fft.ifft2(f * a).real
    g = (g - g.mean()) / g.std()
    return np.clip(g * 0.21 + 0.5, 0, 1).astype(np.float32)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def warp(im, dx, dy):
    return map_coordinates(im, [(Y + dy) % N, (X + dx) % N], order=1, mode='wrap')


def blur(im, s):
    return gaussian_filter(im, s, mode='wrap')


def points(n, seed, relax=0):
    r = np.random.default_rng(seed)
    p = r.random((n, 2)) * N
    for _ in range(relax):
        t = cKDTree(p, boxsize=N)
        _, i = t.query(np.stack([X.ravel(), Y.ravel()], 1)[::7] % N)
        q = np.stack([X.ravel(), Y.ravel()], 1)[::7]
        d = q - p[i]
        d -= N * np.round(d / N)
        s = np.zeros_like(p)
        c = np.bincount(i, minlength=n).clip(1)
        for k in (0, 1):
            s[:, k] = np.bincount(i, d[:, k], n) / c
        p = (p + s) % N
    return p


def voronoi(p, dx=0, dy=0):
    t = cKDTree(p, boxsize=N)
    d, i = t.query(np.stack([((X + dx) % N).ravel(), ((Y + dy) % N).ravel()], 1), k=3)
    d = d.astype(np.float32)
    return d[:, 0].reshape(N, N), d[:, 1].reshape(N, N), i[:, 0].reshape(N, N), i[:, 1].reshape(N, N)


def edge(p, dx=0, dy=0):
    """Distance to the nearest cell border, in pixels, and the cell id."""
    t = cKDTree(p, boxsize=N)
    q = np.stack([((X + dx) % N).ravel(), ((Y + dy) % N).ravel()], 1)
    _, i = t.query(q, k=5)
    a = p[i[:, 0]]
    best = np.full(N * N, 1e9)
    da = q - a
    da -= N * np.round(da / N)
    for k in range(1, 5):
        b = p[i[:, k]] - q
        b -= N * np.round(b / N)
        m = (b - da) / 2
        n = b + da
        l = np.hypot(n[:, 0], n[:, 1]) + 1e-6
        best = np.minimum(best, (m * n).sum(1) / l)
    return best.reshape(N, N).astype(np.float32), i[:, 0].reshape(N, N)


class Canvas:
    def __init__(s, col, h):
        s.c = np.broadcast_to(col, (N, N, 3)).astype(np.float32).copy()
        s.h = np.broadcast_to(h, (N, N)).astype(np.float32).copy()

    def tint(s, m, col, k=1.0):
        m = np.clip(m * k, 0, 1)[..., None]
        s.c = s.c * (1 - m) + rgb(col) * m if isinstance(col, str) else s.c * (1 - m) + col * m

    def mul(s, f):
        s.c *= f[..., None] if f.ndim == 2 else f

    def stamp(s, x, y, r, ang, fn, col, z, shadow=0.45, aa=1.0):
        """Drop a small object. fn(u,v)->(signed distance px, height 0..1, shade) in local pixels, u along its length."""
        R = int(np.ceil(r)) + 3
        gy, gx = np.mgrid[-R : R + 1, -R : R + 1].astype(np.float32)
        fx, fy = x - np.floor(x), y - np.floor(y)
        lx, ly = gx - fx, gy - fy
        c, q = np.cos(ang), np.sin(ang)
        u, v = lx * c + ly * q, -lx * q + ly * c
        d, h, sh = fn(u, v)
        ix = (int(np.floor(x)) + np.arange(-R, R + 1)) % N
        iy = (int(np.floor(y)) + np.arange(-R, R + 1)) % N
        g = np.ix_(iy, ix)
        if shadow:
            k = np.clip(1 - np.clip(np.roll(np.roll(d, 2, 0), 2, 1), 0, 4) / 4, 0, 1) * shadow
            s.c[g] *= (1 - k)[..., None]
        a = np.clip(0.5 - d / aa, 0, 1)
        H = s.h[g]
        s.h[g] = H * (1 - a) + np.maximum(H, z + h) * a
        s.c[g] = s.c[g] * (1 - a[..., None]) + (col * sh[..., None]) * a[..., None]

    def save(s, name, contrast=1.0):
        h = s.h - s.h.min()
        h /= h.max()
        cav = blur(h, 5) - h
        s.c *= np.clip(1 - cav * 1.1, 0.45, 1.25)[..., None]
        g = s.c.mean((0, 1))
        s.c = (s.c - g) * contrast + g
        a = np.dstack([np.clip(s.c, 0, 1), np.clip(h, 0, 1)])
        return Image.fromarray((a * 255 + 0.5).astype(np.uint8), 'RGBA')


def blade(L, w, bend):
    return lambda u, v: (
        lambda t, q: (
            np.where(np.abs(u) > L, np.hypot(np.abs(u) - L, q), np.abs(q))
            - w * np.clip(1 - np.clip(t, 0, 1) ** 2, 0.15, 1),
            np.full_like(u, 0.0) + t * 0.1,
            0.55 + 0.55 * t,
        )
    )((u + L) / (2 * L), v - bend * (u / L) ** 2 * L * 0.35)


def pebble(rx, ry, seed):
    r = np.random.default_rng(seed)
    p = r.random(4) * 6.28
    k = r.random(3) * 0.12

    def f(u, v):
        a = np.arctan2(v / ry, u / rx)
        q = np.hypot(u / rx, v / ry) * (
            1 + k[0] * np.sin(a * 2 + p[0]) + k[1] * np.sin(a * 3 + p[1]) + k[2] * np.sin(a * 5 + p[2])
        )
        h = np.sqrt(np.clip(1 - q * q, 0, 1))
        return (q - 1) * min(rx, ry), h * 0.35, 0.62 + 0.5 * h - (v / ry) * 0.16

    return f


def leaf(L, w):
    return lambda u, v: (
        (np.abs(v) - w * np.sqrt(np.clip(1 - (u / L) ** 2, 0, 1)) * (0.75 - 0.35 * u / L))
        + np.clip(np.abs(u) - L, 0, 99),
        0.1 - np.abs(v) / w * 0.06,
        0.92 - 0.34 * (np.abs(v) < 0.7) + 0.15 * np.sign(v) + 0.1 * np.sin(u * 1.1 + np.abs(v) * 1.4),
    )


def bone(L, w):
    return lambda u, v: (
        np.minimum(
            np.where(np.abs(u) < L, np.abs(v), 99) - w * (0.72 + 0.3 * (u / L) ** 2),
            np.minimum(np.hypot(np.abs(u) - L, v - w * 0.75), np.hypot(np.abs(u) - L, v + w * 0.75)) - w * 1.0,
        ),
        0.3 * np.sqrt(np.clip(1 - (v / (w * 1.9)) ** 2, 0, 1)),
        0.72 + 0.4 * np.clip(1 - np.abs(v + w * 0.3) / (w * 1.6), 0, 1),
    )


def rib(R, w, a0):
    return lambda u, v: (
        (lambda q, a: np.where(np.abs(a) < a0, np.abs(q - R), 99) - w * (1.15 - 0.5 * np.abs(a) / a0))(
            np.hypot(u + R, v), np.arctan2(v, u + R)
        ),
        np.full_like(u, 0.22),
        0.8 + 0.25 * (np.hypot(u + R, v) - R < 0),
    )


def skull(r):
    def f(u, v):
        d = np.minimum(np.hypot(u / 1.12, v) - r, np.maximum(np.abs(u - r * 0.95) - r * 0.42, np.abs(v) - r * 0.55))
        eye = np.minimum(np.hypot(u - r * 0.5, v - r * 0.42), np.hypot(u - r * 0.5, v + r * 0.42)) - r * 0.28
        nose = np.hypot(u - r * 0.88, v) - r * 0.13
        teeth = (u > r * 1.05) & (np.abs(((v / (r * 0.26)) % 1) - 0.5) > 0.36)
        s = 0.95 - 0.35 * np.hypot(u, v) / r
        s = np.where((eye < 0) | (nose < 0) | teeth, 0.16, s)
        return d, np.sqrt(np.clip(1.3 - (np.hypot(u, v) / r) ** 2, 0, 1)) * 0.42 * np.where(eye < 0, 0.45, 1), s

    return f


def scatter(n, seed):
    r = np.random.default_rng(seed)
    return r, r.random((n, 2)) * N, r.random(n) * 6.283


def grass(cv, n, seed, cols, L=(7, 15), w=1.05, mask=None, z=0.32, flow=None):
    r, p, a = scatter(n, seed)
    cols = [rgb(c) for c in cols]
    for (x, y), t in zip(p, a):
        if mask is not None and mask[int(y) % N, int(x) % N] < r.random():
            continue
        if flow is not None:
            t = flow[int(y) % N, int(x) % N] * 6.283 + (r.random() - 0.5) * 1.5
        l = r.uniform(*L)
        cv.stamp(
            x,
            y,
            l + 2,
            t,
            blade(l, w * r.uniform(0.8, 1.3), r.uniform(-1, 1)),
            cols[r.integers(len(cols))] * r.uniform(0.65, 1.25),
            z + r.random() * 0.12,
            0.22,
        )


def pebbles(cv, n, seed, cols, R=(2, 7), z=0.2, mask=None, shadow=0.5):
    r, p, a = scatter(n, seed)
    cols = [rgb(c) for c in cols]
    s = np.sort(R[0] + (R[1] - R[0]) * r.random(n) ** 2.6)
    for i, ((x, y), t) in enumerate(zip(p, a)):
        if mask is not None and mask[int(y) % N, int(x) % N] < r.random():
            continue
        cv.stamp(
            x,
            y,
            s[i] * 1.5,
            t,
            pebble(s[i], s[i] * r.uniform(0.6, 0.95), seed + i),
            cols[r.integers(len(cols))] * r.uniform(0.7, 1.2),
            z + s[i] * 0.008,
            shadow,
        )


def soil(seed, a, b, c=None):
    n1, n2, n3 = noise(seed, 2, 24), noise(seed + 1, 8, 200, 1.1), noise(seed + 2, 60, 256, 0.3)
    m = sstep(0.3, 0.72, n1 * 0.6 + n2 * 0.4)
    col = rgb(a) * (1 - m[..., None]) + rgb(b) * m[..., None]
    col = col * (0.72 + 0.38 * n2 + 0.22 * n3)[..., None]
    cv = Canvas(col, 0.12 + 0.22 * n1 + 0.14 * n2 + 0.08 * n3)
    if c:
        cv.tint(sstep(0.58, 0.75, noise(seed + 5, 3, 40)), c, 0.6)
    return cv


def cracks(seed, n=26, w=1.6, amt=0.5):
    e, _ = edge(points(n, seed), (noise(seed + 1, 4, 80) - 0.5) * 46, (noise(seed + 2, 4, 80) - 0.5) * 46)
    return (1 - sstep(w * 0.4, w * 1.6, e)) * sstep(1 - amt - 0.08, 1 - amt + 0.08, noise(seed + 3, 2, 9))


def heath():
    cv = soil(11, '2e261d', '473b2c')
    bare = noise(14, 2, 12)
    m = 1 - sstep(0.5, 0.72, bare)
    pebbles(cv, 90, 15, ['5a5348', '474038', '6a6253'], (2, 6))
    fl = blur(noise(16, 2, 7), 3)
    grass(cv, 2600, 17, ['2b2a1c', '3a3522', '332c1c'], (8, 16), 1.2, m, 0.3, fl)
    grass(cv, 2300, 18, ['5a5132', '6f6440', '4a4a2c', '80734c', '3e4428'], (6, 15), 0.95, m, 0.42, fl)
    grass(cv, 420, 19, ['8f8258', '9a8d66', '6c5a38'], (7, 13), 0.8, m, 0.54, fl)
    return cv.save('heath')


def dirt():
    cv = soil(31, '3a3026', '57493a', '2a231c')
    r = noise(36, 3, 14)
    cv.h += r * 0.1
    cv.tint(cracks(37, 40, 1.3, 0.42), '1a1512', 0.75)
    pebbles(cv, 420, 33, ['6d6355', '564d42', '7b7161', '48413a'], (1.6, 6.5), 0.14)
    pebbles(cv, 900, 34, ['7a6e5c', '4c4439'], (0.9, 2), 0.16, None, 0.3)
    grass(cv, 170, 35, ['5d5236', '463e28'], (6, 13), 0.85, sstep(0.55, 0.75, noise(38, 2, 10)), 0.25)
    return cv.save('dirt')


def leaves():
    cv = soil(51, '1f1a15', '332a20')
    r, p, a = scatter(3000, 52)
    cols = [rgb(c) for c in ('4a2c1e', '5a3822', '34241b', '66502f', '453823', '2a211c', '6e4226', '3c2521', '4a412a')]
    for i, ((x, y), t) in enumerate(zip(p, a)):
        k = i / 3000
        l = r.uniform(5, 11)
        cv.stamp(
            x,
            y,
            l + 2,
            t,
            leaf(l, l * r.uniform(0.42, 0.62)),
            cols[r.integers(len(cols))] * (0.42 + 0.72 * k) * r.uniform(0.75, 1.2),
            0.2 + 0.42 * k,
            0.32,
        )
    r, p, a = scatter(46, 57)
    for (x, y), t in zip(p, a):
        l = r.uniform(18, 46)
        cv.stamp(
            x,
            y,
            l + 3,
            t,
            blade(l, r.uniform(1.5, 2.6), r.uniform(-0.7, 0.7)),
            rgb('4a3c2e') * r.uniform(0.7, 1.2),
            0.66,
            0.5,
        )
    pebbles(cv, 26, 58, ['55504a', '46423c'], (3, 7), 0.5)
    return cv.save('leaves')


def mud():
    n = noise(71, 2, 10)
    cv = soil(72, '231f18', '3a3325')
    low = 1 - sstep(0.4, 0.56, n + 0.12 * (noise(73, 8, 60) - 0.5))
    cv.h = cv.h * 0.55 + 0.35 * sstep(0.35, 0.75, n)
    rip = 0.5 + 0.5 * np.sin(warp(noise(74, 2, 8), 0, 0) * 90)
    cv.h += 0.025 * rip * (1 - low)
    cv.tint(low, '141812', 0.8)
    cv.h = cv.h * (1 - low) + 0.05 * low
    cv.tint((1 - low) * sstep(0.55, 0.75, noise(75, 4, 40)), '3f4526', 0.6)
    pebbles(cv, 90, 76, ['4b463c', '35322b'], (1.5, 5), 0.3, 1 - low)
    grass(
        cv,
        1100,
        77,
        ['4a4a2a', '5e5732', '343a22', '6e6540'],
        (7, 16),
        0.95,
        (1 - low) * sstep(0.45, 0.7, noise(78, 3, 14)),
        0.4,
    )
    r, p, a = scatter(26, 79)
    for (x, y), t in zip(p, a):
        l = r.uniform(12, 30)
        cv.stamp(x, y, l + 3, t, blade(l, 1.5, r.uniform(-0.5, 0.5)), rgb('6a5d3c') * r.uniform(0.5, 1), 0.42, 0.3)
    return cv.save('mud')


def slag():
    dx, dy = (noise(91, 6, 60) - 0.5) * 20, (noise(92, 6, 60) - 0.5) * 20
    cv = soil(93, '2b2826', '45403b')
    r = np.random.default_rng(94)
    for n, s, z in ((520, 95, 0.12), (190, 96, 0.3)):
        p = points(n, s, 1)
        e, i = edge(p, dx, dy)
        k = r.random(n)[i]
        keep = sstep(0.32, 0.36, k)
        R = N / np.sqrt(n) * 0.5
        h = np.clip(e / R, 0, 1) ** 0.6
        a = sstep(0.8, 2.4, e) * keep
        tone = (0.55 + 0.75 * r.random(n))[i]
        tilt = ((X - p[i, 0] + N / 2) % N - N / 2) * (r.random(n) - 0.5)[i] + ((Y - p[i, 1] + N / 2) % N - N / 2) * (
            r.random(n) - 0.5
        )[i]
        col = (rgb('35302e') * tone[..., None] + (r.random(n)[i] < 0.12)[..., None] * rgb('1c0c05')) * (
            0.8 + 0.3 * h + tilt / R * 0.5
        )[..., None]
        cv.c = cv.c * (1 - a[..., None]) + col * a[..., None]
        cv.h = cv.h * (1 - a) + np.maximum(cv.h, z + 0.34 * h + tilt / R * 0.12) * a
    dust = sstep(0.55, 0.78, noise(97, 3, 30))
    cv.tint(dust, '6b645c', 0.45)
    g = (noise(98, 60, 256, 0.2) > 0.86) & (noise(99, 3, 12) > 0.6)
    cv.tint(blur(g.astype(np.float32), 0.7), 'ffb84a', 1.1)
    pebbles(cv, 120, 90, ['5a544e', '3c3734'], (2, 7), 0.34)
    return cv.save('slag')


def cobble():
    p = points(118, 111, 3)
    dx, dy = (noise(112, 4, 30) - 0.5) * 9, (noise(113, 4, 30) - 0.5) * 9
    e, i = edge(p, dx, dy)
    r = np.random.default_rng(114)
    cv = soil(115, '231e18', '39312a')
    a = sstep(2.0, 4.6, e)
    h = np.clip((e - 2) / 15, 0, 1)
    h = 1 - (1 - h) ** 2.4
    tone = (0.62 + 0.6 * r.random(118))[i]
    base = np.stack([rgb('5f5a55'), rgb('56504a'), rgb('6a6258'), rgb('4b4a4c')])[r.integers(0, 4, 118)][i]
    n = noise(116, 10, 220, 1.0)
    n2 = noise(117, 3, 30)
    tx, ty = ((X - p[i, 0] + N / 2) % N - N / 2), ((Y - p[i, 1] + N / 2) % N - N / 2)
    tilt = (tx * (r.random(118) - 0.5)[i] + ty * (r.random(118) - 0.5)[i]) / 22
    col = base * (tone * (0.6 + 0.4 * h + 0.42 * (n - 0.5) + tilt * 0.28))[..., None]
    cv.c = cv.c * (1 - a[..., None]) + col * a[..., None]
    cv.h = cv.h * 0.4 * (1 - a) + (0.42 + 0.42 * h + tilt * 0.12 + (n - 0.5) * 0.12) * a
    cv.tint((1 - a) * sstep(0.48, 0.66, n2), '39401f', 0.8)
    cv.tint(a * cracks(118, 60, 1.2, 0.3), '1c1917', 0.6)
    grass(cv, 260, 119, ['4b4a2a', '5d5534'], (4, 9), 0.8, (1 - a) * sstep(0.5, 0.65, n2), 0.4)
    return cv.save('cobble')


def ashlar(rows, seed, wmin=1.0, wmax=2.1):
    """Irregular coursed slabs; returns distance to joint (px) and slab id."""
    r = np.random.default_rng(seed)
    hs = r.uniform(0.75, 1.3, rows)
    ys = np.concatenate([[0], np.cumsum(hs / hs.sum())]) * N
    E = np.zeros((N, N), np.float32)
    I = np.zeros((N, N), int)
    n = 0
    wy = (Y + (noise(seed + 1, 3, 40) - 0.5) * 5) % N
    wx = X + (noise(seed + 2, 3, 40) - 0.5) * 5
    row = np.clip(np.searchsorted(ys, wy, 'right') - 1, 0, rows - 1)
    for k in range(rows):
        hh = ys[k + 1] - ys[k]
        ws = []
        while sum(ws) < N / hh:
            ws.append(r.uniform(wmin, wmax))
        ws = np.array(ws)
        xs = np.concatenate([[0], np.cumsum(ws / ws.sum())]) * N
        off = r.random() * N
        q = (wx + off) % N
        j = np.clip(np.searchsorted(xs, q, 'right') - 1, 0, len(ws) - 1)
        m = row == k
        ex = np.minimum(q - xs[j], xs[j + 1] - q)
        ey = np.minimum(wy - ys[k], ys[k + 1] - wy)
        E[m] = np.minimum(ex, ey)[m]
        I[m] = (n + j)[m]
        n += len(ws)
    return E, I, n


def flags():
    E, I, n = ashlar(5, 131)
    r = np.random.default_rng(132)
    chip = (noise(133, 8, 90) - 0.45) * 9
    e = E - np.clip(chip, 0, 9) * sstep(0.45, 0.7, noise(134, 3, 12))
    cv = soil(135, '1f1a16', '332b24')
    a = sstep(1.6, 3.8, e)
    n1, n2 = noise(136, 3, 50), noise(137, 20, 256, 0.8)
    tone = r.uniform(0.7, 1.2, n)[I]
    base = np.stack([rgb('565049'), rgb('4c4742'), rgb('5e574c')])[r.integers(0, 3, n)][I]
    ck = cracks(138, 18, 1.5, 0.5)
    h = 0.5 + 0.16 * sstep(2, 9, e) + (r.random(n) * 0.16)[I] + 0.1 * (n1 - 0.5) + 0.07 * (n2 - 0.5) - ck * 0.3
    col = base * (tone * (0.58 + 0.5 * n1 + 0.34 * (n2 - 0.5) + 0.12 * sstep(3, 10, e)))[..., None]
    cv.c = cv.c * (1 - a[..., None]) + col * a[..., None]
    cv.h = cv.h * 0.5 * (1 - a) + h * a
    cv.tint(ck * a, '14100e', 0.85)
    st = sstep(0.6, 0.74, noise(139, 2, 14))
    cv.tint(st, '2a2019', 0.5)
    cv.tint(sstep(0.66, 0.74, noise(140, 3, 20)), '3c1f18', 0.35)
    pebbles(cv, 90, 141, ['5d564c', '857a66'], (1.2, 3.6), 0.55)
    return cv.save('flags')


def tiles():
    q = N / 10
    r = np.random.default_rng(151)
    wx, wy = (X + (noise(152, 2, 20) - 0.5) * 5) % N, (Y + (noise(153, 2, 20) - 0.5) * 5) % N
    i, j = (wx // q).astype(int) % 10, (wy // q).astype(int) % 10
    I = i + j * 10
    fx, fy = wx % q, wy % q
    e = np.minimum(np.minimum(fx, q - fx), np.minimum(fy, q - fy)) - np.clip((noise(154, 10, 100) - 0.55) * 14, 0, 9)
    gone = (r.random(100) < 0.09)[I]
    cv = soil(155, '1d211c', '2e3029')
    a = sstep(1.1, 2.6, e) * (1 - gone)
    dark = ((i + j) & 1) == 0
    tone = r.uniform(0.75, 1.2, 100)[I]
    n1, n2 = noise(156, 3, 60), noise(157, 20, 256, 0.8)
    base = np.where(dark[..., None], rgb('2a302f'), rgb('77766a'))
    col = base * (tone * (0.62 + 0.5 * n1 + 0.28 * (n2 - 0.5)))[..., None]
    tx, ty = (r.random(100) - 0.5)[I], (r.random(100) - 0.5)[I]
    ck = cracks(158, 40, 1.1, 0.4)
    h = 0.5 + ((fx / q - 0.5) * tx + (fy / q - 0.5) * ty) * 0.22 + (r.random(100) * 0.08)[I] + 0.05 * n2 - ck * 0.2
    cv.c = cv.c * (1 - a[..., None]) + col * a[..., None]
    cv.h = cv.h * 0.6 * (1 - a) + h * a
    cv.tint(ck * a, '101211', 0.8)
    al = sstep(0.52, 0.72, noise(159, 2, 26))
    cv.tint(al, '2c3a28', 0.55)
    cv.tint((1 - a) * al, '26361f', 0.8)
    pebbles(cv, 70, 160, ['5f6058', '3d4440'], (1.4, 4), 0.5, gone * 0.8 + 0.2)
    return cv.save('tiles')


def basalt():
    p = points(34, 171, 2)
    dx, dy = (noise(172, 5, 60) - 0.5) * 8, (noise(173, 5, 60) - 0.5) * 8
    e, i = edge(p, dx, dy)
    r = np.random.default_rng(174)
    cv = soil(175, '141216', '221e22')
    a = sstep(1.6, 4.2, e)
    n1, n2 = noise(176, 3, 60), noise(177, 20, 256, 0.7)
    tone = r.uniform(0.75, 1.25, 34)[i]
    tx, ty = ((X - p[i, 0] + N / 2) % N - N / 2), ((Y - p[i, 1] + N / 2) % N - N / 2)
    ang = np.arctan2(ty, tx)
    rad = np.hypot(tx, ty)
    sp = (r.random(34) < 0.36)[i] & (rad < 34) & (rad > 3)
    sw = np.where(r.random(34)[i] < 0.5, 1, -1)
    groove = np.where(sp, 1 - sstep(0.12, 0.3, np.abs(((rad / 7.5 - sw * ang / 6.2832) % 1) - 0.5)), 0) * a
    lay = 0.5 + 0.5 * np.sin((tx * np.cos(r.random(34) * 6)[i] + ty * np.sin(r.random(34) * 6)[i]) * 0.5 + n1 * 12)
    col = (
        np.stack([rgb('39363c'), rgb('302e36'), rgb('423c3e')])[r.integers(0, 3, 34)][i]
        * (tone * (0.55 + 0.55 * n1 + 0.3 * (n2 - 0.5) + 0.08 * lay))[..., None]
    )
    cv.c = cv.c * (1 - a[..., None]) + col * a[..., None]
    cv.h = (
        cv.h * 0.4 * (1 - a)
        + (0.5 + 0.14 * sstep(3, 12, e) + 0.1 * n1 + 0.05 * lay + (r.random(34) * 0.14)[i] - groove * 0.24) * a
    )
    cv.tint(groove, '0d0b0d', 0.62)
    g = sstep(0.7, 0.8, noise(178, 40, 200, 0.4)) * (1 - a)
    cv.tint(g, 'b8862c', 0.8)
    return cv.save('basalt')


def rock():
    n1, n2, n3 = noise(191, 2, 20), noise(192, 6, 90, 1.4), noise(193, 40, 256, 0.6)
    st = np.abs(((n1 * 5 + n2 * 0.9) % 1) - 0.5) * 2
    h = 0.3 * n1 + 0.4 * n2 + 0.16 * st + 0.08 * n3
    m = sstep(0.36, 0.62, h)
    col = rgb('2e2822') * (1 - m[..., None]) + rgb('57504a') * m[..., None]
    cv = Canvas(col * (0.62 + 0.5 * n2 + 0.32 * n3)[..., None], h)
    cv.tint(cracks(194, 30, 1.5, 0.5), '12100e', 0.8)
    lo = 1 - sstep(0.3, 0.46, h)
    cv.tint(lo, '3a3128', 0.6)
    pebbles(cv, 560, 195, ['5b534b', '453e38', '6b635a'], (1.4, 7), 0.3, lo * 0.9 + 0.12)
    return cv.save('rock')


def bones():
    cv = soil(211, '261f19', '3c3228')
    r, p, a = scatter(230, 212)
    cols = [rgb(c) for c in ('9a8c70', '7f725a', 'b0a284', '695e4a')]
    r.random(230)  # not used, but every stone after it falls where it does because these were drawn
    for i, ((x, y), t) in enumerate(zip(p, a)):
        k = r.random()
        c = cols[r.integers(4)] * r.uniform(0.55, 1.0) * (0.6 + 0.5 * i / 230)
        z = 0.2 + 0.4 * i / 230
        if k < 0.5:
            l = r.uniform(12, 26)
            cv.stamp(x, y, l * 1.3, t, bone(l, r.uniform(2.2, 3.4)), c, z)
        elif k < 0.86:
            R = r.uniform(14, 24)
            cv.stamp(x, y, R * 1.6, t, rib(R, 1.9, r.uniform(0.7, 1.2)), c, z)
        else:
            q = r.uniform(8, 11.5)
            cv.stamp(x, y, q * 1.8, t, skull(q), c * 1.1, z + 0.08)
    pebbles(cv, 330, 213, ['8c7f66', '5b5140', '443a2f'], (1, 3.2), 0.3, None, 0.35)
    return cv.save('bones')


def moss():
    p = points(420, 231, 1)
    dx, dy = (noise(232, 6, 60) - 0.5) * 26, (noise(233, 6, 60) - 0.5) * 26
    d, _, i, _ = voronoi(p, dx, dy)
    r = np.random.default_rng(234)
    s = (N / np.sqrt(420)) * 0.62
    h = np.sqrt(np.clip(1 - (d / s) ** 2, 0, 1))
    n = noise(235, 40, 256, 0.3)
    t = r.uniform(0.6, 1.25, 420)[i]
    c = np.stack([rgb('2b3520'), rgb('37401f'), rgb('26302a'), rgb('444a26')])[r.integers(0, 4, 420)][i]
    big = noise(236, 2, 14)
    cv = Canvas(
        c * (t * (0.42 + 0.6 * h + 0.5 * (n - 0.5)))[..., None],
        0.2 + 0.34 * h * r.uniform(0.6, 1, 420)[i] + 0.12 * n + 0.2 * big,
    )
    bare = sstep(0.62, 0.72, noise(237, 3, 20))
    cv.tint(bare, '2a231b', 0.8)
    grass(cv, 900, 238, ['3f4a26', '56602f', '2f3a22'], (5, 11), 0.85, 1 - bare, 0.5)
    r2, q, a = scatter(70, 239)
    for (x, y), _ in zip(q, a):
        cv.stamp(x, y, 4, 0, pebble(1.9, 1.8, 1), rgb('b9b7a0') * r2.uniform(0.6, 1), 0.72, 0.4)
    return cv.save('moss')


def vein():
    """Gold under the barrow: alpha is how bright it runs, not height."""
    dx, dy = (noise(251, 3, 60) - 0.5) * 60, (noise(252, 3, 60) - 0.5) * 60
    e, _ = edge(points(26, 253, 1), dx, dy)
    e2, _ = edge(points(110, 254, 1), dx * 0.6, dy * 0.6)
    n = noise(255, 3, 20)
    a = np.clip(1 - e / (2.4 + 3 * n), 0, 1) ** 1.3 + 0.55 * np.clip(1 - e2 / 1.9, 0, 1) * sstep(0.45, 0.65, n)
    a = np.clip(a + 0.28 * np.exp(-e / 9), 0, 1)
    c = rgb('ff9a1e') * (1 - a[..., None]) + rgb('fff0b0') * a[..., None]
    return Image.fromarray((np.dstack([c, a]) * 255 + 0.5).astype(np.uint8), 'RGBA')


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


def run(n):
    os.makedirs(OUT, exist_ok=True)
    im = ALL[n]()
    im.save(os.path.join(OUT, n + '.webp'), quality=80, alpha_quality=80, method=6, exact=True)
    return n, os.path.getsize(os.path.join(OUT, n + '.webp'))


if __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex:
        for n, s in ex.map(run, sys.argv[1:] or list(ALL)):
            print(n, s // 1024, 'KB')
