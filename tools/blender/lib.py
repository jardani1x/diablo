"""What the Blender scripts share. They run with Blender as a Python module: pip install bpy==5.3.1 pillow scipy openexr
A surface is made as a landscape: a dense mesh from a field of heights, with thousands of real stones, blades and leaves
standing on it. Cycles looks straight down on it and writes what each pixel is: colour, normal, height, roughness, and how
much sky it sees. Everything wraps round at the edges, so the pictures tile."""

import math, os, sys, tempfile, time
import bpy, numpy as np
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../..'))
TAU = math.pi * 2


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, k):
    a, b, k = np.asarray(a), np.asarray(b), np.asarray(k)
    if k.ndim == 2 and any(c.ndim in (1, 3) and c.shape[-1] == 3 for c in (a, b)):
        k = k[..., None]  # colours, weighed by a picture
    return a * (1 - k) + b * k


def srgb(h):
    c = np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c < 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def enc(c):
    c = np.clip(c, 0, 1)
    return np.where(c < 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


class Field:
    """A square patch of ground, T metres across and R dots across, that wraps round."""

    def __init__(s, T, R, seed=1):
        s.T, s.R, s.rng = T, R, np.random.default_rng(seed)
        s.seed = seed
        q = (np.arange(R) + 0.5) / R * T
        s.X, s.Y = np.meshgrid(q, q)
        f = np.fft.fftfreq(R, T / R)
        s.K = np.hypot(*np.meshgrid(f, f))
        s.k = 0

    def noise(s, big, small=None, slope=1.6):
        """Cloudy noise with lumps from `big` metres down to `small`; about -2 to 2."""
        s.k += 1
        r = np.random.default_rng(s.seed * 1000 + s.k)
        K = np.maximum(s.K, 1e-6)
        a = K**-slope * (K >= 0.7 / big) * np.exp(-((K * (small or 2.5 * s.T / s.R)) ** 2))
        z = np.fft.ifft2(np.fft.fft2(r.normal(size=(s.R, s.R))) * a).real
        return ((z - z.mean()) / z.std()).astype(np.float32)

    def warp(s, amp, big):
        return (s.X + amp * s.noise(big, big / 6)) % s.T, (s.Y + amp * s.noise(big, big / 6)) % s.T

    def cells(s, n, relax=2, warp=0, big=0.5):
        """Voronoi cells: distance to the edge, which cell, and the points."""
        p = s.rng.random((n, 2)) * s.T
        g = np.stack([s.X[::8, ::8].ravel(), s.Y[::8, ::8].ravel()], 1)
        for _ in range(relax):  # even them out
            i = cKDTree(p, boxsize=s.T).query(g)[1]
            d = (g - p[i] + s.T / 2) % s.T - s.T / 2
            c = np.maximum(np.bincount(i, minlength=n), 1)
            p = (p + np.stack([np.bincount(i, d[:, k], n) / c for k in (0, 1)], 1)) % s.T
        x, y = s.warp(warp, big) if warp else (s.X, s.Y)
        d, i = cKDTree(p, boxsize=s.T).query(np.stack([x.ravel(), y.ravel()], 1) % s.T, k=2, workers=-1)
        a, b = p[i[:, 0]], p[i[:, 1]]
        w = np.linalg.norm((b - a + s.T / 2) % s.T - s.T / 2, axis=1)
        e = (d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * np.maximum(w, 1e-6))
        return e.reshape(s.R, s.R).astype(np.float32), i[:, 0].reshape(s.R, s.R), p

    def at(s, f, p):
        i = (np.asarray(p) / s.T * s.R).astype(int) % s.R
        return f[i[:, 1], i[:, 0]]

    def scatter(s, n, where=None):
        """n places, more of them where `where` is high."""
        out = []
        got = 0
        while got < n:
            p = s.rng.random((n * 2, 2)) * s.T
            p = p if where is None else p[s.rng.random(len(p)) < s.at(where, p)]
            out.append(p)
            got += len(p)
        return np.concatenate(out)[:n]


# ---- small things to stand on the ground. Each is (points, triangles, shade) with shade from 0 to 1 along it
def ico(sub=2):
    m = bpy.data.meshes.new('i')
    import bmesh

    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=sub, radius=1)
    b.to_mesh(m)
    b.free()
    v = np.array([q.co for q in m.vertices])
    f = np.array([p.vertices for p in m.polygons])
    bpy.data.meshes.remove(m)
    return v, f


def lumps(v, r, k, amp):  # soft random bumps on a ball
    d = r.normal(size=(k, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    return 1 + (np.maximum(v @ d.T, 0) ** 3 @ r.uniform(-amp, amp, k))


def pebble(r, sub=2):
    v, f = ico(sub)
    n = r.normal(size=(7, 3))
    n /= np.linalg.norm(n, axis=1)[:, None]
    q = v * lumps(v, r, 9, 0.3)[:, None]
    for a in n:
        h = q @ a
        q -= np.maximum(h - r.uniform(0.62, 0.95), 0)[:, None] * a * 0.92  # flats, where it has been broken
    return q * np.array([1, r.uniform(0.65, 1), r.uniform(0.45, 0.75)]), f, np.clip(q[:, 2] * 0.5 + 0.5, 0, 1)


def blades(r, n=14, tall=0.16, wide=0.006, lean=0.7, seg=5):
    V, F, S = [], [], []
    k = 0
    for _ in range(n):
        a = r.uniform(0, TAU)
        h = tall * r.uniform(0.45, 1.1)
        l = lean * r.uniform(0.3, 1.2)
        w = wide * r.uniform(0.7, 1.3)
        t = np.linspace(0, 1, seg + 1)
        bend = l * t**1.8 * h
        z = h * t * (1 - 0.35 * l * t)
        o = r.normal(0, 0.012, 2)
        d = np.array([math.cos(a), math.sin(a)])
        s = np.array([-d[1], d[0]])
        tw = r.uniform(-0.8, 0.8)
        ww = w * (1 - t**1.5) + 0.0004
        for sgn in (-1, 1):
            V.append(
                np.stack(
                    [o[0] + d[0] * bend + s[0] * ww * sgn, o[1] + d[1] * bend + s[1] * ww * sgn, z + sgn * ww * tw], 1
                )
            )
            S.append(t)
        m = seg + 1
        for i in range(seg):
            F += [(k + i, k + i + 1, k + m + i), (k + i + 1, k + m + i + 1, k + m + i)]
        k += 2 * m
    return np.concatenate(V), np.array(F), np.concatenate(S)


def leaf(r, kind=0, seg=9):
    """An oak, a beech or a willow leaf that has dried and curled."""
    t = np.linspace(0, 1, seg)
    w = [
        np.sin(t * math.pi) ** 0.8 * (0.36 + 0.13 * np.cos(t * 22)),
        np.sin(t * math.pi) ** 0.75 * 0.3,
        np.sin(t * math.pi) ** 0.9 * 0.12,
    ][kind]
    c1, c2 = r.uniform(-1.3, 1.6), r.uniform(-0.2, 1.6)
    V, S = [], []
    for u in (-1, -0.5, 0, 0.5, 1):
        x = t - 0.5
        y = u * w
        V.append(np.stack([x, y, 0.5 * c1 * x * x + c2 * y * y * 1.8 + 0.02 * np.abs(np.sin(t * 28)) * abs(u)], 1))
        S.append(np.full(seg, 0.25 + 0.5 * abs(u)) + 0.25 * r.random(seg))
    F = [
        q
        for j in range(4)
        for i in range(seg - 1)
        for a in [j * seg + i]
        for q in ((a, a + 1, a + seg), (a + 1, a + seg + 1, a + seg))
    ]
    return np.concatenate(V), np.array(F), np.clip(np.concatenate(S), 0, 1)


def tube(pts, rad, side=6):
    pts = np.asarray(pts, float)
    n = len(pts)
    d = np.gradient(pts, axis=0)
    d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
    up = np.array([0, 0, 1.0]) if abs(d[0][2]) < 0.9 else np.array([1.0, 0, 0])
    V = []
    for i in range(n):
        a = np.cross(d[i], up)
        a /= np.linalg.norm(a) + 1e-9
        b = np.cross(d[i], a)
        q = np.arange(side) / side * TAU
        V.append(pts[i] + (np.cos(q)[:, None] * a + np.sin(q)[:, None] * b) * rad[i])
    F = [
        q
        for i in range(n - 1)
        for j in range(side)
        for a, b in [(i * side + j, i * side + (j + 1) % side)]
        for q in ((a, b, a + side), (b, b + side, a + side))
    ]
    return np.concatenate(V), np.array(F)


def twig(r, n=7):
    p = np.zeros((n, 3))
    p[:, 0] = np.linspace(-0.5, 0.5, n)
    p[:, 1] = np.cumsum(r.normal(0, 0.035, n))
    p[:, 2] = np.cumsum(r.normal(0, 0.015, n))
    v, f = tube(p, np.linspace(0.018, 0.006, n) * r.uniform(0.8, 1.2, n))
    return v, f, r.random(len(v)) * 0.5 + 0.25


def bone(r):
    n = 15
    t = np.linspace(-0.5, 0.5, n)
    p = np.stack([t, 0.05 * np.sin(t * 3 + r.uniform(0, 3)), t * 0], 1)
    rad = 0.032 + 0.034 * np.exp(-(((np.abs(t) - 0.46) / 0.055) ** 2))
    v, f = tube(p, rad, 10)
    e = np.abs(v[:, 0]) > 0.4
    v[e, 1] *= 1.7
    v[e, 1] += np.sign(v[e, 1]) * 0.012
    return v, f, np.clip(0.5 + v[:, 2] * 8, 0, 1)


def shard(r):
    v, f, s = pebble(r, 1)
    return v * np.array([1, r.uniform(0.25, 0.5), 0.22]), f, s


class Stage:
    def __init__(s, F, samples=48, ao=0.35):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        s.F = F
        c = s.c = bpy.context.scene
        c.render.engine = 'CYCLES'
        c.cycles.device = 'CPU'
        c.cycles.samples = samples
        c.cycles.use_adaptive_sampling = False
        c.cycles.use_denoising = False
        c.cycles.max_bounces = 0
        c.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
        c.cycles.filter_width = 1.2
        c.render.resolution_x = c.render.resolution_y = F.R
        c.render.resolution_percentage = 100
        w = bpy.data.worlds.new('w')
        c.world = w
        w.light_settings.distance = ao
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = F.T
        cam.location = (F.T / 2, F.T / 2, 10)
        cam.data.clip_end = 30
        c.collection.objects.link(cam)
        c.camera = cam
        v = bpy.context.view_layer
        v.use_pass_diffuse_color = v.use_pass_normal = v.use_pass_z = v.use_pass_ambient_occlusion = True
        v.aovs.add().name = 'rough'
        v.aovs['rough'].type = 'VALUE'

    def material(s, name, images=None):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        t = m.node_tree
        N, L = t.nodes, t.links
        N.clear()
        b = N.new('ShaderNodeBsdfPrincipled')
        o = N.new('ShaderNodeOutputMaterial')
        a = N.new('ShaderNodeOutputAOV')
        a.aov_name = 'rough'
        L.new(b.outputs[0], o.inputs[0])
        b.inputs['Specular IOR Level'].default_value = 0
        if images:
            for k, im in images.items():
                g = bpy.data.images.new(name + k, s.F.R, s.F.R, float_buffer=True, is_data=True)
                q = np.ones((s.F.R, s.F.R, 4), np.float32)
                q[..., :3] = im if im.ndim == 3 else im[..., None]
                g.pixels.foreach_set(q.ravel())
                n = N.new('ShaderNodeTexImage')
                n.image = g
                n.extension = 'REPEAT'
                n.interpolation = 'Linear'
                if k == 'col':
                    L.new(n.outputs[0], b.inputs['Base Color'])
                else:
                    L.new(n.outputs[0], a.inputs['Value'])
        else:
            n = N.new('ShaderNodeVertexColor')
            n.layer_name = 'Col'
            L.new(n.outputs[0], b.inputs['Base Color'])
            L.new(n.outputs[1], a.inputs['Value'])
        return m

    def mesh(s, name, v, f, mat, col=None, uv=None, smooth=True):
        m = bpy.data.meshes.new(name)
        v = np.asarray(v, np.float32)
        f = np.asarray(f, np.int32)
        k = f.shape[1]
        m.vertices.add(len(v))
        m.vertices.foreach_set('co', v.ravel())
        m.loops.add(f.size)
        m.loops.foreach_set('vertex_index', f.ravel())
        m.polygons.add(len(f))
        m.polygons.foreach_set('loop_start', np.arange(len(f), dtype=np.int32) * k)
        if smooth:
            m.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
        if col is not None:
            a = m.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            a.data.foreach_set('color', np.asarray(col, np.float32).ravel())
        if uv is not None:
            u = m.uv_layers.new(name='uv')
            u.data.foreach_set('uv', np.asarray(uv, np.float32)[f.ravel()].ravel())
        m.update(calc_edges=True)
        o = bpy.data.objects.new(name, m)
        m.materials.append(mat)
        s.c.collection.objects.link(o)
        return o

    def ground(s, height, col, rough, step_=1):
        """The bare ground. Heights are in metres."""
        F = s.F
        R = F.R // step_
        pad = max(2, int(0.5 / F.T * R))
        i = np.arange(-pad, R + pad + 1)
        h = height[::step_, ::step_] if step_ > 1 else height
        q = (i + 0.5 * 1) / R * F.T
        x, y = np.meshgrid(q, q)
        z = h[np.ix_(i % R, i % R)]
        n = len(i)
        v = np.stack([x, y, z], -1).reshape(-1, 3)
        a = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)).ravel()
        s.height = height
        s.mesh(
            'ground',
            v,
            np.stack([a, a + 1, a + n + 1, a + n], 1),
            s.material('ground', dict(col=np.clip(col, 0, 1), rgh=np.clip(rough, 0, 1))),
            uv=v[:, :2] / F.T,
        )

    def strew(
        s,
        name,
        kinds,
        p,
        size,
        colors,
        rough=0.9,
        sink=0.0,
        tilt=0.35,
        flat=False,
        shade=(0.6, 1.15),
        vary=0.18,
        up=0,
        jitter=0.0,
    ):
        """Puts a copy of one of `kinds` at every place in p. Copies near an edge appear at the far edge too."""
        F, r = s.F, s.F.rng
        n = len(p)
        kind = r.integers(len(kinds), size=n)
        size = np.broadcast_to(size, n) if np.ndim(size) else np.full(n, size)
        colors = np.atleast_2d(colors)
        ci = r.integers(len(colors), size=n)
        w = r.random(n)[:, None]
        base = (colors[ci] * (1 - w * 0.5) + colors[r.integers(len(colors), size=n)] * w * 0.5) * np.exp(
            r.normal(0, vary, n)
        )[:, None]
        yaw = r.uniform(0, TAU, n)
        ta = r.uniform(0, TAU, n)
        tl = np.abs(r.normal(0, tilt, n))
        z = F.at(s.height, p) + size * up - size * sink + r.random(n) * jitter
        if flat:
            e = 0.03
            gx = (F.at(s.height, (p + [e, 0]) % F.T) - F.at(s.height, (p - [e, 0]) % F.T)) / (2 * e)
            gy = (F.at(s.height, (p + [0, e]) % F.T) - F.at(s.height, (p - [0, e]) % F.T)) / (2 * e)
        ca, sa = np.cos(yaw), np.sin(yaw)
        Rz = np.zeros((n, 3, 3))
        Rz[:, 0, 0] = ca
        Rz[:, 0, 1] = -sa
        Rz[:, 1, 0] = sa
        Rz[:, 1, 1] = ca
        Rz[:, 2, 2] = 1
        ax = np.stack([np.cos(ta), np.sin(ta), 0 * ta], 1)
        K = np.zeros((n, 3, 3))
        K[:, 0, 2] = ax[:, 1]
        K[:, 1, 2] = -ax[:, 0]
        K[:, 2, 0] = -ax[:, 1]
        K[:, 2, 1] = ax[:, 0]
        M = np.eye(3) + np.sin(tl)[:, None, None] * K + (1 - np.cos(tl))[:, None, None] * (K @ K)
        M = M @ Rz
        if flat:
            G = np.tile(np.eye(3), (n, 1, 1))
            G[:, 2, 0] = np.clip(gx, -1, 1)
            G[:, 2, 1] = np.clip(gy, -1, 1)
            M = G @ M
        V, Fc, Cc = [], [], []
        at = 0
        for k, (kv, kf, ks) in enumerate(kinds):
            i = np.flatnonzero(kind == k)
            reach = float(np.abs(kv).max()) * 1.2
            for ox in (-F.T, 0, F.T):
                for oy in (-F.T, 0, F.T):
                    q = p[i] + [ox, oy]
                    m = reach * size[i]
                    j = i[(q[:, 0] > -m) & (q[:, 0] < F.T + m) & (q[:, 1] > -m) & (q[:, 1] < F.T + m)]
                    if not len(j):
                        continue
                    v = np.einsum('nij,vj->nvi', M[j], kv) * size[j][:, None, None]
                    v[..., 0] += (p[j, 0] + ox)[:, None]
                    v[..., 1] += (p[j, 1] + oy)[:, None]
                    v[..., 2] += z[j][:, None]
                    c = np.ones((len(j), len(kv), 4))
                    c[..., :3] = base[j][:, None] * (shade[0] + (shade[1] - shade[0]) * ks)[None, :, None]
                    c[..., 3] = rough
                    V.append(v.reshape(-1, 3))
                    Cc.append(c.reshape(-1, 4))
                    Fc.append((kf[None] + (at + np.arange(len(j)) * len(kv))[:, None, None]).reshape(-1, 3))
                    at += len(j) * len(kv)
        if 'strewn' not in bpy.data.materials:
            s.material('strewn')
        s.mesh(
            name, np.concatenate(V), np.concatenate(Fc), bpy.data.materials['strewn'], np.clip(np.concatenate(Cc), 0, 1)
        )

    def shoot(s):
        """What every pixel is: colour, normal, height, roughness, open sky. Rows run with y, as they do in a Field."""
        import OpenEXR

        f = os.path.join(tempfile.mkdtemp(), 'o.exr')
        im = s.c.render.image_settings
        if hasattr(im, 'media_type'):
            im.media_type = 'MULTI_LAYER_IMAGE'
        im.file_format = 'OPEN_EXR_MULTILAYER'
        im.color_depth = '32'
        im.use_exr_interleave = True
        s.c.render.filepath = f
        s.c.render.use_file_extension = False
        bpy.ops.render.render(write_still=True)
        ch = {k: v.pixels[::-1] for k, v in OpenEXR.File(f, separate_channels=True).channels().items()}
        os.remove(f)
        s.names = list(ch)
        g = lambda *names: next(ch[k] for k in ch if any(k.endswith(n) for n in names))
        rgb = lambda n: np.stack([g(n + '.R', n + '.X'), g(n + '.G', n + '.Y'), g(n + '.B', n + '.Z')], -1)
        return dict(
            col=rgb('Diffuse Color') if any('Diffuse Color' in k for k in ch) else rgb('DiffCol'),
            nrm=rgb('Normal'),
            z=10 - g('Depth.Z', 'Depth.V', 'Z.Z', 'Z.V'),
            ao=g('Ambient Occlusion.R', 'AO.R'),
            rough=g('rough.V', 'rough.X', 'rough.R'),
            a=g('Combined.A'),
        )
