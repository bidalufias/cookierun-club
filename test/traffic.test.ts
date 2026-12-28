import {it,expect} from 'vitest';
import {chaseLens} from '../src/gfx/chaseView';
import {LOOKS} from '../src/runners';
import {Course,obD,speedAt,SPEC,v7Pace} from '../src/sim/course';
import {lanesAt} from '../src/sim/dbkl';
import {ROUTES} from '../src/sim/route';
import {Sim,STEP} from '../src/sim/sim';
import {drive} from './bot';

for(const route of Object.values(ROUTES)) {
  it(route.km+' km scales all runners and leaves two exits at the first dodge',()=>{
    for(const {ratings} of LOOKS) {
      const live=new Sim(79,route,ratings,11),s=new Sim(79,route,ratings);
      expect(s.spd/live.spd).toBeCloseTo(1.06);
      expect(s.tuning).toEqual(live.tuning);
      const car=s.course.obs[0];
      expect(car).toMatchObject({kind:'car',lane:0,d:88});
      expect(car.oncoming).toBeFalsy();
      expect(s.course.obs[1].d).toBeGreaterThan(car.d+20);
      for(const offset of [-1,1])expect(lanesAt(route.road,car.d+SPEC.car.len)).toContain(offset);
      while(s.d<car.d && s.t<8){drive(s,true);s.step();}
      expect(s.t).toBeGreaterThan(6);
      expect(s.t).toBeLessThan(7);
      expect(s.hearts).toBe(3);
      live.spd=s.spd;
      expect(chaseLens(s,0,0,0,1)).toBeGreaterThan(chaseLens(live,0,0,0,1));
      expect(chaseLens(s,0,0,0,0)).toBe(58);
    }
    for(const [d,k] of [[0,1.06],[400,1.06],[600,1.03],[route.finish/2,1.03],[route.finish-1000,1.07],[route.finish,1.07]])
      expect(speedAt(d,route.finish)/v7Pace(d,route.finish)).toBeCloseTo(k,8);
  });

  it(route.km+' km keeps oncoming traffic off the chip trails and out of the pickup approach',()=>{
    const bad:string[]=[];
    let count=0,within=0,total=0;
    for(let seed=1;seed<=100;seed++) {
      const c=new Course(seed,route);
      const rows=[...new Set(c.obs.map(o=>o.d))];
      for(let i=1;i<rows.length;i++){
        total++;
        const dt=(rows[i]-rows[i-1])/speedAt((rows[i]+rows[i-1])/2,route.finish);
        if(dt<=6)within++;
        if(dt>8)bad.push('gap at '+seed+' '+rows[i]);
      }
      let prev=0;
      for(const o of c.obs.filter(o=>o.oncoming)){
        count++;
        const far=obD(o,0)+SPEC[o.kind].len;
        if(o.d-prev<120 || obD(o,o.d)!==o.d || obD(o,o.d-25)<=o.d || obD(o,o.d+3)>=o.d)
          bad.push('motion at '+seed+' '+o.d);
        prev=o.d;
        if(!lanesAt(route.road,far).includes(o.lane) ||
           c.obs.some(t=>t.lane===o.lane && t.d>o.d && t.d<far+4) ||
           c.eggs.some(t=>t.d>o.d && t.d<far+36) ||
           [...c.chips,...c.powers].some(t=>t.lane===o.lane && t.d>o.d && t.d<far+2))
          bad.push('clearance at '+seed+' '+o.d);
      }
    }
    expect(bad).toEqual([]);
    expect(count).toBeGreaterThan(400);
    expect(within/total).toBeGreaterThan(.99);
  });

  it(route.km+' km reproduces Hakim’s v11 pickups, clock and finish tick',()=>{
    const ratings=LOOKS.find(r=>r.name==='Hakim')!.ratings;
    const sim=new Sim(1,route,ratings,11);
    const gold=new Sim(1,route,ratings,11,true);
    while(!sim.over){drive(sim,true);sim.step();sim.events.length=0;}
    expect([sim.opening,gold.opening,Math.round(sim.t/STEP),sim.chips,sim.hearts,sim.found.length])
      .toEqual(route.id==='3'?[134,129,18817,683,3,1]:[198,190,28958,1127,3,1]);
  });
}
