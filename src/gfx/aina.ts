import { LANE } from '../sim/course';
import { airTime, ROLL, type Sim, type Ev } from '../sim/sim';
import { phaseRate } from './gait';

const frame = (prefix: string, n: number) => prefix + String(n).padStart(2,'0');
const at = (a: number, count: number) => Math.min(count-1, Math.floor(Math.max(0,a)*count));

// The two halves start on opposite shoe contacts. New toe-off and
// passing poses sit between stance and flight, never overlaid on a pose.
export const cycle=['B01','B02','B03','B04','TR02','TR03','B05','B06',
             'B07','B08','B09','B10','TR08','TR09','B11','B12'];
const slide=['S01','S02','S03','S04','S05','S06','S07','S08','S09','RC08','RC09','RC10','RC11','RC12'];
const slideTimes=[.024,.05,.077,.104,.134,.215,.326,.384,.412,.441,.471,.505,.542];
const landing=['J09','J10','RC02','RC03','RC04','RC05','RC06'];
const crewDrop=['D03','D04','RC02','RC03','RC04','RC05','RC06'];
const drop=['D03','D04','RC01','RC02','RC03','RC04','RC05','RC06'];
const cutTime=.245;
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
  1:{tempo:1,    fast:1,    edges:[.125,.25,.375,.50,.625,.75,.875]}, // Aina
  2:{tempo:1.08, fast:1.10, edges:[.095,.19,.30,.41,.55,.71,.86]},  // Hakim
  3:{tempo:1.13, fast:1.06, edges:[.105,.21,.33,.46,.59,.72,.88]},  // Mei
  4:{tempo:.96,  fast:.97,  edges:[.15,.30,.44,.58,.71,.82,.91]},   // Siti
  5:{tempo:.90,  fast:.94,  edges:[.16,.31,.43,.53,.63,.74,.875]},  // Arjun
  6:{tempo:.97,  fast:1.04, edges:[.135,.28,.41,.51,.61,.715,.85]}, // Priya
  7:{tempo:1.04, fast:1.07, edges:[.10,.22,.36,.51,.67,.80,.90]},   // Nadia
};
export class RunnerMotion {
  private gait:Gait;
  constructor(private bib=1) { this.gait=gaits[bib]; }
  private rate(s:Sim) {
    const intensity=Math.max(0,Math.min(1,(s.spd-10)/12));
    return phaseRate(s.spd)*(this.gait.tempo+(this.gait.fast-this.gait.tempo)*intensity);
  }
  private stride(fraction:number) {
    const foot=fraction<.5?0:1;
    const index=foot*8+timeline(fraction*2-foot,this.gait.edges);
    return this.bib===1?cycle[index]:frame('GA',index+1);
  }
  private jump = -Infinity;
  private land = -Infinity;
  private cut = -Infinity;
  private dir = 0;
  private high = false;
  private from = 0;
  private reaction = '';
  private since = -Infinity;
  private side = 0;
  private afterSlide = false;
  private slam = false;
  private landingFoot = 0;
  private resumeAt = .27;
  private get recovery() { return this.high ? dropSettle : settle; }

  // Phase 0 is left contact, PI is right. A recovery ends on a known
  // shoe. Resume the stride on that shoe even if the swipe began mid-step.
  // Also suppress phantom footstep sounds while settling from an action.
  advance(s:Sim,phase:number,dt:number) {
    if (s.slide>0) { this.afterSlide=true; return phase; }
    if (this.afterSlide) {
      this.afterSlide=false;
      if (!s.air && this.cut+cutTime<=s.t) {
        this.resumeAt=s.t; this.landingFoot=1;
      }
    }
    if(s.done) return phase+this.rate(s)*dt;
    if(s.air || s.t<this.resumeAt) return phase;
    if(this.resumeAt!==-Infinity) {
      const first=this.landingFoot*Math.PI+this.rate(s)*Math.min(s.t-this.resumeAt,dt);
      this.resumeAt=-Infinity;
      return first;
    }
    return phase+this.rate(s)*dt;
  }
  get stepping() { return this.resumeAt===-Infinity; }
  event(e:Ev,s:Sim) {
    switch (e.t) {
      case 'jump':
        this.afterSlide=false; this.jump=s.t; this.from=s.y; this.land=-Infinity; this.reaction=''; break;
      case 'land':
        this.land=s.t; this.high=this.jump<0 || this.from-s.y>.5; this.jump=-Infinity;
        this.resumeAt=s.t+this.recovery; this.landingFoot=0; this.cut=-Infinity; break;
      case 'lane':
        this.cut=s.t; this.dir=Math.sign(s.lane*LANE-s.x);
        if(this.dir && !s.air){
          this.land=-Infinity; this.resumeAt=s.t+cutTime;
          this.landingFoot=this.dir<0 ? 1 : 0;
        }
        break;
      case 'slide':
        this.slam=this.land===s.t;
        this.land=-Infinity; this.reaction=''; this.afterSlide=true; break;
      case 'bump':
        this.side=this.dir; this.cut=-Infinity; this.react('bump',s); break;
      case 'power': this.react(e.kind,s); break;
      case 'hurt': this.cut=-Infinity; this.land=-Infinity; this.react('hurt',s); break;
      case 'rush': case 'smash': case 'shield': this.react(e.t,s); break;
    }
  }
  private react(name:string,s:Sim) { this.reaction=name; this.since=s.t; }
  pose(s:Sim,phase:number,end:number):string {
    const fraction=phase/(2*Math.PI)%1, stride=at(fraction,12)+1;
    if(s.dead) return frame('FL',1+[.08,.173,.273,.406,.626].filter(t=>end>=t).length);
    if(s.done) {
      if(end<.72) return frame('RN',stride);
      if(end<1.57) return frame('FI',1+at((end-.72)/.85,6));
      return frame('WI',7+[.145,.235,.35,.53,.657].filter(t=>end-1.57>=t).length);
    }
    const t=s.t, lane=t-this.cut, landed=t-this.land, since=t-this.since;
    const cutting=lane<cutTime && this.dir!==0, side=this.dir<0?'LF':'RT';
    if(s.air) {
      if(s.vy<=-15) return frame('AIR',7+at(-s.vy/6-2.5,3));
      if(this.jump<0) return cutting ? frame(side,3+at(-s.vy/11,2)) : frame('UP',7+at(-s.vy/11,6));
      const {up,down}=airTime(s.spd);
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
      if(cutting && elapsed>.095 && elapsed<.395) return frame(side,5+at(lane/cutTime,4));
      return slide[timeline(elapsed,slideTimes)];
    }
    if(cutting) return frame('L',(this.dir<0?1:7)+at(lane/cutTime,6));
    if(landed<this.recovery) {
      const poses=this.high?(this.bib===1?drop:crewDrop):landing;
      return poses[at(landed/this.recovery,poses.length)];
    }
    if(this.reaction==='hurt' && since<.52) return frame('ST',7+at(since/.52,6));
    if(this.reaction==='bump' && since<.25) return frame('ST',(this.side<0?1:4)+at(since/.25,3));
    if(this.reaction==='smash' && since<.18) return frame('PW',1+at(since/.18,4));
    if(this.reaction==='rush' && since<.3) return frame('PW',5+at(since/.3,4));
    // A held pickup drawing can otherwise leave both legs locked for
    // most of a stride. Use the full gesture once, then rejoin the live gait.
    if(since<.14) {
      const n = ({teh:1,magnet:4,helmet:7,shield:10} as Record<string,number>)[this.reaction];
      if(n) {
        if(this.bib===1) return frame('SP',n+at(since/.14,3));
        if(since<.075) return frame('SP',n===4?5:n);
      }
    }
    if(t<.27) return frame('AC',3+at(t/.27,4));
    if(s.rush>0) return frame('SR',stride);
    // UP contains one lead foot. Use the two-sided cycle on a long ramp.
    if(s.climbing) return this.stride(fraction);
    return s.boost>0 ? frame('RN',stride) : this.stride(fraction);
  }
}
