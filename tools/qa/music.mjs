import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const [, , out, ...ids] = process.argv;
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:5173/src/audio/score.ts');
for (const spec of ids) {
  const [id, k, T, over = ''] = spec.split(':');
  const r = await p.evaluate(
    async ([id, k, T, over]) => {
      const { Sound } = await import('/src/audio/sound.ts');
      const { samples } = await import('/src/audio/music.ts');
      const { make } = await import('/src/audio/make.ts');
      const s = new Sound({ music: 0.7, sound: 0.8 });
      s.kit.want = () => {};
      for (const q of [...samples(id), 'r:hall']) s.kit.put(q, make(q));
      const R = 44100,
        c = new OfflineAudioContext(2, R * T, R);
      s.wire(c);
      s.music.play(id, 0, over);
      let n = 0;
      const o = c.createBufferSource;
      c.createBufferSource = function () {
        n++;
        return o.call(this);
      };
      for (let t = 0; t < T; t += 0.1) s.music.tick(t, +k);
      const t0 = performance.now();
      const a = await c.startRendering();
      const ms = performance.now() - t0;
      const x = a.getChannelData(0),
        y = a.getChannelData(1),
        q = new Int16Array(x.length * 2);
      for (let i = 0; i < x.length; i++) {
        q[2 * i] = Math.max(-1, Math.min(1, x[i])) * 32767;
        q[2 * i + 1] = Math.max(-1, Math.min(1, y[i])) * 32767;
      }
      let str = '';
      const u = new Uint8Array(q.buffer);
      for (let i = 0; i < u.length; i += 32768) str += String.fromCharCode(...u.subarray(i, i + 32768));
      return { d: btoa(str), n, ms };
    },
    [id, k, +T, over],
  );
  const d = Buffer.from(r.d, 'base64'),
    h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + d.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(44100, 24);
  h.writeUInt32LE(176400, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(d.length, 40);
  writeFileSync(`${out}/${id}${over ? '_' + over : ''}_${k}.wav`, Buffer.concat([h, d]));
  console.log(id, over, k, 'notes', r.n, 'render', Math.round(r.ms), 'ms for', T, 's');
}
await b.close();
