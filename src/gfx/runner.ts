import * as THREE from 'three';
import type { Kinetics } from './kinetics';
import { Warmup, warmPose } from './warmup';
import { LOOKS, type Look } from '../runners';
import { figure, rig, HIP, sides } from './figure';
import { stride, footprint, legIK, SCALE, TAU } from './gait';

export interface Motion {
  drawing?: string;
  body?: Kinetics;
  endTime?: number;
  motionScale?: number;
  /** One cycle per pair of steps, beginning at left foot strike. */
  phase: number; speed: number; air: number; vy: number; slide: number; roll: number;
  side: number; land: number; dead: number; cheer: number; idle: number; t: number; rush: number;
}

export class Runner {
  root = new THREE.Group();
  mesh: THREE.SkinnedMesh;
  was: THREE.DataTexture;
  private bib=1;
  private b: Record<string, THREE.Bone> = {};
  private made = new Map<string, THREE.BufferGeometry>();
  dress(k: Look) {
    let g = this.made.get(k.name);
    if (!g) this.made.set(k.name, (g = figure(k)));
    this.bib=k.bib; this.mesh.geometry = g;
  }
  constructor(mat: THREE.MeshStandardMaterial) {
    const bones = rig.map(([name, parent, at]) => {
      const o = new THREE.Bone(), q = parent ? rig.find(r=>r[0]===parent)![2] : [0,0,0];
      o.name=name; o.position.set(at[0]-q[0],at[1]-q[1],at[2]-q[2]);
      this.b[name]=o;
      if (parent) this.b[parent].add(o);
      return o;
    });
    const first=figure(LOOKS[0]); this.made.set(LOOKS[0].name,first);
    this.mesh=new THREE.SkinnedMesh(first,mat);
    this.mesh.add(bones[0]); this.mesh.bind(new THREE.Skeleton(bones));
    this.mesh.frustumCulled=false; this.mesh.castShadow=this.mesh.receiveShadow=true;
    this.root.add(this.mesh); this.root.scale.setScalar(SCALE);
    this.mesh.skeleton.computeBoneTexture();
    const t=this.mesh.skeleton.boneTexture!.image;
    this.was=new THREE.DataTexture(new Float32Array(this.mesh.skeleton.boneMatrices!.length),t.width,t.height,THREE.RGBAFormat,THREE.FloatType);
    this.remember();
  }
  remember() {
    (this.was.image.data as Float32Array).set(this.mesh.skeleton.boneMatrices!);
    this.was.needsUpdate=true;
  }
  private drills = new Warmup();
  nextDrill() { this.drills.next(); }
  warmUp(dt:number, reduced:boolean) {
    const pose=this.drills.advance(this.bib, dt, reduced);
    warmPose(this.b, pose);
    const yaw=[0,-.22,.42,-.19,.22,-.62,-.67,.23,-.25][this.bib];
    this.root.rotation.y=Math.PI+yaw;
    this.b.head.rotation.y-=yaw*.64;
  }
  update(m: Motion) {
    const b=this.b, gait=stride(m.phase,m.speed,m.land), {cycle,fast,pelvis,fraction}=gait;
    const runSpeed=THREE.MathUtils.smoothstep(m.speed,0,4);
    const rest=m.idle, dead=m.dead, cheer=m.cheer;
    const slide=m.slide*(1-dead), air=m.air*(1-dead)*(1-m.slide);
    const ground=Math.max(0,1-rest-cheer-slide-air-dead), run=ground*runSpeed;
    const up=THREE.MathUtils.clamp(.5+m.vy*.085,0,1);
    const mix=(r:number,j:number,tuck:number,d:number,c:number,idle=0)=>
      run*r+air*j+slide*tuck+dead*d+cheer*c+(rest+ground-run)*idle;
    const set=(n:string,x:number,y=0,z=0)=>b[n].rotation.set(x,y,z,'YXZ');
    const wave=Math.sin(cycle*TAU), breath=Math.sin(m.t*3.1), lean=m.side*(1-dead);
    const twist=Math.cos(TAU*(cycle+.085)), turn=twist*.115*run;
    const shift=.018*Math.cos(TAU*(cycle-fraction*.5))*run;
    const tilt=.185+fast*.09+m.rush*.04+m.land*.16;
    const reach=THREE.MathUtils.smoothstep(cheer,.1,.95);
    const celebrate=.5+.5*Math.sin(m.t*5);
    const leftSalute=this.bib===2 || this.bib===4 || this.bib===6;
    const finishYaw=leftSalute?-.3:.32;
    // Keep the planted leg over the support base. Lean comes from the
    // spine so turns and acceleration do not drag the ankle through the road.
    b.hips.position.set(shift+cheer*.022,
      mix(pelvis,.916,.47-.145*Math.cos(m.roll),.18,HIP-.028+.012*breath,HIP-.008),
      -slide*.145*Math.sin(m.roll));
    // A complete roll ends at the starting orientation even while blending out.
    const rollAngle=m.roll < -Math.PI ? m.roll+TAU : m.roll;
    set('hips',mix(0,-.12,.22,-1.34,0)+rollAngle,turn,dead*.11);
    set('chest',mix(-tilt,-.09-.21*up,-1.06,.12,.028+.024*breath,.01),
      -turn*2.25-lean*.23+finishYaw*cheer, -.042*wave*run-lean*.36-.035*cheer);
    set('head',mix(tilt*.88+.018*Math.sin(m.phase*2),.21,-.68,.44,-.083,.02),
      turn*1.1+lean*.17-finishYaw*.91*cheer, .033*wave*run+.13*lean+.085*cheer);
    for (const s of sides) {
      const q=s===1?cycle:(cycle+.5)%1;
      const [z,y,pitch]=footprint(q,fraction,fast);
      const joint=legIK(pelvis,z+.095*s*Math.sin(turn),y,pitch);
      const leading=s>0;
      // Jump, tucked forward roll, and planted finish stance.
      const kneeUp=leading?.44+up*1.03:-.04-up*.49;
      const tuck=leading?-.68-up*1.02:-.78-up*.88;
      const stand=legIK(HIP-.028+.012*breath,s*(leftSalute?-.124:.124), .095,0);
      const inward=run*(-s*.031-shift)+lean*.14;
      set('thigh'+s,mix(joint.hip,kneeUp,2.21,leading?.22:-.17,stand.hip,.14),
        -turn,mix(inward,.066*s,.14*s,.21*s,.11*s-.027,.08*s));
      set('knee'+s,mix(joint.knee,tuck,-2.43,leading?-.48:-.9,stand.knee,-.28));
      set('ankle'+s,mix(joint.ankle,leading?.18:.48,.38,-.3,stand.ankle,.14),
        -(.055+.195*cheer)*s, -inward-s*.1*cheer);
      // Shoulder follows the opposite knee. Elbow closes on the forward drive.
      const drive=-Math.cos(TAU*(q+.14)), arm=-.21+drive*(.86+.13*fast);
      const raised=(leading===leftSalute);
      const angle=this.bib===1||this.bib===3||this.bib===5?2.16:1.79;
      set('arm'+s,mix(arm,leading?-.94:.93,1.26,2.66,raised?.22:-.24,.05),
        s*(.155+.21*drive)*run,
        mix(s*(.022-.047*drive),s*.29,-s*.16,.39*s,s*(raised?angle+celebrate*.15:.32),.08*s));
      set('elbow'+s,mix(1.52+.31*drive,leading?1.07:1.42,1.72,.36,raised?.66:1.18,.22),
        s*mix(.19+.03*drive,.16,.2,.08,raised?.14:.64),s*mix(-.11-.16*drive,-.13,-.08,0,raised?.44:-.38));
      set('hand'+s,.055,.08*s,-.08*s);
    }
    // Phase-lagged follow-through keeps the backpack close to the shoulder
    // straps and avoids frame-rate dependent interpolation of the hair.
    const flap=m.phase*2;
    set('tail',run*(-.16+.21*Math.sin(flap-.5))-air*.047*m.vy,run*wave*.38+lean*.34,.05);
    set('tip',run*(-.17+.34*Math.sin(flap-1.36)),run*Math.sin(m.phase-.78)*.39+lean*.23,.07);
    set('pack',.065*Math.sin(flap-.6)*run,.06*wave*run);
    b.pack.position.y=1.298-1.075+.014*run*Math.sin(flap-.85)+.008*reach*breath;
  }
}
