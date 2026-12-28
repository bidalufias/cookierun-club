import {expect,it} from 'vitest';
import {canPlayLastOrders,fresh,load,settle,type RunStats} from '../src/meta';
import {LOOKS} from '../src/runners';
import {ROUTES} from '../src/sim/route';
import {Sim,STEP} from '../src/sim/sim';
import {drive} from './bot';

const date=20261227;
it('credits only recorded timed finishes, never untimed stars, attempts or an inferred gold',()=>{
  const save=load('{"stars":{"3":3,"5":3},"shopWins":{"3":true,"5":"win","2":"gold"}}',{
    '3v5-44':{time:145,d:3000},'3v6-42':{time:null,d:3000},'3v6-43':{time:150,d:2980},
    '3v6-orders-3':{time:160,d:3000},'5v6-20261225':{time:240,d:5000}
  });
  expect(save.shopWins).toEqual({5:'standard'});
  expect(load(JSON.stringify(save)).shopWins).toEqual(save.shopWins);
  expect(load(null,{'3v9-75':{time:155,d:3000},'5v10-75':{time:238,d:5000}}).shopWins).toEqual({3:'standard',5:'standard'});
  expect(load(null,{'3v6-79':{time:159,d:3000}}).shopWins).toEqual({3:'standard'});
});

for(const id of ['3','5'] as const) {
  const other=id==='3'?'5':'3', route=ROUTES[id];
  const run:RunStats={route:id,done:true,shopMode:'standard',time:id==='3'?164:252,d:route.finish,chips:900,
    cookies:[1,3],nears:0,smashes:0,jumps:0,rolls:0,rushes:0,hearts:1};
  it(id+' km keeps the other shop locked, even after gold, and keeps both stamps across retries',()=>{
    const hard={...run,shopMode:'lastOrders'} as const;
    let s=fresh();
    for(const attempt of [{...run,done:false},{...run,shopMode:undefined},hard]){
      s=settle(s,attempt,date).save;
      expect(canPlayLastOrders(s,id)).toBe(false);
    }
    const finish=settle(s,run,date);
    expect(finish.unlocked).toBe(true);
    s=load(JSON.stringify(finish.save));
    expect(canPlayLastOrders(s,id)).toBe(true);
    expect(canPlayLastOrders(s,other)).toBe(false);
    expect(settle(s,run,date).unlocked).toBe(false);
    s=settle(s,{...hard,done:false},date).save;
    expect(s.shopWins).toEqual({[id]:'standard'});
    const win=settle(s,hard,date);
    expect(win.stamped).toBe(true);
    s=load(JSON.stringify(win.save));
    expect(s.shopWins).toEqual({[id]:'gold'});
    expect(canPlayLastOrders(s,other)).toBe(false);
    s=settle(s,{...run,route:other},date).save;
    s=settle(s,{...hard,route:other},date).save;
    for(const attempt of [run,{...hard,done:false},hard]){
      s=load(JSON.stringify(settle(s,attempt,date).save));
      expect(s.shopWins).toEqual({3:'gold',5:'gold'});
    }
  });
  it(id+' km closes at zero, honours final-tick pickups, and leaves legacy races untimed',()=>{
    expect(new Sim(47,route,undefined,6,true).opening).toBe(id==='3'?120:180);
    const s=new Sim(47,route,undefined,undefined,true);
    s.course.chips.length=s.course.eggs.length=s.course.obs.length=s.course.powers.length=0;
    s.d=route.finish-.01;s.t=s.opening-STEP;s.chips=19;
    const undo=s.checkpoint();
    s.step();
    expect([s.expired,s.done,s.timeLeft]).toEqual([true,false,0]);
    undo();
    s.course.chips.push({d:route.finish,lane:0,y:.9,id:1,taken:false});
    s.step();
    expect(s.done).toBe(true);
    expect(s.timeLeft).toBeCloseTo(1,8);
    const old=new Sim(47,route,undefined,5,true);
    expect([old.opening,old.lastOrders]).toEqual([0,false]);
  });
  it(id+' km lets all six win gold with the same inputs, bonuses and elapsed times as Standard',()=>{
    const margins=[];
    for(const runner of LOOKS){
      const s=new Sim(date,route,runner.ratings,undefined,true);
      const normal=new Sim(date,route,runner.ratings);
      expect(s.opening).toBe(id==='3'?121:179);
      while(!s.over && s.t<340) {
        drive(s,true);drive(normal,true);
        s.step();normal.step();
        s.events.length=normal.events.length=0;
      }
      expect(s.done,runner.name).toBe(true);
      expect(s.found).toHaveLength(1);
      expect(s.specialSeconds).toBe(0);
      expect(s.extraTime).toBe(s.specialSeconds+Math.floor(s.chips/20));
      expect([s.t,s.chips,s.trace,s.found]).toEqual([normal.t,normal.chips,normal.trace,normal.found]);
      expect(normal.timeLeft-s.timeLeft).toBeCloseTo(id==='3'?5:8);
      margins.push(s.timeLeft);
    }
    expect(Math.max(...margins)-Math.min(...margins)).toBeLessThan(3);
  });
}
