# The story, scene by scene

What a player can find out for themselves, when it happens, and what becomes of it if they do not look. The table is
printed from `SCENES` in `src/data/story.ts`, which is also what the game itself asks; `tests/story.test.ts` keeps
the two the same. To change a scene, change it there and print it again (`storyTable()`).

## The line that is told

1. **Warm Ground.** The moor is white, and round Wormsill it is not. A grave beside the road is dug and paid for, and its
   owner is not in it. He is in a bed in the Ossuary, because the Abbess told him he need not go before morning, and there
   has not been one. When her nail comes out they all go at once. Pell buries the first of them in the practice grave.
2. **The Drowned Choir.** They sing so as not to hear something. It can be seen: three dips of the lamps, three rings on
   the water, and a rest. When the Cantor is dead there is nothing left to cover it.
3. **The Grave.** It gets brighter going down. The light has done something to the man who drank it. The Sexton patted
   every grave three times, and this one patted back.
4. **A small dawn.** What is left is carried in at the gate. A lamp is put out and a shutter is opened. Then it is dark
   again, and another Night begins only if somebody asks for one.

The opening says who buried the sun. That it is knocking, and that he knew, is kept for the way down.

## The scenes

| Scene | Where | Trigger | Needs | If the evidence was missed | What changes | Journal | Again |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Where the frost stops (`frost`) | moor | Walking the moor road | None | Pell says it when the errand is given, and again when asked. The errand can be done without noticing | Rime on the whole moor, and a bare green circle round Wormsill that lies across the road. Beside the road, a grave dug and paid for, with nobody in it | A plot, kept | Always there. The stone can be read again; the journal keeps it once |
| The Abbess’s ward (`ward`) | ossuary1 | Reaching the last room of the Ossuary | None. The plot on the moor makes the name mean something | Ysolde says what the Abbess promised when she gives the errand; the Abbess says it herself; the journal says it when she is dead | Beds along the wall beside the stairs, one with a candle and the name from the moor | A bed, made up | Until the nail is out. After that the beds are empty and the candle is out |
| Not before morning (`marrow`) | ossuary2 | Mother Marrow dies | None. It counts even if nobody asked for it | Always seen: the entry is written when she falls | She asks if it is morning | Why she kept them | Her words every time, the entry once |
| Pell’s practice grave (`tansy`) | lanthorn | The next time the hero is in Lanthorn | Mother Marrow dead, handed in or not | Pell explains who it is, for whoever read neither the stone nor the bed | The practice grave beside Pell is filled in and has a name on it. A new one is begun next to it | Pell’s practice grave | Stays for the rest of the Night. Pell says it once |
| The far wall (`farwall`) | lanthorn | A nail is put beside the great lamp | Each of the three nails handed to Ysolde | Nothing to miss: it happens as she says it | The great lamp reaches further with every nail | – | Stays for the rest of the Night |
| The choir takes a breath (`hush`) | abbey1 | Being in the Abbey while Cantor Hollin sings | None | Hollin stops once in the fight, for the same three beats, and shouts for more noise | Now and then every lamp dips three times, faintly, and three rings go out over the standing water. A page of rules for the choir lies on the way in | A rule for the choir | About twice a minute, for as long as he sings |
| Three, and a rest (`knocks`) | abbey2 | Cantor Hollin falls silent | Cantor Hollin dead, handed in or not | He says to look at the lamps; the entry is written after the first three; Ysolde says it again in town | Three slow dips of every lamp and three rings over the water, a rest, and again. The great lamp in Lanthorn has it too, very faintly | Three, and a rest | Every few seconds in both floors of the Abbey, until the sun is lifted |
| Lighter as you go down (`brighter`) | shaft1 | Going down | None | Nothing to miss | Four floors, each brighter and yellower than the last. The lamps on the last road to Sir Aurel have been put out, because nobody needs them | – | Always |
| What the light did to him (`gilt`) | shaft2 | Coming up to Sir Aurel | None | He is seen before he turns round: hands over his eyes, and the light coming through them | Gold running down the road to him. A slate left by his squire. Sir Aurel with his hands over his eyes | A squire’s slate | Until he is dead |
| What Pell never said (`pats`) | lanthorn | Pell gives the last errand but one | Sir Aurel dead | Whoever goes down without asking meets the Sexton doing it, and the journal keeps his hand instead | Nothing changes. It is the first time anybody says that the Sexton knew | Three pats | Once |
| Three pats (`hand`) | barrow2 | Meeting the Sexton | None | Always seen: he is at it when he is found, twice in the fight, and at the end | He kneels with a hand on the grave and pats it. Twice in the fight he stops with the spade halfway up and listens. When he falls there are three pats, a rest, and three knocks from below | The Sexton’s hand | Every time he is fought |
| A lamp put out (`gatelamp`) | lanthorn | Walking in at the gate with the small sun | The Buried Sun laid to rest | Whoever comes home another way finds it out once the sun is in Ysolde’s lamp | Captain Harrow has the lamp by the gate put out, because it is morning | A small dawn | Out until another Night is asked for |
| A shutter opened (`shutter`) | lanthorn | Walking in at the gate with the small sun | The Buried Sun laid to rest | As the lamp | The shutters on the gate cottage open. They have been closed for twelve years | – | Stays open for good, whatever Night it is |

## How it is kept

- **Whether a scene is in force** is worked out from the errands (`ch.quests`), never stored a second time. The town is
  set out again on every arrival, so a save made at any point comes back to the right one.
- **`ch.clues`** are the journal entries, **`ch.said`** the last ninety things the hero was told (as ids; `heard(ch)`
  gives the words), **`ch.dawns`** the mornings Lanthorn has had. All three are optional and are missing in old saves.
- **`ch.seenTips`** also holds what has been done once: `told:<scene>` a neighbour has spoken of it, `cue:<scene>` it was
  done in front of the hero this Night, `dusk` a morning whose end has not been told yet. A new Night clears these.
- **The three knocks** are one clock (`src/sim/scenes.ts`). The sound, the lamps and the water all follow it. In calm mode
  the dips are shallower and slower, with no edge to them. With the sound off nothing is missing.
- **In a fight** nobody is interrupted: Hollin once and the Sexton twice stop for less than two seconds, and can be hit
  while they do.

## Looking at it

`g.level.marks` has the places by name: `plot` (moor), `bed` (ossuary1), `rule` (abbey1), `slate` (shaft2),
`graveside` (barrow2). `g.scenes.strike(1)` knocks three times wherever you are.
