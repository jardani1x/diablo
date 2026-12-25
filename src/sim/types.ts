import type { Elem, Mod, Stats } from './stats';
import type { Level } from './level';
import type { World } from './world';

export type Dmg = Partial<Record<Elem, number>>;
export interface HitOpts {
  skill?: string; melee?: boolean; spell?: boolean; dot?: boolean; proc?: boolean; noCrit?: boolean; critBonus?: number; forceCrit?: boolean; knock?: number; stun?: number; slow?: number; slowDur?: number; chill?: number; burn?: number; bleed?: number; leech?: number; fromX?: number; fromY?: number; quiet?: boolean; noReact?: boolean; fear?: number; root?: number; noBlock?: boolean; heavy?: boolean;
}
export interface Buff { id: string; dur: number; t: number; mods?: Mod[]; stacks: number; maxStacks?: number; src?: Unit; tick?: number; tickT?: number; onTick?: (w: World, u: Unit, b: Buff) => void; onEnd?: (w: World, u: Unit, b: Buff) => void; debuff?: boolean; art?: string; icon?: string; name?: string; absorb?: number; data?: any; hidden?: boolean }
export interface Aim { x: number; y: number; a: number; target: Unit | null }
export interface Action {
  id: string; anim: string; t: number; dur: number; hit: number; fired: boolean; aim: Aim; lvl: number; rate: number; skill?: SkillDef; mob?: MobSkill; channel?: boolean; chT?: number; n?: number; data?: any; move?: { vx: number; vy: number; t0: number; t1: number; ghost?: boolean; z?: number; hitR?: number; hitDone?: Set<number>; onHit?: (w: World, u: Unit, t: Unit) => void; onEnd?: (w: World, u: Unit) => void }; lockTurn?: boolean; uninterruptible?: boolean; /** It has been said that this found nobody. */ missed?: boolean;
}
export type UnitKind = 'player' | 'monster' | 'minion' | 'npc' | 'dummy';
export interface Unit {
  id: number; kind: UnitKind; team: 0 | 1 | 2; def: string; name: string; model: string; x: number; y: number; px: number; py: number; a: number; r: number; z: number; pz: number;
  lvl: number; hp: number; maxHp: number; mp: number; maxMp: number; base: Mod[]; st: Stats; dirty: boolean; speed: number; dead: boolean; deadT: number; act: Action | null; buffs: Buff[]; cds: Record<string, number>;
  vx: number; vy: number; moving: boolean; kx: number; ky: number; stagger: number; stun: number; root: number; fear: number; hitFlash: number; owner?: Unit; life?: number; ai?: any; rank: 0 | 1 | 2 | 3; omens?: string[]; scale: number; ghost?: boolean; invuln: number; stealth?: boolean; tags: string[]; form?: string; wdmg: [number, number]; aggro: boolean; noCorpse?: boolean; spawnT: number; corpseUsed?: boolean; leash?: { x: number; y: number }; xpv: number; boss?: boolean; group?: number; data: any; light?: number; mass: number; tint?: [number, number, number, number]; armorBase: number; res: Partial<Record<Elem, number>>; weaponKind?: string; dodgeT?: number;
}
export interface Proj { id: number; owner: Unit; x: number; y: number; px: number; py: number; z: number; vx: number; vy: number; r: number; life: number; t: number; dmg: Dmg; opts: HitOpts; pierce: number; homing: number; target?: Unit | null; art: string; hit: Set<number>; onHit?: (w: World, p: Proj, t: Unit) => boolean | void; onEnd?: (w: World, p: Proj, wall: boolean) => void; onTick?: (w: World, p: Proj, dt: number) => void; dead?: boolean; arc?: number; acc?: number; bounce?: number; size: number; rehit?: number; ghost?: boolean; data?: any }
export interface Zone { id: number; owner: Unit; x: number; y: number; r: number; dur: number; t: number; tick: number; tt: number; dmg?: Dmg; opts?: HitOpts; art: string; follow?: Unit; onTick?: (w: World, z: Zone) => void; onEnd?: (w: World, z: Zone) => void; vx?: number; vy?: number; team: 0 | 1; delay?: number; data?: any; a?: number; w?: number; len?: number; dead?: boolean }
export interface GroundItem { id: number; x: number; y: number; item?: any; gold?: number; t: number; orb?: 'life' | 'mana'; /** Put down on purpose: it stays there until it is picked up on purpose. */ left?: boolean }
export interface Obj { id: number; kind: string; x: number; y: number; a: number; model: string; state: number; r: number; name: string; use?: boolean; data: any; t: number; hp?: number; light?: [number, number, number, number]; scale: number; blocks?: boolean; label?: string }
export interface SkillDef {
  id: string; name: string; cls: string; tree: 0 | 1 | 2; tier: number; icon: string; desc: string; passive?: boolean; anim?: string; time?: number; hit?: number; mana?: (l: number) => number; cd?: (l: number, s: Stats) => number; range?: number; weapon?: 'bow' | 'melee' | 'shield'; attack?: boolean; spell?: boolean; channel?: boolean; tick?: number; form?: 'wolf' | 'bear' | 'human' | 'any'; aura?: boolean; self?: boolean; uninterruptible?: boolean; lockTurn?: boolean;
  dmg?: (l: number, u: Unit | null) => Dmg; wd?: (l: number) => number; elem?: Elem; syn?: [string, number][]; info?: (l: number, u: Unit | null) => [string, string][]; mods?: (l: number, u: Unit) => Mod[];
  hits?: number[]; conv?: Elem; minion?: boolean; fire?: (w: World, u: Unit, aim: Aim, l: number, act: Action) => void; can?: (w: World, u: Unit, aim: Aim, l: number) => boolean; end?: (w: World, u: Unit, act: Action) => void; start?: (w: World, u: Unit, aim: Aim, l: number, act: Action) => void; ai?: string;
}
export interface MobSkill { id: string; cd: number; min?: number; range: number; time: number; hit: number; anim: string; w?: number; fire: (w: World, u: Unit, aim: Aim, act: Action) => void; start?: (w: World, u: Unit, aim: Aim, act: Action) => void; when?: (w: World, u: Unit, t: Unit) => boolean; lock?: boolean; hold?: boolean; tick?: number }
export type GameEvent = { t: string; [k: string]: any };
export type { Level, World };
