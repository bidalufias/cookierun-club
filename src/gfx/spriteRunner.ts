import * as THREE from 'three';
import { LOOKS, type Look } from '../runners';
import type { Motion } from './runner';
import { available, drawFrame } from './frames';
import { cityMaterial } from './shade';

// One transparent sprite in street space. It participates in the road's depth
// test, wet reflections, screenshots and lighting pass. No 3D player geometry.
export class SpriteRunner {
  look = LOOKS[0];
  root = new THREE.Group();
  private frame=document.createElement('canvas');
  private pen=this.frame.getContext('2d')!;
  private texture=new THREE.CanvasTexture(this.frame);
  private last=-1;
  private pose='';
  constructor() {
    this.frame.width=this.frame.height=384;
    this.texture.colorSpace=THREE.SRGBColorSpace;
    this.texture.generateMipmaps=false;
    this.texture.minFilter=THREE.LinearFilter;
    const mat=cityMaterial(new THREE.MeshBasicMaterial({
      map:this.texture, alphaTest:.46, side:THREE.DoubleSide, fog:false
    }), 'flat');
    const actor=new THREE.Mesh(new THREE.PlaneGeometry(2.64,2.64),mat);
    actor.position.y=2.64*(576/600-.5);
    actor.frustumCulled=false;
    this.root.add(actor);
  }
  dress(k:Look) { this.look=k; this.last=-1; this.pose=''; }
  update(m: Motion) {
    // Freeze exactly the current drawing on pause and when rendering
    // multiple antialiasing passes for the share card.
    if(this.last===m.t)return;
    this.last=m.t;
    const pose=available(this.look.bib,m.drawing ?? "B01","B01");
    if (pose && this.pose===pose) return;
    this.pose=pose;
    const c=this.pen;
    c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,384,384);
    if(pose) drawFrame(c,this.look.bib,pose,192,384*576/600,.64);
    this.texture.needsUpdate=true;
  }
}
