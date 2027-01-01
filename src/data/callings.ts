import type { ClassId } from './classes';

/**
 * What the page with the six coffins says about each of them. Every claim here is one the simulation keeps:
 * tests/classes.test.ts plays the openings and counts.
 */
export interface Calling {
  /** What a fight with this one is like, in a sentence. */
  promise: string;
  /** A first move that works on the first evening. */
  opening: string;
  /** What the rule asks for as soon as there is a point to spend, if it needs one. */
  soon?: string;
}
export const CALLINGS: Record<ClassId, Calling> = {
  amazon: {
    promise: 'She fights from far off, and every arrow into the same target counts for more than the last.',
    opening: 'Splitshot into the pack, three arrows at a time. Then plain arrows into one of them until it drops.',
  },
  sorcerer: {
    promise: 'She burns a whole crowd from across a field, and must not let it reach her.',
    opening: 'Cinderbolt into the middle. It bursts, and leaves them burning.',
    soon: 'From level 2: Rimeshard on one that burns, and it goes up in steam.',
  },
  barbarian: {
    promise: 'He walks into the crowd, and the longer it lasts the faster and harder he swings.',
    opening:
      'Let them close in, then Cleave. One swing takes in nearly half a circle, and everybody it meets adds Fury.',
  },
  paladin: {
    promise: 'He holds his ground behind a shield and wears down whatever walks into his light.',
    opening: 'Stand in a gap and let them come. Litany of Blows is three strikes in one go.',
    soon: 'From level 2: the Rite of Embers burns whoever is inside your light.',
  },
  druid: {
    promise: 'He throws the hillside from a distance, or changes shape and finishes it close up.',
    opening: 'Landslip. The boulder rolls through all of them and knocks them aside.',
    soon: 'From level 2: Rend makes you a wolf, and the change alone is worth 20% more damage for five seconds.',
  },
  assassin: {
    promise: 'She is quick and works close, and saves up small cuts to spend on a large one.',
    opening: 'Twin Fangs on one of them, again and again. Each time the second cut lands you have a Thread.',
    soon: 'From level 4: Fan of Knives spends every Thread at once, three more knives for each.',
  },
};
