import { expect, it } from 'vitest';
import { AinaHome, AinaRun, lift } from '../src/gfx/aina';
import data from '../src/assets/aina/poses.json';
import { Sim } from '../src/sim/sim';
import { ROUTES } from '../src/sim/route';

function start() {
  const s = new Sim(4, ROUTES[3]), runner = new AinaRun();
  function tick(n:number) {
    for(let i=0;i<n;i++) {
      s.step();
      for(const event of s.events.splice(0)) runner.event(event,s);
    }
    return runner.pose(s, s.t*11,0);
  }
  tick(40);
  return {s,tick};
}
it('keeps the start screen still when requested and cycles full warm-ups on tap',()=>{
  const home = new AinaHome();
  expect(home.pose(20,true)).toBe('HE01');
  expect(home.pose(.25,false)).toBe('HE04');
  home.next();
  expect(home.pose(0,false)).toBe('SH01');
  const ids = new Set<string>();
  for(let i=0;i<4000;i++) ids.add(home.pose(.01,false));
  for (const steps of Object.values(data.warm)) for(const [id] of steps) expect(ids.has(String(id))).toBe(true);
});
it('selects a tuck near the physical apex and recovers on road contact',()=>{
  const {s,tick}=start();
  s.jump();
  expect(tick(1)).toBe('J02');
  expect(tick(36)).toBe('J06');
  expect(s.air).toBe(true);
  while(s.air) tick(1);
  expect(tick(0)).toBe('J09');
  expect(tick(9)).toBe('J10');
  expect(tick(24)).toMatch(/^B/);
});
it('responds immediately to a reversal and cuts in the air and on the ground',()=>{
  const {s,tick}=start();
  s.move(-1); expect(tick(12)).toBe('L03');
  s.move(1); expect(tick(12)).toBe('L09');
  s.jump(); expect(tick(2)).toMatch(/^RT/);
  s.duck(); tick(15); expect(s.slide).toBeGreaterThan(0);
  s.move(-1); expect(tick(6)).toBe('LF05');
  s.jump();expect(tick(1)).toMatch(/^LF0[1-4]$/);
});
it('holds a slide under the beam and returns to running when the slide expires',()=>{
  const {s,tick}=start();
  s.duck();expect(tick(35)).toBe('S07');
  expect(tick(36)).toMatch(/^B/);
});
it('keeps all drawing bounds inside the live sprite texture or portrait',()=>{
  for(const [id,[page,,,,,x,y,w,h]] of Object.entries(data.bounds)) {
    const home=/^(welcome|stretch)/.test(String(page));
    const half=home?530/1.95:300,top=home?1042/1.95:576;
    expect(Number(x)).toBeGreaterThan(-half);
    expect(Number(x)+Number(w)).toBeLessThan(half);
    expect(Number(y)-lift(id)).toBeGreaterThan(-top);
    expect(Number(y)+Number(h)-lift(id)).toBeLessThan(home?18/1.95:24);
  }
});
it('covers end states even after the simulation clock stops',()=>{
  const s = new Sim(1, ROUTES[3]), runner = new AinaRun();
  s.dead=true; expect(runner.pose(s,0,1)).toBe('FL06');
  s.dead=false; s.done=true; expect(runner.pose(s,0,3)).toBe('WI12');
});

