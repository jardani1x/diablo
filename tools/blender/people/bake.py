"""python bake.py <name> <folder> [--size 1024] [--tris 16000]
A figure for the game: fewer triangles, one unwrapped sheet, and two pictures baked in Cycles.
  <name>.webp    colour, with holes for hair in the alpha
  <name>_n.webp  red and green: the surface's slope; blue: 0 to .5 is dull to rough stuff that is not metal, 1 down to .5 is bright to rough metal
  <name>.npz     the mesh, for pack.py"""

import sys, os, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, stuff, studio, meshoptimizer as mo, xatlas
from wear import *
from look import every
from PIL import Image


def slim(pieces, tris, fine):
    """The same error everywhere, whatever it takes to come down to so many triangles. fine[i]: how much more exact a piece must stay."""

    def go(e):
        out = []
        for m, k in zip(pieces, fine):
            i = m.f.astype(np.uint32).ravel()
            d = np.zeros(len(i), np.uint32)
            n = mo.simplify(
                d,
                i,
                m.v.astype(np.float32),
                target_index_count=0,
                target_error=float(e / k),
                options=mo.SIMPLIFY_ERROR_ABSOLUTE,
            )
            out.append(d[:n].reshape(-1, 3).astype(int))
        return out

    lo, hi = 1e-6, 0.03
    for _ in range(16):
        e = (lo * hi) ** 0.5
        f = go(e)
        t = sum(map(len, f))
        lo, hi = (e, hi) if t > tris else (lo, e)
    r = []
    for m, f, k in zip(pieces, go(hi), fine):
        if not len(f):
            continue
        N = m.normals()
        q = m.copy()
        q.at['n0'], q.at['n1'], q.at['n2'] = N.T
        q.f = f
        r.append(q.compact())
        r[-1].src = m
    return r, hi


def unseen(pieces, tries=40):
    """Throw away what no eye can reach: mail under a breastplate, a shin inside a boot."""
    T = bvh(*pieces)
    g = np.random.default_rng(2)
    d = g.normal(size=(tries, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    out = []
    for m in pieces:
        N = m.normals()
        see = np.zeros(len(m.v), bool)
        for i in range(len(m.v)):
            q = d + N[i] * 1.01
            o = Vector(m.v[i] + N[i] * 0.003)
            for r in q:
                if T.ray_cast(o, Vector(r), 3)[0] is None:
                    see[i] = True
                    break
        k = see[m.f].any(1)
        if k.any():
            out.append(m.copy().keep(np.nonzero(k)[0]) if not k.all() else m)
    return out


def unwrap(ms, size, dens, pad):
    a = xatlas.Atlas()
    for m, k in zip(ms, dens):
        a.add_mesh(
            (m.v * k).astype(np.float32),
            m.f.astype(np.uint32),
            np.stack([m.at['n0'], m.at['n1'], m.at['n2']], 1).astype(np.float32),
        )
    c = xatlas.ChartOptions()
    c.max_iterations = 2
    c.normal_deviation_weight = 1.2
    c.max_cost = 3
    p = xatlas.PackOptions()
    p.resolution = size
    p.padding = pad
    p.bilinear = True
    p.rotate_charts = True
    p.bruteForce = False
    a.generate(c, p)
    # one page only: ask for less until it fits
    td = a.texels_per_unit
    while a.atlas_count > 1:
        td *= 0.93
        p.texels_per_unit = td
        a.generate(c, p)
    out = []
    for i, m in enumerate(ms):
        vm, f, uv = a[i]
        q = Mesh(m.v[vm], f.astype(int), m.uv[vm], m.w[vm])
        q.at = {k: x[vm] for k, x in m.at.items()}
        q.mat = m.mat
        q.src = m.src
        uv = uv.copy()
        q.buv = np.asarray(uv, float)
        out.append(q)
    return out, td, a.utilization if np.ndim(a.utilization) == 0 else a.utilization[0]


def raster(uv, f, n):
    """Which triangle covers each texel, and where in it."""
    T = np.full((n, n), -1, np.int32)
    B = np.zeros((n, n, 3), np.float32)
    P = uv[f] * n
    lo = np.floor(P.min(1) - 1).astype(int).clip(0, n - 1)
    hi = np.ceil(P.max(1) + 1).astype(int).clip(0, n - 1)
    for t in range(len(f)):
        a, b, c = P[t]
        det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(det) < 1e-9:
            continue
        x = np.arange(lo[t, 0], hi[t, 0] + 1) + 0.5
        y = np.arange(lo[t, 1], hi[t, 1] + 1) + 0.5
        X, Y = np.meshgrid(x, y)
        u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / det
        v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / det
        w = 1 - u - v
        ins = (u > -0.12) & (v > -0.12) & (w > -0.12)
        s = np.s_[lo[t, 1] : hi[t, 1] + 1, lo[t, 0] : hi[t, 0] + 1]
        q = np.minimum(np.minimum(u, v), w)
        old = B[s].min(-1)
        k = ins & ((T[s] < 0) | (q > old))
        T[s][k] = t
        B[s][k] = np.stack([u, v, w], -1)[k]
    return T, B


def shade_at(v, N, tri, rays=40, reach=0.45):
    """How open each point is to the sky above and around it."""
    T = BVHTree.FromPolygons([Vector(p) for p in v], [tuple(int(i) for i in t) for t in tri])
    g = np.random.default_rng(1)
    d = g.normal(size=(rays, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    out = np.zeros(len(v))
    for i in range(len(v)):
        n = N[i]
        q = d + n * 1.02
        q /= np.linalg.norm(q, axis=1, keepdims=True)
        o = Vector(v[i] + n * 0.006)
        s = 0
        for r in q:
            h = T.ray_cast(o, Vector(r), reach)
            s += 1 if h[0] is None else (h[3] / reach) ** 0.7
        out[i] = s / rays
    return out


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - 0.055)


def main(name, folder, size=1024, tris=16000, ss=2):
    t0 = time.time()
    f, meta = every(name)()
    high = sum(len(m.f) for m in f.pieces)
    [stuff.curve(m) for m in f.pieces]
    print('turned', orient(f.pieces))
    f.pieces = unseen(f.pieces)
    seen = sum(len(m.f) for m in f.pieces)
    nm = lambda m: stuff.recipe(m.mat)
    K = [nm(m)['name'] for m in f.pieces]
    ishead = [k in ('skin', 'eye') and m.v[:, 1].max() > f.P['head'][1] for m, k in zip(f.pieces, K)]
    fine = [3.0 if h and k == 'skin' else 2 if h else 1.0 for h, k in zip(ishead, K)]
    low, err = slim(f.pieces, tris, fine)
    K = [nm(m)['name'] for m in low]
    dens = [
        (
            2.0
            if m.v[:, 1].max() > f.P['head'][1] and k == 'skin'
            else 2.4
            if k == 'eye'
            else 0.75
            if k == 'card'
            else 1.0
        )
        * nm(m).get('dens', 1)
        for m, k in zip(low, K)
    ]
    n = size * ss
    ms, td, use = unwrap(low, n, dens, 3 * ss)
    base = np.cumsum([0] + [len(m.v) for m in ms])
    V = np.concatenate([m.v for m in ms])
    F = np.concatenate([m.f + o for m, o in zip(ms, base)])
    BUV = np.concatenate([m.buv for m in ms])
    N = np.concatenate([np.stack([m.at[k] for k in ('n0', 'n1', 'n2')], 1) for m in ms])
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    pid = np.concatenate([np.full(len(m.f), i) for i, m in enumerate(ms)])
    print(
        name,
        high,
        '->',
        seen,
        '->',
        len(F),
        'triangles',
        len(V),
        'points, error %.1f mm' % (err * 1000),
        'sheet used %.0f%%' % (use * 100),
        round(time.time() - t0, 1),
        's',
        flush=True,
    )
    # how far every texel is from its own piece's border
    T, B = raster(BUV, F, n)
    E = np.full((n, n), 0.5, np.float32)
    hit = T >= 0
    ty, tx = np.nonzero(hit)
    tt = T[ty, tx]
    pos = (V[F[tt]] * B[ty, tx][..., None]).sum(1)
    pp = pid[tt]
    for i, m in enumerate(ms):
        s = m.src
        if not (nm(m)['trim'] or nm(m)['wear']) or 'edge' not in s.at or s.at['edge'].min() > 0.02:
            continue
        b = s.v[s.at['edge'] < 1e-6]
        if len(b) < 2:
            continue
        e = s.f
        ed_ = np.concatenate([e[:, [0, 1]], e[:, [1, 2]], e[:, [2, 0]]])
        z = s.at['edge'] < 1e-6
        q = ed_[z[ed_].all(1)]
        L = np.linalg.norm(s.v[q[:, 0]] - s.v[q[:, 1]], axis=1).max() if len(q) else 0.01
        k = max(2, min(12, int(L / 0.004) + 1))
        P = np.concatenate([lerp(s.v[q[:, 0]], s.v[q[:, 1]], t) for t in np.linspace(0, 1, k)]) if len(q) else b
        sel = pp == i
        E[ty[sel], tx[sel]] = cKDTree(P).query(pos[sel])[0]
    Ei = stuff.image('edge_' + name, np.dstack([E, E, E, np.ones_like(E)])[::-1])
    Ei.colorspace_settings.name = 'Non-Color'
    # one object, all its stuffs
    sc = studio.clear()
    stuff._img = {k: v for k, v in stuff._img.items() if False}
    Ei = stuff.image('edge_' + name, np.dstack([E, E, E, np.ones_like(E)])[::-1])
    J = Mesh.join(ms)
    o = studio.add(J, name)
    me = o.data
    keys, mats = {}, []
    for m in ms:
        k = stuff.key(m.mat)
        if k not in keys:
            keys[k] = len(mats)
            mats.append(stuff.build(m.mat, Ei))
            me.materials.append(mats[-1][0])
    me.polygons.foreach_set('material_index', np.array([keys[stuff.key(ms[i].mat)] for i in pid], np.int32))
    li = np.zeros(len(me.loops), int)
    me.loops.foreach_get('vertex_index', li)
    u = me.uv_layers.new(name='bake')
    u.data.foreach_set('uv', np.stack([BUV[li, 0], BUV[li, 1]], 1).astype(np.float32).ravel())
    me.uv_layers.active = u
    u.active_render = True
    me.normals_split_custom_set_from_vertices([(x, -z, y) for x, y, z in N])
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    im = bpy.data.images.new('to', n, n, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    for M, c in mats:
        q = M.node_tree.nodes.new('ShaderNodeTexImage')
        q.image = im
        M.node_tree.nodes.active = q

    def bake(kind, samples):
        sc.cycles.samples = samples
        sc.cycles.use_denoising = False
        bpy.ops.object.bake(
            type=kind,
            margin=4 * ss,
            margin_type='EXTEND',
            use_clear=True,
            **(dict(normal_space='TANGENT') if kind == 'NORMAL' else {}),
        )
        a = np.zeros(n * n * 4, np.float32)
        im.pixels.foreach_get(a)
        a = a.reshape(n, n, 4)[..., :3]
        return a.reshape(size, ss, size, ss, 3).mean((1, 3))

    for M, c in mats:
        nn = c['n']
        e = nn.new('Emission')
        nn.put(e.inputs[0], c['color'])
        c['e'] = e
        M.node_tree.links.new(e.outputs[0], c['out'])
    col = bake('EMIT', 4)
    for M, c in mats:
        nn = c['n']
        nn.put(c['e'].inputs[0], nn.vec(c['alpha'], c['rough'], c['metal']))
    arm = bake('EMIT', 3)
    for M, c in mats:
        M.node_tree.links.new(c['bsdf'], c['out'])
    nr = bake('NORMAL', 2)
    if '--keep' in sys.argv:
        np.savez_compressed(f'{folder}/{name}_raw.npz', col=col, arm=arm, nr=nr)
    cards = 'card' in K
    q8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
    A = q8(srgb(col))
    r, mt = np.clip(arm[..., 1], 0.06, 1), np.clip(arm[..., 2], 0, 1)
    bl = np.where(mt > 0.5, 1 - r * 0.5, r * 0.5)
    d = nr * 2 - 1
    d /= np.linalg.norm(d, axis=-1, keepdims=True) + 1e-6
    # pictures are written top row first; the game does not flip them, so v runs down
    os.makedirs(folder, exist_ok=True)
    (Image.fromarray(np.dstack([A, q8(arm[..., 0])]), 'RGBA') if cards else Image.fromarray(A, 'RGB')).save(
        f'{folder}/{name}.webp', quality=84, method=6, exact=True
    )
    Image.fromarray(q8(np.dstack([d[..., 0] * 0.5 + 0.5, d[..., 1] * 0.5 + 0.5, bl])), 'RGB').save(
        f'{folder}/{name}_n.webp', quality=88, method=6
    )
    ao = shade_at(V, N, F)
    glow = np.concatenate([np.full(len(m.v), nm(m)['glow'], float) for m in ms])
    gc = np.concatenate(
        [np.tile(srgb(np.array(stuff.lin(nm(m)['col']))) if nm(m)['glow'] else np.ones(3), (len(m.v), 1)) for m in ms]
    )
    tint = np.concatenate([np.full(len(m.v), nm(m)['tint'], float) for m in ms])
    W = np.concatenate([m.w for m in ms])
    np.savez_compressed(
        f'{folder}/{name}.npz',
        v=V,
        n=N,
        f=F,
        uv=BUV,
        w=W,
        ao=ao,
        glow=glow,
        gc=gc,
        tint=tint,
        P=np.array([f.P[b] if b != 'root' else [0, 0, 0] for b, _ in BONES], float),
        R=np.array([f.R[b] if b in f.R else np.eye(3) for b, _ in BONES], float),
        meta=np.array(
            repr({'rig': 'humanoid', 'height': float(f.h.top), 'hipY': float(f.h.hipY), 'sheet': size, **meta})
        ),
    )
    print(
        name,
        'baked',
        [os.path.getsize(f'{folder}/{name}{x}') // 1024 for x in ('.webp', '_n.webp')],
        'kB',
        round(time.time() - t0, 1),
        's',
        flush=True,
    )


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    g = lambda k, d: int(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
    for k in ('--size', '--tris'):
        if k in sys.argv:
            a.remove(sys.argv[sys.argv.index(k) + 1])
    main(a[0], a[1], g('--size', 1024), g('--tris', 16000))
