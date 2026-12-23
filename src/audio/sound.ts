import type { Settings } from '../save';
import type { Game } from '../sim/game';
import type { StageEvent } from '../render/stage';

/** Placeholder until the synthesiser is written: the same doors, nobody behind them. */
export class Sound {
  constructor(private set: Settings) {}
  unlock() {}
  apply() {
    void this.set;
  }
  hush(_on: boolean) {}
  ui(_id: string) {}
  voice(_who: string, _text: string) {}
  event(_e: StageEvent, _g: Game) {}
  update(_dt: number, _g: Game | null) {}
}
