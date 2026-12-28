import { it, expect } from 'vitest';
import { PlaneGeometry } from 'three';
import { RunnerMotion, strideIds } from '../src/gfx/aina';
import { layout } from '../src/gfx/frames';
import { columns, levels, skinRunner, pinFoot, strikeX, artUnit } from '../src/gfx/runnerRig';
import { LOOKS } from '../src/runners';
import { ROUTES } from '../src/sim/route';
import { Sim, STEP, type Ev } from '../src/sim/sim';

function track(bib=8) {
  const s=new Sim(99,ROUTES[5],LOOKS.find(l=>l.bib===bib)!.ratings);
  Object.assign(s.course,{obs:[],chips:[],eggs:[],powers:[]});
  const motion=new RunnerMotion(bib);
  let phase=0;
  const ev:Ev[]=[], hits:number[]=[];
  function run(n=1) {
    for(let i=0;i<n;i++) {
      s.step();
      for(const e of s.events.splice(0)) { ev.push(e); motion.event(e,s); }
      phase=motion.advance(s,phase,STEP);
      if(motion.contact) hits.push(motion.contact);
    }
    return motion.pose(s,phase,0);
  }
  return {s,run,ev,hits,motion,get phase(){return phase;}};
}

it('lands on the correct foot and sends no step through a slide, jump or finish',()=>{
  for(const {bib} of LOOKS) {
    const {s,run,hits}=track(bib);
    run(140);
    expect(hits.slice(0,3)).toEqual([-1,1,-1]);
    s.duck(); hits.length=0;
    while(s.slide>STEP) run();
    expect(hits).toEqual([]);
    run(2); expect(hits).toEqual([1]);
    s.jump(); run(); hits.length=0;
    while(s.air) run();
    run(23); expect(hits).toEqual([]);
    run(17); expect(hits).toEqual([-1]);
    s.d=s.route.finish; hits.length=0;
    run(530); expect(s.done).toBe(true);
    expect(hits).toEqual([]);
  }
});

it('makes an outside foot push, reverses the bank and resumes on the correct side',()=>{
  const {s,run,motion,hits}=track();
  run(100); hits.length=0;
  s.move(-1); run(8);
  expect(motion.body.bank).toBeLessThan(-.05);
  s.move(1); run(9);
  expect(motion.body.bank).toBeGreaterThan(.05);
  expect(hits).toEqual([]);
  run(18); expect(hits).toEqual([-1]);
  s.move(-1); run(27); expect(hits).toEqual([-1,1]);
});

it('preserves the struck side after restoring the lane, including a fatal blow',()=>{
  for(const side of [-1,1] as const) {
    const {s,run,ev,motion,hits}=track();
    run(150); hits.length=0;
    s.course.obs.push({id:7,d:s.d-1,lane:side,kind:'bus',smashed:false,passed:false,v:0});
    s.move(side); run(14);
    expect(ev).toContainEqual({t:'bump',side});
    expect(Math.abs(s.lane)).toBe(0);
    expect(motion.body.bank*side).toBeLessThan(0);
    expect(hits).toEqual([]);
    run(40); expect(hits).toEqual([-side]);
    s.hearts=1; s.x=side*.32;
    s.course.obs.push({id:8,d:s.d+.1,lane:0,kind:'car',smashed:false,passed:false,v:0});
    run();
    expect(ev).toContainEqual({t:'crash',kind:'car',side:-side});
    expect(motion.body.fall(.25)*side).toBeGreaterThan(0);
    expect(Math.abs(motion.body.fall(1))).toBeLessThan(.001);
  }
});

it('uses vertical impact before it is zeroed, with more load and bag travel on a long drop',()=>{
  const heights=[.6,3];
  const results=heights.map(y=>{
    const {s,run,ev,motion}=track();
    run(110); s.y=y;
    do { run(); } while(s.air);
    const impact=ev.find(e=>e.t==='land')!.impact;
    expect(s.vy).toBe(0);
    run(3);
    return [impact,motion.body.crouch,-motion.body.packY];
  });
  for(let i=0;i<3;i++)expect(results[1][i]).toBeGreaterThan(results[0][i]);
});

it('changes cadence and arm drive with fatigue without taking control of speed',()=>{
  function pace(bib:number,d:number) {
    const {motion,s}=track(bib);
    s.spd=16; s.d=d; s.t=1;
    let phase=motion.advance(s,0,0);
    for(let i=0;i<120;i++) phase=motion.advance(s,phase,STEP);
    motion.body.tick(s,.2,STEP,true,0);
    expect([s.spd,s.d]).toEqual([16,d]);
    return {phase,arms:motion.body.arms,load:motion.body.fatigue};
  }
  const a=pace(8,500), b=pace(8,3400);
  expect(a.phase).toBeGreaterThan(b.phase);
  expect(a.arms).toBeGreaterThan(b.arms);
  expect(pace(6,3400).load).toBeLessThan(pace(2,3400).load);
  expect(pace(3,500).phase).toBeGreaterThan(pace(5,500).phase);
  expect(pace(2,500).arms).toBeGreaterThan(pace(1,500).arms);
});

it('keeps contacts and secondary motion identical across display rates',()=>{
  const replay=(hz:number)=>{
    const {s,run,motion,hits}=track();
    let ticks=0;
    for(let frame=1;frame<=hz*4;frame++) {
      const target=Math.round(frame/(hz*STEP));
      while(ticks<target) {
        if(ticks===90) s.jump();
        if(ticks===110) s.move(1);
        if(ticks===150) s.duck();
        if(ticks===280) s.move(-1);
        run(); ticks++;
      }
    }
    const {hair,cloth,bank,pitch,packY}=motion.body;
    return {hair,cloth,bank,pitch,packY,hits};
  };
  for(const hz of [24,30,60,90,144]) expect(replay(hz)).toEqual(replay(120));
});

it('anchors the soles while the spine moves in depth with finite joint positions',()=>{
  const geometry=new PlaneGeometry(1,1,columns,levels.length-1);
  const pos=geometry.getAttribute('position');
  for(const {bib} of LOOKS) {
    const {run,s,motion}=track(bib), atlas=layout(bib);
    const ids=strideIds(bib);
    for(let i=0;i<440;i++) {
      if(i===125) s.move(1);
      if(i===160) s.jump();
      if(i===285) s.duck();
      const id=run(), f=atlas.sprites.get(id)!, index=ids.indexOf(id);
      const pin=index>=0 ? pinFoot(bib,index,0) : 0;
      skinRunner(pos,f,f.y,f.h,0,pin,motion.body,index>=0,false,false,0,1);
      if(!pos.array.every(Number.isFinite)) throw Error('Non-finite '+bib+' '+id);
      if(motion.contact) {
        expect(index).toBe(motion.contact<0 ? 0 : 8);
        expect(Math.sign(strikeX(bib,motion.contact))).toBe(motion.contact);
        expect(pos.getY(pos.count-1)).toBeCloseTo(0,6);
        expect(pos.getZ(4)).toBeLessThan(-artUnit);
      }
    }
  }
  geometry.dispose();
});

it('takes each race photo on an individual full resolution victory pose',()=>{
  const sequences=new Set<string>(), stills=new Set<string>();
  for(const {bib} of LOOKS) {
    const {s,motion}=track(bib), atlas=layout(bib);
    s.done=true;
    const frames=Array.from({length:180},(_,i)=>motion.pose(s,0,1.57+i/120));
    expect(new Set(frames).size).toBe(8);
    sequences.add(frames.join());
    for(const id of new Set(frames)) {
      const f=atlas.sprites.get(id)!;
      expect(f.source).toContain('-victory,');
      expect(f.y+f.h).toBe(0);
      stills.add(f.source);
    }
    const final=motion.pose(s,0,2.7);
    expect(final).toBe(frames.at(-1));
    const f=atlas.sprites.get(final)!, rect=atlas.slots.get(f.source)!;
    expect([rect.w,rect.h]).toEqual([f.sw,f.sh]);
  }
  expect(sequences.size).toBe(6);
  expect(stills.size).toBe(48);
});

it('lets a new input take over a stumble immediately and drains the old reaction',()=>{
  const {run,s,motion,hits}=track();
  run(180);
  s.course.obs.push({id:10,d:s.d+.1,lane:0,kind:'car',smashed:false,passed:false,v:0});
  run(4); hits.length=0;
  expect(run(5)).toMatch(/^ST/);
  expect(hits.length).toBe(0);
  s.move(1); expect(run()).toMatch(/^L/);
  expect(run(25)).toBe('GA01');
  expect(hits).toEqual([-1]);
  s.jump(); run(15); s.duck();
  while(s.air) run();
  expect(motion.contact).toBe(0);
  s.jump(); run();
  expect(s.air).toBe(true);
  expect(motion.contact).toBe(0);
});

it('does not emit a running step when a collision outlasts a slide',()=>{
  const {s,run,hits}=track();
  run(140); s.duck(); run(63); hits.length=0;
  s.course.obs.push({id:1,lane:0,d:s.d+.12,kind:'car',v:0,passed:false,smashed:false});
  expect(run(17)).toMatch(/^ST/);
  expect(s.slide).toBe(0);
  expect(hits).toEqual([]);
  run(57);
  expect(hits).toEqual([-1]);
});
