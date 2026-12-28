import { expect,it } from 'vitest';
import { RunnerMotion } from '../src/gfx/aina';
import { expose, films, stepDrawing, timing, type Action } from '../src/gfx/celBook';
import { chaseView } from '../src/gfx/chaseView';
import { glowGrid } from '../src/gfx/powerGlow';
import { PadEdges } from '../src/pad';
import { LOOKS } from '../src/runners';
import { Sim,STEP } from '../src/sim/sim';
import { ROUTES } from '../src/sim/route';
import { LANE } from '../src/sim/course';

it('fits every registered exposure into its page and its glow region',()=>{
  expect(Object.keys(timing)).toHaveLength(14);
  expect(Object.keys(films)).toHaveLength(LOOKS.length);
  const {width,height,margin,scale,columns}=glowGrid;
  for(const {bib} of LOOKS){
    const page=films[bib],frames=page.frames;
    expect(Math.max(page.height,page.width)).toBeLessThanOrEqual(2048);
    expect(Math.ceil(Object.keys(frames).length/columns)*height).toBeLessThanOrEqual(1024);
    for(const [action,time] of Object.entries(timing)){
      const total=time.reduce((a,b)=>a+b,0),ids=new Set<string>(),regions=new Set<string>();
      let clock=0;
      for(const ms of time){
        const id=expose(action as Action,(clock+ms/2)/total);
        ids.add(id);regions.add(frames[id].slice(0,4).join());clock+=ms;
      }
      expect(ids.size).toBe(time.length);
      if(action==='run'||action==='sprint')expect(regions.size).toBe(12);
    }
    for(const [sx,sy,sw,sh,x,y,w,h] of Object.values(frames)){
      expect(sx>=2&&sy>=2&&sx+sw<=page.width-2&&sy+sh<=page.height-2).toBe(true);
      expect(w*scale+2*(margin+1)<=width && h*scale+2*(margin+1)<=height).toBe(true);
      expect(Number.isFinite(x+y+w+h)&&w>0&&h>0).toBe(true);
      expect(Math.abs(sw/sh-w/h)).toBeLessThan(.014);
    }
  }
});

it('keeps shoe contacts synchronised across speed changes and cycle seams',()=>{
  for(const fast of [false,true]){
    const prefix=fast?'sprint':'run';
    expect(stepDrawing(0,fast)).toBe(prefix+'01');
    expect(stepDrawing(Math.PI,fast)).toBe(prefix+'07');
    expect(stepDrawing(2*Math.PI-.00001,fast)).toBe(prefix+'12');
    expect(stepDrawing(2*Math.PI,fast)).toBe(prefix+'01');
  }
});

it('selects complete drawings for actual inputs and finishes each recovery',()=>{
  for(const {bib,ratings} of LOOKS){
    const s=new Sim(337,ROUTES[3],ratings),m=new RunnerMotion(bib),seen=new Set<string>();
    let phase=0;
    const capture=(end=0)=>{
      const id=m.exposure(s,phase,end);
      expect(films[bib].frames[id]).toBeDefined();
      seen.add(id.slice(0,-2));
    };
    capture();
    for(let i=0;i<358;i++){
      if(i===52)s.move(-1);
      if(i===100)s.move(1);
      if(i===143)s.jump();
      if(i===260)s.duck();
      s.step(STEP);
      for(const ev of s.events.splice(0))m.event(ev,s);
      phase=m.advance(s,phase,STEP);capture();
    }
    s.boost=1;capture();s.boost=0;
    for(const ev of [{t:'bump',side:-1},{t:'hurt',side:1,kind:'taxi'}] as const){
      m.event(ev,s);
      for(let i=0;i<88;i++){s.t+=STEP;phase=m.advance(s,phase,STEP);capture();}
    }
    s.done=true;
    for(let i=0;i<375;i++){s.finishTime+=STEP;capture(s.finishTime);}
    for(const k of [...Object.keys(timing),'PT','FI','VC'])expect(seen.has(k),bib+' '+k).toBe(true);
    expect(m.exposure(s,phase,3)).toBe('VC08');
    s.done=false;s.dead=true;
    expect(m.exposure(s,phase,1)).toBe('fall08');
  }
});

it('frames the street, shoes and outside hand on tall and conventional displays',()=>{
  for(const aspect of [9/22,9/19.5,9/16,3/4]) for(const fov of [56,58,62,66.5]){
    const {y,back,pitch,margin}=chaseView(aspect,fov);
    const f=.5/Math.tan(fov*Math.PI/360);
    const z=back*Math.cos(pitch)-y*Math.sin(pitch);
    expect(.5+f*Math.tan(pitch)).toBeCloseTo(.305,5);
    expect(.5+f*(y*Math.cos(pitch)+back*Math.sin(pitch))/z).toBeCloseTo(.858,5);
    expect((1+margin)*f/z).toBeLessThan(aspect*.5);
    expect((LANE*f/z)/aspect).toBeLessThan(.5);
  }
});

it('sends one joypad action per press through the same control path',()=>{
  const edges=new PadEdges(),keys:string[]=[];
  const pad={axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,touched:false,value:0}))};
  const tick=()=>edges.read(pad,k=>keys.push(k));
  for(const v of [-1,-.95,-.57,-.61,-.84,0,1,.15]){pad.axes[0]=v;tick();}
  for(const i of [0,1,12,13,9]){pad.buttons[i].pressed=true;tick();tick();pad.buttons[i].pressed=false;tick();}
  expect(keys).toEqual(['l','r','accept','d','u','d','start']);
});
