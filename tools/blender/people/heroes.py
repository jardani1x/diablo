"""The six who go down. Bodies from MakeHuman (CC0), clothes and armour made here."""

from wardrobe import *

GOLD = {'col': 'b8842f', 'metal': 1, 'rough': 0.34}


def paladin():
    """Of the Order of Hours: a dark-skinned knight in worn plate over mail, white and blue tabard, gold at every edge."""
    h = Human(gender=1, age=0.55, muscle=0.82, weight=0.5, height=0.6, race=(0.05, 0.95, 0), tall=1.90, grip=(0.8, 0.8))
    f = Fit(h)
    tr = {'w': 0.012, 'h': 0.002, **GOLD}
    ST = dict(col='7d8086', wear=0.7, rust=0.06, dirt=0.75)
    hd = head(f, 'middleage_darkskinned_male_diffuse.png', tone=(0.92, 0.86, 0.84), browc='0d0907', brow='eyebrow009')
    stubble(f, hd[0], '0a0706', 0.9)
    f.add(*hd)
    f.add(hair(f, 'short04', '0b0908', '1e1a18', light=1.4))
    mail = f.add(tunic(f, 'mail', lo=-0.12, sleeve=1.05, off=0.012, r=0.066, it=4, a=0.002, neck=False))
    f.add(breeches(f, 'mail', to=1.2, off=0.010, a=0.003))
    cu = f.add(cuirass(f, 'steel', lo=0.085, off=0.030, trim=tr, r=0.080, keel=0.016, arm=-0.02, over=[mail], **ST))
    f.add(gorget(f, 'steel', trim=tr, r=0.070, h=0.06, flare=0.045, **ST))
    for S in 'LR':
        f.add(
            *pauldron(f, S, 'steel', 3, r=0.110, out=0.034, crest=0.012, up=0.0, flare=0.010, wide=2.6, trim=tr, **ST)
        )
        f.add(*gauntlet(f, S, 'steel', trim={**tr, 'w': 0.006}, **ST))
        f.add(bracer(f, S, 'steel', off=0.020, trim=tr, **ST))
        f.add(*cop(f, S, 'steel', 'fore', 0.056, 0.040, trim=tr, **ST))
        f.add(gloves(f, S, 'leather', 1.88, 0.004, col='2a1d15'))
        f.add(greave(f, S, 'steel', trim=tr, **ST))
        f.add(*cop(f, S, 'steel', 'shin', 0.068, 0.048, trim=tr, **ST))
        f.add(*boots(f, S, 'leather', 1.55, 0.012, straps=0, col='2b1d14'))
        f.add(sabaton(f, S, 'steel', trim={**tr, 'w': 0.007}, **ST))
        f.add(
            f.shell(
                lambda m: np.minimum(f.leg(m, S, 0.30, 0.86), m.v[:, 2] - f.P['thigh' + S][2] + 0.02),
                'steel',
                0.030,
                0.005,
                12,
                trim=tr,
                **ST,
            )
        )
    fl = f.add(*faulds(f, [mail, cu], 'steel', y=0.055, n=2, h=0.05, trim=tr, **ST))
    solid = [f.suit, mail, cu]
    BL = dict(
        col='c9c3b2',
        trim={'w': 0.016, 'col': '27407a', 'metal': 0, 'rough': 0.9, 'h': 0.0008},
        hem=0.35,
        dirt=0.6,
        mott=0.3,
    )
    f.add(tabard(f, f.pieces[:], 'cloth', 0.115, 0.055, 0.60, out=0.022, **BL))
    f.add(*belt(f, [mail, cu], 'leather', 0.070, 0.048, 0.018, col='3a2415', clasp='gold', cw=0.07))
    f.add(
        cloak(
            f,
            [f.suit, cu] + [p for p in f.pieces if p.mat[0] == 'steel'],
            'cloth',
            0.17,
            1.12,
            0.28,
            col='1f3566',
            hem=0.4,
            dirt=0.7,
            trim={'w': 0.012, 'col': 'b8842f', 'metal': 0.4, 'rough': 0.5, 'h': 0.0008},
        )
    )
    # the hour-glass of the Order on the breast
    c = f.P['chest'] + np.array([0, 0.02, 0]) * f.q
    b = f.ring([cu], c, [0, 1, 0], 0.02, 'gold')
    p, F = f.on(b, 0, 0.002)
    f.add(
        *[
            f.like(m, 'chest')
            for m in (
                disc(p, F, 0.052, 0.010, 'gold'),
                tube(
                    p
                    + (
                        F
                        @ (
                            np.array(
                                [
                                    [-0.026, 0.032, 0.016],
                                    [0.026, 0.032, 0.016],
                                    [-0.026, -0.032, 0.016],
                                    [0.026, -0.032, 0.016],
                                    [-0.026, 0.032, 0.016],
                                ]
                            ).T
                        )
                    ).T,
                    0.0045,
                    'black',
                    6,
                ),
            )
        ]
    )
    return f, dict(weapon='sword', off='shield')


def amazon():
    """Of the Drowned Fleet: tall, fair-haired, a gilded breastplate over sea-green cloth, straps of studded hide round the hips, tall greaves."""
    h = Human(
        gender=0,
        age=0.15,
        muscle=0.62,
        weight=0.45,
        height=0.62,
        race=(1, 0, 0),
        cup=0.42,
        firm=0.8,
        tall=1.80,
        grip=(0.8, 0.8),
    )
    f = Fit(h)
    tr = {'w': 0.010, 'h': 0.002, 'col': 'c9912f', 'metal': 1, 'rough': 0.32}
    BR = dict(col='8a5a2a', wear=0.8, rust=0, dirt=0.8, wearc='f2d089')
    SEA = dict(col='1f5a55', dirt=0.55)
    hd = head(
        f, 'young_lightskinned_female_diffuse.png', tone=(1, 0.93, 0.88), eye='blue', browc='7a5528', brow='eyebrow001'
    )
    f.add(*hd)
    f.add(hair(f, 'long01', '8f6526', 'e8c574', light=2.6))
    f.add(*circlet(f, 'gold', y=0.046, w=0.020, gem='1a8a80'))
    sh = f.add(tunic(f, 'cloth', lo=-0.10, sleeve=1.16, off=0.009, r=0.074, **SEA))
    lg = f.add(breeches(f, 'leather', to=1.35, off=0.007, a=0.004, col='3a2a1f', sws=0.4))
    cu = f.add(
        cuirass(
            f, 'brass', lo=0.075, off=0.018, trim=tr, r=0.082, keel=0.008, arm=-0.10, it=12, over=[sh], abs_=0.003, **BR
        )
    )
    f.add(gorget(f, 'brass', trim=tr, r=0.060, h=0.036, flare=0.034, **BR))
    for S in 'LR':
        f.add(
            *pauldron(f, S, 'brass', 2, r=0.078, out=0.026, crest=0.010, up=0.0, flare=0.010, wide=2.4, trim=tr, **BR)
        )
        f.add(bracer(f, S, 'brass', off=0.013, trim=tr, **BR))
        f.add(gloves(f, S, 'leather', 1.80, 0.003, col='3a2416'))
        f.add(*boots(f, S, 'leather', 1.12, 0.012, straps=2, col='4a2f1c', metal='brass'))
        f.add(greave(f, S, 'brass', a=1.12, b=1.80, off=0.026, trim=tr, **BR))
        f.add(*cop(f, S, 'brass', 'shin', 0.056, 0.044, fan=False, trim=tr, **BR))
    sk = f.add(
        skirt(
            f,
            [f.suit, sh, lg],
            'cloth',
            y0=0.055,
            y1=0.60,
            r0=0.016,
            flare=0.085,
            full=1.22,
            nu=72,
            nv=16,
            seed=6,
            **{**SEA, 'hem': 0, 'trim': {'w': 0.012, 'col': 'c9912f', 'metal': 0.5, 'rough': 0.45, 'h': 0.0008}},
        )
    )
    f.add(
        *tassets(
            f,
            [sh, sk],
            'leather',
            y=0.050,
            n=15,
            w=0.062,
            L=0.215,
            tilt=0.30,
            out=0.020,
            col='4f3019',
            tile='studs',
            cyl=0,
            ts=(22, 22),
            tb=0.004,
            trim={**tr, 'w': 0.006},
        )
    )
    f.add(*belt(f, [sh, cu], 'leather', 0.062, 0.050, 0.016, col='3f2614', clasp='gold', cw=0.065))
    f.add(*baldric(f, [sh, cu], 'leather', 0.034, side=1, out=0.006, col='3a2415', clasp='brass'))
    return f, dict()


def sorcerer():
    """Of the observatory: long black hair, a wine-red robe stiff with gold thread, a plum under-robe, gold at the throat."""
    h = Human(
        gender=0,
        age=0.3,
        muscle=0.42,
        weight=0.42,
        height=0.5,
        race=(0.62, 0.1, 0.28),
        cup=0.4,
        firm=0.7,
        tall=1.74,
        grip=(0.7, 0.8),
    )
    f = Fit(h)
    G = {'w': 0.020, 'h': 0.0012, 'col': 'c08a30', 'metal': 0.7, 'rough': 0.4, 'pat': 'engrave'}
    RED = dict(col='6e1418', tile='brocade', cyl=0.17, ts=(9, 9), tb=0.0006, tc=0.85, dirt=0.6)
    PL = dict(col='33183f', dirt=0.6)
    hd = head(
        f,
        'young_lightskinned_female_diffuse.png',
        tone=(0.90, 0.76, 0.66),
        eye='brown',
        browc='0f0a08',
        brow='eyebrow001',
    )
    f.add(*hd)
    f.add(hair(f, 'long01', '0c0a0e', '2a2030', light=2.0, grow=0.010))
    f.add(*circlet(f, 'gold', y=0.046, w=0.014, gem='b01828'))
    un = f.add(tunic(f, 'cloth', lo=-0.10, sleeve=1.9, off=0.006, r=0.064, **PL))
    lg = f.add(breeches(f, 'cloth', to=1.6, off=0.007, **PL))
    ro = f.add(tunic(f, 'cloth', lo=-0.05, sleeve=0.35, off=0.015, r=0.088, drop=0.05, it=6, trim=G, **RED))
    low = f.add(
        skirt(
            f,
            [f.suit, un, lg],
            'cloth',
            y0=0.05,
            y1=0.06,
            r0=0.020,
            flare=0.12,
            full=1.25,
            nu=80,
            nv=26,
            seed=8,
            **{**PL, 'hem': 0.16},
        )
    )
    f.add(
        skirt(
            f,
            [f.suit, low],
            'cloth',
            y0=0.065,
            y1=0.13,
            r0=0.034,
            flare=0.16,
            full=1.2,
            nu=80,
            nv=26,
            open_=0.36,
            seed=9,
            trim=G,
            hem=0.12,
            **RED,
        )
    )
    for S in 'LR':
        f.add(sleeve_wide(f, S, 'cloth', 0.30, 1.86, r0=0.066, r1=0.150, trim=G, **RED))
        f.add(*boots(f, S, 'leather', 1.5, 0.010, straps=0, col='1c1216'))
        f.add(bracer(f, S, 'gold', a=1.52, b=1.90, off=0.010, trim=None))
        f.add(
            *pauldron(
                f,
                S,
                'gold',
                1,
                r=0.074,
                out=0.026,
                crest=0.006,
                up=0.004,
                flare=0.014,
                wide=2.2,
                wear=0.8,
                dirt=0.9,
                tile='engrave',
                cyl=0,
                ts=(16, 16),
                tb=0.0015,
                tc=0.5,
            )
        )
    f.add(
        gorget(
            f,
            'gold',
            r=0.062,
            h=0.044,
            flare=0.060,
            y=-0.020,
            wear=0.8,
            tile='engrave',
            cyl=0,
            ts=(8, 8),
            tb=0.002,
            tc=0.6,
        )
    )
    be = f.ring(
        [un, ro],
        [0, h.hipY + 0.085 * f.q, f.P['hips'][2]],
        [0, 1, 0],
        0.085 * f.q,
        'cloth',
        0.010,
        0.005,
        56,
        0.4,
        3,
        col='2c1236',
        tile='wrap',
        ts=(3, 14),
        tb=0.006,
        tc=0.6,
    )
    f.add(be)
    p, F = f.on(be, 0, 0.004)
    f.add(
        f.like(disc(p, F, 0.036, 0.012, 'gold'), 'hips'),
        f.like(ball(p + F[:, 2] * 0.012, 0.014, 'gem', 6, (1, 1, 0.7), F, col='b01828'), 'hips'),
    )
    f.add(
        tabard(
            f,
            f.pieces[:],
            'cloth',
            0.055,
            0.055,
            0.70,
            out=0.026,
            taper=0.35,
            trim={**G, 'w': 0.012, 'pat': None},
            col='4a2058',
            hem=0.3,
        )
    )
    return f, dict()


def barbarian():
    """Of Nine Grandmothers: enormous, bald but for a topknot, war-paint, hide jerkin and iron, one great shoulder, fur at the shins."""
    h = Human(
        gender=1, age=0.5, muscle=1.0, weight=0.62, height=0.7, race=(1, 0, 0), tall=2.04, grip=(0.8, 0.8), shape={}
    )
    f = Fit(h)
    IR = dict(col='5a5550', wear=0.8, rust=0.35, dirt=0.8)
    tr = {'w': 0.012, 'h': 0.0025, 'col': '8a6a34', 'metal': 1, 'rough': 0.4}
    hd = head(
        f,
        'middleage_lightskinned_male_diffuse.png',
        tone=(0.92, 0.74, 0.62),
        eye='blue',
        browc='3a2414',
        brow='eyebrow009',
    )
    warpaint(f, hd[0], '5a0f0c')
    f.add(*hd)
    f.add(*beard(f, '2a170c', '6a4322', 150, 0.055, full=0.8))
    f.add(*topknot(f, '2a170c', '6a4322'))
    arms = f.bare(
        lambda m: np.maximum(f.arm(m, 'L', -0.4, 9), f.arm(m, 'R', -0.4, 9)),
        img='skins/textures/middleage_lightskinned_male_diffuse.png',
        tone=(0.92, 0.74, 0.62),
    )
    arms.at['stub'] = band_paint(f, arms)
    arms.mat[1]['paint'] = [('stub', '14304a', 0.7)]
    f.add(arms)
    je = f.add(
        tunic(
            f,
            'leather',
            lo=-0.10,
            sleeve=-0.02,
            off=0.008,
            r=0.085,
            drop=0.05,
            it=2,
            col='3d2616',
            trim={'w': 0.012, 'col': '1f130b', 'metal': 0, 'rough': 0.8, 'h': 0.001},
        )
    )
    lg = f.add(breeches(f, 'leather', to=1.25, off=0.012, a=0.007, col='33251a'))
    f.add(
        *pauldron(
            f,
            'R',
            'iron',
            3,
            r=0.125,
            out=0.040,
            crest=0.016,
            up=0.004,
            flare=0.014,
            wide=2.6,
            len_=0.058,
            trim=tr,
            **IR,
        )
    )
    f.add(*spikes(f, 'R', 'iron', 3, 0.075, **IR))
    f.add(*baldric(f, [je], 'leather', 0.070, side=-1, out=0.006, col='2a1a10', clasp='iron'))
    f.add(*baldric(f, [je], 'leather', 0.050, side=1, out=0.012, col='2f1d12', clasp='iron'))
    f.add(*pelt(f, 'L', n=150, L=0.10, col='3a2a1c', tip='8a6a48'))
    for S in 'LR':
        f.add(bracer(f, S, 'iron', a=1.10, b=1.86, off=0.014, trim=tr, **IR))
        f.add(gloves(f, S, 'leather', 1.88, 0.004, col='2a1b11'))
        bo = f.add(*boots(f, S, 'leather', 1.38, 0.016, straps=2, col='38261a', metal='iron'))
        fu = f.shell(lambda m, S=S: f.leg(m, S, 1.10, 1.50), 'fur', 0.024, 0.006, 8, col='3a2a1c')
        f.add(fu)
        f.add(
            tufts(
                fu,
                130,
                0.075,
                0.014,
                'fur',
                5,
                1.1,
                np.array([0, -0.8, 0]),
                0.3,
                0.1,
                lift=0.6,
                col='3a2a1c',
                tip='8a6a48',
            )
        )
        f.add(*cop(f, S, 'iron', 'shin', 0.070, 0.050, fan=False, trim=tr, **IR))
    sk = f.add(
        skirt(
            f,
            [f.suit, je, lg],
            'leather',
            y0=0.045,
            y1=0.56,
            r0=0.020,
            flare=0.10,
            full=1.12,
            nu=64,
            nv=14,
            rag=0.22,
            seed=12,
            col='46301f',
            bend=0.5,
        )
    )
    fr = f.ring(
        [je, sk],
        [0, h.hipY + 0.03 * f.q, f.P['hips'][2]],
        [0, 1, 0],
        0.10 * f.q,
        'fur',
        0.012,
        0.006,
        60,
        0.42,
        4,
        col='3a2a1c',
        flare=0.02,
    )
    f.add(skirtw(f.h, fr, 0.3))
    f.add(
        skirtw(
            f.h,
            tufts(
                fr,
                260,
                0.095,
                0.016,
                'fur',
                7,
                1.2,
                np.array([0, -0.7, 0]),
                0.3,
                0.1,
                lift=0.7,
                col='33241a',
                tip='8a6a48',
            ),
            0.5,
        )
    )
    f.add(*belt(f, [je, fr], 'leather', 0.085, 0.075, 0.012, col='24160d', clasp='iron', cw=0.10))
    f.add(
        tabard(
            f,
            f.pieces[:],
            'leather',
            0.085,
            0.03,
            0.46,
            out=0.030,
            taper=0.1,
            full=1.05,
            col='5a1a14',
            trim={'w': 0.010, 'col': '2a160c', 'metal': 0, 'rough': 0.8, 'h': 0.001},
        )
    )
    return f, dict()


def druid():
    """Of the Weeping Weald: long red hair and beard, a wolf's pelt over the shoulders, green wool, hide and bronze."""
    h = Human(gender=1, age=0.6, muscle=0.78, weight=0.58, height=0.6, race=(1, 0, 0), tall=1.92, grip=(0.8, 0.8))
    f = Fit(h)
    BZ = dict(col='7a5426', wear=0.8, wearc='dcb468', dirt=0.9)
    tr = {'w': 0.010, 'h': 0.002, 'col': '9a6a2a', 'metal': 1, 'rough': 0.4}
    GR = dict(col='2f3a1e', dirt=0.65)
    hd = head(
        f,
        'middleage_lightskinned_male_diffuse.png',
        tone=(1, 0.84, 0.74),
        eye='green',
        browc='5a2a12',
        brow='eyebrow010',
    )
    f.add(*hd)
    f.add(hair(f, 'long01', '3f1a0a', 'a85a26', light=2.3))
    f.add(*beard(f, '3f1a0a', 'a05424', 260, 0.095, full=1))
    tu = f.add(tunic(f, 'cloth', lo=-0.10, sleeve=1.1, off=0.010, r=0.075, a=0.006, **GR))
    lg = f.add(breeches(f, 'leather', to=1.35, off=0.013, a=0.007, col='3a2b1e'))
    je = f.add(
        tunic(
            f,
            'leather',
            lo=0.0,
            sleeve=-0.01,
            off=0.018,
            r=0.090,
            drop=0.06,
            it=6,
            col='4a3220',
            tile='studs',
            ts=(9, 9),
            tb=0.003,
            trim={**tr, 'pat': 'engrave', 'w': 0.018},
        )
    )
    sk = f.add(
        skirt(
            f,
            [f.suit, tu, lg],
            'cloth',
            y0=0.05,
            y1=0.42,
            r0=0.020,
            flare=0.10,
            full=1.22,
            nu=76,
            nv=18,
            rag=0.08,
            seed=14,
            **{**GR, 'hem': 0, 'trim': {**tr, 'w': 0.012, 'metal': 0, 'col': '8a6a34'}},
        )
    )
    f.add(
        *tassets(
            f,
            [je, sk],
            'leather',
            y=0.045,
            n=9,
            w=0.095,
            L=0.27,
            tilt=0.26,
            out=0.022,
            col='46301e',
            gap=0.5,
            trim={**tr, 'w': 0.008},
        )
    )
    f.add(*belt(f, [je, tu], 'leather', 0.070, 0.066, 0.014, col='2f1e12', clasp=None))
    b = f.pieces[-1]
    p, F = f.on(b, 0, 0.005)
    f.add(f.like(disc(p, F, 0.052, 0.014, 'brass', tile='engrave', cyl=0, ts=(20, 20), tb=0.003, **BZ), 'hips'))
    f.add(*mantle(f, 'fur', 420, 0.12, col='3d352c', tip='8f8470'))
    f.add(*baldric(f, [je], 'leather', 0.040, side=-1, out=0.006, col='2f1e12', clasp='brass'))
    f.add(*fangs(f))
    for S in 'LR':
        f.add(wraps(f, S, 'leather', 1.12, 1.88, 0.009, col='4a3220'))
        f.add(bracer(f, S, 'brass', a=1.55, b=1.84, off=0.014, trim=tr, **BZ))
        f.add(gloves(f, S, 'leather', 1.90, 0.0035, col='33231a'))
        f.add(*boots(f, S, 'leather', 1.30, 0.015, straps=3, col='3c2a1c', metal='brass'))
        fu = f.shell(lambda m, S=S: f.leg(m, S, 1.22, 1.36), 'fur', 0.022, 0.006, 8, col='3d352c')
        f.add(fu)
        f.add(
            tufts(
                fu,
                70,
                0.06,
                0.013,
                'fur',
                5,
                1.1,
                np.array([0, -0.8, 0]),
                0.3,
                0.1,
                lift=0.6,
                col='3d352c',
                tip='8f8470',
            )
        )
    return f, dict()


def assassin():
    """Late of the Tailors' Guild: black hair tied back, a high-collared suit of dark hide quilted at the shoulder, steel at the joints, a plum half-cloak."""
    h = Human(
        gender=0,
        age=0.2,
        muscle=0.62,
        weight=0.38,
        height=0.5,
        race=(0.72, 0, 0.28),
        cup=0.35,
        firm=0.8,
        tall=1.74,
        grip=(0.8, 0.8),
    )
    f = Fit(h)
    ST = dict(col='54555c', wear=0.8, rust=0.05, dirt=0.8)
    tr = {'w': 0.007, 'h': 0.0015, 'col': '8c8f98', 'metal': 1, 'rough': 0.35}
    BL = dict(col='1f1a20', wearc='6a5a5a', rough=0.42)
    hd = head(
        f,
        'young_lightskinned_female_diffuse.png',
        tone=(0.95, 0.84, 0.78),
        eye='green',
        browc='120d0c',
        brow='eyebrow001',
    )
    f.add(*hd)
    f.add(hair(f, 'ponytail01', '0f0c0e', '3a2c30', light=2.2))
    su = f.add(tunic(f, 'leather', lo=-0.08, sleeve=1.88, off=0.006, r=0.062, a=0.003, it=1, **BL))
    lg = f.add(breeches(f, 'leather', to=1.5, off=0.006, a=0.003, **BL))
    PL = dict(col='3d1a34', dirt=0.6)
    co = f.add(
        cuirass(
            f,
            'leather',
            lo=0.045,
            off=0.015,
            r=0.074,
            keel=0.003,
            arm=-0.12,
            it=8,
            over=[su],
            col='2e2027',
            tile='quilt',
            ts=(16, 16),
            tb=0.004,
            trim=tr,
            wear=0.6,
            wearc='7a6468',
        )
    )
    f.add(gorget(f, 'leather', r=0.058, h=0.052, flare=0.016, y=-0.008, col='1c151a', trim=tr))
    for S in 'LR':
        f.add(
            *pauldron(
                f,
                S,
                'steel',
                3,
                r=0.074,
                out=0.022,
                crest=0.010,
                up=-0.002,
                flare=0.007,
                wide=2.3,
                len_=0.040,
                trim=tr,
                **ST,
            )
        )
        f.add(bracer(f, S, 'steel', a=1.14, b=1.84, off=0.013, trim=tr, **ST))
        f.add(*cop(f, S, 'steel', 'fore', 0.046, 0.034, fan=False, trim=tr, **ST))
        f.add(gloves(f, S, 'leather', 1.86, 0.003, col='171215'))
        f.add(*boots(f, S, 'leather', 0.62, 0.011, straps=4, col='1a1418', metal='steel'))
        f.add(greave(f, S, 'steel', a=1.16, b=1.78, off=0.022, trim=tr, **ST))
        f.add(*cop(f, S, 'steel', 'shin', 0.052, 0.040, fan=False, trim=tr, **ST))
        c = lerp(f.P['thigh' + S], f.P['shin' + S], 0.42)
        b = f.ring(
            [lg], c, unit(f.P['thigh' + S] - f.P['shin' + S]), 0.032, 'leather', 0.004, 0.004, 40, 0.2, 2, col='2a1c18'
        )
        f.add(b)
        for a in (0.6, 1.2):
            p, F = f.on(b, a * (1 if S == 'L' else -1), 0.004)
            f.add(
                f.like(box(p + F[:, 1] * -0.02, (0.018, 0.11, 0.010), F, 'leather', col='2a1c18'), 'thigh' + S),
                f.like(tube([p + F[:, 1] * 0.035, p + F[:, 1] * 0.075], 0.007, 'steel', 8), 'thigh' + S),
            )
    sk = f.add(
        skirt(
            f,
            f.low(),
            'cloth',
            y0=0.045,
            y1=0.46,
            r0=0.010,
            flare=0.07,
            full=1.2,
            nu=64,
            nv=20,
            open_=1.15,
            seed=16,
            trim={**tr, 'w': 0.008, 'metal': 0, 'col': '7a4a66'},
            **PL,
        )
    )
    f.add(*belt(f, [su, co], 'leather', 0.055, 0.042, 0.012, col='241a1c', clasp='steel', cw=0.055))
    f.add(*belt(f, [su, sk], 'leather', 0.015, 0.030, 0.018, tilt=0.16, col='2f2022', clasp='steel', cw=0.045))
    f.add(*baldric(f, [su, co], 'leather', 0.036, side=1, out=0.006, col='2f2022', clasp='steel'))
    return f, dict()


ALL = {
    'hero_paladin': paladin,
    'hero_amazon': amazon,
    'hero_sorcerer': sorcerer,
    'hero_barbarian': barbarian,
    'hero_druid': druid,
    'hero_assassin': assassin,
}
