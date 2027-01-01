/**
 * The other side of tools/physics/falls.cpp: Jolt Physics, cut down to what falls. It is fetched once somebody is playing, and the game is
 * the same without it: whoever cannot have it sees the dead lie down as they always did.
 */
interface Raw {
  memory: WebAssembly.Memory;
  f_io(): number;
  f_words(): number;
  f_open(gravity: number): void;
  f_ground(triangles: number): number;
  f_body(shape: number, points: number): number;
  f_joint(kind: number, a: number, b: number): number;
  f_drop(body: number): void;
  f_step(dt: number): number;
  _initialize(): void;
}
/** Somewhat more than the world's: everybody is seen from far off, and a true fall looks slow from there. */
const GRAVITY = -13.5;

export class Jolt {
  /** How many numbers fit through at once. */
  readonly words: number;
  private at: number;
  private view: Float32Array;
  constructor(private raw: Raw) {
    raw._initialize();
    raw.f_open(GRAVITY);
    this.at = raw.f_io();
    this.words = raw.f_words();
    this.view = new Float32Array(raw.memory.buffer, this.at, this.words);
  }
  /** What is said and what is answered. Ask for it again after every call: the memory may have moved. */
  get io(): Float32Array {
    if (this.view.buffer !== this.raw.memory.buffer)
      this.view = new Float32Array(this.raw.memory.buffer, this.at, this.words);
    return this.view;
  }
  ground(triangles: number) {
    return this.raw.f_ground(triangles);
  }
  body(shape: 0 | 1 | 2, points = 0) {
    return this.raw.f_body(shape, points);
  }
  joint(kind: 0 | 1, a: number, b: number) {
    return this.raw.f_joint(kind, a, b);
  }
  drop(body: number) {
    this.raw.f_drop(body);
  }
  /** One step; how many still move. Then body n lies at io[n * 8]: awake, x y z, and its turn. */
  step(dt: number) {
    return this.raw.f_step(dt);
  }
}
/** A bare program asks its host for very little: the time, and a word when it has taken more memory. */
const host = (): WebAssembly.Imports => ({
  env: { emscripten_notify_memory_growth: () => {} },
  wasi_snapshot_preview1: { clock_time_get: () => 0, environ_sizes_get: () => 0, environ_get: () => 0 },
});
export async function openJolt(file: BufferSource): Promise<Jolt> {
  const { instance } = await WebAssembly.instantiate(file, host());
  return new Jolt(instance.exports as unknown as Raw);
}
