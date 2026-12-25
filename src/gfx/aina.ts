import pack from '../assets/aina/poses.json';
import { LANE } from '../sim/course';
import { airTime, ROLL, type Sim, type Ev } from '../sim/sim';

const bounds = pack.bounds as Record<string, (string|number)[]>;
const routines = Object.values(pack.warm) as [string, number][][];
const frame = (prefix: string, n: number) => prefix + String(n).padStart(2,'0');
const at = (a: number, count: number) => Math.min(count-1, Math.floor(Math.max(0,a)*count));

/** Select complete drawings. Keep the shoe pivot fixed even when the arms extend. */
export class AinaHome {
  private routine = 0;
  private step = 0;
  private elapsed = 0;
  next() {
    this.routine = (this.routine+1) % routines.length;
    this.step = this.elapsed = 0;
  }
  pose(seconds:number, still:boolean) {
    if (still) return 'HE01';
    this.elapsed += seconds*1000;
    while(this.elapsed >= routines[this.routine][this.step][1]) {
      this.elapsed -= routines[this.routine][this.step][1];
      if (++this.step === routines[this.routine].length) this.next();
    }
    return routines[this.routine][this.step][0];
  }
}

// Lift compensates only for how far the shoes retract toward the hips in a tuck.
// The simulation supplies the actual height, travel and gravity.
const arc = ['J02','J03','J04','D08','J05','D09','J06','D10','D09','D11','J07','J08'];
const offsets:Record<string,number> = {
  D08:66,J05:126,D09:167,J06:195,D10:205,D11:73,J07:19,J08:22,
  LF01:80,LF02:126,LF03:104,LF04:50,RT01:80,RT02:126,RT03:104,RT04:50,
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
  event(e:Ev,s:Sim) {
    switch (e.t) {
      case 'jump':
        this.jump=s.t; this.from=s.y; this.land=-Infinity; this.reaction=''; break;
      case 'land':
        this.land=s.t; this.high=this.jump<0 || this.from-s.y>.5; this.jump=-Infinity; break;
      case 'lane':
        this.cut=s.t; this.dir=Math.sign(s.lane*LANE-s.x); break;
      case 'slide':
        this.land=-Infinity; this.reaction=''; break;
      case 'bump':
        this.side=this.dir; this.cut=-Infinity; this.react('bump',s); break;
      case 'power': this.react(e.kind,s); break;
      case 'hurt': this.cut=-Infinity; this.land=-Infinity; this.react('hurt',s); break;
      case 'rush': case 'smash': case 'shield': this.react(e.t,s); break;
    }
  }
  private react(name:string,s:Sim) { this.reaction=name; this.since=s.t; }
  pose(s:Sim,phase:number,end:number):string {
    const stride = at(phase/(2*Math.PI)%1,12)+1;
    if(s.dead) return frame('FL',1+[.08,.173,.273,.406,.626].filter(t=>end>=t).length);
    if(s.done) {
      if(end<.72) return frame('RN',stride);
      if(end<1.57) return frame('FI',1+at((end-.72)/.85,6));
      return frame('WI',7+[.145,.235,.35,.53,.657].filter(t=>end-1.57>=t).length);
    }
    const t=s.t, lane=t-this.cut, landed=t-this.land, since=t-this.since;
    const cutting=lane<.245 && this.dir!==0, side=this.dir<0?'LF':'RT';
    if(s.air) {
      if(s.vy<=-15) return frame('AIR',7+at(-s.vy/6-2.5,3));
      if(cutting) return frame(side,1+at(lane/.245,4));
      if(this.jump<0) return frame('UP',7+at(-s.vy/11,6));
      const {up,down}=airTime(s.spd);
      return arc[at((t-this.jump)/(up+down),arc.length)];
    }
    if(s.slide>0) {
      const p=1-s.slide/ROLL;
      if(cutting && p<.85) return frame(side,5+at(lane/.245,4));
      // Get below overhead signs quickly, hold the low silhouette until exit.
      const progress=p<.2 ? p*2 : p<.8 ? .4+(p-.2)/3 : .6+(p-.8)*2;
      return frame('S',1+at(progress,12));
    }
    if(cutting) return frame('L',(this.dir<0?1:7)+at(lane/.245,6));
    if(landed<.23) return frame(this.high?'D':'J',(this.high?3:9)+at(landed/.23,4));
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
    if(s.climbing)
      return frame('UP',1+(stride-1)%6);
    return frame(s.boost>0 || s.spd>=19?'RN':'B',stride);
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
  const core = (name:string)=>name==='welcome0'||name==='race0';
  await Promise.all(files.filter(([k])=>core(k)).map(([k,url])=>load(k,url)));
  for(const [key,url] of files) if(!core(key)) void load(key,url);
}
export function available(id:string,backup:string) {
  return pages.has(String(bounds[id][0])) ? id : pages.has(String(bounds[backup][0])) ? backup : '';
}
export function drawAina(c:CanvasRenderingContext2D, id:string, x:number, y:number, scale:number) {
  const [page,...coords] = bounds[id];
  const [sx,sy,sw,sh,dx,dy,w,h]=coords as number[];
  c.drawImage(pages.get(String(page))!,sx,sy,sw,sh,x+dx*scale,y+(dy-lift(id))*scale,w*scale,h*scale);
}

