"""Plays the cartridge from outside: reads the game's own memory by name, finds a way over the walkable ground, and presses buttons."""
import sys, os, re, struct, subprocess, tempfile, heapq, collections, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from emu import Emu
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); GCC = 'arm-none-eabi-'
UNIT = 'x y z hp maxhp dmg on def fig rank team group a an st t cd dead aggro dormant mod lvl spawn act stun slow owner seen busy pal invis'.split(); SAVE = 'cls lvl night xp gold attr pts skp rank slot phials phial_max quest met ways watch zone time deaths kills eq bag won seen'.split(); ITEM = 'fam tier rar lvl uniq st val base has'.split()
def layout():
    """Asks the compiler where everything is."""
    L = [('Unit', f) for f in UNIT] + [('Save', f) for f in SAVE] + [('Item', f) for f in ITEM]; src = '#include "game.h"\n#include <stddef.h>\nconst int tab[] = {' + ','.join(f'offsetof({t},{f}),sizeof((({t}*)0)->{f})' for t, f in L) + ',sizeof(Unit),sizeof(Save),sizeof(Item)};'
    with tempfile.TemporaryDirectory() as d:
        open(d + '/o.c', 'w').write(src); subprocess.check_call([GCC + 'gcc', '-mcpu=arm7tdmi', '-mthumb', '-I' + ROOT + '/src', '-c', d + '/o.c', '-o', d + '/o.o']); subprocess.check_call([GCC + 'objcopy', '-O', 'binary', '-j', '.rodata', d + '/o.o', d + '/o.bin']); b = open(d + '/o.bin', 'rb').read()
    v = struct.unpack(f'<{len(b) // 4}i', b)[-(len(L) * 2 + 3):]; o = {k: (v[i * 2], v[i * 2 + 1]) for i, k in enumerate(L)}; return o, v[-3], v[-2], v[-1]
SIGNED = {'x', 'y', 'z', 'hp', 'maxhp', 'dmg', 't', 'cd', 'stun', 'slow', 'busy', 'invis'}
class Rec(dict): __getattr__ = dict.__getitem__
class Game:
    def __init__(self, rom=ROOT + '/sungrave.gba', elf=ROOT + '/build/sungrave.elf', **k):
        self.e = Emu(rom, **k); self.sym = {p[2]: int(p[0], 16) for p in (l.split() for l in subprocess.check_output([GCC + 'nm', elf], text=True).splitlines()) if len(p) == 3}; self.o, self.nu, self.ns, self.ni = layout(); h = open(ROOT + '/build/ids.h').read(); self.ids = {}
        for body in re.findall(r'enum \{([^}]*)\}', h):
            for i, n in enumerate(body.split(',')): self.ids[n.strip()] = i
        self.log = []; self.shots = []; self.zcache = {}
    def rd(self, name, fmt='<i', off=0): a = self.sym[name] + off; n = struct.calcsize(fmt); v = struct.unpack(fmt, self.e.mem(a, n)); return v[0] if len(v) == 1 else v
    def rec(self, b, typ, names):
        r = Rec()
        for f in names: at, n = self.o[(typ, f)]; r[f] = int.from_bytes(b[at:at + n], 'little', signed=f in SIGNED) if f not in ('eq', 'bag', 'attr', 'rank', 'slot', 'quest', 'st_', 'val') and n in (1, 2, 4) else b[at:at + n]
        return r
    none = Rec(on=0, team=9, dead=1, seen=0, dormant=0)
    def units(self): b = self.e.mem(self.sym['U'], self.nu * 112); o = self.o[('Unit', 'on')][0]; return [self.rec(b[i * self.nu:(i + 1) * self.nu], 'Unit', UNIT) if b[i * self.nu + o] else self.none for i in range(112)]
    def hero(self): return self.rec(self.e.mem(self.sym['U'], self.nu), 'Unit', UNIT)
    def save(self):
        s = self.rec(self.e.mem(self.sym['S'], self.ns), 'Save', SAVE)
        for k in ('eq', 'bag'): s[k] = [self.rec(s[k][i:], 'Item', ITEM) for i in range(0, len(s[k]), self.ni)]
        return s
    def poke(self, name, fmt, v, off=0): self.e.poke(self.sym[name] + off, struct.pack(fmt, *v) if isinstance(v, tuple) else struct.pack(fmt, v))
    def poke_save(self, f, fmt, v, off=0): self.poke('S', fmt, v, self.o[('Save', f)][0] + off)
    def poke_unit(self, i, f, fmt, v): self.poke('U', fmt, v, i * self.nu + self.o[('Unit', f)][0])
    zone = property(lambda s: s.rd('zone_id')); mana = property(lambda s: s.rd('mana_')); ember = property(lambda s: s.rd('ember_'))
    def rom(self, addr, n): return self.e.rom[addr - 0x08000000:addr - 0x08000000 + n]
    def zinfo(self, z):
        """Walkable half metres, exits and objects of a place, straight from the cartridge."""
        if z in self.zcache: return self.zcache[z]
        q = self.sym['zones']; size = (self.sym['mons'] - q) // 6 if False else None; import ctypes
        class ZD(ctypes.LittleEndianStructure): _fields_ = [('name', ctypes.c_uint32), ('sub', ctypes.c_uint32), ('lvl', ctypes.c_uint8), ('w', ctypes.c_uint8), ('h', ctypes.c_uint8), ('dark', ctypes.c_uint8), ('music', ctypes.c_uint8), ('ox', ctypes.c_int16), ('oy', ctypes.c_int16), ('tw', ctypes.c_int16), ('th', ctypes.c_int16), ('til', ctypes.c_uint32), ('cel', ctypes.c_uint32), ('ovt', ctypes.c_uint32), ('ovi', ctypes.c_uint32), ('ovd', ctypes.c_uint32), ('pal', ctypes.c_uint32), ('walk', ctypes.c_uint32), ('shot', ctypes.c_uint32), ('sp', ctypes.c_uint32), ('ob', ctypes.c_uint32), ('ex', ctypes.c_uint32), ('nsp', ctypes.c_uint8), ('nob', ctypes.c_uint8), ('nex', ctypes.c_uint8), ('p', ctypes.c_int16 * 9)]
        d = ZD.from_buffer_copy(self.rom(q + z * ctypes.sizeof(ZD), ctypes.sizeof(ZD))); w, h = d.w * 4, d.h * 4; st = d.w // 2; b = self.rom(d.walk, st * h); walk = [[b[(x >> 3) + y * st] >> (x & 7) & 1 for x in range(w)] for y in range(h)]
        ex = [struct.unpack('<hhbB', self.rom(d.ex + i * 6, 6)) for i in range(d.nex)]; ob = [struct.unpack('<hhBB', self.rom(d.ob + i * 6, 6)) for i in range(d.nob)]
        r = Rec(w=w, h=h, walk=walk, ex=[(x / 256, y / 256, to) for x, y, to, _ in ex], ob=[(x / 256, y / 256, k, v) for x, y, k, v in ob], d=d); self.zcache[z] = r; return r
    def field(self, z, tx, ty, r=0.6):
        """Steps to a point from everywhere (quarter metres)."""
        Z = self.zinfo(z); D = [[9999] * Z.w for _ in range(Z.h)]; q = collections.deque()
        for y in range(max(0, int((ty - r) * 4)), min(Z.h, int((ty + r) * 4) + 1)):
            for x in range(max(0, int((tx - r) * 4)), min(Z.w, int((tx + r) * 4) + 1)):
                if Z.walk[y][x]: D[y][x] = 0; q.append((x, y))
        if not q and r < 4: return self.field(z, tx, ty, r + 0.6)
        shut = set() # doors that are not the one wanted
        for ex, ey, _ in Z.ex:
            if math.hypot(ex - tx, ey - ty) > 1.5: shut |= {(a, b) for a in range(int(ex * 4) - 5, int(ex * 4) + 6) for b in range(int(ey * 4) - 5, int(ey * 4) + 6) if math.hypot(a / 4 - ex, b / 4 - ey) < 1.2}
        while q:
            x, y = q.popleft(); n = D[y][x] + 1
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                a, b = x + dx, y + dy
                if 0 <= a < Z.w and 0 <= b < Z.h and Z.walk[b][a] and D[b][a] > n and (a, b) not in shut: D[b][a] = n; q.append((a, b))
        for _ in range(12): # somebody already standing in such a doorway has to be able to step out of it
            for x, y in shut:
                if 0 <= x < Z.w and 0 <= y < Z.h and Z.walk[y][x]:
                    n = min((D[b][a] for a, b in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)) if 0 <= a < Z.w and 0 <= b < Z.h), default=9999)
                    if n < 9999: D[y][x] = min(D[y][x], n + 9)
        return D
    DK = ['DOWN', 'DOWN RIGHT', 'RIGHT', 'UP RIGHT', 'UP', 'UP LEFT', 'LEFT', 'DOWN LEFT']
    @staticmethod
    def dirkeys(dx, dy): a = math.atan2(dx, dy) * 128 / math.pi; return Game.DK[round((a - 32) / 32) % 8]
    def follow(self, D, look=5):
        """Buttons that go downhill on a field, looking a metre or so ahead."""
        h = self.hero(); x, y = h.x / 4096, h.y / 4096; best = None
        for k in range(8):
            a = (32 + 32 * k) * math.pi / 128; dx, dy = math.sin(a), math.cos(a); ok = True; cx, cy = x, y; low = 9999
            for s in (.4, .8, *range(1, look + 1)):
                q, r = int((x + dx * s / 4) * 4), int((y + dy * s / 4) * 4)
                if not (0 <= r < len(D) and 0 <= q < len(D[0])) or D[r][q] == 9999: ok = s > 1; break
                low = min(low, D[r][q] + s * 0.05)
            if low < 9999 and (best is None or low < best[0]): best = (low, k)
        return self.DK[best[1]] if best else self.DK[self.e.frame // 20 % 8]
    def goto(self, tx, ty, near=1.0, limit=3600, z=None, fight=None):
        z0 = self.zone; D = self.field(z0, tx, ty); t = 0
        while t < limit:
            h = self.hero()
            if self.zone != z0: return 'zone'
            if math.hypot(h.x / 4096 - tx, h.y / 4096 - ty) < near: return 'there'
            if fight and fight(): t += 6; continue
            self.e.run(6, self.follow(D)); t += 6
        return 'late'
    def snap(self): self.shots.append(self.e.shot().copy())
    def sheet(self, path, w=3, scale=2):
        from PIL import Image; s = self.shots; h = (len(s) + w - 1) // w; o = Image.new('RGB', (244 * w, 164 * h), (60, 60, 70))
        for i, a in enumerate(s): o.paste(Image.fromarray(a), (i % w * 244, i // w * 164))
        o.resize((o.width * scale, o.height * scale), 0).save(path); self.shots = []
    def start(self, cls=0, skip=True):
        """From power-on to standing in Lanthorn as somebody new."""
        e = self.e; e.run(90); e.tap('START', 4, 50); e.tap('A', 4, 50)
        for _ in range(cls): e.tap('RIGHT', 4, 10)
        e.tap('A', 4, 60); e.tap('START', 4, 60); e.run(60)
class Bot(Game):
    """Someone who fights sensibly: strikes what is near, keeps skills going, drinks when hurt, backs off if it shoots."""
    ranged = property(lambda s: s.save().cls < 2); drinks = 0; steps = 0; low = 1.0
    def foes(self, h, us, r=6.0): return sorted((math.hypot(u.x - h.x, u.y - h.y) / 4096, i, u) for i, u in enumerate(us) if u.on and u.team == 1 and not u.dead and u.dormant != 1 and math.hypot(u.x - h.x, u.y - h.y) < r * 4096)
    def clear(self, h, u):
        Z = self.zinfo(self.zone); n = max(2, int(math.hypot(u.x - h.x, u.y - h.y) / 1024))
        for i in range(1, n):
            x, y = h.x + (u.x - h.x) * i / n, h.y + (u.y - h.y) * i / n
            if not Z.walk[int(y / 1024)][int(x / 1024)]: return False
        return True
    def doorward(self, h, x, y):
        """Would a step towards x, y go through a door? Nobody means to leave in the middle of a fight."""
        a, b = h.x / 4096, h.y / 4096; n = math.hypot(x - h.x, y - h.y) or 1; c, d = a + (x - h.x) / n, b + (y - h.y) / n
        return any(math.hypot(c - q[0], d - q[1]) < min(1.7, math.hypot(a - q[0], b - q[1])) for q in self.zinfo(self.zone).ex)
    def fight(self):
        e = self.e; us = self.units(); h = us[0]; self.steps += 1; f = h.hp / max(1, h.maxhp); self.low = min(self.low, f)
        if h.dead or h.hp <= 0: e.run(6); return True
        s = self.save()
        if f < 0.45 and s.phials and self.steps - self.drinks > 20: self.drinks = self.steps; e.run(2, 'L'); e.run(6); return True
        near = self.foes(h, us, 6.0 if self.ranged else 4.5)
        if not near: return False
        if self.ember >= 1000 and (len(near) >= 4 or f < .5): e.run(3, 'L R'); e.run(4); return True
        d, i, u = near[0]; k = self.dirkeys(u.x - h.x, u.y - h.y)
        if not self.clear(h, u): return self._approach(u)
        if self.ranged and d < 1.6 and self.steps % 5 < 3 and not self.doorward(h, 2 * h.x - u.x, 2 * h.y - u.y): back = self.dirkeys(h.x - u.x, h.y - u.y); e.run(6, back); return True
        if d < (5.5 if self.ranged else 1.7 if u.fig != 15 else 2.2):
            btn = 'A'
            if s.slot[0] < 4 and self.mana > 6 * 256 and self.steps % 3 == 0: btn = 'B'
            if s.slot[1] < 4 and self.mana > 12 * 256 and self.steps % 7 == 0: btn = 'R'
            e.run(2, k); e.run(10, btn); return True
        if self.doorward(h, u.x, u.y): return False
        e.run(6, k); return True
    def _approach(self, u): return False
MAIN = [1, 3, 0, 0, 3, 1]
class Player(Bot):
    """Plays the whole thing the way a person would: takes the work, goes there, dresses up, spends points through the real pages."""
    def fight(self):
        if self.rd('hero_dead'): self.dead(); return True
        return super().fight()
    busy_ = 0; seen_bag = -1; note = None; until = 0; say_ = print
    def tell(self, *a): s = self.save(); self.log.append((self.e.frame, *a)); self.say_(f'{self.e.frame / 3600:5.1f} min  lvl {s.lvl:2}  deaths {s.deaths}  low {self.low:.2f}  phials {s.phials}  gold {s.gold:5}  kills {s.kills:4} |', *a, flush=True); self.low = 1.0
    def upkeep(self):
        s = self.save(); e = self.e; n = sum(i.has for i in s.bag); q = (s.pts, s.skp, n)
        if (not s.pts and not s.skp and n == self.seen_bag) or self.foes(self.hero(), self.units(), 7) or self.rd('hero_dead'): return
        tab = 2 if s.skp else 1 if s.pts else 0; e.tap('START', 4, 50)
        if tab == 2:
            for want in ([1, 0, 2, 3] if s.lvl < 4 else [2, 1, 0, 3] if s.lvl < 6 else [3, 0, 2, 1]):
                s = self.save()
                if not s.skp: break
                if s.lvl < [1, 2, 4, 6][want]: continue
                for _ in range(2 if want == 0 else 1):
                    for _ in range(5):
                        if self.rd('sk_x') != want: e.tap('RIGHT', 3, 6)
                    if self.save().skp: e.tap('A', 3, 10); e.tap('A', 3, 10)
            if s.lvl >= 6 and s.rank[3]: # the big one goes on R
                for _ in range(5):
                    if self.rd('sk_x') != 3: e.tap('RIGHT', 3, 6)
                e.tap('A', 3, 10); k = 2 if self.save().skp else 1; [e.tap('DOWN', 3, 6) for _ in range(k)]; e.tap('A', 3, 10)
            e.tap('L', 4, 20); tab = 1
        if tab == 1:
            m = MAIN[self.save().cls]
            for _ in range(40):
                if not self.save().pts: break
                w = 2 if self.save().pts % 3 == 0 else m
                for _ in range(5):
                    if self.rd('hero_y') != w: e.tap('DOWN', 3, 6)
                e.tap('A', 3, 6)
            e.tap('L', 4, 20)
        for _ in range(12):
            b = self.rd('better', '<20B')
            if not any(b): break
            i = b.index(1); self.to_cell(i); e.tap('A', 3, 10)
        s = self.save()
        if sum(i.has for i in s.bag) > 15: # throw out the plain things
            for i in range(20):
                if s.bag[i].has and s.bag[i].rar < 2: self.to_cell(i); e.tap('SELECT', 3, 12); e.tap('DOWN', 3, 8); e.tap('A', 3, 12)
        self.seen_bag = sum(i.has for i in self.save().bag); e.tap('START', 4, 60); self.close()
    def close(self):
        """Backs out of whatever is still open: the clock of the game only runs out in the world."""
        for _ in range(4):
            t = self.save().time; self.e.run(12)
            if self.save().time != t or self.rd('hero_dead'): return
            self.e.tap('B', 4, 30)
    def to_cell(self, i):
        for _ in range(4):
            if self.rd('slot_y') == 1 + i // 10: break
            self.e.tap('DOWN', 3, 6)
        for _ in range(12):
            if self.rd('slot_x') == i % 10: break
            self.e.tap('RIGHT', 3, 6)
    def act_near(self, x, y, near=1.3, taps=1, wait=30):
        r = self.travel(x, y, near); h = self.hero(); self.e.run(2, self.dirkeys(x * 4096 - h.x, y * 4096 - h.y)); self.e.run(6); self.e.tap('A', 4, wait); return r
    def travel(self, tx, ty, near=1.0, limit=20000):
        """Walks there, fighting whatever is in the way and picking up what falls."""
        z0 = self.zone; D = self.field(z0, tx, ty); t0 = self.e.frame; stuck = 0; best = 1e9
        while self.e.frame - t0 < limit:
            if self.zone != z0: return 'zone'
            if self.rd('hero_dead'): self.dead(); return 'dead'
            h = self.hero()
            if math.hypot(h.x / 4096 - tx, h.y / 4096 - ty) < near: return 'there'
            if self.rd('talking', '<B'): self.e.tap('B', 4, 20)
            if self.fight(): continue
            if self.zone and self.e.frame % 3 == 0: self.upkeep()
            v = D[int(h.y / 1024)][int(h.x / 1024)]; stuck = 0 if v < best else stuck + 1; best = min(best, v); self.e.run(6, self.follow(D))
            if stuck > 25: self.e.run(16 + self.e.frame % 50, self.DK[self.e.frame // 7 % 8]); stuck = 0; best = 1e9
        return 'late'
    def dead(self):
        for _ in range(60):
            self.e.run(20); self.e.tap('A', 4, 10)
            if not self.rd('hero_dead') and self.zone == 0: break
        self.e.run(60); self.tell('died; up again in town')
        if not self.busy_: self.busy_ = 1; self.town_errands(); self.busy_ = 0
    def through(self, to):
        """Leaves by the door to a place."""
        z = self.zone
        for _ in range(6):
            x, y, _ = [q for q in self.zinfo(z).ex if q[2] == to][0]; r = self.travel(x, y, 0.8)
            if r == 'there':
                for k in range(12):
                    if self.zone != z: break
                    h = self.hero(); self.e.run(12, self.dirkeys(x * 4096 - h.x, y * 4096 - h.y))
            if self.zone == to: self.e.run(100); return True
            if r == 'dead': return False
            self.e.run(30)
        return False
    def person(self, who, extra=16):
        self.path_to(0); u = [u for u in self.units() if u.on and u.team == 2 and u.owner == who][0]; self.travel(u.x / 4096, u.y / 4096, 1.4); self.e.run(8); h = self.hero(); self.e.tap('A', 4, 30)
        for _ in range(extra):
            if not self.rd('talking', '<B'): break
            self.e.tap('A', 4, 16)
        self.e.run(20)
    def shrine(self, to):
        d = self.zinfo(self.zone).d; self.act_near(d.p[4] / 256, d.p[5] / 256, 1.6); self.e.run(30)
        W = [z for z in (0, 3, 5) if self.save().ways >> z & 1 and z != self.zone]
        if to is None or to not in W: [self.e.tap('B', 4, 20) for _ in range(2)]; return
        if not self.rd('talking', '<B'): self.e.tap('A', 4, 30)
        for _ in range(W.index(to)): self.e.tap('DOWN', 4, 10)
        self.e.tap('A', 4, 120)
    def path_to(self, z):
        HOP = [[0, 1, 1, 1, 1, 1], [0, 1, 2, 3, 3, 3], [1, 1, 2, 1, 1, 1], [1, 1, 1, 3, 4, 4], [3, 3, 3, 3, 4, 5], [4, 4, 4, 4, 4, 5]]
        for _ in range(40):
            if self.zone == z: return True
            if self.zone == 0 and self.save().ways & ~1 and z >= 3:
                best = 5 if z == 5 and self.save().ways >> 5 & 1 else 3 if self.save().ways >> 3 & 1 else None
                if best: self.shrine(best)
                if self.zone != 0: continue
            self.through(HOP[self.zone][z])
        return False
    def clear_out(self, limit=60000):
        z = self.zone; t0 = self.e.frame
        while self.e.frame - t0 < limit:
            if self.zone != z: return False
            h = self.hero(); L = [(math.hypot(u.x - h.x, u.y - h.y), u) for u in self.units() if u.on and u.team == 1 and not u.dead and u.spawn < 128]
            if not L: return True
            u = min(L, key=lambda q: q[0])[1]; r = self.travel(u.x / 4096, u.y / 4096, 1.5, 1500)
            if r == 'dead': return False
            if r == 'there' and not self.fight(): h = self.hero(); self.e.run(2, self.dirkeys(u.x - h.x, u.y - h.y)); self.e.run(10, 'A')
        return False
    def town_errands(self):
        if self.zone: return
        self.upkeep(); self.person(2)
    def whole(self):
        self.person(5); self.person(0); self.tell('took the work', list(self.save().quest)); self.person(0); 
        while self.save().quest[0] < 2: self.path_to(2); self.tell('in the barrow, left', sum(u.on and u.team == 1 and not u.dead for u in self.units())); self.clear_out()
        self.tell('barrow cleared'); self.path_to(0); self.person(5); self.town_errands(); self.tell('quests', list(self.save().quest))
        while self.save().quest[1] < 2:
            self.path_to(3)
            if self.zone == 3 and not self.save().ways >> 3 & 1: self.shrine(None); self.tell('churchyard shrine')
            b = [o for o in self.zinfo(3).ob if o[2] == 5][0]
            if self.zone == 3 and self.travel(b[0], b[1], 2.4) == 'there':
                self.upkeep(); self.e.tap('A', 4, 60); self.tell('bell rung'); t = self.e.frame
                while self.save().quest[1] < 2 and self.zone == 3 and not self.rd('hero_dead') and self.e.frame - t < 4000:
                    if not self.fight(): h = self.hero(); far = math.hypot(h.x / 4096 - b[0], h.y / 4096 - b[1]) > 4; self.e.run(6, self.dirkeys(b[0] * 4096 - h.x, b[1] * 4096 - h.y) if far else '')
                if self.rd('hero_dead'): self.dead()
        self.tell('bell done'); self.shrine(0); self.town_errands(); self.person(0); self.person(4); self.person(4); self.tell('quests', list(self.save().quest), 'watch', self.save().watch)
        while self.save().quest[2] < 2:
            self.path_to(5); self.tell('undercroft')
            if self.zone != 5: continue
            if not self.save().ways >> 5 & 1: self.shrine(None)
            a = self.zinfo(5).d.p; self.travel(a[6] / 256, a[7] / 256, 3.0); self.tell('at the arena, boss', self.rd('boss_u')); t = self.e.frame
            while self.save().quest[2] < 2 and self.zone == 5 and not self.rd('hero_dead') and self.e.frame - t < 15000:
                if not self.fight():
                    N = [u for u in self.units() if u.on and u.def_ == 9] if False else []; h = self.hero(); self.travel(a[6] / 256, a[7] / 256, 1.0, 240); self.sweep(); self.e.run(6)
            if self.rd('hero_dead'): self.tell('killed by her'); self.dead(); self.town_errands()
        self.tell('she is done'); self.e.run(200); self.shrine(0) if self.zone == 5 else 0
        if self.zone: self.path_to(0)
        self.tell('home', list(self.save().quest))
    def sweep(self):
        """Picks up what lies about."""
        n = self.sym['L']; h = self.hero(); b = self.e.mem(n, 24 * 56)
        for i in range(24):
            on, k = b[i * 56], b[i * 56 + 1]; x, y = struct.unpack_from('<ii', b, i * 56 + 4)
            if on and k != 2: self.travel(x / 4096, y / 4096, .5, 300)
