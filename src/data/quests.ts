/** Quests: what is asked, by whom, and what they say about it. Rewards are applied in sim/game.ts by `reward`. */
export type NpcId = 'ysolde' | 'dunstan' | 'agnes' | 'thimblerig' | 'maud' | 'pell';
export interface QuestDef {
  id: string;
  act: 1 | 2 | 3;
  name: string;
  zone: string;
  giver: NpcId;
  goal: string;
  count: number;
  unit?: string;
  main?: boolean;
  reward: string;
  offer: string[];
  remind: string;
  thanks: string[];
  after?: string;
}
export const QUESTS: QuestDef[] = [
  {
    id: 'warmground',
    act: 1,
    name: 'Warm Ground',
    zone: 'barrowhole',
    giver: 'pell',
    goal: 'Put everything in Wormsill Barrow back to sleep',
    count: 0,
    unit: 'still awake',
    reward: 'A skill point',
    offer: [
      'There\u2019s a barrow on the moor, Wormsill. Old. My master used to pat it every evening. Three pats, like you would a horse.',
      'It\u2019s warm now. The frost stops in a circle round it. Things that should be lying down are getting up in there. Would you put them back? All of them, please. If you leave one it tells the others.',
    ],
    remind: 'Wormsill\u2019s off the moor road. You\u2019ll know it. The road\u2019s white, and then it isn\u2019t.',
    thanks: [
      'It\u2019s cooler. I went and put my hand on it.',
      'He taught me something, before he left. How to stand so the ground can\u2019t get hold of you. I\u2019ll show you. It isn\u2019t much, but I\u2019ve only got the one thing.',
    ],
    after: 'It\u2019s warm again a bit, further down. I don\u2019t think it was ever the barrow.',
  },
  {
    id: 'silentbell',
    act: 1,
    name: 'The Silent Bell',
    zone: 'churchyard',
    giver: 'ysolde',
    goal: 'Ring the Dawn Bell, and be standing when it stops',
    count: 1,
    reward: 'A watchman, free of charge',
    offer: [
      'Saint Orison\u2019s has a bell that used to tell the sun when to get up. Nobody has rung it since. We were all a little afraid it might work.',
      'Ring it. It is loud, and they will come. Stand by it until it stops. I want whatever is under that churchyard to know somebody here is still keeping time.',
    ],
    remind: 'The Dawn Bell stands in Saint Orison\u2019s churchyard, past the moor. Ring it and hold your ground.',
    thanks: [
      'We heard it. Every one of us, in the street, in our nightshirts. Agnes cried and blamed the leeches.',
      'Nothing rose. I had not really thought it would. But Maud has found a volunteer who says that if you can stand there, so can they. Go and see her.',
    ],
    after: 'Some of them still stand in the street at that hour. I have stopped asking what for.',
  },
  {
    id: 'mothermarrow',
    act: 1,
    name: 'The First Pallbearer',
    zone: 'ossuary2',
    giver: 'ysolde',
    main: true,
    goal: 'Take the first Coffin Nail from Mother Marrow',
    count: 1,
    reward: 'Five attribute points and a relic',
    offer: [
      'Four people walked behind that coffin. Three carried it. Each took a nail from the lid for wages, and I am told each nail still has a little morning in it.',
      'The Abbess has the first. She sat with the dying, and told them they need not go before morning. Then there was no morning. She is under Saint Orison\u2019s, in the Ossuary, keeping her word. Be quick with her. She was kind.',
    ],
    remind: 'Mother Marrow is at the bottom of the Ossuary, under the churchyard. She will have company.',
    thanks: [
      'So this is what one looks like. Smaller than I thought. It is warm. It is so warm.',
      'Put it by the lamp. No, closer. There. Look at that, you can see the far wall. I had forgotten there was a far wall.',
    ],
    after: 'The far wall needs painting.',
  },
  {
    id: 'lampmoths',
    act: 2,
    name: 'Lampmoths',
    zone: 'weald',
    giver: 'agnes',
    goal: 'Burn the three moth cocoons in the Weald',
    count: 3,
    unit: 'cocoons',
    reward: 'You can carry one more of each phial',
    offer: [
      'Moths! Big as a door. They drink lamplight, the darlings, and there are three great cocoons of them in the Weald, and lamps are all we have.',
      'Burn the cocoons for me? I would go myself but Gerald has a stomach. Gerald is the large one, third jar. Do not tap the glass.',
    ],
    remind:
      'Three cocoons, somewhere under the trees in the Weeping Weald. They glow. Everything that wants eating glows.',
    thanks: [
      'Oh, well done. Gerald is thrilled. You can tell by the way he does nothing.',
      'I have sewn another loop on your belt. One more of the red and one more of the blue. Try not to need them. Do come back when you do.',
    ],
    after: 'I kept one of the moths. Do not tell Ysolde. She is called Beatrice.',
  },
  {
    id: 'tenebrae',
    act: 2,
    name: 'Tenebrae',
    zone: 'abbey1',
    giver: 'pell',
    goal: 'Snuff the five candles in the Drowned Abbey',
    count: 5,
    unit: 'candles',
    reward: '+10 to all resistances, always',
    offer: [
      'My master told me about a service they had in the abbey, for the worst day of the year. They light all the candles, and put them out one by one until it\u2019s dark, and then somebody makes a loud noise.',
      'It\u2019s so you\u2019ll know the dark won\u2019t hurt you. They lit them the day he buried it. They never put them out. They\u2019re still sat there waiting for the end. Would you finish it for them?',
    ],
    remind:
      'Five tall candles on the first floor of the Drowned Abbey. Something always comes when you put one out. That\u2019s the noise part.',
    thanks: [
      'Did you hear it? At the end? Everyone breathing out?',
      'He used to say it over me when I was small and couldn\u2019t sleep. I\u2019ll say it over you, if you don\u2019t mind bending down.',
    ],
    after: 'I slept right through. First time since.',
  },
  {
    id: 'cantorhollin',
    act: 2,
    name: 'The Second Pallbearer',
    zone: 'abbey2',
    giver: 'ysolde',
    main: true,
    goal: 'Take the second Coffin Nail from Cantor Hollin',
    count: 1,
    reward: 'A skill point',
    offer: [
      'The second was the Cantor. The finest voice in the county. He walked at the back and sang, so nobody would hear the wheels.',
      'He still sings. He has the whole abbey singing with him, up to their necks in the water. Nobody has asked what they are trying not to hear. Go and take his nail. If you find out, do not tell me what it says.',
    ],
    remind: 'Cantor Hollin is in the choir, on the lower floor of the Drowned Abbey, across the Sallowfen.',
    thanks: [
      'It has gone very quiet, over the fen. I keep stopping to listen.',
      'Three knocks. A pause. Three knocks. I thought it was the pipes. I have thought it was the pipes for twelve years. We do not have pipes.',
    ],
    after: 'I hum, now. When I am working. I do not care for that.',
  },
  {
    id: 'lostshift',
    act: 3,
    name: 'The Lost Shift',
    zone: 'shaft1',
    giver: 'maud',
    goal: 'Free the miners in the Shaft',
    count: 3,
    unit: 'cages',
    reward: 'Something Hallowed, by way of apology',
    offer: [
      'I sent eleven people down the Shaft to find out why it was bright. That was a lawful order and I signed it. I have the form.',
      'There are cages down there now, with people in them. If any of those people are mine I should like them back. If you could get a signature that would be ideal. I am joking. Please hurry.',
    ],
    remind:
      'Three cages, on the upper level of the Shaft, past the Spoil Heaps. They were alive when I last had a report.',
    thanks: [
      'Six. Six walked in on their own feet. I have counted twice. I do not usually get to count twice.',
      'We had a whip-round. Dunstan melted down the shift bell. It is the best thing he has ever made and he says if you scratch it he will know.',
    ],
    after: 'I have torn up the form. I did not know you were allowed to do that.',
  },
  {
    id: 'siraurel',
    act: 3,
    name: 'The Third Pallbearer',
    zone: 'shaft2',
    giver: 'ysolde',
    main: true,
    goal: 'Take the third Coffin Nail from Sir Aurel',
    count: 1,
    reward: 'Five attribute points',
    offer: [
      'Sir Aurel had the front. He was very handsome and he liked to be looked at, and you know, we did like to look at him.',
      'The coffin leaked on the way down. The others wiped their hands. He licked his. He is at the bottom of the Shaft now, and they say he cannot sit down, and he cannot close his eyes, and he has never been so beautiful. Take his nail.',
    ],
    remind: 'Sir Aurel stands at the bottom of the Shaft, in the Lower Gallery. You will not need a light.',
    thanks: [
      'That is three. That is all of them. I ought to feel something.',
      'You know where this goes. There is one more who walked behind that coffin. He did not carry it. He dug. Pell will want to talk to you first. Be gentle. That was a father, near enough.',
    ],
    after: 'The lamp hardly needs me, now. I find I still get up to check.',
  },
  {
    id: 'sexton',
    act: 3,
    name: 'The Fourth Mourner',
    zone: 'barrow2',
    giver: 'pell',
    main: true,
    goal: 'Find the Sexton at the bottom of the Sun\u2019s Barrow',
    count: 1,
    reward: 'The truth',
    offer: [
      'Everyone knows he buried it. He washed it first, nobody says that. He dug it a proper one, and he gave it three pats. He always did three.',
      'A month after, he stopped with the spade halfway up. He said, Pell, it\u2019s patting back. I said it was the pipes. He went down to settle it, and I never told anyone. So. I\u2019m telling you.',
    ],
    remind:
      'Down the Shaft and through the bottom of it. He\u2019ll be at the graveside. He\u2019ll have his hand on it.',
    thanks: [
      'Did he say anything?',
      'No. Don\u2019t tell me. Yes, tell me. No.',
      'He\u2019d have wanted you to have the spade.',
    ],
  },
  {
    id: 'buriedsun',
    act: 3,
    name: 'What Was Knocking',
    zone: 'barrow2',
    giver: 'ysolde',
    main: true,
    goal: 'Lay the Buried Sun to rest',
    count: 1,
    reward: 'A small dawn',
    offer: ['Warm ground wakes the dead. We knew that. We never thought to ask what the warmest thing down there was.'],
    remind: 'It is awake. Finish it, or it will come up, and it will not come up as what it was.',
    thanks: [
      'What is that in your hands? It is so small.',
      'It is young, that is all. It will want feeding, and quiet, and a very long time. Give it here. Mind its head.',
      'Look. Look at the roofs. I had forgotten they were red.',
    ],
    after: 'It sleeps a good deal. They do, at that age.',
  },
];
export const QUEST = Object.fromEntries(QUESTS.map(q => [q.id, q])) as Record<string, QuestDef>;
/** A quest is offered once this one is finished. */
export const QUEST_NEEDS: Record<string, string | undefined> = {
  mothermarrow: undefined,
  lampmoths: 'mothermarrow',
  tenebrae: 'mothermarrow',
  cantorhollin: 'mothermarrow',
  lostshift: 'cantorhollin',
  siraurel: 'cantorhollin',
  sexton: 'siraurel',
  buriedsun: 'sexton',
};

export interface NpcDef {
  id: NpcId;
  name: string;
  role: string;
  trade?: 'smith' | 'leech' | 'gamble' | 'watch' | 'pit';
  tradeLabel?: string;
  first: string[];
  greet: string[];
  gossip: [string | null, string][];
  model: string;
}
/** Gossip lines are [quest that must be finished, or null, line]; later lines replace nothing, they join the pool. */
export const NPCS: Record<NpcId, NpcDef> = {
  ysolde: {
    id: 'ysolde',
    name: 'Ysolde Wick',
    role: 'Lamplighter',
    model: 'npc_ysolde',
    first: [
      'You came in off the road. Nobody comes in off the road.',
      'This is Lanthorn. That is the lamp. It is the last one, so please do not lean on it. It burns tallow, lamp oil, and roughly one poem a week, and I am nearly out of all three.',
      'You have seen the sky. I will not insult you by describing it. Somebody buried the sun. It is still warm, and the dead will not lie down in warm ground. If you can use what you are carrying, I have work. Ask Pell first. That is the child with the spade. It is nearer.',
    ],
    greet: [
      'Mind the lamp.',
      'You are letting the dark in.',
      'Still with us. Good.',
      'Wipe your feet. I know. Wipe them anyway.',
      'There you are. I had a candle out for you.',
    ],
    gossip: [
      [null, 'I used to light sixty-one lamps, dusk to dawn. Then it was all dusk. One is easier to keep an eye on.'],
      [
        null,
        'The Order of Hours held that the sun was a sort of animal, and could be trained. The Church held that it was a sort of angel, and could not. I held the ladder.',
      ],
      [
        null,
        'When the bishop came to look at it, lying there on the moor, he took his hat off. I thought: well, that is that, then.',
      ],
      ['mothermarrow', 'The Abbess taught me my letters. I keep thinking I ought to write to someone about her.'],
      ['cantorhollin', 'It was the singing I minded least. I did not know that until it stopped.'],
      ['siraurel', 'I danced with Sir Aurel once. He watched himself in the window over my shoulder.'],
      ['buriedsun', 'Agnes wants to call it Gerald. I have said no. I will go on saying no.'],
    ],
  },
  dunstan: {
    id: 'dunstan',
    name: 'Dunstan Bell',
    role: 'Bellfounder',
    trade: 'smith',
    tradeLabel: 'See his work',
    model: 'npc_dunstan',
    first: [
      'EH? Oh. Sorry. Forty years in a belfry, you lose the quiet end of things.',
      'I cast bells. Nobody wants bells. Wrong sort of attention. So I melt them down and make them into something with an edge. They still ring, a bit, if you hit something hard. I\u2019ve decided to call that a feature.',
    ],
    greet: [
      'Speak up.',
      'WHAT? Oh, it\u2019s you.',
      'Don\u2019t touch that, it\u2019s hot. That one\u2019s hot too.',
      'Come to buy, or come to shout?',
      'Hold this. No, the other end.',
    ],
    gossip: [
      [
        null,
        'Saint Orison\u2019s dawn bell, now that\u2019s my grandfather\u2019s. Four tons. Crack in the lip you could lose a cat in. Best note in the county.',
      ],
      [
        null,
        'People bring me relics. Bits of saints. I can set them in a socket, if you\u2019ve a socket. Order matters, they say. Like bell changes. Get it right and the thing sort of speaks. I wouldn\u2019t know. I can\u2019t hear it.',
      ],
      [null, 'Three the same, I can melt into one better. Works for relics. Doesn\u2019t work for apprentices.'],
      ['silentbell', 'I HEARD THAT ONE.'],
      [
        'mothermarrow',
        'That nail you brought up. I held it. Forty years I\u2019ve worked metal and I couldn\u2019t tell you what it is. It hummed. I heard it hum. I haven\u2019t heard anything hum since I was thirty.',
      ],
      ['cantorhollin', 'What knocking?'],
    ],
  },
  agnes: {
    id: 'agnes',
    name: 'Sister Agnes',
    role: 'Leech',
    trade: 'leech',
    tradeLabel: 'Fill the phials',
    model: 'npc_agnes',
    first: [
      'Hello! You are bleeding. Not to worry. Some of my best friends are fond of it.',
      'I am Agnes. These are Gerald, Hildegard, Small Thomas, and the Bishop. They have cured more people than I have and they never send a bill. Red is for blood, blue is for the other thing. Come back whenever you are leaking.',
    ],
    greet: [
      'Sit down before you fall down.',
      'Oh dear. Oh, that is a good one. Hold still.',
      'The Bishop has been asking after you.',
      'Is that yours or theirs?',
      'Tongue out. Lovely. Put it away.',
    ],
    gossip: [
      [
        null,
        'They do not feel the cold, leeches. Or the dark. Or the end of the world. There is a sermon in that, but I have never found the second half.',
      ],
      [
        null,
        'I was a nun at the abbey, over the fen. I left before the water came up. I left because of the singing, if I am honest. It was very good. It was too good. Nobody was stopping to breathe.',
      ],
      [
        null,
        'People ask me if I am worried. I say: the ground is warm, the dead walk, and Hildegard has had nineteen babies. It is all growth.',
      ],
      [
        'mothermarrow',
        'She did sit with them, you know. All night, every night. I took the broth down, Thursdays. I made it again this week.',
      ],
      ['cantorhollin', 'I knew every one of those voices. Do not tell me you are sorry. Tell me it was quick.'],
      ['buriedsun', 'It had a little drink of milk this morning! It boiled the milk. But it had a drink.'],
    ],
  },
  thimblerig: {
    id: 'thimblerig',
    name: 'Mister Thimblerig',
    role: 'Curiosities',
    trade: 'gamble',
    tradeLabel: 'Try your luck',
    model: 'npc_thimblerig',
    first: [
      'Ah! A customer. With hands! And, one presumes, pockets.',
      'Thimblerig. Curiosities, antiquities, items of a formerly buried nature. I sell them sight unseen, not even by me, and I never lie about what is in the bag, because I do not know. That is what makes it sport.',
    ],
    greet: [
      'Feeling lucky? You look lucky. It is a look you have.',
      'Every bag a winner. Some of the winners are socks.',
      'No refunds, no receipts, no eye contact.',
      'I have something here that fell off a hearse.',
      'My friend! My dear friend. What was your name.',
    ],
    gossip: [
      [
        null,
        'I sold the Sexton a rope once. For the lowering, he said. It came back the next day, neatly coiled. It was scorched the whole way up.',
      ],
      [
        null,
        'People will tell you I rob graves. I have never robbed a grave. I have, on occasion, visited one with a view to inheriting.',
      ],
      [
        null,
        'There were six of us in the Guild. The Tailor went first. The rest of us were measured, you see, and only he knew what for.',
      ],
      ['mothermarrow', 'You left the skulls? All forty thousand? No, no. I am not upset. I am just going to sit down.'],
      ['siraurel', 'And you did not think to bring so much as a finger of him. Solid gold. I shall be brave about it.'],
      [
        'buriedsun',
        'What would you say the going rate is? For a small sun, second-hand? I am asking for a friend. I am the friend.',
      ],
    ],
  },
  maud: {
    id: 'maud',
    name: 'Maud Harrow',
    role: 'Captain of the Watch',
    trade: 'watch',
    tradeLabel: 'Hire a watchman',
    model: 'npc_maud',
    first: [
      'Halt. Name, business, and are you dead. I have to ask. It is on the form.',
      'Captain Harrow. I have nine watch, four pikes and one gate, and I am not losing any of them. If you want somebody at your back, prove to me you can keep somebody alive. Start with yourself.',
    ],
    greet: [
      'Sign in. Sign out. It is not complicated.',
      'Gate opens. Gate shuts. Do not be between the two.',
      'Report.',
      'You are late. I had you down as dead at the half hour.',
      'If it moans, it does not come in. That includes you.',
    ],
    gossip: [
      [
        null,
        'My brother dug his own grave to save the fee. John. He is on the moor. If you see him up and about, do me the kindness.',
      ],
      [null, 'I keep the hours. Somebody has to. It is ten past four in the afternoon. You would never know.'],
      [null, 'I took this post for the quiet. Rural parish, I thought. Lost sheep.'],
      ['silentbell', 'The volunteer is a good one. I trained them myself. Bring them back or bring back the pike.'],
      [
        'lostshift',
        'They will not talk about what they saw. One of them hums. I have put her on days. I realise what I just said.',
      ],
      ['buriedsun', 'I have had to add a column to the ledger. It says Dawn. I have written: brief.'],
    ],
  },
  pell: {
    id: 'pell',
    name: 'Pell',
    role: 'The Sexton\u2019s apprentice',
    model: 'npc_pell',
    trade: 'pit',
    tradeLabel: 'Ask to begin again',
    first: [
      'Sorry. I\u2019m nearly done. It\u2019s only a practice one.',
      'I\u2019m Pell. I was learning to be a gravedigger. Then he went down the big one and there was nobody to tell me when I\u2019d finished learning. So I dig this one, and then I fill it in. It\u2019s quite a good one now. Do you want to see the corners?',
    ],
    greet: [
      'Mind the edge.',
      'You\u2019ve got grave dirt on you. It suits you.',
      'I\u2019ve got the corners nearly square.',
      'Is it still dark out there? I always ask. Just in case.',
      'Hello. I saved you a biscuit. It\u2019s quite old.',
    ],
    gossip: [
      [
        null,
        'He said you dig it six foot down, not for the smell, or the dogs. You dig it six foot so they know you went to some trouble.',
      ],
      [
        null,
        'If you fall, out there, we do dig you one. I do the stones. You can go and get your things back out of it. It\u2019s only polite.',
      ],
      [
        null,
        'Everyone in Lanthorn gets a coffin when they\u2019re born. You keep your blankets in it, mostly. Yours is over by the lamp. I did the hinges.',
      ],
      [
        'mothermarrow',
        'She let me sit in the ossuary when it was hot. She knew all their names. I\u2019m having to look them up.',
      ],
      [
        'cantorhollin',
        'He used to stop with the spade halfway up. My master. Just stand there. I thought he was praying.',
      ],
      ['siraurel', 'I\u2019m not cross with him. I just think he could have said goodbye. Or taken a coat.'],
      [
        'buriedsun',
        'There\u2019s still a hole, you know. Under where it was. I dropped a stone down and I never heard it land. I think it just goes on.',
      ],
    ],
  },
};

export const INTRO: string[] = [
  'The sun fell on a Tuesday.',
  'It came down beyond the moor, quite slowly, and it lay there. The bishop was sent for. There was some discussion as to whether such a thing could die.',
  'While they discussed it, the Sexton of Saint Orison\u2019s fetched his spade.',
  'He dug for nine days. Three people helped him carry it. He filled in the hole, and patted it flat, and went home, and it has been night for twelve years.',
  'That would have been the end of it. But the sun is still warm. And nothing in warm ground sleeps soundly.',
];
/** `mid` is said during the fight, one line each time the scene in it comes round (sim/scenes.ts). */
export const BOSS_LINES: Record<string, { name: string; wake: string[]; mid?: string[]; die: string[] }> = {
  mothermarrow: {
    name: 'Mother Marrow',
    wake: ['Hush. They are only waiting for morning.', 'I said they need not go before it.'],
    die: ['Oh. Is it morning?'],
  },
  cantorhollin: {
    name: 'Cantor Hollin',
    wake: ['From the top. And nobody. Listen. To the floor.'],
    mid: ['Louder.'],
    die: ['There. That is it. Look at the lamps.'],
  },
  siraurel: {
    name: 'Sir Aurel',
    wake: ['Look at me. Everyone does. I cannot stop.'],
    die: ['I only drank what was spilled.'],
  },
  sexton: {
    name: 'The Sexton',
    mid: ['Lie still.', 'Lie still. I\u2019m here.'],
    wake: [
      'Mind the edge. People fall in.',
      'You\u2019ve brought the nails. I wish you hadn\u2019t brought the nails.',
    ],
    die: ['I did it properly. I did the corners.', 'Don\u2019t open it. Don\u2019t open it. It isn\u2019t\u2014'],
  },
  buriedsun: { name: 'The Buried Sun', wake: ['KNOCK. KNOCK. KNOCK.'], die: ['\u2026'] },
};
export const EPILOGUE: string[] = [
  'There is not much left of it. A coal, about the size of an egg. It is warm, and it is breathing.',
  'You carry it up through the Barrow, and up the Shaft, and across the heaps and the fen and the moor, inside your coat. Nothing gets up. Nothing even turns over.',
  'In Lanthorn they put it in the lamp. For a few minutes that night there is a dawn. It is small, and a little lopsided, and it only reaches as far as the wall.',
  'Then it yawns, and it is dark again.',
  'It will need time. It will need quiet. And under the place where it was buried, the hole goes on down.',
];
export const EPITAPH_BITS = {
  did: [
    'met',
    'was introduced to',
    'did not see',
    'disagreed with',
    'underestimated',
    'stopped to admire',
    'argued with',
    'stood too close to',
  ],
  end: [
    'It was brief.',
    'Briefly.',
    'The boots were good.',
    'We had such hopes.',
    'As foretold.',
    'Again.',
    'Twice, if we are honest.',
    'Mourned by several.',
    'Sorely missed on Tuesdays.',
    'It was not the pipes.',
    'Please do not lean on the stone.',
    'Went first.',
  ],
};
