import type { Settings } from '../save';

/** Everything a key can do. `code` is where it has always been; the player may move it (Settings.keys). `also` stays put. */
export interface KeyAct { id: string; name: string; code: string; also?: string[]; group: 'Walking' | 'Fighting' | 'Pages' }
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
  { id: 'interact', name: 'Use what is nearest', code: 'KeyF', group: 'Fighting' },
  { id: 'portal', name: 'Homeward Bell', code: 'KeyT', group: 'Fighting' },
  { id: 'labels', name: 'Show every name on the ground', code: 'AltLeft', also: ['AltRight'], group: 'Fighting' },
  { id: 'detail', name: 'All of a comparison, or the short of it', code: 'KeyV', group: 'Pages' },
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
const ACT = Object.fromEntries(KEYS.map(k => [k.id, k]));

/** The key that does this now. */
export const codeOf = (s: Pick<Settings, 'keys'>, id: string): string => s.keys[id] ?? ACT[id]?.code ?? '';
const NAMES: Record<string, string> = { Space: 'Space', Tab: 'Tab', Escape: 'Esc', AltLeft: 'Alt', AltRight: 'Alt', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', Enter: 'Enter', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', CapsLock: 'Caps' };
/** What is printed on it. */
export const label = (code: string) => NAMES[code] ?? code.replace(/^(Key|Digit|Arrow)/, '').replace(/^Numpad/, 'Num ');
/** What to call the key for something, as it is set now. Use this in every hint and on every button. */
export const keyName = (s: Pick<Settings, 'keys'>, id: string) => label(codeOf(s, id));
