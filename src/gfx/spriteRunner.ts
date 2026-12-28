import * as THREE from 'three';
import { LOOKS, type Look } from '../runners';
import type { Motion } from './runner';
import { raceSheet, releaseRacePages } from './frames';
import { films, artUnit } from './celBook';
import { glowSheet, powerGlow } from './powerGlow';
import type { Sim } from '../sim/sim';
import { runnerMaterial } from './runnerLight';
import { RunnerEffects } from './runnerEffects';


export class SpriteRunner {
  look = LOOKS[0];
  root = new THREE.Group();
  private panel=new THREE.Group();
  private geometry=new THREE.PlaneGeometry(1,1);
  private glow=powerGlow(this.geometry,artUnit);
  private light;
  private material;
  private actor;
  readonly effects=new RunnerEffects();
  private atlas?: typeof films[number];
  private pose='';
  private loadedBib=0;
  constructor(review=false) {
    this.light=runnerMaterial(review);
    this.material=this.light.material;
    this.actor=new THREE.Mesh(this.geometry,this.material);
    if(review) {
      for(const mesh of [this.glow.mesh,this.effects.mesh]) {
        mesh.material.fragmentShader=mesh.material.fragmentShader.replace('layout(location=1) out highp vec4 gMotion;', 'vec4 gMotion;');
      }
    }
    this.actor.frustumCulled=false;
    this.panel.add(this.actor,this.glow.mesh);
    this.root.add(this.panel,this.effects.mesh);
  }
  dress(k:Look) { this.look=k; this.pose=''; }

  // The flat page faces the lens. Perspective moves the whole page together.
  face(camera:THREE.Camera) { this.panel.quaternion.copy(camera.quaternion); }
  async prepare(bib:number,renderer:THREE.WebGLRenderer,current:()=>boolean) {
    if(this.loadedBib===bib && this.atlas) { releaseRacePages(bib); return; }
    const atlas=films[bib], page=raceSheet(bib);
    if(!current())return;
    if(!page || page.naturalWidth!==atlas.width || page.naturalHeight!==atlas.height)
      throw Error('Missing or outdated race sheet '+bib);
    const mask=glowSheet(Object.keys(atlas.frames).length);
    let slice=performance.now();
    for(const [key,[sx,sy,sw,sh,,,w,h]] of Object.entries(atlas.frames)) {
      mask.draw(key,page,{sx,sy,sw,sh,w,h});
      if(mask.slots.size%12===0 && performance.now()-slice>5) {
        await new Promise(requestAnimationFrame);
        if(!current()) {mask.texture.dispose();return;}
        slice=performance.now();
      }
    }
    const tex=new THREE.Texture(page);
    tex.needsUpdate=true;
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.minFilter=THREE.LinearFilter;
    tex.generateMipmaps=false;
    try { renderer.initTexture(tex); renderer.initTexture(mask.texture); }
    catch(error) { mask.texture.dispose(); tex.dispose(); throw error; }
    this.material.map?.dispose();
    this.material.map=tex;
    this.glow.install(mask);
    this.atlas=atlas;
    this.loadedBib=bib;
    this.pose='';
    releaseRacePages(bib);
  }
  update(m: Motion, sim:Sim) {
    const atlas=this.atlas;
    this.actor.visible=this.look.bib===this.loadedBib;
    if(!atlas || !this.actor.visible) { this.effects.mesh.visible=this.glow.mesh.visible=false; return; }
    const street=sim.route.legs[sim.route.legAt(Math.min(sim.d,sim.route.finish))].street;
    this.light.canopy.value=street==='rl'||street==='am' ? 1 : 0;
    this.light.amount.value=sim.over ? .38 : .52+.48*(m.motionScale??1);
    this.glow.update(sim,m.motionScale);
    this.effects.update(sim,m);
    const id=m.drawing ?? 'idle01';
    if(id===this.pose)return;
    const [sx,sy,sw,sh,x,y,w,h]=atlas.frames[id];
    const pos=this.geometry.getAttribute('position'),uv=this.geometry.getAttribute('uv');
    for(let i=0;i<4;i++){
      const u=i%2,v=i>>1;
      pos.setXYZ(i,(x+w*u)*artUnit,-(y+h*v)*artUnit,0);
      uv.setXY(i,(sx+u*sw)/atlas.width,1-(sy+v*sh)/atlas.height);
    }
    pos.needsUpdate=uv.needsUpdate=true;
    this.glow.frame(id);
    this.pose=id;
  }
}
