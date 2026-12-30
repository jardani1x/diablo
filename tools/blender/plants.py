"""Trees, bushes, ferns, grass and rocks, grown and broken in Blender and written as models for the pack (tools/blender/grown).
Trunks and boughs are run together with a remesh, roughened, thinned out, and shaded by how much sky each corner sees.
Leaves are flat cards that carry a sprig from tools/blender/sprigs.py. Metres; z is up here and y is up in the game."""

import sys, time
from lib import *
import base64, gzip, json, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = os.path.join(HERE, 'grown')
PLAIN, WOOD, STONE, BARK, FOLIAGE = 0, 8, 10, 11, 12
CARD = 16
YEW, GRASS, FERN, OAK, UMBEL, BRAMBLE, LICHEN, TWIGS = range(CARD, CARD + 8)
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


def noise3(v, f, seed=0):
    """Smooth noise at points, -1 to 1."""
    q = v * f + seed * 17.31
    i = np.floor(q).astype(np.int64)
    t = q - i
    t = t * t * t * (t * (t * 6 - 15) + 10)
    out = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
        k = i + o
        h = (k[:, 0] * 73856093 ^ k[:, 1] * 19349663 ^ k[:, 2] * 83492791 ^ seed * 2654435761) & 0x7FFFFFFF
        h = (h * 1103515245 + 12345) & 0x7FFFFFFF
        h ^= h >> 13
        h = (h * 1597334677) & 0x7FFFFFFF
        out = out + (h / 0x3FFFFFFF - 1) * np.prod(np.where(o, t, 1 - t), 1)
    return out


fbm = lambda v, f, seed=0, n=4: sum(noise3(v, f * 2**i, seed + i) * 0.5**i for i in range(n))


class Grown:
    def __init__(s, name, seed):
        s.name = name
        s.r = np.random.default_rng(seed)
        s.boughs = []
        s.V, s.F, s.N, s.C, s.P, s.K, s.n = [], [], [], [], [], [], 0
        s.cards = []
        s.meta = {}

    def add(s, v, f, n, col, rough, kind, u=0, w=0, ao=None):
        m = len(v)
        s.V.append(v)
        s.F.append(np.asarray(f) + s.n)
        s.n += m
        s.N.append(unit(n))
        c = np.ones((m, 4))
        c[:, :3] = col
        c[:, 3] = 1 if ao is None else ao
        s.C.append(c)
        p = np.zeros((m, 4))
        p[:, 0] = rough
        p[:, 1] = u
        p[:, 3] = w
        s.P.append(p)
        s.K.append(np.full(m, kind))

    def bough(s, p, d, L, r0, r1, n=8, wob=0.18, pull=(0, 0, 0.0), flare=0.0):
        d = unit(np.array(d, float))
        q = [np.array(p, float)]
        for i in range(n):
            d = unit(d + s.r.normal(0, wob, 3) + np.array(pull))
            q.append(q[-1] + d * L / n)
        t = np.linspace(0, 1, n + 1)
        q = np.array(q)
        rad = r0 + (r1 - r0) * t**0.8 + flare * r0 * np.exp(-t * n * 0.9)
        s.boughs.append((q, rad))
        return q, rad, d

    def solid(s, tris, col, dark, voxel=0.03, lump=0.25, thin=0.028, kind=BARK, side=5, rough=0.95):
        """Runs the thick boughs together into one skin; thin ones stay plain tubes."""
        V, F, k = [], [], 0
        W = []
        for q, rad in s.boughs:
            fat = rad[0] > thin * 1.6
            if fat:
                a = np.maximum(rad, thin)
                q2 = np.concatenate([q[:1] - (q[1] - q[0]) * 0.02, q, q[-1:] + (q[-1] - q[-2]) * 0.05])
                a = np.concatenate([[a[0] * 0.3], a, [a[-1] * 0.3]])
                v, f = tube(q2, a, 10)
                V.append(v)
                F.append(f + k)
                k += len(v)
            else:
                W.append((q, rad))
        me = bpy.data.meshes.new('b')
        v = np.concatenate(V)
        f = np.concatenate(F)
        me.from_pydata(v.tolist(), [], f.tolist())
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new('b', me)
        bpy.context.scene.collection.objects.link(o)
        m = o.modifiers.new('r', 'REMESH')
        m.mode = 'VOXEL'
        m.voxel_size = voxel
        m = o.modifiers.new('s', 'SMOOTH')
        m.factor = 0.5
        m.iterations = 2
        v, f = s.read(o)
        n = s.normals(v, f)
        g = fbm(v * [1, 1, 0.35], 5, 3)
        v = v + n * (g * lump * 0.05 + fbm(v * [1, 1, 0.22], 14, 8, 3) * lump * 0.028)[:, None]
        v, f = s.thin(v, f, tris)
        n = s.normals(v, f)
        g = fbm(v, 2.2, 5)
        s.add(
            v,
            f,
            n,
            mix(
                np.tile(dark, (len(v), 1)),
                np.tile(col, (len(v), 1)),
                np.clip(0.5 + g * 0.6 + n[:, 2] * 0.15, 0, 1)[:, None],
            ),
            rough,
            kind,
        )
        for q, rad in W:
            v, f = tube(q, rad, side if rad[0] > 0.012 else 3)
            c = np.repeat(q, len(v) // len(q), 0)
            s.add(v, f, v - c, np.tile(mix(dark, col, s.r.uniform(0.2, 0.9)), (len(v), 1)), rough, kind)

    def read(s, o):
        d = bpy.context.evaluated_depsgraph_get()
        e = o.evaluated_get(d)
        m = e.to_mesh()
        m.calc_loop_triangles()
        v = np.empty(len(m.vertices) * 3, np.float32)
        m.vertices.foreach_get('co', v)
        f = np.empty(len(m.loop_triangles) * 3, np.int32)
        m.loop_triangles.foreach_get('vertices', f)
        e.to_mesh_clear()
        bpy.data.objects.remove(o)
        return v.reshape(-1, 3).astype(float), f.reshape(-1, 3)

    def thin(s, v, f, tris):
        me = bpy.data.meshes.new('t')
        me.from_pydata(v.tolist(), [], f.tolist())
        o = bpy.data.objects.new('t', me)
        bpy.context.scene.collection.objects.link(o)
        m = o.modifiers.new('d', 'DECIMATE')
        m.ratio = min(1, tris / len(f))
        m.use_collapse_triangulate = True
        return s.read(o)

    def normals(s, v, f):
        a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
        k = np.cross(b - a, c - a)
        n = np.zeros_like(v)
        [np.add.at(n, f[:, i], k) for i in range(3)]
        return unit(n)

    def card(s, p, d, up, size, kind, tint=1.0, droop=0.15, wide=1.0, rows=2, puff=None):
        """A sprig from p along d. `puff` is the middle of the crown: leaves are lit as if they covered a ball round it."""
        d = unit(np.array(d, float))
        x = unit(np.cross(d, up))
        up = np.cross(x, d)
        t = np.linspace(0, 1, rows + 1)
        c = p + d * size * t[:, None] - np.array([0, 0, 1]) * (droop * size * t**2)[:, None]
        hw = size * wide / 2
        v = np.concatenate([c - x * hw, c + x * hw])
        m = rows + 1
        f = [q for i in range(rows) for q in ((i, m + i, i + 1), (i + 1, m + i, m + i + 1))]
        n = np.tile(up, (2 * m, 1)) if puff is None else unit(v - puff) * 0.75 + up * 0.45
        v0 = 1 - t if kind != LICHEN else t
        s.cards.append((v, f, n, np.full((2 * m, 3), 0.5) * tint, kind, np.repeat([0.0, 1.0], m), np.tile(v0, 2)))

    def leaves(s, ao=None):
        for v, f, n, c, k, u, w in s.cards:
            s.add(v, f, n, c, 0.8, k, u, w)

    def blade(s, p, a, h, w, lean, c0, c1, seg=4):
        t = np.linspace(0, 1, seg + 1)
        d = np.array([math.cos(a), math.sin(a), 0])
        x = np.array([-d[1], d[0], 0])
        c = p + d * (lean * h * t**1.8)[:, None] + np.array([0, 0, 1.0]) * (h * t * (1 - 0.32 * lean * t))[:, None]
        ww = (w * (1 - t**1.7) + 0.0006)[:, None]
        v = np.concatenate([c - x * ww, c + x * ww])
        m = seg + 1
        f = [q for i in range(seg) for q in ((i, m + i, i + 1), (i + 1, m + i, m + i + 1))]
        n = np.tile(np.array([0, 0, 1.0]) + d * 0.25, (2 * m, 1))
        n[:m] -= x * 0.35
        n[m:] += x * 0.35
        s.add(
            v,
            f,
            n,
            mix(np.tile(c0, (m, 1)), np.tile(c1, (m, 1)), t[:, None]).repeat(1, 0)[np.tile(np.arange(m), 2)],
            0.75,
            PLAIN,
            ao=np.tile(0.25 + 0.75 * np.minimum(1, t * 1.6), 2),
        )

    def save(s, reach=1.2, floor=0.12, open_=False):
        v, f, n, c, p, k = (
            np.concatenate(s.V),
            np.concatenate(s.F),
            np.concatenate(s.N),
            np.concatenate(s.C),
            np.concatenate(s.P),
            np.concatenate(s.K).astype(np.uint8),
        )
        if not open_:  # how much sky, seen through the leaves
            solid = f[k[f[:, 0]] < CARD]
            g = [(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)]
            T = (
                BVHTree.FromPolygons(
                    [tuple(q) for q in np.concatenate([v, g])],
                    [tuple(map(int, q)) for q in solid]
                    + [(len(v), len(v) + 1, len(v) + 2), (len(v), len(v) + 2, len(v) + 3)],
                    epsilon=0.0,
                )
                if len(solid)
                else None
            )
            R = 28
            i = np.arange(R) + 0.5
            h = 1 - i / R * 1.0
            a = i * 2.39996
            D = np.stack([np.cos(a) * np.sqrt(1 - h * h), np.sin(a) * np.sqrt(1 - h * h), h], 1)
            mid = v[k >= CARD].mean(0) if (k >= CARD).any() else None
            size = np.abs(v[k >= CARD] - mid).max() if mid is not None else 1
            for j in range(len(v)):
                N = n[j]
                o = v[j] + N * 0.012
                q = 0.0
                w = 0.0
                for d in D:
                    d = unit(d + N * 1.05)
                    if k[j] < CARD and T:
                        h_ = T.ray_cast(Vector(o), Vector(d), reach)
                        q += 1 if h_[0] is None else (h_[3] / reach) ** 1.0 * 0.7
                    else:
                        q += 1
                    w += 1
                a_ = q / w
                if mid is not None:  # leaves shade what is deep in among them and what hangs below
                    e = (v[j] - mid) / size
                    depth = np.clip(1 - np.linalg.norm(e), 0, 1)
                    a_ *= (1 - 0.55 * depth) * (0.72 + 0.28 * np.clip(e[2] + 0.5, 0, 1))
                c[j, 3] = floor + (1 - floor) * a_
        g = v[:, [0, 2, 1]] * [1, 1, -1]
        gn = n[:, [0, 2, 1]] * [1, 1, -1]
        b = lambda a: base64.b64encode(a.tobytes()).decode()
        e8 = lambda a: (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
        c[:, :3] = np.where(k[:, None] >= CARD, c[:, :3], enc(c[:, :3]))
        d = dict(
            name=s.name,
            vcount=len(v),
            pos=b(g.astype('<f4')),
            nrm=b(gn.astype('<f4')),
            col=b(e8(c)),
            par=b(e8(p)),
            kind=b(k),
            skinI=None,
            skinW=None,
            index=b(f.astype('<u4')),
            min=g.min(0).tolist(),
            max=g.max(0).tolist(),
            bones=[],
            sockets={},
            meta=s.meta,
        )
        os.makedirs(OUT, exist_ok=True)
        open(os.path.join(OUT, s.name + '.json.gz'), 'wb').write(gzip.compress(json.dumps(d).encode(), 9, mtime=0))
        print(
            f'{s.name:9} {len(v)} corners {len(f)} triangles, {np.round(g.min(0), 2)} to {np.round(g.max(0), 2)}',
            flush=True,
        )


H = lambda h: srgb(h)


def any_perp(d, r):
    q = unit(np.cross(d, r.normal(size=3)))
    return q


def crown(
    s,
    q,
    rad,
    d,
    depth,
    L,
    kinds,
    size,
    *,
    fork=0.75,
    wob=0.2,
    pull=(0, 0, 0.03),
    n=(4, 4, 3),
    keep=0.3,
    puff=None,
    tint=(0.8, 1.15),
    droop=0.15,
    tips=1,
    side=1,
    flat=0.75,
):
    """Boughs off a bough, and sprigs at the ends."""
    r = s.r
    m = n[min(depth, len(n) - 1)]
    for i in range(m):
        t = keep + (1 - keep) * (i + r.uniform(0.2, 0.8)) / m
        j = min(len(q) - 2, int(t * (len(q) - 1)))
        p = q[j] + (q[j + 1] - q[j]) * (t * (len(q) - 1) - j)
        a = i * 2.4 + r.uniform(-0.5, 0.5)
        x = any_perp(d, np.random.default_rng(0))
        y = np.cross(d, x)
        e = unit(d * (1 - fork) + (x * math.cos(a) + y * math.sin(a)) * fork + np.array(pull) * 4)
        l = L * (1.12 - 0.6 * t) * r.uniform(0.8, 1.2)
        r0 = max(0.006, np.interp(t, np.linspace(0, 1, len(rad)), rad) * 0.62)
        q2, rad2, d2 = s.bough(p, e, l, r0, max(0.004, r0 * 0.35), 5 if depth < 2 else 4, wob, pull)
        if depth + 1 < len(n):
            crown(
                s,
                q2,
                rad2,
                d2,
                depth + 1,
                L * 0.56,
                kinds,
                size,
                fork=fork,
                wob=wob,
                pull=pull,
                n=n,
                keep=0.25,
                puff=puff,
                tint=tint,
                droop=droop,
                tips=tips,
                side=side,
                flat=flat,
            )
        else:
            for k in range(tips + side):
                u = 1 if k < tips else r.uniform(0.3, 0.9)
                w = q2[-1] if u == 1 else q2[max(1, int(u * (len(q2) - 1)))]
                dd = unit(d2 + r.normal(0, 0.25 if k < tips else 0.75, 3))
                up = unit(np.array([0, 0, 1.0]) * flat + r.normal(0, 0.45, 3))
                s.card(
                    w - dd * 0.03,
                    dd,
                    up,
                    size * r.uniform(0.75, 1.2),
                    kinds[r.integers(len(kinds))],
                    np.array([1, 1, 1]) * r.uniform(*tint),
                    droop,
                    puff=puff,
                )


# ---------------------------------------------------------------- trees
def bare(name, seed, lean, h, r0, tris):
    s = Grown(name, seed)
    r = s.r
    q, rad, d = s.bough(
        [0, 0, -0.12],
        [lean[0], lean[1], 1],
        h * 0.62,
        r0,
        r0 * 0.42,
        9,
        0.16,
        (lean[0] * 0.05, lean[1] * 0.05, 0.05),
        0.75,
    )
    for i in range(6):
        a = i * 1.05 + r.uniform(-0.2, 0.2)
        s.bough(
            [0.03 * math.cos(a), 0.03 * math.sin(a), 0.1],
            [math.cos(a), math.sin(a), -0.3],
            r.uniform(0.42, 0.68),
            r0 * 0.55,
            r0 * 0.1,
            5,
            0.14,
            (0, 0, -0.06),
        )
    crown(
        s,
        q,
        rad,
        d,
        0,
        h * 0.42,
        [TWIGS],
        0.62,
        n=(5, 3, 2),
        keep=0.42,
        fork=0.72,
        wob=0.24,
        pull=(lean[0] * 0.03, lean[1] * 0.03, 0.035),
        side=1,
        tint=(0.7, 1.2),
        flat=0.55,
    )
    s.solid(tris, H('5a5047'), H('352e29'), 0.026)
    s.leaves()
    s.save()


def tree1():
    bare('tree1', 11, (0.42, 0.1), 4.4, 0.15, 1700)


def tree2():
    bare('tree2', 23, (-0.18, 0.3), 4.1, 0.17, 1700)


def yew(name, seed, h, wide):
    s = Grown(name, seed)
    r = s.r
    mid = np.array([0, 0, h * 0.5])
    for i in range(3):
        a = i * 2.1 + 0.4
        q, rad, d = s.bough(
            [0.07 * math.cos(a), 0.07 * math.sin(a), -0.1],
            [math.cos(a) * 0.22, math.sin(a) * 0.22, 1],
            h * 0.8,
            0.13,
            0.03,
            9,
            0.1,
            (0, 0, 0.06),
            0.7,
        )
        crown(
            s,
            q,
            rad,
            d,
            0,
            wide * 0.8,
            [YEW],
            0.8,
            n=(9, 3),
            keep=0.16,
            fork=0.9,
            wob=0.13,
            pull=(0, 0, 0.0),
            side=1,
            tips=1,
            puff=mid,
            tint=(0.62, 1.2),
            droop=0.28,
            flat=0.95,
        )
    for i in range(46):
        a = i * 2.4
        z = 1 - (i + 0.5) / 46
        e = np.array([math.cos(a) * math.sqrt(1 - z * z * 0.9), math.sin(a) * math.sqrt(1 - z * z * 0.9), z * 1.0])
        p = np.array([e[0] * wide * 0.62, e[1] * wide * 0.62, h * 0.3 + e[2] * h * 0.52])
        s.card(
            p,
            e + [0, 0, 0.15],
            np.array([0, 0, 1.0]) + r.normal(0, 0.35, 3),
            r.uniform(0.75, 1.0),
            YEW,
            r.uniform(0.7, 1.25),
            0.3,
            puff=mid,
        )
    s.solid(1000, H('6b4636'), H('3c271f'), 0.03)
    s.leaves()
    s.save()


def yew1():
    yew('yew1', 5, 3.7, 1.25)


def oak(name, seed, h, r0, tris, n):
    s = Grown(name, seed)
    r = s.r
    a0 = r.uniform(0, 6)
    q, rad, d = s.bough([0, 0, -0.15], [0.1, 0.05, 1], h * 0.4, r0, r0 * 0.72, 7, 0.09, (0, 0, 0.04), 0.55)
    mid = np.array([0, 0, h * 0.7])
    for i in range(7):
        a = a0 + i * 0.9 + r.uniform(-0.2, 0.2)
        s.bough(
            [r0 * 0.4 * math.cos(a), r0 * 0.4 * math.sin(a), 0.16],
            [math.cos(a), math.sin(a), -0.22],
            r.uniform(0.7, 1.15) * h / 4.5,
            r0 * 0.42,
            r0 * 0.08,
            6,
            0.16,
            (0, 0, -0.05),
        )
    for i in range(n):
        a = a0 + i * TAU / n + r.uniform(-0.3, 0.3)
        up = r.uniform(0.45, 0.95)
        q2, rad2, d2 = s.bough(
            q[-2 + i % 2],
            [math.cos(a), math.sin(a), up],
            h * r.uniform(0.42, 0.55),
            r0 * 0.58,
            r0 * 0.16,
            8,
            0.24,
            (0, 0, 0.05),
        )
        crown(
            s,
            q2,
            rad2,
            d2,
            0,
            h * 0.27,
            [OAK, TWIGS, TWIGS],
            0.72,
            n=(5, 2),
            keep=0.3,
            fork=0.8,
            wob=0.22,
            pull=(0, 0, 0.03),
            side=1,
            tint=(0.75, 1.2),
            puff=mid,
            flat=0.8,
        )
    for i in range(5):
        b = s.boughs[8 + r.integers(len(s.boughs) - 8)][0]
        s.card(
            b[len(b) // 2],
            [r.normal(0, 0.1), r.normal(0, 0.1), -1],
            [math.cos(i), math.sin(i), 0],
            r.uniform(0.4, 0.7),
            LICHEN,
            0.9,
            0,
            0.6,
        )
    s.solid(tris, H('544a3e'), H('2e2721'), 0.034, 0.34)
    s.leaves()
    s.save()


def weald1():
    oak('weald1', 3, 4.7, 0.34, 2600, 4)


def weald2():
    oak('weald2', 19, 4.1, 0.25, 2100, 3)


def fentree1():
    s = Grown('fentree1', 8)
    r = s.r
    q, rad, d = s.bough([0, 0, -0.15], [0.35, -0.25, 1], 2.5, 0.2, 0.1, 9, 0.16, (0.02, -0.03, 0.04), 0.8)
    for i in range(8):
        a = i * 0.8
        s.bough(
            [0.1 * math.cos(a), 0.1 * math.sin(a), 0.35],
            [math.cos(a), math.sin(a), -0.75],
            r.uniform(0.6, 0.95),
            0.06,
            0.02,
            6,
            0.14,
            (0, 0, -0.12),
        )
    crown(
        s,
        q,
        rad,
        d,
        0,
        1.75,
        [TWIGS, UMBEL, TWIGS],
        0.6,
        n=(6, 3),
        keep=0.42,
        fork=0.86,
        wob=0.22,
        pull=(0, 0, -0.02),
        side=1,
        tint=(0.7, 1.1),
        droop=0.35,
        flat=0.5,
    )
    for q2, rad2 in s.boughs[9:]:
        if rad2[0] > 0.02:
            for k in (1, 3, 4):
                s.card(
                    q2[min(k, len(q2) - 1)],
                    [r.normal(0, 0.12), r.normal(0, 0.12), -1],
                    [math.cos(k * 2.1), math.sin(k * 2.1), 0],
                    r.uniform(0.5, 1.0),
                    LICHEN,
                    r.uniform(0.7, 1.05),
                    0,
                    0.55,
                )
    s.solid(1700, H('4f4d3e'), H('2b2a22'), 0.028)
    s.leaves()
    s.save()


# ---------------------------------------------------------------- low things
def bush1():
    s = Grown('bush1', 4)
    r = s.r
    mid = np.array([0, 0, 0.15])
    for i in range(16):
        a = i * 2.4
        e = r.uniform(0.5, 1.25)
        s.bough(
            [0.05 * math.cos(a), 0.05 * math.sin(a), -0.03],
            [math.cos(a) * e, math.sin(a) * e, 1],
            r.uniform(0.5, 0.8),
            0.016,
            0.006,
            5,
            0.14,
            (0, 0, -0.12),
        )
    for i in range(44):
        a = i * 2.4
        z = (i + 0.5) / 44
        e = np.array([math.cos(a) * math.sqrt(z), math.sin(a) * math.sqrt(z), 1.05 - z])
        s.card(
            e * [0.12, 0.12, 0.1],
            e + r.normal(0, 0.12, 3),
            np.array([0, 0, 1.0]) + r.normal(0, 0.4, 3) + e * 0.3,
            r.uniform(0.5, 0.74),
            BRAMBLE if i % 4 else TWIGS,
            r.uniform(0.75, 1.25),
            0.28,
            puff=mid,
        )
    for q, rad in s.boughs:
        v, f = tube(q, rad, 3)
        s.add(v, f, v - np.repeat(q, 3, 0), H('4a2f2a'), 0.8, BARK)
    s.leaves()
    s.save(floor=0.2)


def fern1():
    s = Grown('fern1', 6)
    r = s.r
    for i in range(13):
        a = i * 2.4
        e = 0.55 + 0.9 * (i / 13)
        s.card(
            [0.03 * math.cos(a), 0.03 * math.sin(a), 0],
            [math.cos(a) * e, math.sin(a) * e, 1.15 - 0.5 * i / 13],
            [-math.cos(a), -math.sin(a), 1.0],
            r.uniform(0.62, 0.82),
            FERN,
            np.array([1, 1, 1]) * r.uniform(0.75, 1.2) * ([1.25, 0.85, 0.6] if i in (4, 9) else [1, 1, 1]),
            0.55,
            0.62,
            4,
            puff=np.array([0, 0, -0.4]),
        )
    s.leaves()
    s.meta = dict(blades=True)
    s.save(floor=0.25)


def tuft(name, seed, n, tall, spread, cols, cards=0, kind=GRASS, seg=3, wide=0.0055):
    s = Grown(name, seed)
    r = s.r
    c = [H(q) for q in cols]
    for i in range(n):
        a = r.uniform(0, TAU)
        d = spread * math.sqrt(r.random())
        k = c[r.integers(len(c))] * r.uniform(0.7, 1.25)
        s.blade(
            np.array([math.cos(a) * d, math.sin(a) * d, -0.01]),
            a + r.normal(0, 0.7),
            tall * r.uniform(0.45, 1.1),
            wide * r.uniform(0.7, 1.3),
            r.uniform(0.25, 1.1),
            k * 0.45,
            k * 1.15,
            seg,
        )
    for i in range(cards):
        a = i * math.pi / cards + r.uniform(-0.2, 0.2)
        e = r.normal(0, 0.16, 2)
        s.card(
            [0, 0, -0.02],
            [e[0], e[1], 1],
            [math.cos(a), math.sin(a), 0.0],
            tall * r.uniform(1.3, 1.6),
            kind,
            r.uniform(0.8, 1.15),
            0.0,
            0.95,
            2,
            puff=np.array([0, 0, -2.0]),
        )
    s.leaves()
    s.meta = dict(blades=True)
    s.save(open_=True)


DRY = ('7d7040', '6a6233', '8a7b4c', '5b5a2c')
GREEN = ('4b4f28', '5b5a2c', '3f4a22', '6a6530')


def grass1():
    tuft('grass1', 1, 34, 0.3, 0.16, DRY, 3)


def grass2():
    tuft('grass2', 2, 30, 0.26, 0.18, GREEN, 3)


def tuft1():
    tuft('tuft1', 3, 22, 0.15, 0.2, DRY)


def tuft2():
    tuft('tuft2', 4, 22, 0.13, 0.2, GREEN)


def umbel1():
    tuft('umbel1', 5, 10, 0.2, 0.12, DRY, 3, UMBEL)


def reeds1():
    s = Grown('reeds1', 7)
    r = s.r
    c = [H(q) for q in ('6d6a3a', '7d7040', '4c5226', '8a7b4c')]
    for i in range(44):
        a = r.uniform(0, TAU)
        d = 0.3 * math.sqrt(r.random())
        k = c[r.integers(4)] * r.uniform(0.7, 1.2)
        s.blade(
            np.array([math.cos(a) * d, math.sin(a) * d, -0.03]),
            a + r.normal(0, 0.6),
            r.uniform(0.7, 1.45),
            0.011 * r.uniform(0.7, 1.3),
            r.uniform(0.05, 0.5),
            k * 0.4,
            k * 1.1,
            4,
        )
    for i in range(6):
        a = r.uniform(0, TAU)
        d = 0.22 * math.sqrt(r.random())
        h = r.uniform(1.05, 1.5)
        p = np.array([math.cos(a) * d, math.sin(a) * d, 0])
        e = r.normal(0, 0.06, 2)
        top = p + [e[0], e[1], h]
        v, f = tube(np.array([p, (p + top) / 2, top]), [0.006, 0.005, 0.003], 4)
        s.add(v, f, v - np.repeat([p, (p + top) / 2, top], 4, 0), H('7d6a3a'), 0.8, PLAIN)
        t = np.linspace(0.74, 0.93, 5)[:, None]
        q = p + (top - p) * t
        v, f = tube(q, np.array([0.004, 0.02, 0.021, 0.02, 0.004]), 6)
        s.add(v, f, v - np.repeat(q, 6, 0), H('4a2f1b'), 1.0, 7)
    s.meta = dict(blades=True)
    s.save(open_=True)


def stump1():
    s = Grown('stump1', 9)
    r = s.r
    s.bough([0, 0, -0.1], [0.05, 0, 1], 0.62, 0.33, 0.27, 4, 0.04, (0, 0, 0.1), 0.35)
    for i in range(8):
        a = i * 0.8 + r.uniform(-0.2, 0.2)
        s.bough(
            [0.16 * math.cos(a), 0.16 * math.sin(a), 0.13],
            [math.cos(a), math.sin(a), -0.2],
            r.uniform(0.4, 0.72),
            0.13,
            0.03,
            5,
            0.16,
            (0, 0, -0.06),
        )
    for i in range(7):
        a = r.uniform(0, TAU)
        p = [0.2 * math.cos(a), 0.2 * math.sin(a), 0.42]
        s.bough(p, [r.normal(0, 0.15), r.normal(0, 0.15), 1], r.uniform(0.12, 0.38), 0.06, 0.012, 3, 0.1)
    s.solid(1500, H('594b3d'), H('30271f'), 0.02, 0.3, 0.012)
    s.save()


def log1():
    s = Grown('log1', 12)
    r = s.r
    q, rad, d = s.bough([-1.1, 0.05, 0.2], [1, 0, 0.02], 2.2, 0.22, 0.16, 8, 0.05, (0, 0, -0.004), 0.15)
    for t, a, l in ((2, 1.2, 0.5), (4, -1.4, 0.4), (5, 0.5, 0.75), (6, 2.2, 0.35)):
        s.bough(q[t], [0.5, math.cos(a), abs(math.sin(a)) + 0.25], l, 0.055, 0.02, 4, 0.2)
    s.solid(1500, H('584c40'), H('2c251f'), 0.024, 0.34)
    [
        s.card(
            q[i] + [0, 0, 0.16],
            [r.normal(0, 0.3), r.normal(0, 1), 0.55],
            [0, 0, 1.0],
            0.34,
            FERN,
            r.uniform(0.8, 1.1),
            0.5,
            0.6,
            puff=np.array([0, 0, -1.0]),
        )
        for i in (2, 4, 7)
        for _ in range(3)
    ]
    s.leaves()
    s.save()


# ---------------------------------------------------------------- stone
def boulder(name, seed, parts, tris, col='7c7870', dark='4c4a48', cuts=9, rough=0.92, layer=0.0):
    s = Grown(name, seed)
    r = s.r
    V, F, k = [], [], 0
    for c, sc, yaw in parts:
        v, f = ico(6)
        v = unit(v)
        n = unit(r.normal(size=(cuts, 3)))
        n[:, 2] = np.abs(n[:, 2]) * 0.8 - 0.1
        v = v * (1 + 0.18 * fbm(v, 1.3, seed + k % 7))[:, None]
        for a in n:
            h = v @ a
            e = r.uniform(0.5, 0.82) + 0.02 * noise3(v, 5, seed)
            v = v - (np.maximum(h - e, 0) * 0.97)[:, None] * a
        N = s.normals(v, f)
        ridge = 1 - np.abs(fbm(v, 1.9, seed + 3))
        crack = -np.maximum(ridge - 0.9, 0) * 1.1
        g = fbm(v, 5, seed + 5, 5) * 0.035 + fbm(v, 16, seed + 9, 3) * 0.012 + np.maximum(crack, -0.07)
        if layer:
            g = g + layer * (np.abs((v[:, 2] * 5 + 0.5 * noise3(v, 1.5, 4)) % 1 - 0.5) - 0.25)
        v = v + N * g[:, None]
        ca, sa = math.cos(yaw), math.sin(yaw)
        v = v * sc
        v = np.stack([v[:, 0] * ca - v[:, 1] * sa, v[:, 0] * sa + v[:, 1] * ca, v[:, 2]], 1) + c
        V.append(v)
        F.append(f + k)
        k += len(v)
    v, f = s.thin(np.concatenate(V), np.concatenate(F), tris * 1.25)
    on = (v[f][:, :, 2] > -0.08).any(1)
    f = f[on]
    u, i = np.unique(f, return_inverse=True)
    v = v[u]
    f = i.reshape(-1, 3)
    v[:, 2] = np.maximum(v[:, 2], -0.07)
    n = s.normals(v, f)
    g = np.clip(0.5 + 0.55 * fbm(v, 2.5, seed + 2), 0, 1)
    s.add(v, f, n, mix(np.tile(H(dark), (len(v), 1)), np.tile(H(col), (len(v), 1)), g[:, None]), rough, STONE)
    s.save(0.7)


def slab(s, a, b, wide, thick, col, kind=WOOD, roll=0.0):
    """A sawn board from a to b, its grain along it."""
    a, b = np.array(a, float), np.array(b, float)
    d = unit(b - a)
    up = np.array([0, 0, 1.0]) if abs(d[2]) < 0.9 else np.array([0, 1.0, 0])
    x = unit(np.cross(d, up))
    y = np.cross(x, d)
    x, y = x * math.cos(roll) + y * math.sin(roll), y * math.cos(roll) - x * math.sin(roll)
    V, F, N = [], [], []
    k = 0
    e = np.argmax(np.abs(d))
    ax = {0: 1, 1: 2, 2: 0}[int(e)]  # grain: x is 1 and the game's z is 2
    for n, u, w, h, o in (
        (y, x, wide / 2, thick / 2, 1),
        (-y, -x, wide / 2, thick / 2, 1),
        (x, -y, thick / 2, wide / 2, 1),
        (-x, y, thick / 2, wide / 2, 1),
    ):
        for i in range(4):
            t = i / 3
            c = a + (b - a) * t + s.r.normal(0, thick * 0.06, 3)
            V += [c + n * h - u * w, c + n * h + u * w]
            N += [n - u * 0.25, n + u * 0.25]
        F += [
            q
            for i in range(3)
            for q in ((k + 2 * i, k + 2 * i + 1, k + 2 * i + 2), (k + 2 * i + 1, k + 2 * i + 3, k + 2 * i + 2))
        ]
        k += 8
    for c, n in ((a, -d), (b, d)):
        V += [c + (x * p * wide + y * q * thick) / 2 for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        N += [n] * 4
        F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
        k += 4
    V, F, N = np.array(V), np.array(F), np.array(N)
    fl = np.einsum('ij,ij->i', np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), N[F[:, 0]]) < 0
    F[fl] = F[fl][:, ::-1]
    s.add(V, F, N, np.tile(col * s.r.uniform(0.75, 1.2), (len(V), 1)), 0.85, kind + 32 * ax)


def crag(s, seed, parts, tris, col, dark, cuts=11, sharp=1.0):
    """Living rock: several broken masses run into one, split along beds and joints."""
    r = s.r
    V, F, k = [], [], 0
    for c, sc in parts:
        v, f = ico(6)
        n = unit(r.normal(size=(cuts, 3)) * [1, 1, 0.55])
        v = v * (1 + 0.22 * fbm(v + k * 0.001, 1.2, seed))[:, None]
        for a in n:
            h = v @ a
            e = r.uniform(0.5, 0.85)
            v = v - (np.maximum(h - e, 0) * 0.96)[:, None] * a
        V.append(v * sc + c)
        F.append(f + k)
        k += len(v)
    me = bpy.data.meshes.new('c')
    me.from_pydata(np.concatenate(V).tolist(), [], np.concatenate(F).tolist())
    o = bpy.data.objects.new('c', me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('r', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = 0.034
    v, f = s.read(o)
    N = s.normals(v, f)
    q = v + 0.12 * np.stack([noise3(v, 1.1, 1), noise3(v, 1.1, 2), noise3(v, 1.1, 3)], 1)
    bed = np.abs((q[:, 2] * 2.6 + 0.35 * q[:, 0]) % 1 - 0.5) * 2
    joint = np.abs((q[:, 0] * 1.5 + q[:, 1] * 1.1 + 0.4 * np.floor(q[:, 2] * 2.6 + 0.35 * q[:, 0])) % 1 - 0.5) * 2
    g = (
        -0.075 * step(0.82, 1, bed)
        - 0.06 * step(0.86, 1, joint)
        + fbm(v, 2.6, seed + 5, 5) * 0.075
        + fbm(v, 11, seed + 9, 3) * 0.018
    )
    v = v + N * (g * sharp)[:, None]
    f = f[(v[f][:, :, 2] > -0.1).any(1)]
    u, i = np.unique(f, return_inverse=True)
    v = v[u]
    f = i.reshape(-1, 3)
    v, f = s.thin(v, f, tris)
    v[:, 2] = np.maximum(v[:, 2], -0.1)
    n = s.normals(v, f)
    g = np.clip(0.5 + 0.6 * fbm(v, 1.6, seed + 2), 0, 1)
    s.add(v, f, n, mix(np.tile(H(dark), (len(v), 1)), np.tile(H(col), (len(v), 1)), g[:, None]), 0.95, STONE)
    s.rock = (v, f)


def vein(s, pts, look, wide=0.03, col='ffc04a', jag=0.09):
    """Gold that shows in a crack: points are thrown at the rock along `look` and joined by a half-buried glowing seam."""
    v, f = s.rock
    T = BVHTree.FromPolygons([tuple(q) for q in v], [tuple(map(int, q)) for q in f])
    look = unit(np.array(look, float))
    P = []
    pts = np.array(pts, float)
    t = np.linspace(0, len(pts) - 1, len(pts) * 5)
    for u in t:
        i = min(int(u), len(pts) - 2)
        p = pts[i] + (pts[i + 1] - pts[i]) * (u - i) + s.r.normal(0, jag, 3)
        h = T.ray_cast(Vector(p - look * 4), Vector(look), 9)
        P += [np.array(h[0])] if h[0] is not None else []
    if len(P) > 2:
        rad = wide * s.r.uniform(0.35, 1.2, len(P))
        rad[0] = rad[-1] = 0.004
        v, f = tube(np.array(P), rad, 5)
        s.add(v, f, v - np.repeat(P, 5, 0), np.tile(H(col), (len(v), 1)), 0.6, PLAIN)
        s.P[-1][:, 2] = 0.92


def wall(name, st, seed, tall, extra=None):
    s = Grown(name, seed)
    r = s.r
    j = lambda a: a * r.uniform(0.88, 1.12)
    C_, D_ = ('6b655c', '3a3733') if st == 'cave' else ('75604a', '41332a')
    crag(
        s,
        seed,
        [
            ((-0.3, 0.75, 1.1), (j(1.32), 0.95, j(2.2))),
            ((0.66, 0.55, 0.8), (j(0.98), 0.8, j(1.9))),
            ((0.1, 0.02, 0.1), (j(0.8), 0.45, 0.55)),
        ]
        if tall
        else [((-0.35, 0.5, 0.1), (j(1.1), 0.74, j(0.8))), ((0.55, 0.35, 0.05), (j(0.92), 0.64, j(0.66)))],
        1900 if tall else 900,
        C_,
        D_,
    )
    if extra:
        extra(s)
    s.meta = dict(wall=True)
    s.save(0.9)


def shored(s):
    for x in (-0.85, 0.85):
        slab(s, [x, -0.24, -0.1], [x + 0.02, -0.16, 2.75], 0.22, 0.2, H('4a3a2c'))
    slab(s, [-1.05, -0.2, 2.66], [1.05, -0.2, 2.7], 0.22, 0.22, H('5e4a38'))
    for q in range(4):
        slab(
            s,
            [-0.95, -0.06, 0.5 + q * 0.52],
            [0.95, -0.05, 0.54 + q * 0.52 + (q % 2) * 0.05],
            0.05,
            0.3,
            H('4f3e2f'),
            roll=s.r.normal(0, 0.06),
        )


def gilt(s):
    vein(s, [(-0.9, 0, 0.5), (-0.4, 0, 1.2), (-0.6, 0, 1.9), (0, 0, 2.5)], (0, 1, -0.1), 0.045)
    vein(s, [(-0.4, 0, 1.2), (0.2, 0, 1.0), (0.7, 0, 1.6)], (0, 1, -0.1), 0.035)
    vein(s, [(0.2, 0, 1.0), (0.5, 0, 0.4)], (0, 1, -0.1), 0.025)


for st_ in ('cave', 'mine'):
    for i_, k_ in enumerate(('a', 'b', 'c', 'low', 'low1')):
        globals()[f'wall_{st_}_{k_}'] = lambda st=st_, i=i_, k=k_: wall(
            f'wall_{st}_{k}', st, 31 + i * 7 + (st == 'mine') * 50, i < 3, dict(mineb=shored, minec=gilt).get(st + k)
        )


def goldrock1():
    s = Grown('goldrock1', 5)
    crag(s, 5, [((0, 0, 0.3), (0.72, 0.66, 0.72)), ((0.48, -0.34, 0.15), (0.38, 0.34, 0.44))], 1300, '5a4f48', '2e2826')
    [
        vein(s, p, d, 0.035, jag=0.06)
        for p, d in (
            ([(-0.5, 0, 0.2), (-0.1, 0, 0.5), (0.2, 0, 0.85)], (0, 1, -0.3)),
            ([(-0.1, 0, 0.5), (0.4, 0, 0.35), (0.6, 0, 0.15)], (0, 1, -0.3)),
            ([(0, -0.5, 0.3), (0, 0, 0.7), (0, 0.4, 0.5)], (-1, 0, -0.4)),
        )
    ]
    for i in range(6):
        a = i * 1.1
        p = np.array([0.34 * math.cos(a), 0.34 * math.sin(a), 0.62])
        q = p + [0.2 * math.cos(a), 0.2 * math.sin(a), s.r.uniform(0.2, 0.45)]
        v, f = tube(np.array([p, p + (q - p) * 0.8, q]), [0.05, 0.045, 0.004], 5)
        s.add(v, f, v - np.repeat([p, p + (q - p) * 0.8, q], 5, 0), np.tile(H('c79a3e'), (len(v), 1)), 0.25, 1)
        s.P[-1][:, 1] = 0.95
    s.save(0.7)


def stalag1():
    s = Grown('stalag1', 3)
    for x, y, r0, h in (
        (0, 0, 0.25, 1.4),
        (0.32, -0.14, 0.17, 0.78),
        (-0.27, -0.2, 0.15, 0.55),
        (0.05, 0.3, 0.14, 0.64),
    ):
        t = np.linspace(0, 1, 26)
        a = np.linspace(0, TAU, 14, endpoint=False)
        rr = r0 * (1 - t) ** 0.75 * (1 + 0.16 * np.sin(t * 46 + s.r.uniform(0, 6)) * (1 - t)) + 0.012
        v = np.array(
            [
                [
                    x + math.cos(b) * k * (1 + 0.12 * math.sin(b * 5 + z * 9)) + 0.05 * z,
                    y + math.sin(b) * k * (1 + 0.12 * math.sin(b * 5 + z * 9)),
                    z * h - 0.06,
                ]
                for z, k in zip(t, rr)
                for b in a
            ]
        )
        v[:, :2] += 0.03 * np.stack([noise3(v, 5, 1), noise3(v, 5, 2)], 1)
        f = np.array(
            [
                q
                for i in range(25)
                for j in range(14)
                for q in (
                    (i * 14 + j, i * 14 + (j + 1) % 14, i * 14 + 14 + j),
                    (i * 14 + (j + 1) % 14, i * 14 + 14 + (j + 1) % 14, i * 14 + 14 + j),
                )
            ]
        )
        v, f = s.thin(v, f, 360)
        n = s.normals(v, f)
        s.add(
            v,
            f,
            n,
            mix(np.tile(H('4a453f'), (len(v), 1)), np.tile(H('8a8070'), (len(v), 1)), np.clip(v[:, 2:3] / h, 0, 1)),
            0.5,
            STONE,
        )
    s.save(0.6)


def heap(name, seed, lobes, tris, col, dark, stones=26):
    """Thrown-up earth: gullied by rain, with whatever came up in it."""
    s = Grown(name, seed)
    r = s.r
    R = 1.85
    n = 90
    q = np.linspace(-R, R, n)
    x, y = np.meshgrid(q, q)
    z = np.zeros_like(x)
    for cx, cy, w, h in lobes:
        z = np.maximum(z, h * np.clip(1 - np.hypot(x - cx, y - cy) / w, 0, 1) ** 0.85)
    p = np.stack([x.ravel(), y.ravel(), z.ravel()], 1)
    a = np.arctan2(p[:, 1] + 0.001, p[:, 0])
    on = np.clip(p[:, 2] / 0.5, 0, 1)
    gully = 1 - np.abs(
        noise3(np.stack([np.cos(a) * 2.6, np.sin(a) * 2.6, np.hypot(p[:, 0], p[:, 1]) * 0.35], 1), 1.6, seed)
    )
    p[:, 2] += on * (
        -0.24 * np.maximum(gully - 0.72, 0) * 3 + fbm(p, 2.4, seed, 5) * 0.15 + fbm(p, 9, seed + 4, 3) * 0.05
    ) - 0.07 * (1 - on)
    k = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)).ravel()
    f = np.concatenate([np.stack([k, k + 1, k + n], 1), np.stack([k + 1, k + n + 1, k + n], 1)])
    f = f[(p[f][:, :, 2] > -0.05).any(1)]
    u, i = np.unique(f, return_inverse=True)
    v, f = s.thin(p[u], i.reshape(-1, 3), tris)
    nn = s.normals(v, f)
    g = np.clip(0.5 + 0.6 * fbm(v, 2.2, seed + 2), 0, 1)
    s.add(v, f, nn, mix(np.tile(H(dark), (len(v), 1)), np.tile(H(col), (len(v), 1)), g[:, None]), 1.0, STONE)
    T = BVHTree.FromPolygons([tuple(q) for q in v], [tuple(map(int, q)) for q in f])

    def on_(px, py):
        h = T.ray_cast(Vector((px, py, 5)), Vector((0, 0, -1)), 9)
        return np.array(h[0]) if h[0] is not None else None

    for _ in range(stones):
        c = on_(*r.normal(0, 0.75, 2))
        if c is None:
            continue
        v, f, _s = pebble(r, 1)
        z = r.uniform(0.04, 0.15)
        v = v * z + c
        s.add(
            v,
            f,
            s.normals(v, f),
            np.tile(H(['7c7870', '5d5850', '8a7a64'][r.integers(3)]) * r.uniform(0.7, 1.1), (len(v), 1)),
            0.9,
            STONE,
        )
    return s, on_


def mound1():
    s, on = heap('mound1', 4, [(0, 0, 1.75, 1.7), (0.6, 0.4, 1.1, 0.85)], 1700, '6a4f38', '35261b')
    slab(s, [0.5, -0.95, 0.35], [1.0, -1.2, 1.15], 0.22, 0.05, H('5e4a38'))
    slab(s, [-0.9, -0.6, 0.4], [-1.2, -0.85, 1.15], 0.26, 0.05, H('4a3a2c'))
    for i in range(4):
        c = on(0.1 + i * 0.22, -0.8 - i * 0.06)
        v, f, _ = bone(s.r)
        v = v * 0.42
        a = s.r.uniform(-1, 1)
        v = (
            np.stack([v[:, 0] * math.cos(a), v[:, 0] * math.sin(a), v[:, 2] + v[:, 0] * 0.5], 1)
            + v[:, 1:2] * [0, 1, 0]
            + c
            + [0, 0, 0.04]
        )
        s.add(v, f, s.normals(v, f), np.tile(H('b8a987'), (len(v), 1)), 0.6, 9)
    s.save(0.8)


def mound2():
    s, on = heap('mound2', 9, [(-0.5, -0.1, 1.25, 1.05), (0.65, 0.1, 1.05, 0.78)], 1500, '5d4530', '2e2018')
    c = on(-0.4, 0)
    v, f = tube(np.array([c - [0, 0, 0.1], c + [0.1, 0.05, 0.55], c + [0.2, 0.1, 1.2]]), [0.03, 0.028, 0.03], 6)
    s.add(
        v,
        f,
        v - np.repeat([c - [0, 0, 0.1], c + [0.1, 0.05, 0.55], c + [0.2, 0.1, 1.2]], 6, 0),
        np.tile(H('5e4a38'), (len(v), 1)),
        0.8,
        WOOD,
    )
    slab(s, c + [0.1, 0.05, 1.2], c + [0.32, 0.16, 1.22], 0.04, 0.045, H('5e4a38'))
    slab(s, [0.0, -0.8, 0.1], [0.12, -0.72, 0.72], 0.42, 0.1, H('77736b'), STONE, 0.2)
    s.save(0.8)


def rock1():
    boulder('rock1', 2, [((0, 0, 0.28), (0.82, 0.66, 0.56), 0.3)], 1500)


def rock2():
    boulder(
        'rock2',
        7,
        [
            ((0.1, 0, 0.45), (0.56, 0.5, 0.7), 0.8),
            ((-0.32, 0.2, 0.16), (0.34, 0.3, 0.3), 2.0),
            ((0.38, -0.36, 0.1), (0.26, 0.22, 0.2), 0.2),
        ],
        1600,
        '736f6a',
        '444346',
    )


def rock3():
    boulder(
        'rock3',
        13,
        [
            ((0, 0.05, 0.05), (0.2, 0.16, 0.13), 0.3),
            ((0.2, -0.12, 0.03), (0.12, 0.1, 0.08), 1.1),
            ((-0.2, -0.1, 0.02), (0.11, 0.13, 0.07), 2.0),
        ],
        560,
    )


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    t = time.time()
    [globals()[n]() for n in sys.argv[1:]]
    print(f'{time.time() - t:.0f}s')
