"""Makes the layout for Delta with the phone held upright. python3 gba/delta/portrait.py [preview game-frame.png out.jpg]
  Velnias Portrait.deltaskin     the picture across the whole width, and below it the grave of the sun, seen from above
Nothing here is drawn flat. The stone, brass, iron and glass are a landscape of heights, and it is lit twice: a cold moon from
the upper left, and the sun itself, which is the A button, under the slab and shining out through the cracks.
Sizes are in points on a phone of 440 by 956; Delta scales them for others. Needs numpy, scipy and Pillow."""
import io, json, math, os, sys, zipfile, zlib
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__)); FONTS = os.path.join(HERE, '../../node_modules/@fontsource/')
W, H = 440, 956; TOP = 62; TALL = W * 160 / 240; LOW = TOP + TALL # the game's picture lies between TOP and LOW
P = float(os.environ.get('SKIN_SCALE', 3)) # dots to a point
PAD, A, B, R, L = (112, 692, 78), (352, 700, 52), (260, 743, 34), (264, 650, 34), (346, 599, 34)
MAP, BAG, MENU = (134, 826, 124, 38), (306, 826, 124, 38), (220, 374, 78, 26)

# ---- what a finger touches: these never overlap, so that one touch is one button
none = dict(top=0, bottom=0, left=0, right=0)
def area(inputs, x0, y0, x1, y1): return dict(inputs=inputs, frame=dict(x=x0, y=y0, width=x1 - x0, height=y1 - y0), extendedEdges=none)
ITEMS = [area(dict(up='up', down='down', left='left', right='right'), 14, 594, 210, 790),
         area(['a'], 299, 646, W, 798), area(['b'], 214, 700, 299, 798), area(['r'], 214, 604, 299, 700), area(['l'], 299, 548, W, 646),
         area(['select'], 40, 800, 218, 856), area(['start'], 222, 800, 400, 856), area(['menu'], 160, 357, 280, 402)]
SCREENS = [dict(inputFrame=dict(x=0, y=0, width=240, height=160), outputFrame=dict(x=0, y=TOP, width=W, height=round(TALL, 3)))]
INFO = dict(name='Velnias Portrait', identifier='com.sungrave.gba.upright', # (the game's first name: with the same identifier Delta replaces the layout it has, instead of keeping both)
            gameTypeIdentifier='com.rileytestut.delta.game.gba', debug=False,
            representations=dict(iphone=dict(edgeToEdge=dict(portrait=dict(assets=dict(resizable='iphone_edgetoedge_portrait.pdf'), items=ITEMS, screens=SCREENS, mappingSize=dict(width=W, height=H), extendedEdges=none, translucent=False)))))

# ---- the landscape
rng = np.random.default_rng(12); w, h = round(W * P), round(H * P)
Y, X = np.mgrid[0:h, 0:w].astype(np.float32); X = (X + .5) / P; Y = (Y + .5) / P
Z = np.zeros((h, w), np.float32); C = np.zeros((h, w, 3), np.float32); SP = np.zeros((h, w), np.float32); GL = np.full((h, w), 12, np.float32); EM = np.zeros((h, w, 3), np.float32); MET = np.zeros((h, w), np.float32)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(size, seed, octaves=4, keep=.5):
    """Lumps about `size` points across, with finer lumps on them; mostly between -1 and 1."""
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp, tot = 1, 0
    for _ in range(octaves):
        if size * P < 1.6: break
        k = max(1 / P, size / 5); g = nd.gaussian_filter(r.normal(0, 1, (int(H / k) + 5, int(W / k) + 5)).astype(np.float32), size / k * .3); g /= g.std()
        out += amp * (nd.affine_transform(g, (1 / (k * P),) * 2, (2, 2), (h, w), order=1, mode='nearest') if k * P > 1.01 else g[:h, :w]); tot += amp * amp; amp *= keep; size *= .5
    return np.clip(out / math.sqrt(tot) * .5, -1.6, 1.6)
def circle(c, r): return np.hypot(X - c[0], Y - c[1]) - r
def box(cx, cy, bw, bh, r=0): qx = np.abs(X - cx) - bw / 2 + r; qy = np.abs(Y - cy) - bh / 2 + r; return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
def shape(paint):
    """Distance to something painted, below nought inside it."""
    im = Image.new('L', (w, h)); paint(ImageDraw.Draw(im)); m = np.asarray(im) > 127
    out = np.full((h, w), 99, np.float32)
    if m.any(): # only near it: nobody asks how far away the far side is
        g = int(12 * P); r, c = np.flatnonzero(m.any(1)), np.flatnonzero(m.any(0)); s = np.s_[max(0, r[0] - g):r[-1] + g, max(0, c[0] - g):c[-1] + g]; q = m[s]; out[s] = (nd.distance_transform_edt(~q) - nd.distance_transform_edt(q)) / P
    return out
def font(name, size): return ImageFont.truetype(FONTS + name + '.woff', size * P)
GOTH, FELL, FELLI = 'grenze-gotisch/files/grenze-gotisch-latin-600-normal', 'im-fell-english/files/im-fell-english-latin-400-normal', 'im-fell-english/files/im-fell-english-latin-400-italic'
def words(t, x, y, size, face=GOTH, gap=0):
    f = font(face, size)
    def paint(d):
        if not gap: d.text((x * P, y * P), t, 255, f, 'mm'); return
        ws = [f.getlength(c) + gap * P for c in t]; at = x * P - (sum(ws) - gap * P) / 2
        for c, q in zip(t, ws): d.text((at, y * P), c, 255, f, 'lm'); at += q
    return shape(paint)
def lay(d, z, col, spec=.1, gloss=12, metal=0, soft=0):
    """Puts a thing on top: d its outline, z its height."""
    global Z, C, SP, GL, MET, EM
    m = np.clip(.5 - d * P, 0, 1) if not soft else 1 - step(-soft, soft, d); Z = Z * (1 - m) + z * m; C = C * (1 - m[..., None]) + np.asarray(col, np.float32) * m[..., None]; SP = SP * (1 - m) + spec * m; GL = GL * (1 - m) + gloss * m; MET = MET * (1 - m) + metal * m; EM = EM * (1 - m[..., None])
def cut(d, deep, slope=1.0):
    """Cuts a groove with sloping sides, the way letters are cut in stone."""
    global Z; Z = Z - np.clip(-d * slope, 0, deep)
def gild(d, worn=0, glow=.10):
    """Gold leaf in a cut letter; what the years have rubbed off shows the stone again."""
    global C, SP, GL, MET, EM
    m = np.clip(.5 - d * P, 0, 1) * step(worn + .22, worn - .12, .9 * noise(15, 41, 4) + .25 * fine); C = C * (1 - m[..., None]) + np.array((.95, .6, .2)) * m[..., None]; SP = SP * (1 - m) + .8 * m; GL = GL * (1 - m) + 10 * m; MET = MET * (1 - m) + .6 * m; EM = EM + m[..., None] * np.array((1., .6, .2)) * glow
def dark(d, a, wide=.6): # dirt that has settled in a groove
    global C; C = C * (1 - a * (1 - step(-wide, wide, d)))[..., None]

BRASS, IRON, GOLD = np.array((.72, .47, .17)), np.array((.062, .058, .062)), np.array((1., .66, .2))
fine, mid, broad = noise(1.6, 1, 2), noise(9, 2, 4), noise(70, 3, 3)

# earth: the grave has been filled in, and patted flat
Z += 2.2 * mid + .5 * fine + 1.5 * broad; C += np.stack([.085 + .03 * mid, .06 + .02 * mid, .043 + .013 * mid], -1); SP += .05
peb = [(rng.uniform(0, W), rng.uniform(LOW, H), rng.uniform(1, 3.6)) for _ in range(900)]
for x, y, r in peb:
    x0, x1, y0, y1 = [int(max(0, v * P)) for v in (x - r - 1, x + r + 1, y - r - 1, y + r + 1)]; s = np.s_[y0:y1, x0:x1]; xx, yy = X[s], Y[s]
    if xx.size == 0: continue
    a = rng.uniform(0, 3.1); e = rng.uniform(.6, 1); u = (xx - x) * math.cos(a) + (yy - y) * math.sin(a); v = (-(xx - x) * math.sin(a) + (yy - y) * math.cos(a)) / e; q = 1 - (u * u + v * v) / r / r; m = q > 0
    Z[s] = np.where(m, Z[s] + np.sqrt(np.maximum(q, 0)) * r * .8, Z[s]); g = rng.uniform(.07, .2); C[s] = np.where(m[..., None], np.array((g, g * .93, g * .86)), C[s])
def root(pts, r0, r1):
    global Z
    n = 60; t = np.linspace(0, 1, n); p = np.array(pts, float); k = np.linspace(0, 1, len(p)); xs, ys = nd.gaussian_filter1d(np.interp(t, k, p[:, 0]), 5, mode='nearest'), nd.gaussian_filter1d(np.interp(t, k, p[:, 1]), 5, mode='nearest'); d = np.full((h, w), 99, np.float32)
    for i in range(n - 1):
        r = r0 + (r1 - r0) * t[i]; x0, x1 = sorted((xs[i], xs[i + 1])); y0, y1 = sorted((ys[i], ys[i + 1])); s = np.s_[int(max(0, (y0 - 9) * P)):int(max(0, (y1 + 9) * P)), int(max(0, (x0 - 9) * P)):int(max(0, (x1 + 9) * P))]; xx, yy = X[s], Y[s]
        vx, vy = xs[i + 1] - xs[i], ys[i + 1] - ys[i]; q = np.clip(((xx - xs[i]) * vx + (yy - ys[i]) * vy) / (vx * vx + vy * vy + 1e-6), 0, 1); d[s] = np.minimum(d[s], np.hypot(xx - xs[i] - q * vx, yy - ys[i] - q * vy) / r)
    m = d < 1; lay((d - 1) * r1, Z + np.sqrt(np.maximum(1 - d * d, 0)) * r0 * 1.1 + .4 * mid, (.13, .088, .058), .08)
root([(-6, 398), (40, 402), (70, 388), (118, 384), (140, 372)], 4.6, 1.6); root([(-4, 432), (22, 424), (52, 404), (84, 404)], 3, 1); root([(446, 392), (410, 396), (372, 384), (330, 388), (312, 374)], 4.4, 1.4); root([(444, 440), (424, 420), (396, 408), (380, 396)], 3, 1)

# the slab: a gabled ledger stone, and a border cut round it
def gable(x0, x1, spring, apex, foot, rad):
    cx = (x0 + x1) / 2; hw = (x1 - x0) / 2; mx, my = cx + hw / 2, (spring + apex) / 2; dx, dy = hw, spring - apex; half = math.hypot(dx, dy) / 2; k = math.sqrt(rad * rad - half * half); n = math.hypot(dx, dy); ox, oy = mx - dy / n * k, my + dx / n * k
    d = np.maximum(circle((ox, oy), rad), circle((2 * cx - ox, oy), rad)); return np.maximum(np.maximum(d, np.abs(X - cx) - hw), Y - foot)
slab = gable(7, 433, 484, 391, 862, 330); edge = slab + .9 * mid + .35 * fine
pits = step(.62, 1.1, noise(3.2, 14, 2)); stone = 11 + .5 * mid + .2 * fine + .8 * broad - .9 * pits; tone = (.17 + .04 * mid + .035 * broad + .014 * fine) * (1 - .4 * pits)
lay(edge, stone - 3.2 * (1 - step(0, 3.6, -edge)) ** 2, np.stack([tone * 1.02, tone * .99, tone * 1.0], -1), .16, 14)
inner = np.abs(slab + 11) - 1.7; cut(inner, 1.5); dark(inner, .45); hair = np.abs(slab + 16) - .6; cut(hair, .6); dark(hair, .3)
lich = step(.42, .75, noise(26, 9, 4) + .35 * mid) * (slab < -1) * step(200, 60, np.abs(X - 220) * .0 + np.hypot(X - 0, Y - 470)); C = C * (1 - .55 * lich[..., None]) + np.array((.17, .19, .11)) * .55 * lich[..., None]; Z += lich * (.35 + .25 * fine)

# what is written on it
for t, x, y, s, f, deep in (('Here lies', 220, 434, 34, GOTH, 1.7), ('the Sun', 220, 478, 62, GOTH, 2.8), ('It fell on a Tuesday.', 220, 521, 19, FELLI, 1.2)):
    d = words(t, x, y, s, f); cut(d, deep, 1.4); dark(d, .75); gild(d, 2 if s < 60 else .5, .05)
for sgn in (-1, 1): # a small falling star on either side of the name
    d = np.minimum(box(220 + sgn * 118, 484, 34, 1.6, .8), np.abs(X - 220 - sgn * 118) * .5 + np.abs(Y - 484) - 4.2); cut(d, 1.4); dark(d, .5)
d = words('hold for dawn', L[0] - 2, L[1] - 45, 16, FELLI); cut(d, .8, 1.3); dark(d - .5, .7); gild(d, 2, .22)

# the well of the cross, with the eight hours round it
well = circle(PAD, 85); Z = np.where(well < 0, Z - 5.5 * step(0, 3.2, -well), Z); C *= (1 - .5 * step(0, 3, -well))[..., None]
for i, t in enumerate(('I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII')):
    a = i * math.pi / 4; d = words(t, PAD[0] + math.sin(a) * 94.5, PAD[1] - math.cos(a) * 94.5, 13, GOTH); cut(d, 1.2, 1.4); dark(d, .72); gild(d, 1.1, .06)

# where the sun has broken the stone
ang = np.arctan2(Y - A[1], X - A[0]); rad = np.hypot(X - A[0], Y - A[1]); jag = sum(k * np.sin(ang * n + p) for k, n, p in ((1.6, 5, .4), (1.2, 9, 2.1), (.8, 17, 1.3), (.5, 31, .2)))
hole = rad - 60.5 - jag; Z = np.where(hole < 0, -8 + .5 * mid, Z); C[hole < 0] = (.03, .012, .006); Z -= 2.4 * (1 - step(0, 5, hole)) * (hole >= 0)
lines = []
def crack(x, y, a, length, wide, deep=0):
    pts = [(x, y, wide)]; go = 0; a0 = a
    while go < length:
        s = rng.uniform(4, 15); a = a0 + rng.choice((-1, 1)) * rng.uniform(.1, .75); x += math.cos(a) * s; y += math.sin(a) * s; go += s; pts.append((x, y, wide * max(.14, 1 - go / length)))
        if deep < 2 and rng.random() < .15 and go > 12: crack(x, y, a0 + rng.choice((-1, 1)) * rng.uniform(.5, 1), (length - go) * rng.uniform(.35, .7), wide * (1 - go / length) * .7, deep + 1)
    lines.append(pts)
for a, n, q in ((-2.62, 210, 5), (-2.2, 170, 4), (3.05, 190, 4.4), (2.42, 150, 4), (1.95, 118, 4), (1.35, 110, 3.6), (.6, 90, 3.4), (-.1, 80, 3.2), (-.62, 100, 3.6), (-1.3, 60, 2.4)): crack(A[0] + math.cos(a) * 57, A[1] + math.sin(a) * 57, a, n, q)
def paint(d):
    for pts in lines:
        for (x, y, r), (u, v, _) in zip(pts, pts[1:]): d.line((x * P, y * P, u * P, v * P), 255, max(1, round(r * P * .8))); q = r * P * .36; d.ellipse((x * P - q, y * P - q, x * P + q, y * P + q), 255)
rift = np.where((slab < 0) & (hole > -1), shape(paint), 99); Z = np.where(rift < .8, Z - 7 * step(.8, -.5, rift), Z)
far = np.maximum(rad - 58, 0); heat = np.exp(-far / 74); hot = step(.35, -.6, rift) * heat ** .75
EM += hot[..., None] * (np.array((3.4, 1.15, .22)) * heat[..., None] ** .5 + np.array((1.6, 1.3, .55)) * heat[..., None] ** 3)
pit = (hole < 0) * step(0, 5, -hole); ash = np.clip(1.25 - (rad - 44) / 15 + .55 * noise(7, 61, 3), .08, 1.6); EM += pit[..., None] * (np.array((1.25, .13, .008)) * ash[..., None] + np.array((.7, .35, .03)) * np.clip(ash - .8, 0, 1)[..., None]); C[(hole > -1) & (hole < 2.4)] *= .25

# ---- the things that are pressed
def tarnish(k=1.): return BRASS * k * (1 - .5 * step(-.1, .9, noise(11, 52, 4)))[..., None]
def ring(c, r, thick, z0, tall):
    d = np.abs(np.hypot(X - c[0], Y - c[1]) - r) - thick; lay(d, z0 + tall * np.sqrt(np.clip(1 - ((d + thick) / thick) ** 2, 0, 1)) + .1 * fine, tarnish(.8), .42, 22, 1)
def glass(c, r, col, glow, t, size, dx=0):
    seat = circle(c, r + 1); lay(seat, 12.0, (.05, .04, .035), .1); ring(c, r - 4, 4.6, 12.5, 6.5); q = circle(c, r - 8); rr = np.hypot(X - c[0], Y - c[1]) / (r - 8); lay(q, 13 + 6.5 * np.sqrt(np.clip(1 - rr * rr * .92, 0, 1)), col, 1.2, 70)
    global EM
    m = (q < 0)[..., None]; u, v = (X - c[0]) / r, (Y - c[1]) / r; EM = np.where(m, np.array(glow) * (.07 + .5 * step(.15, .95, np.hypot(u * .95, v - .62) * -1 + 1.25) * step(1.05, .55, rr) + .1 * mid)[..., None], EM)
    for i in range(6): # leading, as in a window
        a = i * math.pi / 3 + .35; seg = np.maximum(np.abs((X - c[0]) * math.sin(a) - (Y - c[1]) * math.cos(a)) - .55, np.maximum(q, -((X - c[0]) * math.cos(a) + (Y - c[1]) * math.sin(a)) + (r - 8) * .74)); EM = np.where((seg < 0)[..., None], EM * .1, EM)
    if t: letter(t, c[0] + dx, c[1], size)
def letter(t, x, y, size, col=(.95, .83, .58), glow=.5, face=FELL):
    global EM
    d = words(t, x, y, size, face); EM = EM * step(-.2, 1.6, d)[..., None]; top = nd.maximum_filter(Z, 3); lay(d - .9, top * 0 + Z + .2, (.02, .014, .01), .05); lay(d, Z + np.clip(-d, 0, 1.2), col, .5, 30, .6); EM = EM + (np.asarray(col) * glow) * np.clip(.5 - d * P, 0, 1)[..., None]
glass(B, 34, (.02, .05, .11), (.05, .34, 1.0), 'B', 37); glass(R, 34, (.02, .05, .11), (.05, .34, 1.0), 'R', 37); glass(L, 34, (.12, .01, .01), (1.25, .07, .04), 'L', 33, -9.5)
fx, fy = L[0] + 11.5, L[1] # the phial
flask = np.minimum(np.maximum(circle((fx, fy + 4), 7.4), -(Y - fy + 4)), box(fx, fy - 6, 5, 11, 1)); lay(flask - 1, Z + .2, (.02, .014, .01)); lay(flask, Z + np.clip(-flask, 0, 1.6), (.8, .72, .56), .6, 30, .3); EM = np.where((flask < 0)[..., None], np.array((.42, .36, .25)), EM)
juice = np.maximum(circle((fx, fy + 4), 5.7), -(Y - fy - 1)); C = np.where((juice < 0)[..., None], np.array((.3, .008, .004)), C); EM = np.where((juice < 0)[..., None], np.array((.5, .012, .008)), EM); lay(box(fx, fy - 12, 6.4, 2.6, 1), Z + .8, BRASS, .6, 20, 1)

# the iron cross off somebody's grave
def cross(r, a, b):
    d = np.full((h, w), 99, np.float32); x, y = X - PAD[0], Y - PAD[1]
    for u, v in ((x, y), (y, x)): t = np.abs(u); d = np.minimum(d, np.maximum((np.abs(v) - a - b * (t / r) ** 2) * .96, t - r + 5 * (np.abs(v) / (a + b)) ** 2))
    return d
x, y = X - PAD[0], Y - PAD[1]; arm = cross(78, 23, 6); lay(arm, 8 + 7.5 * step(0, 6.5, -arm) + .35 * mid + .18 * fine, IRON * (1 + .35 * mid[..., None]), .55, 18, .7)
rim = np.abs(arm + 8.4) - .8; lay(rim, Z + .9 * step(.8, -.8, rim), BRASS * .8, .7, 24, 1)
for u, v in ((x, -y), (x, y), (y, x), (y, -x)): d = np.maximum(np.abs(u) * .8 + (v - 63) * .6, 52 - v); lay(d, Z + np.clip(-d, 0, 1.8), BRASS * 1.1, .8, 28, 1); EM += (np.clip(.5 - d * P, 0, 1) * .10)[..., None] * GOLD
lay(circle(PAD, 18), 14.2, IRON * .5, .3, 12, .6); ring(PAD, 18, 2.4, 14, 3); a = np.arctan2(y, x); q = np.hypot(x, y); d = q - 8.5 - 5.2 * np.abs(((a / (2 * math.pi) * 12) % 1) * 2 - 1) ** 1.3 * (q > 0); lay(d, 14.5 + np.clip(-d, 0, 2) + 1.5 * step(8, 5, q), GOLD * .8, .8, 26, 1); lay(np.abs(q - 7.2) - .5, Z - .8, BRASS * .3)

# the sun, asleep
q = rad; bend = ang + .16 * np.sin((q - 43) / 17 * math.pi)
for n, tip, turn, zz in ((12, 60, .5, 7), (12, 54, 0, 10)): # long tongues, and short ones over them
    saw = np.abs((((bend / (2 * math.pi)) * n + turn) % 1) * 2 - 1); reach = 43 + (tip - 43) * np.clip(saw, 0, 1) ** 1.35; d = (q - reach) * .45; lay(d - .5, zz - 2, (.02, .008, .003)); lay(d, zz + np.clip(-d, 0, 3) * 1.3, GOLD * .7, .5, 20, .7); EM += (np.clip(.5 - d * P, 0, 1) * step(62, 42, q))[..., None] * np.array((1.1, .36, .035))
face = circle(A, 44); z = 12 + 11 * np.sqrt(np.clip(1 - (q / 47) ** 2, 0, 1)); u, v = X - A[0], Y - A[1]; ink = np.full((h, w), 99, np.float32)
for s in (-1, 1): # lids, lashes, cheeks, brows
    ex, ey = u * s - 24, v + 1; z = z + 3.2 * np.exp(-(ex ** 2 / 62 + ey ** 2 / 22)) + 1.5 * np.exp(-((u * s - 25) ** 2 / 80 + (v - 15) ** 2 / 50)); sl = np.abs(ey - 3.6 + ex ** 2 * .035) - .9; sl = np.maximum(sl, np.abs(ex) - 10); ink = np.minimum(ink, sl); z = z - np.clip(-sl * 3, 0, 3); br = np.maximum(np.abs(ey + 9.5 - ex ** 2 * .02 - ex * .12) - 1.3, np.abs(ex) - 11); z = z + np.clip(-br * 1.8, 0, 2.2)
mouth = np.maximum(np.abs(v - 28 + u ** 2 * .012) - .8, np.abs(u) - 10); ink = np.minimum(ink, mouth); z = z + 1.6 * np.exp(-(u ** 2 / 60 + (v - 28) ** 2 / 14)) - np.clip(-mouth * 3, 0, 2.8)
lay(face, z + .12 * fine, (.85, .3, .04), .35, 24, .4); m = np.clip(.5 - face * P, 0, 1)[..., None]; dip = np.clip(nd.gaussian_filter(z, 2.2 * P) - z, -1.2, 2)
EM = EM * (1 - m) + m * (np.array((1.0, .30, .02)) * (1. - .72 * (q / 44) ** 2)[..., None] + np.array((.50, .25, .05)) * np.exp(-((u + 6) ** 2 + (v + 16) ** 2) / 600)[..., None]) * np.clip(1 - 1.5 * dip, .03, 1.9)[..., None] * (1 - .8 * step(.9, -.5, ink))[..., None]
ring(A, 45, 1.9, 15, 3.4); d = words('A', A[0], A[1] - 3, 60, FELL); EM *= (1 - .97 * np.clip(.5 - (d - .3) * P, 0, 1))[..., None]; Z = Z - np.clip(-d * 1.4, 0, 2.6); C = np.where((d < .3)[..., None], np.array((.06, .02, .008)), C); hl = np.clip(.5 - (np.abs(d - .9) - .6) * P, 0, 1) * (face < 0); EM += hl[..., None] * np.array((.5, .3, .08))

# coffin plates
def plate(c, t, size, sub=''):
    global EM
    cx, cy, bw, bh = c; d = box(cx, cy, bw, bh, bh / 2.6); lay(d - 1.2, 11, (.03, .024, .02)); lay(d, 12 + 3.4 * step(0, 3.2, -d), tarnish(.9), .5, 22, 1); q = d + 3.6; lay(q, 14.4 - 1.2 * step(0, 1.6, -q) + .2 * mid, IRON * (1 + .3 * mid[..., None]), .5, 18, .6)
    if sub:
        for s in (-1, 1): nail(cx + s * (bw / 2 - 12), cy, 3.2, 14)
    letter(t, cx, cy - (5.5 if sub else 0), size, (.93, .78, .5), .34, GOTH)
    if sub: letter(sub, cx, cy + 9.5, 12.5, (.74, .58, .34), .3, FELLI)
def nail(x, y, s, z0): d = np.maximum(np.abs(X - x), np.abs(Y - y)) - s + .06 * ((X - x) ** 2 + (Y - y) ** 2) / s; lay(d, z0 + np.clip(-d, 0, s) * .9 + .1 * fine, IRON * 1.9, .7, 20, .8)
plate(MAP, 'Select', 20, 'map'); plate(BAG, 'Start', 20, 'bag, skills')
for x, y in ((27, 494), (413, 494), (27, 843), (413, 843)): lay(circle((x, y), 7.4), 10.4, C * .4); nail(x, y, 5.6, 11)

# the sexton's spade, put down when the work was done
def tilt(x0, y0, a): return (X - x0) * math.cos(a) + (Y - y0) * math.sin(a), -(X - x0) * math.sin(a) + (Y - y0) * math.cos(a)
u, v = tilt(220, 902, -.035); shaft = np.maximum(np.abs(v) - 4.6, np.abs(u - 26) - 142); grain = np.sin(v * 5 + 2 * noise(30, 21, 2) + u * .02) * .5
lay(shaft, 5 + 4.6 * np.sqrt(np.clip(1 - (v / 4.7) ** 2, 0, 1)) + .15 * grain, np.stack([.2 + .035 * grain, .115 + .022 * grain, .058 + .01 * grain], -1), .22, 16)
blade = np.maximum(np.abs(v) - 24 + 9 * np.clip((-u - 140) / 52, 0, 1) ** 3 + 1.2 * mid * .5, np.maximum(-u - 192 + .02 * v ** 2, u + 116)); lay(blade, 4 + 3.4 * step(0, 3, -blade) - 2.4 * np.exp(-(v / 13) ** 2) + .4 * mid, IRON * (1.5 + .5 * mid[..., None]) + step(.1, .8, noise(16, 33, 3))[..., None] * np.array((.1, .04, .012)), .6, 16, .8)
sock = np.maximum(np.abs(v) - 7.5 + .11 * np.clip(u + 122, 0, 40), np.abs(u + 108) - 26); lay(sock, 6 + 6 * np.sqrt(np.clip(1 - (v / 8) ** 2, 0, 1)), IRON * 1.7, .6, 18, .8); lay(np.hypot(u + 92, v) - 1.8, 13, IRON * 2.4, .8, 20, 1)
gx = u - 176; yoke = np.maximum(np.abs(np.abs(v) - 2 - np.clip(gx + 14, 0, 18) * .72) - 3, np.abs(gx + 1) - 16); bar = np.maximum(np.abs(gx - 14) - 4.4, np.abs(v) - 21); iron = np.minimum(yoke, np.maximum(np.abs(gx + 16) - 9, np.abs(v) - 6.4))
lay(iron, 5.5 + 4 * np.sqrt(np.clip(np.minimum(-iron, 3) / 3, 0, 1)), IRON * 1.6, .6, 18, .8); lay(bar, 6 + 5 * np.sqrt(np.clip(np.minimum(-bar, 4.4) / 4.4, 0, 1)), np.stack([.21 + .03 * grain, .12 + .02 * grain, .06 + .01 * grain], -1), .25, 16)

# the lintel, above the picture: the dark gap at the top of the phone is the hole in the sky
up = Y < TOP; Z = np.where(up, 11 + .5 * mid + .2 * fine, Z); t = tone * .8; C = np.where(up[..., None], np.stack([t, t * .98, t], -1), C); SP = np.where(up, .14, SP); GL = np.where(up, 14, GL); MET = np.where(up, 0, MET); EM = np.where(up[..., None], 0, EM)
a = np.arctan2(Y - 32.5, (X - 220) * .8); q = np.maximum(np.abs(X - 220) - 45, 0); q = np.hypot(q, Y - 32.5) - 18.5; saw = np.abs((a / (2 * math.pi) * 36) % 1 * 2 - 1); d = np.maximum((saw - .5) * q * .22 * -1 + .0, np.maximum(6 - q, q - 16 - 8 * (np.floor(a / (2 * math.pi) * 36) % 2))); d = np.where(Y < 52, d, 9); cut(d, 1.3); dark(d, .4)
for t, x in (('Twelve years', 76), ('of night', 364)): d = np.where(up, words(t, x, 36, 18, GOTH), 9); cut(d, 1.4, 1.3); dark(d, .6); gild(d, 1.4, .08)
for y0, y1 in ((TOP - 7, TOP + 3), (LOW - 3, LOW + 7)): # brass rails, above and below the picture
    d = np.maximum(y0 - Y, Y - y1); lay(d, 13 + 4.6 * np.sqrt(np.clip(1 - ((Y - (y0 + y1) / 2) / 5.2) ** 2, 0, 1)), tarnish(.95), .6, 22, 1); EM = np.where((d < 0)[..., None], 0, EM)
    tw = np.maximum(d, np.abs((X + (Y - y0) * 1.1) % 9 - 4.5) - .55); Z = Z - np.where(tw < 0, 1.1, 0)
plate(MENU, 'Delta', 15)

# ---- light
def blur(a, s): # wide blurs do not need every dot
    k = int(s * P // 4)
    if k < 2: return nd.gaussian_filter(a, s * P)
    hh, ww = -(-h // k) * k, -(-w // k) * k; q = np.pad(a, ((0, hh - h), (0, ww - w)), mode='edge').reshape(hh // k, k, ww // k, k).mean((1, 3)); q = nd.gaussian_filter(q, s * P / k); return nd.affine_transform(q, (1 / k,) * 2, (.5 / k - .5,) * 2, (h, w), order=1, mode='nearest')
def lit():
    sm = nd.gaussian_filter(Z, .35 * P); gy, gx = np.gradient(sm, 1 / P); n = 1 / np.sqrt(gx * gx + gy * gy + 1); N = (-gx * n, -gy * n, n)
    ao = np.ones((h, w), np.float32)
    for s, k in ((2.2, .10), (6, .055), (15, .03)): ao -= k * np.clip(blur(Z, s) - Z, 0, 8)
    ao = np.clip(ao, .18, 1); out = np.zeros((h, w, 3), np.float32); met = MET[..., None]
    def light(lx, ly, lz, col, sh):
        nonlocal out
        k = 1 / np.sqrt(lx * lx + ly * ly + lz * lz); lx, ly, lz = lx * k, ly * k, lz * k; nl = np.clip(N[0] * lx + N[1] * ly + N[2] * lz, 0, 1); hz = lz + 1; k = 1 / np.sqrt(lx * lx + ly * ly + hz * hz); nh = np.clip((N[0] * lx + N[1] * ly + N[2] * hz) * k, 0, 1); sp = SP * nh ** GL * (GL + 8) / 22 * (nl > 0)
        out += (C * (1 - .55 * met) * nl[..., None] + (C * 1.5 * met + (1 - met) * .3) * sp[..., None]) * col * sh[..., None]
    # the moon
    md = np.array((-.52, -.74, .56)); sh = np.ones((h, w), np.float32)
    for i in range(1, 15): t = i * 1.5; sh = np.minimum(sh, 1 - np.clip((nd.shift(Z, (-md[1] * t * P, -md[0] * t * P), order=0, mode='nearest') - Z - t * md[2] * .8) * .55, 0, 1))
    sh = nd.gaussian_filter(sh, .8 * P); light(*(np.full((h, w), q, np.float32) for q in md), np.array((.62, .88, 1.45)) * .5, sh)
    # the sun, a little way above the stone it has broken
    LX, LY, LZ = A[0], A[1], 60.; dx, dy, dz = LX - X, LY - Y, LZ - Z; dist = np.sqrt(dx * dx + dy * dy + dz * dz); sh = np.ones((h, w), np.float32); ys, xs = np.mgrid[0:h, 0:w].astype(np.float32); k = .5; small = Z[::2, ::2]; gy, gx = ys[::2, ::2] / 2, xs[::2, ::2] / 2; s2 = np.ones_like(small); r2 = rad[::2, ::2]
    for i in range(1, 27):
        t = np.minimum(i * 2.2 / np.maximum(r2, 1), .97); q = nd.map_coordinates(small, (gy + dy[::2, ::2] * t * P / 2, gx + dx[::2, ::2] * t * P / 2), order=1, mode='nearest'); near = r2 * (1 - t) < 63; s2 = np.minimum(s2, 1 - np.clip((q - small - (LZ - small) * t) * .5, 0, 1) * ~near)
    sh = np.clip(nd.zoom(nd.gaussian_filter(s2, 1.1 * P / 2), 2, order=1)[:h, :w], 0, 1); sh = np.pad(sh, ((0, h - sh.shape[0]), (0, w - sh.shape[1])), mode='edge'); fall = 1 / (1 + (dist / 92) ** 2.5); light(dx, dy, dz, np.array((1., .40, .10)) * 8, sh * fall * np.where(face < 0, .05, 1))
    amb = np.array((.075, .095, .145)) + np.array((.26, .10, .028)) * (np.exp(-rad / 130) * (face > 0))[..., None]; out += C * amb * ao[..., None] * 1.6; out *= (.55 + .45 * ao)[..., None]; out += EM
    glow = EM * (np.where(rad < 64, .5, 1))[..., None]; bloom = sum(k * np.stack([blur(glow[..., i], s) for i in range(3)], -1) for s, k in ((2, .22), (7, .24), (24, .20), (60, .10))); return out + bloom * (Y > LOW)[..., None]
def film(o):
    o = o * (1 - .5 * np.clip(np.hypot((X - 290) / 400, (Y - 680) / 430), 0, 1.25) ** 1.8)[..., None]; o = 1 - np.exp(-o * 1.42); g = np.clip(o, 0, 1) ** (1 / 2.2); g = g + .85 * g * (1 - g) * (g - .5) - .035 * (1 - g) ** 3; g = g * (1 + .012 * rng.normal(0, 1, (h, w, 1)).astype(np.float32)); return Image.fromarray((np.clip(g, 0, 1) * 255 + .5).astype(np.uint8))

def pdf(im):
    """One page with the picture on it, and nothing at all where the game shows through."""
    b = io.BytesIO(); im.save(b, 'JPEG', quality=88, subsampling=0, optimize=True); j = b.getvalue(); y0, y1 = TOP + .4, LOW - .4
    draw = f'q 0 {H - y0:.3f} {W} {y0:.3f} re 0 0 {W} {H - y1:.3f} re W n {W} 0 0 {H} 0 0 cm /I Do Q'.encode()
    parts = [b'<</Type/Catalog/Pages 2 0 R>>', b'<</Type/Pages/Kids[3 0 R]/Count 1>>', f'<</Type/Page/Parent 2 0 R/MediaBox[0 0 {W} {H}]/Contents 4 0 R/Resources<</XObject<</I 5 0 R>>>>>>'.encode(), b'<</Length %d>>stream\n%s\nendstream' % (len(draw), draw),
             f'<</Type/XObject/Subtype/Image/Width {im.width}/Height {im.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length {len(j)}>>stream\n'.encode() + j + b'\nendstream']
    out = b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; at = []
    for i, p in enumerate(parts): at.append(len(out)); out += b'%d 0 obj\n' % (i + 1) + p + b'\nendobj\n'
    x = len(out); return out + b'xref\n0 %d\n0000000000 65535 f \n' % (len(parts) + 1) + b''.join(b'%010d 00000 n \n' % a for a in at) + b'trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF' % (len(parts) + 1, x)
def mock(im, frame, out):
    """The skin as it should look on a phone, with a real picture from the game in it."""
    k = im.width / W; g = Image.open(frame).convert('RGB').resize((im.width, round(TALL * k)), Image.NEAREST); im = im.copy(); im.paste(g, (0, round(TOP * k))); d = ImageDraw.Draw(im); d.rounded_rectangle([v * k for v in (158, 14, 282, 51)], 18.5 * k, (0, 0, 0)); d.rounded_rectangle([v * k for v in (148, 943, 292, 948)], 2.5 * k, (205, 200, 192))
    m = Image.new('L', im.size); ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), 60 * k, 255); b = Image.new('RGB', (im.width + round(40 * k), im.height + round(40 * k)), (24, 24, 27)); b.paste(im, (round(20 * k),) * 2, m); b.save(out, quality=88)
if __name__ == '__main__':
    im = film(lit()).convert('RGB')
    if len(sys.argv) > 3 and sys.argv[1] == 'preview': mock(im, sys.argv[2], sys.argv[3])
    if P == 3 or 'write' in sys.argv:
        with zipfile.ZipFile(os.path.join(HERE, INFO['name'] + '.deltaskin'), 'w', zipfile.ZIP_DEFLATED) as z:
            for n, data in (('info.json', json.dumps(INFO, indent=2).encode()), ('iphone_edgetoedge_portrait.pdf', pdf(im))): i = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)); i.compress_type = zipfile.ZIP_DEFLATED; z.writestr(i, data)
        print(INFO['name'], os.path.getsize(os.path.join(HERE, INFO['name'] + '.deltaskin')) // 1024, 'KB')
