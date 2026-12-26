import { expect, it } from 'vitest';
import { FAR_SIGHTS, ROUTES } from '../src/sim/route';

const deg = (r: number) => (r * 180) / Math.PI;
// the 3 km goes once round. The 5 km crosses itself at Jalan TAR, a figure of eight, so its turns cancel out
it.each([['3', 360], ['5', 0]] as const)('the %s km leaves and returns to Dataran DBKL, and bends gently enough to run', (id, round) => {
  const r = ROUTES[id], a = r.spot(0), b = r.spot(r.finish - 0.01);
  expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1);
  expect(deg(r.heading(r.finish + 40) - r.heading(0))).toBeCloseTo(round, -1);
  let tight = 1e9; for (let d = 0; d < r.finish; d += 5) tight = Math.min(tight, 5 / Math.max(1e-9, Math.abs(r.heading(d + 5) - r.heading(d))));
  expect(tight).toBeGreaterThan(80); // metres of radius
});
it('the 5 km turns the way the map does: right, right, four lefts, straight through Dang Wangi, then right to the finish', () => {
  const r = ROUTES[5], turns = r.legs.slice(1).map((l) => Math.sign(Math.round(deg(r.heading(l.at + 60) - r.heading(l.at - 60)) / 25)) || 0);
  expect(turns).toEqual([1, 1, -1, -1, -1, -1, 0, 1]);
});
it('every landmark has its own block of street, in order', () => {
  for (const r of Object.values(ROUTES)) { const n = r.sights.map(([d]) => Math.floor(d / 40)); expect(new Set(n).size).toBe(n.length); expect([...n].sort((a, b) => a - b)).toEqual(n); }
});
it('the Twin Towers stand straight ahead on Jalan Ampang, as they do in real life', () => {
  const r = ROUTES[5], d = 2540 * r.scale, [x, y] = r.spot(d), off = deg(Math.atan2(FAR_SIGHTS.petronas[0] - x, FAR_SIGHTS.petronas[1] - y) - r.heading(d));
  expect(Math.abs(((off + 540) % 360) - 180)).toBeLessThan(15);
});
it('revisits the same Dang Wangi crossing on the 5 km loop', () => {
  const r = ROUTES[5], a = r.spot(1730), b = r.spot(4192);
  expect(Math.hypot(a[0]-b[0],a[1]-b[1])).toBeLessThan(1);
  expect(r.legs[r.legAt(1732)].street).toBe('dw');
  expect(r.legs[r.legAt(4194)].street).toBe('tr');
});
