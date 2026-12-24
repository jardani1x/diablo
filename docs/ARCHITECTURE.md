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
| `src/data` | What the game is made of: classes, 90 skills, monsters, items, quests, zones, lore |
| `src/sim` | How it behaves: world, combat, AI, navigation, map generation, loot, characters, the session |
| `src/render` | three.js scene, lighting, animation, effects, terrain |
| `src/ui` | Pages, HUD, talk, input, touch controls |
| `src/audio` | Synthesis, score, and what plays when |
| `src/app.ts` | The loop, settings, saving, moving between title and play |
| `tools/sculpt` | Builds every model into `public/pack` |
| `tools/textures` | Paints textures and interface art into `public/tex` and `public/ui` (Python with numpy, scipy and Pillow) |
| `tools/bot` | Bots that play the game without graphics |
| `tools/qa` | Drives the real page and takes pictures |
| `dev` | Bench pages for looking at one thing at a time |

## How a frame goes

1. `Input` turns whatever is being held into an `Intent`: where to go, where to aim, which skill. Bots fill in the same thing.
2. `App` steps `Game` in fixed sixtieths of a second. `Game` is the session (quests, zones, saving, rewards) and owns a `World`, which is one place with everybody in it.
3. The world records what happened as events, such as `{ t: 'hit', … }`.
4. `Stage` draws the world, blending between the last two steps, and turns events into effects. It passes them on to the interface and the sound.

An exception in one frame is logged and survived. A run of them stops the game with a message, not a frozen picture.

## Decisions worth knowing

- **Things die by being marked.** Missiles, fires and creatures get `dead = true` and are swept up at the start of their own pass. Never take them out of a list from inside a callback: the world may be halfway through it. That was a real crash.
- **Everything random comes from a seed**, so a map or a test can be repeated.
- **Maps are repaired after they are made.** Rubble can close a corner off. `Builder.rescue` floods outward from the entrance and moves whatever was stranded to ground that can be reached. `tests/content.test.ts` checks every zone.
- **`Nav.path` always answers.** If there is no way through it leads to the closest spot there is, which is right for a click and wrong for a test. Look at where the path ends.
- **Navigation works on corners**, at a finer grain than the floor tiles, so that no path is planned that a body cannot follow.
- **Models are sculpted in code** as distance fields, meshed, simplified and packed. There are no model files to edit; edit the sculpt and rebuild with `npx tsx tools/sculpt/build.ts`.
- **Heroes, townsfolk and arms share parts.** `tools/sculpt/armour.ts` has heads, hands, hair and plate; `arsenal.ts` has every weapon and piece of armour. Their pictures come from the same sculpts, drawn slowly pixel by pixel: `npx tsx tools/sculpt/pictures.ts items` (or `faces`) takes two to five minutes and writes into `public/ui`. Add `--sheet out.png --ss 1` to try something without touching the game.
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

Then run `npx tsx tools/bot/balance.ts all 21` before and after. A single seed is noisy: one build can go from 9 deaths to 18 with nothing about it changed. Compare averages over at least two seeds.
