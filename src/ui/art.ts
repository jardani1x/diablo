import type { Item } from '../sim/loot';
import { BASES } from '../data/items';
import { itemKey } from '../render/drops';
import sealMap from './seal.json';
import itemMap from './items.json';
import faceMap from './faces.json';
import { h } from './dom';

const CELL = 64;
const url = (f: string) => `url("${new URL('ui/' + f, document.baseURI).href}")`;
/** Image addresses are handed to the stylesheet as variables, so the page works from any folder. */
export function installArt() {
  const s = document.documentElement.style;
  for (const n of [
    'seal',
    'items',
    'faces',
    'shelf',
    'bell_shut',
    'bell_open',
    'orb_life',
    'orb_mana',
    'sill',
    'dais',
    'seat_life',
    'seat_mana',
    'slot',
    'cluster',
    'coin',
    'stick',
    'stick_knob',
    'plaque',
    'bezel',
    'frame',
    'rule',
    'close',
    'key',
    'vellum',
    'title',
  ])
    s.setProperty('--' + (n === 'dais' ? 'dais-pic' : n), url(n + '.webp'));
  for (const n of ['hand', 'sword', 'spade', 'talk']) s.setProperty('--cur-' + n, `${url(`cur_${n}.png`)} 2 2`);
  s.setProperty('--handimg', url('cur_hand.png'));
}

type Box = [number, number, number, number];
const items = itemMap as unknown as { map: Record<string, Box>; w: number; h: number };
const faces = faceMap as unknown as { map: Record<string, Box>; w: number; h: number };
const glasses = sealMap as unknown as {
  map: Record<string, [number, number]>;
  w: number;
  h: number;
  cw: number;
  ch: number;
};

function sprite(kind: string, b: Box, W: number, H: number, k: number, cls: string) {
  const e = h('i.' + cls);
  e.style.cssText = `width:${b[2] * k}px;height:${b[3] * k}px;background-image:var(--${kind});background-size:${W * k}px ${H * k}px;background-position:${-b[0] * k}px ${-b[1] * k}px`;
  return e;
}

export const dims = (it: Item) => {
  const b = BASES[it.fam];
  return { w: b.w, h: b.h };
};
export function itemArt(key: string, cell: number) {
  const b = items.map[key] ?? items.map.gold;
  return sprite('items', b, items.w, items.h, cell / CELL, 'art');
}
export const artOf = (it: Item, cell: number) => itemArt(itemKey(it), cell);
/** The same sprite scaled to fit a box, for slots and lists. */
export function artFit(key: string, bw: number, bh: number, max = 1) {
  const b = items.map[key] ?? items.map.gold;
  return sprite('items', b, items.w, items.h, Math.min(bw / b[2], bh / b[3], max), 'art');
}
export function face(key: string, height: number) {
  const b = faces.map[key] ?? faces.map.npc_pell;
  return sprite('faces', b, faces.w, faces.h, height / b[3], 'face');
}
/** The plain blow looks like whatever it is struck with. */
export const iconOf = (s: { id: string; icon: string }, kind?: string) =>
  s.id !== 'strike'
    ? s.icon
    : kind === 'bow'
      ? 'strike_bow'
      : kind === 'wand' || kind === 'staff'
        ? 'strike_wand'
        : kind === 'claw'
          ? 'rend'
          : s.icon;
export const hasGlass = (id: string) => id in glasses.map;
/** One struck seal. Sized by its width; the arch or roundel shape comes from the class. */
export function glass(id: string, width: number, cls = '') {
  const e = h('i.glass' + (cls ? '.' + cls : ''));
  setGlass(e, id, width);
  return e;
}
export function setGlass(e: HTMLElement, id: string, width: number, square = e.classList.contains('round')) {
  const m = glasses.map[id] ?? glasses.map.strike;
  const k = width / glasses.cw;
  const hgt = square ? width : glasses.ch * k;
  const dy = square ? ((glasses.ch - glasses.cw) / 2) * k : 0;
  e.style.cssText = `width:${width}px;height:${hgt}px;background-size:${glasses.w * k}px ${glasses.h * k}px;background-position:${-m[0] * k}px ${-m[1] * k - dy}px`;
}
