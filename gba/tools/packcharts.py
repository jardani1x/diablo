"""Shrinks the painted places into charts: a small one that slides under the hero in the corner, and a larger one for the map page.
   python3 packcharts.py <builddir>      (after packmaps.py and bake/data.ts)
Every spot of a chart also carries the number of the 2 m square of ground it shows, so that the game can light it once somebody has been there. Those numbers are shaken a little, which gives lit ground a soft edge instead of a staircase."""
import sys, re, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
B = sys.argv[1].rstrip('/') + '/' if len(sys.argv) > 1 else 'build/'; SMALL, LARGE, SIDE = 10, 4, 36
src = open(B + 'data.c').read(); ZONES = [(m[5], *(int(m[i]) for i in range(1, 5))) for m in re.finditer(r'", \d+, (\d+), (\d+), \d, \w+, (-?\d+), (-?\d+), \d+, \d+, map_(\w+)_til', src)]
def rgb555(a): a = np.clip(np.round(np.asarray(a, float) * 31), 0, 31).astype(np.uint16); return a[..., 0] | a[..., 1] << 5 | a[..., 2] << 10
def ground(n, w, h):
    b = np.array([int(v) for v in re.search(r'walk_%s\[\] = \{([^}]*)\}' % n, src)[1].strip(',').split(',')], np.uint8).reshape(h * 4, w // 2); g = np.unpackbits(b, axis=1, bitorder='little').astype(bool)
    lab, k = nd.label(~g); size = nd.sum(~g, lab, range(k + 1)); return g | (size[lab] < 40)          # a rock is not a wall
def lay(n, w, h, ox, oy, k, shake):
    """The painting at one k-th, and for every spot of it: where on the ground, on walkable ground or not, and which square."""
    im = Image.open(f'{B}{n}.png').convert('RGB'); W, H = im.width // k, im.height // k; t = np.asarray(im.crop((0, 0, W * k, H * k)).resize((W, H), Image.LANCZOS), np.float32) / 255
    Y, X = np.mgrid[0:H, 0:W]; a, b = ((X + .5) * k + ox) / 16, ((Y + .5) * k + oy) / 11; x, y = (a + b) / 2, (b - a) / 2; g = ground(n, w, h)
    on = lambda x, y: (x >= 0) & (y >= 0) & (x < w) & (y < h) & g[np.clip((y * 4).astype(int), 0, h * 4 - 1), np.clip((x * 4).astype(int), 0, w * 4 - 1)]
    # blue-ish noise: random, then pushed away from its neighbours
    r = np.random.default_rng(7); no = [r.random((H, W)) for _ in range(2)]; no = [(v - nd.gaussian_filter(v, 1.2, mode='wrap')) for v in no]; no = [(np.argsort(np.argsort(v, axis=None)).reshape(H, W) / v.size - .5) * 2 * shake for v in no]
    cx, cy = np.floor((x + no[0]) / 2).astype(int), np.floor((y + no[1]) / 2).astype(int); ok = (cx >= 0) & (cy >= 0) & (cx < (w + 1) // 2) & (cy < (h + 1) // 2); cell = np.where(ok, cx + cy * SIDE, 0x7ff); return t, on(x, y), cell
def edges(on):
    """Walls: the first spots of floor under them. The far walls catch the light, the near ones are only hinted at."""
    up = np.zeros_like(on); up[1:] = on[:-1]; dn = np.zeros_like(on); dn[:-1] = on[1:]; lf = np.zeros_like(on); lf[:, 1:] = on[:, :-1]; rt = np.zeros_like(on); rt[:, :-1] = on[:, 1:]; return on & ~up, on & up & (~dn | ~lf | ~rt)
TONES = 6 # of ground; then a near wall and a far wall
def small(z):
    n, w, h, ox, oy = z; t, on, cell = lay(n, w, h, ox, oy, SMALL, .75); far, near = edges(on); l = t @ np.array([.35, .5, .15], np.float32); vis = l > .035
    # tones by how much of the place is darker, so that every place uses all of them; pools of lamplight stay the brightest
    v = l[vis & on]; q = np.quantile(v, [.12, .38, .64, .85, .96]); tone = np.digitize(l, q); tone = np.where(on, np.maximum(tone, 1), np.minimum(np.digitize(l, q) // 2, 2)); ramp = []
    for i in range(TONES):
        c = t[vis & (tone == i)].mean(0) if (vis & (tone == i)).any() else np.array([.1, .1, .1]); c = c / max(c @ [.35, .5, .15], 1e-3); m = 1.; c = m + (c - m) * 1.15; ramp.append(np.clip(c * [.07, .15, .24, .35, .49, .68][i], 0, 1))
    tone = np.where(near, 6, np.where(far, 7, tone)); void = ~vis & ~on; cell = np.where(void, 0x7ff, cell); return (cell | tone << 11).astype(np.uint16), np.array(ramp)
def large(z):
    """The map page: the painting itself, 64 colours, each kept three ways (remembered, by lantern light, just found), and a night sky of faint lines for the rest."""
    n, w, h, ox, oy = z; t, on, cell = lay(n, w, h, ox, oy, LARGE, .6); lum = np.array([.35, .5, .15], np.float32); H, W = on.shape
    soft = np.stack([nd.gaussian_filter(t[..., c], 1.4) for c in range(3)], 2); t = np.clip(t + (t - soft) * .55, 0, 1); l = t @ lum; vis = nd.gaussian_filter(l, 1.5) > .022; q = np.quantile(l[vis & on], .9)
    t = np.clip(t / q * .74, 0, 1) ** .82; l = (t @ lum)[..., None]; t = np.clip(l + (t - l) * 1.2, 0, 1); far, near = edges(on); t[far] = t[far] * .45 + np.array([.8, .6, .27]) * .55; t[near] = t[near] * .7 + np.array([.55, .38, .16]) * .3
    void = ~vis & ~on; cell = np.where(void, 0x7ff, cell); px = (t[~void] * 255).astype(np.uint8); u = np.random.default_rng(1).permutation(len(px))[:200000]; pal = np.array(Image.fromarray(px[u].reshape(1, -1, 3)).quantize(64, Image.Quantize.MEDIANCUT, kmeans=4).getpalette()[:192]).reshape(-1, 3); P = Image.new('P', (1, 1)); P.putpalette(list(pal.flatten()) + list(pal[0]) * 192)
    idx = np.minimum(np.array(Image.fromarray((t * 255).astype(np.uint8)).quantize(palette=P, dither=Image.Dither.NONE)), 63).astype(np.uint8); c = pal / 255.; g = (c @ lum)[:, None]
    dim = np.clip((g + (c - g) * .62) * np.array([.5, .55, .68]), 0, 1); lit = np.clip(c * np.array([1.1, 1.0, .88]) + .015, 0, 1); hot = np.clip(g * np.array([1.25, .9, .42]) * 1.25 + np.array([.22, .13, .03]), 0, 1)
    # the unlit part: lines every 8 m of ground, the way the squares of a chart lie, and a little grain
    Y, X = np.mgrid[0:H, 0:W]; a, b = ((X + .5) * LARGE + ox) / 16, ((Y + .5) * LARGE + oy) / 11; x, y = (a + b) / 2, (b - a) / 2; r = np.random.default_rng(2); m = np.minimum(np.abs((x + 4) % 8 - 4), np.abs((y + 4) % 8 - 4)); night = np.where(m < .17, 3, 0) + (r.random((H, W)) < .12); return (cell | night << 11).astype(np.uint16), idx, dim, lit, hot
def glass():
    """What the small chart lies on: 0 outside, 1 smoke, 2 smoke within reach of the lantern, and a brass rim."""
    y, x = np.mgrid[0:64, 0:64] - 31.5; d = np.hypot(x, y); r = np.random.default_rng(4); n = r.random((64, 64)); n = n - nd.gaussian_filter(n, 1.); g = np.where(d > 32, 0, np.where(d > 30.9, 10, np.where(d + n * 7 < 15, 2, 1))); a = np.arctan2(y, x); g = np.where((d > 30.9) & (d <= 32) & (np.sin(a * 2 + 1.57) ** 2 > .985), 14, g) # four bright studs
    T = lambda a: a.reshape(8, 8, 8, 8).transpose(0, 2, 1, 3).reshape(-1, 8); t = T(g); w = np.zeros(len(t), np.uint32)
    for i in range(8): w |= t[:, i].astype(np.uint32) << np.uint32(4 * i)
    return w.tobytes()
def frame():
    """The brass round the map page, from the frame of the other pages, in 24 colours of its own from 16 up."""
    p = np.frombuffer(open(B + 'panel.bin', 'rb').read(), np.uint8).reshape(160, 240); v = np.frombuffer(open(B + 'ui.pal', 'rb').read(), np.uint16); c = np.stack([v & 31, v >> 5 & 31, v >> 10 & 31], 1)[p] * 255 // 31; m = np.ones((160, 240), bool); m[EDGE:160 - EDGE, EDGE:240 - EDGE] = False
    q = Image.fromarray(c[m].astype(np.uint8).reshape(1, -1, 3)).quantize(24, Image.Quantize.MEDIANCUT, kmeans=4); o = np.zeros((160, 240), np.uint8); o[m] = 16 + np.minimum(np.array(q).flatten(), 23); return o, np.array(q.getpalette()[:72]).reshape(-1, 3) / 255
EDGE = 12
if __name__ == '__main__':
    J = {}; W_ = lambda f, b: open(B + f, 'wb').write(b); fo, fp = frame(); W_('chartframe.bin', fo.tobytes()); W_('glass.bin', glass()); ink = np.frombuffer(open(B + 'ui.pal', 'rb').read(), np.uint16)[:16]
    for z in ZONES:
        a, r = small(z); cel, idx, dim, lit, hot = large(z); f = f'chart_{z[0]}.'; W_(f + 'sml', a.tobytes()); W_(f + 'big', idx.tobytes()); W_(f + 'cel', cel.tobytes()); J[z[0]] = [a.shape[1], a.shape[0], idx.shape[1], idx.shape[0]]
        pal = np.zeros(16 + 256, np.uint16); pal[:16] = rgb555([[0, 0, 0], [.03, .03, .045], *r, [.42, .3, .13], [.66, .48, .2], [.62, .45, .2], [.4, .85, .4], [.45, .62, 1], [1, .5, .12], [.98, .78, .38], [1, 1, .9]])
        p = pal[16:]; p[:16] = ink; p[16:40] = rgb555(fp); p[40:56] = rgb555(np.array([[.035, .035, .06], [.05, .05, .08], [.05, .05, .08], [.085, .085, .13], [.1, .1, .145]] + [[0, 0, 0]] * 11)); p[64:128] = rgb555(dim); p[128:192] = rgb555(lit); p[192:256] = rgb555(hot); W_(f + 'pal', pal.tobytes()); print(z[0], J[z[0]], (a.nbytes + idx.nbytes + cel.nbytes) >> 10, 'KB')
    import json; json.dump(J, open(B + 'charts.json', 'w'))
