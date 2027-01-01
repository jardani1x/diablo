import type { Elem } from '../sim/stats';
import type { MobSkill, Unit } from '../sim/types';
import type { World } from '../sim/world';
import { melee, bolt, fan, passed, slam } from '../sim/mobkit';
import { facing, dirX, dirY, TAU } from '../core/math';

export interface MonsterDef {
  name: string;
  model: string;
  hp: number;
  dmg: number;
  speed: number;
  r?: number;
  xp?: number;
  pack: [number, number];
  /** So many of every pack are drawn and then left out, which moves nothing else in the place. */
  less?: number;
  with?: [string, number, number][];
  tags: string[];
  ai: string;
  skills: MobSkill[];
  res?: Partial<Record<Elem, number>>;
  scale?: number;
  mass?: number;
  sight?: number;
  keep?: number;
  reach?: number;
  rest?: [number, number];
  rise?: boolean;
  light?: number;
  still?: boolean;
  flank?: boolean;
  snd: string;
  tint?: [number, number, number, number];
  fly?: boolean;
  think?: (w: World, u: Unit, t: Unit, dist: number, dt: number) => boolean | void;
  init?: (w: World, u: Unit) => void;
  dormantChance?: number;
  title?: string;
  blood?: string;
  armor?: number;
  deadFx?: string;
}
/** Worth two or three of the others by itself. */
export const heavy = (d: { hp: number }) => d.hp >= 2.5;
export const mobHp = (l: number) => 8 + 5.6 * l + 0.36 * Math.pow(l, 2.2);
export const mobDmg = (l: number) => 3.4 + 0.85 * l + 0.018 * l * l;
export const mobXp = (l: number) => 9 + 3.2 * l + 0.035 * l * l;
const el = (u: Unit) => (u.wdmg[0] + u.wdmg[1]) / 2;
/** A ray going round burns whoever it passes over once, and again only if they are still under it this much later. Near the middle it takes longer to pass, and used to burn all the while. */
const RAY_AGAIN = 0.9;
/** They leave from her rim. From her very centre there was no side to step to for somebody who fights at arm's length. */
const RAY_HUB = 1.2;
/** The refrain sends its notes round in three arms. Out in the room you walk between them; close to her an arm is a wall, and used to land three notes at once. */
const NOTE_AGAIN = 0.7;
const hpb = (p: number) => (_w: World, u: Unit) => u.hp / u.maxHp < p;

export const MONSTERS: Record<string, MonsterDef> = {
  // ------------------------------------------------------------ Act I
  gravewoken: {
    name: 'Gravewoken',
    model: 'mon_gravewoken',
    hp: 1.35,
    dmg: 1.05,
    speed: 1.75,
    pack: [3, 5],
    tags: ['undead'],
    ai: 'melee',
    snd: 'groan',
    reach: 0.9,
    rise: true,
    dormantChance: 0.4,
    mass: 1.3,
    res: { pois: 50 },
    skills: [melee('claw', 1.1, 80, 1.15, 0.5, 1)],
    rest: [0.1, 0.6],
  },
  marrowman: {
    name: 'Marrowman',
    model: 'mon_marrowman',
    hp: 1,
    dmg: 1,
    speed: 3.1,
    pack: [3, 6],
    tags: ['undead', 'bone'],
    ai: 'melee',
    snd: 'bone',
    reach: 1.1,
    flank: true,
    dormantChance: 0.2,
    rise: true,
    res: { pois: 80, cold: 20 },
    blood: 'bone',
    skills: [melee('cut', 1.35, 90, 0.95, 0.45, 1)],
    rest: [0.2, 0.8],
    armor: 12,
  },
  marrowarcher: {
    name: 'Marrow Archer',
    model: 'mon_marrowarcher',
    hp: 0.7,
    dmg: 0.85,
    speed: 2.9,
    pack: [2, 4],
    with: [['marrowman', 0, 2]],
    tags: ['undead', 'bone'],
    ai: 'ranged',
    keep: 8,
    sight: 12,
    snd: 'bone',
    res: { pois: 80, cold: 20 },
    blood: 'bone',
    skills: [bolt('shot', 10, 1.7, 1.1, 0.62, 'arrow', 11, 1, 'phys', { anim: 'shoot' })],
    rest: [0.4, 1],
  },
  wickling: {
    name: 'Wickling',
    model: 'mon_wickling',
    hp: 0.55,
    dmg: 0.7,
    speed: 3.7,
    r: 0.3,
    pack: [5, 8],
    tags: ['wax'],
    ai: 'melee',
    snd: 'imp',
    reach: 0.75,
    flank: true,
    mass: 0.6,
    light: 1,
    res: { fire: 40 },
    blood: 'wax',
    skills: [melee('poke', 0.95, 70, 0.75, 0.42, 1)],
    rest: [0.3, 1.1],
    init: (_w, u) => {
      u.data.coward = true;
    },
  },
  chandler: {
    name: 'Chandler',
    model: 'mon_chandler',
    hp: 1.25,
    dmg: 0.95,
    speed: 2.4,
    pack: [1, 1],
    with: [['wickling', 4, 7]],
    tags: ['wax'],
    ai: 'caster',
    keep: 7,
    sight: 12,
    snd: 'chant',
    light: 1.4,
    res: { fire: 60 },
    blood: 'wax',
    skills: [
      {
        id: 'relight',
        cd: 3.2,
        range: 14,
        time: 1.2,
        hit: 0.6,
        anim: 'castUp',
        when: (w, u) =>
          w.units.some(
            c =>
              c.dead &&
              c.def === 'wickling' &&
              !c.corpseUsed &&
              c.deadT > 0.8 &&
              c.deadT < 25 &&
              Math.hypot(c.x - u.x, c.y - u.y) < 9,
          ),
        fire: (w, u) => {
          const c = w.units.find(
            c =>
              c.dead && c.def === 'wickling' && !c.corpseUsed && c.deadT > 0.8 && Math.hypot(c.x - u.x, c.y - u.y) < 9,
          );
          if (!c) return;
          c.corpseUsed = true;
          w.fx('relight', c.x, c.y);
          const n = w.makeUnit('monster', 'wickling', 'Wickling', 'mon_wickling', c.x, c.y, {
            lvl: c.lvl,
            hp: c.maxHp,
            maxHp: c.maxHp,
            r: 0.3,
            speed: 3.7,
            wdmg: [...c.wdmg],
            aggro: true,
            mass: 0.6,
            light: 1,
            tags: ['wax'],
            xpv: c.xpv * 0.25,
            res: { fire: 40 },
            spawnT: 0.4,
            armorBase: c.armorBase,
          });
          n.data.baseHp = c.maxHp;
          n.data.coward = true;
          w.addUnit(n);
        },
      },
      bolt('hotwax', 9, 2.2, 1.05, 0.55, 'wax', 7, 1, 'fire', { hitO: { slow: 25, slowDur: 1.5 } }),
    ],
    rest: [0.3, 0.9],
  },
  gravehound: {
    name: 'Gravehound',
    model: 'mon_gravehound',
    hp: 0.75,
    dmg: 0.85,
    speed: 5,
    r: 0.42,
    pack: [3, 5],
    tags: ['undead', 'beast'],
    ai: 'melee',
    snd: 'hound',
    reach: 0.95,
    flank: true,
    sight: 12,
    skills: [
      {
        id: 'lunge',
        cd: 3.5,
        min: 2.2,
        range: 4.5,
        time: 0.75,
        hit: 0.3,
        anim: 'leap',
        fire: (w, u, aim, act) => {
          act.move = w.dash(u, aim.a, 3.6, 11, {
            hitR: 0.5,
            onHit: (w, u, t) => w.hit(u, t, w.weapon(u, 1.2), { melee: true, bleed: 0.2 }),
          });
          act.move.t0 = act.t;
          act.move.t1 = act.t + 0.33;
        },
      },
      melee('bite', 1.05, 70, 0.7, 0.42, 1),
    ],
    rest: [0.1, 0.7],
  },
  mourner: {
    name: 'Mourner',
    model: 'mon_mourner',
    hp: 0.95,
    dmg: 1,
    speed: 2.2,
    pack: [1, 3],
    with: [['marrowman', 0, 3]],
    tags: ['undead', 'ghost'],
    ai: 'caster',
    keep: 6.5,
    snd: 'wail',
    light: 0.6,
    res: { phys: 0, cold: 60, pois: 100 },
    blood: 'ghost',
    skills: [
      {
        id: 'wail',
        cd: 7,
        range: 5,
        time: 1.5,
        hit: 0.65,
        anim: 'howl',
        fire: (w, u) => {
          w.fx('wail', u.x, u.y, { r: 5 });
          w.circle(u, u.x, u.y, 5, { cold: el(u) * 0.8 }, { spell: true, slow: 40, slowDur: 3 });
        },
      },
      bolt('tear', 9, 1.8, 1.1, 0.5, 'tear', 6, 1, 'cold', {
        n: 1,
        hitO: { chill: 2 },
        proj: { homing: 1.1, life: 2.4 },
      }),
    ],
    rest: [0.4, 1.2],
  },
  crow: {
    name: 'Carrion Crow',
    model: 'mon_crow',
    hp: 0.35,
    dmg: 0.55,
    speed: 5.2,
    r: 0.28,
    pack: [4, 7],
    tags: ['beast'],
    ai: 'fly',
    snd: 'crow',
    mass: 0.4,
    sight: 12,
    fly: true,
    skills: [melee('peck', 0.8, 90, 0.5, 0.4, 1, { cd: 0.9 })],
    init: (_w, u) => {
      u.data.fly = true;
      u.z = 1;
    },
  },
  sineater: {
    name: 'Sin-Eater',
    model: 'mon_sineater',
    hp: 3,
    dmg: 1.5,
    speed: 1.9,
    r: 0.62,
    scale: 1.05,
    pack: [1, 2],
    with: [['gravewoken', 1, 3]],
    tags: ['undead'],
    ai: 'melee',
    snd: 'groan',
    reach: 1.1,
    mass: 3,
    xp: 2,
    res: { pois: 80 },
    skills: [
      {
        id: 'vomit',
        cd: 6,
        min: 1.5,
        range: 6,
        time: 1.4,
        hit: 0.6,
        anim: 'howl',
        lock: true,
        start: (w, _u, aim) => w.warn(aim.x, aim.y, 1.9, 0.84, { c: 'pois' }),
        fire: (w, u, aim) => {
          w.fx('spew', u.x, u.y, { tx: aim.x, ty: aim.y });
          w.zone({
            owner: u,
            x: aim.x,
            y: aim.y,
            r: 1.9,
            dur: 4.5,
            tick: 0.5,
            art: 'poison',
            dmg: { pois: el(u) * 0.3 },
            opts: { dot: true, noCrit: true, quiet: true },
          });
        },
      },
      { ...melee('slam', 1.5, 110, 1.5, 0.55, 1.3, { hitO: { knock: 5, heavy: true } }), anim: 'slam' },
    ],
    rest: [0.3, 0.8],
    init: (_w, u) => {
      u.data.onDeath = (w: World, s: Unit) => {
        w.fx('burst', s.x, s.y, { r: 2.4 });
        slam(w, s, s.x, s.y, 2.5, 0.7, { pois: el(s) * 1.1, phys: el(s) * 0.5 }, { c: 'pois', e: 'pois' }, 'burst');
      };
    },
  },
  // ------------------------------------------------------------ Act II
  bramblekin: {
    name: 'Bramblekin',
    model: 'mon_bramblekin',
    hp: 1.7,
    dmg: 1.15,
    speed: 2,
    r: 0.5,
    pack: [2, 4],
    tags: ['plant'],
    ai: 'melee',
    snd: 'wood',
    reach: 1.2,
    mass: 2,
    dormantChance: 0.35,
    res: { fire: -40, pois: 60, light: 20 },
    blood: 'sap',
    skills: [
      {
        id: 'roots',
        cd: 7,
        min: 2.5,
        range: 8,
        time: 1.2,
        hit: 0.5,
        anim: 'slam',
        fire: (w, u, aim) => {
          slam(w, u, aim.x, aim.y, 1.5, 0.75, { phys: el(u) * 0.8 }, { root: 1.3 }, 'roots');
        },
      },
      melee('swipe', 1.6, 110, 1.25, 0.5, 1),
    ],
    rest: [0.2, 0.8],
  },
  lampmoth: {
    name: 'Lampmoth',
    model: 'mon_lampmoth',
    hp: 0.6,
    dmg: 0.75,
    speed: 4.4,
    r: 0.4,
    pack: [3, 6],
    tags: ['beast'],
    ai: 'fly',
    snd: 'moth',
    mass: 0.5,
    sight: 14,
    fly: true,
    light: 0.7,
    res: { pois: 60, fire: -30 },
    blood: 'dust',
    skills: [
      {
        id: 'dust',
        cd: 5,
        range: 4,
        time: 0.7,
        hit: 0.5,
        anim: 'cast',
        fire: (w, u, aim) => {
          w.zone({
            owner: u,
            x: aim.x,
            y: aim.y,
            r: 1.5,
            dur: 3.2,
            tick: 0.5,
            art: 'poison',
            dmg: { pois: el(u) * 0.28 },
            opts: { dot: true, noCrit: true, quiet: true },
          });
        },
      },
      melee('brush', 0.9, 90, 0.55, 0.4, 0.9, { cd: 1 }),
    ],
    init: (_w, u) => {
      u.data.fly = true;
      u.z = 0.9;
    },
  },
  hartwight: {
    name: 'Hartwight',
    model: 'mon_hartwight',
    hp: 1.9,
    dmg: 1.35,
    speed: 3.6,
    r: 0.6,
    pack: [1, 2],
    tags: ['undead', 'beast'],
    ai: 'melee',
    snd: 'stag',
    reach: 1.2,
    mass: 2.6,
    xp: 1.6,
    sight: 13,
    res: { cold: 40 },
    skills: [
      {
        id: 'charge',
        cd: 5,
        min: 3.2,
        range: 10,
        time: 1.75,
        hit: 0.42,
        anim: 'charge',
        lock: true,
        hold: true,
        start: (w, u, aim) => w.emit('warnLine', { x: u.x, y: u.y, a: aim.a, len: 10, w: 1.5, dur: 0.72, u: u.id }),
        fire: (w, u, aim, act) => {
          act.move = w.dash(u, aim.a, 10, 12.5, {
            hitR: 0.9,
            onHit: (w, u, t) => w.hit(u, t, w.weapon(u, 1.6), { melee: true, knock: 9, stun: 0.5, heavy: true }),
          });
          act.move.t0 = act.t;
          act.move.t1 = act.t + 0.8;
          act.dur = act.t + 1;
        },
      },
      melee('gore', 1.5, 90, 1.05, 0.45, 1),
    ],
    rest: [0.3, 0.9],
  },
  fenwretch: {
    name: 'Fenwretch',
    model: 'mon_fenwretch',
    hp: 1.15,
    dmg: 1,
    speed: 2.5,
    pack: [3, 5],
    tags: ['undead'],
    ai: 'melee',
    snd: 'gurgle',
    reach: 1,
    dormantChance: 0.3,
    rise: true,
    res: { cold: 40, light: -30, pois: 60 },
    skills: [
      bolt('bile', 7, 4.5, 1.1, 0.5, 'bile', 6.5, 0.9, 'pois', { min: 3 }),
      melee('rake', 1.15, 80, 0.95, 0.45, 1),
    ],
    rest: [0.2, 0.8],
  },
  flagellant: {
    name: 'Flagellant',
    model: 'mon_flagellant',
    hp: 1.05,
    dmg: 1.05,
    speed: 3.4,
    pack: [3, 6],
    tags: ['human'],
    ai: 'melee',
    snd: 'human',
    reach: 1.3,
    flank: true,
    skills: [
      {
        id: 'frenzy',
        cd: 99,
        range: 14,
        time: 1,
        hit: 0.5,
        anim: 'howl',
        when: hpb(0.45),
        fire: (w, u) => {
          w.buff(u, {
            id: 'frenzy',
            dur: 30,
            mods: [
              ['ias', 45],
              ['ms', 30],
              ['allPct', 25],
            ],
          });
          w.fx('rage', u.x, u.y);
        },
      },
      melee('flail', 1.6, 120, 1, 0.45, 1),
    ],
    rest: [0.2, 0.7],
  },
  cantorsboy: {
    name: 'Cantor\u2019s Boy',
    model: 'mon_cantor',
    hp: 0.8,
    dmg: 1,
    speed: 2.7,
    pack: [2, 3],
    with: [['flagellant', 1, 3]],
    tags: ['human'],
    ai: 'caster',
    keep: 7.5,
    sight: 12,
    snd: 'choir',
    light: 0.8,
    res: { light: 50 },
    skills: [
      {
        id: 'hymn',
        cd: 9,
        range: 12,
        time: 1.5,
        hit: 0.6,
        anim: 'castUp',
        fire: (w, u) => {
          w.fx('hymn', u.x, u.y, { r: 6 });
          for (const q of w.near(u.x, u.y, 6, 1)) {
            w.buff(q, {
              id: 'hymn',
              dur: 6,
              mods: [
                ['ias', 25],
                ['allPct', 20],
                ['drPct', 20],
              ],
            });
            w.heal(q, q.maxHp * 0.12);
          }
        },
      },
      bolt('note', 10, 1.6, 1, 0.5, 'note', 6.5, 0.65, 'light', { n: 3, spread: 0.3 }),
    ],
    rest: [0.4, 1],
  },
  tollman: {
    name: 'Tollman',
    model: 'mon_tollman',
    hp: 3.4,
    dmg: 1.6,
    speed: 2,
    r: 0.7,
    pack: [1, 1],
    with: [['flagellant', 2, 4]],
    tags: ['human'],
    ai: 'melee',
    snd: 'brute',
    reach: 1.5,
    mass: 4,
    xp: 2.6,
    armor: 25,
    skills: [
      {
        id: 'toll',
        cd: 6.5,
        range: 6,
        time: 1.9,
        hit: 0.6,
        anim: 'slam',
        hold: true,
        start: (w, u) => w.warn(u.x, u.y, 4.4, 1.14, { u: u.id, c: 'light' }),
        fire: (w, u) => {
          w.fx('toll', u.x, u.y, { r: 4.4 });
          w.emit('shake', { a: 0.2, x: u.x, y: u.y });
          w.circle(u, u.x, u.y, 4.4, w.weapon(u, 1.1), { stun: 0.7, heavy: true });
        },
      },
      { ...melee('smash', 1.9, 100, 1.5, 0.52, 1.25, { hitO: { knock: 6, heavy: true } }), anim: 'attack2' },
    ],
    rest: [0.4, 1],
  },
  gargoyle: {
    name: 'Gargoyle',
    model: 'mon_gargoyle',
    hp: 1.7,
    dmg: 1.1,
    speed: 4,
    r: 0.5,
    pack: [2, 3],
    tags: ['stone'],
    ai: 'melee',
    snd: 'stone',
    reach: 1.2,
    mass: 2.4,
    dormantChance: 1,
    armor: 30,
    res: { light: 40, pois: 100, fire: 30 },
    blood: 'stone',
    skills: [
      {
        id: 'pounce',
        cd: 4.5,
        min: 2.6,
        range: 7,
        time: 1,
        hit: 0.3,
        anim: 'leap',
        lock: true,
        start: (w, _u, aim) => w.warn(aim.x, aim.y, 1.7, 0.75),
        fire: (w, u, aim, act) => {
          const d = Math.max(0.5, Math.hypot(aim.x - u.x, aim.y - u.y));
          act.move = w.dash(u, facing(aim.x - u.x, aim.y - u.y), d, d / 0.45, {
            z: 2.2,
            ghost: true,
            onEnd: (w, u) => {
              w.fx('slam', u.x, u.y, { r: 1.7 });
              w.circle(u, u.x, u.y, 1.7, w.weapon(u, 1.2), { knock: 5, heavy: true });
            },
          });
          act.move.t0 = act.t;
          act.move.t1 = act.t + 0.45;
        },
      },
      melee('claw', 1.4, 100, 0.95, 0.42, 1),
    ],
    rest: [0.2, 0.8],
  },
  turnip: {
    name: 'Turnipman',
    model: 'mon_turnip',
    hp: 1.25,
    dmg: 1.1,
    speed: 3.1,
    pack: [5, 9],
    tags: ['plant'],
    ai: 'melee',
    snd: 'wood',
    reach: 1.6,
    light: 1.1,
    xp: 1.15,
    res: { fire: -20, pois: 60 },
    flank: true,
    skills: [{ ...melee('fork', 1.9, 60, 1.05, 0.5, 1.1), anim: 'thrust' }],
    rest: [0.2, 0.9],
  },
  // ------------------------------------------------------------ Act III
  delver: {
    name: 'Delver',
    model: 'mon_delver',
    hp: 1.3,
    dmg: 1.15,
    speed: 3,
    pack: [2, 4],
    tags: ['human'],
    ai: 'melee',
    snd: 'human',
    reach: 1.3,
    armor: 10,
    skills: [
      {
        id: 'burrow',
        cd: 7,
        min: 4,
        range: 13,
        time: 2.1,
        hit: 0.25,
        anim: 'burrow',
        hold: true,
        fire: (w, u, aim, _act) => {
          w.fx('dig', u.x, u.y);
          u.data.buried = true;
          u.invuln = 1.05;
          const t = aim.target ?? w.player;
          const a = w.rng.next() * TAU;
          const f = w.level.nav.nearestFree(t.x + Math.cos(a) * 1.3, t.y + Math.sin(a) * 1.3, 0.4, 3);
          if (!f) return;
          w.warn(f.x, f.y, 1.6, 0.95);
          w.zone({
            owner: u,
            x: f.x,
            y: f.y,
            r: 1.6,
            dur: 0.05,
            delay: 0.95,
            tick: 9,
            art: 'none',
            onTick: (w, z) => {
              if (u.dead) return;
              u.x = u.px = z.x;
              u.y = u.py = z.y;
              u.data.buried = false;
              w.fx('dig', z.x, z.y);
              w.circle(u, z.x, z.y, 1.6, w.weapon(u, 1.3), { knock: 4, heavy: true });
            },
          });
        },
      },
      melee('spade', 1.6, 100, 1.1, 0.48, 1),
    ],
    rest: [0.2, 0.8],
  },
  cinderdead: {
    name: 'Cinderdead',
    model: 'mon_cinderdead',
    hp: 0.85,
    dmg: 0.95,
    speed: 3.6,
    pack: [4, 7],
    less: 1,
    tags: ['undead', 'bone'],
    ai: 'melee',
    snd: 'bone',
    reach: 1,
    flank: true,
    light: 0.9,
    res: { fire: 45, cold: -30, pois: 80 },
    blood: 'bone',
    skills: [melee('claw', 1.2, 90, 0.85, 0.45, 0.9, { hitO: { burn: 0.4 } })],
    rest: [0.1, 0.6],
    init: (_w, u) => {
      u.data.onDeath = (w: World, s: Unit) =>
        slam(w, s, s.x, s.y, 1.9, 0.75, { fire: el(s) * 1 }, { c: 'fire', e: 'fire' }, 'blast');
    },
  },
  sunblind: {
    name: 'Sunblind Pilgrim',
    model: 'mon_sunblind',
    hp: 0.95,
    dmg: 1.1,
    speed: 2.4,
    pack: [2, 3],
    with: [['cinderdead', 0, 3]],
    tags: ['human'],
    ai: 'caster',
    keep: 8,
    sight: 13,
    snd: 'human',
    light: 1,
    res: { fire: 25 },
    skills: [
      {
        id: 'gaze',
        cd: 4,
        range: 10,
        time: 2.1,
        hit: 0.5,
        anim: 'cast',
        lock: true,
        start: (w, u, aim) =>
          w.emit('warnLine', { x: u.x, y: u.y, a: aim.a, len: 11, w: 0.8, dur: 1.05, u: u.id, c: 'fire' }),
        fire: (w, u, aim) => {
          w.fx('beam', u.x, u.y, { a: aim.a, len: 11, dur: 0.5, u: u.id });
          w.line(u, u.x, u.y, aim.a, 11, 0.8, { fire: el(u) * 1.3 }, { spell: true, burn: 0.3 });
        },
      },
      bolt('mote', 9, 2, 1, 0.5, 'firebolt', 7, 0.65, 'fire'),
    ],
    rest: [0.5, 1.2],
  },
  gilded: {
    name: 'The Gilded',
    model: 'mon_gilded',
    hp: 2.6,
    dmg: 1.45,
    speed: 2.3,
    r: 0.52,
    pack: [1, 3],
    tags: ['undead'],
    ai: 'melee',
    snd: 'metal',
    reach: 1.5,
    mass: 3,
    xp: 2,
    armor: 55,
    light: 0.6,
    res: { fire: 25, light: -25 },
    blood: 'gold',
    skills: [
      {
        id: 'spill',
        cd: 7,
        min: 0,
        range: 5,
        time: 1.5,
        hit: 0.55,
        anim: 'attack2',
        lock: true,
        start: (w, u, aim) =>
          w.emit('warnLine', { x: u.x, y: u.y, a: aim.a, len: 6.2, w: 1.9, dur: 0.82, u: u.id, c: 'fire' }),
        fire: (w, u, aim) => {
          for (let i = 1; i <= 4; i++) {
            const x = u.x + dirX(aim.a) * i * 1.35,
              y = u.y + dirY(aim.a) * i * 1.35;
            if (w.level.solidAt(x, y)) break;
            w.zone({
              owner: u,
              x,
              y,
              r: 0.95,
              dur: 3.5,
              tick: 0.5,
              tt: 0.45,
              delay: i * 0.08,
              art: 'molten',
              dmg: { fire: el(u) * 0.32 },
              opts: { dot: true, noCrit: true, quiet: true },
            });
          }
        },
      },
      melee('cleave', 1.9, 130, 1.3, 0.5, 1.1, { hitO: { heavy: true } }),
    ],
    rest: [0.3, 0.9],
  },
  sunmaggot: {
    name: 'Sunmaggot',
    model: 'mon_sunmaggot',
    hp: 1.6,
    dmg: 0.95,
    speed: 2.1,
    r: 0.55,
    pack: [2, 4],
    tags: ['beast'],
    ai: 'melee',
    snd: 'gurgle',
    reach: 1,
    mass: 2,
    light: 1,
    res: { fire: 35, pois: 40 },
    blood: 'gold',
    skills: [
      bolt('spit', 8, 3.5, 1.2, 0.55, 'gold', 6, 0.75, 'fire', { n: 3, spread: 0.28, anim: 'howl' }),
      melee('chew', 1.25, 80, 1, 0.5, 1),
    ],
    rest: [0.3, 1],
    init: (_w, u) => {
      if (u.data.small) return;
      u.data.onDeath = (w: World, s: Unit) => {
        w.fx('burst', s.x, s.y, { r: 1.6, e: 'fire' });
        for (let i = 0; i < 3; i++) {
          const a = i * 2.09;
          const m = w.summon(s, 'sunmaggot', s.x + Math.cos(a) * 0.7, s.y + Math.sin(a) * 0.7, {
            hp: s.maxHp * 0.22,
            dmg: el(s) * 0.55,
            scale: 0.55,
            speed: 3.2,
            r: 0.32,
            key: 'grub',
            data: { small: true },
          });
          if (m) {
            m.owner = undefined;
            m.xpv = s.xpv * 0.12;
            m.noCorpse = false;
          }
        }
      };
    },
  },
  halo: {
    name: 'Halo',
    model: 'mon_halo',
    hp: 1.5,
    dmg: 1.1,
    speed: 2.6,
    r: 0.55,
    pack: [1, 2],
    tags: ['holy'],
    ai: 'caster',
    keep: 6,
    sight: 13,
    snd: 'choir',
    light: 1.8,
    mass: 2,
    xp: 1.8,
    res: { rad: 50, fire: 30, light: 30, cold: -20 },
    blood: 'light',
    skills: [
      {
        id: 'ring',
        cd: 5,
        range: 9,
        time: 1.6,
        hit: 0.5,
        anim: 'castUp',
        fire: (w, u) => {
          const o = w.rng.next() * TAU;
          fan(w, u, 12, i => ({
            x: u.x,
            y: u.y,
            a: o + (i * TAU) / 12,
            speed: 4.6,
            art: 'ray',
            dmg: { light: el(u) * 0.9 },
            opts: { spell: true },
            life: 2.6,
          }));
        },
      },
      bolt('ray', 10, 1.5, 0.9, 0.5, 'ray', 9, 0.9, 'light'),
    ],
    rest: [0.4, 1],
    init: (_w, u) => {
      u.z = 0.6;
      u.data.hover = true;
    },
  },
  // ------------------------------------------------------------ Bosses
  mothermarrow: {
    name: 'Mother Marrow',
    title: 'Abbess of the Ossuary · First Pallbearer',
    model: 'boss_marrow',
    scale: 1.7,
    hp: 23,
    dmg: 1.7,
    speed: 2.5,
    r: 0.95,
    pack: [1, 1],
    tags: ['undead', 'bone', 'boss'],
    ai: 'melee',
    snd: 'bossbone',
    reach: 1.9,
    mass: 20,
    xp: 26,
    armor: 20,
    light: 0.8,
    res: { pois: 80, cold: 30 },
    blood: 'bone',
    sight: 16,
    rest: [0.35, 0.9],
    skills: [
      {
        id: 'choir',
        cd: 16,
        range: 20,
        time: 1.8,
        hit: 0.55,
        anim: 'castUp',
        hold: true,
        when: (w, u) => u.hp / u.maxHp < 0.85 && w.active.filter(q => !q.dead && q.def === 'marrowman').length < 6,
        fire: (w, u) => {
          const n = u.hp / u.maxHp < 0.4 ? 5 : 3;
          for (let i = 0; i < n; i++) {
            const a = (i * TAU) / n + 0.5;
            const m = w.summon(u, 'marrowman', u.x + Math.cos(a) * 4, u.y + Math.sin(a) * 4, {
              hp: mobHp(u.lvl) * 0.5,
              dmg: mobDmg(u.lvl) * 0.7,
              key: 'raised',
            });
            if (m) {
              m.owner = undefined;
              m.xpv = 0;
              m.noCorpse = false;
            }
            w.fx('rise', u.x + Math.cos(a) * 4, u.y + Math.sin(a) * 4);
          }
        },
      },
      {
        id: 'spikes',
        cd: 5.5,
        range: 13,
        time: 1.3,
        hit: 0.45,
        anim: 'slam',
        hold: true,
        fire: (w, u, aim) => {
          const en = u.hp / u.maxHp < 0.5;
          const lines = en ? 3 : 1;
          for (let k = 0; k < lines; k++)
            for (let i = 1; i <= 8; i++) {
              const a = aim.a + (k - (lines - 1) / 2) * 0.5;
              const x = u.x + dirX(a) * i * 1.4,
                y = u.y + dirY(a) * i * 1.4;
              if (w.level.solidAt(x, y)) break;
              slam(w, u, x, y, 0.85, 0.4 + i * 0.09, { phys: el(u) * 1.05 }, {}, 'bonespike');
            }
        },
      },
      {
        id: 'volley',
        cd: 7,
        min: 3,
        range: 14,
        time: 1.5,
        hit: 0.5,
        anim: 'cast',
        hold: true,
        when: hpb(0.7),
        fire: (w, u, aim) => {
          fan(w, u, 7, i => ({
            a: aim.a + (i - 3) * 0.2,
            speed: 7.5,
            art: 'bone',
            dmg: { phys: el(u) * 0.75 },
            opts: {},
            life: 2.2,
            r: 0.3,
          }));
        },
      },
      { ...melee('scythe', 2.7, 170, 1.35, 0.5, 1, { hitO: { knock: 5, heavy: true } }), anim: 'attack2', hold: true },
    ],
  },
  cantorhollin: {
    name: 'Cantor Hollin',
    title: 'The Drowned Choir · Second Pallbearer',
    model: 'boss_cantor',
    scale: 1.62,
    hp: 27,
    dmg: 1.6,
    speed: 2.3,
    r: 1,
    pack: [1, 1],
    tags: ['human', 'boss'],
    ai: 'caster',
    keep: 5,
    snd: 'bosschoir',
    mass: 20,
    xp: 26,
    light: 1.4,
    res: { light: 60, cold: 40 },
    sight: 16,
    rest: [0.4, 1],
    init: (_w, u) => {
      u.z = 0.35;
      u.data.hover = true;
    },
    skills: [
      {
        id: 'silence',
        cd: 19,
        range: 20,
        time: 2.4,
        hit: 0.7,
        anim: 'castUp',
        hold: true,
        when: hpb(0.75),
        start: (w, u) => w.warn(u.x, u.y, 8.5, 1.68, { inner: 3, c: 'light', u: u.id }),
        fire: (w, u) => {
          w.fx('toll', u.x, u.y, { r: 8.5 });
          w.emit('shake', { a: 0.35, x: u.x, y: u.y });
          for (const t of w.near(u.x, u.y, 8.5, 0))
            if (Math.hypot(t.x - u.x, t.y - u.y) > 3)
              w.hit(u, t, { light: el(u) * 1.9 }, { spell: true, stun: 0.9, heavy: true });
        },
      },
      {
        id: 'refrain',
        cd: 7.5,
        range: 14,
        time: 3.2,
        hit: 0.2,
        anim: 'cast',
        hold: true,
        tick: 0.22,
        fire: (w, u, _a, act) => {
          const n = act.n ?? 0;
          for (let k = 0; k < 3; k++)
            w.shoot(u, {
              x: u.x,
              y: u.y,
              a: n * 0.31 + (k * TAU) / 3,
              speed: 5,
              art: 'note',
              dmg: { light: el(u) * 0.6 },
              opts: { spell: true },
              life: 2.6,
              onHit: (w, _p, t) => (passed(w, u, t, NOTE_AGAIN) ? 'handled' : undefined) as unknown as boolean,
            });
        },
      },
      {
        id: 'flood',
        cd: 9,
        range: 13,
        time: 1.2,
        hit: 0.5,
        anim: 'castUp',
        hold: true,
        fire: (w, u) => {
          const p = w.player;
          const n = u.hp / u.maxHp < 0.4 ? 6 : 4;
          for (let i = 0; i < n; i++) {
            const a = w.rng.next() * TAU,
              d = i === 0 ? 0 : w.rng.range(1, 4.5);
            slam(
              w,
              u,
              p.x + Math.cos(a) * d,
              p.y + Math.sin(a) * d,
              1.7,
              0.95 + i * 0.13,
              { cold: el(u) * 1.1 },
              { chill: 2.5, c: 'cold', e: 'cold' },
              'geyser',
            );
          }
        },
      },
      {
        id: 'choirboys',
        cd: 24,
        range: 20,
        time: 1.6,
        hit: 0.5,
        anim: 'castUp',
        hold: true,
        when: hpb(0.55),
        fire: (w, u) => {
          for (let i = 0; i < 3; i++) {
            const a = (i * TAU) / 3;
            const m = w.summon(u, i ? 'flagellant' : 'cantorsboy', u.x + Math.cos(a) * 5, u.y + Math.sin(a) * 5, {
              hp: mobHp(u.lvl) * 0.7,
              dmg: mobDmg(u.lvl) * 0.8,
              key: 'choir',
            });
            if (m) {
              m.owner = undefined;
              m.xpv = 0;
              m.noCorpse = false;
            }
          }
        },
      },
      { ...melee('crozier', 2.3, 140, 1.2, 0.5, 1, { hitO: { knock: 7 } }), anim: 'attack2' },
      bolt('psalm', 12, 1.4, 1, 0.5, 'note', 8, 0.8, 'light', { n: 5, spread: 0.2, hold: true }),
    ],
  },
  siraurel: {
    name: 'Sir Aurel the Gilt',
    title: 'Who Drank the Light · Third Pallbearer',
    model: 'boss_aurel',
    scale: 1.5,
    hp: 30,
    dmg: 1.65,
    speed: 3.1,
    r: 0.85,
    pack: [1, 1],
    tags: ['undead', 'boss'],
    ai: 'melee',
    snd: 'metal',
    reach: 1.9,
    mass: 20,
    xp: 26,
    armor: 60,
    light: 1.6,
    res: { fire: 70, light: -15 },
    blood: 'gold',
    sight: 16,
    rest: [0.3, 0.8],
    skills: [
      {
        id: 'leapfall',
        cd: 8,
        min: 3.5,
        range: 12,
        time: 1.7,
        hit: 0.35,
        anim: 'leap',
        hold: true,
        lock: true,
        start: (w, _u, aim) => w.warn(aim.x, aim.y, 2.9, 1.15, { c: 'fire' }),
        fire: (w, u, aim, act) => {
          const d = Math.max(0.5, Math.hypot(aim.x - u.x, aim.y - u.y));
          act.move = w.dash(u, facing(aim.x - u.x, aim.y - u.y), d, d / 0.55, {
            z: 4,
            ghost: true,
            onEnd: (w, u) => {
              w.fx('blast', u.x, u.y, { r: 2.9, e: 'fire' });
              w.emit('shake', { a: 0.35, x: u.x, y: u.y });
              w.circle(
                u,
                u.x,
                u.y,
                2.9,
                { phys: el(u) * 0.9, fire: el(u) * 0.8 },
                { knock: 8, heavy: true, burn: 0.3 },
              );
              for (let i = 0; i < 6; i++) {
                const a = (i * TAU) / 6;
                w.zone({
                  owner: u,
                  x: u.x + Math.cos(a) * 2.6,
                  y: u.y + Math.sin(a) * 2.6,
                  r: 1,
                  dur: 5,
                  tick: 0.5,
                  art: 'molten',
                  dmg: { fire: el(u) * 0.28 },
                  opts: { dot: true, noCrit: true, quiet: true },
                });
              }
            },
          });
          act.move.t0 = act.t;
          act.move.t1 = act.t + 0.55;
        },
      },
      {
        id: 'sweep',
        cd: 6,
        range: 4,
        time: 1.9,
        hit: 0.5,
        anim: 'spin',
        hold: true,
        start: (w, u) => w.warn(u.x, u.y, 3.7, 0.95, { u: u.id }),
        fire: (w, u) => {
          w.fx('whirl', u.x, u.y, { r: 3.7 });
          w.circle(u, u.x, u.y, 3.7, w.weapon(u, 1.4), { knock: 9, heavy: true });
        },
      },
      {
        id: 'pillars',
        cd: 10,
        range: 14,
        time: 1.4,
        hit: 0.5,
        anim: 'castUp',
        hold: true,
        when: hpb(0.65),
        fire: (w, u) => {
          const p = w.player;
          for (let r = 0; r < 3; r++)
            for (let i = 0; i < 4 + r * 3; i++) {
              const a = (i * TAU) / (4 + r * 3) + r;
              slam(
                w,
                u,
                p.x + Math.cos(a) * r * 2.6,
                p.y + Math.sin(a) * r * 2.6,
                1.15,
                0.8 + r * 0.32,
                { fire: el(u) * 1 },
                { c: 'fire', e: 'fire', burn: 0.3 },
                'pillar',
              );
            }
        },
      },
      {
        ...melee('great', 2.6, 120, 1.15, 0.46, 1.1, { hitO: { heavy: true, knock: 3 } }),
        anim: 'attack2',
        hold: true,
      },
    ],
  },
  sexton: {
    name: 'The Sexton',
    title: 'Who Did What Gravediggers Do',
    model: 'boss_sexton',
    scale: 1.55,
    hp: 34,
    dmg: 1.9,
    speed: 2.9,
    r: 0.95,
    pack: [1, 1],
    tags: ['human', 'boss'],
    ai: 'melee',
    snd: 'bosssexton',
    reach: 2,
    mass: 20,
    xp: 22,
    armor: 35,
    light: 1.2,
    res: { cold: 20, pois: 40 },
    sight: 18,
    rest: [0.3, 0.8],
    skills: [
      {
        id: 'dig',
        cd: 11,
        range: 16,
        time: 2.3,
        hit: 0.2,
        anim: 'burrow',
        hold: true,
        when: hpb(0.8),
        fire: (w, u) => {
          w.fx('dig', u.x, u.y);
          u.data.buried = true;
          u.invuln = 1.4;
          const p = w.player;
          for (let i = 0; i < 3; i++)
            w.zone({
              owner: u,
              x: p.x,
              y: p.y,
              r: 1,
              dur: 0.05,
              delay: 0.32 * i + 0.01,
              tick: 9,
              art: 'none',
              onTick: w => {
                const q = w.player;
                const last = i === 2;
                slam(w, u, q.x, q.y, last ? 3 : 1.7, 0.6, { phys: el(u) * (last ? 1.6 : 0.9) }, { knock: 7 }, 'erupt');
                if (last)
                  w.zone({
                    owner: u,
                    x: q.x,
                    y: q.y,
                    r: 1,
                    dur: 0.05,
                    delay: 0.6,
                    tick: 9,
                    art: 'none',
                    onTick: (w, z) => {
                      const f = w.level.nav.nearestFree(z.x, z.y, 0.9, 4);
                      if (f) {
                        u.x = u.px = f.x;
                        u.y = u.py = f.y;
                      }
                      u.data.buried = false;
                    },
                  });
              },
            });
        },
      },
      {
        id: 'openup',
        cd: 13,
        range: 16,
        time: 1.6,
        hit: 0.5,
        anim: 'slam',
        hold: true,
        when: hpb(0.6),
        fire: (w, u) => {
          for (let i = 0; i < 4; i++) {
            const a = (i * TAU) / 4 + w.rng.next();
            const x = u.x + Math.cos(a) * 5,
              y = u.y + Math.sin(a) * 5;
            w.fx('rise', x, y);
            const m = w.summon(u, i % 2 ? 'cinderdead' : 'delver', x, y, {
              hp: mobHp(u.lvl) * 0.5,
              dmg: mobDmg(u.lvl) * 0.75,
              key: 'dug',
            });
            if (m) {
              m.owner = undefined;
              m.xpv = 0;
              m.noCorpse = false;
            }
          }
        },
      },
      {
        id: 'bell',
        cd: 9,
        range: 14,
        time: 1.7,
        hit: 0.5,
        anim: 'castUp',
        hold: true,
        fire: (w, u) => {
          const p = w.player;
          const n = u.hp / u.maxHp < 0.4 ? 4 : 2;
          for (let i = 0; i < n; i++) {
            const a = w.rng.next() * TAU,
              d = i ? w.rng.range(2, 5) : 0;
            slam(
              w,
              u,
              p.x + Math.cos(a) * d,
              p.y + Math.sin(a) * d,
              2.4,
              1.15 + i * 0.35,
              { phys: el(u) * 1.2 },
              { stun: 0.8, c: 'light' },
              'bellfall',
            );
          }
        },
      },
      {
        id: 'heave',
        cd: 5,
        min: 3,
        range: 10,
        time: 1.2,
        hit: 0.5,
        anim: 'attack2',
        hold: true,
        fire: (w, u, aim) => {
          fan(w, u, 5, i => ({
            a: aim.a + (i - 2) * 0.17,
            speed: w.rng.range(8, 11),
            art: 'dirt',
            dmg: { phys: el(u) * 0.6 },
            opts: { slow: 30, slowDur: 2 },
            life: 1.3,
            r: 0.35,
          }));
        },
      },
      { ...melee('spade', 2.7, 140, 1.2, 0.47, 1.1, { hitO: { heavy: true, knock: 5 } }), anim: 'attack2', hold: true },
    ],
  },
  buriedsun: {
    name: 'The Buried Sun',
    title: 'It Has Been Knocking',
    model: 'boss_sun',
    scale: 1.25,
    hp: 42,
    dmg: 1.8,
    speed: 1.5,
    r: 1.6,
    pack: [1, 1],
    tags: ['undead', 'holy', 'boss'],
    ai: 'caster',
    keep: 6,
    snd: 'bosssun',
    mass: 60,
    xp: 60,
    light: 4,
    res: { fire: 75, rad: 50, cold: -15 },
    blood: 'gold',
    sight: 24,
    rest: [0.35, 0.8],
    init: (_w, u) => {
      u.z = 0.9;
      u.data.hover = true;
    },
    skills: [
      {
        id: 'noon',
        cd: 22,
        range: 24,
        time: 4.2,
        hit: 0.62,
        anim: 'castUp',
        hold: true,
        when: hpb(0.7),
        start: (w, u) => {
          u.data.noonA = w.rng.next() * TAU;
          for (let i = 0; i < 3; i++) {
            const a = u.data.noonA + (i * TAU) / 3;
            w.emit('safe', { x: u.x + Math.cos(a) * 5.4, y: u.y + Math.sin(a) * 5.4, r: 1.9, dur: 2.6 });
          }
          w.emit('noon', { u: u.id, dur: 2.6 });
        },
        fire: (w, u) => {
          w.fx('noon', u.x, u.y, { r: 16 });
          w.emit('shake', { a: 0.5, x: u.x, y: u.y });
          for (const t of w.near(u.x, u.y, 18, 0)) {
            let safe = false;
            for (let i = 0; i < 3; i++) {
              const a = u.data.noonA + (i * TAU) / 3;
              if (Math.hypot(t.x - u.x - Math.cos(a) * 5.4, t.y - u.y - Math.sin(a) * 5.4) < 2.05) safe = true;
            }
            if (!safe) w.hit(u, t, { fire: el(u) * 3.4 }, { spell: true, heavy: true, burn: 0.3 });
          }
        },
      },
      {
        id: 'rays',
        cd: 9,
        range: 20,
        time: 4,
        hit: 0.25,
        anim: 'cast',
        hold: true,
        tick: 0.12,
        start: (w, u, aim) => {
          u.data.rayA = aim.a + 0.9;
          for (const b of [aim.a + 0.9, aim.a + 0.9 + Math.PI])
            w.emit('warnLine', {
              x: u.x + dirX(b) * RAY_HUB,
              y: u.y + dirY(b) * RAY_HUB,
              a: b,
              len: 14 - RAY_HUB,
              w: 1,
              dur: 1,
              c: 'fire',
            });
        },
        fire: (w, u, _aim, act) => {
          const en = u.hp / u.maxHp < 0.45;
          const a = u.data.rayA + (act.n ?? 0) * (en ? 0.062 : 0.05);
          for (let k = 0; k < 2; k++) {
            const b = a + k * Math.PI,
              x = u.x + dirX(b) * RAY_HUB,
              y = u.y + dirY(b) * RAY_HUB;
            w.fx('beam', x, y, { a: b, len: 14 - RAY_HUB, dur: 0.16, sun: 1 });
            w.line(u, x, y, b, 14 - RAY_HUB, 0.95, null, {}, t => {
              if (!passed(w, u, t, RAY_AGAIN))
                w.hit(u, t, { fire: el(u) * 1.7 }, { spell: true, noReact: true, heavy: true });
            });
          }
        },
      },
      {
        id: 'flares',
        cd: 6,
        range: 18,
        time: 1.6,
        hit: 0.5,
        anim: 'castUp',
        hold: true,
        fire: (w, u) => {
          const n = u.hp / u.maxHp < 0.4 ? 22 : 14;
          const o = w.rng.next();
          fan(w, u, n, i => ({
            x: u.x,
            y: u.y,
            a: o + (i * TAU) / n,
            speed: i % 2 ? 4.6 : 6.2,
            art: 'gold',
            dmg: { fire: el(u) * 0.75 },
            opts: { spell: true },
            life: 3,
            r: 0.3,
          }));
        },
      },
      {
        id: 'maggots',
        cd: 20,
        range: 20,
        time: 1.6,
        hit: 0.5,
        anim: 'howl',
        hold: true,
        when: hpb(0.55),
        fire: (w, u) => {
          for (let i = 0; i < 4; i++) {
            const a = (i * TAU) / 4;
            const m = w.summon(u, 'sunmaggot', u.x + Math.cos(a) * 3.4, u.y + Math.sin(a) * 3.4, {
              hp: mobHp(u.lvl) * 0.4,
              dmg: mobDmg(u.lvl) * 0.6,
              scale: 0.6,
              speed: 3,
              r: 0.35,
              key: 'grub',
              data: { small: true },
            });
            if (m) {
              m.owner = undefined;
              m.xpv = 0;
              m.noCorpse = false;
            }
          }
        },
      },
      {
        id: 'collapse',
        cd: 5,
        range: 4.2,
        time: 1.6,
        hit: 0.6,
        anim: 'slam',
        hold: true,
        start: (w, u) => w.warn(u.x, u.y, 4, 0.96, { c: 'fire', u: u.id }),
        fire: (w, u) => {
          w.fx('blast', u.x, u.y, { r: 4, e: 'fire' });
          w.circle(u, u.x, u.y, 4, { fire: el(u) * 1.3 }, { knock: 10, heavy: true });
        },
      },
    ],
  },
  // ------------------------------------------------------------ Friends
  wolf: {
    name: 'Weald Wolf',
    model: 'mon_wolf',
    hp: 1,
    dmg: 1,
    speed: 6,
    r: 0.42,
    pack: [1, 1],
    tags: ['beast', 'friend'],
    ai: 'melee',
    snd: 'hound',
    reach: 1,
    skills: [melee('bite', 1.1, 80, 0.7, 0.42, 1, { hitO: { bleed: 0.15 } })],
  },
  briar: {
    name: 'Corpse-briar',
    model: 'mon_briar',
    hp: 1,
    dmg: 1,
    speed: 0,
    r: 0.4,
    pack: [1, 1],
    tags: ['plant', 'friend'],
    ai: 'melee',
    snd: 'wood',
    still: true,
    sight: 4.2,
    skills: [melee('lash', 3.4, 60, 0.9, 0.45, 1, { hitO: {} })],
    init: (_w, u) => {
      u.data.still = true;
    },
  },
  hartking: {
    name: 'Hart-King',
    model: 'mon_hartking',
    hp: 1,
    dmg: 1,
    speed: 6,
    r: 0.6,
    pack: [1, 1],
    tags: ['beast', 'friend'],
    ai: 'melee',
    snd: 'stag',
    reach: 1.3,
    light: 1.2,
    mass: 3,
    skills: [
      {
        id: 'charge',
        cd: 4,
        min: 2.5,
        range: 9,
        time: 0.9,
        hit: 0.2,
        anim: 'charge',
        fire: (w, u, aim, act) => {
          act.move = w.dash(u, aim.a, 7, 13, {
            hitR: 0.9,
            onHit: (w, u, t) => w.hit(u, t, w.weapon(u, 1.4), { melee: true, knock: 6 }),
          });
          act.move.t0 = act.t;
          act.move.t1 = act.t + 0.54;
        },
      },
      melee('gore', 1.5, 90, 0.9, 0.45, 1),
    ],
  },
  erne: {
    name: 'Erne',
    model: 'mon_erne',
    hp: 1,
    dmg: 1,
    speed: 7.5,
    r: 0.35,
    pack: [1, 1],
    tags: ['beast', 'friend'],
    ai: 'fly',
    snd: 'crow',
    fly: true,
    reach: 0.6,
    skills: [melee('dive', 1.1, 120, 0.6, 0.45, 1, { cd: 1.1 })],
    init: (_w, u) => {
      u.data.fly = true;
      u.z = 1.3;
      u.data.ignored = true;
    },
  },
  kin: {
    name: 'Ancestral Kin',
    model: 'mon_kin',
    hp: 1,
    dmg: 1,
    speed: 5.2,
    pack: [1, 1],
    tags: ['ghost', 'friend'],
    ai: 'melee',
    snd: 'human',
    reach: 1.3,
    light: 0.8,
    skills: [melee('axe', 1.7, 130, 0.9, 0.45, 1, { hitO: { knock: 2 } })],
  },
  strawsister: {
    name: 'Straw Sister',
    model: 'mon_strawsister',
    hp: 1,
    dmg: 1,
    speed: 0,
    pack: [1, 1],
    tags: ['friend'],
    ai: 'melee',
    snd: 'wood',
    still: true,
    skills: [],
    init: (_w, u) => {
      u.data.still = true;
      u.data.taunt = true;
    },
  },
  otheryou: {
    name: 'The Other You',
    model: 'hero_assassin',
    hp: 1,
    dmg: 1,
    speed: 6,
    pack: [1, 1],
    tags: ['friend'],
    ai: 'melee',
    snd: 'human',
    reach: 1.1,
    skills: [melee('stab', 1.3, 80, 0.55, 0.4, 1)],
  },
  arclantern: {
    name: 'Arc Lantern',
    model: 'mon_arclantern',
    hp: 1,
    dmg: 1,
    speed: 0,
    r: 0.3,
    pack: [1, 1],
    tags: ['trap', 'friend'],
    ai: 'melee',
    snd: 'metal',
    still: true,
    sight: 8,
    light: 1.2,
    skills: [],
    init: (_w, u) => {
      u.data.still = true;
      u.data.ignored = true;
    },
  },
  funeralcharge: {
    name: 'Funeral Charge',
    model: 'mon_funeral',
    hp: 1,
    dmg: 1,
    speed: 0,
    r: 0.3,
    pack: [1, 1],
    tags: ['trap', 'friend'],
    ai: 'melee',
    snd: 'metal',
    still: true,
    sight: 8,
    light: 0.8,
    skills: [],
    init: (_w, u) => {
      u.data.still = true;
      u.data.ignored = true;
    },
  },
  watch_bow: {
    name: 'Watchman, Bow',
    model: 'mon_watchbow',
    hp: 1,
    dmg: 1,
    speed: 5.4,
    pack: [1, 1],
    tags: ['human', 'friend'],
    ai: 'ranged',
    keep: 7,
    snd: 'human',
    skills: [bolt('shot', 10, 0.2, 0.95, 0.55, 'arrow', 15, 1, 'phys', { anim: 'shoot' })],
  },
  watch_pike: {
    name: 'Watchman, Pike',
    model: 'mon_watchpike',
    hp: 1.6,
    dmg: 1,
    speed: 5.2,
    pack: [1, 1],
    tags: ['human', 'friend'],
    ai: 'melee',
    reach: 1.7,
    snd: 'human',
    skills: [melee('pike', 2.1, 70, 0.95, 0.45, 1, { hitO: { slow: 25 } })],
    init: (_w, u) => {
      u.data.taunt = true;
    },
  },
  watch_candle: {
    name: 'Watchman, Candle',
    model: 'mon_watchcandle',
    hp: 0.85,
    dmg: 1,
    speed: 5.2,
    pack: [1, 1],
    tags: ['human', 'friend'],
    ai: 'caster',
    keep: 6.5,
    snd: 'human',
    light: 1,
    skills: [bolt('flame', 9, 0.3, 1.05, 0.5, 'firebolt', 10, 1.05, 'fire', { hitO: { burn: 0.4 } })],
  },
  dummy: {
    name: 'Straw man',
    model: 'mon_strawsister',
    hp: 1,
    dmg: 0,
    speed: 0,
    pack: [1, 1],
    tags: [],
    ai: 'melee',
    snd: 'wood',
    still: true,
    skills: [],
  },
};
for (const k in MONSTERS) MONSTERS[k].tags.push(k);
