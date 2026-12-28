import {expect, it} from 'vitest';
import {Sim, STEP} from '../src/sim/sim';
import {ROUTES, type RouteId} from '../src/sim/route';
import {LOOKS} from '../src/runners';
import {Race} from '../src/online/race';
import {SHOPS} from '../src/sim/shop';
import {drive} from './bot';

function clear(s:Sim) {
  const c=s.course;
  c.chips.length=c.eggs.length=c.obs.length=c.powers.length=0;
  return s;
}
const pickup=(d=.1)=>({id:1,d,lane:0,y:.9,taken:false});
const empty=(id:RouteId)=>clear(new Sim(17,ROUTES[id]));

for (const id of ['3','5'] as const){
  it(id+' km awards one second per 20 regular chips, once, with rollback',()=>{
    const s=empty(id);
    s.chips=18;
    s.course.chips.push(pickup());
    s.step();
    expect(s.extraTime).toBe(0);
    s.course.chips.push({...pickup(),id:2});
    const retry=s.checkpoint();
    for(let i=0;i<2;i++) {
      retry();s.step();s.step();
      expect(s.chips).toBe(20);
      expect(s.events.filter(e=>e.t==='extra')).toEqual([{t:'extra',source:'chip',seconds:1}]);
      expect(s.timeLeft).toBeCloseTo(s.opening+1-3*STEP,8);
    }
  });
  it(id+' km includes a chip and collectible on the last tick but awards only chip time',()=>{
    const s=empty(id);
    s.d=s.route.finish-.01;s.t=s.opening-STEP;s.chips=19;
    s.course.eggs.push({...pickup(s.route.finish),kind:SHOPS[id].signature,missed:false});
    s.course.chips.push(pickup(s.route.finish));
    const undo=s.checkpoint();
    for(let i=0;i<2;i++) {
      undo();
      s.step();
      expect(s.done).toBe(true);
      expect(s.expired).toBe(false);
      expect(s.specialSeconds).toBe(0);
      expect(s.timeLeft).toBeCloseTo(1);
      for(let j=0;j<200;j++)s.step();
      expect(s.t).toBeCloseTo(s.opening);
      expect(s.timeLeft).toBeCloseTo(1);
      expect(s.found).toEqual([SHOPS[id].signature]);
    }
  });
  it(id+' km closes at exactly zero, freezes without a crash and can be rewound',()=>{
    const s=empty(id);
    s.t=s.opening-STEP;s.d=s.route.finish-.01;
    const undo=s.checkpoint();
    s.step();
    expect(s.done).toBe(false);expect(s.expired).toBe(true);
    expect(s.over).toBe(true);expect(s.dead).toBe(false);
    const at=s.d;
    s.step();s.step();
    expect(s.timeLeft).toBe(0);expect(s.d).toBe(at);
    expect(s.events.filter(e=>e.t==='closed')).toHaveLength(1);
    undo();s.t-=STEP;s.step();
    expect(s.done).toBe(true);expect(s.timeLeft).toBeCloseTo(STEP,8);
  });
  it(id+' km leaves v5 challenges untimed with the same special cookie placements',()=>{
    const old=new Sim(97,ROUTES[id],undefined,5);
    const timed=new Sim(97,ROUTES[id],undefined,6);
    expect(old.course.eggs).toEqual(timed.course.eggs);
    expect(timed.opening).toBe(id==='3'?150:225);
    clear(old);
    old.t=360;old.chips=19;old.course.chips.push(pickup());old.step();
    expect(old.opening).toBe(0);expect(old.over).toBe(false);expect(old.extraTime).toBe(0);
  });
  it(id+' km v10 tightens only Standard and keeps the earlier challenge clocks',()=>{
    const route=ROUTES[id];
    for (const rules of [8,9] as const) {
      const current=new Sim(337,route,undefined,10), old=new Sim(337,route,undefined,rules);
      expect(old.opening).toBe(id==='3'?127:188);
      expect(new Sim(337,route,undefined,rules,true).opening).toBe(id==='3'?110:161);
      if(rules===9)expect(old.course.chips).toEqual(current.course.chips);
      for(const s of [old,current]){
        clear(s);s.t=current.opening-STEP;s.d=route.finish-.01;s.step();
      }
      expect(old.done).toBe(true);
      expect(current.expired).toBe(true);
    }
  });
  it(id+' km lets all six runners reach the correct shop on player inputs alone',()=>{
    const finish:number[]=[];
    for (const runner of LOOKS) {
      const s=new Sim(17,ROUTES[id],runner.ratings);
      expect(s.timeLeft).toBe(id==='3'?126:187);
      while(!s.over&&s.t<360){drive(s,true);s.step();s.events.length=0;}
      expect(s.done,runner.name).toBe(true);expect(s.hearts).toBe(3);
      expect(s.found.length).toBe(1);
      expect(s.specialSeconds).toBe(0);
      expect(s.timeLeft).toBeCloseTo(s.opening+Math.floor(s.chips/20)+s.specialSeconds-s.t,8);
      finish.push(s.t);
    }
    expect(Math.max(...finish)-Math.min(...finish)).toBeLessThan(3);
  });
}
it.each([[0,1],[5,2],[7,3],[9,5]])('v10 special cookie %i awards %i seconds once',(kind,seconds)=>{
  const s=clear(new Sim(17,ROUTES[3],undefined,10));
  s.course.eggs.push({...pickup(),kind,missed:false});s.step();s.step();
  expect(s.extraTime).toBe(seconds);
  expect(s.events.filter(e=>e.t==='extra')).toEqual([{t:'extra',source:'egg',seconds}]);
});
it('a timed-out player cannot place ahead of an active player or submit a finishing time',()=>{
  const race=new Race({route:'3',seed:8,players:LOOKS.slice(0,2).map(({bib,name})=>({bib,name,ready:true}))});
  const [late,onTime]=race.sims.map(clear);
  late.d=1900;late.t=late.opening-STEP;
  race.step();expect(race.finished).toBe(false);
  expect(race.standings()).toEqual([1,0]);expect(race.terminal[0]?.t).toBe('closed');
  onTime.chips=800;onTime.d=onTime.route.finish-.01;onTime.t=153-STEP;
  race.step();
  expect(race.finished).toBe(true);expect(race.result(0)).toBeNull();
  expect(race.result(1)).toEqual({ticks:153*120,cookies:0});
});
