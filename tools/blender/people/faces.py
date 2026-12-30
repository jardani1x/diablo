"""Portraits of the people themselves, for the conversations and the class page.
python faces.py <folder> <name>...        writes <folder>/<name>.png, twice the size it is needed, with nothing behind
python faces.py <folder> --sheet          puts every picture in the folder on public/ui/faces.webp, over the one that is there"""

import sys, os, json, math

os.environ.setdefault('OMP_NUM_THREADS', '1')
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.join(HERE, '../../..')
# how much of a figure fits in the picture (metres, half its height), how far under the eyes its middle is, and which way it is turned
FRAME = dict(
    npc_thimblerig=(0.33, -0.04, 24),
    npc_agnes=(0.29, 0.07, 22),
    npc_dunstan=(0.29, 0.06, 26),
    boss_marrow=(0.50, 0.05, 20),
    boss_cantor=(0.52, 0.02, 20),
    boss_aurel=(0.44, 0.04, 22),
    boss_sexton=(0.46, 0.03, 22),
    hero_druid=(0.33, 0.03, 24),
    hero_barbarian=(0.34, 0.06, 26),
    hero_paladin=(0.32, 0.08, 26),
)


def grade(im):
    """From a clean studio to a room with one candle in it: less colour, deeper shade, light on the face and dark below."""
    import numpy as np

    a = np.asarray(im).astype(np.float32) / 255
    c, al = a[..., :3], a[..., 3:]
    h, w = c.shape[:2]
    l = (c @ [0.3, 0.59, 0.11])[..., None]
    c = l + (c - l) * 0.80
    c = c**1.16 * 1.04
    y, x = np.mgrid[0:h, 0:w]
    y, x = y / h, x / w
    fall = 1 - 0.62 * np.clip((y - 0.46) / 0.54, 0, 1) ** 1.1 - 0.18 * np.clip((x - 0.55) / 0.45, 0, 1)
    c = c * fall[..., None]
    c = c * (1 + (1 - np.clip(l * 2.2, 0, 1)) * np.array([0.02, -0.01, -0.05]))
    g = np.random.default_rng(5).normal(0, 0.013, (h, w, 1))
    c = c + g * (0.4 + l)
    from PIL import Image

    return Image.fromarray((np.concatenate([np.clip(c, 0, 1), al], 2) * 255 + 0.5).astype(np.uint8), 'RGBA')


def sheet(d):
    from PIL import Image

    j = json.load(open(ROOT + '/src/ui/faces.json'))
    W = Image.open(ROOT + '/public/ui/faces.webp').convert('RGBA')
    n = 0
    for k, (x, y, w, h) in j['map'].items():
        if os.path.exists(f'{d}/{k}.png'):
            W.paste(grade(Image.open(f'{d}/{k}.png').convert('RGBA').resize((w, h), Image.LANCZOS)), (x, y))
            n += 1
    W.save(ROOT + '/public/ui/faces.webp', quality=90, method=6)
    print(n, 'portraits')


def one(name, d):
    import bpy, studio
    from look import every, put
    from mathutils import Vector
    import wear

    wear.FINE[0] = 5.0
    f, meta = every(name)()
    s = studio.clear()
    put(f)
    half, dy, turn = FRAME.get(name, (0.27, 0.055, 24))
    e = (f.h.at('eye.L') + f.h.at('eye.R')) / 2
    at = Vector((0, -e[2] + 0.06, e[1] - dy))
    s.render.threads_mode = 'FIXED'
    s.render.threads = 1
    s.render.film_transparent = True
    b = bpy.data.worlds.new('w')
    s.world = b
    b.use_nodes = True
    q = b.node_tree.nodes['Background'].inputs
    q[0].default_value = (0.30, 0.36, 0.50, 1)
    q[1].default_value = 0.10
    k = (half / 0.27) ** 2
    L = lambda loc, e_, c, z: studio.light('AREA', at + Vector(loc), e_ * k, c, z * half / 0.27, at)
    L((-1.1, -1.5, 1.0), 62, (1, 0.80, 0.58), 0.45)
    L((1.3, 0.9, 0.9), 95, (0.50, 0.66, 1), 0.5)
    L((-1.3, 1.0, 0.5), 40, (1, 0.60, 0.30), 0.5)
    L((1.2, -1.5, -0.3), 7, (0.75, 0.82, 1), 1.0)
    c = bpy.data.cameras.new('c')
    c.lens = 85
    c.sensor_fit = 'VERTICAL'
    c.sensor_height = 24
    o = bpy.data.objects.new('c', c)
    a, p = math.radians(turn), math.radians(3)
    D = half / (12 / 85)
    o.location = at + Vector((math.sin(a) * math.cos(p), -math.cos(a) * math.cos(p), math.sin(p))) * D
    o.rotation_euler = (at - o.location).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(o)
    s.camera = o
    s.cycles.samples = int(os.environ.get('SPP', 64))
    w = int(os.environ.get('PX', 495))
    s.render.resolution_x, s.render.resolution_y = w, w * 6 // 5
    s.render.image_settings.color_mode = 'RGBA'
    s.render.filepath = os.path.abspath(f'{d}/{name}.png')
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    d = sys.argv[1]
    os.makedirs(d, exist_ok=True)
    [sheet(d)] if sys.argv[2] == '--sheet' else [one(n, d) for n in sys.argv[2:]]
