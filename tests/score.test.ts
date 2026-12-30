import { describe, expect, it } from 'vitest';
import { DRUM, INST } from '../src/audio/inst';
import { BEARER, chordOf, MODES, parse, PLACES, semi, DAWN, SONG, type Place } from '../src/audio/score';

const pc = (n: number) => ((n % 12) + 12) % 12;
describe('the score', () => {
  for (const [id, p] of Object.entries(PLACES) as [string, Place][]) {
    it(`${id} is written correctly`, () => {
      for (const f of p.form) expect(p.sec[f], f).toBeTruthy();
      const sets = Object.entries(p.sec).map(([k, s]) => ({ k, s, parts: s.parts }));
      for (const { k, s, parts } of sets) {
        const ch = s.ch.split(' ').map(Number),
          mode = s.mode ?? p.mode;
        expect(ch.length, `${k} chords`).toBe(s.n);
        for (const q of parts) {
          expect(INST[q.i] ?? DRUM[q.i], q.i).toBeTruthy();
          if (!q.l) continue;
          const { notes, beats } = parse(q.l);
          expect(beats % p.beats, `${k} ${q.i} whole bars`).toBe(0);
          expect((s.n * p.beats) % beats, `${k} ${q.i} fits`).toBe(0);
          for (let rep = 0; rep < (s.n * p.beats) / beats; rep++)
            for (const n of notes) {
              const at = n.at + rep * beats,
                m = (q.o ?? 62) + semi(mode, n.deg) + n.acc;
              expect(m, `${k} ${q.i} in range`).toBeGreaterThanOrEqual(INST[q.i].lo - 3);
              expect(m).toBeLessThanOrEqual(INST[q.i].hi + 3);
              // whatever falls on the first beat has to belong to the harmony
              if (at % p.beats === 0)
                expect(
                  chordOf(mode, ch[at / p.beats]),
                  `${k} ${q.i} bar ${at / p.beats + 1}: degree ${n.deg}`,
                ).toContain(pc(semi(mode, n.deg) + n.acc));
            }
        }
      }
    });
  }
  it('only the Dawn reaches the last note', () => {
    const top = (l: string) => Math.max(...parse(l).notes.map(n => n.deg));
    expect(top(SONG)).toBe(9);
    expect(parse(DAWN).notes.some(n => n.deg === 10)).toBe(true);
  });
  it('bearers use real instruments and seven-note scales', () => {
    for (const b of Object.values(BEARER)) for (const q of b.parts) expect(INST[q.i] ?? DRUM[q.i]).toBeTruthy();
    for (const m of Object.values(MODES)) expect(m.length).toBe(7);
  });
});
