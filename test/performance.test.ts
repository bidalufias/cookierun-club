import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { FrameMeter, pixelRatio, QualityControl } from '../src/performance';
import { ROUTES, LEGACY_3, LEGACY_5 } from '../src/sim/route';
import { CHUNK } from '../src/gfx/city';
import { describe as blockAt, packGeometry, unpackGeometry, VISIBLE, type Palette } from '../src/gfx/section';
import { Builder } from '../src/gfx/builder';
import { MAX_BLOCKS, Streets } from '../src/gfx/stream';
import { Sound } from '../src/audio';

function feed(q:QualityControl,ms:number,seconds:number) {
  for(let i=0;i<seconds*1000/ms;i++)q.sample(ms);
}

describe('adaptive rendering',()=>{
  it('ignores isolated stalls, fixed quality settings and a steady 30 Hz cap',()=>{
    const q=new QualityControl(1,1.3);
    for(let i=0;i<10;i++){feed(q,16.66,1);q.sample(250);}
    feed(q,1000/30,25);
    expect(q.changes).toBe(0);
    const fixed=new QualityControl(2,1.6,true);
    feed(fixed,65,30);
    expect(fixed.current).toEqual({tier:2,px:1.6});
  });
  it('lowers resolution before shading and recovers only after sustained headroom',()=>{
    const q=new QualityControl(1,1.3);
    feed(q,40,1);
    expect(q.changes).toBe(0);
    feed(q,40,1);
    expect(q.current).toEqual({tier:1,px:1.1});
    feed(q,40,4);
    expect(q.current.tier).toBe(0);
    feed(q,16,8);
    expect(q.current.tier).toBe(0);
    feed(q,16,21);
    expect(q.current).toEqual({tier:1,px:1.3});
  });
  it('bounds pixel cost without upscaling a low-resolution screen',()=>{
    expect(pixelRatio(390,844,1.3,true)).toBe(1.3);
    expect(pixelRatio(360,760,.65,true)).toBe(.65);
    const px=pixelRatio(2160,3840,1.6,false);
    expect(px*px*2160*3840).toBeCloseTo(2_400_000,1);
    const q=new QualityControl(1,.65);
    feed(q,55,20);expect(q.current.px).toBe(.65);
  });
  it('reports wall time, upper percentile and stalls using constant storage',()=>{
    const m=new FrameMeter();
    m.add(-4);m.add(NaN);
    for(let i=0;i<95;i++)m.add(16.67);
    for(let i=0;i<5;i++)m.add(80);
    expect(m.report()).toEqual({frames:100,fps:50.4,p95:17,seconds:2,stalls:5});
    m.reset();expect(m.report().frames).toBe(0);
    m.add(2100);expect(m.report().p95).toBe(1000);
  });
  it('does not allocate an audio context for muted play',()=>{
    const sound=new Sound();sound.mute(true);sound.start();
    sound.suspend(false);sound.tick({rain:1,speed:1,slow:0});
    expect(sound.muted).toBe(true);
  });
});

const region={u0:0,v0:0,u1:1,v1:1};
const atlas:Palette=new Proxy({},{get:()=>region});
describe('streamed streets',()=>{
  it('preserves packed half floats, index type and normalized attributes after transfer',()=>{
    const b=new Builder(region);
    b.box(0,0,0,2,1,2,{c:'#123456',r:.75});
    const g=b.build(),p=packGeometry(g);
    const copy=unpackGeometry(structuredClone(p));
    expect((copy.getAttribute('aMat') as THREE.Float16BufferAttribute).isFloat16BufferAttribute).toBe(true);
    for(const [key,a] of Object.entries(g.attributes)) {
      const b=copy.getAttribute(key);
      expect([b.itemSize,b.normalized,b.array]).toEqual([a.itemSize,a.normalized,a.array]);
    }
    expect(copy.index!.array).toEqual(g.index!.array);
  });
  it('keeps the landmark and road data on both routes and legacy challenges',()=>{
    for(const r of [ROUTES[3],ROUTES[5],LEGACY_3,LEGACY_5]) {
      const sites=new Map(r.sights.map(([d,name])=>[Math.floor(d/CHUNK),name]));
      for(let n=-1;n<r.finish/CHUNK+12;n++){
        const block=blockAt(r,n,false);
        expect(block.sight).toBe(sites.get(n));
        expect(block.road).toBe(r.road?r.id:undefined);
        expect(block.key).not.toEqual(blockAt(r,n,true).key);
      }
    }
  });
  it('runs without a worker, handles an interrupted route change and caps the cache',async()=>{
    vi.stubGlobal('window',globalThis);
    vi.stubGlobal('Worker',undefined);
    try {
      const streets=new Streets(atlas),r=ROUTES[5];
      const slots=Array.from({length:VISIBLE},()=>new THREE.Mesh());
      const old=streets.warm(ROUTES[3]);
      await Promise.all([old,streets.warm(r)]);
      expect(streets.threaded).toBe(false);
      streets.follow(-1,slots);
      expect(streets.misses).toBe(0);
      for(const title of [53,65]) {
        await vi.waitUntil(()=>streets.preview(title),{timeout:4000,interval:10});
        expect(streets.chunks.size).toBeLessThanOrEqual(MAX_BLOCKS);
        streets.follow(title,slots);
        expect(streets.misses).toBe(0);
      }
      streets.follow(-1,slots);
      let disposals=0;
      for(const geo of streets.chunks.values())geo.addEventListener('dispose',()=>disposals++);
      for(const first of [8,21,51,87,110,-1]){
        streets.follow(first,slots);
        expect(streets.chunks.size).toBeLessThanOrEqual(MAX_BLOCKS);
        slots.forEach((slot,j)=>{
          expect(slot.geometry).toBe(streets.chunks.get(blockAt(r,first+j,j>=4).key));
          expect(slot.position.z).toBe(-(first+j)*CHUNK);
          expect(slot.castShadow).toBe(j<4);
        });
      }
      expect(disposals).toBeGreaterThan(0);
      await streets.warm(r);
      expect(streets.chunks.size).toBeLessThanOrEqual(MAX_BLOCKS);
    } finally {vi.unstubAllGlobals();}
  },15000);
});
