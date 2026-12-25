import pack from '../assets/aina/poses.json';
import extras from '../assets/aina/inbetweens.json';
import { LANE } from '../sim/course';
import { airTime, ROLL, type Sim, type Ev } from '../sim/sim';
import { phaseRate } from './gait';

const bounds:Record<string,(string|number)[]> = {...pack.bounds,...extras};
const frame = (prefix: string, n: number) => prefix + String(n).padStart(2,'0');
const at = (a: number, count: number) => Math.min(count-1, Math.floor(Math.max(0,a)*count));

type Beat = [id:string, ms:number];
// A path from rest to extension. The hold belongs only to the peak.
// On the way back read the same drawings in reverse at the release tempo.
function path(ids:string, durations:number[]):Beat[] {
  const names=ids.split(' ');
  if(names.length!==durations.length) throw Error('Incomplete Aina warm-up');
  return names.map((id,i)=>[id,durations[i]]);
}
const ready=path('HE01 HW08 HW09 HW10 HW11 HW12',[140,60,56,60,74,130]);
const lower=ready.slice().reverse();
const arms=[125,72,65,72,74,86,110,125,590];
const hip=[110,90,82,84,120,415];
const warmups:Beat[][] = [
  path('HE01 HW02 HW03 HW04 HW05 HE04 HE05 HE06 HE05 HE06',
    [195,60,58,60,60,88,108,126,126,140]),
  path('HE01 CS01 CS02 CS03 CS04 CS05 CS06 SH05 SH06',arms),
  path('HE01 CS07 CS08 CS09 CS10 CS11 CS12 EX05 EX06',arms),
  path('HE01 HE03 HE01 HE02',[175,89,130,285]),
  [...ready,...path('KN01 KN02 KN03 KN04 KN05 KN06',hip)],
  path('LT01 LT02 LT03 LT04 LT05 LT06',hip),
  path('SB01 SB02 SB03 SB04 SB05 SB06',[180,90,85,95,145,550]),
  path('EX07 EX08 EX09 EX10 EX11 EX12',[150,84,86,110,145,550]),
  [...lower,...path('GE07 GE08 GE09 GE06 GE05 GE04',[65,80,125,92,130,370])],
  path('HE01 GE07 GE08 GE09',[140,80,120,520]),
  path('HE01 SQ01 SQ02 SQ03 SQ04 SQ05 SQ06',[150,100,118,95,98,125,365]),
  path('HE01 GE01 GE02 GE03',[150,120,140,575]),
];
// The two high knees and the side bends share a hands-on-hips rest.
// Exit at the shared rest instead of lowering both hands between sides.
const restIndex = [0,0,0,0,ready.length-1,0,0,0,lower.length-1,0,0,0];

export class AinaHome {
  private routine=0;
  private step=0;
  private elapsed=0;
  private releasing=false;
  private requested=false;
  private get beats() { return warmups[this.routine]; }
  private advance() {
    this.routine=(this.routine+1)%warmups.length;
    this.step=0; this.releasing=this.requested=false;
  }
  next() {
    // A second tap during the short unwind must not teleport the arms.
    if(this.requested) return;
    this.requested=true;
    this.elapsed=0;
    this.releasing=this.step>=restIndex[this.routine];
  }
  pose(seconds:number, still:boolean) {
    if(still) return 'HE01';
    this.elapsed+=seconds*1000;
    for(;;) {
      const [id,ms]=this.beats[this.step];
      const rest=restIndex[this.routine];
      const peak=this.step===this.beats.length-1;
      const duration=this.requested ? 34 : this.releasing ? Math.min(ms,95) : ms;
      if(this.elapsed<duration) return id;
      this.elapsed-=duration;
      if(peak || (this.requested && this.step===rest)) this.releasing=true;
      if(this.releasing && this.step===rest) this.advance();
      else if(this.releasing) {
        // Leave the wave via its low hand rather than waving twice more.
        this.step=this.routine===0 && this.step>6 ? 6 : this.step-1;
      } else this.step++;
    }
  }
}

// The two halves start on opposite shoe contacts. New toe-off and
// passing poses sit between stance and flight, never overlaid on a pose.
const cycle=['B01','B02','B03','B04','TR02','TR03','B05','B06',
             'B07','B08','B09','B10','TR08','TR09','B11','B12'];
const slide=['S01','S02','S03','S04','S05','S06','S07','S08','S09','RC08','RC09','RC10','RC11','RC12'];
const slideTimes=[.024,.05,.077,.104,.134,.215,.326,.384,.412,.441,.471,.505,.542];
const landing=['J09','J10','RC02','RC03','RC04','RC05','RC06'];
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

export class AinaRun {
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
    if(s.done) return phase+phaseRate(s.spd)*dt;
    if(s.air || s.t<this.resumeAt) return phase;
    if(this.resumeAt!==-Infinity) {
      const first=this.landingFoot*Math.PI+phaseRate(s.spd)*Math.min(s.t-this.resumeAt,dt);
      this.resumeAt=-Infinity;
      return first;
    }
    return phase+phaseRate(s.spd)*dt;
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
      if(cutting) return frame(side,1+at(lane/cutTime,4));
      if(this.jump<0) return frame('UP',7+at(-s.vy/11,6));
      const {up,down}=airTime(s.spd);
      // Never play the take-off again on a long drop from a bus roof.
      const p=s.vy>=0 ? .5*Math.min(1,(t-this.jump)/up) :
        .5+.5*Math.max(0,(t-this.jump-up)/down);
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
      const poses=this.high?drop:landing;
      return poses[at(landed/this.recovery,poses.length)];
    }
    if(this.reaction==='hurt' && since<.52) return frame('ST',7+at(since/.52,6));
    if(this.reaction==='bump' && since<.25) return frame('ST',(this.side<0?1:4)+at(since/.25,3));
    if(this.reaction==='smash' && since<.24) return frame('PW',1+at(since/.24,4));
    if(this.reaction==='rush' && since<.3) return frame('PW',5+at(since/.3,4));
    if(since<.32) {
      const n = ({teh:1,magnet:4,helmet:7,shield:10} as Record<string,number>)[this.reaction];
      if(n) return frame('SP',n+at(since/.32,3));
    }
    if(t<.27) return frame('AC',3+at(t/.27,4));
    if(s.rush>0) return frame('SR',stride);
    if(s.climbing) return frame('UP',1+at(fraction,6));
    return s.boost>0 || s.spd>=19 ? frame('RN',stride) : cycle[at(fraction,cycle.length)];
  }
}

const pages = new Map<string,HTMLImageElement>();
const urls = import.meta.glob<string>('../assets/aina/*.webp',{eager:true,import:'default'});
export async function prepareAina() {
  const load = async (name:string,url:string) => {
    const im = new Image();
    im.decoding='async'; im.src=url;
    try { await im.decode(); pages.set(name,im); }
    catch { console.warn('Unavailable sprite page',name); }
  };
  const files = Object.entries(urls).map(([key,url])=>[key.split('/').pop()!.split('.')[0],url]);
  const core = (name:string)=>name==='welcome0'||name==='race0'||name==='links0'||name==='steps0';
  await Promise.all(files.filter(([k])=>core(k)).map(([k,url])=>load(k,url)));
  for(const [key,url] of files) if(!core(key)) void load(key,url);
}
export function available(id:string,backup:string) {
  if(!pages.has(String(bounds[id][0])) && /^(RN|SR)/.test(id)) backup='B'+id.slice(-2);
  return pages.has(String(bounds[id][0])) ? id : pages.has(String(bounds[backup][0])) ? backup : '';
}
export function drawAina(c:CanvasRenderingContext2D, id:string, x:number, y:number, scale:number) {
  const [page,...coords] = bounds[id];
  const [sx,sy,sw,sh,dx,dy,w,h]=coords as number[];
  c.drawImage(pages.get(String(page))!,sx,sy,sw,sh,x+dx*scale,y+(dy-lift(id))*scale,w*scale,h*scale);
}

