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

## Velnias: photographs, accounts, and a game to carry about

The game was to look real, keep its heroes online, and go anywhere. It also got a new name. Everything was made in Blender, with nothing taken from a library, and three more rounds followed.

| Round | Weakness | What changed |
| --- | --- | --- |
| One: does it look like a place? | Caves and shafts were rows of identical teeth, and mounds were brown puddings | Slabs, crags and timber modelled in Blender, three of each, with roots, veins and stones in them |
| | Beams and trunks had no grain, or had it running across | The sculptor tells which way each piece is long; the grain runs that way |
| | People in shadow were black cut-outs | People, and only people, get a little cool light from above and behind the watcher |
| | Portraits still looked like clay beside the new world, and war paint grew hair | Every head meshed twenty times finer and photographed with Cycles: skin that lets light in, up to 70,000 hairs laid along the sculpted locks. Paint on skin stays skin |
| | The three watchmen still had the old mannequin heads | New heads, hair and real mail |
| | A dozen overlapping pools of molten gold burned the ground to plain white and hid whatever stood there | Pools lie over one another instead of adding up, and the metal is a deeper orange. The first guess, fire breath, was wrong; listing what was really on the ground found it |
| Two: can it lose a hero? | A line cut in the middle of joining two stashes left everything in them twice | What was sent is remembered before it is sent |
| | A save that arrived, but whose answer got lost, looked like somebody else's change and made a second hero | Every save carries a mark, so a device knows its own |
| | A hero changed on another device could have been swapped under the player's hands | Never. The game steps out to the title page first, says why, and fetches the newer one |
| | Messages about all this were hidden on the title page, where they matter most | They show there too |
| Three: does it work in the hand? | A phone fetched pictures made for a desk: 32 MB | Half-size copies and thinner grass for phones: 23 MB, and no difference to see at that size |
| | Without a network there was no game | It installs, and opens and plays with the line cut. A newer version waits until it is asked for |
| | On a phone held sideways, the button that starts the game was below the edge of the page | It stays in sight |
| | Some browsers ask the player before they promise to keep saves, and ours asked on arrival | It asks when a hero sets out |
| | On an iPhone the installed game cannot see heroes made in Safari | It says so before the player installs it, and what to do |

The stash and hero rules were tried with 400 random histories of three devices, cut lines and lost answers (`tests/sync.test.ts`), then against Supabase's own server programs with people trying to read and change each other's saves (`tools/cloud/rules.mjs`), then by playing in a browser (`tools/cloud/play.mjs`).

## People, and the rules underneath

The figures were still the ugliest thing in the game, and its player said so plainly. All thirty-three people in it were made again from real anatomy. At the same time the rules were compared, one by one, with a design guide for the genre, and the gaps were filled: heavy blows, speeds that move in whole frames, stamina, keepsakes, a box that turns things into other things, immunities, gear for the watchman. Then three more rounds.

| Round | Weakness | What changed |
| --- | --- | --- |
| One: do they look like people? | Bodies were assembled out of round shapes, and looked like toys | Real bodies, cloth that was cut, sewn and left to hang, plate and mail over it, and one picture baked for each figure |
| | In eighteen of the figures some straps on the left shin belonged to no bone, and would have hung in the air when the leg moved | They follow the nearest piece that does |
| | Portraits looked like a shop window: even light, beards like roof tiles | Finer hairs and twice as many, hanging and waving, and the light of one candle |
| | On the page where you choose, the barbarian's axe hid his face | It stands beside him |
| Two: do the rules hold? | The finished build left the new people out and could not have started. The development server had them, so nothing looked wrong | Every pack there is gets shipped. The real build is what gets checked now |
| | What a dismissed watchman handed back fell on the ground if the bag was full, and was lost at the next door | It goes into the coffin |
| | Four new places to keep things are four new ways to lose or copy them | A test shuffles things at random six thousand times, between bag, box, coffin, watchman and hero, and counts them after every move |
| | A monster that nothing can hurt would end a hero's night | A test meets every kind there is and makes sure something always gets through |
| Three: does it work in the hand? | The map laid over the world was thin gold on bright grass, and could not be read | Brighter lines with black under them |
| | The stamina bar looked like experience, the bag's lowest buttons were cut off, and the numbers on the skill keys were half hidden | Silver, not gold, and red when it is low; the bag measures the window; the numbers moved up |
| | An immunity could only be guessed at from blows that did nothing | It is written under the name, in the colour of the element, and it has a sound |

Whole campaigns played by bots before and after the new rules, with every build and the same seed:

| | Before | After |
| --- | --- | --- |
| Deaths, Act I | 0.7 | 0.7 |
| Deaths, Act II | 4.3 | 4.2 |
| Deaths, Act III | 7.4 | 7.5 |
| Bosses beaten, of 4 | 3.8 | 3.9 |

So the first Night is as hard as it was. The bots do not use the box or carry keepsakes on purpose, and they stop before the last Night, so this says nothing about how strong a careful player can become there.

## One piece of furniture

The player sent back the screen on a phone: bright, cartoonish, too big, and lying on top of people. They asked for weathered iron, charcoal stone, tarnished brass and muted blood and sapphire in one low bar, with every control still under the thumb. Nothing was recoloured. The stone, iron and brass were modelled and lit together, under one lamp high on the left, and all 118 pictures were struck again as worn metal seals instead of lit glass. The old glass set lives on in the handheld version.

| Round | Weakness | What changed |
| --- | --- | --- |
| One: does it fit the hand? | Upright, the six small buttons were 34 pixels wide | A course of their own along the foot; everything a thumb needs is now 44 or more on a phone 372 wide |
| | The level stood on the block's corner and the stamina line ran through the belt | Level, experience and stamina share one groove |
| | The room a phone keeps for its home bar was an empty slab | The bar sinks into it, and the stone runs on underneath |
| | "Muted" liquids were still bright | Darker by about a fifth, nearly black at the rim |
| Two: does all of it belong? | The enemy's life was a flat red slab half the screen wide, and Fury and Threads sat in a black box | Iron grooves with a hair of brass; a third narrower; ember and garnet |
| | Marks for unspent points floated beside their buttons | They sit on the rim |
| | Pages opened in a bright gold frame, next to a bar without any | A new frame and close button from the same iron |
| Three: does it get out of the way? | Hints lay over the prompt and the hero | They stand under the quest, upper left; the enemy's bar steps down when it would meet one |
| | Names of people and things could slide under the small buttons | They stop below them |
| | Nobody had put a finger on it | `tools/qa/thumbs.mjs` works every control with real touches on four sizes: 27 checks each, all good |

## A second look at everything

A long brief asked for the whole game to be read again: input, the screen, the fight, the finds, the classes and the story. The work was done in six parts side by side: the way in, the hands, the bar, the fight, the finds and the story. Each had rounds of its own. These are the rounds after they were put together.

| Round | Weakness | What changed |
| --- | --- | --- |
| One: does it survive being put together? | Two new things wanted the key V | One card for both hands answers to it, and every key can be moved |
| | The strip that shows the rule of a class lay behind an open page, and the question about picking things up lay over the strip | Each has a place of its own, at every size `collide.mjs` tries |
| | Doors that had been cleared of furniture were blocked again by the new scenes | 1,600 maps walked by a script: no way shut, nothing out of reach |
| Two: can somebody play the first evening? | Nobody had played it with real clicks from the title to the coffin and back | `tools/qa/route.mjs` does, for a barbarian, a sorcerer and an amazon, and stops at the first step that does not work |
| | The flame of the great lamp hid the hero standing at the coffin | Fires that are part of the place thin out in front of the hero. Fire that burns never does |
| | Nobody had taken a hero with a full bag from the old version to the new one | `tools/qa/saves.mjs` does: sixteen checks, among them the coffin, the gold, playing without a network, and an account that is not a guest |
| Three: what does somebody see who did not write it? | A click that closed a page landed up to 96 pixels beside what was clicked, because the picture moved back first | It means what could be seen when it was made |
| | A guard told to hold his spot, shot before he had noticed anybody, never came | He stands it three times, and then he comes |
| | A sidestep, a phial or a skill used just before leaving a place was refused in the next one for as long as the hero had been in the last: often minutes. It had been so since the first version | Everything that has to be waited for travels with the hero |
| | With almost no room left in the browser, a thing taken out of the coffin could end up in both places, and the warning that nothing was being kept did not show | Bag and coffin go in together or not at all, and the warning stays until everything is kept |
| | What was picked up in a fight was never told if picking up had begun just before it; advice ran out behind the enemy's name; a thumb on a name did nothing with somebody close | Told afterwards; it waits; the thumb fetches the thing |

One more came out in the last check. The six parts had been written side by side, and two of them had given the same names to different things. The rules for the card about the two hands therefore reached into the bag: on a phone the choice of finger for a ring was not to be seen, on a large screen the full comparison was crumpled into three columns, and the bell on the belt pushed the phials under 44 pixels. Each part now keeps to itself, and `tests/sheets.test.ts` fails when two of them share a name nobody has agreed on.

The refused phial turned out to matter more than everything else together. The same bot played the same four seeds with all fifteen builds, sixty campaigns for each version:

| Deaths in a campaign | Before | Before, with only the phials mended | Now |
| --- | --- | --- | --- |
| Act I | 0.5 | 0.0 | 0.0 |
| Act II | 3.1 | 0.2 | 0.1 |
| Act III | 7.5 | 0.3 | 0.0 |
| Act III, those who fight by hand | 11.3 | 0.5 | 0.0 |
| Act III, everybody else | 5.0 | 0.2 | 0.0 |
| Places where life fell below a quarter | 43% | 6% | 2% |

So every count of deaths further up this page was taken from heroes who could not drink for part of the way, and Act III was made gentler because of it. That fighting by hand was so much worse was mostly this as well. What was found in the lower Shaft and the last barrow one fight at a time still stands, because those heroes came straight from the town.

A bot drinks the moment it should, so hardly dying does not show that the game has become too easy. It does mean that nobody knows. That needs people.

## Turning round, and wounds that close

Two things asked for by somebody who plays it on a phone: Life should come back slowly without a phial, and after a run the hero should strike whoever is near, not only whoever is in front.

| Round | Weakness | What changed |
| --- | --- | --- |
| One: does it do the wrong thing? | Somebody running from a monster who pressed a charge would have been thrown back at it | Skills that carry the hero follow the thumb while it moves |
| | A blade would have set off round a whole fence for somebody three metres away | It goes for whoever is a few steps off. The first rule, only in a straight line, gave up at every gravestone; `tools/qa/aim.mjs` found that |
| | A skill held down with a mouse began at the nearest and then swung back to the pointer | It stays with them |
| Two: does anybody notice? | Nothing said that waiting heals | It is said once, when it first matters, and *Mending* on the character page has the number |
| | The name plate showed the one behind while the blow went to nobody | It shows whoever will be struck, with a mouse as well |
| | The choice is made in every frame | 0.01 ms with eighty of them about |
| Three: does it hold up? | Fighting is told by the clock of the place, the mistake that once kept the phials shut | It travels with the hero, and a test says so |
| | Settings kept from before know nothing of it | It is on for them, and can be switched off |
| | Coming back too fast would make phials worthless | 60 campaigns before and after, on four seeds: red phials drunk went from 2.6 to 2.1 in Act I, from 6.0 to 5.5 in Act II and from 3.6 to 2.1 in Act III |
| | Bots died more often with it: 7 times instead of 2 | No cause was found in it. Of the five deaths that were looked at, three were one barbarian in one churchyard. All five wore down slowly with one red phial left or none, nobody was struck down at once. With every enemy hitting half as hard again it was the other way round, 16 instead of 18. In all 23 instead of 20, in 120 campaigns each: chance would do as much. It does not make the game safer for a bot either |
| | The key for the door home did nothing when it was pressed in the middle of a swing | An older fault, found by `route.mjs`. It is remembered until the swing is over, like the other keys, and comes before the next one |
| | `route.mjs` said that the door did not open when the hero had been killed beside it | It finishes the fight first, and a death is called a death |

## Too many at the gate

From somebody playing it on a phone: Options lay behind the start screen, and the beginning was too hard, with too many monsters. They asked for a fifth less.

| Round | Weakness | What changed |
| --- | --- | --- |
| One: does it do what was asked? | The bots that said nobody dies dodge on time, step off every mark and drink at half their Life | `tools/bot/beginner.ts` does none of that, spends no points and strikes in a third of its moments. An amazon like that died 4.7 times in the first field, a barbarian 0.2 times |
| | The scripted archer in the browser had died about seven times in an evening before. It was put down to the script playing badly, and nobody was told | It was a sign, and is written down here. With the gentler beginning: two and three times |
| | A fifth fewer everywhere still left a dozen on somebody twenty metres from the gate | Those by the gate go first: 20 within 45 metres instead of 39. Amazons who died at level 1: 0.1 times each instead of 1.1 |
| | Fewer monsters teach less and drop less, and Act II would have been the harder for it | Each one left is worth more. Forty fields: 37.8 things instead of 38.0, 264 gold instead of 259, the same experience |
| Two: what else does it touch? | A step up at the start of Act II | It wears off by the Abbey's Choir. The later Nights know nothing of it |
| | A set piece without its cast, a pack of one | Neither is touched, and tests say so |
| | No button of a page opened from the start screen could be pressed, on any screen, since the first version. `collide.mjs` had never opened one from there | The start screen lies under the pages. `collide.mjs` opens Options from it at every size; with the old order it finds 17 things |
| | The browser run stopped with "no way". An archer had backed out of the cellar's door in mid-fight, and the script went on looking for the cellar's monsters in the field | `route.mjs` notices that it is somewhere else and goes back in. The game was right |
| Three: what does the picture from the phone show besides? | No iron frame round the page | Some versions of Safari are said to draw no picture on a border that is wholly transparent. It is now almost transparent. Not tried on a phone |
| | The installed game ends above the bottom of the screen, by about the height of the status bar | Not changed. It is a known fault of installed pages on iPhones, the reports do not agree on a cure, and a wrong one would push the buttons off the screen |

## Where the way out is

From somebody playing it on a phone, with a picture of the town's gate: a passage should have a round stone, so that players see it, and an upright screen shows too little of the place.

| Round | Weakness | What changed |
| --- | --- | --- |
| One: does it do what was asked? | A passage had nothing on the ground. In the picture one pillar of the gate had given way to the hero altogether, and its flame hung in the air | A round stone lies at every way out and under the door home: a sun going under, and three knocks. The foot of a gate always stands, and a lamp gives way together with its pillar |
| | An upright phone showed 4.1 metres across. The next gate was off the screen from two steps away | 6.2 metres. The camera stands half as far off again, only as much as a narrow screen needs. Wide screens are as they were |
| | The first stone glowed like a lamp and drowned its own carving | Embers in the grooves, worn stone round them |
| | The first cure for the gate left the near pillar half there, right over the stone | It gives way above knee height |
| Two: what else does it touch? | Grass, pebbles and the rails of the mine came up through about a third of the stones | They are swept, under a door home in the middle of a field as well |
| | In three places the way on is nailed shut until somebody is dead, and its stone invited people all the same | The carving is black until the way opens. Where the way on is hidden, so is the stone |
| | Seeing more could mean drawing too much | Upright now draws less than the same phone on its side always did: 236,000 triangles against 291,000 on the moor |
| | A stone in a wall, in the fen, or where nobody can get to | `tests/doorstone.test.ts` walks to every stone of every place, five maps of each |
| Three: what does the picture from the phone show besides? | The ground is black: no path, no grass, no blood, no ring round the stone. An iPhone allows sixteen textures in one shader, the ground wanted seventeen, and so it was never drawn there, in any place, since the ground got its new pictures. Every browser used for testing allows thirty-two and said nothing | What the hero sees of a spot now lies in a free channel of the light, and the ground makes do with sixteen. Nothing in the picture is lost. `tools/qa/limits.mjs` holds the browser to the limits of the phone in every place: with the old code the ground is drawn in none of 19 pictures and looks like the one from the phone, with the new code in all 19 |
| | The place was drawn with 480 rows of dots on a screen of 2,868: the bottom of the ladder that is meant for weak machines. From further off the hero would have been thirty dots tall | The rule that chooses was at fault. It took the stutter of arriving for a slow machine, never noticed when fewer dots were no help, and hardly ever went back up. `src/render/pace.ts` waits after arriving, gives the dots back if they made no difference, and never goes below one dot to a point on a phone. On made-up machines: one that saves its battery at thirty pictures a second now keeps 792 dots across instead of 308, and a really weak one is as quick as before |
| | What a boss says first was written across the notice that the boss is awake, on every upright phone | It stands under the notices |
| | A scripted barbarian came out of the barrow, turned round, and stood in its doorway for good. One arrives a step from the door, and it did nothing until one had gone 2.6 metres away: a rule against being thrown back and forth by a held stick | After coming to a stand one can tread on the threshold and is taken. The first try let any step towards the door do it, and one step in three threw people back who had just arrived; a check with a thumb on the stick caught that. Now it is one direction in eight at most, straight at the door. A thumb that never left the stick is still not taken back. All three are tests |

## A warm phone

The player's phone grew hot. Part of that was the last change: since then a phone draws the ground, which it never did before, and an upright screen shows more than twice as much of it. Nearly all the work is drawing, so there are two ways out: less work in a picture, and fewer pictures.

**First version.** Three savings that cannot be seen: a blade of grass no longer works out a stone's surface and throws it away, the ground is drawn after what stands on it, and it reads only the materials that show. Then a rule for when the next picture is due (`src/render/beat.ts`), and Options, Battery: *Save it* draws thirty a second and three quarters of the dots each way, with letters as sharp as ever; *Smoothest* is as before, at most sixty a second on a phone. What is held in the hand saves, unless told otherwise.

**Round one: does it do what it says?**
1. A tablet that saved still began with the finest picture, and went back up to it whenever there was room. Saving now starts at the middle one and stays there or below.
2. Thirty a second looked like a slow machine to the rule that picks the sharpness. It now measures against what is wanted, and learns nothing while the drawing is being held back on purpose.
3. *Choose for me* did not say what had been chosen. There are two choices now, and the one in force is lit.

**Round two: were the numbers true?**
1. They were not. The places used for measuring were still seen through the camera of the title page. There the unseen savings came to a third; in the view of the game they are 5 to 11 in a hundred, not far above the noise. Everything was measured again.
2. "The picture is the same" had been shown in the wrong view too. Seen as in the game, 0.00 % of the dots on the moor and 0.09 % in the Weald differ by more than 4 of 255.
3. Three places differed from run to run even without a change. Only a run in which chance fell the same way is a comparison.

**Round three: what else counted pictures?**
1. The curtain between two places opened after two beats of the screen. With fewer pictures the new place need not have been drawn by then. It now waits for two real ones.
2. The edge of what the hero sees faded by a fixed share per picture, so at thirty a second it took twice as long. It goes by the clock now.
3. In the town, behind an open page, the world was slowed even where a wide screen shows it beside the page. Now only where the page covers it.

| Drawing a picture, upright phone, software drawing, ms | Before | Saving | Less |
|---|---|---|---|
| The first moor | 1692 to 1785 | 1035 | 39 to 42 % |
| The Weald | 1692 | 941 | 44 % |
| Lanthorn | 1268 | 879 | 31 % |
| The first cellar | 1383 | 885 | 36 % |

With half as many pictures that is 65 to 72 % less drawing a second, if the phone kept up with sixty before. `tools/qa/warmth.mjs` counts the pictures: thirty in play, about fourteen in town behind a page, four while the world waits.

## A bar of its own

Before the game could be sold, three things had to go or come: a line on a gravestone that everybody knows from another game, credits for what others made, and a bar that owed too much to one particular predecessor. The line is a different joke now. The bar was the work: two glass globes of red and blue, one held by a demon and one by an angel, are the best known picture of somebody else's game.

**First version.** The world has its own picture for being alive: the sun is buried, and the hero carries what is left of it. So Life is a sun over a churchyard that goes down as life is lost, and Mana is a moon that wanes. They look out of the round windows of two wayside shrines, small oak roofs over iron, such as stand along Lithuanian roads. Statues, globes, liquid and golden thorns are gone; the wall under the bar is an oak fence.

**Round one: is it really something else?**
1. The grain of the wood ran across every board that lies flat, so the oak looked like brown stone. It runs along them now.
2. The marks round the windows were louder than the sun and the moon. Darker, and shorter between the hours.
3. The small shrines for phones came out without an opening, and their iron was cut off at the edge of the picture. They have measures of their own now.

**Round two: can it be read?**
1. Nobody had been told what the sun stands for. The advice that comes with the first bad wound says it, and one more explains the moon, once.
2. On a phone held sideways, the button for whatever is near touched the name of the place; upright, the iron sun touched the stick. Each has moved by a few pixels, and `collide.mjs` finds nothing on six sizes.
3. In the credits some lines came out in the green that means a reward, and licences broken at eighty letters made a long line and a stump by turns on a phone. Plain bone now, and full lines run on.

**Round three: what does it cost, and is it honest?**
1. In a fight the new gauges were painted three times as often as the old globes, which is the wrong way for a phone that gets warm. Marks of one colour are painted together now. In ten seconds: 1,320 strokes standing and 10,149 in a made-up fight in which both gauges jump three times a second; the globes took 12,300 either way.
2. The licence of the typeface was signed by the company that hands it out, not by its maker. The page says whose it is, in the words of the typeface itself.
3. The credits said that every name was made up. The name of the game was not: it is the devil's, in Lithuanian folk tales. They say so now, and that the game was made with the help of an AI.

Two round gauges in the lower corners are still what the whole kind does, and the player asked for them there.

## Moving house

The game is to leave GitHub Pages for Cloudflare Pages. The same finished files should do on both, so they were served by Cloudflare's own local server before anybody moved. Three things came out:

1. Where two rules in `_headers` fit one file, Cloudflare joins them. Every file that never changes was sent with *no-cache* as well, and would have been asked for again at each visit. The narrower rule now takes the wider one back first.
2. Without a page for wrong addresses, Cloudflare answers them with the game itself and says that all is well, also when a script is missing. There is a `404.html` now, with a way back.
3. By default every branch gets a public address of its own, which would have shown the source of a private repository. The build command refuses all branches but one, and the guide says where to switch it off as well.

## Tidying up

The code had been written tight, to be quick to write. Nothing about the game was to change; somebody should be able to read it.

| Round | What was wrong | What was done |
|---|---|---|
| One: can it be read? | 4,802 lines were longer than 160 characters, and some longer than 1,000 | Laid out by two formatters, prettier and ruff, one statement to a line. The finished game was built before and after: the same, file for file |
| | A long line hides what changed in it | The layout went in by itself, so that the next change shows only what it does |
| | One test read the source of the credits letter by letter, and failed | It asks for the names now, not for the commas |
| Two: what is it all for? | Some fifty lines only pretended to use a name, so that the type checker would not complain | Gone, with the functions, fields, parameters, imports, colours and the font package they hid |
| | Whatever a file made, it offered to all the others | Only what another file asks for is offered |
| | Three workshop scripts had two of their imports only because a shared file happened to have them | They ask for themselves. Without looking at every name they would have broken unseen |
| | One import that nothing seemed to use was needed all the same: Blender's own modules cannot be found before it. All the people would have failed to build | Back, with a note why. Reading had not shown it, running had |
| Three: does it stay so? | Nothing refused an unused name | The type checker does, in the game, the tools, the tests and the workshop pages, which it had never looked at |
| | Seventeen scripts looked for the test browser in four ways | One file does it, `tools/browser.mjs` |
| | Three commands to know whether all is well | `npm run check` |
| | The check that signs in and plays on two devices asked for buttons by names they had lost several versions ago, so it could not have passed since | It knows today's names, and all 24 of its questions are answered well against a server on this machine |
| | The picture script promised the same picture every time, and took the clock over a frame too late. Behind an open page it showed the start screen, not the place | It sets every clock back to nought, and paints the place first |

Does it play the same? The same bots on the code before and after, one of every class, make the same steps, kills and finds, with every creature in the same place and as much hurt; two builds do so through the whole campaign. All 16 places on four seeds, 399 sounds and 281 sculpted models come out the same. So do the workshop's 33 figures, 16 materials and five grounds, built with the scripts before and after. The finished game is 342 bytes smaller: what nothing used had been left out of it all along, so nobody will notice a thing, which was the idea.

Twenty pictures of the game before and after: seven the same to the last point at the first try. In the others flames, rain, drifting light and the grain of the film had moved, as they do between two pictures of the old code as well. With the clock mended, the journal and the map are the same but for single drops of rain.

Left as it is: the handheld version in `gba/`, which is finished and has a workshop of its own, and the few very large files (`src/sim/game.ts`, `src/render/figures.ts`). Cutting those up would be a change to how the thing works, not a tidying.

## Ten tools from outside

Ten well-known projects were looked at, to see which of them would make this game better: a game in a browser, mostly on a phone. Two are in use. The others were turned down for a reason that was measured where that was possible.

| Project | Licence | Verdict |
|---|---|---|
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | MIT | **Used further.** Every model has a short list of triangles for its shadow, and phones get models of their own (`tools/sculpt/thin.ts`) |
| [Jolt Physics](https://github.com/jrouwe/JoltPhysics) | MIT | **Used.** The dead fall the way they were hit and urns break into their own pieces (`src/render/falls.ts`, `sherds.ts`) |
| [FastNoise Lite](https://github.com/Auburn/FastNoiseLite) | MIT | Tried on the edges of paths and moss, in three places side by side. Different, not better, for 17 kB. Maps cannot take it: every saved hero's map would change |
| [Recast Navigation](https://github.com/recastnavigation/recastnavigation) | zlib | Tried on all 15 places. The game's own path-finding found 1,648 ways out of 1,648, as long as Recast's to a part in a thousand, and 900 monsters out of 900 reached the hero. Recast answers in 0.06 ms instead of 0.19, and wants 45 to 260 ms for every map and 191 kB |
| [Effekseer](https://github.com/effekseer/Effekseer) | MIT | No. Its effects are drawn by hand in a program for the desk. The game already draws all of its own in one go |
| [ozz-animation](https://github.com/guillaumeblanc/ozz-animation) | MIT | No. It plays recorded movements, and this game has none: every pose is worked out |
| [bgfx](https://github.com/bkaradzic/bgfx) | BSD | No. It does what three.js does here. Changing over means writing all of the drawing again for the same picture |
| [Terrain3D](https://github.com/TokisanGames/Terrain3D), [Voxel Tools](https://github.com/Zylann/godot_voxel) | MIT | No. They are parts for the Godot engine and run nowhere else |
| [Material Maker](https://github.com/RodZill4/material-maker) | MIT | No. A program for making surfaces, which the workshop in `tools/blender` already does |

What a phone draws, before and after (counted, on an emulated phone):

| | Triangles a picture before | After |
|---|---|---|
| The moor with 14 monsters | 343,000 | 151,000 |
| The town | 180,000 | 89,000 |
| Models to fetch | 9.3 MB | 6.2 MB |

| Round | What was wrong | What was done |
|---|---|---|
| One: does it look right? | One body in four came to rest on its knees, one in eight sitting up | They tip a little sideways as they go, the legs slide and the back bends less: one in seventeen, counted over 432 falls |
| | A crate broke along the triangles of its model, into combs | It is cut: first into its sides, those into boards along the grain. An urn is cut any way at all |
| | The body slid away from its own blood, and lay on its arms | Thrown less hard, arms wide |
| Two: what does it cost? | Jolt as it comes is 2 MB and keeps 134 MB of memory | Built here with only what falls: 187 kB to fetch, 6 MB, and the same 6 MB after 2,344 falls over 60 changes of map |
| | The first urn to break would have held the picture up by 50 ms, on a phone longer | Broken ahead of time out of sight, in less than half of that |
| | A spell that kills ten began ten falls at once | Four to a picture; the others wait for the next. Ten at a time take half a millisecond a picture here |
| Three: does it always work? | The security rules of the site forbid compiled code | They allow compiled code now and nothing else new: scripts still come only from the game's own address, and only those can load any. The offline check looks for it, with the network cut |
| | If the file does not come, or the phone is a weak one | Everybody lies down as before. A check blocks the file and plays on (`tools/qa/falls.mjs without`) |
| | Had the compiled code ever failed, it would have failed at every picture, and the game stops itself after a run of errors | The first failure switches it off for good, and nobody is left hanging in the air |
| | Who burned or bled to death was thrown by nobody, and sank to the knees more often than the rest | Tips over some way or other |
| | A corpse drawn anew, or a hero who gets up | Lies as it lay; stands as before |

The rules of the game do not know that anybody falls. The simulation, the maps and the saves are what they were.

## As hard for her as for him

The six classes were not equally hard to play, and nobody had measured by how much. The bots that had been there all along play too well to die, so three people were made up for it (`tools/bot/people.ts`): they look up only so often, press the wrong thing some of the time, see only some of what is marked on the floor and drink late. The plain one and the slow one played the first Night with all fifteen builds.

What other games of this kind do was read about first, in summaries of search results: this machine may not open most of the pages themselves. Only the thinking was taken, no number and no table.

| What they do | What became of it here |
|---|---|
| Diablo III lets those who must stand in the middle of it take 30% less, and not those who shoot | Each class is given what it lacks by way of its own rule, so that it is played for and not just had |
| Hades makes whoever asks for it a little tougher with every death, and says so | **Mercy:** from the second fall in one place blows are 10% lighter there, 5% more with each, 30% at most. The grave says so and a blessing shows it. It ends with the next deeper place. Not for Mortals, not on later Nights |
| Path of Exile 2 took life off the monsters in the middle of its campaign, gradually, when players were stuck there | The first Shaft, where one in three of all deaths was, is less full, and the barrows after it are not |
| Diablo II has places of a fixed level and never bends them to the hero | Kept. Nothing here looks at who is playing |

What the classes were given:

| | By its rule | Besides |
|---|---|---|
| Amazon | Every mark takes 7% off the blows of whoever wears it. A kill with all five gives back 5% of her Life | More Life, above all at the start. Spears block. A plain arrow goes through to one more |
| Sorcerer | A quarter of every blow is paid for with mana, while there is any | More Life, six spells 8 to 25% stronger |
| Barbarian | Fury takes up to 18% off what hits him | A little more Life with every level |
| Assassin | A Thread is 6% to slip a blow, not 3. Every Thread that is cut gives back 1.5% of her Life | More Life |
| Paladin | | The third blow of a Litany heals, Hallowed Ground heals a quarter less |
| Druid | | A few spells a little weaker or stronger |

Deaths in the whole first Night, somebody ordinary, every monster hitting 1.6 times as hard as in the game and no mercy, eight evenings for every build. The numbers were not tuned on these evenings, but for a last push for the amazon; so the finished game was played on eight others as well, which nobody had looked at:

| | Deaths before | Deaths now | Now, eight other evenings | Lives lost before | Now | Now, the others |
|---|---|---|---|---|---|---|
| Amazon | 17.1 | 3.9 | 4.4 | 85 | 43 | 51 |
| Sorcerer | 12.8 | 3.0 | 3.8 | 61 | 34 | 38 |
| Assassin | 9.8 | 4.4 | 5.9 | 54 | 43 | 47 |
| Barbarian | 8.2 | 3.3 | 3.6 | 74 | 56 | 59 |
| Paladin | 3.9 | 2.0 | 3.4 | 40 | 34 | 37 |
| Druid | 3.1 | 2.2 | 4.7 | 33 | 33 | 35 |
| **Everybody** | 8.7 | 3.0 | 4.2 | 55 | 39 | 43 |

The hardest class died five and a half times as often as the easiest, and dies about twice as often now. All of them together die less than half as often: what was given to the weak was not taken from the strong. Within a class it is not even yet: the knives, the blade and the beast still die three to ten times as often as the snares, the censer and the roots. Somebody clumsy in the first field, in the game as it is: the amazon died 2.8 times there and dies 0.4 times now; nobody else more than that.

The game as it is, with mercy and nothing made harder, played by somebody slow, three evenings for every build:

| | Amazon | Sorcerer | Assassin | Barbarian | Paladin | Druid |
|---|---|---|---|---|---|---|
| Deaths before | 18.8 | 25.2 | 16.0 | 14.2 | 3.4 | 2.8 |
| Deaths now | 6.3 | 6.6 | 5.2 | 5.0 | 3.4 | 3.1 |

Dunstan also sells a weapon of the kind one carries now, and one of another kind one's class can use. Before that it was chance alone whether an archer found a bow there. Champions of the heavy kinds come alone and with their company, not in twos and threes: delvers, the heavy ones of the Shaft, killed more people there than anybody else.

| Round | What was wrong | What was done |
|---|---|---|
| One: is it measured fairly? | The made-up people threw themselves into the crowd with every leap the sorcerer has, and never bought anything at the smith's | They leap now and then, and buy what is better. Measured again from the start, the old game too |
| | Deaths come in heaps: the same game gave two more or two fewer for a class | All that was taken is counted too, in whole lives. The last comparison was played on evenings nobody had tuned anything on |
| | More Life alone did not help the bow or the sorcerer | They got a defence of their own by their rule |
| Two: is it fair from the first field on? | A clumsy amazon still died twice in it, everybody else less than once | Her plain arrow hit one where a blade sweeps over three: it goes through to one more. She starts with as much Life as a barbarian |
| | The blade and the knives died seven to twelve times as often as the censer and the snares of the same classes | Both give back Life for landing what they do |
| | Nobody would have known why blows were lighter: the blessing cannot be opened with a thumb | It is said on the grave, and again on coming back |
| Three: what else did it touch? | Fewer monsters moved the rocks and the timber of two places, for everybody who already knew them | Who is left out is drawn all the same. Of 48 maps, old and new, not a stone differs |
| | A finisher that met nobody gave mana for the Threads and then the Threads back | It keeps them, and gives nothing |
| | A spear from an older save had no block written on it | It blocks as the new ones do. Two heroes from long ago are still checked number by number |

The later Nights were tried as before (`balance.ts nights`, two worlds): 47 of 48 fights were won in the old game and all 48 in the new one, in about the same time.

## Known limits

- How the dead fall was looked at in pictures and counted, never watched by a person in motion. About one in seventeen still ends up on its knees, a long pike can go through the ground, and a crowd does not pile up: bodies feel the ground and the walls, not one another.
- No person has played it from start to finish, and nobody has listened to the sound or music.
- Speed has not been measured on a real graphics card or a real phone. The test machine draws in software. The new pictures ask more of a phone than the old ones did; Options has lower settings, and the game steps down by itself when frames come late. The rule for that was only tried on made-up machines. An iPhone draws the ground for the first time now, which is more work than it had before. A phone too weak even for one dot to a point will be slower than before, not coarser.
- The rules of the real Supabase project were tried from inside its database. Signing in to it over the internet has not been tried: this machine may not reach it. The whole story of signing in was played against Supabase's server software, with stand-ins for the Google and Apple pages.
- How warm a real phone gets, and how long its battery lasts, has not been measured: only how much is drawn, and how often. Nobody has judged by eye how thirty pictures a second feel in a fight.
- The new bar was looked at on emulated screens, never on a real phone. Whether a stranger reads a sinking sun as life without the advice has not been tried.
- The new figures add about 5 MB to what a phone fetches: 25 MB in all, now that the models come in two sizes. A computer keeps the large pictures instead: 54 MB.
- The later Nights were only played by bots, one fight at a time (`balance.ts nights`). Nobody has gone through them from end to end.
- A new frame costs about as much as an old one where it was measured: 17 to 18 ms with software drawing on four Xeon cores. That says nothing about a phone.
- When the browser's storage is completely full and holds several heroes, a thing can still end up with two of them after a reload: 6 times in 20,000 runs made to provoke it, each time with the warning on the screen.
- That the classes are about equally hard is a finding about made-up people, who never learn from a death and see nothing of the screen. Real hands may find one of them harder for a reason no bot has, such as having to aim. The order of the classes is trustworthy, the last deaths are not: two runs of the same game differ by two for a class. Within a class the one who stands in front still falls more often than the one who lets others stand there.
- On an iPhone the installed game leaves a strip free at the bottom, as high as the status bar.
- Calm is not a medical guarantee for people with photosensitive epilepsy.
- How hard the game is for a person is not known. A bot that drinks in time hardly dies any more. An older note here said that it would die about seven times in ten campaigns if every enemy hit half as hard again. That was measured with a bot that had a fault of its own; with the fault mended it was 4 times in 30.
