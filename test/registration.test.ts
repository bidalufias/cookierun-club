import { expect, it } from 'vitest';
import { books, layout, raceFrames } from '../src/gfx/frames';
import { isHome, register } from '../src/gfx/registration';
import { RunnerMotion } from '../src/gfx/aina';
import { LOOKS } from '../src/runners';
import { Sim, STEP } from '../src/sim/sim';
import { ROUTES } from '../src/sim/route';
import { drive } from './bot';

for(const {bib,name} of LOOKS) {
  const book=books[bib], atlas=layout(bib);
  it(name+' has complete frames, grounded portraits and a bounded race atlas',()=>{
    expect(atlas.height).toBeLessThanOrEqual(2048);
    expect(atlas.stride).toHaveLength(16);
    for(const {id} of atlas.stride) {
      const f=atlas.sprites.get(id)!, r=atlas.slots.get(f.source)!;
      expect([r.w,r.h],id).toEqual([f.sw,f.sh]);
    }
    const active=raceFrames(bib);
    expect([...atlas.sprites.keys()]).toEqual([...active]);
    expect(atlas.sprites.has('WI07')).toBe(false);
    for(const [id,cell] of Object.entries(book)) {
      const f=register(bib,id,cell);
      if(![f.x,f.y,f.w,f.h,f.head].every(Number.isFinite)) throw Error(id);
      const edge=isHome(id) ? 530/1.95 : 300;
      expect(Math.max(-f.x,f.x+f.w),id).toBeLessThan(edge);
      if(isHome(id)) {
        expect(f.y+f.h,id).toBe(0);
        expect(-f.y,id).toBeLessThan(1042/1.95);
      } else {
        if(active.has(id)) {
          const r=atlas.slots.get(atlas.sprites.get(id)!.source)!;
          expect(Math.min(r.x,r.y,atlas.width-r.x-r.w,atlas.height-r.y-r.h),id).toBeGreaterThanOrEqual(2);
        }
        expect(f.y+f.h,id).toBeLessThan(24);
        expect(-f.y,id).toBeLessThan(576);
      }
    }
    if(bib===1) return;
    for(let i=1;i<=8;i++) {
      const a=atlas.sprites.get('LF0'+i)!,b=atlas.sprites.get('RT0'+i)!;
      expect([b.source,b.y,b.h,b.mirror]).toEqual([a.source,a.y,a.h,!a.mirror]);
      expect(b.x+b.w).toBeCloseTo(-a.x);
    }
  });
  for(const route of ['3','5'] as const) it(name+' finishes '+route+' km with all movement frames available',()=>{
    const s=new Sim(789,ROUTES[route]),motion=new RunnerMotion(bib);
    let phase=0;
    for(let i=0;i<60000 && !s.over;i++) {
      drive(s,true);
      s.step(STEP);
      for(const e of s.events.splice(0)) motion.event(e,s);
      phase=motion.advance(s,phase,STEP);
      const id=motion.pose(s,phase,0);
      if(!atlas.sprites.has(id)) throw Error(id+' at '+s.d);
    }
    expect(s.done).toBe(true);
  });
}

it('keeps Hakim’s crown stable through toe-off and both passing poses',()=>{
  const widths=[80,78,78,79,79,79,78,81,79,79,78,78,80,79,79,80];
  const atlas=layout(2);
  const corrected=widths.map((w,i)=>w*atlas.sprites.get('GA'+String(i+1).padStart(2,'0'))!.head);
  expect(Math.max(...corrected)-Math.min(...corrected)).toBeLessThan(1.2);
});

it('keeps a midair reversal in the tuck instead of replaying takeoff',()=>{
  const s=new Sim(789,ROUTES[3]),motion=new RunnerMotion(1);
  s.jump();
  for(let i=0;i<38;i++) {
    s.step();
    for(const e of s.events.splice(0))motion.event(e,s);
  }
  s.move(1);
  s.step();
  for(const e of s.events.splice(0))motion.event(e,s);
  expect(motion.pose(s,0,0)).toMatch(/^RT0[23]$/);
});

// The artwork for the return step already changes the planted foot.
it('keeps the opposite footfall and asymmetric kits on Mei and Arjun',()=>{
  for(const bib of [3,5]) {
    const a=layout(bib);
    for(const {id} of a.stride.slice(8)) {
      const f=a.sprites.get(id)!;
      expect(f.mirror).toBe(false);
      expect(f.source.startsWith(bib===3?'mei-stride,':'arjun-stride,')).toBe(true);
    }
  }
});
