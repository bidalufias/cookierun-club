import { AinaHome as Warmup } from './gfx/aina';
import { available, drawFrame } from './gfx/frames';
import type { Look } from './runners';

export class Portrait {
  private canvas=document.createElement('canvas');
  private pen=this.canvas.getContext('2d')!;
  private home=new Warmup();
  private pose='';
  private loading=document.createElement('div');
  private bib=0;
  private motion=matchMedia('(prefers-reduced-motion: reduce)');
  constructor(readonly slot:HTMLElement) {
    this.canvas.width=this.canvas.height=1060;
    this.canvas.className='paper';
    this.loading.className='hero';
    this.slot.append(this.loading,this.canvas);
  }
  tap(x:number,y:number) {
    const box=this.slot.getBoundingClientRect();
    if(!this.motion.matches&&Math.abs(x-box.left-box.width/2)<box.height*.35&&y>=box.top&&y<=box.bottom)
      this.home.next();
  }
  draw(k:Look,dt:number) {
    const c=this.pen;
    if(k.bib!==this.bib) {
      this.home=new Warmup();
      this.bib=k.bib;
      this.pose='';
      c.clearRect(0,0,1060,1060);
    }
    const pose=available(k.bib,this.home.pose(this.pose?dt:0,this.motion.matches),'HE01');
    this.loading.hidden=!!pose;
    this.canvas.style.display=pose?'block':'none';
    if(!pose || this.pose===pose) return;
    this.pose=pose;
    c.clearRect(0,0,1060,1060);
    c.imageSmoothingQuality='high';
    drawFrame(c,k.bib,pose,530,1042,1.95);
  }
}
