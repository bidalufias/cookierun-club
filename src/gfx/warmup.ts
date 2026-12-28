import { Bone, MathUtils, Vector3 } from 'three';
import { ANKLE, LENGTH, sides } from './figure';

type Drill = 'reach' | 'march' | 'shoulder' | 'open' | 'lunge' | 'curl' | 'squat';
type SetList = [Drill, Drill, Drill];
const routines: Record<number, SetList> = {
  1: ['shoulder','lunge','open'],  // Aina
  2: ['march','squat','shoulder'], // Hakim
  3: ['open','reach','march'],     // Mei
  4: ['lunge','open','shoulder'],  // Siti
  5: ['squat','march','open'],     // Arjun
  6: ['curl','reach','march'],     // Priya
  8: ['lunge','march','reach'], // Jun Wei
  7: ['reach','shoulder','lunge'], // Nadia
};
// Seconds per side, including the return to a balanced stance.
const duration:Record<Drill,number> = {reach:3.25,march:1.28,shoulder:3.15,open:2.5,lunge:2.85,curl:1.4,squat:2.6};
const smooth = MathUtils.smoothstep;
const V = Vector3;

// Every drill meets at the same neutral stance. A tap eases out of the
// current repetition first, so there is never a jump between skeleton poses.
export class Warmup {
  private set = 0;
  private half = 0;
  private phase = 0;
  private release = 0;
  private t = 0;
  private bib = 0;

  next() { if (!this.release) this.release = .36; }

  advance(bib:number, dt:number, reduced=false) {
    const list=routines[bib];
    if (this.bib!==bib) {
      this.bib=bib; this.t=this.phase=this.set=this.half=this.release=0;
    }
    const step=reduced ? 0 : Math.min(.1,dt);
    this.t+=step;
    const d=list[this.set];
    this.phase+=step/duration[d];
    const skip=this.release>0 && (this.release<=step || this.phase>=1);
    this.release=Math.max(0,this.release-step);
    if(this.phase>=1 || skip) {
      if(skip || this.half===1) {this.set=(this.set+1)%list.length;this.half=0;}
      else this.half=1;
      this.phase=0;
      this.release=0;
    }
    return {
      drill:list[this.set], side: this.half===0 ? 1 : -1, t:reduced?0:this.t,
      phase:reduced?0:this.phase, weight:this.release>0?smooth(this.release,0,.36):1,
    };
  }
}

type Pose = ReturnType<Warmup['advance']>;
const down=new V(0,-1,0);
// Align a limb in the parent's coordinate frame. Solve the second segment
// relative to the first one, keeping the wrist and ankle independent.
function align(joint:Bone, rest:Vector3, direction:Vector3) {
  joint.quaternion.setFromUnitVectors(rest.normalize(),direction.normalize());
}
function legs(b:Record<string,Bone>, s:number, ankle:Vector3, pitch:number) {
  const thigh=b['thigh'+s], shin=b['knee'+s], shoe=b['ankle'+s];
  const line=ankle.sub(b.hips.position).sub(thigh.position);
  const half=line.length()*.5, axis=line.normalize();
  const pole=new V(.2*s,0,-1);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  const knee=axis.clone().multiplyScalar(half).addScaledVector(pole,Math.sqrt(Math.max(0,LENGTH*LENGTH-half*half)));
  align(thigh,down,knee.clone());
  const inv=thigh.quaternion.clone().invert();
  align(shin,down,axis.multiplyScalar(2*half).sub(knee).applyQuaternion(inv));
  shoe.rotation.set(pitch,-.18*s,0,'YXZ');
  shoe.quaternion.premultiply(inv).premultiply(shin.quaternion.clone().invert());
}

export function warmPose(b:Record<string,Bone>, p:Pose) {
  const {drill,side:a,t,phase:f,weight}=p;
  const pulse=(start:number,peak:number,hold:number,end:number)=>
    weight*smooth(f,start,peak)*(1-smooth(f,hold,end));
  const move=pulse(0,.4,.57,1), load=pulse(.08,.44,.59,.92);
  const breath=Math.sin(2.72*t);
  const lift=drill==='march'||drill==='curl';
  const reach=drill==='reach', cross=drill==='shoulder', open=drill==='open';
  const squat=drill==='squat', lunge=drill==='lunge';
  const step=lunge?pulse(0,.29,.71,1):0, low=lunge?pulse(.12,.46,.57,.88):0;
  const balance=lift?pulse(0,.3,.67,1):0;
  const shift=low*.168+step*.114-balance*.161+(reach?.038*load:0);
  const dip=(squat?.213*move:0)+.125*low;
  b.hips.position.set(a*shift,.896-dip+.005*breath, .134*Number(squat)*move+.05*low);
  b.hips.rotation.set(0,0,0);
  const bow=.025+.012*breath+.4*Number(squat)*move+.21*low+.11*Number(drill==='curl')*load;
  const twist=a*((cross?.43:lift?.205:open?-.15:0)*move);
  const bend=a*((reach?.385*load:0)+balance*.068);
  b.chest.rotation.set(-bow,twist,bend,'YXZ');
  b.head.rotation.set(.025+bow*.69-.045*move,-twist*.72+.05*Math.sin(t*1.62),-.52*bend+.022*breath,'YXZ');
  b.tail.rotation.set(-.08+.1*Math.sin(3.1*t-.6),.1*Math.sin(3*t)-twist*.5,-bend*.6);
  b.tip.rotation.set(.16*Math.sin(3.1*t-1.12),.14*Math.sin(3*t-.7),-bend*.45);
  b.pack.rotation.set(.03*breath,0,0);
  b.pack.position.y=.223+.003*breath;
  for (const s of sides) {
    const leading=s===a;
    const knee=leading&&drill==='march'?load:0;
    const heel=leading&&drill==='curl'?load:0;
    const stride=leading?step:0;
    const ankle=new V(s*(.182+.355*stride-.044*(knee+heel)),
      ANKLE+.40*knee+.36*heel+.065*Math.sin(Math.PI*stride),
      -.335*knee+.334*heel);
    legs(b,s,ankle,-.21*knee-1.03*heel);

    const upper=new V(s*.25,-1,.02), lower=new V(.06*s,-1,-.32);
    const aim=(u:Vector3,v:Vector3,k=move)=>{
      upper.lerp(u,k); lower.lerp(v,k);
    };
    if(reach && leading) {
      const angle=.245+2.58*move;
      upper.set(s*Math.sin(angle),-Math.cos(angle),-.14*move);
      lower.set(s*Math.sin(angle-.185+.95*move),-Math.cos(angle-.185+.95*move),-.32+.25*move);
    } else if(reach) {
      aim(new V(.65*s,-.81,.1),new V(-.51*s,-.82,-.36));
    } else if(cross) {
      if(leading) aim(new V(-s*.68,-.23,-.79),new V(-s*.97,.22,-.06));
      else aim(new V(-s*.23,-.84,-.54),new V(-s*.36,.9,-.5),load);
    } else if(open) {
      const sweep=pulse(.12,.46,.57,.89);
      aim(new V(s*(.35+.54*sweep),-.29,-.95+1.3*sweep),new V(s*(.05+.29*sweep),.84,-.52+.55*sweep));
    } else if(lunge) {
      aim(new V(s*.18,-.9,-.55),new V(-s*.75,.65,-.38),step);
    } else if(squat) {
      aim(new V(s*.12,.42,-.94),new V(-s*.4,.6,-.76));
    } else if(leading) {
      aim(new V(s*.29,-.62,.75),new V(.06*s,-.92,-.42));
    } else {
      aim(new V(.19*s,-.56,-.83),new V(-.42*s,.82,-.41));
    }
    const arm=b['arm'+s], elbow=b['elbow'+s];
    align(arm,elbow.position.clone(),upper);
    align(elbow,b['hand'+s].position.clone(),lower.applyQuaternion(arm.quaternion.clone().invert()));
    b['hand'+s].rotation.set(.08,.09*s,-.06*s);
  }
}
