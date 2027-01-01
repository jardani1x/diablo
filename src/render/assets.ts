import * as THREE from 'three';
import { ModelData, toGeometry } from './meshes';
import { gunzip, unpack } from './pack';
import { U } from './materials';

const TEX = [
  'heath',
  'dirt',
  'leaves',
  'mud',
  'slag',
  'cobble',
  'flags',
  'tiles',
  'basalt',
  'rock',
  'bones',
  'moss',
  'vein',
] as const;
export type TexName = (typeof TEX)[number];

/** A figure's own two pictures (tools/blender/people): colour with holes in the alpha, and slope with stuff in the blue. */
export interface Skin {
  a: THREE.Texture;
  b: THREE.Texture;
  ready: Promise<void>;
}
export interface Ground {
  col: THREE.Texture;
  nrm: THREE.Texture;
  ready: Promise<void>;
}

/** The finished build carries the packs as base64 (see vite.config.ts). */
const fromText = (s: string): ArrayBuffer => {
  const b = atob(s),
    a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  return a.buffer;
};
/** Everything baked at build time, fetched once: sculpts, ground textures, sprite sheet. */
export class Assets {
  models = new Map<string, ModelData>();
  sprites!: THREE.Texture;
  /** Pixels across one ground picture. */
  size = 1024;
  private grounds = new Map<string, Ground>();
  private skins = new Map<string, Skin>();
  private geos = new Map<string, THREE.BufferGeometry>();
  constructor(private base = './') {}
  async load(progress: (f: number) => void) {
    const jobs: Promise<void>[] = [];
    let done = 0;
    const step = (w: number) => {
      done += w;
      progress(Math.min(1, done / total));
    };
    const total = 3 + 3 + 1.6 + 0.4;
    const pack = async (f: string, w: number) => {
      const r = await fetch(`${this.base}pack/${this.small}${f}.${import.meta.env.PROD ? 'json' : 'bin'}`);
      if (!r.ok) throw new Error(`could not fetch ${f} (${r.status})`);
      const raw = import.meta.env.PROD ? fromText(((await r.json()) as string[])[0]) : await r.arrayBuffer();
      const u8 = new Uint8Array(raw);
      for (const [k, v] of unpack(u8[0] === 0x1f && u8[1] === 0x8b ? await gunzip(raw) : u8)) this.models.set(k, v);
      step(w);
    };
    jobs.push(
      pack('figures', 2).then(() => pack('people', 1)),
      pack('world', 3),
    );
    jobs.push(
      this.stuffs().then(() => step(1.5)),
      this.image(`${this.base}tex/env.webp`).then(t => {
        t.wrapT = THREE.ClampToEdgeWrapping;
        U.uEnv.value = t;
        step(0.1);
      }),
    );
    jobs.push(
      this.image(`${this.base}tex/sprites.webp`, false).then(t => {
        this.sprites = t;
        step(0.4);
      }),
    );
    await Promise.all(jobs);
  }
  private async image(url: string, repeat = true): Promise<THREE.Texture> {
    const t = new THREE.Texture((await this.bitmap(url)) as unknown as HTMLImageElement);
    this.dress(t, repeat);
    t.anisotropy = repeat ? 4 : 1;
    t.needsUpdate = true;
    return t;
  }
  /** A ground's two pictures. They come when they come: until then the ground is a plain grey-brown. */
  ground(n: TexName): Ground {
    const old = this.grounds.get(n);
    if (old) return old;
    const g: Ground = {
      col: this.blank([70, 60, 50, n === 'vein' ? 0 : 128]),
      nrm: this.blank([128, 128, 230, 255]),
      ready: Promise.resolve(),
    };
    this.grounds.set(n, g);
    const fill = async (t: THREE.Texture, f: string) => {
      const b = await this.bitmap(this.tex(f));
      if (this.grounds.get(n) !== g) {
        b.close();
        return;
      }
      this.fill(t, b, true);
      t.anisotropy = 8;
    };
    g.ready = Promise.all([fill(g.col, n), fill(g.nrm, n + '_n')]).then(
      () => {},
      e => {
        console.warn('ground', n, e);
        this.grounds.delete(n);
      },
    );
    return g;
  }
  /** A figure's own pictures, or null for the few that are only painted. Until they come it is a dim grey shape. */
  skin(n: string): Skin | null {
    const old = this.skins.get(n);
    if (old) return old;
    if (!this.models.get(n)?.uv) return null;
    const s: Skin = { a: this.blank([58, 52, 47, 255]), b: this.blank([128, 128, 110, 255]), ready: Promise.resolve() };
    this.skins.set(n, s);
    const fill = async (t: THREE.Texture, f: string) => {
      const b = await this.bitmap(this.tex('who/' + f));
      if (this.skins.get(n) !== s) {
        b.close();
        return;
      }
      this.fill(t, b, false);
      t.anisotropy = 4;
    };
    s.ready = Promise.all([fill(s.a, n), fill(s.b, n + '_n')]).then(
      () => {},
      e => {
        console.warn('figure', n, e);
        this.skins.delete(n);
      },
    );
    return s;
  }
  /** Lets go of the pictures of every figure but these. */
  keepSkins(names: Iterable<string>) {
    const k = new Set(names);
    for (const [n, s] of this.skins)
      if (!k.has(n)) {
        for (const t of [s.a, s.b]) {
          t.dispose();
          (t.image as unknown as ImageBitmap)?.close?.();
        }
        this.skins.delete(n);
      }
  }
  private blank(c: number[]) {
    const t = new THREE.Texture({ data: new Uint8Array(c), width: 1, height: 1 } as unknown as HTMLImageElement);
    (t as unknown as { isDataTexture: boolean }).isDataTexture = true;
    t.needsUpdate = true;
    return t;
  }
  private fill(t: THREE.Texture, b: ImageBitmap, repeat: boolean) {
    t.dispose();
    (t as unknown as { isDataTexture: boolean }).isDataTexture = false;
    t.image = b as unknown as HTMLImageElement;
    this.dress(t, repeat);
    t.needsUpdate = true;
  }
  /** Small screens get half-size pictures (tools/blender/small.py) and lighter models (tools/sculpt/thin.ts). */
  private get small() {
    return this.size < 1024 ? 's/' : '';
  }
  private tex(f: string) {
    return `${this.base}tex/${this.small}${f}.webp`;
  }
  /** When every picture asked for so far has come. */
  settled(): Promise<unknown> {
    return Promise.all([...this.grounds.values(), ...this.skins.values()].map(g => g.ready));
  }
  /** Lets go of every ground but these. */
  keep(names: Iterable<string>) {
    const k = new Set(names);
    for (const [n, g] of this.grounds)
      if (!k.has(n)) {
        for (const t of [g.col, g.nrm]) {
          t.dispose();
          (t.image as unknown as ImageBitmap)?.close?.();
        }
        this.grounds.delete(n);
      }
  }
  /** The sixteen stuffs come on two sheets, four by four, and the eight sprigs on one, four by two. They are cut apart into layers. The cutting is done by the graphics card, because a canvas would spoil the colours wherever the height is low. */
  private async stuffs() {
    const side = this.size >= 1024 ? 512 : 256;
    const c = document.createElement('canvas'),
      gl = c.getContext('webgl2', { premultipliedAlpha: false });
    if (!gl) throw new Error('no WebGL2');
    await Promise.all(
      (
        [
          ['stuff', 'uStA', 4],
          ['stuff_n', 'uStN', 4],
          ['sprigs', 'uSpr', 2],
        ] as const
      ).map(async ([f, name, rows]) => {
        const b = await this.bitmap(this.tex(f), side * 4),
          t = gl.createTexture(),
          fb = gl.createFramebuffer();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, b);
        b.close();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        const d = new Uint8Array(side * side * 16 * rows);
        for (let i = 0; i < 4 * rows; i++)
          gl.readPixels((i & 3) * side, (i >> 2) * side, side, side, gl.RGBA, gl.UNSIGNED_BYTE, d, i * side * side * 4);
        gl.deleteFramebuffer(fb);
        gl.deleteTexture(t);
        const a = new THREE.DataArrayTexture(d, side, side, 4 * rows);
        a.format = THREE.RGBAFormat;
        a.wrapS = a.wrapT = rows === 2 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        a.generateMipmaps = true;
        a.minFilter = THREE.LinearMipmapLinearFilter;
        a.magFilter = THREE.LinearFilter;
        a.anisotropy = 4;
        a.needsUpdate = true;
        U[name].value = a;
      }),
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  private async bitmap(url: string, size = 0): Promise<ImageBitmap> {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`could not fetch ${url} (${r.status})`);
    const o: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' },
      blob = await r.blob();
    const b = await createImageBitmap(blob, o);
    if (!size || b.width <= size) return b;
    const height = Math.round((b.height * size) / b.width);
    b.close();
    return createImageBitmap(blob, { ...o, resizeWidth: size, resizeHeight: height, resizeQuality: 'high' });
  }
  private dress(t: THREE.Texture, repeat: boolean) {
    t.flipY = false;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
  }
  has(n: string) {
    return this.models.has(n);
  }
  data(n: string): ModelData {
    const d = this.models.get(n);
    if (!d) throw new Error('no model ' + n);
    return d;
  }
  geo(n: string): THREE.BufferGeometry {
    let g = this.geos.get(n);
    if (!g) this.geos.set(n, (g = toGeometry(this.data(n))));
    return g;
  }
}
