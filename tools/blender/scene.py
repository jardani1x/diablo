"""A place out of the game, photographed with Cycles: true light through true air.
node tools/qa/scene.mjs <url> grave.scene grave barbarian          the place, taken out of the running game
python scene.py grave.scene out.png [--px 2100 900] [--samples 96] [--at u h dist] [--fov deg]"""

import sys, os, json, math, struct

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from lib import *
from plants import noise3, unit, Vector
from stills import KIND, Y, picture, sheets, stuff
from mathutils import Matrix


def load(f):
    b = open(f, 'rb').read()
    n, o = struct.unpack_from('<II', b)
    h = json.loads(b[8 : 8 + n])
    g = lambda r, t, w: np.frombuffer(b, t, r[1] // 4, o + r[0]).reshape(-1, w)
    return h, g


def leafy(sp):
    """Leaves, twigs and grass on cards: cut out by their picture, and light comes through them."""
    m = bpy.data.materials.new('leaf')
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.clear()
    out, b, t, mx, tr, c, i, u, v = [
        N.new('ShaderNode' + k)
        for k in (
            'OutputMaterial',
            'BsdfDiffuse',
            'BsdfTranslucent',
            'MixShader',
            'BsdfTransparent',
            'Attribute',
            'TexImage',
            'UVMap',
            'VectorMath',
        )
    ]
    c.attribute_name = 'col'
    i.image = sp
    u.uv_map = 'uv'
    L.new(u.outputs[0], i.inputs[0])
    v.operation = 'MULTIPLY'
    g = N.new('ShaderNodeGamma')
    g.inputs[1].default_value = 2.2
    L.new(i.outputs[0], g.inputs[0])
    w = N.new('ShaderNodeVectorMath')
    w.operation = 'MULTIPLY'
    w.inputs[1].default_value = [4.4] * 3
    L.new(g.outputs[0], v.inputs[0])
    L.new(c.outputs[0], v.inputs[1])
    L.new(v.outputs[0], w.inputs[0])
    [L.new(w.outputs[0], q.inputs[0]) for q in (b, t)]
    a = N.new('ShaderNodeMixShader')
    a.inputs[0].default_value = 0.35
    L.new(b.outputs[0], a.inputs[1])
    L.new(t.outputs[0], a.inputs[2])
    s = N.new('ShaderNodeMath')
    s.operation = 'GREATER_THAN'
    s.inputs[1].default_value = 0.4
    L.new(i.outputs[1], s.inputs[0])
    L.new(s.outputs[0], mx.inputs[0])
    L.new(tr.outputs[0], mx.inputs[1])
    L.new(a.outputs[0], mx.inputs[2])
    L.new(mx.outputs[0], out.inputs[0])
    return m


FLIP = -1


def person(n):
    """Somebody from tools/blender/people, in the pictures they wear in the game."""
    from PIL import Image

    A, B = (
        np.asarray(Image.open(f'{ROOT}/public/tex/who/{n}{e}.webp').convert('RGBA')).astype(np.float32) / 255
        for e in ('', '_n')
    )
    u = B[..., 2]
    B = np.dstack([B[..., 0], B[..., 1], np.ones_like(u), np.ones_like(u)])
    C = np.dstack([np.where(u > 0.5, (1 - u) * 2, u * 2), u > 0.5, u * 0, u * 0 + 1])
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.clear()
    q = lambda k: N.new('ShaderNode' + k)
    o, b, uv, nm, sp, em, mx, g = (
        q('OutputMaterial'),
        q('BsdfPrincipled'),
        q('UVMap'),
        q('NormalMap'),
        q('SeparateColor'),
        q('Attribute'),
        q('SeparateColor'),
        q('Gamma'),
    )
    uv.uv_map = 'uv'
    nm.uv_map = 'uv'
    nm.inputs[0].default_value = 0.7
    g.inputs[1].default_value = 2.2

    def tex(k, im):
        t = q('TexImage')
        t.image = picture(n + k, im)
        L.new(uv.outputs[0], t.inputs[0])
        return t

    a, d, c = tex('a', A), tex('b', B), tex('c', C)
    L.new(a.outputs[0], g.inputs[0])
    L.new(g.outputs[0], b.inputs['Base Color'])
    L.new(a.outputs[1], b.inputs['Alpha'])
    L.new(d.outputs[0], nm.inputs[1])
    L.new(nm.outputs[0], b.inputs['Normal'])
    L.new(c.outputs[0], sp.inputs[0])
    L.new(sp.outputs[0], b.inputs['Roughness'])
    L.new(sp.outputs[1], b.inputs['Metallic'])
    em.attribute_name = 'par'
    L.new(em.outputs[0], mx.inputs[0])
    L.new(mx.outputs[2], b.inputs['Emission Strength'])
    e = q('Attribute')
    e.attribute_name = 'col'
    L.new(e.outputs[0], b.inputs['Emission Color'])
    L.new(b.outputs[0], o.inputs[0])
    return m


def soil():
    """The ground: heather and dirt, one giving way to the other, bare where feet and spades have been."""
    from PIL import Image

    m = bpy.data.materials.new('soil')
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.clear()
    q = lambda k: N.new('ShaderNode' + k)
    out, b, u = q('OutputMaterial'), q('BsdfPrincipled'), q('UVMap')
    u.uv_map = 'uv'
    at = q('Attribute')
    at.attribute_name = 'bare'
    col, rgh, hgt = [], [], []
    for n, k in (('heath', 3.2), ('dirt', 2.6)):
        A, B = (
            np.asarray(Image.open(f'{ROOT}/public/tex/{n}{e}.webp').convert('RGBA')).astype(np.float32) / 255
            for e in ('', '_n')
        )
        mp = q('Mapping')
        mp.inputs['Scale'].default_value = [1 / k] * 3
        L.new(u.outputs[0], mp.inputs[0])
        I = []
        for e, im in (('a', A), ('b', B)):
            t = q('TexImage')
            t.image = picture(n + e, im)
            L.new(mp.outputs[0], t.inputs[0])
            I.append(t)
        g = q('Gamma')
        g.inputs[1].default_value = 2.2
        L.new(I[0].outputs[0], g.inputs[0])
        s = q('SeparateColor')
        L.new(I[1].outputs[0], s.inputs[0])
        col.append(g.outputs[0])
        rgh.append(s.outputs[2])
        hgt.append(I[0].outputs[1])

    def mixed(a, kind='RGBA'):
        x = q('Mix')
        x.data_type = kind
        i = [
            j
            for j, p in enumerate(x.inputs)
            if p.type == {'RGBA': 'RGBA', 'FLOAT': 'VALUE'}[kind] and p.name in 'AB' and p.enabled
        ]
        L.new(at.outputs[2], x.inputs[0])
        L.new(a[0], x.inputs[i[0]])
        L.new(a[1], x.inputs[i[1]])
        return next(p for p in x.outputs if p.enabled)

    L.new(mixed(col), b.inputs['Base Color'])
    L.new(mixed(rgh, 'FLOAT'), b.inputs['Roughness'])
    bu = q('Bump')
    bu.inputs['Distance'].default_value = 0.05
    bu.inputs['Strength'].default_value = 0.9
    L.new(mixed(hgt, 'FLOAT'), bu.inputs['Height'])
    L.new(bu.outputs[0], b.inputs['Normal'])
    b.inputs['Specular IOR Level'].default_value = 0.3
    L.new(b.outputs[0], out.inputs[0])
    return m


def mesh(name, v, f, n=None, mats=(), slot=None, smooth=True, **at):
    m = bpy.data.meshes.new(name)
    m.vertices.add(len(v))
    m.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    m.loops.add(f.size)
    m.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
    m.polygons.add(len(f))
    m.polygons.foreach_set('loop_start', np.arange(len(f), dtype=np.int32) * 3)
    m.polygons.foreach_set('use_smooth', np.full(len(f), smooth))
    [m.materials.append(q) for q in mats]
    if slot is not None:
        m.polygons.foreach_set('material_index', slot.astype(np.int32))
    if 'uv' in at:
        u = m.uv_layers.new(name='uv')
        u.data.foreach_set('uv', np.asarray(at.pop('uv'), np.float32)[f.ravel()].ravel())
    for k, a in at.items():
        q = m.attributes.new(k, 'FLOAT_COLOR' if a.ndim == 2 else 'FLOAT', 'POINT')
        q.data.foreach_set('color' if a.ndim == 2 else 'value', a.astype(np.float32).ravel())
    m.update(calc_edges=True)
    if n is not None:
        m.normals_split_custom_set_from_vertices(n.tolist())
    return m


def glow(name, rgb, k):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.clear()
    o, e = N.new('ShaderNodeOutputMaterial'), N.new('ShaderNodeEmission')
    e.inputs[0].default_value = (*rgb, 1)
    e.inputs[1].default_value = k
    L.new(e.outputs[0], o.inputs[0])
    return m


def heaven(w):
    """A moonlit sky: torn cloud, thin stars, paler at the rim of the land."""
    w.use_nodes = True
    N, L = w.node_tree.nodes, w.node_tree.links
    q = lambda k: N.new('ShaderNode' + k)
    b = N['Background']
    tc, mp, n1, r1, sx, r2, mx, st, r3, ad = (
        q('TexCoord'),
        q('Mapping'),
        q('TexNoise'),
        q('ValToRGB'),
        q('SeparateXYZ'),
        q('ValToRGB'),
        q('Mix'),
        q('TexVoronoi'),
        q('ValToRGB'),
        q('Mix'),
    )
    L.new(tc.outputs[0], mp.inputs[0])
    mp.inputs['Scale'].default_value = (1.2, 1.2, 4.2)
    L.new(mp.outputs[0], n1.inputs[0])
    n1.inputs['Scale'].default_value = 1.7
    n1.inputs['Detail'].default_value = 9
    n1.inputs['Roughness'].default_value = 0.58
    n1.inputs['Distortion'].default_value = 0.35
    L.new(n1.outputs[0], r1.inputs[0])
    e = r1.color_ramp.elements
    e[0].position, e[1].position = 0.42, 0.72
    e[0].color, e[1].color = (0, 0, 0, 1), (1, 1, 1, 1)
    L.new(tc.outputs[0], sx.inputs[0])
    L.new(sx.outputs[2], r2.inputs[0])
    e = r2.color_ramp.elements
    e[0].position, e[1].position = 0.0, 0.42
    e[0].color, e[1].color = (0.040, 0.056, 0.088, 1), (0.006, 0.010, 0.022, 1)
    L.new(tc.outputs[0], st.inputs[0])
    st.inputs['Scale'].default_value = 150
    L.new(st.outputs[0], r3.inputs[0])
    e = r3.color_ramp.elements
    e[0].position, e[1].position = 0.02, 0.05
    e[0].color, e[1].color = (0.5, 0.55, 0.7, 1), (0, 0, 0, 1)
    ad.data_type = 'RGBA'
    ad.blend_type = 'ADD'
    ad.inputs[0].default_value = 1
    L.new(r2.outputs[0], ad.inputs[6])
    L.new(r3.outputs[0], ad.inputs[7])
    mx.data_type = 'RGBA'
    L.new(r1.outputs[0], mx.inputs[0])
    L.new(ad.outputs[2], mx.inputs[6])
    mx.inputs[7].default_value = (0.034, 0.040, 0.054, 1)
    L.new(mx.outputs[2], b.inputs[0])
    b.inputs[1].default_value = 1.05


def shoot(f, out, px, samples, eye=None, look=None, fov=None, air=0.007):
    from PIL import Image

    h, g = load(f)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    c = bpy.context.scene
    S = sheets()
    mats = {}
    sp = np.asarray(Image.open(f'{ROOT}/public/tex/sprigs.webp').convert('RGBA')).astype(np.float32) / 255
    leaf = leafy(picture('sprigs', sp))
    lin = lambda q: np.where(q < 0.04045, q / 12.92, ((q + 0.055) / 1.055) ** 2.4)

    def mat(k):
        mats[k] = mats.get(k) or (leaf if k >= 16 else stuff(k, S))
        return mats[k]

    P, T, at0, grave = [], [], 0, np.array([36.0, 0, 36.0])
    M = []
    for q in h['geos']:
        v, n, i = g(q['pos'], np.float32, 3), g(q['nor'], np.float32, 3), g(q['idx'], np.uint32, 3)
        if q['mat'] == 'ground':
            P.append(v)
            T.append(i + at0)
            at0 += len(v)
            M.append(None)
            continue
        if q.get('who'):
            M.append(
                mesh(
                    'who',
                    Y(v),
                    i,
                    Y(n).astype(float),
                    [person(q['who'])],
                    col=np.c_[lin(g(q['col'], np.float32, 4)[:, :3]), np.ones(len(v))],
                    par=g(q['par'], np.float32, 4),
                    uv=g(q['uv'], np.float32, 2) * [1, FLIP] + [0, FLIP < 0],
                )
            )
            continue
        col, par, kind = (
            g(q['col'], np.float32, 4),
            g(q['par'], np.float32, 4),
            g(q['kind'], np.float32, 1)[:, 0].astype(int),
        )
        card = (kind > 15) & (kind < 32)
        kind = np.where(card, kind, kind & 31)
        fk = np.sort(kind[i], 1)[:, 1]
        slot = np.where(fk > 15, 16, fk)
        ks = np.unique(slot)
        j = kind - 16
        uv = np.stack([(j % 4 + par[:, 1]) / 4, 1 - (j // 4 + par[:, 3]) / 2], 1)
        par = par.copy()
        par[card] = [0.8, 0, 0, 0]
        M.append(
            mesh(
                'g',
                Y(v),
                i,
                Y(n).astype(float),
                [mat(int(k)) for k in ks],
                np.searchsorted(ks, slot),
                col=np.c_[lin(col[:, :3]), np.ones(len(v))],
                par=par,
                uv=uv,
            )
        )
    # finer ground, with the lie of the land kept and lumps added
    from scipy.interpolate import LinearNDInterpolator

    V, _ = np.concatenate(P), 0
    E = np.array(h['eye'])
    step_ = 0.06
    near = np.hypot(V[:, 0] - 36, V[:, 2] - 36) < 24
    k, i_ = np.unique(np.round(V[:, [0, 2]]).astype(int), axis=0, return_index=True)
    W = V[i_]
    X, Z = W[:, 0].min(), W[:, 2].min()
    w, d = int(W[:, 0].max() - X) + 1, int(W[:, 2].max() - Z) + 1
    H = np.zeros((d, w))
    H[(W[:, 2] - Z).round().astype(int), (W[:, 0] - X).round().astype(int)] = W[:, 1]
    from scipy.ndimage import map_coordinates

    gx, gz = np.arange(X, W[:, 0].max(), step_), np.arange(Z, W[:, 2].max(), step_)
    GX, GZ = np.meshgrid(gx, gz)
    p = np.stack([GX.ravel(), GX.ravel() * 0, GZ.ravel()], 1)
    y = map_coordinates(H, [p[:, 2] - Z, p[:, 0] - X], order=1)
    r = np.hypot(p[:, 0] - 36, p[:, 2] - 36)
    nz = noise3(p * 1.1, 1, 1) * 0.5 + noise3(p * 3.7, 1, 2) * 0.3 + noise3(p * 9.0, 1, 3) * 0.14
    y += nz * 0.05
    bare = np.clip(1.25 - (r - 1.2) / 2.6 + nz * 1.1, 0, 1)
    bare = np.maximum(bare, np.clip(noise3(p * 0.35, 1, 5) * 2.4 - 0.5, 0, 1))
    p[:, 1] = y
    nx, nn = len(gx), len(gz)
    a = (np.arange(nn - 1)[:, None] * nx + np.arange(nx - 1)).ravel()
    mid = p[a]
    dd = mid - E
    keep = (dd @ np.array(h['dir'])) > -1
    a = a[keep]
    F = np.concatenate([np.stack([a, a + nx, a + 1], 1), np.stack([a + 1, a + nx, a + nx + 1], 1)])
    o = bpy.data.objects.new('ground', mesh('ground', Y(p), F, None, [soil()], uv=p[:, [0, 2]], bare=bare))
    c.collection.objects.link(o)
    B = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.0]])
    Bi = np.linalg.inv(B)
    for gi, *e in h['things']:
        if M[gi] is None:
            continue
        o = bpy.data.objects.new('t', M[gi])
        o.matrix_world = Matrix((B @ np.array(e).reshape(4, 4).T @ Bi).tolist())
        c.collection.objects.link(o)
    # light: the grave, the candles, the moon
    fire = glow('flame', (1.0, 0.46, 0.12), 26.0)
    sun = glow('sun', (1.0, 0.52, 0.16), 60.0)
    vv, ff = ico(2)
    ff = np.asarray(ff)

    def bead(x, y_, z, r, m, tall=1.0):
        q = bpy.data.objects.new('b', mesh('b', vv * r * [1, 1, tall], ff, None, [m]))
        q.location = (x, -z, y_)
        c.collection.objects.link(q)

    def lamp(kind, x, y_, z, watt, rgb, size):
        l = bpy.data.lights.new('l', kind)
        l.energy = watt
        l.color = rgb
        (setattr(l, 'shadow_soft_size', size) if kind != 'SUN' else setattr(l, 'angle', size))
        q = bpy.data.objects.new('l', l)
        q.location = (x, -z, y_)
        c.collection.objects.link(q)
        return q

    for x, y_, z, s, big in h['flames']:
        bead(x, y_ + s * (0.3 if big else 0.16), z, s * (0.16 if big else 0.07), fire, 2.6 if big else 3.0)
        lamp('POINT', x, y_ + s * 0.4, z, 26 * s if big else 7 * s, (1.0, 0.5, 0.18), 0.05)
    bead(36, 0.06, 36, 0.34, sun, 0.4)
    lamp('POINT', 36, 0.5, 36, 420, (1.0, 0.56, 0.2), 0.3)
    for k, (dx, dy, wide) in enumerate(
        ((-0.34, 0.2, 22), (0.02, 0.1, 13), (0.3, 0.12, 19), (0.62, 0.3, 11), (-0.75, 0.3, 9))
    ):
        up = lamp('SPOT', 36, 0.22, 36, 15000, (1.0, 0.5, 0.15), 0.05)
        up.data.spot_size = math.radians(wide)
        up.data.spot_blend = 0.35
        u = np.array([0.707, 0.707, 0])
        up.rotation_euler = Vector((u * dx + [-dy * 0.5, dy * 0.5, 1]).tolist()).to_track_quat('-Z', 'Y').to_euler()
    m = lamp('SUN', 0, 0, 0, 0.55, (0.5, 0.66, 1.0), 0.02)
    m.rotation_euler = Vector((0.62, -0.35, -0.5)).to_track_quat('-Z', 'Y').to_euler()
    c.world = bpy.data.worlds.new('w')
    heaven(c.world)
    if air:  # thin ground mist in a box round the place
        bpy.ops.mesh.primitive_cube_add(size=1, location=(36, -36, 6))
        q = bpy.context.object
        q.scale = (70, 70, 13)
        a = bpy.data.materials.new('air')
        a.use_nodes = True
        N, L = a.node_tree.nodes, a.node_tree.links
        N.clear()
        o, s, t, r, x = [
            N.new('ShaderNode' + k)
            for k in ('OutputMaterial', 'VolumeScatter', 'NewGeometry', 'SeparateXYZ', 'MapRange')
        ]
        L.new(t.outputs['Position'], r.inputs[0])
        L.new(r.outputs[2], x.inputs[0])
        x.inputs[1].default_value = 0
        x.inputs[2].default_value = 5
        x.inputs[3].default_value = air * 2.6
        x.inputs[4].default_value = air * 0.7
        L.new(x.outputs[0], s.inputs['Density'])
        s.inputs['Anisotropy'].default_value = 0.35
        s.inputs[0].default_value = (0.8, 0.87, 1, 1)
        L.new(s.outputs[0], o.inputs['Volume'])
        q.data.materials.append(a)
    eye = np.array(eye if eye is not None else h['eye'])
    d = np.array(look) - eye if look is not None else np.array(h['dir'])
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.location = Y(eye)
    cam.rotation_euler = Vector(Y(d)).to_track_quat('-Z', 'Y').to_euler()
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle = math.radians(fov or h['fov'])
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = float(np.linalg.norm(eye - [36, 0.8, 36]))
    cam.data.dof.aperture_fstop = 8
    c.collection.objects.link(cam)
    c.camera = cam
    c.render.engine = 'CYCLES'
    y = c.cycles
    y.device = 'CPU'
    y.samples = samples
    y.use_adaptive_sampling = True
    y.adaptive_threshold = 0.03
    y.use_denoising = True
    y.max_bounces = 6
    y.transparent_max_bounces = 24
    y.volume_bounces = 0
    y.sample_clamp_indirect = 4
    y.volume_step_rate = 2
    c.render.resolution_x, c.render.resolution_y = px
    c.render.resolution_percentage = 100
    c.view_settings.view_transform = 'AgX'
    c.view_settings.look = 'AgX - Medium High Contrast'
    c.view_settings.exposure = 0.9
    i = c.render.image_settings
    i.file_format = 'PNG'
    i.color_mode = 'RGB'
    c.render.filepath = os.path.abspath(out)
    bpy.ops.render.render(write_still=True)
    print('done', len(h['things']), 'things')


if __name__ == '__main__':
    A = sys.argv[1:]
    opt = lambda k, n, d: [float(x) for x in A[A.index(k) + 1 : A.index(k) + 1 + n]] if k in A else d
    shoot(
        A[0],
        A[1],
        [int(x) for x in opt('--px', 2, [2100, 900])],
        int(opt('--samples', 1, [96])[0]),
        opt('--eye', 3, None),
        opt('--look', 3, None),
        (opt('--fov', 1, None) or [None])[0],
        opt('--air', 1, [0.007])[0],
    )
