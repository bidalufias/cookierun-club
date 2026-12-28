import type { BufferAttribute, InterleavedBufferAttribute } from 'three';
import type { Kinetics } from './kinetics';
import { armTarget, strideRig } from './strideRig';

// One continuous skinned surface for the runner and power glow. The finer
// mesh at the elbows, knees and ankles keeps their weights independent.
export const artUnit=2.64/600;
export const columns=24;
export const levels=[0,.08,.10,.14,.18,.23,.265,.30,.34,.38,.42,.46,.50,.54,.58,.615,.65,.685,.72,.755,.79,.83,.87,.91,.95,1];
const crown=[1,1,1,.83,.35];
const unit=(x:number)=>Math.max(0,Math.min(1,x));

// Measured tread centres in art units, from strike to toe-off on both
// sides. Hold each sole steady while weight is on it. Release by flight.
const treads:Record<number,number[]>={
  8:[-9,-9,-12, 3,8,14], 1:[-22,-18,-15, 2,-2,4],
  2:[-12,-13,-10, 7,13,18], 3:[-17,-15,-15, 11,12,15],
  5:[-22,-22,-28, 24,28,29], 6:[-18,-20,-16, -2,-3,-2]
};
export function strikeX(bib:number,foot:number) {
  const soles=treads[bib];
  return foot*(soles ? (soles[3]-soles[0])*.5 : 15)*artUnit;
}
export function pinFoot(bib:number,step:number,shift:number) {
  const soles=treads[bib], i=step%8, k=step<8?0:3;
  if(!soles) return 0;
  const centre=(soles[3]+soles[0])*.5;
  if(i>=3) return -centre*unit(i-6);
  const offset=soles[k]-centre-soles[k+Math.floor(i)]-shift;
  return offset*unit(3-i);
}

type Positions = BufferAttribute | InterleavedBufferAttribute;
type Bounds={x:number,w:number,h:number,head:number};

// The pose supplied here is in camera-facing coordinates. Positive local
// z is towards the viewer, so moving down the course is a negative pitch.
export function skinRunner(pos:Positions,f:Bounds,top:number,height:number,shift:number,pin:number,
  body:Kinetics|undefined,running:boolean,finish:boolean,dead:boolean,end:number,scale:number,
  step?:number,speed=12) {
  const active=body && !finish && !dead;
  const pitch=active ? body.pitch*scale : 0;
  const bank=active ? body.bank*scale : dead && body ? body.fall(end)*scale : 0;
  const twist=active ? body.twist*scale : 0;
  const arms=active && running ? body.arms*scale : 0;
  const flex=active ? body.crouch*scale : 0;
  const pack=active ? body.packY*scale : 0;
  const cloth=active ? body.cloth*scale : 0;
  const tail=active ? body.hair*scale : 0;
  const sp=Math.sin(pitch), cp=Math.cos(pitch), sb=Math.sin(bank), cb=Math.cos(bank);
  const follow=active && running ? body.forearms*scale : 0;
  const left=armTarget(-1,arms,follow), right=armTarget(1,arms,follow);
  const legs=active && running && step!==undefined ?
    strideRig(body.bib,step,speed,-top-height,height) : undefined;
  const breath=finish ? scale*2.5*Math.sin((end-1.57)*4) : 0;
  const hip=.47*height;
  let k=0;
  for(let i=0;i<levels.length;i++) {
    const t=levels[i], head=(f.head-1)*(crown[i] ?? 0);
    const y=(1-t)*height-(t-.13)*f.h*head;
    const leg=unit((t-.66)/.24);
    const trunk=unit((.9-t)/.33);
    // Shoulder counter-rotation falls off at the neck. Hips oppose it.
    const yaw=twist*(unit((.48-t)/.13)*unit((t-.06)/.12)-.46*unit(1-Math.abs(t-.54)/.21));
    const cy=Math.cos(yaw), sy=Math.sin(yaw);
    const pivot=Math.max(0,y-hip);
    const sideLever=Math.max(0,y-.22*height);
    const upper=unit((t-.19)/.15), lower=unit((t-.34)/.165);
    const elbow=upper-lower;
    const armMask=unit((.62-t)/.085);
    // A row below the free shoe belongs entirely to the supporting leg.
    // Fade the seam past the heel, outside the painted silhouette.
    const wl=legs ? unit((t-.49)/(legs.left.ankle-.49)) : 0;
    const wr=legs ? unit((t-.49)/(legs.right.ankle-.49)) : 0;
    const belowL=legs ? unit((t-legs.left.sole)*16) : 0;
    const belowR=legs ? unit((t-legs.right.sole)*16) : 0;
    const hem=unit(1-Math.abs(t-.495)/.12);
    const bag=unit((t-.155)/.09)*unit((.47-t)/.09);
    const hair=unit((.31-t)/.12);
    for(let j=0;j<=columns;j++,k++) {
      const x=(f.x+f.w*j/columns)*(1+head)+shift;
      const radial=Math.abs(x), outside=unit((radial-45)/28);
      const hanging=hair*(body?.bib===6 ? unit((radial-24)/38) : .35+.32*outside);
      const kit=running ? bag*unit((70-radial)/30) : 0;
      const sleeve=running ? outside*armMask : 0;
      const arm=x<0 ? left : right;
      // The painted wrist already describes part of the bend in projection.
      const dz=-sy*x+sleeve*(elbow*arm.elbowZ+lower*arm.handZ);
      const dy=sleeve*(elbow*arm.elbowY+lower*arm.handY)*.76;
      const dx=sleeve*(elbow*arm.elbowX+lower*arm.handX)*scale;
      const x1=cy*x+sb*sideLever+pin*leg+dx;
      let y1=y+(cp-1)*pivot+(cb-1)*sideLever-sb*x*trunk+dy+dz*sp-flex*trunk;
      let z1=cp*dz-sp*pivot+kit*(8+.48*pack);
      if(legs && t>.49) {
        const {left:l,right:r}=legs;
        const mix=belowL+(1-belowL-belowR)*unit(.5+(x-shift-legs.seam)/15);
        y1+=(1-mix)*wl*l.dy+mix*wr*r.dy;
        const zl=l.knee*(1-Math.abs(2*wl-1))+l.z*unit(2*wl-1);
        const zr=r.knee*(1-Math.abs(2*wr-1))+r.z*unit(2*wr-1);
        z1+=.64*scale*(zl+(zr-zl)*mix);
      }
      pos.setXYZ(k,
        (x1+tail*hanging+cloth*hem*outside*.52)*artUnit,
        (y1-top-height+pack*kit+cloth*hem*(.24+.76*outside)+breath*trunk)*artUnit,
        (z1+tail*hanging*.4+cloth*hem)*artUnit);
    }
  }
  pos.needsUpdate=true;
}
