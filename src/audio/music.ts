import { Rng } from '../core/rng';
import { DRUM, INST, instNotes, nearest } from './inst';
import type { Kit } from './kit';
import { BEARER, chordOf, Mode, Note, parse, Part, Place, PLACES, Section, semi } from './score';

const LOOK = 0.4;
const swell = (k: number, at: number) => Math.max(0, Math.min(1, (k - at) / 0.14));
interface Line {
  notes: Note[];
  beats: number;
}
const lines = new Map<string, Line>();
const line = (l: string) => lines.get(l) ?? (lines.set(l, parse(l)), lines.get(l)!);

/** Which samples a place needs, so that they can be made before it is entered. */
export function samples(id: string): string[] {
  const p = PLACES[id];
  const out = new Set<string>();
  const parts = [
    ...Object.values(p.sec).flatMap(s => s.parts.map(q => [q, s] as const)),
    ...(p.fight ?? []).map(q => [q, null] as const),
  ];
  if (id === 'boss') for (const b of Object.values(BEARER)) parts.push(...b.parts.map(q => [q, null] as const));
  for (const [q, s] of parts) {
    if (DRUM[q.i]) {
      for (let i = 0; i < DRUM[q.i].n; i++) out.add(`d:${q.i}:${i}`);
      continue;
    }
    const mode = s?.mode ?? p.mode,
      o = q.o ?? 62;
    const add = (m: number) => out.add(`i:${q.i}:${nearest(q.i, m)}`);
    if (q.l) for (const n of line(q.l).notes) add(o + semi(mode, n.deg) + n.acc);
    if (q.pad) for (const m of instNotes(q.i)) if (m >= q.pad[1] - 3 && m <= q.pad[2] + 3) add(m);
    for (const d of [...(q.ped ?? []), ...(q.s?.[1] ?? [])]) add(o + semi(mode, d));
    if (q.a)
      for (const c of new Set(s ? s.ch.split(' ').map(Number) : [1, 2, 4, 5]))
        for (const a of q.a)
          for (const t of a.split(' ')) if (t !== '.') add(o + semi(mode, c) + chordStep(mode, c, +t));
  }
  return [...out];
}
/** A step of a broken chord, in semitones above its root. */
const chordStep = (mode: Mode, root: number, d: number) => semi(mode, root + d - 1) - semi(mode, root);

/** One place's music, playing. */
class Run {
  place: Place;
  next: number;
  private bus: GainNode;
  private wet: GainNode;
  private strips = new Map<string, { in: AudioNode }>();
  private sec!: Section;
  private name = '';
  private beat = 0;
  private turn = -1;
  private skip = new Set<Part>();
  private pads = new Map<Part, number[]>();
  private pat = new Map<Part, string[]>();
  private jump = '';
  gone = Infinity;

  constructor(
    private ctx: BaseAudioContext,
    private kit: Kit,
    dry: AudioNode,
    hall: AudioNode,
    public id: string,
    at: number,
    private r: Rng,
    public over = '',
  ) {
    const b = BEARER[over];
    this.place = b
      ? { ...PLACES[id], bpm: b.bpm ?? PLACES[id].bpm, mode: b.mode ?? PLACES[id].mode, fight: b.parts }
      : PLACES[id];
    this.next = at;
    this.bus = ctx.createGain();
    this.wet = ctx.createGain();
    this.bus.connect(dry);
    this.wet.connect(hall);
    this.level(1, at, 0.4, 0);
    kit.want(samples(id), true);
    this.enter();
  }
  level(v: number, t: number, sec: number, from?: number) {
    for (const g of [this.bus.gain, this.wet.gain]) {
      g.cancelScheduledValues(t);
      if (from !== undefined) g.setValueAtTime(from, t);
      g.setTargetAtTime(v * this.place.vol, t, sec / 3);
    }
  }
  stop(t: number, sec: number) {
    this.level(0, t, sec);
    this.gone = t + sec * 2;
  }
  free() {
    this.bus.disconnect();
    this.wet.disconnect();
  }
  /** Go to a named section at the next beat and stay there. */
  goto(name: string) {
    this.jump = name;
  }
  private enter() {
    this.turn = (this.turn + 1) % this.place.form.length;
    this.name = this.jump || this.place.form[this.turn];
    this.sec = this.place.sec[this.name];
    this.beat = 0;
    this.skip = new Set(this.sec.parts.filter(p => p.p !== undefined && !this.r.chance(p.p)));
  }
  private strip(p: Part) {
    const key = p.i + (p.pan ?? 0);
    let s = this.strips.get(key);
    if (!s) {
      const g = this.ctx.createGain(),
        w = this.ctx.createGain(),
        pan = this.ctx.createStereoPanner();
      pan.pan.value = p.pan ?? 0;
      w.gain.value = (INST[p.i] ?? DRUM[p.i]).wet;
      g.connect(pan);
      pan.connect(this.bus);
      pan.connect(w);
      w.connect(this.wet);
      this.strips.set(key, (s = { in: g }));
    }
    return s;
  }
  private note(p: Part, midi: number, t: number, dur: number, v: number) {
    const I = INST[p.i],
      n = nearest(p.i, midi),
      b = this.kit.get(`i:${p.i}:${n}`);
    if (!b || v < 0.01) return;
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain(),
      held = !!I.loop;
    s.buffer = b;
    s.playbackRate.value = Math.pow(2, (midi - n) / 12);
    t += this.r.range(0, 0.014);
    v *= this.r.range(0.9, 1.08);
    const up = Math.min(I.in, dur * 0.45),
      out = Math.max(0.04, I.out * (held ? 1 : 0.8));
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + up);
    if (I.loop) {
      s.loop = true;
      [s.loopStart, s.loopEnd] = [I.loop[0], b.duration];
    }
    const end = t + (held ? dur : Math.max(dur, 0.12) + 1.4);
    g.gain.setValueAtTime(v, Math.max(t + up, end));
    g.gain.setTargetAtTime(0, Math.max(t + up, end), out / 3);
    s.connect(g);
    g.connect(this.strip(p).in);
    s.start(t, held ? this.r.range(0, I.loop![0]) : 0);
    s.stop(end + up + out * 2);
    s.onended = () => g.disconnect();
  }
  private hit(p: Part, t: number, v: number) {
    const b = this.kit.get(`d:${p.i}:${this.r.int(0, DRUM[p.i].n - 1)}`);
    if (!b || v < 0.01) return;
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain();
    s.buffer = b;
    s.playbackRate.value = this.r.range(0.97, 1.03);
    g.gain.value = v * this.r.range(0.88, 1.08);
    s.connect(g);
    g.connect(this.strip(p).in);
    s.start(t + this.r.range(0, 0.008));
    s.onended = () => g.disconnect();
  }
  /** Move each voice as little as the harmony allows. */
  private voice(p: Part, ch: number[]): number[] {
    const [n, lo, hi] = p.pad!,
      old = this.pads.get(p),
      C: number[] = [];
    for (let m = lo; m <= hi; m++) if (ch.includes((((m - 2) % 12) + 12) % 12)) C.push(m);
    let best: number[] = [],
      cost = Infinity;
    const pick = (i: number, a: number[]) => {
      if (a.length === n) {
        const kinds = new Set(a.map(m => m % 12)).size;
        let c = (Math.min(3, n) - kinds) * 9 + (a.some(m => (m - 2 - ch[0]) % 12 === 0) ? 0 : 3);
        for (let j = 0; j < n; j++)
          c += old ? Math.abs(a[j] - old[j]) : Math.abs(a[j] - (lo + ((j + 0.7) / (n + 0.4)) * (hi - lo)));
        for (let j = 1; j < n; j++) if (a[j] - a[j - 1] < 3 || a[j] - a[j - 1] > 13) c += 6;
        if (c < cost) [cost, best] = [c, a];
        return;
      }
      for (; i < C.length; i++) pick(i + 1, [...a, C[i]]);
    };
    pick(0, []);
    this.pads.set(p, best);
    return best;
  }
  private part(p: Part, t: number, spb: number, k: number) {
    const B = this.place.beats,
      beat = this.beat,
      bar = Math.floor(beat / B),
      b = beat % B,
      mode = this.sec.mode ?? this.place.mode,
      o = p.o ?? 62;
    if (this.skip.has(p) || bar < (p.from ?? 0)) return;
    const v = p.v * (p.k === undefined ? 1 : swell(k, p.k));
    const chs = this.sec.ch.split(' ').map(Number),
      root = chs[bar],
      len = p.len ?? 1;
    if (p.x) {
      const s = p.x[bar % p.x.length],
        u = s.length / B;
      for (let i = 0; i < u; i++) {
        const c = s[b * u + i],
          q = { X: 1, x: 0.66, o: 0.34, '?': this.r.chance(0.35) ? 0.5 : 0 }[c] ?? 0;
        if (q) this.hit(p, t + (i / u) * spb, v * q);
      }
    }
    if (p.l) {
      const l = line(p.l),
        at = beat % l.beats;
      for (const n of l.notes)
        if (n.at >= at && n.at < at + 1)
          this.note(
            p,
            o + semi(mode, n.deg) + n.acc,
            t + (n.at - at) * spb,
            n.dur * spb * 0.97,
            v * (n.at % B === 0 ? 1.06 : 0.94),
          );
    }
    if (p.a && bar % len === 0) {
      if (b === 0) this.pat.set(p, this.r.pick(p.a).split(' '));
      const s = this.pat.get(p);
      if (s) {
        const u = s.length / B;
        // patterns need not fall into whole beats: play the ones that begin inside this one
        for (let i = Math.ceil(b * u - 1e-6); i < (b + 1) * u - 1e-6; i++)
          if (s[i] !== '.')
            this.note(
              p,
              o + semi(mode, root) + chordStep(mode, root, +s[i]),
              t + (i / u - b) * spb,
              (spb / u) * 0.9,
              v * (i === 0 ? 1.1 : 0.86),
            );
      }
    }
    if (p.pad && b === 0 && bar % len === 0)
      for (const m of this.voice(p, chordOf(mode, root)))
        this.note(p, m, t, len * B * spb * 1.02, v * (p.pad[0] > 2 ? 0.8 : 1));
    if (p.ped && b === 0 && bar % len === 0)
      for (const d of p.ped) this.note(p, o + semi(mode, d), t, Math.min(len, this.sec.n - bar) * B * spb * 1.03, v);
    if (p.s && this.r.chance(p.s[0])) {
      const at = t + this.r.pick([0, 0, 0.5]) * spb;
      if (DRUM[p.i]) this.hit(p, at, v);
      else this.note(p, o + semi(mode, this.r.pick(p.s[1])), at, spb * this.r.range(1.5, 3), v);
    }
  }
  tick(now: number, k: number) {
    // after a long stall, take it up again from here rather than hurry to catch up
    if (this.next < now) this.next = now + 0.06;
    while (this.next < now + LOOK) {
      if (now > this.gone - 0.2) return;
      if (this.jump && this.jump !== this.name) this.enter();
      const spb = 60 / (this.place.bpm * (this.place.fight && !this.over ? 1 + 0.12 * k : 1));
      for (const p of this.sec.parts) this.part(p, this.next, spb, k);
      for (const p of this.place.fight ?? []) if (p.k === undefined || k > p.k) this.part(p, this.next, spb, k);
      this.next += spb;
      if (++this.beat >= this.sec.n * this.place.beats) this.enter();
    }
  }
}

/** Decides what is playing. Everything takes the time as an argument, so it can be run ahead of itself in a test. */
export class Music {
  private runs: Run[] = [];
  private main: Run | null = null;
  private high: Run | null = null;
  private r = new Rng((Date.now() & 0xffffff) | 1);
  constructor(
    private ctx: BaseAudioContext,
    private kit: Kit,
    private dry: AudioNode,
    private hall: AudioNode,
  ) {}

  /** What this place sounds like from now on. Asking for what is already playing changes nothing. */
  play(id: string | null, now: number, over = '', fade = 2.2, wait = 0.5) {
    if ((this.main?.id ?? null) === id && (this.main?.over ?? '') === over) return;
    this.main?.stop(now, fade);
    this.main = null;
    if (!id) return;
    this.main = new Run(this.ctx, this.kit, this.dry, this.hall, id, now + wait, this.r, over);
    this.runs.push(this.main);
    if (this.high) this.main.level(0.1, now + wait + 0.01, 0.1);
  }
  goto(sec: string) {
    this.main?.goto(sec);
  }
  /** The last note of the song, while the light lasts. */
  dawn(on: boolean, now: number) {
    if (on === !!this.high) return;
    if (on) {
      this.runs.push((this.high = new Run(this.ctx, this.kit, this.dry, this.hall, 'dawn', now + 0.12, this.r)));
      this.main?.level(0.1, now, 0.6);
    } else {
      this.high!.stop(now, 2.4);
      this.high = null;
      this.main?.level(1, now + 0.6, 3);
    }
  }
  tick(now: number, k: number) {
    for (const r of this.runs) r.tick(now, k);
    this.runs = this.runs.filter(r => (now > r.gone ? (r.free(), false) : true));
  }
}
