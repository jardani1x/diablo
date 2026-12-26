/** Speed bonuses give less the more there is of them. The same curve as sim/world.ts, as a multiplier. */
export const haste = (v: number) => (v >= 0 ? 1 + (120 * v) / (120 + v) / 100 : Math.max(0.3, 1 + v / 100));
