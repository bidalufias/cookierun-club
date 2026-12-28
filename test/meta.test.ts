import { describe, expect, it } from 'vitest';
import { MISSIONS, PAR, fresh, levelOf, load, missions, settle, stars, streakNow, type RunStats } from '../src/meta';

const ran = (o: Partial<RunStats> = {}): RunStats => ({ route: '3', done: true, time: 180, d: 3000, chips: 400, cookies: [0, 4], nears: 3, smashes: 0, jumps: 12, rolls: 6, rushes: 0, hearts: 2, ...o });

describe('what a run leaves behind', () => {
  it('banks the chips and fills in the cookie book, once per cookie', () => {
    const a = settle(fresh(), ran(), 20260105), b = settle(a.save, ran({ cookies: [4, 7] }), 20260105);
    expect(a.found).toEqual([0, 4]); expect(b.found).toEqual([7]); expect(b.save.book['3']).toEqual([0, 4, 7]); expect(b.save.chips).toBe(a.save.chips + 400 + b.bonus);
  });
  it('ticks off missions, pays for them, and deals a new one', () => {
    const r = settle(fresh(), ran(), 20260105); // 400 chips in one run and a cookie: the first and third are done
    expect(r.lines.map((l) => l.done)).toEqual([true, false, true]); expect(r.lines[1].n).toBe(12);
    expect(r.save.active.map((a) => a.i)).toEqual([3, 1, 4]); expect(r.bonus).toBe(MISSIONS[0].reward + MISSIONS[2].reward + 50);
    expect(missions(r.save)[1]).toMatchObject({ n: 12, goal: 20 });
    expect(settle(r.save, ran({ jumps: 9 }), 20260105).lines[1].done).toBe(true); // jumps add up across runs
  });
  it('keeps a streak for runs on back-to-back days, across a month end, and drops it after a day off', () => {
    let s = settle(fresh(), ran(), 20260130).save; expect(s.streak).toBe(1);
    s = settle(s, ran(), 20260130).save; expect(s.streak).toBe(1);
    s = settle(s, ran(), 20260131).save; s = settle(s, ran(), 20260201).save; expect(s.streak).toBe(3);
    expect(streakNow(s, 20260202)).toBe(3); expect(streakNow(s, 20260203)).toBe(0);
    expect(settle(s, ran(), 20260204).save.streak).toBe(1);
    expect(settle(fresh(), ran({ d: 120, done: false }), 20260130).save.streak).toBe(0); // a crash at the first corner is not a run
  });
  it('matches the speed star to the pace of each challenge and rejects exact ties',()=>{
    for(const route of ['3','5'] as const){
      const time=route==='3'?164:251;
      expect(stars(ran({route,time:time-1/120}))[2]).toBe(true);
      expect(stars(ran({route,time:time-1e-10}))[2]).toBe(false);
      expect(stars(ran({route,time,previousPace:true}))[2]).toBe(true);
      expect(stars(ran({route,time:route==='3'?170:265,previousPace:true}))[2]).toBe(false);
    }
  });
  it('gives a star each for finishing, for keeping every heart, and for beating par', () => {
    expect(stars(ran({ done: false }))).toEqual([false, false, false]); expect(stars(ran())).toEqual([true, false, false]);
    expect(stars(ran({ hearts: 3, time: PAR[3] - 1 }))).toEqual([true, true, true]);
    const s = settle(settle(fresh(), ran({ hearts: 3 }), 1).save, ran(), 1).save; expect(s.stars['3']).toBe(2);
  });
  it('climbs levels at a steady, slowing rate', () => {
    expect(levelOf(0)).toMatchObject({ level: 1, name: 'Newcomer', into: 0 }); let last = 0;
    for (let c = 0; c < 80000; c += 137) { const l = levelOf(c); expect(l.level).toBeGreaterThanOrEqual(last); expect(l.into).toBeLessThan(l.need); last = l.level; }
    expect(levelOf(1e6).name).toBe('KL Legend');
  });
  it('never runs out of missions', () => {
    let s = fresh(); for (let i = 0; i < 60; i++) s = settle(s, ran({ chips: 9000, cookies: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], nears: 99, jumps: 500, rolls: 500, smashes: 99, rushes: 9, hearts: 3, time: 100, route: i % 2 ? '3' : '5' }), 20260101 + (i % 28)).save;
    expect(s.next).toBeGreaterThan(MISSIONS.length * 2); expect(missions(s).every((m) => m.goal > 0 && !m.text.includes('#'))).toBe(true);
  });
  it('survives a save that has been tampered with or cut short', () => {
    for (const raw of [null, '', '{', '[]', '{"chips":-5,"active":[1,2]}', '{"chips":"lots","book":{"3":[1,1,99,"x"],"9":[1]},"stars":{"5":7},"active":[{"i":-1},{},{}]}']) {
      const s = load(raw); expect(s.chips).toBeGreaterThanOrEqual(0); expect(s.active).toHaveLength(3); expect(() => settle(s, ran(), 20260101)).not.toThrow();
    }
    expect(load('{"book":{"3":[1,1,99,"x"],"9":[1]},"stars":{"5":7}}')).toMatchObject({ book: { 3: [1] }, stars: { 5: 3 } });
    const s = settle(fresh(), ran(), 20260105).save; expect(load(JSON.stringify(s))).toEqual(s);
  });
});
