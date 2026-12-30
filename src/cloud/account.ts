import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { Char } from '../sim/character';
import type { Store } from '../sim/game';
import { Saves } from '../save';
import { mergeStore, Remote, Report, sync } from './sync';

/** Where the accounts live. Both values are meant to be public: what a visitor may touch is decided by the rules in the database. */
export interface Online {
  url: string;
  key: string;
  /** Ways in to offer, of those the server has open. All of them if left out. */
  ways?: Door[];
}
export type Door = 'google' | 'apple' | 'email';
/** off: this copy of the game has no accounts. lapsed: the heroes are here, but the account wants the player to sign in again. */
export type Standing = 'off' | 'out' | 'in' | 'lapsed';

const EVERY = 45e3; // ms between rounds while playing
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const offline = (e: unknown) =>
  navigator.onLine === false || /fetch|network|load failed|timeout|abort/i.test(String((e as Error)?.message ?? e));

/** The person who is signed in, and the errands between this device and their account. */
export class Account {
  standing: Standing = 'off';
  who: { id: string; name: string } | null = null;
  /** Ways in that this server has open. */
  doors: Door[] = [];
  busy = false;
  /** When everything was last the same here and there. */
  at = 0;
  /** What went wrong the last time, in words for the player. */
  trouble = '';
  /** Something to tell the player that nobody has read yet. */
  news: string[] = [];
  /** Someone has just signed in and there are heroes here that belong to no account. */
  strays = 0;
  /** The hero being played. */
  live: () => string | null = () => null;
  /** The coffin as it stands in the game that is running, if one is: newer than what was saved, and in somebody's hands. */
  table: { get(): Store | null; set(s: Store): void } = { get: () => null, set: () => {} };
  /** Something on the title page or in the account's sheet has changed. */
  onchange = () => {};
  /** Heroes or the coffin were changed by a round. `behind`: the hero being played has been played further elsewhere. */
  onsync: (r: Report) => void = () => {};
  private on: Online | null = null;
  private sb: Promise<SupabaseClient> | null = null;
  private timer = 0;
  private round: Promise<void> | null = null;
  private again = false;

  constructor() {
    // the heroes of whoever was here last are shown at once, network or none
    const w = Saves.signed();
    if (w?.id) {
      this.who = w;
      Saves.enter(w.id);
    }
  }

  async start(where: string) {
    const back = new URL(location.href),
      landed =
        back.searchParams.has('code') || back.searchParams.has('error') || /error=|access_token=/.test(back.hash);
    try {
      const o = (await (await fetch(where, { cache: 'no-cache' })).json()) as Online;
      if (o && /^https?:\/\//.test(o.url) && o.key)
        this.on = { url: o.url.replace(/\/+$/, ''), key: o.key, ways: Array.isArray(o.ways) ? o.ways : undefined };
    } catch {
      /* no such file, or no network: heroes stay on this device */
    }
    if (!this.on) {
      // somebody was signed in and the file cannot be read just now: keep their heroes in front of them
      this.standing = this.who ? 'lapsed' : 'off';
      return this.onchange();
    }
    this.standing = this.who ? 'in' : 'out';
    this.onchange();
    addEventListener('online', () => this.soon(500));
    document.addEventListener('visibilitychange', () => this.soon(document.hidden ? 0 : 300));
    if (this.who || landed) {
      const why =
        back.searchParams.get('error_description') ?? new URLSearchParams(back.hash.slice(1)).get('error_description');
      try {
        const { error } = await (await this.open()).auth.initialize();
        if (landed && error && !why)
          this.say(
            /verifier/i.test(error.message)
              ? 'That link only works in the browser that asked for it. Type in the code from the letter instead.'
              : `Signing in did not work: ${error.message}`,
          );
      } catch (e) {
        this.fail(e);
      }
      if (landed) history.replaceState(null, '', location.pathname);
      if (why && this.standing !== 'in')
        this.say(/denied|cancel/i.test(why) ? 'Nobody was signed in.' : `Signing in did not work: ${why}`);
      this.onchange();
      void this.sync();
    }
  }
  get online() {
    return !!this.on;
  }

  /** Supabase's own client, fetched only by those who use an account. */
  private open(): Promise<SupabaseClient> {
    return (this.sb ??= (async () => {
      const { createClient } = await import('@supabase/supabase-js');
      const sb = createClient(this.on!.url, this.on!.key, {
        auth: {
          flowType: 'pkce',
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true,
          storageKey: 'sungrave:auth',
        },
        // small enough, a request may outlive the page: the last save on the way out
        global: {
          fetch: (u, o) =>
            fetch(u, { ...o, keepalive: document.hidden && (typeof o?.body !== 'string' || o.body.length < 6e4) }),
        },
      });
      // (the client must not be called from inside this, or it waits for itself)
      sb.auth.onAuthStateChange((what, s) => {
        if (s) setTimeout(() => this.greet(s));
        else if (what === 'SIGNED_OUT' && this.standing === 'in') {
          this.standing = 'lapsed';
          this.onchange();
        } else if (what === 'INITIAL_SESSION' && this.who && navigator.onLine !== false)
          setTimeout(() => this.lapse(sb));
      });
      await sb.auth.initialize();
      return sb;
    })().catch(e => {
      this.sb = null;
      throw e;
    }));
  }
  /** There is a name here and no session. A line that is down says the same thing, so ask once more before saying so. */
  private async lapse(sb: SupabaseClient) {
    const { data, error } = await sb.auth.getSession();
    if (data.session || (error && offline(error)) || this.standing !== 'in') return;
    this.standing = 'lapsed';
    this.onchange();
  }

  /** Somebody is at the door. */
  private greet(s: Session) {
    const u = s.user,
      m = u.user_metadata ?? {};
    const name =
      String(m.full_name ?? m.name ?? '').trim() ||
      (u.email && !u.email.endsWith('@privaterelay.appleid.com') ? u.email : 'Your account');
    const fresh = this.who?.id !== u.id || this.standing !== 'in';
    if (fresh && this.live()) return; // never change whose heroes these are in the middle of a game
    this.who = { id: u.id, name };
    this.standing = 'in';
    if (!fresh) return;
    this.strays = Saves.within('', () => Saves.list().length);
    Saves.putSigned(this.who);
    Saves.enter(u.id);
    this.trouble = '';
    this.onchange();
    void this.sync();
  }

  /** Which ways in are open is the server's to say. */
  async knock(): Promise<Door[]> {
    if (!this.on) return [];
    try {
      const r = await fetch(`${this.on.url}/auth/v1/settings`, { headers: { apikey: this.on.key } });
      if (!r.ok) throw new Error('status ' + r.status);
      const e = ((await r.json()) as { external?: Record<string, boolean> }).external ?? {};
      this.doors = (['google', 'apple', 'email'] as Door[]).filter(d => e[d] && (this.on!.ways?.includes(d) ?? true));
      this.trouble = this.doors.length ? '' : 'No way of signing in has been opened yet.';
    } catch {
      this.trouble = 'The accounts cannot be reached at the moment. You can play on without one.';
    }
    return this.doors;
  }
  /** Leaves the page, and comes back to it signed in. */
  async enter(by: 'google' | 'apple') {
    const sb = await this.open();
    const { error } = await sb.auth.signInWithOAuth({
      provider: by,
      options: {
        redirectTo: location.origin + location.pathname,
        ...(by === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
      },
    });
    if (error) throw error;
  }
  async post(email: string) {
    const { error } = await (
      await this.open()
    ).auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) throw error;
  }
  async code(email: string, token: string) {
    const { data, error } = await (await this.open()).auth.verifyOtp({ email, token, type: 'email' });
    if (error) throw error;
    if (data.session) this.greet(data.session);
  }
  /** True when nothing would be lost by leaving. */
  async kept(): Promise<boolean> {
    if (this.standing !== 'in') return false;
    await this.sync();
    return !this.trouble;
  }
  /** `wipe`: everything has reached the account, so no copy stays behind on this device. */
  async leave(wipe: boolean) {
    const id = this.who?.id;
    try {
      await (await this.open()).auth.signOut({ scope: 'local' });
    } catch {
      /* signed out here all the same */
    }
    if (id && wipe) Saves.clear(id);
    this.home();
  }
  /** Deletes the account and everything in it. What is on this device moves to the device's own heroes. */
  async remove() {
    const sb = await this.open();
    const { error } = await sb.rpc('delete_my_account');
    if (error) throw error;
    const id = this.who!.id;
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    this.move(id, '');
    Saves.clear(id);
    this.home();
  }
  private home() {
    this.who = null;
    this.at = 0;
    this.trouble = '';
    this.strays = 0;
    this.standing = this.on ? 'out' : 'off';
    Saves.putSigned(null);
    Saves.enter('');
    this.onchange();
  }
  /** Heroes and the coffin, from one space to another. */
  private move(from: string, to: string) {
    const all = Saves.within(from, Saves.list),
      box = Saves.within(from, Saves.store);
    Saves.within(to, () => {
      for (const c of all.reverse()) Saves.put(Saves.list().some(k => k.id === c.id) ? { ...c, id: twin() } : c);
      Saves.putStore(mergeStore({ stash: [], gold: 0 }, box, Saves.store()));
    });
  }
  /** Take this device's own heroes into the account. */
  adopt() {
    if (!this.who) return;
    this.move('', this.who.id);
    Saves.within('', () => {
      for (const c of Saves.list()) Saves.drop(c.id);
      Saves.putStore({ stash: [], gold: 0 });
    });
    this.strays = 0;
    this.onchange();
    void this.sync();
  }

  // ------------------------------------------------------------ rounds
  /** A save was made. Tell the account before long, but not at every step. */
  soon(ms = Math.max(3000, this.at + EVERY - Date.now())) {
    if (this.standing !== 'in') return;
    if (ms < 1000) {
      clearTimeout(this.timer);
      this.timer = 0;
    }
    if (!this.timer)
      this.timer = window.setTimeout(() => {
        this.timer = 0;
        void this.sync();
      }, ms);
  }
  /** Be up to date before a game is begun, but do not keep anybody waiting for a slow line. */
  async fresh(ms: number) {
    if (this.standing === 'in' && Date.now() - this.at > 1e4) await Promise.race([this.sync(), wait(ms)]);
  }
  sync(): Promise<void> {
    if (this.standing !== 'in') return Promise.resolve();
    if (this.round) {
      this.again = true;
      return this.round;
    }
    return (this.round = this.turn().finally(() => {
      this.round = null;
      if (this.again) {
        this.again = false;
        this.soon(2000);
      }
    }));
  }
  private async turn() {
    this.busy = true;
    this.onchange();
    const id = this.who!.id,
      own = Saves.local(),
      here = () => Saves.who() === id;
    const L = {
      ...own,
      store: () => (here() && this.table.get()) || own.store(),
      putStore: (s: Store) => {
        own.putStore(s);
        if (here()) this.table.set(s);
      },
    };
    try {
      const sb = await this.open();
      const go = () => sync(L, remote(sb, id), () => (here() ? this.live() : null), twin);
      // two windows of one browser take turns
      const r = await (navigator.locks ? navigator.locks.request('velnias:' + id, go) : go());
      if (this.who?.id !== id) return;
      this.trouble = '';
      this.at = Date.now();
      for (const n of r.twins) this.say(`${n} was played on two devices at once. Both are kept.`);
      if (r.newer) this.say('Something in your account was made by a newer version of the game. Reload to fetch it.');
      this.onsync(r);
    } catch (e) {
      if (this.who?.id === id) this.fail(e);
    } finally {
      this.busy = false;
      this.onchange();
    }
  }
  private fail(e: unknown) {
    const s = String((e as Error)?.message ?? e);
    if (/jwt|refresh token|not authenticated|session/i.test(s) && !offline(e)) {
      this.standing = 'lapsed';
      this.trouble = 'Please sign in again.';
    } else if (/account is full/.test(s))
      this.trouble = 'Your account is full. Forget somebody, and there is room again.';
    else
      this.trouble = offline(e)
        ? 'No connection. Everything is kept on this device until there is one.'
        : 'Your account could not be reached. Everything is kept on this device.';
    if (!offline(e)) console.warn('account:', s);
  }
  private say(s: string) {
    if (!this.news.includes(s)) this.news.push(s);
  }
}

const twin = () => 'twin-' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);

/** The tables, spoken to through Supabase's client. The database checks who is asking; nothing here is trusted to. */
export function remote(sb: SupabaseClient, uid: string): Remote {
  const ok = <T>(r: { data: T; error: { message: string; code?: string } | null }): T => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  const insert = async (table: 'heroes' | 'vaults', row: object) => {
    const r = await sb.from(table).insert(row).select('rev');
    if (r.error?.code === '23505') return null; // there is one already
    return (ok(r) as { rev: number }[])[0].rev;
  };
  return {
    heads: async () =>
      ok(await sb.from('heroes').select('id,rev,gone').eq('user_id', uid)) as {
        id: string;
        rev: number;
        gone: boolean;
      }[],
    async read(ids) {
      const out: { id: string; rev: number; data: unknown }[] = [];
      for (let i = 0; i < ids.length; i += 40)
        out.push(
          ...(ok(
            await sb
              .from('heroes')
              .select('id,rev,data')
              .eq('user_id', uid)
              .in('id', ids.slice(i, i + 40)),
          ) as typeof out),
        );
      return out;
    },
    async write(id: string, data: Char | null, base: number) {
      if (!base) return insert('heroes', { id, data });
      return (
        (
          ok(
            await sb.from('heroes').update({ data }).eq('user_id', uid).eq('id', id).eq('rev', base).select('rev'),
          ) as { rev: number }[]
        )[0]?.rev ?? null
      );
    },
    vault: async () =>
      (ok(await sb.from('vaults').select('rev,data').eq('user_id', uid)) as { rev: number; data: unknown }[])[0] ??
      null,
    async writeVault(data, base) {
      if (!base) return insert('vaults', { data });
      return (
        (
          ok(await sb.from('vaults').update({ data }).eq('user_id', uid).eq('rev', base).select('rev')) as {
            rev: number;
          }[]
        )[0]?.rev ?? null
      );
    },
  };
}
