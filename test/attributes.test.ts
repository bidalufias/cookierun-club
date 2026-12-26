import { expect, it } from 'vitest';
import { LOOKS, attributes, type Ratings } from '../src/runners';
import { activeGlow } from '../src/gfx/powerGlow';
import { LANE, speedAt } from '../src/sim/course';
import { ROUTES } from '../src/sim/route';
import { BOOST, RUSH, STEP, Sim, racePace } from '../src/sim/sim';
import { drive } from './bot';

const profile=(name:string)=>LOOKS.find(r=>r.name===name)!.ratings;
function empty(ratings:Ratings=profile('Aina')) {
  const s=new Sim(77,ROUTES[3],ratings);
  Object.assign(s.course,{chips:[],obs:[],eggs:[],powers:[]});
  return s;
}
function ticks(s:Sim, seconds:number) {
  for(let i=0;i<Math.round(seconds/STEP);i++) s.step();
}
function tea(s:Sim) {
  s.course.powers.push({id:101,kind:'teh',lane:s.lane,d:s.d+.5,taken:false});
}
function cookie(s:Sim) {
  s.flow=.7;
  s.course.eggs.push({id:102,kind:0,lane:s.lane,d:s.d+.5,y:.9,missed:false,taken:false});
}

it('gives each runner a unique 15-point profile and the same course layout',()=>{
  const unique=new Set<string>();
  for(const {ratings} of LOOKS) {
    const scores=attributes.map(key=>ratings[key]);
    expect(scores.reduce<number>((sum,n)=>sum+n,0)).toBe(15);
    unique.add(scores.join());
    const s=new Sim(723,ROUTES[3],ratings);
    expect(s.course.path).toEqual(new Sim(723,ROUTES[3]).course.path);
    expect(s.hearts).toBe(3);
  }
  expect(unique.size).toBe(7);
});

it('blends early speed into sustained pace without moving Aina off the original curve',()=>{
  const h=profile('Hakim'), t=profile('Siti');
  expect(racePace(500,h)).toBeGreaterThan(racePace(500,t));
  expect(racePace(2000,h)).toBeCloseTo(racePace(2000,t));
  expect(racePace(4500,h)).toBeLessThan(racePace(4500,t));
  for(const d of [0,1000,1900,3000,4900]) expect(racePace(d,profile('Aina'))).toBe(speedAt(d));
});

it('changes the speed of one lane cut without overshooting or skipping a lane',()=>{
  const a=empty(profile('Nadia')), b=empty(profile('Arjun'));
  for(const s of [a,b]) { s.move(1); ticks(s,.1); }
  expect(a.x).toBeGreaterThan(b.x);
  for(const s of [a,b]) {
    for(let i=0;i<100;i++) { s.step(); expect(s.x).toBeLessThanOrEqual(LANE); }
    expect(s.x).toBe(LANE);
    expect(s.lane).toBe(1);
  }
});

it('power increases acceleration and take-off velocity with shared gravity',()=>{
  const a=empty(profile('Arjun')), b=empty(profile('Mei'));
  for(const s of [a,b]) { s.jump(); s.step(); }
  expect(a.spd).toBeGreaterThan(b.spd);
  expect(a.vy).toBeGreaterThan(b.vy);
  const delta=a.vy-b.vy;
  ticks(a,.1); ticks(b,.1);
  expect(a.vy-b.vy).toBeCloseTo(delta,6);
  const peak=(s:Sim)=>{
    let high=s.y;
    for(let i=0;i<100;i++) { s.step(); high=Math.max(high,s.y); }
    return high;
  };
  const ratio=peak(a)/peak(b);
  expect(ratio).toBeGreaterThan(1.06);
  expect(ratio).toBeLessThan(1.09);
});

it('recovery shortens the stumble without reducing the heart penalty',()=>{
  const a=empty(profile('Mei')), b=empty(profile('Hakim'));
  for(const s of [a,b]) {
    s.course.obs.push({id:1,lane:0,d:.2,kind:'car',v:0,passed:false,smashed:false});
    ticks(s,1);
    expect(s.hearts).toBe(2);
  }
  expect(a.stumble).toBe(0);
  expect(b.stumble).toBeGreaterThan(0);
  expect(a.spd).toBeGreaterThan(b.spd);
});

it('pauses a partially spent tea and resumes with precisely the unused ticks',()=>{
  const s=empty();
  tea(s); s.step();
  expect(s.boost).toBe(BOOST);
  ticks(s,2-STEP); cookie(s); s.step();
  expect(s.rush).toBe(RUSH);
  expect(s.boost).toBeCloseTo(3,8);
  const saved=s.boost;
  s.magnet=8;
  ticks(s,RUSH-STEP);
  expect(activeGlow(s)).toBe('rush');
  expect(s.boost).toBe(saved);
  s.step();
  expect(s.rush).toBe(0);
  expect(s.magnet).toBeCloseTo(2);
  expect(activeGlow(s)).toBe('teh');
  expect(s.boost).toBe(saved);
  ticks(s,3-STEP); expect(s.boost).toBeGreaterThan(0);
  s.step(); expect(s.boost).toBe(0);
  expect(s.events.filter(e=>e.t==='rushEnd')).toHaveLength(1);
});

it.each([0,2,RUSH-STEP])('keeps all five seconds when collecting tea %s s into a rush',elapsed=>{
  const s=empty(), control=empty();
  for(const r of [s,control]) { cookie(r); ticks(r,elapsed); }
  tea(s);
  for(const r of [s,control]) ticks(r,RUSH-elapsed+STEP);
  expect(s.rush).toBe(0);
  expect(s.spd).toBe(control.spd);
  expect(s.boost).toBe(BOOST);
  ticks(s,1); ticks(control,1);
  expect(s.spd).toBeGreaterThan(control.spd);
  ticks(s,BOOST-1);
  expect(s.boost).toBe(0);
});

for(const {name,ratings} of LOOKS) {
  it(name+' can clear a motorcycle, finish both distances and reach every cookie without boosts',()=>{
    const bike=empty(ratings);
    bike.d=1810; bike.spd=racePace(bike.d,ratings);
    bike.course.obs.push({id:1,lane:0,kind:'bike',d:bike.d+bike.spd*.225,v:0,passed:false,smashed:false});
    bike.jump(); ticks(bike,1);
    expect(bike.hearts).toBe(3);
    for(const route of Object.values(ROUTES)) {
      const s=new Sim(377,route,ratings);
      s.course.powers.length=0;
      for(let i=0;i<40000&&!s.over;i++) {
        drive(s,true); s.flow=s.rush=0; s.step();
      }
      expect(s.done).toBe(true);
      expect(s.found).toHaveLength(10);
      expect(s.hearts).toBe(3);
    }
  });
}
