// The servers of a Supabase project, on this machine, for trying out accounts and saves without touching a real one.
//   python3 tools/cloud/fetch.py <folder>      once
//   node tools/cloud/stack.mjs <folder>        serves http://127.0.0.1:54321
// Real: Postgres 16, Supabase's sign-in server and PostgREST. Stand-ins: the post office (letters land in <folder>/mail),
// and the page where Google or Apple would ask who you are (any address it is given is let in).
import { execFileSync, spawn } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { appendFileSync, chmodSync, createWriteStream, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import net from 'node:net';
import { join, resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? '.'),
  run = join(dir, 'run'),
  PG = process.env.PG_BIN ?? '/usr/lib/postgresql/16/bin';
const P = { gate: 54321, db: 54322, auth: 54323, rest: 54324, mail: 54325 };
const SECRET = 'only-for-this-machine-only-for-this-machine';
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
export const jwt = c => {
  const s = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ iss: 'supabase', iat: 1.7e9, exp: 4e9, ...c });
  return s + '.' + createHmac('sha256', SECRET).update(s).digest('base64url');
};
export const ANON = jwt({ role: 'anon' }),
  SERVICE = jwt({ role: 'service_role' });
const site = process.env.SITE ?? 'http://127.0.0.1:5199';
const kids = [],
  kid = (name, cmd, args, o = {}) => {
    const k = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...o }),
      log = createWriteStream(join(run, name + '.log'));
    k.stdout.pipe(log);
    k.stderr.pipe(log);
    k.on('exit', c => stopping || console.error(name, 'stopped', c));
    kids.push(k);
    return k;
  };
let stopping = false;
const up = async (port, path) => {
  for (let i = 0; i < 200; i++) {
    const ok = await new Promise(r => {
      const s = net.connect(port, '127.0.0.1', () => {
        s.destroy();
        r(true);
      });
      s.on('error', () => r(false));
    });
    if (
      ok &&
      (!path ||
        (await fetch(`http://127.0.0.1:${port}${path}`).then(
          q => q.ok,
          () => false,
        )))
    )
      return;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('nothing answers at ' + port);
};

rmSync(run, { recursive: true, force: true });
mkdirSync(join(run, 'mail'), { recursive: true });
const asPg =
  process.getuid?.() === 0
    ? { uid: +execFileSync('id', ['-u', 'postgres']), gid: +execFileSync('id', ['-g', 'postgres']) }
    : {};
const data = join(process.env.PG_DATA ?? '/tmp', 'velnias-pg-' + process.pid);
mkdirSync(data);
if (asPg.uid) execFileSync('chown', ['-R', 'postgres', data]);
chmodSync(data, 0o700);
execFileSync(join(PG, 'initdb'), ['-D', data, '-U', 'root', '-A', 'trust', '--no-sync'], {
  ...asPg,
  cwd: '/',
  stdio: 'ignore',
});
kid('db', join(PG, 'postgres'), ['-D', data, '-p', P.db, '-h', '127.0.0.1', '-k', '', '-c', 'fsync=off'], {
  ...asPg,
  cwd: '/',
});
await up(P.db);
const sql = (q, user = 'root') =>
  execFileSync('psql', [`postgres://${user}@127.0.0.1:${P.db}/postgres`, '-v', 'ON_ERROR_STOP=1', '-qAt', '-f', '-'], {
    input: q,
  }).toString();
// the roles and the standing grants of a new project. `postgres` is no superuser there either
sql(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
create role postgres login createrole bypassrls; create role supabase_auth_admin login createrole noinherit; grant anon, authenticated, service_role to postgres; create schema auth authorization supabase_auth_admin; grant usage on schema auth to anon, authenticated, service_role, postgres; grant all on schema public to postgres; grant create on database postgres to postgres, supabase_auth_admin; grant usage on schema public to anon, authenticated, service_role;
alter default privileges for role supabase_auth_admin in schema auth grant all on tables to postgres; alter default privileges for role supabase_auth_admin in schema auth grant execute on functions to public; alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role; alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role; alter role supabase_auth_admin set search_path = 'auth';`);

const env = {
  PATH: process.env.PATH,
  GOTRUE_DB_DRIVER: 'postgres',
  DATABASE_URL: `postgres://supabase_auth_admin@127.0.0.1:${P.db}/postgres?sslmode=disable`,
  GOTRUE_DB_MIGRATIONS_PATH: join(dir, 'gotrue/usr/local/etc/auth/migrations'),
  GOTRUE_API_HOST: '127.0.0.1',
  PORT: '' + P.auth,
  API_EXTERNAL_URL: `http://127.0.0.1:${P.gate}/auth/v1`,
  GOTRUE_SITE_URL: site,
  GOTRUE_URI_ALLOW_LIST: `${site}/**,http://127.0.0.1:*/**`,
  GOTRUE_JWT_SECRET: SECRET,
  GOTRUE_JWT_EXP: process.env.JWT_EXP ?? '3600',
  GOTRUE_JWT_AUD: 'authenticated',
  GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated',
  GOTRUE_JWT_ADMIN_ROLES: 'service_role',
  GOTRUE_DISABLE_SIGNUP: 'false',
  GOTRUE_EXTERNAL_EMAIL_ENABLED: 'true',
  GOTRUE_MAILER_AUTOCONFIRM: 'false',
  GOTRUE_MAILER_OTP_EXP: '3600',
  GOTRUE_MAILER_OTP_LENGTH: '6',
  GOTRUE_SMTP_HOST: '127.0.0.1',
  GOTRUE_SMTP_PORT: '' + P.mail,
  GOTRUE_SMTP_ADMIN_EMAIL: 'keeper@velnias.test',
  GOTRUE_SMTP_MAX_FREQUENCY: '1ms',
  GOTRUE_RATE_LIMIT_EMAIL_SENT: '10000',
  GOTRUE_RATE_LIMIT_OTP: '10000',
  GOTRUE_RATE_LIMIT_VERIFY: '10000',
  GOTRUE_RATE_LIMIT_TOKEN_REFRESH: '10000',
  GOTRUE_MAILER_URLPATHS_CONFIRMATION: '/auth/v1/verify',
  GOTRUE_MAILER_URLPATHS_RECOVERY: '/auth/v1/verify',
  GOTRUE_MAILER_URLPATHS_INVITE: '/auth/v1/verify',
  GOTRUE_MAILER_URLPATHS_EMAIL_CHANGE: '/auth/v1/verify',
  GOTRUE_MAILER_TEMPLATES_CONFIRMATION: `http://127.0.0.1:${P.gate}/code.html`,
  GOTRUE_MAILER_TEMPLATES_MAGIC_LINK: `http://127.0.0.1:${P.gate}/code.html`,
  GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED: 'true',
  GOTRUE_LOG_LEVEL: 'info',
};
for (const d of ['GOOGLE', 'APPLE', 'KEYCLOAK'])
  Object.assign(env, {
    [`GOTRUE_EXTERNAL_${d}_ENABLED`]: 'true',
    [`GOTRUE_EXTERNAL_${d}_CLIENT_ID`]: 'velnias',
    [`GOTRUE_EXTERNAL_${d}_SECRET`]: 'x',
    [`GOTRUE_EXTERNAL_${d}_REDIRECT_URI`]: `http://127.0.0.1:${P.gate}/auth/v1/callback`,
  });
env.GOTRUE_EXTERNAL_KEYCLOAK_URL = `http://127.0.0.1:${P.gate}/door`;

// ---- the post office
net
  .createServer(s => {
    let body = false,
      buf = '',
      to = '';
    s.write('220 here\r\n');
    s.on('error', () => {});
    s.on('data', d => {
      buf += d;
      for (;;) {
        if (body) {
          const e = buf.indexOf('\r\n.\r\n');
          if (e < 0) return;
          const text = buf
            .slice(0, e)
            .replace(/=\r\n/g, '')
            .replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
          appendFileSync(join(run, 'mail', to), text + '\n\n=====\n');
          buf = buf.slice(e + 5);
          body = false;
          s.write('250 kept\r\n');
          continue;
        }
        const e = buf.indexOf('\r\n');
        if (e < 0) return;
        const l = buf.slice(0, e);
        buf = buf.slice(e + 2);
        const m = /^RCPT TO:<([\w.+@-]+)>/i.exec(l);
        if (m) to = m[1];
        if (/^DATA/i.test(l)) {
          body = true;
          s.write('354 go on\r\n');
        } else if (/^QUIT/i.test(l)) {
          s.end('221 bye\r\n');
        } else s.write(/^EHLO/i.test(l) ? '250 here\r\n' : '250 ok\r\n');
      }
    });
  })
  .listen(P.mail, '127.0.0.1');

// ---- the gate: what Supabase's own does, plus the stand-in for the providers' pages
const seen = new Map();
const cors = q => ({
  'access-control-allow-origin': q.headers.origin ?? '*',
  'access-control-allow-headers': q.headers['access-control-request-headers'] ?? '*',
  'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
  'access-control-expose-headers': '*',
  'access-control-max-age': '600',
});
let down = false;
createServer(async (q, a) => {
  const u = new URL(q.url, `http://127.0.0.1:${P.gate}`),
    say = (c, t, type = 'text/html') => {
      a.writeHead(c, { 'content-type': type, ...cors(q) });
      a.end(t);
    };
  if (u.pathname === '/down') {
    down = u.searchParams.has('on');
    return say(200, String(down));
  }
  if (down) return q.socket.destroy();
  if (q.method === 'OPTIONS') return say(204, '');
  if (u.pathname === '/code.html')
    return say(200, readFileSync(new URL('../../supabase/templates/code.html', import.meta.url)));
  if (u.pathname === '/door/protocol/openid-connect/auth') {
    const f = u.searchParams;
    return say(
      200,
      `<title>A stand-in for the provider's page</title><form action="/door/go"><input type="hidden" name="r" value="${encodeURIComponent(f.get('redirect_uri'))}"><input type="hidden" name="s" value="${f.get('state')}"><input name="email" id="email"><button id="yes">Go on</button><button name="no" value="1" id="no">Cancel</button></form>`,
    );
  }
  if (u.pathname === '/door/go') {
    const f = u.searchParams,
      r = new URL(decodeURIComponent(f.get('r')));
    r.searchParams.set('state', f.get('s'));
    if (f.get('no')) {
      r.searchParams.set('error', 'access_denied');
      r.searchParams.set('error_description', 'The user denied the request');
    } else {
      const c = randomBytes(8).toString('hex');
      seen.set(c, f.get('email'));
      r.searchParams.set('code', c);
    }
    a.writeHead(302, { location: r.href });
    return a.end();
  }
  if (u.pathname === '/door/protocol/openid-connect/token') {
    let b = '';
    for await (const d of q) b += d;
    return say(
      200,
      JSON.stringify({ access_token: new URLSearchParams(b).get('code'), token_type: 'bearer', expires_in: 300 }),
      'application/json',
    );
  }
  if (u.pathname === '/door/protocol/openid-connect/userinfo') {
    const e = seen.get((q.headers.authorization ?? '').slice(7));
    return say(
      e ? 200 : 401,
      JSON.stringify({ sub: 'p-' + e, name: 'Visitor ' + String(e).split('@')[0], email: e, email_verified: true }),
      'application/json',
    );
  }
  const m = /^\/(auth|rest)\/v1(\/.*)$/.exec(u.pathname);
  if (!m) return say(404, 'nothing here');
  if (!q.headers.apikey && !/^\/(authorize|callback|verify)/.test(m[2]))
    return say(401, '{"message":"No API key found in request"}', 'application/json');
  let path = m[2] + u.search;
  if (m[1] === 'auth') path = path.replace(/provider=(google|apple)\b/, 'provider=keycloak');
  const h = { ...q.headers, host: '127.0.0.1' };
  if (m[1] === 'rest' && !h.authorization && h.apikey) h.authorization = 'Bearer ' + h.apikey;
  const r = request(
    { host: '127.0.0.1', port: m[1] === 'auth' ? P.auth : P.rest, method: q.method, path, headers: h },
    s => {
      const o = { ...s.headers };
      for (const k of Object.keys(o)) if (k.startsWith('access-control')) delete o[k];
      a.writeHead(s.statusCode, { ...o, ...cors(q) });
      s.pipe(a);
    },
  );
  r.on('error', () => a.destroy());
  q.pipe(r);
}).listen(P.gate, '127.0.0.1');

const auth = join(dir, 'gotrue/usr/local/bin/auth'),
  rest = join(dir, 'postgrest/bin/postgrest');
chmodSync(auth, 0o755);
chmodSync(rest, 0o755);
execFileSync(auth, ['migrate'], {
  env,
  cwd: join(dir, 'gotrue/usr/local/etc/auth'),
  stdio: ['ignore', 'ignore', 'pipe'],
});
sql(readFileSync(new URL('../../supabase/migrations/20261224000000_velnias.sql', import.meta.url), 'utf8'), 'postgres');
kid('auth', auth, [], { env, cwd: run });
await up(P.auth, '/health');
kid('rest', rest, [], {
  env: {
    PATH: process.env.PATH,
    PGRST_DB_URI: `postgres://authenticator@127.0.0.1:${P.db}/postgres`,
    PGRST_DB_SCHEMAS: 'public',
    PGRST_DB_ANON_ROLE: 'anon',
    PGRST_JWT_SECRET: SECRET,
    PGRST_SERVER_PORT: '' + P.rest,
    PGRST_SERVER_HOST: '127.0.0.1',
    PGRST_DB_MAX_ROWS: '1000',
  },
});
await up(P.rest);
writeFileSync(join(run, 'online.json'), JSON.stringify({ url: `http://127.0.0.1:${P.gate}`, key: ANON }));
const stop = () => {
  stopping = true;
  for (const k of kids.reverse()) k.kill('SIGINT');
  setTimeout(() => {
    rmSync(data, { recursive: true, force: true });
    process.exit();
  }, 700);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
console.log('ready', `http://127.0.0.1:${P.gate}`);
