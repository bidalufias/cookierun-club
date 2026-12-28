import { incline } from './grade';
import { enduranceAt, STEP, type Ev, type Sim } from '../sim/sim';

// Multipliers on the same physical inputs. None of these change the simulation.
// Drive is shoulder excursion, spring is vertical compliance and bank is the
// lateral response. The last two values tune loose cloth and hair inertia.
type Style = {drive:number, spring:number, bank:number, cloth:number, hair:number};
const styles:Record<number,Style>={
  8:{drive:1.07, spring:1.00, bank:1.18, cloth:.80, hair:.55}, // Jun Wei
  1:{drive:.84,  spring:.81,  bank:.88,  cloth:1.32,hair:.48}, // Aina
  2:{drive:1.36, spring:1.05, bank:1.02, cloth:.85, hair:.68}, // Hakim
  3:{drive:.91,  spring:.70,  bank:1.07, cloth:.94, hair:.90}, // Mei
  5:{drive:1.16, spring:1.32, bank:.83,  cloth:.72, hair:.16}, // Arjun
  6:{drive:.76,  spring:.78,  bank:.84,  cloth:1.10,hair:1.58}, // Priya
};
const max1=(n:number)=>Math.max(0,Math.min(1,n));
const signed=(n:number)=>Math.max(-1,Math.min(1,n));

/** A damped joint. The game normally advances by one 120 Hz tick. Splitting
 * longer ticks keeps the semi-implicit integration stable in replay tools. */
class Joint {
  value=0;
  velocity=0;
  constructor(private frequency:number, private damping:number) {}
  to(target:number, dt:number) {
    const w=this.frequency;
    while(dt>0) {
      const h=Math.min(STEP,dt);
      this.velocity+=h*(w*w*(target-this.value)-2*this.damping*w*this.velocity);
      this.value+=h*this.velocity;
      dt-=h;
    }
    return this.value;
  }
}

// Angles in radians, secondary offsets in the original 600-unit art space.
export class Kinetics {
  readonly style:Style;
  private lean=new Joint(23,.84);
  private roll=new Joint(38,.76);
  private load=new Joint(33,.66);
  private bag=new Joint(24,.51);
  private fabric=new Joint(21,.58);
  private trail=new Joint(17,.52);
  private previous?:number;
  private hit=-Infinity;
  private side=0;
  private crash=0;
  private brake=0;
  private launch=-Infinity;
  private fade=0;
  blocked=-Infinity; smashed=-Infinity;
  foot=0; strikeTime=-Infinity;
  fatigue=0;
  pitch=0; bank=0; twist=0; arms=0; forearms=0; crouch=0;
  packY=0; cloth=0; hair=0;
  constructor(readonly bib:number) { this.style=styles[bib] ?? styles[1]; }
  event(e:Ev,s:Sim) {
    switch(e.t) {
      case 'jump':
        this.launch=s.motionTime;
        this.bag.velocity-=105;
        this.fabric.velocity-=135;
        break;
      case 'land': {
        const weight=Math.min(1.65,e.impact/11);
        this.load.velocity+=weight*920*this.style.spring;
        this.bag.velocity-=weight*245;
        this.fabric.velocity-=weight*190;
        this.trail.velocity-=weight*195;
        break;
      }
      case 'bump': case 'hurt': case 'crash':
        this.side=e.side; this.hit=s.motionTime;
        this.crash=e.t==='crash'?1:0;
        this.brake=e.t==='bump'?.55:1;
        this.roll.velocity-=e.side*this.brake*5;
        this.bag.velocity+=130*this.brake;
        this.trail.velocity+=e.side*200;
        break;
      case 'shield': this.blocked=s.motionTime; this.bag.velocity+=100; break;
      case 'smash': if(s.rush>0) this.smashed=s.motionTime; break;
      case 'egg':
        this.lean.velocity-=1.5*this.style.drive;
        this.load.velocity-=164*this.style.spring;
        this.bag.velocity+=91;
        break;
      case 'near':
        this.roll.velocity-=e.side*1.95*this.style.bank;
        this.trail.velocity+=e.side*105*this.style.hair;
        break;
      case 'finish': this.hit=-Infinity; break;
    }
  }
  // Resolve the stopped simulation clock against the results clock. The
  // fallen athlete settles towards the unstruck shoulder, then rests.
  fall(end:number) {
    return -this.crash*this.side*.29*Math.sin(Math.PI*max1(end/.59));
  }
  tick(s:Sim,phase:number,dt:number,running:boolean,contact:number) {
    const p=this.style;
    this.fatigue=enduranceAt(s.d)*(1-.14*(s.ratings.stamina-2));
    const accel=dt>0?signed((s.spd-(this.previous??s.spd))/(dt*13)):0;
    this.previous=s.spd;
    const effort=max1((s.spd-8)/15);
    const slide=s.slide>0, lateral=signed(s.vx/21);
    const age=(s.motionTime-this.hit)/s.tuning.stumble;
    const recoil=age<1 ? this.brake*Math.exp(-age*9)*Math.sin(age*26) : 0;
    const load=max1((s.motionTime-this.launch)/.09);
    const start=max1(1-s.motionTime/.56);
    this.fade+=((running?1:0)-this.fade)*(1-Math.exp(-dt*27));
    const rhythm=Math.cos(phase+.12)*this.fade;
    const slope=incline(s);
    const coast=s.done ? max1(1-s.finishTime/.76) : 1;
    const drive=coast*(1+.16*slope)*(.68+.34*effort+.44*Math.max(accel,0))*(1-.34*this.fatigue)*p.drive;
    const yaw=rhythm*drive;
    // The runner faces down the road (-Z). Positive bank is to screen right.
    const bank=lateral*(slide?.077:s.air?.105:.16)*p.bank-.32*this.side*recoil;
    this.bank=this.roll.to(bank,dt)-.019*rhythm*p.spring;
    const lean=slide?.04:s.air?.07+.05*signed(s.vy/10):
      s.done ? -.063*coast : .045+.058*effort+.091*this.fatigue+.086*accel*p.drive+.12*start*p.drive+.115*slope;
    this.pitch=this.lean.to(lean-.18*recoil,dt);
    // A reaching foot drives the opposite arm forwards. Shoulder girdle,
    // upper arm and wrist turn at slightly different points in the cycle.
    this.twist=.20*yaw+.12*lateral;
    this.arms=.77*Math.tanh(Math.cos(phase+.24)*this.fade*drive);
    this.forearms=.61*Math.tanh(Math.cos(phase-.20)*this.fade*drive);
    if(contact) {
      this.foot=contact; this.strikeTime=s.motionTime;
      this.load.velocity+=(165+110*this.fatigue)*p.spring;
      this.bag.velocity-=95*p.spring;
      this.fabric.velocity-=65*p.cloth;
    }
    const compression=slide?0:12*(1-load)+(6*this.fatigue+7*Math.max(0,-slope))*this.fade;
    this.crouch=Math.min(31,Math.max(-5,this.load.to(compression,dt)));
    const bounce=Math.sin(2*phase-.7)*this.fade;
    this.packY=9*signed(this.bag.to(4*bounce-3*accel,dt)/9);
    this.cloth=8*signed(this.fabric.to((3*bounce-4*lateral)*p.cloth,dt)/8);
    this.hair=14*signed(this.trail.to((4*rhythm-13*lateral+2*bounce)*p.hair,dt)/14);
  }
}
