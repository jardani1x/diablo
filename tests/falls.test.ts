import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ZONES } from '../src/data/zones';
import { Falls, type Fall } from '../src/render/falls';
import { openJolt } from '../src/render/jolt';
import { makeSkeleton, type ModelData } from '../src/render/meshes';
import { unpack } from '../src/render/pack';
import { breakUp } from '../src/render/sherds';
import { generate } from '../src/sim/levelgen';

const pack = (f: string) => unpack(new Uint8Array(gunzipSync(readFileSync(`public/pack/${f}.bin`))));
const models = new Map<string, ModelData>(['figures', 'people', 'world'].flatMap(f => [...pack(f)]));
/** Whoever has limbs to fall with. */
const who = [...models.values()].filter(m => /humanoid|quad/.test(m.meta.rig) && !m.meta.float && m.skinI);
const lv = generate(ZONES.moor, 7);
const at = (b: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);

let f: Falls;
beforeAll(async () => {
  f = new Falls(await openJolt(readFileSync('public/lib/falls.wasm')));
  f.enter(lv);
});
function stand(m: ModelData, x: number, y: number, level = lv) {
  const s = makeSkeleton(m),
    g = new THREE.Group();
  g.add(...s.bones.filter(b => !b.parent));
  g.position.set(x, level.heightAt(x, y), y);
  g.rotation.y = 1;
  g.updateMatrixWorld(true);
  return { g, b: s.map };
}
function run(l: Fall, s: ReturnType<typeof stand>) {
  for (let i = 0; i < 260 && !l.done; i++) f.step(1 / 60);
  l.pose(s.b);
  s.g.updateMatrixWorld(true);
}

describe('the dead fall', () => {
  it('has everybody with limbs', () => expect(who.length).toBeGreaterThan(20));
  it.each(who.map(m => [m.name, m] as const))('%s', (_n, m) => {
    for (const over of [0, 1]) {
      const s = stand(m, lv.entry.x, lv.entry.y),
        hips = at(s.b.hips),
        long = s.b.thighL.position.length() + s.b.shinL.position.length() + s.b.footL.position.length(),
        l = f.drop(m, s.b, new THREE.Vector3(0.55 + 1.3 * over, 0, 0), over)!;
      expect(l).toBeTruthy();
      run(l, s);
      expect(l.done).toBe(true);
      const big = (m.meta.height as number) ?? 1.8,
        now = at(s.b.hips);
      // it lies, and not far from where it stood: a corpse is still of use to some
      expect(now.y - lv.heightAt(now.x, now.z)).toBeLessThan(0.34 * big + 0.1);
      expect(Math.hypot(now.x - hips.x, now.z - hips.z)).toBeLessThan(0.9 * big + 0.5);
      for (const n of [
        'hips',
        'chest',
        'head',
        'foreL',
        'foreR',
        'shinL',
        'shinR',
        'handL',
        'handR',
        'footL',
        'footR',
      ]) {
        const p = at(s.b[n]);
        expect(p.y - lv.heightAt(p.x, p.z), n).toBeGreaterThan(-0.2 * big);
        expect(Number.isFinite(p.x), n).toBe(true);
      }
      // the bones have kept their length
      expect(s.b.thighL.position.length() + s.b.shinL.position.length() + s.b.footL.position.length()).toBeCloseTo(
        long,
        5,
      );
    }
  });
  it('is stopped by a wall', () => {
    const inside = generate(ZONES.ossuary1, 7),
      dry = (x: number, y: number) => !inside.water[inside.i(Math.floor(x), Math.floor(y))],
      spots: [number, number][] = [];
    for (let y = 8.25; y < inside.h - 8; y += 0.5)
      for (let x = 8.25; x < inside.w - 8; x += 0.5)
        if (
          [-0.5, 0, 0.5].every(d => !inside.nav.blocked(x + d, y)) &&
          [-1, -0.5, 0, 0.5, 1].every(d => inside.nav.blocked(x + 1, y + d) && dry(x + 1, y + d))
        )
          spots.push([x, y]);
    expect(spots.length).toBeGreaterThan(20);
    f.enter(inside);
    const m = models.get('mon_gravewoken')!;
    for (const [x, y] of spots.filter((_, i) => i % Math.floor(spots.length / 20) === 0)) {
      const s = stand(m, x, y, inside),
        l = f.drop(m, s.b, new THREE.Vector3(5, 0, 0), 1)!;
      run(l, s);
      // none of it is further in than a limb is thick
      for (const n of ['hips', 'chest', 'head', 'foreL', 'foreR', 'shinL', 'shinR', 'handL', 'handR']) {
        const p = at(s.b[n]);
        expect(
          [-0.2, 0, 0.2].every(d => inside.nav.blocked(p.x + d, p.z) && inside.nav.blocked(p.x, p.z + d)),
          `${n} at ${x} ${y}`,
        ).toBe(false);
      }
    }
    f.enter(lv);
  });
  it('no more than so many at once, and none of them in another place', () => {
    const m = models.get('mon_gravewoken')!,
      go = () => f.drop(m, stand(m, lv.entry.x, lv.entry.y).b, new THREE.Vector3(1, 0, 0), 0),
      all = Array.from({ length: 11 }, go);
    expect(all.filter(Boolean)).toHaveLength(10);
    const other = generate(ZONES.moor, 8);
    f.enter(other);
    expect(all.every(l => !l || l.done)).toBe(true);
    f.enter(lv);
    expect(go()).toBeTruthy();
    for (let i = 0; i < 260; i++) f.step(1 / 60);
  });
});

it('gives up quietly if it ever fails', async () => {
  const j = await openJolt(readFileSync('public/lib/falls.wasm')),
    one = new Falls(j),
    m = models.get('mon_gravewoken')!,
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {}),
    go = () => one.drop(m, stand(m, lv.entry.x, lv.entry.y).b, new THREE.Vector3(1, 0, 0), 0);
  one.enter(lv);
  const l = go()!;
  expect(l.done).toBe(false);
  j.step = () => {
    throw new WebAssembly.RuntimeError('unreachable');
  };
  for (let i = 0; i < 5; i++) one.step(1 / 60);
  expect(l.done).toBe(true);
  expect(go()).toBeNull();
  expect(warn).toHaveBeenCalledTimes(1);
  warn.mockRestore();
});
it('goes on for hours', () => {
  const j = (f as unknown as { j: { raw: { memory: WebAssembly.Memory } } }).j.raw.memory,
    before = j.buffer.byteLength;
  let fell = 0;
  for (let i = 0; i < 400; i++) {
    const m = who[i % who.length],
      p = lv.nav.nearestFree(10 + ((i * 37) % (lv.w - 20)), 10 + ((i * 53) % (lv.h - 20)), 0.4, 20) ?? lv.entry,
      l = f.drop(m, stand(m, p.x, p.y).b, new THREE.Vector3(1, 0, 1), (i % 5) / 5);
    if (l) fell++;
    for (let k = 0; k < 15; k++) f.step(1 / 60);
  }
  for (let i = 0; i < 260; i++) f.step(1 / 60);
  expect(fell).toBeGreaterThan(330);
  expect(j.buffer.byteLength).toBe(before);
});

describe('an urn breaks', () => {
  it.each(['urn1', 'crate1'])('%s', n => {
    const m = models.get(n)!,
      { m: b, corners } = breakUp(m);
    // all of it is still there, twice: from outside and from inside
    const area = (q: ModelData) => {
      let a = 0;
      const p = (i: number) => new THREE.Vector3(q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2]);
      for (let t = 0; t < q.index.length; t += 3)
        a += new THREE.Triangle(p(q.index[t]), p(q.index[t + 1]), p(q.index[t + 2])).getArea();
      return a;
    };
    expect(area(b) / area(m)).toBeGreaterThan(1.75);
    expect(area(b) / area(m)).toBeLessThan(2.15);
    expect(b.bones).toHaveLength(11);
    expect(corners.every(c => c.length >= 12)).toBe(true);
    const turn = new THREE.Quaternion(),
      g = lv.heightAt(lv.entry.x, lv.entry.y),
      l = f.scatter(
        b.bones.map((p, i) => ({
          corners: corners[i],
          at: new THREE.Vector3(p.pos[0] + lv.entry.x, p.pos[1] + g, p.pos[2] + lv.entry.y),
          turn,
          v: new THREE.Vector3(p.pos[0] * 6 + 2, 2, p.pos[2] * 6),
          kg: 0.5,
        })),
      )!;
    for (let i = 0; i < 260 && !l.done; i++) f.step(1 / 60);
    expect(l.done).toBe(true);
    for (let i = 0; i < l.ids.length; i++) {
      const [x, y, z] = l.now.subarray(i * 7);
      const up = y - lv.heightAt(x, z);
      expect(up).toBeGreaterThan(-0.15);
      expect(up).toBeLessThan(0.45);
      expect(Math.hypot(x - lv.entry.x, z - lv.entry.y)).toBeLessThan(3.5);
    }
  });
});
