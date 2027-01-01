# Architecture

One rule shapes the rest: **the game does not know it is being drawn.** The simulation runs in plain TypeScript with no browser in it. That is why bots can play whole campaigns in seconds, and why most tests need no screen.

```
 input ──intent──▶ sim ──events──▶ render ──▶ ui, audio
 (mouse, keys,     60 steps         draws what it finds
  touch, pad,      a second         in the world
  bots)
```

## Where things are

| Folder | Holds |
| --- | --- |
| `src/core` | Maths and the seeded random generator |
| `src/data` | What the game is made of: classes, 90 skills, monsters, items, quests, zones, lore, and the scenes of the story ([STORY.md](STORY.md)) |
| `src/sim` | How it behaves: world, combat, AI, navigation, map generation, loot, characters, the session. `preview.ts` says what putting a thing on would do; `encounters.ts` lays the four scenes on the road; `evidence.ts` and `scenes.ts` put the story where it can be found; `immune.ts` keeps every fight answerable |
| `src/render` | three.js scene, lighting, animation, effects, terrain |
| `src/ui` | Pages, HUD, talk, input, touch controls. `keys.ts` is the one table of keys, and every key named on the screen is read from it; `aim.ts` decides what a held button means; `labels.ts` places the names on the ground and `alarm.ts` in `src/render` draws the warnings; `lessons.ts` holds two to four short lessons for each class. The pieces of the HUD are pictures (`public/ui`), made by `tools/blender/people/orbs.py` and `hud.py`; what moves in the two round windows is drawn by `dial.ts`, and only when something in it has changed; `ui.css` lays them out in one set of numbers for a 372-pixel phone and scales the whole (`--ck`). What is said in passing, what waits until a fight is over and which errand is shown are rules without a page (`notices.ts`); the signs of the map are drawn in `signs.ts`; everything on the HUD that is only words stands in one grid (`hud.css`), so that nothing can lie over anything else |
| `src/data/licences.ts` | The licences of everything the game carries that others made, fetched when somebody opens one on the page Credits (`src/ui/credits.ts`). A new package or typeface needs a line in both |
| `src/audio` | Synthesis, score, and what plays when |
| `src/cloud` | Accounts: `sync.ts` decides who has the newer hero and touches nothing else; `account.ts` signs in and talks to Supabase |
| `src/save.ts` | Where heroes are kept, one space for guests and one for each account |
| `src/portable.ts`, `src/sw.js` | Installing, playing without a network, bringing newer versions |
| `src/app.ts` | The loop, settings, saving, moving between title and play |
| `tools/sculpt` | Builds every model into `public/pack`, and the thinner set for phones into `public/pack/s` (`thin.ts`) |
| `tools/physics` | Jolt Physics cut down to what falls: `build.sh` makes `public/lib/falls.wasm` out of `falls.cpp`. Needs Emscripten, and only when that file changes |
| `tools/blender` | The photographs: grounds, stuffs, leaves, trees and rocks, portraits, the title picture (Blender as a Python module) |
| `tools/blender/people` | The figures: heroes, townsfolk, the walking dead. `heroes.py`, `folk.py`, `foes.py` say who wears what; `make.sh` bakes and packs them |
| `tools/cloud` | Supabase's own server programs on your own computer, and what tries to break them |
| `supabase` | The database: tables, rules, and the letter with the code |
| `tools/textures` | Paints textures and interface art into `public/tex` and `public/ui` (Python with numpy, scipy and Pillow) |
| `tools/bot` | Bots that play the game without graphics: campaigns, the later Nights (`nights.ts`), and what hurts whom (`study.ts`) |
| `tools/qa` | Drives the real page: pictures of every page (`views.mjs`), what lies over what (`collide.mjs`), the first evening with real clicks (`route.mjs`), every control under a thumb (`thumbs.mjs`), that the dead fall, and do without it too (`falls.mjs`), and that nobody loses what they have when a newer version comes (`saves.mjs`) |
| `dev` | Bench pages for looking at one thing at a time |

## How a frame goes

1. `Input` turns whatever is being held into an `Intent`: where to go, where to aim, which skill. Bots fill in the same thing.
2. `App` steps `Game` in fixed sixtieths of a second. `Game` is the session (quests, zones, saving, rewards) and owns a `World`, which is one place with everybody in it.
3. The world records what happened as events, such as `{ t: 'hit', … }`.
4. `Stage` draws the world, blending between the last two steps, and turns events into effects. It passes them on to the interface and the sound.

An exception in one frame is logged and survived. A run of them stops the game with a message, not a frozen picture.

## Decisions worth knowing

- **Nothing is given up for something that will not happen.** A sidestep asks first whether it can start (`canDodge`), and only then takes the place of the swing it interrupts. Asked for a moment too early it is kept for a moment; asked for much too early it is dropped, and the swing never hears of it.
- **One thing on the ground is one reward.** Everything picked up goes through `Game.lift`, which removes first and credits after, and says whether there was anything to remove. The magnet, the click and the walk past all ask it.
- **A comparison is a rehearsal.** `preview` puts the item on a clone with the same `plan` that `equip` uses, and reads the numbers off it. It takes nothing from the game's dice and leaves the hero alone. A test puts hundreds of things on for real and compares.
- **Repairs come in an order.** The way is cleared of urns, whatever is stranded is brought out, and then the road from the entrance to every exit is walked once more: `Builder.finish`. Anything solid must be in `b.col`, because the ground is laid again from it.
- **A story is a table.** `SCENES` in `src/data/story.ts` has a line for everything the story shows: when it is there, what it leaves in the journal, and what is said to somebody who missed it. [STORY.md](STORY.md) is that table in words, and a test compares the two.
- **Things die by being marked.** Missiles, fires and creatures get `dead = true` and are swept up at the start of their own pass. Never take them out of a list from inside a callback: the world may be halfway through it. That was a real crash.
- **Everything random comes from a seed**, so a map or a test can be repeated.
- **Maps are repaired after they are made.** Rubble can close a corner off. `Builder.rescue` floods outward from the entrance and moves whatever was stranded to ground that can be reached. `tests/content.test.ts` checks every zone.
- **`Nav.path` always answers.** If there is no way through it leads to the closest spot there is, which is right for a click and wrong for a test. Look at where the path ends.
- **Navigation works on corners**, at a finer grain than the floor tiles, so that no path is planned that a body cannot follow.
- **Models are sculpted in code** as distance fields, meshed, simplified and packed. There are no model files to edit; edit the sculpt and rebuild with `npx tsx tools/sculpt/build.ts`.
- **People are dressed, not sculpted.** A figure starts as the [MakeHuman](http://www.makehumancommunity.org) body with its own proportions (`human.py`), gets cloth cut and draped over it (`wear.py`, `wardrobe.py`, with a small cloth solver), and is baked with Cycles to one mesh of a few thousand triangles, one colour picture and one relief picture (`bake.py`). `pack.py` puts them all in `public/pack/people.bin`, which is read after `figures.bin` and wins. `tools/sculpt/build.ts` leaves out whoever is in there. The handheld version still uses the sculpts.
- **Speeds step.** `framesFor` in `src/sim/stats.ts` rounds every swing and casting to whole twenty-fifths of a second. The bots, the character page and the game all ask it, so what the page promises is what happens.
- **The Sexton's Box is a table of recipes** in `src/sim/craft.ts`: each looks at what lies in the box and says what comes out, or nothing. The page only shows the answer.
- **Things and arms share parts.** `tools/sculpt/armour.ts` has heads, hands, hair and plate; `arsenal.ts` has every weapon and piece of armour. The pictures of items in the bag come from the same sculpts, drawn slowly pixel by pixel: `npx tsx tools/sculpt/pictures.ts items` takes a few minutes and writes into `public/ui`. The portraits are taken in Blender: `tools/sculpt/bust.ts` meshes a head finely, `tools/blender/stills.py` gives it skin and lays the hair strand by strand.
- **What a thing is made of is told by its paint.** `tools/sculpt/kinds.ts` gives every colour a stuff, one of sixteen. The model carries that number at each corner, and the shader lays that stuff's photograph over it from three sides, so nothing needs unwrapping. The photographs hold only what differs from the average; the colour stays the sculpt's.
- **Everything in `tools/blender` can be made again**: `tools/blender/all.sh`, about an hour without a graphics card. `tools/qa/scene.mjs` takes a place out of the running game and `tools/blender/scene.py` photographs it, which is how the title picture was made.
- **Phones get smaller photographs** (`public/tex/s`, half as wide) and thinner grass. `SMALL` in `src/render/stage.ts` decides.
- **Models are thinned twice** with meshoptimizer: a short list of triangles for the shadow of each, over the same points, and a set for phones whose surface is nowhere more than 6 mm off. `tools/sculpt/build.ts` does it by itself; after `pack.py` run `npx tsx tools/sculpt/thin.ts`.
- **Falling is only for show.** `src/render/falls.ts` lets a body go out of the pose it died in and reads where its limbs went; `sherds.ts` does the same for urns and crates. Both stand on `jolt.ts`. The world knows a corpse only as a spot on the ground. The file is fetched four seconds after play begins; without it, at the lowest picture quality, for bosses, for whoever floats, and for the eleventh at once, `figures.ts` has the old way of lying down. A body at rest is no body any more, only a pose.
- **How often to draw** is decided in `src/render/beat.ts`, apart from how finely (`pace.ts`): thirty a second when saving the battery, next to never while the world waits behind a page. The rules of the game always run at sixty steps a second, however few pictures there are.
- **The device is always right about the hero being played.** Saving online never waits, never blocks and never changes a hero under the player's hands. A device may only write over the version it last saw; if somebody else was there first, both are kept.
- **A page only ever runs files of one version.** The service worker keys every file by its digest, fetches a newer version beside the running one, and swaps when asked.
- **The finished build carries models as text.** Some hosts will not serve `.bin` files to everyone, so `vite.config.ts` rewrites the packs as base64 JSON. The dev server uses the `.bin` files as they are.
- **Sound is made on the player's machine** when first needed, in a worker, or between frames if workers are not allowed.
- **Saves are repaired on loading.** `mend` in `src/save.ts` checks settings one by one; a character that cannot be read is skipped, not fatal. If the browser refuses to store anything the game still runs, and says so once.

## Changing the balance

| To change | Look at |
| --- | --- |
| How hard an area hits | `mobHp`, `mobDmg`, `mobXp` in `src/data/monsters.ts` |
| One monster | its line in the same file |
| One skill | `dmg`, `mana`, `cd` in `src/data/skills/<class>.ts` |
| How spells keep pace with weapons | `byLevel` in `src/sim/world.ts` |

Then run `npx tsx tools/bot/balance.ts all 21` before and after. A single seed is noisy, so compare averages over at least two. The bot drinks in time and hardly ever dies on the first Night, so deaths say little there: look at how long things take to kill, which Act slows a build down, and what hurts it. `npx tsx tools/bot/study.ts` looks at single fights more closely.

Whether the classes are equally hard is a question for `tools/bot/people.ts`: three make-believe people (slow, plain, keen) who look up only so often, press the wrong thing some of the time and drink late. Run it with `HARD=1.6 MERCY=0`, for as the game stands they rarely die and that says little about who is nearest to it, and with six tries for every build or more: two runs of the same game differ by about two deaths a class. Deaths come in heaps; "lives", all the damage taken counted in whole lives, is the steadier of the two numbers.
