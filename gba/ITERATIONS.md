# The handheld version: three rounds of critique

The first version ran from the title to the ending. Each round below looked for what was wrong with it, from a different side, by measuring or by watching bots play. A fourth look, just before delivery, found more.

## Round one: can the machine keep up, and can you read it?

| Weakness | Evidence | What changed |
| --- | --- | --- |
| A third of all frames came late in fights | 752 missed against about 2270 drawn | Only creatures nearby are thought about, sight and path-finding are spread over time, sound decoding uses tables. Now 1 to 4 in 100 over a whole game |
| Wide rings on the ground lost pieces | Two at once need more than the console can draw on one line | Smaller pieces wherever they fit, and rings are counted before they are drawn |
| Warnings hid the ground they were warning about | Captures of every attack | A rim with teeth and a second ring that closes in, so you can see where and when |
| Level-ups and loot covered the fight | Captures of fights | In a fight they are one line at the top |

## Round two: is it fair?

| Weakness | Evidence | What changed |
| --- | --- | --- |
| Doors pulled people back the way they came | Bots went in and out for minutes | A door needs the D-pad held beside it, for longer in a fight or just after arriving |
| Creatures struck during the arrival | Reading the first two seconds after a door | Nothing notices you for 100 ticks |
| The last quest item could be walked past, and then nothing pointed to it | A bot stood in the last room for good | It drifts to you, and the arrow points at it |
| Mother Marrow outlasted most heroes | Deaths per class | Less life, and softer blows, than in the browser game |

## Round three: does it work with thumbs on glass?

| Weakness | Evidence | What changed |
| --- | --- | --- |
| Pressing L in mid-swing did nothing | An Amazon died 24 times in the last area with phials unused | A press is kept until the swing ends. 30 presses across a swing: none lost |
| L and R together is awkward on a touch screen | Two thumbs are already busy | Holding L calls the dawn. Together still works |
| Four notices and 865 of 40,560 possible item names were wider than their strip | Measured with the game's own letter widths | Shorter notices; a name too long there loses its "of ..." |
| Two skills did not say how long they last | Reading every skill page | They say so |

## Afterwards

Repeating the last check in the second emulator, with someone who only stands and holds A, turned up two more.

- **The first fight was too big.** Four packs, 26 creatures, stood close enough to the first gate to arrive together. Newcomers who never drink died in 5 of 24 runs, all within 13 seconds. The packs are now four each, and blows are softer for the first two levels. The same 24 runs: none. The first version of this test counted walking through a door as dying, so it was run on the old cartridge as well, to be sure that it still catches the real ones.
- **A tap during a page redraw could be lost**, if it came within two frames of the last. Presses are now noted at every frame.

## Known limits

- No person has played it through. The bots do not get bored, lost or tired, and they do not misread anything.
- In Delta on a phone it has only been seen in the town so far. The sideways layouts were checked against Delta's own standard layout file, and drawn over captures of the game; they have not been tried on a phone.
- Nobody has listened to it. Levels, clipping and sameness between two emulators were measured.
- The biggest fights on the moor and in the churchyard drop the most frames.
