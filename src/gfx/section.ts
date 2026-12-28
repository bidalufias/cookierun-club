import * as THREE from 'three';
import type { Region } from './atlas';
import { Builder } from './builder';
import { buildChunk, CHUNK } from './city';
import { blockProfile } from './dbkl';
import { BUKIT, TAR, type RoadPlan } from '../sim/dbkl';
import type { Route, RouteId, Sight, StreetId } from '../sim/route';
import { OUTFITS, stride } from './people';
import { SURF } from './surfaces';

export const STRIDES=10;
export const VISIBLE=8;
const outfits=[0,1,4];
export type Palette=Record<string,Region>;
export interface Block {
  key:string; street:StreetId; variant:number; far:boolean; sight?:Sight;
  start:number; road?:RouteId; plan?:RoadPlan;
}
export type Job=Block | {key:string; outfit:number; frame:number};
export function describe(route:Route, n:number, far:boolean):Block {
  const start=n*CHUNK, street=route.legs[route.legAt(start+CHUNK/2)].street;
  const sight=route.sights.find(([d])=>Math.floor(d/CHUNK)===n)?.[1];
  const variant=sight ? Number(start>route.finish/2) : ((n*7+Math.floor(n/3))%3+3)%3;
  const profile=route.road ? blockProfile(start,route.road) : 'legacy';
  return {street,variant,far,sight,start,road:route.road ? route.id : undefined,
    ...(route.id.startsWith('m-') ? {plan:route.road} : {}),
    key:[street,variant,Number(far),sight,route.id.startsWith('m-') ? route.id+'/'+profile : profile].join('/')};
}
export function buildJob(job:Job,r:Palette) {
  if('outfit' in job) {
    const b=new Builder(r.blank);
    b.at(stride(OUTFITS[outfits[job.outfit]],job.frame/STRIDES),0,0,0,{r:.85,s:SURF.fabric});
    return b.build();
  }
  const road=job.road==='3' ? TAR : job.road==='5' ? BUKIT : job.plan;
  return buildChunk(job.street,job.variant,r,job.far,job.sight,road?job.start:undefined,road);
}

// Transfer the packed arrays unchanged, including normalized and half-float attributes.
type Field={data:THREE.TypedArray; size:number; normalized:boolean; half:boolean};
export type Packet={fields:Record<string,Field>;index:THREE.TypedArray};
export function packGeometry(geo:THREE.BufferGeometry):Packet {
  const fields:Packet['fields']={};
  for(const [name,a] of Object.entries(geo.attributes))
    fields[name]={data:a.array,size:a.itemSize,normalized:a.normalized,half:a instanceof THREE.Float16BufferAttribute};
  return {fields,index:geo.index!.array};
}
export function unpackGeometry(packet:Packet) {
  const g=new THREE.BufferGeometry();
  for(const [key,f] of Object.entries(packet.fields)) {
    const a=new THREE.BufferAttribute(f.data,f.size,f.normalized);
    if(f.half) Object.assign(a,{isFloat16BufferAttribute:true});
    g.setAttribute(key,a);
  }
  g.setIndex(new THREE.BufferAttribute(packet.index,1));
  return g;
}
