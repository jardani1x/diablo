"""Runs the cartridge in mGBA without a window: press buttons, look at the picture, listen, read memory."""
import ctypes as C, numpy as np, wave
CORE = '/usr/lib/x86_64-linux-gnu/libretro/mgba_libretro.so'
KEYS = {'B': 0, 'SELECT': 2, 'START': 3, 'UP': 4, 'DOWN': 5, 'LEFT': 6, 'RIGHT': 7, 'A': 8, 'L': 10, 'R': 11}
class Info(C.Structure): _fields_ = [('path', C.c_char_p), ('data', C.c_void_p), ('size', C.c_size_t), ('meta', C.c_char_p)]
ENV = C.CFUNCTYPE(C.c_bool, C.c_uint, C.c_void_p); VID = C.CFUNCTYPE(None, C.c_void_p, C.c_uint, C.c_uint, C.c_size_t); AU = C.CFUNCTYPE(None, C.c_int16, C.c_int16); AUB = C.CFUNCTYPE(C.c_size_t, C.c_void_p, C.c_size_t); POLL = C.CFUNCTYPE(None); INP = C.CFUNCTYPE(C.c_int16, C.c_uint, C.c_uint, C.c_uint, C.c_uint)
class Desc(C.Structure): _fields_ = [('flags', C.c_uint64), ('ptr', C.c_void_p), ('offset', C.c_size_t), ('start', C.c_size_t), ('select', C.c_size_t), ('disconnect', C.c_size_t), ('len', C.c_size_t), ('space', C.c_char_p)]
class Map(C.Structure): _fields_ = [('d', C.POINTER(Desc)), ('n', C.c_uint)]
class Emu:
    def __init__(self, rom, core=CORE, sram=None):
        # every machine needs its own copy of the core, because the core keeps its state in globals
        import tempfile, shutil, os
        t = tempfile.NamedTemporaryFile(suffix='.so', delete=False); t.close(); shutil.copy(core, t.name); self.l = l = C.CDLL(t.name); os.unlink(t.name)
        self.keys = set(); self.want = False; self.img = None; self.rec = None; self.fmt = 0; self.frame = 0; self.maps = {}; self._dir = C.c_char_p(tempfile.gettempdir().encode())
        def env(cmd, data):
            cmd &= 0xffff
            if cmd == 10: self.fmt = C.cast(data, C.POINTER(C.c_int))[0]; return True
            if cmd in (9, 31): C.cast(data, C.POINTER(C.c_char_p))[0] = self._dir.value; return True
            if cmd == 36:
                m = C.cast(data, C.POINTER(Map))[0]; self.maps = {m.d[i].start: (m.d[i].ptr + m.d[i].offset, m.d[i].len) for i in range(m.n) if m.d[i].ptr}; return True
            return False
        def vid(d, w, h, p):
            if self.want and d:
                if self.fmt == 1: a = np.frombuffer(C.string_at(d, p * h), np.uint8).reshape(h, p)[:, :w * 4].reshape(h, w, 4)[:, :, 2::-1].copy()
                else: v = np.frombuffer(C.string_at(d, p * h), np.uint16).reshape(h, p // 2)[:, :w]; a = (np.stack([v >> 11, (v >> 5 & 63) >> 1, v & 31], 2) * 255 // 31).astype(np.uint8)
                self.img = a
        def aub(d, n):
            if self.rec is not None: self.rec.append(C.string_at(d, n * 4))
            return n
        def inp(port, dev, idx, i): return 1 if port == 0 and i in self.keys else 0
        self._cb = [ENV(env), VID(vid), AU(lambda a, b: None), AUB(aub), POLL(lambda: None), INP(inp)]
        for n, c in zip(['environment', 'video_refresh', 'audio_sample', 'audio_sample_batch', 'input_poll', 'input_state'], self._cb): getattr(l, 'retro_set_' + n)(c)
        l.retro_get_memory_data.restype = C.c_void_p; l.retro_get_memory_size.restype = C.c_size_t; l.retro_load_game.restype = C.c_bool; l.retro_serialize_size.restype = C.c_size_t
        l.retro_init(); self.rom = open(rom, 'rb').read(); self._buf = C.create_string_buffer(self.rom, len(self.rom)); i = Info(rom.encode(), C.cast(self._buf, C.c_void_p), len(self.rom), None)
        assert l.retro_load_game(C.byref(i)), 'the emulator refused the cartridge'
        if sram is not None: self.set_sram(sram)
    def run(self, n=1, keys=''):
        self.keys = {KEYS[k] for k in keys.upper().split()} if isinstance(keys, str) else keys
        for _ in range(n): self.l.retro_run(); self.frame += 1
    def tap(self, k, hold=4, after=8): self.run(hold, k); self.run(after)
    def shot(self, path=None, scale=1):
        self.want = True; self.l.retro_run(); self.frame += 1; self.want = False
        if path:
            from PIL import Image
            im = Image.fromarray(self.img); im.resize((im.width * scale, im.height * scale), 0).save(path)
        return self.img
    def mem(self, addr, n):
        """Working memory: 0x02000000 up (slow) or 0x03000000 up (fast)."""
        return C.string_at(self._at(addr), n)
    def _at(self, addr): p, n = self.maps[addr & 0xff000000]; assert (addr & 0xffffff) < n; return p + (addr & 0xffffff)
    def poke(self, addr, b): C.memmove(self._at(addr), bytes(b), len(b))
    def sram(self): p = self.l.retro_get_memory_data(0); n = self.l.retro_get_memory_size(0); return C.string_at(p, n) if p and n else b''
    def set_sram(self, b): p = self.l.retro_get_memory_data(0); n = self.l.retro_get_memory_size(0); C.memmove(p, bytes(b[:n]), min(n, len(b)))
    def save(self): n = self.l.retro_serialize_size(); b = C.create_string_buffer(n); self.l.retro_serialize(b, C.c_size_t(n)); return b
    def load(self, b): self.l.retro_unserialize(b, C.c_size_t(len(b)))
    def record(self): self.rec = []
    def wav(self, path, rate=32768):
        w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(rate); w.writeframes(b''.join(self.rec)); w.close(); self.rec = None
