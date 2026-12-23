export type Rng = () => number;

/** mulberry32: small, fast, and identical on every device, so a seed is a route. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)];

/** Everyone in Malaysia gets the same daily route, rolling over at midnight KL time (UTC+8). */
export function dailySeed(now = Date.now()): number {
  return Number(new Date(now + 8 * 3600e3).toISOString().slice(0, 10).replaceAll('-', ''));
}
