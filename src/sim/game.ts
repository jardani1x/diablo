import { EASE, ease, mercy, thin } from './ease';
import { Rng, hashStr } from '../core/rng';
import { clamp, TAU } from '../core/math';
import { World, nextId } from './world';
import { generate } from './levelgen';
import type { GameEvent, GroundItem, Obj, Unit } from './types';
import type { Mod } from './stats';
import { ZONES, ZoneDef, NIGHTS, DEEP_STYLES, restlessNow } from '../data/zones';
import { MONSTERS, mobDmg, mobHp, mobXp } from '../data/monsters';
import { lot, OMENS, OMEN, omenName } from '../data/omens';
import { immune, MOST } from './immune';
import { TOMES } from '../data/lore';
import { QUESTS, QUEST, QUEST_NEEDS, NpcId, NPCS, BOSS_LINES, EPITAPH_BITS } from '../data/quests';
import { CLUES, note, saying } from '../data/story';
import { Scenes } from './scenes';
import { CLASSES } from '../data/classes';
import { BASES, CLASS_FAMS, loose, LITANIES, Slot, UNIQUES, WEAPONS, GEAR, wavg } from '../data/items';
import { SKILLS } from '../data/skills';
import {
  applyStats,
  canLearn,
  Char,
  handsClash,
  keepsIn,
  KitSlot,
  INV_H,
  INV_W,
  MAX_LEVEL,
  place,
  roomFor,
  Placed,
  fits,
  sizeOf,
  STASH_H,
  STASH_W,
  wearable,
  xpNext,
} from './character';
import {
  checkLitany,
  goldDrop,
  Item,
  itemMods,
  makeItem,
  makeRelic,
  price,
  relicName,
  rollDrops,
  rollItem,
  sellPrice,
  newItemId,
} from './loot';
import { installRules, phialCap, setRite } from './rules';
import { homeOf, plan, type Preview, preview } from './preview';
import { PlayerCtl, Thing } from './player';
import { BOX_H, BOX_W, recipeFor, writtenAbout } from './craft';
import type { Elem } from './stats';

/** `late`: things that came from another device and found the coffin full. They move in as soon as there is room. */
export interface Store {
  stash: Placed[];
  gold: number;
  late?: Item[];
}
export interface FloorOmen {
  id: string;
  name: string;
  text: string;
  m?: Mod[];
  p?: Mod[];
}
const FLOOR_OMENS: FloorOmen[] = [
  { id: 'dark', name: 'Thick Dark', text: 'Your light does not carry', p: [['light', -4]] },
  {
    id: 'restless',
    name: 'Restless',
    text: 'They are quicker down here',
    m: [
      ['ms', 20],
      ['ias', 15],
    ],
  },
  { id: 'thickset', name: 'Thickset', text: 'They take more killing', m: [['lifePct', 45]] },
  {
    id: 'gilded',
    name: 'Gilded',
    text: 'More gold, better finds, harder skins',
    p: [
      ['mf', 60],
      ['gf', 120],
    ],
    m: [['armorPct', 60]],
  },
  {
    id: 'coldsnap',
    name: 'Cold Snap',
    text: 'You feel the cold',
    p: [
      ['resC', -40],
      ['ms', -5],
    ],
  },
  { id: 'thin', name: 'Thin Blood', text: 'Phials do half as much', p: [['potion', -50]] },
  { id: 'crowded', name: 'Crowded', text: 'Standing room only' },
  { id: 'loud', name: 'Loud', text: 'They hit harder', m: [['allPct', 22]] },
  { id: 'warm', name: 'Very Warm', text: 'They mend as you watch', m: [['lifeRegenPct', 1.1]] },
  { id: 'omened', name: 'Ill-Omened', text: 'Every leader carries another Omen' },
  {
    id: 'dry',
    name: 'Dry Tinder',
    text: 'Fire hurts, both ways',
    p: [
      ['resF', -40],
      ['firePct', 30],
    ],
  },
  {
    id: 'last',
    name: 'Late Hour',
    text: 'The Ember fills faster, and you will need it',
    p: [['ember', 100]],
    m: [['allPct', 12]],
  },
];
const HAUNT: FloorOmen = {
  id: 'restless2',
  name: 'Restless Ground',
  text: 'Everything here has risen to meet you: more to learn, better to find',
  p: [
    ['xp', 35],
    ['mf', 40],
  ],
};
/** Two of them are doing something when they are found. They are let get on with it until they are well in the picture. */
const SEEN: Record<string, number> = { siraurel: 6.4, sexton: 6.4 };
export const deepId = (n: number) => 'deep:' + n;
const ROOMY = [
    'Cold',
    'Low',
    'Narrow',
    'Old',
    'Long',
    'Wet',
    'Second',
    'Forgotten',
    'Soft',
    'Listening',
    'Unlit',
    'Patient',
  ],
  ROOMN = [
    'Gallery',
    'Undercroft',
    'Stair',
    'Vestry',
    'Vein',
    'Cellar',
    'Transept',
    'Throat',
    'Annexe',
    'Nave',
    'Cut',
    'Drain',
  ];
function deepZone(n: number, seed: number): ZoneDef {
  const r = new Rng(hashStr('deep' + n + ':' + seed));
  const [style, kind, music] = DEEP_STYLES[(n - 1 + Math.floor((n - 1) / 5)) % DEEP_STYLES.length];
  const pool: [string, number][] = [];
  const all = [
    'gravewoken',
    'marrowman',
    'marrowarcher',
    'chandler',
    'gravehound',
    'mourner',
    'sineater',
    'bramblekin',
    'lampmoth',
    'hartwight',
    'fenwretch',
    'flagellant',
    'cantorsboy',
    'tollman',
    'gargoyle',
    'delver',
    'cinderdead',
    'sunblind',
    'gilded',
    'sunmaggot',
    'halo',
  ];
  r.shuffle(all);
  for (let i = 0; i < 5; i++) pool.push([all[i], r.int(2, 5)]);
  const boss =
    n % 5 === 0 ? ['mothermarrow', 'cantorhollin', 'siraurel', 'sexton', 'buriedsun'][(n / 5 - 1) % 5] : undefined;
  return {
    id: deepId(n),
    name: `The Deepening, ${n}`,
    act: 3,
    lvl: 22 + n,
    kind,
    style,
    w: kind === 'rooms' ? 78 : 80,
    h: kind === 'rooms' ? 78 : 80,
    packs: 15,
    mobs: pool,
    next: deepId(n + 1),
    prev: undefined,
    boss,
    los: true,
    music,
    sub: `The ${r.pick(ROOMY)} ${r.pick(ROOMN)}`,
    pois: kind === 'wild' ? ['hoard', 'nest'] : undefined,
    R: 4.4,
  };
}

/** Move the moments somebody carries with them onto another clock. Where they last saw a clear way belongs to the place left behind. */
function carry(q: Unit, by: number) {
  const D = q.data;
  for (const k in q.cds) q.cds[k] += by;
  if (D.stunDR !== undefined) D.stunDR += by;
  if (D.immT !== undefined) D.immT += by;
  if (D.fought !== undefined) D.fought += by;
  delete D.clrT;
}

/** One play session: the saved character, the live world, and everything that is not combat. */
export class Game {
  u!: Unit;
  w!: World;
  zone!: ZoneDef;
  ctl: PlayerCtl;
  events: GameEvent[] = [];
  worlds = new Map<string, World>();
  r: Rng;
  seed: number;
  dead = false;
  shops: Partial<Record<NpcId, Item[]>> = {};
  /** What was sold on this visit to town, and for how much: whoever bought it gives it back for the same. */
  sold: {
    it: Item;
    gold: number;
  }[] = [];
  paused = false;
  portal: { zone: string; x: number; y: number } | null = null;
  boss: Unit | null = null;
  floorOmens: FloorOmen[] = [];
  onSave?: () => void;
  gate?: (go: () => void) => void;
  private timers: { t: number; f: () => void }[] = [];
  private exploreT = 0;
  private saveT = 20;
  private bell: { t: number; next: number; toll: number; x: number; y: number } | null = null;
  /** How near a door has to be to take the hero through: not at all on arriving, the threshold itself after a stand, any step up to it once they have been clear of it. */
  private opens = 0;
  /** Since when the hero has been standing still, in the time of the place. */
  private stood = -1;
  /** Seconds of morning left in Lanthorn. */
  dawnTown = 0;
  readonly scenes = new Scenes(this);
  constructor(
    public ch: Char,
    public store: Store,
    seed = (Math.random() * 4294967295) >>> 0,
  ) {
    this.seed = seed;
    this.r = new Rng(seed ^ 0x5bd1e995);
    this.ctl = new PlayerCtl(this);
    this.makePlayer();
  }
  get level() {
    return this.w.level;
  }
  get inTown() {
    return this.zone?.kind === 'town';
  }
  emit(t: string, o: Record<string, any> = {}) {
    this.events.push({ t, ...o });
  }
  toast(s: string, k = '') {
    this.emit('toast', { s, k });
  }
  later(t: number, f: () => void) {
    this.timers.push({ t, f });
  }
  save() {
    this.saveT = 20;
    this.onSave?.();
  }

  private makePlayer() {
    const ch = this.ch,
      c = CLASSES[ch.cls];
    const w = new World(1, this.hooks(1));
    const u = w.makeUnit('player', ch.cls, ch.name, 'hero_' + ch.cls, 0, 0, {
      r: 0.36,
      speed: c.speed,
      lvl: ch.lvl,
      light: 6.5,
    });
    u.form = 'human';
    this.u = u;
    installRules(u, ch);
    if (ch.rite && (ch.skills[ch.rite] ?? 0) > 0) u.data.rite = ch.rite;
    applyStats(ch, u);
    u.hp = u.maxHp;
    u.mp = u.maxMp;
    u.data.control = this.ctl.control;
  }
  hooks(areaLevel: number) {
    return {
      onKill: (w: World, v: Unit, k: Unit | null) => this.onKill(w, v, k),
      onPlayerDeath: (w: World, k: Unit | null) => this.onDeath(w, k),
      onUse: (_w: World, o: Obj) => this.useObj(o),
      onPickup: () => true,
      onNpc: () => {},
      stats: (u: Unit) => applyStats(this.ch, u),
      areaLevel,
    };
  }

  /** Write something down in the journal, once. True if it was new. */
  clue(id: string): boolean {
    const l = (this.ch.clues ??= []);
    if (l.includes(id) || !CLUES[id]) return false;
    l.push(id);
    this.emit('clue', { id });
    this.save();
    return true;
  }
  /** Remember that something was said to the hero (ids as in data/story.ts). */
  heard(id: string) {
    note(this.ch, id);
    if (id === 'offer:sexton') this.clue('pats');
  }

  // ------------------------------------------------------------------ places
  zoneDef(id: string): ZoneDef {
    return id.startsWith('deep:') ? deepZone(+id.slice(5), this.seed) : ZONES[id];
  }
  areaLevel(z: ZoneDef) {
    const l = z.lvl + (z.kind === 'town' ? 0 : NIGHTS[this.ch.night].add);
    return z.id === this.restless()
      ? Math.max(l, this.ch.lvl + 2)
      : z.id === 'lowerfield'
        ? Math.max(l, this.ch.lvl)
        : l;
  }
  /** The place that has turned this hour, for those who have already seen a morning. */
  restless(): string | null {
    return this.ch.nights > 0 ? restlessNow() : null;
  }
  start() {
    this.enter('lanthorn', 'entry');
  }

  private build(z: ZoneDef): World {
    const seed = hashStr(z.id + ':' + this.seed + ':' + this.ch.night);
    const lvl = this.areaLevel(z);
    const w = new World(seed, this.hooks(lvl));
    w.diff = this.ch.night;
    w.level = generate(z, seed, z.id.startsWith('deep:'));
    w.player = this.u;
    const L = w.level;
    const deep = z.id.startsWith('deep:') ? +z.id.slice(5) : 0;
    if (deep) {
      const r = new Rng(seed ^ 77);
      const pool = r.shuffle(FLOOR_OMENS.slice());
      (w as any).omens = pool.slice(0, Math.min(4, 1 + Math.floor(deep / 6)));
    }
    if (z.id === this.restless()) (w as any).omens = [HAUNT];
    const om: FloorOmen[] = (w as any).omens ?? [];
    const mm = om.flatMap(o => o.m ?? []);
    for (const o of L.objs) this.addObj(w, { ...o, model: o.model ?? 'urn1' });
    const names = new Map<number, { omens: string[]; name: string }>();
    const eased = thin(L.spawns, EASE.few * ease(lvl, this.ch.night), L.entry),
      spawns = om.some(o => o.id === 'crowded')
        ? [
            ...eased.spawns,
            ...eased.spawns.filter((s, i) => s.rank === 0 && i % 3 === 0).map(s => ({ ...s, x: s.x + 0.6 })),
          ]
        : eased.spawns;
    for (const s of spawns) {
      if (s.def.startsWith('npc:')) {
        const id = s.def.slice(4) as NpcId,
          n = NPCS[id];
        const u = w.makeUnit('npc', id, n.name, n.model, s.x, s.y, { a: 0.78, r: 0.4, hp: 1, maxHp: 1 });
        u.dirty = false;
        w.addUnit(u);
        L.nav.setCircle(s.x, s.y, 0.45, 1);
        continue;
      }
      let e: { omens: string[]; name: string } | undefined;
      if (s.rank) {
        e = names.get(s.group);
        if (!e) {
          const n =
            (s.rank === 2 ? 1 + (lvl > 8 ? 1 : 0) + (lvl > 20 ? 1 : 0) + (lvl > 45 ? 1 : 0) : 1) +
            (om.some(o => o.id === 'omened') && s.rank === 2 ? 1 : 0);
          const pool = w.rng.shuffle(OMENS.filter(o => o.min <= lvl));
          e = {
            omens: lot(pool, n).map(o => o.id),
            name: s.rank === 2 ? omenName(w.rng) : pool[0].adj + ' ' + MONSTERS[s.def].name,
          };
          names.set(s.group, e);
        }
      }
      const u = this.spawnMonster(w, s.def, s.x, s.y, {
        rank: s.rank as 0 | 1 | 2,
        omens: e?.omens,
        name: s.name ?? e?.name,
        dormant: s.dormant || (!s.scene && s.rank === 0 && w.rng.chance((MONSTERS[s.def].dormantChance ?? 0) * 0.6)),
        group: s.group,
        mods: mm,
        hpK: s.k,
      });
      if (s.rank === 0 && eased.worth > 1) {
        u.data.worth = eased.worth;
        u.xpv *= eased.worth;
      }
      if (s.scene) this.cast(L, u, s);
    }
    L.nav.buildClearance();
    // (the Sexton does not get up again while what he was sitting on is still to be dealt with)
    if (z.boss && L.arena && !(z.id === 'barrow2' && this.scenes.sunDue)) this.addBoss(w, z.boss, L.arena.x, L.arena.y);
    return w;
  }
  /** What somebody in a scene has been told to do. */
  private cast(L: World['level'], u: Unit, s: World['level']['spawns'][0]) {
    const D = u.data,
      sc = L.scenes.find(q => q.id === s.scene);
    D.scene = s.scene;
    if (s.k) u.wdmg = [u.wdmg[0] * s.k, u.wdmg[1] * s.k];
    if (s.post) D.post = { x: u.x, y: u.y, r: s.post };
    if (s.guard) D.guard = { t: 0, rest: s.guard };
    if (s.gear) D.gear = { off: s.gear };
    if (sc) u.a = sc.a + Math.PI;
  }
  private addBoss(w: World, def: string, x: number, y: number, dormant = true) {
    const b = this.spawnMonster(w, def, x, y - 1.5, { rank: 3, dormant });
    b.data.wakeR = (!w.level.id.startsWith('deep:') && SEEN[def]) || 8.8;
    b.data.immune = dormant;
    b.boss = true;
    b.leash = { x, y };
    return b;
  }
  spawnMonster(
    w: World,
    def: string,
    x: number,
    y: number,
    o: {
      rank?: 0 | 1 | 2 | 3;
      omens?: string[];
      name?: string;
      dormant?: boolean;
      group?: number;
      mods?: Mod[];
      aggro?: boolean;
      hpK?: number;
    } = {},
  ): Unit {
    const d = MONSTERS[def],
      lvl = w.hooks.areaLevel,
      N = NIGHTS[this.ch.night];
    const rank = o.rank ?? 0;
    const om = (o.omens ?? []).map(i => OMEN[i]);
    const hk = [1, 2.1, 3.6, 1][rank] * om.reduce((s, q) => s * (q.hp ?? 1), 1),
      dk = [1, 1.2, 1.35, 1][rank];
    const hp = mobHp(lvl) * d.hp * hk * N.hp * (o.hpK ?? 1) * w.rng.range(0.92, 1.08),
      dm = mobDmg(lvl) * d.dmg * dk * N.dmg * (1 - EASE.soft * ease(lvl, this.ch.night));
    const f = w.level.nav.nearestFree(x, y, Math.min(d.r ?? 0.4, 0.9), 4) ?? { x, y };
    const u = w.makeUnit('monster', def, o.name ?? d.name, d.model, f.x, f.y, {
      a: w.rng.next() * TAU,
      r: (d.r ?? 0.4) * (om.some(q => q.id === 'huge') ? 1.25 : 1),
      lvl,
      hp,
      maxHp: hp,
      speed: d.speed,
      wdmg: [dm * 0.85, dm * 1.15],
      rank,
      omens: o.omens,
      scale:
        (d.scale ?? 1) *
        (rank === 2 ? 1.14 : rank === 1 ? 1.06 : 1) *
        (om.some(q => q.id === 'huge') ? 1.22 : 1) *
        (rank ? 1 : w.rng.range(0.94, 1.06)),
      tags: [...d.tags],
      group: o.group,
      leash: { x: f.x, y: f.y },
      xpv: mobXp(lvl) * (d.xp ?? 1) * [1, 2.4, 4.5, 1][rank] * N.xp,
      mass: (d.mass ?? 1) * (rank ? 1.4 : 1),
      armorBase: (d.armor ?? 0) * (1 + lvl * 0.06) + lvl * 2,
      light: d.light,
      res: { ...d.res },
      aggro: !!o.aggro,
    });
    u.base = [...(o.mods ?? []), ...om.flatMap(q => (q.mods ?? []) as Mod[])];
    if (rank) u.base.push(['stagRes', rank === 3 ? 100 : 25]);
    u.data = { baseHp: hp, ai: d.ai };
    const imm = this.immunities(w, d.res ?? {}, rank);
    if (imm.length) u.data.imm = imm;
    if (o.dormant) {
      u.data.dormant = true;
      if (!d.tags.includes('boss') && def !== 'gargoyle') u.data.immune = false;
    }
    if (om.length) u.tint = [...om[0].tint, 0.55];
    else if (d.tint) u.tint = d.tint;
    d.init?.(w, u);
    w.addUnit(u);
    return u;
  }
  /** On the Last Night, and far enough down, some things have stopped minding fire, or cold, or worse. */
  private immunities(w: World, res: Partial<Record<Elem, number>>, rank: number): Elem[] {
    if (rank === 3 || (this.ch.night < 2 && !(this.zone?.id.startsWith('deep:') && w.hooks.areaLevel >= 60))) return [];
    const l = (['fire', 'cold', 'light', 'pois'] as Elem[]).filter(e => (res[e] ?? 0) >= 45).slice(0, 1);
    if (rank) {
      const e = w.rng.pick(['fire', 'cold', 'light', 'pois'] as Elem[]);
      if (!l.includes(e)) l.push(e);
    }
    return l.slice(0, MOST);
  }
  addObj(w: World, o: any): Obj {
    const q: Obj = {
      id: nextId(),
      kind: o.kind,
      x: o.x,
      y: o.y,
      a: o.a ?? 0,
      model: o.model ?? '',
      state: 0,
      r: o.r ?? 0.5,
      name: o.name ?? '',
      data: { ...(o.data ?? {}) },
      t: 0,
      hp: o.hp,
      light: o.light,
      scale: o.scale ?? 1,
      blocks: o.blocks,
    };
    w.objs.push(q);
    return q;
  }

  /** Move the player (and whoever follows them) to a zone. */
  enter(
    id: string,
    how: 'entry' | 'back' | 'waypoint' | 'portal' | 'respawn' | 'side',
    pos?: { x: number; y: number },
  ) {
    const from = this.zone?.id;
    const u = this.u;
    const old = this.w;
    const party: Unit[] = [];
    if (old) {
      for (const q of old.units) if (q.owner === u && !q.dead && !q.data.still && !q.data.hire) party.push(q);
      old.units = old.units.filter(q => q !== u && q.owner !== u);
      old.projs = [];
      old.zones = [];
      old.events = [];
    }
    const z = this.zoneDef(id);
    this.zone = z;
    let w = this.worlds.get(id);
    if (!w) {
      w = this.build(z);
      this.worlds.set(id, w);
    } else {
      this.worlds.delete(id);
      this.worlds.set(id, w);
    }
    // What nobody watches, the Night rewrites: only the last few places are remembered.
    while (this.worlds.size > 6) {
      const k = [...this.worlds.keys()].find(
        k => k !== id && k !== 'lanthorn' && k !== this.portal?.zone && k !== this.ch.grave?.zone,
      );
      if (!k) break;
      this.worlds.delete(k);
    }
    // every place keeps its own clock, so what is timed by it is moved over: whatever was left to wait is still what is left
    if (old && old !== w) for (const q of [u, ...party]) carry(q, w.time - old.time);
    this.w = w;
    w.player = u;
    const L = w.level;
    let p: { x: number; y: number; a?: number } = L.entry;
    if (pos) p = pos;
    else if (how === 'back' && L.backEntry) p = L.backEntry;
    else if ((how === 'waypoint' || how === 'respawn') && L.waypoint)
      p = { x: L.waypoint.x + 1.3, y: L.waypoint.y + 1.3 };
    else if (how === 'side') {
      const e = L.exits.find(e => e.to === from);
      if (e) p = { x: e.x + 1.4, y: e.y + 1.4 };
    }
    if (how === 'respawn') p = { x: 31.4, y: 30.2 };
    const f = L.nav.nearestFree(p.x, p.y, u.r, 6) ?? p;
    u.x = u.px = f.x;
    u.y = u.py = f.y;
    u.a = p.a ?? 0.78;
    u.act = null;
    u.kx = u.ky = 0;
    u.z = 0;
    u.invuln = 1.6;
    u.stun = u.root = u.fear = u.stagger = 0;
    w.units.push(u);
    w.byId.set(u.id, u);
    u.data.path = null;
    u.dirty = true;
    for (const m of party) {
      const g = L.nav.nearestFree(u.x + this.r.range(-1.5, 1.5), u.y + this.r.range(-1.5, 1.5), m.r, 4) ?? u;
      m.x = m.px = g.x;
      m.y = m.py = g.y;
      m.act = null;
      m.data.path = null;
      m.data.tgt = null;
      w.units.push(m);
      w.byId.set(m.id, m);
    }
    this.ctl.reset();
    this.opens = 0;
    this.stood = -1;
    this.bell = null;
    this.boss = null;
    this.timers = [];
    this.floorOmens = (w as any).omens ?? [];
    w.dropBuff(u, 'floor');
    w.dropBuff(u, 'mercy');
    const fell = this.ch.falls;
    if (fell && !this.inTown && id !== fell.zone && (id.startsWith('deep:') || z.lvl > (ZONES[fell.zone]?.lvl ?? 0)))
      delete this.ch.falls;
    const soft = this.mercy();
    if (soft) {
      const name = `You have fallen here before. Blows are ${soft}% lighter until you are through.`;
      w.buff(u, { id: 'mercy', name, icon: 'shrine_ward', dur: 1e9, mods: [['dmgTaken', -soft]] });
      this.toast(name, 'gold');
    }
    const pm = this.floorOmens.flatMap(o => o.p ?? []);
    const deep = id.startsWith('deep:') ? +id.slice(5) : 0;
    if (deep) {
      pm.push(['mf', Math.min(120, deep * 4)]);
      this.ch.deepest = Math.max(this.ch.deepest, deep);
    }
    if (pm.length) {
      w.buff(u, { id: 'floor', dur: 1e9, mods: pm, hidden: true });
    }
    this.ch.zone = id;
    if (this.inTown) {
      u.hp = u.maxHp;
      u.mp = u.maxMp;
      this.shops = {};
      this.sold = [];
    } else for (const q of QUESTS) if (q.zone === id && this.canOffer(q.id) && this.q(q.id).s === 0) this.accept(q.id);
    if (z.wp && !this.inTown && how === 'waypoint') this.learnWaypoint();
    this.addHire();
    this.placeGrave(w);
    this.placePortal(w);
    this.scenes.enter();
    w.refresh(u);
    this.reveal();
    this.emit('travel', { zone: id, from, name: z.name, sub: z.sub, lvl: this.areaLevel(z), omens: this.floorOmens });
    this.save();
  }

  travelWaypoint(id: string) {
    if (!this.ch.wps.includes(id) && !id.startsWith('deep:')) return;
    if (id === this.zone.id) return;
    this.enter(id, 'waypoint');
  }
  learnWaypoint() {
    const id = this.zone.id;
    if (this.ch.wps.includes(id)) return false;
    this.ch.wps.push(id);
    this.toast(`The bell at ${this.zone.name} will answer you now`, 'gold');
    this.save();
    return true;
  }
  castPortal() {
    if (this.inTown || this.dead || this.u.act) return;
    const w = this.w,
      u = this.u;
    if ((u.cds.portal ?? 0) > w.time) return;
    u.cds.portal = w.time + 3;
    this.ctl.reset();
    w.startAction(u, {
      id: 'portal',
      anim: 'castUp',
      t: 0,
      dur: 1.1,
      hit: 0.9,
      fired: false,
      aim: { x: u.x, y: u.y, a: u.a, target: null },
      lvl: 1,
      rate: 1,
      skill: {
        id: 'portal',
        name: 'Homeward Bell',
        cls: '',
        tree: 0,
        tier: 0,
        icon: '',
        desc: '',
        fire: () => {
          const f = w.level.nav.nearestFree(u.x + 0.9, u.y - 0.9, 0.5, 4) ?? u;
          this.portal = { zone: this.zone.id, x: f.x, y: f.y };
          w.objs = w.objs.filter(o => o.kind !== 'portal');
          this.placePortal(w);
          w.fx('portal', f.x, f.y);
          const town = this.worlds.get('lanthorn');
          if (town) town.objs = town.objs.filter(o => o.kind !== 'portal');
        },
      },
    });
  }
  private placePortal(w: World) {
    w.objs = w.objs.filter(o => o.kind !== 'portal');
    const p = this.portal;
    if (!p) return;
    if (this.inTown)
      this.addObj(w, {
        kind: 'portal',
        x: 30.2,
        y: 34.8,
        a: 0.78,
        model: 'portal',
        r: 0.7,
        name: this.zoneDef(p.zone).name,
        data: { to: p.zone, x: p.x, y: p.y },
        light: [0.9, 0.9, 1.6, 6],
      });
    else if (p.zone === this.zone.id)
      this.addObj(w, {
        kind: 'portal',
        x: p.x,
        y: p.y,
        a: 0.78,
        model: 'portal',
        r: 0.7,
        name: 'Lanthorn',
        data: { to: 'lanthorn' },
        light: [0.9, 0.9, 1.6, 6],
      });
  }
  private placeGrave(w: World) {
    const g = this.ch.grave;
    w.objs = w.objs.filter(o => o.kind !== 'mygrave');
    if (!g || g.zone !== this.zone.id) return;
    let x = g.x,
      y = g.y;
    if (g.seed !== this.seed) {
      const e = w.level.entry;
      x = e.x + 2;
      y = e.y + 2;
    }
    const f = w.level.nav.nearestFree(x, y, 0.7, 6) ?? { x, y };
    this.addObj(w, {
      kind: 'mygrave',
      x: f.x,
      y: f.y,
      a: 0.78,
      model: 'digmound',
      r: 0.9,
      name: `${this.ch.name}, lately of this parish`,
      data: {},
      light: [1.4, 1, 0.5, 5],
    });
  }

  // ------------------------------------------------------------------ frame
  step(dt = 1 / 60) {
    if (this.paused) return;
    const w = this.w,
      u = this.u;
    this.ch.time += dt;
    w.step(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= dt;
      if (t.t <= 0) {
        this.timers.splice(i, 1);
        t.f();
      }
    }
    if (this.w !== w) return;
    this.exploreT -= dt;
    if (this.exploreT <= 0) {
      this.exploreT = 0.2;
      this.reveal();
      this.watchBoss();
      this.sights();
      const sig = keepsIn(this.ch)
        .map(k => k.id)
        .join();
      if (sig !== this.keepSig) {
        this.keepSig = sig;
        u.dirty = true;
      }
      if (this.zone.id === 'barrowhole') this.checkBarrow();
    }
    this.saveT -= dt;
    if (this.saveT <= 0) this.save();
    if (this.bell) this.stepBell(dt);
    if (this.dawnTown > 0 && (this.dawnTown -= dt) <= 0) this.scenes.dusk();
    this.scenes.step(dt);
    if (u.dead) return;
    this.breathe(dt);
    // magnetised pickups
    for (let i = w.items.length - 1; i >= 0; i--) {
      const g = w.items[i];
      if (g.item || g.t < 0.35) continue;
      const dx = u.x - g.x,
        dy = u.y - g.y,
        d = Math.hypot(dx, dy);
      if (d > 2.1) continue;
      if (g.orb && this.phialsFull(g.orb)) continue;
      if (d < 0.6) this.pick(g);
      else {
        const k = Math.min(1, (dt * 9) / d);
        g.x += dx * k;
        g.y += dy * k;
      }
    }
    this.fullT = Math.max(0, this.fullT - dt);
    if (this.gather !== 'off') this.sweep(dt);
    this.doorways();
  }
  /** Running tires you. Fighting, walking and standing about give it back. Nobody is tired in Lanthorn. */
  tireless = false;
  private keepSig = '';
  private breathe(dt: number) {
    const u = this.u,
      D = u.data,
      max = D.stamMax ?? 80;
    if (this.tireless || this.inTown) {
      D.stam = max;
      D.winded = false;
    } else if (u.moving && !u.act && !D.amble && !D.winded) D.stam = Math.max(0, D.stam - 4.4 * dt);
    else D.stam = Math.min(max, D.stam + (u.moving ? 7 : 18) * dt);
    if (D.stam <= 0 && !D.winded) {
      D.winded = true;
      this.w.emit('winded');
    } else if (D.winded && D.stam >= max * 0.3) D.winded = false;
    D.walk = !!D.amble || !!D.winded;
  }
  /** What is picked up just by walking near it. Gold and phials always are. The page sets this from the player's options. */
  gather: 'all' | 'good' | 'off' = 'off';
  private fullT = 0;
  /** Things worth having come to hand by themselves; what was put down on purpose, or does not fit, stays where it lies. */
  private sweep(dt: number) {
    const w = this.w,
      u = this.u,
      ch = this.ch;
    let full = false;
    for (const g of w.items.slice()) {
      if (!g.item || g.left || g.t < 0.5) continue;
      const dx = u.x - g.x,
        dy = u.y - g.y,
        d = Math.hypot(dx, dy);
      if (d > 2.4 || !w.sees(u.x, u.y, g.x, g.y)) continue;
      const it = g.item as Item;
      const bare = this.fitsHand(it);
      if (this.gather === 'good' && it.q === 0 && !it.so && !loose(it.fam) && !bare) continue;
      if (!bare && !roomFor(ch.inv, INV_W, INV_H, it)) {
        full = true;
        continue;
      }
      if (d < 0.7) this.pick(g);
      else {
        const k = Math.min(1, (dt * 8) / d);
        g.x += dx * k;
        g.y += dy * k;
      }
    }
    if (full && this.fullT <= 0) this.toast('Your bag is full', 'bad');
    if (full) this.fullT = 12;
  }
  /** The empty place on the body that this thing could go straight to, if there is one. */
  private fitsHand(it: Item): Slot | null {
    const ch = this.ch;
    if (loose(it.fam)) return null;
    const own = BASES[it.fam].slot,
      s = own === 'ring1' && ch.gear.ring1 ? 'ring2' : own;
    return !ch.gear[s] &&
      !wearable(ch, it, s) &&
      !(s === 'off' && handsClash(ch.gear.weapon, it)) &&
      !(s === 'weapon' && handsClash(it, ch.gear.off))
      ? s
      : null;
  }
  /** Doorways take you through only when you mean it: arrive, step well clear, then walk into one. Whoever only came to a stand has to tread on the threshold, so that a first step to one side is not a step back. A thumb that never left the stick means nothing. */
  private doorways() {
    const u = this.u,
      L = this.w.level;
    let near = -1,
      nd = 1e9;
    L.exits.forEach((e, i) => {
      const d = Math.hypot(e.x - u.x, e.y - u.y);
      if (d < nd) {
        nd = d;
        near = i;
      }
    });
    if (nd > 2.6) {
      this.opens = 0.95;
      return;
    }
    if (u.moving || u.act) this.stood = -1;
    else if (this.stood < 0) this.stood = this.w.time;
    else if (this.w.time - this.stood > 0.25) this.opens = Math.max(this.opens, 0.4);
    if (nd > this.opens || !u.moving || u.act) return;
    // reaching for something beside the gate is not leaving
    const want = this.ctl.i.thing;
    if (want && want.k !== 'exit') return;
    const e = L.exits[near],
      toward = (e.x - u.px) * (u.x - u.px) + (e.y - u.py) * (u.y - u.py);
    if (toward <= 0) return;
    this.opens = 0;
    this.takeExit(near);
  }
  /** What this one does not feel at all. */
  immune(u: Unit): Elem[] {
    return immune(u);
  }
  /** Somebody who does not mind fire, or cold, or worse, has come into view: said once for each, before anything has been spent on them. */
  private sights() {
    const w = this.w,
      p = this.u,
      met: Set<string> = ((w as any).met ??= new Set<string>());
    for (const q of w.active) {
      if (q.team !== 1 || q.dead || q.data.seen !== undefined || q.data.dormant || q.data.buried) continue;
      const l = immune(q);
      if (!l.length || Math.hypot(q.x - p.x, q.y - p.y) > 13 || !w.sees(p.x, p.y, q.x, q.y)) continue;
      const k = q.def + ':' + l.join();
      q.data.seen = w.time;
      this.emit('sight', { u: q.id, e: l, fresh: !met.has(k) });
      met.add(k);
    }
  }
  private reveal() {
    const u = this.u,
      w = this.w;
    const R = this.zone.los ? 10.5 : 15;
    w.level.explore(
      u.x,
      u.y,
      R,
      (x, y) =>
        !this.zone.los ||
        w.sees(u.x, u.y, x, y) ||
        (w.level.solidAt(x, y) && w.sees(u.x, u.y, x + Math.sign(u.x - x) * 0.9, y + Math.sign(u.y - y) * 0.9)),
    );
  }
  private watchBoss() {
    const w = this.w;
    const b = w.units.find(q => q.boss && !q.dead) ?? null;
    if (b && !b.data.dormant && !b.data.said) {
      b.data.said = true;
      b.data.mids = 0;
      b.data.immune = false;
      this.boss = b;
      this.emit('boss', { u: b.id, name: b.name, title: MONSTERS[b.def].title });
      (BOSS_LINES[b.def]?.wake ?? []).forEach((s, i) =>
        this.later(0.6 + i * 3.2, () => this.emit('bark', { u: b.id, who: b.name, s })),
      );
    }
    if (this.boss && (this.boss.dead || !w.units.includes(this.boss))) this.boss = null;
  }

  // ------------------------------------------------------------------ interaction
  locate(t: Thing): { x: number; y: number; r: number } | null {
    const w = this.w;
    if (t.k === 'item') {
      const g = w.items.find(q => q.id === t.id);
      return g ? { x: g.x, y: g.y, r: 0.75 } : null;
    }
    if (t.k === 'npc') {
      const n = w.get(t.id);
      return n ? { x: n.x, y: n.y, r: 1.75 } : null;
    }
    if (t.k === 'exit') {
      const e = w.level.exits[t.id];
      return e ? { x: e.x, y: e.y, r: 1.35 } : null;
    }
    const o = w.objs.find(q => q.id === t.id);
    return o && this.usable(o) ? { x: o.x, y: o.y, r: o.r + 0.95 } : null;
  }
  usable(o: Obj) {
    if (o.kind === 'scene' || o.kind === 'lamp') return false;
    if (o.kind === 'waypoint' || o.kind === 'stash' || o.kind === 'portal' || o.kind === 'epitaph') return true;
    if (o.kind === 'bigbell') return o.state === 0 && this.q('silentbell').s === 1;
    if (o.kind === 'cocoon') return o.state === 0;
    return o.state === 0;
  }
  interact(t: Thing) {
    const w = this.w;
    if (t.k === 'item') {
      const g = w.items.find(q => q.id === t.id);
      if (g) this.pick(g);
      return;
    }
    if (t.k === 'npc') {
      const n = w.get(t.id);
      if (n) {
        n.a = Math.atan2(this.u.x - n.x, this.u.y - n.y);
        this.emit('talk', { npc: n.def, u: n.id });
      }
      return;
    }
    if (t.k === 'exit') {
      this.takeExit(t.id);
      return;
    }
    const o = w.objs.find(q => q.id === t.id);
    if (o && this.usable(o)) this.useObj(o);
  }
  interactNearest() {
    const n = this.nearestThing(2.4);
    if (n) {
      this.ctl.i.thing = n;
    }
  }
  nearestThing(r: number): Thing | null {
    const w = this.w,
      u = this.u;
    let b: Thing | null = null,
      bd = r;
    const t = (k: Thing['k'], id: number, x: number, y: number, bias = 0) => {
      const d = Math.hypot(x - u.x, y - u.y) + bias;
      if (d < bd) {
        bd = d;
        b = { k, id };
      }
    };
    for (const g of w.items) if (g.item) t('item', g.id, g.x, g.y, -0.3);
    for (const q of w.units) if (q.kind === 'npc') t('npc', q.id, q.x, q.y);
    for (const o of w.objs) if (o.kind !== 'urn' && this.usable(o)) t('obj', o.id, o.x, o.y);
    w.level.exits.forEach((e, i) => t('exit', i, e.x, e.y));
    return b;
  }
  exitLocked(i: number) {
    const e = this.w.level.exits[i];
    return (
      !e.back &&
      !!this.zone.boss &&
      (this.w.units.some(q => q.boss && !q.dead) || (this.zone.id === 'barrow2' && this.q('buriedsun').s < 2))
    );
  }
  takeExit(i: number) {
    const e = this.w.level.exits[i];
    if (!e) return;
    if (this.exitLocked(i)) {
      this.toast('It is nailed shut. Someone has the nail.', 'bad');
      return;
    }
    let to = e.to;
    if (to === 'deep') {
      if (!this.ch.nights) {
        return;
      }
      to = deepId(1);
    }
    const back = e.back;
    const side = this.zone.side === to || ZONES[to]?.side === this.zone.id;
    const how = side && !this.zoneDef(this.zone.id).side ? 'side' : back ? 'back' : 'entry';
    this.pass(() => this.enter(to, how));
  }
  /** The app can put a shutter in front of a journey. Without one it happens at once. */
  private pass(go: () => void) {
    if (this.gate) this.gate(go);
    else go();
  }

  private useObj(o: Obj) {
    const w = this.w,
      u = this.u,
      r = w.rng,
      ch = this.ch;
    const lvl = w.hooks.areaLevel;
    const mf = u.st.mf;
    switch (o.kind) {
      case 'urn':
        w.fx('smash', o.x, o.y, { m: o.model });
        if (r.chance(0.22)) this.dropGold(o.x, o.y, Math.ceil(goldDrop(r, lvl, 0) * 0.5));
        if (r.chance(0.07)) this.dropPhial(o.x, o.y);
        if (r.chance(0.03)) this.dropItem(o.x, o.y, rollItem(r, lvl, 0, mf, ch.cls));
        return;
      case 'waypoint': {
        const n = this.learnWaypoint();
        w.fx('toll', o.x, o.y, { r: 8 });
        if (n) for (const t of w.near(o.x, o.y, 9, 1)) if (t.rank < 3) t.fear = 2.5;
        this.emit('openMap', { wp: true });
        return;
      }
      case 'stash':
        this.emit('openStash');
        return;
      case 'portal': {
        const to = o.data.to as string;
        this.pass(() => {
          if (to === 'lanthorn') this.enter('lanthorn', 'portal', { x: 31, y: 35.8 });
          else {
            const p = { x: o.data.x + 0.9, y: o.data.y + 0.9 };
            this.portal = null;
            if (o.data.x === undefined) this.enter(to, 'entry');
            else this.enter(to, 'portal', p);
          }
        });
        return;
      }
      case 'epitaph':
        if (!this.scenes.read(o)) this.emit('read', { title: '', text: o.data.text, k: 'stone' });
        return;
      case 'tome': {
        o.state = 1;
        const un = TOMES.map((_, i) => i).filter(i => !ch.tomes.includes(i));
        const i = un.length ? un[o.data.i % un.length] : o.data.i % TOMES.length;
        if (!ch.tomes.includes(i)) ch.tomes.push(i);
        const left = LITANIES.filter(l => !ch.litanies.includes(l.id));
        let lit;
        if (left.length) {
          lit = left[o.data.i % left.length];
          ch.litanies.push(lit.id);
        }
        this.emit('read', { title: TOMES[i][0], text: TOMES[i][1], k: 'book', lit: lit?.id });
        if (lit) this.later(0.4, () => this.toast(`A litany is written in the margin: ${lit!.name}`, 'gold'));
        this.save();
        return;
      }
      case 'shrine': {
        o.state = 1;
        const S: Record<string, [string, string, Mod[]]> = {
          might: ['Might', 'You hit harder', [['allPct', 35]]],
          haste: [
            'Haste',
            'You are quicker',
            [
              ['ias', 30],
              ['fcr', 30],
              ['ms', 15],
            ],
          ],
          ward: [
            'Warding',
            'You are harder to hurt',
            [
              ['armorPct', 70],
              ['resAll', 20],
            ],
          ],
          lantern: [
            'Light',
            'You see further, and better',
            [
              ['light', 5],
              ['crit', 10],
            ],
          ],
          plenty: [
            'Plenty',
            'Better luck for a while',
            [
              ['mf', 100],
              ['gf', 100],
            ],
          ],
          spirit: ['Breath', 'Your mana returns at a rush', [['manaRegen', 350]]],
          ember: ['Embers', 'The Ember stirs', []],
        };
        const [n, t, m] = S[o.data.k];
        if (o.data.k === 'ember') this.ember(50, true);
        else w.buff(u, { id: 'shrine', name: 'Shrine of ' + n, icon: 'shrine_' + o.data.k, dur: 75, mods: m });
        this.toast(`Shrine of ${n}. ${t}.`, 'gold');
        w.fx('shrine', o.x, o.y, { k: o.data.k });
        return;
      }
      case 'chest': {
        o.state = 1;
        w.fx('open', o.x, o.y);
        const n = o.data.good ? 3 : r.int(1, 2);
        for (let i = 0; i < n; i++)
          this.dropItem(
            o.x,
            o.y + 0.9,
            rollItem(r, lvl, o.data.good ? 2 : 1, mf, ch.cls, o.data.good && i === 0 ? 2 : i === 0 ? 1 : 0),
          );
        if (r.chance(o.data.good ? 0.7 : 0.22)) this.dropItem(o.x, o.y + 0.9, makeRelic(r, lvl));
        this.dropGold(o.x, o.y + 0.8, goldDrop(r, lvl, o.data.good ? 2 : 1));
        if (r.chance(0.4)) this.dropPhial(o.x, o.y + 0.8);
        return;
      }
      case 'grave': {
        if (u.act) return;
        o.state = 1;
        const sarco = o.data.sarco;
        w.startAction(u, {
          id: 'dig',
          anim: sarco ? 'push' : 'dig',
          t: 0,
          dur: 1,
          hit: 0.75,
          fired: false,
          aim: { x: o.x, y: o.y, a: Math.atan2(o.x - u.x, o.y - u.y), target: null },
          lvl: 1,
          rate: 1,
          skill: { id: 'dig', name: '', cls: '', tree: 0, tier: 0, icon: '', desc: '', fire: () => this.openGrave(o) },
        });
        return;
      }
      case 'mygrave': {
        o.state = 1;
        const g = ch.grave;
        if (g) {
          ch.grave = null;
          ch.gold += g.gold;
          this.gainXp(g.xp, true);
          w.fx('open', o.x, o.y);
          this.toast(
            `You take back what was yours. ${g.gold} gold${g.xp ? ', and what you had learned' : ''}.`,
            'gold',
          );
          this.save();
        }
        return;
      }
      case 'bigbell': {
        if (this.q('silentbell').s !== 1 || o.state) return;
        o.state = 1;
        this.bell = { t: 46, next: 1.5, toll: 0.1, x: o.x, y: o.y };
        this.emit('event', { k: 'bell', dur: 46 });
        return;
      }
      case 'cocoon': {
        o.state = 1;
        w.fx('ignite', o.x, o.y);
        w.zone({
          owner: u,
          x: o.x,
          y: o.y,
          r: 1.7,
          dur: 6,
          tick: 0.5,
          art: 'fire',
          dmg: { fire: mobHp(lvl) * 0.12 },
          opts: { dot: true, noCrit: true, quiet: true },
        });
        this.ambush(o.x, o.y, 'lampmoth', 5);
        if (this.q('lampmoths').s === 0) this.accept('lampmoths');
        this.progress('lampmoths');
        return;
      }
      case 'tenebrae': {
        o.state = 1;
        o.light = undefined;
        w.fx('snuff', o.x, o.y);
        if (this.q('tenebrae').s === 0) this.accept('tenebrae');
        const left = 4 - this.q('tenebrae').n;
        this.progress('tenebrae');
        if (left > 0) this.ambush(o.x, o.y, r.weighted(this.zone.mobs, m => m[1])[0], 3);
        else {
          w.fx('toll', o.x, o.y, { r: 14 });
          w.emit('shake', { a: 0.5, x: o.x, y: o.y });
          for (const t of w.near(u.x, u.y, 14, 1)) t.fear = 3;
          const c = w.level.nav.nearestFree(o.x + 1.4, o.y + 1.4, 0.7, 5) ?? o;
          this.addObj(w, {
            kind: 'chest',
            x: c.x,
            y: c.y,
            a: 0.78,
            model: 'chest1',
            r: 0.6,
            name: 'Reliquary',
            data: { good: true },
            light: [1.6, 1.1, 0.4, 4],
          });
        }
        return;
      }
      case 'cage': {
        o.state = 1;
        w.fx('open', o.x, o.y);
        if (this.q('lostshift').s === 0) this.accept('lostshift');
        const says = [
          'Is it still dark up there? Good. Good. Too bright down here.',
          'Tell Maud the form was fine. It was the hole that was wrong.',
          'There\u2019s one of him at the bottom. Don\u2019t look at him. He likes it.',
        ];
        this.emit('bark', { x: o.x, y: o.y, who: 'A miner', s: says[this.q('lostshift').n % 3] });
        this.progress('lostshift');
        this.ambush(o.x, o.y, 'delver', 3);
        return;
      }
    }
  }
  private openGrave(o: Obj) {
    const w = this.w,
      u = this.u,
      r = w.rng,
      lvl = w.hooks.areaLevel;
    w.fx('dig', o.x, o.y);
    const dig = u.data.powers?.has('digger');
    const act = this.zone.act;
    const up =
      act <= 1 ? ['gravewoken', 'marrowman'] : act === 2 ? ['fenwretch', 'gravewoken'] : ['cinderdead', 'marrowman'];
    if (o.data.warm && r.chance(0.7)) {
      this.ambush(o.x, o.y, r.pick(up), r.int(2, 3), 0.8);
      if (r.chance(0.25)) this.later(0.2, () => this.toast('It was occupied.', ''));
    }
    const n = (o.data.good ? 2 : r.chance(0.62) ? 1 : 0) + (dig ? 1 : 0);
    for (let i = 0; i < n; i++)
      this.dropItem(
        o.x,
        o.y + 0.6,
        rollItem(r, lvl, o.data.good ? 2 : 1, u.st.mf, this.ch.cls, o.data.good || (dig && i === 0) ? 1 : 0),
      );
    if (r.chance(o.data.good ? 0.45 : 0.12)) this.dropItem(o.x, o.y + 0.6, makeRelic(r, lvl));
    this.dropGold(o.x, o.y + 0.5, goldDrop(r, lvl, 1));
    if (r.chance(0.25)) this.dropPhial(o.x, o.y + 0.5);
  }
  private ambush(x: number, y: number, def: string, n: number, d = 2.4) {
    const w = this.w;
    const o = w.rng.next() * TAU;
    for (let i = 0; i < n; i++) {
      const a = o + (i / n) * TAU;
      const m = this.spawnMonster(w, def, x + Math.cos(a) * d, y + Math.sin(a) * d, { aggro: true });
      m.spawnT = 0.7;
      m.xpv *= 0.6;
      if (MONSTERS[def].rise) w.fx('rise', m.x, m.y);
    }
  }
  private stepBell(dt: number) {
    const b = this.bell!,
      w = this.w,
      u = this.u;
    if (u.dead) {
      this.bell = null;
      const o = w.objs.find(o => o.kind === 'bigbell');
      if (o) o.state = 0;
      return;
    }
    if (Math.hypot(u.x - b.x, u.y - b.y) > 24) {
      this.bell = null;
      const o = w.objs.find(o => o.kind === 'bigbell');
      if (o) o.state = 0;
      this.toast('The bell falls silent. You walked away from it.', 'bad');
      this.emit('event', { k: 'bell', dur: 0 });
      return;
    }
    b.t -= dt;
    b.next -= dt;
    b.toll -= dt;
    if (b.toll <= 0) {
      b.toll = 6.5;
      w.fx('toll', b.x, b.y, { r: 9 });
      w.emit('shake', { a: 0.18, x: b.x, y: b.y });
      this.emit('sound', { k: 'bigbell' });
      for (const t of w.near(b.x, b.y, 5, 1)) {
        w.stun(t, 0.7);
        w.hit(u, t, { rad: mobHp(w.hooks.areaLevel) * 0.22 }, { proc: true, noCrit: true });
      }
    }
    if (b.next <= 0 && b.t > 6) {
      b.next = 5.6;
      const def = w.rng.weighted(this.zone.mobs, m => m[1])[0];
      if (w.near(b.x, b.y, 18, 1).length < 18) this.ambush(b.x, b.y, def, w.rng.int(3, 5), 9);
    }
    if (b.t <= 0) {
      this.bell = null;
      w.fx('toll', b.x, b.y, { r: 18 });
      w.emit('shake', { a: 0.5, x: b.x, y: b.y });
      for (const t of w.near(b.x, b.y, 18, 1))
        if (t.rank < 2) w.hit(u, t, { rad: t.maxHp * 2 }, { proc: true, noCrit: true });
      this.emit('event', { k: 'bell', dur: 0 });
      this.progress('silentbell');
    }
  }
  bellLeft() {
    return this.bell ? this.bell.t : 0;
  }
  private checkBarrow() {
    const q = this.q('warmground');
    if (q.s !== 1) return;
    const n = this.w.units.filter(m => m.team === 1 && !m.dead).length;
    if (q.n !== n) {
      q.n = n;
      if (n === 5) this.toast('Only a few are left', 'gold');
    }
    if (n === 0) this.finish('warmground');
  }

  // ------------------------------------------------------------------ loot
  dropItem(x: number, y: number, it: Item, left = false) {
    const p = this.scatter(x, y);
    it.fresh = true;
    this.w.items.push({ id: nextId(), x: p.x, y: p.y, item: it, t: 0, ...(left ? { left } : {}) });
    this.w.emit('drop', { x: p.x, y: p.y, q: it.q, relic: !!it.relic });
  }
  dropGold(x: number, y: number, n: number) {
    const v = Math.max(1, Math.round(n * (1 + this.u.st.gf / 100)));
    const p = this.scatter(x, y);
    this.w.items.push({ id: nextId(), x: p.x, y: p.y, gold: v, t: 0 });
    this.w.emit('drop', { x: p.x, y: p.y, gold: v });
  }
  dropPhial(x: number, y: number) {
    const red = this.ch.red <= this.ch.blue || this.r.chance(0.55);
    const p = this.scatter(x, y);
    this.w.items.push({ id: nextId(), x: p.x, y: p.y, orb: red ? 'life' : 'mana', t: 0 });
    this.w.emit('drop', { x: p.x, y: p.y, orb: 1 });
  }
  private scatter(x: number, y: number) {
    const w = this.w;
    for (let i = 0; i < 12; i++) {
      const a = w.rng.next() * TAU,
        d = 0.35 + i * 0.11 + w.rng.next() * 0.5;
      const p = w.level.nav.nearestFree(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.25, 2);
      if (p && w.sees(x, y, p.x, p.y) && !w.items.some(g => Math.hypot(g.x - p.x, g.y - p.y) < 0.5)) return p;
    }
    return w.level.nav.nearestFree(x, y, 0.25, 4) ?? { x, y };
  }
  private phialsFull(k: 'life' | 'mana') {
    return this.ch[k === 'life' ? 'red' : 'blue'] >= phialCap(this.ch, this.u);
  }
  /** Off the ground, once. False if it is not there any more, and then nobody gets anything for it. */
  private lift(g: GroundItem): boolean {
    const i = this.w.items.indexOf(g);
    if (i < 0) return false;
    this.w.items.splice(i, 1);
    return true;
  }
  /** Everything that is picked up comes through here, whether the lantern pulled it in or it was asked for by name. True if it was had. */
  pick(g: GroundItem): boolean {
    const ch = this.ch,
      it = g.item as Item;
    if (!this.w.items.includes(g)) return false;
    if (!it) {
      if (g.orb && this.phialsFull(g.orb)) {
        if (this.fullT <= 0) this.toast(`You cannot carry another ${g.orb === 'life' ? 'red' : 'blue'} phial`, 'bad');
        this.fullT = 2;
        return false;
      }
      this.lift(g);
      if (g.gold) {
        ch.gold += g.gold;
        this.w.emit('gold', { n: g.gold });
      }
      if (g.orb) {
        if (g.orb === 'life') ch.red++;
        else ch.blue++;
        this.w.emit('phial', { k: g.orb });
      }
      return true;
    }
    const s = this.fitsHand(it);
    // An empty hand is an invitation: put on the first usable thing straight away.
    if (s) {
      ch.gear[s] = it;
      this.u.dirty = true;
      this.w.emit('equip', { fam: it.fam });
      this.emit('gear');
    } else if (!place(ch.inv, INV_W, INV_H, it)) {
      this.toast('You cannot carry any more', 'bad');
      return false;
    }
    this.lift(g);
    this.w.emit('pickup', { q: it.q, relic: !!it.relic });
    if (it.uniq && !ch.found.includes(it.uniq)) ch.found.push(it.uniq);
    if (it.piece && !ch.found.includes(it.piece)) ch.found.push(it.piece);
    this.emit('got', { it, took: true });
    return true;
  }

  // ------------------------------------------------------------------ progress
  ember(n: number, raw = false) {
    const ch = this.ch;
    if (n <= 0 || this.w.dawn > 0) return;
    const b = ch.ember;
    ch.ember = Math.min(100, ch.ember + (raw ? n : n * (1 + this.u.st.ember / 100)));
    if (b < 100 && ch.ember >= 100) this.emit('emberFull');
  }
  gainXp(n: number, raw = false) {
    const ch = this.ch;
    if (ch.lvl >= MAX_LEVEL) return;
    ch.xp += Math.round(n * (raw ? 1 : 1 + this.u.st.xp / 100));
    while (ch.lvl < MAX_LEVEL && ch.xp >= xpNext(ch.lvl)) {
      ch.xp -= xpNext(ch.lvl);
      ch.lvl++;
      ch.ap += 5;
      ch.sp += 1;
      const u = this.u;
      u.dirty = true;
      this.w.refresh(u);
      u.hp = u.maxHp;
      u.mp = u.maxMp;
      this.w.fx('levelup', u.x, u.y, { u: u.id });
      this.emit('levelup', { lvl: ch.lvl });
      this.save();
    }
  }
  private onKill(w: World, v: Unit, k: Unit | null) {
    if (v.team !== 1) {
      if (v.data.hire && this.ch.hire) {
        this.ch.hire.dead = true;
        this.toast(`${this.ch.hire.name} has fallen. Maud can send another.`, 'bad');
      }
      return;
    }
    if (w !== this.w) return;
    const ch = this.ch,
      u = this.u,
      r = w.rng;
    const mine = !k || k === u || k.owner === u || true;
    if (!mine) return;
    ch.kills++;
    ch.foes[v.def] = (ch.foes[v.def] ?? 0) + 1;
    const diff = ch.lvl - v.lvl;
    const kx = diff > 5 ? clamp(1 - (diff - 5) * 0.12, 0.04, 1) : diff < 0 ? 1 + Math.min(0.6, -diff * 0.12) : 1;
    // whoever falls behind learns faster
    if (!u.dead) this.gainXp(v.xpv * kx);
    const worth: number = v.data.worth ?? 1;
    this.ember([1.5, 4, 10, 40][v.rank] * worth);
    if (v.xpv <= 0) return;
    const lvl = v.lvl,
      luck = u.st.mf;
    // where there are fewer of them, now and then one carries what two would have
    for (let i = worth > 1 && r.chance(worth - 1) ? 2 : 1; i > 0; i--) {
      const it = rollDrops(r, lvl, v.rank, luck, ch.cls, this.ch.lvl < 3 ? 1.9 : 1);
      for (const q of it) this.dropItem(v.x, v.y, q);
      if (r.chance([0.24, 0.5, 1, 1][v.rank])) this.dropGold(v.x, v.y, goldDrop(r, lvl, v.rank));
      const need = 1 - ch.red / Math.max(1, phialCap(ch, u));
      if (r.chance([0.045 + need * 0.05, 0.2, 0.7, 1][v.rank])) this.dropPhial(v.x, v.y);
    }
    if (v.rank === 3) {
      this.dropPhial(v.x, v.y);
      this.dropPhial(v.x, v.y);
      this.onBoss(v);
    }
  }
  private onBoss(v: Unit) {
    const w = this.w;
    if (!this.zone.id.startsWith('deep:')) {
      note(this.ch, 'boss:' + v.def);
      if (v.def === 'mothermarrow') this.clue('marrow');
    }
    const first = this.q(v.def).s < 2;
    (BOSS_LINES[v.def]?.die ?? []).forEach((s, i) =>
      this.later(0.3 + i * 2.6, () => this.emit('bark', { u: v.id, x: v.x, y: v.y, who: v.name, s })),
    );
    this.emit('bossDead', { def: v.def, name: v.name });
    // what they set going ends with them
    // (marked, not removed: this runs while the world is still going through them)
    for (const p of w.projs) if (p.owner?.team === 1) p.dead = true;
    for (const z of w.zones) if (z.owner?.team === 1) z.dead = true;
    if (first && QUEST[v.def]) {
      const it = makeItem(this.r, v.lvl, { q: 3, fam: this.r.pick(UNIQUES.filter(u => u.lvl <= v.lvl + 2)).fam });
      this.later(0.6, () => {
        if (this.w === w) this.dropItem(v.x, v.y, it);
      });
    }
    if (!this.zone.id.startsWith('deep:')) {
      if (QUEST[v.def]) {
        if (this.q(v.def).s === 0) this.accept(v.def, true);
        this.progress(v.def);
      }
      if (v.def === 'sexton') this.scenes.lastPats(v.x, v.y, () => this.riseSun(false));
      if (v.def === 'buriedsun') {
        this.won();
        this.later(5, () => this.ending());
      }
    }
  }
  riseSun(knock = true) {
    const w = this.w;
    if (this.zone.id !== 'barrow2' || this.u.dead || w.units.some(q => q.boss && !q.dead)) return;
    const a = w.level.arena!;
    if (this.q('buriedsun').s === 0) this.accept('buriedsun');
    for (const o of w.objs) if (o.data.sun) o.state = 1;
    w.fx('sunrise', a.x, a.y, { r: 9 });
    w.emit('shake', { a: 0.8, x: a.x, y: a.y });
    if (knock) this.scenes.strike(1);
    this.later(2.6, () => {
      if (this.w !== w || this.u.dead) return;
      const b = this.addBoss(w, 'buriedsun', a.x, a.y + 1.5, false);
      b.spawnT = 1.6;
      b.aggro = true;
      b.data.immune = false;
      for (let i = 0; i < 6; i++) this.dropPhial(a.x + Math.cos(i) * 6, a.y + Math.sin(i) * 6);
    });
  }
  /** The last blow has landed: what it earned is yours at once, and nothing can take you before the story is told. */
  private won() {
    const ch = this.ch,
      u = this.u;
    if (ch.night >= ch.nights) ch.nights = Math.min(3, ch.night + 1);
    u.invuln = Math.max(u.invuln, 8);
    if (!u.dead) u.hp = Math.max(u.hp, 1);
    for (const m of this.w.units) if (m.team === 1 && !m.dead && !m.boss) this.w.kill(m, null, 'rad');
    this.save();
  }
  private ending() {
    const ch = this.ch;
    // (dug up a second time in one Night: it has been told, and it is in the journal)
    if (this.q('buriedsun').s === 3) {
      this.toast('It turns over, and goes back to sleep', 'gold');
      return this.save();
    }
    if (this.dead) this.respawn();
    this.emit('ending', { night: ch.night, more: ch.night < 2 });
    this.save();
  }
  /** After the first half of the ending: home, in at the gate, with the small sun and a morning that goes where it goes. */
  goHome() {
    this.portal = null;
    this.enter('lanthorn', 'back');
  }
  setNight(n: number) {
    const ch = this.ch;
    if (n > Math.min(2, ch.nights)) return;
    ch.night = n;
    ch.quests = {};
    ch.wps = ['lanthorn'];
    this.scenes.forget();
    this.dawnTown = 0;
    this.portal = null;
    ch.grave = null;
    for (const k of [...this.worlds.keys()]) this.worlds.delete(k);
    this.enter('lanthorn', 'respawn');
    this.toast(NIGHTS[n].name + ' falls', 'gold');
  }

  // ------------------------------------------------------------------ quests
  q(id: string) {
    return (this.ch.quests[id] ??= { s: 0, n: 0 });
  }
  canOffer(id: string) {
    const n = QUEST_NEEDS[id];
    return !n || this.q(n).s >= 2;
  }
  accept(id: string, quiet = false) {
    const q = this.q(id);
    if (q.s) return;
    q.s = 1;
    q.n = id === 'warmground' ? -1 : 0;
    if (!quiet) this.emit('quest', { id, k: 'new' });
    this.save();
  }
  progress(id: string, n = 1) {
    const q = this.q(id);
    if (q.s !== 1) return;
    q.n += n;
    const d = QUEST[id];
    if (q.n >= d.count) this.finish(id);
    else this.emit('quest', { id, k: 'step' });
  }
  finish(id: string) {
    const q = this.q(id);
    if (q.s !== 1) return;
    q.s = 2;
    this.emit('quest', { id, k: 'done' });
    this.save();
  }
  turnIn(id: string) {
    const q = this.q(id);
    if (q.s !== 2) return;
    q.s = 3;
    const ch = this.ch,
      r = this.r;
    const l = ch.lvl;
    switch (id) {
      case 'warmground':
      case 'cantorhollin':
        ch.sp++;
        break;
      case 'silentbell':
        ch.hire = { kind: 'watch_pike', name: this.watchName(), dead: false };
        this.addHire();
        break;
      case 'mothermarrow':
        ch.ap += 5;
        this.give(makeRelic(r, l + 6));
        break;
      case 'lampmoths':
        ch.phialMax++;
        ch.red = ch.blue = phialCap(ch, this.u);
        break;
      case 'tenebrae':
        ch.perm.push(['resAll', 10]);
        this.u.dirty = true;
        break;
      case 'lostshift':
        this.give(rollLucky(r, l + 2, ch.cls));
        break;
      case 'siraurel':
        ch.ap += 5;
        break;
      case 'buriedsun':
        this.scenes.laid();
        break;
    }
    this.heard('thanks:' + id);
    this.gainXp(xpNext(l) * 0.18, true);
    ch.gold += Math.round(60 + l * 22);
    this.emit('quest', { id, k: 'paid' });
    this.save();
  }
  give(it: Item) {
    if (!place(this.ch.inv, INV_W, INV_H, it)) this.dropItem(this.u.x, this.u.y, it);
    this.emit('got', { it });
  }
  questsFor(npc: NpcId) {
    const l = QUESTS.filter(q => q.giver === npc);
    return {
      offer: l.filter(q => this.q(q.id).s === 0 && this.canOffer(q.id) && q.id !== 'buriedsun'),
      active: l.filter(q => this.q(q.id).s === 1),
      done: l.filter(q => this.q(q.id).s === 2),
    };
  }
  /** '!' has something to say, '?' owes you something. */
  mark(npc: NpcId): '' | '!' | '?' {
    const q = this.questsFor(npc);
    return q.done.length
      ? '?'
      : q.offer.length || !this.ch.seenTips.includes('met:' + npc) || saying(this.ch, npc)
        ? '!'
        : '';
  }
  tracked() {
    return QUESTS.filter(q => {
      const s = this.q(q.id).s;
      return s === 1 || s === 2;
    });
  }

  // ------------------------------------------------------------------ death
  private onDeath(w: World, k: Unit | null) {
    const ch = this.ch,
      u = this.u;
    this.dead = true;
    ch.deaths++;
    const b = EPITAPH_BITS;
    const name = k?.name ?? 'the dark';
    const by = `${this.r.pick(b.did)} ${/^(The|A|Mother|Sir|Cantor|the)\b/.test(name) || k?.rank === 2 ? name : 'a ' + name}. ${this.r.pick(b.end)}`;
    const gold = Math.round(ch.gold * 0.2),
      xp = Math.round(Math.min(ch.xp, xpNext(ch.lvl) * 0.08));
    if (ch.mortal) {
      ch.fallen = by;
    } else {
      ch.gold -= gold;
      ch.xp -= xp;
      ch.grave = { zone: this.zone.id, x: u.x, y: u.y, gold, xp, seed: this.seed };
      ch.falls = { zone: this.zone.id, n: ch.falls?.zone === this.zone.id ? ch.falls.n + 1 : 1 };
    }
    for (const q of w.units)
      if (q.boss && !q.dead) {
        q.hp = q.maxHp;
      }
    this.emit('death', { by, gold, xp, mortal: ch.mortal, mercy: this.mercy() });
    this.save();
  }
  /** How much lighter the blows are where they keep falling, in per cent. */
  private mercy() {
    const f = this.ch.falls;
    return f && f.zone === this.zone.id && !this.ch.night && !this.ch.mortal && !f.zone.startsWith('deep:')
      ? mercy(f.n)
      : 0;
  }
  respawn() {
    if (!this.dead || this.ch.mortal) return;
    const u = this.u;
    this.dead = false;
    u.dead = false;
    u.deadT = 0;
    u.buffs = [];
    u.form = 'human';
    u.data.fury = 0;
    u.data.threads = 0;
    this.portal = null;
    for (const w of this.worlds.values()) {
      w.dawn = 0;
      for (const q of w.units)
        if (q.boss && !q.dead) {
          q.data.dormant = true;
          q.data.immune = true;
          q.data.said = false;
          q.aggro = false;
          q.hp = q.maxHp;
          q.act = null;
          q.buffs = [];
          q.dirty = true;
          q.data.buried = false;
          if (q.leash) {
            q.x = q.px = q.leash.x;
            q.y = q.py = q.leash.y - 1.5;
          }
        }
    }
    applyStats(this.ch, u);
    u.hp = u.maxHp;
    u.mp = u.maxMp;
    this.ch.red = Math.max(this.ch.red, 2);
    this.enter('lanthorn', 'respawn');
  }

  // ------------------------------------------------------------------ hirelings
  private watchName() {
    return (
      this.r.pick([
        'Odo',
        'Wilf',
        'Mabel',
        'Hawise',
        'Gib',
        'Joan',
        'Perrin',
        'Tibb',
        'Alditha',
        'Hob',
        'Sabine',
        'Jack',
      ]) +
      ' ' +
      this.r.pick(['Pike', 'Marsh', 'Fennel', 'Tolley', 'Garth', 'Lamb', 'Croft', 'Weir', 'Ash', 'Post'])
    );
  }
  hireCost() {
    return Math.round(60 + this.ch.lvl * this.ch.lvl * 2.4 + this.ch.lvl * 18);
  }
  hire(kind: string) {
    const c = this.hireCost();
    if (this.ch.gold < c) return false;
    this.ch.gold -= c;
    const n = this.ch.hire?.kind === kind && this.ch.hire.name ? this.ch.hire.name : this.watchName();
    const k = this.ch.kit;
    if (k?.weapon && k.weapon.fam !== Game.ARMS[kind]) {
      this.stow(k.weapon);
      delete k.weapon;
    }
    this.dismiss();
    this.ch.hire = { kind, name: n, dead: false };
    this.addHire();
    this.save();
    return true;
  }
  /** Back to the gate they go, and what you lent them comes back to you. */
  release() {
    this.dismiss();
    for (const s of Object.keys(this.ch.kit ?? {}) as KitSlot[]) this.stow(this.ch.kit![s]!);
    this.ch.kit = {};
    this.ch.hire = null;
    this.save();
  }
  dismiss() {
    for (const q of this.w.units)
      if (q.data.hire) {
        q.dead = true;
        q.noCorpse = true;
        this.w.emit('unsummon', { u: q.id, x: q.x, y: q.y });
      }
  }
  private addHire() {
    const h = this.ch.hire,
      u = this.u;
    if (!h || h.dead) return;
    if (this.w.units.some(q => q.data.hire && !q.dead)) return;
    const l = this.ch.lvl;
    const m = this.w.summon(u, h.kind, u.x + 1, u.y + 1, {
      hp: (55 + l * 13 + l * l * 0.22) * MONSTERS[h.kind].hp,
      dmg: wavg(l) * (h.kind === 'watch_pike' ? 0.75 : 0.85),
      key: 'hire',
      name: h.name,
    });
    if (m) {
      m.data.hire = true;
      m.data.dmg0 = m.data.dmg;
      m.data.hp0 = m.data.baseHp;
      this.dress(m);
      m.xpv = 0;
      if (h.kind === 'watch_pike') m.data.taunt = true;
    }
  }

  /** Into the bag; if there is no room, into the coffin; only then on the ground, where it could be left behind. */
  private stow(it: Item) {
    if (place(this.ch.inv, INV_W, INV_H, it)) return;
    if (place(this.store.stash, STASH_W, STASH_H, it)) this.toast(`${it.name} has gone into your coffin`);
    else this.dropItem(this.u.x, this.u.y, it);
  }
  /** What a watchman carries is what you give them: a helm, something for the body, and the weapon they were trained on. */
  static readonly ARMS: Record<string, string> = { watch_bow: 'bow', watch_pike: 'spear', watch_candle: 'staff' };
  kitSlot(it: Item): KitSlot | null {
    const h = this.ch.hire;
    if (!h) return null;
    if (it.fam === 'head') return 'head';
    if (BASES[it.fam].slot === 'chest') return 'chest';
    return it.fam === Game.ARMS[h.kind] ? 'weapon' : null;
  }
  private dress(m: Unit) {
    const kit = this.ch.kit ?? {},
      l = this.ch.lvl,
      base: Mod[] = [
        ['lifeRegenPct', 1.5],
        ['resAll', 25],
      ];
    let arm = 0;
    for (const s of ['weapon', 'head', 'chest'] as KitSlot[]) {
      const it = kit[s];
      if (!it || it.req > l) continue;
      base.push(...itemMods(it));
      arm += it.armor ?? 0;
    }
    const w = kit.weapon && kit.weapon.req <= l ? kit.weapon.dmg : null,
      own = m.data.dmg0 as number,
      st = (k: string) => base.reduce((a, q) => a + (q[0] === k ? q[1] : 0), 0);
    const dm =
      (w ? Math.max(own, ((w[0] + w[1]) / 2) * 0.8) : own) *
      (1 + (st('dmgPct') + (st('str') + st('dex') + st('allAttr')) * 0.5) / 100);
    m.data.dmg = dm;
    m.wdmg = [dm * 0.85, dm * 1.15];
    m.data.baseHp = m.data.hp0 + st('vit') * 2;
    m.armorBase = 8 * l + arm;
    m.base = base;
    m.dirty = true;
  }
  /** Hand something over. Returns a reason if they will not take it. */
  arm(it: Item): string | null {
    const ch = this.ch;
    if (!ch.hire || ch.hire.dead) return 'There is nobody to give it to.';
    const s = this.kitSlot(it);
    if (!s) return `${ch.hire.name} has no use for that.`;
    if (it.req > ch.lvl) return `Needs level ${it.req}.`;
    if (!this.has(it)) return 'Put it in your bag first.';
    const kit = (ch.kit ??= {}),
      old = kit[s],
      trial = ch.inv.filter(p => p.it !== it);
    if (old && !place(trial, INV_W, INV_H, old)) return 'No room for what they are taking off.';
    ch.inv = trial;
    kit[s] = it;
    it.fresh = false;
    return this.dressed();
  }
  disarm(s: KitSlot): string | null {
    const it = this.ch.kit?.[s];
    if (!it) return '';
    if (!place(this.ch.inv, INV_W, INV_H, it)) return 'No room.';
    delete this.ch.kit![s];
    return this.dressed();
  }
  private dressed() {
    for (const q of this.w.units) if (q.data.hire && !q.dead) this.dress(q);
    this.w.emit('equip', { fam: 'mail' });
    this.emit('gear');
    this.save();
    return null;
  }

  // ------------------------------------------------------------------ the Sexton's Box
  box(): Placed[] {
    return (this.ch.box ??= []);
  }
  toBox(it: Item): boolean {
    if (!this.has(it)) return false;
    if (!place(this.box(), BOX_W, BOX_H, it)) {
      this.toast('The box is full', 'bad');
      return false;
    }
    this.removeInv(it);
    this.readLid(it);
    return true;
  }
  /** The writing in the lid comes up when something it is about goes in, and stays up for whoever put it there. */
  private readLid(it: Item) {
    for (const id of writtenAbout(it)) if (!this.ch.seenTips.includes('lid:' + id)) this.ch.seenTips.push('lid:' + id);
  }
  fromBox(it: Item): boolean {
    const b = this.box();
    if (!b.some(p => p.it === it)) return false;
    if (!place(this.ch.inv, INV_W, INV_H, it)) {
      this.toast('You cannot carry any more', 'bad');
      return false;
    }
    this.ch.box = b.filter(p => p.it !== it);
    return true;
  }
  recipe() {
    return recipeFor(
      this.box().map(p => p.it),
      this.ch.lvl,
    );
  }
  /** Shut the lid. */
  shut(): string | null {
    const ch = this.ch,
      l = this.box().map(p => p.it),
      q = recipeFor(l, ch.lvl);
    if (!q) return 'Nothing happens. It smells faintly of rain.';
    if (q.id === 'field' && (!this.inTown || !ch.nights))
      return this.inTown ? 'Something knocks back, once. It is not ready for you.' : 'It has to be done in Lanthorn.';
    const out = q.make(this.r, l, ch.lvl);
    ch.box = [];
    if (!(ch.boxed ??= []).includes(q.id)) ch.boxed.push(q.id);
    if (out === 'field') {
      const w = this.w;
      w.objs = w.objs.filter(o => o.data.to !== 'lowerfield');
      this.addObj(w, {
        kind: 'portal',
        x: 33.6,
        y: 34.4,
        a: 0.78,
        model: 'portal',
        r: 0.7,
        name: 'A hole. It smells of turnips',
        data: { to: 'lowerfield' },
        light: [1.6, 1, 0.4, 6],
      });
      w.fx('portal', 33.6, 34.4);
      w.emit('shake', { a: 0.3, x: 33.6, y: 34.4 });
      this.toast('The ground in the square is warm', 'gold');
    } else {
      place(ch.box, BOX_W, BOX_H, out);
      out.fresh = true;
    }
    this.w.emit('anvil');
    this.save();
    return null;
  }

  // ------------------------------------------------------------------ items, bags, trade
  private removeInv(it: Item) {
    this.ch.inv = this.ch.inv.filter(p => p.it !== it);
  }
  has(it: Item) {
    return this.ch.inv.some(p => p.it === it);
  }
  /** Wear something from the bag. Returns a reason if it cannot be done. */
  equip(it: Item, slot?: Slot): string | null {
    const ch = this.ch,
      s = slot ?? homeOf(ch, it);
    if (!s) return 'That cannot be worn.';
    const why = wearable(ch, it, s);
    if (why) return why;
    if (!this.has(it)) return 'Put it in your bag first.';
    const p = plan(ch, it, s);
    if (p.why !== null) return p.why;
    ch.inv = p.inv;
    for (const o of p.out) delete ch.gear[o.slot];
    ch.gear[s] = it;
    it.fresh = false;
    this.u.dirty = true;
    this.w.refresh(this.u);
    this.w.emit('equip', { fam: it.fam });
    this.emit('gear');
    return null;
  }
  unequip(slot: Slot, x?: number, y?: number): boolean {
    const ch = this.ch,
      it = ch.gear[slot];
    if (!it) return false;
    if (x !== undefined && fits(ch.inv, INV_W, INV_H, it, x, y!)) ch.inv.push({ it, x, y: y! });
    else if (!place(ch.inv, INV_W, INV_H, it)) {
      this.toast('No room', 'bad');
      return false;
    }
    delete ch.gear[slot];
    this.u.dirty = true;
    this.w.refresh(this.u);
    this.emit('gear');
    return true;
  }
  swapWeapons() {
    const ch = this.ch;
    const a = ch.gear.weapon,
      b = ch.gear.off;
    if (!ch.swap.weapon && !ch.swap.off && !a) return;
    ch.gear.weapon = ch.swap.weapon;
    ch.gear.off = ch.swap.off;
    if (!ch.gear.weapon) delete ch.gear.weapon;
    if (!ch.gear.off) delete ch.gear.off;
    ch.swap = { weapon: a, off: b };
    this.u.dirty = true;
    this.w.emit('equip', { fam: 'sword' });
    this.emit('gear');
  }
  /** One hand or finger changes with the other. */
  otherHand(a: Slot, b: Slot): string | null {
    const ch = this.ch,
      it = ch.gear[a],
      at = ch.gear[b];
    if (!it || a === b) return null;
    const why = wearable(ch, it, b) ?? (at && wearable(ch, at, a) ? 'That will not swap.' : null);
    if (why) return why;
    ch.gear[b] = it;
    if (at) ch.gear[a] = at;
    else delete ch.gear[a];
    this.u.dirty = true;
    this.w.refresh(this.u);
    this.w.emit('equip', { fam: it.fam });
    this.emit('gear');
    return null;
  }
  private bags(): Record<'inv' | 'stash' | 'box', [Placed[], number, number]> {
    return {
      inv: [this.ch.inv, INV_W, INV_H],
      stash: [this.store.stash, STASH_W, STASH_H],
      box: [this.box(), BOX_W, BOX_H],
    };
  }
  private setBag(k: 'inv' | 'stash' | 'box', l: Placed[]) {
    if (k === 'inv') this.ch.inv = l;
    else if (k === 'box') this.ch.box = l;
    else this.store.stash = l;
  }
  /** Carry something to a square of the bag, the coffin or the box. One thing lying there makes way for it, and is handed back as `other`:
      it already has a place of its own again, so nothing hangs in the air if nobody does anything more with it. */
  shift(it: Item, to: 'inv' | 'stash' | 'box', x: number, y: number): { ok: boolean; other?: Item } {
    const B = this.bags(),
      from = (['inv', 'stash', 'box'] as const).find(k => B[k][0].some(p => p.it === it));
    if (!from) return { ok: false };
    const [dst, W, H] = B[to],
      [w, h] = sizeOf(it),
      me = B[from][0].find(p => p.it === it)!;
    if (x < 0 || y < 0 || x + w > W || y + h > H) return { ok: false };
    const hits = dst.filter(p => {
      const [a, b] = sizeOf(p.it);
      return p !== me && x < p.x + a && x + w > p.x && y < p.y + b && y + h > p.y;
    });
    if (hits.length > 1) return { ok: false };
    const other = hits[0],
      src = B[from][0].filter(p => p !== me),
      next = (from === to ? src : dst.slice()).filter(p => p !== other);
    next.push({ it, x, y });
    if (other) {
      // back to where the first one came from, or anywhere at all
      const home = from === to ? next : src,
        [, a, b] = B[from];
      if (fits(home, a, b, other.it, me.x, me.y)) home.push({ it: other.it, x: me.x, y: me.y });
      else if (!place(home, a, b, other.it) && (home === next || !place(next, W, H, other.it))) return { ok: false };
    }
    if (from !== to) this.setBag(from, src);
    this.setBag(to, next);
    if (to === 'box') this.readLid(it);
    if (from === 'stash' || to === 'stash') this.save();
    return { ok: true, other: other?.it };
  }
  /** Straight onto the body from the coffin or the box. If it will not go on, it stays where it was. */
  wearFrom(it: Item, slot?: Slot): string | null {
    if (this.has(it)) return this.equip(it, slot);
    const ch = this.ch,
      was = [ch.inv, this.store.stash, this.box()] as const,
      s = slot ?? homeOf(ch, it),
      k = was[1].some(p => p.it === it) ? 'stash' : was[2].some(p => p.it === it) ? 'box' : null;
    if (!k || !s) return 'That cannot be worn.';
    const why = wearable(ch, it, s);
    if (why) return why;
    const bag = ch.inv.slice();
    if (!place(bag, INV_W, INV_H, it)) return 'Make room in your bag first.';
    ch.inv = bag;
    this.setBag(
      k,
      was[k === 'stash' ? 1 : 2].filter(p => p.it !== it),
    );
    const no = this.equip(it, slot);
    if (no) {
      ch.inv = was[0];
      this.store.stash = was[1];
      ch.box = was[2];
      return no;
    }
    this.save();
    return null;
  }
  /** All of the gold, into the coffin or out of it. */
  coffinGold(into: boolean) {
    const ch = this.ch,
      s = this.store;
    if (into) {
      s.gold += ch.gold;
      ch.gold = 0;
    } else {
      ch.gold += s.gold;
      s.gold = 0;
    }
    this.w.emit('coin');
    this.save();
  }
  discard(it: Item) {
    if (!this.has(it)) return;
    this.removeInv(it);
    this.dropItem(this.u.x, this.u.y, it, true);
  }
  toStash(it: Item): boolean {
    if (!this.has(it)) return false;
    if (!place(this.store.stash, STASH_W, STASH_H, it)) {
      this.toast('Your coffin is full', 'bad');
      return false;
    }
    this.removeInv(it);
    this.save();
    return true;
  }
  fromStash(it: Item): boolean {
    if (!this.store.stash.some(p => p.it === it)) return false;
    if (!place(this.ch.inv, INV_W, INV_H, it)) {
      this.toast('You cannot carry any more', 'bad');
      return false;
    }
    this.store.stash = this.store.stash.filter(p => p.it !== it);
    this.save();
    return true;
  }
  shop(id: NpcId): Item[] {
    if (this.shops[id]) return this.shops[id]!;
    const l = Math.max(1, this.ch.lvl),
      r = this.r,
      o: Item[] = [];
    if (id === 'dunstan') {
      // he looks at what one carries: one of that kind, one other that one's people use, and two of whatever he had
      const arms = WEAPONS.filter(f => CLASS_FAMS[this.ch.cls].includes(f)),
        worn = this.ch.gear.weapon?.fam,
        mine = worn && arms.includes(worn) ? worn : r.pick(arms),
        other = arms.filter(f => f !== mine);
      for (let i = 0; i < 9; i++)
        o.push(
          makeItem(r, Math.max(1, l + r.int(-2, 1)), {
            fam:
              i < 1
                ? mine
                : i < 2
                  ? r.pick(other)
                  : i < 4
                    ? r.pick(WEAPONS)
                    : i < 5
                      ? 'shield'
                      : r.pick(GEAR.filter(f => BASES[f].kind === 'armor')),
            q: r.chance(0.65) ? 1 : 0,
            cls: this.ch.cls,
          }),
        );
      o.push(makeItem(r, l, { cls: this.ch.cls, q: 2, fam: r.pick(GEAR) }));
    }
    if (id === 'thimblerig') {
      for (let i = 0; i < 3; i++) o.push(makeRelic(r, l));
      for (let i = 0; i < 3; i++) o.push(makeItem(r, l, { fam: r.pick(['ring', 'neck', 'ring'] as const), q: 1 }));
    }
    this.shops[id] = o;
    return o;
  }
  priceOf(it: Item) {
    return Math.round(price(it) * 1.15);
  }
  buy(id: NpcId, it: Item): boolean {
    const p = this.priceOf(it);
    if (this.ch.gold < p) {
      this.toast('You cannot afford it', 'bad');
      return false;
    }
    if (!place(this.ch.inv, INV_W, INV_H, it)) {
      this.toast('No room', 'bad');
      return false;
    }
    this.ch.gold -= p;
    this.shops[id] = this.shops[id]!.filter(q => q !== it);
    this.w.emit('coin');
    this.save();
    return true;
  }
  sell(it: Item, more = false) {
    if (!this.has(it)) return;
    const gold = sellPrice(it);
    this.removeInv(it);
    this.ch.gold += gold;
    this.sold.push({ it, gold });
    if (this.sold.length > 50) this.sold.shift();
    this.w.emit('coin');
    if (!more) this.save();
  }
  /** Think better of it. */
  unsell(it: Item): boolean {
    const i = this.sold.findIndex(q => q.it === it);
    if (i < 0) return false;
    const { gold } = this.sold[i];
    if (this.ch.gold < gold) {
      this.toast('You cannot afford it', 'bad');
      return false;
    }
    if (!place(this.ch.inv, INV_W, INV_H, it)) {
      this.toast('No room', 'bad');
      return false;
    }
    this.ch.gold -= gold;
    this.sold.splice(i, 1);
    this.w.emit('coin');
    this.save();
    return true;
  }
  /** Your lantern will burn anything. Unwanted gear feeds the Ember instead of the bag. */
  kindleValue(it: Item) {
    return it.relic ? 4 + it.relic.g * 4 : [5, 10, 20, 45, 45, 25][it.q];
  }
  kindle(it: Item) {
    if (!this.has(it) || this.ch.ember >= 100) return false;
    this.removeInv(it);
    this.ember(this.kindleValue(it), true);
    this.w.fx('kindle', this.u.x, this.u.y, { u: this.u.id });
    return true;
  }
  /** Common and Tempered things with nothing set in them, and no Common one with holes enough for a Litany. */
  junk(): Item[] {
    return this.ch.inv
      .map(p => p.it)
      .filter(it => !loose(it.fam) && it.q <= 1 && !it.gems.length && !(it.q === 0 && it.so >= 2));
  }
  sellJunk(): number {
    const l = this.junk();
    for (const it of l) this.sell(it, true);
    if (l.length) this.save();
    return l.length;
  }
  gambleCost(fam: keyof typeof BASES) {
    const l = this.ch.lvl;
    return Math.round((30 + l * 14 + l * l * 0.9) * (BASES[fam].kind === 'jewel' ? 1.5 : 1));
  }
  gamble(fam: keyof typeof BASES): Item | null {
    const c = this.gambleCost(fam);
    if (this.ch.gold < c) {
      this.toast('You cannot afford it', 'bad');
      return null;
    }
    const r = this.r,
      l = this.ch.lvl + r.int(-1, 2);
    const x = r.next();
    const it = makeItem(r, l, { fam, q: x < 0.035 ? 3 : x < 0.06 ? 4 : x < 0.32 ? 2 : 1 });
    if (!place(this.ch.inv, INV_W, INV_H, it)) {
      this.toast('No room', 'bad');
      return null;
    }
    this.ch.gold -= c;
    this.w.emit('coin');
    if (it.uniq && !this.ch.found.includes(it.uniq)) this.ch.found.push(it.uniq);
    this.save();
    return it;
  }
  refillCost() {
    const ch = this.ch,
      c = phialCap(ch, this.u);
    return (Math.max(0, c - ch.red) + Math.max(0, c - ch.blue)) * Math.round(3 + ch.lvl * 1.1);
  }
  refill(): boolean {
    const c = this.refillCost(),
      ch = this.ch;
    if (ch.gold < c) {
      this.toast('Agnes will not take promises', 'bad');
      return false;
    }
    ch.gold -= c;
    ch.red = ch.blue = phialCap(ch, this.u);
    this.u.hp = this.u.maxHp;
    this.w.emit('drink', { u: this.u.id, k: 'red' });
    this.save();
    return true;
  }
  // the smith
  socketCost(it: Item) {
    return Math.round(price(it) * 0.6 * (it.so + 1) + 60 + it.il * 12);
  }
  addSocket(it: Item): string | null {
    if (loose(it.fam)) return 'There is nothing to drill.';
    if (it.hol) return 'It is hollow. The drill goes straight through.';
    const m = BASES[it.fam].sockets;
    const cap = it.q === 0 ? m : Math.min(m, 2);
    if (!m || it.so >= cap) return 'It will not take another.';
    const c = this.socketCost(it);
    if (this.ch.gold < c) return 'You cannot afford it.';
    this.ch.gold -= c;
    it.so++;
    this.w.emit('anvil');
    this.u.dirty = true;
    this.save();
    return null;
  }
  setRelic(it: Item, rel: Item): string | null {
    if (!rel.relic || it.relic) return 'That does not go in there.';
    if (it.gems.length >= it.so) return 'There is no empty socket.';
    it.gems.push(`${rel.relic.id}:${rel.relic.g}`);
    this.removeInv(rel);
    const l = checkLitany(it);
    if (l) {
      it.lit = l;
      it.name = LITANIES.find(q => q.id === l)!.name;
      if (!this.ch.litanies.includes(l)) this.ch.litanies.push(l);
      this.emit('litany', { id: l });
    }
    this.w.emit('socket');
    this.u.dirty = true;
    this.w.refresh(this.u);
    this.emit('gear');
    this.save();
    return null;
  }
  unsetCost(it: Item) {
    return Math.round(40 + it.il * 15);
  }
  unset(it: Item): string | null {
    if (!it.gems.length) return 'It is empty.';
    const c = this.unsetCost(it);
    if (this.ch.gold < c) return 'You cannot afford it.';
    const out = it.gems.map(g => {
      const [id, gr] = g.split(':');
      return {
        id: newItemId(),
        fam: 'relic',
        tier: +gr,
        il: 1,
        q: 0,
        name: relicName(id, +gr),
        base: 'Relic',
        mods: [],
        imp: [],
        req: 1,
        so: 0,
        gems: [],
        relic: { id, g: +gr },
      } as Item;
    });
    const t = this.ch.inv.slice();
    for (const q of out) if (!place(t, INV_W, INV_H, q)) return 'No room for the relics.';
    this.ch.gold -= c;
    this.ch.inv = t;
    it.gems = [];
    if (it.lit) {
      delete it.lit;
      it.name = it.base;
    }
    this.w.emit('anvil');
    this.u.dirty = true;
    this.save();
    return null;
  }
  recastCost(it: Item) {
    return Math.round(price(it) * 0.9 + 80 + it.il * 14);
  }
  recast(it: Item): string | null {
    if (it.hol) return 'It is hollow. There is nothing there to melt.';
    if (loose(it.fam) || (it.q !== 1 && it.q !== 2)) return 'Only Tempered and Storied things can be recast.';
    const c = this.recastCost(it);
    if (this.ch.gold < c) return 'You cannot afford it.';
    this.ch.gold -= c;
    const n = makeItem(this.r, Math.max(it.il, this.ch.lvl), { fam: it.fam, q: it.q });
    const so = Math.max(it.so, n.so);
    Object.assign(it, { ...n, id: it.id, so, gems: it.gems });
    this.w.emit('anvil');
    this.u.dirty = true;
    this.save();
    return null;
  }
  meld(id: string, g: number): string | null {
    const l = this.ch.inv.filter(p => p.it.relic?.id === id && p.it.relic.g === g).slice(0, 3);
    if (l.length < 3) return 'It takes three the same.';
    if (g >= 3) return 'It is as good as it gets.';
    const c = 40 * (g + 1) * (g + 1);
    if (this.ch.gold < c) return 'You cannot afford it.';
    this.ch.gold -= c;
    for (const p of l) this.removeInv(p.it);
    this.give(makeRelic(this.r, 1, id, g + 1));
    this.w.emit('anvil');
    this.save();
    return null;
  }
  // learning
  learn(id: string): boolean {
    const ch = this.ch;
    if (!canLearn(ch, id)) return false;
    ch.sp--;
    ch.skills[id] = (ch.skills[id] ?? 0) + 1;
    const s = SKILLS[id];
    if (ch.skills[id] === 1 && !s.passive) {
      const i = ch.binds.findIndex((b, i) => i > 0 && !b);
      if (i > 0) ch.binds[i] = id;
      if (s.aura && !this.u.data.rite) {
        setRite(this.w, this.u, id);
        ch.rite = id;
      }
    }
    this.u.dirty = true;
    this.w.refresh(this.u);
    this.w.emit('learn');
    this.save();
    return true;
  }
  addAttr(k: 'str' | 'dex' | 'vit' | 'spi', n = 1) {
    const ch = this.ch;
    n = Math.min(n, ch.ap);
    if (n <= 0) return;
    ch.ap -= n;
    ch.attr[k] += n;
    this.u.dirty = true;
    this.w.refresh(this.u);
    this.w.emit('learn');
  }
  respecCost() {
    return this.ch.lvl < 8 ? 0 : Math.round(this.ch.lvl * this.ch.lvl * 5);
  }
  respec(): boolean {
    const ch = this.ch,
      c = this.respecCost();
    if (ch.gold < c) {
      this.toast('Pell feels bad about it, but it does cost', 'bad');
      return false;
    }
    ch.gold -= c;
    let n = 0;
    for (const k in ch.skills) n += ch.skills[k];
    const s0 = CLASSES[ch.cls].start.skill;
    ch.skills = { [s0]: 1 };
    ch.sp += n - 1;
    ch.ap += ch.attr.str + ch.attr.dex + ch.attr.vit + ch.attr.spi;
    ch.attr = { str: 0, dex: 0, vit: 0, spi: 0 };
    ch.binds = ['strike', s0, null, null, null, null];
    this.u.data.rite = null;
    this.u.data.glow = null;
    ch.rite = undefined;
    this.u.dirty = true;
    this.w.refresh(this.u);
    this.save();
    return true;
  }
  bind(slot: number, id: string | null) {
    const b = this.ch.binds;
    if (id) {
      const o = b.indexOf(id);
      if (o >= 0) b[o] = b[slot] ?? null;
    }
    b[slot] = id;
    this.save();
  }
  /** What wearing this would change, both outfits judged at one level (sim/preview.ts). Nothing is touched by asking. */
  preview(it: Item, slot?: Slot): Preview | null {
    return preview(this, it, slot);
  }
}
function rollLucky(r: Rng, l: number, cls: string): Item {
  for (let i = 0; i < 40; i++) {
    const it = rollItem(r, l, 3, 400, cls, 3);
    if (it.q >= 3) return it;
  }
  return makeItem(r, l, { q: 2, cls });
}

/** Starting kit: a weapon, something to stand behind if the class carries it, and clogs. */
export function outfit(ch: Char, r = new Rng((Math.random() * 1e9) >>> 0)) {
  const c = CLASSES[ch.cls];
  ch.gear.weapon = makeItem(r, 1, { fam: c.start.fam, q: 0, sockets: 0 });
  if (c.start.off) ch.gear.off = makeItem(r, 1, { fam: c.start.off, q: 0, sockets: 0 });
  ch.gear.feet = makeItem(r, 1, { fam: 'feet', q: 0, sockets: 0 });
  return ch;
}
