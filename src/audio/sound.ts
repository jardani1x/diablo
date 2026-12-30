import { MONSTERS } from '../data/monsters';
import type { StageEvent } from '../render/stage';
import type { Settings } from '../save';
import type { Game } from '../sim/game';
import { AIR, type Air, type Ask, cue, uiCue } from './cues';
import { Kit } from './kit';
import { BEARS, LOOPED, TAKES_OF } from './names';
import { Music, samples } from './music';

const MAX = 34;
/** How far away something can still be heard, in metres. */
const FAR = 24;
/** Made first, because they are needed in the first minute. */
const SOON = [
  'ui_page',
  'ui_close',
  'ui_click',
  'ui_lift',
  'ui_tip',
  'ft_stone',
  'ft_grass',
  'sw_light',
  'sw_heavy',
  'hit_flesh',
  'hit_wax',
  'hit_bone',
  'crit',
  'dodge',
  'bow_shot',
  'fire_cast',
  'fire_hit',
  'drink',
  'coin_drop',
  'coin_get',
  'item_drop',
  'orb_get',
  'dig',
  'slam',
  'levelup',
  'quest_new',
  'door',
  'good_drop',
  'rare_drop',
  'death',
  'dawn',
  'knock',
  'warn',
  'ui_nope',
];
const curve = (v: number) => v * v;
/** An echo has to be at the speaker's own rate, or the browser will not have it. */
function fit(b: AudioBuffer, rate: number) {
  if (b.sampleRate === rate) return b;
  const k = b.sampleRate / rate,
    n = Math.floor((b.length - 1) / k),
    o = new AudioBuffer({ length: n, numberOfChannels: b.numberOfChannels, sampleRate: rate });
  for (let c = 0; c < b.numberOfChannels; c++) {
    const x = b.getChannelData(c),
      y = o.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const p = i * k,
        a = Math.floor(p);
      y[i] = x[a] + (x[a + 1] - x[a]) * (p - a);
    }
  }
  return o;
}

/** Everything you hear. Silent until the first touch, because browsers insist. */
export class Sound {
  readonly kit = new Kit();
  ctx: BaseAudioContext | null = null;
  music: Music | null = null;
  private out!: GainNode;
  private mus!: GainNode;
  private sfx!: GainNode;
  private vox!: GainNode;
  private air!: GainNode;
  private send!: GainNode;
  private rooms = new Map<string, { in: GainNode; node: ConvolverNode }>();
  private room = '';
  private live = new Set<AudioBufferSourceNode>();
  private count = new Map<string, number>();
  private lastAt = new Map<string, number>();
  private lastTake = new Map<string, number>();
  private bed: { id: string; g: GainNode; s: AudioBufferSourceNode } | null = null;
  private fire: { g: GainNode } | null = null;
  private talk: { key: string; s?: AudioBufferSourceNode; g?: GainNode; until: number } | null = null;
  private scene = 'title';
  private danger = 0;
  private quietUntil = 0;
  private dawnOn = false;
  private beat = 0;
  private look = 0;
  private place = '';
  private ear = { x: 0, y: 0 };

  constructor(private set: Settings) {
    this.kit.want(samples('title'));
  }

  // ------------------------------------------------------------ the desk
  /** Called on every press; the first one opens the shutters. */
  unlock() {
    if (this.ctx) {
      const c = this.ctx as AudioContext;
      if (c.state === 'suspended' && !document.hidden) void c.resume();
      return;
    }
    try {
      const c = new AudioContext({ latencyHint: 'interactive' });
      this.wire(c);
      void c.resume();
    } catch {
      this.ctx = null; // no sound here, and nothing to be done about it
    }
  }
  /** Lay the cables. Takes any kind of context, so a test can render without a speaker. */
  wire(c: BaseAudioContext) {
    this.ctx = c;
    const G = (v: number, to: AudioNode) => {
      const g = c.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -9;
    lim.knee.value = 8;
    lim.ratio.value = 9;
    lim.attack.value = 0.003;
    lim.release.value = 0.16;
    lim.connect(c.destination);
    this.out = G(0.9, lim);
    this.mus = G(0, this.out);
    this.sfx = G(0, this.out);
    this.vox = G(0, this.out);
    this.air = G(1, this.sfx);
    this.send = c.createGain();
    this.apply();
    const dry = G(0.9, this.mus),
      hall = G(1, this.mus),
      hin = c.createGain();
    this.room_('hall', hin, hall);
    this.music = new Music(c, this.kit, dry, hin);
    this.kit.want(SOON.flatMap(id => TAKES_OF(id)));
  }
  private room_(id: string, from: AudioNode, to: AudioNode) {
    const n = this.ctx!.createConvolver();
    from.connect(n);
    n.connect(to);
    const key = 'r:' + id,
      b = this.kit.get(key);
    if (b) n.buffer = fit(b, this.ctx!.sampleRate);
    else {
      const old = this.kit.onHave;
      this.kit.onHave = k => {
        old(k);
        if (k === key && !n.buffer) n.buffer = fit(this.kit.get(key)!, this.ctx!.sampleRate);
      };
    }
    return n;
  }
  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.mus.gain.setTargetAtTime(curve(this.set.music) * 2, t, 0.05);
    this.sfx.gain.setTargetAtTime(curve(this.set.sound) * 1.25, t, 0.05);
    this.vox.gain.setTargetAtTime(curve(this.set.sound) * 1.25, t, 0.05);
  }
  hush(on: boolean) {
    const c = this.ctx as AudioContext | null;
    if (!c) return;
    if (on) void c.suspend();
    else void c.resume();
  }

  // ------------------------------------------------------------ one sound
  play(id: string, a: Ask = {}, now = this.ctx?.currentTime ?? 0) {
    const c = this.ctx;
    if (!c || this.set.sound <= 0) return;
    const dx = a.x === undefined ? 0 : a.x - this.ear.x,
      dy = a.y === undefined ? 0 : a.y - this.ear.y,
      d = Math.hypot(dx, dy);
    if (d > FAR) return;
    const near = 1 / (1 + Math.pow(d / 8, 2)),
      v = (a.v ?? 1) * near;
    if (v < 0.03) return;
    // the same noise twice in the same instant is only louder and uglier
    if (now - (this.lastAt.get(id) ?? -9) < (a.gap ?? 0.045)) return;
    const n = this.count.get(id) ?? 0;
    if (n >= 5 || (this.live.size >= MAX && v < 0.75) || this.live.size >= MAX + 12) return;
    const keys = TAKES_OF(id);
    if (!keys.length) return;
    let i = Math.floor(Math.random() * keys.length);
    if (keys.length > 1 && i === this.lastTake.get(id)) i = (i + 1) % keys.length;
    const b = this.kit.get(keys[i]);
    if (!b) return;
    this.lastTake.set(id, i);
    this.lastAt.set(id, now);
    const s = c.createBufferSource(),
      g = c.createGain(),
      p = c.createStereoPanner();
    s.buffer = b;
    const plain = id.startsWith('ui_') || a.x === undefined;
    s.playbackRate.value = (a.rate ?? 1) * (plain ? 1 : 0.95 + Math.random() * 0.1);
    g.gain.value = v;
    // the camera looks along the diagonal, so right on the screen is +x −y in the world
    p.pan.value = Math.max(-0.8, Math.min(0.8, (dx - dy) / 15));
    let tail: AudioNode = s;
    if (d > 7) {
      const lp = c.createBiquadFilter();
      lp.frequency.value = 9000 * Math.exp(-(d - 7) / 7) + 700;
      s.connect(lp);
      tail = lp;
    }
    tail.connect(g);
    g.connect(p);
    p.connect(this.sfx);
    if (!id.startsWith('ui_')) p.connect(this.send);
    this.live.add(s);
    this.count.set(id, n + 1);
    s.onended = () => {
      this.live.delete(s);
      this.count.set(id, (this.count.get(id) ?? 1) - 1);
      p.disconnect();
    };
    s.start(now + (a.late ?? 0));
  }
  ui(id: string) {
    this.play(uiCue(id));
  }

  // ------------------------------------------------------------ people
  /** Somebody opens their mouth. */
  voice(who: string, text: string) {
    if (!this.ctx || !text) return;
    const t = this.ctx.currentTime,
      old = this.talk;
    if (old?.g) {
      old.g.gain.setTargetAtTime(0, t, 0.03);
      old.s!.stop(t + 0.2);
    }
    const key = `v:${who}:${text.slice(0, 80)}${text.endsWith('?') ? '?' : ''}`;
    this.talk = { key, until: t + 2.6 };
    this.kit.want([key], true);
    this.speak();
  }
  private speak() {
    const k = this.talk,
      c = this.ctx;
    if (!k || k.s || !c) return;
    const b = this.kit.get(k.key);
    if (!b) return;
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = b;
    s.connect(g);
    g.connect(this.vox);
    g.connect(this.send);
    s.start();
    k.s = s;
    k.g = g;
    k.until = c.currentTime + b.duration;
    s.onended = () => (g.disconnect(), this.kit.drop(q => q === k.key));
  }

  // ------------------------------------------------------------ what happened
  event(e: StageEvent, g: Game) {
    if (e.t === 'travel') this.arrive(g);
    if (e.t === 'dawn') this.dawnOn = true;
    if (e.t === 'dawnEnd' || e.t === 'death' || e.t === 'travel') this.dawnOn = false;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (e.t === 'bossDead') this.quietUntil = now + 9;
    if (e.t === 'bark') {
      const u = e.u !== undefined ? g.w.get(e.u) : undefined;
      const who = u && BEARS(u.def) ? u.def : 'man';
      return this.voice(who, e.s);
    }
    cue(e, g, (id, a) => this.play(id, a), Math.random);
  }
  /** Ask for what the new place will need before anything there makes a noise. */
  private arrive(g: Game) {
    const z = g.zone;
    this.kit.want(samples(this.tune(g)));
    const throats = new Set(z.mobs.map(m => MONSTERS[m[0]]?.snd));
    if (z.boss) {
      throats.add(MONSTERS[z.boss].snd);
      this.kit.want(samples(z.boss === 'sexton' ? 'sun' : 'boss'));
    }
    this.kit.want(samples('dawn'));
    this.kit.want([...throats].flatMap(s => [...TAKES_OF(`v_${s}_a`), ...TAKES_OF(`v_${s}_d`)]));
    this.kit.want(
      [...z.mobs.map(m => m[0])].flatMap(m =>
        TAKES_OF(
          {
            bone: 'hit_bone',
            wax: 'hit_wax',
            sap: 'hit_wood',
            stone: 'hit_stone',
            gold: 'hit_metal',
            ghost: 'hit_ghost',
          }[(MONSTERS[m] as { blood?: string }).blood ?? ''] ?? 'hit_flesh',
        ),
      ),
    );
  }
  private tune(g: Game) {
    return g.zone.id === 'fen' ? 'fen' : g.zone.music;
  }

  // ------------------------------------------------------------ the title and the tales
  /** Tell the band what is on the stage: 'title', or a page of a story such as 's0' or 'e4'. */
  stage(id: string) {
    this.scene = id;
    this.kit.want(samples(id === 'title' ? 'title' : 'tale'), true);
  }

  // ------------------------------------------------------------ every frame
  update(dt: number, g: Game | null) {
    const c = this.ctx,
      m = this.music;
    if (!c || !m || c.state !== 'running') return;
    const now = c.currentTime;
    this.speak();
    if (g) this.world(dt, g, now);
    else {
      this.air_(null, now);
      this.danger = 0;
      m.dawn(false, now);
      if (this.scene === 'title') m.play('title', now);
      else {
        m.play('tale', now, '', 1.2, 0.2);
        m.goto(this.scene);
      }
    }
    // people first, then music
    const speaking = this.talk && now < this.talk.until && this.talk.s;
    this.mus.gain.setTargetAtTime(curve(this.set.music) * 2 * (speaking ? 0.6 : 1), now, 0.25);
    m.tick(now, this.danger);
  }
  private world(dt: number, g: Game, now: number) {
    const m = this.music!,
      u = g.u,
      w = g.w;
    this.ear.x = u.x;
    this.ear.y = u.y;
    const A = AIR[g.level.style] ?? AIR.moor;
    if (this.place !== g.zone.id) {
      if (!this.place) this.arrive(g);
      this.place = g.zone.id;
      // beds are large; keep only the one that is playing
      this.kit.drop(
        k => k.startsWith('s:b_') && k !== `s:${A.bed}:0` && k !== 's:b_fire:0' && k !== `s:${this.bed?.id}:0`,
      );
    }
    this.air_(g.dead ? null : A, now);
    this.reverb(A);
    const boss = g.boss && !g.boss.dead ? g.boss : null;
    let near = 0;
    if (!g.inTown && !g.dead)
      for (const q of w.active) {
        if (q.dead || q.team !== 1 || !q.aggro || q.data.dormant) continue;
        const d = Math.hypot(q.x - u.x, q.y - u.y);
        if (d < 13) near += (1 + (q.rank ?? 0) * 1.5) * (1 - d / 16);
      }
    const want = boss
      ? 0.45 + 0.55 * (1 - boss.hp / boss.maxHp)
      : near
        ? Math.min(1, 1 - Math.exp(-near / 5) + (u.hp < u.maxHp * 0.35 ? 0.2 : 0))
        : 0;
    this.danger += (want - this.danger) * Math.min(1, dt / (want > this.danger ? 0.9 : 5));
    if (g.dead || now < this.quietUntil) m.play(null, now, '', 1.4);
    else if (boss) m.play(boss.def === 'buriedsun' ? 'sun' : 'boss', now, boss.def, 1, 1.3);
    else m.play(this.tune(g), now, '', 2.4, 1.2);
    m.dawn(this.dawnOn && !g.dead, now);
    // your own heart, when it matters
    this.beat -= dt;
    if (!g.dead && u.hp < u.maxHp * 0.3 && this.beat <= 0) {
      this.beat = 0.62 + 0.9 * (u.hp / u.maxHp);
      this.play('a_heart', { v: 1.1 });
    }
    // far-off things
    for (const [id, per, v] of A.far) if (Math.random() < (per / 60) * dt) this.play(id, this.somewhere(v));
    // (where the story keeps time, it is heard when it is seen and not otherwise)
    if (!boss && !this.dawnOn && !g.scenes.knock && this.danger < 0.3 && Math.random() < (A.knock / 60) * dt)
      this.play('knock', { v: 0.32, rate: 0.8, gap: 20 });
    if ((this.dawnOn || (g.inTown && g.dawnTown > 0)) && Math.random() < dt * 2.2)
      this.play('a_bird', this.somewhere(1.6));
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.3;
      this.hearth(g, now);
    }
  }
  private somewhere(v: number): Ask {
    const a = Math.random() * 6.28,
      d = 3 + Math.random() * 6;
    return {
      x: this.ear.x + Math.cos(a) * d,
      y: this.ear.y + Math.sin(a) * d,
      v: v * 1.4,
      rate: 0.9 + Math.random() * 0.2,
    };
  }
  private reverb(A: Air) {
    const c = this.ctx!;
    if (this.room !== A.room) {
      let r = this.rooms.get(A.room);
      if (!r) {
        const i = c.createGain();
        i.gain.value = 0;
        this.send.connect(i);
        r = { in: i, node: this.room_(A.room, i, this.sfx) };
        this.rooms.set(A.room, r);
      }
      const old = this.rooms.get(this.room);
      old?.in.gain.setTargetAtTime(0, c.currentTime, 0.4);
      r.in.gain.setTargetAtTime(A.wet, c.currentTime, 0.3);
      this.room = A.room;
    }
  }
  private loop(id: string, v: number, fade: number, now: number) {
    const b = this.kit.get(`s:${id}:0`);
    if (!b) return null;
    const c = this.ctx!,
      s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = b;
    s.loop = true;
    [s.loopStart, s.loopEnd] = [LOOPED[id].from, b.duration];
    g.gain.setValueAtTime(0, now);
    g.gain.setTargetAtTime(v, now, fade / 3);
    s.connect(g);
    g.connect(this.air);
    s.start();
    return { id, g, s };
  }
  /** The air of a place: one bed, faded into the next. */
  private air_(A: Air | null, now: number) {
    const id = A?.bed ?? 'b_moor';
    if (this.bed?.id === id) return;
    const n = this.loop(id, 1.5, 3, now);
    if (!n) return;
    if (this.bed) {
      this.bed.g.gain.setTargetAtTime(0, now, 0.8);
      this.bed.s.stop(now + 5);
      const o = this.bed.g;
      this.bed.s.onended = () => o.disconnect();
    }
    this.bed = n;
  }
  /** The nearest fire, by how near it is. */
  private hearth(g: Game, now: number) {
    let best = 0;
    for (const l of g.level.lights) {
      if (l.c[0] < l.c[2] * 1.7 || !l.f) continue;
      const d = Math.hypot(l.x - g.u.x, l.y - g.u.y);
      if (d < 8) best = Math.max(best, (1 - d / 8) ** 2);
    }
    if (!this.fire) this.fire = best > 0 ? this.loop('b_fire', 0, 1, now) : null;
    this.fire?.g.gain.setTargetAtTime(best * 0.9, now, 0.35);
  }
}
