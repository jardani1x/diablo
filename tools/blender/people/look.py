"""python look.py <name> <out.png> [yaw] [zoom: body|head|bust]      one figure as Cycles sees it, clothed, for judging by eye."""

import sys, os, time

os.environ.setdefault('OMP_NUM_THREADS', '2')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, studio, stuff, importlib


def every(name):
    for mod in ('heroes', 'folk', 'foes'):
        try:
            M = importlib.import_module(mod)
        except ModuleNotFoundError:
            continue
        if name in M.ALL:
            return M.ALL[name]
    raise KeyError(name)


def put(f):
    mats = {}
    for i, m in enumerate(f.pieces):
        stuff.curve(m)
        k = stuff.key(m.mat)
        if k not in mats:
            mats[k] = stuff.build(m.mat)[0]
        studio.add(m, f'p{i}', mats[k])


if __name__ == '__main__':
    name, out = sys.argv[1:3]
    yaws = [float(x) for x in (sys.argv[3] if len(sys.argv) > 3 else '25').split(',')]
    zoom = sys.argv[4] if len(sys.argv) > 4 else 'body'
    t = time.time()
    f, meta = every(name)()
    print(
        name,
        'made',
        round(time.time() - t, 1),
        's',
        sum(len(m.f) for m in f.pieces),
        'triangles',
        len(f.pieces),
        'pieces',
        flush=True,
    )
    H = f.h.top if hasattr(f.h, 'top') else 1.9
    from PIL import Image

    ims = []
    for y in yaws:
        studio.clear()
        put(f)
        a = dict(
            body=dict(at=(0, 0, H * 0.5), dist=H * 2.55, w=620, h=900),
            head=dict(at=(0, 0, H * 0.92), dist=1.5, w=620, h=620, lens=70),
            bust=dict(at=(0, 0, H * 0.74), dist=2.3, w=620, h=700, lens=60),
        )[zoom]
        studio.shoot(f'{out}.{int(y)}.png', yaw=y, samples=20, **a)
        ims.append(Image.open(f'{out}.{int(y)}.png').convert('RGB'))
    W = Image.new('RGB', (sum(i.width for i in ims), ims[0].height))
    x = 0
    for i in ims:
        W.paste(i, (x, 0))
        x += i.width
    W.save(out)
    [os.remove(f'{out}.{int(y)}.png') for y in yaws]
    print('done', round(time.time() - t, 1))
