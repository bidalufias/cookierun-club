import {it,expect} from 'vitest';
import {ROUTES} from '../src/sim/route';
import {Course,SPEC} from '../src/sim/course';
import {COOKIES, SETS, demanding} from '../src/sim/collection';
import {drawDrop, flavour, DROPS} from '../src/sim/drops';
import {rng} from '../src/sim/rng';
import {Sim} from '../src/sim/sim';
import {Race} from '../src/online/race';
import {handle} from '../server/api';
import {LOOKS} from '../src/runners';
import {drive} from './bot';
import {load,keepDrop,settle,writeSave,discoveries,fresh,MISSIONS} from '../src/meta';
import {readChallenge,challengeUrl} from '../src/share';
import {vi} from 'vitest';

for(const id of ['3','5'] as const){
  const route=ROUTES[id];
  it(id+' km guarantees one clear approach and keeps unchosen skill trails playable',()=>{
    const placements=new Set(),types=new Set();
    for(let seed=1;seed<=360;seed++){
      const c=new Course(seed,route);
      expect(c.eggs).toHaveLength(1);
      expect(c.path.filter(p=>!!p.egg)).toHaveLength(1);
      const e=c.eggs[0], row=c.path.find(p=>p.egg?.d===e.d)!;
      placements.add(e.placement);types.add(e.kind);
      expect(c.recipes).toEqual([e.kind]);
      expect(e.d).toBeGreaterThanOrEqual(route.finish*.15);
      expect(e.d).toBeLessThanOrEqual(route.finish*.90);
      expect(row.lane).toBe(e.lane);
      expect(c.obs.some((o,j)=>j!==e.support && o.d+SPEC[o.kind].len>row.d-36+1e-6 && o.d<row.end+24-1e-6)).toBe(false);
      if(demanding(e.kind))expect(e.placement).not.toBe('open');
      if(e.placement==='under'||e.placement==='roof')
        expect(c.obs[e.support!].kind).toBe(e.placement==='roof'?'lorry':'beam');
    }
    expect(placements).toEqual(new Set(['high','under','open','roof']));
    expect(types).toEqual(new Set(SETS[id]));
  });
  it(id+' km respects all tier weights even with a mostly complete book',()=>{
    const seen=new Set(SETS[id].filter((_,i)=>i%2===0));
    const random=rng(9011),frequency=new Map<string,number>();
    for(let i=0;i<40000;i++){
      const draw=drawDrop(route,seen,random);
      const r=COOKIES[flavour(route,draw)].rarity;
      frequency.set(r,(frequency.get(r)??0)+1);
    }
    for(const [r,{odds}] of Object.entries(DROPS))expect(Math.abs(frequency.get(r)!/400-odds)).toBeLessThan(.8);
  });
  it(id+' km has identical chips, powers, obstacles and pace across all drops on the same street',()=>{
    const street=new Course(79,route);
    const spots=new Set();
    for(const salt of [0,1000,10000,40000])for(const tier of [0,50,80,95]){
      const c=new Course(79,route,undefined,tier+salt);
      expect(c.obs).toEqual(street.obs);expect(c.powers).toEqual(street.powers);expect(c.chips).toEqual(street.chips);
      spots.add(c.eggs[0].d);
    }
    expect(spots.size).toBeGreaterThan(2);
    const a=new Sim(79,route,undefined,undefined,false,95),b=new Sim(79,route,undefined,undefined,false,95);
    b.course.eggs[0].missed=true;
    while(!a.over){drive(a,true);drive(b,true);a.step();b.step();}
    expect(a.found).toHaveLength(1);expect(b.found).toHaveLength(0);
    expect([a.t,a.timeLeft,a.chips,a.rushes,a.specialSeconds]).toEqual([b.t,b.timeLeft,b.chips,b.rushes,0]);
  });
  it(id+' km shares one draw and position in an eight-player lobby and a ghost link',()=>{
    const race=new Race({seed:1500,route:id,players:Array.from({length:8},(_,i)=>({name:'Run'+i,bib:LOOKS[i%6].bib,ready:true}))});
    const c=race.sims[0].course;
    for(const sim of race.sims)expect(sim.course.eggs).toEqual(c.eggs);
    vi.stubGlobal('location',{origin:'https://cookierun.club'});
    try{
      const url=new URL(challengeUrl({route:id,seed:1500,draw:c.draw,eggs:1,trace:[{t:2,lane:0}],time:null,name:'QA'}));
      const challenge=readChallenge(url.search)!;
      expect(new Course(challenge.seed,route,challenge.rules,challenge.draw).eggs).toEqual(c.eggs);
      url.searchParams.set('drop','-9');expect(readChallenge(url.search)).toBeNull();
    }finally{vi.unstubAllGlobals();}
  });
}

it('gives unseen flavours three times the weight of a duplicate within a tier',()=>{
  const seen=new Set([5]);let unseen=0;
  for(let i=0;i<1000;i++){
    const random=[.5,(i+.5)/1000,.915];
    const f=flavour(ROUTES[3],drawDrop(ROUTES[3],seen,()=>random.shift()!));
    if(f===6)unseen++;else expect(f).toBe(5);
  }
  expect(unseen).toBe(750);
});
it('retains the single roll, never the supplied cookie count, on the server ticket', async()=>{
  const args={op:'begin',route:'3',token:'d'.repeat(64),bib:1,seed:20261227,draw:3195,cookies:10};
  const ticket=await handle(args,async x=>x);
  expect(ticket).toMatchObject({rules:13,draw:3195});expect(ticket.cookies).toBeUndefined();
  for(const draw of [1.1,4294967296,-9,'93'])
    expect((await handle({...args,draw},async v=>v)).error).toBeTruthy();
});
it.each([[0,25],[5,50],[7,100],[9,250]])('banks cookie %i before a failed finish and pays duplicates only once',(id,reward)=>{
  const saved=fresh(),receipt=keepDrop(saved,'3',id,20261227);
  const original=load(writeSave(saved,null));
  expect(discoveries(original)).toContain(id);
  const stats={route:'3' as const,done:false,hearts:0,t:121,d:2200,chips:13,cookies:[id],time:121,nears:0,smashes:0,jumps:0,rolls:0,rushes:0};
  const a=settle(original,{...stats,pickup:receipt},20261227);
  expect(a.found).toEqual([id]);expect(a.save.drops[id].count).toBe(1);
  const second=keepDrop(a.save,'3',id,20261228),bank=a.save.chips;
  expect(second.bonus).toBe(reward);
  const b=settle(a.save,{...stats,pickup:second},20261228);
  expect(b.save.chips).toBe(bank+stats.chips+b.bonus-reward);
  expect(b.save.drops[id]).toEqual({count:2,firstDay:20261227,firstShop:'3'});
  expect(b.save.shopWins).toEqual({});
});
it('preserves legacy discoveries and lets a shared flavour count across both shops',()=>{
  const s=load('{"book":{"3":[0,1]},"shopWins":{"3":"gold"}}');
  expect(s.drops[0]).toEqual({count:1});
  expect(keepDrop(s,'5',0,20261227).bonus).toBe(25);
  expect(s.drops[0]).toEqual({count:2});
  expect(discoveries(s).size).toBe(2);
  expect(s.shopWins['3']).toBe('gold');
  expect(MISSIONS.filter(m=>m.stat==='cookies'&&m.goal>1).every(m=>m.total)).toBe(true);
});
