import { CLASSES } from '../data/classes';
import { MONSTERS } from '../data/monsters';
import type { StageEvent } from '../render/stage';
import type { Game } from '../sim/game';
import type { Unit } from '../sim/types';

/** What a sound is asked for with: where it is, how loud, how fast. No place means it is in your own head. */
export interface Ask {
  x?: number;
  y?: number;
  v?: number;
  rate?: number;
  late?: number;
  gap?: number;
}
export type Play = (id: string, a?: Ask) => void;

const HIT: Record<string, string> = {
  bone: 'hit_bone',
  wax: 'hit_wax',
  ghost: 'hit_ghost',
  sap: 'hit_wood',
  dust: 'hit_dust',
  stone: 'hit_stone',
  gold: 'hit_metal',
  light: 'hit_light',
};
const ELEM: Record<string, string> = {
  fire: 'fire_hit',
  cold: 'cold_hit',
  light: 'light_hit',
  rad: 'holy_hit',
  pois: 'poison',
};
const NOVA: Record<string, string> = {
  fire: 'fire_blast',
  cold: 'cold_nova',
  light: 'strike',
  rad: 'holy',
  pois: 'poison',
  water: 'splash',
};
const SHOT: Record<string, [string, number, number]> = {
  arrow: ['bow_shot', 1, 1],
  firearrow: ['bow_shot', 1, 0.94],
  gull: ['gale', 0.6, 1.4],
  javelin: ['throw', 1, 0.9],
  throw: ['throw', 1, 1],
  knife: ['knife', 1, 1],
  wheel: ['wheel', 1, 1],
  firepot: ['throw', 1, 0.85],
  boulder: ['slam', 0.5, 0.8],
  twister: ['gale', 0.8, 1],
  censer: ['fire_cast', 0.8, 0.9],
  sunlance: ['sunbeam', 0.7, 1.1],
  hoarorb: ['cold_cast', 1, 0.8],
  iceshard: ['cold_cast', 0.8, 1.15],
  spark: ['zap', 0.9, 1],
  firebolt: ['fire_cast', 0.9, 1],
  crow: ['v_crow_a', 0.8, 1],
  ray: ['holy_hit', 0.8, 1.2],
  note: ['holy_hit', 0.6, 0.75],
  bone: ['throw', 0.9, 1.1],
  dirt: ['dig', 0.8, 1],
  gold: ['fire_cast', 0.7, 0.8],
  wax: ['hit_wax', 0.8, 0.8],
  bile: ['spew', 0.7, 1.1],
  mote: ['holy_hit', 0.8, 1],
};
const FX: Record<string, [string, number?, number?]> = {
  arc: ['zap'],
  ash: ['dust', 0.8],
  beam: ['holy_hit', 0.8, 0.8],
  bellhit: ['bellhit'],
  bigbell: ['bigbell'],
  blink: ['blink'],
  breath: ['breath'],
  dig: ['dig'],
  dust: ['dust', 0.8],
  execute: ['execute'],
  fissure: ['fissure'],
  frostcoat: ['cold_cast'],
  hush: ['hush'],
  hymn: ['v_choir_a', 1.2, 0.8],
  ignite: ['fire_cast'],
  kindle: ['ui_kindle', 0.8],
  levelup: ['levelup'],
  meteor: ['meteor'],
  meteorhit: ['fire_big'],
  needles: ['needles'],
  noon: ['noon'],
  open: ['chest'],
  pat: ['hit_dust', 0.9, 0.6],
  portal: ['portal'],
  rage: ['rage'],
  relight: ['relight'],
  rise: ['rise'],
  roots: ['roots'],
  shatter: ['shatter'],
  shift: ['shift'],
  shout: ['shout'],
  shrine: ['shrine'],
  slam: ['slam'],
  smash: ['smash'],
  snuff: ['snuff'],
  sonic: ['sonic'],
  spew: ['spew'],
  steam: ['steam'],
  strike: ['strike'],
  sunbeam: ['sunbeam'],
  sunrise: ['sunrise'],
  toll: ['toll'],
  wail: ['v_wail_a', 1.4],
  ward: ['ward'],
  whirl: ['sw_heavy', 1.3, 0.8],
  bonespike: ['hit_bone', 1.2, 0.7],
  geyser: ['splash'],
  pillar: ['fire_blast', 0.7],
  erupt: ['fissure', 0.6, 1.3],
  bellfall: ['bellhit', 0.9],
};
const GEAR: Record<string, string> = {
  bow: 'eq_wood',
  staff: 'eq_wood',
  wand: 'eq_wood',
  ring: 'eq_ring',
  amulet: 'eq_ring',
  robe: 'eq_cloth',
  cloak: 'eq_cloth',
  belt: 'eq_cloth',
  boots: 'eq_cloth',
  gloves: 'eq_cloth',
  hood: 'eq_cloth',
};
const FOOT: Record<string, string> = {
  town: 'ft_stone',
  moor: 'ft_grass',
  cave: 'ft_gravel',
  church: 'ft_grass',
  crypt: 'ft_stone',
  forest: 'ft_grass',
  fen: 'ft_water',
  abbey: 'ft_stone',
  spoil: 'ft_gravel',
  mine: 'ft_gravel',
  barrow: 'ft_stone',
};
const UI: Record<string, string> = {
  page: 'ui_page',
  close: 'ui_close',
  click: 'ui_click',
  lift: 'ui_lift',
  cloth: 'eq_cloth',
  gear: 'eq_metal',
  coin: 'coin_get',
  socket: 'ui_socket',
  kindle: 'ui_kindle',
  anvil: 'ui_anvil',
  learn: 'ui_learn',
  nope: 'ui_nope',
  jackpot: 'rare_drop',
  good: 'good_drop',
  stone: 'ui_stone',
  ending: 'quest_done',
  tip: 'ui_tip',
};
export const uiCue = (id: string) => UI[id] ?? 'ui_click';
/** Every sound the tables can ask for, so a test can check that all of them exist. */
export const asked = () => [
  ...Object.values(HIT),
  ...Object.values(ELEM),
  ...Object.values(NOVA),
  ...Object.values(SHOT).map(s => s[0]),
  ...Object.values(FX).map(f => f[0]),
  ...Object.values(GEAR),
  ...Object.values(FOOT),
  ...Object.values(UI),
  ...Object.values(MONSTERS).map(m => throat(m.snd)),
];
export const knowsFx = (id: string) => id in FX || id === 'nova' || id === 'blast' || id === 'burst';
export const knowsShot = (art: string) => art in SHOT;

const throat = (snd: string) => `v_${snd}_a`;
const NODIE = new Set(['bossbone', 'bosschoir', 'bosssexton', 'bosssun']);
const body = (g: Game) => (g.ch.cls === 'barbarian' ? 'b' : CLASSES[g.ch.cls].voice);

/** Turn one thing that happened into the noise it makes. */
export function cue(e: StageEvent, g: Game, play: Play, dice: () => number) {
  const w = g.w,
    me = g.u;
  const u: Unit | undefined = e.u !== undefined ? w.get(e.u) : undefined;
  const at = (v = 1, rate = 1, late = 0): Ask => ({ x: e.x ?? u?.x, y: e.y ?? u?.y, v, rate, late });
  const mine = u === me;
  const deep = u ? 1 / Math.pow(Math.max(0.5, u.scale || 1), 0.45) : 1;
  switch (e.t) {
    case 'swing':
      return play(e.claw ? 'sw_claw' : e.big ? 'sw_heavy' : 'sw_light', at((mine ? 1 : 0.55) * (e.q ? 0.7 : 1)));
    case 'shoot': {
      const [id, v, rate] = SHOT[e.art] ?? SHOT.throw;
      return play(id, at(v * (mine ? 1 : 0.65) * (e.q ? 0.7 : 1), rate));
    }
    case 'projEnd':
      return e.wall
        ? play(['arrow', 'javelin', 'knife', 'firearrow'].includes(e.art) ? 'arrow_in' : 'hit_dust', at(0.7))
        : undefined;
    case 'hit': {
      if (e.dot) return;
      if (e.d <= 0) return;
      const el = ELEM[e.e];
      if (mine) {
        play(el ?? 'hit_flesh', at(0.9));
        if (e.d > me.maxHp * 0.05 && dice() < 0.6) play('hurt_' + body(g), { v: 1, gap: 0.45 });
        return;
      }
      const def = MONSTERS[u?.def ?? ''],
        src = e.src === me.id ? 1 : 0.6;
      if (el) play(el, at(0.85 * src));
      if (!el || dice() < 0.4)
        play(
          HIT[(def as { blood?: string })?.blood ?? ''] ?? 'hit_flesh',
          at((e.heavy ? 1.2 : 1) * src, e.heavy ? 0.86 : 1),
        );
      if (e.crit) play('crit', at(0.9 * src));
      return;
    }
    case 'immune':
      return play('clang_shield', at(0.35, 1.5));
    case 'block':
      return play('clang_shield', at(mine ? 1 : 0.7));
    case 'absorb':
      return play('ward_ring', at(0.8));
    case 'slip':
    case 'evade':
      return play('sw_light', at(0.6, 1.3));
    case 'dodge':
      return play('dodge', at());
    case 'die': {
      if (!u || mine) return;
      const def = MONSTERS[u.def];
      if (!def) return;
      if (e.frozen) play('shatter', at(0.9));
      if (!NODIE.has(def.snd) && !u.boss) play(`v_${def.snd}_d`, at(u.team === 1 ? 1 : 0.7, deep));
      if (e.over > 0.5) play(HIT[(def as { blood?: string }).blood ?? ''] ?? 'hit_flesh', at(1.1, 0.8, 0.04));
      return;
    }
    case 'aggro':
    case 'wake': {
      if (!u || u.team !== 1) return;
      if (e.t === 'wake') play('rise', at(0.8));
      return play(throat(MONSTERS[u.def]?.snd ?? 'groan'), { ...at(1, deep), gap: 0.22 });
    }
    case 'act': {
      if (!u || mine || u.team !== 1) return;
      const def = MONSTERS[u.def];
      if (def && dice() < (u.boss ? 0.75 : 0.22))
        play(throat(def.snd), { ...at(u.boss ? 1 : 0.75, deep), gap: u.boss ? 1.6 : 0.3 });
      return;
    }
    case 'fx': {
      if (e.id === 'nova' || e.id === 'blast' || e.id === 'burst')
        return play(NOVA[e.e] ?? 'slam', at(e.id === 'burst' ? 0.7 : 1));
      const f = FX[e.id];
      return f && play(f[0], at(f[1] ?? 1, f[2] ?? 1));
    }
    case 'conj':
      return play({ scald: 'steam', shatter: 'shatter', flash: 'light_hit' }[e.k as string] ?? 'steam', at());
    case 'warn':
    case 'warnLine':
      return play('warn', at(0.8));
    case 'heal':
      return e.v > 8 ? play('heal', { ...at(0.6), gap: 1.2 }) : undefined;
    case 'form':
      return play('shift', at());
    case 'rite':
      return play('ward', at(0.8));
    case 'tele':
      return play('blink', at());
    case 'summon':
      return play('rise', at(0.6));
    case 'unsummon':
      return play('dust', at(0.7));
    case 'foot':
      return play(FOOT[e.style] ?? 'ft_stone', {
        x: e.x,
        y: e.y,
        v: e.run ? 1 : 0.6,
        rate: g.ch.cls === 'barbarian' ? 0.88 : 1,
      });
    case 'dawn':
      return play('dawn');
    case 'dawnEnd':
      return play('dawn_end');
    case 'emberFull':
      return play('ember_full');
    case 'boss':
      return play('boss_in');
    case 'bossDead':
      return play('boss_dead');
    case 'death':
      return (play('dead_' + body(g)), play('death'));
    case 'drink':
      return mine ? play('drink') : undefined;
    case 'drop':
      return play(
        e.relic
          ? 'relic_drop'
          : e.gold
            ? 'coin_drop'
            : e.orb
              ? 'item_drop'
              : e.q >= 3
                ? 'rare_drop'
                : e.q === 2
                  ? 'good_drop'
                  : 'item_drop',
        at(e.orb ? 0.6 : 1),
      );
    case 'gold':
      return play('coin_get', { v: 0.8 });
    case 'phial':
      return play('orb_get', { v: 0.8 });
    case 'pickup':
      return play(e.q >= 2 || e.relic ? 'eq_metal' : 'eq_cloth');
    case 'equip':
      return play(GEAR[e.fam] ?? 'eq_metal');
    case 'gear':
      return play('eq_metal');
    case 'coin':
      return play('coin_get');
    case 'anvil':
      return play('ui_anvil');
    case 'socket':
      return play('ui_socket');
    case 'learn':
      return play('ui_learn');
    case 'openStash':
      return play('chest');
    case 'levelup':
      return play('levelup');
    case 'nope':
      return play('ui_nope', { gap: 0.35 });
    case 'quest':
      return play(e.k === 'new' ? 'quest_new' : e.k === 'step' ? 'ui_page' : 'quest_done', { late: 0.15 });
    case 'litany':
      return play('holy', { late: 0.2 });
    case 'travel':
      return play('door', { v: 0.8 });
    case 'event':
      return e.dur ? play('toll') : undefined;
    case 'sound':
      return e.k === 'knock' ? play('knock', { v: e.v ?? 1 }) : play('bigbell');
  }
}

export interface Air {
  bed: string;
  room: string;
  wet: number;
  /** sound, times a minute, loudness */
  far: [string, number, number][];
  knock: number;
}
const wind: [string, number, number][] = [['a_gust', 3, 1]];
/** What each place sounds like when nothing is happening. `knock` is how often, a minute, something knocks from below. */
export const AIR: Record<string, Air> = {
  town: {
    bed: 'b_town',
    room: 'town',
    wet: 0.16,
    far: [...wind, ['a_hammer', 1.4, 0.8], ['a_owl', 0.7, 1], ['a_rope', 1.2, 0.8]],
    knock: 0,
  },
  moor: {
    bed: 'b_moor',
    room: 'open',
    wet: 0.14,
    far: [
      ...wind,
      ['a_rope', 2, 1],
      ['a_wolf', 0.6, 1],
      ['a_owl', 0.8, 1],
      ['a_bell', 0.4, 0.8],
      ['a_cricket', 3, 0.8],
    ],
    knock: 0.25,
  },
  church: {
    bed: 'b_moor',
    room: 'open',
    wet: 0.16,
    far: [...wind, ['a_bell', 0.9, 1], ['a_owl', 1, 1], ['a_moan', 1, 0.8], ['a_chain', 0.6, 0.8]],
    knock: 0.3,
  },
  cave: {
    bed: 'b_crypt',
    room: 'cave',
    wet: 0.3,
    far: [
      ['a_drip', 9, 1],
      ['a_moan', 0.8, 0.8],
      ['a_rocks', 0.8, 0.9],
    ],
    knock: 0.5,
  },
  crypt: {
    bed: 'b_crypt',
    room: 'vault',
    wet: 0.34,
    far: [
      ['a_drip', 6, 1],
      ['a_moan', 1.4, 1],
      ['a_whisper', 1.4, 1],
      ['a_chain', 1, 1],
    ],
    knock: 0.35,
  },
  forest: {
    bed: 'b_weald',
    room: 'open',
    wet: 0.16,
    far: [...wind, ['a_branch', 2.4, 1], ['a_owl', 1.2, 1], ['a_wolf', 0.6, 1], ['a_rope', 1.2, 0.8]],
    knock: 0.3,
  },
  fen: {
    bed: 'b_fen',
    room: 'open',
    wet: 0.14,
    far: [
      ['a_frog', 7, 1],
      ['a_drip', 4, 0.8],
      ['a_whisper', 0.6, 0.9],
      ['a_cricket', 4, 0.8],
    ],
    knock: 0.3,
  },
  abbey: {
    bed: 'b_abbey',
    room: 'nave',
    wet: 0.42,
    far: [
      ['a_drip', 9, 1],
      ['a_bell', 0.6, 0.9],
      ['a_whisper', 1, 1],
      ['a_moan', 0.6, 0.7],
    ],
    knock: 0.4,
  },
  spoil: {
    bed: 'b_moor',
    room: 'open',
    wet: 0.14,
    far: [...wind, ['a_pick', 5, 1], ['a_rocks', 2, 1], ['a_chain', 1.4, 1]],
    knock: 0.7,
  },
  mine: {
    bed: 'b_mine',
    room: 'cave',
    wet: 0.32,
    far: [
      ['a_pick', 6, 1],
      ['a_rocks', 1.8, 1],
      ['a_drip', 3, 0.8],
      ['a_chain', 1, 1],
    ],
    knock: 1,
  },
  barrow: {
    bed: 'b_barrow',
    room: 'tomb',
    wet: 0.38,
    far: [
      ['a_whisper', 1.6, 1],
      ['a_rocks', 0.8, 0.8],
      ['a_bell', 0.4, 0.8],
    ],
    knock: 1.6,
  },
};
