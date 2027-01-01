"""Clothes and armour, cut and hammered to a body from human.py. A garment is a Mesh plus the name of a recipe from stuff.py.
Its 'edge' attribute is how far each point is from the garment's own border, in metres: hems, trims and rivets are painted from it."""

import bpy  # noqa: F401  (Python finds mathutils only once this is in)
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from scipy import sparse
from scipy.spatial import cKDTree
from human import *

FAR = 9.0


def lerp(a, b, t):
    return a + (b - a) * t


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def sides(fn):
    return [x for S in 'LR' for x in _list(fn(S, 1 if S == 'L' else -1))]


def _list(x):
    return x if isinstance(x, (list, tuple)) else [x]


def noise3(p, f=1.0, seed=0):
    """Cheap smooth noise, -1..1."""
    p = np.asarray(p) * f + seed * 7.31
    r = 0
    for k, (a, b, c) in enumerate(((1, 1.7, 2.3), (2.1, -1.3, 0.7), (-1.1, 2.9, 1.9), (3.3, 0.9, -2.7))):
        r = r + np.sin(p[..., 0] * a + p[..., 1] * b + p[..., 2] * c + k * 1.9 + seed) / 4
    return r * 1.6


# ---------------------------------------------------------------- shaping
def smooth(m, it=10, lam=0.5, hold=None):
    first, inv, n = m.weld()
    f = inv[m.f]
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr()
    A = ((A + A.T) > 0).astype(float)
    D = np.asarray(A.sum(1)).ravel()
    A = sparse.diags(1 / np.maximum(D, 1)) @ A
    x = np.zeros((n, 3))
    x[inv] = m.v
    h = None if hold is None else np.zeros(n)
    if h is not None:
        h[inv] = hold
    for _ in range(it):
        d = (A @ x - x) * lam
        x = x + (d if h is None else d * (1 - h)[:, None])
    m.v = x[inv]
    return m


def push(m, off):
    m.v = m.v + m.normals() * (np.asarray(off).reshape(-1, 1) if np.ndim(off) else off)
    return m


def border(m):
    _, inv, n = m.weld()
    f = inv[m.f]
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    o = np.concatenate([m.f[:, [0, 1]], m.f[:, [1, 2]], m.f[:, [2, 0]]])
    s = np.sort(e, 1)
    _, i, c = np.unique(s, axis=0, return_index=True, return_counts=True)
    return o[i[c == 1]]


def edge(m, every=False):
    """Fill in 'edge'."""
    b = border(m)
    m.at['edge'] = np.full(len(m.v), 0.5)
    if len(b):
        a, c = m.v[b[:, 0]], m.v[b[:, 1]]
        p = np.concatenate([lerp(a, c, t) for t in (0, 0.25, 0.5, 0.75)])
        m.at['edge'] = cKDTree(p).query(m.v)[0]
    return m


def thick(m, t=0.004):
    """Turn the borders in, so that a sheet looks like a thing with a thickness."""
    if 'edge' not in m.at:
        edge(m)
    b = border(m)
    N = m.normals()
    n = len(m.v)
    u, inv = np.unique(b, return_inverse=True)
    inv = inv.reshape(b.shape)
    rim = Mesh(
        np.concatenate([m.v[u], m.v[u] - N[u] * t]),
        np.concatenate(
            [
                np.stack([inv[:, 0], inv[:, 0] + len(u), inv[:, 1]], 1),
                np.stack([inv[:, 1], inv[:, 0] + len(u), inv[:, 1] + len(u)], 1),
            ]
        ),
        np.concatenate([m.uv[u]] * 2),
        np.concatenate([m.w[u]] * 2),
    )
    rim.at = {k: np.concatenate([x[u]] * 2) for k, x in m.at.items()}
    r = Mesh.join([m, rim])
    r.mat = m.mat
    del n
    return r


def dress(m, mat, **kw):
    m.mat = (mat, kw)
    return m


def clear(m, under, gap=0.008, rounds=4, relax=0.35, stay=None):
    """Push a garment out until it lies at least gap outside everything in `under`, easing it between pushes so that it stays one smooth sheet."""
    T = bvh(*under)
    for r in range(rounds):
        N = m.normals()
        mv = np.zeros(len(m.v))
        for i, p in enumerate(m.v):
            q, n, _, d = T.find_nearest(Vector(p), 0.12)
            if q is None:
                continue
            s_ = (Vector(p) - q).dot(n)
            sd = d if s_ > 0 else -d
            if N[i] @ np.array(n) < -0.2:
                continue
            if sd < gap:
                mv[i] = gap - sd
        if mv.max() <= 1e-4:
            break
        first, inv, k = m.weld()
        w = np.zeros(k)
        np.maximum.at(w, inv, mv)
        f = inv[m.f]
        e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
        s1 = np.zeros(k)
        c = np.bincount(e.ravel(), minlength=k)
        np.add.at(s1, e[:, 0], w[e[:, 1]])
        np.add.at(s1, e[:, 1], w[e[:, 0]])
        w = np.maximum(w, relax * 2 * s1 / np.maximum(c, 1))
        m.v = m.v + N * w[inv][:, None]
    return m


def bvh(*ms):
    return BVHTree.FromPolygons(
        [Vector(p) for m in ms for p in m.v],
        [tuple(int(i) for i in t + o) for m, o in zip(ms, np.cumsum([0] + [len(m.v) for m in ms[:-1]])) for t in m.f],
    )


def weigh(m, src, k=6):
    """Take bone weights from the nearest points of another mesh."""
    d, i = cKDTree(src.v).query(m.v, k=k)
    w = 1 / (d + 0.004) ** 2
    w /= w.sum(1, keepdims=True)
    m.w = (src.w[i] * w[..., None]).sum(1).astype(np.float32)
    return m


def bone(m, **w):
    m.w = np.zeros((len(m.v), len(BONES)), np.float32)
    t = sum(w.values())
    [m.w.__setitem__((slice(None), IDX[k]), x / t) for k, x in w.items()]
    return m


class Fit:
    """A person being dressed."""

    def __init__(s, h):
        s.h = h
        s.q = h.scale
        s.skin = h.part('body')
        s.suit = h.part('helper-tights')
        s.pieces = []
        if s.suit.w[:, IDX['hips']].min() > 0.99:
            weigh(s.suit, s.skin)
        s.P, s.R = h.P, h.R
        for S in 'LR':
            d = unit(h.at(f'finger3-1.{S}') - h.P['hand' + S])
            s.P['knuck' + S] = h.at(f'finger3-1.{S}')
            s.P['tip' + S] = h.at(f'finger3-1.{S}') + d * 0.1

    def add(s, *ms):
        for m in ms:
            s.pieces += [m] if isinstance(m, Mesh) else [x for x in m]
        return ms[0]

    def low(s):
        """Everything worn below the arms: what a skirt has to hang over."""
        return [s.suit] + [
            m
            for m in s.pieces
            if (s.isarm(m, 'L') + s.isarm(m, 'R')).mean() < 0.25 and m.v[:, 1].min() < s.h.hipY + 0.1 * s.q
        ]

    # ---- fields: signed distances along the body, for cutting
    def limb(s, p, kind, S, t):
        """Metres past the point t along an arm (0 shoulder, 1 elbow, 2 wrist, 3 knuckles) or a leg (0 hip, 1 knee, 2 ankle)."""
        J = [s.P[b + S] for b in (('arm', 'fore', 'hand', 'knuck') if kind == 'arm' else ('thigh', 'shin', 'foot'))]
        i = min(int(t), len(J) - 2)
        a, b = J[i], J[i + 1]
        return (np.asarray(p) - lerp(a, b, t - i)) @ unit(b - a)

    def isarm(s, m, S):
        return m.w[:, [IDX[b + S] for b in ('arm', 'fore', 'hand')]].sum(1)

    def isleg(s, m, S):
        return m.w[:, [IDX[b + S] for b in ('thigh', 'shin', 'foot')]].sum(1)

    def noarms(s, m, t=0.0, tilt=0):
        """Positive on the trunk. The armholes stand upright, t of an upper arm outside the shoulder joints."""
        d = np.full(len(m.v), FAR)
        q = s.q
        for S, x in (('L', 1), ('R', -1)):
            sh = s.P['arm' + S]
            L = np.linalg.norm(s.P['fore' + S] - sh)
            y = m.v[:, 1]
            slack = 0.11 * q * ss(sh[1] - 0.10 * q, sh[1] - 0.19 * q, y)
            e = sh[0] * x + t * L + slack - m.v[:, 0] * x - tilt * (sh[1] - y)
            e = np.where((s.isarm(m, S) > 0.55) & (y < sh[1] - 0.09 * q), np.minimum(e, -0.02), e)
            d = np.minimum(d, np.where(m.v[:, 0] * x > 0.05 * q, e, FAR))
        return d

    def arm(s, m, S, a, b):
        x = 1 if S == 'L' else -1
        d = np.minimum(s.limb(m.v, 'arm', S, a), -s.limb(m.v, 'arm', S, b))
        return np.where((m.v[:, 0] * x > 0.08 * s.q) & (s.isarm(m, S) > 0.02) & (s.isleg(m, S) < 0.3), d, -FAR)

    def leg(s, m, S, a, b):
        x = 1 if S == 'L' else -1
        d = np.minimum(s.limb(m.v, 'leg', S, a), -s.limb(m.v, 'leg', S, b))
        return np.where((m.v[:, 0] * x > 0) & (s.isarm(m, S) < 0.3), d, -FAR)

    # ---- makers
    def shell(s, d, mat, off=0.006, t=0.004, it=0, lam=0.5, src=None, bend=None, grow=0, over=None, gap=0.008, **kw):
        """A garment that follows the body: the part of the suit where d(mesh) > 0, held off the skin. bend(mesh) adds hammered shape, in metres."""
        m = (src or s.suit).copy()
        D = d(m)
        m.at['cut'] = D
        near = np.nonzero((D[m.f] > -0.05 - grow).any(1))[0]
        m = m.keep(near)
        if it:
            smooth(m, it, lam)
        o = off if not callable(off) else off(m)
        push(m, o)
        if over:
            clear(m, over, gap)
        if bend is not None:
            m.v = m.v + m.normals() * bend(m).reshape(-1, 1)
        D = m.at.pop('cut')
        m = m.cut(D)
        if not len(m.f):
            raise ValueError('nothing left of ' + str(mat))
        return dress(thick(edge(m), t), mat, **kw)

    def bare(s, d, mat='skin', **kw):
        m = s.skin.copy().cut(d(s.skin))
        edge(m)
        return dress(m, mat, **kw)

    def ring(
        s,
        over,
        at,
        axis,
        width,
        mat,
        out=0.004,
        t=0.004,
        n=64,
        R=0.42,
        sm=3,
        fwd=(0, 0, 1),
        arc=None,
        flare=0,
        lift=None,
        rows=3,
        **kw,
    ):
        """A belt, strap or cuff: a band wrapped round whatever is in `over`, in the plane through `at` with normal `axis`."""
        T = over if isinstance(over, BVHTree) else bvh(*over)
        ax = unit(np.asarray(axis, float))
        z = np.asarray(fwd, float)
        z = unit(z - ax * z.dot(ax))
        x = np.cross(ax, z)
        at = np.asarray(at, float)
        a0, a1 = arc or (0, 2 * np.pi)
        A = np.linspace(a0, a1, n + 1)
        closed = arc is None
        r = np.zeros((rows, n + 1))
        hs = np.linspace(-0.5, 0.5, rows) * width
        for i, h in enumerate(hs):
            for j, a in enumerate(A):
                d = z * np.cos(a) + x * np.sin(a)
                o = at + ax * h
                hit = T.ray_cast(Vector(o + d * R), Vector(-d), R)
                r[i, j] = np.nan if hit[0] is None else R - hit[3]
        for i in range(rows):
            bad = np.isnan(r[i])
            r[i, bad] = np.interp(A[bad], A[~bad], r[i, ~bad]) if (~bad).any() else 0.1
        r[:] = r.max(0) * 0.6 + r * 0.4
        for _ in range(sm):
            r = (
                (np.roll(r[:, :-1], 1, 1) * 0.25 + r[:, :-1] * 0.5 + np.roll(r[:, :-1], -1, 1) * 0.25)
                if closed
                else (
                    np.pad(r, ((0, 0), (1, 1)), 'edge')[:, :-2] * 0.25
                    + r * 0.5
                    + np.pad(r, ((0, 0), (1, 1)), 'edge')[:, 2:] * 0.25
                )
            )
            r = np.concatenate([r, r[:, :1]], 1) if closed else r
        P = np.stack(
            [
                [
                    at
                    + ax * (h + (lift(a) if lift else 0))
                    + (z * np.cos(a) + x * np.sin(a)) * (r[i, j] + out + flare * (h / width + 0.5))
                    for j, a in enumerate(A)
                ]
                for i, h in enumerate(hs)
            ]
        )
        m = grid(P, closed_u=closed)
        weigh(m, s.suit if kw.pop('fit', 1) else s.skin)
        m.frame = (at, ax, z, x, A, P[rows // 2])
        r = dress(thick(m, t), mat, **kw)
        r.frame = m.frame
        return r

    def on(s, band, a, out=0.0):
        """A point and its outward, tangent and up directions on a band, at angle a."""
        at, ax, z, x, A, P = band.frame
        p = np.array([np.interp(a % (2 * np.pi) if A[0] >= 0 else a, A, P[:, k]) for k in range(3)])
        d = z * np.cos(a) + x * np.sin(a)
        return p + d * out, np.stack([np.cross(ax, d), ax, d], 1)

    def like(s, m, b=None, src=None):
        return bone(m, **{b: 1}) if b else weigh(m, src or s.suit)


# ---------------------------------------------------------------- made from nothing
def grid(P, closed_u=False, flip=False):
    """A sheet from rows x columns of points; columns run round. 'edge' comes from the lengths along the sheet."""
    P = np.asarray(P, float)
    R, C = P.shape[:2]
    i = np.arange(R * C).reshape(R, C)
    a, b, c, d = i[:-1, :-1], i[:-1, 1:], i[1:, :-1], i[1:, 1:]
    f = np.concatenate([np.stack([a, b, d], -1).reshape(-1, 3), np.stack([a, d, c], -1).reshape(-1, 3)])
    if flip:
        f = f[:, ::-1]
    u = np.concatenate([np.zeros((R, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    v = np.concatenate([np.zeros((1, C)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0)
    e = np.minimum(v, v[-1:] - v)
    if not closed_u:
        e = np.minimum(e, np.minimum(u, u[:, -1:] - u))
    return Mesh(P.reshape(-1, 3), f, np.stack([u, v], -1).reshape(-1, 2), edge=e.ravel())


def plate(fn, nu=20, nv=12, mat='steel', t=0.005, flip=False, closed=False, **kw):
    """fn(u, v) -> point, both 0..1."""
    m = grid([[fn(u, v) for u in np.linspace(0, 1, nu)] for v in np.linspace(0, 1, nv)], closed, flip)
    return dress(thick(m, t), mat, **kw)


def ball(c, r, mat='steel', n=8, squash=(1, 1, 1), R=np.eye(3), **kw):
    P = [
        [
            R @ (np.array([np.sin(a) * np.sin(b), np.cos(b), np.cos(a) * np.sin(b)]) * r * np.array(squash)) + c
            for a in np.linspace(0, 2 * np.pi, n * 2 + 1)
        ]
        for b in np.linspace(0.02, np.pi - 0.02, n)
    ]
    m = grid(P, True, True)
    m.at['edge'][:] = 0.5
    return dress(m, mat, **kw)


def tube(pts, r, mat='steel', n=8, cap=True, **kw):
    """A round thing along a line of points; r may vary."""
    p = np.asarray(pts, float)
    k = len(p)
    r = np.broadcast_to(r, k) if np.ndim(r) == 0 else np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(r)), r)
    T = np.gradient(p, axis=0)
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
    up = np.array([0, 1.0, 0]) if abs(T[0][1]) < 0.9 else np.array([1.0, 0, 0])
    rows = []
    x = unit(np.cross(up, T[0]))
    for i in range(k):
        x = unit(x - T[i] * x.dot(T[i]))
        y = np.cross(T[i], x)
        rows.append([p[i] + (x * np.cos(a) + y * np.sin(a)) * r[i] for a in np.linspace(0, 2 * np.pi, n + 1)])
    if cap:
        rows = [[p[0]] * (n + 1)] + rows + [[p[-1]] * (n + 1)]
    m = grid(rows, True, True)
    m.at['edge'][:] = 0.5
    return dress(m, mat, **kw)


def curve(pts, n=16):
    """A smooth line through a few points."""
    p = np.asarray(pts, float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(len(p) - 1):
        for t in np.linspace(0, 1, max(2, n // (len(p) - 1)), endpoint=i == len(p) - 2):
            a, b, c, d = q[i : i + 4]
            out.append(
                0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)
            )
    return np.array(out)


def box(c, size, R=np.eye(3), mat='leather', b=0.18, **kw):
    """A box with soft corners. b: how round, 0..1."""
    n = 5
    fs = []
    g = np.linspace(-1, 1, n)
    for ax in range(3):
        for sg in (1, -1):
            P = np.zeros((n, n, 3))
            P[..., ax] = sg
            P[..., (ax + 1) % 3] = g[None, :] * sg
            P[..., (ax + 2) % 3] = g[:, None]
            q = np.clip(P, -(1 - b), 1 - b)
            d = P - q
            l = np.linalg.norm(d, axis=-1, keepdims=True)
            P = q + d / np.maximum(l, 1e-9) * np.minimum(l, b)
            fs.append(grid(P * np.asarray(size) / 2 @ R.T + c))
    m = Mesh.join(fs)
    m.at['edge'][:] = 0.5
    return dress(m, mat, **kw)


def buckle(p, F, w=0.05, h=0.045, mat='brass', b=None, **kw):
    """A frame with a tongue, lying on a surface: F has columns across, up, out."""
    c = [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5), (-0.5, -0.5)]
    pts = np.array([p + F @ np.array([x * w, y * h, 0.004]) for x, y in c])
    k = curve(
        np.vstack(
            [lerp(pts[i], pts[i + 1], np.array([[0.12], [0.5], [0.88]])) for i in range(4)]
            + [lerp(pts[0], pts[1], 0.12)]
        ),
        26,
    )
    return [
        tube(k, 0.0052, mat, 6, False, **kw),
        tube([p + F @ np.array([-0.45 * w, 0, 0.008]), p + F @ np.array([0.55 * w, 0, 0.009])], 0.0036, mat, 5, **kw),
    ]


def stud(p, F, r=0.007, mat='brass', **kw):
    return ball(np.asarray(p) + F[:, 2] * r * 0.1, r, mat, 4, (1, 1, 0.6), F, **kw)


def disc(p, F, r=0.04, dome=0.012, mat='brass', **kw):
    return plate(
        lambda u, v: (
            p + F @ np.array([np.sin(u * 2 * np.pi) * r * v, np.cos(u * 2 * np.pi) * r * v, dome * (1 - v * v) + 0.003])
        ),
        20,
        6,
        mat,
        0.005,
        True,
        True,
        **kw,
    )


FINE = [1.0]  # how much finer than in the game hair and fur are drawn; portraits ask for more


def tufts(
    m,
    n,
    length,
    width=0.012,
    mat='fur',
    seed=1,
    down=0.6,
    along=None,
    spread=0.35,
    curl=0.0,
    taper=True,
    segs=3,
    lift=0.75,
    vary=0.4,
    **kw,
):
    """Fur, beards and ragged fringes: pointed locks standing on a surface and drooping."""
    n = int(n * FINE[0] ** 1.5)
    width = width / FINE[0]
    if FINE[0] > 1 and mat == 'hair':
        segs, spread, down, curl = (
            max(segs, 5),
            spread * 0.62,
            down * 1.5 + 0.15,
            curl + 0.22,
        )  # close to, hair hangs and waves; from above it has to stick out to be seen at all
    g = np.random.default_rng(seed)
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    ar = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    t = g.choice(len(m.f), n, p=ar / ar.sum())
    r = g.random((n, 2))
    r = np.where(r.sum(1, keepdims=True) > 1, 1 - r, r)
    w = np.stack([1 - r.sum(1), r[:, 0], r[:, 1]], 1)
    P = (m.v[m.f[t]] * w[..., None]).sum(1)
    N = m.normals()
    Nn = (N[m.f[t]] * w[..., None]).sum(1)
    Nn /= np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-9
    W = (m.w[m.f[t]] * w[..., None]).sum(1)
    V, F, E, UV, WW = [], [], [], [], []
    o = 0
    for i in range(n):
        L = length * (1 - vary * g.random())
        d = unit(
            Nn[i] * lift
            + g.normal(0, spread, 3)
            + (np.zeros(3) if along is None else np.asarray(along(P[i]) if callable(along) else along))
        )
        sd = unit(np.cross(d, Nn[i] + g.normal(0, 0.3, 3)))
        p = P[i] - Nn[i] * 0.004
        w0 = width * (0.7 + 0.6 * g.random())
        ph = g.random() * 6.28
        rows = []
        for k in range(segs + 1):
            x = k / segs
            ww = w0 * (1 - x**1.6 * 0.96) * (1 if k else 0.75)
            nn = unit(np.cross(sd, d))
            rows.append((p - sd * ww, p + nn * ww * 0.55, p + sd * ww))
            d = unit(d + np.array([0, -down / segs, 0]) + sd * curl * np.sin(ph + x * 5))
            p = p + d * L / segs
        for k, r3 in enumerate(rows):
            V += r3
            E += [k / segs * L] * 3
            UV += [(j / 2, k / segs) for j in range(3)]
            WW += [W[i]] * 3
        for k in range(segs):
            for j in range(2):
                q = o + k * 3 + j
                F += [(q, q + 1, q + 4), (q, q + 4, q + 3)]
        o += 3 * (segs + 1)
    r = Mesh(V, F, UV, WW, edge=E)
    r.at['tip'] = np.array([u[1] for u in UV])
    return dress(r, mat, **kw)


# ---------------------------------------------------------------- cloth that has really hung
class Field:
    """How far out the figure reaches, seen from the front, from behind or all round: cloth that stays outside this can't fall through a knee."""

    def __init__(s, solid, kind, m):
        s.kind, s.c = kind if isinstance(kind, tuple) else (kind, np.zeros(3))
        T = bvh(*solid)
        lo, hi = m.v.min(0) - 0.1, m.v.max(0) + 0.12
        lo[1] = 0
        s.ny = 72
        s.ys = np.linspace(lo[1], hi[1], s.ny)
        if s.kind == 'round':
            s.a = np.linspace(-np.pi, np.pi, 73)
        else:
            s.a = np.linspace(min(lo[0], -0.3) - 0.1, max(hi[0], 0.3) + 0.1, 61)
        G = np.zeros((s.ny, len(s.a)))
        for i, y in enumerate(s.ys):
            for j, a in enumerate(s.a):
                if s.kind == 'round':
                    d = np.array([np.sin(a), 0, np.cos(a)])
                    o = np.array([s.c[0], y, s.c[2]])
                else:
                    d = np.array([0, 0, 1.0 if s.kind == 'front' else -1.0])
                    o = np.array([a, y, 0])
                h = T.ray_cast(Vector(o + d * 0.8), Vector(-d), 0.8)
                G[i, j] = 0.8 - h[3] if h[0] is not None else -0.5
        P = np.pad(G, 1, 'edge')
        s.G = np.max(
            [P[1 + dy : P.shape[0] - 1 + dy, 1 + dx : P.shape[1] - 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)], 0
        )
        from scipy.ndimage import gaussian_filter

        s.G = np.maximum(G, gaussian_filter(s.G, 0.8, mode='nearest'))

    def at(s, a, y):
        i = np.clip((y - s.ys[0]) / (s.ys[1] - s.ys[0]), 0, s.ny - 1.001)
        j = np.clip((a - s.a[0]) / (s.a[1] - s.a[0]), 0, len(s.a) - 1.001)
        i0, j0 = i.astype(int), j.astype(int)
        u, v = i - i0, j - j0
        G = s.G
        return (
            G[i0, j0] * (1 - u) * (1 - v)
            + G[i0 + 1, j0] * u * (1 - v)
            + G[i0, j0 + 1] * (1 - u) * v
            + G[i0 + 1, j0 + 1] * u * v
        )

    def out(s, x, gap, W):
        x = x.copy()
        if s.kind == 'round':
            d = x - s.c
            r = np.hypot(d[:, 0], d[:, 2])
            lim = s.at(np.arctan2(d[:, 0], d[:, 2]), x[:, 1]) + gap
            k = np.where((r < lim) & (W > 0), lim / np.maximum(r, 1e-6), 1)
            x[:, 0] = s.c[0] + d[:, 0] * k
            x[:, 2] = s.c[2] + d[:, 2] * k
            return x
        z = 1 if s.kind == 'front' else -1
        lim = s.at(x[:, 0], x[:, 1]) + gap
        x[:, 2] = np.where((x[:, 2] * z < lim) & (W > 0), lim * z, x[:, 2])
        return x


def orient(pieces, rays=20):
    """Turn every loose part so that its front is the side people can see. The game draws fronts only."""
    from scipy.sparse.csgraph import connected_components

    T = bvh(*pieces)
    g = np.random.default_rng(5)
    d = g.normal(size=(rays, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    turned = 0
    for m in pieces:
        _, inv, n = m.weld()
        f = inv[m.f]
        e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]])
        k, lab = connected_components(sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False)
        fl = lab[f[:, 0]]
        a, b, c = (m.v[m.f[:, i]] for i in range(3))
        N = np.cross(b - a, c - a)
        A = np.linalg.norm(N, axis=1)
        N /= A[:, None] + 1e-12
        C = (a + b + c) / 3
        if m.mat[0] in ('skin', 'card', 'eye'):
            continue
        for q in range(k):
            i = np.nonzero(fl == q)[0]
            if not len(i):
                continue
            s_ = i[np.argsort(-A[i])[:240]][:: max(1, min(len(i), 240) // 24)]
            score = 0
            for j in s_:
                for r in d:
                    for sg in (1, -1):
                        v = r + N[j] * sg * 1.01
                        h = T.ray_cast(Vector(C[j] + N[j] * sg * 0.0015), Vector(v), 1.5)
                        score += sg * A[j] * (1 if h[0] is None else min(1, h[3] / 0.5) * 0.6)
            if score < 0:
                m.f[i] = m.f[i][:, ::-1]
                turned += 1
    return turned


def drape(
    m,
    pin,
    solid,
    steps=70,
    full=1.0,
    gap=0.008,
    bend=0.25,
    seed=1,
    wind=(0, 0, 0),
    jitter=0.006,
    iters=10,
    stretch=0.9,
    field=None,
):
    """Let a sheet fall under its own weight over the figures in `solid`. pin: 0..1 per vertex, 1 held fast. full: how much wider the cloth is than the shape it starts from; more makes more folds."""
    F = Field(solid, field, m) if field else None
    _, inv, n = m.weld()
    first = np.zeros(n, int)
    first[inv] = np.arange(len(m.v))
    x = m.v[first].copy()
    f = inv[m.f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)
    ad = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n))
    ad = (ad + ad.T).tocsr()
    two = sparse.triu((ad @ ad).tocsr() - ad * 1e6, 1).tocoo()
    k2 = two.data >= 1
    e2 = np.stack([two.row[k2], two.col[k2]], 1)
    P = np.zeros(n)
    P[inv] = pin
    W = 1 - np.clip(P, 0, 1)

    def rest(e, f):
        d = x[e[:, 1]] - x[e[:, 0]]
        h = np.linalg.norm(d * [1, 0, 1], axis=1)
        L = np.linalg.norm(d, axis=1)
        return np.sqrt(d[:, 1] ** 2 + (h * f) ** 2) if f != 1 else L

    L1, L2 = rest(e, full), rest(e2, full)
    E = np.concatenate([e, e2])
    L = np.concatenate([L1, L2])
    K = np.concatenate([np.full(len(e), stretch), np.full(len(e2), bend)])
    wi, wj = W[E[:, 0]], W[E[:, 1]]
    sw = np.maximum(wi + wj, 1e-6)
    cnt = np.bincount(E.ravel(), minlength=n)
    body = Mesh.join([q for q in solid])
    bn = body.normals()
    T = cKDTree(body.v)
    g = np.random.default_rng(seed)
    x += g.normal(0, jitter, x.shape) * W[:, None]
    prev = x.copy()
    dt2 = (1 / 60) ** 2
    x0 = m.v[first].copy()
    wind = np.asarray(wind, float)
    for st in range(steps):
        damp = 0.97 if st < steps * 0.6 else 0.88
        y = x + (x - prev) * damp * W[:, None] + (np.array([0, -9.8, 0]) + wind) * dt2 * W[:, None]
        prev = x
        x = y
        _, near = T.query(x)
        bp, bq = body.v[near], bn[near]
        for it in range(iters):
            d = x[E[:, 1]] - x[E[:, 0]]
            l = np.linalg.norm(d, axis=1)
            c = (K * (l - L) / np.maximum(l, 1e-9) / sw)[:, None] * d
            dx = np.zeros_like(x)
            for q in range(3):
                dx[:, q] = np.bincount(E[:, 0], c[:, q] * wi, n) - np.bincount(E[:, 1], c[:, q] * wj, n)
            x = x + dx / np.maximum(cnt, 1)[:, None] * 2.6
            h = ((x - bp) * bq).sum(1)
            x = (
                x
                + np.where((h < gap) & (h > -0.14) & (W > 0), gap - h, 0)[:, None] * bq * np.minimum(1, W * 4)[:, None]
                if F is None
                else F.out(x, gap, W)
            )
            low = x[:, 1] < 0.012
            x[low, 1] = 0.012
        x = np.where(W[:, None] <= 0, x0, x)
    r = m.copy()
    r.v = x[inv]
    return r


def skirtw(h, m, amt=0.75, swing_=0.16):
    """Cloth hangs from the hips, and the legs push it about."""
    P = h.P
    y = m.v[:, 1]
    t = np.clip((P['hips'][1] - y) / (P['hips'][1] * 0.75), 0, 1) * amt
    l = np.clip(m.v[:, 0] / swing_ + 0.5, 0, 1)
    m.w = np.zeros((len(y), len(BONES)), np.float32)
    W = m.w
    W[:, IDX['hips']] = 1 - t
    W[:, IDX['thighL']] = t * l * 0.7
    W[:, IDX['thighR']] = t * (1 - l) * 0.7
    W[:, IDX['shinL']] = t * t * l * 0.3
    W[:, IDX['shinR']] = t * t * (1 - l) * 0.3
    W /= W.sum(1, keepdims=True)
    return m


CAPE = ('cape1', 'cape2', 'cape3')
