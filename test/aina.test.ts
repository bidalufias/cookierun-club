import { Warmup } from '../src/gfx/routine';
import { books } from '../src/gfx/frames';
import extras from '../src/assets/aina/inbetweens.json';
import { expect, it } from 'vitest';
import { RunnerMotion, lift } from '../src/gfx/aina';
import data from '../src/assets/aina/poses.json';
import { Sim } from '../src/sim/sim';
import { ROUTES } from '../src/sim/route';

function start() {
  const s = new Sim(4, ROUTES[3]), runner = new RunnerMotion();
  let phase=0;
  function tick(n:number) {
    for(let i=0;i<n;i++) {
      s.step();
      for(const event of s.events.splice(0)) runner.event(event,s);
      phase=runner.advance(s,phase,1/120);
    }
    return runner.pose(s,phase,0);
  }
  tick(40);
  return {s,tick};
}
it('keeps the start screen still when requested and cycles full warm-ups on tap',()=>{
  const home = new Warmup();
  expect(home.pose(20,true)).toBe('HE01');
  expect(home.pose(.25,false)).toBe('SG02');
  home.next();
  expect(home.pose(0,false)).toBe('SG02');
  expect(home.pose(.04,false)).toBe('SG01');
  expect(home.pose(.18,false)).toBe('HE01');
  const ids = new Set<string>();
  for(let i=0;i<4000;i++) ids.add(home.pose(.01,false));
  for(const name of ['HE06','SH06','EX06','HE03','KN06','LT06','SG06','SG12','GE09'])
    expect(ids.has(name)).toBe(true);
  for(const id of ids)expect(id in books[1]).toBe(true);
});
it('selects a tuck near the physical apex and recovers on road contact',()=>{
  const {s,tick}=start();
  s.jump();
  expect(tick(1)).toBe('J02');
  expect(tick(36)).toBe('J06');
  expect(s.air).toBe(true);
  while(s.air) tick(1);
  expect(tick(0)).toBe('J09');
  expect(tick(7)).toBe('J10');
  expect(tick(2)).toBe('RC02');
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
  expect(tick(36)).toBe('B07');
});
it('keeps all drawing bounds inside the live sprite texture or portrait',()=>{
  for(const [id,[page,,,,,x,y,w,h]] of Object.entries({...data.bounds,...extras})) {
    const home=/^(welcome|stretch|links)/.test(String(page));
    const half=home?530/1.95:300,top=home?1042/1.95:576;
    expect(Number(x)).toBeGreaterThan(-half);
    expect(Number(x)+Number(w)).toBeLessThan(half);
    expect(Number(y)-lift(id)).toBeGreaterThan(-top);
    expect(Number(y)+Number(h)-lift(id)).toBeLessThan(home?18/1.95:24);
  }
});
it('covers end states even after the simulation clock stops',()=>{
  const s = new Sim(1, ROUTES[3]), runner = new RunnerMotion();
  s.dead=true; expect(runner.pose(s,0,1)).toBe('FL06');
  s.dead=false; s.done=true; expect(runner.pose(s,0,3)).toBe('WI12');
});

it('lets a tap release the shoulder stretch through adjacent drawings before switching sides',()=>{
  const home=new Warmup();
  home.next(); home.pose(.034,false);
  home.next(); home.pose(.034,false);
  expect(home.pose(.94,false)).toBe('SH06');
  home.next(); home.next();
  const poses=Array.from({length:9},()=>home.pose(.034,false));
  expect(poses).toEqual(['SH05','CS06','CS05','CS04','CS03','CS02','CS01','HE01','HE01']);
  expect(home.pose(.14,false)).toBe('CS07');
});
it('plays 16 distinct running poses and puts the opposite foot down halfway',()=>{
  const {s}=start(), run=new RunnerMotion();
  const loop=Array.from({length:16},(_,i)=>run.pose(s,(i+.5)*Math.PI/8,0));
  expect(new Set(loop).size).toBe(16);
  expect([loop[0],loop[8]]).toEqual(['B01','B07']);
  expect(run.pose(s,Math.PI*2,0)).toBe(loop[0]);
  loop.forEach(id=>expect(id in data.bounds || id in extras).toBe(true));
});
it('does not rise to a standing pose between a downward air swipe and a slide',()=>{
  const {s,tick}=start();
  s.jump(); tick(28); s.duck();
  while (s.air) tick(1);
  expect(tick(0)).toBe('RC07');
  expect(tick(10)).toBe('S05');
});
it('picks the correct first footstep after a direction change or a jump',()=>{
  const {s,tick}=start();
  s.move(-1); expect(tick(31)).toBe('B07');
  s.move(1); expect(tick(31)).toBe('B01');
  s.jump(); tick(2); while(s.air) tick(1);
  expect(tick(28)).toBe('RC06');
  expect(tick(2)).toBe('B01');
});
it('keeps the home timing consistent across display refresh rates',()=>{
  for(const fps of [24,30,60,90,120]) {
    const home=new Warmup(),reference=new Warmup();
    let result='';
    for(let i=0;i<fps*13;i++)result=home.pose(1/fps,false);
    expect(result).toBe(reference.pose(13,false));
  }
});
