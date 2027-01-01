import type { Settings } from '../save';

/** Everything a key can do. `code` is where it has always been; the player may move it (Settings.keys). `also` stays put. */
export interface KeyAct {
  id: string;
  name: string;
  code: string;
  also?: string[];
  group: 'Walking' | 'Fighting' | 'Pages';
}
export const KEYS: KeyAct[] = [
  { id: 'up', name: 'Walk up', code: 'KeyW', also: ['ArrowUp'], group: 'Walking' },
  { id: 'left', name: 'Walk left', code: 'KeyA', also: ['ArrowLeft'], group: 'Walking' },
  { id: 'down', name: 'Walk down', code: 'KeyS', also: ['ArrowDown'], group: 'Walking' },
  { id: 'right', name: 'Walk right', code: 'KeyD', also: ['ArrowRight'], group: 'Walking' },
  { id: 'run', name: 'Walk or run', code: 'KeyZ', group: 'Walking' },
  { id: 'skill2', name: 'Third skill', code: 'Digit1', also: ['Numpad1'], group: 'Fighting' },
  { id: 'skill3', name: 'Fourth skill', code: 'Digit2', also: ['Numpad2'], group: 'Fighting' },
  { id: 'skill4', name: 'Fifth skill', code: 'Digit3', also: ['Numpad3'], group: 'Fighting' },
  { id: 'skill5', name: 'Sixth skill', code: 'Digit4', also: ['Numpad4'], group: 'Fighting' },
  { id: 'dodge', name: 'Sidestep', code: 'Space', group: 'Fighting' },
  { id: 'red', name: 'Drink a red phial', code: 'KeyQ', group: 'Fighting' },
  { id: 'blue', name: 'Drink a blue phial', code: 'KeyE', group: 'Fighting' },
  { id: 'dawn', name: 'Let the Dawn out', code: 'KeyR', group: 'Fighting' },
  { id: 'swap', name: 'Swap weapons', code: 'KeyX', group: 'Fighting' },
  { id: 'hands', name: 'Change what is in your hands', code: 'KeyV', group: 'Fighting' },
  { id: 'interact', name: 'Use what is nearest', code: 'KeyF', group: 'Fighting' },
  { id: 'portal', name: 'Homeward Bell', code: 'KeyT', group: 'Fighting' },
  { id: 'labels', name: 'Show every name on the ground', code: 'AltLeft', also: ['AltRight'], group: 'Fighting' },
  { id: 'detail', name: 'All of a comparison, or the short of it', code: 'KeyY', group: 'Pages' },
  { id: 'inv', name: 'Belongings', code: 'KeyI', also: ['KeyB'], group: 'Pages' },
  { id: 'char', name: 'Character', code: 'KeyC', group: 'Pages' },
  { id: 'skill', name: 'Skills', code: 'KeyK', group: 'Pages' },
  { id: 'journal', name: 'Journal', code: 'KeyJ', group: 'Pages' },
  { id: 'map', name: 'Map', code: 'KeyM', group: 'Pages' },
  { id: 'overlay', name: 'Map over the ground', code: 'Tab', group: 'Pages' },
  { id: 'box', name: "Sexton's Box", code: 'KeyU', group: 'Pages' },
  { id: 'mate', name: 'Watchman', code: 'KeyH', group: 'Pages' },
  { id: 'options', name: 'Options', code: 'KeyO', group: 'Pages' },
];
const ACT: Record<string, KeyAct | undefined> = Object.fromEntries(KEYS.map(k => [k.id, k]));
type Set_ = Pick<Settings, 'keys'>;

/** The key that does this now. */
export const codeOf = (s: Set_, id: string): string => s.keys[id] ?? ACT[id]?.code ?? '';
/** What a key does now. One that was moved somewhere counts before one that has always been there, and that before a second key for the same thing. */
export function actOf(s: Set_, code: string): string | null {
  if (!code) return null;
  return (
    (
      KEYS.find(k => s.keys[k.id] === code) ??
      KEYS.find(k => !s.keys[k.id] && k.code === code) ??
      KEYS.find(k => k.also?.includes(code))
    )?.id ?? null
  );
}

/** Keys the game or the browser needs for itself, and why. */
export function whyNot(code: string): string | null {
  if (code === 'Escape') return 'Esc closes things, and always will';
  if (/^(Shift|Control|Meta|OS)/.test(code))
    return code.startsWith('Shift') ? 'Shift is for standing still' : 'That one belongs to the computer';
  if (code === 'Enter' || code === 'NumpadEnter') return 'Enter presses whatever is picked out on a page';
  if (/^(F5|F11|F12|PrintScreen|ContextMenu|Power|Sleep|WakeUp|Browser|Audio|Media|Launch)/.test(code))
    return 'That one belongs to the browser';
  // old keyboards and some layouts send nothing to go by
  if (!/^\w{1,24}$/.test(code) || code === 'Unidentified') return 'The game cannot tell that key from the others';
  return null;
}
export interface Clash {
  id: string;
  name: string;
  /** Only its second key, so it can spare it. */
  spare: boolean;
}
/** Who has the key already, if it is not this one's own. */
export function clash(s: Set_, id: string, code: string): Clash | null {
  const o = actOf(s, code);
  return !o || o === id ? null : { id: o, name: ACT[o]!.name, spare: codeOf(s, o) !== code };
}
/** The keys after moving one. If somebody had it, the two change places. A key that ends up where it always was is left out. */
export function moveKey(s: Set_, id: string, code: string): Record<string, string> {
  if (!ACT[id] || whyNot(code)) return { ...s.keys };
  const o = clash(s, id, code),
    was = codeOf(s, id),
    k = { ...s.keys, [id]: code };
  if (o && !o.spare) k[o.id] = was;
  return tidyKeys(k);
}
/** What was stored, without anything that no longer makes sense: unknown names, keys that may not be moved to, two things on one key. */
export function tidyKeys(keys: Record<string, string>): Record<string, string> {
  const k: Record<string, string> = {};
  for (const a of KEYS) {
    const c = keys[a.id];
    if (typeof c === 'string' && c !== a.code && !whyNot(c) && !Object.values(k).includes(c)) k[a.id] = c;
  }
  // something moved on to a key whose owner is still there: the owner stays, and what was moved goes home. That can free or take another, so go round again
  for (let again = true; again;) {
    again = false;
    for (const a of KEYS)
      if (k[a.id] && KEYS.some(b => b !== a && !k[b.id] && b.code === k[a.id])) {
        delete k[a.id];
        again = true;
      }
  }
  return k;
}

const NAMES: Record<string, string> = {
  Space: 'Space',
  Tab: 'Tab',
  Escape: 'Esc',
  AltLeft: 'Alt',
  AltRight: 'Alt',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl',
  Enter: 'Enter',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  IntlBackslash: '<',
  CapsLock: 'Caps',
  Backspace: 'Back',
  Delete: 'Del',
  Insert: 'Ins',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  ArrowUp: '\u2191',
  ArrowDown: '\u2193',
  ArrowLeft: '\u2190',
  ArrowRight: '\u2192',
};
/** What this keyboard has printed on its keys, where the browser will say. On a French one the key called KeyQ says A. */
const PRINTED = new Map<string, string>();
/** A key was pressed, and gave its name away. */
export function learn(code: string, key: string): boolean {
  if (
    !/^(Key[A-Z]|Semicolon|Quote|Comma|Period|Slash|Minus|Equal|Backquote|Bracket(Left|Right)|Backslash|IntlBackslash)$/.test(
      code,
    ) ||
    key.length !== 1 ||
    key === ' '
  )
    return false;
  const k = key.toUpperCase();
  if (k.length !== 1 || PRINTED.get(code) === k || (!PRINTED.has(code) && k === label(code))) return false;
  PRINTED.set(code, k);
  return true;
}
/** What is printed on it. */
export const label = (code: string) =>
  PRINTED.get(code) ?? NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
/** What to call the key for something, as it is set now. Use this in every hint and on every button. */
export const keyName = (s: Set_, id: string) => label(codeOf(s, id));
/** What stands by a place on the shelf: the mouse button, or the key. */
export const slotKey = (s: Set_, i: number) => (i > 1 ? keyName(s, 'skill' + i) : i ? 'right button' : 'left button');
/** The four of them, in a sentence. */
export const slotKeys = (s: Set_) => [2, 3, 4].map(i => slotKey(s, i)).join(', ') + ' or ' + slotKey(s, 5);
/** Words with keys in them: `[red] drinks a red phial`. */
export const withKeys = (s: Set_, t: string) => t.replace(/\[(\w+)\]/g, (m, id) => keyName(s, id) || m);
/** Keys that stand in what is built once and stays: `<kbd data-key="red">`. */
export function printKeys(root: ParentNode, s: Set_) {
  for (const e of root.querySelectorAll<HTMLElement>('[data-key]')) {
    const t = keyName(s, e.dataset.key!);
    if (e.textContent !== t) e.textContent = t;
  }
}
