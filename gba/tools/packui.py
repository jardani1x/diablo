"""Interface art for the handheld: letters, icons, windows, portraits, the title, the frame, and the drawn effects.
   python3 packui.py <figdir> <outdir> [preview.png]"""
import sys, json, io, gzip, struct, os, numpy as np
from PIL import Image, PcfFontFile, ImageFont, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(__file__)); figs, out = sys.argv[1:3]; ROOT = os.path.join(os.path.dirname(__file__), '..', '..'); UI = ROOT + '/public/ui/'; SRC = ROOT + '/src/ui/'
import importlib.util
sys_argv = sys.argv; sys.argv = ['x', figs, out]; import packsprites as ps; sys.argv = sys_argv
W = lambda n, b: open(f'{out}/{n}', 'wb').write(bytes(b))
def rgb555(a): a = np.clip(np.round(np.asarray(a, float) / 255 * 31), 0, 31).astype(np.uint16); return (a[..., 0] | a[..., 1] << 5 | a[..., 2] << 10).astype(np.uint16)
def tiles4(a):
    """[h, w] colour numbers to 4-bit tiles, row by row."""
    h, w = a.shape; c = a.reshape(h // 8, 8, w // 8, 8).transpose(0, 2, 1, 3).reshape(-1, 8, 8); return (c[..., 0::2] | c[..., 1::2] << 4).astype(np.uint8).tobytes()
# ---------------------------------------------------------------- colours shared by every screen: 0 clear, 1 panel, 2 black, then inks
INK = [(0, 0, 0), (20, 15, 14), (4, 4, 8), (104, 92, 76), (172, 156, 128), (240, 226, 196), (110, 74, 30), (186, 130, 48), (248, 196, 88), (118, 158, 255), (250, 232, 100), (238, 134, 52), (128, 214, 104), (236, 78, 62), (142, 132, 122), (74, 58, 44)]
# ---------------------------------------------------------------- letters: two bits a pixel, one 32-bit word a row
def pcf(name):
    p = '/usr/share/fonts/X11/75dpi/'; n = p + name + '-ISO8859-1.pcf.gz'; f = PcfFontFile.PcfFontFile(io.BytesIO(gzip.open(n if os.path.exists(n) else p + name + '.pcf.gz').read())); g = {}
    for c in range(32, 256):
        q = f.glyph[c]
        if q: (dx, dy), (l, t, r, b), _, im = q; g[c] = (dx, l, t, np.array(im.convert('L')) > 0 if r > l and b > t else np.zeros((0, 0), bool))
    return g
def font(name, h, base, glyphs):
    """glyphs: code -> (advance, left, top relative to the baseline, levels 0..3)."""
    adv = bytearray(224); rows = np.zeros((224, h), np.uint32)
    for c, (dx, l, t, a) in glyphs.items():
        a = np.asarray(a, int); k = max(0, -l); adv[c - 32] = min(16, max(dx, 1))
        for y in range(a.shape[0]):
            yy = base + t + y
            if 0 <= yy < h:
                for x in range(a.shape[1]):
                    xx = x + l
                    if a[y, x] and 0 <= xx < 16: rows[c - 32, yy] |= int(a[y, x]) << (xx * 2)
    W(f'font_{name}.bin', struct.pack('<HH', h, base) + bytes(adv) + rows.tobytes()); return adv, rows
small = {c: (dx + 2 * (c == 32), l, t, a * 3) for c, (dx, l, t, a) in pcf('timR10').items()}; font('small', 13, 10, small)
F = ImageFont.truetype(ROOT + '/node_modules/@fontsource/grenze-gotisch/files/grenze-gotisch-latin-600-normal.woff', 20); big = {}
for c in range(32, 127):
    ch = chr(c); im = Image.new('L', (40, 40)); ImageDraw.Draw(im).text((8, 26), ch, 255, font=F, anchor='ls'); a = np.array(im); bb = im.getbbox(); dx = round(F.getlength(ch))
    if not bb: big[c] = (max(dx, 4), 0, 0, np.zeros((0, 0), int)); continue
    q = a[bb[1]:bb[3], bb[0]:bb[2]]; big[c] = (dx + (1 if bb[2] - 8 > dx else 0), max(0, bb[0] - 8), bb[1] - 26, np.digitize(q, [56, 128, 196]))
font('big', 24, 18, big)
# ---------------------------------------------------------------- icons, windows, portraits, panel: one palette of 256
js = lambda n: json.load(open(SRC + n + '.json')); items, im_i = js('items'), Image.open(UI + 'items.webp').convert('RGBA'); glass, im_g = json.load(open(ROOT + '/gba/art/glass.json'))['map'], Image.open(ROOT + '/gba/art/glass.webp').convert('RGBA'); faces, im_f = js('faces')['map'], Image.open(UI + 'faces.webp').convert('RGBA')
def lift(im, g=0.85, s=1.12):
    a = np.array(im).astype(np.float32); x = (a[..., :3] / 255) ** g; l = x @ np.array([.3, .59, .11], np.float32); a[..., :3] = np.clip((l[..., None] + (x - l[..., None]) * s) * 255, 0, 255); return a
def fit(im, w, h, turn=0):
    im = im.crop(im.getbbox())
    if turn: im = im.rotate(turn, Image.BICUBIC, expand=True); im = im.crop(im.getbbox())
    r = min(w / im.width, h / im.height); im = im.resize((max(1, round(im.width * r)), max(1, round(im.height * r))), Image.LANCZOS); o = Image.new('RGBA', (w, h)); o.paste(im, ((w - im.width) // 2, (h - im.height) // 2)); return o
FAMS = ['bow', 'wand', 'great', 'mace', 'staff', 'dagger', 'head', 'mail', 'hands', 'feet', 'neck', 'ring']; LONG = {'bow', 'wand', 'great', 'mace', 'staff', 'dagger'}
crop = lambda im, a: im.crop((a[0], a[1], a[0] + a[2], a[1] + a[3]))
def bold(im, d):
    """Thickens thin things, so that a haft is still a haft at twenty-two pixels."""
    o = Image.new('RGBA', (im.width + 4 * d, im.height + 4 * d))
    for q in range(12): o.alpha_composite(im, (2 * d + round(d * np.cos(q * np.pi / 6)), 2 * d + round(d * np.sin(q * np.pi / 6))))
    o.alpha_composite(im, (2 * d, 2 * d)); return o
PART = {'bow': (1, 5), 'wand': (0.92, 3), 'great': (0.56, 4), 'mace': (0.66, 3), 'staff': (0.5, 4), 'dagger': (1, 3)}  # how much of a long weapon to show, from the business end, and how much to thicken it
def longicon(im, f):
    p, d = PART[f]; im = bold(im.crop(im.getbbox()), d).rotate(-35, Image.BICUBIC, expand=True); im = im.crop(im.getbbox()); q = round(max(im.size) * p); o = Image.new('RGBA', (q, q)); o.paste(im, (q - im.width, 0) if p < 1 else ((q - im.width) // 2, (q - im.height) // 2)); o = o.resize((21, 21), Image.LANCZOS); r = Image.new('RGBA', (22, 22)); r.paste(o, (0, 1)); return r
crisp = lambda im: Image.merge('RGBA', (*im.convert('RGB').filter(ImageFilter.UnsharpMask(1, 70, 0)).split(), im.getchannel('A')))
icons = [lift(crisp(longicon(crop(im_i, items['map'][f'{f}{t}']), f) if f in LONG else fit(crop(im_i, items['map'][f'{f}{t}']), 22, 22)), 0.72, 1.2) for f in FAMS for t in range(5)] + [lift(fit(crop(im_i, items['map'][k]), 22, 22), 0.8) for k in ['red', 'gold', 'relic_heart']]
SK = [['splitshot', 'coalshaft', 'vault', 'blackrain'], ['cinderbolt', 'winterring', 'forkedtongue', 'fallennoon'], ['cleave', 'felldrop', 'howl', 'worldsplitter'], ['sunlance', 'charge', 'hallowedground', 'executionbell'], ['landslip', 'strangleroot', 'pack', 'gale'], ['fanofknives', 'shadowstep', 'cloakofash', 'firepot']]
HERO = ['amazon', 'sorcerer', 'barbarian', 'paladin', 'druid', 'assassin']; NPC = ['ysolde', 'dunstan', 'agnes', 'thimblerig', 'maud', 'pell']
gl = lambda k: crop(im_g, [*glass[k][:2], 120, 152]); wins = [lift(gl(k).resize((32, 40), Image.LANCZOS), 0.85) for r in SK for k in r]
hero = [lift(crop(im_f, faces['hero_' + k]).resize((80, 96), Image.LANCZOS), 0.85) for k in HERO]
vel = lift(Image.open(UI + 'vellum.webp').convert('RGBA').resize((240, 240), Image.LANCZOS).crop((0, 0, 240, 160)), 0.92, 1.1); fr = Image.open(UI + 'frame.webp').convert('RGBA'); k = 0.27; f2 = fr.resize((round(640 * k), round(640 * k)), Image.LANCZOS); n = f2.width; C = 26
panel = Image.fromarray(vel.astype(np.uint8), 'RGBA').convert('RGBA'); fo = Image.new('RGBA', (240, 160))
for (sx, sy, dx, dy) in [(0, 0, 0, 0), (n - C, 0, 240 - C, 0), (0, n - C, 0, 160 - C), (n - C, n - C, 240 - C, 160 - C)]: fo.paste(f2.crop((sx, sy, sx + C, sy + C)), (dx, dy))
t = f2.crop((C, 0, n - C, 14)).resize((240 - 2 * C, 14), Image.LANCZOS); fo.paste(t, (C, 0)); t = f2.crop((C, n - 14, n - C, n)).resize((240 - 2 * C, 14), Image.LANCZOS); fo.paste(t, (C, 146)); t = f2.crop((0, C, 14, n - C)).resize((14, 160 - 2 * C), Image.LANCZOS); fo.paste(t, (0, C)); t = f2.crop((n - 14, C, n, n - C)).resize((14, 160 - 2 * C), Image.LANCZOS); fo.paste(t, (226, C)); panel.alpha_composite(fo); panel = np.array(panel).astype(np.float32); panel[..., 3] = 255
allp = np.concatenate([a[a[..., 3] > 127][:, :3] for a in icons * 2 + wins + hero + [panel]]); print(len(allp), 'pixels for the interface palette')
pal = np.concatenate([np.array(INK, float), ps.palette(allp, 224)]); pal = np.concatenate([pal, np.zeros((256 - len(pal), 3))]); W('ui.pal', rgb555(pal).tobytes()); real = pal[16:]
def idx8(a, p=None, off=16):
    p = real if p is None else p; h = ps.nearest(a[..., :3], p) + off; h[a[..., 3] <= 127] = 0; return h.astype(np.uint8)
B = lambda L: b''.join(idx8(a).tobytes() for a in L); W('icons.bin', B(icons)); W('windows.bin', B(wins)); W('heroes.bin', B(hero)); W('panel.bin', idx8(panel).tobytes())
# ---------------------------------------------------------------- full pictures
def picture(im, name, g=0.62):
    a = lift(im.resize((240, 160), Image.LANCZOS), g, 1.15)[..., :3]; p = ps.palette(a.reshape(-1, 3), 236); d = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - 0.47; b = a + np.tile(d, (40, 60))[..., None] * 9
    W(name + '.bin', (ps.nearest(b, p) + 16).astype(np.uint8).tobytes()); q = np.concatenate([np.array(INK, float), p]); q = np.concatenate([q, np.zeros((256 - len(q), 3))]); W(name + '.pal', rgb555(q).tobytes()); return q.astype(np.uint8)[ps.nearest(b, p) + 16]
title = picture(Image.open(UI + 'title.webp').convert('RGBA').crop((390, 0, 1740, 900)), 'title')
# ---------------------------------------------------------------- 4-bit pieces for play: portraits, skill squares, vessels
def four(a, n=15):
    on = a[..., 3] > 127; p = ps.palette(a[on][:, :3], n); i = np.where(on, ps.nearest(a[..., :3], p) + 1, 0).astype(np.uint8); return i, np.concatenate([[[0, 0, 0]], p, np.zeros((15 - len(p), 3))])
por = b''; pp = b''; prev = []
for k in ['npc_' + n for n in NPC] + ['boss_marrow']:
    a = lift(crop(im_f, faces[k]).crop((0, 0, 220, 220)).resize((64, 64), Image.LANCZOS), 0.8, 1.15); i, p = four(a); por += tiles4(i); pp += rgb555(p).tobytes(); prev.append(p.astype(np.uint8)[i])
W('faces.bin', por); W('faces.pal', pp); sq = b''; sp = b''; pv2 = []
for r in SK:
    for k in r: a = lift(gl(k).crop((14, 34, 106, 126)).resize((16, 16), Image.LANCZOS), 0.85); a[..., 3] = 255; i, p = four(a, 14); i = i + 1; p = np.concatenate([[[0, 0, 0], INK[7]], p[1:15]]); i[0, :] = i[-1, :] = i[:, 0] = i[:, -1] = 1; sq += tiles4(i); sp += rgb555(p).tobytes(); pv2.append(p.astype(np.uint8)[i])
W('squares.bin', sq); W('squares.pal', sp)
HUD = np.array([(0, 0, 0), (8, 6, 8), (58, 38, 18), (128, 86, 34), (206, 150, 62), (255, 226, 150), (74, 8, 12), (140, 16, 18), (206, 36, 28), (255, 128, 96), (12, 22, 78), (24, 52, 150), (52, 104, 218), (150, 200, 255), (26, 20, 24), (255, 255, 255)], float); W('hud.pal', rgb555(HUD).tobytes())
y, x = np.mgrid[0:32, 0:32]; r = np.hypot(x - 15.5, y - 15.5); lx = ((x - 15.5) * -0.6 + (y - 15.5) * -0.75) / 14
def orb(c, full):
    o = np.zeros((32, 32), int); s = lx * (r / 14) + (1 - (r / 14) ** 2).clip(0) * 0.75; g = np.digitize(s, [0.05, 0.42, 0.98]); inner = np.array([c, c + 1, c + 2, c + 3])[g] if full else np.where((r > 10) & (lx < -0.35), 2, 14); o = np.where(r < 13.2, inner, o); rim = np.digitize(-lx + 0.4 * np.sin(np.arctan2(y - 15.5, x - 15.5) * 12), [-0.6, 0.1, 0.8]); o = np.where((r >= 13) & (r < 15.4), np.array([5, 4, 3, 2])[rim], o); o = np.where((r >= 15.4) & (r < 16.2), 1, o); o[(np.hypot(x - 10, y - 9) < 1.9)] = 15 if full else 14; return o.astype(np.uint8)
W('orbs.bin', b''.join(tiles4(orb(c, f)) for c in (6, 10) for f in (0, 1)))
ph = np.zeros((16, 16), int); yy, xx = np.mgrid[0:16, 0:16]; q = np.hypot(xx - 7.5, (yy - 10) * 1.05); ph[q < 5.6] = 1; ph[q < 4.7] = 7; ph[(q < 4.7) & (yy < 9)] = 14; ph[(q < 3.4) & (xx < 7) & (yy > 9)] = 8; ph[(xx > 4) & (xx < 11) & (yy > 1) & (yy < 6)] = 1; ph[(xx > 5) & (xx < 10) & (yy > 2) & (yy < 7)] = 14; ph[(xx > 5) & (xx < 10) & (yy > 0) & (yy < 3)] = 4; ph[11, 5] = 15; ph[10, 5] = 9; W('phial.bin', tiles4(ph.astype(np.uint8)))
# ---------------------------------------------------------------- effects: brightness ramps, coloured by whichever palette bank is chosen
rng = np.random.default_rng(5); sheet = []; names = {}
def add(name, a): a = np.asarray(a); names[name] = (sum(len(q) // 32 for q in sheet), a.shape[1] // 8, a.shape[0] // 8); sheet.append(tiles4(a.astype(np.uint8)))
BAY = np.array([[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26], [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22], [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25], [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]]) / 64
def ramp(v, cut=0.12, dith=0.10):
    h, w = v.shape; b = np.tile(BAY, (h // 8, w // 8)) if h % 8 == 0 and w % 8 == 0 else np.zeros_like(v); v = v + (b - 0.5) * dith; return np.where(v > cut, np.clip(np.round(v * 15), 1, 15), 0).astype(np.uint8)
def noise(h, w, s, seed): g = np.random.default_rng(seed).random((h // s + 3, w // s + 3)); im = Image.fromarray((g * 255).astype(np.uint8)).resize(((w // s + 3) * s, (h // s + 3) * s), Image.BICUBIC); return np.array(im)[:h, :w] / 255.0
G = lambda h, w: np.mgrid[0:h, 0:w].astype(float) + 0.5
yy, xx = G(16, 32); add('shadow', (np.hypot((xx - 16) / 14, (yy - 8) / 6.5) < 1) * 1); yy, xx = G(8, 16); add('shadow2', (np.hypot((xx - 8) / 7, (yy - 4) / 3.4) < 1) * 1)
yy, xx = G(64, 64); e = np.hypot(xx / 63, yy / (63 * 11 / 16)); add('ring', ramp(np.clip(1 - np.abs(e - 0.93) / 0.075, 0, 1) ** 0.8 * (e < 1.01), 0.2)); an = np.arctan2(yy / 11 * 16, xx) * 180 / np.pi; add('disc', np.where(e >= 1, 0, np.where(e > 0.955, 13, np.where(e > 0.92, 6, np.where((e > 0.80) & (e < 0.90) & (an % 15 > 4) & (an % 15 < 11), 5, 0)))))  # a warning: a hard rim, teeth inside it, and nothing over the fight itself
for i in range(5):
    yy, xx = G(32, 32); d = np.hypot(xx - 16, yy - 16); n1 = noise(32, 32, 5, 10 + i) - 0.5; R = [6, 11, 14, 15, 15.5][i]; v = np.clip((R - d) / R + n1 * 0.9 + [0.75, 0.5, 0.22, -0.08, -0.3][i], 0, 1); hol = np.clip((d - [0, 0, 5, 9, 11][i]) / 4, 0, 1) if i > 1 else 1; add(f'boom{i}', ramp(v * hol, 0.18, 0.2))
for i in range(3):
    yy, xx = G(16, 16); d = np.hypot(xx - 8, yy - 8); a = np.arctan2(yy - 8, xx - 8); sp_ = np.abs(np.cos(a * 2 + i * .5)) ** 6 + 0.6 * np.abs(np.cos(a * 3 + 1)) ** 9; v = np.clip((1 - d / [5, 8, 8.5][i]) * 1.2 * [2, 1.4, .7][i] * (0.25 + sp_) * (d > [0, 1.5, 4][i]), 0, 1); add(f'spark{i}', ramp(v, 0.2))
for i in range(2): yy, xx = G(16, 16); d = np.hypot(xx - 8, yy - 8); add(f'orb{i}', ramp(np.clip(1.35 - d / (5.2 + i * 1.2) + (noise(16, 16, 4, 40 + i) - .5) * 0.5, 0, 1), 0.2))
def lines(w, h, segs, seed=0):
    k = 6; im = Image.new('L', (w * k, h * k)); d = ImageDraw.Draw(im)
    for (x0, y0, x1, y1, t, v) in segs: d.line((x0 * k, y0 * k, x1 * k, y1 * k), int(v * 255), int(t * k))
    return np.array(im.resize((w, h), Image.LANCZOS)) / 255.0
add('arrow', ramp(lines(16, 16, [(1, 8, 13, 8, 1.3, .75), (12, 6.3, 15.5, 8, 1.4, 1), (12, 9.7, 15.5, 8, 1.4, 1), (0, 6.4, 3, 8, 1.2, .6), (0, 9.6, 3, 8, 1.2, .6)]), 0.22)); add('knife', ramp(lines(16, 16, [(3, 8, 7, 8, 2.4, .35), (7, 8, 13, 8, 3, .95), (13, 8, 15, 8, 1.6, 1), (7, 5.5, 7, 10.5, 1.4, .5)]), 0.22)); add('bone', ramp(lines(16, 16, [(4, 8, 12, 8, 2.4, .8), (3, 6.4, 3.4, 9.6, 3, .95), (12.6, 6.4, 13, 9.6, 3, .95)]), 0.22))
for i in range(2):
    yy, xx = G(32, 32); d = np.hypot(xx - 2, yy - 2); a = np.degrees(np.arctan2(yy - 2, xx - 2)); v = np.clip(1 - np.abs(d - 23 - i * 2) / [6, 4][i], 0, 1) * np.clip((a - [4, 30][i]) / 40, 0, 1) * np.clip((92 - a) / 6, 0, 1) * [1.25, .8][i]; add(f'slash{i}', ramp(v, 0.16))
for i in range(3):
    yy, xx = G(32, 16); n1 = noise(32, 16, 4, 60 + i); cy = (31 - yy) / 28; wd = np.clip(1 - cy, 0, 1) ** 0.7 * np.clip(cy * 6 + .5, 0, 1); v = np.clip(1.3 - np.abs(xx - 8 - np.sin(cy * 5 + i * 2.1) * 2 * cy) / (5.2 * wd + .4) - cy * 0.6 + (n1 - .5) * .7, 0, 1) * (cy < 1.05); add(f'flame{i}', ramp(v, 0.2))
for i in range(2): h = [16, 29][i]; add(f'spike{i}', ramp(np.maximum(lines(16, 32, [(8 + o * .2, 31, 8 + o, 31 - h * s, 4.2 * s, v) for o, s, v in [(-5, .55, .55), (5, .62, .6), (0, 1, .85)]]), lines(16, 32, [(7.4, 31, 7.6, 32 - h, 1.2, 1)])), 0.25))
for i in range(2):
    yy, xx = G(32, 32); cy = yy / 31; wd = 2.2 + (1 - cy) ** 1.4 * 11; u = (xx - 16 - np.sin(cy * 6 + i * 3.1) * 2.2) / wd; band = np.sin(cy * 30 + u * 1.5 + i * 3.14 - np.sqrt(np.clip(1 - u * u, 0, 1)) * 2.6); v = (np.abs(u) < 1) * np.clip(band * 1.1 - .1, 0, 1) * (.45 + .4 * (1 - np.abs(u)) + .2 * (u < -.2)); add(f'gale{i}', ramp(v * (yy > 1), 0.2, .05))
yy, xx = G(32, 32); d = np.hypot(xx - 16, yy - 16); nn = noise(32, 32, 6, 81); lt = np.clip((16 - xx + 16 - yy) / 26 + .5, 0, 1); add('rock', ramp(np.where(d < 11.5 + nn * 5, .22 + lt * .5 + (nn - .5) * .45, 0), 0.05))
b = Image.new('L', (128, 128)); D = ImageDraw.Draw(b); D.pieslice((26, 8, 102, 92), 180, 360, 190); D.polygon([(26, 50), (102, 50), (108, 88), (118, 104), (10, 104), (20, 88)], fill=190); D.rectangle((10, 98, 118, 108), fill=235); D.rectangle((24, 78, 104, 83), fill=120); D.ellipse((54, 102, 74, 122), fill=150); D.rectangle((57, 0, 71, 12), fill=140); D.polygon([(38, 30), (50, 20), (44, 90), (32, 90)], fill=250); add('bell', ramp(np.array(b.resize((32, 32), Image.LANCZOS)) / 255.0, 0.2, 0))
for i in range(2):
    r2 = np.random.default_rng(90 + i); pts = [(0, 8)] + [(x, 8 + r2.uniform(-5, 5)) for x in range(5, 30, 5)] + [(32, 8)]; add(f'bolt{i}', ramp(np.maximum(lines(32, 16, [(*pts[j], *pts[j + 1], 3.4, .45) for j in range(len(pts) - 1)]), lines(32, 16, [(*pts[j], *pts[j + 1], 1.3, 1) for j in range(len(pts) - 1)])), 0.2))
for i in range(3): yy, xx = G(16, 16); d = np.hypot(xx - 8, yy - 8 + i); add(f'puff{i}', ramp(np.clip((1 - d / [5, 7, 8][i]) * [1, .75, .45][i] + (noise(16, 16, 4, 100 + i) - .5) * .6, 0, .75), 0.16, .2))
yy, xx = G(32, 8); add('beam', ramp(np.clip(1.15 - np.abs(xx - 4) / 3, 0, 1) * np.clip(yy / 26, 0, 1), 0.12, .2)); yy, xx = G(8, 16); add('star', ramp(lines(16, 8, [(3, 1, 3, 7, 1.2, 1), (0, 4, 6, 4, 1.2, 1), (12, 2, 12, 6, 1, .9), (10, 4, 14, 4, 1, .9)]), .25))
yy, xx = G(16, 32); e = np.hypot((xx - 16) / 15, (yy - 8) / 7); an = np.arctan2((yy - 8) * 2.1, xx - 16); add('mark', np.where((np.abs(e - .9) < .11) & (np.abs(np.sin(an * 2)) > .45), 14, 0))
# little letters and numbers that float over fights
def tiny(ch, w=8, h=8):
    dx, l, t_, a = pcf_t[ord(ch)]; o = np.zeros((h + 2, w + 2), int); a = np.asarray(a)[:h, :w]; ox = 1; m = np.zeros_like(o); m[2 + 0:2 + a.shape[0], ox:ox + a.shape[1]] = a; g = m.copy()
    for dy in (-1, 0, 1):
        for dx_ in (-1, 0, 1): g |= np.roll(np.roll(m, dy, 0), dx_, 1)
    return np.where(m > 0, 14, g)[1:h + 1, :w]
pcf_t = pcf('helvB08')
for ch in '0123456789': add('n' + ch, tiny(ch))
for i, ch in enumerate('!?'):
    a = big[ord(ch)][3]; o = np.zeros((16, 8), int); m = o.copy(); a = np.asarray(a); a = a[:15]; m[15 - a.shape[0]:15, (8 - a.shape[1]) // 2:(8 - a.shape[1]) // 2 + a.shape[1]] = a; g = (m > 0) * 1
    for dy, dx_ in ((0, 1), (0, -1), (1, 0), (-1, 0)): g |= np.roll(np.roll(m > 0, dy, 0), dx_, 1)
    add('talk' + 'qa'[i], np.where(m > 0, 6 + m * 3, g))
# things on the ground, in their own colours
loot = [fit(crop(im_i, items['map'][k]), 16, 16, t) for k, t in [('mace1', -45), ('mail1', 0), ('ring1', 0), ('red', 0), ('gold', 0), ('relic_tooth', 0)]]; lo = [lift(a, .7) for a in loot]
pj = json.load(open(figs + '/props.json')); pr = np.frombuffer(open(figs + '/props.rgba', 'rb').read(), np.uint8).reshape(-1, 64, 64, 4); pg = pr.astype(np.float32).copy(); pg[..., :3] = ps.grade(pr[..., :3])
px = np.concatenate([a[a[..., 3] > 127][:, :3] for a in lo * 3 + list(pg)]); PP = ps.palette(px, 15); ink = lambda a: np.where(a[..., 3] > 127, ps.nearest(a[..., :3], PP) + 1, 0).astype(np.uint8)
for i, a in enumerate(lo): q = ink(a); on = q > 0; e = on.copy()
for i, a in enumerate(lo): add(f'loot{i}', ink(a))
data, most, mp = ps.encode(np.stack([ink(a) for a in pg]), pj['ax'], pj['ay']); W('props.spr', data); W('props.pal', rgb555(np.concatenate([[[0, 0, 0]], PP])).tobytes()); print('props', [f[1] for f in pj['frames']], 'most', most)
W('fx.bin', b''.join(sheet)); total = sum(len(q) // 32 for q in sheet); print('effects', total, 'tiles')
def rampal(stops): s = np.array(stops, float); t_ = np.linspace(0, len(s) - 1, 15); i = np.minimum(t_.astype(int), len(s) - 2); f = (t_ - i)[:, None]; return np.concatenate([[[0, 0, 0]], s[i] * (1 - f) + s[i + 1] * f])
RAMPS = dict(white=[(20, 18, 26), (120, 112, 116), (216, 206, 196), (255, 250, 240)], cold=[(10, 16, 48), (32, 74, 160), (92, 172, 240), (222, 246, 255)], fire=[(44, 8, 8), (170, 40, 12), (252, 144, 34), (255, 244, 176)], pois=[(10, 30, 14), (44, 98, 30), (128, 188, 50), (232, 250, 158)], red=[(40, 4, 6), (130, 14, 16), (220, 44, 34), (255, 170, 140)])
W('ramps.pal', b''.join(rgb555(rampal(v)).tobytes() for v in RAMPS.values()))
# ---------------------------------------------------------------- the dark beyond the lantern: a corner of the picture, mirrored four ways
def dark(r0, r1, sq=0.8):
    yy, xx = np.mgrid[0:80, 0:120] + 0.5; d = np.hypot(119.5 - xx, (79.5 - yy) / sq); return d
uniq = {}; dt = []; maps = []
for r0, r1 in [(84, 128), (62, 104)]:
    yy, xx = np.mgrid[0:80, 0:120] + 0.5; d = np.hypot(120 - xx, (80 - yy) / 0.86); v = np.clip((d - r0) / (r1 - r0), 0, 1); m = np.zeros((10, 15), np.uint16); tb = np.zeros((10, 15), int)
    for j in range(10):
        for i in range(15):
            c = v[j * 8:j * 8 + 8, i * 8:i * 8 + 8]; lo_, hi = c.min(), c.max(); L = round(float(c.mean()) * 12) / 12; gx = np.sign(round(float(c[:, 0].mean() - c[:, -1].mean()) * 6)) ; gy = np.sign(round(float(c[0].mean() - c[-1].mean()) * 6)); sl = 1 / 12
            q = L + (np.linspace(sl, -sl, 8)[None] * gx + np.linspace(sl, -sl, 8)[:, None] * gy) * 0.6; t_ = ((q > BAY * 0.98 + 0.01) * 2).astype(np.uint8) if 0 < L < 1 else np.full((8, 8), 2 if L >= 1 else 0, np.uint8); k = t_.tobytes()
            if k not in uniq: uniq[k] = len(uniq); dt.append(tiles4(t_))
            m[j, i] = uniq[k]
    maps.append(m.tobytes())
W('dark.bin', b''.join(dt)); W('dark.map', b''.join(maps)); print('dark', len(dt), 'tiles')
W('hudtest', b''); os.unlink(out + '/hudtest')
with open(out + '/art.h', 'w') as f:
    f.write('#pragma once\nenum { ' + ', '.join(f'FX_{k.upper()} = {v[0]}' for k, v in names.items()) + f', FX_TILES = {total} }};\nenum {{ DARK_TILES = {len(dt)} }};\nenum {{ PR_CHEST, PR_CHESTO, PR_URN, PR_SHRINE, PR_MOUND, PR_MOUNDO, PR_NAIL, PR_BONE, PR_GIB }};\n')
    f.write('static const u16 ink[16] = {' + ','.join(map(str, rgb555(np.array(INK)))) + '};\n')
if len(sys.argv) > 3:
    o = Image.new('RGB', (1200, 1000), (40, 40, 46)); o.paste(Image.fromarray(title).resize((480, 320), 0), (0, 0)); P8 = pal.astype(np.uint8); o.paste(Image.fromarray(P8[idx8(panel)]).resize((480, 320), 0), (490, 0)); X = 0
    for i, a in enumerate(icons): q = Image.fromarray(np.where(a[..., 3:] > 127, P8[idx8(a)], 40).astype(np.uint8)); o.paste(q.resize((44, 44), 0), (i % 25 * 46, 330 + i // 25 * 46))
    for i, a in enumerate(wins): o.paste(Image.fromarray(np.where(a[..., 3:] > 127, P8[idx8(a)], 40).astype(np.uint8)), (i * 34, 470))
    for i, a in enumerate(hero): o.paste(Image.fromarray(np.where(a[..., 3:] > 127, P8[idx8(a)], 40).astype(np.uint8)), (i * 82, 515))
    for i, a in enumerate(prev): o.paste(Image.fromarray(a), (500 + i * 66, 515))
    for i, a in enumerate(pv2): o.paste(Image.fromarray(a).resize((32, 32), 0), (i * 34, 620))
    for i in range(4): o.paste(Image.fromarray(HUD.astype(np.uint8)[orb((6, 10)[i // 2], i % 2)]).resize((64, 64), 0), (830 + i * 66, 610))
    o.paste(Image.fromarray(HUD.astype(np.uint8)[ph]).resize((48, 48), 0), (1100, 620)); raw = b''.join(sheet); R = rampal(RAMPS['fire']).astype(np.uint8); X = 0; Y = 690
    for k, (t0, w, h) in names.items():
        a = np.zeros((h * 8, w * 8), np.uint8)
        for t_ in range(w * h): c = np.frombuffer(raw[(t0 + t_) * 32:(t0 + t_ + 1) * 32], np.uint8).reshape(8, 4); a[t_ // w * 8:t_ // w * 8 + 8, t_ % w * 8:t_ % w * 8 + 8] = np.stack([c & 15, c >> 4], 2).reshape(8, 8)
        s = 2 if w < 8 else 1; 
        if X + w * 8 * s > 1190: X = 0; Y += 70
        PQ = np.concatenate([[[0, 0, 0]], PP]).astype(np.uint8) if k.startswith('loot') else R; o.paste(Image.fromarray(PQ[a]).resize((w * 8 * s, h * 8 * s), 0), (X, Y)); X += w * 8 * s + 4
    o.save(sys.argv[3])
