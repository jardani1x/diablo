// Would every shader run on an iPhone? node tools/qa/limits.mjs [url]
// WebGL 2 there allows sixteen textures in one shader; a browser on a desk allows thirty-two and says nothing. The ground once wanted
// seventeen: on the phone it was black, and here all was well. This holds the browser on the desk to the phone's limits: a program that
// goes over does not link and draws nothing, as there. Then it goes through the start screen and every place, at every quality.
// It needs the page as `npm run dev` serves it. Leaves with 1 if a program goes over, does not link, or if the ground of a place stays black.
import { createRequire } from 'node:module';
let pw;
try {
  pw = createRequire(import.meta.url)('playwright');
} catch {
  pw = createRequire('/usr/lib/node_modules/')('playwright');
}
const url = process.argv.slice(2).find(a => a.startsWith('http')) ?? 'http://127.0.0.1:5173/';
const phone = () => {
  const G = WebGL2RenderingContext.prototype,
    MOST = 16,
    bad = new WeakSet(),
    names = new WeakMap();
  const { getParameter, linkProgram, getProgramParameter, getProgramInfoLog, useProgram, shaderSource, attachShader } =
    G;
  window.over = {};
  window.most = {};
  G.getParameter = function (k) {
    return k === this.MAX_TEXTURE_IMAGE_UNITS || k === this.MAX_VERTEX_TEXTURE_IMAGE_UNITS
      ? MOST
      : k === this.MAX_COMBINED_TEXTURE_IMAGE_UNITS
        ? 2 * MOST
        : getParameter.call(this, k);
  };
  G.shaderSource = function (s, t) {
    const n = /#define SHADER_NAME (\S+)/.exec(t);
    if (n) names.set(s, n[1]);
    shaderSource.call(this, s, t);
  };
  G.attachShader = function (p, s) {
    if (names.has(s)) names.set(p, names.get(s));
    attachShader.call(this, p, s);
  };
  G.linkProgram = function (p) {
    linkProgram.call(this, p);
    if (!getProgramParameter.call(this, p, this.LINK_STATUS)) return;
    const kinds = [
      this.SAMPLER_2D,
      this.SAMPLER_3D,
      this.SAMPLER_CUBE,
      this.SAMPLER_2D_SHADOW,
      this.SAMPLER_2D_ARRAY,
      this.SAMPLER_2D_ARRAY_SHADOW,
      this.SAMPLER_CUBE_SHADOW,
      this.INT_SAMPLER_2D,
      this.UNSIGNED_INT_SAMPLER_2D,
    ];
    let n = 0;
    for (let i = getProgramParameter.call(this, p, this.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const u = this.getActiveUniform(p, i);
      if (u && kinds.includes(u.type)) n += u.size;
    }
    const name = names.get(p) ?? 'without a name';
    window.most[name] = Math.max(window.most[name] ?? 0, n);
    if (n > MOST) {
      bad.add(p);
      window.over[name] = n;
    }
  };
  G.getProgramParameter = function (p, k) {
    return k === this.LINK_STATUS && bad.has(p) ? false : getProgramParameter.call(this, p, k);
  };
  G.getProgramInfoLog = function (p) {
    return bad.has(p) ? 'too many textures' : getProgramInfoLog.call(this, p);
  };
  G.useProgram = function (p) {
    this.off = !!p && bad.has(p);
    useProgram.call(this, p);
  };
  for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
    const draw = G[f];
    G[f] = function (...a) {
      if (!this.off) draw.apply(this, a);
    };
  }
};
const b = await pw.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const p = await b.newPage({ viewport: { width: 195, height: 422 }, hasTouch: true, isMobile: true });
const wrong = [];
p.on('console', m => {
  if (/WebGLProgram|Shader Error/.test(m.text())) wrong.push(m.text().replace(/\s+/g, ' ').slice(0, 160));
});
p.on('pageerror', e => wrong.push(e.message.slice(0, 160)));
await p.addInitScript(phone);
await p.goto(url, { waitUntil: 'commit' });
await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 60000 });
const places = await p.evaluate(async () => {
  const v = velnias,
    e = v.stage.e;
  v.stopped = true;
  const step = (n, paint) => {
    const r = e.render;
    if (!paint) e.render = () => {};
    for (let i = 0; i < n; i++) {
      v.last = 0;
      v.step(1000 / 60);
    }
    e.render = r;
  };
  step(2, true);
  const { ZONES: Z } = await import('/src/data/zones.ts'),
    { newChar } = await import('/src/sim/character.ts');
  v.play(newChar('Test', 'amazon'));
  for (let i = 0; i < 200 && !(v.g && v.state === 'play' && !v.leaving); i++) {
    step(1);
    await new Promise(r => setTimeout(r, 20));
    document.querySelector('.acts button.gold')?.click();
  }
  const gl = e.gl.getContext(),
    out = [];
  for (const q of ['low', 'medium', 'high'])
    for (const id of q === 'medium' ? Object.keys(Z) : ['lanthorn', 'shaft1', 'fen']) {
      v.set.quality = q;
      v.applySettings();
      if (v.g.zone.id !== id) v.g.enter(id, 'entry');
      step(3);
      await v.stage.settled();
      step(2, true);
      // the ground by itself: is anything of it there?
      const T = v.stage.lv.terrain.group,
        S = e.scene,
        seen = [];
      S.traverseVisible(o => {
        if ((o.isMesh || o.isPoints) && !T.getObjectById(o.id)) seen.push(o);
      });
      for (const o of seen) o.visible = false;
      const rt = v.stage.e.post.scene;
      e.gl.setRenderTarget(rt);
      e.gl.setClearColor(0, 1);
      e.gl.clear(true, true, false);
      e.gl.render(S, e.camera);
      const px = new Float32Array(rt.width * rt.height * 4);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, e.gl.properties.get(rt).__webglFramebuffer);
      if (!rt.samples) gl.readPixels(0, 0, rt.width, rt.height, gl.RGBA, gl.FLOAT, px);
      else px.fill(NaN);
      for (const o of seen) o.visible = true;
      e.gl.setRenderTarget(null);
      let lit = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 0.004) lit++;
      out.push({ q, id, lit: Number.isNaN(px[0]) ? null : Math.round((400 * lit) / px.length) });
    }
  return out;
});
const { over, most } = await p.evaluate(() => ({ over: window.over, most: window.most }));
await b.close();
for (const [n, k] of Object.entries(most)
  .sort((x, y) => y[1] - x[1])
  .slice(0, 5))
  console.log(`${over[n] ? 'BAD' : 'ok '} ${n}: ${k} textures of 16`);
// at the highest quality the picture cannot be read back; there only the textures are counted
const read = places.filter(q => q.lit !== null),
  black = read.filter(q => q.lit < 5);
console.log(
  `${black.length ? 'BAD' : 'ok '} ground drawn in ${read.length - black.length} of ${read.length} pictures; ` +
    read.map(q => `${q.id}${q.q === 'medium' ? '' : ' ' + q.q} ${q.lit}%`).join(', '),
);
for (const w of new Set(wrong)) console.log('BAD', w);
const bad = Object.keys(over).length + black.length + wrong.length;
console.log(bad ? 'something here would not be drawn on an iPhone' : 'all of it runs within the limits of an iPhone');
process.exit(bad ? 1 : 0);
