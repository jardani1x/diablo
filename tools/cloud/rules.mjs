// What the database lets a stranger, a player and another player do. Run it against tools/cloud/stack.mjs; every line is something somebody might try.
//   node tools/cloud/rules.mjs <stack folder>
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
const dir = process.argv[2],
  { url, key } = JSON.parse(readFileSync(join(dir, 'run/online.json'), 'utf8')),
  run = Date.now().toString(36);
let bad = 0;
const ok = (c, s, x) => {
  console.log(c ? '  ok  ' : ' FAIL ', s, c ? '' : JSON.stringify(x));
  if (!c) bad++;
};
const person = async name => {
  const to = `${name}.${run}@velnias.test`,
    sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
    f = join(dir, 'run/mail', to);
  const { error } = await sb.auth.signInWithOtp({ email: to });
  if (error) throw error;
  for (let i = 0; i < 50 && !existsSync(f); i++) await new Promise(r => setTimeout(r, 50));
  const r = await sb.auth.verifyOtp({
    email: to,
    token: /<b>(\d+)<\/b>/.exec(readFileSync(f, 'utf8'))[1],
    type: 'email',
  });
  if (r.error) throw r.error;
  return { sb, id: r.data.user.id };
};
const nobody = createClient(url, key, { auth: { persistSession: false } }),
  [a, b] = await Promise.all([person('ann'), person('ben')]);
const hero = (id, x = {}) => ({ id, data: { v: 1, id, name: 'H', ...x } });

let r = await a.sb.from('heroes').insert(hero('h1')).select('rev,user_id');
ok(r.data?.[0].rev === 1 && r.data[0].user_id === a.id, 'a player adds a hero', r);
r = await a.sb.from('heroes').insert(hero('h1')).select('rev');
ok(r.error?.code === '23505', 'the same hero cannot be added twice', r);
r = await a.sb
  .from('heroes')
  .update({ data: { v: 1, id: 'h1', name: 'I' } })
  .eq('id', 'h1')
  .eq('rev', 1)
  .select('rev');
ok(r.data?.[0]?.rev === 2, 'a change counts one up', r);
r = await a.sb
  .from('heroes')
  .update({ data: { v: 1 } })
  .eq('id', 'h1')
  .eq('rev', 1)
  .select('rev');
ok(!r.error && r.data.length === 0, 'an old copy cannot be written over a newer one', r);
await a.sb.from('vaults').insert({ data: { stash: [], gold: 5 } });
for (const [who, sb] of [
  ['a stranger', nobody],
  ['another player', b.sb],
])
  for (const t of ['heroes', 'vaults']) {
    r = await sb.from(t).select('*');
    ok(r.error || r.data.length === 0, `${who} sees nothing in ${t}`, r);
    r = await sb
      .from(t)
      .update({ data: { stolen: 1 } })
      .eq('user_id', a.id)
      .select('rev');
    ok(r.error || r.data.length === 0, `${who} changes nothing in ${t}`, r);
    r = await sb.from(t).delete().eq('user_id', a.id);
    ok(!!r.error, `${who} deletes nothing in ${t}`, r);
  }
r = await nobody.from('heroes').insert(hero('n'));
ok(!!r.error, 'a stranger adds nothing', r);
r = await b.sb.from('heroes').insert({ ...hero('x'), user_id: a.id });
ok(!!r.error, "nobody can add a hero in another's name", r);
r = await a.sb.from('heroes').update({ user_id: b.id }).eq('id', 'h1');
ok(!!r.error, 'nor give one away', r);
r = await a.sb.from('heroes').update({ rev: 99 }).eq('id', 'h1');
ok(!!r.error, 'the count cannot be set by hand', r);
r = await a.sb.from('heroes').insert(hero('big', { x: 'x'.repeat(130000) }));
ok(r.error?.code === '23514', 'a hero has a largest size', r);
r = await a.sb.from('heroes').insert({ id: '../x y', data: {} });
ok(r.error?.code === '23514', 'odd names are refused', r);
r = await a.sb.from('heroes').insert({ id: 'list', data: [1] });
ok(r.error?.code === '23514', 'and so is anything that is not a hero at all', r);
r = await b.sb.from('heroes').insert(Array.from({ length: 60 }, (_, i) => hero('m' + i)));
ok(!r.error, 'sixty heroes fit', r);
r = await b.sb.from('heroes').insert(hero('m60'));
ok(r.error?.code === '23514', 'and no more', r);
r = await b.sb.from('heroes').update({ data: null }).eq('id', 'm0').select('rev');
r = await b.sb.from('heroes').insert(hero('m60'));
ok(!r.error, 'one forgotten makes room for another', r);
r = await b.sb.from('heroes').update(hero('m0')).eq('id', 'm0');
ok(!!r.error, 'and cannot come back into a full house', r);
r = await b.sb
  .from('heroes')
  .update({ data: hero('m1').data })
  .eq('id', 'm1')
  .select('rev');
ok(r.data?.[0]?.rev === 2, 'in a full house heroes can still be changed', r);
r = await a.sb.from('heroes').update({ data: null }).eq('id', 'h1').eq('rev', 2).select('rev,gone');
ok(r.data?.[0].gone === true, 'a forgotten hero leaves a mark', r);
for (const f of ['velnias_stamp', 'velnias_room']) {
  r = await a.sb.rpc(f);
  ok(!!r.error, `${f} cannot be called`, r);
}
r = await nobody.rpc('delete_my_account');
ok(!!r.error, 'a stranger cannot call the deletion', r);
r = await a.sb.rpc('delete_my_account');
ok(!r.error, 'a player deletes their own account', r);
r = await a.sb.from('vaults').select('*');
ok(r.error || r.data.length === 0, 'and their things are gone with it', r);
r = await a.sb.auth.getUser();
ok(!!r.error, 'the account is no more', r);
r = await b.sb.from('heroes').select('id');
ok(r.data?.length === 61, 'and nobody else has lost anything', r.data?.length);
console.log(bad ? bad + ' FAILED' : 'all well');
process.exit(bad ? 1 : 0);
