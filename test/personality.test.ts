import {expect,it} from 'vitest';
import {books} from '../src/gfx/frames';
import {RunnerMotion} from '../src/gfx/aina';
import {Warmup} from '../src/gfx/routine';
import {LOOKS} from '../src/runners';
import {Sim} from '../src/sim/sim';
import {ROUTES} from '../src/sim/route';

it('gives each runner a recognisable opener, rhythm and drill order',()=>{
  const orders=new Set<string>(), tempos=new Set<number>();
  for(const {bib,name} of LOOKS){
    const warm=new Warmup(bib),sequence:string[]=[];
    expect(warm.pose(0,false)).toBe('SG01');
    const used=new Set<string>();
    for(let n=0;n<3000;n++){
      const id=warm.pose(.01,false);
      used.add(id);
      if(id!==sequence.at(-1)) sequence.push(id);
    }
    expect([...used].filter(k=>k.startsWith('SG')),name).toHaveLength(12);
    expect([...used].filter(k=>!books[bib][k]),name).toEqual([]);
    orders.add(sequence.filter(k=>!k.startsWith('SG')).join(','));
    const motion=new RunnerMotion(bib),s=new Sim(123,ROUTES[3]);
    s.t=1; s.spd=12;
    motion.advance(s,0,0);
    tempos.add(motion.advance(s,0,.1));
    const poses=Array.from({length:160},(_,i)=>motion.pose(s,Math.PI*i/80,0));
    expect(new Set(poses).size,name).toBe(16);
    expect(poses.every(k=>!!books[bib][k])).toBe(true);
    expect([poses[0],poses[80]]).toEqual(bib===1?['B01','B07']:['GA01','GA09']);
  }
  expect(orders.size).toBe(LOOKS.length);
  expect(tempos.size).toBe(LOOKS.length);
});
it('can leave any drill on tap, restore motion and keep the same beat across refresh rates',()=>{
  for(const {bib} of LOOKS) {
    const warm=new Warmup(bib);
    for(let i=0;i<110;i++) {
      warm.pose((i%14)*.143,false);
      warm.next();warm.next();
      expect(warm.pose(5,true)).toBe('HE01');
      const id=warm.pose(.034,false);
      if(!books[bib][id])throw Error('Missing '+id);
    }
    const results=[24,30,60,90,120].map(fps=>{
      const w=new Warmup(bib);
      let pose='';
      for(let i=0;i<fps*17;i++)pose=w.pose(1/fps,false);
      return pose;
    });
    expect(new Set(results).size).toBe(1);
  }
});
it('changes the stride without changing distance, jump arc or slide duration',()=>{
  const traces=LOOKS.map(({bib})=>{
    const s=new Sim(47,ROUTES[3]),motion=new RunnerMotion(bib);
    let phase=0;
    return Array.from({length:320},(_,i)=>{
      if(i===42)s.jump();
      if(i===160)s.duck();
      if(i===260)s.move(1);
      s.step();
      for(const e of s.events.splice(0))motion.event(e,s);
      phase=motion.advance(s,phase,1/120);
      const id=motion.pose(s,phase,0);
      if(!books[bib][id])throw Error('Missing '+id);
      return [s.d,s.x,s.y,s.slide,s.spd,s.hearts];
    });
  });
  for(const trace of traces.slice(1))expect(trace).toEqual(traces[0]);
});
