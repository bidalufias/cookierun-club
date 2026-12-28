import {expect,it} from 'vitest';
import example from './fixtures/catalog.json';
import {bundled,compileCatalog,type Catalog} from '../src/sim/catalog';
import {Course} from '../src/sim/course';
import {Sim} from '../src/sim/sim';
import {ROUTES} from '../src/sim/route';
import {COOKIES,SETS,locationOf} from '../src/sim/collection';
import {SHOPS} from '../src/sim/shop';
import {load,settle,writeSave,fresh,PAR} from '../src/meta';
import {Race} from '../src/online/race';
import {handle} from '../server/api';
import type {Input} from '../src/online/types';
import {LOOKS} from '../src/runners';
import {drive} from './bot';
import {installCatalog} from '../src/content';
import {packTrace,readChallenge} from '../src/share';
import {shopfront,recipeImages} from '../src/shopArt';
import {describe,buildJob} from '../src/gfx/section';
import type { Region } from '../src/gfx/atlas';

const sample=()=>structuredClone(example) as Catalog;
const id='m-garden';
const token='a'.repeat(64);
it('allows a new flavour at an existing shop without changing mechanics or mutating other editions',()=>{
  const c=sample();
  c.maps=[]; c.cookies.pop();
  const before=compileCatalog(bundled),next=compileCatalog(c);
  expect(next.sets[3]).toContain(20);
  expect(before.sets[3]).not.toContain(20);
  for(const seed of [2,3,4,5]){
    const a=new Sim(seed,before.routes[3],undefined,11,false,250),b=new Sim(seed,next.routes[3],undefined,11,false,250);
    expect(b.course.recipes).toEqual([20]);
    expect(b.course.eggs.map(e=>e.d)).toEqual(a.course.eggs.map(e=>e.d));
    while(!a.over){drive(a,true);a.step();drive(b,true);b.step();}
    expect([b.t,b.done,b.timeLeft,b.found.length]).toEqual([a.t,a.done,a.timeLeft,1]);
  }
  expect(COOKIES).toHaveLength(20);
  expect(ROUTES[3].menu).toBeUndefined();
});
it('validates IDs, artwork, geometry, placement, bonuses and labels before installing',()=>{
  const bad:((c:Catalog)=>void)[]=[
    c=>c.cookies[0].id=2,c=>c.cookies[0].story='<img src=x>',c=>c.cookies[0].art='../a.png',
    c=>c.cookies[1].art='https://evil.example/a.png',c=>c.maps[0].id='__proto__' as typeof id,
    c=>c.maps[0].seconds=c.maps[0].lastOrders,c=>c.maps[0].line=[0,0,0,0,0,33,0,0],
    c=>c.maps[0].legs[0].at=1,c=>c.maps[0].sights=[[500,'unknown' as 'station']],
    c=>c.maps[0].lanes=[[0,[0,2]]],c=>c.maps[0].recipes[3]=3,
    c=>c.maps[0].recipes[9]=123,c=>c.maps[0].recipes[9]=5,
    c=>c.maps.push(c.maps[0]),c=>c.rotations[0].variants=[21],
    c=>c.rotations[0].slot=9,c=>c.rotations[0].variants=[6]
  ];
  for(const change of bad){const c=sample();change(c);expect(()=>compileCatalog(c)).toThrow();}
  expect(ROUTES[id]).toBeUndefined();
});
it('shares the compiled route with scenery workers, lobbies and both clocks',()=>{
  const c=sample();c.maps[0].lanes=[[0,[-1,0,1]]];
  const r=compileCatalog(c).routes[id];
  const job=structuredClone(describe(r,25,false));
  expect(job.plan?.finish).toBe(4000);
  const palette=new Proxy<Record<string,Region>>({},{get:()=>({u0:0,u1:1,v0:0,v1:1})});
  expect(buildJob(job,palette).getAttribute('position').count).toBeGreaterThan(0);
  const race=new Race({seed:9,route:id,players:Array.from({length:8},(_,i)=>({bib:1,name:'Runner'+i,ready:true}))},false,r);
  expect(race.sims.every(s=>Math.abs(s.lane)<=1&&s.opening===175)).toBe(true);
  expect(new Set(race.sims.map(s=>s.d+':'+s.lane)).size).toBe(8);
  for(const runner of LOOKS){
    const sim=new Sim(27,r,runner.ratings,11,true,95);
    expect(sim.opening).toBe(169);
    while(!sim.over){drive(sim,true);sim.step();}
    expect(sim.found).toEqual([21]);
    expect(sim.done).toBe(true);
  }
});
it('replays the server ticket edition even if the client asks for a new menu or invents a score',async()=>{
  const r=compileCatalog(example).routes[id];
  const s=new Sim(27,r,LOOKS[0].ratings),inputs:Input[]=[];
  const left=s.move.bind(s),jump=s.jump.bind(s),duck=s.duck.bind(s);
  let ticks=0;
  s.move=d=>{inputs.push([ticks,d>0?'r':'l']);left(d);};
  s.jump=()=>{inputs.push([ticks,'u']);jump();};
  s.duck=()=>{inputs.push([ticks,'d']);duck();};
  while(!s.over){drive(s,true);s.step();ticks++;}
  expect(s.done).toBe(true);
  const answer=await handle({op:'post',token,ticket:'12345678-0000-0000-0000-123456789abc',revision:53,route:'5',name:'QA',ticks:5,cookies:99,inputs},
    async payload=>{
      if(payload.op==='proof')return {start:1000,server:400000,bib:LOOKS[0].bib,seed:27,route:id,revision:2};
      if(payload.op==='catalog'){expect(payload.revision).toBe(2);return example;}
      return payload;
    });
  expect(answer).toMatchObject({op:'finish',route:id,ticks,cookies:1});
  for(const op of ['host','begin','board','publish']) {
    const result=await handle({op,token,revision:2,route:'m-fake',data:example,bib:1,seed:3,name:'QA'},async p=>{
      expect(p.op).toBe('catalog');return example;
    });
    expect(result.error).toBeTruthy();
  }
});
it('keeps newer discoveries and stamps through fallback and reopens pinned ghost links',()=>{
  const older=writeSave(fresh(),JSON.stringify({stars:{[id]:3},shopWins:{[id]:'gold'},book:{[id]:[20,21],3:[20]}}));
  expect(load(older).shopWins[id]).toBeUndefined();
  const c=compileCatalog(example);
  const images=new Map(['kopi.webp','pandan.webp','garden.webp','loop.png','parcel.webp'].map(file=>[file,{src:'blob:'+file} as HTMLImageElement]));
  installCatalog(c,images);
  expect(ROUTES[id].km).toBe(4);expect(PAR[id]).toBe(211);expect(SETS[id]).toContain(20);
  expect(SHOPS[id].signature).toBe(21);
  expect(COOKIES).toHaveLength(22);expect(locationOf(20)).toEqual(['3',id]);
  expect(shopfront[id]).toBe('blob:garden.webp');expect(recipeImages[21].src).toBe('blob:pandan.webp');
  const save=load(older);expect(save.shopWins[id]).toBe('gold');expect(save.book[id]).toEqual([20,21]);
  expect(save.book[3]).toContain(20);
  const solo=settle(fresh(),{route:id,shopMode:'standard',done:true,d:4000,time:205,cookies:[21],chips:400,
    hearts:3,jumps:1,rolls:1,nears:0,rushes:1,smashes:0},20261227);
  expect(load(writeSave(solo.save,null)).shopWins).toEqual({[id]:'standard'});
  const trace=packTrace(Array.from({length:80},(_,i)=>({t:2*(i+1),lane:0})),true,id);
  expect(readChallenge('?r='+id+'&s=5&v=11&g='+trace+'&c=888&cv=2&t=16000')).toMatchObject({route:id,eggs:1,time:160});
  expect(readChallenge('?r='+id+'&s=5&v=9&g='+trace)).toBeNull();
  expect(new Course(7,ROUTES[3],11,250).eggs.map(e=>e.kind)).toContain(20);
});
