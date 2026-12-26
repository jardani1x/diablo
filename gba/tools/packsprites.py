"""Turns drawn figures into hardware sprites: 15 colours sorted dark to light, frames trimmed and covered with as few sprite pieces as is sensible.
   python3 packsprites.py <figdir> <outdir> [sheet.png]
   <name>.spr: u16 frames, u16 most tiles; per frame u32 offset of tiles, u8 pieces, u8 tiles, u8 x 2 spare; pieces are packed after: s8 x, s8 y, u8 shape|size<<2, u8 first tile."""
import sys, json, struct, numpy as np, os
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
src, out = sys.argv[1:3]
SHAPES = [(8, 8, 0, 3), (4, 8, 2, 3), (8, 4, 1, 3), (4, 4, 0, 2), (2, 4, 2, 2), (4, 2, 1, 2), (1, 4, 2, 1), (4, 1, 1, 1), (2, 2, 0, 1), (1, 2, 2, 0), (2, 1, 1, 0), (1, 1, 0, 0)]
ANIMS = ['idle', 'walk', 'atk', 'cast', 'atk2', 'hurt', 'die']
HEROES = {'amazon', 'sorcerer', 'barbarian', 'paladin', 'druid', 'assassin'}
def hero_grade(a, on):
    """Heroes: a little local sharpening so that plates, straps and faces keep their edges at thirty pixels, deeper darks, quieter colours."""
    x = (a.astype(np.float32) / 255) ** 0.86; m = on.astype(np.float32); s = np.zeros_like(x); n = np.zeros_like(m)
    for dy, dx, k in ((0, 1, 1), (0, -1, 1), (1, 0, 1), (-1, 0, 1), (1, 1, .6), (1, -1, .6), (-1, 1, .6), (-1, -1, .6)): mm = np.roll(m, (dy, dx), (1, 2)); s += np.roll(x * m[..., None], (dy, dx), (1, 2)) * k; n += mm * k
    blur = np.where(n[..., None] > 0, s / np.maximum(n, 1e-6)[..., None], x); d = (x - blur) @ np.array([.3, .59, .11], np.float32); x = x + d[..., None] * 0.42; x = np.clip(x * 1.18 - 0.04, 0, 1); l = x @ np.array([.3, .59, .11], np.float32); return np.clip((l[..., None] + (x - l[..., None]) * 1.12) * 255, 0, 255)
def grade(a):
    x = a.astype(np.float32) / 255; x = x ** 0.8 * 1.1; l = x @ np.array([.3, .59, .11], np.float32); return np.clip((l[..., None] + (x - l[..., None]) * 1.22) * 255, 0, 255)
def palette(px, n, seed=0):
    """k-means in a space where the eye's differences are roughly even."""
    from scipy.cluster.vq import kmeans2
    rng = np.random.default_rng(seed); p = px[rng.permutation(len(px))[:30000]].astype(np.float32); w = np.array([.55, .77, .33], np.float32) * 1; q = (p / 255) ** 0.8 * w
    im = Image.fromarray(p.astype(np.uint8).reshape(1, -1, 3)).quantize(n, Image.Quantize.MEDIANCUT); st = np.array(im.getpalette()[:n * 3], np.float32).reshape(-1, 3); st = (st / 255) ** 0.8 * w
    c, _ = kmeans2(q, st, iter=12, minit='matrix', missing='warn'); c = c[~np.isnan(c).any(1)]; c = np.clip((c / w), 0, 1) ** 1.25 * 255; return c[np.argsort(c @ [.3, .59, .11])]
def nearest(im, pal):
    w = np.array([.55, .77, .33], np.float32); a = (np.maximum(im.reshape(-1, 3), 0) / 255) ** 0.8 * w; b = (pal / 255) ** 0.8 * w; return ((a[:, None] - b[None]) ** 2).sum(-1).argmin(1).reshape(im.shape[:-1])
def rgb555(a): a = np.clip(np.round(np.asarray(a) / 255 * 31), 0, 31).astype(np.uint16); return a[..., 0] | a[..., 1] << 5 | a[..., 2] << 10
def cover(m):
    """Pieces over a grid of used 8x8 cells: every used cell in exactly one piece, little waste, few pieces."""
    m = m.copy(); h, w = m.shape; done = np.zeros_like(m); res = []
    while m.any():
        best = None
        for sw, sh, a, b in SHAPES:
            for y in range(0, max(1, h - sh + 1)):
                for x in range(0, max(1, w - sw + 1)):
                    if x + sw > w or y + sh > h: continue
                    if done[y:y + sh, x:x + sw].any(): continue
                    n = int(m[y:y + sh, x:x + sw].sum())
                    if not n: continue
                    s = n - (sw * sh - n) * 0.9 - 1.4
                    if best is None or s > best[0]: best = (s, x, y, sw, sh, a, b)
        _, x, y, sw, sh, a, b = best; m[y:y + sh, x:x + sw] = False; done[y:y + sh, x:x + sw] = True; res.append((x, y, sw, sh, a, b))
    return res
def encode(frames, ax, ay):
    """frames: [n, h, w] of colour numbers 0..15. Returns header and data."""
    n, h, w = frames.shape; P = np.zeros((n, h + 72, w + 72), np.uint8); P[:, :h, :w] = frames; heads = []; pieces = b''; tiles = b''; most = 0; mp = 0
    for f in P:
        ys, xs = np.where(f > 0)
        if not len(ys): heads.append((len(tiles), len(pieces), 0, 0)); continue
        y0, x0, y1, x1 = ys.min(), xs.min(), ys.max() + 1, xs.max() + 1; best = None
        for oy in range(8):
            for ox in range(8):
                a, b = y0 - oy, x0 - ox; H = (y1 - a + 7) // 8; W = (x1 - b + 7) // 8; g = np.zeros((H * 8, W * 8), bool); aa, bb = max(a, 0), max(b, 0); g[aa - a:, bb - b:] = f[aa:a + H * 8, bb:b + W * 8] > 0
                c = int(g.reshape(H, 8, W, 8).any((1, 3)).sum()) + 0.01 * (ox + oy)
                if best is None or c < best[0]: best = (c, a, b, H, W)
        _, a, b, H, W = best; g = np.zeros((H * 8, W * 8), np.uint8); aa, bb = max(a, 0), max(b, 0); g[aa - a:, bb - b:] = f[aa:a + H * 8, bb:b + W * 8]; cells = g.reshape(H, 8, W, 8).transpose(0, 2, 1, 3)
        # wide figures are covered in blocks so that the search stays quick
        cv = cover(cells.any((2, 3))); t = 0; ps = b''; td = b''
        for x, y, sw, sh, sa, sz in cv:
            ps += struct.pack('<bbBB', int(np.clip(x * 8 + b - ax, -128, 127)), int(np.clip(y * 8 + a - ay, -128, 127)), sa | sz << 2, t)
            for j in range(sh):
                for i in range(sw): c = cells[y + j, x + i]; td += (c[:, 0::2] | c[:, 1::2] << 4).astype(np.uint8).tobytes(); t += 1
        heads.append((len(tiles), len(pieces), len(cv), t)); tiles += td; pieces += ps; most = max(most, t); mp = max(mp, len(cv)); assert t < 256
    hd = struct.pack('<HH', n, most); base = 4 + n * 8 + len(pieces); base += -base % 4
    for to, po, np_, nt in heads: hd += struct.pack('<IHBB', base + to, 4 + n * 8 + po, np_, nt)
    hd += pieces; hd += b'\0' * (-len(hd) % 4); assert len(hd) == base; return hd + tiles, most, mp
def one(name):
    j = json.load(open(f'{src}/{name}.json')); w, h = j['w'], j['h']; a = np.frombuffer(open(f'{src}/{name}.rgba', 'rb').read(), np.uint8).reshape(-1, h, w, 4); on = a[..., 3] > 127; col = hero_grade(a[..., :3], on) if name in HEROES else grade(a[..., :3])
    # a dark edge on the shadow side keeps small figures readable on a busy floor
    pad = np.pad(on, ((0, 0), (1, 1), (1, 1))); under = ~pad[:, 2:, 1:-1]; side = ~pad[:, 1:-1, 2:] | ~pad[:, 1:-1, :-2] | ~pad[:, :-2, 1:-1]; col[on & under] *= 0.42; col[on & side & ~under] *= 0.72
    px = col[on]; pal = palette(px, 15); idx = np.where(on, nearest(col, pal) + 1, 0).astype(np.uint8); data, most, mp = encode(idx, j['ax'], j['ay'])
    pal = np.concatenate([[[0, 0, 0]], pal, np.zeros((15 - len(pal), 3))]); open(f'{out}/{name}.spr', 'wb').write(data); open(f'{out}/{name}.pal', 'wb').write(rgb555(pal).astype(np.uint16).tobytes())
    dirs = sorted({f[0] for f in j['frames']}); per = len(j['frames']) // len(dirs); st = {}
    for i, f in enumerate(j['frames'][:per]): st.setdefault(f[1], [i, 0]); st[f[1]][1] += 1
    cols = 30; im = np.zeros((h, w * min(per, cols), 3), np.uint8) + 60; row = idx[per * min(1, len(dirs) - 1):][:min(per, cols)]; im[:] = np.where((np.concatenate(list(row), 1) > 0)[..., None], pal.astype(np.uint8)[np.concatenate(list(row), 1)], 70)
    return name, dict(per=per, dirs=len(dirs), most=most, pieces=mp, anims={k: st[k] for k in ANIMS if k in st}, bytes=len(data)), im
if __name__ == '__main__':
    names = [f[:-5] for f in sorted(os.listdir(src)) if f.endswith('.json') and f != 'props.json']; names.sort(key=lambda n: -os.path.getsize(f'{src}/{n}.rgba')); meta = {}; ims = {}
    with ProcessPoolExecutor(4) as ex:
        for n, m, im in ex.map(one, names): meta[n] = m; ims[n] = im; print(f"{n}: {m['per']}x{m['dirs']} frames, most {m['most']} tiles in {m['pieces']} pieces, {m['bytes'] / 1024:.0f} KB")
    json.dump(meta, open(f'{out}/sprites.json', 'w')); print(f"total {sum(m['bytes'] for m in meta.values()) / 1048576:.2f} MB")
    if len(sys.argv) > 3:
        o = Image.new('RGB', (max(i.shape[1] for i in ims.values()), sum(i.shape[0] for i in ims.values())), (30, 30, 34)); y = 0
        for n in sorted(ims): o.paste(Image.fromarray(ims[n]), (0, y)); y += ims[n].shape[0]
        o.save(sys.argv[3])
