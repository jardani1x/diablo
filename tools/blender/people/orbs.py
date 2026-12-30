"""The oak and bronze along the bottom of the screen.
python orbs.py [life mana shelf bell]
life, mana  two wayside shrines, as they stand at a fork in the road: a box of old oak under a shingled gable, with a round window in it.
            An iron sun stands on the ridge of one and an iron moon on the other (440 by 480). hud.py makes smaller ones with the same function.
shelf       the bar between them: two tall windows and four small ones, a frame for a bell, two knobs, the level with a groove on either side (1328 by 360; hud.ts knows where each hole is)
bell        what hangs in the frame, with the window in it shut and open (bell_shut, bell_open: 236 by 260)
The holes are left clear; the page draws glass and light behind them. What phones have instead is in hud.py."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, numpy as np, studio, stuff
from wardrobe import *
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/ui')
BEAM = dict(col='3b2716', wear=.55, wearc='8e6a40', dirt=1.0, sws=.9, bump=.005); ST = dict(col='2b2b2d', wear=.5, wearc='76736e', dirt=1.0, sws=.9, bump=.004); GO = dict(col='7a5c2c', rough=.46, wear=.6, wearc='c9a35c', dirt=1.0, dirtc='17130b', mott=.4)
def rope(P, t, turns, mat='wood', closed=False, **kw):
    """Two strands laid round each other along a line of points in the plane of the screen."""
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; u = np.linspace(0, d[-1], max(60, int(turns * 15))); Q = np.stack([np.interp(u, d, P[:, i]) for i in range(3)], 1); T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); S_ = np.stack([-T[:, 1], T[:, 0], T[:, 2] * 0], 1); a = u / d[-1] * turns * 2 * np.pi
    return [tube(Q + (S_ * np.cos(a + q)[:, None] + np.array([0, 0, 1.]) * np.sin(a + q)[:, None]) * t * .85, t, mat, 7, not closed, **kw) for q in (0, np.pi)]
def flower(o, r, mat, back):
    """Six petals in a ring, as they are cut into spinning wheels and gravestones."""
    o = np.asarray(o, float); f = [tube(np.array([[o[0] + math.sin(a) * r, o[1] + math.cos(a) * r, o[2]] for a in np.linspace(0, 2 * np.pi, 33)]), r * .125, 'wood', 6, False, **back)]
    for i in range(6): a = i * math.pi / 3; R_ = np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1.]]); f.append(ball(o + np.array([math.sin(a), math.cos(a), 0]) * r * .49, r * .49, 'wood', 6, squash=(.40, 1, .35), R=R_, **mat))
    return f
def teeth(a, b, t, mat):
    """A row of points hanging under an edge."""
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); u = (b - a) / L; F = np.stack([u, np.array([-u[1], u[0], 0]), [0, 0, 1.]], 1) @ np.array([[.7071, -.7071, 0], [.7071, .7071, 0], [0, 0, 1.]]); z = max(3, round(L / (t * 1.76)))
    return [box(a + u * (i + .5) * L / z, (t, t, t * 1.2), F, 'wood', .10, **mat) for i in range(z)]
def lancet(cx, y0, hw, sy, n=10):
    e = hw * .5; r = hw + e; a = np.pi - np.arange(1, n + 1) / n * math.acos(e / r); o = [[cx - hw, y0], [cx - hw, sy]] + [[cx + e + r * math.cos(t), sy + r * math.sin(t)] for t in a]; return np.array(o + [[2 * cx - x, y] for x, y in o[:-1][::-1]])
# where things are along the shelf, in hundreds of pixels from its middle; hud.ts has the same numbers.
# two tall lights for the two hands, four small ones for the rest, the lantern between them, a knob at either end
TALL, SMALL, KNOBS = (-2.17, -1.21), (.95, 1.44, 1.93, 2.42), (-2.93, 2.93); T_ = (.232, .382, .69); S_ = (.445, .205, .69); K_ = (.64, .203); BAY = .62
def shelf():
    """A shelf of old oak, with a bell-frame standing in the middle of it. What hangs in the frame is bell()."""
    f = []; z3 = lambda p, z: np.c_[p, np.full(len(p), z)]; OAK = dict(col='2b1e14', wear=.5, wearc='77593a', dirt=1.0, sws=1.2, bump=.004); s_ = lambda c, d, lie=0, b=.12: box(c, d, mat='wood', b=b, **{**BEAM, 'lie': lie}); g = np.random.default_rng(4)
    upright = lambda x0, x1, y0, y1, z, n: [box(((x0 + (i + .5) * (x1 - x0) / n), (y0 + y1) / 2, z + g.uniform(-.006, .006)), ((x1 - x0) / n * .975, y1 - y0, .12), mat='wood', b=.08, **{**BEAM, 'col': ('2a1c11', '332213', '241810')[i * 2 % 3]}) for i in range(n)]
    f += upright(-3.22, 3.22, .18, 1.02, -.12, 26) + [box((0, .60, -.20), (6.40, .84, .06), mat='wood', b=.02, col='120c08'), s_((0, .09, .02), (6.58, .21, .30), 1, .06)]
    for a, b in ((-3.29, -2.62), (-.76, -.56), (.56, 3.29)): f += [s_(((a + b) / 2, 1.035, .02), (b - a, .06, .30), 1, .15), tube([[a, 1.075, .175], [b, 1.075, .175]], .014, 'gold', 8, **GO), tube([[a, 1.000, .150], [b, 1.000, .150]], .008, 'gold', 8, **GO)]
    for a, b in ((-3.17, -2.70), (.72, 3.17)): f += teeth((a, .995, .10), (b, .995, .10), .036, BEAM)
    for y, z, r in ((.200, .175, .012), (-.004, .175, .012)): f.append(tube([[-3.27, y, z], [3.27, y, z]], r, 'gold', 8, **GO))
    # the two tall lights break through the cornice under gables of their own
    for x in TALL:
        y0, hw, sy = T_; f += [tube(z3(lancet(x, y0 - .014, hw + .020, sy), .05), .024, 'gold', 8, False, **GO), tube(z3(lancet(x, y0 - .026, hw + .056, sy), .02), .024, 'black', 8, False, wear=.8)]
        q = lancet(x, sy - .02, hw + .100, sy); f += [tube(z3(q, .00), .040, 'wood', 6, False, **BEAM), *rope(z3(q, .055), .019, 13, **{**BEAM, 'wear': .8}), plate(lambda u, v, q=q, x=x: np.array([*(np.array([x, .8]) + (q[int(round(u * (len(q) - 1)))] - [x, .8]) * v), -.03]), len(q), 5, 'wood', .02, **BEAM)]
        top = sy + 1.414 * (hw + .1); f += [tube([[x, top - .01, .03], [x, top + .035, .03]], [.052, .040], 'wood', 6, **BEAM), tube([[x, top + .035, .03], [x, top + .055, .03]], [.062, .062], 'gold', 10, **GO)]
        for sx in (1, -1): f.append(ball(np.array([x + sx * (hw + .10), sy - .03, .075]), .024, 'gold', 6, **GO))
    for x in (-2.66, -1.69, -.73):   # buttresses between them, with little finials
        f += [s_((x, .50, .045), (.058, .58, .12)), s_((x, .245, .05), (.085, .07, .16)), tube([[x, .78 + .22 * i / 11, .045] for i in range(12)], [.030, .044, .030, .024, .034, .046, .044, .030, .020, .024, .018, .004], 'wood', 12, **BEAM), ball(np.array([x, .76, .115]), .017, 'gold', 6, **GO)]
    # four small lights over a row of tablets
    for x in SMALL:
        y0, hw, sy = S_; f += [tube(z3(lancet(x, y0 - .010, hw + .013, sy - .004), .03), .016, 'gold', 8, False, **GO), tube(z3(lancet(x, y0 - .018, hw + .030, sy - .004), .005), .014, 'black', 8, False, wear=.8), s_((x, .318, .02), (.44, .16, .06), 1, .1)]
    for x in (.70, 1.195, 1.685, 2.175, 2.67): f += [s_((x, .56, .03), (.030, .72, .10)), ball(np.array([x, .40, .09]), .012, 'gold', 5, **GO)]
    # prickets: whatever is ready has a flame standing on it, and the page puts it there
    for x in SMALL + KNOBS: f += [tube([[x, 1.07, .06], [x, 1.105, .06]], [.030, .020], 'black', 8, wear=.8), tube([[x, 1.105, .06], [x, 1.122, .06]], [.046, .046], 'gold', 10, **GO)]
    for x in KNOBS:
        y, r = K_; f += [tube(np.array([[x + np.sin(a) * k, y + np.cos(a) * k, z] for a in np.linspace(0, 2 * np.pi, 48)]), t, m, 8, False, **kw) for k, t, z, m, kw in ((r + .029, .026, .02, 'black', dict(wear=.8)), (r + .005, .011, .045, 'gold', GO))]
        for a in np.arange(4) * np.pi / 2 + np.pi / 4: f.append(ball(np.array([x + math.sin(a) * .275, y + math.cos(a) * .275, .03]), .018, 'gold', 6, **GO))
    # the bell-frame: two posts, braces, the headstock they carry, and the wheel behind it
    f += upright(-.60, .60, .17, 1.07, -.10, 5)
    for sx in (1, -1):
        x = sx * BAY; f += [box((x, .86, .06), (.095, 1.32, .16), mat='wood', b=.12, **OAK), s_((x, .28, .06), (.15, .16, .22)), box((x, .62, .06), (.108, .035, .175), mat='black', b=.2, wear=.7), box((x, 1.18, .06), (.108, .035, .175), mat='black', b=.2, wear=.7)] + [ball(np.array([x, y, .155]), .014, 'gold', 5, **GO) for y in (.62, 1.18)]
        f += [tube([[x - sx * .02, 1.16, .03], [x - sx * .20, 1.49, .03]], [.034, .034], 'wood', 6, **OAK)]
        f += [tube([[sx * .80, 1.585, .06], [sx * .90, 1.585, .06], [sx * .97, 1.585, .06]], [.050, .040, .010], 'black', 8, wear=.8)]
    f += [box((0, 1.585, .06), (1.60, .20, .20), mat='wood', b=.16, **OAK, lie=1)] + teeth((-.76, 1.478, .10), (.76, 1.478, .10), .040, OAK) + [flower((x, 1.585, .163), .066, {**BEAM, 'wear': .9}, OAK)[i] for x in (-.36, 0, .36) for i in range(7)] + [tube([[-.79, 1.690, .16], [.79, 1.690, .16]], .001, 'gold', 4), tube([[-.79, 1.690, .16], [.79, 1.690, .16]], .010, 'gold', 6, **GO), tube([[-.79, 1.480, .16], [.79, 1.480, .16]], .010, 'gold', 6, **GO)]
    for x in (-.70, .70): f += [box((x, 1.585, .06), (.050, .215, .215), mat='black', b=.2, wear=.7), ball(np.array([x, 1.585, .175]), .018, 'gold', 6, **GO)]
    wh = lambda r, t, m, z=-.10, **k: tube(np.array([[np.sin(a) * r, .93 + np.cos(a) * r, z] for a in np.linspace(0, 2 * np.pi, 72)]), t, m, 8, False, **k); f += [wh(.80, .030, 'wood', **OAK), wh(.80, .012, 'gold', -.062, **GO), wh(.70, .012, 'black', wear=.8)]
    for i in range(16):
        d = np.array([math.sin(i * math.pi / 8), math.cos(i * math.pi / 8), 0]); c = np.array([0, .93, -.10])
        if d[1] > -.3: f.append(tube([c + d * .3, c + d * .80], .018, 'wood', 6, **OAK))
        if d[1] > .05 and i % 2: f.append(tube([c + d * .82, c + d * .90], [.022, .003], 'gold', 6, **GO))
    # at each end a turned post
    for x in (-3.24, 3.24): f += [tube([[x, .19 + 1.13 * i / 44, .08] for i in range(45)], [.060 + .018 * math.exp(-((i / 44 - .5) / .10) ** 2) + .014 * sum(math.exp(-((i / 44 - o) / .025) ** 2) for o in (.08, .24, .76, .92)) - .012 * sum(math.exp(-((i / 44 - o) / .03) ** 2) for o in (.16, .84)) for i in range(45)], 'wood', 14, **BEAM)] + [tube([[x, y - .012, .08], [x, y + .012, .08]], .080, 'black', 12, wear=.7) for y in (.26, 1.25)] + [ball(np.array([x, 1.385, .08]), .058, 'gold', 9, **GO)]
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
def shrine(kind, c, r, w, eave, foot, th, gap, k, fin):
    """c, r: the middle of the window and its radius. w: half the width of the box; eave: how far out the roof comes; foot: what it stands on.
    th, gap: how steep the roof is, and how far from the middle of the window it passes. k: how thick everything is. fin: how large the iron on the ridge."""
    f = []; cx, cy = c; day = kind == 'life'; g = np.random.default_rng(3 if day else 8); si, co = math.sin(th), math.cos(th); line = lambda x, d: cy + (d - abs(x) * si) / co
    OAK = dict(col='3b2716' if day else '322d28', wear=.6, wearc='8e6a40' if day else '867d6e', dirt=1.0, sws=.8, bump=.005); DARK = {**OAK, 'col': '21160d' if day else '1f1c19'}; LIE = {**OAK, 'lie': 1}; TONE = [{**OAK, 'col': x} for x in (('3b2716', '442e1b', '322012') if day else ('322d28', '3b352e', '2a2622'))]
    IRON = dict(col='5a5550', rough=.42, wear=.9, wearc='b9b1a5', dirt=.7, rust=.08, bump=.002); N = 7
    ring = lambda q, t, z, mat, **kw: tube(np.array([[cx + math.sin(a) * q, cy + math.cos(a) * q, z] for a in np.linspace(0, 2 * np.pi, 97)]), t, mat, 12, False, **kw)
    # the box: seven upright boards, none quite like the next, and the dark behind them
    f.append(plate(lambda u, v: np.array([cx + lerp(-w, w, u) * .99, lerp(foot, line(lerp(-w, w, u), gap), v), -.11 * k]), 15, 9, 'wood', .02 * k, **DARK))
    for i in range(N):
        x0, x1 = -w + 2 * w * (i + .02) / N, -w + 2 * w * (i + .98) / N; z = -.05 * k + g.uniform(-.008, .008) * k
        f.append(plate(lambda u, v, x0=x0, x1=x1, z=z: np.array([cx + lerp(x0, x1, u), lerp(foot, line(lerp(x0, x1, u), gap + .02 * k), v), z + .010 * k * math.sin(math.pi * u) ** .5]), 7, 22, 'wood', .03 * k, **TONE[i * 2 % 3]))
    # two posts at its corners: turned for the day, twisted for the night
    for sx in (1, -1):
        x = cx + sx * (w + .01 * k); y0, y1 = foot, line(w, gap) - .01 * k; H = y1 - y0; ys = np.linspace(0, 1, 90)
        if day:
            bead = lambda t: .052 + .020 * np.exp(-((t - .10) / .030) ** 2) + .020 * np.exp(-((t - .90) / .030) ** 2) + .024 * np.exp(-((t - .5) / .11) ** 2) + .014 * np.exp(-((t - .27) / .022) ** 2) + .014 * np.exp(-((t - .73) / .022) ** 2) - .012 * np.exp(-((t - .19) / .03) ** 2) - .012 * np.exp(-((t - .81) / .03) ** 2)
            f.append(tube([[x, y0 + H * t, .05 * k] for t in ys], [bead(t) * k for t in ys], 'wood', 14, **OAK))
        else:
            f += [tube([[x + math.cos(t * 15 + q) * .026 * k, y0 + H * t, .05 * k + math.sin(t * 15 + q) * .026 * k] for t in ys], .034 * k, 'wood', 9, **OAK) for q in (0, math.pi)]
            f += [tube([[x, y0 + H * t0, .05 * k], [x, y0 + H * t0 + .06 * k, .05 * k]], .070 * k, 'wood', 14, **OAK) for t0 in (.0, .93)]
        for t in (.06, .94) if day else (.10, .90): f.append(tube([[x, y0 + H * t - .008 * k, .05 * k], [x, y0 + H * t + .008 * k, .05 * k]], .076 * k, 'black', 14, wear=.7))
    # round the window: a dark moulding, a rope carved on it, a lip of bell-bronze, and a nail for each of the eight hours
    q = r + .088 * k; f += [ring(r + .060 * k, .062 * k, .0, 'wood', **DARK), ring(r + .012 * k, .017 * k, .058 * k, 'gold', **GO), ring(q + .042 * k, .012 * k, .045 * k, 'gold', **GO)]
    f += rope([[cx + math.sin(a) * q, cy + math.cos(a) * q, .055 * k] for a in np.linspace(0, 2 * np.pi, 361)], .020 * k, round(q / k * 66), closed=True, **{**OAK, 'wear': .8})
    for i in range(8): a = i * math.pi / 4; e = 1.35 if i == 0 else 1; f += [ball(np.array([cx + math.sin(a) * q, cy + math.cos(a) * q, .078 * k]), .034 * k * e, 'gold', 8, squash=(1, 1, .7), **GO), ball(np.array([cx + math.sin(a) * q, cy + math.cos(a) * q, .102 * k]), .012 * k * e, 'black', 5, wear=.8)]
    # a flower with six petals cut into either lower corner
    for sx in (1, -1): f += flower((cx + sx * (w - .150 * k), foot + .135 * k, -.018 * k), .088 * k, {**OAK, 'wear': .9}, DARK)
    # the roof: two boards that meet, shingles along the top of them, teeth along the foot, and a turned drop at either end
    for sx in (1, -1):
        u, n = np.array([sx * co, -si, 0]), np.array([sx * si, co, 0]); F = np.stack([u * sx, n, [0, 0, 1.]], 1); L = eave / co; mid = np.array([cx, cy, 0]); at = lambda s, d, z: mid + np.array([0, gap / co, 0]) + u * s + n * d + np.array([0, 0, z])
        f += [box(at(L / 2, .052 * k, .06 * k), (L, .100 * k, .15 * k), F, 'wood', .10, **LIE), tube([at(.03 * k, .080 * k, .140 * k), at(L - .02 * k, .080 * k, .140 * k)], .007 * k, 'gold', 6, **GO), box(at(L / 2, .118 * k, .02 * k), (L * 1.01, .030 * k, .24 * k), F, 'wood', .10, **DARK)]
        m = max(5, round(L / (.135 * k))); f += [ball(at((i + .5) * L / m, .040 * k, .136 * k), .013 * k, 'gold', 5, **GO) for i in range(m)]
        for i in range(m):
            t = -.17 * sx; R2 = F @ np.array([[math.cos(t), -math.sin(t), 0], [math.sin(t), math.cos(t), 0], [0, 0, 1.]]); f.append(box(at((i + .55) * L / m, .150 * k + g.uniform(-.004, .004), .03 * k), (L / m * 1.30, .034 * k, (.28 + g.uniform(-.02, .02)) * k), R2, 'wood', .12, **TONE[i % 3]))
        f += teeth(at(.04 * k, 0, .075 * k), at(L - .03 * k, 0, .075 * k), .050 * k, OAK)
        e = at(L - .05 * k, -.01 * k, .06 * k); f += [tube([e, e - [0, .05 * k, 0], e - [0, .085 * k, 0], e - [0, .13 * k, 0], e - [0, .175 * k, 0]], [.020 * k, .022 * k, .038 * k, .020 * k, .003 * k], 'wood', 10, **OAK)]
    top = cy + gap / co; f += [box((cx, top + .035 * k, .06 * k), (.10 * k, .16 * k, .20 * k), mat='wood', b=.12, **DARK), ball(np.array([cx, top + .035 * k, .165 * k]), .026 * k, 'gold', 7, **GO)]
    # what stands on the ridge is wrought iron
    y0 = top + .115 * k; o = np.array([cx, y0 + .56 * fin, .05 * k]); iron = lambda p, t, n=8, cap=True: tube(p, t, 'iron', n, cap, **IRON); f += [iron([[cx, y0, .05 * k], [cx, o[1] - .2 * fin, .05 * k]], [.030 * k, .018 * k]), tube([[cx, y0 + .01 * k, .05 * k], [cx, y0 + .035 * k, .05 * k]], .042 * k, 'gold', 10, **GO)]
    P = lambda a, d: o + np.array([math.sin(a) * d, math.cos(a) * d, 0]) * fin
    if day:
        f += [iron([P(a, .20) for a in np.linspace(0, 2 * np.pi, 49)], .036 * fin, 8, False), ball(o, .095 * fin, 'gold', 9, squash=(1, 1, .5), **GO)]
        for i in range(12): a = i * math.pi / 6; f.append(iron([P(a, .22), P(a, .38), P(a, .54)], [.040 * fin, .030 * fin, .004]) if i % 2 == 0 else iron([P(a + math.sin(t * 6.28) * .10, .22 + .24 * t) for t in np.linspace(0, 1, 14)], [.026 * fin, .022 * fin, .004], 6))
    else:
        b = np.linspace(.85, 2 * np.pi - .85, 60) + math.pi / 2; f += [iron([P(a, .34) for a in b], [.006 * fin, .060 * fin, .092 * fin, .100 * fin, .092 * fin, .060 * fin, .006 * fin], 10), iron([P(math.pi, .34), P(math.pi, .44)], .03 * fin)]
        s = o + np.array([.07 * fin, 0, 0]); f += [tube([s - np.array([math.sin(a), math.cos(a), 0]) * .13 * fin, s, s + np.array([math.sin(a), math.cos(a), 0]) * .13 * fin], [.004 * fin, .032 * fin, .004 * fin], 'gold', 6, **GO) for a in np.arange(4) * math.pi / 4]
    return f
def footing(w, y, k, col='2a1c11'):
    """What a shrine stands on: a course of field stones, and an oak sill held by iron."""
    f = []; g = np.random.default_rng(5); n = 7; o = np.sort(np.r_[-w, np.linspace(-w, w, n + 1)[1:-1] + g.uniform(-.03, .03, n - 1) * w, w])
    f += [box(((a + b) / 2, y + .045 * k, .02), (b - a - .008, (.100 + g.uniform(-.006, .006)) * k, .34 * k), mat='stone', b=.28, **ST) for a, b in zip(o, o[1:])]
    f += [box((0, y + .145 * k, .02), (w * 1.86, .105 * k, .30 * k), mat='wood', b=.10, col=col, wear=.6, wearc='7d6a50', dirt=1.0, sws=.8, bump=.004, lie=1)] + [box((x, y + .145 * k, .02), (.055 * k, .118 * k, .33 * k), mat='black', b=.2, wear=.7) for x in (-w * .80, w * .80)]
    return f
BIG = dict(c=(0, .845), r=.60, w=.80, eave=.985, foot=.19, th=math.radians(36), gap=.765, k=1.0, fin=.50)
def hole(sc, pts, z=.02):
    """A hole clean through: pts is an outline in x, y."""
    me = bpy.data.meshes.new('hole'); me.from_pydata([(x, -z, y) for x, y in pts], [], [tuple(range(len(pts)))]); o = bpy.data.objects.new('hole', me); sc.collection.objects.link(o); m = bpy.data.materials.new('hole'); m.use_nodes = True; m.node_tree.nodes.clear(); a, b = m.node_tree.nodes.new('ShaderNodeHoldout'), m.node_tree.nodes.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(a.outputs[0], b.inputs[0]); me.materials.append(m)
circle = lambda x, y, r, n=72: [(x + math.sin(a) * r, y + math.cos(a) * r) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
def shoot(f, W, H, at, span, out, holes=(), samples=40, quality=88):
    """Pieces to a clear picture, W by H, `span` units across its longer side."""
    orient(f); sc = studio.clear(); mats = {}
    for i, m in enumerate(f):
        stuff.curve(m); k = stuff.key(m.mat)
        if k not in mats: mats[k] = stuff.build(m.mat)[0]
        studio.add(m, f'p{i}', mats[k])
    for h in holes: hole(sc, *h)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.30, .34, .45, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55; x0, y0 = at; to = (x0, 0, y0)
    k = max(1, span / 6.64) if span > 3 else .42; [studio.light('AREA', (x0 + x * k, y * k, y0 + z * k), e * k * k, c, s_ * k, to) for x, y, z, e, c, s_ in ((-3.4, -4.2, 2.65, 620, (1, .84, .64), 2.0), (3.6, -1.2, 2.65, 260, (.55, .7, 1), 1.5), (0, -4.5, -3.95, 170, (1, .7, .45), 2.4))]
    for l in sc.objects:
        if l.type == 'LIGHT': l.visible_camera = False
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = span; o = bpy.data.objects.new('c', cam); o.location = (x0, -8, y0); o.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(o); sc.camera = o; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.film_transparent = True; sc.cycles.samples = samples; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    p = os.path.join(os.environ.get('S', '/tmp'), f'hud_{out}.png'); sc.render.filepath = p; bpy.ops.render.render(write_still=True); im = Image.open(p).convert('RGBA'); quality and im.save(f'{OUT}/{out}.webp', quality=quality, method=6); print(out, W, H, quality and os.path.getsize(f'{OUT}/{out}.webp') // 1024, 'kB'); return im
if __name__ == '__main__':
    for kind in (sys.argv[1:] or ('life', 'mana', 'shelf', 'bell')):
        if kind == 'shelf': shoot(shelf(), 1328, 360, (0, .88), 6.64, 'shelf', [(lancet(x, *T_), .012) for x in TALL] + [(lancet(x, *S_), .006) for x in SMALL] + [(circle(x, *K_), .012) for x in KNOBS] + [([(a + .008, .063), (b - .008, .063), (b - .008, .137), (a + .008, .137)], .1745) for a, b in GROOVES])
        elif kind == 'bell':
            for o in (False, True): shoot(bell(o), 236, 260, (0, .90), 1.30, 'bell_open' if o else 'bell_shut', [(lancet(0, *WIN), .519)] if o else [(slit(x, y), .521) for x, y in SLITS])
        else: shoot(shrine(kind, **BIG) + footing(.86, .0, 1.0, '2a1c11' if kind == 'life' else '2a2622'), 440, 480, (0, 1.235), 2.52, 'orb_' + kind, [(circle(0, BIG['c'][1], BIG['r'] - .004, 96), .2)])
