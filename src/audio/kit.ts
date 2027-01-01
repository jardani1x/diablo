import type { Clip } from './dsp';
import { SR } from './dsp';

/** Keeps the sounds that have been made and asks for the ones that have not. */
export class Kit {
  private have = new Map<string, AudioBuffer>();
  private asked = new Set<string>();
  private worker: Worker | null = null;
  private slow: string[] = [];
  private turning = false;
  /** Told whenever a sound arrives. */
  onHave: (key: string) => void = () => {};

  private start() {
    if (this.worker || this.turning) return;
    try {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ k: string; c: Clip | null }>) => this.put(e.data.k, e.data.c);
      // some pages may not have helpers; then the sounds are made here, one between frames
      w.onerror = () => {
        w.terminate();
        this.worker = null;
        this.turning = true;
        this.slow = [...this.asked].filter(k => !this.have.has(k));
        this.turn();
      };
      this.worker = w;
    } catch {
      this.turning = true;
    }
  }
  private turn = async () => {
    const { make } = await import('./make');
    const go = () => {
      // a few milliseconds at a time, so that the picture hardly notices
      const t = performance.now();
      while (this.slow.length && performance.now() - t < 7) {
        const k = this.slow.shift()!;
        if (!this.have.has(k)) this.put(k, make(k));
      }
      setTimeout(go, this.slow.length ? 12 : 200);
    };
    go();
  };
  put(k: string, c: Clip | null) {
    if (!c) return;
    const b = new AudioBuffer({ length: c[0].length, numberOfChannels: c.length, sampleRate: SR });
    c.forEach((o, i) => b.copyToChannel(o as Float32Array<ArrayBuffer>, i));
    this.have.set(k, b);
    this.onHave(k);
  }
  /** Have these ready. `first` jumps the queue. */
  want(keys: string[], first = false) {
    const n = keys.filter(k => !this.asked.has(k));
    if (!n.length) return;
    for (const k of n) this.asked.add(k);
    const fresh = !this.worker && !this.turning;
    this.start();
    if (this.worker) this.worker.postMessage({ keys: n, first });
    else {
      this.slow = first ? [...n, ...this.slow] : [...this.slow, ...n];
      if (fresh) void this.turn();
    }
  }
  /** The sound if it is ready; if not, it will be next time. */
  get(k: string): AudioBuffer | undefined {
    const b = this.have.get(k);
    if (!b) this.want([k], true);
    return b;
  }
  drop(test: (k: string) => boolean) {
    for (const k of [...this.have.keys()])
      if (test(k)) {
        this.have.delete(k);
        this.asked.delete(k);
      }
  }
}
