// The real game, played by a bot, drawn by the real stage. window.play({build,lvl,zone,seed,at,q}); window.run(seconds, frames)
import { Stage } from '../src/render/stage';
import { par } from '../tools/bot/par';
import type { Bot } from '../tools/bot/bot';
import type { Unit } from '../src/sim/types';
const st = new Stage(document.getElementById('c') as HTMLCanvasElement, '/', true);
st.auto = false;
await st.load(() => {}, '/');
st.resize(innerWidth, innerHeight, 1);
let b: Bot;
let goal: () => { x: number; y: number } | null = () => null;
let n = 0;
let think = true;
const keep: any[] = [];
const near = () => {
  const g = b.g,
    u = g.u;
  let q: Unit | null = null,
    bd = 1e9;
  for (const m of g.w.units)
    if (!m.dead && m.team === 1) {
      const d = Math.hypot(m.x - u.x, m.y - u.y);
      if (d < bd) {
        bd = d;
        q = m;
      }
    }
  return q;
};
(window as any).play = (o: any) => {
  st.reset();
  b = par(o.build ?? 'barbarian:axe', o.lvl ?? 6, o.seed ?? 11, o.q ?? 2);
  const g = b.g;
  if (o.zone && o.zone !== 'lanthorn') g.enter(o.zone, 'entry');
  think = o.think ?? true;
  const L = g.w.level;
  let p: { x: number; y: number } | undefined;
  const at = o.at;
  if (Array.isArray(at)) p = { x: at[0], y: at[1] };
  else if (at === 'boss' && L.arena) p = { x: L.arena.x + 5, y: L.arena.y + 5 };
  else if (at === 'pack') {
    const m = near();
    if (m) p = { x: m.x + 5, y: m.y + 5 };
  } else if (typeof at === 'string' && at.startsWith('room:')) {
    const r = L.rooms.filter(q => q.kind === at.slice(5))[0];
    if (r) p = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }
  if (p) {
    const f = L.nav.nearestFree(p.x, p.y, 0.5, 8) ?? p;
    g.w.teleport(g.u, f.x, f.y);
  }
  if (o.ember) g.ch.ember = 100;
  goal = () => near();
  keep.length = 0;
  g.w.events.length = 0;
  g.events.length = 0;
  return { zone: g.zone.id, hp: g.u.maxHp, binds: g.ch.binds, units: g.w.units.length, at: [g.u.x, g.u.y] };
};
const sim = () => {
  const g = b.g;
  if (think && n++ % 6 === 0) b.think(goal);
  else if (!think) n++;
  g.step();
  keep.push(...g.w.events, ...g.events);
  b.drain();
  g.w.events.length = 0;
  g.events.length = 0;
};
/** Advance the simulation; only the last `vis` seconds are drawn, and only the last frame is really rendered. */
(window as any).run = (sec: number, vis = 1.2, fps = 30) => {
  const g = b.g;
  const quiet = Math.max(0, sec - vis);
  for (let i = 0; i < quiet * 60; i++) sim();
  keep.length = 0;
  const e = st.e as any;
  const real = e.render,
    inkr = st.ink.render;
  const F = Math.max(1, Math.round(Math.min(vis, sec) * fps));
  const t0 = performance.now();
  for (let f = 0; f < F; f++) {
    for (let i = 0; i < 60 / fps; i++) sim();
    g.w.events.push(...keep.splice(0));
    const last = f === F - 1;
    e.render = last
      ? real
      : function (this: any, dt: number) {
          this.time += dt;
        };
    (st.ink as any).render = last ? inkr : () => {};
    if (last) e.cut();
    st.frame(g, 1 / fps, 1);
  }
  e.render = real;
  (st.ink as any).render = inkr;
  const i = e.gl.info.render;
  const u = g.u;
  return {
    ms: Math.round(performance.now() - t0),
    calls: i.calls,
    tris: i.triangles,
    views: st.views.size,
    parts: st.fx.parts.n,
    sprites: st.batch.n,
    hp: Math.round(u.hp),
    act: u.act?.id,
    zone: g.zone.id,
    pos: [+u.x.toFixed(1), +u.y.toFixed(1)],
    near: g.w.near(u.x, u.y, 9, 1).length,
    kills: g.ch.kills,
  };
};
(window as any).st = st;
(window as any).bot = () => b;
(window as any).fx = (id: string, o: any = {}) => {
  const u = b.g.u;
  keep.push({ t: 'fx', id, x: u.x + (o.dx ?? 0), y: u.y + (o.dy ?? 0), ...o });
};
(window as any).ev = (e: any) => keep.push(e);
(window as any).ready = true;
/** A contact sheet: each effect (rows) at several moments (columns). fxsheet([['blast',{r:2}],...],[.06,.2,.5],{gx,gy}) */
(window as any).fxsheet = (rows: [string, any, any?][], times: number[], o: any = {}) => {
  const gx = o.gx ?? 300,
    gy = o.gy ?? 240;
  let c = document.getElementById('sheet') as HTMLCanvasElement;
  if (!c) {
    c = document.createElement('canvas');
    c.id = 'sheet';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:9';
    document.body.appendChild(c);
  }
  const per = o.per ?? 1;
  const R = Math.ceil(rows.length / per);
  c.width = gx * times.length * per;
  c.height = gy * R;
  c.style.width = c.width + 'px';
  c.style.height = c.height + 'px';
  const q = c.getContext('2d')!;
  q.fillStyle = '#000';
  q.fillRect(0, 0, c.width, c.height);
  const g = b.g,
    e = st.e as any;
  const real = e.render,
    inkr = st.ink.render;
  const cv = document.getElementById('c') as HTMLCanvasElement;
  const W0 = innerWidth,
    H0 = innerHeight;
  st.resize(960, 720, 1);
  rows.forEach(([id, a, b2], ri) => {
    st.fx.clear();
    st.vfx.props.length = 0;
    for (let i = 0; i < 40; i++) g.step();
    g.w.events.length = 0;
    g.events.length = 0;
    const u = g.u;
    const px = u.x + (o.dx ?? 0),
      py = u.y + (o.dy ?? 0);
    const arg = { ...a };
    if (typeof arg.tx === 'number') {
      arg.tx += px;
      arg.ty += py;
    }
    if (arg.u === 'me') arg.u = u.id;
    g.w.events.push(b2?.ev ? { t: id, x: px, y: py, ...arg } : { t: 'fx', id, x: px, y: py, ...arg });
    let t = 0;
    times.forEach((T, ti) => {
      while (t < T - 1e-6) {
        t += 1 / 60;
        const last = t >= T - 1e-6;
        e.render = last
          ? real
          : function (this: any, dt: number) {
              this.time += dt;
            };
        (st.ink as any).render = last ? inkr : () => {};
        if (last) e.cut();
        st.frame(g, 1 / 60, 1);
      }
      const X = (ti + (ri % per) * times.length) * gx,
        Y = Math.floor(ri / per) * gy;
      {
        const s = st.toScreen(px, py, 0.6);
        q.drawImage(cv, s.x - gx / 2 + (o.ox ?? 0), s.y - gy / 2 + (o.oy ?? 0), gx, gy, X, Y, gx, gy);
      }
      if (!ti) {
        q.fillStyle = '#ffd98a';
        q.font = '14px monospace';
        q.fillText(id + ' ' + JSON.stringify(a).slice(0, 26), X + 5, Y + 15);
      }
    });
  });
  e.render = real;
  (st.ink as any).render = inkr;
  st.zoom = 1;
  st.resize(W0, H0, 1);
  return [c.width, c.height];
};
/** Look for broken pixels (NaN, infinite, negative or absurdly bright) in the HDR scene and say which object makes them. */
(window as any).hunt = (frames = 30) => {
  const e = st.e,
    g = b.g;
  const rt = e.post.scene!;
  const W = rt.width,
    H = rt.height;
  const buf = new Uint16Array(W * H * 4);
  const dec = (h: number) => {
    const s = h & 0x8000 ? -1 : 1,
      x = (h >> 10) & 31,
      f = h & 1023;
    return x === 0 ? s * f * 2 ** -24 : x === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (x - 15);
  };
  const scan = () => {
    e.gl.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    let bad = 0,
      at: number[] = [],
      mx = 0,
      v: number[] = [];
    for (let i = 0; i < W * H; i++) {
      for (let c = 0; c < 3; c++) {
        const q = dec(buf[i * 4 + c]);
        if (!(q >= -0.001) || q > 60) {
          bad++;
          if (at.length < 2) {
            at = [i % W, Math.floor(i / W)];
            v = [0, 1, 2].map(k => dec(buf[i * 4 + k]));
          }
          break;
        }
        if (q > mx) mx = q;
      }
    }
    return { bad, at, v, mx };
  };
  const out: any[] = [];
  for (let f = 0; f < frames; f++) {
    for (let k = 0; k < 6; k++) {
      b.think(goal);
      g.step();
      keep.push(...g.w.events, ...g.events);
      b.drain();
      g.w.events.length = 0;
      g.events.length = 0;
    }
    g.w.events.push(...keep.splice(0));
    st.frame(g, 0.1, 1);
    const r = scan();
    if (r.bad) {
      const kids = [...e.scene.children];
      const who: string[] = [];
      for (const c of kids) {
        if (!c.visible) continue;
        c.visible = false;
        e.gl.setRenderTarget(rt);
        e.gl.clear(true, true, false);
        e.gl.render(e.scene, e.camera);
        const q = scan();
        c.visible = true;
        if (q.bad < r.bad * 0.5)
          who.push(
            ((c as any).material?.name ?? '') +
              ':' +
              ([...st.views.values()].find(v => v.group === c)?.model ?? c.type) +
              ' ' +
              q.bad,
          );
      }
      out.push({ f, ...r, who });
      if (out.length > 4) break;
    }
  }
  return out;
};
/** Cast real skills at real monsters and photograph them. skills('amazon:bow', ['splitshot',...], [.3,.6,1], {gx,gy,lvl}) */
(window as any).skills = (build: string, ids: string[], times: number[], o: any = {}) => {
  (window as any).play({ build, zone: o.zone ?? 'churchyard', lvl: o.lvl ?? 24, think: false, q: 2 });
  const g = b.g,
    w = g.w,
    u = g.u;
  for (const m of w.units)
    if (m.team === 1) {
      m.dead = true;
      m.noCorpse = true;
      m.deadT = 9;
    }
  const gx = o.gx ?? 400,
    gy = o.gy ?? 300;
  let c = document.getElementById('sheet') as HTMLCanvasElement;
  if (!c) {
    c = document.createElement('canvas');
    c.id = 'sheet';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:9';
    document.body.appendChild(c);
  }
  c.width = gx * times.length;
  c.height = gy * ids.length;
  c.style.width = c.width + 'px';
  c.style.height = c.height + 'px';
  const q = c.getContext('2d')!;
  const e = st.e as any,
    real = e.render,
    inkr = st.ink.render,
    cv = document.getElementById('c') as HTMLCanvasElement;
  st.resize(960, 720, 1);
  const home = { x: u.x + (o.dx ?? 0), y: u.y + (o.dy ?? 4) };
  const mobs: Unit[] = [];
  const log: string[] = [];
  const spot = () => {
    for (const m of w.units)
      if (m !== u && m.kind !== 'npc') {
        m.dead = true;
        m.noCorpse = true;
        m.deadT = 9;
      }
    w.projs.length = 0;
    w.zones.length = 0;
    w.items.length = 0;
    mobs.length = 0;
    for (const [dx, dy] of [
      [4, -1],
      [5, 1.2],
      [3, 1.6],
      [6, -0.5],
    ]) {
      const m = g.spawnMonster(w, o.mob ?? 'gravewoken', home.x + dx, home.y + dy, { aggro: true, hpK: 60 });
      m.speed = 0;
      m.data.still = true;
      m.a = -1.57;
      mobs.push(m);
    }
    if (o.corpse) for (const m of mobs.slice(1)) w.kill(m, u);
  };
  ids.forEach((id, ri) => {
    st.fx.clear();
    u.act = null;
    u.x = u.px = home.x;
    u.y = u.py = home.y;
    u.cds = {};
    u.buffs = [];
    u.dirty = true;
    g.ch.skills[id] = Math.max(g.ch.skills[id] ?? 0, 8);
    w.refresh(u);
    u.hp = u.maxHp;
    u.mp = u.maxMp;
    spot();
    for (let i = 0; i < 6; i++) {
      g.step();
      w.events.length = 0;
      g.events.length = 0;
    }
    const I = g.ctl.i;
    I.unit = mobs[0].id;
    I.ax = mobs[0].x;
    I.ay = mobs[0].y;
    I.stand = true;
    I.press.push('skill:' + id);
    I.hold = id;
    let t = 0;
    let started = false;
    times.forEach((T, ti) => {
      while (t < T - 1e-6) {
        t += 1 / 60;
        u.mp = u.maxMp;
        if (u.act?.id === id) started = true;
        if (t > (o.hold ?? 0.9)) I.hold = null;
        g.step();
        for (const x of [...w.events, ...g.events]) if (x.t === 'nope') log.push(id + ':' + (x as any).k);
        const last = t >= T - 1e-6;
        e.render = last
          ? real
          : function (this: any, dt: number) {
              this.time += dt;
            };
        (st.ink as any).render = last ? inkr : () => {};
        if (last) {
          e.cut();
          (st as any).fade = 1;
        }
        st.frame(g, 1 / 60, 1);
      }
      const X = ti * gx,
        Y = ri * gy;
      const s = st.toScreen(home.x + 2, home.y, 0.6);
      q.drawImage(cv, s.x - gx / 2, s.y - gy / 2, gx, gy, X, Y, gx, gy);
      if (!ti) {
        q.fillStyle = '#ffd98a';
        q.font = '15px monospace';
        q.fillText(id, X + 6, Y + 17);
      }
    });
    if (!started) log.push(id + ':never');
    I.hold = null;
    I.stand = false;
  });
  e.render = real;
  (st.ink as any).render = inkr;
  return log;
};
