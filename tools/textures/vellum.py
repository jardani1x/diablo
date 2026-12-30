"""Dark tooled leather for the pages of the interface. Tiles. Usage: python3 tools/textures/vellum.py"""

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

N = 512
r = np.random.default_rng(7)


def noise(s, seed=None):
    a = gaussian_filter(r.standard_normal((N, N)), s, mode='wrap')
    return a / a.std()


# cloudy staining, fine pores, and a few long creases
cloud = noise(60) * 0.6 + noise(22) * 0.35 + noise(7) * 0.15
pores = noise(1.1)
ridge = np.abs(noise(9))
crease = np.exp(-((ridge / 0.045) ** 2)) * (noise(40) > 0.15)
crease = gaussian_filter(crease, 0.7, mode='wrap')
h = pores * 0.5 + noise(2.6) * 0.6 - crease * 2.2
gx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
gy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
light = np.clip(0.5 - gx * 0.10 - gy * 0.14, 0, 1)
v = 0.62 + cloud * 0.085 + (light - 0.5) * 0.55 - crease * 0.10
base = np.array([33, 25, 21], float)
warm = np.array([44, 31, 22], float)
k = np.clip(cloud * 0.35 + 0.35, 0, 1)[..., None]
im = (base * (1 - k) + warm * k) * v[..., None]
Image.fromarray(np.clip(im, 0, 255).astype('uint8')).save('public/ui/vellum.webp', quality=78, method=6)
print('vellum', im.mean((0, 1)).round(1))
