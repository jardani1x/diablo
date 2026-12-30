// Takes a scene out of the running game, as it stands, for the Cycles pictures (tools/blender/scene.py): every thing in view, where it is, in what pose.
//   node tools/qa/scene.mjs <url> <out.scene> [shot] [class]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
const [url, out, shot = 'grave', cls = ''] = process.argv.slice(2);
const b = await pw.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage({ viewport: { width: 700, height: 300 }, serviceWorkers: 'block' });
p.on('pageerror', e => console.log('!', e.message));
await p.goto(url);
await p.waitForFunction(() => window.velnias?.vigil?.on && !document.getElementById('boot'), null, { timeout: 90000 });
const r = await p.evaluate(
  async ([shot, cls]) => {
    const v = window.velnias,
      st = v.stage,
      V = v.vigil;
    v.stopped = true;
    V.top = V.bottom = V.side = 0;
    if (cls) {
      const y = V.you;
      y.data.off = false;
      y.model = 'hero_' + cls;
      const q = V.row.find(q => q.cls === cls);
      y.data.gear = q.u.data.gear;
      y.weaponKind = q.u.data.gear.kind;
    }
    V.go(shot, false);
    V.top = V.bottom = 0;
    for (let i = 0; i < 6; i++) V.frame(0.05);
    const scene = st.e.scene,
      cam = st.e.camera ?? st.e.cam;
    scene.updateMatrixWorld(true);
    const eye = cam.position.toArray(),
      dir = cam.getWorldDirection(cam.position.clone()).toArray();
    const geos = [],
      seen = new Map(),
      things = [],
      parts = [],
      names = {},
      flames = [];
    let at = 0;
    const put = a => {
      const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
        pad = (4 - (u.length % 4)) % 4;
      const o = at;
      parts.push(u, new Uint8Array(pad));
      at += u.length + pad;
      return [o, u.length];
    };
    const F = a => {
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++)
        for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k);
      return f;
    };
    scene.traverseVisible(o => {
      if (!o.isMesh || !o.geometry?.attributes.position) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material,
        n = m.name || m.type;
      const c = o.isInstancedMesh ? o.count : 1;
      if (n === 'flames') {
        const A = o.geometry.attributes,
          k = Math.min(o.geometry.instanceCount, 512);
        for (let i = 0; i < k; i++) flames.push([A.i0.getX(i), A.i0.getY(i), A.i0.getZ(i), A.i0.getW(i), A.i1.getY(i)]);
      }
      names[n] = (names[n] ?? 0) + c;
      const G = o.geometry.attributes;
      if (!G.aKind && n !== 'terrain' && n !== 'ground') {
        names[n + ' attrs'] = Object.keys(G).join();
        return;
      }
      const id = o.geometry.uuid + (o.isSkinnedMesh ? o.uuid : '');
      let gi = seen.get(id);
      if (gi === undefined) {
        let pos = F(G.position).filter((_, i) => G.position.itemSize === 3 || i % 4 !== 3),
          nor = F(G.normal);
        if (G.normal.itemSize === 4) nor = nor.filter((_, i) => i % 4 !== 3);
        if (o.isSkinnedMesh) {
          o.skeleton.update();
          const t = o.position.clone(),
            q = o.position.clone(),
            nn = nor.slice(),
            pp = pos.slice();
          for (let i = 0; i < G.position.count; i++) {
            t.fromArray(pos, i * 3);
            q.fromArray(pos, i * 3).add({ x: nor[i * 3] * 0.01, y: nor[i * 3 + 1] * 0.01, z: nor[i * 3 + 2] * 0.01 });
            o.applyBoneTransform(i, t);
            o.applyBoneTransform(i, q);
            t.toArray(pp, i * 3);
            q.sub(t)
              .normalize()
              .toArray(nn, i * 3);
          }
          pos = pp;
          nor = nn;
        }
        const who =
          G.uv && o.isSkinnedMesh
            ? [...st.a.models.keys()].find(k => /^(hero|npc|mon|boss)_/.test(k) && st.a.geo(k) === o.geometry)
            : null;
        gi = geos.length;
        seen.set(id, gi);
        const g = {
          n: G.position.count,
          mat: n,
          side: m.side,
          pos: put(pos),
          nor: put(nor),
          idx: put(
            o.geometry.index
              ? Uint32Array.from(o.geometry.index.array)
              : Uint32Array.from({ length: G.position.count }, (_, i) => i),
          ),
        };
        if (G.aCol) {
          g.col = put(F(G.aCol));
          g.par = put(F(G.aPar));
          g.kind = put(F(G.aKind));
          g.pos0 = o.isSkinnedMesh ? put(F(G.position)) : null;
          if (who) {
            g.who = who;
            g.uv = put(
              Float32Array.from({ length: G.uv.count * 2 }, (_, i) => (i % 2 ? G.uv.getY(i >> 1) : G.uv.getX(i >> 1))),
            );
          }
        }
        geos.push(g);
      }
      for (let i = 0; i < c; i++) {
        const M = o.matrixWorld.clone();
        if (o.isInstancedMesh) {
          const I = M.clone();
          o.getMatrixAt(i, I);
          M.multiply(I);
        }
        const e = M.elements,
          d = [e[12] - eye[0], e[13] - eye[1], e[14] - eye[2]],
          f = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2],
          dist = Math.hypot(...d);
        if (o.isInstancedMesh && (dist > 60 || (f < dist * 0.55 && dist > 10))) continue;
        things.push([gi, ...e]);
      }
    });
    const head = { eye, dir, fov: cam.fov, asp: cam.aspect, names, geos, things, flames, day: V.day };
    const h = new TextEncoder().encode(JSON.stringify(head));
    const buf = new Uint8Array(8 + h.length + ((4 - (h.length % 4)) % 4) + at);
    const dv = new DataView(buf.buffer);
    dv.setUint32(0, h.length, true);
    buf.set(h, 8);
    let o = buf.length - at;
    dv.setUint32(4, o, true);
    for (const q of parts) {
      buf.set(q, o);
      o += q.length;
    }
    let s = '';
    for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768));
    return { b: btoa(s), names, n: things.length, g: geos.length };
  },
  [shot, cls],
);
writeFileSync(out, Buffer.from(r.b, 'base64'));
console.log(r.names, r.n, 'things of', r.g, 'kinds', (r.b.length * 0.75e-6).toFixed(1) + ' MB');
await b.close();
