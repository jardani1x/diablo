/** Write sounds to WAV files so they can be looked at (tools/qa/spectra.py) or listened to: npx tsx tools/qa/wav.ts <outdir> [regex] */
import { mkdirSync, writeFileSync } from 'node:fs';
import { NAMES, TAKES, render } from '../../src/audio/bank';
import { SR, type Clip } from '../../src/audio/dsp';

export function wav(c: Clip, rate = SR): Buffer {
  const n = c[0].length,
    ch = c.length,
    b = Buffer.alloc(44 + n * ch * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * ch * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(ch, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * ch * 2, 28);
  b.writeUInt16LE(ch * 2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * ch * 2, 40);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < ch; k++)
      b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, c[k][i])) * 32767), 44 + (i * ch + k) * 2);
  return b;
}
if (process.argv[1].endsWith('wav.ts')) {
  const [, , out, re = '.'] = process.argv;
  mkdirSync(out, { recursive: true });
  for (const k of NAMES.filter(n => new RegExp(re).test(n)))
    for (let i = 0; i < TAKES[k]; i++) writeFileSync(`${out}/${k}.${i}.wav`, wav(render(k, i)));
}
