// Level viewer: drop a lantern anywhere in a generated level. window.view({ zone, seed, at:'entry'|'waypoint'|'boss'|[x,y]|'room:chapel', dist })
import * as THREE from 'three';
import { Engine } from '../src/render/engine';
import { Assets } from '../src/render/assets';
import { Kit, LevelView } from '../src/render/dresser';
import { GroundInk } from '../src/render/ink';
import { Flames } from '../src/render/batch';
import { LOOKS, applyLook, ZoneLook } from '../src/render/looks';
import { U } from '../src/render/materials';
import { generate } from '../src/sim/levelgen';
import { ZONES } from '../src/data/zones';
const e = new Engine(document.getElementById('c') as HTMLCanvasElement, true);
e.resize(innerWidth, innerHeight, 1);
const a = new Assets('/');
await a.load(() => {});
const kit = new Kit();
const ink = new GroundInk(a);
const fl = new Flames();
e.scene.add(fl.mesh);
let cur: LevelView | null = null;
(window as any).view = (o: any) => {
  const L = generate(ZONES[o.zone], o.seed ?? 11);
  if (cur) cur.dispose();
  cur = new LevelView(L, a, kit, ink);
  e.scene.add(cur.group);
  let p = L.entry as { x: number; y: number };
  const at = o.at ?? 'entry';
  if (Array.isArray(at)) p = { x: at[0], y: at[1] };
  else if (at === 'waypoint' && L.waypoint) p = { x: L.waypoint.x + 1.5, y: L.waypoint.y + 1.5 };
  else if (at === 'boss' && L.arena) p = L.arena;
  else if (at.startsWith('room:')) {
    const r = L.rooms.filter(q => q.kind === at.slice(5))[o.n ?? 0];
    if (r) p = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  } else if (at.startsWith('exit:')) {
    const q = L.exits[+at.slice(5)];
    p = { x: q.x + 1, y: q.y + 2.5 };
  } else if (at.startsWith('prop:')) {
    const q = L.props.filter(q => q.m === at.slice(5))[o.n ?? 0];
    if (q) p = { x: q.x + 1.5, y: q.y + 1.5 };
  }
  const z: ZoneLook = { ...LOOKS[L.style], ...(o.look ?? {}) };
  applyLook(e.look, z);
  e.dist = o.dist ?? z.dist;
  const h = L.heightAt(p.x, p.y);
  e.focus.set(p.x, h + 0.9, p.y);
  e.eye.set(p.x, h, p.y);
  e.los = ZONES[o.zone].los;
  e.key.spot = z.spot;
  e.key.color.setRGB(...z.key);
  e.key.dir.set(...z.dir).normalize();
  e.key.pos.set(p.x, h + 4.4, p.y);
  U.uAmbUp.value.setRGB(...z.up);
  U.uAmbDn.value.setRGB(...z.dn);
  U.uWet.value = z.wet;
  U.uMinVis.value = z.minVis;
  e.lf.setOccluders(cur.occ, L.w, L.h);
  cur.syncObjs(L.objs.map((q, i) => ({ ...q, id: i + 1, state: 0, scale: q.scale ?? 1, a: q.a ?? 0 })) as any, 0);
  e.updateCamera();
  cur.setView(e.camera, e.focus);
  cur.refresh(p.x, p.y, true);
  fl.update(cur.flames);
  ink.center(p.x, p.y);
  ink.begin();
  ink.add(p.x, p.y, 0.5, 0, 72, 0, 0, 0, 0.6);
  for (const m of o.ink ?? [])
    ink.add(p.x + m[0], p.y + m[1], ...(m.slice(2) as [number, number, number, number, number, number, number]));
  ink.render(e.gl, o.t ?? 1);
  e.cut();
  e.lf.begin(p.x, p.y);
  const lights = [
    ...L.lights,
    ...L.objs
      .filter(q => q.light)
      .map(q => ({ x: q.x, y: q.y, z: 1.2, r: q.light![3], c: q.light!.slice(0, 3), f: 0 })),
  ];
  const lk = L.indoor ? 0.6 : 1;
  for (const l of lights) e.lf.add(l.x, l.y, L.heightAt(l.x, l.y) + l.z, l.r, l.c[0] * lk, l.c[1] * lk, l.c[2] * lk, 1);
  e.lf.add(p.x, p.y, h + 1.4, z.lanternR, ...z.lantern, 0);
  e.render(0.016);
  const i = e.gl.info.render;
  return { calls: i.calls, tris: i.triangles, at: [p.x, p.y], props: L.props.length, flames: cur.flames.length };
};
void THREE;
(window as any).e = e;
(window as any).ready = true;
