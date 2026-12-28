import { Warmup } from './gfx/routine';
import { pageFor, drawFrame } from './gfx/frames';
import type { Look } from './runners';

export class Portrait {
  private canvas=document.createElement('canvas');
  private pen=this.canvas.getContext('2d')!;
  private home=new Warmup();
  private size=0;
  private pose='';
  private lift=0;
  private loading=document.createElement('div');
  private bib=0;
  private motion=matchMedia('(prefers-reduced-motion: reduce)');
  constructor(readonly slot:HTMLElement) {
    const resize=()=>{
      const px=Math.min(1060,Math.max(384,Math.round(this.slot.clientHeight*devicePixelRatio)));
      if(this.size===px)return;
      this.size=this.canvas.width=this.canvas.height=px;
      this.pose='';
    };
    resize();
    new ResizeObserver(()=>{if(this.slot.clientHeight)resize();}).observe(this.slot);
    this.canvas.className='paper';
    this.loading.className='hero';
    this.slot.append(this.loading,this.canvas);
  }
  tap(x:number,y:number) {
    const box=this.slot.getBoundingClientRect();
    if(!this.motion.matches&&Math.abs(x-box.left-box.width/2)<box.height*.35&&y>=box.top&&y<=box.bottom) {
      this.home.next();
      return true;
    }
    return false;
  }
  draw(k:Look,dt:number) {
    const c=this.pen;
    if(k.bib!==this.bib) {
      this.home=new Warmup(k.bib);
      this.bib=k.bib;
      this.pose='';
      c.clearRect(0,0,this.size,this.size);
    }
    const id=this.home.pose(this.pose?dt:0,this.motion.matches);
    const pose=pageFor(k.bib,id)?id:'';
    const lift=this.motion.matches ? 0 : this.home.lift;
    if(lift===this.lift && this.pose===pose && this.loading.hidden===!!pose) return;
    this.loading.hidden=!!pose;
    this.canvas.style.display=pose?'block':'none';
    this.lift=lift;
    this.pose=pose;
    if(!pose) return;
    c.clearRect(0,0,this.size,this.size);
    c.imageSmoothingQuality='high';
    const scale=this.size/1060;
    drawFrame(c,k.bib,pose,this.size/2,(1042-1.95*lift)*scale,1.95*scale);
  }
}
