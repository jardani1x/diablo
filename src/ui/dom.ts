/** Tiny DOM helpers. `h('button.big#go', { onclick }, 'Go')`. */
export type Kid = Node | string | number | null | undefined | false | Kid[];
type Props = Record<string, unknown>;

export function h<T extends HTMLElement = HTMLElement>(sel: string, props?: Props | null, ...kids: Kid[]): T {
  const m = /^([a-z0-9]*)((?:[.#][\w-]+)*)$/i.exec(sel);
  if (!m) throw new Error('bad selector ' + sel);
  const el = document.createElement(m[1] || 'div') as unknown as T;
  for (const p of m[2].match(/[.#][\w-]+/g) ?? []) {
    if (p[0] === '#') el.id = p.slice(1);
    else el.classList.add(p.slice(1));
  }
  if (props) for (const k in props) set(el, k, props[k]);
  if (el.tagName === 'BUTTON' && !el.hasAttribute('type')) el.setAttribute('type', 'button');
  add(el, kids);
  return el;
}

function set(el: HTMLElement, k: string, v: unknown) {
  if (v === undefined || v === null || v === false) return;
  if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
  else if (k === 'style' && typeof v === 'object')
    for (const s in v as Record<string, string>) el.style.setProperty(s, (v as Record<string, string>)[s]);
  else if (k === 'class') el.className += ' ' + v;
  else if (k in el && k !== 'style' && typeof v !== 'string') (el as unknown as Props)[k] = v;
  else el.setAttribute(k, v === true ? '' : String(v));
}

export function add(el: Node, kids: Kid[]) {
  for (const k of kids) {
    if (Array.isArray(k)) add(el, k);
    else if (k === null || k === undefined || k === false) continue;
    else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

export function fill(el: Element, ...kids: Kid[]) {
  el.replaceChildren();
  add(el, kids);
}

/** Only touches the DOM when the value really changes, and says whether it did. */
const memo = new WeakMap<Element, Record<string, unknown>>();
export function put(el: HTMLElement, key: string, v: string | number | boolean): boolean {
  let m = memo.get(el);
  if (!m) memo.set(el, (m = {}));
  if (m[key] === v) return false;
  m[key] = v;
  if (key === 'text') el.textContent = String(v);
  else if (key[0] === '.') el.classList.toggle(key.slice(1), !!v);
  else if (key.startsWith('--')) el.style.setProperty(key, String(v));
  else if (key === 'hidden') el.hidden = !!v;
  else el.setAttribute(key, String(v));
  return true;
}

export const clock = (s: number) => {
  const m = Math.floor(s / 60);
  const hrs = Math.floor(m / 60);
  return hrs ? `${hrs}h ${m % 60}m` : m ? `${m}m` : `${Math.floor(s)}s`;
};
export const num = (n: number) => Math.round(n).toLocaleString('en-GB');
