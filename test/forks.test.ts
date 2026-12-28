import { expect, it } from 'vitest';
import { LOOKS } from '../src/runners';
import { Course } from '../src/sim/course';
import { lanesAt } from '../src/sim/dbkl';
import { ROUTES } from '../src/sim/route';
import { Sim } from '../src/sim/sim';
import { drive } from './bot';

for(const route of Object.values(ROUTES)){
  it('offers visible, competing paths in open lanes on '+route.km+' km',()=>{
    const types=new Set<string>();
    for(const seed of [20261227,...Array.from({length:40},(_,i)=>i+1)]){
      const c=new Course(seed,route,9);
      const legacy=new Course(seed,route,8);
      expect(c.obs).toEqual(legacy.obs);
      expect(c.powers).toEqual(legacy.powers);
      expect(c.eggs).toEqual(legacy.eggs);
      expect(new Set(c.chips.map(q=>q.id)).size).toBe(c.chips.length);
      const last=new Map<number,{d:number;count:number}>();
      let prior=0, longest=0, empty=0;
      for(const q of c.chips){
        if(q.d<prior || !lanesAt(route.road,q.d).includes(q.lane))throw Error('Unreachable chip '+q.id);
        empty=Math.max(empty,q.d-prior);
        prior=q.d;
        const prev=last.get(q.lane);
        if(prev && q.d-prev.d<1.45)throw Error('Overlapping chips on '+q.lane);
        const count=prev && q.d-prev.d<=4 ? prev.count+1 : 1;
        longest=Math.max(longest,count);
        last.set(q.lane,{d:q.d,count});
      }
      expect(longest).toBeLessThanOrEqual(9);
      expect(empty).toBeLessThan(56);
      expect(c.powers.some(p=>c.chips.some(q=>q.lane===p.lane && Math.abs(q.d-p.d)<3))).toBe(false);
      const fan=c.chips.filter(q=>q.d===c.path[0].end);
      expect(fan.map(q=>q.lane)).toEqual([-1,0,1]);
      let forks=0, triples=0;
      for(const [i,p] of c.path.entries()){
        if(!p.branches)continue;
        forks++;
        if(p.branches.length===2)triples++;
        const group=c.chips.filter(q=>q.d>c.path[i-1].end+.6 && q.d<=p.end+5);
        const through=group.filter(q=>q.lane===p.lane);
        const used=new Set([p.lane]);
        for(const b of p.branches){
          types.add(b.type);
          if(used.has(b.lane))throw Error('Duplicate lane');
          used.add(b.lane);
          const side=group.filter(q=>q.lane===b.lane);
          if(side.length<3 || !through.some(q=>side.some(s=>Math.abs(q.d-s.d)<3.5)))throw Error('No simultaneous choice at '+p.d);
          const block=c.obs.find(o=>o.lane===b.lane&&o.d===p.d);
          if(block && !['barrier','beam','lorry','trench'].includes(block.kind))throw Error('Blocked option at '+p.d);
        }
      }
      expect(forks).toBeGreaterThan(8*route.km);
      expect(triples).toBeGreaterThan(0);
    }
    expect([...types].sort()).toEqual(['jump','ramp','run','slide']);
  });

  it('can follow alternate lines without boosts or collisions on '+route.km+' km',()=>{
    for(const rules of [9,12,13] as const)for(const {ratings} of LOOKS)for(const pattern of [1,2]){
      const s=new Sim(20261227,route,ratings,rules);
      // Ignore closing time only for this traversal. The other tests exercise the clocks.
      Object.assign(s,{opening:500});
      for(const [i,p] of s.course.path.entries()){
        if(!p.branches || (pattern===2 && i%2))continue;
        const b=p.branches[pattern-1]??p.branches[0];
        p.lane=b.lane; p.act=b.act; p.egg=undefined;
      }
      while(!s.over && s.t<380){
        drive(s,true);
        s.rush=s.flow=s.boost=0; s.helmet=false;
        s.step();
        if(s.events.some(e=>e.t==='hurt'||e.t==='crash'||(e.t==='bump'&&e.pothole)))throw Error('Collision at '+s.d);
        s.events.length=0;
      }
      expect(s.done).toBe(true);
    }
  });
}
