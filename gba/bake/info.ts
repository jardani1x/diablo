import { HAND, build, frame, IX, IY } from './zones';
console.log(JSON.stringify(HAND.map(z => { const L = build(z.id); const cells: number[][] = []; for (let y = 0; y < L.h; y += 2) for (let x = 0; x < L.w; x += 2) if (!L.isSolid(x, y)) cells.push([(x - y) * IX, (x + y) * IY]); return { id: z.id, frame: frame(L), cells }; })));
