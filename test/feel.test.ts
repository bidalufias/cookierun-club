import { describe, expect, it } from 'vitest';
import { Course, LANE } from '../src/sim/course';
import { ROUTES } from '../src/sim/route';
import { JUMP, ROLL, STEP, Sim } from '../src/sim/sim';
import { run } from './bot';

const open = () => { const s = new Sim(1, ROUTES[5]); s.course.obs.length = 0; s.course.chips.length = 0; for (let i = 0; i < 240; i++) s.step(STEP); return s; };

describe('how the runner moves', () => {
  it('jumps to a fixed height, and comes down faster than it went up', () => {
    const s = open(); s.jump(); let top = 0, up = 0, down = 0;
    for (let i = 0; i < 240 && (s.air || i < 2); i++) { const y = s.y; s.step(STEP); if (s.y > y) up += STEP; else if (s.air) down += STEP; top = Math.max(top, s.y); }
    expect(top).toBeGreaterThan(JUMP.h - 0.05); expect(top).toBeLessThan(JUMP.h + 0.05);
    expect(down).toBeLessThan(up); expect(up + down).toBeGreaterThan(0.44); expect(up + down).toBeLessThan(0.62);
  });
  it('covers a longer stretch of road per jump as the pace rises, but not twice as long', () => {
    const len = (d: number) => { const s = open(); s.d = d; for (let i = 0; i < 600; i++) s.step(STEP); const a = s.d; s.jump(); s.step(STEP); while (s.air) s.step(STEP); return s.d - a; };
    const slow = len(0), fast = len(4200); expect(fast).toBeGreaterThan(slow); expect(fast).toBeLessThan(slow * 1.7);
  });
  it('changes lane quickly, without sliding past the new one', () => {
    const s = open(); s.move(1); let most = 0, t = 0, at = 0;
    for (let i = 0; i < 120; i++) { s.step(STEP); t += STEP; most = Math.max(most, s.x); if (!at && s.x > LANE * 0.9) at = t; }
    expect(at).toBeGreaterThan(0.05); expect(at).toBeLessThan(0.17); expect(most).toBeLessThanOrEqual(LANE + 1e-6); expect(s.x).toBe(LANE);
  });
  it('takes the second of two quick swipes without waiting for the first to finish', () => {
    const s = open(); s.move(-1); for (let i = 0; i < 4; i++) s.step(STEP); s.move(1); s.move(1); for (let i = 0; i < 120; i++) s.step(STEP);
    expect(s.x).toBe(LANE);
  });
  it('cuts a jump short with a swipe down, and a roll short with a swipe up', () => {
    const a = open(); a.jump(); for (let i = 0; i < 20; i++) a.step(STEP); a.duck(); let n = 0; while (a.air && n++ < 200) a.step(STEP);
    expect(n * STEP).toBeLessThan(0.2); expect(a.slide).toBeGreaterThan(0);
    const b = open(); b.duck(); b.step(STEP); expect(b.slide).toBeGreaterThan(ROLL - 0.05); b.jump(); b.step(STEP); expect(b.air).toBe(true); expect(b.slide).toBe(0);
  });
});

describe('choc chips', () => {
  it.each(['3', '5'] as const)('reward the safe line and leave side trails for another run on %s km', (route) => {
    for (let seed = 1; seed <= 6; seed++) {
      const r = run(seed, 'safe', true, route);
      const end=new Course(seed,ROUTES[route],8).chips.at(-1)!.id;
      const main=r.course.chips.filter(q=>q.id<=end);
      expect(main.length).toBeGreaterThan(Number(route)*190);
      expect(main.filter(q=>q.taken).length/main.length).toBeGreaterThan(.9);
      expect(r.chips).toBeGreaterThan(Number(route)*200);
      expect(r.course.chips.filter(q=>q.id>end && !q.taken).length).toBeGreaterThan(Number(route)*40);
      expect(r.hearts).toBe(3);
      expect(r.done).toBe(true);
    }
  });
  it('come in order along the road, and never share a spot with a cookie or a pick-up', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { chips, eggs, powers } = new Sim(seed, ROUTES[5]).course; expect(chips.every((c, i, a) => !i || a[i - 1].d <= c.d)).toBe(true);
      for (const o of [...eggs, ...powers]) expect(chips.some((c) => c.lane === o.lane && Math.abs(c.d - o.d) < 1.5 && Math.abs(c.y - ('y' in o ? o.y : 1.15)) < 0.8)).toBe(false);
    }
  });
  it('give the runner room for a first lane choice', () => {
    for (let seed = 1; seed <= 40; seed++) for (const id of ['3', '5'] as const) expect(new Sim(seed, ROUTES[id]).course.obs[0].d).toBeGreaterThan(80);
  });
  it('draw in passing side trails and leave overhead chips in the same lane alone', () => {
    const s = new Sim(2, ROUTES[3]); s.course.obs.length = 0; s.course.powers.length = 0; s.magnet = 999; s.move(1);
    while (s.d < 1500) s.step(STEP);
    const passed = s.course.chips.filter((c) => c.d < s.d - 5); expect(passed.length).toBeGreaterThan(200);
    for(const c of passed) {
      expect(c.taken).toBe(c.lane!==1 || Math.abs(c.y-.9)<1.2);
      expect(c.pullAt!==undefined).toBe(c.lane!==1);
    }
  });
});
