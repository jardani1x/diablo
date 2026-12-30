/**
 * The music, written down. There is one tune in the parish, the Digging Song, and every place remembers it differently:
 * plain in the town, drowned in the abbey, gilded in the mine. It opens with three knocks on one note, climbs, and stops
 * one step short of where it is going. Only the Dawn sings the last note.
 *
 * Tunes are in degrees of the place's scale (1 is the home note, 8 the one above), one token to a beat:
 * `_` holds, `.` rests, `a/b` splits the beat, `+` and `-` bend a note by a semitone.
 */
export const MODES = {
  dorian: [0, 2, 3, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  /** Minor with a low second and a high seventh: made for vaults. */
  vault: [0, 1, 3, 5, 7, 8, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  /** Bright below, dark above. */
  grave: [0, 2, 4, 5, 7, 8, 10],
} as const;
export type Mode = keyof typeof MODES;

export interface Part {
  /** An instrument or a drum. */
  i: string;
  /** A written tune. */
  l?: string;
  /** Where degree 1 lies for this part, as a midi note. */
  o?: number;
  /** Broken chords, in degrees above the root of the bar's chord; one is chosen for each bar. */
  a?: string[];
  /** Held chords: how many voices, between which notes. */
  pad?: [number, number, number];
  /** Degrees held whatever the harmony does. */
  ped?: number[];
  /** How many bars each held note lasts, or how many go by between broken chords. */
  len?: number;
  /** Drum strokes, a pattern to a bar: X hard, x middling, o soft, ? now and then. */
  x?: string[];
  /** Stray notes: chance per beat, and which. */
  s?: [number, number[]];
  v: number;
  pan?: number;
  /** First bar of the section it plays in. */
  from?: number;
  /** Chance that it plays at all this time round. */
  p?: number;
  /** Only in danger: silent below the first figure, full a little above it. */
  k?: number;
}
export interface Section {
  n: number;
  ch: string;
  parts: Part[];
  mode?: Mode;
}
export interface Place {
  bpm: number;
  beats: number;
  mode: Mode;
  form: string[];
  /** Evens the places out against one another. */
  vol: number;
  sec: Record<string, Section>;
  /** Played on top when something is trying to kill you. */
  fight?: Part[];
}

// ------------------------------------------------------------ the Digging Song
export const SONG =
  '5 5 5 | 8 _ _ | 7 6 5 | 4 _ _ | 4 4 4 | 6 _ _ | 5 4 3 | 2 _ _ | 5 5 5 | 8 _ _ | 9 8 7 | 8 _ 5 | 3 2 1 | 2 _ 0 | 1 _ _ | _ _ _';
export const SONG_CH = '1 1 7 4 4 4 3 5 1 1 7 1 1 5 1 1';
const UNDER =
  '. . . | . 5 3 | 2 4 3 | -1 _ _ | -1 -1 -1 | 4 _ _ | 3 2 1 | 0 _ _ | 3 3 3 | 5 _ _ | 7 6 5 | 5 _ 3 | 1 0 -1 | 0 _ -2 | 1 _ _ | _ _ _';
const ANSWER = '8 8 8 | 7 _ 5 | 6 _ 4 | 5 _ _ | 6 6 6 | 5 _ 3 | 4 _ 2 | 1 _ _';
const ANSWER_CH = '1 7 4 5 4 1 7 1';
/** The first half, walked instead of danced. */
const SLOW = '5 5 5 _ | 8 _ _ _ | 7 6 5 _ | 4 _ _ _ | 4 4 4 _ | 6 _ _ _ | 5 4 3 _ | 2 _ _ _';
const SLOW2 = '5 5 5 _ | 8 _ _ _ | 9 8 7 _ | 8 _ 5 _ | 3 2 1 _ | 2 _ 0 _ | 1 _ _ _ | _ _ _ _';
/** What the song has been trying to say. */
export const DAWN = '5 5 5 | 8 _ _ | 9 _ 8 | 10 _ _ | 12 _ 11 | 10 _ 9 | 8 _ _ | _ _ _';

const fight4: Part[] = [
  { i: 'dum', x: ['X...x...x.......', 'X...x...x...o.o.'], v: 0.75, k: 0.08 },
  { i: 'viol', a: ['1 1 1 . 1 1 1 .', '1 1 1 . 1 1 8 .'], o: 38, v: 0.4, k: 0.3 },
  { i: 'tek', x: ['..o...o...o.o.o.', '..o...o.o.o.o.oo'], v: 0.55, k: 0.42, pan: 0.2 },
  { i: 'war', x: ['X...............', 'X.......x.......'], v: 0.6, k: 0.55 },
  { i: 'horn', l: '1 _ _ _ | . . . . | 2 _ _ _ | 1 _ _ _', o: 38, v: 0.45, k: 0.72 },
];
const fight3: Part[] = [
  { i: 'dum', x: ['X...x...x...', '......o...o.'], v: 0.75, k: 0.08 },
  { i: 'viol', a: ['1 1 1 1 1 1', '1 . 1 1 . 1'], o: 38, v: 0.4, k: 0.3 },
  { i: 'tek', x: ['..o.o...o.o.', '..o...o.o.oo'], v: 0.55, k: 0.42, pan: 0.2 },
  { i: 'war', x: ['X...........'], v: 0.6, k: 0.55 },
  { i: 'horn', l: '1 _ _ | . . . | 2 _ _ | 1 _ _', o: 38, v: 0.45, k: 0.72 },
];
const drone = (v: number, len = 2): Part => ({ i: 'viol', ped: [1], o: 38, len, v: v * 0.66 });

export const PLACES: Record<string, Place> = {
  title: {
    bpm: 66,
    vol: 1.15,
    beats: 3,
    mode: 'dorian',
    form: ['open', 'song', 'answer', 'both', 'out'],
    sec: {
      open: {
        n: 4,
        ch: '1 1 1 1',
        parts: [
          { i: 'viol', ped: [1, 5], o: 38, len: 4, v: 0.45 },
          { i: 'under', x: ['...', 'XxX'], v: 0.6 },
        ],
      },
      song: {
        n: 16,
        ch: SONG_CH,
        parts: [
          { i: 'wire', l: SONG, o: 74, v: 0.5, pan: 0.15 },
          { i: 'lute', a: ['1 . 5 . 8 .', '1 . 8 . 5 .'], o: 50, v: 0.4, pan: -0.25 },
          { i: 'men', pad: [3, 45, 62], v: 0.26, from: 8 },
          drone(0.24, 4),
        ],
      },
      answer: {
        n: 8,
        ch: ANSWER_CH,
        parts: [
          { i: 'women', l: ANSWER, o: 62, v: 0.42 },
          { i: 'men', pad: [3, 45, 62], v: 0.3 },
          { i: 'lute', a: ['1 5 8 10 8 5'], o: 50, v: 0.4, pan: -0.25 },
        ],
      },
      both: {
        n: 16,
        ch: SONG_CH,
        parts: [
          { i: 'viol', l: SONG, o: 62, v: 0.52, pan: -0.12 },
          { i: 'women', l: UNDER, o: 62, v: 0.3, pan: 0.2 },
          { i: 'wire', l: SONG, o: 74, v: 0.3, from: 8, pan: 0.3 },
          { i: 'lute', a: ['1 5 8 10 8 5', '1 8 10 12 10 8'], o: 50, v: 0.42, pan: -0.3 },
          { i: 'men', pad: [3, 45, 62], v: 0.28 },
          { i: 'bell', a: ['1'], len: 2, o: 50, v: 0.24, p: 0.7 },
        ],
      },
      out: {
        n: 8,
        ch: '1 1 1 1 1 1 1 1',
        parts: [
          { i: 'viol', ped: [1, 5], o: 38, len: 4, v: 0.4 },
          { i: 'wire', l: '5 5 5 | 8 _ _ | . . . | . . . | 5 5 5 | 8 _ _ | . . . | . . .', o: 74, v: 0.38 },
          { i: 'under', x: ['...', '...', 'XxX', '...'], v: 0.6 },
        ],
      },
    },
  },
  town: {
    bpm: 84,
    vol: 1.5,
    beats: 3,
    mode: 'dorian',
    form: ['in', 'song', 'answer', 'song2', 'reel', 'rest'],
    sec: {
      in: {
        n: 4,
        ch: '1 1 7 1',
        parts: [
          { i: 'lute', a: ['1 5 8 10 8 5'], o: 50, v: 0.5, pan: -0.2 },
          { i: 'gurdy', ped: [1], o: 50, len: 4, v: 0.16 },
        ],
      },
      song: {
        n: 16,
        ch: SONG_CH,
        parts: [
          { i: 'lute', l: SONG, o: 62, v: 0.56, pan: 0.15 },
          { i: 'lute', a: ['1 5 8 10 8 5', '1 8 5 8 10 8', '1 5 8 5 10 5'], o: 38, v: 0.4, pan: -0.25 },
          { i: 'gurdy', ped: [1], o: 50, len: 4, v: 0.14 },
        ],
      },
      answer: {
        n: 8,
        ch: ANSWER_CH,
        parts: [
          { i: 'viol', l: ANSWER, o: 62, v: 0.5 },
          { i: 'lute', a: ['1 5 8 10 8 5', '1 8 10 12 10 8'], o: 50, v: 0.42, pan: -0.25 },
        ],
      },
      song2: {
        n: 16,
        ch: SONG_CH,
        parts: [
          { i: 'wire', l: SONG, o: 74, v: 0.42, pan: 0.25 },
          { i: 'viol', l: UNDER, o: 62, v: 0.38, pan: -0.15 },
          { i: 'lute', a: ['1 5 8 10 8 5', '1 8 5 8 10 8'], o: 50, v: 0.44, pan: -0.25 },
          { i: 'men', pad: [3, 45, 62], v: 0.18, from: 8 },
        ],
      },
      reel: {
        n: 16,
        ch: '1 4 7 5 3 1 7 1 1 4 7 5 3 1 7 1',
        parts: [
          {
            i: 'gurdy',
            l: '1 1/2 3 | 4 _ 3 | 2 2/3 4 | 5 _ _ | 5 4/3 4 | 3 _ 1 | 2 1/0 2 | 1 _ _',
            o: 62,
            v: 0.34,
            pan: 0.1,
          },
          { i: 'gurdy', ped: [1, 5], o: 50, len: 4, v: 0.13 },
          { i: 'dum', x: ['X...o.', 'x...o.'], v: 0.3 },
          { i: 'tek', x: ['..x.x.', '..x.xo'], v: 0.3, pan: 0.2 },
          { i: 'lute', a: ['1 . 8 10 8 10'], o: 38, v: 0.4, from: 8, pan: -0.25 },
        ],
      },
      rest: {
        n: 10,
        ch: '1 1 1 1 1 1 1 1 1 1',
        parts: [
          { i: 'gurdy', ped: [1], o: 50, len: 5, v: 0.1 },
          { i: 'lute', s: [0.12, [1, 5, 8, 7]], o: 50, v: 0.34 },
        ],
      },
    },
  },
  moor: {
    bpm: 54,
    vol: 1.05,
    beats: 4,
    mode: 'aeolian',
    form: ['drift', 'song', 'cold', 'rest'],
    fight: fight4,
    sec: {
      drift: {
        n: 8,
        ch: '1 1 6 6 4 4 5 1',
        parts: [
          drone(0.42),
          { i: 'viol', pad: [2, 50, 64], v: 0.26 },
          {
            i: 'lute',
            l: '5 _ _ _ | . . 8 7 | 8 _ _ _ | . . . . | 4 _ _ _ | . . 6 5 | 2 _ _ _ | . . . .',
            o: 62,
            v: 0.5,
            pan: -0.2,
          },
          { i: 'bell', s: [0.03, [1, 5]], o: 50, v: 0.3 },
        ],
      },
      song: {
        n: 8,
        ch: '1 1 7 4 4 4 3 5',
        parts: [
          { i: 'pipe', l: SLOW, o: 74, v: 0.4, pan: 0.2 },
          { i: 'viol', pad: [3, 45, 62], v: 0.3 },
          drone(0.3, 4),
        ],
      },
      cold: {
        n: 6,
        ch: '1 1 2 2 1 1',
        mode: 'phrygian',
        parts: [
          { i: 'men', pad: [3, 41, 58], len: 2, v: 0.36 },
          { i: 'wire', s: [0.22, [8, 9, 12, 15]], o: 62, v: 0.24, pan: 0.35 },
          { i: 'under', x: ['....', '....', 'XxX.'], v: 0.4 },
        ],
      },
      rest: {
        n: 8,
        ch: '1 1 1 1 1 1 1 1',
        parts: [drone(0.26, 4), { i: 'pipe', s: [0.05, [5, 8, 12]], o: 62, v: 0.24 }],
      },
    },
  },
  crypt: {
    bpm: 48,
    vol: 1.05,
    beats: 4,
    mode: 'vault',
    form: ['toll', 'shade', 'song', 'rest'],
    fight: fight4,
    sec: {
      toll: {
        n: 8,
        ch: '1 1 2 1 6 2 5 1',
        parts: [
          { i: 'men', pad: [3, 38, 58], v: 0.42 },
          { i: 'bell', a: ['1'], len: 4, o: 50, v: 0.36 },
          { i: 'clack', x: ['....?.....?.....', '..?.........??..'], v: 0.4, pan: 0.4 },
        ],
      },
      shade: {
        n: 8,
        ch: '1 2 5 1 1 2 5 1',
        parts: [
          { i: 'women', l: '8 _ _ _ | 9 _ _ _ | 7 _ _ _ | 8 _ _ _', o: 62, v: 0.3, pan: 0.2 },
          { i: 'women', l: '5 _ _ _ | 6 _ _ _ | 5 _ _ _ | 5 _ _ _', o: 62, v: 0.22, pan: -0.2 },
          drone(0.36),
          { i: 'clack', x: ['?.......?...?...'], v: 0.35, pan: -0.4 },
        ],
      },
      song: {
        n: 8,
        ch: '1 1 5 4 4 4 1 5',
        parts: [
          { i: 'wire', l: SLOW, o: 74, v: 0.38, pan: 0.2 },
          { i: 'men', pad: [2, 38, 55], v: 0.34 },
          drone(0.24, 4),
        ],
      },
      rest: { n: 6, ch: '1 1 1 1 1 1', parts: [drone(0.28, 3), { i: 'bell', s: [0.03, [1]], o: 50, v: 0.24 }] },
    },
  },
  weald: {
    bpm: 96,
    vol: 1.35,
    beats: 5,
    mode: 'aeolian',
    form: ['fall', 'song', 'fall', 'rest'],
    fight: [
      { i: 'dum', x: ['X.x.x.....', 'X.x.x..o.o'], v: 0.75, k: 0.08 },
      { i: 'viol', a: ['1 1 1 . 1 1 . 1 . .'], o: 38, v: 0.4, k: 0.3 },
      { i: 'stick', x: ['x..x..x.x.', 'x..x..x.xx'], v: 0.7, k: 0.36, pan: 0.25 },
      { i: 'war', x: ['X.........'], v: 0.55, k: 0.55 },
      { i: 'horn', l: '1 _ _ _ _ | . . . . . | 2 _ _ _ _ | 1 _ _ _ _', o: 38, v: 0.45, k: 0.72 },
    ],
    sec: {
      fall: {
        n: 8,
        ch: '1 7 6 6 6 3 1 5',
        parts: [
          { i: 'lute', a: ['1 5 8 10 5', '1 5 8 9 5'], o: 50, v: 0.42, pan: -0.25 },
          {
            i: 'pipe',
            l: '12 _ _ 11 10 | 9 _ _ 8 7 | 8 _ _ _ _ | . . . . . | 10 _ _ 9 8 | 7 _ _ 6 5 | 5 _ _ _ _ | . . . . .',
            o: 62,
            v: 0.38,
            pan: 0.2,
          },
          drone(0.2, 4),
        ],
      },
      song: {
        n: 8,
        ch: '1 1 7 4 4 4 3 5',
        parts: [
          {
            i: 'viol',
            l: '5 5 5 _ _ | 8 _ _ _ _ | 7 6 5 _ _ | 4 _ _ _ _ | 4 4 4 _ _ | 6 _ _ _ _ | 5 4 3 _ _ | 2 _ _ _ _',
            o: 62,
            v: 0.42,
          },
          { i: 'lute', a: ['1 5 8 10 5', '1 8 5 10 8'], o: 50, v: 0.4, pan: -0.25 },
          { i: 'stick', x: ['o..o.', 'o..oo'], v: 0.35, pan: 0.3 },
        ],
      },
      rest: {
        n: 8,
        ch: '1 1 1 1 1 1 1 1',
        parts: [
          drone(0.24, 4),
          { i: 'pipe', s: [0.06, [8, 10, 12]], o: 62, v: 0.24 },
          { i: 'lute', s: [0.12, [1, 5, 8]], o: 50, v: 0.3 },
        ],
      },
    },
  },
  fen: {
    bpm: 58,
    vol: 1.2,
    beats: 3,
    mode: 'phrygian',
    form: ['sink', 'light', 'rest'],
    fight: fight3,
    sec: {
      sink: {
        n: 8,
        ch: '1 1 2 7 1 4 1 1',
        parts: [
          { i: 'pipe', l: '1 _ 2 | 3 _ _ | 2 _ 1 | 0 _ _ | 1 _ 3 | 4 _ _ | 3 2 1 | 1 _ _', o: 62, v: 0.4, pan: 0.2 },
          { i: 'gurdy', ped: [1], o: 38, len: 4, v: 0.24 },
          { i: 'viol', pad: [2, 45, 60], v: 0.24 },
        ],
      },
      // the bright patches are not light: the song starts well, reaches up, and goes out
      light: {
        n: 8,
        mode: 'major',
        ch: '1 1 5 5 1 1 5 5',
        parts: [
          { i: 'glass', l: '5 5 5 | 8 _ _ | 9 _ _ | . . . | 5 5 5 | 8 _ _ | 9 _ _ | . . .', o: 74, v: 0.4 },
          { i: 'women', pad: [2, 60, 74], v: 0.16 },
          drone(0.22, 4),
        ],
      },
      rest: {
        n: 10,
        ch: '1 1 1 1 1 1 1 1 1 1',
        parts: [
          { i: 'gurdy', ped: [1], o: 38, len: 5, v: 0.17 },
          { i: 'pipe', s: [0.05, [1, 2, 5]], o: 62, v: 0.24 },
        ],
      },
    },
  },
  abbey: {
    bpm: 60,
    vol: 0.95,
    beats: 4,
    mode: 'dorian',
    form: ['chant', 'answer', 'organ', 'rest'],
    fight: fight4,
    sec: {
      chant: {
        n: 8,
        ch: '1 4 3 7 7 2 1 5',
        parts: [
          { i: 'men', l: SLOW, o: 50, v: 0.42, pan: -0.15 },
          {
            i: 'men',
            l: '1 1 1 _ | 4 _ _ _ | 3 2 1 _ | 0 _ _ _ | 0 0 0 _ | 2 _ _ _ | 1 0 0 _ | -2 _ _ _',
            o: 50,
            v: 0.34,
            pan: 0.2,
          },
          { i: 'organ', ped: [1], o: 38, len: 4, v: 0.2 },
        ],
      },
      answer: {
        n: 8,
        ch: '1 1 7 1 1 5 1 1',
        parts: [
          { i: 'women', l: SLOW2, o: 62, v: 0.38, pan: 0.15 },
          { i: 'men', pad: [2, 45, 60], v: 0.28 },
          { i: 'organ', ped: [1], o: 38, len: 4, v: 0.16 },
        ],
      },
      organ: {
        n: 8,
        ch: '1 7 4 1 3 7 5 1',
        parts: [
          { i: 'organ', pad: [4, 45, 69], v: 0.34 },
          { i: 'bell', a: ['1'], len: 4, o: 50, v: 0.24 },
        ],
      },
      rest: { n: 6, ch: '1 1 1 1 1 1', parts: [{ i: 'women', s: [0.05, [1, 3, 5]], o: 62, v: 0.18 }, drone(0.2, 3)] },
    },
  },
  spoil: {
    bpm: 69,
    vol: 1.3,
    beats: 4,
    mode: 'phrygian',
    form: ['work', 'call', 'work', 'rest'],
    fight: fight4,
    sec: {
      work: {
        n: 8,
        ch: '1 7 1 2 1 7 4 1',
        parts: [
          {
            i: 'viol',
            l: '1 _ 1/2 1 | 0 _ _ _ | 1 _ 1/2 3 | 2 _ _ _ | 1 _ 1/2 1 | 0 _ _ _ | 4 _ 3 2 | 1 _ _ _',
            o: 38,
            v: 0.44,
          },
          { i: 'anvil', x: ['x.......', '....o...'], v: 0.5, pan: 0.35 },
          { i: 'spade', x: ['..x...x.'], v: 0.36, pan: -0.35 },
          { i: 'shake', x: ['x.o.x.o.'], v: 0.4, pan: 0.15 },
        ],
      },
      call: {
        n: 8,
        ch: '1 4 1 2 1 4 1 1',
        parts: [
          {
            i: 'men',
            l: '5 _ 4 3 | 4 _ _ _ | 3 _ 2 1 | 2 _ _ _ | 5 _ 4 3 | 4 _ 5 6 | 5 _ _ _ | . . . .',
            o: 50,
            v: 0.42,
          },
          { i: 'horn', a: ['1'], len: 2, o: 38, v: 0.28 },
          { i: 'spade', x: ['x.......', 'x...x...'], v: 0.4, pan: -0.3 },
          drone(0.24, 4),
        ],
      },
      rest: {
        n: 8,
        ch: '1 1 1 1 1 1 1 1',
        parts: [
          drone(0.28, 4),
          { i: 'anvil', s: [0.06, [1]], v: 0.3, pan: 0.5 },
          { i: 'under', x: ['....', '....', '....', 'XxX.'], v: 0.4 },
        ],
      },
    },
  },
  mine: {
    bpm: 56,
    vol: 1.05,
    beats: 4,
    mode: 'lydian',
    form: ['glint', 'song', 'glint', 'rest'],
    fight: fight4,
    sec: {
      glint: {
        n: 8,
        ch: '1 1 2 2 1 1 2 1',
        parts: [
          { i: 'glass', pad: [3, 62, 81], v: 0.3 },
          drone(0.36, 4),
          { i: 'wire', a: ['1 5 8 9 10 9 8 5', '1 5 8 12 10 9 8 5'], o: 62, v: 0.24, pan: 0.25 },
          { i: 'under', x: ['........', '........', '........', 'X.x.X...'], v: 0.5 },
        ],
      },
      song: {
        n: 8,
        ch: '1 1 5 2 2 2 1 5',
        parts: [
          { i: 'glass', l: SLOW, o: 74, v: 0.4 },
          { i: 'men', pad: [2, 45, 60], v: 0.24 },
          drone(0.3, 4),
          { i: 'wire', s: [0.16, [8, 12, 15]], o: 62, v: 0.2, pan: 0.35 },
        ],
      },
      rest: {
        n: 8,
        ch: '1 1 1 1 1 1 1 1',
        parts: [
          drone(0.28, 4),
          { i: 'glass', s: [0.05, [5, 9, 11]], o: 62, v: 0.22 },
          { i: 'under', x: ['....', '....', '....', 'XxX.'], v: 0.5 },
        ],
      },
    },
  },
  barrow: {
    bpm: 52,
    vol: 0.95,
    beats: 3,
    mode: 'grave',
    form: ['near', 'hymn', 'near', 'rest'],
    fight: fight3,
    sec: {
      near: {
        n: 8,
        ch: '1 1 4 4 1 1 7 7',
        parts: [
          { i: 'women', pad: [3, 60, 78], v: 0.28 },
          drone(0.4, 4),
          { i: 'glass', s: [0.14, [8, 10, 12]], o: 62, v: 0.26 },
          { i: 'under', x: ['...', '...', '...', 'XxX'], v: 0.6 },
        ],
      },
      hymn: {
        n: 16,
        ch: '1 1 7 4 4 4 1 5 1 1 7 1 1 5 1 1',
        parts: [
          { i: 'women', l: SONG, o: 62, v: 0.4 },
          { i: 'men', pad: [3, 45, 62], v: 0.3 },
          { i: 'wire', a: ['1 . 8 . 10 .', '1 . 5 . 8 .'], o: 62, v: 0.24, pan: 0.25 },
          drone(0.3, 4),
        ],
      },
      rest: {
        n: 8,
        ch: '1 1 1 1 1 1 1 1',
        parts: [
          drone(0.34, 4),
          { i: 'women', s: [0.05, [5, 8, 10]], o: 62, v: 0.18 },
          { i: 'under', x: ['...', '...', '...', 'XxX'], v: 0.6 },
        ],
      },
    },
  },
  // ------------------------------------------------------------ those who carried it
  boss: {
    bpm: 132,
    vol: 0.72,
    beats: 4,
    mode: 'phrygian',
    form: ['a', 'a', 'b'],
    sec: {
      a: {
        n: 8,
        ch: '1 1 2 1 1 4 2 1',
        parts: [
          { i: 'viol', a: ['1 1 5 1 8 1 5 1', '1 1 5 1 8 7 5 1'], o: 38, v: 0.46 },
          { i: 'war', x: ['X..x..X.', 'X..x..Xx'], v: 0.6 },
          { i: 'dum', x: ['x.xxx.xx'], v: 0.4, k: 0.55 },
          { i: 'tek', x: ['..x...x.', '..x..ox.'], v: 0.45, pan: 0.2 },
          { i: 'men', pad: [3, 41, 58], v: 0.4 },
          {
            i: 'horn',
            l: '1 _ _ _ | . . . . | 2 _ _ _ | 1 _ _ _ | 5 _ _ _ | 4 _ _ _ | 2 _ 3 2 | 1 _ _ _',
            o: 38,
            v: 0.42,
          },
          { i: 'women', pad: [2, 65, 79], v: 0.26, k: 0.7 },
        ],
      },
      b: {
        n: 8,
        ch: '1 1 1 1 7 3 4 4',
        parts: [
          { i: 'viol', a: ['1 1 5 1 8 1 5 1'], o: 38, v: 0.46 },
          { i: 'war', x: ['X..x..X.'], v: 0.6 },
          { i: 'tek', x: ['..x...x.', '.xx..xx.'], v: 0.45, pan: 0.2 },
          {
            i: 'women',
            l: '5 _ 5 _ | 5 _ _ _ | 8 _ _ _ | _ _ _ _ | 7 _ 6 _ | 5 _ _ _ | 4 _ _ _ | _ _ _ _',
            o: 62,
            v: 0.38,
          },
          { i: 'men', pad: [3, 41, 58], v: 0.36 },
          { i: 'horn', a: ['1'], len: 2, o: 38, v: 0.4, k: 0.55 },
        ],
      },
    },
  },
  /** The last one gets the song, and the drums are the knocking. */
  sun: {
    bpm: 126,
    vol: 0.78,
    beats: 3,
    mode: 'grave',
    form: ['song', 'answer'],
    sec: {
      song: {
        n: 16,
        ch: '1 1 7 4 4 4 1 5 1 1 7 1 1 5 1 1',
        parts: [
          { i: 'women', l: SONG, o: 62, v: 0.44 },
          { i: 'horn', l: SONG, o: 38, v: 0.34, from: 8 },
          { i: 'men', pad: [3, 41, 60], v: 0.4 },
          { i: 'war', x: ['X.x.X.', 'X.....'], v: 0.62 },
          { i: 'viol', a: ['1 5 8 5 8 5', '1 8 5 8 5 1'], o: 38, v: 0.42 },
          { i: 'tek', x: ['.o.o.o', '.ooo.o'], v: 0.4, k: 0.55 },
          { i: 'bell', a: ['1'], len: 2, o: 50, v: 0.3 },
        ],
      },
      answer: {
        n: 8,
        ch: '1 7 4 5 4 1 7 1',
        parts: [
          { i: 'men', l: ANSWER, o: 50, v: 0.44 },
          { i: 'women', pad: [3, 62, 79], v: 0.34 },
          { i: 'war', x: ['X.x.X.', 'X...x.'], v: 0.62 },
          { i: 'viol', a: ['1 5 8 5 8 5'], o: 38, v: 0.42 },
          { i: 'glass', l: ANSWER, o: 74, v: 0.24, k: 0.6 },
        ],
      },
    },
  },
  dawn: {
    bpm: 92,
    vol: 1.15,
    beats: 3,
    mode: 'major',
    form: ['sing'],
    sec: {
      sing: {
        n: 8,
        ch: '1 1 5 1 1 6 4 1',
        parts: [
          { i: 'women', l: DAWN, o: 62, v: 0.5 },
          { i: 'viol', l: DAWN, o: 62, v: 0.36 },
          { i: 'wire', a: ['1 5 8 10 12 10', '1 8 10 12 10 8'], o: 62, v: 0.36, pan: 0.25 },
          { i: 'men', pad: [3, 45, 62], v: 0.36 },
          { i: 'bell', a: ['1'], len: 2, o: 62, v: 0.34 },
          { i: 'lute', a: ['1 5 8 10 8 5'], o: 38, v: 0.4, pan: -0.25 },
        ],
      },
    },
  },
  /** One picture to a section; the reader turns the page. */
  tale: {
    bpm: 60,
    vol: 1.1,
    beats: 4,
    mode: 'aeolian',
    form: ['s0'],
    sec: Object.fromEntries(
      (
        [
          ['s0', '1', 'aeolian'],
          ['s1', '6', 'aeolian'],
          ['s2', '4', 'aeolian'],
          ['s3', '5', 'aeolian'],
          ['s4', '1', 'aeolian'],
          ['e0', '1', 'aeolian'],
          ['e1', '6', 'aeolian'],
          ['e2', '4', 'major'],
          ['e3', '5', 'major'],
          ['e4', '1', 'major'],
        ] as const
      ).map(([k, c, mode], i) => [
        k,
        {
          n: 4,
          mode,
          ch: `${c} ${c} ${c} ${c}`,
          parts: [
            { i: k[0] === 's' ? 'men' : 'women', pad: k[0] === 's' ? [3, 41, 58] : [3, 57, 74], len: 4, v: 0.3 },
            { i: 'viol', a: ['1'], o: 38, v: 0.34 },
            {
              i: i % 2 ? 'wire' : 'lute',
              a: ['. 5 . 8 . 10 . .', '. 8 . 10 . 5 . .', '. . 5 . 8 . . .'],
              o: 50,
              v: 0.36,
              pan: i % 2 ? 0.25 : -0.25,
            },
          ] as Part[],
        },
      ]),
    ),
  },
};
/** What each of the bearers brings to their own funeral. */
export const BEARER: Record<string, { bpm?: number; mode?: Mode; parts: Part[] }> = {
  mothermarrow: {
    parts: [
      { i: 'clack', x: ['x.xx.xx.', 'x.xx.xxx'], v: 0.6, pan: 0.3 },
      { i: 'clack', x: ['.x..x..x'], v: 0.45, pan: -0.35 },
    ],
  },
  cantorhollin: {
    bpm: 116,
    parts: [
      { i: 'organ', pad: [4, 48, 69], v: 0.36 },
      { i: 'bell', a: ['1'], len: 2, o: 50, v: 0.3 },
    ],
  },
  siraurel: {
    bpm: 138,
    parts: [
      { i: 'anvil', x: ['x...x..x', 'x..x..x.'], v: 0.5, pan: 0.3 },
      { i: 'wire', a: ['1 8 5 8 10 8 5 8'], o: 62, v: 0.26, pan: -0.2 },
    ],
  },
  sexton: {
    bpm: 126,
    parts: [
      { i: 'spade', x: ['X.x.x...', 'X.x.x..o'], v: 0.8 },
      { i: 'under', x: ['X.x.x...', '........'], v: 0.6 },
    ],
  },
};

// ------------------------------------------------------------ reading it
export interface Note {
  at: number;
  dur: number;
  deg: number;
  acc: number;
}
export function parse(line: string): { notes: Note[]; beats: number } {
  const notes: Note[] = [];
  let t = 0,
    open = false;
  for (const tok of line.replace(/\|/g, ' ').trim().split(/\s+/)) {
    const sub = tok.split('/'),
      u = 1 / sub.length;
    for (const s of sub) {
      if (s === '_') {
        if (open) notes[notes.length - 1].dur += u;
      } else if (s === '.') open = false;
      else {
        const m = /^(-?\d+)([+-]?)$/.exec(s);
        if (!m) throw new Error(`score: "${s}"`);
        notes.push({ at: t, dur: u, deg: +m[1], acc: m[2] === '+' ? 1 : m[2] === '-' ? -1 : 0 });
        open = true;
      }
      t += u;
    }
  }
  return { notes, beats: Math.round(t) };
}
/** Semitones above the home note. */
export const semi = (mode: Mode, deg: number) =>
  12 * Math.floor((deg - 1) / 7) + MODES[mode][(((deg - 1) % 7) + 7) % 7];
export const chordOf = (mode: Mode, root: number) => [0, 2, 4].map(k => ((semi(mode, root + k) % 12) + 12) % 12);
