/** Metres across the screen at arm's length from the hero, for each unit of width over height. */
const ACROSS = 8.35;
/** An upright phone shows at least so many of them, and never stands further off than this. */
const WANT = 6.2,
  MOST = 1.6;
/** How many times further off the camera stands on a narrow screen. A wide one shows enough as it is. */
export const standBack = (aspect: number) => Math.max(1, Math.min(MOST, WANT / (ACROSS * Math.max(0.1, aspect))));
