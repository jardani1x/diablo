import type { SkillDef } from '../../sim/types';
import { AMAZON } from './amazon';
import { SORCERER } from './sorcerer';
import { BARBARIAN } from './barbarian';
import { PALADIN } from './paladin';
import { DRUID } from './druid';
import { ASSASSIN } from './assassin';
import { reach } from './util';
export const CLASS_SKILLS: Record<string, SkillDef[]> = {
  amazon: AMAZON,
  sorcerer: SORCERER,
  barbarian: BARBARIAN,
  paladin: PALADIN,
  druid: DRUID,
  assassin: ASSASSIN,
};
/** The plain attack everybody has: swing, thrust or shoot whatever is in hand. */
const STRIKE: SkillDef = {
  id: 'strike',
  name: 'Strike',
  cls: '',
  tree: 0,
  tier: 0,
  icon: 'strike',
  attack: true,
  anim: 'auto',
  time: 0.8,
  hit: 0.45,
  range: 1.3,
  mana: () => 0,
  wd: () => 1,
  desc: 'Use what is in your hand.',
  fire(w, u, aim) {
    const k = u.weaponKind;
    if (k === 'bow') {
      // (a blade sweeps over two or three of them; an arrow goes through to one more)
      w.shoot(u, {
        a: aim.a,
        speed: 17,
        art: 'arrow',
        dmg: w.weapon(u, 1),
        opts: { skill: 'strike' },
        pierce: 1,
        life: 0.85,
      });
      w.emit('shoot', { u: u.id, art: 'arrow' });
    } else if (k === 'staff' || k === 'wand') {
      w.shoot(u, { a: aim.a, speed: 13, art: 'mote', dmg: w.weapon(u, 1), opts: { skill: 'strike' }, life: 0.75 });
      w.emit('shoot', { u: u.id, art: 'mote' });
    } else {
      w.arc(u, reach(u) + 0.35, 75, () => w.weapon(u, 1), { skill: 'strike', melee: true }, aim.a, 2);
      w.emit('swing', { u: u.id });
    }
  },
};
export const SKILLS: Record<string, SkillDef> = { strike: STRIKE };
for (const c in CLASS_SKILLS) for (const s of CLASS_SKILLS[c]) SKILLS[s.id] = s;
export const TIER_LEVEL = [1, 4, 9, 15, 22];
export const TREE_NAMES: Record<string, [string, string, string]> = {
  amazon: ['Longbow', 'Tidespear', 'Huntcraft'],
  sorcerer: ['Cinder', 'Rime', 'Storm'],
  barbarian: ['Butchery', 'Warcries', 'Stone'],
  paladin: ['Blade', 'Rites', 'Judgement'],
  druid: ['Hide', 'Root', 'Weather'],
  assassin: ['Knives', 'Shade', 'Snares'],
};
