"""The stone, iron and old brass that hold the screen together on phones and tablets. One lamp for all of it, high on the left.
python hud.py [sill dais life mana slot cluster coin stick knob plaque bezel frame close]
A unit is 100 pixels of the page. Three pixels are made for each of the page's.
sill    a course of carved stone along the bottom, made so that its ends meet (border-image, repeated)
dais    the block between the orbs, sill's taller neighbour (border-image, cut into nine)
life, mana   the two sockets: horns on one, a crown of rays on the other
slot    a place on the belt         coin    the rim of a small button        cluster the skills, all in one piece of tracery (src/ui/ui.css knows where each opening is)
stick, knob  what the left thumb pushes, and the leather boss on it          plaque  slate with a thin line of brass (nine pieces)        bezel   round the corner map
frame, close  round every page, and the way out of it"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from orbs import *
STONE = ('stone', dict(col='26272a', wear=.55, wearc='6e6c69', dirt=1.0, sws=.62, bump=.006)); SLATE = ('stone', dict(col='24272b', wear=.35, wearc='6a7078', dirt=.8, sws=1.1, bump=.002, mott=.35))
IRON = ('iron', dict(col='2f2c2a', rough=.52, wear=.75, wearc='8c847a', dirt=.9, rust=.28, sws=.4, bump=.003)); PEWTER = ('iron', dict(col='4a4742', rough=.44, wear=.85, wearc='a89f90', dirt=.95, rust=.10, sws=.4, bump=.0025)); BRASS = ('gold', GO); BONE = ('bone', dict(col='8f8674', wear=.3, wearc='c2b89f', dirt=1.0)); HIDE = ('leather', dict(col='33231a', wear=.55, wearc='7a5a3c', dirt=.9, sws=.5, bump=.006))
m_ = lambda f, mat, *a, **kw: f(*a, mat=mat[0], **{**mat[1], **kw})
def ngon(c, r, n=96, a0=0): return np.array([[c[0] + math.sin(a) * r, c[1] + math.cos(a) * r] for a in np.linspace(0, 2 * math.pi, n, endpoint=False) + a0])
def rect(c, w, h, cut=0, n=1):
    """A rectangle with its corners cut (n=1), or hollowed out (n>1)."""
    x, y = w / 2, h / 2; o = []
    for sx, sy in ((1, 1), (1, -1), (-1, -1), (-1, 1)):
        a = [(sx * (x - cut), sy * y), (sx * x, sy * (y - cut))]
        if n > 1: a = [(sx * (x - cut * math.sin(t)), sy * (y - cut * math.cos(t))) for t in np.linspace(math.pi / 2, 0, n)]
        o += a if sx * sy > 0 else a[::-1]
    return np.array(o) + c
def rim(p, prof, mat, **kw):
    """Runs a section [(outwards, forwards)] round a closed outline."""
    p = np.asarray(p, float); area = np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]); p = p if area < 0 else p[::-1]; d = np.roll(p, -1, 0) - p; d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); nn = np.stack([-d[:, 1], d[:, 0]], 1); q = nn + np.roll(nn, 1, 0); q /= np.maximum((q * nn).sum(1, keepdims=True), .35)
    return dress(grid([[(*(a + b * o), z) for a, b in zip(np.r_[p, p[:1]], np.r_[q, q[:1]])] for o, z in prof], True), mat[0], **{**mat[1], **kw})
def slab(p, z, mat, n=10, **kw): p = np.asarray(p, float); c = p.mean(0); q = np.r_[p, p[:1]]; return dress(grid([[(*(c + (a - c) * k), z) for a in q] for k in np.linspace(1, 0, n)], True), mat[0], **{**mat[1], **kw})
FLAT = lambda w, z=.05, b=.012: [(-.002, -.02), (-.002, z - b), (b * .8, z), (w - b, z), (w, z - b), (w, -.02)]
def rivet(x, y, z, r=.018, mat=IRON): return m_(ball, mat, np.array([x, y, z]), r, n=6)
def thread(p, r, z, mat=BRASS): p = np.asarray(p); return m_(tube, mat, np.c_[np.r_[p, p[:1]], np.full(len(p) + 1, z)], r, n=8, cap=False)
def spike(a, b, r, mat=IRON): a, b = np.array(a, float), np.array(b, float); return m_(tube, mat, np.array([a + (b - a) * t for t in (0, .25, 1)]), [r, r * .8, .002], n=6)

def sill():
    f = []; H = .44
    for k in range(-3, 13):
        x = (k + .5) * .24; f += [m_(tube, STONE, np.c_[lancet(x, .07, .082, .15), np.full(len(lancet(x, .07, .082, .15)), .01)], .017, n=7, cap=False), m_(box, STONE, (x + .12, .19, .02), (.034, .28, .07), b=.2), rivet(x, H - .035, .082, .013), rivet(x + .12, H - .035, .082, .013)]
        f += [m_(ball, STONE, np.array([x, .285, .025]), .020, n=5)]
    f += [m_(box, STONE, (1.2, .16, -.06), (6, .5, .1), b=.02), m_(box, STONE, (1.2, .345, .0), (6, .045, .12), b=.2), m_(box, STONE, (1.2, .035, .02), (6, .10, .14), b=.15), m_(box, IRON, (1.2, H - .035, .03), (6, .062, .10), b=.22)]; f.append(m_(tube, BRASS, [[-1.8, H - .078, .07], [4.2, H - .078, .07]], .008, n=8)); return f
def dais():
    o = rect((0, 0), 1.96, 1.16, .10); f = [slab(rect((0, 0), 1.86, 1.06, .08), .0, STONE, 14), rim(rect((0, 0), 1.76, .96, .07), FLAT(.095, .075, .016), IRON), thread(rect((0, 0), 1.72, .92, .06), .009, .030), thread(rect((0, 0), 1.875, 1.075, .085), .006, .077)]
    f += [rivet(sx * x, sy * y, .078, .015) for sx in (1, -1) for sy in (1, -1) for x, y in ((.80, .528), (.60, .528), (.40, .528), (.20, .528), (.928, .40), (.928, .20))] + [rivet(0, sy * .528, .078, .015) for sy in (1, -1)] + [rivet(sx * .928, 0, .078, .015) for sx in (1, -1)]
    for sx in (1, -1):
        for sy in (1, -1): q = np.array([sx * .775, sy * .375]); f += [m_(tube, BRASS, np.c_[curve([q + [sx * .035, -sy * .11], q + [sx * .045, 0], q + [sx * .005, sy * .035], q + [-sx * .10, sy * .040]], 14), np.full(12, .02)[:1].repeat(len(curve([q, q + .1, q + .2, q + .3], 14)))], [.003, .010, .010, .003], n=7), rivet(*(q + [sx * .035, sy * .030]), .025, .014, BRASS)]
    return f
def socket(kind):
    r = .345; f = [rim(ngon((0, 0), r), [(-.004, -.04), (-.004, .055), (.012, .072), (.052, .060), (.060, .04), (.060, -.04)], IRON), thread(ngon((0, 0), r + .004), .010, .070), thread(ngon((0, 0), r + .058), .008, .055)]
    for i in range(18):       # stones, each a little out of true
        a0, a1 = (i + .035) / 18 * 2 * math.pi, (i + .965) / 18 * 2 * math.pi; g = np.random.default_rng(i + 7); o = g.uniform(-.006, .008); t = np.linspace(a0, a1, 6); p = np.array([[math.sin(a) * (r + .125 + o), math.cos(a) * (r + .125 + o)] for a in t] + [[math.sin(a) * (r + .064), math.cos(a) * (r + .064)] for a in t[::-1]]); f += [slab(p, .040 + g.uniform(0, .010), STONE, 5), rim(p, [(-.001, .046), (.004, .036), (.004, -.05)], STONE)]
    f += [rivet(math.sin(a) * (r + .031), math.cos(a) * (r + .031), .070, .011) for a in np.linspace(0, 2 * math.pi, 25)[:-1]]
    for a in (.86, 2.28, -2.28, -.86): d = np.array([math.sin(a), math.cos(a), 0]); f += [m_(tube, IRON, curve([d * (r + .14) + [0, 0, .0], d * (r + .10) + [0, 0, .11], d * (r + .02) + [0, 0, .15], d * (r - .085) + [0, 0, .10]], 14), [.034, .032, .022, .002], n=8), m_(tube, BRASS, [d * (r + .115) + [0, 0, .085], d * (r + .075) + [0, 0, .135]], [.037, .034], n=9)]
    if kind == 'life':        # horns
        for x in (1, -1): f.append(m_(tube, PEWTER, curve([[x * .07, r + .08, .06], [x * .20, r + .125, .09], [x * .27, r + .20, .08], [x * .20, r + .285, .06]], 18), [.040, .036, .022, .002], n=9)); f += [m_(tube, BRASS, curve([[x * .115, r + .10, .073], [x * .145, r + .108, .080]], 4), [.043, .042], n=10)]
        f += [m_(ball, IRON, np.array([0, r + .115, .06]), .066, n=9, squash=(1, .85, .8)), spike((0, r + .15, .06), (0, r + .245, .06), .030), m_(ball, BRASS, np.array([0, r + .110, .115]), .022, n=7)]
    else:                     # rays
        for i, a in enumerate(np.linspace(-.62, .62, 7)): d = np.array([math.sin(a), math.cos(a), 0]); f.append(spike(d * (r + .11) + [0, 0, .05], d * (r + (.275 if i % 2 else .215) - .05 * abs(a)) + [0, 0, .05], .024, PEWTER))
        f += [m_(tube, IRON, [[math.sin(a) * (r + .135), math.cos(a) * (r + .135), .055] for a in np.linspace(-.70, .70, 24)], .021, n=8), m_(tube, BRASS, [[math.sin(a) * (r + .135), math.cos(a) * (r + .135), .076] for a in np.linspace(-.66, .66, 24)], .008, n=8), m_(ball, BRASS, np.array([0, r + .135, .080]), .026, n=7)]
    f += [m_(box, STONE, (0, -r - .155, -.01), (.84, .09, .14), b=.12), m_(box, STONE, (0, -r - .095, -.03), (.62, .08, .10), b=.12), m_(box, IRON, (0, -r - .128, .055), (.80, .020, .03), b=.3)]; return f
def slot():
    q = rect((0, 0), .35, .35, .035); f = [rim(q, FLAT(.044, .055, .014), IRON), thread(rect((0, 0), .352, .352, .036), .007, .040)]
    for sx in (1, -1):
        for sy in (1, -1): f.append(rivet(sx * .186, sy * .186, .058, .017, BRASS))
    return f
# where the openings of the cluster are, from its lower right corner: right, bottom, width, height (0: round). ui.css has the same numbers.
OPEN = [(4, 4, 72, 84), (84, 4, 46, 54), (17, 97, 46, 54), (138, 4, 46, 54), (138, 66, 46, 54), (73, 120, 46, 54), (84, 66, 46, 0)]; CW, CH = 190, 196
def gothic(x, y, w, h, n=12):
    """A pointed opening with straight sides, as wide as w, h tall, its lower left corner at x, y."""
    hw = w / 2; rise = min(hw * 1.18, h * .55); R_ = (hw * hw + rise * rise) / (2 * hw); t = np.linspace(0, math.asin(rise / R_), n); left = [(x + R_ - R_ * math.cos(a), y + h - rise + R_ * math.sin(a)) for a in t]; return np.array([(x, y)] + left + [(2 * x + w - a, b) for a, b in left[:-1][::-1]] + [(x + w, y)])
def cluster():
    f = []; tops = []
    for i, (r, b, w, h) in enumerate(OPEN):
        x, y, w, h = (CW - r - w) / 100, b / 100, w / 100, h / 100
        q = ngon((x + w / 2, y + w / 2), w / 2, 72) if not h else gothic(x, y, w, h, 16); f += [rim(q, FLAT(.046, .055 + .012 * (i == 0), .015), PEWTER), thread(q, .0075, .038), rim(q, [(-.004, .02), (-.030, -.06)], IRON)]
        if h: tops.append((x + w / 2, y + h, i))
    for x, y, i in tops:
        if i in (0, 1, 3): f.append(m_(ball, BRASS, np.array([x, y + .022, .062]), .018, n=7)); continue
        f += [spike((x, y + .02, .03), (x, y + .150, .03), .030, PEWTER), m_(ball, BRASS, np.array([x, y + .030, .070]), .019, n=7)]
    P = lambda r, b: (CW - r) / 100 and ((CW - r) / 100, b / 100)
    for r, b in ((80, 8), (80, 30), (134, 8), (134, 24), (134, 89), (107, 62), (161, 62), (80, 89)): x, y = P(r, b); f.append(rivet(x, y, .064, .019, BRASS))
    for a, b in (((40, 90), (40, 96)), ((96, 114), (96, 118)), ((63, 122), (73, 134)), ((63, 108), (84, 100))): (x0, y0), (x1, y1) = P(*a), P(*b); f.append(m_(tube, IRON, [[x0, y0, .02], [x1, y1, .02]], .026, n=8))
    return f
def coin():
    q = ngon((0, 0), .128, 72); f = [rim(q, FLAT(.036, .045, .013), PEWTER), thread(q, .0065, .034)]
    for a in np.arange(4) * math.pi / 2: f.append(m_(ball, PEWTER, np.array([math.sin(a) * .166, math.cos(a) * .166, .012]), .018, n=6))
    return f
def stick():
    f = [rim(ngon((0, 0), .485), [(-.01, -.03), (-.01, .045), (.012, .070), (.06, .082), (.108, .066), (.125, .040), (.125, -.03)], IRON), thread(ngon((0, 0), .487), .009, .062), thread(ngon((0, 0), .588), .007, .076)]
    # the well: leather, sewn in eight, sinking to an iron cup
    f.append(dress(grid([[(math.sin(a) * r, math.cos(a) * r, z + .010 * abs(math.sin(a * 4)) * (r / .48) ** 2) for a in np.linspace(0, 2 * math.pi, 129)] for r, z in ((.485, .015), (.44, .002), (.36, -.022), (.27, -.035), (.20, -.038), (.0, -.04))], True), HIDE[0], **HIDE[1])); f += [rim(ngon((0, 0), .215), [(-.02, -.05), (-.01, -.012), (.012, -.008), (.022, -.03)], IRON)]
    for i in range(8):
        a = i * math.pi / 4; d = np.array([math.sin(a), math.cos(a)]); s = np.array([d[1], -d[0]]); 
        for k in np.linspace(.27, .45, 7): f.append(m_(tube, HIDE, [[*(d * k + s * .016), -.012 + .04 * max(0, k - .36)], [*(d * (k + .004)), .002 + .04 * max(0, k - .36)], [*(d * k - s * .016), -.012 + .04 * max(0, k - .36)]], .0045, n=5, col='8a6f4c', wear=.2))
        if i % 2 == 0: f += [m_(tube, BRASS, [[*(d * .535 + s * .045), .080], [*(d * .580), .086], [*(d * .535 - s * .045), .080]], [.004, .011, .004], n=6), m_(ball, BRASS, np.array([*(d * .530), .080]), .012, n=6)]
        else: f.append(rivet(*(d * .540), .080, .022))
        for o in (-.26, -.13, .13, .26): e = np.array([math.sin(a + o), math.cos(a + o)]); f.append(m_(tube, IRON, [[*(e * .515), .076], [*(e * .565), .079]], .007, n=5, col='14110f', wear=.1)) if i % 2 == 0 else None
    return f
def knob():
    f = [dress(grid([[(math.sin(a) * r, math.cos(a) * r, z) for a in np.linspace(0, 2 * math.pi, 73)] for r, z in ((.225, .02), (.215, .07), (.185, .105), (.14, .125), (.09, .128), (.0, .124))], True), HIDE[0], **HIDE[1]), rim(ngon((0, 0), .212, 72), [(-.012, .0), (-.012, .075), (.004, .088), (.030, .080), (.042, .055), (.042, -.02)], IRON), thread(ngon((0, 0), .204, 72), .007, .084)]
    f += [rivet(math.sin(a) * .232, math.cos(a) * .232, .086, .013, BRASS) for a in np.arange(8) * math.pi / 4 + math.pi / 8] + [rim(ngon((0, 0), .062, 48), [(-.010, .10), (-.006, .136), (.008, .142), (.020, .130), (.022, .11)], IRON), m_(ball, BRASS, np.array([0, 0, .118]), .045, n=9, squash=(1, 1, .6))]
    for i in range(4): a = i * math.pi / 2 + math.pi / 4; d = np.array([math.sin(a), math.cos(a)]); f.append(m_(tube, HIDE, [[*(d * .085), .128], [*(d * .14), .126], [*(d * .195), .100]], [.004, .009, .004], n=6, col='1c130d'))
    return f
def plaque():
    f = [slab(rect((0, 0), 1.72, .36, .07, 7), .0, SLATE, 12), rim(rect((0, 0), 1.70, .34, .068, 7), [(-.004, .0), (.004, .022), (.020, .034), (.036, .026), (.044, .0), (.044, -.02)], IRON), thread(rect((0, 0), 1.62, .26, .055, 7), .0055, .006)]
    for sx in (1, -1):
        for sy in (1, -1): f += [m_(ball, BRASS, np.array([sx * .842, sy * .162, .024]), .017, n=6)]
    return f
def bezel():
    r = .50; f = [rim(ngon((0, 0), r, 128), [(-.012, -.05), (-.010, .040), (.006, .060), (.040, .058), (.052, .040), (.052, -.04)], IRON), thread(ngon((0, 0), r - .006, 128), .0085, .055), thread(ngon((0, 0), r + .052, 128), .008, .045)]
    for i in range(24):
        a0, a1 = (i + .03) / 24 * 2 * math.pi, (i + .97) / 24 * 2 * math.pi; g = np.random.default_rng(i + 41); o = g.uniform(-.016, .006); t = np.linspace(a0, a1, 6); w = r + .118 + o + g.uniform(-.006, .006, 6); p = np.array([[math.sin(a) * k, math.cos(a) * k] for a, k in zip(t, w)] + [[math.sin(a) * (r + .058), math.cos(a) * (r + .058)] for a in t[::-1]]); z = .034 + g.uniform(-.008, .010); f += [slab(p, z, STONE, 5), rim(p, [(-.001, z + .001), (.005, z - .010), (.005, -.05)], STONE)]
    f += [rivet(math.sin(a) * (r + .025), math.cos(a) * (r + .025), .062, .012) for a in np.linspace(0, 2 * math.pi, 33)[:-1]]
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4; d = np.array([math.sin(a), math.cos(a), 0]); s = np.array([d[1], -d[0], 0]); f += [m_(tube, PEWTER, [d * (r + .02) + [0, 0, .05], d * (r + .10) + [0, 0, .075], d * (r + .185) + [0, 0, .04]], [.036, .040, .003], n=6), m_(ball, BRASS, d * (r + .085) + [0, 0, .11], .018, n=7)] + [m_(tube, PEWTER, curve([d * (r + .045) + s * k * .02 + [0, 0, .055], d * (r + .075) + s * k * .085 + [0, 0, .060], d * (r + .030) + s * k * .135 + [0, 0, .050]], 10), [.020, .014, .002], n=6) for k in (1, -1)]
    return f
def frame():
    e, i = 1.300, 1.120; f = [rim(rect((0, 0), 2 * i, 2 * i, .02), [(-.002, -.02), (-.002, .028), (.012, .042), (.030, .034), (.034, .020), (.146, .020), (.150, .038), (.164, .046), (.178, .034), (.180, -.02)], IRON), thread(rect((0, 0), 2 * i - .010, 2 * i - .010, .02), .0075, .028), thread(rect((0, 0), 2 * i + .306, 2 * i + .306, .05), .0065, .048)]
    p = 2.645 * 340 / 640 / 4     # four studs to a length that repeats
    for sx in (1, -1):
        for k in (-1.5, -.5, .5, 1.5): f += [rivet(sx * (i + .090), k * p, .026, .020), rivet(k * p, sx * (i + .090), .026, .020)]
        for sy in (1, -1):
            c = np.array([sx * (i + .062), sy * (i + .062)]); q = ngon(c, .082, 64); f += [slab(ngon(c, .10, 64), .046, IRON, 6), rim(q, [(-.006, .03), (-.004, .066), (.012, .080), (.030, .070), (.034, .04), (.034, -.02)], PEWTER), thread(q, .007, .068), m_(ball, BRASS, np.array([*c, .062]), .030, n=9)]
            f += [spike((*(c + np.array([math.sin(a), math.cos(a)]) * .036), .058), (*(c + np.array([math.sin(a), math.cos(a)]) * .070), .052), .010, BRASS) for a in np.arange(8) * math.pi / 4]
            for u, v in (((-sx, 0), (0, -sy)), ((0, -sy), (-sx, 0))):     # a thorn along either side
                u, v = np.array(u, float), np.array(v, float); at = lambda a, b, z: [*(c + u * a + v * b), z]
                f += [m_(tube, PEWTER, curve([at(.10, .030, .05), at(.18, .052, .060), at(.27, .030, .058), at(.36, .058, .046)], 16), [.021, .018, .013, .002], n=7), m_(tube, PEWTER, curve([at(.205, .046, .058), at(.235, .085, .056), at(.285, .108, .048)], 8), [.011, .008, .001], n=6), m_(tube, PEWTER, curve([at(.285, .034, .056), at(.310, .004, .054), at(.350, -.012, .046)], 8), [.009, .006, .001], n=6)]
    return f
def close():
    q = ngon((0, 0), .122, 72); f = [slab(ngon((0, 0), .13, 48), -.03, SLATE, 6), rim(q, FLAT(.036, .045, .013), PEWTER), thread(q, .0065, .034)]
    for a in (.785, -.785):
        d = np.array([math.sin(a), math.cos(a)]); s = np.array([d[1], -d[0]]); f.append(m_(tube, BONE, [[*(d * t), .010 + .012 * (a > 0)] for t in (-.068, -.03, .03, .068)], [.013, .010, .010, .013], n=8)); f += [m_(ball, BONE, np.array([*(d * k * .076 + s * o * .012), .012 + .012 * (a > 0)]), .0155, n=6) for k in (1, -1) for o in (1, -1)]
    return f
# size in pixels of the page, the middle of the picture, how many made for each
VIEW = dict(sill=(240, 44, (1.2, .22), 3), dais=(200, 120, (0, 0), 3), life=(108, 116, (0, .055), 3.2), mana=(108, 116, (0, .055), 3.2), slot=(44, 44, (0, 0), 4), cluster=(CW, CH, (CW / 200, CH / 200), 3), coin=(38, 38, (0, 0), 4), stick=(126, 126, (0, 0), 3), knob=(54, 54, (0, 0), 4), plaque=(180, 44, (0, 0), 3), bezel=(142, 142, (0, 0), 4), frame=(264.5, 264.5, (0, 0), 640 / 264.5), close=(34, 34, (0, 0), 112 / 34))
MAKE = dict(sill=sill, dais=dais, life=lambda: socket('life'), mana=lambda: socket('mana'), slot=slot, cluster=cluster, coin=coin, stick=stick, knob=knob, plaque=plaque, bezel=bezel, frame=frame, close=close)
NAME = dict(life='seat_life', mana='seat_mana', knob='stick_knob')
if __name__ == '__main__':
    for kind in (sys.argv[1:] or VIEW):
        w, h, at, k = VIEW[kind]; name = NAME.get(kind, kind)
        if kind == 'sill':    # a little is made on either side, so that the ends can be melted together
            im = shoot(sill(), int((w + 60) * k), h * k, (at[0] - .0, at[1]), (w + 60) / 100, name, quality=0); a = np.asarray(im).astype(float); W, M = w * k, 30 * k; o = a[:, M:M + W].copy(); t = np.linspace(0, 1, M)[None, :, None]; o[:, -M:] = o[:, -M:] * (1 - t) + a[:, :M] * t; Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.webp', quality=88, method=6)
        elif kind == 'frame':   # the sides repeat, so the lamp may not fade along them: every side is evened out, and its end melted into its beginning
            from scipy.ndimage import gaussian_filter1d as soft
            a = np.asarray(shoot(frame(), 640, 640, at, w / 100, name, quality=0)).astype(float); D, A, B, M = 52, 150, 490, 24
            for turn in range(4):
                t = np.rot90(a, turn); strip = t[:D]; al = strip[..., 3:] / 255; lum = (strip[..., :3].mean(-1) * al[..., 0]).sum(0) / np.maximum(al[..., 0].sum(0), 1); lum = np.clip(lum, 0, np.percentile(lum[A:B], 75)); low = soft(lum, 34, mode='nearest'); strip[..., :3] = np.clip(strip[..., :3] * np.clip(low[A:B].mean() / np.maximum(low, 1), .5, 2)[None, :, None], 0, 255)
                k = np.linspace(0, 1, M)[None, :, None]; strip[:, B - M:B] = strip[:, B - M:B] * (1 - k) + strip[:, A + M - 1:A - 1:-1] * k; a = np.rot90(t, -turn).copy()
            Image.fromarray(a.astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.webp', quality=88, method=6)
        else: shoot(MAKE[kind](), round(w * k), round(h * k), at, max(w, h) / 100, name)
