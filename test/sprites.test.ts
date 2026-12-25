import {expect,it} from 'vitest';
import {stride,TAU} from '../src/gfx/gait';
import {footFrame} from '../src/gfx/spriteMotion';

const shoe=(phase:number,s:number,speed=15,air=0,slide=0)=>
  footFrame(stride(phase,speed,0),s,{air},slide);

it('registers alternating shoe contacts on the road with heel tread turned away',()=>{
  for(const speed of [8,12,19,25]){
    for(const [phase,s] of [[0,1],[Math.PI,-1],[TAU,1]]){
      const front=shoe(phase,s,speed), back=shoe(phase,-s,speed);
      expect(front.y).toBeCloseTo(463);
      expect(front.sole).toBeCloseTo(0);
      expect(back.y).toBeLessThan(front.y-60);
      expect(back.sole).toBeGreaterThan(.75);
    }
  }
});

it('mirrors the heel path without discontinuities at the stride seam',()=>{
  for(let i=0;i<=100;i++) {
    const phase=TAU*i/100;
    const a=shoe(phase,1),b=shoe(phase+Math.PI,-1),c=shoe(phase+TAU,1);
    expect(a.x).toBeCloseTo(-b.x);
    expect(a.y).toBeCloseTo(b.y);
    expect(a.y).toBeCloseTo(c.y);
    expect(a.sole).toBeCloseTo(b.sole);
    expect(a.y).toBeLessThanOrEqual(463);
    expect(a.x).toBeGreaterThan(0);
  }
});

it('holds the lifted leg in flight and prioritises a tuck over the jump',()=>{
  for(const phase of [0,2,4,6]){
    const up=shoe(phase,1,15,1);
    expect(up.y).toBeCloseTo(349);
    expect(shoe(phase,-1,15,1).y).toBeGreaterThan(up.y+50);
    expect(shoe(phase,1,15,1,1).y).toBeCloseTo(461);
    expect(shoe(phase,-1,15,0,1).x).toBeCloseTo(-77);
  }
});
