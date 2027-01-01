"""python pack.py <folder> [names...]      puts baked figures into public/pack/people.bin and their pictures into public/tex/who/, leaving every other figure there alone.
The layout is the one tools/sculpt/build.ts writes and src/render/pack.ts reads, with a picture coordinate added."""

import sys, os, json, struct, gzip, glob, shutil, ast, numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '../../..')
BIN = os.path.join(ROOT, 'public/pack/people.bin')
WHO = os.path.join(ROOT, 'public/tex/who')
SMALL = os.path.join(ROOT, 'public/tex/s/who')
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


def d16(a):
    a = np.asarray(a).reshape(len(a), -1).astype(np.int64)
    d = np.diff(a, axis=0, prepend=0)
    d = ((d + 32768) % 65536) - 32768
    z = np.where(d < 0, -2 * d - 1, 2 * d).astype(np.uint16).T.ravel()
    return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()


def d8(a):
    a = np.asarray(a).reshape(len(a), -1).astype(np.int64)
    return (np.diff(a, axis=0, prepend=0) & 255).astype(np.uint8).T.ravel().tobytes()


def oct_(n):
    n = n / np.abs(n).sum(1, keepdims=True)
    x, y = n[:, 0], n[:, 1]
    neg = n[:, 2] < 0
    sx, sy = np.where(x >= 0, 1, -1), np.where(y >= 0, 1, -1)
    X = np.where(neg, (1 - np.abs(y)) * sx, x)
    Y = np.where(neg, (1 - np.abs(x)) * sy, y)
    return np.round(np.stack([X, Y], 1) * 127).astype(np.int8).astype(np.uint8)


def length(m):
    n = m['v']
    return (
        (m['i'] + m.get('shade', 0)) * 2
        + n * 6
        + n * 2
        + n * 4
        + n * 4
        + n
        + (n * 4 if m.get('uv') else 0)
        + (n * 8 if m['skin'] else 0)
    )


def read(p):
    if not os.path.exists(p):
        return {}
    b = open(p, 'rb').read()
    b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
    h = struct.unpack('<I', b[4:8])[0]
    o = 8 + h
    r = {}
    for m in json.loads(b[8:o]):
        k = length(m)
        r[m['name']] = (m, b[o : o + k])
        o += k
    assert o == len(b), (o, len(b))
    return r


def order(f, n):
    """Triangles and points in the order the graphics card likes, which also packs smaller."""
    import meshoptimizer as mo

    i = f.astype(np.uint32).ravel()
    d = np.zeros_like(i)
    mo.optimize_vertex_cache(d, i, len(i), n)
    r = np.zeros(n, np.uint32)
    mo.optimize_vertex_fetch_remap(r, d, len(d), n)
    return r[d].astype(np.int64), r.astype(np.int64)


def figure(z, name):
    v, f = z['v'], z['f']
    n = len(v)
    i, r = order(f, n)
    q = np.argsort(r)
    assert (np.sort(r) == np.arange(n)).all()
    v = v[q]
    g = lambda k: z[k][q]
    used = z['w'].sum(0) > 0
    keep = [k for k, (b, _) in enumerate(BONES) if k < 20 or used[20:].any()]
    w = g('w')[:, keep].copy()
    lost = ~(w.sum(1) > 1e-6)
    if lost.any():
        from scipy.spatial import cKDTree

        ok = np.where(~lost)[0]
        w[lost] = w[ok[cKDTree(v[ok]).query(v[lost])[1]]]  # a strap that no bone claimed goes with whatever it touches
    J = np.argsort(-w, 1)[:, :4]
    W = np.take_along_axis(w, J, 1)
    W /= W.sum(1, keepdims=True)
    W = np.round(W * 255).astype(int)
    W[:, 0] += 255 - W.sum(1)
    J = np.where(W > 0, J, 0)
    lo, hi = v.min(0), v.max(0)
    P, R = z['P'], z['R']
    bn = [
        dict(
            name=BONES[k][0],
            parent=-1 if BONES[k][1] is None else [BONES[x][0] for x in keep].index(BONES[k][1]),
            pos=P[k].round(5).tolist(),
            rot=R[k].ravel().round(6).tolist(),
        )
        for k in keep
    ]
    names = [b['name'] for b in bn]
    at = lambda b, off: dict(
        bone=b,
        pos=(P[names.index(b)] + R[names.index(b)] @ np.array(off)).round(5).tolist(),
        rot=R[names.index(b)].ravel().round(6).tolist(),
    )
    meta = ast.literal_eval(str(z['meta']))
    t = meta['height'] / 1.8
    m = dict(
        name=name,
        v=n,
        i=len(i),
        min=lo.round(5).tolist(),
        max=hi.round(5).tolist(),
        skin=True,
        uv=True,
        bones=bn,
        sockets=dict(
            handL=at('handL', (0, -0.09 * t, 0)),
            handR=at('handR', (0, -0.09 * t, 0)),
            head=at('head', (0, 0, 0)),
            back=at('chest', (0, 0.06, -0.17 * t)),
        ),
        meta=meta,
    )
    col = np.column_stack([np.round(g('gc') * 255), np.round(np.clip(g('ao'), 0, 1) * 255)])
    par = np.column_stack([np.full(n, 128), np.zeros(n), np.round(g('glow') * 255), np.round(g('tint') * 255)])
    body = (
        d16(i[:, None])
        + d16(np.round((v - lo) / (hi - lo) * 65535))
        + d8(oct_(g('n')))
        + d8(col)
        + d8(par)
        + d8(np.zeros((n, 1)))
        + d16(np.round(np.clip(g('uv'), 0, 1) * 65535))
        + d8(J)
        + d8(W)
    )
    assert len(body) == length(m), (len(body), length(m))
    return m, body


def write(p, r):
    d = json.dumps([m for m, _ in r.values()], separators=(',', ':')).encode()
    open(p, 'wb').write(
        gzip.compress(struct.pack('<II', 0x47525653, len(d)) + d + b''.join(b for _, b in r.values()), 9, mtime=0)
    )


if __name__ == '__main__':
    src = sys.argv[1]
    names = sys.argv[2:] or sorted(
        os.path.basename(x)[:-4] for x in glob.glob(src + '/*.npz') if not x.endswith('_raw.npz')
    )
    r = read(BIN)
    os.makedirs(WHO, exist_ok=True)
    os.makedirs(SMALL, exist_ok=True)
    for n in names:
        z = np.load(f'{src}/{n}.npz', allow_pickle=False)
        r[n] = figure(z, n)
        for x in ('', '_n'):
            shutil.copy(f'{src}/{n}{x}.webp', WHO)
            im = Image.open(f'{src}/{n}{x}.webp')
            im.resize((im.width // 2, im.height // 2), Image.BOX).save(
                f'{SMALL}/{n}{x}.webp', quality=86 if x else 82, method=6, exact=True
            )
        print(n, r[n][0]['v'], 'points', r[n][0]['i'] // 3, 'triangles', len(r[n][0]['bones']), 'bones')
    write(BIN, dict(sorted(r.items())))
    print('people.bin', os.path.getsize(BIN) // 1024, 'kB,', len(r), 'figures')
    print('now: npx tsx tools/sculpt/thin.ts')  # their shadows, and the lighter set for phones
