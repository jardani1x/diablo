import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newChar, Char } from '../src/sim/character';
import { Game } from '../src/sim/game';
import { generate } from '../src/sim/levelgen';
import type { Level } from '../src/sim/level';
import type { Unit } from '../src/sim/types';
import { cueId, DUSK } from '../src/sim/scenes';
import { BOSS_LINES, NPCS, NpcId, QUESTS } from '../src/data/quests';
import {
  BEATS,
  CLUES,
  dip,
  first,
  heard,
  knocking,
  note,
  paid,
  rings,
  saying,
  SCENE,
  SCENES,
  storyTable,
} from '../src/data/story';
import { ZONES } from '../src/data/zones';

const store = () => ({ stash: [], gold: 0 });
const play = (o: Partial<Char> = {}, seed = 11) => {
  const g = new Game(Object.assign(newChar('Corvin', 'barbarian'), o), store(), seed);
  g.start();
  g.u.invuln = 1e9;
  return g;
};
/** Written out and read in again, as the browser does it. */
const reload = (g: Game) => play(JSON.parse(JSON.stringify(g.ch)) as Char, g.seed);
const run = (g: Game, s: number) => {
  for (let i = 0; i < s * 60; i++) {
    g.u.invuln = 1e9;
    g.step();
  }
};
const took = (g: Game, t: string) => g.events.filter(e => e.t === t);
const boss = (g: Game, def: string) => g.w.units.find(u => u.def === def && !u.dead) as Unit;
const slay = (g: Game, def: string) => {
  const b = boss(g, def);
  b.data.dormant = false;
  b.data.immune = false;
  g.w.kill(b, g.u, 'phys');
};
const go = (g: Game, id: string) => g.enter(id, 'entry');
const at = (g: Game, x: number, y: number) => {
  g.u.x = g.u.px = x;
  g.u.y = g.u.py = y;
};
const town = (g: Game, scene: string) => g.w.objs.filter(o => o.data.scene === scene);
/** Can it be walked to, breaking whatever urns are in the way? */
const reachable = (L: Level, p: { x: number; y: number }, r: number) => {
  for (const o of L.objs) if (o.kind === 'urn') L.nav.setCircle(o.x, o.y, o.r!, 0);
  L.nav.buildClearance();
  const f = L.nav.nearestFree(L.entry.x, L.entry.y, 0.4, 6)!;
  L.nav.buildFlow(f.x, f.y, 60000);
  return L.nav.reached(p.x, p.y, r);
};
const SEEDS = Array.from({ length: 40 }, (_, i) => 1 + i * 104729);

describe('what is left lying about', () => {
  it('the frost stops round Wormsill, across the road, whatever the moor looks like', { timeout: 60000 }, () => {
    for (const s of SEEDS) {
      const L = generate(ZONES.moor, s),
        w = L.warm!,
        door = L.exits.find(e => e.to === 'barrowhole')!;
      expect(w, 'seed ' + s).toBeTruthy();
      expect(Math.hypot(w.x - door.x, w.y - door.y)).toBeLessThan(0.01);
      expect(Math.hypot(L.entry.x - w.x, L.entry.y - w.y), 'the way in is white, seed ' + s).toBeGreaterThan(w.r);
      // the road itself goes in at one side of the circle and out at the other
      const p = L.marks.line,
        on = L.exits.find(e => e.to === 'churchyard')!;
      expect(p, 'the road crosses the line, seed ' + s).toBeTruthy();
      expect(Math.hypot(p.x - w.x, p.y - w.y)).toBeLessThanOrEqual(w.r);
      expect(
        L.splat[(Math.floor(p.x * 2) + Math.floor(p.y * 2) * L.w * 2) * 4 + 1],
        'and is a road there, seed ' + s,
      ).toBeGreaterThan(90);
      expect(reachable(L, p, 0.8), 'seed ' + s).toBe(true);
      expect(Math.hypot(on.x - w.x, on.y - w.y), 'and leaves it, seed ' + s).toBeGreaterThan(w.r);
    }
  });
  it(
    'the named plot is inside the line, off the road, and can be walked up to before the barrow',
    { timeout: 60000 },
    () => {
      for (const s of SEEDS) {
        const L = generate(ZONES.moor, s),
          p = L.marks.plot,
          w = L.warm!;
        expect(p, 'seed ' + s).toBeTruthy();
        expect(Math.hypot(p.x - w.x, p.y - w.y)).toBeLessThan(w.r + 1.6);
        expect(L.objs.filter(o => o.data?.note === 'plot').length).toBe(1);
        expect(reachable(L, p, 1.3), 'seed ' + s).toBe(true);
        expect(
          reachable(
            L,
            L.exits.find(e => e.to === 'barrowhole')!,
            1,
          ),
          'the barrow is still open, seed ' + s,
        ).toBe(true);
        expect(
          reachable(
            L,
            L.exits.find(e => e.to === 'churchyard')!,
            1,
          ),
          'and so is the road, seed ' + s,
        ).toBe(true);
      }
    },
  );
  it('the name on the plot is on a bed beside the last stairs of the Ossuary', { timeout: 60000 }, () => {
    const name = CLUES.plot.text.split('.')[0];
    expect(CLUES.bed.text.startsWith(name)).toBe(true);
    expect(CLUES.tansy.text.startsWith(name)).toBe(true);
    for (const s of SEEDS) {
      const L = generate(ZONES.ossuary1, s),
        p = L.marks.bed,
        down = L.exits.find(e => !e.back)!;
      expect(p, 'seed ' + s).toBeTruthy();
      expect(reachable(L, p, 1.75), 'seed ' + s).toBe(true);
      expect(Math.hypot(p.x - down.x, p.y - down.y), 'in the room with the stairs, seed ' + s).toBeLessThan(22);
      expect(reachable(L, down, 1), 'seed ' + s).toBe(true);
    }
  });
  it('the choir\u2019s rules and the squire\u2019s slate are on the way, and block nothing', { timeout: 60000 }, () => {
    for (const s of SEEDS)
      for (const [z, m, r] of [
        ['abbey1', 'rule', 9],
        ['shaft2', 'slate', 60],
      ] as const) {
        const L = generate(ZONES[z], s),
          p = L.marks[m];
        expect(p, z + ' seed ' + s).toBeTruthy();
        expect(Math.hypot(p.x - L.entry.x, p.y - L.entry.y)).toBeLessThan(r + (z === 'shaft2' ? 60 : 0));
        expect(reachable(L, p, 1.3), z + ' seed ' + s).toBe(true);
        for (const e of L.exits) expect(reachable(L, e, 1.4), z + ' seed ' + s).toBe(true);
      }
  });
  it('no coffin is carried out and set down across the only way on', { timeout: 60000 }, () => {
    // two maps on which that used to happen, and a few beside them
    for (const [z, l] of [
      ['ossuary1', [2827684, 3979703, 5]],
      ['barrow1', [2408768, 6]],
    ] as const)
      for (const s of l) {
        const L = generate(ZONES[z], s);
        for (const e of L.exits) expect(reachable(L, e, 1.5), `${z} seed ${s} to ${e.to}`).toBe(true);
      }
  });
  it('is not found in the Deepening', () => {
    const g = play({ nights: 1 });
    for (let n = 1; n < 9; n++) {
      go(g, 'deep:' + n);
      expect(g.level.warm).toBeNull();
      expect(Object.keys(g.level.marks)).toEqual([]);
    }
  });
});

describe('the table', () => {
  it('is complete, and is what the document says', () => {
    for (const s of SCENES) {
      for (const k of ['trigger', 'needs', 'fallback', 'shows', 'again', 'name'] as const)
        expect(s[k].length, s.id + '.' + k).toBeGreaterThan(3);
      if (s.clue) expect(CLUES[s.clue]).toBeTruthy();
      expect(ZONES[s.zone], s.id).toBeTruthy();
      for (const p of [...(s.set ?? []), ...(s.unset ?? [])]) if (p.clue) expect(CLUES[p.clue]).toBeTruthy();
    }
    expect(new Set(SCENES.map(s => s.id)).size).toBe(SCENES.length);
    // every entry can be got at from some scene
    for (const id in CLUES)
      expect(
        SCENES.some(s => s.clue === id),
        id,
      ).toBe(true);
    expect(readFileSync('docs/STORY.md', 'utf8')).toContain(storyTable());
  });
  it('nobody shouts', () => {
    const all = [
      ...Object.values(CLUES).flatMap(c => [c.title, c.text]),
      ...SCENES.flatMap(s => [...(s.say?.lines ?? []), s.cue?.line ?? '']),
      ...QUESTS.filter(q => q.giver !== 'agnes').flatMap(q => [...q.offer, q.remind, ...q.thanks]),
      ...Object.values(BOSS_LINES).flatMap(b => [...b.wake, ...(b.mid ?? []), ...b.die]),
    ];
    for (const l of all) expect(l).not.toContain('!');
  });
  it('the things that stand in town do not stand in each other, or in anybody', () => {
    const g = play(),
      who = g.w.units.filter(u => u.kind === 'npc');
    for (const k of ['set', 'unset'] as const) {
      const l = SCENES.flatMap(s => (s[k] ?? []).filter(p => (p.r ?? 0) >= 0.3).map(p => ({ ...p, s: s.id })));
      for (const p of l)
        for (const u of who)
          expect(Math.hypot(p.x - u.x, p.y - u.y), p.model + ' and ' + u.def).toBeGreaterThan((p.r ?? 0) + 0.5);
    }
    for (const u of who) expect(reachable(g.level, u, 1.6), u.def).toBe(true);
    for (const e of g.level.exits) expect(reachable(g.level, e, 1)).toBe(true);
  });
});

describe('Act I', () => {
  it('reading the plot writes it down once, and it can be read again', () => {
    const g = play();
    go(g, 'moor');
    const o = g.w.objs.find(o => o.data.note === 'plot')!;
    expect(g.usable(o)).toBe(true);
    for (let i = 0; i < 3; i++) g.interact({ k: 'obj', id: o.id });
    expect(g.ch.clues).toEqual(['plot']);
    expect(took(g, 'read').length).toBe(3);
    expect(took(g, 'clue').length).toBe(1);
    expect(g.w.objs.filter(o => o.kind === 'scene').every(o => !g.usable(o))).toBe(true);
  });
  it('Mother Marrow killed before anybody asked: the town is changed, Pell says so once, the reward comes once', () => {
    const g = play();
    expect(town(g, 'tansy').map(o => o.model)).toContain('digmoundo');
    expect(saying(g.ch, 'pell')).toBeUndefined();
    go(g, 'ossuary2');
    g.ch.quests = {};
    slay(g, 'mothermarrow');
    expect(g.ch.clues).toContain('marrow');
    expect(g.q('mothermarrow').s).toBe(2);
    go(g, 'lanthorn');
    const now = town(g, 'tansy');
    expect(now.find(o => o.kind === 'epitaph')?.data.note).toBe('tansy');
    expect(now.some(o => o.model === 'digmound')).toBe(true);
    // one set of things, however often they come and go
    const n = now.length;
    go(g, 'moor');
    go(g, 'lanthorn');
    go(g, 'lanthorn');
    expect(town(g, 'tansy').length).toBe(n);
    g.ch.seenTips.push('met:pell');
    expect(saying(g.ch, 'pell')?.id).toBe('tansy');
    expect(g.mark('pell')).toBe('!');
    const ap = g.ch.ap;
    g.turnIn('mothermarrow');
    g.turnIn('mothermarrow');
    expect(g.ch.ap).toBe(ap + 5);
    g.ch.seenTips.push('told:tansy');
    expect(saying(reload(g).ch, 'pell')).toBeUndefined();
  });
  it('whoever meets Pell late is not told about a practice grave that is no longer one', () => {
    const g = play({ quests: { mothermarrow: { s: 3, n: 1 } } });
    expect(first(g.ch, 'pell')).not.toEqual(NPCS.pell.first);
    expect(first(play().ch, 'pell')).toEqual(NPCS.pell.first);
  });
});

describe('Act II', () => {
  it('the knocking is faint while he sings, plain when he stops, and gone when the sun is up', () => {
    const c = newChar('C', 'druid'),
      a = knocking('abbey1', c)!;
    c.quests.cantorhollin = { s: 2, n: 1 };
    const b = knocking('abbey1', c)!;
    expect(b.k).toBeGreaterThan(a.k * 2);
    expect(b.every).toBeLessThan(a.every / 2);
    expect(knocking('moor', c)).toBeNull();
    expect(knocking('lanthorn', c)).toBeTruthy();
    c.quests.buriedsun = { s: 2, n: 1 };
    for (const z in ZONES) expect(knocking(z, c)).toBeNull();
  });
  it('is three beats and a rest, for the eye as for the ear, and never quick or hard in calm mode', () => {
    for (const calm of [false, true]) {
      const v = Array.from({ length: 700 }, (_, i) => dip({ t: i / 100, every: 7, k: 1 }, calm));
      const peaks = v.filter((x, i) => i && i < 699 && x > 0.2 && x >= v[i - 1] && x > v[i + 1]).length;
      expect(peaks).toBe(3);
      expect(Math.max(...v.slice(300))).toBe(0);
      const rise = Math.max(...v.map((x, i) => (i ? Math.abs(x - v[i - 1]) : 0)));
      if (calm) {
        expect(Math.max(...v)).toBeLessThan(0.65);
        expect(rise).toBeLessThan(0.05);
      }
    }
    expect(rings({ t: 1, every: 7, k: 1 }).filter(r => r > 0).length).toBe(3);
    expect(BEATS.length).toBe(3);
  });
  it('is seen and heard on the same clock, and written down once it has been seen', () => {
    const g = play({ quests: { cantorhollin: { s: 2, n: 1 } } });
    go(g, 'abbey2');
    g.w.units = g.w.units.filter(u => u.team !== 1);
    g.events.length = 0;
    run(g, 4.9);
    expect(took(g, 'sound').length).toBe(0);
    expect(g.ch.clues ?? []).not.toContain('knocks');
    run(g, 2.5);
    expect(took(g, 'sound').length).toBe(1);
    expect(g.ch.clues).toContain('knocks');
    run(g, 14);
    expect(took(g, 'sound').length).toBe(3);
    expect(took(g, 'clue').length).toBe(1);
  });
  it('Hollin stops once in the fight, for a breath, and it costs the hero nothing', () => {
    const g = play();
    go(g, 'abbey2');
    const b = boss(g, 'cantorhollin');
    at(g, b.x + 3, b.y + 3);
    run(g, 1.6);
    expect(g.boss).toBe(b);
    g.events.length = 0;
    b.act = null;
    b.hp = b.maxHp * 0.45;
    run(g, 6);
    expect(took(g, 'bark').filter(e => e.s === BOSS_LINES.cantorhollin.mid![0]).length).toBe(1);
    expect(g.paused).toBe(false);
    expect(b.data.immune).toBeFalsy();
  });
});

describe('Act III', () => {
  it('Aurel and the Sexton are found at something of their own, and leave off when they are met', () => {
    for (const [z, def, pose] of [
      ['shaft2', 'siraurel', 'shade'],
      ['barrow2', 'sexton', 'kneel'],
    ] as const) {
      const g = play();
      go(g, z);
      const b = boss(g, def);
      run(g, 0.5);
      expect(b.data.pose).toBe(pose);
      expect(g.scenes.sight).toBe(b);
      // in the picture for a while before anything starts
      expect(b.data.wakeR).toBeLessThan(7);
      at(g, b.x + 3, b.y + 3);
      run(g, 1.5);
      expect(b.data.dormant).toBe(false);
      expect(b.data.pose).toBeUndefined();
      expect(g.scenes.sight).toBeNull();
    }
  });
  it('the Sexton pats three times and rests', () => {
    const g = play();
    go(g, 'barrow2');
    const b = boss(g, 'sexton');
    g.w.units = g.w.units.filter(u => u.team !== 1 || u === b);
    at(g, b.x + 8, b.y + 8);
    b.data.wakeR = 1;
    run(g, 0.5);
    g.w.events.length = 0;
    run(g, 5);
    expect(g.w.events.filter(e => e.t === 'fx' && e.id === 'pat').length).toBe(3);
  });
  it('dead: three pats, a rest, three knocks, and then the sun, once', () => {
    const g = play();
    go(g, 'barrow2');
    slay(g, 'sexton');
    g.events.length = 0;
    run(g, 6);
    expect(boss(g, 'buriedsun')).toBeUndefined();
    expect(took(g, 'sound').length).toBe(0);
    run(g, 1.5);
    expect(took(g, 'sound').length).toBe(1);
    run(g, 5);
    expect(g.w.units.filter(u => u.def === 'buriedsun').length).toBe(1);
    expect(took(g, 'sound').length).toBe(1);
    expect(g.ch.clues).toContain('hand');
  });
  it('the grave it came out of is still open for whoever leaves it up and comes back', () => {
    const g = play();
    go(g, 'barrow2');
    const grave = () => g.w.objs.filter(o => o.data.sun).map(o => o.state);
    slay(g, 'sexton');
    expect(grave().length).toBeGreaterThan(0);
    expect(grave().every(s => s === 0)).toBe(true);
    run(g, 14);
    expect(boss(g, 'buriedsun')).toBeTruthy();
    expect(grave().every(s => s === 1)).toBe(true);
    go(g, 'lanthorn');
    go(g, 'barrow2');
    expect(boss(g, 'buriedsun')).toBeTruthy();
    expect(grave().every(s => s === 1)).toBe(true);
  });
  it('walking out between the two does not lose the second', () => {
    const g = play();
    go(g, 'barrow2');
    slay(g, 'sexton');
    run(g, 1);
    go(g, 'lanthorn');
    const h = reload(g);
    go(h, 'barrow2');
    expect(h.w.units.some(u => u.boss)).toBe(false);
    run(h, 6);
    // nothing comes up until they are standing where it is buried
    expect(h.w.units.some(u => u.boss)).toBe(false);
    at(h, h.level.arena!.x, h.level.arena!.y + 4);
    run(h, 6);
    expect(h.w.units.filter(u => u.def === 'buriedsun').length).toBe(1);
    expect(h.w.units.filter(u => u.def === 'sexton' && !u.dead).length).toBe(0);
  });
  it('what Pell never said is written down when Pell says it, and not when it was only walked into', () => {
    const g = play({ quests: { siraurel: { s: 3, n: 1 } } });
    go(g, 'barrow2');
    expect(g.q('sexton').s).toBe(1);
    expect(g.ch.clues ?? []).not.toContain('pats');
    g.heard('offer:sexton');
    expect(g.ch.clues).toContain('pats');
  });
  it('the opening does not give away what the descent is for', () => {
    const early = [
      ...NPCS.pell.first,
      ...NPCS.ysolde.first,
      ...QUESTS.filter(q => q.act === 1).flatMap(q => [...q.offer, q.remind, ...q.thanks]),
    ]
      .join(' ')
      .toLowerCase();
    for (const w of ['knock', 'alive', 'patting back', 'it is awake']) expect(early).not.toContain(w);
  });
});

const DONE = {
  sexton: { s: 3, n: 1 },
  siraurel: { s: 3, n: 1 },
  cantorhollin: { s: 3, n: 1 },
  mothermarrow: { s: 3, n: 1 },
} as Char['quests'];
describe('a small dawn', () => {
  const home = () => {
    const g = play({ quests: { ...DONE, buriedsun: { s: 2, n: 1 } }, nights: 1, night: 0 });
    g.goHome();
    return g;
  };
  it('comes in at the gate, puts out a lamp, and opens a shutter', () => {
    const g = home();
    expect(Math.hypot(g.u.x - 54, g.u.y - 32.6)).toBeLessThan(2);
    expect(town(g, 'gatelamp')[0].state).toBe(0);
    expect(town(g, 'shutter')[0].state).toBe(0);
    run(g, 0.1);
    expect(g.dawnTown).toBeGreaterThan(0);
    // nothing happens until they walk, and then one thing after the other
    const by = (id: string) => at(g, SCENE[id].cue!.x, SCENE[id].cue!.y);
    run(g, 3);
    expect(took(g, 'bark').length).toBe(0);
    by('shutter');
    run(g, 0.5);
    expect(town(g, 'shutter')[0].state).toBe(1);
    expect(town(g, 'gatelamp')[0].state).toBe(0);
    by('gatelamp');
    run(g, 2);
    expect(town(g, 'gatelamp')[0].state).toBe(1);
    expect(took(g, 'bark').length).toBe(2);
    // and each only once
    by('gatelamp');
    run(g, 5);
    by('shutter');
    run(g, 5);
    expect(took(g, 'bark').length).toBe(2);
    expect(reload(g).w.objs.filter(o => o.data.scene === 'gatelamp')[0].state).toBe(1);
  });
  it('does not run out while it is being carried, and is told to its end once it is in the lamp', () => {
    const g = home();
    run(g, 100);
    expect(g.dawnTown).toBeGreaterThan(0);
    const gold = g.ch.gold;
    g.turnIn('buriedsun');
    const paidOnce = g.ch.gold;
    g.turnIn('buriedsun');
    expect(g.ch.gold).toBe(paidOnce);
    expect(paidOnce).toBeGreaterThan(gold);
    expect(g.ch.dawns).toBe(1);
    expect(g.ch.clues).toContain('dawn');
    // both changes are there for whoever never went by the gate
    expect(town(g, 'gatelamp')[0].state).toBe(1);
    expect(town(g, 'shutter')[0].state).toBe(1);
    g.events.length = 0;
    run(g, 80);
    expect(took(g, 'dusk').length).toBe(1);
    g.scenes.told();
    run(g, 5);
    expect(took(g, 'dusk').length).toBe(1);
  });
  it('walked out on, or shut in the middle, is finished the next time', () => {
    const g = home();
    g.turnIn('buriedsun');
    go(g, 'moor');
    run(g, 80);
    expect(took(g, 'dusk').length).toBe(0);
    const h = reload(g);
    expect(h.dawnTown).toBeGreaterThan(0);
    run(h, 25);
    expect(took(h, 'dusk').length).toBe(1);
  });
  it('a save finished before any of this was here: the town as it should be, the entry, and no old scene played again', () => {
    const c = { quests: { ...DONE, buriedsun: { s: 3, n: 1 } } as Char['quests'], nights: 1, night: 0 };
    const g = play(c);
    expect(g.ch.said).toBeUndefined();
    expect(town(g, 'shutter')[0].state).toBe(1);
    expect(town(g, 'gatelamp')[0].state).toBe(1);
    expect(g.ch.clues).toEqual(['marrow', 'hand', 'dawn']);
    expect(took(g, 'clue').length).toBe(0);
    run(g, 40);
    expect(took(g, 'dusk').length).toBe(0);
    expect(g.dawnTown).toBeLessThanOrEqual(0);
    expect(took(g, 'bark').length).toBe(0);
  });
  it('one that was left with the coal still in the coat can still hand it over', () => {
    const g = play({ quests: { ...DONE, buriedsun: { s: 2, n: 1 } }, nights: 1, night: 0 });
    expect(town(g, 'gatelamp')[0].state).toBe(0);
    expect(g.mark('ysolde')).toBe('?');
    g.turnIn('buriedsun');
    expect(g.ch.dawns).toBe(1);
  });
  it('another Night begins only when it is asked for, relights the lamp, and leaves the shutter open', () => {
    const g = home();
    g.turnIn('buriedsun');
    run(g, 80);
    g.scenes.told();
    expect(g.ch.night).toBe(0);
    g.setNight(1);
    expect(paid(g.ch, 'buriedsun')).toBe(false);
    expect(town(g, 'gatelamp')[0].state).toBe(0);
    expect(town(g, 'shutter')[0].state).toBe(1);
    expect(town(g, 'tansy').some(o => o.data.note === 'tansy')).toBe(false);
    expect(g.ch.clues).toContain('dawn');
    expect(g.ch.seenTips.some(t => t === DUSK || t.startsWith('cue:') || t.startsWith('told:'))).toBe(false);
    expect(cueId('x')).toBe('cue:x');
    // the second morning is told like the first
    g.ch.quests = { ...DONE, buriedsun: { s: 2, n: 1 } };
    g.ch.nights = 2;
    g.goHome();
    g.turnIn('buriedsun');
    expect(g.ch.dawns).toBe(2);
  });
  it('dug up again on the same Night, it goes back to sleep: no second ending, morning or reward', () => {
    const g = home();
    g.turnIn('buriedsun');
    run(g, 80);
    g.scenes.told();
    go(g, 'barrow2');
    const n = g.ch.clues!.length;
    // the Sexton is at the graveside as he always was
    expect(g.w.units.some(u => u.def === 'sexton')).toBe(true);
    slay(g, 'sexton');
    run(g, 14);
    g.events.length = 0;
    slay(g, 'buriedsun');
    run(g, 7);
    expect(took(g, 'ending').length).toBe(0);
    expect(g.ch.dawns).toBe(1);
    expect(g.ch.nights).toBe(1);
    expect(g.q('buriedsun').s).toBe(3);
    expect(took(g, 'quest').length).toBe(0);
    expect(g.ch.clues!.length).toBe(n);
    go(g, 'lanthorn');
    run(g, 30);
    expect(took(g, 'dusk').length).toBe(0);
  });
  it('the first time, the way home is told and the errand is left to be handed in', () => {
    const g = play({ quests: { ...DONE, sexton: { s: 1, n: 0 } } });
    go(g, 'barrow2');
    slay(g, 'sexton');
    run(g, 14);
    slay(g, 'buriedsun');
    run(g, 7);
    expect(took(g, 'ending').length).toBe(1);
    expect(g.q('buriedsun').s).toBe(2);
    expect(g.ch.dawns ?? 0).toBe(0);
  });
});

const GREAT = ['mothermarrow', 'cantorhollin', 'siraurel', 'sexton', 'buriedsun'];
describe('a save made at any point', () => {
  it('comes back to the same town, the same journal and the same neighbours', { timeout: 60000 }, () => {
    const look = (g: Game) =>
      g.w.objs
        .filter(o => o.data.scene)
        .map(o => [o.data.scene, o.model, o.state, o.x, o.y].join())
        .sort();
    for (let n = 0; n <= GREAT.length; n++)
      for (const s of [2, 3]) {
        const quests = Object.fromEntries(
          GREAT.slice(0, n).map((q, i) => [q, { s: i === n - 1 ? s : 3, n: 1 }]),
        ) as Char['quests'];
        const g = play({ quests, nights: n === 5 ? 1 : 0 }),
          h = reload(g);
        expect(look(h), `${n} dead, ${s}`).toEqual(look(g));
        expect(h.ch.clues).toEqual(g.ch.clues);
        for (const who of Object.keys(NPCS) as NpcId[]) {
          expect(h.mark(who)).toBe(g.mark(who));
          expect(saying(h.ch, who)?.id).toBe(saying(g.ch, who)?.id);
        }
        // and through a portal and back
        go(h, 'moor');
        go(h, 'lanthorn');
        expect(look(h)).toEqual(look(g));
      }
  });
  it('every great one can be killed before anybody has asked, and is paid for once', { timeout: 60000 }, () => {
    for (const def of GREAT.slice(0, 4)) {
      const g = play();
      go(g, { mothermarrow: 'ossuary2', cantorhollin: 'abbey2', siraurel: 'shaft2', sexton: 'barrow2' }[def]!);
      g.ch.quests = {};
      slay(g, def);
      expect(g.q(def).s, def).toBe(2);
      go(g, 'lanthorn');
      expect(g.questsFor(QUESTS.find(q => q.id === def)!.giver).done.map(q => q.id)).toContain(def);
      g.turnIn(def);
      const { gold, ap, sp, xp } = g.ch;
      g.turnIn(def);
      expect([g.ch.gold, g.ch.ap, g.ch.sp, g.ch.xp], def).toEqual([gold, ap, sp, xp]);
      expect(new Set(g.ch.clues).size).toBe(g.ch.clues!.length);
    }
  });
});

describe('what was said', () => {
  it('is kept in order, once, and never more than so much of it', () => {
    const c = newChar('C', 'druid');
    note(c, 'first:ysolde');
    note(c, 'offer:warmground');
    note(c, 'first:ysolde');
    note(c, 'offer:nothing');
    note(c, 'gossip:pell:99');
    expect(heard(c)).toEqual([
      { who: NPCS.ysolde.name, text: NPCS.ysolde.first.join(' ') },
      { who: NPCS.pell.name, text: QUESTS[0].offer.join(' ') },
    ]);
    c.said!.push('gone:from:the:game');
    expect(heard(c).length).toBe(2);
    expect(heard(newChar('C', 'druid'))).toEqual([]);
    for (const n of Object.keys(NPCS) as NpcId[]) {
      note(c, 'first:' + n);
      NPCS[n].gossip.forEach((_, i) => note(c, `gossip:${n}:${i}`));
    }
    for (const q of QUESTS) for (const k of ['offer', 'thanks']) note(c, `${k}:${q.id}`);
    for (const b in BOSS_LINES) note(c, 'boss:' + b);
    expect(c.said!.length).toBeLessThanOrEqual(90);
    expect(heard(c).at(-1)!.who).toBe(BOSS_LINES.buriedsun.name);
    expect(SCENE.tansy.say).toBeTruthy();
  });
});
