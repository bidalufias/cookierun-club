import {describe,expect,it} from 'vitest';
import {Sim,STEP} from '../src/sim/sim';
import {CURRENT_RULES,LANE,SPEC,type Rules} from '../src/sim/course';
import {LOOKS} from '../src/runners';
import {ROUTES} from '../src/sim/route';
import {RunnerMotion} from '../src/gfx/aina';
import {Race} from '../src/online/race';
import {type Input} from '../src/online/types';
import {soloResult} from '../server/api';
import {drive} from './bot';

function road(s:Sim) {
  const hole={id:1,kind:'trench' as const,lane:0,d:20,v:0,passed:false,smashed:false};
  Object.assign(s.course,{chips:[],obs:[hole],powers:[],eggs:[]});
  s.flow=.45;
  return s;
}
function scenario(id:'3'|'5'='3',i=0,orders=false,rules:Rules=CURRENT_RULES) {
  return road(new Sim(20261228,ROUTES[id],LOOKS[i].ratings,rules,orders));
}
function to(s:Sim,metres:number){
  while (s.d<metres && !s.over && s.t < 10) s.step();
  expect(s.d>=metres || s.dead).toBe(true);
  return s;
}
const types=(s:Sim)=>s.events.map(e=>e.t);
describe('marked potholes',()=>{
  for(const id of ['3','5'] as const)for(const orders of [false,true]){
    it('applies each outcome once for every runner, '+id+' km '+(orders?'Last Order':'Standard'),()=>{
      for(let i=0;i<LOOKS.length;i++){
        const setup=()=>to(scenario(id,i,orders),16.5);
        const run=setup(),before=run.spd;
        to(run,23);
        expect(run.hearts).toBe(3);
        expect(run.stumble).toBeGreaterThan(0);
        expect(run.spd).toBeLessThan(before*.8);
        expect(run.flow).toBe(0);
        expect(run.events).toEqual([{t:'bump',side:0,pothole:true}]);
        expect(run.smashes).toBe(0);
        expect(run.course.obs[0].smashed).toBe(false);
        const jump=setup();
        jump.jump();to(jump,26);
        expect(types(jump)).toEqual(['jump','clearPothole','land']);
        expect(jump.hearts).toBe(3);
        expect(jump.flow).toBeCloseTo(.5);
        const dodge=setup();
        dodge.move(1);to(dodge,23);
        expect(types(dodge)).toEqual(['lane']);
        expect(dodge.flow).toBe(.45);
        const slide=setup();
        slide.duck();to(slide,23);
        expect(slide.slide).toBe(0);
        expect(slide.hearts).toBe(2);
        expect(slide.flow).toBe(0);
        expect(types(slide)).toEqual(['slide','hurt']);
        const last=setup();
        last.hearts=1; last.duck(); to(last,23);
        expect(types(last)).toEqual(['slide','crash']);
        expect(last.hearts).toBe(0);
        expect(last.dead).toBe(true);
        expect(last.slide).toBe(0);
      }
    });
  }

  it('activates the selected runner’s complete stumble or fall and recovery poses',()=>{
    for(const [i,{bib}] of LOOKS.entries()) for(const sliding of [false,true]) {
      const s=to(scenario('3',i),16.5),m=new RunnerMotion(bib);
      let phase=0;
      if(sliding)s.duck();
      const poses:string[]=[];
      for(let k=0;k<190;k++) {
        s.step();
        for(const e of s.events.splice(0))m.event(e,s);
        phase=m.advance(s,phase,STEP);
        if(s.course.obs[0].passed) poses.push(m.exposure(s,phase,0));
      }
      expect(poses[0].startsWith(sliding?'fall':'stumble')).toBe(true);
      if(sliding)expect(poses.some(x=>x.startsWith('rise'))).toBe(true);
      expect(poses.at(-1)).toMatch(/^run|^sprint/);
    }
  });

  it('protects both running and sliding players, with rush and grace taking priority',()=>{
    for(const slide of [true,false])for(const protect of ['grace','rush','helmet']) {
      const s=to(scenario(),16.5);
      s.helmet=true;
      if(protect==='grace')s.grace=1;
      if(protect==='rush')s.rush=2;
      if(slide)s.duck();
      to(s,23);
      expect(s.hearts).toBe(3);
      expect(s.helmet).toBe(protect!=='helmet');
      expect(s.stumble).toBe(0);
      expect(s.smashes).toBe(0);
      expect(types(s).filter(t=>t!=='slide')).toEqual(protect==='grace'?[]:[protect==='rush'?'rushPothole':'shield']);
      if(protect!=='rush')expect(s.flow).toBe(.45);
    }
  });

  it('allows a late landing to trigger exactly one hit and an airborne dodge to earn no bonus',()=>{
    const s=to(scenario(),14);
    s.jump();to(s,24);
    expect(types(s)).toEqual(['jump','land','bump']);
    expect(s.flow).toBe(0);
    const move=to(scenario(),16.5);
    move.jump();to(move,19.98);move.move(1);to(move,25);
    expect(move.x).toBeCloseTo(LANE,2);
    expect(move.flow).toBe(.45);
    expect(types(move)).not.toContain('clearPothole');
  });

  it('counts a fast drop onto gravel as a slide and cannot be rescued by an after-hit jump',()=>{
    const drop=to(scenario(),16.5);
    drop.jump();to(drop,19.6);drop.duck();to(drop,23);
    expect(drop.hearts).toBe(2);
    expect(types(drop)).toEqual(['jump','land','slide','hurt']);
    const late=to(scenario(),20);
    late.jump();to(late,24);
    expect(late.flow).toBe(0);
    expect(types(late)).toEqual(['bump','jump']);
  });

  it('fires a clean crossing only at the far edge, including after rollback',()=>{
    const s=to(scenario(),16.5);
    s.flow=.96;
    s.jump();to(s,22.1);
    expect(types(s)).toEqual(['jump']);
    expect(s.rush).toBe(0);
    const restore=s.checkpoint();
    to(s,23);
    expect(types(s)).toEqual(['jump','clearPothole','rush']);
    const time=s.t;
    restore();to(s,23);
    expect(types(s)).toEqual(['clearPothole','rush']);
    expect(s.t).toBe(time);
    expect(s.rushes).toBe(1);
  });

  it('does not penalise the adjacent lane, nor pay a reward for switching in at the far edge',()=>{
    const s=to(scenario(),17);
    s.x=LANE;s.lane=1;
    to(s,20+SPEC.trench.len-.3);
    s.move(-1);to(s,27);
    expect(types(s)).toEqual(['lane']);
    expect(s.flow).toBe(.45);
  });

  it('replays pre-fix challenges without rewriting their timing or progress',()=>{
    for(const v of [6,9,11,12] as const) {
      const old=to(scenario('5',0,false,v),24);
      expect(types(old)).toEqual([]);
      expect(old.flow).toBeCloseTo(.5);
      expect(old.stumble).toBe(0);
    }
  });

  it('matches friend race resimulation when a late control replaces a predicted hit',()=>{
    const room={seed:9,route:'3' as const,players:[{name:'Runner',bib:1,ready:true}]};
    const predicted=new Race(room),verified=new Race(room,false);
    const a=road(predicted.sims[0]),b=road(verified.sims[0]);
    while(a.d<16.5)predicted.step();
    const tick=predicted.tick;
    while(a.d<23)predicted.step();
    expect(a.stumble).toBeGreaterThan(0);
    verified.ingest([[tick,0,'u',1]]);
    verified.advance(predicted.tick);
    predicted.ingest([[tick,0,'u',1]]);
    expect(a.d).toBe(b.d);
    expect(a.flow).toBe(b.flow);
    expect(a.stumble).toBe(0);
    expect(a.flow).toBeCloseTo(.5);
  });

  for(const route of ['3','5'] as const)it('verifies a full '+route+' km run with one deliberate pothole miss',()=>{
    const seed=20261228,bib=LOOKS[0].bib;
    const s=new Sim(seed,ROUTES[route],LOOKS[0].ratings);
    const inputs:Input[]=[];
    const hole=s.course.obs.find(o=>o.kind==='trench')!;
    const jump=s.jump.bind(s),move=s.move.bind(s),duck=s.duck.bind(s);
    let tick=0;
    s.jump=()=>{
      if(hole.d-s.d<9 && hole.d>s.d)return;
      inputs.push([tick,'u']);jump();
    };
    s.duck=()=>{inputs.push([tick,'d']);duck();};
    s.move=dir=>{inputs.push([tick,dir<0?'l':'r']);move(dir);};
    while(!s.over) {drive(s,true);s.step();tick++;}
    expect(s.done).toBe(true);
    expect(s.events.filter(e=>e.t==='bump'&&e.pothole)).toHaveLength(1);
    expect(soloResult({route,seed,bib,legacy:false},inputs,tick)).toEqual({ticks:tick,cookies:s.found.length});
  });
});
