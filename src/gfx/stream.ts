import { CHUNK } from './city';
import type * as THREE from 'three';
import type { Route } from '../sim/route';
import { release } from './builder';
import { buildJob, describe, unpackGeometry, STRIDES, VISIBLE, type Job, type Packet, type Palette } from './section';
import SectionWorker from './section.worker?worker&inline';

type Geometry=THREE.BufferGeometry;
type Pending={job:Job;resolve:(g:Geometry)=>void;reject:(e:unknown)=>void;promise:Promise<Geometry>};
const LOOKAHEAD=4;
export const MAX_BLOCKS=28;

// Workers can be unavailable in a file viewer or under a restrictive CSP.
// Build one job per task in that case. Always keep a synchronous path for
// jumps in the camera, sparse replays and devices that fall behind.
class Producer {
  private worker?: Worker;
  private pending=new Map<string,Pending>();
  private timer=0;
  private received=false;
  private fallbackTimer=0;
  constructor(private atlas:Palette) {
    try {
      const worker=this.worker=new SectionWorker();
      worker.onmessage=({data}:{data:{key:string;packet:Packet}})=>{
        this.received=true;
        const item=this.pending.get(data.key);
        if(!item) return;
        this.pending.delete(data.key);
        try {item.resolve(unpackGeometry(data.packet));} catch(e) {item.reject(e);}
        this.watch();
      };
      worker.onerror=e=>{e.preventDefault();this.fallback();};
      worker.onmessageerror=()=>this.fallback();
      worker.postMessage({atlas});
    } catch {this.fallback();}
  }
  get threaded() {return !!this.worker;}
  private watch() {
    clearTimeout(this.timer);
    if(!this.pending.size)return;
    const delay=this.received?6000:15000, deadline=performance.now()+delay;
    this.timer=window.setTimeout(()=>{
      // Tab suspension or a long GL call can delay both timers and messages.
      // Give queued replies a turn before treating a stalled producer as dead.
      if(document.hidden || performance.now()>deadline+500)this.watch();
      else this.fallback();
    },delay);
  }
  private fallback() {
    this.worker?.terminate(); this.worker=undefined;clearTimeout(this.timer);
    if(!this.pending.size || this.fallbackTimer) return;
    this.fallbackTimer=window.setTimeout(()=>{
      this.fallbackTimer=0;
      const next=this.pending.values().next().value;
      if(!next) return;
      this.pending.delete(next.job.key);
      try {next.resolve(buildJob(next.job,this.atlas));} catch(e) {next.reject(e);}
      this.fallback();
    },0);
  }
  request(job:Job) {
    const old=this.pending.get(job.key);
    if(old) return old.promise;
    let resolve!:Pending['resolve'],reject!:Pending['reject'];
    const promise=new Promise<Geometry>((yes,no)=>{resolve=yes;reject=no;});
    this.pending.set(job.key,{job,resolve,reject,promise});
    if(this.worker) {
      // Start the watchdog after the current task. GPU setup can block this
      // thread even when the worker is already posting completed blocks.
      if(this.pending.size===1)this.timer=window.setTimeout(()=>this.watch(),0);
      try {this.worker.postMessage(job);} catch {this.fallback();}
    } else this.fallback();
    return promise;
  }
}

export class Streets {
  readonly chunks=new Map<string,Geometry>();
  private source:Producer;
  private active:string[]=[];
  private wanted=new Set<string>();
  private start=new Set<string>();
  private first=NaN;
  private previewAt=NaN;
  private previewReady=false;
  private route?:Route;
  private version=0;
  private cache=new Map<number,ReturnType<typeof describe>>();
  misses=0;
  constructor(private atlas:Palette) {this.source=new Producer(atlas);}
  get threaded(){return this.source.threaded;}
  crowd() {
    return Promise.all([0,1,2].map(outfit=>Promise.all(Array.from({length:STRIDES},(_,frame)=>
      this.source.request({key:'stride/'+outfit+'/'+frame,outfit,frame}).then(release)))));
  }
  private block(n:number,far:boolean) {
    const id=n*2+Number(far);
    let b=this.cache.get(id);
    if(!b) {b=describe(this.route!,n,far);this.cache.set(id,b);}
    return b;
  }
  private keep(key:string,geo:Geometry) {
    this.chunks.set(key,release(geo));
    // Prioritise the camera, then upcoming blocks and a quick restart.
    while(this.chunks.size>MAX_BLOCKS) {
      let cold:string|undefined;
      for(const k of this.chunks.keys()) {
        if(this.active.includes(k)||this.wanted.has(k)||this.start.has(k))continue;
        cold=k;break;
      }
      if(!cold) break;
      this.chunks.get(cold)!.dispose();
      this.chunks.delete(cold);
    }
    return geo;
  }
  private window(first:number,ahead:number) {
    const jobs=new Map<string,ReturnType<typeof describe>>();
    const add=(i:number,far:boolean)=>{const b=this.block(i,far);jobs.set(b.key,b);};
    for(let j=0;j<VISIBLE;j++)add(first+j,j>=4);
    for(let i=1;i<=ahead;i++) {
      add(first+i+3,false);
      add(first+i+VISIBLE-1,true);
    }
    return jobs;
  }
  private prepare(first:number,progress?:(n:number)=>void,ahead=LOOKAHEAD) {
    const jobs=this.window(first,ahead), generation=this.version;
    this.wanted=new Set(jobs.keys());
    let done=0;
    return Promise.all([...jobs.values()].map(async job=>{
      if(!this.chunks.has(job.key)){
        const geo=await this.source.request(job);
        if(this.version===generation && (this.wanted.has(job.key)||this.start.has(job.key)) && !this.chunks.has(job.key))this.keep(job.key,geo);
      }
      if(generation===this.version)progress?.(++done/jobs.size);
    }));
  }
  async warm(route:Route,progress?:(n:number)=>void) {
    this.version++;this.route=route;this.previewAt=this.first=NaN;
    this.cache.clear();this.start.clear();
    for(let j=0;j<VISIBLE;j++)this.start.add(this.block(j-1,j>=4).key);
    await this.prepare(-1,progress);
  }
  // Film and Paint jump straight to a landmark for their title screen.
  // Leave the last scene up during that jump rather than building eight
  // distant blocks inside a single animation frame.
  preview(first:number) {
    if(first===this.first)return true;
    if(first!==this.previewAt) {
      this.previewAt=first;
      this.previewReady=false;
      const generation=this.version;
      const ready=()=>{
        if(generation===this.version && this.previewAt===first)this.previewReady=true;
      };
      // Old camera + new camera + the eight starting blocks fit in the cache.
      void this.prepare(first,undefined,0).then(ready,ready);
    }
    return this.previewReady;
  }
  // Mesh slots need updating only once each time a 40 m boundary is crossed.
  follow(first:number,slots:THREE.Mesh[]) {
    if(first===this.first && Number.isNaN(this.previewAt))return;
    const title=first===this.previewAt;
    this.previewAt=NaN;
    this.first=first;
    const blocks=slots.map((_,i)=>this.block(first+i,i>=4));
    this.active=blocks.map(b=>b.key);
    this.wanted.clear();
    for(let i=0;i<slots.length;i++) {
      const b=blocks[i],slot=slots[i];
      let geo=this.chunks.get(b.key);
      if(!geo) {this.misses++;geo=this.keep(b.key,buildJob(b,this.atlas));}
      slot.geometry=geo;
      slot.castShadow=i<4;slot.position.z=-(first+i)*CHUNK;
    }
    if(!title)void this.prepare(first).catch(()=>{}); // retry on demand if a background job failed
  }
}
