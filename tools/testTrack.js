// Review fixtures only. Give the real Sim a clear road and introduce a
// pickup or obstacle on demand. Never patch the race or the player's save.
import * as THREE from 'three';
import { U } from '../src/gfx/shade';
import { drawCookie } from '../src/cookies';
import { pullPoint } from '../src/gfx/runnerEffects';
import { pullFraction } from '../src/sim/sim';
import { LANE } from '../src/sim/course';

export function samples(actor) {
  const c=document.createElement('canvas');
  c.width=c.height=128;
  drawCookie(c.getContext('2d'),0,64,64,60,true);
  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace;
  const sprites=[-1,1].map(()=>{
    const chip=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,alphaTest:.1}));
    chip.scale.setScalar(.28);
    chip.visible=false;
    actor.root.add(chip);
    return chip;
  });
  return (s,span=1)=>{
    for(const sprite of sprites)sprite.visible=false;
    if(!s.magnet) return;
    let n=0;
    for(const item of s.course.chips) {
      if(item.taken || item.pullAt===undefined || n>=sprites.length) continue;
      const u=pullFraction(item,s.t),x=(item.lane*LANE-s.x)*span;
      const sprite=sprites[n++];
      actor.effects.pull(x,item.y-s.y,item.pullDepth,u);
      pullPoint(sprite.position,x,item.y-s.y,item.pullDepth,u);
      sprite.visible=true;
    }
  };
}
export function attract(s,i) {
  s.course.chips.push({lane:i%2===0?-1:1,y:i%3===0?.7:1.15,d:s.d+.4,taken:false});
}
export function light(s,day=1,rain=0) {
  U.uDay.value=day;
  U.uTime.value=s.motionTime;
  U.uRain.value=rain;
  U.uWet.value=rain;
  U.uRun.value.set(s.x,.8+s.y,-s.d);
}
