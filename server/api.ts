import {LOOKS} from '../src/runners';
import {ROUTES, type RouteId} from '../src/sim/route';
import {compileCatalog} from '../src/sim/catalog';
import {Sim} from '../src/sim/sim';
import {CURRENT_RULES} from '../src/sim/course';
import {Race,steer} from '../src/online/race';
import {countryCodes,HZ,LAG,playerName,TICK_LIMIT,type Input,type Run,type Snapshot} from '../src/online/types';

type RequestData=Record<string,unknown>;
type RPC=(payload:RequestData)=>Promise<any>;
const check=(v:unknown,max=0xffffffff):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=max;
const err=(error:string)=>({error});
const invalid=err('Check your race details and try again.');
const controls=new Set(['l','r','u','d']);
const validCode=(value:unknown)=>typeof value==='string'&&/^\d{4}$/.test(value);

export function soloResult(info:Run,inputs:Input[],maxTicks:number,course=ROUTES[info.route]) {
  const s=new Sim(info.seed,course,LOOKS.find(p=>p.bib===info.bib)!.ratings,undefined,false,info.draw);
  let next=0;
  for(let t=0;t<maxTicks&&!s.over;t++) {
    while(next<inputs.length&&inputs[next][0]===t)steer(s,inputs[next++][1]);
    s.step();
    s.events.length=0;
  }
  return s.done&&next===inputs.length ? {ticks:Math.round(s.t*HZ),cookies:s.found.length}:null;
}

// The random device capability stays in this request. Only its digest is stored.
// Reconstruct every RPC payload from allowed fields, never forward raw commands.
export async function handle(body:RequestData,call:RPC,edgeCountry='') {
  const rpc:RPC=payload=>call({...payload,rules:CURRENT_RULES});
  if(!body||typeof body!=='object')return invalid;
  const {op,token,bib,route,seed,code,cursor,ticket,revision=0}=body;
  if(!check(revision,2147483647))return invalid;
  // Never accept a map, cookie value, timer or URL supplied by a player.
  // Public catalogue reads and the verifier use the same private RPC.
  if(op==='catalog') {
    const value=await rpc({op,...(body.revision===undefined?{}:{revision})});
    if(value.error)return err('Catalogue unavailable.');
    return compileCatalog(value).data;
  }
  const courseFor=async(id:unknown,version:number)=>{
    if(typeof id!=='string'||!check(version,2147483647))return;
    const routes=version===0?ROUTES:compileCatalog(await rpc({op:'catalog',revision:version})).routes;
    if(Object.hasOwn(routes,id))return routes[id as RouteId];
  };
  const country=countryCodes.includes(edgeCountry)?edgeCountry:'';
  if(typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))return invalid;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  const pid=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  if(op==='location')return {country};
  const name=playerName(body.name);
  if(op==='board') {
    if(!await courseFor(route,revision))return invalid;
    return rpc({op,pid,route,...(name?{name}:{})});
  }
  if(op==='begin'||op==='host'||op==='join') {
    if(!LOOKS.some(p=>p.bib===bib))return invalid;
    if(op!=='join'&&!await courseFor(route,revision))return invalid;
    if(op==='begin') {
      if(!check(seed)||body.legacy||(body.draw!==undefined&&!check(body.draw)))return invalid;
      return rpc({op,pid,bib,route,seed,revision,...(body.draw!==undefined?{draw:body.draw}:{})});
    }
    if(!name)return err('Enter a name of 1 to 14 characters.');
    if(op==='join')return validCode(code)?rpc({op,pid,code,bib,name,revision}):invalid;
    return rpc({op,pid,bib,name,route,revision,seed:crypto.getRandomValues(new Uint32Array(1))[0]%1000000000});
  }
  if(op==='post') {
    if(!name)return invalid;
    const solo=typeof ticket==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(ticket);
    if(!solo&&!validCode(code))return invalid;
    const proof=await rpc({op:'proof',pid,...(solo?{ticket}:{code})});
    if(proof.error)return proof;
    if(proof.used)return rpc({op:'board',pid,route:proof.route,name});
    const wall=Math.floor((proof.server-proof.start)*HZ/1000);
    if(!proof.start||wall<90*HZ)return err('Run still in progress. Please try again shortly.');
    const course=await courseFor(proof.route,proof.revision??0);
    if(!course)return invalid;
    let result,runner;
    if(solo) {
      const list=body.inputs;
      if(!Array.isArray(list)||list.length>5000||list.some((m,i)=>!Array.isArray(m)||m.length!==2||
         !check(m[0],TICK_LIMIT)||!controls.has(m[1])||(i&&list[i-1][0]>m[0])))return invalid;
      result=soloResult(proof,list,Math.min(TICK_LIMIT,wall+5*HZ),course);
      runner=proof.bib;
    } else {
      const race=new Race(proof as Snapshot,false,course);
      race.ingest(proof.moves);
      race.advance(Math.min(TICK_LIMIT,wall-LAG-1));
      runner=proof.players[proof.me].bib;
      result=race.result(proof.me);
    }
    if(!result)return err('This replay did not reach the finish. Check your connection and retry.');
    return rpc({op:'finish',pid,...(solo?{ticket}:{code,start:proof.start}),name,country,route:proof.route,bib:runner,...result});
  }
  if(!validCode(code))return invalid;
  if(op==='start'||op==='ready'||op==='leave')return rpc({op,pid,code});
  if(op==='sync') {
    const moves=body.moves;
    if(!check(cursor,40100)||!Array.isArray(moves)||moves.length>32||moves.some(m=>
      !Array.isArray(m)||m.length!==4||!check(m[0],TICK_LIMIT)||!controls.has(m[2])||!check(m[3],5000)))return invalid;
    return rpc({op,pid,code,cursor,moves:moves.map(m=>[m[0],0,m[2],m[3]])});
  }
  return invalid;
}
