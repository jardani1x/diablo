"""Dress everybody named and say what fails, without drawing anything. python check.py [name ...]"""

import sys, traceback, importlib, warnings

warnings.filterwarnings('ignore')
A = {}
[A.update(importlib.import_module(m).ALL) for m in ('heroes', 'folk', 'foes')]
for n in sys.argv[1:] or A:
    try:
        f, m = A[n]()
        print('ok ', n, sum(len(p.f) for p in f.pieces), 'triangles', len(f.pieces), 'pieces', m)
    except Exception as e:
        t = traceback.extract_tb(e.__traceback__)
        print(
            'BAD',
            n,
            type(e).__name__,
            str(e)[:160],
            [f'{x.filename.split("/")[-1]}:{x.lineno}' for x in t][-4:],
            (t[-1].line or '')[:200],
        )
