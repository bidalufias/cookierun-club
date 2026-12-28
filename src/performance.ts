export type Tier=0|1|2;
export type Quality={tier:Tier;px:number};

// Keep post-processing buffers within a budget on tablets and large Retina displays.
// The simulation and input coordinates are always in CSS pixels / world units.
export function pixelRatio(w:number,h:number,px:number,mobile:boolean) {
  const area=Math.max(1,w*h);
  return Math.min(px,Math.sqrt((mobile ? 1_250_000 : 2_400_000)/area));
}

// Take short, independent samples. Require two slow windows before reducing
// quality, a long stable spell before recovering, and back off after a failed
// recovery. A regular 30 Hz display shouldn't be driven down to minimum detail.
export class QualityControl {
  private steps:Quality[]=[];
  private level=0;
  private cooldown=0;
  private total=0;
  private frames=0;
  private late=0;
  private slow=0;
  private good=0;
  private recovery=10;
  private recovering=false;
  changes=0;
  constructor(tier:Tier,px:number,private fixed=false) {
    this.steps.push({tier,px});
    while(px>1.2) {
      px=Math.max(1.1,px*.84);
      this.steps.push({tier,px});
    }
    while(tier>0) this.steps.push({tier:--tier as Tier,px});
    while(px>.75) {
      px=Math.max(.75,px*.84);
      this.steps.push({tier,px});
    }
  }
  get current() {return this.steps[this.level];}
  resetWindow() {this.total=this.late=this.frames=this.slow=this.good=0;}
  sample(ms:number) {
    if(this.fixed || !(ms>0) || !Number.isFinite(ms))return false;
    const cost=Math.min(120,ms);
    if(this.cooldown>0) {this.cooldown-=cost;return false;}
    this.total+=cost;this.frames++;
    if(ms>24)this.late++;
    if(this.total<1000 || this.frames<12)return false;
    const avg=this.total/this.frames, late=this.late/this.frames;
    this.frames=this.total=this.late=0;
    this.slow=late>=.35 && !(avg>=31 && avg<=35 && late>.95) ? this.slow+1 : 0;
    this.good=avg<=18 && late<.04 ? this.good+1 : 0;
    if(this.slow>=2 && this.level<this.steps.length-1) {
      if(this.recovering)this.recovery=Math.min(60,this.recovery*2);
      this.recovering=false;this.level++;
    } else if(this.good>=this.recovery && this.level>0) {
      this.level--;this.recovering=true;
    } else {
      if(this.good>5)this.recovering=false;
      return false;
    }
    this.changes++;this.cooldown=1500;this.resetWindow();
    return true;
  }
}

// One fixed histogram per session. No frame history, identifiers or network calls.
export class FrameMeter {
  private bins=new Uint32Array(1001);
  private elapsed=0;
  private frames=0;
  private recent=0;
  private count=0;
  fps=0;
  stalls=0;
  reset() {
    this.bins.fill(0);
    this.elapsed=this.frames=this.recent=this.count=this.fps=this.stalls=0;
  }
  add(ms:number) {
    if(!(ms>0) || !Number.isFinite(ms))return false;
    this.bins[Math.min(1000,Math.ceil(ms))]++;
    this.elapsed+=ms;this.frames++;
    if(ms>50)this.stalls++;
    this.recent+=ms;this.count++;
    if(this.recent<500)return false;
    this.fps=Math.round(1000*this.count/this.recent);
    this.recent=this.count=0;
    return true;
  }
  report() {
    let target=Math.ceil(this.frames*.95),p95=0;
    while(target>this.bins[p95])target-=this.bins[p95++];
    return {frames:this.frames,seconds:Math.round(this.elapsed/1000),
      fps:this.elapsed?Math.round(this.frames*10000/this.elapsed)/10:0,p95,stalls:this.stalls};
  }
}
