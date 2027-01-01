// Writes the browser game's places, people and words as C tables for the handheld. npx tsx gba/bake/data.ts <outdir>
import { writeFileSync } from 'node:fs';
import { HAND, build, frame } from './zones';
import { ZONES } from '../../src/data/zones';
import { MONSTERS, mobHp, mobDmg, mobXp } from '../../src/data/monsters';
import { QUESTS, NPCS, INTRO, BOSS_LINES } from '../../src/data/quests';
import { CLASSES, CLASS_IDS } from '../../src/data/classes';
import { SKILLS } from '../../src/data/skills';
import { BASES, UNIQUES, wavg, abase } from '../../src/data/items';
import { EPITAPHS } from '../../src/data/lore';
const out = process.argv[2];
const T = (s: string) => JSON.stringify(s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u2014/g, '-').replace(/\u2013/g, '-').replace(/\u2026/g, '...').replace(/\u00b7/g, '-')).replace(/[\u0080-\u00ff]/g, c => '\\' + c.charCodeAt(0).toString(8));
const F = (v: number) => Math.round(v * 256);
export const MOBS = ['gravewoken', 'marrowman', 'marrowarcher', 'wickling', 'chandler', 'gravehound', 'mourner', 'crow', 'sineater', 'mothermarrow'];
export const NPC = ['ysolde', 'dunstan', 'agnes', 'thimblerig', 'maud', 'pell'];
export const SK: Record<string, string[]> = { amazon: ['splitshot', 'coalshaft', 'vault', 'blackrain'], sorcerer: ['cinderbolt', 'winterring', 'forkedtongue', 'fallennoon'], barbarian: ['cleave', 'felldrop', 'howl', 'worldsplitter'], paladin: ['sunlance', 'charge', 'hallowedground', 'executionbell'], druid: ['landslip', 'strangleroot', 'pack', 'gale'], assassin: ['fanofknives', 'shadowstep', 'cloakofash', 'firepot'] };
const FAMS = ['bow', 'wand', 'great', 'mace', 'staff', 'dagger', 'head', 'mail', 'hands', 'feet', 'neck', 'ring'];
const KIND: Record<string, string> = { urn: 'OB_URN', chest: 'OB_CHEST', grave: 'OB_GRAVE', shrine: 'OB_SHRINE', waypoint: 'OB_WAY', bigbell: 'OB_BELL', stash: 'OB_STASH', epitaph: 'OB_EPITAPH' };
const SHR = ['ember', 'haste', 'ward', 'lantern', 'plenty'];
let c = '#include "game.h"\n', h = '', eps: string[] = [];
const bits = (w: number, hh: number, f: (x: number, y: number) => boolean) => { const st = (w + 7) >> 3, b = new Uint8Array(st * hh); for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (f(x, y)) b[(x >> 3) + y * st] |= 1 << (x & 7); return b; };
const arr = (n: string, b: ArrayLike<number>) => `static const u8 ${n}[] = {${Array.from(b).join(',')}};\n`;
let zs = '';
for (const z of HAND) {
  const L = build(z.id), Z = ZONES[z.id], [x0, y0, tw, th] = frame(L);
  for (const o of L.objs) if (KIND[o.kind] && !['urn', 'grave'].includes(o.kind)) L.nav.setCircle(o.x, o.y, o.kind === 'bigbell' ? 1.5 : o.kind === 'epitaph' ? 0.4 : 0.55, 1); else if (o.kind === 'urn') L.nav.setCircle(o.x, o.y, (o.r ?? 0.4) + 0.05, 0);
  L.nav.buildClearance();
  // where a person's middle may be, four samples to the metre; and what stops an arrow, one to the metre
  c += arr(`walk_${z.id}`, bits(L.w * 4, L.h * 4, (x, y) => L.nav.fits((x + 0.5) / 4, (y + 0.5) / 4, 0.34))); c += arr(`shot_${z.id}`, bits(L.w, L.h, (x, y) => !!L.solid[x + y * L.w] || !!L.sight[x + y * L.w]));
  const npcs = L.spawns.filter(s => s.def.startsWith('npc:')); let sp = L.spawns.filter(s => MOBS.includes(s.def)); const groups = [...new Set(sp.map(s => s.group))];
  // the first packs anybody meets, just inside the moor, are small ones: someone new may stand still and hold A
  if (HAND.indexOf(z) === 1) { const near = groups.filter(g => sp.some(s => s.group === g && Math.hypot(s.x - L.entry.x, s.y - L.entry.y) < 20)), n: Record<string, number> = {}; sp = sp.filter(s => !near.includes(s.group) || (!s.rank && (n[s.group] = (n[s.group] ?? 0) + 1) <= 4)); }
  c += `static const SpawnD sp_${z.id}[] = {${sp.map(s => `{${F(s.x)},${F(s.y)},M_${s.def.toUpperCase()},${s.rank},${groups.indexOf(s.group)},${s.dormant ? 1 : 0}}`).join(',') || '{0}'}};\n`;
  c += `static const ObjD ob_${z.id}[] = {${L.objs.filter(o => KIND[o.kind]).map(o => { let d = 0; if (o.kind === 'shrine') d = Math.max(0, SHR.indexOf(o.data?.k)); if (o.kind === 'chest' || o.kind === 'grave') d = o.data?.good ? 1 : 0; if (o.kind === 'epitaph') { eps.push(o.data.text); d = eps.length - 1; } return `{${F(o.x)},${F(o.y)},${KIND[o.kind]},${d}}`; }).join(',') || '{0}'}};\n`;
  c += `static const ExitD ex_${z.id}[] = {${L.exits.map(e => `{${F(e.x)},${F(e.y)},${HAND.findIndex(q => q.id === e.to)},${e.back ? 1 : 0}}`).join(',')}};\n`;
  if (npcs.length) c += `const PersonD people[] = {${npcs.map(n => `{${F(n.x)},${F(n.y)},N_${n.def.slice(4).toUpperCase()}}`).join(',')}};\nconst int people_n = ${npcs.length};\n`;
  c += ['til', 'cel', 'ovt', 'ovi', 'ovd', 'pal'].map(e => `extern const u8 map_${z.id}_${e}[];`).join(' ') + '\n'; const p = (q: any) => q ? `${F(q.x)},${F(q.y)}` : '-1,-1';
  zs += `  {${T(Z.name)}, ${T(Z.sub)}, ${Z.lvl}, ${L.w}, ${L.h}, ${L.indoor || Z.los ? 1 : 0}, MU_${Z.boss ? 'CRYPT' : Z.music.toUpperCase()}, ${x0 * 8}, ${y0 * 8}, ${tw}, ${th}, map_${z.id}_til, (const u16*)map_${z.id}_cel, map_${z.id}_ovt, (const u16*)map_${z.id}_ovi, (const u16*)map_${z.id}_ovd, (const u16*)map_${z.id}_pal, walk_${z.id}, shot_${z.id}, sp_${z.id}, ob_${z.id}, ex_${z.id}, ${sp.length}, ${L.objs.filter(o => KIND[o.kind]).length}, ${L.exits.length}, ${p(L.entry)}, ${p(L.backEntry)}, ${p(L.waypoint)}, ${p(L.arena)}, ${L.arena ? F(L.arena.r) : 0}},\n`;
}
c += `const ZoneD zones[] = {\n${zs}};\n`;
/* She is met two or three levels sooner here than in the big game, so she is a little less of her. */
const SOFT: Record<string, { hp: number; dmg: number }> = { mothermarrow: { hp: 0.72, dmg: 0.86 } };
c += `const MonD mons[] = {\n${MOBS.map(m => { const d = MONSTERS[m]; return `  {${T(d.name)}, ${F(d.hp * (SOFT[m]?.hp ?? 1))}, ${F(d.dmg * (SOFT[m]?.dmg ?? 1))}, ${Math.round(d.speed * 256 / 60 * 16)}, ${F(d.reach ?? 1)}, ${Math.round((d.xp ?? 1) * 16)}, ${d.fly ? 1 : 0}, ${Math.round((d.mass ?? 1) * 4)}},`; }).join('\n')}\n};\n`;
const list = (a: string[]) => `(const char*const[]){${a.map(T).join(',')},0}`;
c += `const NpcD npcs[] = {\n${NPC.map(n => { const d = (NPCS as any)[n]; const g = d.gossip.filter((q: any) => ![...'x'].includes(q) && (q[0] === null || ['warmground', 'silentbell', 'mothermarrow'].includes(q[0]))); return `  {${T(d.name)}, ${T(d.role)}, ${list(d.first)}, ${list(d.greet)}, ${list(g.map((q: any) => q[1]))}, (const s8[]){${g.map((q: any) => q[0] ? ['warmground', 'silentbell', 'mothermarrow'].indexOf(q[0]) : -1).join(',')}}, ${g.length}, ${d.greet.length}},`; }).join('\n')}\n};\n`;
c += `const QuestD quests[] = {\n${QUESTS.filter(q => q.act === 1).map(q => `  {${T(q.name)}, ${T(q.goal)}, N_${q.giver.toUpperCase()}, Z_${q.zone.toUpperCase()}, ${list(q.offer)}, ${T(q.remind)}, ${list(q.thanks)}, ${T(q.after ?? '')}},`).join('\n')}\n};\n`;
c += `const ClassD classes[] = {\n${CLASS_IDS.map(k => { const d = CLASSES[k]; return `  {${T(d.name)}, ${T(d.title)}, ${T(d.blurb)}, ${T(d.rule.name)}, ${d.str}, ${d.dex}, ${d.vit}, ${d.spi}, ${F(d.lifeL)}, ${F(d.manaL)}, ${Math.round(d.speed * 0.8 * 256 / 60 * 16)}, {${SK[k].map(s => `{${T(SKILLS[s].name)}, ${T(SKILLS[s].desc)}}`).join(', ')}}},`; }).join('\n')}\n};\n`;
c += `const char *const base_names[][5] = {\n${FAMS.map(f => `  {${(BASES as any)[f].names.map(T).join(',')}},`).join('\n')}\n};\nconst char *const epitaphs[] = {${eps.map(T).join(',\n  ')}};\nconst char *const intro_text[] = {${INTRO.map(T).join(',\n  ')},0};\nconst char *const boss_wake = ${T(BOSS_LINES.mothermarrow.wake[0])}, *const boss_die = ${T(BOSS_LINES.mothermarrow.die[0])};\n`;
const LV = [...Array(64).keys()]; const tab = (n: string, f: (l: number) => number) => `const s32 ${n}[64] = {${LV.map(l => Math.round(f(Math.max(1, l)) * 256)).join(',')}};\n`;
c += tab('lv_hp', mobHp) + tab('lv_dmg', mobDmg) + tab('lv_xp', mobXp) + tab('lv_wpn', wavg) + tab('lv_arm', abase); c += `const s16 sine[256] = {${[...Array(256).keys()].map(i => Math.round(Math.sin(i / 128 * Math.PI) * 4096)).join(',')}};\n`;
const spare = EPITAPHS.filter(e => !eps.includes(e)); void spare;
h += `#pragma once\nenum { ${MOBS.map(m => 'M_' + m.toUpperCase()).join(', ')}, M_WOLF, M_WATCH, M_N };\nenum { ${NPC.map(m => 'N_' + m.toUpperCase()).join(', ')} };\nenum { ${HAND.map(m => 'Z_' + m.id.toUpperCase()).join(', ')}, Z_N };\nenum { MU_TITLE, MU_TOWN, MU_MOOR, MU_CRYPT, MU_BOSS, MU_N };\nenum { Q_WARM, Q_BELL, Q_MARROW, Q_N };\nenum { ${CLASS_IDS.map(m => 'C_' + m.toUpperCase()).join(', ')} };\nenum { ${FAMS.map(m => 'F_' + m.toUpperCase()).join(', ')}, F_N };\n`;
writeFileSync(`${out}/data.c`, c); writeFileSync(`${out}/ids.h`, h);
writeFileSync(`${out}/uniques.txt`, UNIQUES.filter(u => u.lvl <= 15).map(u => `${u.id}|${u.name}|${u.fam}|${u.lvl}|${u.flavor}|${JSON.stringify(u.mods)}`).join('\n'));
console.log('data.c', (c.length / 1024).toFixed(0) + ' KB', eps.length, 'epitaphs');
