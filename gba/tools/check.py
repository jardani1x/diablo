"""Checks the cartridge by playing it. python3 gba/tools/check.py [quick] [seed]     (quick leaves out the six full playthroughs)
Needs the mGBA libretro core (Debian: libretro-mgba) and gba/build from the build that made the cartridge."""
import sys, os, re, time, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from play import *
NAMES = ['Amazon', 'Sorcerer', 'Barbarian', 'Paladin', 'Druid', 'Assassin']
def cartridge():
    r = open(ROOT + '/sungrave.gba', 'rb').read(); marks = [i for t in (b'EEPROM_V', b'SRAM_V', b'SRAM_F_V', b'FLASH_V', b'FLASH512_V', b'FLASH1M_V') for i in [m.start() for m in re.finditer(t, r)]]
    assert r[0xBD] == (-(sum(r[0xA0:0xBD]) + 0x19)) & 255 and r[0xB2] == 0x96, 'header'; assert len(r) <= 32 << 20, 'too big'
    assert len(marks) == 1 and marks[0] % 4 == 0 and r[marks[0]:marks[0] + 6] == b'SRAM_V', 'emulators would guess the wrong kind of save'
    return f'{len(r) / 1048576:.2f} MB, one save marker'
def words():
    """Everything that may appear in the notice strip fits it."""
    f = open(ROOT + '/build/font_small.bin', 'rb').read(); w = lambda s: sum(f[4 + ord(c) - 32] for c in s); src = open(ROOT + '/src/items.c').read(); bad = []; n = 0
    for m in re.finditer(r'say\(((?:[^()]|\([^()]*\))*?), INK', open(ROOT + '/src/world.c').read()):
        for t in re.findall(r'"([^"]+)"', m.group(1)): n += 1; bad += [t] if w(t) > 166 else []
    rows = [re.findall(r'"([^"]*)"', q) for q in re.findall(r'\{([^{}]*)\}', re.search(r'SD\[[^\]]*\] = \{(.*?)\n?\};', src, re.S).group(1))]; base = re.findall(r'"([^"]+)"', re.search(r'base_names\[\]\[5\] = \{(.*?)\n\};', open(ROOT + '/build/data.c').read(), re.S).group(1))
    for r in rows:
        for b in base: n += 1; t = f'{r[0]} {b}'; bad += [t] if w(t) > 164 else [] # a longer name loses its "of ..." there
    assert not bad, bad[:5]; return f'{n} lines'
def presses():
    """A press counts whatever the hero is in the middle of."""
    g = Player(); g.start(0); g.poke_save('rank', '<BBBB', (2, 2, 2, 2)); g.poke_save('slot', '<BB', (0, 1)); g.poke_save('attr', '<BBBB', (0, 0, 40, 60)); g.path_to(1); e = g.e; e.run(120); miss = [0, 0]
    life = lambda f: g.poke('life_f', '<i', int(g.hero().maxhp * f))
    for off in range(1, 30, 2):
        life(.4); g.poke('phial_cd', '<i', 0); g.poke_save('phials', '<B', 5); g.poke('ember_', '<i', 1000 if off % 4 == 1 else 0); e.run(off, 'A'); e.run(2, 'A L'); e.run(12, 'A'); miss[0] += g.save().phials != 4; e.run(100)
    for off in range(1, 30, 2):
        life(1); g.poke('mana_f', '<i', 200 * 256); e.run(off, 'A'); e.run(2, 'A B' if off % 4 == 1 else 'A R'); e.run(40, 'A'); miss[1] += g.rd('mana_f') > 199 * 256; e.run(60)
    g.poke('ember_', '<i', 1000); life(.5); g.poke_save('phials', '<B', 5); g.poke('phial_cd', '<i', 0); e.run(30, 'L'); e.run(20)
    assert miss == [0, 0], miss; assert g.ember == 0 and g.rd('dawn_t') > 0 and g.save().phials == 5, 'a long L should call the dawn and not drink'; return '30 presses in mid-swing, long L'
def doors():
    """Coming in by a door does not send anyone straight back out, and walking into one works."""
    g = Player(); g.start(2); g.path_to(2); assert g.zone == 2, 'could not get to the barrow'; e = g.e; e.run(10); h = g.hero(); x, y, _ = min(g.zinfo(2).ex, key=lambda q: math.hypot(q[0] * 4096 - h.x, q[1] * 4096 - h.y))
    e.run(20, g.dirkeys(x * 4096 - h.x, y * 4096 - h.y)); e.run(60); assert g.zone == 2, 'bounced'; g.travel(h.x / 4096 + 3, h.y / 4096, 1.5, 900); assert g.through(1) and g.zone == 1, 'could not leave'; return 'in, and out again on purpose'
def saves():
    g = Player(); g.start(4); e = g.e; e.run(100); g.poke_save('quest', '<BBB', (3, 3, 2)); g.poke_save('lvl', '<B', 9); g.poke_save('gold', '<I', 1234); g.poke_save('ways', '<B', 41); g.poke_save('watch', '<B', 1); e.tap('START', 4, 40); e.tap('START', 4, 60); r = e.sram(); a = g.save()
    def back(b): q = Player(sram=bytes(b)); q.e.run(90); q.e.tap('START', 4, 60); q.e.tap('A', 4, 160); return q.save()
    b = back(r); assert (b.cls, b.lvl, b.gold, bytes(b.quest), b.bag, b.eq) == (a.cls, a.lvl, a.gold, bytes(a.quest), a.bag, a.eq), 'not the same after the power went'
    lv = []
    for k in (0, 1): t = bytearray(r); t[k * 2048 + 64:k * 2048 + 128] = bytes(x ^ 0x5a for x in t[k * 2048 + 64:k * 2048 + 128]); s = back(t); assert s.cls == 4, 'a spoilt copy lost the hero'; lv.append(s.lvl)
    assert 9 in lv, lv
    g.person(0, 1)
    for _ in range(20): e.run(50); e.tap('A', 4, 50)
    s = g.save(); assert s.night == 1 and s.lvl == 9 and not any(s.quest), 'no second night'; return 'power cut, either copy spoilt, ending, second night'
def chart():
    """Ground lights up as it is walked over and stays lit, the glass comes and goes, and switching it off is remembered."""
    g = Player(); g.say_ = lambda *a, **k: None; g.start(0); g.path_to(1); e = g.e; e.run(300); lit = lambda: e.mem(g.sym['lit'], 1296); dark = lambda b: sum(q == 0 for q in b); a = lit(); assert g.rd('chart_have', '<B') and g.rd('chart_y') == 3, 'no glass on the moor'; assert 0 < 1296 - dark(a) < 300, 'the moor should be mostly dark at first'
    ex = [q for q in g.zinfo(1).ex if q[2] == 2][0]; g.travel(ex[0], ex[1], 6, 1500); e.run(120); b = lit(); assert dark(b) < dark(a) - 30, 'walking lit nothing'; assert not any(x and not y for x, y in zip(a, b)), 'ground went dark again'
    seen = g.save().seen[164:328]; assert all(bool(b[i]) == bool(seen[i >> 3] >> (i & 7) & 1) for i in range(1296)), 'the glass and the save disagree'
    e.tap('SELECT', 4, 60); e.tap('A', 4, 20); e.tap('B', 4, 60); e.run(60); assert not g.rd('opt_map', '<B') and not g.rd('chart_have', '<B'), 'did not switch off'
    q = Player(sram=bytes(e.sram())); q.e.run(90); q.e.tap('START', 4, 60); q.e.tap('A', 4, 300); assert not q.rd('opt_map', '<B') and q.save().lvl, 'forgot that it was off'
    g = Player(); g.start(0); up = 0 # a phone on which every single frame comes late must still get its map
    for _ in range(600): g.poke('dbg', '<I', g.rd('dbg', '<I', 4) + 1, 4); g.e.run(1); up += g.rd('chart_y') == 3
    assert up > 300, f'on a slow machine the glass showed for {up} frames of 600'; return f'{1296 - dark(a)} squares lit, then {1296 - dark(b)}; off stays off'
def skins():
    """The layouts for Delta: whole files, no two buttons under one finger, and nothing drawn over the upright picture."""
    import glob, itertools, json, re, zipfile
    F = sorted(glob.glob(ROOT + '/delta/*.deltaskin')); assert len(F) == 3, F
    for f in F:
        z = zipfile.ZipFile(f); assert z.testzip() is None; r = json.loads(z.read('info.json'))['representations']['iphone']['edgeToEdge']; k, r = next(iter(r.items())); W, H = r['mappingSize']['width'], r['mappingSize']['height']; box = [(i['frame']['x'], i['frame']['y'], i['frame']['x'] + i['frame']['width'], i['frame']['y'] + i['frame']['height']) for i in r['items']]
        assert not [1 for a, b in itertools.combinations(box, 2) if min(a[2], b[2]) > max(a[0], b[0]) and min(a[3], b[3]) > max(a[1], b[1])], f + ': two buttons share a place'; assert all(a[0] >= 0 and a[1] >= 0 and a[2] <= W and a[3] <= H and min(a[2] - a[0], a[3] - a[1]) >= 15 for a in box), f + ': off the edge'
        assert sorted(n for i in r['items'] for n in i['inputs']) == sorted(['a', 'b', 'l', 'start', 'select', 'menu', 'up', 'down', 'left', 'right'] + ['r'] * sum(i['inputs'] == ['r'] for i in r['items'])), f + ': a button is missing'
        if 'Full' in f: X, Y = W / 240, H / 160; assert not [a for a, i in zip(box, r['items']) if i['inputs'] in (['start'], ['select'], ['menu']) and a[2] > 173 * X and a[1] < 67 * Y], 'a button on top of the corner map'
        if k == 'portrait': o = r['screens'][0]['outputFrame']; assert min(a[1] for a in box) > o['y'] + o['height'] and abs(o['width'] / o['height'] - 1.5) < .001, 'over the picture'
        d = z.read(r['assets']['resizable']); at = int(re.findall(rb'startxref\s+(\d+)', d)[-1]); assert d[at:at + 4] == b'xref' or re.match(rb'\d+ 0 obj', d[at:at + 12]), f + ': no table where the drawing says it is'; assert len(re.findall(rb'[\r\n]endobj', d)) == d.count(b'endobj') , f + ': a crowded drawing'
    return ', '.join(os.path.basename(f)[:-10] for f in F)
def newcomer(a):
    """Walks at whatever is nearest holding A, never drinks, for the first minute and a half on the moor."""
    c, seed = a; g = Player(); e = g.e; e.run(41 * seed); g.start(c); g.path_to(1); f0 = e.frame
    while e.frame - f0 < 5400 and g.zone == 1 and not g.save().deaths:
        h = g.hero(); L = g.foes(h, g.units(), 40)
        if not L: break
        d, i, u = L[0]
        if d < (5 if c < 2 else 1.6): e.run(20, 'A')
        else: e.run(8, g.dirkeys(u.x - h.x, u.y - h.y))
    return g.save().deaths
class Done(Exception): pass
def play(a):
    c, seed = a; t = time.time(); g = Player(); g.say_ = lambda *a, **k: None; run0 = g.e.run; seen = [0, 0]
    def run(n=1, keys=''):
        if g.e.frame > 3600 * 25 or time.time() - t > 150: raise Done
        run0(n, keys)
        if g.zone and not g.rd('ban_t') and not g.rd('hero_dead', '<i'): seen[0] += 1; seen[1] += g.rd('chart_have', '<B')
    g.e.run(37 * seed); g.start(c); g.e.run(180); g.e.run = run
    try: g.whole(); ok = True
    except Done: ok = False
    s = g.save(); d = g.rd('dbg', '<12I'); return ok, f'{NAMES[c]:10} {"finished" if ok else "DID NOT FINISH"} in {g.e.frame / 3600:4.1f} min at level {s.lvl}, {s.deaths} deaths, {s.kills} laid to rest, {100 * d[1] / (d[1] + d[2]):.1f}% of frames late, corner map there {100 * seen[1] / max(1, seen[0]):.0f}% of the time'
if __name__ == '__main__':
    quick = 'quick' in sys.argv; seed = next((int(q) for q in sys.argv[1:] if q.isdigit()), 1); bad = 0; t0 = time.time()
    with cf.ProcessPoolExecutor(max(1, min(4, os.cpu_count() or 1))) as ex:
        T = {n.__name__: ex.submit(n) for n in (cartridge, words, presses, doors, saves, chart, skins)}; N = [ex.submit(newcomer, (c, q)) for c in range(2) for q in (2, 3, 4, 5)]; P = [] if quick else [ex.submit(play, (c, seed)) for c in range(6)]
        for n, f in T.items():
            try: print('ok  ', n + ':', f.result())
            except Exception as x: bad += 1; print('FAIL', n + ':', type(x).__name__, x)
        n = sum(bool(f.result()) for f in N); bad += n > 1; print('ok  ' if n <= 1 else 'FAIL', f'newcomers who never drink: {n} of {len(N)} died in their first minute and a half')
        for f in P: ok, s = f.result(); bad += not ok; print('ok  ' if ok else 'FAIL', s, flush=True)
    print(f'{bad} failed' if bad else 'all well', f'({time.time() - t0:.0f} s)'); sys.exit(bad > 0)
