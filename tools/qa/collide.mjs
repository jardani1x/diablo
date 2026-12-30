// Is anything on the screen lying over anything else? node tools/qa/collide.mjs [url] [WxH ...]
// Fills every place on the HUD at once with the longest thing that can stand in it, at each size, and measures. Then the same for the map and the journal.
// Reports: two pieces that overlap, text that is cut off or runs out of its box or off the screen, and things to touch with less than 44 CSS pixels.
// Leaves with 1 if there is any of it. An emulated browser on a desk; it is no substitute for a thumb. PIC=dir keeps a picture of each.
import { createRequire } from 'node:module';
import fs from 'node:fs';
let pw;
try {
  pw = createRequire(import.meta.url)('playwright');
} catch {
  pw = createRequire('/usr/lib/node_modules/')('playwright');
}
const args = process.argv.slice(2),
  url = args.find(a => a.startsWith('http')) ?? 'http://127.0.0.1:5173/',
  only = args.filter(a => /^\d+x\d+/.test(a));
// width, height, by thumb or not, and what the phone keeps for itself: left right top bottom
const SIZES = [
  [1366, 768],
  [1920, 1080],
  [3440, 1440],
  [2560, 1080],
  [1024, 640],
  [911, 512, 0, null, 'zoom 150%'],
  [683, 384, 0, null, 'zoom 200%'],
  [390, 844, 1, [0, 0, 47, 34]],
  [430, 932, 1, [0, 0, 59, 34]],
  [844, 390, 1, [47, 47, 0, 21]],
  [932, 430, 1, [59, 59, 0, 21]],
  [360, 740, 1],
  [320, 640, 1],
  [667, 375, 1],
  [768, 1024, 1],
  [1366, 768, 1],
  [1920, 1080, 1],
  [3440, 1440, 1],
].filter(s => !only.length || only.includes(`${s[0]}x${s[1]}`));
const unknown = only.filter(o => !SIZES.some(s => `${s[0]}x${s[1]}` === o));
if (unknown.length) {
  console.log(`no such size here: ${unknown.join(', ')}`);
  process.exit(2);
}

// CDP=http://127.0.0.1:9222 borrows a browser that is already open
const b = process.env.CDP
  ? await pw.chromium.connectOverCDP(process.env.CDP)
  : await pw.chromium.launch({
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });
const page = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message.slice(0, 300)));
await page.goto(url, { waitUntil: 'commit' });
await page.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 90000 });
await page.evaluate(async () => {
  const { newChar } = await import('/src/sim/character.ts');
  const ch = newChar('Bartholomew Underwood', 'barbarian');
  ch.seenTips.push('intro', 'met:ysolde', 'met:pell');
  velnias.set.seen = [
    'walk',
    'gate',
    'moon',
    'strike',
    'dodge',
    'take',
    'wear',
    'grow',
    'bell',
    'home',
    'relic',
    'phial',
    'dawn',
  ];
  velnias.title.hide();
  velnias.play(ch, true);
});
await page.waitForFunction(() => velnias.g && velnias.state === 'play' && !document.querySelector('#veil.on'), null, {
  timeout: 90000,
});
await page.evaluate(() => {
  const g = velnias.g,
    H = velnias.ui.hud;
  // the longest names and goals there are, and a level high enough to be wide
  for (const q of ['tenebrae', 'cantorhollin', 'siraurel', 'lampmoths', 'warmground']) g.ch.quests[q] = { s: 1, n: 1 };
  g.ch.pin = 'siraurel';
  g.ch.lvl = 99;
  g.ch.ap = 12;
  g.ch.sp = 9;
  g.ch.red = 9;
  g.ch.blue = 9;
  g.ch.ember = 100;
  g.u.maxHp = g.u.hp = 12345;
  g.u.maxMp = g.u.mp = 2345;
  for (let i = 2; i < 6; i++) g.ch.binds[i] = g.ch.binds[1];
  velnias.stage.e.render = () => {}; // (nothing here is about the picture behind)
  const still = document.createElement('style');
  still.textContent = '*, *::before, *::after { animation: none !important; transition: none !important; }';
  document.head.append(still);
  velnias.ui.update = () => {};
  // from here on the clock is ours: nothing walks, nothing wears off
  window.fill = (scene, touch) => {
    const u = g.u,
      w = g.w;
    H.reset();
    u.buffs.length = 0;
    w.units = w.units.filter(q => q.team !== 1);
    g.boss = null;
    velnias.input.touch = touch;
    document.body.classList.toggle('compact', velnias.compact);
    H.app.ui.resize(innerWidth, innerHeight, devicePixelRatio);
    const mk = (rank, extra) => {
      const m = g.spawnMonster(w, 'gravewoken', u.x + 2, u.y, {
        rank,
        omens: ['stone', 'cinder', 'quick', 'hollow'].slice(0, 3),
        name: 'Bonemother Grieve, the Unforgiving',
        aggro: true,
      });
      Object.assign(m.data, { imm: ['fire', 'light', 'pois'], ...extra });
      return m;
    };
    // twice as many ills and blessings as anybody has had at once
    const icons = [
      'ail_chill',
      'ail_burn',
      'ail_poison',
      'ail_bleed',
      'ail_shock',
      'ail_slow',
      'shrine_might',
      'shrine_ward',
      'litany',
      'howl',
    ];
    icons.forEach((icon, i) =>
      u.buffs.push({
        id: 'b' + i,
        name: 'b' + i,
        icon,
        dur: 99,
        t: 60,
        stacks: i % 3 ? 1 : 12,
        mods: [],
        debuff: i < 6,
      }),
    );
    let q = null;
    if (scene === 'fight') q = mk(2, {});
    if (scene === 'boss') {
      q = mk(0, {});
      q.boss = true;
      q.def = 'siraurel';
      q.name = 'Sir Aurel the Gilt';
      g.boss = q;
    }
    w.active = w.units;
    velnias.stage.hover = q ? { k: 'unit', id: q.id } : null;
    H.fray.update(0.01, scene !== 'walk');
    H.notes.fighting = scene !== 'walk';
    H.toast('Bonemother Grieve, the Unforgiving is immune to lightning', 'now');
    H.toast('Life is low, and there are no red phials left', 'warn');
    H.toast('It is nailed shut. Someone has the nail.', 'bad');
    H.tip(
      scene === 'boss' ? '' : 'Drag on the left to walk. Tap somebody to talk to them. Start with Ysolde, by the lamp.',
    );
    if (scene === 'walk') H.title('Saint Orison\u2019s Churchyard', 'Where the bell is Level 24');
    H.use.hidden = !touch;
    for (let i = 0; i < 3; i++) H.update(0.001, 1);
    if (scene === 'walk') {
      H.zone.hidden = false;
      H.zone.style.animation = 'none';
      H.zone.style.opacity = 1;
    }
    if (touch) {
      H.use.hidden = false;
      H.use.textContent = 'Take Splintered Skull Cap of the Wolf';
    }
    H.rule.update(null);
  };
  /** Everything that must keep off everything else, by the place it belongs to. */
  window.measure = (scene, touch, safe) => {
    const out = [],
      W = innerWidth,
      HH = innerHeight,
      seen = e => {
        const s = getComputedStyle(e),
          r = e.getBoundingClientRect();
        return !e.hidden && s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0;
      };
    const R = (group, name, e) => {
      if (!e || !seen(e)) return null;
      const r = e.getBoundingClientRect();
      return { group, name, e, l: r.left, t: r.top, r: r.right, b: r.bottom };
    };
    const all = (group, sel) =>
      [...document.querySelectorAll(sel)].map((e, i) => R(group, sel + (i ? ' ' + (i + 1) : ''), e)).filter(Boolean);
    // the words that are really there, line by line
    const words = e => {
      const o = [];
      const t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = t.nextNode(); n; n = t.nextNode()) {
        if (!n.data.trim() || !seen(n.parentElement)) continue;
        const a = document.createRange();
        a.selectNodeContents(n);
        for (const r of a.getClientRects()) if (r.width > 1) o.push(r);
      }
      return o;
    };
    const L = [
      ...all('track', '#track > *'),
      ...all('target', '#target'),
      ...all('hint', '#hint'),
      ...all('toasts', '#toasts > p'),
      ...all('zone', '#zonename > *'),
      ...all('buffs', '.buff'),
      ...all('res', '#res'),
      ...all('map', '#minibox'),
      ...all('menu', '#menu button'),
      ...all('use', '.usebtn'),
      ...all('orb', '.orb .globe'),
      ...(touch
        ? [...all('dais', '.dais'), ...all('cluster', '.padbtn'), ...all('stick', '#stick'), ...all('orb', '.orb')]
        : [
            ...all('orb', '.orb .supply'),
            ...all('shelf', '.slot'),
            ...all('shelf', '.knob'),
            ...all('shelf', '.emberbell'),
            ...all('shelf', '.wick'),
            ...all('shelf', '.xpbar'),
          ]),
    ];
    const say = (k, s) => out.push(`${k}: ${s}`);
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i],
          c = L[j];
        if (a.group === c.group && a.name.split(' ')[0] !== c.name.split(' ')[0]) continue;
        if (a.e.contains(c.e) || c.e.contains(a.e)) continue;
        const x = Math.min(a.r, c.r) - Math.max(a.l, c.l),
          y = Math.min(a.b, c.b) - Math.max(a.t, c.t);
        if (x > 1.5 && y > 1.5) {
          // the orbs are let into the block between them, and the buttons of the tracery into one another: a pixel or two of iron is not a collision
          // (and the block stands a few pixels into the course under it, with the plaque let into its upper edge)
          const g2 = [a.group, c.group].sort().join(),
            ck = +getComputedStyle(document.documentElement).getPropertyValue('--ck') || 1;
          if (touch && g2 === 'dais,orb' && x < 9 * ck) continue;
          if (touch && g2 === 'dais,menu' && y < 3 * ck) continue;
          if (touch && g2 === 'dais,res' && y < 6 * ck) continue;
          if (g2 === 'cluster,cluster' && Math.min(x, y) < 3) continue;
          say('overlap', `${a.name} and ${c.name} by ${x.toFixed(0)}x${y.toFixed(0)}`);
        }
      }
    for (const m of L) {
      if (m.group === 'orb' || m.group === 'shelf' || m.group === 'stick') continue;
      for (const r of words(m.e)) {
        if (r.left < safe[0] - 1 || r.right > W - safe[1] + 1 || r.top < safe[2] - 2 || r.bottom > HH + 1) {
          say(
            'off the screen',
            `${m.name} text at ${r.left.toFixed(0)},${r.top.toFixed(0)} to ${r.right.toFixed(0)},${r.bottom.toFixed(0)}`,
          );
          break;
        }
        if (
          /target|hint|use|res/.test(m.group) &&
          (r.left < m.l - 1 || r.right > m.r + 1 || r.top < m.t - 3 || r.bottom > m.b + 3)
        ) {
          say('runs out of its box', m.name);
          break;
        }
      }
      const s = getComputedStyle(m.e);
      if (
        /hidden|clip/.test(s.overflow) &&
        (m.e.scrollWidth > m.e.clientWidth + 1 || m.e.scrollHeight > m.e.clientHeight + 1)
      )
        say('cut off', m.name);
    }
    if (touch) say44(document.querySelectorAll('#hud button, #track, #minibox'), say, seen);
    return out;
  };
  /** Forty-four pixels, as the thumb finds them: what is really under the four ends of a cross that size, not what the stylesheet says. */
  window.say44 = (els, say, seen) => {
    for (const e of els) {
      if (!seen(e) || e.disabled) continue;
      if (e.closest('.pagebody, .leafbody')) e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect(),
        x = (r.left + r.right) / 2,
        y = (r.top + r.bottom) / 2;
      if (r.bottom < 0 || r.top > innerHeight) continue;
      const hit = (dx, dy) => {
        const X = x + dx,
          Y = y + dy;
        if (X < 0 || Y < 0 || X >= innerWidth || Y >= innerHeight) return true;
        const t = document.elementFromPoint(X, Y);
        return !!t && (e === t || e.contains(t));
      };
      const run = (ux, uy) => {
        let n = 0;
        for (const s of [1, -1])
          for (let d = 0.5; d <= 30; d += 0.5) {
            if (!hit(ux * d * s, uy * d * s)) break;
            n += 0.5;
          }
        return n;
      };
      const a = run(1, 0),
        c = run(0, 1);
      if (a < 43.5 || c < 43.5)
        say(
          'under 44',
          `${e.id ? '#' + e.id : e.className ? '.' + String(e.className).split(' ').join('.') : (e.getAttribute('aria-label') ?? e.textContent.slice(0, 24))} is ${a}x${c}`,
        );
    }
  };
  /** A page, or the map: nothing wider than itself, nothing cut, nothing too small to touch. */
  window.leaf = (sel, touch) => {
    const out = [],
      say = (k, s) => out.push(`${k}: ${s}`),
      root = document.querySelector(sel);
    if (!root) return [`missing: ${sel}`];
    const seen = e => {
      const s = getComputedStyle(e),
        r = e.getBoundingClientRect();
      return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0;
    };
    const box = root.getBoundingClientRect();
    if (box.left < -1 || box.right > innerWidth + 1 || box.top < -1 || box.bottom > innerHeight + 1)
      say(
        'off the screen',
        `${sel} ${box.left.toFixed(0)},${box.top.toFixed(0)} to ${box.right.toFixed(0)},${box.bottom.toFixed(0)}`,
      );
    for (const e of root.querySelectorAll('*')) {
      if (!seen(e)) continue;
      const s = getComputedStyle(e),
        own = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
      if (own && e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline')
        say('cut off', `${sel} "${e.textContent.slice(0, 30)}" ${e.scrollWidth} in ${e.clientWidth}`);
      if (/auto|scroll/.test(s.overflowY) && e.scrollWidth > e.clientWidth + 1)
        say('wider than the page', `${sel} ${e.className} ${e.scrollWidth} in ${e.clientWidth}`);
    }
    if (touch) say44(root.querySelectorAll('button'), say, seen);
    return out;
  };
});
// the map and every leaf of the journal, with more in them than anybody has had
await page.evaluate(async () => {
  const { CLUES } = await import('/src/data/story.ts'),
    g = velnias.g,
    ui = velnias.ui;
  for (let i = 0; i < 6; i++)
    CLUES['qa' + i] = {
      title: 'What the sexton\u2019s apprentice left unsaid',
      text: 'Three knocks, a pause, three knocks. Nobody in Lanthorn has pipes. '.repeat(3),
      act: 1,
      zone: 'churchyard',
      who: 'thimblerig',
    };
  g.ch.clues = Object.keys(CLUES).slice(-6);
  g.ch.tomes = [0, 1, 2];
  g.ch.quests.silentbell = { s: 2, n: 1 };
  g.ch.quests.mothermarrow = { s: 3, n: 1 };
  window.pagesToo = touch => {
    const out = [],
      H = ui.hud;
    H.reset();
    for (let i = 0; i < 9; i++) {
      H.notes.fighting = false;
      H.notes.max = 99;
      H.toast('Bonemother Grieve, the Unforgiving is immune to lightning ' + i, i % 2 ? 'bad' : 'gold');
    }
    ui.closeAll();
    ui.toggle('map');
    for (const e of ['', '[data-marks]']) {
      if (e) {
        const b = document.querySelector('#mapleaf ' + e);
        if (!b) continue;
        b.click();
      }
      out.push(...leaf('#mapleaf', touch).map(f => 'map: ' + f));
    }
    if (touch)
      for (const s of ['#mapleaf']) {
        const a = document.querySelector(s).getBoundingClientRect();
        for (const o of document.querySelectorAll('.orb .globe, #belt button, #menu button, #minibox')) {
          const r = o.getBoundingClientRect();
          if (
            Math.min(a.right, r.right) - Math.max(a.left, r.left) > 2 &&
            Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) > 2
          )
            out.push(`map: overlap: ${s} and ${o.className || o.id || o.getAttribute('aria-label')}`);
        }
      }
    ui.closeAll();
    ui.toggle('journal');
    const J = ui.pages.journal;
    for (const t of ['errands', 'clues', 'talk', 'litanies', 'notices', 'tally']) {
      J.tab = t;
      J.render();
      out.push(...leaf('.p-journal', touch).map(f => `journal, ${t}: ${f}`));
    }
    ui.closeAll();
    return out;
  };
});
// a page opened from the start screen, before there is a hero: is it on top, and is what a finger finds there the page?
await page.evaluate(() => {
  window.fromTheStart = () => {
    const t = velnias.title,
      ui = velnias.ui,
      out = [],
      was = t.el.hidden;
    ui.closeAll();
    t.show('menu');
    ui.open('options');
    const p = document.querySelector('.p-options'),
      b = p.querySelector('.pagebody') ?? p,
      box = b.getBoundingClientRect();
    let n = 0;
    for (const e of p.querySelectorAll('button, input')) {
      const r = e.getBoundingClientRect(),
        x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      if (!r.width || (b.contains(e) && (y < box.top || y > box.bottom))) continue;
      n++;
      const f = document.elementFromPoint(x, y);
      if (!f || !(e.contains(f) || (f.contains(e) && p.contains(f))))
        out.push(
          `options from the start screen: "${(e.getAttribute('aria-label') ?? e.textContent).slice(0, 24)}" lies under ${f?.closest('[id]')?.id ?? 'something'}`,
        );
    }
    if (!n) out.push('options from the start screen: nothing to press');
    ui.closeAll();
    if (was) t.hide();
    return out;
  };
});
let bad = 0;
for (const [w, h, touch = 0, safe, note] of SIZES) {
  await page.setViewportSize({ width: w, height: h });
  const s = safe ?? [0, 0, 0, 0],
    name = `${w}x${h}${touch ? ' touch' : ''}${safe ? ' safe' : ''}${note ? ' ' + note : ''}`,
    found = [];
  await page.evaluate(s => {
    document.querySelector('#safe')?.remove();
    const e = document.createElement('style');
    e.id = 'safe';
    e.textContent = `body.compact{--sl:${s[0]}px!important;--sr:${s[1]}px!important;--st:${s[2]}px!important;--sb:${s[3]}px!important}`;
    document.head.append(e);
  }, s);
  const pic = async k => {
    if (process.env.PIC) {
      fs.mkdirSync(process.env.PIC, { recursive: true });
      await page.screenshot({ path: `${process.env.PIC}/${w}x${h}${touch ? 't' : ''}_${k}.png` });
    }
  };
  // (a low window has the thumbs' layout whatever it is touched with)
  const thumbs = !!touch || w < 640 || h < 460;
  for (const scene of ['walk', 'fight', 'boss']) {
    // (a turn of the page between filling and measuring, so that the layout is what a player would see)
    await page.evaluate(([k, t]) => fill(k, t), [scene, thumbs]);
    await page.evaluate(() => new Promise(r => setTimeout(r, 30)));
    for (const f of await page.evaluate(([k, t, s]) => measure(k, t, s), [scene, thumbs, s]))
      found.push(`${scene}: ${f}`);
    await pic(scene);
  }
  for (const f of await page.evaluate(async t => (window.pagesToo ? pagesToo(t) : []), thumbs)) found.push(f);
  for (const f of await page.evaluate(() => fromTheStart())) found.push(f);
  bad += found.length;
  console.log(
    `${found.length ? 'BAD ' : 'ok  '}${name}  --k ${await page.evaluate(() => document.documentElement.style.getPropertyValue('--k'))}  --ck ${await page.evaluate(() => document.documentElement.style.getPropertyValue('--ck'))}`,
  );
  for (const f of found) console.log('     ' + f);
}
await page.close();
if (!process.env.CDP) await b.close();
for (const e of new Set(errors)) console.log('PAGE ERROR ' + e);
console.log(bad || errors.length ? `${bad} found, ${errors.length} errors` : 'nothing lies over anything else');
process.exit(bad || errors.length ? 1 : 0);
