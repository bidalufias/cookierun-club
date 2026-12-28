import {expect,it} from 'vitest';
import * as THREE from 'three';
import {figure,rig} from '../src/gfx/figure';
import {Runner} from '../src/gfx/runner';
import {TAU, phaseRate, stride} from '../src/gfx/gait';
import {LOOKS} from '../src/runners';

it('builds all starter kits in one draw call per runner with valid skin bindings and texture coordinates',()=>{
 for(const k of LOOKS){
  const g=figure(k),a=g.attributes;
  let unbound=0,bad=0;
  for(let i=0;i<a.position.count;i++){
   if(a.skinIndex.getX(i)>=rig.length||a.skinIndex.getY(i)>=rig.length||Math.abs(a.skinWeight.getX(i)+a.skinWeight.getY(i)-1)>1e-5)unbound++;
   if(!Number.isFinite(a.position.getX(i)+a.position.getY(i)+a.position.getZ(i))||a.uv.getX(i)<0||a.uv.getX(i)>1||a.uv.getY(i)<0||a.uv.getY(i)>1)bad++;
  }
  expect([unbound,bad]).toEqual([0,0]); expect(g.groups).toHaveLength(0);
  g.dispose();
 }
});
it('brings the support foot back at road speed and clears the road in recovery',()=>{
 const runner=new Runner(new THREE.MeshStandardMaterial()), ankle=runner.root.getObjectByName('ankle1')!;
 const p=new THREE.Vector3();
 for(const speed of [5,8,12,16,21,28]){
  const rate=phaseRate(speed), f=stride(0,speed,0).fraction;
  let minY=1, maxY=-1, minZ=1,maxZ=-1, minH=1,maxH=-1, maxChange=0,prev=0;
  for(let i=0;i<720;i++){
   const phase=i/720*TAU;
   runner.root.position.z=-speed*phase/rate;
   runner.update({phase,speed,land:0,slide:0,roll:0,side:0,dead:0,air:0,vy:0,t:phase/rate,idle:0,cheer:0,rush:0});
   runner.root.updateMatrixWorld();
   p.set(0,-.095,-.166).applyMatrix4(ankle.matrixWorld);
   const knee=runner.root.getObjectByName('knee1')!.rotation.x;
   if(i>0)maxChange=Math.max(maxChange,Math.abs(knee-prev));
   prev=knee;
   minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);
   if(i/720<f){
    minZ=Math.min(minZ,p.z); maxZ=Math.max(maxZ,p.z);
    minH=Math.min(minH,p.y); maxH=Math.max(maxH,p.y);
   }
  }
  expect(maxZ-minZ).toBeLessThan(.002); // support point slips less than 2 mm
  expect(minH).toBeGreaterThan(-.002);
  expect(maxH).toBeLessThan(.002);
  expect(minY).toBeGreaterThan(-.003);
  expect(maxY).toBeGreaterThan(.4);
  expect(maxChange).toBeLessThan(.1); // radians per half degree of stride
 }
});

it('keeps both sides of the body continuous for lanes, takeoff, landing and roll',()=>{
 const runner=new Runner(new THREE.MeshStandardMaterial());
 const hand=runner.root.getObjectByName('hand1')!, knee=runner.root.getObjectByName('knee1')!;
 const before=new THREE.Vector3(),current=new THREE.Vector3();
 for(const sign of [-1,1]){
  for(let i=0;i<240;i++){
   const t=i/120, jump=Math.max(0,Math.min(1,(.89-t)*13,(t-.28)*13)), roll=Math.min(1,Math.max(0,(t-1.18)/.58));
   runner.update({phase:t*phaseRate(16),speed:16,land:t>=.89?Math.exp(-9*(t-.89)):0,
    slide:Math.min(1,8*roll,8*(1-roll)),roll:-TAU*roll,side:sign*Math.max(0,1-t*5),
    dead:0,air:jump,vy:jump*(.58-t)*30,t,idle:0,cheer:0,rush:0});
   runner.root.updateMatrixWorld(); hand.getWorldPosition(current);
   if(i)expect(current.distanceTo(before)).toBeLessThan(.4);
   expect(knee.rotation.x).toBeLessThanOrEqual(0);
   before.copy(current);
  }
 }
});
