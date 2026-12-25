"""The stone and gold along the bottom of the screen.
python orbs.py [life mana shelf]
life, mana  the statues that hold the two orbs: one horned with bat's wings, one haloed with feathers (440 by 480)
shelf       the bar between them: six windows, the sun, two knobs, the level and the groove for experience (1328 by 308; hud.ts knows where each hole is)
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
LANCETS = (-2.3, -1.58, -.86, .86, 1.58, 2.3)
def shelf():
    f = []; z3 = lambda p, z: np.c_[p, np.full(len(p), z)]
    f += [box((0, .60, -.10), (6.44, .84, .2), mat='stone', b=.02, **ST), box((0, .09, .02), (6.58, .21, .30), mat='stone', b=.06, **ST), box((0, 1.035, .02), (6.58, .06, .30), mat='stone', b=.15, **ST)]
    for y, z, r in ((.200, .175, .012), (-.004, .175, .012), (1.075, .175, .014), (1.000, .150, .008)): f.append(tube([[-3.27, y, z], [3.27, y, z]], r, 'gold', 8, **GO))
    f += [ball(np.array([x, 1.037, .172]), .013, 'gold', 5, **GO) for x in np.arange(-3.2, 3.21, .1) if abs(x) > .6]
    # courses of stone between the windows
    for x in LANCETS: f += [tube(z3(lancet(x, .225, .302, .58), .02), .022, 'gold', 8, False, **GO), tube(z3(lancet(x, .212, .334, .58), .005), .018, 'black', 8, False, wear=.8)]
    for x in (-2.66, -1.94, -1.22, 1.22, 1.94, 2.66):   # buttresses with little finials
        f += [box((x, .52, .045), (.058, .62, .12), mat='stone', b=.12, **ST), box((x, .245, .05), (.085, .07, .16), mat='stone', b=.12, **ST), tube([[x, .83, .045], [x, .87, .045], [x, 1.0, .045]], [.050, .040, .004], 'stone', 4, **ST), ball(np.array([x, .80, .115]), .017, 'gold', 6, **GO)]
    f += [tube([[0, .70, -.12], [0, .70, .035]], .535, 'stone', 56, **ST)] + [tube(np.array([[np.sin(a) * r, .70 + np.cos(a) * r, z] for a in np.linspace(0, 2 * np.pi, 72)]), t, m, 10, False, **k) for r, t, z, m, k in ((.432, .040, .06, 'black', dict(wear=.8)), (.396, .016, .10, 'gold', GO), (.470, .012, .09, 'gold', GO))]
    for i in range(32):
        a = i / 32 * 2 * np.pi; l = .80 if i % 2 == 0 else .66
        if math.cos(a) < -.70: continue
        d = np.array([math.sin(a), math.cos(a), 0]); c = np.array([0, .70, .075]); f.append(tube(curve([c + d * .47, c + d * (.47 + (l - .47) * .5) + np.array([d[1], -d[0], 0]) * (0 if i % 2 == 0 else .018), c + d * l], 8), [.026, .018, .002], 'gold', 6, **GO))
    for x in (-2.95, 2.95):
        f += [tube(np.array([[x + np.sin(a) * r, .60 + np.cos(a) * r, z] for a in np.linspace(0, 2 * np.pi, 48)]), t, m, 8, False, **k) for r, t, z, m, k in ((.232, .026, .02, 'black', dict(wear=.8)), (.208, .011, .045, 'gold', GO))]
        for a in np.arange(4) * np.pi / 2 + np.pi / 4: f.append(ball(np.array([x + math.sin(a) * .275, .60 + math.cos(a) * .275, .03]), .018, 'gold', 6, **GO))
    # at each end a tower; along the top a crest
    for x in (-3.24, 3.24): f += [box((x, .60, .06), (.11, 1.10, .20), mat='stone', b=.12, **ST), tube([[x, 1.12, .06], [x, 1.17, .06], [x, 1.42, .06]], [.090, .066, .003], 'stone', 4, **ST), ball(np.array([x, 1.425, .06]), .020, 'gold', 6, **GO)]
    for i in range(-10, 11):
        x = i * .29
        if abs(x) > .72: f.append(tube([[x, 1.07, .05], [x, 1.10, .05], [x, 1.19, .05]], [.030, .022, .002], 'gold', 6, **GO))
    # the plate with the level on it, left of the groove, and its rim; the rim of the groove
    q = np.array([[-3.14, .0], [-2.36, .0], [-2.27, .10], [-2.36, .205], [-3.14, .205], [-3.23, .10]]); q = np.r_[q, q[:1]]; f += [box((-2.75, .10, .16), (.86, .185, .06), mat='black', b=.2, wear=.4), tube(z3(q, .205), .017, 'gold', 8, False, **GO)]
    f.append(tube(z3(np.array([[-2.20, .052], [3.12, .052], [3.12, .142], [-2.20, .142], [-2.20, .052]]), .175), .009, 'gold', 6, False, **GO)); return f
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
    for kind in (sys.argv[1:] or ('life', 'mana', 'shelf')):
        if kind == 'shelf': shoot(shelf(), 1328, 308, (0, .75), 6.64, 'shelf', [(lancet(x, .24, .285, .58), .006) for x in LANCETS] + [(circle(0, .70, .388), .055)] + [(circle(x, .60, .203), .012) for x in (-2.95, 2.95)] + [([(-2.19, .06), (3.11, .06), (3.11, .134), (-2.19, .134)], .1745)])
        else: shoot(build(kind).pieces, 440, 480, (0, 1.235), 2.52, 'orb_' + kind, [(circle(0, C[1], R - .004, 96), C[2] + .02)], kind)
