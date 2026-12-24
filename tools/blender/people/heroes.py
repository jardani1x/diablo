"""The six who go down. Bodies from MakeHuman (CC0), clothes and armour made here."""
from wardrobe import *
GOLD = {'col': 'b8842f', 'metal': 1, 'rough': .34}

def paladin():
    """Of the Order of Hours: a dark-skinned knight in worn plate over mail, white and blue tabard, gold at every edge."""
    h = Human(gender=1, age=.55, muscle=.82, weight=.5, height=.6, race=(.05, .95, 0), tall=1.90, grip=(.8, .8)); f = Fit(h); tr = {'w': .012, 'h': .002, **GOLD}; ST = dict(col='7d8086', wear=.7, rust=.06, dirt=.75)
    hd = head(f, 'middleage_darkskinned_male_diffuse.png', tone=(.92, .86, .84), browc='0d0907', brow='eyebrow009'); stubble(f, hd[0], '0a0706', .9); f.add(*hd); f.add(hair(f, 'short04', '0b0908', '1e1a18', light=1.4));
    mail = f.add(tunic(f, 'mail', lo=-.12, sleeve=1.05, off=.012, r=.066, it=4, a=.002, neck=False)); f.add(breeches(f, 'mail', to=1.2, off=.010, a=.003))
    cu = f.add(cuirass(f, 'steel', lo=.085, off=.030, trim=tr, r=.080, keel=.016, arm=-.02, over=[mail], **ST))
    f.add(gorget(f, 'steel', trim=tr, r=.070, h=.06, flare=.045, **ST))
    for S in 'LR':
        f.add(*pauldron(f, S, 'steel', 3, r=.110, out=.034, crest=.012, up=.0, flare=.010, wide=2.6, trim=tr, **ST)); f.add(*gauntlet(f, S, 'steel', trim={**tr, 'w': .006}, **ST)); f.add(bracer(f, S, 'steel', off=.020, trim=tr, **ST)); f.add(*cop(f, S, 'steel', 'fore', .056, .040, trim=tr, **ST)); f.add(gloves(f, S, 'leather', 1.88, .004, col='2a1d15'))
        f.add(greave(f, S, 'steel', trim=tr, **ST)); f.add(*cop(f, S, 'steel', 'shin', .068, .048, trim=tr, **ST)); f.add(*boots(f, S, 'leather', 1.55, .012, straps=0, col='2b1d14')); f.add(sabaton(f, S, 'steel', trim={**tr, 'w': .007}, **ST))
        f.add(f.shell(lambda m: np.minimum(f.leg(m, S, .30, .86), m.v[:, 2] - f.P['thigh' + S][2] + .02), 'steel', .030, .005, 12, trim=tr, **ST))
    fl = f.add(*faulds(f, [mail, cu], 'steel', y=.055, n=2, h=.05, trim=tr, **ST)); solid = [f.suit, mail, cu]
    BL = dict(col='c9c3b2', trim={'w': .016, 'col': '27407a', 'metal': 0, 'rough': .9, 'h': .0008}, hem=.35, dirt=.6, mott=.3)
    f.add(tabard(f, f.pieces[:], 'cloth', .115, .055, .60, out=.022, **BL)); 
    f.add(*belt(f, [mail, cu], 'leather', .070, .048, .018, col='3a2415', clasp='gold', cw=.07)); 
    f.add(cloak(f, [f.suit, cu] + [p for p in f.pieces if p.mat[0] == 'steel'], 'cloth', .17, 1.12, .28, col='1f3566', hem=.4, dirt=.7, trim={'w': .012, 'col': 'b8842f', 'metal': .4, 'rough': .5, 'h': .0008}))
    # the hour-glass of the Order on the breast
    c = f.P['chest'] + np.array([0, .02, 0]) * f.q; b = f.ring([cu], c, [0, 1, 0], .02, 'gold'); p, F = f.on(b, 0, .002); f.add(*[f.like(m, 'chest') for m in (disc(p, F, .052, .010, 'gold'), tube(p + (F @ (np.array([[-.026, .032, .016], [.026, .032, .016], [-.026, -.032, .016], [.026, -.032, .016], [-.026, .032, .016]]).T)).T, .0045, 'black', 6))])
    return f, dict(weapon='sword', off='shield')
ALL = dict(hero_paladin=paladin)
