// Where does the weapon tip go? angle from forward (+ = own left), reach, height at given phases
import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';
import { unpack } from '../../src/render/pack';
import { toGeometry } from '../../src/render/meshes';
import { UnitView } from '../../src/render/figures';
import { CLIPS } from '../../src/render/pose';
import * as THREE from 'three';
const M = new Map<string, any>();
for (const f of ['figures', 'people', 'world']) {
  let b = readFileSync('/home/user/diablo/public/pack/' + f + '.bin');
  if (b[0] === 0x1f) b = gunzipSync(b);
  for (const [k, v] of unpack(new Uint8Array(b))) M.set(k, v);
}
const G = new Map<string, THREE.BufferGeometry>();
const assets: any = {
  has: (n: string) => M.has(n),
  data: (n: string) => M.get(n),
  geo: (n: string) => {
    let g = G.get(n);
    if (!g) G.set(n, (g = toGeometry(M.get(n))));
    return g;
  },
};
const [, , model, main, off, kind, ...clips] = process.argv;
const list = clips.length ? clips : Object.keys(CLIPS);
for (const c of list) {
  const out: string[] = [];
  for (const ph of [0, 0.55, 0.8, 1, 1.22]) {
    const u: any = {
      id: 1,
      kind: /^hero_/.test(model) ? 'player' : 'monster',
      team: 0,
      model,
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      a: 0,
      z: 0,
      pz: 0,
      hp: 1,
      maxHp: 1,
      buffs: [],
      data: {},
      act: null,
      speed: 4,
      stun: 0,
      fear: 0,
      spawnT: 0,
      hitFlash: 0,
      rank: 0,
      scale: 1,
      moving: false,
    };
    const v = new UnitView(u, assets, model);
    if (main && main !== '-') v.setGear({ main, off: off === '-' ? undefined : off, kind });
    const ctx: any = {
      dt: 1 / 60,
      time: 0,
      alpha: 1,
      h: () => 0,
      hover: 0,
      flames: [],
      playerX: 0,
      playerY: 0,
      quality: 1,
    };
    const hit = 0.5,
      dur = 1;
    u.act = { id: 'x', anim: c, t: 0, dur, hit, aim: { x: 0, y: 0, a: 0 }, rate: 1 };
    (v as any).pick = () => c;
    const tw = 0.35;
    const t =
      ph <= 0.55
        ? (ph / 0.55) * tw
        : ph <= 1
          ? tw + ((ph - 0.55) / 0.45) * 0.15
          : ph <= 1.22
            ? 0.5 + ((ph - 1) / 0.22) * 0.12
            : 0.62 + ((ph - 1.22) / 0.78) * 0.38;
    for (let i = 0; i < 40; i++) {
      u.act.t = Math.max(0, t - 0.0001);
      v.update(ctx);
    }
    v.group.updateMatrixWorld(true);
    const w = v.main;
    const tip = new THREE.Vector3(),
      grip = new THREE.Vector3();
    if (w) {
      tip.set(0, w.geometry.boundingBox!.max.y * 0.92, 0).applyMatrix4(w.matrixWorld);
      grip.applyMatrix4(w.matrixWorld);
    } else {
      v.b.handR.getWorldPosition(tip);
      v.b.foreR.getWorldPosition(grip);
    }
    const d = tip.clone().sub(grip).normalize();
    const hl = v.b.handL.getWorldPosition(new THREE.Vector3());
    let gl = '';
    if (w && (v as any).grip2 !== null) {
      const g2 = new THREE.Vector3(0, (v as any).grip2, 0).applyMatrix4(w.matrixWorld);
      gl = ' L' + hl.distanceTo(g2).toFixed(2);
    }
    out.push(
      `${ph}: ${(Math.atan2(tip.x, tip.z) * 57.3).toFixed(0).padStart(4)}° r${Math.hypot(tip.x, tip.z).toFixed(2)} h${tip.y.toFixed(2)} dir(${d.x.toFixed(1)},${d.y.toFixed(1)},${d.z.toFixed(1)})${gl}`,
    );
  }
  console.log(c.padEnd(9), out.join('  '));
}
