import { expose, stepDrawing } from './celBook';
import { LANE } from '../sim/course';
import { ROLL, type Sim, type Ev } from '../sim/sim';
import { phaseRate } from './gait';
import { incline } from './grade';
import { Kinetics } from './kinetics';

const frame = (prefix: string, n: number) => prefix + String(n).padStart(2,'0');
const at = (a: number, count: number) => Math.min(count-1, Math.floor(Math.max(0,a)*count));

// The two halves start on opposite shoe contacts. New toe-off and
// passing poses sit between stance and flight, never overlaid on a pose.
export const cycle=['B01','B02','B03','B04','TR02','TR03','B05','B06',
             'B07','B08','B09','B10','TR08','TR09','B11','B12'];
const slide=['S01','S02','S03','S04','S05','S06','S07','S08','S09','RC08','RC09','RC10','RC11','RC12'];
const slideTimes=[.014,.035,.058,.085,.116,.192,.344,.406,.438,.468,.493,.522,.55];
const cutTimes=[.055,.21,.40,.58,.77];
const glance=[1,2,3,2,1];
const fallTimes=[.08,.173,.273,.406,.626];
// Seconds since the camera reached the front. Each beat corresponds to a
// separately drawn gesture, ending on the pose used by the race photo.
const victories:Record<number,number[]>={
  1:[.09,.23,.33,.49,.58,.68,.76],
  2:[.07,.17,.24,.30,.36,.57,.69],
  3:[.08,.21,.30,.39,.48,.61,.69],
  8:[.07,.18,.25,.34,.43,.52,.60],
  5:[.09,.24,.32,.44,.52,.61,.68],
  6:[.10,.22,.31,.40,.49,.66,.78]
};
const podium=['VC01','VC02','VC03','VC04','VC05','VC06','VC07','VC08'];
const oldWin=[.145,.235,.35,.53,.657];
const landing=['J09','J10','RC02','RC03','RC04','RC05','RC06'];
const crewDrop=['D03','D04','RC02','RC03','RC04','RC05','RC06'];
const drop=['D03','D04','RC01','RC02','RC03','RC04','RC05','RC06'];
const settle=.245, dropSettle=.305;
function timeline(seconds:number, edges:number[]) {
  let i=0;
  while(i<edges.length && seconds>=edges[i]) i++;
  return i;
}


// Lift compensates only for how far the shoes retract toward the hips in a tuck.
// The simulation supplies the actual height, travel and gravity.
const arc = ['J02','J03','J04','D08','J05','D09','J06','D10','D09','D11','J07','J08'];
const offsets:Record<string,number> = {
  D08:66,J05:126,D09:167,J06:195,D10:205,D11:73,J07:19,J08:22,
  LF01:36,LF02:144,LF03:131,LF04:72,RT01:45,RT02:61,RT03:100,RT04:54,
  WI08:24,WI09:94,WI10:178
};
export const lift = (id:string) => offsets[id] ?? 0;

// Cadence affects animation, footfalls and dust only. The simulation owns
// the actual speed, action durations and collision boundaries for everyone.
// Within a step the curves place passing, push-off and flight at different
// times. Never shift the first contact or skip across the other shoe.
type Gait={tempo:number, fast:number, edges:number[]};
const gaits:Record<number,Gait>={
  1:{tempo:1,    fast:1,    edges:[.115,.23,.365,.49,.60,.71,.835]}, // Aina
  2:{tempo:1.10, fast:1.08, edges:[.095,.20,.325,.46,.58,.695,.818]}, // Hakim
  3:{tempo:1.04, fast:1.02, edges:[.105,.22,.345,.48,.60,.71,.82]}, // Mei
  4:{tempo:.96,  fast:.97,  edges:[.15,.30,.44,.58,.71,.82,.91]},
  5:{tempo:.94,  fast:.97,  edges:[.14,.28,.415,.53,.64,.74,.84]}, // Arjun
  6:{tempo:.98,  fast:1.01, edges:[.125,.25,.38,.51,.62,.72,.82]}, // Priya
  8:{tempo:1.055,fast:1.05, edges:[.105,.22,.335,.47,.59,.702,.822]}, // Jun Wei
  7:{tempo:1.04, fast:1.07, edges:[.10,.22,.36,.51,.67,.80,.90]},   // Nadia
};
// Continuous position within the 16 drawings. Keep the artist's own
// timing for each runner and both shoe contacts at exact half cycles.
export function stridePosition(bib:number,phase:number) {
  const step=(phase/Math.PI)%2, foot=Math.floor(step), p=step-foot;
  const edges=gaits[bib].edges, index=timeline(p,edges);
  const a=index===0 ? 0 : edges[index-1], b=edges[index] ?? 1;
  return foot*8+index+Math.min(.999999,(p-a)/(b-a));
}
export const strideIds=(bib:number)=>bib===1 ? cycle :
  Array.from({length:16},(_,i)=>frame('GA',i+1));

export class RunnerMotion {
  private ids:string[];
  private gait:Gait;
  readonly body:Kinetics;
  contact=0;
  constructor(private bib=1) {
    this.gait=gaits[bib]; this.ids=strideIds(bib);
    this.body=new Kinetics(bib);
  }
  private rate(s:Sim) {
    const intensity=Math.max(0,Math.min(1,(s.spd-10)/12));
    // Keep the drawings in sequence when crossing into a boost. The old
    // cadence levelled out at 23 m/s, well before peak effort.
    const sprint=Math.min(1,Math.max(0,(s.spd-21)/9));
    const tempo=.79+(s.course.progressive ? .034*intensity+.066*sprint : 0);
    return tempo*phaseRate(s.spd)*(this.gait.tempo+(this.gait.fast-this.gait.tempo)*intensity)
      *(1-.043*this.body.fatigue)*(1+.092*incline(s))
      *(s.done ? Math.max(.38,1-.85*s.finishTime) : 1);
  }
  private jump = -Infinity;
  private land = -Infinity;
  private cut = -Infinity;
  private dir = 0;
  private high = false;
  private from = 0;
  private reaction = '';
  private stumblePose = .25;
  private since = -Infinity;
  private side = 0;
  private afterSlide = false;
  private slam = false;
  private landingFoot = 0;
  private pivotAt=.72;
  private resumeAt = .27;
  private get recovery() {
    return (this.high ? dropSettle : settle)*(1+.30*(this.body.style.spring-.81));
  }

  // Phase 0 is left contact, PI is right. A recovery ends on a known
  // shoe. Resume the stride on that shoe even if the swipe began mid-step.
  // Also suppress phantom footstep sounds while settling from an action.
  advance(s:Sim,phase:number,dt:number) {
    this.contact=0;
    const wasStepping=this.stepping && !this.afterSlide;
    const next=this.advanceFeet(s,phase,dt);
    if(s.done && (s.air || s.slide>0 || s.motionTime<this.resumeAt))
      this.pivotAt=Math.max(this.pivotAt,s.finishTime+.09);
    const running=!s.dead && (!s.done || s.finishTime<this.pivotAt) && !s.air && s.slide<=0 && this.stepping;
    // Detect the boundary on every physics tick, including the first
    // planted shoe after a cut, stumble, slide or landing.
    if(!s.done && running && (!wasStepping || Math.floor(phase/Math.PI)!==Math.floor(next/Math.PI)))
      this.contact=Math.floor(next/Math.PI)%2 ? 1 : -1;
    this.body.tick(s,next,dt,running,this.contact);
    return next;
  }
  private advanceFeet(s:Sim,phase:number,dt:number) {
    if(s.dead) return phase;
    if(s.done && s.finishTime>=1.12) return phase;
    if (s.slide>0) { this.afterSlide=true; return phase; }
    if (this.afterSlide) {
      this.afterSlide=false;
      // A blow late in a slide can outlast the slide itself. Preserve
      // its remaining recovery and its choice of supporting foot.
      const recovering=this.reaction!=='' && s.motionTime<this.resumeAt;
      if (!s.air && !recovering && (!this.dir || this.cut+s.tuning.cutTime<=s.motionTime)) {
        this.resumeAt=s.motionTime; this.landingFoot=1;
      }
    }
    if(s.air || s.motionTime<this.resumeAt) return phase;
    if(this.resumeAt!==-Infinity) {
      const first=this.landingFoot*Math.PI+this.rate(s)*Math.min(s.motionTime-this.resumeAt,dt);
      this.resumeAt=-Infinity;
      return first;
    }
    return phase+this.rate(s)*dt;
  }
  get stepping() { return this.resumeAt===-Infinity; }
  event(e:Ev,s:Sim) {
    this.body.event(e,s);
    switch (e.t) {
      case 'jump':
        this.afterSlide=false; this.jump=s.motionTime; this.from=s.y; this.land=-Infinity; this.reaction=''; break;
      case 'land':
        this.land=s.motionTime; this.high=this.jump<0 || this.from-s.y>.5; this.jump=-Infinity;
        this.resumeAt=s.motionTime+this.recovery; this.landingFoot=0; this.cut=-Infinity; this.reaction=''; break;
      case 'lane':
        this.cut=s.motionTime; this.dir=Math.sign(s.lane*LANE-s.x);
        if(this.dir && !s.air){
          this.land=-Infinity; this.reaction=''; this.resumeAt=s.motionTime+s.tuning.cutTime;
          this.landingFoot=this.dir<0 ? 1 : 0;
        }
        break;
      case 'slide':
        this.slam=this.land===s.motionTime;
        this.land=-Infinity; this.reaction=''; this.resumeAt=Infinity; this.afterSlide=true; break;
      case 'bump': case 'hurt':
        this.side=e.side; this.cut=-Infinity; this.land=-Infinity;
        this.reaction=e.t; this.since=s.motionTime;
        this.landingFoot=this.side<0?1:0;
        this.stumblePose=e.t==='bump' && e.pothole ? .46 : .25;
        this.resumeAt=s.motionTime+s.tuning.stumble*(e.t==='bump'?this.stumblePose:.5);
        break;
    }
  }
  // Every race state chooses a complete drawing. Events have priority over
  // normal locomotion, and only the simulation may move the runner in space.
  exposure(s:Sim,phase:number,end:number,clock=s.motionTime):string {
    const t=s.motionTime, landed=t-this.land, lane=t-this.cut;
    if(s.dead)return expose('fall',end/.616);
    if(s.done && !s.air && s.slide<=0 && landed>=this.recovery){
      const elapsed=Math.max(end,s.finishTime)-(this.pivotAt-.72);
      if(elapsed>=.72)return this.pose(s,phase,end);
      if(elapsed>.36)return expose('cheer',.05+.62*(elapsed-.36)/.36);
      return expose('stop',elapsed/.36);
    }
    if(s.air){
      if(this.jump<0||s.vy<=-15)return s.vy< -6?'jump12':'jump11';
      // Align the most compact pose with the physical apex, even at a
      // different takeoff speed or on a drop from a bus.
      const up=s.jumpUp,p=s.vy>=0?
        .23+.46*Math.min(1,(t-this.jump)/up):
        .69+.31*Math.max(0,(t-this.jump-up)/s.jumpDown);
      return expose('jump',p);
    }
    if(s.slide>0) {
      const p=1-s.slide/ROLL;
      return expose('slide',this.slam?.28+.72*p:p);
    }
    if(this.dir && lane<s.tuning.cutTime)
      return expose(this.dir<0?'left':'right',lane/s.tuning.cutTime);
    if(landed<this.recovery)return expose('land',landed/this.recovery);
    const recovery=(t-this.since)/s.tuning.stumble;
    if(this.reaction==='hurt' && recovery<.5)
      return recovery<.23 ? expose('fall',recovery/.25) : expose('rise',(recovery-.23)/.27);
    if(this.reaction==='bump' && recovery<this.stumblePose)return expose('stumble',recovery/this.stumblePose);
    if(t<=0)return expose('idle',clock%1.53/1.53);
    if(t<.27 && !this.stepping)return expose('start',t/.27);
    return stepDrawing(phase,s.spd>=18.7 || s.rush>0 || s.boost>0);
  }

  pose(s:Sim,phase:number,end:number):string {
    if(s.dead) return frame('FL',1+timeline(end,fallTimes));
    // Let the last move finish before rotating the feet, pelvis, then
    // shoulders. Both final forward-facing poses lead into the signature.
    const elapsed=Math.max(s.finishTime,end)-(this.pivotAt-.72);
    if(s.done && !s.air && !s.slide && elapsed>=.72) {
      const edges=victories[this.bib];
      if(elapsed<1.57) {
        const beat=timeline(elapsed,[.866,1.01,1.138,1.26,1.41]);
        return edges && beat<4 ? frame('PT',beat+1) : frame('FI',beat+1);
      }
      return edges ? podium[timeline(elapsed-1.57,edges)] : frame('WI',7+timeline(elapsed-1.57,oldWin));
    }
    const t=s.motionTime, lane=t-this.cut, landed=t-this.land, since=t-this.since;
    const cutting=lane<s.tuning.cutTime && this.dir!==0, side=this.dir<0?'LF':'RT';
    if(s.air) {
      if(s.vy<=-15) return frame('AIR',7+at(-s.vy/6-2.5,3));
      if(this.jump<0) return cutting ? frame(side,3+at(-s.vy/11,2)) : frame('UP',7+at(-s.vy/11,6));
      const up=s.jumpUp, down=s.jumpDown;
      // Never play the take-off again on a long drop from a bus roof.
      const p=s.vy>=0 ? .5*Math.min(1,(t-this.jump)/up) :
        .5+.5*Math.max(0,(t-this.jump-up)/down);
      // A late reversal changes lean, not how far the knees are tucked.
      if(cutting) return frame(side,1+at(p,4));
      return arc[at(p+.5/arc.length,arc.length)];
    }
    if(s.slide>0) {
      const elapsed=ROLL-s.slide;
      // The down swipe in mid-air already folded the knees. Start low,
      // rather than standing up for the first few frames of the slide.
      if(this.slam && elapsed<.134) return elapsed<.055?'RC07':'S05';
      if(cutting && elapsed>.095 && elapsed<.395) return frame(side,5+at(lane/s.tuning.cutTime,4));
      return slide[timeline(elapsed,slideTimes)];
    }
    if(cutting) return frame('L',(this.dir<0?1:7)+timeline(lane/s.tuning.cutTime,cutTimes));
    if(landed<this.recovery) {
      const poses=this.high?(this.bib===1?drop:crewDrop):landing;
      return poses[at(landed/this.recovery,poses.length)];
    }
    const recovery=since/s.tuning.stumble;
    if(this.reaction==='hurt' && recovery<.5) return frame('ST',7+at(recovery/.5,6));
    if(this.reaction==='bump' && recovery<this.stumblePose)
      return frame('ST',(this.side<0?0:3)+glance[at(recovery/this.stumblePose,glance.length)]);
    if(!s.done && t<.27 && !this.stepping) return frame('AC',3+at(t/.27,4));
    // Keep the stepping foot through power-ups. Actual speed already
    // drives cadence, so a reward never splices a held pose into the run.
    return this.ids[Math.floor(stridePosition(this.bib,phase))];
  }
}
