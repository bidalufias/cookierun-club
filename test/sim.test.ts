import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { run } from './bot';
import { dailySeed } from '../src/sim/rng';

describe('course', () => {
  it('punishes doing nothing', () => {
    for (let s = 1; s <= 20; s++) expect(run(s, 500, false).dead).toBe(true);
  });
  it('gives everyone the same route for the same seed', () => {
    const a = run(77, 1500, true), b = run(77, 1500, true);
    expect([a.score, a.cookies, a.t]).toEqual([b.score, b.cookies, b.t]);
  });
});
it('rolls the daily route over at midnight in Kuala Lumpur', () => {
  expect(dailySeed(Date.UTC(2026, 0, 1, 15, 59))).toBe(20260101);
  expect(dailySeed(Date.UTC(2026, 0, 1, 16, 0))).toBe(20260102);
});
describe('rush', () => {
  it('smashes through what would otherwise end the run', () => {
    const sim = new Sim(5); sim.rush = 6;
    while (sim.t < 5) sim.step();
    expect(sim.dead).toBe(false);
    expect(sim.smashes).toBeGreaterThan(0);
  });
});
