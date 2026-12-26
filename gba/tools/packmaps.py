"""Cuts the painted places into 8x8 tiles the console can stream, works out what may stand in front of a walker, and picks 191 colours each.
   python3 packmaps.py <mapdir> <info.json> <outdir>"""
import sys, json, struct, numpy as np
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
src, info, out = sys.argv[1:4]; NC = 191; FIRE = 7
def rgb555(a): a = np.clip(np.round(a / 255 * 31), 0, 31).astype(np.uint16); return a[..., 0] | a[..., 1] << 5 | a[..., 2] << 10
def grade(a):
    """The small screen wants its darks lifted a little and its colours a little richer."""
    x = a.astype(np.float32) / 255; x = np.clip(x, 0, 1) ** 0.86 * 1.04; l = x @ np.array([.3, .59, .11], np.float32); return np.clip((l[..., None] + (x - l[..., None]) * 1.18) * 255, 0, 255)
def one(z):
    id, (X0, Y0, w, h) = z['id'], z['frame']; W, H = w * 8, h * 8; rd = lambda e: np.frombuffer(open(f'{src}/{id}.{e}', 'rb').read(), np.uint8).reshape(H, W, 3)
    col, dawn, dep = grade(rd('col')), grade(rd('dawn')), rd('dep'); hgt = dep[..., 0].astype(int); key = dep[..., 1].astype(int) | dep[..., 2].astype(int) << 8
    # flames get colours of their own, so that they can flicker
    r, g, b = col[..., 0], col[..., 1], col[..., 2]; fire = (r > 215) & (r - b > 62) & (g > 105)
    im = Image.fromarray(col.astype(np.uint8)); ys, xs = np.where(~fire); pick = np.random.default_rng(1).permutation(len(ys))[:260000]; px = col[ys[pick], xs[pick]].astype(np.uint8)
    n = NC - (FIRE if fire.sum() > 30 else 0); q = Image.fromarray(px.reshape(1, -1, 3)).quantize(n, Image.Quantize.MEDIANCUT, kmeans=4); pal = np.array(q.getpalette()[:n * 3]).reshape(-1, 3)
    P = Image.new('P', (1, 1)); P.putpalette(list(pal.flatten()) + list(pal[0]) * (256 - n)); idx = np.array(im.quantize(palette=P, dither=Image.Dither.NONE)); idx = np.minimum(idx, n - 1)
    if n < NC:
        fp = col[fire].astype(np.uint8); fq = Image.fromarray(fp.reshape(1, -1, 3)).quantize(FIRE, Image.Quantize.MEDIANCUT, kmeans=4); f = np.array(fq.getpalette()[:FIRE * 3]).reshape(-1, 3); pal = np.concatenate([pal, f]); idx[fire] = n + np.minimum(np.array(fq).flatten(), FIRE - 1)
    pal = np.concatenate([pal, np.zeros((NC - len(pal), 3))]) if len(pal) < NC else pal
    dp = np.stack([np.bincount(idx.flatten(), dawn[..., c].flatten(), NC) for c in range(3)], 1) / np.maximum(1, np.bincount(idx.flatten(), minlength=NC))[:, None]
    I = (idx + 1).astype(np.uint8); T = I.reshape(h, 8, w, 8).transpose(0, 2, 1, 3).reshape(-1, 64)
    u, inv = np.unique(T, axis=0, return_inverse=True); cells = inv.reshape(h, w).astype(np.uint16); assert len(u) < 65536
    # what stands in front: pixels well above the ground, sorted by where they touch it
    ky = key - Y0 * 8; tall = (hgt > 5); py = np.arange(H)[:, None]; tall &= (ky - py) > 2; tt = tall.reshape(h, 8, w, 8).transpose(0, 2, 1, 3).reshape(-1, 64); kt = ky.reshape(h, 8, w, 8).transpose(0, 2, 1, 3).reshape(-1, 64)
    ov = [0]; ovi = np.zeros(w * h, np.uint16); tiles = {}; tl = []
    for c in np.where(tt.sum(1) >= 2)[0]:
        ks = np.sort(kt[c][tt[c]]); cl = [[ks[0]]]
        for k in ks[1:]:
            if k - cl[-1][-1] > 4 or k - cl[-1][0] > 11: cl.append([k])
            else: cl[-1].append(k)
        while len(cl) > 5: g_ = [cl[i + 1][0] - cl[i][-1] for i in range(len(cl) - 1)]; i = int(np.argmin(g_)); cl[i] += cl.pop(i + 1)
        ovi[c] = len(ov); ov.append(len(cl))
        for q_ in cl:
            t = np.where(tt[c] & (kt[c] >= q_[0]), T[c], 0).astype(np.uint8).tobytes()
            if t not in tiles: tiles[t] = len(tl); tl.append(t)
            ov += [int(np.mean(q_)), tiles[t]]
    assert len(ov) < 65536 and len(tl) < 65536
    o = f'{out}/map_{id}'; open(o + '.til', 'wb').write(u.tobytes()); open(o + '.cel', 'wb').write(cells.tobytes()); open(o + '.ovt', 'wb').write(b''.join(tl)); open(o + '.ovi', 'wb').write(ovi.tobytes()); open(o + '.ovd', 'wb').write(np.array(ov, np.uint16).tobytes())
    open(o + '.pal', 'wb').write(np.concatenate([rgb555(pal), rgb555(dp)]).astype(np.uint16).tobytes()); Image.fromarray(pal.astype(np.uint8)[idx]).save(f'{out}/{id}.png'); Image.fromarray(dp.astype(np.uint8)[idx]).save(f'{out}/{id}_dawn.png')
    tot = sum(map(len, [u.tobytes(), cells.tobytes(), b''.join(tl), ovi.tobytes()])) + len(ov) * 2; return f'{id}: {w}x{h} tiles, {len(u)} different, {len(tl)} cut-outs, {tot / 1048576:.2f} MB'
if __name__ == '__main__':
    with ProcessPoolExecutor(3) as ex:
        for r in ex.map(one, json.load(open(info))): print(r)
