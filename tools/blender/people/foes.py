"""Those who did not stay buried, and those who dug. Bodies from MakeHuman (CC0), what they wear made here."""

from wardrobe import *
from folk import PLAIN

MALE, OLDM, FEM, OLDF = (
    'middleage_lightskinned_male_diffuse.png',
    'old_lightskinned_male_diffuse.png',
    'middleage_lightskinned_female_diffuse.png',
    'old_lightskinned_female_diffuse.png',
)
SHROUD = dict(col='6e6550', dirt=1.1, mott=0.8, hem=0.4)


def feet_wrapped(f, S, col='4a4232'):
    return [
        f.shell(
            lambda m: f.leg(m, S, 1.05, 9),
            'linen',
            0.007,
            0.004,
            3,
            bend=lambda m: 0.003 * np.abs(np.sin(m.v[:, 1] * 150 + 2 * m.v[:, 2] * 30)),
            src=f.skin,
            col=col,
            tile='weave',
            ts=(14, 14),
            tb=0.001,
            dirt=1.2,
        )
    ]


def sack(f, mat, off=0.013, **kw):
    """A bag over the head: measured round the skull from outside, ears pressed flat."""
    q = f.q
    c = f.P['head'] + np.array([0, 0.085, 0.022]) * q
    T = bvh(f.skin)
    nu, nv = 40, 26
    g = np.zeros((nv + 1, nu))
    for j in range(nv + 1):
        for i in range(nu):
            a = i / nu * 2 * np.pi
            e = lerp(-1.15, 1.5707, j / nv)
            d = np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])
            k = T.ray_cast(Vector(c + d * 0.5), Vector(-d), 0.6)
            g[j, i] = 0.5 - k[3] if k[0] else 0.10 * q
    side = np.abs(np.sin(np.arange(nu) / nu * 2 * np.pi)) > 0.93
    g[:, side] = np.minimum(g[:, side], 0.083 * q)
    for _ in range(3):
        p = np.pad(g, ((1, 1), (0, 0)), 'edge')
        g = 0.4 * g + 0.15 * (p[:-2] + p[2:] + np.roll(g, 1, 1) + np.roll(g, -1, 1))

    def at(u, v):
        a = u * 2 * np.pi
        e = lerp(-1.15, 1.5707, v)
        y, x = min(v * nv, nv - 1e-6), (u * nu) % nu
        j, i = int(y), int(x)
        t, w = y - j, x - i
        r = (g[j, i] * (1 - w) + g[j, (i + 1) % nu] * w) * (1 - t) + (
            g[j + 1, i] * (1 - w) + g[j + 1, (i + 1) % nu] * w
        ) * t
        return c + np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)]) * (
            r + off * q + 0.003 * np.sin(a * 7 + v * 9) * (1 - v)
        )

    return bone(plate(at, nu * 2, nv * 2, mat, 0.004, False, True, **kw), head=1)


def wisps(f, col='3a3a30', tip='7a7a66', n=46, L=0.13):
    """What hair is left."""
    c = f.P['head']
    e = f.h.at('eye.L')
    b = f.skin.copy().cut(
        np.where(
            f.skin.w[:, IDX['head']] > 0.6,
            np.minimum(
                f.skin.v[:, 1] - e[1] - 0.035 * f.q + 1.1 * np.maximum(0, c[2] + 0.02 * f.q - f.skin.v[:, 2]), FAR
            ),
            -FAR,
        )
    )
    return [
        bone(
            tufts(
                b,
                n,
                L * f.q,
                0.010 * f.q,
                'fur',
                4,
                1.0,
                np.array([0, -1.0, -0.2]),
                0.5,
                0.2,
                lift=0.15,
                vary=0.6,
                col=col,
                tip=tip,
            ),
            head=1,
        )
    ]


def eyes_lit(f, col='ffb040', r=0.0075):
    return [
        bone(ball(f.h.at('eye.' + S) + np.array([0, 0, 0.012]) * f.q, r * f.q, 'glow', 6, col=col), head=1)
        for S in 'LR'
    ]


def gravewoken():
    """The dead of the parish: grey, thin, wound in what they were buried in."""
    h = Human(
        gender=0.9,
        age=0.8,
        muscle=0.30,
        weight=0.16,
        height=0.5,
        race=(1, 0, 0),
        tall=1.72,
        grip=(0.25, 0.35),
        hunch=0.22,
    )
    f = Fit(h)
    gaunt(f, 1.2)
    DEAD = '1a1c10'
    T = (0.44, 0.56, 0.47)
    f.add(*head(f, OLDM, tone=T, eye='ice', browc='3a382c', brow='eyebrow007', dirt=1))
    f.add(*wisps(f))
    f.add(arms_bare(f, OLDM, T, dirt=1))
    f.add(*eyes_lit(f, 'd8f090', 0.008))
    su = f.add(tunic(f, 'linen', lo=-0.10, sleeve=0.55, off=0.010, r=0.090, drop=0.10, a=0.010, **SHROUD))
    lg = f.add(breeches(f, 'linen', to=1.35, off=0.012, a=0.012, **SHROUD))
    f.add(
        skirt(f, [f.suit, su, lg], 'linen', y0=0.05, y1=0.40, r0=0.010, flare=0.05, rag=0.45, nv=14, seed=81, **SHROUD)
    )
    f.add(*rope(f, [su], 0.07, col='4a3f2a'))
    [
        f.add(
            f.ring(
                [su],
                f.P['chest'] + np.array([0, y, 0]) * f.q,
                unit(np.array([x, 1, 0.1])),
                0.055 * f.q,
                'linen',
                0.006,
                0.004,
                56,
                0.4,
                3,
                col='7a7058',
                tile='weave',
                ts=(10, 10),
                tb=0.001,
                dirt=1.1,
            )
        )
        for y, x in ((0.06, 0.35), (-0.05, -0.30), (-0.13, 0.22))
    ]
    for S in 'LR':
        f.add(wraps(f, S, 'linen', 1.05 if S == 'L' else 1.45, 1.9, 0.006, col='6e6550', dirt=1.1))
        f.add(*feet_wrapped(f, S))
    rot(*f.pieces, col=DEAD)
    return f, dict()


def fenwretch():
    """Drowned in the fen and still wet: green, hunched, hung with weed."""
    h = Human(
        gender=0.8,
        age=0.7,
        muscle=0.45,
        weight=0.30,
        height=0.3,
        race=(0.6, 0, 0.4),
        tall=1.62,
        grip=(0.2, 0.2),
        hunch=0.42,
    )
    f = Fit(h)
    gaunt(f, 1.2)
    DEAD = '0e160c'
    T = (0.26, 0.46, 0.36)
    RA = dict(col='2e3524', dirt=1.2, mott=0.8)
    f.add(*head(f, OLDM, tone=T, eye='ice', brow='eyebrow007', browc='1a2012'))
    f.add(*wisps(f, '1a240f', '4a5a2a', 60, 0.20))
    f.add(arms_bare(f, OLDM, T))
    f.add(*eyes_lit(f, '9fffd0', 0.008))
    su = f.add(tunic(f, 'cloth', lo=-0.10, sleeve=0.4, off=0.010, r=0.10, drop=0.08, a=0.012, **RA))
    lg = f.add(breeches(f, 'cloth', to=1.2, off=0.012, a=0.012, **RA))
    sk = f.add(
        skirt(f, [f.suit, su, lg], 'cloth', y0=0.05, y1=0.36, r0=0.012, flare=0.06, rag=0.55, nv=14, seed=82, **RA)
    )
    f.add(weeds(su, 120, 0.16, 5))
    f.add(skirtw(f.h, weeds(sk, 90, 0.20, 6), 0.8))
    f.add(*rope(f, [su], 0.06, col='2c2a1a'))
    for S in 'LR':
        f.add(wraps(f, S, 'cloth', 1.2, 1.9, 0.006, **RA))
        f.add(*feet_wrapped(f, S, '23281a'))
        f.add(weeds(f.pieces[-2], 26, 0.14, 7))
    f.add(
        *[
            f.like(ball(f.P['chest'] + np.array(p) * f.q, r, 'bone', 6, (1, 0.7, 1), col='6a7060'))
            for p, r in (((0.10, 0.12, 0.06), 0.020), ((0.13, 0.09, 0.03), 0.014), ((-0.12, 0.13, 0.02), 0.018))
        ]
    )
    rot(*f.pieces, col=DEAD)
    return f, dict()


def flagellant():
    """Sorry, and proud of it: a pointed hood, a torn habit, a rope to hang from if it comes to that."""
    h = Human(gender=1, age=0.55, muscle=0.66, weight=0.34, height=0.5, race=(1, 0, 0), tall=1.78, grip=(0.8, 0.6))
    f = Fit(h)
    T = (0.92, 0.74, 0.66)
    RO = dict(col='7a2a1e', dirt=1.1, mott=0.6, hem=0.4)
    f.add(*head(f, MALE, tone=T, browc='2a1c12'))
    f.add(arms_bare(f, MALE, T))
    su = f.add(tunic(f, 'cloth', lo=-0.08, sleeve=0.45, off=0.013, r=0.075, a=0.010, **RO))
    lg = f.add(breeches(f, 'cloth', to=1.5, off=0.010, col='2a211a'))
    f.add(skirt(f, [f.suit, su, lg], 'cloth', y0=0.05, y1=0.26, r0=0.014, flare=0.09, rag=0.35, seed=83, **RO))
    q = f.q
    c = crown(f, 0)
    y = f.P['neck'][1] + 0.010 * q
    sa = sack(f, 'linen', col='7a6a4a', dirt=1.3, mott=0.9)
    f.add(sa)
    f.add(*eyes2(f, c + np.array([0, 0.0, 0.098]) * q, 'ffb050', 0.031, 0.008))
    f.add(
        bone(
            f.ring(
                [sa],
                f.P['neck'] + np.array([0, 0.035, 0.015]) * q,
                [0, 1, 0.25],
                0.022 * q,
                'linen',
                0.004,
                0.007,
                40,
                0.25,
                3,
                col='4a3a22',
                tile='braid',
                ts=(3, 26),
                tb=0.004,
            ),
            neck=1,
        )
    )
    for i in range(7):
        x = (i - 3) * 0.011
        f.add(
            bone(
                tube(
                    [
                        c + np.array([x - 0.004, -0.066, 0.108 - 9 * x * x]) * q,
                        c + np.array([x + 0.004, -0.086, 0.106 - 9 * x * x]) * q,
                    ],
                    0.0022 * q,
                    'leather',
                    5,
                    col='1a120c',
                ),
                head=1,
            )
        )
    g = np.random.default_rng(3)
    th = bone(
        f.ring(
            [sa],
            c + np.array([0, 0.040, 0]) * q,
            unit(np.array([0.05, 1, -0.12])),
            0.020 * q,
            'wood',
            0.006,
            0.012,
            48,
            0.25,
            2,
            col='2a1c10',
            tile='wrap',
            ts=(3, 30),
            tb=0.006,
        ),
        head=1,
    )
    f.add(th)
    for a_ in np.linspace(0, 2 * np.pi, 19)[:-1]:
        p, F = f.on(th, a_ + 0.1 * g.normal(), 0.002)
        f.add(
            bone(
                tube(
                    [p, p + (F[:, 2] * 1.0 + F[:, 1] * 0.6 * g.normal() + F[:, 0] * 0.5 * g.normal()) * 0.034 * q],
                    [0.0045 * q, 0.0004],
                    'wood',
                    5,
                    col='3a2818',
                ),
                head=1,
            )
        )
    f.add(
        f.shell(
            lambda m: np.minimum(
                m.v[:, 1] - f.P['neck'][1] + 0.09 * q, np.where(f.isarm(m, 'L') + f.isarm(m, 'R') > 0.35, -FAR, FAR)
            ),
            'cloth',
            0.026,
            0.005,
            14,
            src=f.suit,
            over=[su],
            **{**RO, 'col': '8a3324'},
        )
    )
    f.add(*rope(f, [su], 0.075, 0.013))
    f.add(tabard(f, f.pieces[:], 'linen', 0.06, 0.02, 0.42, out=0.02, col='8a7f66', dirt=1.2, mott=0.8))
    for S in 'LR':
        f.add(wraps(f, S, 'linen', 1.35, 1.9, 0.006, col='7a7058', dirt=1.2))
        f.add(*feet_wrapped(f, S))
    f.add(*[bone(x, chest=1) for x in sunmark(f)])
    return f, dict(weapon='wpn_scourge')


def eyes2(f, c, col='ffc060', d=0.031, r=0.005):
    return [bone(ball(c + np.array([s * d, 0, 0.004]) * f.q, r * f.q, 'glow', 6, col=col), head=1) for s in (1, -1)]


def sunmark(f, r=0.045, mat='gold', y=0.0):
    p = f.P['chest'] + np.array([0, y, 0]) * f.q
    T = bvh(*f.pieces)
    z = (
        max(
            (T.ray_cast(Vector((x, p[1] + k, 0.6)), Vector((0, 0, -1)), 1)[0] or (0, 0, 0.1))[2]
            for x in (-0.03, 0, 0.03)
            for k in (-0.03, 0.03)
        )
        + 0.008
    )
    c = np.array([0, p[1], z])
    F = np.eye(3)
    return [disc(c, F, r * 0.5, 0.008, mat)] + [
        tube(
            [
                c + np.array([np.sin(a), np.cos(a), 0]) * r * 0.55,
                c + np.array([np.sin(a), np.cos(a), 0]) * r * (1.25 if i % 2 else 0.95),
            ],
            [r * 0.11, r * 0.02],
            mat,
            5,
        )
        for i, a in enumerate(np.arange(12) * 0.5236)
    ]


def cantor():
    """One of the Choir: a white surplice gone grey, a cowl with no face in it that you would want to look at."""
    h = Human(
        gender=0.7,
        age=0.35,
        muscle=0.35,
        weight=0.3,
        height=0.4,
        race=(1, 0, 0),
        tall=1.64,
        grip=(0.6, 0.3),
        hunch=0.05,
    )
    f = Fit(h)
    gaunt(f, 1.0)
    DEAD = '15181c'
    BK = dict(col='16181e', dirt=0.8, hem=0.4)
    WH = dict(col='8f8f86', dirt=1.0, mott=0.6, hem=0.4, trim=PLAIN('5a5648', 0.010))
    f.add(*head(f, MALE, tone=(0.40, 0.50, 0.60), eye='ice', browc='202020'))
    f.add(*eyes_lit(f, '9fd4ff', 0.008))
    f.add(arms_bare(f, MALE, (0.40, 0.50, 0.60), 1.6))
    un = f.add(tunic(f, 'cloth', lo=-0.10, sleeve=1.8, off=0.008, r=0.060, **BK))
    lg = f.add(breeches(f, 'cloth', to=1.6, off=0.008, **BK))
    lo = f.add(skirt(f, [f.suit, un, lg], 'cloth', y0=0.05, y1=0.27, r0=0.018, flare=0.08, seed=84, **BK))
    su = f.add(tunic(f, 'linen', lo=-0.06, sleeve=0.3, off=0.018, r=0.085, it=5, **WH))
    f.add(skirt(f, [f.suit, su, lo], 'linen', y0=0.06, y1=0.42, r0=0.024, flare=0.12, rag=0.12, nv=16, seed=85, **WH))
    [f.add(sleeve_wide(f, S, 'linen', 0.25, 1.45, r0=0.075, r1=0.150, drop=0.12, **WH)) for S in 'LR']
    f.add(hood(f, 'cloth', off=0.032, open_=0.066, peak=0.03, **BK))
    f.add(
        f.shell(
            lambda m: np.minimum(
                m.v[:, 1] - f.P['neck'][1] + 0.10 * f.q, np.where(f.isarm(m, 'L') + f.isarm(m, 'R') > 0.30, -FAR, FAR)
            ),
            'cloth',
            0.028,
            0.005,
            14,
            src=f.suit,
            over=[su],
            **BK,
        )
    )
    [f.add(*boots(f, S, 'leather', 1.6, 0.010, straps=0, col='14100e')) for S in 'LR']
    f.add(*[bone(x, chest=1) for x in sunmark(f, 0.035, 'iron', -0.03)])
    rot(*f.pieces, col=DEAD)
    return f, dict(weapon='wpn_hymnal')


def tollman():
    """What the bell-ringers hired to keep the pilgrims honest. He wears one of the bells."""
    h = Human(
        gender=1, age=0.6, muscle=1.0, weight=0.95, height=0.8, race=(1, 0, 0), tall=2.30, grip=(0.9, 0.9), hunch=0.12
    )
    f = Fit(h)
    q = f.q
    T = (0.74, 0.58, 0.50)
    IR = dict(col='4a4540', wear=0.8, rust=0.5, dirt=1)
    LE = dict(col='38261a', dirt=1)
    tr = {'w': 0.014, 'h': 0.003, 'col': '7a5a2c', 'metal': 1, 'rough': 0.45}
    f.add(*head(f, MALE, tone=T))
    f.add(arms_bare(f, MALE, T, dirt=1))
    su = f.add(
        tunic(
            f,
            'leather',
            lo=-0.10,
            sleeve=0.1,
            off=0.014,
            r=0.10,
            a=0.004,
            it=4,
            tile='studs',
            ts=(6, 6),
            tb=0.004,
            **LE,
        )
    )
    lg = f.add(breeches(f, 'cloth', to=1.5, off=0.014, a=0.010, col='2c2620', dirt=1))
    f.add(skirt(f, [f.suit, su, lg], 'leather', y0=0.04, y1=0.45, r0=0.016, flare=0.08, rag=0.2, nv=14, seed=86, **LE))
    f.add(*tassets(f, f.pieces[:], 'iron', y=0.05, n=9, w=0.10, L=0.22, tilt=0.22, out=0.016, trim=tr, **IR))
    f.add(*belt(f, [su] + f.pieces[-9:], 'leather', 0.075, 0.085, 0.010, col='20140c', clasp='iron', cw=0.11))
    c = crown(f, -0.02)
    f.add(
        turn(
            c,
            [
                (0.190 * q, -0.17 * q),
                (0.172 * q, -0.155 * q),
                (0.142 * q, -0.08 * q),
                (0.126 * q, 0.02 * q),
                (0.114 * q, 0.10 * q),
                (0.075 * q, 0.15 * q),
                (0.002, 0.165 * q),
            ],
            'brass',
            44,
            (0.95, 1.08),
            'head',
            wear=0.8,
            dirt=1.1,
            col='6e4c22',
        ),
        *[
            bone(
                tube(
                    np.array([[np.sin(a) * r * 0.95, y, np.cos(a) * r * 1.08] for a in np.linspace(0, 6.2832, 45)]) * q
                    + c,
                    0.007 * q,
                    'brass',
                    6,
                    False,
                    wear=0.9,
                ),
                head=1,
            )
            for r, y in ((0.191, -0.165), (0.128, 0.02), (0.117, 0.095))
        ],
        bone(
            tube(
                np.array([[np.sin(a) * 0.032, 0.185 + np.cos(a) * 0.030, 0] for a in np.linspace(0, 6.2832, 25)]) * q
                + c,
                0.011 * q,
                'iron',
                8,
                False,
            ),
            head=1,
        ),
        bone(
            plate(
                lambda u, v: (
                    c
                    + np.array([(u - 0.5) * 0.13, -0.015 + (v - 0.5) * 0.022, 0.148 - 0.5 * (u - 0.5) ** 2 * 0.13]) * q
                ),
                12,
                2,
                'black',
                0.004,
            ),
            head=1,
        ),
    )
    f.add(*eyes2(f, c + np.array([0, -0.015, 0.147]) * q, 'ff9a30', 0.034, 0.006))
    for y, s in ((0.07, 1), (-0.02, -1)):
        b = f.ring(
            [su],
            f.P['chest'] + np.array([0, y, 0]) * q,
            unit(np.array([-s * 0.7, 1, 0])),
            0.030 * q,
            'iron',
            0.010,
            0.010,
            80,
            0.5,
            3,
            tile='braid',
            ts=(3, 40),
            tb=0.008,
            **IR,
        )
        f.add(b)
    for S in 'LR':
        f.add(*pauldron(f, S, 'iron', 3, r=0.110, out=0.034, crest=0.014, wide=2.5, trim=tr, **IR))
        f.add(bracer(f, S, 'iron', a=1.10, b=1.86, off=0.014, trim=tr, **IR))
        f.add(gloves(f, S, 'leather', 1.88, 0.004, col='1f150e'))
        f.add(*boots(f, S, 'leather', 1.35, 0.018, straps=3, col='241810', metal='iron'))
        f.add(*cop(f, S, 'iron', 'shin', 0.070, 0.050, fan=False, trim=tr, **IR))
    return f, dict(weapon='wpn_tollhammer')


def delver():
    """Paid by the yard. A candle on the hat, a rag over the mouth, and no plans to stop."""
    h = Human(
        gender=1,
        age=0.5,
        muscle=0.74,
        weight=0.40,
        height=0.3,
        race=(0.7, 0.1, 0.2),
        tall=1.68,
        grip=(0.8, 0.6),
        hunch=0.22,
    )
    f = Fit(h)
    q = f.q
    T = (0.62, 0.50, 0.42)
    CO = dict(col='4a3a28', dirt=1.2, mott=0.6)
    f.add(*head(f, MALE, tone=T, dirt=1))
    f.add(*eyes_lit(f, 'ffb860', 0.005))
    f.add(arms_bare(f, MALE, T, dirt=1))
    su = f.add(tunic(f, 'linen', lo=-0.10, sleeve=0.7, off=0.012, r=0.080, a=0.008, col='6a5c44', dirt=1.2))
    lg = f.add(breeches(f, 'cloth', to=1.5, off=0.016, a=0.010, **CO))
    je = f.add(
        tunic(
            f,
            'leather',
            lo=-0.0,
            sleeve=-0.02,
            off=0.018,
            r=0.092,
            drop=0.08,
            it=5,
            col='3c2716',
            dirt=1.1,
            trim=PLAIN('20140a', 0.012),
        )
    )
    f.add(
        skirt(
            f,
            [f.suit, su, je, lg],
            'leather',
            y0=0.05,
            y1=0.56,
            r0=0.010,
            flare=0.06,
            nv=12,
            rag=0.15,
            seed=87,
            col='3c2716',
            dirt=1.1,
        )
    )
    f.add(*belt(f, [je, su], 'leather', 0.07, 0.055, 0.012, col='1f140c', clasp='iron'))
    f.add(*baldric(f, [je], 'linen', 0.034, side=1, out=0.006, col='6e5a38', tile='braid', ts=(3, 40), tb=0.005))
    c = crown(f, 0.036)
    f.add(
        turn(
            c,
            [
                (0.150 * q, -0.030 * q),
                (0.122 * q, -0.004 * q),
                (0.102 * q, 0.008 * q),
                (0.099 * q, 0.050 * q),
                (0.060 * q, 0.095 * q),
                (0.002, 0.100 * q),
            ],
            'leather',
            40,
            (0.88, 1.08),
            'head',
            col='2a1c12',
            dirt=1,
        )
    )
    f.add(*candle(c + np.array([0, 0.022, 0.122]) * q, 'head', 0.055 * q, 0.012 * q))
    f.add(
        bone(
            f.ring(
                [f.skin],
                np.array([0, f.h.at('eye.L')[1] - 0.050 * q, f.P['head'][2] + 0.012 * q]),
                unit(np.array([0, 1, -0.15])),
                0.075 * q,
                'cloth',
                0.008,
                0.005,
                44,
                0.25,
                3,
                fit=0,
                col='5a1f16',
                tile='wrap',
                ts=(2, 6),
                tb=0.004,
            ),
            head=1,
        )
    )
    for S in 'LR':
        f.add(wraps(f, S, 'linen', 1.3, 1.9, 0.006, col='6a5c44', dirt=1.2))
        f.add(*boots(f, S, 'leather', 1.35, 0.015, straps=2, col='2a1c12', metal='iron', dirt=1.2))
        f.add(*cop(f, S, 'leather', 'shin', 0.060, 0.040, fan=False, col='3c2716'))
    f.add(*lantern(f.P['hips'] + np.array([-0.17, -0.04, 0.06]) * q, 'hips', 1.1, 'iron'))
    return f, dict(
        weapon='wpn_pick',
        flames=[['head', 0, round(float(c[1] + 0.115 * q), 3), round(float(c[2] + 0.122 * q), 3), 0.04]],
    )


def sunblind():
    """A pilgrim who got what they came for. Linen over the eyes, and the light still coming through."""
    h = Human(
        gender=0.2,
        age=0.75,
        muscle=0.35,
        weight=0.22,
        height=0.6,
        race=(0.6, 0.3, 0.1),
        cup=0.2,
        tall=1.80,
        grip=(0.2, 0.2),
        hunch=0.10,
    )
    f = Fit(h)
    q = f.q
    T = (0.86, 0.68, 0.50)
    OC = dict(col='9a6a22', dirt=1.0, mott=0.6, hem=0.5, trim=PLAIN('4a2f10', 0.012))
    f.add(*head(f, OLDF, tone=T, lash=False))
    f.add(arms_bare(f, OLDF, T, 1.2))
    f.add(*bandage(f, -0.004, 0.036))
    f.add(
        *[
            bone(
                ball(
                    f.h.at('eye.' + S) + np.array([0, -0.002, 0.020]) * q,
                    0.012 * q,
                    'glow',
                    8,
                    (1.2, 0.8, 0.5),
                    col='ffd27a',
                ),
                head=1,
            )
            for S in 'LR'
        ]
    )
    su = f.add(tunic(f, 'cloth', lo=-0.08, sleeve=0.3, off=0.012, r=0.070, **OC))
    lg = f.add(breeches(f, 'cloth', to=1.6, off=0.009, col='4a3a22'))
    f.add(skirt(f, [f.suit, su, lg], 'cloth', y0=0.05, y1=0.14, r0=0.018, flare=0.10, rag=0.10, seed=88, **OC))
    [f.add(sleeve_wide(f, S, 'cloth', 0.25, 1.75, r0=0.068, r1=0.135, drop=0.12, **OC)) for S in 'LR']
    f.add(hood(f, 'cloth', off=0.028, open_=0.070, peak=0.02, **OC))
    f.add(
        cloak(
            f,
            f.pieces[:2] + [f.suit, su],
            'cloth',
            0.15,
            1.0,
            0.3,
            nu=26,
            nv=22,
            rag=0.25,
            col='5e4018',
            dirt=1.1,
            hem=0.5,
        )
    )
    f.add(*rope(f, [su], 0.075))
    c = crown(f, 0.05) + np.array([0, 0, -0.16]) * q
    f.add(
        *[
            bone(m, head=1)
            for m in [
                tube(
                    np.array([[np.sin(a) * 0.20, np.cos(a) * 0.20, 0] for a in np.linspace(0, 6.2832, 49)]) * q + c,
                    0.010 * q,
                    'gold',
                    8,
                    False,
                    wear=0.8,
                    dirt=1,
                )
            ]
            + [
                tube(
                    [
                        c + np.array([np.sin(a), np.cos(a), 0]) * 0.20 * q,
                        c + np.array([np.sin(a), np.cos(a), 0]) * (0.30 if i % 2 else 0.25) * q,
                    ],
                    [0.009 * q, 0.001],
                    'gold',
                    6,
                )
                for i, a in enumerate(np.arange(16) * 0.3927)
            ]
        ]
    )
    f.add(*[bone(x, chest=1) for x in sunmark(f, 0.06, 'gold')])
    for S in 'LR':
        f.add(*feet_wrapped(f, S, '5a4a2c'))
    return f, dict()


def gilded(crest=False):
    """They drank the light and it set. Gold from the outside in."""
    h = Human(
        gender=1,
        age=0.5,
        muscle=0.85,
        weight=0.5,
        height=0.8,
        race=(1, 0, 0),
        tall=2.06 if not crest else 1.94,
        grip=(0.85, 0.85),
    )
    f = Fit(h)
    G = dict(col='a87a2c', wear=0.75, dirt=0.95, wearc='ffe2a0')
    K = dict(col='1c1a1c', wear=0.8, wearc='8a6a34')
    tr = (
        {'w': 0.012, 'h': 0.003, 'col': '2a2018', 'metal': 1, 'rough': 0.5}
        if not crest
        else {'w': 0.012, 'h': 0.003, 'col': 'e8c878', 'metal': 1, 'rough': 0.25}
    )
    A = 'gold' if not crest else 'steel'
    P = G if not crest else dict(col='6a5a3c', wear=0.9, wearc='ffd98a', dirt=0.7)
    f.add(*head(f, OLDM, tone=(0.8, 0.62, 0.3)))
    ma = f.add(tunic(f, 'mail', lo=-0.12, sleeve=1.1, off=0.012, r=0.060, it=4, a=0.002, col='6a4c20'))
    lg = f.add(breeches(f, 'mail', to=1.3, off=0.010, col='6a4c20'))
    cu = f.add(
        cuirass(
            f,
            A,
            lo=0.085,
            off=0.032,
            trim=tr,
            r=0.078,
            keel=0.020,
            arm=-0.02,
            over=[ma],
            tile='engrave',
            cyl=0.16,
            ts=(7, 7),
            tb=0.0016,
            tc=0.55,
            **P,
        )
    )
    f.add(gorget(f, A, trim=tr, r=0.070, h=0.075, flare=0.050, **P))
    f.add(*greathelm(f, A, trim=tr, horns='gold' if crest else None, **P))
    c = crown(f, 0)
    f.add(*eyes2(f, c + np.array([0, 0.004, 0.139]) * f.q, 'fff0b0' if crest else 'ffcf60', 0.030, 0.006))
    if not crest:
        q = f.q
        f.add(
            *[
                bone(
                    tube(
                        [
                            c + np.array([np.sin(a) * 0.100, 0.085, np.cos(a) * 0.115]) * q,
                            c + np.array([np.sin(a) * 0.135, 0.20 + 0.05 * (i % 2), np.cos(a) * 0.150]) * q,
                        ],
                        [0.011 * q, 0.001],
                        'gold',
                        6,
                        **G,
                    ),
                    head=1,
                )
                for i, a in enumerate(np.arange(12) * 0.5236)
            ]
        )
    fl = f.add(*faulds(f, [ma, cu], A, y=0.055, n=3, h=0.045, trim=tr, **P))
    f.add(
        tabard(
            f,
            f.pieces[:],
            'cloth',
            0.100,
            0.055,
            0.66,
            out=0.022,
            col='5a1512' if crest else '2e1c10',
            tile='brocade',
            cyl=0.2,
            ts=(8, 8),
            tb=0.0006,
            tc=0.8,
            dirt=0.9,
            hem=0.3,
            trim=PLAIN('c8963c', 0.014),
        )
    )
    f.add(*belt(f, [ma, cu], 'leather', 0.070, 0.052, 0.018, col='24160e', clasp='gold', cw=0.08))
    for S in 'LR':
        f.add(*pauldron(f, S, A, 3, r=0.112, out=0.036, crest=0.016, flare=0.012, wide=2.6, trim=tr, **P))
        f.add(*gauntlet(f, S, A, trim={**tr, 'w': 0.006}, **P))
        f.add(bracer(f, S, A, off=0.020, trim=tr, **P))
        f.add(*cop(f, S, A, 'fore', 0.056, 0.040, trim=tr, **P))
        f.add(gloves(f, S, 'leather', 1.88, 0.004, col='1a130d'))
        f.add(greave(f, S, A, trim=tr, **P))
        f.add(*cop(f, S, A, 'shin', 0.068, 0.048, trim=tr, **P))
        f.add(*boots(f, S, 'leather', 1.55, 0.012, straps=0, col='1a130d'))
        f.add(sabaton(f, S, A, trim={**tr, 'w': 0.007}, **P))
        f.add(
            f.shell(
                lambda m: np.minimum(f.leg(m, S, 0.30, 0.86), m.v[:, 2] - f.P['thigh' + S][2] + 0.02),
                A,
                0.030,
                0.005,
                12,
                trim=tr,
                **P,
            )
        )
        if crest:
            f.add(*spikes(f, S, 'gold', 3, 0.085, **G))
    if crest:
        f.add(
            cloak(
                f,
                [f.suit, cu] + [p for p in f.pieces if p.mat[0] == A],
                'cloth',
                0.18,
                1.16,
                0.32,
                rag=0.25,
                col='4a0f12',
                hem=0.5,
                dirt=0.9,
                trim=PLAIN('c8963c', 0.014),
            )
        )
        f.add(*[bone(x, chest=1) for x in sunmark(f, 0.085, 'gold')])
    return f, dict(weapon='wpn_sunblade' if crest else 'wpn_giltglaive', **(dict(boss=True) if crest else {}))


def chandler():
    """Makes candles. Asks what you would like to be."""
    h = Human(
        gender=1, age=0.85, muscle=0.4, weight=0.5, height=0.7, race=(1, 0, 0), tall=1.88, grip=(0.8, 0.4), hunch=0.18
    )
    f = Fit(h)
    gaunt(f, 0.8)
    DEAD = '3a2c10'
    q = f.q
    T = (0.82, 0.74, 0.58)
    RO = dict(col='5a4a2c', dirt=1.1, mott=0.7, hem=0.5, trim=PLAIN('2a2012', 0.012))
    WX = dict(col='cdbb8e', dirt=0.4, sws=0.2)
    f.add(*head(f, OLDM, tone=T, brow='eyebrow007', browc='8a7a5a'))
    f.add(*eyes_lit(f, 'ffb040', 0.008))
    f.add(arms_bare(f, OLDM, T, 1.3))
    su = f.add(tunic(f, 'cloth', lo=-0.08, sleeve=0.3, off=0.014, r=0.075, a=0.008, **RO))
    lg = f.add(breeches(f, 'cloth', to=1.6, off=0.009, col='2a2418'))
    lo = f.add(skirt(f, [f.suit, su, lg], 'cloth', y0=0.05, y1=0.18, r0=0.020, flare=0.12, seed=89, rag=0.10, **RO))
    [f.add(sleeve_wide(f, S, 'cloth', 0.25, 1.7, r0=0.070, r1=0.130, drop=0.10, **RO)) for S in 'LR']
    f.add(hood(f, 'cloth', off=0.030, open_=0.068, peak=0.05, **RO))
    f.add(
        tabard(
            f,
            f.pieces[:],
            'leather',
            0.12,
            0.30,
            0.76,
            out=0.020,
            taper=0.2,
            nu=13,
            nv=24,
            col='6a5430',
            dirt=1.2,
            mott=0.8,
        )
    )
    f.add(*belt(f, f.pieces[:], 'leather', 0.075, 0.05, 0.006, col='20160c', clasp='iron'))
    fl = []
    for S, x in (('L', 1), ('R', -1)):  # a yoke of candles on each shoulder
        for i, (dx, dz, L) in enumerate(
            ((0.10, 0.02, 0.08), (0.15, -0.03, 0.11), (0.19, 0.03, 0.06), (0.06, -0.05, 0.09))
        ):
            T_ = bvh(*f.pieces[:4])
            p = f.P['neck'] + np.array([x * dx, 0, dz]) * q
            k = T_.ray_cast(Vector((p[0], p[1] + 0.3, p[2])), Vector((0, -1, 0)), 0.8)
            p[1] = (k[0][1] if k[0] else p[1]) - 0.004
            f.add(turn(p, [(0.030 * q, -0.01), (0.026 * q, 0.004), (0.014 * q, 0.010)], 'linen', 14, b='chest', **WX))
            f.add(*candle(p + [0, 0.006, 0], 'chest', L * q, 0.013 * q))
            i < 2 and fl.append(['chest', *[round(float(t), 3) for t in p + [0, 0.006 + L * q + 0.02, 0]], 0.045])
    c = crown(f, 0.05)
    f.add(
        *[
            y
            for a in (0, 0.8, -0.8)
            for y in candle(
                c + np.array([np.sin(a) * 0.10, 0.035 - 0.02 * abs(a), np.cos(a) * 0.115]) * q,
                'head',
                0.05 * q,
                0.011 * q,
            )
        ]
    )
    rot(*f.pieces, col=DEAD)
    return f, dict(weapon='wpn_candlestaff', flames=fl)


def mourner():
    """Nobody paid her to stop."""
    h = Human(
        gender=0, age=0.6, muscle=0.3, weight=0.2, height=0.7, race=(1, 0, 0), cup=0.2, tall=1.86, grip=(0.2, 0.2)
    )
    f = Fit(h)
    gaunt(f, 1.2)
    DEAD = '14161e'
    BK = dict(col='15161c', dirt=0.7, mott=0.5, hem=0.4)
    VE = dict(col='4a5060', dirt=0.6, mott=0.4)
    f.add(*head(f, OLDF, tone=(0.42, 0.52, 0.66), eye='ice'))
    f.add(*eyes_lit(f, 'a8d8ff', 0.009))
    f.add(arms_bare(f, OLDF, (0.42, 0.52, 0.66), 1.3))
    su = f.add(tunic(f, 'cloth', lo=-0.08, sleeve=0.3, off=0.010, r=0.062, **BK))
    lg = f.add(breeches(f, 'cloth', to=1.6, off=0.008, **BK))
    f.add(
        skirt(f, [f.suit, su, lg], 'cloth', y0=0.06, y1=0.15, r0=0.020, flare=0.16, rag=0.35, seed=90, full=1.3, **BK)
    )
    [f.add(sleeve_wide(f, S, 'cloth', 0.25, 1.75, r0=0.064, r1=0.170, drop=0.22, **BK)) for S in 'LR']
    ho = f.add(hood(f, 'cloth', off=0.030, open_=0.062, peak=0.03, **VE))
    f.add(cloak(f, [f.suit, su, ho], 'cloth', 0.15, 1.12, 0.40, rag=0.35, nu=30, nv=26, **VE))
    f.add(
        f.shell(
            lambda m: np.minimum(
                m.v[:, 1] - f.P['neck'][1] + 0.16 * f.q, np.where(f.isarm(m, 'L') + f.isarm(m, 'R') > 0.30, -FAR, FAR)
            ),
            'cloth',
            0.026,
            0.004,
            14,
            src=f.suit,
            over=[su],
            **VE,
        )
    )
    f.add(
        f.ring(
            [su],
            np.array([0, h.hipY + 0.085 * f.q, f.P['hips'][2]]),
            [0, 1, 0],
            0.07 * f.q,
            'cloth',
            0.008,
            0.005,
            56,
            0.4,
            3,
            col='2a2c36',
            tile='wrap',
            ts=(3, 14),
            tb=0.005,
        )
    )
    rot(*f.pieces, col=DEAD)
    return f, dict(ghost=0.35, float=True)


def sineater():
    """Ate the sins of the parish off the chests of the dead, a penny each. It is still in there."""
    h = Human(
        gender=1, age=0.6, muscle=0.7, weight=1.35, height=0.7, race=(1, 0, 0), tall=2.02, grip=(0.4, 0.4), hunch=0.20
    )
    f = Fit(h)
    gaunt(f, 0.6)
    DEAD = '2a2410'
    q = f.q
    T = (0.56, 0.58, 0.42)
    LI = dict(col='7a6a48', dirt=1.4, mott=0.9, hem=0.5)
    f.add(*head(f, OLDM, tone=T, eye='ice', brow='eyebrow007', browc='3a3020', dirt=1))
    f.add(*eyes_lit(f, 'e0f070', 0.009))
    f.add(arms_bare(f, OLDM, T, dirt=1))
    su = f.add(tunic(f, 'linen', lo=-0.10, sleeve=0.35, off=0.014, r=0.095, drop=0.06, a=0.012, **LI))
    lg = f.add(breeches(f, 'cloth', to=1.3, off=0.014, a=0.012, col='3a3022', dirt=1.2))
    f.add(skirt(f, [f.suit, su, lg], 'linen', y0=0.04, y1=0.42, r0=0.012, flare=0.06, rag=0.35, nv=14, seed=91, **LI))
    f.add(
        tabard(
            f,
            f.pieces[:],
            'leather',
            0.17,
            0.20,
            0.72,
            out=0.020,
            taper=0.12,
            nu=17,
            nv=24,
            col='5a2418',
            dirt=1.4,
            mott=0.9,
        )
    )
    f.add(*rope(f, f.pieces[:], 0.06, 0.014))
    [f.add(*baldric(f, [su], 'leather', 0.045, side=s, out=0.006, y=0.03, tilt=1.4, col='2a1a10')) for s in (1, -1)]
    T_ = bvh(*[m for m in f.pieces if (f.isarm(m, 'L') + f.isarm(m, 'R')).mean() < 0.25])
    for i, a in enumerate(np.linspace(-1.2, 1.2, 9)):  # the pennies, sewn on
        for k_ in range(2):
            n = np.array([np.sin(a), 0, np.cos(a)])
            y = f.P['hips'][1] - (0.05 + 0.07 * k_ + 0.02 * np.cos(i * 2)) * q
            k = T_.ray_cast(Vector((n[0] * 0.8, y, f.P['hips'][2] + n[2] * 0.8)), Vector(-n), 1.2)
            if k[0]:
                p = np.array(k[0]) + n * 0.006
                f.add(
                    skirtw(
                        f.h,
                        tube(
                            [p, p + n * 0.005, p + n * 0.008],
                            [0.020 * q, 0.020 * q, 0.012 * q],
                            'brass' if (i + k_) % 2 else 'bone',
                            14,
                        ),
                        0.5,
                    )
                )
    for S in 'LR':
        f.add(wraps(f, S, 'leather', 1.3, 1.85, 0.008, col='3a2818'))
        f.add(*feet_wrapped(f, S))
    rot(*f.pieces, col=DEAD)
    return f, dict()


def cinderdead():
    """Burned with the mine and never went out."""
    h = Human(
        gender=1, age=0.8, muscle=0.25, weight=0.05, height=0.5, race=(1, 0, 0), tall=1.74, grip=(0.2, 0.2), hunch=0.18
    )
    f = Fit(h)
    gaunt(f, 1.4)
    DEAD = '050403'
    T = (0.10, 0.075, 0.065)
    RA = dict(col='1c1614', dirt=1.0, mott=0.8)
    f.add(*head(f, OLDM, tone=T, eye='brown', brow='eyebrow007', browc='0a0806'))
    f.add(*eyes_lit(f, 'ff7a20', 0.011))
    f.add(arms_bare(f, OLDM, T))
    su = f.add(tunic(f, 'leather', lo=-0.10, sleeve=0.15, off=0.007, r=0.10, drop=0.10, a=0.010, **RA))
    lg = f.add(breeches(f, 'cloth', to=1.75, off=0.010, a=0.010, **RA))
    f.add(skirt(f, [f.suit, su, lg], 'cloth', y0=0.05, y1=0.42, r0=0.010, flare=0.05, rag=0.6, nv=14, seed=92, **RA))
    f.add(*belt(f, [su], 'leather', 0.06, 0.045, 0.008, col='0e0a08', clasp='iron'))
    g = np.random.default_rng(4)
    q = f.q
    for i in range(40):  # cracks with the fire still in them
        m = su if i < 28 else lg
        k = g.integers(len(m.f))
        p = m.v[m.f[k]].mean(0)
        n = m.normals()[m.f[k][0]]
        d = unit(np.cross(n, g.normal(size=3)))
        pts = [
            p + n * 0.003 + d * s * L + np.cross(n, d) * 0.006 * g.normal()
            for s, L in zip(np.linspace(-1, 1, 5), np.full(5, 0.035 * q))
        ]
        f.add(f.like(tube(pts, np.array([0.0005, 0.003, 0.004, 0.003, 0.0005]) * q, 'glow', 5, col='ff6a18'), None))
    for S in 'LR':
        f.add(*boots(f, S, 'leather', 1.45, 0.012, straps=1, col='120d0a', metal='iron'))
        f.add(bracer(f, S, 'iron', a=1.2, b=1.8, off=0.010, col='2a2624', rust=0.6))
    e = [f.h.at('eye.' + S) for S in 'LR']
    rot(*f.pieces, col=DEAD)
    return f, dict(
        flames=[['head', *[round(float(t), 3) for t in p + np.array([0, 0.01, 0.02]) * q], 0.014] for p in e]
    )


def kin():
    """One of the Nine Grandmothers' own, called up to see how you are doing."""
    from heroes import barbarian

    f, m = barbarian()
    return f, dict(weapon='wpn_axe2', ghost=0.5)


# ---------------------------------------------------------------- the Pallbearers
def marrow():
    """Mother Marrow, Abbess of the Ossuary: a great habit, a halo of thigh bones, a rosary of what is left of her sisters."""
    h = Human(
        gender=0,
        age=0.95,
        muscle=0.2,
        weight=0.02,
        height=0.85,
        race=(1, 0, 0),
        cup=0.1,
        tall=1.92,
        grip=(0.85, 0.85),
        hunch=0.10,
    )
    f = Fit(h)
    gaunt(f, 1.3)
    DEAD = '2a2418'
    q = f.q
    T = (0.66, 0.62, 0.52)
    HA = dict(col='17151a', dirt=0.9, mott=0.5, hem=0.5, trim=PLAIN('6a5a34', 0.012))
    WH = dict(col='9a907a', dirt=1.0, mott=0.6)
    f.add(*head(f, OLDF, tone=T, eye='ice', brow='eyebrow007', browc='4a4436'))
    f.add(*eyes_lit(f, 'ffa040', 0.010))
    f.add(arms_bare(f, OLDF, T, 1.2))
    ha = f.add(tunic(f, 'cloth', lo=-0.08, sleeve=0.3, off=0.012, r=0.060, **HA))
    lg = f.add(breeches(f, 'cloth', to=1.6, off=0.008, col='17151a'))
    lo = f.add(
        skirt(
            f,
            [f.suit, ha, lg],
            'cloth',
            y0=0.07,
            y1=0.16,
            r0=0.024,
            flare=0.18,
            full=1.32,
            nu=88,
            nv=28,
            rag=0.15,
            seed=93,
            **HA,
        )
    )
    [f.add(sleeve_wide(f, S, 'cloth', 0.25, 1.72, r0=0.070, r1=0.185, drop=0.22, **HA)) for S in 'LR']
    f.add(hood(f, 'linen', off=0.012, open_=0.054, peak=0, **WH))
    ve = f.add(hood(f, 'cloth', off=0.034, open_=0.076, peak=0.03, **{**HA, 'trim': None}))
    f.add(
        f.shell(
            lambda m: np.minimum(
                m.v[:, 1] - f.P['neck'][1] + 0.14 * q, np.where(f.isarm(m, 'L') + f.isarm(m, 'R') > 0.30, -FAR, FAR)
            ),
            'linen',
            0.024,
            0.004,
            14,
            src=f.suit,
            over=[ha],
            **WH,
        )
    )
    f.add(cloak(f, [f.suit, ha, ve], 'cloth', 0.17, 1.18, 0.40, rag=0.25, **{**HA, 'trim': None}))
    # ribs worn outside, laced to a spine of brass
    for i in range(6):
        y = f.P['chest'][1] + (0.09 - 0.042 * i) * q
        r = f.ring(
            [ha] + f.pieces[-2:-1],
            np.array([0, y, f.P['chest'][2]]),
            unit(np.array([0, 1, 0.28])),
            0.010 * q,
            'bone',
            0.016,
            0.014,
            40,
            0.42,
            3,
            arc=(-2.0 + 0.12 * i, 2.0 - 0.12 * i),
        )
        f.add(f.like(r))
    z = max(m.v[:, 2].max() for m in f.pieces[-6:])
    f.add(
        f.like(
            tube(
                [
                    f.P['chest'] * [0, 1, 0] + np.array([0, 0.12 * q, z - 0.02]),
                    f.P['chest'] * [0, 1, 0] + np.array([0, -0.02 * q, z + 0.004]),
                    f.P['chest'] * [0, 1, 0] + np.array([0, -0.15 * q, z - 0.012]),
                ],
                [0.014 * q, 0.012 * q, 0.006 * q],
                'bone',
                8,
            )
        )
    )
    c = crown(f, 0.06) + np.array([0, 0, -0.14]) * q
    for i, a in enumerate(np.linspace(-1.75, 1.75, 13)):
        d = np.array([np.sin(a), np.cos(a), 0])
        L = (0.36 if i % 2 == 0 else 0.27) * q
        f.add(
            *[
                bone(m, head=1)
                for m in (
                    tube(
                        [c + d * 0.10 * q, c + d * (0.10 * q + L * 0.5), c + d * (0.10 * q + L)],
                        [0.013 * q, 0.009 * q, 0.012 * q],
                        'bone',
                        8,
                    ),
                    ball(c + d * (0.10 * q + L) + np.array([d[1], -d[0], 0]) * 0.009 * q, 0.012 * q, 'bone', 6),
                    ball(c + d * (0.10 * q + L) - np.array([d[1], -d[0], 0]) * 0.009 * q, 0.012 * q, 'bone', 6),
                )
            ]
        )
    f.add(
        bone(
            tube(
                np.array([[np.sin(a) * 0.22, np.cos(a) * 0.22, 0.006] for a in np.linspace(-1.9, 1.9, 40)]) * q + c,
                0.007 * q,
                'gold',
                7,
                wear=0.8,
                dirt=1,
            ),
            head=1,
        )
    )
    fl = []
    for i, a in enumerate((-1.45, -0.73, 0, 0.73, 1.45)):
        p = c + np.array([np.sin(a) * 0.225, np.cos(a) * 0.225, 0.014]) * q
        f.add(*candle(p, 'head', 0.05 * q, 0.011 * q))
        fl.append(['head', *[round(float(t), 3) for t in p + [0, 0.075 * q, 0]], 0.045])
    be = f.add(
        f.ring(
            [ha],
            np.array([0, h.hipY + 0.085 * q, f.P['hips'][2]]),
            [0, 1, 0],
            0.05 * q,
            'leather',
            0.010,
            0.006,
            56,
            0.4,
            3,
            col='20140e',
        )
    )
    g = np.random.default_rng(2)
    for i, a in enumerate(np.linspace(-1.1, 1.1, 9)):
        p, F = f.on(be, a, 0.022)
        f.add(
            *[
                skirtw(f.h, m, 0.5)
                for m in skull(p - np.array([0, 0.035 + 0.05 * np.cos(a * 1.4), 0]) * q, 0.030 * q, a)
            ]
        )
    rot(*f.pieces, col=DEAD)
    return f, dict(weapon='wpn_bonescythe', boss=True, flames=fl)


def skull(c, r, turn_=0, mat='bone'):
    R = np.array([[np.cos(turn_), 0, np.sin(turn_)], [0, 1, 0], [-np.sin(turn_), 0, np.cos(turn_)]])
    at = lambda *p: c + R @ (np.array(p) * r)
    return (
        [ball(c, r, mat, 9, (0.82, 0.9, 1.02), R), ball(at(0, -0.55, 0.42), r * 0.56, mat, 7, (0.85, 0.9, 0.9), R)]
        + [ball(at(s * 0.34, -0.12, 0.80), r * 0.25, 'black', 6, (1, 0.9, 0.5), R) for s in (1, -1)]
        + [ball(at(0, -0.42, 0.90), r * 0.12, 'black', 5, (0.8, 1.2, 0.5), R)]
        + [box(at(x * 0.16, -0.86, 0.82), (r * 0.13, r * 0.26, r * 0.12), R, mat, 0.3) for x in (-1.5, -0.5, 0.5, 1.5)]
    )


def hollin():
    """Cantor Hollin of the Drowned Choir: vestments that have been under water for a year, a mitre, a mouth that has not closed."""
    h = Human(
        gender=1, age=0.85, muscle=0.4, weight=0.45, height=0.7, race=(1, 0, 0), tall=1.92, grip=(0.85, 0.3), hunch=0.06
    )
    f = Fit(h)
    gaunt(f, 1.1)
    DEAD = '141c1c'
    q = f.q
    T = (0.36, 0.50, 0.54)
    AL = dict(col='7f8a86', dirt=1.1, mott=0.7, hem=0.6)
    CO = dict(
        col='1f4a4e',
        tile='brocade',
        cyl=0.2,
        ts=(8, 8),
        tb=0.0008,
        tc=0.75,
        dirt=1.0,
        mott=0.5,
        hem=0.5,
        trim={'w': 0.024, 'h': 0.0015, 'col': '9a7a34', 'metal': 0.7, 'rough': 0.5, 'pat': 'engrave'},
    )
    f.add(*head(f, OLDM, tone=T, eye='ice', brow='eyebrow007', browc='22302c'))
    f.add(*eyes_lit(f, '7fe0ff', 0.010))
    f.add(*beard(f, '26332c', '6a7a62', 150, 0.10, full=0.7))
    f.add(arms_bare(f, OLDM, T, 1.3))
    al = f.add(tunic(f, 'linen', lo=-0.08, sleeve=0.3, off=0.010, r=0.062, **AL))
    lg = f.add(breeches(f, 'linen', to=1.6, off=0.008, **AL))
    lo = f.add(
        skirt(f, [f.suit, al, lg], 'linen', y0=0.06, y1=0.15, r0=0.020, flare=0.14, rag=0.30, full=1.3, seed=94, **AL)
    )
    [f.add(sleeve_wide(f, S, 'linen', 0.25, 1.75, r0=0.070, r1=0.165, drop=0.20, **AL)) for S in 'LR']
    cp = f.add(cloak(f, [f.suit, al], 'cloth', 0.20, 1.10, 0.40, rag=0.12, nu=40, nv=30, **CO))
    f.add(
        f.shell(
            lambda m: np.minimum(
                m.v[:, 1] - f.P['neck'][1] + 0.13 * q, np.where(f.isarm(m, 'L') + f.isarm(m, 'R') > 0.55, -FAR, FAR)
            ),
            'cloth',
            0.034,
            0.006,
            14,
            src=f.suit,
            over=[al],
            **CO,
        )
    )
    f.add(tabard(f, f.pieces[:4] + [lo], 'cloth', 0.055, 0.42, 1.10, out=0.026, taper=0.3, nv=30, **CO))
    f.add(*rope(f, [al], 0.08, col='8a7a4a'))
    f.add(weeds(lo, 110, 0.22, 9))
    f.pieces[-1] = skirtw(f.h, f.pieces[-1], 0.8)
    c = crown(f, 0.052)
    for s in (1, -1):
        f.add(
            bone(
                plate(
                    lambda u, v, s=s: (
                        c
                        + np.array(
                            [
                                np.sin((u - 0.5) * 3.1)
                                * (0.104 + 0.022 * v)
                                * (1 if v < 0.55 else np.sqrt(max(0, 1 - ((v - 0.55) / 0.45) ** 1.5)) * 1),
                                0.30 * v,
                                s * np.cos((u - 0.5) * 3.1) * 0.118 * (1 - 0.55 * v),
                            ]
                        )
                        * q
                    ),
                    18,
                    16,
                    'cloth',
                    0.008,
                    s < 0,
                    **CO,
                ),
                head=1,
            )
        )
    f.add(
        bone(
            turn(
                c,
                [(0.112 * q, -0.006), (0.116 * q, 0.012 * q), (0.112 * q, 0.034 * q)],
                'gold',
                44,
                (0.94, 1.07),
                wear=0.8,
                dirt=1,
                tile='engrave',
                ts=(8, 3),
                tb=0.002,
                tc=0.5,
            ),
            head=1,
        )
    )
    f.add(*[bone(m, chest=1) for m in sunmark(f, 0.055, 'gold', 0.02)])
    rot(*f.pieces, col=DEAD)
    return f, dict(weapon='wpn_crozier', boss=True, float=True)


def sexton():
    """The Sexton, who did what gravediggers do, only once too deep: a giant in a coat of clay and coffin-boards, candles round the brim."""
    h = Human(
        gender=1, age=0.75, muscle=1.0, weight=0.62, height=0.9, race=(1, 0, 0), tall=1.98, grip=(0.9, 0.9), hunch=0.14
    )
    f = Fit(h)
    gaunt(f, 0.7)
    DEAD = '2a2014'
    q = f.q
    T = (0.62, 0.50, 0.42)
    CO = dict(col='3a2e22', dirt=1.4, mott=0.9, hem=0.7, trim=PLAIN('1c140c', 0.014))
    IR = dict(col='4a4540', wear=0.8, rust=0.5, dirt=1.1)
    f.add(*head(f, OLDM, tone=T, eye='ice', browc='4a4236', brow='eyebrow010', dirt=1))
    f.add(*eyes_lit(f, 'ffb040', 0.009))
    f.add(*beard(f, '3a342c', '8a8070', 260, 0.12, full=1))
    f.add(hair(f, 'long01', '2a2620', '6a6256', light=1.5))
    f.add(*widehat(f, 'leather', 0.21, 0.13, 0.035, col='1c1410', dirt=1.2))
    su = f.add(tunic(f, 'linen', lo=-0.10, sleeve=0.3, off=0.010, r=0.07, col='5a4c38', dirt=1.2))
    lg = f.add(breeches(f, 'leather', to=1.5, off=0.014, a=0.008, col='2a2018', dirt=1.2))
    co = f.add(tunic(f, 'leather', lo=-0.03, sleeve=1.84, off=0.022, r=0.10, drop=0.10, it=5, a=0.008, **CO))
    f.add(
        skirt(
            f,
            [f.suit, su, co, lg],
            'leather',
            y0=0.05,
            y1=0.20,
            r0=0.016,
            flare=0.13,
            open_=0.30,
            rag=0.25,
            seed=95,
            **CO,
        )
    )
    f.add(*belt(f, [su, co], 'leather', 0.075, 0.080, 0.010, col='180f08', clasp='iron', cw=0.11))
    [
        f.add(b)
        for b in baldric(f, [co], 'linen', 0.040, side=1, out=0.010, col='6e5a38', tile='braid', ts=(3, 40), tb=0.006)
    ]
    for S, x in (('L', 1), ('R', -1)):  # coffin lids for shoulders
        f.add(
            *pauldron(
                f,
                S,
                'wood',
                3,
                r=0.125,
                out=0.040,
                crest=0.010,
                wide=2.6,
                len_=0.070,
                col='3a2615',
                trim={'w': 0.012, 'h': 0.003, 'col': '4a4540', 'metal': 1, 'rough': 0.6},
                dirt=1.1,
            )
        )
        f.add(*spikes(f, S, 'iron', 3, 0.06, **IR))
        f.add(bracer(f, S, 'iron', a=1.10, b=1.86, off=0.024, **IR))
        f.add(gloves(f, S, 'leather', 1.86, 0.005, col='2a1c12'))
        f.add(*boots(f, S, 'leather', 1.15, 0.018, straps=3, col='241810', metal='iron', dirt=1.4, hem=0.6))
        f.add(*cop(f, S, 'iron', 'shin', 0.070, 0.050, fan=False, **IR))
    c = crown(f, 0.052)
    fl = []
    for i, a in enumerate((-1.1, -0.45, 0.35, 1.0)):
        p = c + np.array([np.sin(a) * 0.158, 0.0, np.cos(a) * 0.19]) * q
        f.add(*candle(p, 'head', (0.05 + 0.02 * (i % 2)) * q, 0.014 * q))
        fl.append(['head', *[round(float(t), 3) for t in p + [0, (0.075 + 0.02 * (i % 2)) * q, 0]], 0.05])
    be = f.ring([co], np.array([0, h.hipY + 0.03 * q, f.P['hips'][2]]), [0, 1, 0], 0.02, 'iron', 0.01)
    [
        f.add(*[f.like(m, 'hips') for m in skull(f.on(be, a, 0.035)[0] - np.array([0, 0.05, 0]), 0.040 * q, a)])
        for a in (0.9, -0.9, 1.7)
    ]
    f.add(*lantern(f.on(be, -1.6, 0.05)[0] - np.array([0, 0.08, 0]), 'hips', 1.7, 'iron'))
    rot(*f.pieces, col=DEAD)
    return f, dict(weapon='wpn_greatspade', boss=True, flames=fl)


def turnip():
    """What came up in the lower field: a labourer's coat stuffed with straw, and a lit turnip where the head should be."""
    h = Human(
        gender=1, age=0.5, muscle=0.35, weight=0.30, height=0.6, race=(1, 0, 0), tall=1.84, grip=(0.8, 0.6), hunch=0.14
    )
    f = Fit(h)
    q = f.q
    CO = dict(col='3f3a2a', dirt=1.2, mott=0.8, hem=0.5)
    ST = dict(col='a8884a', tip='d8c07a')
    su = f.add(tunic(f, 'cloth', lo=-0.10, sleeve=1.7, off=0.016, r=0.085, a=0.012, col='6a5a3a', dirt=1.2))
    lg = f.add(breeches(f, 'cloth', to=1.75, off=0.016, a=0.012, col='4a4030', dirt=1.2))
    ve = f.add(tunic(f, 'leather', lo=-0.07, sleeve=0.05, off=0.028, r=0.090, a=0.006, **CO))
    f.add(skirt(f, [f.suit, su, ve, lg], 'cloth', y0=0.05, y1=0.55, r0=0.024, flare=0.12, rag=0.22, seed=61, **CO))
    f.add(*rope(f, f.pieces[:], 0.075, 0.011))
    for S in 'LR':
        f.add(gloves(f, S, 'linen', 1.6, 0.006, col='6e5c3a', dirt=1.2))
        f.add(*boots(f, S, 'leather', 1.45, 0.016, straps=1, col='241810', dirt=1.3))
    c = crown(f, 0.0)
    g = np.random.default_rng(9)
    R = 0.150 * q

    def skin(u, v):
        a = u * 2 * np.pi
        b = lerp(-1.45, 1.40, v)
        r = R * (1 + 0.035 * np.sin(a * 5 + 1) * np.cos(b) + 0.02 * np.sin(a * 9 + b * 4))
        x, y, z = np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)
        return c + np.array([x * r, (y * 0.90 - 0.20 * max(0, -y) ** 3) * r + 0.015 * q, z * r])

    he = bone(plate(skin, 56, 34, 'linen', 0.006, False, True, col='b9a27a', trim=None, dirt=1.0, mott=0.9), head=1)
    f.add(he)
    T = bvh(he)

    def face(x, y, out=0.003):
        k = T.ray_cast(Vector((c[0] + x * q, c[1] + y * q, c[2] + 0.5)), Vector((0, 0, -1)), 1)[0]
        return np.array(k) + np.array([0, 0, out]) if k else c + np.array([x * q, y * q, R])

    def cut(poly, col='ffa02c', mat='glow', out=0.003):  # a hole cut in the rind, and the light behind it
        p = np.array(poly, float)
        n = 9
        k = len(p) // 2
        lo, hi = p[:k], p[k:][::-1]
        t = np.linspace(0, 1, k)
        return bone(
            plate(
                lambda u, v: face(
                    *(
                        (1 - v) * np.array([np.interp(u, t, lo[:, 0]), np.interp(u, t, lo[:, 1])])
                        + v * np.array([np.interp(u, t, hi[:, 0]), np.interp(u, t, hi[:, 1])])
                    ),
                    out,
                ),
                n * 3,
                5,
                mat,
                0.002,
                col=col,
            ),
            head=1,
        )

    for s in (1, -1):
        e = [(0.022, 0.018), (0.050, 0.012), (0.082, 0.034), (0.080, 0.066), (0.050, 0.052), (0.024, 0.030)]
        e = [(s * x, y) for x, y in e]
        e = e if s > 0 else e[:3][::-1] + e[3:][::-1]
        f.add(cut(np.array([(x * 1.16 - s * 0.008, y * 1.18 - 0.008) for x, y in e]), '1c0f06', 'black', 0.0015))
        f.add(cut(e, out=0.005))
    mo = [
        (x, -0.052 - 0.030 * np.cos(x / 0.085 * 1.5) + (0.012 if i % 2 else 0))
        for i, x in enumerate(np.linspace(-0.085, 0.085, 11))
    ]
    up = [
        (x, -0.036 - 0.012 * np.cos(x / 0.085 * 1.5) - (0 if i % 2 else 0.011))
        for i, x in enumerate(np.linspace(0.085, -0.085, 11))
    ]
    f.add(
        cut([(x * 1.05, y - 0.007) for x, y in mo] + [(x * 1.05, y + 0.007) for x, y in up], '1c0f06', 'black', 0.0015)
    )
    f.add(cut(mo + up, 'ffb040', out=0.005))
    f.add(cut([(-0.010, -0.014), (0, -0.016), (0.010, -0.014), (0.006, 0.004), (0, 0.008), (-0.006, 0.004)], out=0.005))
    pu = bone(
        plate(
            lambda u, v: skin(u, 0.74 + 0.26 * v) + (skin(u, 0.74 + 0.26 * v) - c) * 0.012,
            48,
            10,
            'cloth',
            0.003,
            False,
            True,
            col='5a2440',
            dirt=0.8,
        ),
        head=1,
    )
    f.add(pu)
    for i in range(11):
        a = i * 0.571 + g.uniform(-0.2, 0.2)
        L = g.uniform(0.13, 0.24) * q
        b = c + np.array([np.sin(a) * 0.028, 0.145, np.cos(a) * 0.028]) * q
        d = unit(np.array([np.sin(a), g.uniform(0.5, 1.3), np.cos(a)]))
        f.add(
            bone(
                plate(
                    lambda u, v, b=b, d=d, L=L: (
                        b
                        + d * L * v
                        - np.array([0, 0.34 * L * v**2.4, 0])
                        + np.cross(d, [0, 1, 0])
                        * (u - 0.5)
                        * (0.010 + 0.055 * np.sin(np.pi * min(1, v * 1.02)) ** 1.5)
                        * q
                        * (1 + 0.3 * np.sin(v * 25))
                    ),
                    5,
                    12,
                    'fur',
                    0.002,
                    col='33421c',
                    tip='6a7a34',
                ),
                head=1,
            )
        )
    f.add(
        bone(
            tube(
                curve(
                    [
                        c + np.array([0, -0.150, 0.02]) * q,
                        c + np.array([0.01, -0.19, 0.05]) * q,
                        c + np.array([-0.01, -0.235, 0.085]) * q,
                    ],
                    8,
                ),
                np.array([0.030, 0.012, 0.002]) * q,
                'linen',
                8,
                col='a8946c',
            ),
            head=1,
        )
    )
    ru = f.ring(
        [su, ve],
        f.P['neck'] + np.array([0, -0.005, 0]) * q,
        unit(np.array([0, 1, -0.15])),
        0.05 * q,
        'linen',
        0.010,
        0.010,
        48,
        0.3,
        2,
        col='7a2a1c',
        dirt=1.2,
    )
    f.add(bone(ru, neck=0.5, chest=0.5))
    f.add(bone(tufts(ru, 90, 0.085 * q, 0.006, 'fur', 5, 0.5, None, 0.6, **ST), neck=0.5, chest=0.5))
    for S in 'LR':
        i = f.pieces.index(su)
        w = f.shell(lambda m: f.arm(m, S, 1.62, 1.74), 'linen', 0.022, 0.003, 2, src=f.skin, col='6e5a38')
        f.add(w)
        f.add(f.like(tufts(w, 60, 0.075 * q, 0.006, 'fur', 7 + (S == 'L'), 0.3, None, 0.6, **ST), src=f.skin))
        k = f.shell(lambda m: f.leg(m, S, 1.36, 1.46), 'linen', 0.030, 0.003, 2, src=f.skin, col='6e5a38')
        f.add(k)
        f.add(f.like(tufts(k, 46, 0.07 * q, 0.006, 'fur', 17 + (S == 'L'), 0.6, None, 0.6, **ST), src=f.skin))
    return f, dict(
        weapon='wpn_fork', flames=[['head', 0, round(float(c[1] - 0.01 * q), 3), round(float(c[2] + 0.02), 3), 0.06]]
    )


ALL = dict(
    mon_turnip=turnip,
    mon_gravewoken=gravewoken,
    mon_fenwretch=fenwretch,
    mon_flagellant=flagellant,
    mon_cantor=cantor,
    mon_tollman=tollman,
    mon_delver=delver,
    mon_sunblind=sunblind,
    mon_gilded=gilded,
    mon_chandler=chandler,
    mon_mourner=mourner,
    mon_sineater=sineater,
    mon_cinderdead=cinderdead,
    mon_kin=kin,
    boss_marrow=marrow,
    boss_cantor=hollin,
    boss_aurel=lambda: gilded(True),
    boss_sexton=sexton,
)
