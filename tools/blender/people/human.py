"""Real bodies. Reads MakeHuman's base mesh, shape targets, skeleton, weights, skins and hair (CC0) and turns them into a posed, weighted person on the game's own 19 bones.

The data is not kept in the repository; fetch.sh puts it in $MH_DATA. Everything here is metres, Y up, facing +Z, own left = +X."""

import json, os, re, numpy as np

DATA = os.environ.get('MH_DATA', '')
_npz = {}


def npz(p):
    if p not in _npz:
        _npz[p] = np.load(os.path.join(DATA, p), allow_pickle=False)
    return _npz[p]


_b = None


def base():
    """Vertices (decimetres), quads, UV quads, UVs and the named face groups."""
    global _b
    if _b is None:
        b = npz('3dobjs/base.npz')
        s = b['fgstr'].tobytes()
        ix = [int(i) for i in b['fgidx']] + [len(s)]
        names = [s[ix[i] : ix[i + 1]].decode() for i in range(len(ix) - 1)]
        _b = dict(
            v=b['coord'].astype(float),
            f=b['fvert'].astype(int),
            t=b['fuvs'].astype(int),
            uv=b['texco'].astype(float),
            g=b['group'].astype(int),
            names=names,
        )
    return _b


def group_faces(*names):
    b = base()
    ids = [b['names'].index(n) for n in names]
    return np.isin(b['g'], ids)


def target(name, amount, out):
    if abs(amount) < 1e-4:
        return
    z = npz('targets.npz')
    k = 'targets/' + name
    i, d = z[k + '.index'].astype(int), z[k + '.vector'].astype(float) * 1e-3
    out[i] += d * amount


def _tri(x, lo, mid, hi):
    """0..1 slider to three named shapes."""
    return {lo: max(0, 1 - 2 * x), mid: 1 - abs(2 * x - 1), hi: max(0, 2 * x - 1)}


MAP = [
    (r'^(root|pelvis|spine05)', 'hips'),
    (r'^spine0[34]', 'spine'),
    (r'^(spine0[12]|breast)', 'chest'),
    (r'^neck', 'neck'),
    (r'^(clavicle|shoulder01)\.(.)', 'clav'),
    (r'^upperarm.*\.(.)', 'arm'),
    (r'^lowerarm.*\.(.)', 'fore'),
    (r'^(wrist|metacarpal|finger).*\.(.)', 'hand'),
    (r'^upperleg.*\.(.)', 'thigh'),
    (r'^lowerleg.*\.(.)', 'shin'),
    (r'^(foot|toe).*\.(.)', 'foot'),
]


def mine(n):
    for p, b in MAP:
        if re.match(p, n):
            return b + (n[-1] if b in ('clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot') else '')
    return 'head'


BONES = (
    [('root', None), ('hips', 'root'), ('spine', 'hips'), ('chest', 'spine'), ('neck', 'chest'), ('head', 'neck')]
    + [
        x
        for S in 'LR'
        for x in (
            ('clav' + S, 'chest'),
            ('arm' + S, 'clav' + S),
            ('fore' + S, 'arm' + S),
            ('hand' + S, 'fore' + S),
            ('thigh' + S, 'hips'),
            ('shin' + S, 'thigh' + S),
            ('foot' + S, 'shin' + S),
        )
    ]
    + [('cape1', 'chest'), ('cape2', 'cape1'), ('cape3', 'cape2')]
)
IDX = {n: i for i, (n, _) in enumerate(BONES)}

unit = lambda a: a / (np.linalg.norm(a) or 1)


def axis_rot(ax, a):
    x, y, z = unit(ax)
    c, s, C = np.cos(a), np.sin(a), 1 - np.cos(a)
    return np.array(
        [
            [c + x * x * C, x * y * C - z * s, x * z * C + y * s],
            [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
            [z * x * C - y * s, z * y * C + x * s, c + z * z * C],
        ]
    )


def swing(d, fwd=(0, 0, 1)):
    """Frame whose -Y runs along d and whose +Z stays as near as it can to fwd."""
    y = -unit(np.asarray(d, float))
    z = np.asarray(fwd, float)
    z = unit(z - y * z.dot(y))
    return np.stack([np.cross(y, z), y, z], 1)


class Human:
    """gender 0 woman .. 1 man; age 0 young .. 1 old; muscle, weight, height, prop 0..1; cup, firm for women; shape = {target: amount}, with 'lr:' for both sides."""

    def __init__(
        s,
        gender=1,
        age=0,
        muscle=0.5,
        weight=0.5,
        height=0.5,
        prop=0.7,
        cup=0.4,
        firm=0.6,
        race=(1, 0, 0),
        shape=None,
        tall=None,
        grip=(1, 1),
        hunch=0,
    ):
        b = base()
        v = b['v'].copy()
        for g, wg in (('female', 1 - gender), ('male', gender)):
            for a, wa in (('young', 1 - age), ('old', age)):
                if wg * wa < 1e-3:
                    continue
                for r, wr in zip(('caucasian', 'african', 'asian'), race):
                    target(f'macrodetails/{r}-{g}-{a}', wr * wg * wa, v)
                for m, wm in _tri(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle').items():
                    for w, ww in _tri(weight, 'minweight', 'averageweight', 'maxweight').items():
                        k = wg * wa * wm * ww
                        if k < 1e-3:
                            continue
                        target(f'macrodetails/universal-{g}-{a}-{m}-{w}', k, v)
                        h = 'maxheight' if height > 0.5 else 'minheight'
                        target(f'macrodetails/height/{g}-{a}-{m}-{w}-{h}', k * abs(2 * height - 1), v)
                        p = 'idealproportions' if prop > 0.5 else 'uncommonproportions'
                        target(f'macrodetails/proportions/{g}-{a}-{m}-{w}-{p}', k * abs(2 * prop - 1), v)
                        if g == 'female':
                            for c, wc in _tri(cup, 'mincup', 'averagecup', 'maxcup').items():
                                for f, wf in _tri(firm, 'minfirmness', 'averagefirmness', 'maxfirmness').items():
                                    n = f'breast/{g}-{a}-{m}-{w}-{c}-{f}'
                                    if 'targets/' + n + '.index' in npz('targets.npz').files:
                                        target(n, k * wc * wf, v)
        for n, k in (shape or {}).items():
            for q in [n[3:].replace('/', '/l-', 1), n[3:].replace('/', '/r-', 1)] if n.startswith('lr:') else [n]:
                target(q, k, v)
        v *= 0.1
        body = np.unique(b['f'][group_faces('body')])
        v[:, 1] -= v[body, 1].min()
        if tall:
            v *= tall / v[body, 1].max()
        s.v, s.body = v, body
        s.scale = v[body, 1].max() / 1.8
        s._skeleton()
        s._curl(grip)
        if hunch:
            s._hunch(hunch)
        s._bones()

    # ---- skeleton
    def _skeleton(s):
        k = json.load(open(os.path.join(DATA, 'rigs/default.mhskel')))
        w = json.load(open(os.path.join(DATA, 'rigs/default_weights.mhw')))['weights']
        s.rig = k
        n = len(s.v)
        s.names = list(k['bones'])
        s.W = np.zeros((n, len(s.names)), np.float32)
        for j, b in enumerate(s.names):
            for i, x in w.get(b, []):
                s.W[int(i), j] = x
        t = s.W.sum(1)
        s.W[t > 0] /= t[t > 0, None]

    def J(s, joint):
        return s.v[s.rig['joints'][joint]].mean(0)

    def at(s, bone, end='head'):
        return s.J(s.rig['bones'][bone][end])

    def _pose(s, turns):
        """turns: [(bone, pivot, matrix)] applied to a bone and all below it, one after another."""
        par = {b: d['parent'] for b, d in s.rig['bones'].items()}
        for b, piv, M in turns:
            kids = [j for j, q in enumerate(s.names) if s._under(q, b, par)]
            w = s.W[:, kids].sum(1)[:, None]
            s.v += w * ((s.v - piv) @ M.T + piv - s.v)

    def _under(s, q, b, par):
        while q:
            if q == b:
                return True
            q = par[q]
        return False

    def _curl(s, grip):
        """Close the fingers round something the thickness of a sword hilt. grip: how far, left and right."""
        for S, g in zip('LR', grip):
            for f in '2345':
                for j, a in (('1', 58), ('2', 74), ('3', 42)):
                    kn = s.at(f'finger2-1.{S}') - s.at(f'finger5-1.{S}')
                    dirn = s.at(f'finger{f}-{j}.{S}', 'tail') - s.at(f'finger{f}-{j}.{S}')
                    wrist = s.at(f'wrist.{S}')
                    up = s.at(f'finger3-1.{S}') - wrist
                    pn = np.cross(unit(kn), unit(up))
                    palm = pn if (S == 'R') else -pn
                    ax = np.cross(unit(dirn), palm)
                    a = np.radians(a * g * (0.94 if f == '2' else 1))
                    s._pose([(f'finger{f}-{j}.{S}', s.at(f'finger{f}-{j}.{S}'), axis_rot(ax, a))])
            for j, a, b in (('1', 14, 24), ('2', 30, 0), ('3', 36, 0)):
                d = unit(s.at(f'finger1-{j}.{S}', 'tail') - s.at(f'finger1-{j}.{S}'))
                to = unit(s.at(f'finger3-2.{S}') - s.at(f'finger1-{j}.{S}'))
                ax = np.cross(d, to)
                s._pose([(f'finger1-{j}.{S}', s.at(f'finger1-{j}.{S}'), axis_rot(ax, np.radians((a + b) * g)))])

    def _hunch(s, k):
        X = np.array([1.0, 0, 0])
        for b, a in (('spine03', 14), ('spine02', 14), ('spine01', 12), ('neck01', 14), ('neck02', 6), ('head', -34)):
            s._pose([(b, s.at(b), axis_rot(X, np.radians(a * k)))])

    def _bones(s):
        """The game's 19 joints, each with a frame in which 'no rotation' means hanging straight down."""
        P = {}
        I = np.eye(3)
        R = {}
        th = {S: s.at(f'upperleg01.{S}') for S in 'LR'}
        mid = (th['L'] + th['R']) / 2
        q = s.scale
        P['root'] = np.zeros(3)
        P['hips'] = np.array([0, mid[1] + 0.03 * q, mid[2]])
        P['spine'] = s.at('spine04')
        P['spine'][0] = 0
        P['chest'] = s.at('spine02')
        P['chest'][0] = 0
        P['neck'] = s.at('neck01')
        P['neck'][0] = 0
        P['head'] = P['neck'] * 0.42 + s.at('head') * 0.58
        P['head'][0] = 0
        if P['spine'][1] < P['hips'][1] + 0.05 * q:
            P['spine'][1] = P['hips'][1] + 0.1 * q
        for b in ('root', 'hips', 'spine', 'chest', 'neck', 'head'):
            R[b] = I
        for S in 'LR':
            P['clav' + S] = s.at(f'clavicle.{S}')
            R['clav' + S] = I
            sh, el, wr = s.at(f'upperarm01.{S}'), s.at(f'lowerarm01.{S}'), s.at(f'wrist.{S}')
            kn = s.at(f'finger3-1.{S}')
            P['arm' + S], P['fore' + S], P['hand' + S] = sh, el, wr
            R['arm' + S] = swing(el - sh)
            R['fore' + S] = swing(wr - el)
            R['hand' + S] = swing(kn - wr, s.at(f'finger2-1.{S}') - s.at(f'finger5-1.{S}'))
            P['thigh' + S] = th[S]
            P['shin' + S] = s.at(f'lowerleg01.{S}')
            P['foot' + S] = s.at(f'foot.{S}')
            R['thigh' + S] = swing(P['shin' + S] - th[S])
            R['shin' + S] = swing(P['foot' + S] - P['shin' + S])
            R['foot' + S] = I
        c0 = np.array([0, P['neck'][1] - 0.05 * q, P['neck'][2] - 0.13 * q])
        for i, (y, z) in enumerate(((0, 0), (0.42, 0.06), (0.84, 0.12))):
            P[f'cape{i + 1}'] = c0 + np.array([0, -y, -z]) * q
            R[f'cape{i + 1}'] = I
        s.P, s.R = P, R
        w = np.zeros((len(s.v), len(BONES)), np.float32)
        for j, n in enumerate(s.names):
            w[:, IDX[mine(n)]] += s.W[:, j]
        t = w.sum(1)
        w[t < 0.5] = 0
        w[t < 0.5, IDX['hips']] = 1
        s.w = w / w.sum(1, keepdims=True)
        s.head = s.P['head']
        s.top = s.v[s.body, 1].max()
        s.hipY = P['hips'][1]

    # ---- parts of the base mesh as triangle soups with their own UVs
    def part(s, *groups):
        b = base()
        m = group_faces(*groups)
        return Mesh.quads(s.v, b['f'][m], b['uv'], b['t'][m], s.w)

    def proxy(s, folder):
        """A thing made to fit the base mesh (hair, eyes, brows, boots), fitted to this body."""
        d = os.path.join(DATA, folder)
        name = os.path.basename(folder)
        z = np.load(os.path.join(d, name + '.npz'), allow_pickle=False)
        ref = []
        sc = {}
        on = False
        for l in open(os.path.join(d, name + '.mhclo')):
            q = l.split()
            if not q or q[0].startswith('#'):
                continue
            if q[0] in ('x_scale', 'y_scale', 'z_scale'):
                sc['xyz'.index(q[0][0])] = (int(q[1]), int(q[2]), float(q[3]))
            elif q[0] == 'verts':
                on = True
            elif on:
                try:
                    float(q[0])
                except ValueError:
                    on = q[0] != 'delete_verts'
                    continue
                ref.append(
                    ([int(q[0])] * 3, [1, 0, 0], [0, 0, 0])
                    if len(q) == 1
                    else ([int(x) for x in q[:3]], [float(x) for x in q[3:6]], [float(x) for x in q[6:9]])
                )
        i = np.array([r[0] for r in ref])
        w = np.array([r[1] for r in ref])
        o = np.array([r[2] for r in ref])
        k = np.array([abs(s.v[sc[a][0], a] - s.v[sc[a][1], a]) / sc[a][2] if a in sc else 0.1 for a in range(3)])
        v = (s.v[i] * w[..., None]).sum(1) + o * k
        W = (s.w[i] * w[..., None]).sum(1)
        W = np.clip(W, 0, None)
        W /= W.sum(1, keepdims=True)
        return Mesh.quads(v, z['fvert'].astype(int), z['texco'].astype(float), z['fuvs'].astype(int), W)


class Mesh:
    """Triangles, with whatever hangs on their corners. All attributes are per vertex; vertices are split where UVs are."""

    def __init__(s, v, f, uv=None, w=None, mat='skin', **at):
        s.v = np.asarray(v, float)
        s.f = np.asarray(f, int)
        n = len(s.v)
        s.uv = np.zeros((n, 2)) if uv is None else np.asarray(uv, float)
        s.w = np.zeros((n, len(BONES)), np.float32) if w is None else np.asarray(w, np.float32)
        s.mat = mat
        s.at = {k: np.asarray(x, float) for k, x in at.items()}

    @staticmethod
    def quads(v, f, uv, t, w):
        key = np.stack([f.ravel(), t.ravel()], 1)
        u, inv = np.unique(key, axis=0, return_inverse=True)
        q = inv.reshape(f.shape)
        tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
        return Mesh(v[u[:, 0]], tri, uv[u[:, 1]], w[u[:, 0]])

    def copy(s):
        m = Mesh(s.v.copy(), s.f.copy(), s.uv.copy(), s.w.copy(), s.mat)
        m.at = {k: x.copy() for k, x in s.at.items()}
        m.__dict__.update({k: x for k, x in s.__dict__.items() if k not in m.__dict__})
        return m

    def weld(s):
        """For each vertex, the first one standing in the same place."""
        k = np.round(s.v * 2e4).astype(int)
        _, i, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
        return i[inv.ravel()], inv.ravel(), len(i)

    def normals(s):
        _, inv, n = s.weld()
        a, b, c = (s.v[s.f[:, i]] for i in range(3))
        fn = np.cross(b - a, c - a)
        N = np.zeros((n, 3))
        for i in range(3):
            np.add.at(N, inv[s.f[:, i]], fn)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        return N[inv]

    def compact(s):
        u, inv = np.unique(s.f, return_inverse=True)
        s.f = inv.reshape(s.f.shape)
        s.v, s.uv, s.w = s.v[u], s.uv[u], s.w[u]
        s.at = {k: x[u] for k, x in s.at.items()}
        return s

    def keep(s, faces):
        s.f = s.f[faces]
        return s.compact()

    def cut(s, d):
        """Keep where d > 0, cutting triangles cleanly along the line d = 0."""
        d = np.asarray(d, float)
        d = np.where(np.abs(d) < 1e-7, 1e-7, d)
        a = d[s.f] > 0
        k = a.sum(1)
        out = [s.f[k == 3]]
        new = []
        memo = {}
        base_n = len(s.v)

        def mid(i, j):
            q = (min(i, j), max(i, j))
            if q not in memo:
                memo[q] = base_n + len(new)
                new.append((q[0], q[1], d[q[0]] / (d[q[0]] - d[q[1]])))
            return memo[q]

        ex = []
        for t, m in zip(s.f[(k == 1) | (k == 2)], a[(k == 1) | (k == 2)]):
            if m.sum() == 1:
                i = int(np.argmax(m))
                p, q, r = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
                ex.append((p, mid(p, q), mid(p, r)))
            else:
                i = int(np.argmin(m))
                p, q, r = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
                x, y = mid(p, q), mid(p, r)
                ex += [(x, q, r), (x, r, y)]
        if new:
            i, j, t = (np.array(x) for x in zip(*new))
            L = lambda A: np.concatenate([A, A[i] + (A[j] - A[i]) * t.reshape(-1, *[1] * (A.ndim - 1))])
            s.v, s.uv, s.w = L(s.v), L(s.uv), L(s.w)
            s.at = {k: L(x) for k, x in s.at.items()}
        if ex:
            out.append(np.array(ex))
        s.f = np.concatenate(out).astype(int)
        return s.compact()

    @staticmethod
    def join(ms):
        off = 0
        v, f, uv, w = [], [], [], []
        for m in ms:
            v.append(m.v)
            f.append(m.f + off)
            uv.append(m.uv)
            w.append(m.w)
            off += len(m.v)
        keys = set().union(*[m.at for m in ms])
        r = Mesh(np.concatenate(v), np.concatenate(f), np.concatenate(uv), np.concatenate(w), ms[0].mat)
        r.at = {k: np.concatenate([m.at.get(k, np.zeros(len(m.v))) for m in ms]) for k in keys}
        return r
