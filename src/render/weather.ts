import { MODE, SP, SpriteBatch } from './batch';
import { GroundInk, SHAPE } from './ink';
import type { ZoneLook } from './looks';

const N = 150;
const H = (i: number, k: number) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const mod = (a: number, b: number) => ((a % b) + b) % b;
/** Air. No particle has any memory: each one's place is a function of the clock, wrapped in a box that follows the camera. */
export class Weather {
  k = 0;
  kind = '';
  private t = 0;
  draw(
    B: SpriteBatch,
    ink: GroundInk,
    look: ZoneLook,
    x: number,
    y: number,
    g: number,
    dt: number,
    detail: number,
    h: (x: number, y: number) => number,
  ) {
    this.t += dt;
    const t = this.t,
      w = look.wind;
    const n = Math.round(N * detail);
    const S = 22,
      Z = 7;
    const put = (
      i: number,
      vx: number,
      vy: number,
      vz: number,
      f: (X: number, Yh: number, Y: number, e: number, q: number) => void,
    ) => {
      const X = x + mod(H(i, 1) * S + vx * t - x, S) - S / 2,
        Y = y + mod(H(i, 2) * S + vy * t - y, S) - S / 2;
      const zz = mod(H(i, 3) * Z + vz * t, Z);
      const e =
        Math.min(1, zz * 1.4, (Z - zz) * 0.8) *
        Math.min(1, (S / 2 - Math.abs(X - x)) * 0.6, (S / 2 - Math.abs(Y - y)) * 0.6);
      if (e > 0) f(X, g + zz, Y, e, H(i, 4));
    };
    switch (look.weather) {
      case 'motes':
        for (let i = 0; i < n * 0.32; i++)
          put(i, 0.25 * w, 0.18 * w, 0.05 * Math.sin(i), (X, z, Y, e, q) => {
            const b = Math.max(0, Math.sin(t * (0.5 + q) + q * 40));
            B.put(
              X + Math.sin(t * 0.7 + q * 9) * 0.5,
              z,
              Y + Math.cos(t * 0.6 + q * 7) * 0.5,
              0.035,
              SP.orb,
              1.1,
              1,
              0.5,
              e * b * b * 0.8,
              0,
              1,
            );
          });
        break;
      case 'dust':
        for (let i = 0; i < n * 0.4; i++)
          put(i, 0.12, 0.07, -0.05, (X, z, Y, e, q) =>
            B.put(
              X + Math.sin(t * 0.5 + q * 9) * 0.3,
              z,
              Y + Math.cos(t * 0.4 + q * 7) * 0.3,
              0.018 + q * 0.016,
              SP.orb,
              0.5,
              0.42,
              0.32,
              e * 0.55,
              0,
              0.6,
              0,
              1,
              0,
              0,
              0,
              0.9,
            ),
          );
        break;
      case 'embers':
        for (let i = 0; i < n * 0.6; i++)
          put(i, 0.3, 0.2, 0.55, (X, z, Y, e, q) => {
            const b = 0.5 + 0.5 * Math.sin(t * 6 * (0.5 + q) + q * 30);
            B.put(
              X + Math.sin(t * 1.3 + q * 9) * 0.4,
              z,
              Y + Math.cos(t * 1.1 + q * 7) * 0.4,
              0.022 + q * 0.02,
              SP.orb,
              2.4,
              1.2,
              0.3,
              e * (0.35 + 0.65 * b),
              0,
              1,
            );
          });
        break;
      case 'ash':
        for (let i = 0; i < n; i++)
          put(i, 0.9 * w, 0.4 * w, -0.5 - H(i, 5) * 0.4, (X, z, Y, e, q) => {
            const hot = q > 0.86;
            B.put(
              X + Math.sin(t * 1.1 + q * 9) * 0.4,
              z,
              Y + Math.cos(t * 0.9 + q * 7) * 0.4,
              hot ? 0.028 : 0.03 + q * 0.03,
              hot ? SP.orb : SP.chip,
              hot ? 2.2 : 0.42,
              hot ? 0.8 : 0.38,
              hot ? 0.15 : 0.35,
              e * 0.85,
              t * (1 + q * 3) + q * 9,
              hot ? 1 : 0,
              0,
              1,
              0,
              0,
              0,
              hot ? 0 : 0.9,
            );
          });
        break;
      case 'leaves':
        for (let i = 0; i < n * 0.16; i++)
          put(i, 0.5 * w, 0.3 * w, -0.45, (X, z, Y, e, q) =>
            B.put(
              X + Math.sin(t * 1.6 + q * 9) * 0.7,
              z,
              Y + Math.cos(t * 1.2 + q * 7) * 0.7,
              0.075,
              SP.leaf,
              0.3,
              0.2,
              0.07,
              e,
              t * 2.2 * (q - 0.5) + q * 9,
              0,
              0,
              0.5 + 0.5 * Math.abs(Math.sin(t * 2 + q * 9)),
              0,
              0,
              0,
              0.95,
            ),
          );
        for (let i = 0; i < n * 0.2; i++)
          put(i + 300, 0.1, 0.1, 0.06, (X, z, Y, e, q) => {
            const b = Math.max(0, Math.sin(t * (0.6 + q) + q * 40));
            B.put(X, z * 0.6 + g * 0.4, Y, 0.032, SP.orb, 0.6, 1.4, 0.5, e * b * b, 0, 1);
          });
        break;
      case 'rain':
        for (let i = 0; i < n * 1.2; i++)
          put(i, 3.2 * w, 1.6 * w, -15 - H(i, 5) * 4, (X, z, Y, e) =>
            B.put(
              X,
              z,
              Y,
              0.26,
              SP.streak,
              0.55,
              0.66,
              0.72,
              e * 0.42,
              0,
              0.35,
              MODE.vel,
              0.0,
              3.2 * w,
              -16,
              1.6 * w,
              0.8,
            ),
          );
        for (let i = 0; i < 26 * detail; i++) {
          const c = 0.6 + H(i, 6) * 0.5;
          const q = t / c + H(i, 7);
          const s = Math.floor(q),
            p = q - s;
          const X = x + (H(i + s * 57, 8) - 0.5) * 17,
            Y = y + (H(i + s * 57, 9) - 0.5) * 17;
          ink.add(X, Y, 0.3, 0, SHAPE.ripple, 0, 0, 0, 0, 0.07, 0.085, 0.09, p, 0.3);
          if (p < 0.18)
            B.put(
              X,
              h(X, Y) + 0.06,
              Y,
              0.09,
              SP.splat2,
              0.6,
              0.7,
              0.75,
              0.5 * (1 - p / 0.18),
              H(i, 3) * 6,
              0.4,
              MODE.up,
              1,
              0,
              0,
              0,
              0.8,
            );
        }
        break;
      case 'drip':
        for (let i = 0; i < 14 * detail; i++) {
          const c = 1.3 + H(i, 6) * 1.8;
          const q = t / c + H(i, 7);
          const s = Math.floor(q),
            p = q - s;
          const X = x + (H(i + s * 57, 8) - 0.5) * 16,
            Y = y + (H(i + s * 57, 9) - 0.5) * 14;
          const f = p * c;
          const fall = 0.75;
          if (f < fall) {
            const z = 6 * (1 - (f / fall) * (f / fall));
            B.put(X, h(X, Y) + z, Y, 0.12, SP.tear, 0.7, 0.9, 1, 0.7, Math.PI, 0.4, MODE.vel, 0.03, 0, -9 * f, 0, 0.7);
          } else
            ink.add(X, Y, 0.55, 0, SHAPE.ripple, 0, 0, 0, 0, 0.09, 0.12, 0.13, Math.min(1, (f - fall) / 0.55), 0.3);
        }
        for (let i = 0; i < n * 0.25; i++)
          put(i, 0.1, 0.06, -0.03, (X, z, Y, e, q) =>
            B.put(X, z, Y, 0.02 + q * 0.015, SP.orb, 0.36, 0.5, 0.52, e * 0.5, 0, 0.6, 0, 1, 0, 0, 0, 0.8),
          );
        break;
      case 'spores':
        for (let i = 0; i < n * 0.5; i++)
          put(i, 0.2, 0.1, 0.12, (X, z, Y, e, q) =>
            B.put(X + Math.sin(t * 0.8 + q * 9) * 0.4, z, Y, 0.03, SP.orb, 0.6, 0.9, 0.4, e * 0.6, 0, 0.9),
          );
        break;
    }
  }
}
