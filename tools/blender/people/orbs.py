"""The stone and gold along the bottom of the screen.
python orbs.py [life mana shelf bell]
life, mana  the statues that hold the two orbs: one horned with bat's wings, one haloed with feathers (440 by 480)
shelf       the bar between them: two tall windows and four small ones, a frame for a bell, two knobs, the level with a groove on either side (1328 by 360; hud.ts knows where each hole is)
bell        what hangs in the frame, with the window in it shut and open (bell_shut, bell_open: 236 by 260)
The holes are left clear; the page draws glass and light behind them. What phones have instead is in hud.py."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, numpy as np, studio, stuff
from wardrobe import *
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/ui'); C = np.array([0, .845, .42]); R = .60
ST = dict(col='2b2b2d', wear=.5, wearc='76736e', dirt=1.0, sws=.9, bump=.004); GO = dict(col='7a5c2c', rough=.46, wear=.6, wearc='c9a35c', dirt=1.0, dirtc='17130b', mott=.4)
def feather(a, d, n, L, w, mat, **kw):
    d, n = unit(d), unit(n); s = unit(np.cross(d, n)); return plate(lambda u, v: a + d * L * v + s * (u - .5) * w * np.sin(np.pi * min(1, .18 + v * .82)) ** .6 * 2 * .5 + n * (.012 * (1 - (2 * u - 1) ** 2) - .05 * L * v * v), 6, 8, mat, .008, False, **kw)
def seat(f, steps=True):
    ring = lambda r, t, z, mat, **kw: tube(np.array([[np.sin(a) * r, np.cos(a) * r, z] for a in np.linspace(0, 2 * np.pi, 72)]) + C, t, mat, 12, False, **kw)
    f += [ring(R + .045, .058, .02, 'black', wear=.8), ring(R + .012, .017, .062, 'gold', **GO), ring(R + .085, .015, .045, 'gold', **GO)] + [ball(C + np.array([np.sin(a) * (R + .047), np.cos(a) * (R + .047), .075]), .017, 'gold', 5, **GO) for a in np.linspace(0, 2 * np.pi, 25)[:-1]]
    for a in (2.25, 2.72, -2.25, -2.72, 1.0, -1.0): d = np.array([np.sin(a), np.cos(a), 0]); f.append(tube(curve([C + d * (R + .13) + [0, 0, -.02], C + d * (R + .09) + [0, 0, .12], C + d * (R - .02) + [0, 0, .16], C + d * (R - .13) + [0, 0, .12]], 14), [.050, .042, .028, .003], 'gold', 9, **GO))
    if steps:
        for i, (w, y, b, z) in enumerate(((1.66, .035, .08, .62), (1.36, .11, .07, .52), (.96, .175, .06, .42))): f += [box((0, y, C[2] - .02), (w, b, z), mat='stone', b=.05, **ST), box((0, y + b / 2 - .008, C[2] - .02 + z / 2), (w * .985, .012, .012), mat='gold', b=.3, **GO)]
def lancet(cx, y0, hw, sy, n=10):
    e = hw * .5; r = hw + e; a = np.pi - np.arange(1, n + 1) / n * math.acos(e / r); o = [[cx - hw, y0], [cx - hw, sy]] + [[cx + e + r * math.cos(t), sy + r * math.sin(t)] for t in a]; return np.array(o + [[2 * cx - x, y] for x, y in o[:-1][::-1]])
# where things are along the shelf, in hundreds of pixels from its middle; hud.ts has the same numbers.
# two tall lights for the two hands, four small ones for the rest, the lantern between them, a knob at either end
TALL, SMALL, KNOBS = (-2.17, -1.21), (.95, 1.44, 1.93, 2.42), (-2.93, 2.93); T_ = (.232, .382, .69); S_ = (.445, .205, .69); K_ = (.64, .203); BAY = .62
def shelf():
    """The altar shelf, with a bell-frame standing in the middle of it. What hangs in the frame is bell()."""
    f = []; z3 = lambda p, z: np.c_[p, np.full(len(p), z)]; OAK = dict(col='33251a', wear=.5, wearc='77593a', dirt=1.0, sws=1.2, bump=.004); s_ = lambda c, d, **k: box(c, d, mat='stone', b=k.pop('b', .12), **ST)
    f += [s_((0, .60, -.10), (6.44, .84, .2), b=.02), s_((0, .09, .02), (6.58, .21, .30), b=.06)]
    for a, b in ((-3.29, -2.62), (-.76, -.56), (.56, 3.29)): f += [s_(((a + b) / 2, 1.035, .02), (b - a, .06, .30), b=.15), tube([[a, 1.075, .175], [b, 1.075, .175]], .014, 'gold', 8, **GO), tube([[a, 1.000, .150], [b, 1.000, .150]], .008, 'gold', 8, **GO)]
    for y, z, r in ((.200, .175, .012), (-.004, .175, .012)): f.append(tube([[-3.27, y, z], [3.27, y, z]], r, 'gold', 8, **GO))
    # the two tall lights break through the cornice under gables of their own
    for x in TALL:
        y0, hw, sy = T_; f += [tube(z3(lancet(x, y0 - .014, hw + .020, sy), .05), .024, 'gold', 8, False, **GO), tube(z3(lancet(x, y0 - .026, hw + .056, sy), .02), .024, 'black', 8, False, wear=.8)]
        q = lancet(x, sy - .02, hw + .100, sy); f += [tube(z3(q, .03), .034, 'stone', 6, False, **ST), plate(lambda u, v, q=q, x=x: np.array([*(np.array([x, .8]) + (q[int(round(u * (len(q) - 1)))] - [x, .8]) * v), -.03]), len(q), 5, 'stone', .02, **ST)]
        top = sy + 1.414 * (hw + .1); f += [tube([[x, top - .01, .03], [x, top + .035, .03]], [.052, .040], 'stone', 6, **ST), tube([[x, top + .035, .03], [x, top + .055, .03]], [.062, .062], 'gold', 10, **GO)]
        for sx in (1, -1): f.append(ball(np.array([x + sx * (hw + .10), sy - .03, .075]), .024, 'gold', 6, **GO))
    for x in (-2.66, -1.69, -.73):   # buttresses between them, with little finials
        f += [s_((x, .50, .045), (.058, .58, .12)), s_((x, .245, .05), (.085, .07, .16)), tube([[x, .79, .045], [x, .83, .045], [x, 1.02, .045]], [.050, .040, .004], 'stone', 4, **ST), ball(np.array([x, .76, .115]), .017, 'gold', 6, **GO)]
    # four small lights over a row of tablets
    for x in SMALL:
        y0, hw, sy = S_; f += [tube(z3(lancet(x, y0 - .010, hw + .013, sy - .004), .03), .016, 'gold', 8, False, **GO), tube(z3(lancet(x, y0 - .018, hw + .030, sy - .004), .005), .014, 'black', 8, False, wear=.8), s_((x, .318, .02), (.44, .16, .06), b=.1)]
    for x in (.70, 1.195, 1.685, 2.175, 2.67): f += [s_((x, .56, .03), (.030, .72, .10)), ball(np.array([x, .40, .09]), .012, 'gold', 5, **GO)]
    # prickets: whatever is ready has a flame standing on it, and the page puts it there
    for x in SMALL + KNOBS: f += [tube([[x, 1.07, .06], [x, 1.105, .06]], [.030, .020], 'black', 8, wear=.8), tube([[x, 1.105, .06], [x, 1.122, .06]], [.046, .046], 'gold', 10, **GO)]
    for x in KNOBS:
        y, r = K_; f += [tube(np.array([[x + np.sin(a) * k, y + np.cos(a) * k, z] for a in np.linspace(0, 2 * np.pi, 48)]), t, m, 8, False, **kw) for k, t, z, m, kw in ((r + .029, .026, .02, 'black', dict(wear=.8)), (r + .005, .011, .045, 'gold', GO))]
        for a in np.arange(4) * np.pi / 2 + np.pi / 4: f.append(ball(np.array([x + math.sin(a) * .275, y + math.cos(a) * .275, .03]), .018, 'gold', 6, **GO))
    # the bell-frame: two posts, braces, the headstock they carry, and the wheel behind it
    f += [s_((0, .62, -.12), (1.2, .9, .12), b=.05)]
    for sx in (1, -1):
        x = sx * BAY; f += [box((x, .86, .06), (.095, 1.32, .16), mat='wood', b=.12, **OAK), s_((x, .28, .06), (.15, .16, .22)), box((x, .62, .06), (.108, .035, .175), mat='black', b=.2, wear=.7), box((x, 1.18, .06), (.108, .035, .175), mat='black', b=.2, wear=.7)] + [ball(np.array([x, y, .155]), .014, 'gold', 5, **GO) for y in (.62, 1.18)]
        f += [tube([[x - sx * .02, 1.16, .03], [x - sx * .20, 1.49, .03]], [.034, .034], 'wood', 6, **OAK)]
        f += [tube([[sx * .80, 1.585, .06], [sx * .90, 1.585, .06], [sx * .97, 1.585, .06]], [.050, .040, .010], 'black', 8, wear=.8)]
    f += [box((0, 1.585, .06), (1.60, .20, .20), mat='wood', b=.16, **OAK), tube([[-.79, 1.690, .16], [.79, 1.690, .16]], .010, 'gold', 6, **GO), tube([[-.79, 1.480, .16], [.79, 1.480, .16]], .010, 'gold', 6, **GO)]
    for x in (-.70, .70): f += [box((x, 1.585, .06), (.050, .215, .215), mat='black', b=.2, wear=.7), ball(np.array([x, 1.585, .175]), .018, 'gold', 6, **GO)]
    wh = lambda r, t, m, z=-.10, **k: tube(np.array([[np.sin(a) * r, .93 + np.cos(a) * r, z] for a in np.linspace(0, 2 * np.pi, 72)]), t, m, 8, False, **k); f += [wh(.80, .030, 'wood', **OAK), wh(.80, .012, 'gold', -.062, **GO), wh(.70, .012, 'black', wear=.8)]
    for i in range(16):
        d = np.array([math.sin(i * math.pi / 8), math.cos(i * math.pi / 8), 0]); c = np.array([0, .93, -.10])
        if d[1] > -.3: f.append(tube([c + d * .3, c + d * .80], .018, 'wood', 6, **OAK))
        if d[1] > .05 and i % 2: f.append(tube([c + d * .82, c + d * .90], [.022, .003], 'gold', 6, **GO))
    # at each end a tower; along the top a crest
    for x in (-3.24, 3.24): f += [s_((x, .60, .06), (.11, 1.10, .20)), tube([[x, 1.12, .06], [x, 1.17, .06], [x, 1.42, .06]], [.090, .066, .003], 'stone', 4, **ST), ball(np.array([x, 1.425, .06]), .020, 'gold', 6, **GO)]
    for x in (1.195, 1.685, 2.175, 2.67): f.append(tube([[x, 1.07, .05], [x, 1.10, .05], [x, 1.18, .05]], [.030, .022, .002], 'gold', 6, **GO))
    # the plate with the level on it, under the lantern; wind on one side of it and learning on the other
    q = np.array([[-.44, .0], [.44, .0], [.53, .10], [.44, .205], [-.44, .205], [-.53, .10]]); q = np.r_[q, q[:1]]; f += [box((0, .10, .16), (.94, .185, .06), mat='black', b=.2, wear=.4), tube(z3(q, .205), .017, 'gold', 8, False, **GO)]
    for a, b in GROOVES: f.append(tube(z3(np.array([[a, .055], [b, .055], [b, .145], [a, .145], [a, .055]]), .175), .009, 'gold', 6, False, **GO))
    return f
GROOVES = ((-3.12, -.62), (.62, 3.12))
BRONZE = dict(col='3f3120', rough=.42, wear=.7, wearc='b08c50', dirt=1.0, dirtc='1b2420', mott=.5)
WIN = (.52, .225, .80)       # the opening in the bell: its foot, half its width, where its arch begins
SLITS = [(sx * .118, y) for y in (.578, .690, .802, .914) for sx in (1, -1)]
def bell(open_=False):
    """The Ember burns where the clapper used to be: a parish bell with a window cut in it, hung in the frame of shelf().
    Shut, its two leaves are pierced, and the page draws the light behind the holes. Open, they stand out to either side."""
    P = [(.0, 1.245), (.10, 1.245), (.19, 1.225), (.265, 1.165), (.300, 1.08), (.312, .96), (.325, .82), (.345, .68), (.380, .56), (.430, .46), (.480, .385), (.500, .345), (.492, .315), (.455, .305), (.44, .33)]; P = curve(np.array([(r, y, 0) for r, y in P]), 40)[:, :2]
    f = [dress(grid([[(math.sin(a) * max(r, .001), y, math.cos(a) * max(r, .001)) for a in np.linspace(0, 2 * math.pi, 73)] for r, y in P], True), 'gold', **BRONZE)]; R_ = lambda y: float(np.interp(-y, -P[:, 1][:34], P[:, 0][:34]))
    for y, t in ((1.150, .010), (1.120, .006), (.455, .010), (.425, .006), (.375, .012)): f.append(tube(np.array([[math.sin(a) * (R_(y) + .003), y, math.cos(a) * (R_(y) + .003)] for a in np.linspace(0, 2 * math.pi, 64)]), t, 'gold', 6, False, **GO))
    # the crown it hangs by
    f += [tube(curve([[sx * .055, 1.23, .06], [sx * .13, 1.31, .06], [sx * .11, 1.41, .06], [0, 1.45, .06]], 14), .026, 'gold', 8, **BRONZE) for sx in (1, -1)] + [tube([[0, 1.22, .02], [0, 1.52, .02]], .036, 'gold', 8, **BRONZE), box((0, 1.475, .08), (.30, .045, .12), mat='black', b=.2, wear=.7)] + [ball(np.array([x, 1.475, .15]), .013, 'gold', 5, **GO) for x in (-.11, .11)]
    y0, hw, sy = WIN; Z = .52; z3 = lambda p, z: np.c_[p, np.full(len(p), z)]; f += [tube(z3(lancet(0, y0 - .012, hw + .016, sy), Z), .020, 'black', 8, False, wear=.85), tube(z3(lancet(0, y0 - .012, hw + .036, sy), Z - .02), .014, 'gold', 8, False, **GO)]
    for sx in (1, -1):
        for y in (.60, .82): f.append(tube([[sx * (hw + .018), y - .030, Z + .01], [sx * (hw + .018), y + .030, Z + .01]], .022, 'black', 8, wear=.85))
    e = hw * .5; r = hw + e; arch = lambda x: sy + math.sqrt(max(0, r * r - (abs(x) + e) ** 2)) if abs(x) < hw else sy     # how high the opening is, so far from its middle
    leaf = lambda sx, at: plate(lambda u, v: at(sx, u, y0 + (arch(sx * hw * (1 - u)) - y0) * v), 9, 12, 'black', .012, wear=.75, wearc='7d6a4c')
    if not open_: f += [leaf(sx, lambda sx, u, y: np.array([sx * hw * (1 - u), y, Z - .015])) for sx in (1, -1)] + [tube([[0, y0, Z], [0, arch(0), Z]], .009, 'gold', 6, **GO)] + [tube(np.array([[sx * .036 + math.sin(a) * .020, .746 + math.cos(a) * .020, Z + .01] for a in np.linspace(0, 2 * math.pi, 16)]), .006, 'gold', 5, False, **GO) for sx in (1, -1)]
    else:
        t = 2.45      # how far round they have swung
        at = lambda sx, u, y: np.array([sx * (hw + .022 - math.cos(t) * hw * 1.12 * u), y, Z + .012 + math.sin(t) * hw * u]); f += [leaf(sx, at) for sx in (1, -1)]
        for sx in (1, -1): f.append(tube([at(sx, u, y) + [0, 0, .012] for u, y in [(0, y0)] + [(1, y0)] + [(u, arch(hw * (1 - u))) for u in np.linspace(1, 0, 9)]], .008, 'gold', 6, **GO)); f += [ball(at(sx, .5, y) + [0, 0, .02], .013, 'gold', 5, **GO) for y in (.60, .74, .88)]
    return f
def slit(x, y, w=.046, h=.050): return [(x - w, y), (x, y - h * .8), (x + w, y), (x + w * .72, y + h * .5), (x, y + h), (x - w * .72, y + h * .5)]
def build(kind):
    h = Human(gender=.3 if kind == 'mana' else .9, muscle=.6, weight=.4, tall=1.86, grip=(.25, .25), hunch=0); f = Fit(h); q = f.q
    f.add(tunic(f, 'stone', lo=-.1, sleeve=.4, off=.02, a=.008, neck=False, **ST)); [f.add(sleeve_wide(f, S, 'stone', .25, 1.9, r0=.085, r1=.16, drop=.10, **ST)) for S in 'LR']; f.add(f.bare(lambda m: np.maximum(f.arm(m, 'L', 1.8, 9), f.arm(m, 'R', 1.8, 9)), 'stone', **ST))
    f.add(skirt(f, [f.suit], 'stone', y0=.05, y1=.04, r0=.03, flare=.2, seed=3, both=False, **ST)); hd = f.bare(lambda m: np.where(f.isarm(m, 'L') + f.isarm(m, 'R') > .02, -FAR, m.v[:, 1] - f.P['neck'][1] + .1), 'stone', **ST); f.add(hd); f.add(hood(f, 'stone', off=.035, open_=.062, peak=.05, **ST)); W = f.P['chest'] + np.array([0, .10, -.12]) * q
    for x in (1, -1):
        if kind == 'mana':   # feathers, three rows
            bow = curve([W + np.array([x * .05, 0, 0]), W + np.array([x * .22, .30, -.02]), W + np.array([x * .50, .36, -.02]), W + np.array([x * .74, .20, 0])], 24); f.add(tube(bow, [.040, .048, .038, .020], 'stone', 10, **ST))
            for row, (n, L, w, z) in enumerate(((13, .72, .085, 0), (13, .42, .075, .022), (12, .22, .060, .042))):
                for i in range(n): t = .06 + .94 * i / (n - 1); p = bow[int(t * (len(bow) - 1))]; a = lerp(-1.65, -.75, t ** 1.3); d = np.array([x * math.cos(a), math.sin(a), 0]); f.add(feather(p + np.array([0, 0, z]), d, np.array([0, 0, 1.]), L * (.62 + .5 * t if row == 0 else 1), w, 'stone', **ST))
        else:                # leather stretched on long fingers
            wr = W + np.array([x * .34, .42, -.03]); f.add(tube(curve([W + np.array([x * .05, 0, 0]), W + np.array([x * .20, .16, -.03]), wr], 14), [.045, .034, .036], 'stone', 9, **ST)); tips = [W + np.array([x * a, b, 0]) for a, b in ((.80, .30), (.78, -.08), (.62, -.42), (.36, -.66))]; F_ = [curve([wr, lerp(wr, t, .5) + np.array([x * .05, .07, .02]), t], 14) for t in tips]; [f.add(tube(p, [.028, .018, .006], 'stone', 8, **ST)) for p in F_]; F_.append(curve([W + np.array([x * .06, -.02, 0]), W + np.array([x * .10, -.3, 0]), W + np.array([x * .12, -.62, 0])], 14)); f.add(tube(curve([wr, wr + np.array([x * .03, .10, .02]), wr + np.array([x * .10, .15, .03])], 6), [.022, .014, .002], 'gold', 8, **GO))
            for a, b in zip(F_, F_[1:]): f.add(plate(lambda u, v, a=a, b=b: lerp(a[int(round(v * 13))], b[int(round(v * 13))], u) + (wr - lerp(a[13], b[13], .5)) * .16 * np.sin(np.pi * u) * v ** 2 + np.array([0, 0, -.03 * np.sin(np.pi * u) * v]), 8, 14, 'stone', .006, **ST))
    top_ = np.array([0, h.top, f.P['head'][2]])
    if kind == 'mana': f.add(tube(np.array([[np.sin(a) * .20, np.cos(a) * .20, 0] for a in np.linspace(0, 2 * np.pi, 40)]) + top_ + np.array([0, -.08, -.14]), .012, 'gold', 8, False, **GO)); [f.add(tube(np.array([[np.sin(a) * r, np.cos(a) * r, 0] for r in (.20, .25 + .05 * (i % 2))]) + top_ + np.array([0, -.08, -.14]), [.012, .002], 'gold', 6, **GO)) for i, a in enumerate(np.linspace(0, 2 * np.pi, 17)[:-1])]
    else:
        for x in (1, -1): f.add(tube(curve([top_ + np.array([x * .06, -.05, .03]), top_ + np.array([x * .17, .03, .02]), top_ + np.array([x * .22, .16, .03]), top_ + np.array([x * .14, .27, .06])], 16), [.036, .030, .018, .002], 'gold', 10, **GO))
    L = []; seat(L); f.add(*L)
    for x in (1, -1):        # little buttresses with pinnacles
        for k, (X_, H_) in enumerate(((.74, .56), (.60, .30))): f.add(box((x * X_, .1 + H_ / 2, C[2] + .02), (.10, H_, .14), mat='stone', b=.08, **ST)); f.add(tube([[x * X_, .1 + H_, C[2] + .02], [x * X_, .14 + H_, C[2] + .02], [x * X_, .32 + H_, C[2] + .02]], [.075, .055, .002], 'stone', 4, **ST)); f.add(ball(np.array([x * X_, .32 + H_, C[2] + .02]), .020, 'gold', 6, **GO))
    return f
def hole(sc, pts, z=.02):
    """A hole clean through: pts is an outline in x, y."""
    me = bpy.data.meshes.new('hole'); me.from_pydata([(x, -z, y) for x, y in pts], [], [tuple(range(len(pts)))]); o = bpy.data.objects.new('hole', me); sc.collection.objects.link(o); m = bpy.data.materials.new('hole'); m.use_nodes = True; m.node_tree.nodes.clear(); a, b = m.node_tree.nodes.new('ShaderNodeHoldout'), m.node_tree.nodes.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(a.outputs[0], b.inputs[0]); me.materials.append(m)
circle = lambda x, y, r, n=72: [(x + math.sin(a) * r, y + math.cos(a) * r) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
def shoot(f, W, H, at, span, out, holes=(), rig='row', samples=40, quality=88):
    """Pieces to a clear picture, W by H, `span` units across its longer side."""
    orient(f) if rig == 'row' else None; sc = studio.clear(); mats = {}
    for i, m in enumerate(f):
        stuff.curve(m); k = stuff.key(m.mat)
        if k not in mats: mats[k] = stuff.build(m.mat)[0]
        studio.add(m, f'p{i}', mats[k])
    for h in holes: hole(sc, *h)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.30, .34, .45, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55; x0, y0 = at; to = (x0, 0, y0 if rig == 'row' else 1.1)
    if rig == 'row': k = max(1, span / 6.64) if span > 3 else .42; [studio.light('AREA', (x0 + x * k, y * k, y0 + z * k), e * k * k, c, s_ * k, to) for x, y, z, e, c, s_ in ((-3.4, -4.2, 2.65, 620, (1, .84, .64), 2.0), (3.6, -1.2, 2.65, 260, (.55, .7, 1), 1.5), (0, -4.5, -3.95, 170, (1, .7, .45), 2.4))]
    else: studio.light('AREA', (-2.2, -3.2, 3.6), 330, (1, .84, .64), 1.0, to); studio.light('AREA', (2.6, 1.8, 3.2), 260, (.55, .7, 1), 1.0, to); studio.light('AREA', (2.2, -3, .6), 60, (1, .7, .45), 1.5, to); studio.light('POINT', (0, -.75, .9), 14, {'life': (1, .16, .08), 'mana': (.15, .35, 1)}[rig])
    for l in sc.objects:
        if l.type == 'LIGHT': l.visible_camera = False
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = span; o = bpy.data.objects.new('c', cam); o.location = (x0, -8, y0); o.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(o); sc.camera = o; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.film_transparent = True; sc.cycles.samples = samples; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    p = os.path.join(os.environ.get('S', '/tmp'), f'hud_{out}.png'); sc.render.filepath = p; bpy.ops.render.render(write_still=True); im = Image.open(p).convert('RGBA'); quality and im.save(f'{OUT}/{out}.webp', quality=quality, method=6); print(out, W, H, quality and os.path.getsize(f'{OUT}/{out}.webp') // 1024, 'kB'); return im
if __name__ == '__main__':
    for kind in (sys.argv[1:] or ('life', 'mana', 'shelf', 'bell')):
        if kind == 'shelf': shoot(shelf(), 1328, 360, (0, .88), 6.64, 'shelf', [(lancet(x, *T_), .012) for x in TALL] + [(lancet(x, *S_), .006) for x in SMALL] + [(circle(x, *K_), .012) for x in KNOBS] + [([(a + .008, .063), (b - .008, .063), (b - .008, .137), (a + .008, .137)], .1745) for a, b in GROOVES])
        elif kind == 'bell':
            for o in (False, True): shoot(bell(o), 236, 260, (0, .90), 1.30, 'bell_open' if o else 'bell_shut', [(lancet(0, *WIN), .519)] if o else [(slit(x, y), .521) for x, y in SLITS])
        else: shoot(build(kind).pieces, 440, 480, (0, 1.235), 2.52, 'orb_' + kind, [(circle(0, C[1], R - .004, 96), C[2] + .02)], kind)
