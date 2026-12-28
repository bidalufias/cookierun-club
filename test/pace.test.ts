import {expect,it} from 'vitest';
import {chaseLens} from '../src/gfx/chaseView';
import {LOOKS} from '../src/runners';
import {finishEffort,roadPace,speedAt} from '../src/sim/course';
import {dailySeed} from '../src/sim/rng';
import {ROUTES} from '../src/sim/route';
import {Sim,STEP} from '../src/sim/sim';
import {drive} from './bot';

for (const route of Object.values(ROUTES)) {
  it(route.km+' km starts faster, builds through halfway and kicks at the right shop',()=>{
    const end=route.finish;
    for(const {ratings} of LOOKS){
      const a=new Sim(17,route,ratings,6), b=new Sim(17,route,ratings);
      expect(b.spd).toBeGreaterThan(a.spd);
      expect(b.tuning).toEqual(a.tuning);
      for(let n=0;n<120;n++){a.step();b.step();}
      expect(b.d).toBeGreaterThan(a.d);
      expect(b.spd).toBeGreaterThan(a.spd);
    }
    let last=0;
    for(let d=0;d<=end;d+=25){
      const next=speedAt(d,end);
      expect(next).toBeGreaterThan(last);
      last=next;
    }
    expect(speedAt(end/2,end)-roadPace(end/2)).toBeGreaterThan(.35);
    expect(finishEffort(end-420,end)).toBe(0);
    expect(finishEffort(end-220,end)).toBeCloseTo(.5);
    expect(finishEffort(end-20,end)).toBe(1);
    expect(speedAt(end,end)-speedAt(end-420,end)).toBeGreaterThan(1.4);
  });

  it(route.km+' km replays the original v7 trails and shop clocks',()=>{
    const s=new Sim(20261227,route,undefined,7);
    expect(s.opening).toBe(route.id==='3'?144:211);
    expect(new Sim(20261227,route,undefined,7,true).opening).toBe(route.id==='3'?114:166);
    while(!s.over && s.t<300){drive(s,true);s.step();s.events.length=0;}
    expect([Math.round(s.t/STEP),s.chips,s.found.length,s.extraTime,s.hearts])
      .toEqual(route.id==='3'?[18667,742,10,57,3]:[29002,1234,15,92,3]);
  });

  it(route.km+' km reproduces a recorded v6 hunt, including pickups and elapsed ticks',()=>{
    const s=new Sim(20261227,route,undefined,6);
    while(!s.over && s.t<300){drive(s,true);s.step();s.events.length=0;}
    expect(s.done).toBe(true);
    // Reference runs from the previous release, before the pace change.
    expect([Math.round(s.t/STEP),s.chips,s.found.length,s.extraTime,s.hearts])
      .toEqual(route.id==='3' ? [19438,742,10,57,3] : [30313,1150,15,88,3]);
  });
}

it('keeps 27 to 31 obstacle rows per minute on average through the 5 km middle',()=>{
  let sum=0;
  for(let i=0;i<24;i++) {
    const s=new Sim(dailySeed(Date.UTC(2026,11,27-i,4)),ROUTES[5]);
    let start=0;
    while(s.t<150-STEP/2 && !s.over) {
      drive(s,true);s.step();s.events.length=0;
      if(s.t<90+STEP/2)start=s.d;
    }
    expect(s.over || s.hearts!==3).toBe(false);
    sum+=new Set(s.course.obs.filter(o=>o.d>start && o.d<=s.d).map(o=>o.d)).size;
  }
  expect(sum/24).toBeGreaterThanOrEqual(27);
  expect(sum/24).toBeLessThanOrEqual(31);
});

it('widens the view for speed and boosts, limits the maximum and respects reduced motion',()=>{
  const s=new Sim(19,ROUTES[5]);
  const lens=(motion=1)=>chaseLens(s,s.rush?1:0,0,0,motion);
  const launch=lens();
  s.spd=22;
  const fast=lens();
  expect(fast).toBeGreaterThan(launch);
  s.boost=1;
  expect(lens()).toBeGreaterThan(fast);
  s.boost=0;
  s.d=4980;
  expect(lens()).toBeGreaterThan(fast);
  s.spd=32;s.rush=1;
  expect(lens()).toBeCloseTo(66.5);
  expect(lens(.25)-58).toBeCloseTo((lens()-58)/4);
});
