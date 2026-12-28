import { it, expect } from 'vitest';
import { Sim, STEP, pullFraction } from '../src/sim/sim';
import { speedAt, type Chip } from '../src/sim/course';
import { ROUTES } from '../src/sim/route';
import { LOOKS } from '../src/runners';
import { RunnerMotion, stridePosition } from '../src/gfx/aina';
import { layout } from '../src/gfx/frames';
import { track } from '../src/gfx/registration';

function empty(d=400) {
  const s=new Sim(7,ROUTES[3]);
  s.d=d; s.spd=speedAt(d);
  Object.assign(s.course,{obs:[],powers:[],eggs:[],chips:[]});
  return s;
}
const item=(id:number,lane:number,d:number,y=.9):Chip=>({id,lane,d,y,taken:false});
function advance(s:Sim,seconds:number) {
  for(let i=0;i<Math.round(seconds/STEP);i++) s.step();
}

it('keeps speed and Sugar Rush unchanged on a collectible',()=>{
  for(const flow of [0,.71]) {
    const a=empty(), b=empty();
    a.flow=flow;
    a.course.eggs.push({...item(1,0,a.d),missed:false,kind:1});
    for(let i=0;i<60;i++) {
      a.step(); b.step();
      expect(a.d).toBeGreaterThanOrEqual(b.d);
      expect(a.spd).toBeGreaterThanOrEqual(b.spd);
    }
    expect(a.found).toEqual([1]);
    expect(a.rush).toBe(0);expect(a.flow).toBe(flow);expect(a.t).toBe(b.t);expect(a.spd).toBe(b.spd);
  }
});

it.each([320,1810,2580])('can jump or dodge a moving motorcyclist at %i m',d=>{
  for(const action of ['jump','dodge','run','duck','too early']) {
    const s=empty(d);
    s.course.obs.push({id:1,d:d+s.spd*.225,lane:0,kind:'bike',smashed:false,passed:false,v:0});
    if(action==='jump') s.jump();
    if(action==='dodge') s.move(-1);
    if(action==='duck') s.duck();
    if(action==='too early') {s.course.obs[0].d+=s.spd*.48; s.jump();}
    advance(s,1);
    const clear=action==='jump'||action==='dodge';
    expect(s.hearts,action).toBe(clear ? 3:2);
    if(clear) expect(s.smashes).toBe(0);
    if(action==='jump') expect(s.flow).toBeGreaterThan(0);
  }
});

it('pulls both types of pickup sideways, finishes the arc after expiry and awards each once',()=>{
  const s=empty(1710);
  s.magnet=.035; s.spd=27;
  const left=item(1,-2,s.d), right={...item(2,1,s.d,3),kind:7,missed:false};
  const ahead=item(3,0,s.d+8), high=item(4,0,s.d,3), later=item(5,-1,s.d+8);
  s.course.chips.push(left,high,ahead,later);s.course.eggs.push(right);
  advance(s,.1);
  expect([s.chips,s.found.length,s.magnet]).toEqual([0,0,0]);
  for(const q of [left,right]) expect(pullFraction(q,s.t)).toBeCloseTo(.5,1);
  for(const q of [ahead,high,later]) expect(q.pullAt).toBeUndefined();
  advance(s,.15);
  expect(s.found).toEqual([7]); expect(right.missed).toBe(false);
  expect(s.chips).toBe(1);
  advance(s,.5);
  expect(s.chips).toBe(2);
  expect(s.events.filter(e=>e.t==='chip').map(e=>e.pulled)).toEqual([true,false]);
  expect(s.events.filter(e=>e.t==='egg')).toHaveLength(1);
  expect(later.taken).toBe(false); expect(high.taken).toBe(false);
});

it('never takes a forward trail early and keeps normal same-lane height checks',()=>{
  const s=empty();
  s.magnet=5;
  const chip=item(1,0,407), cookie={...item(2,0,407,3),kind:1,missed:false};
  s.course.chips.push(chip);s.course.eggs.push(cookie);
  advance(s,.3);
  expect(s.chips).toBe(0);
  advance(s,.5);
  expect(chip.taken).toBe(true);
  expect(cookie.missed).toBe(true);
  expect(s.found).toEqual([]);
  expect(chip.pullAt).toBeUndefined();
  expect(cookie.pullAt).toBeUndefined();
});

for(const {bib,name} of LOOKS) it(name+' has continuous gait anchors and keeps running through boosts',()=>{
  const keys=layout(bib).stride, m=new RunnerMotion(bib), s=empty();
  s.t=1; m.advance(s,0,0);
  for(const kind of ['magnet','teh','helmet'] as const) m.event({t:'power',kind},s);
  m.event({t:'rush'},s);s.rush=5;
  const poses=new Set<string>();
  for(let i=0;i<480;i++) {
    const phase=i/480*Math.PI*2, u=stridePosition(bib,phase), index=Math.floor(u);
    const id=m.pose(s,phase,0);
    poses.add(id);expect(id).toBe(keys[index].id);
    for(const field of ['sole','x','top'] as const) {
      const a=keys[(index+15)%16][field], b=keys[index][field], c=keys[(index+1)%16][field], d=keys[(index+2)%16][field];
      const value=track(a,b,c,d,u-index);
      if(value<Math.min(b,c)-1e-6 || value>Math.max(b,c)+1e-6) throw Error(field+' overshoot');
      if(b===c) expect(value).toBe(b);
    }
  }
  expect(poses.size).toBe(16);
  // All 16 frames are now drawn in their own direction. Mirroring a
  // half cycle would reverse asymmetric jerseys and repeat one foot.
  const frames=layout(bib).sprites;
  for(let i=0;i<8;i++) {
    const hit=frames.get(keys[i].id)!, other=frames.get(keys[i+8].id)!;
    expect(hit.source).not.toBe(other.source);
    expect(hit.mirror || other.mirror).toBe(false);
  }
});
