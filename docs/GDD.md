# VELNIAS — Game Design Document

> **Someone has buried the sun. Dig.**

Twelve years ago the Sexton of Saint Orison's dug a grave and buried the sun in it. There has been
no dawn since. But the sun is still warm, and warm ground does not let the dead sleep.

## 1. Pillars

1. **Light is a thing you carry.** Every fight is lit by your lantern, your spells, and what you set on fire.
   What is out of sight is dark. What nobody watches, the Night rewrites (the in-fiction reason levels are random).
2. **The ground is warm.** Hell is usually down and dark. Here the world is dark above and the light is *below*:
   the deeper you dig, the brighter and more wrong it gets. Undead wake because their graves are warm.
3. **Every kill feeds a build.** Trees, synergies, affixes, relics, litanies. Six classes, each with one rule nobody else has.
4. **Weight.** Hits land, corpses stay, bells toll.

Tone: Doré engravings, parish gossip, dry gallows humour. Not heaven vs hell; a small parish, a dead star, and the
man who did what a gravedigger does. Original world: no names, maps, characters, or plot from other games.

## 2. Story

The Order of Hours rang the bells that told the sun when to rise. The Sexton rang the dawn bell for forty years.
One morning the sun fell beyond the moor, dead. The Church argued whether such a thing could die. The Sexton took
his spade. **Three Pallbearers** carried it with him and each kept a **Coffin Nail** — and a share of the light — as a wage.

* **Act I — Warm Ground.** *Mother Marrow*, abbess of the ossuary, told her sick they need not go before morning, and
  there has not been one. First Nail. When it comes out they all go at once.
* **Act II — The Drowned Choir.** *Cantor Hollin* has his drowned abbey sing so nobody hears the knocking. Second Nail.
  Once they stop, the lamps dip and the water rings, three times and a rest.
* **Act III — The Grave.** *Sir Aurel the Gilt* drank the light and set solid. Third Nail. Then **the Sexton**, who
  did not kill the sun; he found it dead and buried it with love. Then he heard it knocking from inside.
  Warm ground raises the dead. The sun is dead. **The Buried Sun** is raising itself.
* **Epilogue.** An ember is left. You carry it in at Lanthorn's gate. A small dawn, for a minute or so: a lamp is put out,
  a shutter is opened. "It's young. It sleeps a good deal." Then it is dark again, and that can be the end of it.
  Whoever wants one asks the bell for the **Second Night** or the **Last Night** (difficulties). And there is
  **the Deepening**, because the grave has no bottom.

Most of this is there to be found and not told. [STORY.md](STORY.md) has every scene, what sets it off, and what happens if nobody looks.

### Lanthorn, the last lit town
| NPC | Role |
|---|---|
| **Ysolde Wick**, the Lamplighter | Main story, keeps the last lamp |
| **Dunstan Bell**, bellfounder | Weapons and armour, sockets, recasting (melts bells into blades) |
| **Sister Agnes**, the Leech | Phials, healing |
| **Mister Thimblerig** | Gambling, curiosities |
| **Maud Harrow**, captain of the Watch | Hires out watchmen (companions) |
| **Pell**, the Sexton's apprentice | Lore, side quests, the truth, and a way to spend your points again |
| **Your Coffin** | Stash. Everyone in Lanthorn is issued one at birth; most use it for storage |

## 3. World
| # | Zone | Level | Set | Notes |
|---|---|---|---|---|
| 0 | Lanthorn | – | town | hub |
| 1 | Gallowmoor | 1–3 | moor | wilderness |
| 1b | Wormsill Barrow | 3 | cave | quest *Warm Ground* (clear it: skill point) |
| 2 | Saint Orison's Churchyard | 4–5 | churchyard | quest *The Silent Bell* (hold the bell) |
| 3 | The Ossuary I–II | 6–8 | crypt | **Mother Marrow** |
| 4 | The Weeping Weald | 9–10 | forest | quest *Lampmoths* (burn three cocoons) |
| 5 | The Sallowfen | 11–12 | fen | |
| 6 | The Drowned Abbey I–II | 13–15 | abbey | quest *Tenebrae* (snuff the candles) · **Cantor Hollin** |
| 7 | The Spoil Heaps | 16–17 | spoil | |
| 8 | The Shaft I–II | 18–19 | mine | quest *The Lost Shift* (free miners) · **Sir Aurel** |
| 9 | The Sun's Barrow I–II | 20–22 | barrow | **The Sexton** · **The Buried Sun** |
| – | The Lower Field | as the hero | heath | on no map; after a first morning the Sexton's Box opens it from Lanthorn |
| ∞ | The Deepening | 23+ | any | endless descent with Omens |

## 4. Systems
* **Dawn.** Kills fill the Ember. Full Ember lets you remember a dawn: ten seconds of daylight, long shadows,
  the dead smoulder, and each class gets its own miracle.
* **Graves, more than chests.** Dig them: loot, or whoever was in there. When *you* die, a fifth of your gold and a little experience
  go into a grave with your name on it: where you fell, or by the way in once the game has been closed. Only the newest is kept.
  A mortal hero has one death, and no grave to dig.
* **Sidestep.** Short dash with a moment of immunity. Bosses telegraph; feet matter.
* **Aim.** A held button strikes whoever is pointed at, or stays with the one that was clicked: until it is let go, that one
  is dead, or there is no way to them. Staying with one, it does not walk the hero after them onto marked ground. The skill keys use a skill, or only put it
  in the right hand. Both are choices in the options, and every key can be moved there.
* **Turning to the nearest.** With nobody pointed at, a skill turns the hero to somebody: standing still, to whoever is nearest within
  nine metres on any side; on the move, to whoever is in the way, and only then to somebody who can be struck without a step. A blade goes
  a few steps for it, round a gravestone but not round a fence. Skills that carry the hero off follow the thumb. With a mouse, whoever is
  almost under the pointer comes first, Shift strikes exactly where it points, and what is put down on the ground is never moved. The
  name plate is always that of whoever would be struck. *Aim for me* in the options switches it off.
* **Mending.** Wounds close by themselves: 0.4% of the whole Life a second while there is fighting, 2.5% once nobody has struck for five
  seconds, by the hero or at them. An empty hero is whole again in forty quiet seconds. Phials are for the fight.
* **A gentle beginning.** All through Act I of the first Night there are a fifth fewer monsters, and each blow is a fifth lighter
  (`src/sim/ease.ts`). Those by the way in are the first to go, then the largest packs shrink. Act II takes it back step by step;
  from the Choir on, and in the later Nights, nothing is changed. Those who are left are worth more, so a place teaches and pays
  what it did before.
* **Marked ground.** Drawn last, with thorns that point into what will be struck. The hero's own fire is thinned over it;
  the enemy's is not. Stop the one who marked it and the mark goes.
* **Items.** Grid inventory. Common / Tempered (magic) / Storied (rare) / Hallowed (unique) / Vestments (sets) / Wrought (made in the box).
  Sockets take **Relics** (saints' bones). Certain relics in a certain order speak a **Litany**.
  Gold and phials come to the hero. What to do about gear is asked once, beside the first piece that drops: a mouse is offered
  "leave it where it falls" first, a thumb or a pad "pick everything up". An answer given before is never changed. Something put
  down on purpose is not picked up again. What is sold can be had back for the same until you leave town.
* **Looking before taking.** Pointing at a name shows what it is, against what is worn, and the hero does not move for it. The rarest
  names are placed first and keep their places; what finds no room gets a mark, and Alt, a button or the right stick shows them all.
* **An honest comparison.** The card says which place a thing would go into, what would come off, and what that does, worked out by
  putting it on a copy of the hero. What cannot be worn says why before anything else, and any forecast compares both outfits at the
  same level. Y opens it out: resistances, sets broken, skills that would stop working, whole frames won or lost.
* **Keepsakes.** Small things in three sizes that work from the bag for as long as they are carried. They cost room, and
  only sixteen squares of them count.
* **Hollow gear.** Weapons and armour whose metal has gone to spirit: 40% better, takes sockets, and no smith can drill or recast it. It never wears off, because nothing in the game wears out; what is given up is the smith.
* **The Sexton's Box.** Twelve squares that turn things into other things: three small relics into a better one, a tired
  Storied piece into a fresh one, a Tempered thing, a relic and a keepsake into something Wrought, and nine recipes in all. After a
  first morning, one of them opens the Lower Field from Lanthorn.
* **Heavy blows.** *Crushing* takes a share of the life that is left (a fifth from the
  common dead, less from their betters, very little from bosses, and half as much from afar), *Deadly* doubles a
  weapon's blow, *Open Wounds* bleeds for six seconds.
* **Frames.** Swings and castings last a whole number of twenty-fifths of a second. Speed only helps when it saves a whole
  frame, and the character page says how much is missing to the next.
* **Stamina.** Running costs breath everywhere but in town; out of breath you walk. Options can switch it off.
* **Immunity.** On the last Night, and where the Deepening reaches level sixty, some of the dead cannot be hurt by one kind of harm. Rare
  **nails** break one immunity, badly and at a price.
  Two kinds at most on anybody, none on a boss. What they do not mind stands over them, struck out, for six seconds after they are first
  seen. Every class has something that bites, bought with points and not with luck (`src/sim/immune.ts`).
* **Restless Ground.** After a first morning one place on the map is worse than it should be, another one every hour, and pays for it.
* **The watchman** can be dressed: a weapon, a helmet and armour out of your own bag.
* **Levels** run to 99. The last ones are for people with a winter to spare.
* **Bell-shrines.** Waypoints. Ringing one drives the dead back and lights the ground around it.
* **Homeward Bell.** Free town portal with a cast time.
* **Omens** (elite affixes). Each has its own shape and its own way of moving, so none is told by colour alone. No elite carries two that
  take away the same answer: two ways of catching you, two of outlasting you, two of punishing a blow. **Thorns** stand out for about
  two seconds and lie flat for about two and a half, and only blows struck while they are out come back.
* **Scenes.** Four places on the way ask a question before the first blow: a wall with a shield in the gap and somebody behind it who
  lights the dead again; a narrow gallery; a choir that sings as long as it is let; a lamp that somebody keeps. The wall and the
  choir have a second way round. All four have ground to fall back to that nobody else is camped on.
* **The bell on the belt** is the lantern of old: its doors open with the Ember, and stand wide when a dawn is ready.
* **Notices** wait until a fight is over unless they are about staying alive, and what was said is kept in the journal.
* **Votive shrines**, epitaphs, hirelings.

## 5. Classes (one rule each)
| Class | Rule | Trees |
|---|---|---|
| **Amazon** | *Quarry* – your hits mark prey; marks raise crit and weaken its blows; a fully marked kill feeds her | Longbow · Tidespear · Huntcraft |
| **Sorcerer** | *Conjunction* – different elements react: Scald, Shatter, Flashover; mana pays for part of every blow | Cinder · Rime · Storm |
| **Barbarian** | *Fury* – hitting and being hit builds speed, damage and a thicker skin | Butchery · Warcries · Stone |
| **Paladin** | *Rites* – one aura, as wide as your light; the last one lingers | Blade · Rites · Judgement |
| **Druid** | *Skins* – beast skills change your shape; every change empowers | Hide · Root · Weather |
| **Assassin** | *Threads* – builders stitch, finishers cut; held they slip blows, cut they close wounds | Knives · Shade · Snares |

No class is meant to be the hard one. `tools/bot/people.ts` says how near that is. Whoever keeps falling in one place is
let through a little (*mercy*, `sim/ease.ts`), on the first Night only and never a Mortal.

15 skills each (3 trees × 5 tiers, levels 1/4/9/15/22), ranks to 20, synergies.

* **Amazon** — Splitshot, Coalshaft, Gullwing, Stitch, Black Rain | Gore, Stormcast, Vault, Undertow, Thunderhead |
  Keen Eye°, Straw Sister, Saltwalker°, Erne, Through and Through°
* **Sorcerer** — Cinderbolt, Candlewall, Furnace Breath, Banked Coals°, Fallen Noon | Rimeshard, Winterring, Coat of Rime,
  Hoarlantern, The Long Winter | Static, Forked Tongue, Skip, Stormglass°, Stormcrown
* **Barbarian** — Cleave, Fell Drop, Redhanded, Threshing, Worldsplitter | Howl, Grave-Song, Thunderthroat, Blood Toll,
  Call the Kin | Iron Hide°, Weaponcraft°, Headhunter°, Unbroken°, Too Angry to Die°
* **Paladin** — Litany of Blows, Penitent Charge, Censer, Bulwark°, Execution Bell | Rites of Embers, Vigil, Procession,
  Penance, Noon | Sunlance, Hallowed Ground, Candle Ward, Turn the Dead, Daybreak
* **Druid** — Rend, Maul, Moonrush, Thick Blood°, The Old Hunger | Corpse-briar, Pack of the Weald, Strangleroot, Hart-King,
  Elder Bramble° | Landslip, Gale, Thunderwood, Skinning Wind, Drowning Season
* **Assassin** — Twin Fangs, Fan of Knives, Shadowstep, Hemlock°, Last Rites | Cloak of Ash, Hush, Dusk Mantle, Sidelong°,
  The Other You | Fire-pot, Arc Lantern, Reaper's Wheel, Clockwork°, Funeral Charge   (° passive)

## 6. Bestiary
Act I: Gravewoken, Marrowman, Marrow Archer, Wickling, Chandler, Gravehound, Mourner, Carrion Crow, Sin-Eater
Act II: Bramblekin, Lampmoth, Hartwight, Fenwretch, Flagellant, Cantor's Boy, Tollman, Gargoyle
Act III: Delver, Cinderdead, Sunblind, Gilded, Sunmaggot, Halo

## 7. Look
Fixed three-quarter camera. On an upright phone it stands further off, so that at least six metres are seen across. Every way out has a round stone before it, with embers in the carving; black means shut. People are people: real anatomy, tailored cloth, plate and mail, baked in Blender to one picture each.
Beasts, buildings and things are sculpted in code. One shadow-casting key light plus an
unlimited *light field* for every torch and spell, lit ground fog. Surfaces are photographs: every stuff is modelled and
shot in Blender, light behaves as it does in a room (metal mirrors, skin does not), and the lens is a film camera's.
The first look, ink outline and engraved hatching, lives on in the handheld version.
Palette: black, bone, cold slate blue above ground; buried gold below it; blood only where earned.
UI is a book of hours: black vellum, tarnished gilt, IM Fell and Grenze Gotisch.
The bar at the foot is what stands along a churchyard road: an oak fence, and two wayside shrines with a round window each. Life is the
sun, and it sinks behind the graves as life is lost. Mana is the moon, and it wanes. Twenty-four marks round the edge give the measure to
an eye that sees no colours; where life is missing and low, they are thorns.
