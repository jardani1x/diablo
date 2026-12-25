import { portable } from './portable';
import { Game, outfit } from './sim/game';
import { Char, newChar } from './sim/character';
import type { ClassId } from './data/classes';
import { EPILOGUE, INTRO } from './data/quests';
import { Stage } from './render/stage';
import { ShotName, Vigil } from './render/vigil';
import { durable, Saves, Settings } from './save';
import { Sound } from './audio/sound';
import { Account } from './cloud/account';
import { Input } from './ui/input';
import { Ui } from './ui/ui';
import { Title } from './ui/title';
import { h } from './ui/dom';

const STEP = 1 / 60;

/** Owns the loop and everything that outlives one character. */
export class App {
  g: Game | null = null;
  state: 'title' | 'play' = 'title';
  set: Settings = Saves.settings();
  /** First of all: it decides whose heroes these are. */
  account = new Account();
  /** Who is being played, from the moment the coffin opens until the last save. */
  private playing: string | null = null;
  stage: Stage;
  audio: Sound;
  input: Input;
  ui!: Ui;
  title: Title;
  /** The moor behind the title, the opening and the ending. */
  vigil!: Vigil;
  /** True while a story is being told there in the middle of a game. */
  scene = false;
  /** Seconds since the page opened, for anything that only needs to wobble. */
  t = 0;
  private acc = 0;
  private last = 0;
  private leaving = false;
  private veil = h('div#veil');
  private W = 0;
  private H = 0;
  private dpr = 0;

  constructor(public view: HTMLCanvasElement, public root: HTMLElement) {
    this.stage = new Stage(view, './');
    this.audio = new Sound(this.set);
    this.input = new Input(this, view);
    this.ui = new Ui(this);
    this.title = new Title(this);
    root.append(this.ui.root, this.title.el, this.veil);
    this.stage.sink = e => {
      this.ui.event(e);
      this.audio.event(e, this.g!);
    };
    const ac = this.account;
    ac.live = () => this.playing;
    ac.table = {
      get: () => (this.playing && this.g ? this.g.store : null),
      set: s => {
        const g = this.g;
        if (!this.playing || !g) return;
        this.ui.bag.cancelCarry(); // what was on the pointer may have been taken out by another device
        s = JSON.parse(JSON.stringify(s)) as typeof s;
        Saves.adopt([g.ch], s);
        Object.assign(g.store, { late: undefined }, s);
        this.ui.dirty = true;
      },
    };
    ac.onchange = () => this.title.account();
    ac.onsync = r => {
      if (r.behind) this.putDown();
      else if (r.down || r.twins.length) this.title.account(true);
      if (this.state === 'play') for (const s of ac.news.splice(0)) this.ui.hud.toast(s, 'gold');
    };
    const keep = () => this.g && this.save();
    addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        keep();
        this.input.release();
      }
      this.audio.hush(document.hidden);
      this.last = performance.now();
    });
    view.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      keep();
      this.broke('The light went out', 'The browser took the picture away, which it does when it runs short of graphics memory. Your character is safe.');
    });
    this.applySettings();
    this.size();
  }

  /** Narrow windows get the thumb layout even with a mouse. */
  get compact() {
    return !!this.input?.touch || this.W < 640;
  }

  async load(progress: (k: number) => void) {
    await this.stage.load(progress, './');
    this.vigil = new Vigil(this.stage);
    this.applySettings();
    this.size(true);
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  private size(force = false) {
    const w = Math.max(200, innerWidth);
    const hgt = Math.max(200, innerHeight);
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (!force && w === this.W && hgt === this.H && dpr === this.dpr) return;
    this.W = w;
    this.H = hgt;
    this.dpr = dpr;
    document.body.classList.toggle('compact', this.compact);
    if (this.stage.ready) this.stage.resize(w, hgt, dpr);
    this.ui.resize(w, hgt, dpr);
  }

  keepSettings() {
    Saves.putSettings(this.set);
  }
  applySettings() {
    const s = this.set;
    const st = this.stage;
    this.keepSettings();
    st.zoom = s.zoom;
    st.shakeK = s.calm ? 0 : s.shake;
    st.retro = s.retro ? 1 : 0;
    st.blood = s.blood;
    if (st.ready) st.fx.calm = s.calm; // (applied once before the scene has loaded, and again after)
    st.auto = s.quality === 'auto';
    if (this.g) { this.g.gather = s.gather; this.g.tireless = !s.stamina; }
    if (this.vigil) this.vigil.calm = s.calm;
    if (st.ready && s.quality !== 'auto' && st.tier !== s.quality) st.setTier(s.quality);
    document.body.classList.toggle('plain', s.plain);
    document.body.classList.toggle('calm', s.calm);
    this.audio.apply();
  }

  // ------------------------------------------------------------ characters
  create(name: string, cls: ClassId, mortal: boolean) {
    const c = newChar(name, cls, mortal);
    // the story is told in front of the coffin they are about to climb out of
    const shots: ShotName[] = ['fall', 'ridge', 'spade', 'dug', 'wake'];
    this.title.hide();
    this.tell(INTRO, shots, 'Pick up the lantern', () => {
      c.seenTips.push('intro');
      this.play(c, true);
    });
  }
  /** Tell a story over the moor, one picture to a line. */
  tell(lines: string[], shots: ShotName[], last: string, end: () => void, page = 's', from = 0) {
    const v = this.vigil;
    this.scene = true;
    v.top = 0;
    v.bottom = 0.2;
    v.begin(shots[0], this.g?.ch ?? null);
    this.ui.root.classList.add('telling');
    this.audio.stage(page + from);
    this.ui.talk.tale(
      lines,
      last,
      i => {
        this.audio.stage(page + Math.min(from + i, 4));
        if (i) v.go(shots[Math.min(i, shots.length - 1)], false);
      },
      end
    );
  }
  private untell() {
    this.scene = false;
    this.audio.stage('title');
    this.ui.root.classList.remove('telling');
    this.vigil.end();
  }
  /**
   * The end of a Night. `up` is the way back out, and stops at the gate: the dawn itself happens in Lanthorn, with the
   * hero standing in it. `down` is what comes after that. `all` is for whoever asks to hear it again.
   */
  epilogue(part: 'up' | 'down' | 'all', last: string, then: () => void) {
    const [a, b] = { up: [0, 2], down: [3, 5], all: [0, 5] }[part];
    this.travel(() => this.tell(EPILOGUE.slice(a, b), (['coal', 'walk', 'dawn', 'yawn', 'below'] as ShotName[]).slice(a, b), last, then, 'e', a));
  }
  /** Back to the world as it was left, with the story put away. */
  back(then?: () => void) {
    this.travel(() => {
      this.untell();
      then?.();
    });
  }
  goHome() {
    this.back(() => this.g?.goHome());
  }
  /** The hero has been played further on another device while this one lay idle. Fetch that one instead of going on with an old one. */
  private putDown() {
    if (!this.g || this.leaving) return;
    const name = this.g.ch.name;
    this.travel(() => {
      this.close();
      void this.account.sync();
      this.ui.hud.toast(`${name} has been played on another device. Here they are as you left them there.`, 'gold');
    });
  }
  play(ch: Char, fresh = false) {
    if (this.playing || this.waiting || this.leaving) return;
    if (fresh) return this.begin(ch, true);
    this.waiting = true;
    this.veil.classList.add('on');
    void this.account.fresh(2500).then(() => {
      this.waiting = false;
      this.begin(Saves.list().find(c => c.id === ch.id) ?? ch, false);
    });
  }
  private waiting = false;
  private begin(ch: Char, fresh: boolean) {
    if (this.leaving) return this.veil.classList.remove('on');
    this.playing = ch.id;
    portable.hold();
    const store = Saves.store();
    Saves.adopt([ch], store);
    if (fresh) outfit(ch);
    const g = new Game(ch, store);
    g.gather = this.set.gather;
    g.tireless = !this.set.stamina;
    this.travel(() => {
      this.g = g;
      g.onSave = () => this.save();
      g.gate = f => this.travel(f);
      this.untell();
      this.stage.reset();
      this.ui.reset();
      g.start();
      this.state = 'play';
      this.title.hide();
      this.ui.root.classList.add('live');
      this.acc = 0;
      this.save();
    });
  }
  save() {
    const g = this.g;
    if (!g) return;
    Saves.put(g.ch);
    Saves.putStore(g.store);
    this.account.soon();
    if (!durable && !this.warned && !this.leaving && this.state === 'play') {
      this.warned = true;
      this.ui.hud.toast('This browser has no room to keep your character. Options has a way to copy it out.', 'bad');
    }
  }
  private warned = false;
  quit() {
    this.save();
    this.travel(() => {
      this.close();
      this.account.soon(0);
    });
  }
  private close() {
    this.ui.reset();
    this.untell();
    this.stage.reset();
    this.g = null;
    this.playing = null;
    this.state = 'title';
    this.ui.root.classList.remove('live');
    this.title.show();
  }
  press(p: string) {
    if (this.g && !this.ui.modal) this.g.ctl.i.press.push(p);
  }

  /** Close the shutter, do something slow, and open it again. */
  travel(go: () => void) {
    if (this.leaving) return;
    this.leaving = true;
    this.input?.release();
    this.veil.classList.add('on');
    setTimeout(() => {
      try {
        go();
      } finally {
        this.acc = 0;
        // two frames, and then its ground: the new place is to be really there before it is shown
        const open = () => {
          this.leaving = false;
          this.last = performance.now();
          this.veil.classList.remove('on');
        };
        requestAnimationFrame(() => requestAnimationFrame(() => void this.stage.settled().then(open, open)));
      }
    }, this.set.calm ? 60 : 260);
  }

  /** Out in the dark the world waits while you read. */
  get held() {
    const g = this.g;
    if (!g || g.inTown || g.dead) return false;
    return this.ui.talk.active || this.ui.sheeted || (this.set.hold && (this.ui.anyOpen || this.ui.map.open));
  }

  /** Say plainly that something has gone wrong. What can be kept has been kept by then. */
  private broke(title: string, text: string) {
    if (this.stopped) return;
    this.stopped = true;
    this.input.release();
    this.audio.hush(true);
    const b = document.createElement('button');
    b.className = 'btn gold';
    b.textContent = 'Light it again';
    b.onclick = () => location.reload();
    const p = document.createElement('p');
    p.textContent = text;
    const h = document.createElement('h2');
    h.textContent = title;
    const el = document.createElement('div');
    el.id = 'broke';
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-label', title);
    el.append(h, p, b);
    this.root.append(el);
    b.focus();
  }
  private stopped = false;
  private faults = 0;
  private frame = (now: number) => {
    if (this.stopped) return;
    requestAnimationFrame(this.frame);
    try {
      this.step(now);
      this.faults = Math.max(0, this.faults - 0.02);
    } catch (e) {
      console.error(e);
      // one bad frame passes; a run of them does not
      if (++this.faults >= 4) this.broke('The light went out', 'Something in the game broke, and it cannot go on. Your character was kept as of the last save, a few moments ago.');
    }
  };
  private step(now: number) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (dt <= 0) return;
    this.t += dt;
    this.size();
    const g = this.g;
    if (this.state !== 'play' || !g || this.scene) {
      this.title.frame();
      this.vigil.frame(dt);
      this.ui.talk.update(dt);
      this.audio.update(dt, null);
      return;
    }
    this.input.frame(dt);
    const run = !this.held && !this.leaving;
    if (run) {
      this.acc += dt;
      const lv = g.level;
      while (this.acc >= STEP) {
        this.acc -= STEP;
        g.step();
        if (g.level !== lv || this.leaving) this.acc = 0;
      }
    }
    this.stage.frame(g, run ? dt : 0, this.acc / STEP);
    this.ui.update(dt, this.t);
    this.audio.update(dt, g);
  }
}
