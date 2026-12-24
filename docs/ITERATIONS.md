# Three rounds of critique

The game was finished once, then criticised and improved three times, each time looking at something different. Every weakness below was found by playing (bots or scripted runs in a real browser), not by reading the code and guessing.

How it was measured: `tools/bot/balance.ts` plays whole campaigns without graphics, 14 (later 15) character builds per random seed. `tools/qa/game.mjs` drives the real page in Chromium with real clicks, keys, touches and a simulated gamepad. Bots play worse than people do: they do not read warnings and rarely step aside. Their numbers are good for comparing one version with the next, and are not a forecast of how often a person will die.

## Round one: is it fair?

| Weakness | Evidence | What changed |
| --- | --- | --- |
| Spells fell behind weapons late on | Average kill time in Act III 5.9 s | Spells grow with character level as well as skill rank |
| Several builds ran out of mana, which looked like weak damage | Knife Assassin starved for 61-85% of fighting time, sun Paladin 30-79% | Faster recovery, cheaper early skills, cutting Threads gives mana back |
| Act III was a wall | 17.3 deaths per campaign in Act III alone | Gentler damage curve, catch-up experience, the worst offenders toned down |
| The Paladin's Censer missed nearly always | 330 hits in 2,184 casts | Thrown from close by, a tighter path, no longer dies on walls |
| The game could take back a win | Quitting within seconds of the last blow lost the unlocked difficulty; the hero could die after winning | The win is saved at the blow and the hero is safe |
| Gear comparison lied | A staff showed "+446% damage" to an archer whose skills need a bow | It names the skills you would lose, and gives no damage figure |

Same two seeds (21 and 22) before and after, averaged over all builds:

| | Before | After |
| --- | --- | --- |
| Deaths, Act I | 1.0 | 0.7 |
| Deaths, Act II | 8.4 | 3.7 |
| Deaths, Act III | 17.3 | 8.8 |
| Kill time, Act III | 5.9 s | 2.3 s |
| Bosses beaten, of 4 | 2.7 | 3.8 |

The Censer build was added to the list between the two, so "after" has 15 builds and "before" has 14.

## Round two: can you tell what is going on?

| Weakness | Evidence | What changed |
| --- | --- | --- |
| Boss fights were buried in text | The boss's name showed three times and its speech was cut off by its own health bar | One name, speech in a fixed place at the top |
| Loot names, beginner hints and the map were drawn over each other | Pictures of the last fight | Names keep clear of the map and the boss; hints wait until the boss is dead |
| Warnings outlived the thing that made them | Red circles on the floor after a boss died | Warnings, missiles and fires end with their owner |
| The boss stood off the edge of the screen | Pictures at 960x540 | The camera leans toward it |
| Chained explosions turned the screen white | Pictures from the mine | Overlapping blasts share their light |
| A new player who said goodbye too early had nothing to go on | Scripted first five minutes | The corner says who wants a word, and a hint points to the gate |

## Round three: does it hold up?

| Weakness | Evidence | What changed |
| --- | --- | --- |
| Round two introduced a crash | A missile killing a boss that had missiles in the air stopped the game. The balance bots found it | Things are marked dead instead of removed mid-step. A test fails if the fault is put back |
| Any fault froze the game with no explanation | Forced errors and a forced loss of the graphics context | One bad frame is survived; a run of them, or a lost picture, gets a plain message and a button |
| A full disk gave back the old save | Reading the code, then a test | The newest save wins, and the player is told once |
| "Calm" promised no flashes and only touched the menus | Brightness of each frame during four blasts | Bursts are about half as bright, the label claims only that, and it starts on where the system asks for reduced motion |
| A damaged setting could stop the picture from drawing | An unknown quality name | Settings are checked and mended on loading |
| Reaching for loot by a gate walked you out of the zone | Bots kept leaving | Gates ignore you while you reach for something. A test covers it |

Brightness rise of the whole screen during four blasts, same spot, scale 0-255:

| | Normal | Calm |
| --- | --- | --- |
| Fire | 14.4 | 6.3 |
| Radiance | 24.1 | 10.3 |
| Lightning | 16.1 | 9.1 |

Also checked and found sound: memory across 30 zone changes levels off (13, 14, 14 MB); volume sliders, measured at the output; shops; gamepad; touch at phone size; both final bosses and the ending.

## Afterwards

Writing the last tests turned up one more. In about one Drowned Abbey map in six, rubble sealed off a corner with creatures or a chest inside. No exit, bell or arena was ever cut off, so nobody could be stuck. The first version of that test passed when it should not have: the path planner always answers with the closest spot it can reach. The test now looks at where the path ends, and it fails when a wall is put across the map.

## New faces, new arms

The people were ugly. They had mannequin heads, bright plastic armour and toy weapons. All six heroes, the six townsfolk and every item were made again as original designs: real proportions, dark iron, worn leather, firelight. Three rounds, each looked at in slow close-ups and then at the size they are played.

| Round | Weakness | What changed |
| --- | --- | --- |
| One: shape | Heads had no skull, eyes were smudges, hands were mittens | `armour.ts`: a head with bones, lids and lips; fingers; plate in separate pieces with rolled edges |
| | Coats lost their skirts and gloves showed stumps in the item pictures | Garments cut where a tailor would cut them |
| | Steel looked brown | A cooler bench light for items, firelight only for people |
| Two: at thirty pixels | Cloaks flew out flat like flags | They swing about half as far |
| | Armour came out pastel | Heroes have their own harder light and their own grading |
| | Weapons were thinner than a pixel | Drawn a little stout on the handheld only |
| Three: in the game | Long weapons were threads in the bag | Their icons show the business end, thickened |
| | A grey pelt vanished against pale stone | Darker pelts and cloaks |
| | The new heroes made the townsfolk look worse | The townsfolk got the same heads |

The monsters and bosses are as they were.

## Known limits

- No person has played it from start to finish, and nobody has listened to the sound or music.
- Speed has not been measured on a real graphics card or a real phone. The test machine draws in software.
- Calm is not a medical guarantee for people with photosensitive epilepsy.
- Melee builds still die more often than casters in Act III when bots play them.
- The two hardest places are the lower Shaft and the last barrow.
