import * as THREE from 'three';
import atlas from '../ui/items.json';
import { UNI } from './glsl';
import { U } from './materials';
import type { World } from '../sim/world';
import { FxKit, SHAPE, SP, clamp, C3, MODE, rnd } from './fxkit';
import type { LightField } from './lightfield';

const MAP = (atlas as { map: Record<string, number[]>; w: number; h: number }).map,
  AW = atlas.w,
  AH = atlas.h;
const MAX = 256;
export const RARE: C3[] = [
  [0.42, 0.4, 0.36],
  [0.22, 0.42, 1.1],
  [1.25, 0.95, 0.16],
  [1.35, 0.55, 0.1],
  [0.3, 1.1, 0.45],
];
export const itemKey = (it: any): string =>
  it.relic
    ? 'relic_' + it.relic.id
    : it.base === 'Coffin Nail'
      ? 'nail'
      : /^keep/.test(it.fam)
        ? it.fam
        : it.fam + it.tier;
/** Loot lying about: the same icon you will see in your bag, tumbling out and settling on the ground. */
export class Drops {
  mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private A: THREE.InstancedBufferAttribute[];
  private n = 0;
  constructor(tex: THREE.Texture) {
    const g = this.geo;
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = [0, 1, 2].map(i => {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
      b.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('i' + i, b);
      return b;
    });
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        name: 'drops',
        side: THREE.DoubleSide,
        uniforms: { ...U, uT: { value: tex } },
        vertexShader: `${UNI} attribute vec4 i0,i1,i2; varying vec2 vU; varying vec3 vL; varying float vH; void main(){ vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); float r=i0.w; vec2 q=position.xy*i2.xy; vec2 p=vec2(q.x*cos(r)-q.y*sin(r),q.x*sin(r)+q.y*cos(r)); vec3 w=i0.xyz+R*p.x+Up*p.y+normalize(uCam-i0.xyz)*.25; vU=i1.xy+vec2(position.x*.5+.5,.5-position.y*.5)*i1.zw; vec2 lu=(i0.xz-uRect.xy)*uRect.zw; vL=(textureLod(uLF,lu,0.).rgb*.8+uAmbUp*2.+uAmbDn+uKeyCol*(uKeySpot>.5?.2*clamp(1.-length(uKeyPos.xz-i0.xz)/uKeyRange,0.,1.):.6)+.1)*mix(uMinVis,1.,textureLod(uVis,lu,0.).r); vH=i2.z; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
        fragmentShader: `uniform sampler2D uT; varying vec2 vU; varying vec3 vL; varying float vH; void main(){ vec4 c=texture2D(uT,vU); if(c.a<.5) discard; vec3 k=c.rgb/max(c.a,.01); k*=k; gl_FragColor=vec4(k*(min(vL*1.25,vec3(1.5))+vH*.9)+vH*.05,1.); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  draw(w: World, x: number, y: number, K: FxKit, lf: LightField, hover: number) {
    this.n = 0;
    const [A, B, C] = this.A.map(a => a.array as Float32Array);
    for (const it of w.items) {
      if (Math.abs(it.x - x) > 15 || Math.abs(it.y - y) > 15 || this.n >= MAX) continue;
      const t = it.t;
      const g = K.h(it.x, it.y);
      const key = it.item ? itemKey(it.item) : it.orb ? (it.orb === 'life' ? 'red' : 'blue') : 'gold';
      const m = MAP[key];
      if (!m) continue;
      const f = clamp(t / 0.55);
      const b = t < 0.55 ? Math.sin(f * Math.PI) * 1.15 : t < 0.75 ? Math.sin(((t - 0.55) / 0.2) * Math.PI) * 0.16 : 0;
      const cw = m[2] / 64,
        ch = m[3] / 64;
      const s = 0.235 / Math.pow(Math.max(cw, ch), 0.28);
      const spin = (1 - f) * (1 - f) * 9 * (it.id & 1 ? 1 : -1);
      const lie = it.item && ch > cw ? (it.id & 1 ? 0.95 : -0.95) : 0;
      const i = this.n++ * 4;
      const hh = (Math.abs(Math.cos(lie)) * ch + Math.abs(Math.sin(lie)) * cw) * s * 0.5;
      A[i] = it.x;
      A[i + 1] = g + 0.08 + hh * 0.55 + b;
      A[i + 2] = it.y;
      A[i + 3] = lie + spin;
      B[i] = m[0] / AW;
      B[i + 1] = m[1] / AH;
      B[i + 2] = m[2] / AW;
      B[i + 3] = m[3] / AH;
      C[i] = cw * s * 0.5 * 1.35;
      C[i + 1] = ch * s * 0.5 * 1.35;
      C[i + 2] = hover === it.id ? 0.6 : 0;
      K.mark(it.x, it.y, 0.42, SHAPE.shadow, 0, 0.65 * f, [0, 0, 0], [0, 0, 0]);
      const q = it.item ? (it.item.relic ? 5 : it.item.q === 5 ? 3 : it.item.q) : -1;
      const c: C3 | null =
        q === 5
          ? [0.95, 0.5, 1.3]
          : q >= 1
            ? RARE[q]
            : it.orb
              ? it.orb === 'life'
                ? [1.3, 0.16, 0.1]
                : [0.16, 0.36, 1.5]
              : null;
      if (c && f >= 1) {
        const pu = 0.85 + 0.15 * Math.sin(K.time * 3 + it.id);
        K.mark(
          it.x,
          it.y,
          q >= 2 || it.orb ? 0.75 : 0.5,
          SHAPE.disc,
          0,
          0,
          [0, 0, 0],
          [c[0] * 0.16 * pu, c[1] * 0.16 * pu, c[2] * 0.16 * pu],
        );
        if (q >= 3 || q === 5) {
          const k = Math.min(1, (t - 0.55) * 2);
          K.batch.beam(
            it.x,
            g,
            it.y,
            it.x,
            g + (q >= 3 && q < 5 ? 5.5 : 3.4),
            it.y,
            0.17,
            SP.band,
            c[0] * 1.4,
            c[1] * 1.4,
            c[2] * 1.4,
            0.55 * k * pu,
          );
          K.batch.put(
            it.x,
            g + 0.35,
            it.y,
            0.7,
            SP.star,
            c[0] * 1.3,
            c[1] * 1.3,
            c[2] * 1.3,
            0.45 * k,
            K.time * 0.6,
            1,
          );
          lf.add(it.x, it.y, g + 0.8, 3.4, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 0);
          if (Math.random() < 0.06)
            K.p(it.x + rnd(-0.3, 0.3), it.y + rnd(-0.3, 0.3), 0.1, {
              vy: rnd(0.6, 1.4),
              life: 1.1,
              s: 0.045,
              c: [c[0] * 1.6, c[1] * 1.6, c[2] * 1.6],
              sp: SP.orb,
              add: 1,
            });
        } else if (q === 2 || it.orb) lf.add(it.x, it.y, g + 0.4, 1.7, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0);
      }
      if (it.gold && Math.random() < 0.012)
        K.p(it.x + rnd(-0.15, 0.15), it.y + rnd(-0.15, 0.15), 0.25, {
          life: 0.45,
          s: 0.12,
          c: [2, 1.5, 0.6],
          sp: SP.glint,
          add: 1,
          fi: 0.4,
          vr: 2,
        });
    }
    for (const a of this.A) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = true;
    }
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    void MODE;
  }
}
