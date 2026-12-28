import { legIK } from './gait';
import { track } from './registration';

// Rear view. Bind both shoe soles to the painted poses, including the
// lifted shoe. Each measurement is from the lower edge of that drawing.
// A small offset at the seam follows the gap between the two trouser legs.
type Bind={left:number[],right:number[],seam:number[]};
const shoes:Record<number,Bind>={
  1:{left:[0,0,0,0,0,0,0,79,119,101,103,69,56,49,25,0],
     right:[143,102,102,53,59,22,25,0,0,0,0,0,0,0,0,81],
     seam:[6,8,9,1,5,0,-9,-20,-22,-20,-17,-9,-14,-9,-2,3]},
  2:{left:[0,0,0,0,0,9,0,146,150,104,87,43,16,0,0,0],
     right:[136,90,61,42,43,0,2,0,0,0,0,0,0,30,30,137],
     seam:[12,11,14,15,6,2,1,-12,-17,-10,-8,0,6,5,4,12]},
  3:{left:[0,0,0,0,0,17,33,73,137,111,82,52,40,0,0,0],
     right:[137,99,61,23,21,0,0,0,0,0,0,0,0,19,21,82],
     seam:[6,11,6,2,-4,-5,-12,-16,-11,-11,-6,-3,0,8,11,16]},
  8:{left:[0,0,0,0,0,13,0,98,166,123,102,45,22,0,0,0],
     right:[160,124,102,61,51,0,0,0,0,0,0,0,0,30,25,100],
     seam:[10,10,12,11,5,5,2,-11,-14,-11,-9,-9,-2,0,-3,7]},
  5:{left:[0,0,0,0,59,70,59,77,127,103,84,30,1,0,0,0],
     right:[126,98,76,29,0,0,0,0,0,0,0,0,59,70,58,81],
     seam:[5,2,-2,-6,-11,-13,-14,-17,-2,3,3,9,14,15,19,19]},
  6:{left:[0,0,0,0,0,0,16,91,144,113,85,65,59,54,48,0],
     right:[138,109,82,56,42,3,0,0,0,0,0,0,0,0,0,93],
     seam:[11,9,14,12,8,4,-5,-17,-25,-24,-25,-17,-21,-19,-13,-2]}
};

// Eight main poses per full cycle. Each interval has one in-between.
// Left contact, load, pass and flight, then the same sequence on the right.
// Z is positive towards the viewer. The heel folds back before the knee
// comes through. The foot then reaches ahead and sweeps back into contact.
const depth=[-48,21,92,126,99,30,-52,-88];
const lift=[0,0,22,88,156,102,46,14];
function sample(keys:number[],step:number) {
  const n=step*.5,i=Math.floor(n);
  return track(keys[(i+7)%8],keys[i%8],keys[(i+1)%8],keys[(i+2)%8],n-i);
}
export function legTarget(step:number,speed:number) {
  const fast=Math.max(0,Math.min(1,(speed-8)/15));
  const z=sample(depth,step)*(.89+.11*fast);
  // Remain planted until push-off, including the interval of maximum load.
  const u=step%16;
  const y=(u<3 ? 0 : u<4 ? track(0,0,22,88,u-3) : sample(lift,step))*(.93+.07*fast);
  const joints=legIK(.925,z*.004,.095+y*.004,0);
  return {y,z,knee:-104*Math.sin(joints.hip)};
}
function leg(step:number,speed:number,bind:number,base:number,height:number) {
  const target=legTarget(step,speed);
  // Work from the ankle up. Keep the painted shoe rigid and distribute
  // the change in reach across the two links above it.
  return {...target,dy:target.y-base-bind,sole:1-bind/height,ankle:Math.max(.685,.91-bind/height)};
}
export function strideRig(bib:number,step:number,speed:number,base:number,height:number) {
  const art=shoes[bib],i=Math.floor(step);
  if(!art)return;
  return {left:leg(step,speed,art.left[i],base,height),
    right:leg((step+8)%16,speed,art.right[i],base,height),seam:art.seam[i]};
}

// Joint angles in the sagittal plane. Each arm has its own upper arm
// and bent forearm. The elbow leads the hand as the swing reverses.
export function armTarget(side:number,drive:number,follow:number) {
  const upper=-side*drive;
  const lower=-1.41-side*.85*follow;
  const elbowZ=73*Math.sin(upper);
  const elbowY=73*(1-Math.cos(upper));
  const curl=Math.sin(lower);
  return {elbowZ,elbowY,elbowX:side*elbowZ*.16,handX:-side*(4+15*upper*upper),
    handZ:elbowZ+63*(curl+Math.sin(1.41)),
    handY:elbowY+63*(Math.cos(1.19)-Math.cos(lower))};
}
