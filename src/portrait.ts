import { AinaHome, available, drawAina } from './gfx/aina';
import type {Look} from './runners';
import {arm, mix, smooth, type Pen} from './gfx/ink';
import {head, hem, legsFront, panel, shoulder, width} from './gfx/sprites';

type Move='reach'|'shoulder'|'guard'|'open'|'lift'|'press'|'wave';
const sets:Move[][]=[
 [],['shoulder','reach','wave'],['guard','open','press'],['wave','open','reach'],
 ['press','shoulder','open'],['open','guard','shoulder'],['lift','wave','reach'],['reach','wave','shoulder']
];
// Three beats: prepare, extend and hold, then recover through neutral.
// All rotations are local to shoulder, elbow and neck. The feet stay planted.
export function frontFrame(c:Pen,k:Look,t:number,set:number,phase:number,weight=1,finish=false) {
  const n=k.bib, move=sets[n][set%3], side=phase<.5?1:-1;
  const f=phase*2%1;
  const eased=(a:number,b:number)=>smooth((f-a)/(b-a));
  const p=eased(.04,.42)*(1-eased(.6,1))*weight;
  const q=eased(.09,.49)*(1-eased(.61,.94))*weight;
  const breath=Math.sin(t*2.72), sway=Math.sin(t*1.62);
  const reach=move==='reach', wave=move==='wave';
  const lean=(reach?-.165:wave?-.068:move==='guard'?.102:.052)*q*side;
  const shake=finish?Math.sin(t*5.5):0;
  const pivot=hem[n]-28;
  c.save();
  legsFront(c,k);
  c.translate(0,pivot+breath*1.5-2*q+shake*3);
  c.rotate(lean+.009*sway);c.translate(0,-pivot);
  const blink=t%4.8>2.24 && t%4.8<2.37 || t%10>7.31 && t%10<7.43;
  const draw=(s:number)=>{
    const active=s===side;
    const idleA=s<0?32:14, idleB=s<0?-55:-13;
    let a=idleA,b=idleB,peace=false;
    if(finish) {
      a=122+6*shake; b=151+5*shake;
    }else if(reach){
      if(active){a=131;b=221}
      else {a=37;b=-59}
    }else if(move==='shoulder'){
      a=active?-72:-15;b=active?-108:-155;
    }else if(move==='open'){
      a=84;b=160+9*breath;
    }else if(move==='press'){
      a=21-43*q;b=-129;
    }else if(move==='guard'){
      a=active?10:-17;b=active?-140:-150;
    }else if(move==='lift'){
      a=active?116:32;b=active?157:-54;
    }else if(wave){
      a=active?46:31;b=active?151+Math.sin(t*11)*13:-56;
      peace=active&&p>.69;
    }
    const follow=finish?1:mix(p,q,.48);
    arm(c,k,s,s*(width[n]+3),shoulder[n]+breath, mix(idleA,a,finish?1:p)+1.6*breath,
      mix(idleB,b,follow),peace);
  };
  // Arms reaching across the chest pass in front of the bib.
  const cover=move==='shoulder'||move==='guard'||move==='press';
  if(!cover) {draw(1);draw(-1)}
  panel(c,k,false);
  head(c,k,-lean*.56+.039*Math.sin(t*1.95-.45)+.03*q*side,blink?2:wave&&f>.39&&f<.48?1:0);
  if(cover){draw(side);draw(-side)}
  else if(!finish && (wave||reach||move==='lift')) {
    // Reveal the near hand as it comes to rest in front of the hip.
    c.save();c.beginPath();c.rect(-120,shoulder[n]+49,240,168);c.clip();
    draw(-side);
    if(p<.4)draw(side);
    c.restore();
  }
  c.restore();
}

export class Portrait {
  private canvas=document.createElement('canvas');
  private pen:Pen;
  private home = new AinaHome();
  private pose = '';
  private clock=0;
  private phase=0;
  private set=0;
  private bib=0;
  private release=0;
  private motion=matchMedia('(prefers-reduced-motion: reduce)');
  private still=false;
  constructor(readonly slot:HTMLElement) {
    this.canvas.width=1060;this.canvas.height=1060;
    this.canvas.className='paper';
    this.pen=this.canvas.getContext('2d')!;
    this.slot.append(this.canvas);
  }
  tap(x:number,y:number) {
    const box=this.slot.getBoundingClientRect();
    if(!this.release&&!this.motion.matches&&Math.abs(x-box.left-box.width/2)<box.height*.35&&y>=box.top&&y<=box.bottom)
      if(this.bib===1) this.home.next(); else this.release=.55;
  }
  draw(k:Look,dt:number) {
    if(k.bib!==this.bib){
      this.home = new AinaHome();this.pose='';
      this.bib=k.bib;this.clock=this.phase=this.set=this.release=0;this.still=false;
    }
    const reduce=this.motion.matches;
    if(reduce && this.still)return;
    this.still=reduce;
    if(k.bib===1) {
      const pose=available(this.home.pose(dt,reduce),'HE01');
      if(pose) {
        if(this.pose===pose) return;
        this.pose=pose;
        const c=this.pen;
        c.resetTransform();c.clearRect(0,0,1060,1060);
        c.imageSmoothingQuality='high';
        drawAina(c,pose,530,1042,1.95);
        return;
      }
    }
    if(!reduce){
      this.clock+=dt;
      this.phase+=dt/(sets[k.bib][this.set]==='guard'?3.6:5.8);
      const advance=this.release>0 && this.release<=dt;
      this.release=Math.max(0,this.release-dt);
      if(this.phase>=1||advance){
        this.phase=this.release=0;this.set=(this.set+1)%3;
      }
    }
    const c=this.pen;
    // Register the shoes at y=1042, leaving 43 drawing units for a raised fist.
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,1060,1060);
    c.setTransform(1.91,0,0,1.91,530,87);
    frontFrame(c,k,reduce?0:this.clock,this.set,reduce?0:this.phase,this.release?smooth(this.release/.55):1);
  }
}
