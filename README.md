# Velnias

**Play it: <https://jardani1x.github.io/diablo/>**

*Someone has buried the sun. Dig.*

A gothic action role-playing game that runs in a browser. Twelve years ago a gravedigger buried the sun, and warm ground does not let the dead sleep. You carry a lantern out of the last lit town and go down to see what is knocking.

It is an original game in the tradition of the dark action RPGs of the late nineties. The world, story, characters, art, music and code were made for it. (*Velnias* is the devil of Lithuanian folk tales. The game was called Sungrave until Version 5.)

## What is in it

- **Six classes**, each with fifteen skills in three trees and one rule nobody else has: Amazon, Sorcerer, Barbarian, Paladin, Druid and Assassin.
- **Three acts** across fifteen places, five bosses, ten quests and an ending. After that come two harder Nights, a dungeon with no bottom, a place worse than it should be every hour, and one that is on no map.
- **People that look like people**: heroes, townsfolk and the walking dead have real anatomy, tailored cloth and armour.
- **Loot**: magic, rare, set, unique and crafted items, sockets, relics, hidden litanies made by setting relics in the right order, keepsakes that work from the bag, and a box that turns things into other things. It comes to you: what you walk past goes into the bag.
- **Light** as part of the fight: what your lantern does not reach, you do not see.
- Maps that are different every time.
- Mouse and keyboard, touch, or gamepad.
- **Photographed surfaces**: ground, stone, wood, bark, cloth, fur and skin are modelled and photographed in [Blender](https://www.blender.org), and so are the trees, rocks and walls, the portraits and the title picture.
- **Portable**: it installs to a phone's home screen or a computer, and plays without a network.
- **Accounts, if you want them**: sign in with Google, Apple or a code by email, and your heroes follow you from phone to computer. Playing without one works just as well.

## Playing it from the source

Needs Node 22 or newer.

```sh
npm install
npm run dev       # play it at the address it prints
npm run build     # a finished copy in dist/, which any web server can host
tools/pages.sh    # the same for GitHub Pages, on its own branch; --push makes it public
```

It must be served; opening `index.html` straight from disk will not work. The browser needs WebGL 2.

## Putting it online

Any host for plain files will do. [docs/ONLINE.md](docs/ONLINE.md) goes through it step by step: the Supabase project, Google, the email code, Apple, and what to check afterwards.

## On a phone, as a Game Boy Advance game

[`gba/velnias.gba`](gba/velnias.gba) is a separate, smaller Velnias for Game Boy Advance emulators such as Delta on the iPhone: all six classes, four skills each, and the first act up to Mother Marrow. How to load it, play it and build it is in [gba/README.md](gba/README.md).

## Controls

| Mouse and keyboard | |
| --- | --- |
| Left button | Walk, strike, talk, pick up |
| Right button, 1 to 4 | Skills |
| W A S D | Walk |
| Space | Step aside; nothing can touch you while you do |
| Q, E | Red and blue phials |
| R | Let the Dawn out, when the sun on the bar is full |
| T | A door home |
| Shift | Stand still and strike |
| I, C, K, J, M | Bag, character, skills, journal, map |
| Tab | The map, laid over the world |
| U, H | The Sexton's Box, the watchman's gear |
| Z | Run or walk |
| Alt | Show everything on the ground |

Touch and gamepad controls are explained in the game as they come up. Options has plainer lettering, softer light and no shaking.

Without an account, characters are kept in the browser they were made in. Your heroes, on the title page, has Copy out to keep one as text, and Bring someone in to take it in again elsewhere.

## Checking it

```sh
npm run typecheck
npm test
npx tsx tools/bot/balance.ts all 21                # bots play the campaign with every build
node tools/qa/game.mjs <script.mjs> [folder] [WxH] # drives the real page (needs Playwright and npm run dev)
npm run build && node tools/qa/offline.mjs         # installs it, cuts the network, plays, then brings a newer version
```

The accounts have checks of their own, against the real server software: see the end of [docs/ONLINE.md](docs/ONLINE.md).

## Reading on

- [Architecture](docs/ARCHITECTURE.md): how the code is laid out, and why
- [Putting it online, with accounts](docs/ONLINE.md)
- [Design](docs/GDD.md): the world, the classes, the rules
- [Iterations](docs/ITERATIONS.md): rounds of criticism, what changed, and what is still not known
- [The handheld version](gba/README.md), and [its own three rounds](gba/ITERATIONS.md)

## Made with

[three.js](https://threejs.org) (MIT) draws it, [Blender](https://www.blender.org) and its Cycles renderer made the pictures, and [Supabase](https://supabase.com) keeps the accounts. The bodies, faces and hair under the armour come from [MakeHuman](http://www.makehumancommunity.org), whose art is released as CC0. The lettering is Grenze Gotisch and IM Fell English (SIL Open Font License), by way of Fontsource. Everything else, from the monsters to the music, is generated by code in this repository.
