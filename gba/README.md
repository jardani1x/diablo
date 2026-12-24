# Velnias for the Game Boy Advance

`velnias.gba` is Velnias made again for a 240 by 160 screen and ten buttons. It is a different program from the browser game: written in C, with the browser game's own art, maps, words, sounds and music baked down to fit.

**What is in it:** all six classes with four skills each, the town of Lanthorn and the first act (Gallowmoor, Wormsill Barrow, Saint Orison's Churchyard, the Ossuary and its undercroft), three tasks, Mother Marrow, an ending, and a harder second Night. Three places to save. Bots take about 8 to 15 minutes to finish the act; a person who looks around will take longer.

**What is not:** acts two and three, the skill trees, the stash, sockets and sets. The places are the same every time.

## Playing it in Delta on an iPhone

1. Get `velnias.gba` onto the phone and save it in the Files app.
2. In Delta, tap **+**, choose **Files**, and pick `velnias.gba`.
3. Tap it to play.

### Controllers

A Game Boy Advance picture is always half as wide again as it is tall. Held upright, a phone already shows it as wide as the screen goes; nothing in the game can make it bigger. Turned sideways it is shown at the phone's full height, about 1.5 times as large each way.

There are three layouts for Delta, one for a phone held upright and two for a phone turned sideways:

<img src="delta/portrait.webp" width="270" alt="A phone held upright. The game is at the top. Below it is a gravestone that reads: Here lies the Sun. It fell on a Tuesday.">

| | |
| --- | --- |
| [`delta/Velnias Portrait.deltaskin`](delta/Velnias%20Portrait.deltaskin) | **Upright.** The buttons are on the grave of the sun. A is the sun itself, asleep under the broken stone, and the cracks are lit by it. L is a phial of blood, the D-pad an iron grave cross, with the eight hours of the Order round it |
| [`delta/Velnias Full Screen.deltaskin`](delta/Velnias%20Full%20Screen.deltaskin) | **Sideways.** The picture stretched over the whole screen, so everything is about 45% wider than drawn, with see-through buttons on top. The orbs, skills, messages and corner map stay clear |
| [`delta/Velnias.deltaskin`](delta/Velnias.deltaskin) | **Sideways.** The picture in its own shape, and every button beside it, with nothing on top |

Delta's own sideways layout puts the D-pad and B on top of the life and mana orbs.

1. Save a layout in the Files app, then add it in Delta with **+**, as you did the game.
2. In Delta's settings, under **Controller Skins**, choose Game Boy Advance, then **portrait** for the upright one or **landscape** for a sideways one, and pick it. You can have one of each.
3. For a sideways one, turn the phone with the rotation lock off.

They are for iPhones with Face ID; on others Delta keeps its own. `python3 gba/delta/portrait.py` makes the upright one again and `node gba/delta/skin.mjs` the others.

The game saves by itself when you go through a door, close the menu, light a shrine or finish a task. To be sure before you stop, press Start twice. If you use Delta's own save states as well, know that loading an old one may put your saved heroes back to that moment too.

### Moving to a newer version

Delta tells games apart by a fingerprint of the file, so expect a newer `velnias.gba` to show up as a second game with the same name and without your heroes, while the old one goes on working beside it. **The title screen says which one you are playing, at the bottom right: this is Version 5.** Up to Version 4 the game was called Sungrave; only the name on the page is different, and its saves open here. No number at all means the first one, without the corner map. To bring your heroes over:

1. In Delta, touch and hold the old game and choose **Export Save File**. Keep it in the Files app.
2. Add the new `velnias.gba` with **+**.
3. Touch and hold the new game, choose **Import Save File**, and pick that file.
4. When your heroes are there, delete the old game.

Use the save file, not Delta's save states: a save state is a picture of the old program's memory. A save made in the first version has been opened in this one in mGBA; the steps in Delta itself have not been tried.

## Buttons

| | |
| --- | --- |
| D-pad | Walk |
| A | Strike (hold to keep going), talk, open |
| B, R | Your two chosen skills |
| L | Drink a phial |
| Hold L | Let the dawn out, once the lantern bar is full |
| Start | Bag, hero, skills, tasks, system. L and R turn the pages |
| Select | Map |

## The map

A round map sits in the top right corner. It slides under you as you walk. Ground you have not seen is dark; as your lantern reaches it, it lights up gold and then settles into its own colours, and it stays lit for good. Green is a way out, blue a bell-shrine, and orange the way to your task, on the rim if it is far off.

Select opens the big one. The arrows slide it, A turns the corner map on or off, and B or Select closes it. The same switch is under Start, System. In the very biggest fights the corner map steps aside for a few seconds when the picture memory runs out.

## Building it

```sh
make -C gba           # game code only, when gba/build is already there
gba/bake.sh           # everything, from the browser game: drawings, maps, sound, then the cartridge
python3 gba/tools/check.py        # about two minutes: rules, saves, buttons, map, layouts, and a bot plays the act as each class
python3 gba/tools/check.py quick  # without the six full games
```

`bake.sh` lists what it needs at the top. The same sources give the same file, byte for byte.

**Bake from the older browser game.** The handheld wears the browser game's first look, ink and engraving, which holds up better at 240 by 160. The browser game has since become photographic, so check out commit `ea62727` in a folder of its own and bake there, with today's `gba/src` and `gba/tools`.

| | |
| --- | --- |
| `src/` | The game: `world.c` rules and creatures, `ui.c` screens, `chart.c` both maps, `video.c` drawing, `audio.c` mixing, `items.c`, `save.c` |
| `delta/` | The layouts for Delta, and what makes them |
| `bake/` | Draws and records the browser game for the handheld |
| `tools/pack*.py` | Turns that into tiles, sprites and 4-bit sound |
| `tools/emu.py`, `play.py`, `check.py` | A scripted emulator, a bot that plays, and the checks |

## Good to know

- It has been tested in two emulators, mGBA and Mednafen. Delta's core and Mednafen's both come from VisualBoyAdvance. In Delta on an iPhone the first version is known to play in the town and in the Barrowhole, with the full-screen layout; nobody has reported on the corner map or the upright layout yet.
- It will not start on a real Game Boy Advance. The console looks for Nintendo's logo in the header, and that is left blank on purpose. Emulators do not check it.
- Between 1 and 4 in 100 frames come late, nearly all in the biggest fights.

## Lettering

The large letters are Grenze Gotisch, and the layouts' other letters IM Fell English (both SIL Open Font License). The small ones are the X Window System's 10-point Times bitmap, with a wider space:

> Copyright 1984-1989, 1994 Adobe Systems Incorporated. Copyright 1988, 1994 Digital Equipment Corporation.
>
> Permission to use, copy, modify, distribute and sell this software and its documentation for any purpose and without fee is hereby granted, provided that the above copyright notices appear in all copies and that both those copyright notices and this permission notice appear in supporting documentation, and that the names of Adobe Systems and Digital Equipment Corporation not be used in advertising or publicity pertaining to distribution of the software without specific, written prior permission. Adobe Systems and Digital Equipment Corporation make no representations about the suitability of this software for any purpose. It is provided "as is" without express or implied warranty.
