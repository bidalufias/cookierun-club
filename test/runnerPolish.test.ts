import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { LOOKS } from '../src/runners';
import { Sim, STEP } from '../src/sim/sim';
import { ROUTES } from '../src/sim/route';
import { RunnerMotion } from '../src/gfx/aina';
import { books, layout } from '../src/gfx/frames';
import { roadGrade } from '../src/gfx/grade';
import { pulse } from '../src/gfx/powerGlow';
import { reaction } from '../src/gfx/reaction';
import { ritualPose, Warmup } from '../src/gfx/routine';
import { pullPoint, RunnerEffects } from '../src/gfx/runnerEffects';

const turns=['PT01','PT02','PT03','PT04'];
const gestures=Array.from({length:8},(_,i)=>'VC0'+(i+1));
const drills=['HM01','HM02','HM03','HM04'];

for(const {bib,name,ratings} of LOOKS) {
  const atlas=layout(bib);
  for(const action of ['jump','slide','drop']) it(name+' completes a '+action+' across the line before turning',()=>{
    const s=new Sim(7,ROUTES[3],ratings), motion=new RunnerMotion(bib);
    Object.assign(s.course,{obs:[],eggs:[],chips:[],powers:[]});
    s.t=s.opening-4; s.d=s.route.finish-(action==='drop'?4:.03); s.spd=18;
    let phase=0;
    const step=()=>{
      s.step();
      for(const e of s.events.splice(0)) motion.event(e,s);
      phase=motion.advance(s,phase,STEP);
      const id=motion.pose(s,phase,s.finishTime);
      if(!atlas.sprites.has(id)) throw Error('Missing '+id);
      if(s.done && motion.contact) throw Error('Footstep after finish');
      return id;
    };
    if(action==='slide') s.duck(); else s.jump();
    if(action==='drop') {
      for(let i=0;i<60 && s.d<s.route.finish-.40;i++) step();
      expect(s.air).toBe(true);
      s.duck();
    }
    for(let i=0;i<5 && !s.done;i++) step();
    expect(s.done).toBe(true);
    expect(action==='slide'?s.slide>0:s.air).toBe(true);
    const time=s.t, rolls=s.rolls, seq:string[]=[];
    for(let i=0;i<344;i++) {
      const speed=s.spd, id=step();
      if(s.spd>speed || s.y<0) throw Error('Invalid finish trajectory');
      if((s.air || s.slide>0) && /^(PT|FI|VC)/.test(id)) throw Error('Early pivot');
      if(seq.at(-1)!==id) seq.push(id);
    }
    if(action==='jump') expect(seq).toContain('J09');
    if(action==='drop') expect(seq).toContain('RC07');
    if(action!=='jump') expect(seq).toContain('RC12');
    expect(seq.slice(seq.indexOf('PT01'))).toEqual([...turns,'FI05','FI06',...gestures]);
    expect([s.t,s.rolls,s.y,s.spd,s.slide,s.air]).toEqual([time,rolls,0,0,0,false]);
  });

  it(name+' has a distinct warm-up with the same drawings available on the title screen',()=>{
    const warm=new Warmup(bib);
    const home=new Set<string>(), review=new Set<string>();
    for(let i=0;i<2500;i++) {
      home.add(warm.pose(.01,false));
      if(i<250) review.add(ritualPose(bib,i/100).id);
    }
    for(const id of drills) {
      expect(books[bib][id]).toBeDefined();
      expect(home.has(id) && review.has(id)).toBe(true);
      expect(atlas.sprites.has(id)).toBe(false);
    }
    expect(warm.pose(.01,true)).toBe('HE01');
  });

  it(name+' preserves the photo and separates every packed drawing by four pixels',()=>{
    const rects=[...atlas.slots.values()];
    for(let i=0;i<rects.length;i++) for(let j=0;j<i;j++) {
      const a=rects[i], b=rects[j];
      const gap=Math.max(a.x-b.x-b.w,b.x-a.x-a.w,a.y-b.y-b.h,b.y-a.y-a.h);
      if(gap<4) throw Error('Atlas overlap, slots '+i+' and '+j);
    }
    const f=atlas.sprites.get('VC08')!, photo=atlas.slots.get(f.source)!;
    expect([photo.w,photo.h]).toEqual([f.sw,f.sh]);
    expect(atlas.slots.get(atlas.sprites.get('J06')!.source)!.h).toBeGreaterThanOrEqual(130);
  });

  it(name+' leans forward uphill and shortens the stride at the same game speed',()=>{
    function sample(d:number) {
      const s=new Sim(7,ROUTES[3],ratings), motion=new RunnerMotion(bib);
      s.t=10; s.d=d; s.spd=18;
      let phase=0;
      for(let i=0;i<110;i++) phase=motion.advance(s,phase,STEP);
      expect([s.spd,s.d]).toEqual([18,d]);
      return {phase,pitch:motion.body.pitch};
    }
    const up=sample(256),flat=sample(85),down=sample(398);
    for(const k of ['phase','pitch'] as const){
      expect(up[k]).toBeGreaterThan(flat[k]);
      expect(down[k]).toBeLessThan(flat[k]);
    }
  });
}

it('keeps the line and start flat on both routes',()=>{
  for(const r of [ROUTES[3],ROUTES[5]]) {
    expect(roadGrade(0,r.id)).toBe(0);
    expect(roadGrade(r.finish,r.id)).toBe(0);
  }
  expect(roadGrade(2020,'5')).toBeGreaterThan(0);
  expect(roadGrade(2020,'3')).toBe(0);
});

it('only celebrates a faster completed run as a new time record',()=>{
  const finish={t:'finish'} as const;
  expect(reaction(finish,180,null)).toBeNull();
  expect(reaction(finish,180,179)).toBeNull();
  expect(reaction(finish,180,180)).toBeNull();
  expect(reaction(finish,180,181)).toBe('best');
  expect(reaction({t:'crash',kind:'car',side:-1},190)).toBe('hurt');
  expect(reaction({t:'near',kind:'car',side:1,tight:true},190)).toBe('near');
  expect(reaction({t:'shield'},190)).toBeNull();
});

it('accelerates the visible pulse during the last three seconds without a jump',()=>{
  const beats=(a:number)=>Array.from({length:360},(_,i)=>a-i/120)
    .filter(x=>pulse(x)>1 && pulse(x+STEP)<=1).length;
  expect(beats(3)).toBeGreaterThan(beats(6));
  expect(pulse(3.00001)).toBeCloseTo(pulse(2.99999),4);
});

it('curves a pickup and its ribbon to the same endpoint and caps the shared mesh',()=>{
  const p=new Vector3();
  expect(pullPoint(p,-3,1,1,0).toArray()).toEqual([-3,1,-1]);
  expect(pullPoint(p,-3,1,1,.5).y).toBeGreaterThan(1);
  expect(pullPoint(p,-3,1,1,1).distanceTo(new Vector3(0,1,-.28))).toBeLessThan(.0001);
  const effects=new RunnerEffects(),geo=effects.mesh.geometry;
  for(let i=0;i<200;i++) effects.pull(-3,1,1,.5);
  expect(geo.drawRange.count).toBe(geo.index!.count);
  expect(geo.attributes.position.array.every(Number.isFinite)).toBe(true);
});
