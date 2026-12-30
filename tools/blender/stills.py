"""Portraits, taken with Cycles: skin that lets light in, a real weave, and hair laid strand by strand along the sculpted locks.
npx tsx tools/sculpt/bust.ts <folder>            the fine meshes
python stills.py <folder> [names...] [--px 440] [--samples 96]     writes <folder>/<name>.png, with nothing behind
python stills.py <folder> --sheet                                  puts them on public/ui/faces.webp"""

import sys, os, json, math, struct

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from lib import *
from plants import noise3, unit, Vector

KIND = 'plain metal mail leather cloth skin hair fur wood bone stone bark foliage iron thatch masonry'.split()
SIZE = [1.0, 0.8, 0.3, 0.62, 0.42, 0.5, 0.42, 0.5, 1.25, 0.7, 1.9, 1.1, 0.95, 0.8, 1.1, 2.4]
DEEP = dict(
    metal=0.25,
    mail=1.0,
    leather=0.8,
    cloth=0.7,
    skin=0.75,
    fur=0.6,
    hair=0.5,
    bone=0.7,
    wood=1.0,
    foliage=1.0,
    iron=0.8,
    plain=0.3,
)
FINE = dict(
    cloth=0.2, leather=0.4, skin=0.5, metal=0.6, bone=0.6, mail=0.42
)  # nearer than the game ever comes, so the pattern is laid finer


def load(f):
    b = open(f, 'rb').read()
    n = struct.unpack_from('<I', b)[0]
    h = json.loads(b[4 : 4 + n])
    o = 4 + n
    v = h['v']

    def take(t, k, w):
        nonlocal o
        a = np.frombuffer(b, t, v * w if k else h['i'], o)
        o += a.nbytes
        return a.reshape(-1, w) if w > 1 else a

    return (
        h,
        take(np.float32, 1, 3),
        take(np.float32, 1, 3),
        take(np.uint8, 1, 4),
        take(np.uint8, 1, 4),
        take(np.uint8, 1, 1),
        take(np.uint32, 0, 1).reshape(-1, 3),
    )


Y = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)  # the game's up is y


def picture(name, im, data=False):
    g = bpy.data.images.new(name, im.shape[1], im.shape[0], alpha=True, float_buffer=True, is_data=True)
    g.alpha_mode = 'CHANNEL_PACKED'
    g.pixels.foreach_set(im[::-1].astype(np.float32).ravel())
    g.pack() if False else None
    return g


def sheets():
    from PIL import Image

    a, b = (
        np.asarray(Image.open(f'{ROOT}/public/tex/{f}.webp').convert('RGBA')).astype(np.float32) / 255
        for f in ('stuff', 'stuff_n')
    )
    R = a.shape[0] // 4
    return [
        (a[y * R : y * R + R, x * R : x * R + R], b[y * R : y * R + R, x * R : x * R + R])
        for y in range(4)
        for x in range(4)
    ]


def stuff(k, S):
    """One material to a kind. Colour, gloss and metal come from the paint on the mesh, the fine grain from the photographed stuffs."""
    n = KIND[k]
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    T = m.node_tree
    N, L = T.nodes, T.links
    N.clear()
    new = lambda t, **a: (lambda q: [setattr(q, i, j) for i, j in a.items()] and q or q)(N.new(t))
    out, b = new('ShaderNodeOutputMaterial'), new('ShaderNodeBsdfPrincipled')
    L.new(b.outputs[0], out.inputs[0])
    col, par, tc, mp = (
        new('ShaderNodeAttribute', attribute_name='col'),
        new('ShaderNodeAttribute', attribute_name='par'),
        new('ShaderNodeTexCoord'),
        new('ShaderNodeMapping'),
    )
    L.new(tc.outputs['Object'], mp.inputs[0])
    mp.inputs['Scale'].default_value = [1 / (SIZE[k] * FINE.get(n, 1.0))] * 3
    if n in ('wood', 'bark', 'hair', 'fur'):
        pass
    A = new('ShaderNodeTexImage', projection='BOX', projection_blend=0.3)
    A.image = picture(n + 'A', S[k][0])
    L.new(mp.outputs[0], A.inputs[0])
    B = new('ShaderNodeTexImage', projection='BOX', projection_blend=0.3)
    B.image = picture(n + 'B', S[k][1])
    L.new(mp.outputs[0], B.inputs[0])

    def op(t, x, y, z=None, node='ShaderNodeMath'):
        q = new(node, operation=t)
        for i, v in enumerate((x, y, z)):
            if v is None:
                continue
            if hasattr(v, 'links') or hasattr(v, 'is_linked'):
                L.new(v, q.inputs[i])
            else:
                q.inputs[i].default_value = v if node == 'ShaderNodeMath' else [v] * 3
        return q.outputs[0]

    lin = new('ShaderNodeGamma')
    L.new(A.outputs[0], lin.inputs[0])
    lin.inputs[1].default_value = 2.2
    tint = op('MULTIPLY', lin.outputs[0], 4.0, node='ShaderNodeVectorMath')
    c = op('MULTIPLY', col.outputs[0], tint, node='ShaderNodeVectorMath')
    sp = new('ShaderNodeSeparateColor')
    L.new(par.outputs[0], sp.inputs[0])
    sb = new('ShaderNodeSeparateColor')
    L.new(B.outputs[0], sb.inputs[0])
    rough = op('ADD', op('MULTIPLY', sp.outputs[0], 0.5), op('MULTIPLY', sb.outputs[2], 0.5))
    if n == 'skin':  # blood under it: redder where noise says, a little oil on top
        z = new('ShaderNodeTexNoise')
        z.inputs['Scale'].default_value = 16
        z.inputs['Detail'].default_value = 6
        L.new(tc.outputs['Object'], z.inputs[0])
        r = new('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
        r.inputs[0].default_value = 0.5
        L.new(c, r.inputs[6])
        ramp = new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.36, 0.66
        ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (
            (1.02, 0.84, 0.8, 1),
            (0.95, 1.02, 1.04, 1),
        )
        L.new(z.outputs[0], ramp.inputs[0])
        L.new(ramp.outputs[0], r.inputs[7])
        c = r.outputs[2]
        b.subsurface_method = 'RANDOM_WALK'
        b.inputs['Subsurface Weight'].default_value = 0.85
        b.inputs['Subsurface Radius'].default_value = (1.0, 0.36, 0.2)
        b.inputs['Subsurface Scale'].default_value = 0.006
        b.inputs['Coat Weight'].default_value = 0.12
        b.inputs['Coat Roughness'].default_value = 0.35
        rough = op('ADD', op('MULTIPLY', rough, 0.5), 0.24)
        c = op('MULTIPLY', c, 1.12, node='ShaderNodeVectorMath')
    if n == 'cloth':
        b.inputs['Sheen Weight'].default_value = 0.08
        b.inputs['Sheen Roughness'].default_value = 0.5
    if n in ('hair', 'fur'):
        c = op('MULTIPLY', c, 0.55, node='ShaderNodeVectorMath')
    if n == 'bone':
        b.inputs['Subsurface Weight'].default_value = 0.3
        b.inputs['Subsurface Scale'].default_value = 0.01
    L.new(c, b.inputs['Base Color'])
    L.new(rough, b.inputs['Roughness'])
    L.new(op('GREATER_THAN', sp.outputs[1], 0.5) if n == 'metal' else sp.outputs[1], b.inputs['Metallic'])
    L.new(col.outputs[0], b.inputs['Emission Color'])
    L.new(op('MULTIPLY', sp.outputs[2], 5.0), b.inputs['Emission Strength'])
    u = new('ShaderNodeBump')
    u.inputs['Strength'].default_value = DEEP.get(n, 0.7)
    u.inputs['Distance'].default_value = 0.0035 * SIZE[k] * FINE.get(n, 1.0) / 0.4
    L.new(A.outputs[1], u.inputs['Height'])
    L.new(u.outputs[0], b.inputs['Normal'])
    return m


def strands(v, nr, col, kind, f, h, r):
    """Hair follows the sculpted lock it grows from and hangs; fur stands off and leans back. It stops where the locks stop."""
    from mathutils.bvhtree import BVHTree
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components as cc

    fk = np.sort(kind[f], 1)[:, 1]
    on = (fk == 6) | (fk == 7)
    hf = f[on]
    if len(hf) < 200:
        return None
    T = BVHTree.FromPolygons(v.tolist(), f.tolist())
    _, lab = cc(
        coo_matrix((np.ones(len(hf) * 2), (np.r_[hf[:, 0], hf[:, 1]], np.r_[hf[:, 1], hf[:, 2]])), shape=(len(v),) * 2),
        directed=False,
    )
    size = np.zeros(lab.max() + 1)
    used = np.unique(hf)
    lo, hi = np.full((lab.max() + 1, 3), 9.0), np.full((lab.max() + 1, 3), -9.0)
    np.minimum.at(lo, lab[used], v[used])
    np.maximum.at(hi, lab[used], v[used])
    size = np.linalg.norm(np.maximum(hi - lo, 0), axis=1)
    tri = v[hf]
    ar = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    g = h['half'] / 0.25
    n = int(min(70000, ar.sum() / (g * g) * 340000))
    i = r.choice(len(hf), n, p=ar / ar.sum())
    a, b = r.random(n), r.random(n)
    s_ = a + b > 1
    a[s_], b[s_] = 1 - a[s_], 1 - b[s_]
    w = np.stack([1 - a - b, a, b], 1)
    p = (tri[i] * w[..., None]).sum(1)
    q = nr[hf[i]]
    q = unit((q * w[..., None]).sum(1))
    c = (col[hf[i], :3] * w[..., None]).sum(1)
    k = fk[on][i]
    big = size[lab[hf[i][:, 0]]]
    small = big < 0.085 * g
    hair = k == 6
    ln = np.where(hair, r.uniform(0.035, 0.085, n), r.uniform(0.012, 0.03, n)) * g
    ln = np.where(small, np.minimum(ln, big * r.uniform(0.12, 0.3, n)), ln)
    K = 9
    P = np.zeros((n, K, 3))
    P[:, 0] = p
    side = np.sign(p[:, 0] - h['at'][0])
    clump = np.stack([noise3(p * 60 / g, 1, j + 3) for j in range(3)], 1)
    down = (
        np.tile([0.0, 0.0, -1.0], (n, 1))
        + clump * np.where(hair, 0.22, 0.5)[:, None]
        + r.normal(0, 1, (n, 3)) * np.where(hair, 0.07, 0.22)[:, None]
    )
    down[small] = np.stack([side[small] * 0.9, 0 * side[small], 0.25 + 0 * side[small]], 1) + r.normal(
        0, 0.3, (small.sum(), 3)
    )
    lift = np.where(hair, 0.1, 0.55) * r.uniform(0.3, 1.6, n)
    live = np.ones(n, bool)
    like = np.isin(fk, (6, 7))
    m = q
    for j in range(1, K):
        d = down - (down * m).sum(1)[:, None] * m
        d = unit(d + m * (lift * (1 - 0.5 * j / K))[:, None])
        x = P[:, j - 1] + d * (ln / (K - 1))[:, None] * live[:, None]
        for t in np.flatnonzero(live):
            co, no, fi, di = T.find_nearest(x[t])
            if co is None:
                continue
            no = np.array(no)
            m[t] = no if no @ m[t] > -0.2 else m[t]
            away = (x[t] - np.array(co)) @ no
            if not like[fi] and di < 0.012 * g:
                live[t] = r.random() < 0.1  # no hair over the eyes
            if away < 0.0004 * g:
                x[t] = np.array(co) + no * 0.0006 * g
        P[:, j] = x
    return (
        P,
        np.clip(c * r.uniform(0.6, 1.55, n)[:, None], 0, 1),
        np.where(hair, 0.00026, 0.00022) * g * (1 + (n > 60000) * 0.15),
    )


def hairs(P, c, rad):
    n, K = P.shape[:2]
    cu = bpy.data.hair_curves.new('hair')
    cu.add_curves([K] * n)
    cu.attributes['position'].data.foreach_set('vector', P.astype(np.float32).ravel())
    t = np.linspace(0, 1, K)
    a = cu.attributes.get('radius') or cu.attributes.new('radius', 'FLOAT', 'POINT')
    a.data.foreach_set('value', (np.repeat(rad, K).reshape(n, K) * (1 - 0.8 * t**2)).astype(np.float32).ravel())
    a = cu.attributes.new('hc', 'FLOAT_COLOR', 'CURVE')
    a.data.foreach_set('color', np.c_[c, np.ones(n)].astype(np.float32).ravel())
    o = bpy.data.objects.new('hair', cu)
    bpy.context.scene.collection.objects.link(o)
    m = bpy.data.materials.new('strand')
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.clear()
    x, b, q = N.new('ShaderNodeOutputMaterial'), N.new('ShaderNodeBsdfHairPrincipled'), N.new('ShaderNodeAttribute')
    b.parametrization = 'COLOR'
    q.attribute_name = 'hc'
    L.new(q.outputs[0], b.inputs['Color'])
    b.inputs['Roughness'].default_value = 0.32
    b.inputs['Radial Roughness'].default_value = 0.5
    b.inputs['Coat' if 'Coat' in b.inputs else 'IOR'].default_value = 0.0 if 'Coat' in b.inputs else 1.5
    L.new(b.outputs[0], x.inputs[0])
    cu.materials.append(m)


def shoot(d, n, px, samples, icon=False):
    h, v, nr, col, par, kind, f = load(f'{d}/{n}.bust')
    v, nr = Y(v).astype(float), Y(nr).astype(float)
    at = Y(np.array(h['at']))
    g = h['half'] / 0.25
    r = np.random.default_rng(3)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    c = bpy.context.scene
    kind = kind & 31
    lin = lambda q: np.where(q < 0.04045, q / 12.92, ((q + 0.055) / 1.055) ** 2.4)
    C = np.c_[lin(col[:, :3] / 255.0), np.ones(len(v))]
    fk = np.sort(kind[f], 1)[:, 1]
    S = sheets()
    ks = [k for k in range(16) if (fk == k).any()]
    me = bpy.data.meshes.new('m')
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', v.astype(np.float32).ravel())
    me.loops.add(f.size)
    me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', np.arange(len(f), dtype=np.int32) * 3)
    me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    [me.materials.append(stuff(k, S)) for k in ks]
    me.polygons.foreach_set('material_index', np.searchsorted(ks, fk).astype(np.int32))
    for nme, val in (('col', C), ('par', np.c_[par[:, :3] / 255.0, np.ones(len(v))])):
        a = me.attributes.new(nme, 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', val.astype(np.float32).ravel())
    me.update(calc_edges=True)
    me.normals_split_custom_set_from_vertices(nr.tolist())
    o = bpy.data.objects.new('m', me)
    c.collection.objects.link(o)
    H = strands(v, nr.copy(), C, kind, f, h, r)
    if H:
        hairs(*H)
    # a long lens at eye level; a warm window at the left, an ember below, a cold edge from behind, and very little else
    if icon:
        at = at + np.array([0, 0, 0.085]) * g
        h = {**h, 'half': h['half'] * 0.77, 'turn': 10}
    a, e = math.radians(h['turn']), math.radians(h['el'])
    R = h['half'] / math.tan(math.radians(6.2))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    eye = at + np.array([-math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)]) * R
    cam.location = eye
    cam.rotation_euler = Vector(at - eye).to_track_quat('-Z', 'Y').to_euler()
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle = math.radians(12.4)
    cam.data.clip_end = 100
    c.collection.objects.link(cam)
    c.camera = cam
    bx, by = np.array([math.cos(a), -math.sin(a), 0]), unit(at - eye)

    def lamp(x, y, z, watt, size, rgb):
        l = bpy.data.lights.new('l', 'AREA')
        l.energy = watt * g * g
        l.size = size * g
        l.color = rgb
        q = bpy.data.objects.new('l', l)
        p = at + (bx * x + np.array([0, 0, 1.0]) * y - by * z) * g
        q.location = p
        q.rotation_euler = Vector(at - p).to_track_quat('-Z', 'Y').to_euler()
        c.collection.objects.link(q)

    lamp(-0.85, 0.55, 1.35, 40, 0.55, (1.0, 0.84, 0.66))
    lamp(0.5, 0.15, 1.6, 7, 0.9, (0.8, 0.88, 1.0))
    lamp(0.95, -0.5, 0.8, 5, 0.6, (1.0, 0.45, 0.18))
    lamp(1.05, 0.7, -0.95, 42, 0.35, (0.6, 0.78, 1.0))
    lamp(-1.2, 0.5, -0.8, 10, 0.3, (0.75, 0.85, 1.0))
    w = bpy.data.worlds.new('w')
    c.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.03, 0.034, 0.045, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    c.render.engine = 'CYCLES'
    c.cycles.device = 'CPU'
    c.cycles.samples = samples
    c.cycles.use_adaptive_sampling = True
    c.cycles.adaptive_threshold = 0.02
    c.cycles.use_denoising = True
    c.cycles.max_bounces = 8
    c.render.film_transparent = True
    c.render.resolution_x, c.render.resolution_y = px, px if icon else round(px * 1.2)
    c.render.resolution_percentage = 100
    c.view_settings.view_transform = 'AgX'
    c.view_settings.look = 'AgX - Medium High Contrast'
    c.view_settings.exposure = 0.75
    i = c.render.image_settings
    i.file_format = 'PNG'
    i.color_mode = 'RGBA'
    c.render.filepath = f'{d}/{n}{"_icon" if icon else ""}.png'
    bpy.ops.render.render(write_still=True)
    print(n, 'done', len(v), 'corners', len(H[0]) if H else 0, 'hairs')


def icons(d, n='boss_marrow'):
    """The page's icon and the ones for home screens: the crowned dead against an ember glow. The maskable one keeps clear of the edge, which a phone may cut to any shape."""
    from PIL import Image, ImageFilter

    im = Image.open(f'{d}/{n}_icon.png').convert('RGBA')
    w = im.width
    y, x = np.mgrid[0:w, 0:w] / w - 0.5
    r = np.hypot(x, y - 0.04)
    k = np.clip(1 - r / 0.72, 0, 1)[..., None] ** 1.7
    bg = np.array([10, 7, 8]) + k * np.array([170, 52, 16])
    bg = bg + np.random.default_rng(1).normal(0, 1.2, bg.shape)
    base = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8)).convert('RGBA')

    def lay(size, share):
        o = base.copy()
        o.alpha_composite(im)
        m = round(w * (1 - share) / 2)
        o = o.crop((m, m, w - m, w - m))
        return o.convert('RGB').resize((size, size), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1, 60, 2))

    for f, s, k in (
        ('app-192', 192, 0.8),
        ('app-512', 512, 0.8),
        ('app-180', 180, 0.8),
        ('app-mask', 512, 1),
        ('icon', 96, 0.74),
    ):
        lay(s, k).save(f'{ROOT}/public/ui/{f}.png', optimize=True)


def sheet(d, px):
    from PIL import Image

    J = json.load(open(f'{ROOT}/src/ui/faces.json'))
    L = list(J['map'])
    H = round(px * 1.2)
    O = Image.new('RGBA', (px * 7, H * 3))
    [
        O.paste(Image.open(f'{d}/{n}.png').convert('RGBA').resize((px, H), Image.LANCZOS), (i % 7 * px, i // 7 * H))
        for i, n in enumerate(L)
    ]
    O.save(f'{ROOT}/public/ui/faces.webp', quality=86, method=6, alpha_quality=90)
    json.dump(
        dict(map={n: [i % 7 * px, i // 7 * H, px, H] for i, n in enumerate(L)}, w=px * 7, h=H * 3),
        open(f'{ROOT}/src/ui/faces.json', 'w'),
        separators=(',', ':'),
    )


if __name__ == '__main__':
    A = sys.argv[1:]
    opt = lambda k, d: int(A[A.index(k) + 1]) if k in A else d
    px, sm = opt('--px', 440), opt('--samples', 96)
    d = A[0]
    names = [a for i, a in enumerate(A[1:], 1) if not a.startswith('--') and not A[i - 1].startswith('--')]
    if '--sheet' in A:
        sheet(d, opt('--px', 330))
        sys.exit()
    if '--icon' in A:
        shoot(d, names[0], px, sm, True)
        icons(d, names[0])
        sys.exit()
    for n in names or [f[:-5] for f in sorted(os.listdir(d)) if f.endswith('.bust')]:
        shoot(d, n, px, sm)
