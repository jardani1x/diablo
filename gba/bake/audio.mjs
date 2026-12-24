// Plays the browser game's own music and sounds into files, for the handheld. node gba/bake/audio.mjs <outdir> [music|sfx] [place,...]
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = createRequire('/usr/lib/node_modules/')('playwright'); }
const [, , out, what = 'music', only] = process.argv; fs.mkdirSync(out, { recursive: true });
const wav = (d, rate, ch) => { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * ch * 2, 28); h.writeUInt16LE(ch * 2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); return Buffer.concat([h, d]); };
// place, how dangerous it sounds
const TRACKS = [['title', 0], ['town', 0], ['moor', 0.2], ['crypt', 0.2], ['boss', 1]].filter(t => !only || only.split(',').includes(t[0]));
if (what === 'music') {
  const one = async ([id, k]) => {
    const b = await pw.chromium.launch(); const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto('http://127.0.0.1:5173/src/audio/score.ts'); const t0 = Date.now();
    const r = await p.evaluate(async ([id, k]) => {
      const { Sound } = await import('/src/audio/sound.ts'); const { samples } = await import('/src/audio/music.ts'); const { make } = await import('/src/audio/make.ts'); const { PLACES } = await import('/src/audio/score.ts');
      const P = PLACES[id]; const spb = 60 / (P.bpm * (P.fight ? 1 + 0.12 * k : 1)); const T = P.form.reduce((a, f) => a + P.sec[f].n, 0) * P.beats * spb;
      const s = new Sound({ music: 0.7, sound: 0.8 }); s.kit.want = () => {}; for (const q of [...samples(id), 'r:hall']) s.kit.put(q, make(q));
      // two times round, keeping the second: its start already carries the echo of an ending
      const R = 36314, c = new OfflineAudioContext(1, Math.ceil(R * (0.6 + 2 * T)), R); s.wire(c); s.music.play(id, 0, ''); for (let t = 0; t < 2 * T + 0.5; t += 0.1) s.music.tick(t, k);
      const x = (await c.startRendering()).getChannelData(0); const a = Math.round((0.5 + T) * R), n = Math.floor(T * R); const q = new Int16Array(n); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(x[a + i])); for (let i = 0; i < n; i++) q[i] = Math.round((x[a + i] / m) * 32000);
      let str = ''; const u = new Uint8Array(q.buffer); for (let i = 0; i < u.length; i += 32768) str += String.fromCharCode(...u.subarray(i, i + 32768)); return { d: btoa(str), T, R };
    }, [id, k]); fs.writeFileSync(`${out}/m_${id}.wav`, wav(Buffer.from(r.d, 'base64'), r.R, 1)); console.log(id, r.T.toFixed(1) + 's of music', ((Date.now() - t0) / 1000).toFixed(0) + 's'); await b.close();
  };
  const q = [...TRACKS]; await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()); }));
}
void fileURLToPath;
