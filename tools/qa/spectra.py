"""Spectrograms on one sheet, with the numbers that matter: python3 tools/qa/spectra.py out.png a.wav b.wav …"""

import sys, wave, numpy as np
from PIL import Image, ImageDraw, ImageFont


def load(p):
    w = wave.open(p)
    n = w.getnframes()
    c = w.getnchannels()
    r = w.getframerate()
    a = np.frombuffer(w.readframes(n), '<i2').astype(np.float32).reshape(-1, c) / 32768
    return a, r


def spec(x, r, W, H, fmax=15000, fmin=40):
    N = 1024 if len(x) > 6000 else 512
    hop = max(1, len(x) // W)
    x = np.pad(x, (N // 2, N))
    win = np.hanning(N)
    cols = []
    for i in range(0, len(x) - N, hop):
        cols.append(np.abs(np.fft.rfft(x[i : i + N] * win)) / (N / 4))
    S = np.array(cols).T
    f = np.geomspace(fmin, min(fmax, r * 0.5 - 1), H)
    k = f / r * N
    a = np.floor(k).astype(int)
    t = (k - a)[:, None]
    S = S[a] * (1 - t) + S[np.minimum(a + 1, S.shape[0] - 1)] * t
    d = 20 * np.log10(S + 1e-7)
    return d[::-1]


def col(d, lo=-92, hi=-18):
    v = np.clip((d - lo) / (hi - lo), 0, 1)
    return np.stack(
        [
            np.clip(v * 2.2, 0, 1),
            np.clip(v * 2 - 0.55, 0, 1),
            np.clip(np.sin(v * 3.1) * 0.55 + (v > 0.85) * (v - 0.85) * 5, 0, 1),
        ],
        -1,
    )


def main():
    out, files = sys.argv[1], sys.argv[2:]
    cols = int(__import__('os').environ.get('COLS', 6))
    W, H, T = 250, 150, 30
    rows = (len(files) + cols - 1) // cols
    im = Image.new('RGB', (cols * (W + 6), rows * (H + T + 6)), (18, 18, 20))
    dr = ImageDraw.Draw(im)
    f = ImageFont.load_default()
    for n, p in enumerate(files):
        a, r = load(p)
        m = a.mean(1)
        x0, y0 = (n % cols) * (W + 6), (n // cols) * (H + T + 6)
        s = Image.fromarray((col(spec(m, r, W, H)) * 255).astype(np.uint8)).resize((W, H))
        im.paste(s, (x0, y0 + T))
        F = np.abs(np.fft.rfft(m)) ** 2
        q = np.fft.rfftfreq(len(m), 1 / r)
        cen = (F * q).sum() / (F.sum() + 1e-12)
        rms = np.sqrt((m**2).mean())
        dr.text((x0 + 3, y0 + 2), f'{p.split("/")[-1][:-4]}  {len(m) / r:.2f}s', fill=(235, 220, 190), font=f)
        dr.text(
            (x0 + 3, y0 + 15),
            f'pk {np.abs(a).max():.2f} rms {20 * np.log10(rms + 1e-9):.0f} cen {cen:.0f}',
            fill=(150, 150, 150),
            font=f,
        )
        for hz in (100, 1000, 10000):
            y = y0 + T + int(H * (1 - np.log(hz / 40) / np.log(15000 / 40)))
            dr.line([(x0, y), (x0 + 5, y)], fill=(255, 255, 255))
    im.save(out)


main()
