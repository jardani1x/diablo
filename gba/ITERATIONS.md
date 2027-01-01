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

## The map and the upright layout

A map that slides under you and lights up where you have been, and a controller for a phone held upright. The same three rounds.

| Round | Weakness | What changed |
| --- | --- | --- |
| One: does it read? | The first layout was lit like noon, so its glow meant nothing | A cold moon at a third of the strength, and the A button as the warm light |
| | The stone had a woven pattern | Round lumps in place of a grid |
| | Light from the cracks lay on top of the cross and the plates | What is put on the stone now covers what shines through it |
| | The see-through map washed out over the bright town | Solid there, see-through everywhere else |
| Two: is it kept? | "Hold for dawn" could not be read; wear had eaten a letter of "night" | Gold leaf in the letters, worn thinner only where it does no harm |
| | The iron cross was the same grey as the slab | Darker iron in a darker well |
| | The map was put away four times in a short walk through the Ossuary | The longest-dead bodies make room first. On screen 93 to 99% of the time over twelve full games |
| | New ground had finished glowing before the map slid in | It waits until the map can be seen |
| Three: is it sound? | Another program complained about the layout's drawing: two words had run together in the file | Put right, then opened without complaint in Poppler, MuPDF and pypdf |
| | A finger on the left edge of A counted as B or R | The areas follow the drawing. A test holds them apart |
| | One bot never got home and another check failed | Not the game: the bot chased creatures through doors, and froze when it began in a doorway. It is taught both, and the checks are as strict as before |

The map costs little: 1.8 to 3.6% of frames came late, against 1.7 to 3.2% before, and two runs of the same class can differ by more than that. A save made by the last version opens in this one. The map was also looked at in Mednafen.

### After a report from a phone: no map

The photograph showed the first cartridge: the Amazon's teal matches that version's colours within 4 steps of 255, and the later ones by 21 to 96. Delta had kept the old game beside the new one under the same name. Looking into it turned up three things to put right.

| Weakness | What changed |
| --- | --- |
| Nothing said which version was being played | The title screen does |
| The map was never drawn just after a late frame, so a machine that ran every frame late would never have shown it: 0 frames of 900 | It waits for five late frames at most. 769 of 900 in the same test, which is now one of the checks |
| In the full-screen layout the Start button lay on top of the map | Start is beside Select. A check keeps the corner clear |

## Known limits

- No person has played it through. The bots do not get bored, lost or tired, and they do not misread anything.
- In Delta on a phone only the first version has been seen, in the town and the Barrowhole. The sideways layouts were checked against Delta's own standard layout file, and all three were drawn over captures of the game. Nobody has reported on the upright one from a phone yet.
- The corner map covers a piece of the picture. A creature under it is dimmed on the moor and below ground.
- Nobody has listened to it. Levels, clipping and sameness between two emulators were measured.
- The biggest fights on the moor and in the churchyard drop the most frames.
