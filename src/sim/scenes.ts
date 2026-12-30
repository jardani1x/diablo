import type { Game } from './game';
import type { Obj, Unit } from './types';
import type { World } from './world';
import { KNEEL } from './evidence';
import { BOSS_LINES } from '../data/quests';
import { BEATS, carrying, CLUES, done, Knock, knocking, mornings, Piece, Scene, SCENES } from '../data/story';

/**
 * The story as it happens around the hero: what stands in Lanthorn, the knocking, and the few things people do of their
 * own accord. When something happens is decided by the table in data/story.ts; how it is done is here.
 *
 * Nothing in here may stop a fight, take the controls away, or be needed to go on.
 */
/** Seconds of morning left once the small sun is in the lamp. While it is still in a coat the morning goes where the coat goes. */
export const LAMPED = 75;
/** A morning has been seen to its end once this is no longer among the hero's tips. */
export const DUSK = 'dusk';
/** Kneeling with a hand on the ground; leaning, with an arm across the eyes (render/pose.ts). */
const POSE: Record<string, string> = { sexton: 'kneel', siraurel: 'shade' };
export const cueId = (scene: string) => 'cue:' + scene;

export class Scenes {
  /** The three knocks, if they come through where the hero is. The picture and the sound both follow this one clock. */
  knock: Knock | null = null;
  /** One three, asked for by something that is happening, over and above the clock. */
  private once: Knock | null = null;
  private lookT = 0;
  /** Things about to be done in front of the hero, and how long until there is quiet enough for the next. */
  private due: Scene[] = [];
  private dueT = 0;
  /** One of the great ones, not yet disturbed. The camera leans that way, so that they are seen before they see. */
  sight: Unit | null = null;
  private patting: Unit | null = null;
  private patT = 0;
  /** Seconds in which nothing else is to knock, or to come up. */
  private hold = 0;
  private waitT = 0;

  constructor(private g: Game) {}

  /** The hero has come into a place: set it out as the story has left it. */
  enter() {
    const { g } = this,
      ch = g.ch;
    this.knock = this.once = null;
    this.due = [];
    this.patting = this.sight = null;
    this.hold = this.waitT = 0;
    // the grave stays open for as long as what came out of it is up
    const risen = g.w.units.some(q => q.def === 'buriedsun' && !q.dead);
    for (const o of g.w.objs) if (o.data.sun) o.state = risen || done(ch, 'buriedsun') ? 1 : 0;
    this.owed();
    if (!g.inTown) return;
    this.dress();
    // a morning that was walked out on is finished the next time
    if (ch.seenTips.includes(DUSK)) g.dawnTown = Math.max(g.dawnTown, 20);
  }

  /** Entries a hero has earned without having them: the page was turned too quickly, or it all happened before there was a page. */
  private owed() {
    const ch = this.g.ch,
      l = (ch.clues ??= []);
    const has: [string, boolean][] = [
      ['marrow', done(ch, 'mothermarrow')],
      ['hand', done(ch, 'sexton')],
      ['dawn', mornings(ch) > 0],
    ];
    for (const [id, on] of has) if (on && !l.includes(id)) l.push(id);
  }

  /** Put the town's scenery in the state it should be in. Safe to do at any time, and any number of times. */
  dress() {
    const { g } = this,
      w = g.w;
    if (!g.inTown) return;
    w.objs = w.objs.filter(o => !o.data.scene);
    for (const s of SCENES) for (const p of (s.when(g.ch) ? s.set : s.unset) ?? []) this.stand(w, s.id, p);
  }
  private stand(w: World, scene: string, p: Piece) {
    const o = this.g.addObj(w, {
      kind: p.kind,
      x: p.x,
      y: p.y,
      a: p.a ?? 0,
      model: p.model,
      r: p.r ?? 0.5,
      name: p.name ?? '',
      scale: p.scale,
      light: p.light,
      data: { scene, note: p.clue },
    });
    o.state = p.state ?? 0;
  }

  /** Three knocks from below, now. */
  strike(k: number) {
    this.once = { t: 0, every: 1e9, k };
    this.g.emit('sound', { k: 'knock', v: 0.35 + 0.65 * k });
  }
  /** Whichever three is the plainer at this moment, for whoever draws the lamps and the water. */
  get beat(): Knock | null {
    return this.once ?? this.knock;
  }

  step(dt: number) {
    const { g } = this;
    this.hold = Math.max(0, this.hold - dt);
    this.sound(dt);
    if (g.inTown && carrying(g.ch)) g.dawnTown = LAMPED;
    if (g.boss) this.fight(g.boss);
    this.pat(dt);
    this.lookT -= dt;
    if (this.lookT > 0) return;
    this.lookT = 0.2;
    if (g.inTown) this.cues();
    else if (g.zone.boss) this.found();
  }

  /** The Sexton is dead, and what is under him is not. */
  get sunDue() {
    return done(this.g.ch, 'sexton') && !done(this.g.ch, 'buriedsun');
  }
  /** What the great ones are doing when they are come upon, and on every other night too. */
  private found() {
    const { g } = this,
      a = g.level.arena!;
    // it comes up when somebody is there to see it, and if they keep away it comes up regardless
    if (g.zone.id === 'barrow2' && this.sunDue && this.hold <= 0 && !g.w.units.some(q => q.boss && !q.dead)) {
      this.waitT += 0.2;
      if (this.waitT > 10 || Math.hypot(g.u.x - a.x, g.u.y - a.y) < 8) {
        this.hold = 8;
        this.waitT = 0;
        g.riseSun();
      }
    }
    const b = g.w.units.find(q => q.boss && !q.dead && POSE[q.def] && !g.zone.id.startsWith('deep:'));
    this.sight = b?.data.dormant ? b : null;
    if (!b) return;
    const D = b.data;
    if (!D.dormant) return void (D.pose = undefined);
    D.pose = POSE[b.def];
    if (b.def !== 'sexton') return;
    b.a = KNEEL.a;
    this.patting ??= b;
  }
  /** Three pats and a rest, for as long as he is left alone. */
  private pat(dt: number) {
    const { g } = this,
      b = this.patting;
    if (!b) return;
    if (b.dead || !b.data.dormant || !g.w.units.includes(b)) {
      b.data.hand = 0;
      return void (this.patting = null);
    }
    const was = this.patT;
    this.patT += dt;
    let up = 0;
    for (const n of BEATS) {
      const t = n * 1.5 + 0.4;
      up = Math.max(up, this.patT < t && this.patT > t - 0.4 ? Math.sin(((this.patT - t + 0.4) / 0.4) * Math.PI) : 0);
      if (was < t && this.patT >= t && Math.hypot(g.u.x - b.x, g.u.y - b.y) < 16)
        g.w.fx('pat', b.x + Math.sin(b.a) * KNEEL.reach * 0.55, b.y + Math.cos(b.a) * KNEEL.reach * 0.55);
    }
    b.data.hand = up;
    if (this.patT > 5) this.patT = 0;
  }

  private sound(dt: number) {
    const { g } = this;
    if (this.once && (this.once.t += dt) > 4) this.once = null;
    const k = g.dead ? null : knocking(g.zone.id, g.ch);
    // while one of the great ones is up, only what they do themselves is heard
    if (!k || g.boss || this.hold > 0) return void (this.knock = null);
    const n = (this.knock ??= { ...k, t: -5 }),
      was = n.t;
    n.every = k.every;
    n.k = k.k;
    n.t += dt;
    if (n.t >= n.every) n.t -= n.every;
    if (n.t >= 0 && (was < 0 || n.t < was)) g.emit('sound', { k: 'knock', v: 0.25 + 0.55 * n.k });
    // seen to the end, and it is what he was singing over
    if (
      n.t > BEATS[2] + 0.6 &&
      was <= BEATS[2] + 0.6 &&
      was >= 0 &&
      g.zone.id.startsWith('abbey') &&
      g.q('cantorhollin').s >= 2
    )
      g.clue('knocks');
  }

  /** The things two of them do in the middle of a fight, each once for every line they have. It costs them a breath, and the hero nothing. */
  private fight(b: Unit) {
    const { g } = this,
      mid = BOSS_LINES[b.def]?.mid,
      D = b.data;
    if (!mid || b.dead || b.act || b.stun > 0 || g.zone.id.startsWith('deep:')) return;
    const n = (D.mids ??= 0) as number;
    if (n >= mid.length || b.hp / b.maxHp > 1 - (n + 1) / (mid.length + 1)) return;
    D.mids = n + 1;
    const sung = b.def === 'cantorhollin',
      still = sung ? 1.4 : 1.8,
      anim = sung ? 'hush' : 'listen';
    b.act = {
      id: 'listen',
      anim,
      t: 0,
      dur: still,
      hit: still,
      fired: true,
      aim: { x: b.x, y: b.y, a: b.a, target: null },
      lvl: b.lvl,
      rate: 1,
      uninterruptible: true,
    };
    g.w.emit('act', { u: b.id, anim, id: 'listen', dur: still });
    this.strike(0.9);
    const w = g.w;
    g.later(still - 0.3, () => {
      if (g.w === w && !b.dead) g.emit('bark', { u: b.id, x: b.x, y: b.y, who: b.name, s: mid[n] });
    });
    if (b.def === 'sexton') g.clue('hand');
  }

  /** The Sexton is down. Three pats, a rest, and then something answers. */
  lastPats(x: number, y: number, then: () => void) {
    const { g } = this,
      w = g.w;
    this.hold = 12;
    for (const b of BEATS)
      g.later(4.2 + b * 1.4, () => {
        if (g.w === w) w.fx('pat', x, y);
      });
    g.later(6.8, () => {
      if (g.w === w) this.strike(1);
    });
    g.later(8.4, then);
    g.later(7.8, () => g.clue('hand'));
  }

  /** What is done in front of the hero on the way in with the small sun: one thing at a time, and each once a Night. */
  private cues() {
    const { g } = this,
      ch = g.ch,
      u = g.u,
      on = carrying(ch) || ch.seenTips.includes(DUSK);
    if (!on) return void (this.due = []);
    for (const s of SCENES)
      if (
        s.cue &&
        !this.due.includes(s) &&
        !ch.seenTips.includes(cueId(s.id)) &&
        Math.hypot(u.x - s.cue.x, u.y - s.cue.y) < s.cue.r
      )
        this.due.push(s);
    this.dueT -= 0.2;
    if (!this.due.length || this.dueT > 0) return;
    const s = this.due.shift()!,
      c = s.cue!,
      n = c.npc && g.w.units.find(q => q.def === c.npc),
      at = s.set?.[0] ?? c;
    this.dueT = 1.6;
    ch.seenTips.push(cueId(s.id));
    this.dress();
    g.emit('bark', { u: n ? n.id : undefined, x: n ? n.x : at.x, y: n ? n.y : at.y, who: c.who, s: c.line });
    g.w.fx(s.id === 'gatelamp' ? 'snuff' : 'open', at.x, at.y);
    g.save();
  }

  /** The small sun is in the lamp. */
  laid() {
    const { g } = this,
      ch = g.ch;
    ch.dawns = Math.max(ch.dawns ?? 0, ch.nights - (ch.nights === ch.night + 1 ? 1 : 0)) + 1;
    g.dawnTown = LAMPED;
    if (!ch.seenTips.includes(DUSK)) ch.seenTips.push(DUSK);
    g.clue('dawn');
    this.dress();
  }
  /** It has yawned. The app tells the rest, once. */
  dusk() {
    const { g } = this;
    if (!g.inTown || !g.ch.seenTips.includes(DUSK)) return;
    g.emit('dusk', { night: g.ch.night, more: g.ch.night < 2 });
  }
  /** The rest has been told. */
  told() {
    const { g } = this;
    g.dawnTown = 0;
    g.ch.seenTips = g.ch.seenTips.filter(t => t !== DUSK);
    g.save();
  }

  /** Read something that is part of the story, and put it in the journal. */
  read(o: Obj): boolean {
    const id = o.data.note as string | undefined,
      c = id ? CLUES[id] : undefined;
    if (!c) return false;
    this.g.emit('read', { title: c.title, text: c.text, k: 'stone' });
    this.g.clue(id!);
    return true;
  }
  /** A new Night forgets what was done in the last one, though not that there have been mornings. */
  forget() {
    const ch = this.g.ch;
    ch.seenTips = ch.seenTips.filter(t => t !== DUSK && !t.startsWith('cue:') && !t.startsWith('told:'));
  }
}
