"""What things are made of. Each recipe is a small Cycles shader that knows how the stuff wears: bright where it rubs, dark where dirt sits, trimmed along its edge.
bake.py turns them into pictures; studio.py renders them as they are."""

import bpy, numpy as np, os

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, '../../../public/tex')
DATA = os.environ.get('MH_DATA', '')
KINDS = [
    'plain',
    'metal',
    'mail',
    'leather',
    'cloth',
    'skin',
    'hair',
    'fur',
    'wood',
    'bone',
    'stone',
    'bark',
    'foliage',
    'iron',
    'thatch',
    'masonry',
]
SIZE = [0.5] * 16


def lin(h):
    if not isinstance(h, str):
        return tuple(h)
    return tuple(
        (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
        for c in (int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))
    )


# ---------------------------------------------------------------- picture tiles: colour factor in RGB (.5 = as is), height in A
_img = {}


def image(name, arr):
    if name in _img:
        try:
            _img[name].size
            return _img[name]
        except ReferenceError:
            pass
    h, w = arr.shape[:2]
    i = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True)
    i.colorspace_settings.name = 'Non-Color'
    i.alpha_mode = 'CHANNEL_PACKED'
    i.pixels.foreach_set(np.ascontiguousarray(arr[::-1].astype(np.float32)).ravel())
    i.pack()
    _img[name] = i
    return i


_sheet = None


def swatch(k):
    global _sheet
    if _sheet is None:
        from PIL import Image

        _sheet = np.asarray(Image.open(os.path.join(TEX, 'stuff.webp')).convert('RGBA')).astype(np.float32) / 255
    n = _sheet.shape[0] // 4
    j = KINDS.index(k)
    return image('sw_' + k, _sheet[(j // 4) * n : (j // 4 + 1) * n, (j % 4) * n : (j % 4 + 1) * n])


def _g(n=256):
    y, x = np.mgrid[0:n, 0:n] / n
    return x, y


def _pack(h, c=None):
    h = np.clip(h, 0, 1)
    c = 0.35 + 0.3 * h if c is None else c
    return np.dstack([c, c, c, h])


def _line(d, w):
    return np.clip(1 - np.abs(d) / w, 0, 1)


def tile(name):
    x, y = _g()
    t = 2 * np.pi
    if name == 'scales':  # overlapping leaves, two staggered rows
        h = np.zeros_like(x)
        for r in range(-1, 4):
            for c in range(-1, 3):
                u = (x - (c + 0.5 * (r % 2)) * 0.5 - 0.25) / 0.27
                v = ((1 - y) - r * 0.5 + 0.1) / 0.66
                q = u * u + np.where(v > 0.5, ((v - 0.5) / 0.5) ** 2, 0)
                m = (q < 1) & (v > 0) & (v < 1)
                z = 0.25 + 0.55 * v + 0.2 * np.sqrt(np.clip(1 - q, 0, 1)) - 0.12 * _line(u, 0.06)
                h = np.where(m, np.maximum(h * (v < 0.02), z), h)
        return _pack(h)
    if name == 'lamellar':  # small upright plates laced in rows
        u, v = (x * 4) % 1, (y * 2) % 1
        b = np.minimum(np.minimum(u, 1 - u) / 0.1, np.minimum(v, 1 - v) / 0.06)
        h = np.clip(b, 0, 1) * (0.55 + 0.3 * v)
        lace = (np.hypot((u - 0.5) / 0.16, (v - 0.22) / 0.05) < 1) | (np.hypot((u - 0.5) / 0.16, (v - 0.78) / 0.05) < 1)
        c = 0.3 + 0.25 * np.clip(b, 0, 1)
        return np.dstack(
            [np.where(lace, 0.3, c), np.where(lace, 0.12, c), np.where(lace, 0.08, c), np.where(lace, h * 0.5 + 0.3, h)]
        )
    if name == 'quilt':
        u, v = x + y, x - y
        h = np.abs(np.sin(np.pi * u * 2)) ** 0.5 * np.abs(np.sin(np.pi * v * 2)) ** 0.5
        return _pack(h, 0.34 + 0.18 * h)
    if name == 'studs':
        d = np.minimum(np.hypot(x - 0.25, y - 0.25), np.hypot(x - 0.75, y - 0.75))
        h = np.sqrt(np.clip(1 - (d / 0.12) ** 2, 0, 1))
        return np.dstack([0.45 + 0.5 * (h > 0)] * 3 + [h])
    if name == 'brocade':  # a pomegranate and leaves, repeated half a step over
        h = np.zeros_like(x)
        for ox, oy in ((0.25, 0.25), (0.75, 0.75)):
            u, v = x - ox, y - oy
            r, a = np.hypot(u, v), np.arctan2(v, u)
            h = np.maximum(h, (r < 0.15 + 0.045 * np.cos(6 * a)) & (r > 0.075))
            h = np.maximum(h, r < 0.045)
            h = np.maximum(h, _line(r - 0.205, 0.012) > 0.3)
        h = np.maximum(h, _line(np.sin(t * x) * 0.12 + ((y * 2) % 1 - 0.5) * 0.5, 0.02) > 0.4)
        return np.dstack([np.where(h > 0, 0.72, 0.42)] * 3 + [h * 0.8])
    if name == 'engrave':  # running scroll for metal borders
        v = y * 2 - 1
        s = np.sin(t * x * 2) * 0.45
        h = np.maximum(_line(v - s, 0.12), _line(v + s, 0.12))
        h = np.maximum(h, np.hypot((((x * 4) % 1) - 0.5) * 0.5, v * 0.55) < 0.09)
        return _pack(1 - h, 0.5 - 0.25 * h)
    if name == 'braid':
        u = (x * 4 + np.sin(y * t * 2) * 0.6) % 1
        h = np.sin(np.pi * u) ** 0.6
        return _pack(h, 0.3 + 0.3 * h)
    if name == 'weave':
        a = np.sin(t * x * 8) > 0
        b = np.sin(t * y * 8) > 0
        h = np.where(a ^ b, np.abs(np.sin(t * x * 8)), np.abs(np.sin(t * y * 8)))
        return _pack(h, 0.4 + 0.15 * h)
    if name == 'wrap':
        h = np.abs(np.sin(np.pi * (y * 6 + x * 0.9))) ** 0.4
        return _pack(h, 0.3 + 0.3 * h)
    raise KeyError(name)


# ---------------------------------------------------------------- shader writing without tears
class N:
    def __init__(s, t):
        s.t = t

    def new(s, kind, **kw):
        n = s.t.nodes.new('ShaderNode' + kind)
        for k, v in kw.items():
            setattr(n, k, v)
        return n

    def put(s, sock, v):
        if v is None:
            return
        if isinstance(v, bpy.types.NodeSocket):
            s.t.links.new(v, sock)
        elif isinstance(v, (tuple, list)):
            sock.default_value = tuple(v) + ((1,) if len(sock.default_value) == 4 and len(v) == 3 else ())
        elif hasattr(sock.default_value, '__len__'):
            sock.default_value = [v] * len(sock.default_value)
        else:
            sock.default_value = v

    def m(s, op, *a, clamp=False):
        n = s.new('Math', operation=op, use_clamp=clamp)
        [s.put(n.inputs[i], v) for i, v in enumerate(a)]
        return n.outputs[0]

    def add(s, a, b):
        return s.m('ADD', a, b)

    def mul(s, a, b):
        return s.m('MULTIPLY', a, b)

    def step(s, a, b, x):
        n = s.new('MapRange', interpolation_type='SMOOTHSTEP')
        s.put(n.inputs[0], x)
        s.put(n.inputs[1], a)
        s.put(n.inputs[2], b)
        return n.outputs[0]

    def mix(s, a, b, k, mode='MIX'):
        n = s.new('Mix', data_type='RGBA', blend_type=mode)
        s.put(n.inputs[0], k)
        s.put(n.inputs[6], a)
        s.put(n.inputs[7], b)
        return n.outputs[2]

    def lerp(s, a, b, k):
        n = s.new('Mix', data_type='FLOAT')
        s.put(n.inputs[0], k)
        s.put(n.inputs[2], a)
        s.put(n.inputs[3], b)
        return n.outputs[0]

    def attr(s, name):
        return s.new('Attribute', attribute_name=name).outputs['Fac']

    def noise(s, scale, detail=3, vec=None, rough=0.55):
        n = s.new('TexNoise')
        s.put(n.inputs['Vector'], vec)
        s.put(n.inputs['Scale'], scale)
        s.put(n.inputs['Detail'], detail)
        s.put(n.inputs['Roughness'], rough)
        return n.outputs[0]

    def tex(s, img, vec, box=False):
        n = s.new('TexImage', image=img, interpolation='Linear')
        n.extension = 'REPEAT'
        if box:
            n.projection = 'BOX'
            n.projection_blend = 0.3
        s.put(n.inputs[0], vec)
        return n.outputs[0], n.outputs[1]

    def scale(s, vec, k):
        n = s.new('Mapping', vector_type='POINT')
        s.put(n.inputs[0], vec)
        n.inputs['Scale'].default_value = (k, k, k) if np.ndim(k) == 0 else tuple(k) + (1,) * (3 - len(k))
        return n.outputs[0]

    def xyz(s, v):
        n = s.new('SeparateXYZ')
        s.put(n.inputs[0], v)
        return n.outputs

    def vec(s, x, y, z=0):
        n = s.new('CombineXYZ')
        [s.put(n.inputs[i], a) for i, a in enumerate((x, y, z))]
        return n.outputs[0]


BASE = dict(
    col='808080',
    rough=0.6,
    metal=0,
    sw=None,
    sws=0.45,
    swc=0.8,
    bump=0.0012,
    tile=None,
    ts=(12, 12),
    tb=0.002,
    tc=1.0,
    cyl=0.17,
    wear=0,
    wearc='c9c2b4',
    dirt=0.5,
    dirtc='120d09',
    rust=0,
    rustc='4a2312',
    trim=None,
    hem=0,
    mott=0.25,
    dents=0,
    tint=0,
    glow=0,
    spec=0.5,
    img=None,
    tone=None,
    paint=None,
    tip=None,
    light=0,
)
KIN = {
    'skin': dict(sw='skin', swc=0.35, bump=0.0005, rough=0.52, dirt=0.55, dirtc='2a130c', mott=0.12, tone=(1, 1, 1)),
    'eye': dict(rough=0.12, dirt=0.6, mott=0),
    'card': dict(rough=0.62, dirt=0.5, mott=0.1, spec=0.25),
    'steel': dict(
        col='6e6f72', rough=0.34, metal=1, sw='metal', swc=0.6, bump=0.0006, wear=0.8, dirt=0.8, dents=0.0011, rust=0.18
    ),
    'black': dict(
        col='2e2d30',
        rough=0.42,
        metal=0.95,
        sw='metal',
        swc=0.6,
        bump=0.0006,
        wear=0.9,
        wearc='8d8a86',
        dirt=0.7,
        dents=0.0012,
        rust=0.15,
    ),
    'iron': dict(
        col='46413d',
        rough=0.58,
        metal=0.85,
        sw='iron',
        swc=0.8,
        bump=0.0012,
        wear=0.7,
        wearc='8a8178',
        dirt=0.8,
        dents=0.0016,
        rust=0.5,
    ),
    'brass': dict(
        col='a8762e',
        rough=0.36,
        metal=1,
        sw='metal',
        swc=0.5,
        bump=0.0005,
        wear=0.9,
        wearc='f0cf7c',
        dirt=0.95,
        dents=0.0006,
    ),
    'gold': dict(
        col='c08a2e',
        rough=0.28,
        metal=1,
        sw='metal',
        swc=0.4,
        bump=0.0004,
        wear=0.9,
        wearc='ffdf90',
        dirt=0.95,
        dents=0.0005,
    ),
    'mail': dict(col='77787a', rough=0.42, metal=0.9, sw='mail', sws=0.17, swc=1.0, bump=0.004, wear=0.2, dirt=0.9),
    'leather': dict(col='4a3020', rough=0.55, sw='leather', swc=0.9, bump=0.0016, wear=0.5, wearc='9a7048', dirt=0.7),
    'cloth': dict(
        col='6a5a48', rough=0.92, sw='cloth', sws=0.3, swc=0.7, bump=0.0009, dirt=0.75, wear=0.1, wearc='a59884'
    ),
    'linen': dict(col='9a8b70', rough=0.95, sw='cloth', sws=0.36, swc=0.8, bump=0.0011, dirt=0.8),
    'fur': dict(col='4b3a2a', rough=0.95, sw='fur', swc=0.6, bump=0.001, dirt=0.7, tip='8a7355', light=0.4),
    'hair': dict(col='2a1c12', rough=0.45, sw='hair', swc=0.7, bump=0.001, dirt=0.6, tip='4a3422', light=0.5),
    'bone': dict(col='b8a37c', rough=0.6, sw='bone', swc=0.9, bump=0.0014, wear=0.3, wearc='e8dcbc', dirt=1),
    'wood': dict(col='4b3524', rough=0.75, sw='wood', swc=0.9, bump=0.0016, wear=0.3, wearc='8a6c4c', dirt=0.8),
    'stone': dict(col='6a665f', rough=0.9, sw='stone', bump=0.003, wear=0.3, dirt=0.8),
    'gem': dict(rough=0.08, metal=0, spec=0.8, dirt=0.1, mott=0),
    'glow': dict(rough=0.5, dirt=0, mott=0, glow=1),
}


def recipe(mat):
    name, kw = (mat, {}) if isinstance(mat, str) else mat
    return {**BASE, **KIN[name], **kw, 'name': name}


def build(mat, edge_image=None):
    """-> (material, {channel: socket}). Heights are in metres."""
    p = recipe(mat)
    M = bpy.data.materials.new(p['name'])
    M.use_nodes = True
    t = M.node_tree
    t.nodes.clear()
    n = N(t)
    tc = n.new('TexCoord')
    O = tc.outputs['Object']
    if p.get('lie'):
        x_, y_, z_ = n.xyz(O)
        O = n.vec(z_, y_, x_)  # a board that lies down: the grain goes along it
    uv0 = n.new('UVMap', uv_map='uv0').outputs[0]
    ed = n.attr('edge') if edge_image is None else n.tex(edge_image, n.new('UVMap', uv_map='bake').outputs[0])[0]
    gx, gy, gz = n.xyz(O)
    height = 0.0
    alpha = 1.0
    rough = p['rough']
    metal = p['metal']
    col = lin(p['col'])
    if p['img']:
        im = bpy.data.images.load(os.path.join(DATA, p['img']), check_existing=True)
        im.alpha_mode = 'CHANNEL_PACKED'
        c, a = n.tex(im, uv0)
        col = c
        if p['name'] == 'card':
            bw = n.new('RGBToBW')
            n.put(bw.inputs[0], c)
            lum = n.m('POWER', n.mul(bw.outputs[0], p['light'] or 3.0), 0.8, clamp=True)
            col = n.mix(
                lin(p['tip'] or p['col']) and tuple(x * 0.25 for x in lin(p['col'])), lin(p['tip'] or p['col']), lum
            )
            alpha = a
            height = n.mul(bw.outputs[0], 0.003)
    if p['tone']:
        col = n.mix(col, p['tone'], 1.0, 'MULTIPLY')
    if p['tip'] and p['name'] != 'card':
        col = n.mix(lin(p['col']), lin(p['tip']), n.step(0.1, 1, n.attr('tip')))
    if p['sw']:
        c, h = n.tex(swatch(p['sw']), n.scale(O, 1 / p['sws']), True)
        k = n.mix((0.5, 0.5, 0.5), c, p['swc'])
        g = n.new('Gamma')
        n.put(g.inputs[0], k)
        g.inputs[1].default_value = 2.2
        col = n.mix(col, n.mix((0, 0, 0), g.outputs[0], 1.0), 1.0, 'MULTIPLY')
        col = n.mix((0, 0, 0), col, 1.0)
        q = n.new('VectorMath', operation='SCALE')
        n.put(q.inputs[0], col)
        q.inputs['Scale'].default_value = 4.4
        col = q.outputs[0]
        height = n.add(height, n.mul(h, p['bump']))
    if p['tile']:
        V = n.vec(n.mul(n.m('ARCTAN2', gx, n.mul(gy, -1)), p['cyl']), gz) if p['cyl'] else uv0
        c, h = n.tex(image('t_' + p['tile'], tile(p['tile'])), n.scale(V, p['ts']))
        q = n.new('VectorMath', operation='SCALE')
        n.put(q.inputs[0], n.mix(col, c, 1.0, 'MULTIPLY'))
        q.inputs['Scale'].default_value = 2.1
        col = n.mix(col, q.outputs[0], p['tc'])
        height = n.add(height, n.mul(h, p['tb']))
    if p['mott']:
        col = n.mix(
            col,
            n.mix(col, (0.25, 0.22, 0.2), 1.0, 'MULTIPLY'),
            n.mul(n.step(0.45, 0.8, n.noise(9, 4, O)), p['mott'] * 2),
        )
    if p['paint']:  # [(attribute, colour, roughness)]
        for a, c, r in p['paint']:
            k = n.mul(n.attr(a), n.step(0.2, 0.55, n.noise(420, 2, O))) if a == 'stub' else n.attr(a)
            col = n.mix(col, lin(c), k)
            rough = n.lerp(rough, r, k)
    if p['trim']:
        T = {'w': 0.014, 'col': 'a8762e', 'metal': 1, 'rough': 0.36, 'h': 0.0022, 'pat': None, **p['trim']}
        k = n.m('SUBTRACT', 1, n.step(T['w'] - 0.0012, T['w'] + 0.0012, ed))
        c = lin(T['col'])
        bead = n.mul(k, T['h'])
        groove = n.mul(
            n.m('SUBTRACT', 1, n.step(0, 0.0022, n.m('ABSOLUTE', n.m('SUBTRACT', ed, T['w'] + 0.002)))), -0.0016
        )
        if T['pat']:
            w = n.vec(n.mul(n.add(n.add(gx, gy), gz), 1.0), n.m('DIVIDE', ed, T['w']))
            tc_, th = n.tex(image('t_' + T['pat'], tile(T['pat'])), n.scale(w, (T.get('ps', 14), 1)))
            c = n.mix((0, 0, 0), n.mix(c, tc_, 0.6, 'OVERLAY'), 1.0)
            bead = n.mul(k, n.add(T['h'] * 0.4, n.mul(th, T['h'])))
        col = n.mix(col, c, k)
        metal = n.lerp(metal, T['metal'], k)
        rough = n.lerp(rough, T['rough'], k)
        height = n.add(n.add(height, bead), groove)
    if p['dents']:
        height = n.add(height, n.mul(n.noise(26, 1.5, O), p['dents'] * 2.4))
    if p['rust']:
        k = n.mul(n.step(0.62 - 0.25 * p['rust'], 0.78, n.noise(14, 6, O, 0.65)), min(1, p['rust'] * 1.6))
        col = n.mix(col, lin(p['rustc']), k)
        rough = n.lerp(rough, 0.92, k)
        metal = n.mul(metal, n.m('SUBTRACT', 1, n.mul(k, 0.85)))
        height = n.add(height, n.mul(k, 0.0004))
    ao = n.new('AmbientOcclusion', samples=8)
    ao.inputs['Distance'].default_value = 0.09
    AO = ao.outputs['AO']
    if p['wear']:
        grit = n.mul(n.m('SUBTRACT', n.noise(60, 4, O), 0.5), 1.0)
        k = n.mul(n.step(0.55, 1.1, n.add(n.attr('curv'), n.mul(grit, 0.9))), p['wear'])
        rim = n.mul(
            n.mul(n.m('SUBTRACT', 1, n.step(0, 0.0035, ed)), n.step(0.4, 0.62, n.noise(40, 3, O))), p['wear'] * 0.7
        )
        k = n.m('MAXIMUM', k, rim, clamp=True)
        wc = lin(p['wearc'])
        if p['trim']:
            wc = n.mix(
                wc,
                tuple(min(1, x * 2.1 + 0.04) for x in lin(T['col'])),
                n.m('SUBTRACT', 1, n.step(T['w'] - 0.0012, T['w'] + 0.0012, ed)),
            )
        col = n.mix(col, wc, n.mul(k, 0.7))
        rough = n.lerp(rough, 0.3 if p['metal'] else p['rough'], k)
    if p['dirt']:
        k = n.mul(
            n.m('SUBTRACT', 1, n.step(0.25, 0.95, n.add(AO, n.mul(n.m('SUBTRACT', n.noise(22, 5, O), 0.5), 0.35)))),
            p['dirt'],
        )
        col = n.mix(col, lin(p['dirtc']), n.mul(k, 0.82))
        rough = n.lerp(rough, 0.9, n.mul(k, 0.7))
        metal = n.mul(metal, n.m('SUBTRACT', 1, n.mul(k, 0.5)))
    if p['hem']:
        k = n.m(
            'SUBTRACT',
            1,
            n.step(0, p['hem'], n.add(gz, n.mul(n.m('SUBTRACT', n.noise(11, 5, O), 0.5), p['hem'] * 0.9))),
        )
        col = n.mix(col, (0.05, 0.035, 0.024), n.mul(k, 0.85))
        rough = n.lerp(rough, 0.95, k)
        metal = n.mul(metal, n.m('SUBTRACT', 1, n.mul(k, 0.7)))
    b = n.new('Bump')
    b.inputs['Strength'].default_value = 1
    b.inputs['Distance'].default_value = 1
    n.put(b.inputs['Height'], height)
    s = n.new('BsdfPrincipled')
    n.put(s.inputs['Base Color'], col)
    n.put(s.inputs['Roughness'], rough)
    n.put(s.inputs['Metallic'], metal)
    n.put(s.inputs['Normal'], b.outputs[0])
    n.put(s.inputs['Alpha'], alpha)
    s.inputs['Specular IOR Level'].default_value = p['spec']
    if p['glow']:
        n.put(s.inputs['Emission Color'], lin(p['col']))
        s.inputs['Emission Strength'].default_value = 3 * p['glow']
    if p['name'] == 'skin':
        s.inputs['Subsurface Weight'].default_value = 0.12
        s.inputs['Subsurface Radius'].default_value = (0.012, 0.005, 0.003)
        s.inputs['Subsurface Scale'].default_value = 1
    o = n.new('OutputMaterial')
    t.links.new(s.outputs[0], o.inputs[0])
    return M, dict(
        color=col,
        rough=rough,
        metal=metal,
        alpha=alpha,
        normal=b.outputs[0],
        bsdf=s.outputs[0],
        out=o.inputs[0],
        n=n,
        ao=AO,
    )


def key(mat):
    return repr(sorted(recipe(mat).items(), key=str))


def curve(m, fine=0.022):
    """Marks what sticks out: 1 where the surface bends over as tightly as a rod of radius `fine`."""
    if 'curv' in m.at:
        return m
    _, inv, k = m.weld()
    f = inv[m.f]
    x = np.zeros((k, 3))
    x[inv] = m.v
    N = np.zeros((k, 3))
    N[inv] = m.normals()
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    d = x[e[:, 0]] - x[e[:, 1]]
    L2 = (d * d).sum(1)
    ok = L2 > 1e-10
    c = np.where(ok, 2 * (d * N[e[:, 0]]).sum(1) / np.maximum(L2, 1e-10), 0)
    s = np.bincount(e[:, 0], c, k) / np.maximum(np.bincount(e[:, 0], ok.astype(float), k), 1)
    for _ in range(1):
        s = 0.5 * s + 0.5 * np.bincount(e[:, 0], s[e[:, 1]], k) / np.maximum(np.bincount(e[:, 0], minlength=k), 1)
    m.at['curv'] = np.clip(s * fine, 0, 1.5)[inv]
    return m
