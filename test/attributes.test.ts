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
  s.flow=.995;
  s.course.chips.push({id:102,lane:s.lane,d:s.d+.5,y:.9,taken:false});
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
  expect(unique.size).toBe(LOOKS.length);
});

it('keeps speed active throughout both routes while stamina independently changes late pace',()=>{
  for(const {ratings:r} of LOOKS) {
    for(const d of [0,500,1000,2000,3000,4500,5000]){
      expect(racePace(d,profile('Aina'))).toBe(speedAt(d));
      expect(racePace(d,r)).toBeLessThanOrEqual(racePace(d,profile('Hakim')));
      expect(racePace(d,r)).toBeGreaterThanOrEqual(racePace(d,profile('Mei')));
    }
    const relative=(d:number)=>racePace(d,r)/speedAt(d);
    expect(relative(500)).toBeCloseTo(1+.0024*(r.speed-3),6);
    expect(relative(4500)-relative(500)).toBeCloseTo(.002*(r.stamina-3),6);
    expect(relative(2000)).toBeCloseTo((relative(500)+relative(4500))/2,6);
  }
});

it('matches the ratings to lane response, acceleration, jump height and recovery on all six runners',()=>{
  const audit=LOOKS.map(({ratings:r})=>{
    const s=empty(r);
    s.move(1); s.jump();
    const start=s.spd;
    s.step();
    const drive=(s.spd-start)/(racePace(0,r)-start)/STEP;
    let height=s.y;
    while(s.x<.9*LANE&&s.t<1){s.step(); height=Math.max(s.y,height);}
    const cut=s.t;
    while(s.air){s.step(); height=Math.max(s.y,height);}
    const hit=empty(r);
    hit.course.obs.push({id:1,lane:0,d:.2,kind:'car',v:0,passed:false,smashed:false});
    do hit.step(); while(hit.stumble>0);
    expect(hit.hearts).toBe(2);
    return {r,cut,drive,height,recovery:hit.t};
  });
  for(const a of audit)for(const b of audit) {
    if(a.r.agility>b.r.agility)expect(a.cut).toBeLessThan(b.cut);
    if(a.r.power>b.r.power) {
      expect(a.drive).toBeGreaterThan(b.drive);
      expect(a.height).toBeGreaterThan(b.height);
    }
    if(a.r.recovery>b.r.recovery)expect(a.recovery).toBeLessThan(b.recovery);
  }
});

it.each(Object.values(ROUTES))('makes Hakim the fastest on a clean $finish m run',route=>{
  const times=LOOKS.map(({name,ratings})=>{
    const s=new Sim(77,route,ratings);
    s.chips=2000; // Supply time for this obstacle-free pace test with no pickups.
    Object.assign(s.course,{chips:[],obs:[],eggs:[],powers:[]});
    while(!s.over&&s.t<400)s.step();
    expect(s.done).toBe(true);
    return {name,time:s.t};
  }).sort((a,b)=>a.time-b.time);
  expect(times[0].name).toBe('Hakim');
  expect(times.at(-1)!.name).toBe('Mei');
  expect(times.at(-1)!.time/times[0].time).toBeLessThan(1.025);
  expect(times[1].name).toBe('Priya');
});

it('changes the speed of one lane cut without overshooting or skipping a lane',()=>{
  const a=empty(profile('Jun Wei')), b=empty(profile('Arjun'));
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
  it(name+' can finish both distances and reach every cookie without power-up pickups',()=>{
    const bike=empty(ratings);
    bike.d=1810; bike.spd=racePace(bike.d,ratings);
    bike.course.obs.push({id:1,lane:0,kind:'bike',d:bike.d+bike.spd*.225,v:0,passed:false,smashed:false});
    bike.jump(); ticks(bike,1);
    expect(bike.hearts).toBe(3);
    for(const route of Object.values(ROUTES)) {
      // Preserve the zero-boost traversal on the original course and
      // also test today’s clock with only the rush earned by running.
      for(const rules of [9,10] as const){
        const s=new Sim(377,route,ratings,rules);
        s.course.powers.length=0;
        for(let i=0;i<40000&&!s.over;i++) {
          drive(s,true); if (rules===9) s.flow=s.rush=0; s.step();
        }
        expect(s.done).toBe(true);
        expect(s.found).toHaveLength(route.id==='3'?10:15);
        expect(s.hearts).toBe(3);
      }
    }
  });
}

it.each(Object.values(ROUTES))('keeps the full field close on technical $finish m courses',route=>{
  const winners=new Set<number>();
  for(const seed of [1,2,4,17,28,31]) {
    const times=LOOKS.map(({ratings})=>{
      const s=new Sim(seed,route,ratings);
      while(!s.over&&s.t<400) {
        drive(s,true); s.step(); s.events.length=0;
      }
      expect([s.done,s.hearts,s.found.length]).toEqual([true,3,1]);
      return s.t;
    });
    expect(Math.max(...times)/Math.min(...times)).toBeLessThan(1.02);
    winners.add(times.indexOf(Math.min(...times)));
  }
  expect(winners.size).toBeGreaterThan(1);
});

it('lets recovery preserve pace out of rolls and landings with equal speed, power and stamina',()=>{
  for(const action of ['jump','duck'] as const){
    const times=[2,3,4,5].map(recovery=>{
      const s=empty({...profile('Aina'),recovery:recovery as Ratings['recovery']});
      ticks(s,2);
      s[action]();ticks(s,2);
      return s.d;
    });
    for(let i=1;i<times.length;i++)expect(times[i]).toBeGreaterThan(times[i-1]);
  }
});
