import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { FINISH } from '../src/sim/course';
import { dailySeed } from '../src/sim/rng';
import { run } from './bot';

describe('a run', () => {
  it('ends early if you do nothing', () => {
    for (let s = 1; s <= 15; s++) { const r = run(s, 'none'); expect(r.dead).toBe(true); expect(r.d).toBeLessThan(700); }
  });
  it('takes between 1:30 and 2:30 to finish cleanly', () => {
    for (let s = 1; s <= 10; s++) { const r = run(s, 'safe', true); expect(r.done).toBe(true); expect(r.t).toBeGreaterThan(90); expect(r.t).toBeLessThan(150); }
  });
  it('is identical for everyone on the same route', () => {
    const a = run(77, 'hunt', true), b = run(77, 'hunt', true);
    expect([a.t, a.found, a.trace]).toEqual([b.t, b.found, b.trace]);
  });
  it('costs a heart per crash, and three ends it', () => {
    const s = run(3, 'none'), hits = s.events.filter((e) => e.t === 'hurt' || e.t === 'crash').map((e) => e.t);
    expect(hits).toEqual(['hurt', 'hurt', 'crash']);
  });
});
it('hides ten different cookies, two per district', () => {
  for (let s = 1; s < 200; s++) {
    const { eggs } = new Sim(s).course;
    expect(eggs.map((e) => e.kind)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(eggs.every((e) => e.d < FINISH)).toBe(true);
  }
});
it('rolls the daily route over at midnight in Kuala Lumpur', () => {
  expect(dailySeed(Date.UTC(2026, 0, 1, 15, 59))).toBe(20260101);
  expect(dailySeed(Date.UTC(2026, 0, 1, 16, 0))).toBe(20260102);
});
it('smashes through anything during a Sugar Rush', () => {
  const sim = new Sim(5); sim.rush = 6;
  while (sim.t < 5) sim.step();
  expect(sim.hearts).toBe(3); expect(sim.smashes).toBeGreaterThan(0);
});
