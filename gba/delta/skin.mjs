// Makes Sungrave.deltaskin: Delta's screen turned sideways, the picture at full height and every button beside it, not on it.
// node gba/delta/skin.mjs      (needs Playwright with Chromium). Sizes are in points on a phone of 956 by 440; Delta scales them for others.
import fs from 'node:fs'; import zlib from 'node:zlib'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = createRequire('/usr/lib/node_modules/')('playwright'); }
const here = fileURLToPath(new URL('.', import.meta.url)), W = 956, H = 440, IN = (W - H * 1.5) / 2, OUT = W - IN; // the picture lies between IN and OUT
const pad = { x: 77, y: 332, r: 70 }, A = { x: 908, y: 362, r: 42 }, B = { x: 838, y: 394, r: 29 }, R = { x: 838, y: 332, r: 29 }, L = { x: 874, y: 284, r: 29 };
const map = { x: 80, y: 44, w: 100, h: 40 }, menu = { x: 80, y: 106, w: 84, h: 30 }, bag = { x: 876, y: 44, w: 100, h: 40 };

/* where a finger counts: these never overlap, so one touch is one button */
const none = { top: 0, bottom: 0, left: 0, right: 0 }, area = (inputs, x0, y0, x1, y1) => ({ inputs, frame: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, extendedEdges: none });
const items = [
  { inputs: { up: 'up', down: 'down', left: 'left', right: 'right' }, frame: { x: pad.x - pad.r, y: pad.y - pad.r, width: pad.r * 2, height: pad.r * 2 }, extendedEdges: { left: pad.x - pad.r, top: 26, right: 26, bottom: H - pad.y - pad.r } },
  area(['a'], 867, 313, W, H), area(['b'], 800, 363, 867, H), area(['r'], 800, 313, 867, 363), area(['r'], 800, 297, 845, 313), area(['l'], 845, 240, W, 313),
  area(['select'], 0, 0, IN, 80), area(['menu'], 0, 84, IN, 136), area(['start'], OUT, 0, W, 80)];
const info = { name: 'Sungrave', identifier: 'com.sungrave.gba.sideways', gameTypeIdentifier: 'com.rileytestut.delta.game.gba', debug: false,
  representations: { iphone: { edgeToEdge: { landscape: { assets: { resizable: 'iphone_edgetoedge_landscape.pdf' }, items, mappingSize: { width: W, height: H }, extendedEdges: none, translucent: false } } } } };

const font = f => `url(data:font/woff2;base64,${fs.readFileSync(new URL(`../../node_modules/@fontsource/${f}.woff2`, import.meta.url)).toString('base64')})`;
const rays = (c, r0, r1, n, o) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, s = Math.PI / n * .42, p = (r, q) => `${(c.x + Math.cos(a + q) * r).toFixed(1)} ${(c.y + Math.sin(a + q) * r).toFixed(1)}`; return `<path d="M${p(r0, -s)} L${p(r1, 0)} L${p(r0, s)}Z" fill="#b98a3e" opacity="${o}"/>`; }).join('');
const word = (t, x, y, s, c = '#ead9b0', f = '') => `<text ${f} x="${x}" y="${y}" font-size="${s}" fill="${c}" text-anchor="middle">${t}</text>`;
const letter = (t, x, y, s) => word(t, x, y, s, '#f4e6c2', 'font-family="F"');
const disc = (c, fill, t, s) => `<circle cx="${c.x}" cy="${c.y}" r="${c.r}" fill="#080605"/><circle cx="${c.x}" cy="${c.y}" r="${c.r - 1.5}" fill="url(#brass)"/><circle cx="${c.x}" cy="${c.y}" r="${c.r - 4}" fill="#120c08"/><circle cx="${c.x}" cy="${c.y}" r="${c.r - 5.5}" fill="url(#${fill})"/>${t ? letter(t, c.x, c.y + s * .34, s) : ''}`;
const pill = (c, t, s, sub) => `<rect x="${c.x - c.w / 2}" y="${c.y - c.h / 2}" width="${c.w}" height="${c.h}" rx="${c.h / 2}" fill="url(#brass)"/><rect x="${c.x - c.w / 2 + 2}" y="${c.y - c.h / 2 + 2}" width="${c.w - 4}" height="${c.h - 4}" rx="${c.h / 2 - 2}" fill="url(#iron)"/>${word(t, c.x, sub ? c.y + 1 : c.y + s * .33, s)}${sub ? word(sub, c.x, c.y + 14, 12, '#a08a5e') : ''}`;
const k = pad.r, w = 24, arm = `M${-w} ${-k + 9} q0 -9 9 -9 h${2 * w - 18} q9 0 9 9 V${-w} H${k - 9} q9 0 9 9 v${2 * w - 18} q0 9 -9 9 H${w} V${k - 9} q0 9 -9 9 h${-2 * w + 18} q-9 0 -9 -9 V${w} H${-k + 9} q-9 0 -9 -9 v${-2 * w + 18} q0 -9 9 -9 H${-w}Z`;
const panel = (x0, x1, edge) => `<rect x="${x0}" y="0" width="${x1 - x0}" height="${H}" fill="url(#panel)"/><rect x="${edge < W / 2 ? edge - 3 : edge + 1}" y="0" width="2" height="${H}" fill="url(#rail)"/><rect x="${edge < W / 2 ? edge - 6.5 : edge + 5.5}" y="0" width="1" height="${H}" fill="#6b4d22" opacity=".7"/>`;
const flask = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-2.6 -9 h5.2 v5 l5 6.5 a6.4 6.4 0 0 1 -5 9.5 h-5.2 a6.4 6.4 0 0 1 -5 -9.5 l5 -6.5z" fill="#2a1a14" stroke="#ead9b0" stroke-width="1.3"/><path d="M-6.8 4 h13.6 a5.2 5.2 0 0 1 -4.4 6.9 h-4.8 a5.2 5.2 0 0 1 -4.4 -6.9z" fill="#e0402c"/></g>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="G"><defs>
<linearGradient id="panel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0a0b"/><stop offset=".55" stop-color="#1a1411"/><stop offset="1" stop-color="#0d0908"/></linearGradient>
<linearGradient id="rail" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a4120"/><stop offset=".5" stop-color="#d6a552"/><stop offset="1" stop-color="#5a4120"/></linearGradient>
<linearGradient id="brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0cf85"/><stop offset=".5" stop-color="#a87933"/><stop offset="1" stop-color="#573b17"/></linearGradient>
<linearGradient id="iron" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#352c26"/><stop offset="1" stop-color="#15100d"/></linearGradient>
<radialGradient id="ember" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#d98a2c"/><stop offset=".55" stop-color="#8a4313"/><stop offset="1" stop-color="#3a1808"/></radialGradient>
<radialGradient id="blood" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#7c2119"/><stop offset="1" stop-color="#260907"/></radialGradient>
<radialGradient id="slate" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#3c5a63"/><stop offset="1" stop-color="#121c21"/></radialGradient></defs>
<style>@font-face{font-family:G;src:${font('grenze-gotisch/files/grenze-gotisch-latin-600-normal')}}@font-face{font-family:F;src:${font('im-fell-english/files/im-fell-english-latin-400-normal')}}</style>
${panel(0, IN, IN)}${panel(OUT, W, OUT)}<clipPath id="l"><rect width="${IN - 7}" height="${H}"/></clipPath><clipPath id="r"><rect x="${OUT + 7}" width="${IN}" height="${H}"/></clipPath>
<g clip-path="url(#l)">${rays(pad, 78, 170, 24, .1)}</g><g clip-path="url(#r)">${rays(A, 46, 190, 24, .1)}</g>
<g transform="translate(${pad.x} ${pad.y})"><path d="${arm}" fill="url(#brass)"/><path d="${arm}" transform="scale(.955)" fill="url(#iron)"/>${[0, 90, 180, 270].map(a => `<path transform="rotate(${a})" d="M0 -60 L10 -44 H-10Z" fill="#d6a552"/>`).join('')}${[45, 135, 225, 315].map(a => `<circle transform="rotate(${a})" cy="-52" r="2.6" fill="#8a6a35"/>`).join('')}<circle r="15" fill="#0e0a08"/><circle r="13" fill="none" stroke="#6b4d22"/>${rays({ x: 0, y: 0 }, 5, 11, 8, .9)}<circle r="5" fill="#d6a552"/></g>
${disc(A, 'ember', 'A', 56)}${disc(B, 'slate', 'B', 38)}${disc(R, 'slate', 'R', 38)}${disc(L, 'blood', '', 0)}${letter('L', L.x - 10, L.y + 11, 33)}${word('hold for dawn', L.x - 6, L.y - L.r - 7, 12.5, '#c9a45a')}${flask(L.x + 12, L.y)}
${pill(map, 'Select', 19, 'map')}${pill(bag, 'Start', 19, 'bag, skills')}${pill(menu, 'Delta', 15)}</svg>`;

const b = await pw.chromium.launch(), p = await b.newPage(); await p.setContent(`<style>@page{size:${W}px ${H}px;margin:0}body{margin:0}svg{display:block}</style>${svg}`); await p.evaluate(() => document.fonts.ready);
let pdf = Buffer.from(await p.pdf({ width: W + 'px', height: H + 'px', printBackground: true, pageRanges: '1' })); await b.close();
/* the browser rounds the page up a little, which would put the edge of the panel on the picture: say its true size, in as many letters */
pdf = Buffer.from(pdf.toString('latin1').replace(/\/MediaBox \[[^\]]*\]/g, m => `/MediaBox [0 0 ${W * .75} ${H * .75}`.padEnd(m.length - 1) + ']'), 'latin1');
/* a zip file, by hand: nothing else here needs a zip library */
const files = { 'info.json': Buffer.from(JSON.stringify(info, null, 2)), 'iphone_edgetoedge_landscape.pdf': pdf }, body = [], dir = []; let at = 0;
for (const [name, data] of Object.entries(files)) { const z = zlib.deflateRawSync(data, { level: 9 }), n = Buffer.from(name), h = Buffer.alloc(26); h.writeUInt16LE(20, 0); h.writeUInt16LE(8, 4); h.writeUInt16LE(0x21, 8); h.writeUInt32LE(zlib.crc32(data), 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(n.length, 22);
  const c = Buffer.alloc(14); c.writeUInt32LE(at, 10); dir.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, c, n); body.push(Buffer.from('PK\x03\x04'), h, n, z); at += 30 + n.length + z.length; }
const d = Buffer.concat(dir), end = Buffer.alloc(22); end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(2, 8); end.writeUInt16LE(2, 10); end.writeUInt32LE(d.length, 12); end.writeUInt32LE(at, 16);
fs.writeFileSync(here + 'Sungrave.deltaskin', Buffer.concat([...body, d, end])); console.log('Sungrave.deltaskin', (at / 1024).toFixed(0), 'KB');
