#!/usr/bin/env python3
"""Particle and decal sprites: an 8x8 sheet of 128px cells, RGB detail + A coverage. writes public/tex/sprites.webp"""

import os, numpy as np
from scipy.ndimage import gaussian_filter, zoom
from PIL import Image

C, S = 128, 256
g = (np.arange(S) + 0.5) / S * 2 - 1
X, Y = np.meshgrid(g, -g)
D = np.hypot(X, Y)
A = np.arctan2(Y, X)
sheet = np.zeros((C * 8, C * 8, 4), np.float32)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(seed, lo=1.5, hi=60, beta=2.0):
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((S, S)))
    k = np.hypot(*np.meshgrid(np.fft.fftfreq(S) * S, np.fft.fftfreq(S) * S))
    k[0, 0] = 1
    q = np.fft.ifft2(f * np.where((k >= lo) & (k <= hi), k ** (-beta / 2 - 0.5), 0)).real
    return np.clip((q - q.mean()) / q.std() * 0.22 + 0.5, 0, 1)


def put(i, a, v=1.0):
    a = np.clip(np.broadcast_to(a, (S, S)), 0, 1)
    m = ss(1.0, 0.94, np.maximum(np.abs(X), np.abs(Y)))
    a = a * m
    v = np.clip(np.broadcast_to(v, (S, S)), 0, 1)
    dn = lambda q: q.reshape(C, 2, C, 2).mean((1, 3))
    al = dn(a)
    vv = np.where(al > 1e-3, dn(a * v) / np.maximum(al, 1e-3), dn(v))
    y, x = (i // 8) * C, (i % 8) * C
    sheet[y : y + C, x : x + C, :3] = vv[..., None]
    sheet[y : y + C, x : x + C, 3] = al


def seg(ax, ay, bx, by, w0, w1=None):
    w1 = w0 if w1 is None else w1
    dx, dy = bx - ax, by - ay
    t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(X - ax - dx * t, Y - ay - dy * t) - (w0 + (w1 - w0) * t)


def poly(p):
    d = np.full((S, S), 9.0)
    ins = np.zeros((S, S), bool)
    n = len(p)
    for i in range(n):
        (ax, ay), (bx, by) = p[i], p[(i + 1) % n]
        d = np.minimum(d, seg(ax, ay, bx, by, 0))
        c = ((ay > Y) != (by > Y)) & (X < (bx - ax) * (Y - ay) / ((by - ay) or 1e-9) + ax)
        ins ^= c
    return np.where(ins, -d, d)


aa = lambda d, w=0.012: ss(w, -w, d)
n = [noise(i) for i in range(12)]
f = [noise(40 + i, 3, 90, 1.5) for i in range(8)]
put(0, np.exp(-D * D * 4.2) * ss(1, 0.7, D))
for i, k in ((1, 0), (2, 1), (3, 2)):
    q = n[k] * 0.75 + f[k] * 0.35
    put(
        i,
        ss(1.0, 0.15, D + (0.62 - q) * (1.25 if i < 3 else 1.9)) * (0.85 if i < 3 else 0.7),
        0.62 + 0.55 * (q - 0.4) + 0.2 * Y,
    )
for i, k in ((4, 3), (5, 4), (6, 5)):
    w = X + (n[k] - 0.5) * 0.75 * ss(-0.9, 0.9, Y)
    t = (Y + 0.92) / 1.8
    prof = 0.46 * np.sqrt(np.clip(t * 5, 0, 1)) * np.clip(1 - t, 0, 1) ** 0.75 * (1.1 + 0.35 * (f[k] - 0.5))
    d = np.abs(w) / np.maximum(prof, 1e-3)
    a = ss(1.05, 0.55, d) * (t > 0) * (t < 1)
    put(i, a * ss(1.0, 0.8, t), 0.55 + 0.45 * ss(0.8, 0.1, d) * ss(1.0, 0.2, t))
put(7, ss(0.05, 0.0, np.abs(Y) / np.maximum(1 - np.abs(X) ** 1.5, 0.02) * 0.5) * ss(1, 0.2, np.abs(X)), 1)
put(8, ss(0.36, 0.26, D) + 0.5 * np.exp(-D * D * 9), 0.6 + 0.4 * ss(0.3, 0.1, D))
p = [(-0.85, -0.1), (-0.2, -0.3), (0.7, -0.12), (0.9, 0.05), (0.1, 0.32), (-0.5, 0.2)]
put(9, aa(poly(p)), 0.45 + 0.5 * (Y > 0.08 * X) + 0.2 * f[0])
t = (X + 0.9) / 1.8
d = np.abs(Y - 0.12 * np.sin(t * 2.6)) - 0.3 * np.sqrt(np.clip(t * 6, 0, 1)) * np.clip(1 - t, 0, 1) ** 0.55
barbs = 0.5 + 0.5 * np.sin((X * 34 - np.abs(Y) * 40))
put(
    10,
    aa(d + 0.05 * (barbs > 0.86) * (np.abs(Y) > 0.09)),
    0.55 + 0.35 * barbs - 0.35 * (np.abs(Y - 0.12 * np.sin(t * 2.6)) < 0.03),
)
d = np.abs(Y) - 0.42 * np.sqrt(np.clip(1 - (X / 0.9) ** 2, 0, 1)) * (0.8 - 0.3 * X)
put(
    11,
    aa(np.where(np.abs(X) < 0.9, d, 1)),
    0.75 - 0.35 * (np.abs(Y) < 0.03) + 0.15 * np.sin(X * 16 + np.abs(Y) * 18) * 0.7,
)
put(12, ss(0.05, 0.0, np.abs(D - 0.88)))
put(13, ss(0.32, 0.0, np.abs(D - 0.62 - 0.12 * (n[6] - 0.5))) * (0.45 + 0.9 * f[1]) * ss(1, 0.9, D), 0.6 + 0.4 * f[1])
ray = lambda k, p, ph=0: np.abs(np.cos((A + ph) * k / 2)) ** p
put(14, np.clip(ray(4, 60) * ss(1, 0.0, D) ** 1.5 + np.exp(-D * D * 40), 0, 1))
put(15, np.clip(ray(16, 24) * ss(1, 0.1, D) * 0.7 + ray(8, 60) * ss(1, 0.3, D) + np.exp(-D * D * 20), 0, 1))
put(
    16,
    aa(np.minimum(np.hypot(X + 0.42, Y) - 0.34, seg(-0.42, 0, 0.9, 0, 0.3, 0.01))),
    0.7 + 0.3 * (np.hypot(X + 0.5, Y - 0.12) < 0.1),
)


def splat(seed, k, R, stretch=1.0):
    r = np.random.default_rng(seed)
    a = np.zeros((S, S))
    lob = sum(np.cos(A * m + r.random() * 6.28) * r.uniform(0.02, 0.09) for m in (2, 3, 5, 7, 9))
    dd = np.hypot(X / stretch, Y)
    a = np.maximum(a, aa(dd - R - lob * (R / 0.45), 0.03))
    for _ in range(k):
        an, rr = r.random() * 6.28, r.uniform(R * 0.9, 0.92)
        s = r.uniform(0.012, 0.075) * (1.15 - rr * 0.7)
        x, y = np.cos(an) * rr * min(1, stretch), np.sin(an) * rr
        a = np.maximum(a, aa(seg(x, y, x * (1 + s * 2.2), y * (1 + s * 2.2), s, s * 0.35), 0.015))
    return a


for i, sd, k, R in ((17, 5, 34, 0.42), (18, 9, 60, 0.26), (19, 14, 22, 0.52)):
    a = splat(sd, k, R)
    put(i, a * (0.72 + 0.28 * f[2]), 0.55 + 0.35 * f[3] + 0.25 * ss(0.3, 0.7, gaussian_filter(a, 9)))
a = np.zeros((S, S))
r = np.random.default_rng(3)
for _ in range(26):
    y = r.normal(0, 0.24)
    x0 = r.uniform(-0.9, 0.0)
    a = np.maximum(a, aa(seg(x0, y, x0 + r.uniform(0.3, 0.95), y * 1.3, r.uniform(0.01, 0.075), 0.006), 0.02))
put(20, a * (0.65 + 0.35 * f[4]), 0.6 + 0.4 * f[4])
q = D + (n[7] - 0.5) * 0.5 + 0.1 * np.cos(A * 9 + n[8] * 9)
put(21, ss(0.95, 0.2, q) * 0.95, 0.25 + 0.5 * f[5] * ss(0.2, 0.8, D))
r = np.random.default_rng(8)
a = np.zeros((S, S))
for i in range(11):
    an = i / 11 * 6.283 + r.uniform(-0.2, 0.2)
    x, y = 0.0, 0.0
    w = r.uniform(0.022, 0.05)
    for j in range(7):
        nx, ny = x + np.cos(an) * 0.14, y + np.sin(an) * 0.14
        a = np.maximum(a, aa(seg(x, y, nx, ny, w, w * 0.8), 0.012))
        x, y = nx, ny
        an += r.uniform(-0.55, 0.55)
        w *= 0.8
put(22, a, 1)
q = (A + 0.0) / 1.45
R0 = 0.78
th = 0.24 * np.clip(1 - np.abs(q), 0, 1) ** 0.8
d = np.abs(D - R0 + th * 0.5) - th * 0.5
put(23, aa(d, 0.03) * (np.abs(q) < 1) * (0.35 + 0.65 * ss(R0 - th, R0, D)), 0.6 + 0.4 * ss(R0 - th * 0.6, R0, D))
a = np.zeros((S, S))
for o in (-0.36, 0, 0.36):
    t = (X + 0.9) / 1.8
    a = np.maximum(
        a,
        aa(
            np.abs(Y - o - 0.22 * np.sin(t * 3.0) + 0.12)
            - 0.085 * np.clip(np.sin(np.clip(t, 0, 1) * 3.14159), 0, 1) ** 1.4,
            0.016,
        ),
    )
put(24, a, 1)
d = np.minimum(
    seg(-0.55, 0, 0.55, 0, 0.13),
    np.minimum(
        np.minimum(np.hypot(X - 0.62, Y - 0.13), np.hypot(X - 0.62, Y + 0.13)),
        np.minimum(np.hypot(X + 0.62, Y - 0.13), np.hypot(X + 0.62, Y + 0.13)),
    )
    - 0.17,
)
put(25, aa(d), 0.7 + 0.35 * Y / 0.2 * 0.5)
a = np.zeros((S, S))
for i in range(6):
    b = i * np.pi / 3
    c, s = np.cos(b), np.sin(b)
    a = np.maximum(a, aa(seg(0, 0, c * 0.9, s * 0.9, 0.05, 0.02), 0.015))
    for t in (0.38, 0.62):
        for e in (0.7, -0.7):
            a = np.maximum(
                a,
                aa(seg(c * t, s * t, c * t + np.cos(b + e) * 0.24, s * t + np.sin(b + e) * 0.24, 0.032, 0.012), 0.015),
            )
put(26, a, 1)
p = [(-0.2, -0.95), (0.22, -0.95), (0.16, 0.1), (0.02, 0.95), (-0.14, 0.15)]
put(27, aa(poly(p)), 0.5 + 0.5 * (X > 0.02 - Y * 0.02) + 0.2 * f[6] - 0.1)
q = n[9] * 0.7 + f[7] * 0.3
put(28, ss(1.0, 0.0, D + (0.5 - q) * 0.9) * 0.8, 0.7 + 0.3 * q)
w = np.maximum(np.hypot((np.abs(X) - 0.45) / 0.44, (Y - 0.18) / 0.5), 0)
w2 = np.hypot((np.abs(X) - 0.32) / 0.3, (Y + 0.42) / 0.36)
d = np.minimum(w - 1, w2 - 1)
eye = np.hypot((np.abs(X) - 0.5), Y - 0.22)
put(
    29,
    aa(d * 0.4, 0.02),
    0.62
    + 0.2 * np.sin(np.arctan2(Y, np.abs(X)) * 18) * 0.6
    - 0.45 * ((eye < 0.13) & (eye > 0.07))
    + 0.35 * (eye < 0.05),
)
put(
    30,
    np.clip(
        ss(0.035, 0.0, np.abs(((D * 5) % 1) - 0.5) / 5 * 1.2) * (np.cos(A * 8) ** 2 * 0.5 + 0.5) + ray(8, 300), 0, 1
    )
    * ss(1, 0.9, D),
)
sk = np.minimum(np.hypot(X / 0.62, (Y - 0.18) / 0.62) - 1, np.maximum(np.abs(X) - 0.34, np.abs(Y + 0.5) - 0.3))
ey = np.hypot((np.abs(X) - 0.26) / 0.17, (Y - 0.1) / 0.2) - 1
no = np.maximum(np.abs(X) - (0.16 + Y) * 0.4, np.abs(Y + 0.2) - 0.12)
te = (Y < -0.42) & (np.abs(((X * 7) % 1) - 0.5) > 0.36)
a = aa(sk * 0.5, 0.05) * (1 - aa(ey * 0.18)) * (1 - aa(no)) * (1 - 0.8 * te)
put(31, a, 0.75 + 0.3 * n[10])


def glyph(strokes, w=0.07):
    a = np.zeros((S, S))
    for s in strokes:
        a = np.maximum(a, aa(seg(*s, w, w * 0.75), 0.015))
    return a


G = [
    [(0, -0.85, 0, 0.85), (0, 0.5, 0.5, 0.1), (0, 0.1, 0.5, 0.5), (0, -0.5, -0.45, -0.1)],
    [(-0.4, -0.85, -0.4, 0.85), (0.4, -0.85, 0.4, 0.85), (-0.4, 0.3, 0.4, -0.3), (-0.4, -0.3, 0.4, 0.3)],
    [(0, -0.85, 0, 0.85), (-0.55, 0.45, 0, 0.8), (0.55, 0.45, 0, 0.8), (-0.45, -0.2, 0.45, -0.2)],
    [(-0.5, 0.7, 0.5, 0.7), (0, 0.7, 0, -0.2), (0, -0.2, -0.5, -0.8), (0, -0.2, 0.5, -0.8), (-0.3, 0.25, 0.3, 0.25)],
]
for i in range(4):
    put(32 + i, glyph(G[i]))
put(
    36,
    ss(0.07, 0.0, np.abs(D - 0.8)) * ss(0.9, 0.3, np.abs(A))
    + 0.6 * ss(0.05, 0, np.abs(D - 0.56)) * ss(0.8, 0.2, np.abs(A))
    + 0.3 * ss(0.04, 0, np.abs(D - 0.35)) * ss(0.7, 0.1, np.abs(A)),
)
t = (Y + 0.85) / 1.7
prof = 0.34 * np.sqrt(np.clip(t * 4, 0, 1)) * np.clip(1 - t, 0, 1) ** 0.7
d = np.abs(X) / np.maximum(prof, 1e-3)
put(37, ss(1.05, 0.7, d) * (t > 0) * (t < 1), 0.6 + 0.4 * ss(0.8, 0.1, d))
wing = np.minimum(
    np.abs(Y - 0.35 * np.sin(np.clip(np.abs(X), 0, 1) * 3.0) + 0.1) - 0.16 * np.clip(1 - np.abs(X), 0, 1) ** 0.6,
    np.hypot(X / 0.12, (Y + 0.05) / 0.34) * 0.12 - 0.12,
)
put(38, aa(wing), 0.85 - 0.3 * (np.abs(X) > 0.7))
sp = np.abs(((D * 3.4 - A / 6.2832) % 1) - 0.5)
put(39, ss(0.2, 0.08, sp) * ss(0.92, 0.84, D))
put(40, aa(np.maximum(D - 0.85, -(np.hypot(X - 0.38, Y - 0.12) - 0.7))))
h = np.hypot(X / 0.34, (Y + 0.28) / 0.36) * 0.35 - 0.35
for x0, y0, x1, y1 in (
    (-0.27, -0.05, -0.38, 0.5),
    (-0.1, 0.0, -0.13, 0.72),
    (0.08, 0.0, 0.12, 0.7),
    (0.25, -0.05, 0.35, 0.5),
    (0.3, -0.35, 0.66, 0.0),
):
    h = np.minimum(h, seg(x0, y0, x1, y1, 0.09, 0.075))
put(41, aa(h, 0.03) * (0.55 + 0.6 * f[1]), 0.8)
a = np.zeros((S, S))
r = np.random.default_rng(2)
for i in range(13):
    b = -0.2 + i / 12 * (np.pi + 0.4)
    L = r.uniform(0.45, 0.85)
    a = np.maximum(
        a,
        aa(seg(np.cos(b) * 0.25, np.sin(b) * 0.2 - 0.5, np.cos(b) * L, np.sin(b) * L * 1.15 - 0.5, 0.05, 0.02), 0.015),
    )
    a = np.maximum(a, aa(np.hypot(X - np.cos(b) * (L + 0.08), Y - np.sin(b) * (L + 0.1) * 1.1 + 0.5) - 0.04, 0.015))
put(42, a, 0.9)
r = np.random.default_rng(21)
a = np.zeros((S, S))
gl = np.zeros((S, S))
for i in range(6):
    an = i / 6 * 6.283 + r.uniform(-0.3, 0.3)
    x = y = 0.0
    for j in range(6):
        nx, ny = x + np.cos(an) * 0.15, y + np.sin(an) * 0.15
        dd = seg(x, y, nx, ny, 0.0)
        a = np.maximum(a, ss(0.03, 0.0, dd))
        gl = np.maximum(gl, np.exp(-dd * 14))
        x, y = nx, ny
        an += r.uniform(-0.9, 0.9)
put(43, np.clip(a + gl * 0.35, 0, 1), 0.5 + 0.5 * a)
a = aa(np.abs(Y - 0.2 * np.sin(X * 4)) - 0.05 * (1.2 - np.abs(X)), 0.015) * (np.abs(X) < 0.92)
for i in range(7):
    x = -0.78 + i * 0.26
    y = 0.2 * np.sin(x * 4)
    s = 1 if i % 2 else -1
    a = np.maximum(a, aa(seg(x, y, x + 0.14, y + s * 0.3, 0.045, 0.004), 0.012))
put(44, a, 0.75 + 0.3 * f[2])
put(
    45,
    np.clip(aa(np.hypot(X, Y / 0.8) - 0.6) + ray(4, 80) * ss(1, 0, D), 0, 1),
    0.7 + 0.3 * (np.hypot(X + 0.2, Y - 0.2) < 0.25),
)
hx, hy = np.abs(X) * 1.15, Y * 1.15 + 0.1
hd = np.where(hy + 0.0 > 0.0, np.hypot(hx - 0.36, hy - 0.22) - 0.42, 0.0)
put(46, aa(((hx * hx + (hy - 0.62 * np.sqrt(hx + 1e-4)) ** 2) - 0.62) * 0.5), 0.9)
lid = np.abs(Y) - 0.5 * (1 - (X / 0.95) ** 2).clip(0)
put(47, aa(np.maximum(lid, -(D - 0.36))) * (np.abs(X) < 0.95) + aa(D - 0.17) + 0.8 * aa(np.abs(D - 0.36) - 0.02), 1)
q = noise(77, 1.2, 14, 2.4)
put(48, ss(1, 0.1, np.hypot(X, Y * 1.0)) * ss(0.3, 0.8, q) * 0.8, 0.8)
put(49, ss(1, 0.0, np.abs(X)) ** 1.6 * ss(-1, 0.5, Y) * 0.9 * (0.75 + 0.4 * np.sin(X * 23) * 0.5), 1)
put(50, aa(np.abs(np.abs(X) * 0.9 + Y - 0.3) - 0.1) * (Y > -0.75) * (Y < 0.45))
put(
    51,
    np.clip(
        aa(np.hypot(X / 0.3, (Y - 0.3) / 0.46) * 0.3 - 0.3) + aa(np.hypot(X / 0.23, (Y + 0.55) / 0.26) * 0.23 - 0.23),
        0,
        1,
    )
    * (0.6 + 0.4 * f[3]),
    0.5,
)
put(52, ss(0.8, 0.7, D + (n[11] - 0.5) * 0.8), 0.3 + 0.3 * n[3])
p = [(-0.7, 0.1), (-0.2, 0.5), (0.4, 0.3), (0.75, -0.2), (0.1, -0.5), (-0.5, -0.35)]
put(53, aa(poly(p) + (f[4] - 0.5) * 0.3) * 0.9, 0.5 + 0.4 * f[5])
a = np.zeros((S, S))
r = np.random.default_rng(12)
for _ in range(12):
    y = r.uniform(-0.6, 0.6)
    x = r.uniform(-0.8, 0.1)
    a = np.maximum(a, aa(seg(x, y, x + r.uniform(0.3, 0.8), y + r.uniform(-0.1, 0.1), 0.014, 0.004), 0.012))
put(54, a)
bn = lambda s: np.minimum(
    seg(-0.6, -0.6 * s, 0.6, 0.6 * s, 0.085),
    np.minimum(
        np.minimum(np.hypot(X - 0.7, Y - 0.56 * s), np.hypot(X - 0.56, Y - 0.7 * s)),
        np.minimum(np.hypot(X + 0.7, Y + 0.56 * s), np.hypot(X + 0.56, Y + 0.7 * s)),
    )
    - 0.125,
)
put(55, aa(np.minimum(bn(1), bn(-1))), 0.85)
# 56-59: four frames of a rolling fire puff; 60: lens dot; 61: broad soft streak; 62: dashes; 63: solid
for i in range(4):
    q = noise(300 + i, 2, 40, 1.7)
    a = ss(0.95, 0.35, D + (0.55 - q) * 0.95)
    put(56 + i, a, 0.35 + 0.65 * ss(0.35, 0.75, q + 0.25 * (1 - D)))
put(60, ss(0.7, 0.5, D) * 0.4 + ss(0.12, 0, np.abs(D - 0.62)) * 0.6)
put(61, np.exp(-((Y * 3.2) ** 2)) * ss(1, 0.3, np.abs(X)))
put(62, aa(np.abs(Y) - 0.12) * (np.abs(X) < 0.8))
put(63, 1.0, 1.0)
out = os.path.join(os.path.dirname(__file__), '../../public/tex/sprites.webp')
Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(
    out, quality=86, alpha_quality=92, method=6, exact=True
)
print('sprites', os.path.getsize(out) // 1024, 'KB')
