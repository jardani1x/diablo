import * as THREE from 'three';
import { ModelData, toGeometry } from './meshes';
import { gunzip, unpack } from './pack';

export const TEX = ['heath', 'dirt', 'leaves', 'mud', 'slag', 'cobble', 'flags', 'tiles', 'basalt', 'rock', 'bones', 'moss', 'vein'] as const;
export type TexName = (typeof TEX)[number];

/** The finished build carries the packs as base64 (see vite.config.ts). */
const fromText = (s: string): ArrayBuffer => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
/** Everything baked at build time, fetched once: sculpts, ground textures, sprite sheet. */
export class Assets {
  models = new Map<string, ModelData>(); tex = new Map<string, THREE.Texture>(); sprites!: THREE.Texture; private geos = new Map<string, THREE.BufferGeometry>();
  constructor(private base = './') {}
  async load(progress: (f: number) => void) {
    const jobs: Promise<void>[] = []; let done = 0; const step = (w: number) => { done += w; progress(Math.min(1, done / total)); }; const total = 3 + 3 + TEX.length * 0.25 + 0.4;
    const pack = async (f: string, w: number) => { const r = await fetch(`${this.base}pack/${f}.${import.meta.env.PROD ? 'json' : 'bin'}`); if (!r.ok) throw new Error(`could not fetch ${f} (${r.status})`); const raw = import.meta.env.PROD ? fromText(((await r.json()) as string[])[0]) : await r.arrayBuffer(); const u8 = new Uint8Array(raw); for (const [k, v] of unpack(u8[0] === 0x1f && u8[1] === 0x8b ? await gunzip(raw) : u8)) this.models.set(k, v); step(w); };
    jobs.push(pack('figures', 3), pack('world', 3)); for (const n of TEX) jobs.push(this.image(`${this.base}tex/${n}.webp`).then(t => { this.tex.set(n, t); step(0.25); }));
    jobs.push(this.image(`${this.base}tex/sprites.webp`, false).then(t => { this.sprites = t; step(0.4); })); await Promise.all(jobs);
  }
  private async image(url: string, repeat = true): Promise<THREE.Texture> {
    const r = await fetch(url); if (!r.ok) throw new Error(`could not fetch ${url} (${r.status})`); const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const t = new THREE.Texture(b as unknown as HTMLImageElement); t.flipY = false; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = repeat ? 4 : 1; t.needsUpdate = true; return t;
  }
  has(n: string) { return this.models.has(n); }
  data(n: string): ModelData { const d = this.models.get(n); if (!d) throw new Error('no model ' + n); return d; }
  geo(n: string): THREE.BufferGeometry { let g = this.geos.get(n); if (!g) this.geos.set(n, (g = toGeometry(this.data(n)))); return g; }
}
