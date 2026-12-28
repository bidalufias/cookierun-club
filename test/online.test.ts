import {it,expect,describe} from 'vitest';
import {LOOKS} from '../src/runners';
import {Race,GAP} from '../src/online/race';
import {HZ,playerName,raceTime,type Field,type Input,type Move} from '../src/online/types';
import {Sim} from '../src/sim/sim';
import {ROUTES} from '../src/sim/route';
import {handle,soloResult} from '../server/api';
import {drive} from './bot';

const pack=(count=2):Field=>({route:'3',seed:9,players:Array.from({length:count},(_,i)=>({name:'R'+i,bib:[1,2,3,8,5,6][i%6],ready:true}))});
const behind=()=>{
  const race=new Race(pack()),[front,back]=race.sims;
  front.d=2;front.stumble=4;back.rush=5;back.lane=back.x=0;
  return {race,front,back};
};
describe('live runner traffic',()=>{
  it('requires a clear lane to pass even with a jump, speed boost and a stumbling leader',()=>{
    const {race,front,back}=behind();
    back.jump();race.advance(80);
    expect(front.d-back.d).toBeCloseTo(GAP,6);
    expect(race.blocked[1]).toBe(true);
    back.move(1);race.advance(190);
    expect(back.d).toBeGreaterThan(front.d);
    expect(back.x).toBeGreaterThan(2);
  });
  it('does not let two runners swap through one another',()=>{
    const race=new Race(pack());
    race.ingest([[0,0,'l',1],[0,1,'r',1]]);
    for(let t=0;t<100;t++){
      race.step();
      const [a,b]=race.sims;
      expect(a.x-b.x).toBeGreaterThanOrEqual(1.18-1e-6);
    }
  });
  it('removes a disconnected blocker from the field',()=>{
    const {race,front,back}=behind();
    race.ingest([[10,0,'out',-1]]);race.advance(130);
    expect(back.d).toBeGreaterThan(front.d);
    expect(race.standings()[0]).toBe(1);
  });
  it('replays corrections, reordered packets, duplicates and reconnections exactly like the server',()=>{
    const a=new Race(pack(8)),b=new Race(pack(8),false);
    const moves:Move[]=[[39,1,'u',1],[110,0,'l',1],[180,3,'out',-1],[420,4,'d',1],[789,5,'u',1],[824,7,'r',1]];
    b.ingest(moves);b.advance(1300);
    a.advance(180);a.ingest([[89,0,'l',1]]);a.advance(250);
    a.ingest(moves.slice(0,3));a.advance(875);a.ingest(moves);a.advance(1300);
    expect(a.ingest(moves)).toBe(false);
    const state=(r:Race)=>r.sims.map(s=>[s.t,s.d,s.vx,s.x,s.y,s.spd,s.lane,s.hearts,s.trace,s.chips,s.flow,s.found]);
    expect(state(a)).toEqual(state(b));
    expect(a.standings()).toEqual(b.standings());
  });
});
describe('score verification',()=>{
  it('supports international names and rejects markup and multiline text',()=>{
    expect(playerName('  小明  ')).toBe('小明');expect(playerName('ஆதி')).toBe('ஆதி');
    expect(playerName('A<b>')).toBe('');expect(playerName('A\nB')).toBe('');
    expect(raceTime(121*HZ+60)).toBe('2:01.500');
  });
  for(const route of ['3','5'] as const)it.each(LOOKS)('reconstructs $name on the '+route+' km map from inputs alone',async({bib,ratings})=>{
    const inputs:Input[]=[],s=new Sim(9,ROUTES[route],ratings);
    const l=s.move.bind(s),u=s.jump.bind(s),d=s.duck.bind(s);
    let t=0;
    s.move=dir=>{inputs.push([t,dir>0?'r':'l']);l(dir);};
    s.duck=()=>{inputs.push([t,'d']);d();};s.jump=()=>{inputs.push([t,'u']);u();};
    while(!s.over){drive(s,true);s.step();t++;}
    expect(s.done).toBe(true);
    expect(s.found).toHaveLength(1);
    const run={route,seed:9,bib,legacy:false};
    expect(soloResult(run,inputs,t)).toEqual({ticks:t,cookies:s.found.length});
    expect(soloResult(run,[],t)).toBeNull();
    const body={op:'post',token:'a'.repeat(64),ticket:'f'.repeat(8)+'-1111-1111-1111-111111111111',country:'MY',name:'Tester',inputs,ticks:1,cookies:999};
    const reply=await handle(body,async p=>p.op==='proof'?{...run,server:500000,start:1000}:p,'SG');
    expect(reply).toMatchObject({op:'finish',country:'SG',rules:13,ticks:t,cookies:s.found.length,route});
    expect(reply.token).toBeUndefined();
    expect(reply.pid).not.toBe(body.token);
  });
  it('cannot call raw internal procedures or submit a finished time directly',async()=>{
    for(const op of ['finish','proof','update','board'])expect(await handle({op,token:'f'.repeat(64),ticks:5000,route:'7'},async()=>{throw Error('unexpected RPC');})).toHaveProperty('error');
  });
});

it('reconstructs a multiplayer finish from the authoritative log and ignores client scores',async()=>{
  const race=new Race(pack(8),false),moves:Move[]=[];
  for(let i=1;i<8;i++)moves.push([170,i,'out',-1]);
  race.ingest(moves);
  const runner=race.sims[0];
  let seq=0,active=true;
  const left=runner.move.bind(runner),jump=runner.jump.bind(runner),duck=runner.duck.bind(runner);
  const record=(k:'u'|'l'|'r'|'d')=>{
    if(!active)return;
    const m:Move=[race.tick,0,k,++seq];moves.push(m);race.ingest([m]);
  };
  runner.move=d=>active?record(d<0?'l':'r'):left(d);
  runner.jump=()=>active?record('u'):jump();
  runner.duck=()=>active?record('d'):duck();
  while(!runner.over&&race.tick<50000){active=true;drive(runner,true);active=false;race.step();}
  expect(runner.done).toBe(true);
  const reply=await handle({op:'post',token:'3'.repeat(64),code:'0042',name:'Tester',country:'MY',ticks:1},async p=>
    p.op==='proof'?{...pack(8),moves,server:400000,start:1000,me:0}:p);
  expect(reply).toMatchObject({op:'finish',country:'',code:'0042',route:'3',bib:1,...race.result(0)});
});

it('uses a recognised gateway country only, even when the client sends a country',async()=>{
  const body={op:'location',token:'a'.repeat(64),country:'SG'};
  const never=async()=>{throw Error('No database call needed');};
  expect(await handle(body,never,'MY')).toEqual({country:'MY'});
  expect(await handle(body,never,'XX')).toEqual({country:''});
  expect(await handle(body,never)).toEqual({country:''});
});
