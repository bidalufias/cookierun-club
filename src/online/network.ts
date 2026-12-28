import {Race} from './race';
import { CURRENT_RULES, type Rules } from '../sim/course';
import {HZ,LAG,TICK_LIMIT,type Key,type Move,type Snapshot} from './types';

import {base} from './endpoint';
import {revision} from '../content';

const api=base+CURRENT_RULES;
let secret='';
function identity(){
  if(secret)return secret;
  try{secret=localStorage.getItem('crc.device')||'';}catch{/* Ephemeral identity in private mode. */}
  if(!/^[a-f0-9]{64}$/.test(secret)){
    secret=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
    try{localStorage.setItem('crc.device',secret);}catch{/* Memory only. */}
  }
  return secret;
}
type Payload=Record<string,unknown>;
export class ClubError extends Error {}
function checked<T>(reply:T&{error?:string}):T {
  if(reply.error)throw new ClubError(reply.error);
  return reply;
}
const encode=(data:Payload)=>JSON.stringify({...data,revision,token:identity()});
export async function send<T>(data:Payload,timeout=12000,rules:Rules=CURRENT_RULES):Promise<T>{
  const response=await fetch(base+rules,{method:'POST',headers:{'Content-Type':'text/plain'},body:encode(data),
    cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)});
  if(!response.ok)throw Error();
  return checked<T>(await response.json());
}
export const message=(e:unknown)=>e instanceof ClubError?e.message:'Could not reach the club. Check your connection and try again.';

// One outstanding exchange, with sequenced retries on a lost acknowledgement.
// Fallback POST also bridges the Edge worker lifetime on longer runs.
class Stream {
  ws?:WebSocket;
  retry=0;
  connect(){
    if(this.ws||performance.now()<this.retry)return;
    this.retry=performance.now()+15000;
    try {
      const ws=this.ws=new WebSocket(api.replace('https:','wss:'));
      ws.onclose=()=>{if(this.ws===ws)this.ws=undefined;};
      ws.onerror=()=>ws.close();
    }catch{/* use HTTP */}
  }
  async sync(data:Payload) {
    this.connect();
    const ws=this.ws;
    if(!ws||ws.readyState!==WebSocket.OPEN)return send<Snapshot>(data,4500);
    return new Promise<Snapshot>((resolve,reject)=>{
      const end=()=>{clearTimeout(timer);ws.onmessage=null;ws.removeEventListener('close',fail);};
      const fail=()=>{end();ws.close();reject(Error());};
      const timer=setTimeout(fail,2600);
      ws.addEventListener('close',fail);
      ws.onmessage=e=>{
        end();
        try{resolve(checked<Snapshot>(JSON.parse(e.data)));}
        catch(error){reject(error);}
      };
      ws.send(encode(data));
    });
  }
  close(){this.ws?.close();this.ws=undefined;}
}
export class Session {
  private stream=new Stream();
  private timer=0;
  private busy=false;
  private closed=false;
  private pending:Move[]=[];
  private seq=0;
  private bestRTT=Infinity;
  private offset=0;
  private lastSync=performance.now();
  private next='sync';
  snap!:Snapshot;
  race?:Race;
  constructor(private report:(room:Session,correction:boolean)=>void,private fail:(text:string)=>void){}
  get me(){return this.snap.me;}
  get lagging(){return performance.now()-this.lastSync>2000;}
  get ms(){return performance.now()+this.offset-this.snap.start;}
  get target(){return Math.min(TICK_LIMIT,Math.max(0,Math.floor(this.ms*.12)));}
  confirmedThrough(t:number){
    return !this.pending.some(m=>m[0]<=Math.ceil(t*HZ)) && this.snap.server-this.snap.start>(t+(LAG+1)/HZ)*1000;
  }
  get confirmed(){
    const s=this.race?.sims[this.me];
    return s?.over&&!this.pending.length&&this.snap.server-this.snap.start>(s.t+(LAG+1)/HZ)*1000;
  }
  async enter(data:Payload) {
    const before=performance.now();
    const snap=await send<Snapshot>(data);
    if(this.closed){void send({op:'leave',code:snap.code}).catch(()=>{});return;}
    this.receive(snap,before);
    this.schedule(50);
  }
  private receive(snap:Snapshot,before:number) {
    const time=performance.now(),rtt=time-before;
    if(rtt<this.bestRTT||rtt<200&&rtt<this.bestRTT*1.25) {
      this.bestRTT=rtt;
      this.offset=snap.server-before-rtt/2;
    }
    this.lastSync=time;
    this.snap=snap;
    let corrected=false;
    if(snap.start) {
      this.race??=new Race(snap);
      corrected=this.race.ingest(snap.moves);
      this.pending=this.pending.filter(m=>m[3]>snap.ack);
    }
    this.report(this,corrected);
  }
  press(key:Key) {
    if(!this.race||this.ms<0||this.race.sims[this.me].over||this.pending.length>=32||this.seq>=5000)return;
    const m:Move=[this.race.tick,this.me,key,++this.seq];
    this.pending.push(m);
    this.race.ingest([m]);
    this.schedule(0);
  }
  command(op:'ready'|'start'){this.next=op;this.schedule(0);}
  private schedule(delay:number){
    if(this.closed||this.busy)return;
    clearTimeout(this.timer);this.timer=window.setTimeout(()=>void this.poll(),delay);
  }
  private async poll(){
    this.busy=true;
    const op=this.next;
    this.next='sync';
    const before=performance.now();
    let backoff=0;
    try{
      const cmd={code:this.snap.code,op};
      const snap=op==='sync'?await this.stream.sync({...cmd,cursor:this.snap.cursor,moves:this.pending.slice(0,32)}):await send<Snapshot>(cmd);
      if(!this.closed)this.receive(snap,before);
    }catch(error){
      if(this.closed)return;
      if(performance.now()-this.lastSync>10000||error instanceof ClubError&&/no longer|not found|closed/.test(error.message)){
        this.close();this.fail(message(error));return;
      }
      if(op==='ready')this.next='ready';
      backoff=450;
    }finally{
      this.busy=false;
      const cadence=this.pending.length||this.next!=='sync'?0:this.race?160:850;
      this.schedule(backoff||Math.max(0,cadence-(performance.now()-before)));
    }
  }
  close(leave=true) {
    if(this.closed)return;
    this.closed=true;
    clearTimeout(this.timer);
    this.stream.close();
    if(leave&&this.snap)void send({op:'leave',code:this.snap.code}).catch(()=>{});
  }
}
