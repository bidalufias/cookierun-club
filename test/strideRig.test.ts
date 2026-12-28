import {describe,expect,it} from 'vitest';
import {PlaneGeometry} from 'three';
import {LOOKS} from '../src/runners';
import {Sim,STEP,racePace} from '../src/sim/sim';
import {ROUTES} from '../src/sim/route';
import {layout} from '../src/gfx/frames';
import {RunnerMotion,stridePosition} from '../src/gfx/aina';
import {armTarget,legTarget,strideRig} from '../src/gfx/strideRig';
import {columns,levels,pinFoot,skinRunner} from '../src/gfx/runnerRig';
import {track} from '../src/gfx/registration';

describe('rear-view race animation',()=>{
  it('keeps the sprint cadence fastest at the same point on each route, including after fatigue',()=>{
    for(const d of [0,500,2000,4500]){
      const rates=LOOKS.map(({bib,name,ratings})=>{
        const s=new Sim(1,ROUTES[5],ratings),runner=new RunnerMotion(bib);
        s.d=d;s.t=1;s.spd=racePace(d,ratings);
        let phase=runner.advance(s,0,0);
        for(let i=0;i<120;i++)phase=runner.advance(s,phase,STEP);
        return {phase,name};
      });
      expect(rates.sort((a,b)=>b.phase-a.phase)[0].name).toBe('Hakim');
    }
  });

  it('sweeps a planted foot back and lifts the heel through recovery without a seam at contact',()=>{
    for(const speed of [8,14,21,29]){
      let prev=legTarget(0,speed);
      for(let i=1;i<=1600;i++){
        const u=i/100,now=legTarget(u,speed);
        if(u<=3&& (now.y!==0||now.z<prev.z))throw Error('Missed plant at '+u);
        if(u>3&&u<16&&now.y<=0)throw Error('Clipped recovery at '+u);
        if(Math.max(Math.abs(now.y-prev.y),Math.abs(now.z-prev.z),Math.abs(now.knee-prev.knee))>1.5)throw Error('Skipped a joint position at '+u);
        prev=now;
      }
      expect(legTarget(16,speed)).toEqual(legTarget(0,speed));
      expect(legTarget(8,speed).y).toBeGreaterThan(140);
    }
  });

  for(const {name,bib,ratings} of LOOKS) it(name+' drives the opposite arm and keeps the entire planted sole on the road',()=>{
    const s=new Sim(17,ROUTES[3],ratings),runner=new RunnerMotion(bib),atlas=layout(bib);
    const surface=new PlaneGeometry(1,1,columns,levels.length-1),pos=surface.getAttribute('position');
    s.t=2;s.spd=racePace(500,ratings);s.d=500;
    runner.advance(s,0,0);
    const midpoints=Array.from({length:16},(_,i)=>runner.pose(s,(i+.5)*Math.PI/8,0));
    expect(midpoints).toEqual(atlas.stride.map(f=>f.id));
    const body=runner.body,frames=new Set<string>();
    for(let i=-60;i<240;i++){
      const phase=2*Math.PI*i/240;
      body.tick(s,phase,STEP,true,0);
      if(i<0)continue;
      const step=stridePosition(bib,phase),k=Math.floor(step),t=step-k;
      const id=runner.pose(s,phase,0),f=atlas.sprites.get(id)!;
      frames.add(id);
      const at=(d:number)=>atlas.stride[(k+d+16)%16];
      const top=track(at(-1).top,at(0).top,at(1).top,at(2).top,t);
      const x=track(at(-1).x,at(0).x,at(1).x,at(2).x,t)-at(0).x;
      const legs=strideRig(bib,step,s.spd,-top-f.h,f.h)!;
      skinRunner(pos,f,top,f.h,x,pinFoot(bib,step,x),body,true,false,false,0,1,step,s.spd);
      if(!pos.array.every(Number.isFinite))throw Error('Invalid rig '+id);
      if(step%8<3){
        const bottom=pos.count-columns-1;
        for(let j=0;j<=columns;j++)if(Math.abs(pos.getY(bottom+j))>1e-5)throw Error('Foot spike '+id+' '+j);
      }
      if(i%120===0){
        const side=i===0?-1:1;
        const planted=side<0?legs.left:legs.right;
        const back=armTarget(side,body.arms,body.forearms);
        const forward=armTarget(-side,body.arms,body.forearms);
        expect(planted.z).toBeLessThan(0);
        expect(back.elbowZ).toBeGreaterThan(0);
        expect(forward.elbowZ).toBeLessThan(0);
        expect(forward.handY).toBeGreaterThan(back.handY);
        expect(Math.sign(body.twist)).toBe(-side);
        // Compare the shoulder and hip joints inside the silhouette.
        // On the outside of the hips the very same row holds the hands.
        const depth=(level:number,x:number)=>pos.getZ(levels.indexOf(level)*(columns+1)+
          Math.round((x-f.x)/f.w*columns));
        expect(Math.sign(depth(.34,-70)-depth(.34,70))).toBe(-side);
        expect(Math.sign(depth(.50,-34)-depth(.50,34))).toBe(side);
      }
    }
    expect(frames.size).toBe(16);
    surface.dispose();
  });
});
