import {LOOKS} from '../runners';
import {LANE} from '../sim/course';
import {lanesAt,legalLane} from '../sim/dbkl';
import {ROUTES} from '../sim/route';
import {Sim, STEP, type Ev} from '../sim/sim';
import {HZ, type Field, type Key, type Move} from './types';

export function steer(s:Sim,k:Key) {
  if(k==='u')s.jump();
  else if(k==='d')s.duck();
  else s.move(k==='l'?-1:1);
}
export const GAP=1.85;
const WIDTH=1.18;
const lanes=[0,-1,1,-2,2,-1,1,0];

// Input-only netcode. Server time determines the tick and the server log settles
// conflicts. Re-simulate a short window on late input, never send player positions.
export class Race {
  tick=0;
  readonly sims:Sim[];
  readonly dropped:boolean[];
  readonly blocked:boolean[];
  readonly terminal:(Ev|undefined)[]=[];
  private reset?:()=>void;
  private order:number[];
  private controls=new Map<number,Move[]>();
  private known=new Map<string,Move>();
  private history:{tick:number;restore:()=>void}[]=[];
  private running:Sim[]=[];
  private current=0;
  private readonly calls:((s:Sim,d:number,x:number)=>void);
  constructor(readonly field:Field, private predict=true, route=ROUTES[field.route]) {
    const open=lanesAt(route.road,0);
    const grid=lanes.slice(0,5).filter(l=>open.includes(l));
    this.sims=field.players.map(({bib},i)=>{
      const s=new Sim(field.seed,route,LOOKS.find(p=>p.bib===bib)!.ratings);
      s.lane=grid.length===5 ? lanes[i] : grid[i%grid.length];
      s.x=s.lane*LANE; s.d=i<grid.length?0:-2.5*Math.floor(i/grid.length);
      return s;
    });
    this.dropped=this.sims.map(()=>false);
    this.blocked=this.sims.map(()=>false);
    this.order=this.sims.map((_,i)=>i);
    this.calls=(s,d,x)=>this.limit(s,d,x);
  }
  get finished() {return this.sims.every((s,i)=>s.over||this.dropped[i]);}
  standings() {
    const group=(s:Sim,i:number)=>s.done?0:s.dead||s.expired||this.dropped[i]?2:1;
    return this.sims.map((_,i)=>i).sort((a,b)=>{
      const x=this.sims[a],y=this.sims[b];
      return group(x,a)-group(y,b) || (x.done?x.t-y.t:y.d-x.d) || a-b;
    });
  }
  ingest(batch:Move[]) {
    let earliest=this.tick;
    for(const move of batch) {
      const [at,slot,key,n]=move,id=slot+':'+n;
      const prior=this.known.get(id);
      if(prior) {
        if(prior[0]===at&&prior[2]===key)continue;
        const old=this.controls.get(prior[0])!;
        old.splice(old.indexOf(prior),1);
        earliest=Math.min(earliest,prior[0]);
      }
      this.known.set(id,move);
      const list=this.controls.get(at)??[];
      list.push(move);
      list.sort((x,y)=>x[1]-y[1]||x[3]-y[3]);
      this.controls.set(at,list);
      earliest=Math.min(earliest,at);
    }
    if(earliest===this.tick)return false;
    const target=this.tick;
    while(this.history.length>0&&this.history.at(-1)!.tick>earliest)this.history.pop();
    const point=this.history.pop();
    if(point)point.restore();
    else if(this.reset)this.reset();
    else throw Error('No race history');
    this.tick=point?.tick??0;
    while(this.tick<target)this.step();
    return true;
  }
  private save() {
    const dropped=this.dropped.slice(),end=this.terminal.slice();
    const restore=this.sims.map(s=>s.checkpoint());
    this.history.push({tick:this.tick,restore:()=>{
      restore.forEach(fn=>fn());
      dropped.forEach((v,i)=>{this.dropped[i]=v;this.terminal[i]=end[i];});
    }});
    if(!this.tick)this.reset=this.history[0].restore;
    if(this.history.length>13)this.history.shift();
  }
  // Front to back. Already advanced leaders have priority. A runner alongside
  // occupies a lane even when jumping or using a speed power-up.
  private limit(s:Sim,d:number,x:number) {
    for(const b of this.running) {
      if(b===s||b.over)continue;
      const side=x-b.x;
      if(Math.abs(s.x-b.x)>=WIDTH)continue;
      if(Math.abs(s.d-b.d)>=GAP)continue;
      if(Math.abs(side)>=WIDTH-1e-7) {
        // Deny a cut into occupied space, including two simultaneous swaps.
        s.x=x;s.vx=0;
        s.lane=legalLane(s.route.road,d,Math.round(x/LANE));
        this.blocked[this.current]=true;
        continue;
      }
      if(b.d>d) {
        s.d=Math.max(d,b.d-GAP);
        s.spd=Math.min(s.spd,Math.max(0,(s.d-d)/STEP));
        this.blocked[this.current]=true;
      }
    }
  }
  step() {
    if(this.predict&&this.tick%30===0)this.save();
    for(const s of this.sims)s.events.length=0;
    const controls=this.controls.get(this.tick);
    if(controls)for(const [,i,k] of controls) {
      if(k==='out')this.dropped[i]=true;
      else if(!this.dropped[i])steer(this.sims[i],k);
    }
    this.running.length=0;
    this.order.sort((a,b)=>this.sims[b].d-this.sims[a].d||a-b);
    for(const i of this.order)if(!this.dropped[i]&&!this.sims[i].over)this.running.push(this.sims[i]);
    for(const i of this.order){
      const s=this.sims[i];
      this.current=i;this.blocked[i]=false;
      if(!s.over&&!this.dropped[i]){
        s.step(STEP,this.calls);
        if(s.over)this.terminal[i]=s.events.find(e=>e.t==='crash'||e.t==='finish'||e.t==='closed');
      }
    }
    this.tick++;
  }
  advance(to:number) {while(this.tick<to&&!this.finished)this.step();}
  result(i:number) {
    const s=this.sims[i];
    return s.done?{ticks:Math.round(s.t*HZ),cookies:s.found.length}:null;
  }
}
