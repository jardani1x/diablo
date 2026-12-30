"""The people of Lanthorn, and the Watch. Bodies from MakeHuman (CC0), clothes made here."""

from wardrobe import *

PLAIN = lambda c, w=0.010: {'w': w, 'col': c, 'metal': 0, 'rough': 0.85, 'h': 0.001}


def ysolde():
    """Ysolde Wick, who keeps the lamps: sixty, straight-backed, a navy coat with brass at the cuffs, a red scarf, little lamps at the belt."""
    h = Human(
        gender=0,
        age=0.92,
        muscle=0.45,
        weight=0.42,
        height=0.5,
        race=(1, 0, 0),
        cup=0.3,
        firm=0.3,
        tall=1.76,
        grip=(0.8, 0.4),
    )
    f = Fit(h)
    NV = dict(col='1e2c4c', dirt=0.6)
    B = PLAIN('a8792e', 0.010)
    f.add(
        *head(
            f,
            'old_lightskinned_female_diffuse.png',
            tone=(1, 0.92, 0.86),
            eye='bluegreen',
            browc='6b665e',
            brow='eyebrow003',
        )
    )
    f.add(hair(f, 'bob02', '6d6962', 'c4bfb4', light=2.4))
    dr = f.add(tunic(f, 'linen', lo=-0.10, sleeve=0.3, off=0.006, r=0.062, col='6a5a46'))
    lg = f.add(breeches(f, 'cloth', to=1.6, off=0.008, col='3a3026'))
    lo = f.add(
        skirt(f, [f.suit, dr, lg], 'cloth', y0=0.06, y1=0.17, r0=0.018, flare=0.10, seed=21, col='54452f', dirt=0.8)
    )
    co = f.add(tunic(f, 'cloth', lo=-0.04, sleeve=1.80, off=0.016, r=0.085, drop=0.10, it=5, trim=B, **NV))
    f.add(
        skirt(
            f,
            [f.suit, lo, lg],
            'cloth',
            y0=0.065,
            y1=0.25,
            r0=0.030,
            flare=0.13,
            open_=0.30,
            seed=22,
            trim=B,
            hem=0.2,
            **NV,
        )
    )
    be = f.add(*belt(f, [co], 'leather', 0.070, 0.050, 0.014, col='3a2413'))
    f.add(
        f.ring(
            [f.skin, co],
            f.P['neck'] + np.array([0, -0.004, 0.012]) * f.q,
            [0, 1, 0.28],
            0.075 * f.q,
            'cloth',
            0.010,
            0.012,
            48,
            0.3,
            3,
            col='7a1f16',
            tile='wrap',
            ts=(2, 10),
            tb=0.010,
        )
    )
    f.pieces[-1] = bone(f.pieces[-1], chest=0.7, neck=0.3)
    f.add(tabard(f, [f.suit, co], 'cloth', 0.030, 0.47, 0.30, out=0.020, taper=0.2, col='7a1f16'))
    f.pieces[-1] = bone(f.pieces[-1], chest=1)
    for S in 'LR':
        f.add(bracer(f, S, 'brass', a=1.66, b=1.92, off=0.024, wear=0.8))
        f.add(gloves(f, S, 'leather', 1.80, 0.003, col='4a3220'))
        f.add(*boots(f, S, 'leather', 1.3, 0.012, straps=2, col='2c1d13'))
    for a in (0.8, 2.3, -0.9):
        p, F = f.on(be, a, 0.034)
        f.add(*lantern(p + np.array([0, -0.075, 0]), 'hips', 1.05))
    return f, dict(weapon='wpn_lamppole')


def dunstan():
    """Dunstan, who mends bells and casts blades: vast forearms, a grey beard, a scorched apron."""
    h = Human(
        gender=1,
        age=0.80,
        muscle=0.95,
        weight=0.72,
        height=0.55,
        race=(0.7, 0.15, 0.15),
        tall=1.86,
        grip=(0.8, 0.3),
        hunch=0.10,
    )
    f = Fit(h)
    SK = ('old_lightskinned_male_diffuse.png', (0.86, 0.68, 0.56))
    f.add(*head(f, SK[0], tone=SK[1], eye='brown', browc='6e675c', brow='eyebrow010'))
    f.add(hair(f, 'short04', '4c473f', '9a948a', light=1.8))
    f.add(*beard(f, '5d574d', 'a8a194', 230, 0.070, full=1))
    f.add(arms_bare(f, SK[0], SK[1]))
    sh = f.add(tunic(f, 'linen', lo=-0.10, sleeve=0.80, off=0.014, r=0.085, drop=0.05, a=0.007, col='8b7a5e', dirt=0.9))
    lg = f.add(breeches(f, 'leather', to=1.5, off=0.014, a=0.008, col='3a2d22'))
    [
        f.add(
            f.ring(
                [sh],
                lerp(f.P['arm' + S], f.P['fore' + S], 0.78),
                f.P['fore' + S] - f.P['arm' + S],
                0.045 * f.q,
                'linen',
                0.006,
                0.008,
                30,
                0.2,
                2,
                col='8b7a5e',
                tile='wrap',
                ts=(2, 8),
                tb=0.006,
            )
        )
        for S in 'LR'
    ]
    [f.pieces.__setitem__(-1 - i, bone(f.pieces[-1 - i], **{'arm' + S: 1})) for i, S in enumerate('RL')]
    f.add(
        skirt(
            f, [f.suit, sh, lg], 'linen', y0=0.04, y1=0.62, r0=0.012, flare=0.05, nv=10, seed=31, col='8b7a5e', dirt=0.9
        )
    )
    LE = dict(col='4d3018', dirt=1.0, trim=PLAIN('24150a', 0.012))
    ap = f.add(
        tabard(f, f.pieces[:], 'leather', 0.185, 0.36, 0.86, out=0.018, taper=0.10, nu=17, nv=30, full=1.06, **LE)
    )
    [f.add(*baldric(f, [sh], 'leather', 0.030, side=s, out=0.006, y=0.03, tilt=1.6, col='3a2413')) for s in (1, -1)]
    be = f.add(*belt(f, [sh, ap], 'leather', 0.072, 0.066, 0.006, col='2a190d', clasp='iron', cw=0.09))
    for a, k in ((1.1, 0.16), (1.35, 0.13), (-1.2, 0.18)):
        p, F = f.on(be, a, 0.016)
        f.add(
            f.like(tube([p, p - [0, k, 0]], [0.008, 0.010], 'iron', 7), 'hips'),
            f.like(box(p - np.array([0, k + 0.02, 0]), (0.040, 0.046, 0.034), F, 'iron'), 'hips'),
        )
    for S in 'LR':
        f.add(bracer(f, S, 'leather', a=1.18, b=1.82, off=0.010, trim=PLAIN('24150a'), col='3f2614'))
        f.add(*boots(f, S, 'leather', 1.35, 0.015, straps=2, col='2b1c12', metal='iron'))
    return f, dict(weapon='wpn_bellhammer')


def agnes():
    """Sister Agnes, who keeps the leeches: small, dark, old, black wool and white linen, jars at the belt, an apron that has seen things."""
    h = Human(
        gender=0,
        age=0.90,
        muscle=0.35,
        weight=0.52,
        height=0.35,
        race=(0, 1, 0),
        cup=0.4,
        firm=0.2,
        tall=1.62,
        grip=(0.3, 0.3),
        hunch=0.10,
    )
    f = Fit(h)
    HA = dict(col='191b20', dirt=0.55)
    WH = dict(col='b5ab95', dirt=0.6)
    f.add(
        *head(
            f,
            'old_darkskinned_female_diffuse.png',
            tone=(1, 0.92, 0.86),
            eye='brown',
            browc='3a3430',
            brow='eyebrow002',
        )
    )
    ha = f.add(tunic(f, 'cloth', lo=-0.10, sleeve=0.3, off=0.010, r=0.060, **HA))
    lg = f.add(breeches(f, 'cloth', to=1.6, off=0.008, **HA))
    lo = f.add(
        skirt(f, [f.suit, ha, lg], 'cloth', y0=0.07, y1=0.17, r0=0.024, flare=0.11, seed=41, full=1.28, hem=0.25, **HA)
    )
    [f.add(sleeve_wide(f, S, 'cloth', 0.25, 1.82, r0=0.066, r1=0.105, drop=0.05, **HA)) for S in 'LR']
    [f.add(f.shell(lambda m, S=S: f.arm(m, S, 1.3, 1.94), 'linen', 0.006, 0.003, 2, **WH)) for S in 'LR']
    wi = f.add(hood(f, 'linen', off=0.012, open_=0.052, peak=0.0, **WH))
    f.add(
        f.shell(
            lambda m: np.minimum(
                m.v[:, 1] - f.P['neck'][1] + 0.13 * f.q, np.where(f.isarm(m, 'L') + f.isarm(m, 'R') > 0.30, -FAR, FAR)
            ),
            'linen',
            0.022,
            0.004,
            14,
            src=f.suit,
            over=[ha],
            **WH,
        )
    )
    ve = f.add(hood(f, 'cloth', off=0.030, open_=0.072, peak=0.012, **HA))
    f.add(cloak(f, [f.suit, ha, ve], 'cloth', 0.13, 0.44, 0.30, nu=24, nv=14, back=0.01, **HA))
    f.add(
        tabard(
            f,
            f.pieces[:],
            'linen',
            0.115,
            0.30,
            0.78,
            out=0.020,
            taper=0.25,
            nu=13,
            nv=26,
            **{**WH, 'dirt': 1.0, 'mott': 0.8, 'hem': 0.3},
        )
    )
    be = f.add(*belt(f, f.pieces[:], 'leather', 0.085, 0.036, 0.006, col='2a1a10'))
    for a, s, c in ((0.75, 1.0, '6f8f5a'), (1.35, 1.15, '8a6a3a'), (-0.85, 0.85, '4a6a6a'), (-1.45, 1.2, '7a4a3a')):
        p, F = f.on(be, a, 0.034)
        p = p - np.array([0, 0.055, 0])
        f.add(
            turn(
                p,
                [
                    (0.024 * s, -0.035 * s),
                    (0.027 * s, -0.030 * s),
                    (0.027 * s, 0.022 * s),
                    (0.018 * s, 0.034 * s),
                    (0.019 * s, 0.040 * s),
                ],
                'gem',
                16,
                b='hips',
                col=c,
            ),
            turn(
                p,
                [(0.021 * s, 0.038 * s), (0.021 * s, 0.052 * s), (0.002, 0.054 * s)],
                'leather',
                14,
                b='hips',
                col='6a4a2a',
            ),
        )
    e = [f.h.at('eye.L'), f.h.at('eye.R')]
    [
        f.add(
            bone(
                tube(
                    np.array([[np.sin(t) * 0.019, np.cos(t) * 0.017, 0.0] for t in np.linspace(0, 6.2832, 25)]) * f.q
                    + p
                    + np.array([0, -0.002, 0.024]) * f.q,
                    0.0016 * f.q,
                    'brass',
                    5,
                    False,
                ),
                head=1,
            )
        )
        for p in e
    ]
    f.add(
        bone(
            tube(
                curve(
                    [
                        e[0] + np.array([-0.018, 0, 0.025]) * f.q,
                        (e[0] + e[1]) / 2 + np.array([0, 0.004, 0.030]) * f.q,
                        e[1] + np.array([0.018, 0, 0.025]) * f.q,
                    ],
                    8,
                ),
                0.0016 * f.q,
                'brass',
                5,
            ),
            head=1,
        )
    )
    for S in 'LR':
        f.add(gloves(f, S, 'skin', 1.86, 0.001)) if False else None
        f.add(*boots(f, S, 'leather', 1.5, 0.010, straps=0, col='1a1310'))
    f.add(arms_bare(f, 'old_darkskinned_female_diffuse.png', (1, 0.92, 0.86), 1.7))
    f.add(*[bone(m, chest=1) for m in cross(f)])
    return f, dict()


def cross(f):
    p = f.P['chest'] + np.array([0, -0.03, 0]) * f.q
    T = bvh(*f.pieces)
    h = T.ray_cast(Vector((0, p[1], 0.6)), Vector((0, 0, -1)), 1)
    z = h[0][2] + 0.006
    c = np.array([0, p[1], z])
    return [
        tube(
            np.array([[np.sin(a) * 0.020, np.cos(a) * 0.020, 0] for a in np.linspace(0, 6.2832, 25)]) + c,
            0.0035,
            'brass',
            6,
            False,
        )
    ] + [
        tube(
            [
                c + np.array([np.sin(a) * 0.020, np.cos(a) * 0.020, 0]),
                c + np.array([np.sin(a) * 0.034, np.cos(a) * 0.034, 0]),
            ],
            [0.003, 0.001],
            'brass',
            5,
        )
        for a in np.arange(8) * 0.7854
    ]


def thimblerig():
    """Thimblerig, who sells what is left: tall, thin, patched plum coat, mustard waistcoat, a hat that has been to better places, everything he owns on his back."""
    h = Human(
        gender=1,
        age=0.70,
        muscle=0.35,
        weight=0.30,
        height=0.8,
        race=(0.8, 0, 0.2),
        tall=1.92,
        grip=(0.4, 0.3),
        hunch=0.16,
    )
    f = Fit(h)
    PU = dict(col='472038', dirt=0.75, mott=0.35)
    MU = dict(col='8a6420', tile='brocade', cyl=0.15, ts=(10, 10), tb=0.0008, tc=0.7)
    B = PLAIN('8a6a34', 0.009)
    f.add(
        *head(
            f,
            'middleage_lightskinned_male_diffuse.png',
            tone=(0.98, 0.86, 0.78),
            eye='brownlight',
            browc='120d0a',
            brow='eyebrow007',
        )
    )
    f.add(hair(f, 'long01', '100c0a', '2e251f', light=1.6))
    f.add(*beard(f, '100c0a', '2e251f', 70, 0.045, full=0.15))
    f.add(*widehat(f, 'leather', 0.19, 0.17, 0.030, col='221a16', dirt=0.9))
    sh = f.add(tunic(f, 'linen', lo=-0.08, sleeve=0.3, off=0.006, r=0.060, col='9a8e76'))
    lg = f.add(breeches(f, 'cloth', to=1.7, off=0.010, col='33302e'))
    va = f.add(tunic(f, 'cloth', lo=-0.03, sleeve=-0.05, off=0.012, r=0.078, drop=0.08, it=5, trim=B, **MU))
    co = f.add(tunic(f, 'cloth', lo=-0.02, sleeve=1.84, off=0.020, r=0.100, drop=0.20, it=5, trim=B, **PU))
    f.add(
        skirt(
            f,
            [f.suit, va, lg],
            'cloth',
            y0=0.055,
            y1=0.26,
            r0=0.024,
            flare=0.09,
            open_=0.55,
            rag=0.10,
            seed=51,
            trim=B,
            **PU,
        )
    )
    f.add(*belt(f, [va, co], 'cloth', 0.070, 0.060, 0.006, col='1f4438', clasp='brass'))
    f.add(
        f.ring(
            [f.skin, sh],
            f.P['neck'] + np.array([0, 0.004, 0.012]) * f.q,
            [0, 1, 0.25],
            0.055 * f.q,
            'linen',
            0.008,
            0.008,
            44,
            0.3,
            3,
            col='6a1512',
            tile='wrap',
            ts=(2, 9),
            tb=0.008,
        )
    )
    f.pieces[-1] = bone(f.pieces[-1], chest=0.6, neck=0.4)
    for S in 'LR':
        f.add(
            f.ring(
                [co],
                lerp(f.P['fore' + S], f.P['hand' + S], 0.82),
                f.P['hand' + S] - f.P['fore' + S],
                0.060 * f.q,
                'cloth',
                0.006,
                0.006,
                28,
                0.2,
                2,
                trim=B,
                **MU,
            )
        )
        f.pieces[-1] = bone(f.pieces[-1], **{'fore' + S: 1})
        f.add(gloves(f, S, 'leather', 1.88, 0.003, col='2a2018'))
        f.add(*boots(f, S, 'leather', 1.15, 0.012, straps=2, col='201711', metal='brass'))
    p = f.P['chest'] + np.array([0, 0.02, -0.235]) * f.q
    K = (
        [
            box(p, (0.30, 0.38, 0.17), mat='leather', b=0.14, col='5a3a20', dirt=1),
            tube(
                [p + [-0.21, 0.235, 0], p + [0.21, 0.235, 0]],
                0.058,
                'cloth',
                14,
                col='1f4438',
                tile='wrap',
                ts=(2, 6),
                tb=0.008,
            ),
            tube([p + [-0.19, -0.225, 0], p + [0.19, -0.225, 0]], 0.046, 'linen', 12, col='7a6a4c'),
        ]
        + [
            tube([p + [x, 0.19, 0.088 * s], p + [x, -0.19, 0.088 * s]], 0.010, 'leather', 6, col='24160c')
            for x in (-0.09, 0.09)
            for s in (-1,)
        ]
        + [
            tube([p + [0.12, 0.2, -0.03], p + [0.16, 0.50, -0.05]], [0.014, 0.018], 'bone', 8),
            tube([p + [-0.10, 0.2, -0.05], p + [-0.15, 0.42, -0.07]], [0.009, 0.011], 'wood', 7),
        ]
        + [
            turn(
                p + np.array([0.19, 0.02, -0.04]),
                [(0.050, -0.05), (0.055, 0), (0.030, 0.04), (0.032, 0.055)],
                'brass',
                18,
                wear=0.8,
            ),
            turn(p + np.array([-0.19, -0.04, -0.02]), [(0.038, -0.06), (0.030, 0.02), (0.034, 0.06)], 'iron', 14),
        ]
    )
    f.add(*[bone(m, chest=1) for m in K])
    [f.add(*baldric(f, [va, co], 'leather', 0.034, side=s, out=0.006, y=0.02, tilt=1.9, col='2a1a10')) for s in (1, -1)]
    f.add(*lantern(p + np.array([-0.21, 0.10, 0.02]), 'chest', 1.3))
    return f, dict()


def maud():
    """Maud, who holds the gate: fifty, scarred, mail under an olive tabard with the sun on it, plain steel."""
    h = Human(
        gender=0,
        age=0.66,
        muscle=0.72,
        weight=0.50,
        height=0.65,
        race=(1, 0, 0),
        cup=0.3,
        firm=0.6,
        tall=1.80,
        grip=(0.8, 0.4),
    )
    f = Fit(h)
    ST = dict(col='72767c', wear=0.8, rust=0.12, dirt=0.9)
    OL = dict(col='343c1e', dirt=0.7, trim=PLAIN('a8792e', 0.012))
    tr = {'w': 0.007, 'h': 0.002, 'col': '8a8f96', 'metal': 1, 'rough': 0.4}
    f.add(
        *head(
            f,
            'middleage_lightskinned_female_diffuse.png',
            tone=(0.98, 0.84, 0.76),
            eye='grey',
            browc='4a4036',
            brow='eyebrow004',
        )
    )
    f.add(hair(f, 'short02', '3f3a36', '8f8a84', light=1.8))
    ma = f.add(tunic(f, 'mail', lo=-0.12, sleeve=1.35, off=0.012, r=0.062, it=4, a=0.002))
    lg = f.add(breeches(f, 'leather', to=1.35, off=0.010, col='2f2419'))
    f.add(skirt(f, [f.suit, ma, lg], 'mail', y0=0.02, y1=0.60, r0=0.010, flare=0.05, nv=10, seed=61))
    cu = f.add(tunic(f, 'cloth', lo=0.0, sleeve=-0.12, off=0.022, r=0.078, it=8, over=[ma], **OL))
    f.add(
        skirt(
            f,
            [f.suit, ma, cu, lg] + f.pieces[-2:-1],
            'cloth',
            y0=0.05,
            y1=0.42,
            r0=0.020,
            flare=0.08,
            nv=16,
            open_=0.16,
            seed=62,
            **OL,
        )
    )
    f.add(gorget(f, 'steel', r=0.064, h=0.044, flare=0.034, trim=tr, **ST))
    f.add(*belt(f, [ma, cu], 'leather', 0.070, 0.056, 0.010, col='2c1b10', clasp='iron', cw=0.07))
    f.add(*baldric(f, [cu], 'leather', 0.036, side=1, out=0.006, col='2c1b10', clasp='iron'))
    for S in 'LR':
        f.add(*pauldron(f, S, 'steel', 3, r=0.090, out=0.028, crest=0.008, wide=2.4, trim=tr, **ST))
        f.add(*cop(f, S, 'steel', 'fore', 0.050, 0.034, fan=False, trim=tr, **ST))
        f.add(bracer(f, S, 'steel', off=0.014, trim=tr, **ST))
        f.add(gloves(f, S, 'leather', 1.84, 0.004, col='2a1c13'))
        f.add(*boots(f, S, 'leather', 1.3, 0.012, straps=2, col='2b1c12', metal='iron'))
        f.add(greave(f, S, 'steel', a=1.10, b=1.80, off=0.024, trim=tr, **ST))
    f.add(*[bone(m, chest=1) for m in cross(f)])
    f.add(*lantern(f.P['hips'] + np.array([0.185, -0.03, 0.06]) * f.q, 'hips', 1.1))
    return f, dict(weapon='wpn_pike')


def pell():
    """Pell, who digs: small, red-haired, a coat made for somebody larger, clay to the knees."""
    h = Human(
        gender=0.35, age=0.12, muscle=0.5, weight=0.45, height=0.2, race=(1, 0, 0), cup=0.1, tall=1.56, grip=(0.8, 0.4)
    )
    f = Fit(h)
    CO = dict(col='574e3c', dirt=1.0, mott=0.6)
    B = PLAIN('2e2618', 0.010)
    f.add(
        *head(
            f,
            'young_lightskinned_female_diffuse.png',
            tone=(1, 0.88, 0.80),
            eye='green',
            browc='5a2a12',
            brow='eyebrow005',
        )
    )
    f.add(hair(f, 'short01', '5a2410', 'b0602c', light=2.0))
    f.add(
        f.ring(
            [f.skin],
            f.P['neck'] + np.array([0, -0.002, 0.012]) * f.q,
            [0, 1, 0.28],
            0.07 * f.q,
            'cloth',
            0.014,
            0.012,
            44,
            0.3,
            3,
            col='8a6420',
            tile='wrap',
            ts=(2, 9),
            tb=0.010,
        )
    )
    f.pieces[-1] = bone(f.pieces[-1], chest=0.6, neck=0.4)
    sh = f.add(tunic(f, 'linen', lo=-0.08, sleeve=0.3, off=0.006, r=0.058, col='8a7d62'))
    lg = f.add(breeches(f, 'cloth', to=1.6, off=0.016, a=0.010, col='4a4030', dirt=1, hem=0.4))
    co = f.add(tunic(f, 'cloth', lo=-0.03, sleeve=1.86, off=0.024, r=0.082, drop=0.07, a=0.010, it=5, trim=B, **CO))
    f.add(
        skirt(
            f,
            [f.suit, sh, co, lg],
            'cloth',
            y0=0.05,
            y1=0.42,
            r0=0.012,
            flare=0.08,
            open_=0.25,
            rag=0.10,
            nv=16,
            seed=71,
            trim=B,
            **CO,
        )
    )
    be = f.add(*rope(f, [co, sh], 0.075))
    for S in 'LR':
        f.add(gloves(f, S, 'leather', 1.84, 0.004, col='4a3624'))
        f.add(*boots(f, S, 'leather', 1.05, 0.016, straps=2, col='3a2a1c', metal='iron', dirt=1.2, hem=0.5))
        f.add(
            f.ring(
                [co],
                lerp(f.P['fore' + S], f.P['hand' + S], 0.84),
                f.P['hand' + S] - f.P['fore' + S],
                0.045 * f.q,
                'cloth',
                0.005,
                0.008,
                26,
                0.2,
                2,
                **CO,
            )
        )
        f.pieces[-1] = bone(f.pieces[-1], **{'fore' + S: 1})
    f.add(*lantern(f.P['hips'] + np.array([-0.17, -0.02, 0.07]) * f.q, 'hips', 1.1))
    f.add(*baldric(f, [co], 'leather', 0.034, side=-1, out=0.006, col='33220f'))
    return f, dict(weapon='wpn_spade')


def watch(kind, **k):
    """The Watch: what armour there was, under the same olive cloth."""
    h = Human(
        **{
            **dict(
                gender=1, age=0.5, muscle=0.62, weight=0.5, height=0.5, race=(0.8, 0.2, 0), tall=1.78, grip=(0.8, 0.6)
            ),
            **k,
        }
    )
    f = Fit(h)
    ST = dict(col='6a6e74', wear=0.8, rust=0.22, dirt=1.0)
    OL = dict(col='343c1e', dirt=0.85, trim=PLAIN('6a5424', 0.010))
    fem = k.get('gender', 1) < 0.5
    sk = ('young_lightskinned_female' if fem else 'middleage_lightskinned_male') + '_diffuse.png'
    to = (0.94, 0.80, 0.72)
    f.add(*head(f, sk, tone=to, browc='2a1c12'))
    ma = f.add(
        tunic(
            f,
            'cloth' if kind == 'candle' else 'mail',
            lo=-0.12,
            sleeve=1.3,
            off=0.012,
            r=0.062,
            it=4,
            a=0.002,
            **(dict(col='4a3c2a') if kind == 'candle' else {}),
        )
    )
    f.add(
        hood(
            f,
            'mail' if kind != 'candle' else 'cloth',
            off=0.012 if kind != 'candle' else 0.036,
            open_=0.058,
            peak=0,
            tall=1.42 if kind != 'candle' else 1.12,
            **({} if kind != 'candle' else OL),
        )
    )
    if kind != 'candle':
        f.add(*kettle(f, 'steel', **ST))
    lg = f.add(breeches(f, 'leather', to=1.4, off=0.012, col='2f2419'))
    cu = f.add(tunic(f, 'cloth', lo=0.0, sleeve=-0.10, off=0.020, r=0.080, it=8, over=[ma], **OL))
    f.add(
        skirt(
            f,
            [f.suit, ma, cu, lg],
            'cloth',
            y0=0.05,
            y1=0.46 if kind != 'candle' else 0.12,
            r0=0.016,
            flare=0.08,
            nv=16,
            open_=0.16,
            seed=62,
            **OL,
        )
    )
    f.add(*belt(f, [ma, cu], 'leather', 0.070, 0.052, 0.008, col='2c1b10', clasp='iron'))
    f.add(*baldric(f, [cu], 'leather', 0.034, side=-1, out=0.006, col='2c1b10', clasp='iron'))
    for S in 'LR':
        if kind == 'pike':
            f.add(*pauldron(f, S, 'steel', 2, r=0.086, out=0.028, wide=2.3, **ST))
            f.add(greave(f, S, 'steel', a=1.10, b=1.80, off=0.024, **ST))
        f.add(
            bracer(
                f,
                S,
                'leather' if kind != 'pike' else 'steel',
                off=0.012,
                **(ST if kind == 'pike' else dict(col='3f2917')),
            )
        )
        f.add(gloves(f, S, 'leather', 1.84, 0.004, col='2a1c13'))
        f.add(*boots(f, S, 'leather', 1.3, 0.013, straps=2, col='2b1c12', metal='iron'))
    f.add(*[bone(m, chest=1) for m in cross(f)])
    return f, dict(weapon=dict(pike='wpn_pike', bow='wpn_bow1', candle='wpn_candlestaff')[kind])


ALL = dict(
    npc_ysolde=ysolde,
    npc_dunstan=dunstan,
    npc_agnes=agnes,
    npc_thimblerig=thimblerig,
    npc_maud=maud,
    npc_pell=pell,
    mon_watchpike=lambda: watch('pike'),
    mon_watchbow=lambda: watch('bow', gender=0, height=0.55, race=(1, 0, 0), muscle=0.5, cup=0.3),
    mon_watchcandle=lambda: watch('candle', age=0.75, muscle=0.4),
)
