import { it, expect } from 'vitest';
import { MeshStandardMaterial, Vector3 } from 'three';
import { LOOKS } from '../src/runners';
import { Runner } from '../src/gfx/runner';
import { Warmup } from '../src/gfx/warmup';
import { SCALE } from '../src/gfx/gait';

it('opens with a distinct drill per bib and rehearses both sides before switching',()=>{
  const openings=new Set<string>();
  for (const look of LOOKS) {
    const clock=new Warmup();
    const first=clock.advance(look.bib,0);
    openings.add(first.drill);
    const poses=new Set<string>();
    for(let i=0; i<1200; i++){
      const p=clock.advance(look.bib,1/60);
      if(p.phase>.45 && p.phase<.55) poses.add(p.drill+p.side);
    }
    expect(poses.size).toBe(6);
  }
  expect(openings.size).toBe(LOOKS.length);
});

it('lets a tap cue another stretch via a neutral stance, and respects reduced motion',()=>{
  const clock=new Warmup();
  for(let i=0;i<80;i++) clock.advance(7,1/60);
  clock.next();
  expect(clock.advance(7,.1).drill).toBe('reach');
  for(let i=0;i<3;i++) clock.advance(7,.1);
  expect(clock.advance(7,.01).drill).toBe('shoulder');
  const still=clock.advance(7,0,true);
  expect(still.phase).toBe(0);
  expect(clock.advance(7,.1,true)).toEqual(still);
});

it('keeps a shoe planted and all joints finite through complete 3D warm-ups',()=>{
  const r=new Runner(new MeshStandardMaterial());
  const joints=r.mesh.skeleton.bones;
  const ankles=[-1,1].map(s=>r.root.getObjectByName('ankle'+s)!);
  const p=new Vector3();
  for (const look of LOOKS){
    r.dress(look);
    let drift=0, below=0;
    for(let i=0;i<600;i++){
      r.warmUp(1/30,false);
      r.root.updateMatrixWorld(true);
      const feet=ankles.map((bone,j)=>{
        p.set(0,-.095,0).applyMatrix4(bone.matrixWorld);
        r.root.worldToLocal(p);
        below=Math.min(below,p.y);
        return p.distanceTo(new Vector3(j?.182:-.182,0,0));
      });
      drift=Math.max(drift,Math.min(...feet));
      for (const bone of joints) if(!bone.matrixWorld.elements.every(Number.isFinite)) throw Error(look.name+bone.name);
    }
    expect(drift*SCALE,look.name).toBeLessThan(.003);
    expect(below*SCALE,look.name).toBeGreaterThan(-.003);
  }
});
