import { expect, it } from 'vitest';
import { Course, LANE, RAMP, SPEC, speedAt } from '../src/sim/course';
import { ROUTES } from '../src/sim/route';
import { SETS, demanding } from '../src/sim/collection';
import { Sim } from '../src/sim/sim';
import { LOOKS } from '../src/runners';

for (const route of Object.values(ROUTES)) {
  it('v10 leaves every challenge visible from every lane on '+route.km+' km',()=>{
    const patterns=new Set<string>();
    for(let seed=1;seed<=160;seed++) {
      const c=new Course(seed,route,10);
      const order=c.eggs.map(e=>e.placement);
      patterns.add(order.join());
      expect(c.eggs.map(e=>e.kind)).toEqual(SETS[route.id]);
      expect(c.eggs.filter(e=>demanding(e.kind)).every(e=>e.placement!=='open')).toBe(true);
      expect(['high','under']).toContain(order.at(-1));
      if(route.id==='5') {
        expect(order.filter(m=>m==='open')).toHaveLength(3);
        expect(order.filter(m=>m==='roof')).toHaveLength(3);
        expect(['high','under'].map(m=>order.filter(a=>a===m).length).sort()).toEqual([4,5]);
      } else expect([...order].sort()).toEqual(['high','high','high','open','open','roof','roof','under','under','under']);
      expect(order.some((m,i)=>m===order[i-1])).toBe(false);
      for(const e of c.eggs) {
        const i=c.path.findIndex(p=>p.egg?.d===e.d);
        const row=c.path[i],prev=c.path[i-1];
        expect(Math.floor(e.d/(route.finish/c.recipes.length))).toBe(c.eggs.indexOf(e));
        expect(row.lane).toBe(e.lane);
        expect(row.d-prev.end).toBeGreaterThanOrEqual(24-1e-6);
        expect(c.obs.some((o,j)=>j!==e.support &&
          o.d+SPEC[o.kind].len>row.d-36+1e-6 && o.d<row.end+24-1e-6)).toBe(false);
        if (e.placement==='roof') {
          expect(c.obs[e.support!]).toMatchObject({kind:'lorry',d:row.d,lane:e.lane});
          expect(Math.abs(prev.lane-e.lane)).toBe(1);
          expect(e.d).toBeGreaterThan(row.d+RAMP);
          expect(e.d).toBeLessThan(row.end);
        } else if(e.placement==='under') {
          expect(c.obs[e.support!]).toMatchObject({kind:'beam',d:row.d,lane:e.lane});
          expect(e.d).toBe(row.d+SPEC.beam.len/2);
          expect(e.y).toBeLessThan(SPEC.beam.y0);
        } else expect(e.support).toBeUndefined();
      }
    }
    expect(patterns.size).toBeGreaterThan(20);
  });
}

// The first cookie of these four legacy v10 5 km seeds covers each placement.
// Run the actual collisions, ramp surface, jump arc and magnet for each case.
function attempt(seed:number,move:'run'|'jump'|'slide',opts:{
  bib?:number; adjacent?:boolean; magnet?:boolean; helmet?:boolean;
  grace?:boolean; rush?:boolean; eta?:number;
}={}) {
  const s=new Sim(seed,ROUTES['5'],LOOKS[opts.bib??0].ratings,10);
  const e=s.course.eggs[0];
  s.d=e.d-20;
  s.spd=speedAt(s.d);
  s.lane=opts.adjacent ? (e.lane===0 ? 1 : 0) : e.lane;
  s.x=s.lane*LANE;
  if(opts.magnet)s.magnet=5;
  if(opts.helmet)s.helmet=true;
  if(opts.grace)s.grace=5;
  if(opts.rush)s.rush=5;
  let issued=false;
  while(s.d<e.d+6 && !s.over) {
    if(!issued && (e.d-s.d)/s.spd<(opts.eta??.26)) {
      issued=true;
      if(move==='jump')s.jump();
      if(move==='slide')s.duck();
    }
    s.step();
  }
  expect(s.events.filter(x=>x.t==='egg')).toHaveLength(s.found.length);
  expect(e.missed).toBe(!e.taken);
  return s.found;
}

it('can be completed by each runner with the right timing, including at rush speed',()=>{
  for(let bib=0;bib<LOOKS.length;bib++)for(const rush of [false,true]) {
    expect(attempt(1,'jump',{bib,rush})).toEqual([SETS[5][0]]);
    expect(attempt(5,'slide',{bib,rush})).toEqual([SETS[5][0]]);
    expect(attempt(3,'run',{bib,rush})).toEqual([SETS[5][0]]);
    expect(attempt(2,'run',{bib,rush})).toEqual([SETS[5][0]]);
  }
});

it('makes both timing and the actual move count',()=>{
  expect(attempt(1,'run')).toEqual([]);
  expect(attempt(1,'slide')).toEqual([]);
  expect(attempt(1,'jump',{eta:.8})).toEqual([]);
  expect(attempt(1,'jump',{eta:.01})).toEqual([]);
  expect(attempt(5,'slide',{eta:.7})).toEqual([]);
  for(const protection of [{},{helmet:true},{grace:true},{rush:true}])
    expect(attempt(5,'run',protection)).toEqual([]);
  expect(attempt(3,'run',{adjacent:true})).toEqual([]);
  expect(attempt(3,'jump')).toEqual([]);
});

it('a magnet still collects ordinary recipes, and cannot replace a skill',()=>{
  const opts={magnet:true,adjacent:true};
  expect(attempt(2,'run',opts)).toEqual([SETS[5][0]]);
  expect(attempt(1,'jump',opts)).toEqual([]);
  expect(attempt(3,'run',opts)).toEqual([]);
  expect(attempt(5,'slide',opts)).toEqual([]);
});
