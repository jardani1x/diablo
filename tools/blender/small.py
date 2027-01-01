"""Half-size copies of the pictures for phones: a third of the download, and no difference to see on a small screen."""

import os, sys
import numpy as np
from PIL import Image

T = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/tex')
os.makedirs(T + '/s', exist_ok=True)
for f in sorted(os.listdir(T)):
    if not f.endswith('.webp') or f in ('sprites.webp', 'env.webp') or (sys.argv[1:] and f[:-5] not in sys.argv[1:]):
        continue
    im = Image.open(f'{T}/{f}').convert('RGBA')
    a = np.asarray(im).astype(np.float32)
    h, w = a.shape[0] // 2, a.shape[1] // 2
    # each channel by itself: the fourth is height or shade, not transparency (but on the sprigs it is, and there it weighs the colour)
    q = a.reshape(h, 2, w, 2, 4)
    if f == 'sprigs.webp':
        k = q[..., 3:] + 1
        o = np.concatenate([(q[..., :3] * k).sum((1, 3)) / k.sum((1, 3)), q[..., 3:].mean((1, 3))], -1)
    else:
        o = q.mean((1, 3))
    if f.endswith('_n.webp') and f != 'stuff_n.webp':
        n = o[..., :2] / 127.5 - 1
        o[..., :2] = (np.clip(n * 1.15, -1, 1) + 1) * 127.5  # averaging flattens the slopes a little
    Image.fromarray((o + 0.5).clip(0, 255).astype(np.uint8), 'RGBA').save(
        f'{T}/s/{f}', quality=80, method=6, exact=True, alpha_quality=80
    )
