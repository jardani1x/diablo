import { NAME } from '../name';
import type { GameEvent } from '../sim/types';
import { NPCS, NpcId, QUEST, QuestDef } from '../data/quests';
import { LITANY, RELIC } from '../data/items';
import { NIGHTS } from '../data/zones';
import { first, paid, saying } from '../data/story';
import { DUSK } from '../sim/scenes';
import { face, itemArt } from './art';
import { say } from './words';
import { h, Kid, num } from './dom';
import type { Shop } from './bag';
import type { Ui } from './ui';

/** Conversation, reading, dying, and the end. */
type Choice = [string, () => void, string?];

export class Talk {
  el = h('div#talk', { hidden: true });
  active = false;
  private gossipAt: Partial<Record<NpcId, number>> = {};
  private typing: { el: HTMLElement; s: string; t: number; done: () => void } | null = null;
  private stone = h('div#stone', { hidden: true });
  private stoneT = 0;
  private stoneAt = { x: 0, y: 0 };
  private locked = false;
  private later: { t: number; f: () => void }[] = [];

  constructor(private ui: Ui) {
    ui.root.appendChild(this.stone);
  }
  private get g() {
    return this.ui.app.g!;
  }
  reset() {
    this.close();
    this.stone.hidden = true;
    this.later.length = 0;
    this.gossipAt = {};
  }
  private show(cls: string, ...k: Kid[]) {
    this.active = true;
    this.el.className = cls;
    this.el.hidden = false;
    this.el.replaceChildren();
    for (const n of k.flat()) if (n) this.el.append(n as Node);
    this.ui.tips.hide();
    this.ui.app.input.release();
  }
  close() {
    this.active = false;
    this.locked = false;
    this.el.hidden = true;
    this.el.replaceChildren();
    this.typing = null;
  }
  escape() {
    if (this.locked) return;
    if (this.typing) this.typing.t = 1e9;
    else this.close();
  }
  update(dt: number) {
    const y = this.typing;
    if (y) {
      y.t += dt * (this.ui.app.set.calm ? 400 : 62);
      const n = Math.min(y.s.length, Math.floor(y.t));
      if (y.el.textContent!.length !== n) y.el.textContent = y.s.slice(0, n);
      if (n >= y.s.length) {
        this.typing = null;
        y.done();
      }
    }
    if (this.stoneT > 0) {
      this.stoneT -= dt;
      const u = this.g.u;
      if (this.stoneT <= 0 || Math.hypot(u.x - this.stoneAt.x, u.y - this.stoneAt.y) > 3.4) {
        this.stoneT = 0;
        this.stone.hidden = true;
      }
    }
    for (const l of this.later) l.t -= dt;
    const due = this.later.filter(l => l.t <= 0);
    if (due.length) {
      this.later = this.later.filter(l => l.t > 0);
      for (const l of due) l.f();
    }
  }

  // ------------------------------------------------------------ conversation
  private box(who: NpcId, text: string, choices: Choice[]) {
    const n = NPCS[who];
    const p = h('p.said');
    const row = h(
      'div.choices',
      null,
      choices.map(([s, f, c]) =>
        h('button.choice' + (c ? '.' + c : ''), { onclick: () => (this.ui.app.audio.ui('click'), f()) }, s),
      ),
    );
    row.classList.add('wait');
    const b = h(
      'div.talkbox',
      { role: 'dialog', 'aria-label': n.name, onclick: () => this.typing && (this.typing.t = 1e9) },
      h('div.portrait', null, face(n.model, 190)),
      h('div.words', null, h('h2', null, n.name, h('small', null, n.role)), p, row),
    );
    this.show('npc', b);
    this.typing = {
      el: p,
      s: text,
      t: 0,
      done: () => {
        row.classList.remove('wait');
        if (!this.ui.app.input.touch) row.querySelector('button')?.focus({ preventScroll: true });
      },
    };
    this.ui.app.audio.voice(who, text);
  }
  /** Say several things, one after another, and then something else happens. */
  private lines(who: NpcId, l: string[], end: () => void) {
    const next = (i: number) => {
      if (i >= l.length) return end();
      this.box(who, l[i], [['Go on', () => next(i + 1)]]);
    };
    next(0);
  }
  npc(id: NpcId, _u: number) {
    if (!NPCS[id]) return;
    const g = this.g;
    this.ui.closeAll();
    const met = 'met:' + id;
    if (!g.ch.seenTips.includes(met)) {
      g.ch.seenTips.push(met);
      const f = first(g.ch, id);
      g.heard('first:' + id);
      g.save();
      return this.lines(id, f.slice(0, -1), () => this.root(id, f[f.length - 1]));
    }
    // something has happened that they have not spoken of yet
    const s = saying(g.ch, id);
    if (s) {
      const f = s.say!.lines;
      g.ch.seenTips.push('told:' + s.id);
      g.heard('scene:' + s.id);
      g.save();
      return this.lines(id, f.slice(0, -1), () => this.root(id, f[f.length - 1]));
    }
    this.root(id, this.pick(NPCS[id].greet));
  }
  private pick<T>(l: readonly T[]): T {
    return l[Math.floor(Math.random() * l.length)];
  }
  private root(id: NpcId, text: string) {
    const g = this.g;
    const n = NPCS[id];
    const q = g.questsFor(id);
    const c: Choice[] = [];
    const back = (s?: string) => this.root(id, s ?? this.pick(n.greet));
    for (const d of q.done) c.push([d.name, () => this.pay(id, d), 'done']);
    for (const o of q.offer) c.push([o.name, () => this.offer(id, o), 'offer']);
    for (const a of q.active)
      c.push([
        `About ${a.name.charAt(0) === 'T' && a.name.startsWith('The ') ? 'the ' + a.name.slice(4) : a.name}`,
        () => this.about(id, a),
      ]);
    if (n.trade === 'leech') {
      const cost = g.refillCost();
      c.push([
        cost ? `Fill the phials (${num(cost)} gold)` : 'My phials are full',
        () =>
          cost && g.refill()
            ? back(
                this.pick([
                  'There. Gerald did most of it.',
                  'Drink up. Not that one. That one.',
                  'All topped up. Try to keep it on the inside.',
                ]),
              )
            : back(
                cost
                  ? 'Come back when your purse is as heavy as your boots.'
                  : 'So they are. Hildegard will be disappointed.',
              ),
        'trade',
      ]);
    } else if (n.trade === 'pit') c.push([n.tradeLabel!, () => this.begin(id), 'trade']);
    else if (n.trade) c.push([n.tradeLabel!, () => (this.close(), (this.ui.pages.shop as Shop).at(id)), 'trade']);
    // (nobody has an opinion on the small sun until it is in the lamp)
    const pool = n.gossip
      .map((p, i) => ({ k: p[0], s: p[1], i }))
      .filter(p => !p.k || (p.k === 'buriedsun' ? paid(g.ch, p.k) : g.q(p.k).s >= 2));
    if (pool.length)
      c.push([
        'What do you hear?',
        () => {
          const i = this.gossipAt[id] ?? Math.floor(Math.random() * pool.length);
          this.gossipAt[id] = i + 1;
          const p = pool[i % pool.length];
          g.heard(`gossip:${id}:${p.i}`);
          back(p.s);
        },
      ]);
    if (id === 'ysolde' && paid(g.ch, 'buriedsun')) c.push(['Sit with it a while', () => this.sit()]);
    c.push(['Goodbye', () => this.close(), 'quiet']);
    this.box(id, text, c);
  }
  /** An errand already taken. Whoever walked into it without being asked is told what they missed, once. */
  private about(id: NpcId, q: QuestDef) {
    const g = this.g,
      end = () =>
        this.box(id, q.remind, [
          ['Right', () => this.root(id, this.pick(NPCS[id].greet))],
          ['Goodbye', () => this.close(), 'quiet'],
        ]);
    if (g.ch.said?.includes('offer:' + q.id)) return end();
    g.heard('offer:' + q.id);
    this.lines(id, q.offer, end);
  }
  private offer(id: NpcId, q: QuestDef) {
    const g = this.g;
    this.lines(
      id,
      q.offer.slice(0, -1),
      () => (
        g.heard('offer:' + q.id),
        this.box(id, q.offer[q.offer.length - 1], [
          ['I will see to it', () => (g.accept(q.id), this.close()), 'offer'],
          [
            'Not now',
            () =>
              this.root(
                id,
                this.pick(['As you like. It will keep. Most things do, now.', 'I will ask again.', 'Suit yourself.']),
              ),
            'quiet',
          ],
        ])
      ),
    );
  }
  private pay(id: NpcId, q: QuestDef) {
    const g = this.g;
    this.lines(id, q.thanks.slice(0, -1), () => {
      g.turnIn(q.id);
      this.root(id, q.thanks[q.thanks.length - 1]);
    });
  }
  private begin(id: NpcId) {
    const g = this.g;
    const c = g.respecCost();
    this.box(
      id,
      c
        ? `You can lie down in it, if you like. You get up not knowing anything, and then you can know it differently. It is ${num(c)} gold. I am sorry. It is for the gravel.`
        : 'You can lie down in it, if you like. You get up not knowing anything, and then you can know it differently. It is free while you are still small.',
      [
        [
          'Lie down',
          () => {
            if (!g.respec())
              return this.root(id, 'It is only the gravel I have to pay for. The digging I do for nothing.');
            this.ui.app.audio.ui('learn');
            this.ui.hud.toast('Every point is yours to spend again', 'gold');
            this.root(id, 'There you are. How do you feel? Do not tell me. It is nicer not to know.');
          },
          'offer',
        ],
        ['Not today', () => this.root(id, 'That is all right. I will keep it dug.'), 'quiet'],
      ],
    );
  }

  // ------------------------------------------------------------ errands
  quest(id: string, k: string) {
    const q = QUEST[id];
    if (!q) return;
    const hud = this.ui.hud;
    if (k === 'new') hud.toast(`${q.name}: ${q.goal}`, 'gold');
    else if (k === 'done') hud.toast(`${q.name}: done. Go back to ${NPCS[q.giver].name}`, 'gold');
    else if (k === 'paid') hud.toast(q.reward, 'gold');
  }

  // ------------------------------------------------------------ reading
  read(title: string, text: string, k: string, lit?: string) {
    const g = this.g;
    if (k === 'stone') {
      this.stone.replaceChildren(h('p', null, text));
      this.stone.hidden = false;
      this.stoneT = 4 + text.length * 0.05;
      this.stoneAt = { x: g.u.x, y: g.u.y };
      this.ui.app.audio.ui('stone');
      return;
    }
    const l = lit ? LITANY[lit] : null;
    this.show(
      'book',
      h(
        'div.leafpage',
        { role: 'dialog', 'aria-label': title },
        h('h2', null, title),
        h('p', null, text),
        l
          ? h(
              'div.found',
              null,
              h('p', null, 'In the margin, in another hand:'),
              h('h3', null, l.name),
              h(
                'div.seq',
                null,
                l.seq.map(r => h('span', null, itemArt('relic_' + r, 32), RELIC[r].name)),
              ),
              h('p.dim', null, 'In a plain thing, in this order. It is in your journal now.'),
            )
          : null,
        h('button.btn', { onclick: () => this.close() }, 'Put it down'),
      ),
    );
    this.ui.app.audio.ui('page');
  }
  litany(id: string) {
    const l = LITANY[id];
    this.show(
      'book',
      h(
        'div.leafpage.spoken',
        { role: 'dialog', 'aria-label': l.name },
        h('p', null, 'It says something.'),
        h('h2', null, l.name),
        h(
          'ul',
          null,
          (l.mods as [never, number][]).map(m => h('li', null, say(m, this.g.ch.cls))),
        ),
        h('button.btn', { onclick: () => this.close() }, 'Amen'),
      ),
    );
    this.ui.app.audio.ui('jackpot');
  }

  // ------------------------------------------------------------ dying
  death(e: GameEvent) {
    const g = this.g;
    this.later.push({
      t: 1.7,
      f: () => {
        this.locked = true;
        const ch = g.ch;
        const lost = [e.gold ? `${num(e.gold)} gold` : '', e.xp ? 'some of what you had learned' : '']
          .filter(Boolean)
          .join(' and ');
        this.show(
          'dead',
          h(
            'div.tomb',
            { role: 'dialog', 'aria-label': 'You have died' },
            h('h2', null, ch.name),
            h('p.lvl', null, `Level ${ch.lvl}`),
            h('p.epitaph', null, `Who ${e.by}`),
          ),
          h(
            'div.after',
            null,
            e.mortal
              ? h(
                  'p',
                  null,
                  `You were mortal. That is all there is of this one: ${ch.name} cannot be played again, and what they carried went with them. The coffin in town is kept for whoever comes next.`,
                )
              : h(
                  'p',
                  null,
                  lost
                    ? `Pell has dug you a grave where you fell. ${lost.charAt(0).toUpperCase() + lost.slice(1)} went into it. You can go and get it back.`
                    : 'Pell has dug you a grave where you fell. There was nothing to put in it.',
                ),
            e.mercy
              ? h(
                  'p',
                  null,
                  `The dark has grown careless of you here: blows are ${e.mercy}% lighter until you are through.`,
                )
              : null,
            e.mortal
              ? h(
                  'button.btn.gold.verb',
                  { onclick: () => this.ui.app.quit() },
                  'Leave them here',
                  h('small', null, 'back to the title'),
                )
              : h(
                  'button.btn.gold.verb',
                  { onclick: () => (this.close(), this.ui.app.travel(() => g.respawn())) },
                  'Wake up in your coffin',
                  h('small', null, 'go on playing, in town'),
                ),
          ),
        );
        this.el.querySelector('button')?.focus({ preventScroll: true });
      },
    });
  }

  // ------------------------------------------------------------ the end, for now
  ending() {
    const app = this.ui.app;
    app.audio.ui('ending');
    app.epilogue('up', 'Go in at the gate', () => app.goHome());
  }
  /** The small dawn is over. The rest is told when the hero is not in the middle of something. */
  dusk(e: GameEvent) {
    const { ui, g } = this,
      app = ui.app;
    const due = () => app.g === g && g.inTown && g.ch.seenTips.includes(DUSK);
    const tell = () => {
      if (!due()) return;
      if (this.active || ui.anyOpen || ui.sheeted || ui.map.open) return void this.later.push({ t: 1, f: tell });
      app.epilogue('down', 'Go on', () => this.after(e.night, e.more));
    };
    this.later.push({ t: 2.5, f: tell });
  }
  /** Somebody who wants to stop here can stop here. The next Night is asked for, never begun. */
  private after(night: number, more: boolean) {
    const app = this.ui.app,
      back = (f?: () => void) => (this.close(), app.back(() => (this.g.scenes.told(), f?.())));
    this.locked = true;
    this.show(
      'tale',
      h('h2', { style: 'text-shadow: 0 2px 5px #000, 0 0 34px #000' }, NAME),
      h(
        'div.told',
        null,
        h(
          'p',
          null,
          more
            ? `That is the end of it, if you like. When you want a longer night, the bell has one: ${NIGHTS[Math.min(2, night + 1)].name}.`
            : 'There is no longer night than this one. You have seen all of them.',
        ),
      ),
      h(
        'div.acts',
        null,
        h('button.btn.gold', { onclick: () => back() }, 'Stay in Lanthorn'),
        more ? h('button.btn.quiet', { onclick: () => back(() => this.bells()) }, 'Ask the bell') : null,
      ),
    );
    this.el.querySelector('button')?.focus({ preventScroll: true });
  }
  /** The bells, open at the question that was asked. */
  private bells() {
    this.ui.open('bells');
    requestAnimationFrame(() =>
      [...this.ui.root.querySelectorAll('h3')]
        .find(q => q.textContent!.startsWith('Which night'))
        ?.scrollIntoView({ block: 'start' }),
    );
  }
  /** Ysolde, once the sun is in the lamp: the rest of a morning, or all of it over again. */
  private sit() {
    const { g } = this,
      app = this.ui.app;
    this.close();
    if (g.ch.seenTips.includes(DUSK)) g.dawnTown = Math.min(g.dawnTown, 0.05);
    else app.epilogue('all', 'Get up', () => app.back());
  }
  /** A story, one line at a time, with the scene behind it. `turn` is told which line has been reached. */
  tale(l: string[], last: string, turn: (i: number) => void, end: () => void) {
    const next = (i: number) => {
      if (i >= l.length) {
        this.close();
        return end();
      }
      this.locked = true;
      turn(i);
      const more = i < l.length - 1;
      this.show(
        'tale',
        h(
          'div.told',
          null,
          h('p', null, l[i]),
          h(
            'div.acts',
            null,
            h('button.btn.gold', { onclick: () => next(i + 1) }, more ? 'Go on' : last),
            more ? h('button.btn.quiet', { onclick: () => next(l.length) }, 'I know all this') : null,
          ),
        ),
      );
      this.el.querySelector('button')?.focus({ preventScroll: true });
    };
    next(0);
  }
}
