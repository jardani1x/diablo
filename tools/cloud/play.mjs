// Plays through signing in and keeping heroes online in real browsers, against tools/cloud/stack.mjs.
//   node tools/cloud/play.mjs <stack folder> [address of the game] [folder for pictures]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const need = createRequire('/usr/lib/node_modules/'),
  pw = need('playwright');
const [dir, at = 'http://127.0.0.1:5199/', out] = process.argv.slice(2),
  online = readFileSync(join(dir, 'run/online.json'), 'utf8'),
  gate = JSON.parse(online).url;
if (out) mkdirSync(out, { recursive: true });
const run = Date.now().toString(36),
  ONE = `one.${run}@velnias.test`;
let bad = 0;
const ok = (c, s, x) => {
  console.log(c ? '  ok  ' : ' FAIL ', s, c ? '' : (JSON.stringify(x) ?? ''));
  if (!c) bad++;
};
const flags = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const b = await pw.chromium.launch({ args: flags });
async function device(name, o = { viewport: { width: 1100, height: 700 } }) {
  const c = await b.newContext({ ...o, serviceWorkers: 'block' });
  await c.addInitScript(
    () => (localStorage['sungrave:settings'] ??= JSON.stringify({ quality: 'low', music: 0, sound: 0 })),
  );
  await c.route('**/online.json', r => r.fulfill({ body: online, contentType: 'application/json' }));
  const p = await c.newPage();
  p.on('pageerror', e => ok(false, name + ' page error', e.message));
  p.on(
    'console',
    m =>
      m.type() === 'error' &&
      !/ERR_|Failed to load|status of 4/.test(m.text()) &&
      console.log(name, m.text().slice(0, 300)),
  );
  p.name = name;
  p.shot = n => out && p.screenshot({ path: join(out, n + '.png') });
  p.open = async (q = '') => {
    await p.goto(at + q);
    await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 90000 });
    await still(p);
  };
  return p;
}
// there is no graphics card here: a picture takes seconds. One is enough
const still = p =>
  p.evaluate(() => {
    const v = window.velnias;
    v.vigil.frame = () => {};
    v.stage.frame = () => {};
  });
const settled = p =>
  p.waitForFunction(
    () => {
      const a = window.velnias.account;
      return a.standing === 'in' && a.at && !a.busy;
    },
    null,
    { timeout: 20000 },
  );
const list = p =>
  p.evaluate(() =>
    Object.keys(localStorage)
      .filter(k => /char:/.test(k))
      .map(k => ({ k, ...JSON.parse(localStorage[k]) }))
      .map(c => [c.name, c.lvl, c.gold, c.k.startsWith('sungrave:u:') ? 'account' : 'device'])
      .sort(),
  );
const make = (p, name, more = {}) =>
  p.evaluate(
    async ([name, more]) => {
      const app = window.velnias;
      const { newChar } = await import('/src/sim/character.ts');
      const { Saves } = await import('/src/save.ts');
      Saves.put(Object.assign(newChar(name, 'paladin'), more));
      app.title.show();
    },
    [name, more],
  );
const button = (p, s) => p.locator('button', { hasText: s }).first();
const letter = to => {
  const f = join(dir, 'run/mail', to);
  const t = existsSync(f) ? readFileSync(f, 'utf8') : '';
  return {
    code: [...t.matchAll(/<b>(\d{6,})<\/b>/g)].pop()?.[1],
    link: [...t.matchAll(/href="([^"]+)"/g)].pop()?.[1]?.replace(/&amp;/g, '&'),
  };
};
const until = async f => {
  for (let i = 0; i < 100; i++) {
    const v = await f();
    if (v) return v;
    await new Promise(r => setTimeout(r, 100));
  }
};

console.log('a guest with a hero signs in by email code');
const a = await device('laptop');
await a.open();
await make(a, 'Godric', { lvl: 6, gold: 321 });
ok(await button(a, 'Sign in').isVisible(), 'the title offers signing in');
await a.shot('1-title');
await button(a, 'Sign in').click();
await a.locator('input[type=email]').waitFor();
ok(
  (await button(a, 'Continue with Google').isVisible()) && (await button(a, 'Continue with Apple').isVisible()),
  'Google and Apple are both offered',
);
await a.shot('2-doors');
await a.fill('input[type=email]', 'nonsense');
await button(a, 'Send me a code').click();
ok(/not an email/.test(await a.locator('.doors').innerText()), 'nonsense is no address');
await a.fill('input[type=email]', ONE);
await button(a, 'Send me a code').click();
await a.locator('input.code').waitFor();
await a.shot('3-code');
await a.fill('input.code', '000000');
await button(a, 'Come in').click();
await a.waitForFunction(() => /wrong/.test(document.querySelector('.doors')?.innerText ?? ''));
ok(true, 'a wrong code is turned away');
await a.fill('input.code', await until(() => letter(ONE).code));
await button(a, 'Come in').click();
await settled(a);
await button(a, 'Bring them').waitFor();
await a.shot('4-bring');
await button(a, 'Bring them').click();
await a.waitForFunction(() => {
  const x = window.velnias.account;
  return (
    !x.busy &&
    Object.keys(localStorage).some(
      k =>
        /^sungrave:u:.*:notes$/.test(k) &&
        JSON.parse(localStorage[k]).heroes &&
        Object.values(JSON.parse(localStorage[k]).heroes).some(h => h.rev),
    )
  );
});
ok(
  JSON.stringify(await list(a)) === '[["Godric",6,321,"account"]]',
  'the hero has moved into the account',
  await list(a),
);
await a.shot('5-in');

console.log('a phone signs in to the same account');
const ph = await device('phone', pw.devices['iPhone 13']);
await ph.open();
await ph.shot('6-phone-title');
await button(ph, 'Sign in').tap();
await ph.locator('input[type=email]').waitFor();
await ph.shot('7-phone-doors');
await ph.fill('input[type=email]', ONE);
await button(ph, 'Send me a code').tap();
await ph.locator('input.code').waitFor();
await until(() => letter(ONE).code !== undefined);
await new Promise(r => setTimeout(r, 600));
await ph.fill('input.code', letter(ONE).code);
await button(ph, 'Come in').tap();
await settled(ph);
ok(JSON.stringify(await list(ph)) === '[["Godric",6,321,"account"]]', 'the hero is there', await list(ph));
await ph.shot('8-phone-in');

console.log('played on the phone, then on the laptop');
await button(ph, 'Continue as Godric').tap();
await ph.waitForFunction(() => window.velnias.state === 'play' && !window.velnias.leaving, null, { timeout: 60000 });
await ph.evaluate(() => {
  const g = window.velnias.g;
  g.ch.gold = 999;
  g.ch.lvl = 7;
  window.velnias.quit();
});
await ph.waitForFunction(() => window.velnias.state === 'title' && !window.velnias.leaving);
await ph.waitForFunction(() => !window.velnias.account.busy && Date.now() - window.velnias.account.at < 4000);
await a.evaluate(() => (window.velnias.account.at = 1));
await button(a, 'Continue as Godric').click();
await a.waitForFunction(() => window.velnias.state === 'play' && !window.velnias.leaving, null, { timeout: 60000 });
ok(
  (await a.evaluate(() => window.velnias.g.ch.gold)) === 999,
  'the laptop goes on where the phone left off',
  await a.evaluate(() => window.velnias.g.ch.gold),
);

console.log('the phone plays on while the laptop lies open and idle');
await a.evaluate(async () => {
  window.velnias.save();
  await window.velnias.account.sync();
  window.velnias.save = () => {};
}); // idle: nothing more is saved
await ph.evaluate(() => window.velnias.account.sync());
await button(ph, 'Continue as Godric').tap();
await ph.waitForFunction(() => window.velnias.state === 'play' && !window.velnias.leaving);
await ph.evaluate(() => {
  window.velnias.g.ch.gold = 1500;
  window.velnias.quit();
});
await ph.waitForFunction(
  () =>
    window.velnias.state === 'title' &&
    !window.velnias.leaving &&
    !window.velnias.account.busy &&
    Date.now() - window.velnias.account.at < 3000,
);
await a.evaluate(() => window.velnias.account.sync());
await a.waitForFunction(() => window.velnias.state === 'title' && !window.velnias.leaving, null, { timeout: 20000 });
await a.waitForFunction(() => !window.velnias.account.busy);
await a.waitForTimeout(1200);
ok(
  (await list(a)).length === 1 && (await list(a))[0][2] === 1500,
  'the laptop puts the old one down and fetches the new one',
  await list(a),
);
await a.evaluate(() => delete window.velnias.save);

console.log('both play at once');
for (const [p, gold] of [
  [a, 11],
  [ph, 22],
])
  await p.evaluate(async g => {
    const { Saves } = await import('/src/save.ts');
    const c = Saves.list()[0];
    c.gold = g;
    Saves.put(c);
  }, gold);
await a.evaluate(() => window.velnias.account.sync());
await ph.evaluate(() => window.velnias.account.sync());
await a.evaluate(() => window.velnias.account.sync());
ok(
  JSON.stringify((await list(a)).map(x => x[2]).sort()) === '[11,22]' &&
    JSON.stringify(await list(a)) === JSON.stringify(await list(ph)),
  'both are kept, on both',
  [await list(a), await list(ph)],
);
ok(/two devices at once/.test(await ph.locator('body').innerText()), 'and the player is told');
await ph.shot('9-phone-both');

console.log('no network');
await fetch(gate + '/down?on');
await a.open();
ok(
  (await a.evaluate(() => window.velnias.account.standing)) === 'in' && (await list(a)).length === 2,
  'the heroes are there without it',
);
await button(a, 'Go on as').click();
await a.waitForFunction(() => window.velnias.state === 'play' && !window.velnias.leaving, null, { timeout: 30000 });
await a.evaluate(() => {
  window.velnias.g.ch.gold = 4321;
  window.velnias.quit();
});
await a.waitForFunction(() => window.velnias.state === 'title' && !window.velnias.leaving);
await a.waitForTimeout(700);
await a.shot('10-offline');
await a.locator('.acct').click();
await button(a, 'Sign out').click();
await button(a, 'Sign out all the same').waitFor();
await a.shot('11-offline-leave');
ok(true, 'signing out warns that something is not online yet');
await button(a, 'Leave it').click();
await fetch(gate + '/down');
await a.evaluate(() => window.velnias.account.sync());
await ph.evaluate(() => window.velnias.account.sync());
ok(
  (await list(ph)).some(x => x[2] === 4321),
  'it catches up later',
  await list(ph),
);

console.log('signing out');
await a.locator('.acct').click();
await a.shot('12-house');
await button(a, 'Sign out').click();
await a.waitForFunction(() => window.velnias.account.standing === 'out');
ok((await list(a)).length === 0, 'nothing stays behind on the laptop', await list(a));
ok(!(await a.evaluate(() => Object.keys(localStorage).some(k => /auth/.test(k)))), 'nor the key to the account');

for (const by of ['Google', 'Apple']) {
  console.log('through ' + by);
  await button(a, 'Sign in').click();
  await button(a, 'Continue with ' + by).click();
  await a.locator('#email').waitFor();
  if (by === 'Google') {
    await a.locator('#no').click();
    await a.waitForFunction(
      () => window.velnias && !document.getElementById('boot') && window.velnias.account.standing === 'out',
      null,
      { timeout: 90000 },
    );
    await a.waitForTimeout(400);
    await still(a);
    ok(/Nobody was signed in/.test(await a.locator('body').innerText()), "changing one's mind is no error");
    ok(!/[?#]/.test(a.url()), 'the address is clean again', a.url());
    await button(a, 'Sign in').click();
    await button(a, 'Continue with Google').click();
    await a.locator('#email').waitFor();
  }
  await a.fill('#email', by.toLowerCase() + '.' + run + '@velnias.test');
  await a.locator('#yes').click();
  await a.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 90000 });
  await still(a);
  await settled(a);
  ok(
    (await a.locator('.acct').innerText()).startsWith('Visitor ' + by.toLowerCase()),
    'signed in, by name',
    await a.locator('.acct').innerText(),
  );
  ok(!/code=/.test(a.url()), 'the address is clean', a.url());
  ok((await list(a)).length === 0, "and sees nobody else's heroes", await list(a));
  if (by === 'Apple') {
    await make(a, 'Odo');
    await a.evaluate(() => window.velnias.account.sync());
    await a.locator('.acct').click();
    await button(a, 'Delete account').click();
    await button(a, 'Delete it').click();
    await a.waitForFunction(() => window.velnias.account.standing === 'out');
    ok(
      JSON.stringify((await list(a)).map(x => [x[0], x[3]])) === '[["Odo","device"]]',
      'deleting the account leaves the heroes on the device',
      await list(a),
    );
  } else {
    await a.locator('.acct').click();
    await button(a, 'Sign out').click();
    await a.waitForFunction(() => window.velnias.account.standing === 'out');
  }
}
await b.close();
console.log(bad ? bad + ' FAILED' : 'all well');
process.exit(bad ? 1 : 0);
