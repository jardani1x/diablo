"""Music to 4-bit and sound effects to 8-bit, both at 18157 a second. python3 packaudio.py <audiodir> <outdir>"""
import sys, wave, subprocess, os, json, struct, numpy as np
from scipy.signal import resample_poly, firwin, filtfilt, butter, sosfilt
src, out = sys.argv[1:3]; R = 18157; here = os.path.dirname(os.path.abspath(__file__)); subprocess.run(['gcc', '-O2', '-o', out + '/adpcm', here + '/adpcm.c', '-lm'], check=True)
jobs = []
for m in ['title', 'town', 'moor', 'crypt', 'boss']:
    w = wave.open(f'{src}/m_{m}.wav'); x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64); n = len(x) // 4 * 4; x = x[:n]
    # a loop, so filter it as one; phones and handhelds have no bass to speak of, so rumble is trimmed and the level raised gently
    X = np.fft.rfft(x); f = np.fft.rfftfreq(n, 1 / 36314); X *= 1 / (1 + (55 / np.maximum(f, 1e-6)) ** 4) ** .5; X *= 1 + 0.45 / (1 + (3200 / np.maximum(f, 1e-6)) ** 2); X[f > 8700] = 0; y = np.fft.irfft(X, n)[::2] * 1.0
    y /= np.percentile(np.abs(y), 99.7); y = np.tanh(y * 0.95) * 30000; y.astype(np.int16).tofile(f'{out}/m_{m}.raw'); jobs.append(subprocess.Popen([out + '/adpcm', f'{out}/m_{m}.raw', f'{out}/m_{m}.bin']))
for j in jobs: j.wait()
lst = json.load(open(here + '/../bake/sfx.json')); names = []; heads = b''; data = b''; off = 0
for k, n in lst:
    first = len(names)
    for i in range(n):
        p = f'{src}/sfx/{k}.{i}.f32'
        if not os.path.exists(p): break
        x = np.fromfile(p, np.float32).astype(np.float64); y = resample_poly(x, R, 32000, window=('kaiser', 6)); pk = np.abs(y).max(); e = np.sqrt(np.convolve(y * y, np.ones(400) / 400, 'same')); loud = np.where(e > pk * 0.012)[0]; y = y[:min(loud[-1] + 200, R * 5)]; fade = min(600, len(y) // 3); y[-fade:] *= np.linspace(1, 0, fade)
        rms = np.sqrt(np.mean(np.sort(e)[-max(1, len(e) // 6):] ** 2)); y = y / pk; y = np.tanh(y * 1.35) / np.tanh(1.35); q = np.round(y * 126).astype(np.int8); q = np.concatenate([q, np.zeros(-len(q) % 4 + 4, np.int8)]); vol = int(np.clip(round(64 * (pk / 0.35) ** 0.5), 14, 64)); names.append((k, i, vol)); heads += struct.pack('<IIHH', off, len(q) - 4, vol, 0); data += q.tobytes(); off += len(q)
open(out + '/sfx.bin', 'wb').write(data); open(out + '/sfx.tab', 'wb').write(heads)
with open(out + '/sfx.h', 'w') as f:
    f.write('#pragma once\nenum { ' + ', '.join(f'S_{k.upper()}' for k, i, v in names if i == 0) + ', S_N };\n'); g = {}
    for j, (k, i, v) in enumerate(names): g.setdefault(k, [j, 0]); g[k][1] += 1
    f.write('static const u8 sfx_first[S_N][2] = {' + ','.join(f'{{{a},{b}}}' for a, b in g.values()) + '};\n')
print(len(names), 'sounds,', f'{len(data) / 1048576:.2f} MB; loudness', sorted({v for _, _, v in names}))
