"""Small pictures cut from flat shapes, finished in one of two ways. Used by windows.py.
glass: leaded, painted and lit from behind. seal: struck in dark iron, pewter and old gold, and worn."""
import math, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter
WET = -1.     # given as the glow of a shape: a liquid, for seal()
SS = 3; W, H = 120, 152; U = W * SS / 2; CX, CY = W * SS / 2, H * SS / 2
yy, xx = np.mgrid[0:H * SS, 0:W * SS]; X = (xx - CX) / U; Y = (yy - CY) / U
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255
def spline(p, n=7, closed=True):
    p = [tuple(q) for q in p]; m = len(p); o = []
    for i in range(m if closed else m - 1):
        g = lambda k: p[k % m] if closed else p[max(0, min(m - 1, k))]
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for j in range(n):
            t = j / n; t2, t3 = t * t, t * t * t
            o.append(tuple(.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3) for k in (0, 1)))
    if not closed: o.append(p[-1])
    return o
def pts(s): return [tuple(float(v) for v in q.split(',')) for q in s.split()]
class Win:
    def __init__(s, seed=1):
        s.lab = Image.new('I', (W * SS, H * SS), 0); s.d = ImageDraw.Draw(s.lab); s.c = [np.zeros(3)]; s.fig = [False]; s.gl = [0.]; s.ink = Image.new('L', (W * SS, H * SS), 0); s.di = ImageDraw.Draw(s.ink); s.r = np.random.RandomState(seed); s.T = (0, 0, 1, 0, 1); s.halo = (0, 0, 1.)
    def new(s, col, fig=True, glow=0.): s.c.append(rgb(col) if isinstance(col, str) else np.array(col, float)); s.fig.append(fig); s.gl.append(glow); return len(s.c) - 1
    def at(s, x=0, y=0, k=1, r=0, f=1): s.T = (x, y, k, math.radians(r), f); return s
    def tf(s, p):
        x0, y0, k, r, f = s.T; c, q = math.cos(r), math.sin(r); return [((x0 + (x * f * c - y * q) * k) * U + CX, (y0 + (x * f * q + y * c) * k) * U + CY) for x, y in p]
    def poly(s, p, col, smooth=0, glow=0.):
        if isinstance(p, str): p = pts(p)
        if smooth: p = spline(p, smooth)
        i = s.new(col, True, glow); s.d.polygon(s.tf(p), fill=i); return i
    def ell(s, x, y, rx, ry=None, col='ffffff', r=0, glow=0.):
        ry = rx if ry is None else ry; a = math.radians(r); return s.poly([(x + math.cos(t) * rx * math.cos(a) - math.sin(t) * ry * math.sin(a), y + math.cos(t) * rx * math.sin(a) + math.sin(t) * ry * math.cos(a)) for t in np.linspace(0, 2 * math.pi, 40, endpoint=False)], col, glow=glow)
    def line(s, p, w, col, smooth=0, taper=1., glow=0., same=None):
        if isinstance(p, str): p = pts(p)
        if smooth: p = spline(p, smooth, False)
        i = same or s.new(col, True, glow); q = s.tf(p); k = s.T[2] * U; n = len(q)
        for j in range(n):
            t = j / max(1, n - 1); rr = w * k * (1 + (taper - 1) * t) / 2; s.d.ellipse([q[j][0] - rr, q[j][1] - rr, q[j][0] + rr, q[j][1] + rr], fill=i)
            if j < n - 1:
                (x, y), (x2, y2) = q[j], q[j + 1]; l = math.hypot(x2 - x, y2 - y) or 1; r2 = w * k * (1 + (taper - 1) * (j + 1) / max(1, n - 1)) / 2; nx, ny = -(y2 - y) / l, (x2 - x) / l; s.d.polygon([(x + nx * rr, y + ny * rr), (x2 + nx * r2, y2 + ny * r2), (x2 - nx * r2, y2 - ny * r2), (x - nx * rr, y - ny * rr)], fill=i)
        return i
    def draw(s, p, w=.04, smooth=0):
        if isinstance(p, str): p = pts(p)
        if smooth: p = spline(p, smooth, False)
        s.di.line(s.tf(p), fill=235, width=max(1, int(w * s.T[2] * U)), joint='curve')
    def dot(s, x, y, r): (a, b), = s.tf([(x, y)]); q = r * s.T[2] * U; s.di.ellipse([a - q, b - q, a + q, b + q], fill=245)
    # ---- grounds
    def ground(s, kind, cols, c=(0, 0), n=12, rings=(.5, .95, 1.5), jit=.2):
        cx, cy = c; x, y = X - cx, Y - cy; r = np.hypot(x, y); a = np.arctan2(y, x)
        if kind == 'rays': g = (np.floor((a / (2 * np.pi) + .5) * n + .5 * (np.digitize(r, rings) % 2)).astype(int) % n) + n * np.digitize(r, rings)
        elif kind == 'lattice': g = np.floor((X + Y) * n / 4 + 50).astype(int) * 200 + np.floor((X - Y) * n / 4 + 50).astype(int)
        elif kind == 'waves': b = np.floor((Y + .13 * np.sin(X * 4.2 + np.floor(Y * n / 3) * 2)) * n / 3 + 20).astype(int); g = b * 40 + np.floor(X * 1.6 + (b % 2) * .5 + 10).astype(int)
        elif kind == 'stones': b = np.floor(Y * n / 5 + 20).astype(int); g = b * 40 + np.floor(X * n / 9 + (b % 2) * .5 + 10 + .15 * np.sin(b * 7)).astype(int)
        elif kind == 'rings': g = np.digitize(r, np.arange(.3, 3, 2.6 / n)) * 40 + (np.floor((a / (2 * np.pi) + .5) * 7 + np.digitize(r, np.arange(.3, 3, 2.6 / n)) * .37).astype(int) % 7)
        elif kind == 'spiral': q = np.floor((a / (2 * np.pi) + r * .55) * 7).astype(int) % 7; g = q * 40 + np.digitize(r, rings)
        else:
            P = s.r.uniform(-1, 1, (n * 2, 2)) * [1.15, 1.45]; g = np.argmin([(X - p[0]) ** 2 + (Y - p[1]) ** 2 for p in P], 0)
        ids, inv = np.unique(g, return_inverse=True); inv = inv.reshape(g.shape); base = len(s.c)
        for i in range(len(ids)): col = rgb(cols[s.r.randint(len(cols))]); s.new(col * (1 + s.r.uniform(-jit, jit)) + s.r.uniform(-.02, .02, 3), False)
        s.lab = Image.fromarray((inv + base).astype(np.int32), 'I'); s.d = ImageDraw.Draw(s.lab); s.halo = (cx, cy, 1.); return s
    def done(s, lit=1.):
        L = np.array(s.lab); C = np.clip(np.array(s.c), 0, 1.2); fig = np.array(s.fig); gl = np.array(s.gl)
        e = np.zeros(L.shape, bool); ef = e.copy()
        for ax in (0, 1):
            d = np.diff(L, axis=ax) != 0; f = np.logical_or(*(fig[np.take(L, range(k, L.shape[ax] - 1 + k), ax)] for k in (0, 1))); a = [slice(None)] * 2; a[ax] = slice(0, -1); e[tuple(a)] |= d; ef[tuple(a)] |= d & f
        db = distance_transform_edt(~e) if e.any() else np.full(L.shape, 99.); df = distance_transform_edt(~ef) if ef.any() else np.full(L.shape, 99.)
        n = gaussian_filter(s.r.rand(*L.shape), (3, 14)); n = (n - n.mean()) / n.std(); n2 = gaussian_filter(s.r.rand(*L.shape), 2.2); n2 = (n2 - n2.mean()) / n2.std(); fm = fig[L]
        # smooth paths keep hue: saturate the glass, then let light through it
        col = C[L] ** 1.7; near = np.minimum(db, df); g = .62 + .5 * np.clip(near / 26, 0, 1); hx, hy, hk = s.halo; halo = np.exp(-(((X - hx) ** 2 + (Y - hy) ** 2)) * .9)
        lum = (C[L] * [.3, .6, .1]).sum(-1); k = np.where(fm, 1.34 - .62 * np.clip(lum - .45, 0, .5) * 2 * .8, .58 + .75 * halo * hk) * g * (1 + .1 * n + .05 * n2) * (1.08 - .16 * np.abs(X)) * (1.1 - .13 * (Y + 1.2) / 2.4); o = col * k[..., None] + col * (gl[L] * (1.5 - .95 * np.clip(lum - .4, 0, .6) / .6))[..., None] + (gl[L] * .05)[..., None]
        ink = np.array(s.ink) / 255.; o *= (1 - .88 * ink)[..., None]
        for dist, w, hi in ((db, 2.3, .05), (df, 4.6, .11)):
            m = np.clip(w - dist + .5, 0, 1); ed = np.clip(1 - np.abs(dist - w * .35) / (w * .5), 0, 1) * hi; gy = np.gradient(dist, axis=0) + np.gradient(dist, axis=1); lead = (.018 + ed * np.clip(-gy, 0, 1.4))[..., None] * np.array([1.15, 1., .84]); o = o * (1 - m)[..., None] + lead * m[..., None]
        gb = np.stack([gaussian_filter(np.clip(o[..., i] - .35, 0, 9), 9) for i in range(3)], -1); o = o + gb * .55
        o = o * lit; o = (o * (2.51 * o + .03)) / (o * (2.43 * o + .59) + .14); o = np.clip(o, 0, 1) ** (1 / 2.05); im = Image.fromarray((o * 255).astype(np.uint8)); return im.resize((W, H), Image.LANCZOS)
    def seal(s, plain=False):
        """The same drawing as a struck metal seal: the figure stands up out of dark iron, lit from the upper left like everything else round the screen."""
        L = np.array(s.lab); C = np.clip(np.array(s.c), 0, 1); fig = np.array(s.fig); F = fig[L]; ink = gaussian_filter(np.array(s.ink) / 255., .8); r = s.r
        def edges(lab):
            e = np.zeros(lab.shape, bool)
            for ax in (0, 1): d = np.diff(lab, axis=ax) != 0; a = [slice(None)] * 2; a[ax] = slice(0, -1); e[tuple(a)] |= d
            return distance_transform_edt(~e) if e.any() else np.full(lab.shape, 99.)
        q = lambda d, w: np.sin(np.clip(d / w, 0, 1) * np.pi / 2)     # a rounded shoulder w wide
        fd = distance_transform_edt(F) if F.any() else np.zeros(L.shape); cell = edges(np.where(F, L, -1)); gr = edges(np.where(F, -1, L)); lum = (C[L] * [.3, .6, .1]).sum(-1)
        rough = gaussian_filter(r.rand(*L.shape), 1.2); rough = (rough - .5) * 9; big = gaussian_filter(r.randn(*L.shape), 14); big /= big.std(); pits = gaussian_filter((r.rand(*L.shape) > .9985).astype(float), 1.6) * 9
        h = np.where(F, 7 * q(fd, 8) + 4.5 * q(np.minimum(cell, fd), 13) * (.55 + .6 * lum), 0) - np.where(F, 0, 0 if plain else 1.5 * np.clip(1 - gr / 2.6, 0, 1)) - 3.2 * ink + .25 * rough + .5 * big - .9 * pits
        h = gaussian_filter(h, .9); gy, gx = np.gradient(h); n = np.stack([-gx, -gy, np.full(h.shape, 1.25)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        def lamp(x, y, z, p): l = np.array([x, y, z], float); l /= np.linalg.norm(l); hv = l + [0, 0, 1]; hv /= np.linalg.norm(hv); return np.clip(n @ l, 0, 1), np.clip(n @ hv, 0, 1) ** p
        kd, ks = lamp(-.62, -.80, .62, 26); cd, cs = lamp(.85, .35, .45, 14)
        # colour: the hue of the drawing survives as a stain in the metal, no more
        c = C[L] ** 2.0; g = (c * [.3, .6, .1]).sum(-1, keepdims=True); sat = (C[L].max(-1) - C[L].min(-1)) / np.maximum(C[L].max(-1), .05); warm = np.clip((C[L][..., 0] - C[L][..., 2]) * 1.7, 0, 1) * np.clip((C[L][..., 1] - .42) * 4, 0, 1)
        pew = np.array([.40, .385, .36]); gold = np.array([.50, .345, .135]); m = pew * (1 - warm[..., None]) + gold * warm[..., None]; stain = np.clip(c / np.maximum(c.max(-1, keepdims=True), .04), 0, 1); k = np.clip(sat - .25, 0, 1)[..., None] * (1 - .75 * warm[..., None]); m = m * (1 - .72 * k) + m.mean() * 1.15 * stain * .72 * k; m = m * (.30 + .85 * lum[..., None] ** 1.3)
        gc = np.array(s.c)[~fig]; gc = gc[1:] if len(gc) > 1 else gc; hue = np.clip(gc.mean(0), 0, 1) ** 2; hue = hue / max(hue.max(), .05); iron = np.array([.040, .038, .037]) * (1 + .22 * big[..., None]); gm = iron if plain else iron * .62 + np.array(hue) * .040
        wet = np.array(s.gl)[L] < 0; m = np.where(wet[..., None], C[L] ** 1.9 * (1.05 + .55 * np.clip(-X - Y + .4, 0, 1))[..., None], m); alb = np.where(F[..., None], m, gm); flat = gaussian_filter(h, 6); wear = np.clip(h - flat, 0, 4) / 4; low = np.clip(gaussian_filter(h, 8) - h, 0, 5) / 5
        drop = np.roll(gaussian_filter(F.astype(float), 5), (7, 6), (0, 1)); shade = np.where(F, 1, 1 - .80 * np.clip(drop * 1.3, 0, 1)); vig = np.clip(1.14 - .5 * (X ** 2 * .55 + (Y / 1.2) ** 2 * .5), .35, 1.1)
        # metal shows what it faces: little when it lies flat, the lamp along every upper left edge, the cold sky along the lower right
        brush = gaussian_filter(r.randn(*L.shape), (1, 9)); brush /= brush.std(); blot = np.clip(.5 + .5 * gaussian_filter(r.randn(*L.shape), 7) / .03, 0, 1)
        o = alb * ((.13 + 2.7 * kd ** 3.2 * (1 + .10 * brush))[..., None] * np.array([1.10, 1., .84]) + (.55 * cd ** 2)[..., None] * np.array([.62, .85, 1.25]))
        o += alb / np.maximum(alb.max(-1, keepdims=True), .02) * (np.where(F, 1.0, .10) * ks * (.25 + 1.5 * wear))[..., None] * np.array([1.05, 1., .86])
        dirt = np.clip(1.15 * low + np.where(F, .30, .12) * blot, 0, .9)[..., None]; o = o * (1 - dirt * np.array([.72, .84, .95])) * (shade * vig)[..., None]
        o = np.where(wet[..., None], o * .50 + m * .50 + .34 * (np.exp(-((X + .24) ** 2 + (Y - .24) ** 2) * 60))[..., None], o); o = o * .98; o = np.clip((o * (2.51 * o + .03)) / (o * (2.43 * o + .59) + .14), 0, 1) ** (1 / 2.1); im = Image.fromarray((o * 255).astype(np.uint8)); return im.resize((W, H), Image.LANCZOS)
