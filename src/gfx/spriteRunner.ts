import * as THREE from 'three';
import { LOOKS, type Look } from '../runners';
import type { Motion } from './runner';
import { layout, pageFor, releaseRacePages } from './frames';
import { stridePosition } from './aina';
import { track } from './registration';
import { glowSheet, powerGlow } from './powerGlow';
import type { Sim } from '../sim/sim';
import { cityMaterial } from './shade';

const unit=2.64/600;
// One connected strip, with a gradual falloff from crown to shoulders.
// No separate pieces, cross-faded silhouettes or redrawn canvas textures.
const rows=[0,.10,.14,.18,.23,1];
const weights=[1,1,.83,.35,0,0];

export class SpriteRunner {
  look = LOOKS[0];
  root = new THREE.Group();
  private geometry=new THREE.PlaneGeometry(1,1,1,rows.length-1);
  private glow=powerGlow(this.geometry,unit);
  private material=cityMaterial(new THREE.MeshBasicMaterial({
    alphaTest:.46, side:THREE.DoubleSide, fog:false
  }), 'flat');
  private actor=new THREE.Mesh(this.geometry,this.material);
  private atlas?: ReturnType<typeof layout>;
  private pose='';
  private loadedBib=0;
  constructor() {
    this.actor.frustumCulled=false;
    this.root.add(this.actor,this.glow.mesh);
  }
  dress(k:Look) { this.look=k; this.pose=''; }

  // Both textures use the same twelve vertices for every drawing.
  async prepare(bib:number,renderer:THREE.WebGLRenderer,current:()=>boolean) {
    if(this.loadedBib===bib && this.atlas) { releaseRacePages(bib); return; }
    const atlas=layout(bib), canvas=document.createElement('canvas');
    canvas.width=atlas.width; canvas.height=atlas.height;
    const ctx=canvas.getContext('2d')!, seen=new Set<string>();
    const mask=glowSheet(atlas.slots.size);
    let slice=performance.now();
    for(const [id,f] of atlas.sprites) {
      if(seen.has(f.source)) continue;
      const r=atlas.slots.get(f.source)!;
      const page=pageFor(bib,id)!;
      mask.draw(f.source,page,f);
      ctx.drawImage(page,f.sx,f.sy,f.sw,f.sh,r.x,r.y,r.w,r.h);
      seen.add(f.source);
      if(seen.size%12===0 && performance.now()-slice>5) {
        await new Promise(requestAnimationFrame);
        if(!current()) return;
        slice=performance.now();
      }
    }
    const tex=new THREE.CanvasTexture(canvas);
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
    if(!atlas || !this.actor.visible) { this.glow.mesh.visible=false; return; }
    this.glow.update(sim);
    const id=m.drawing ?? 'B01';
    const step=stridePosition(this.loadedBib,m.phase), index=Math.floor(step);
    const b=atlas.stride[index], running=b.id===id, changed=id!==this.pose;
    if(!changed && !running) return;
    this.pose=id;
    const f=atlas.sprites.get(id) ?? atlas.sprites.get('B01')!;
    const r=atlas.slots.get(f.source)!;
    const pos=this.geometry.getAttribute('position'), uv=this.geometry.getAttribute('uv');
    // Sample the ground, crown and backpack between key drawings at the
    // display rate. The original silhouette and opaque ink stay intact.
    let top=f.y, height=f.h, shift=0;
    if(running) {
      const a=atlas.stride[(index+15)%16], c=atlas.stride[(index+1)%16],
        d=atlas.stride[(index+2)%16], t=step-index;
      top=track(a.top,b.top,c.top,d.top,t);
      height=track(a.sole,b.sole,c.sole,d.sole,t)-top;
      shift=track(a.x,b.x,c.x,d.x,t)-b.x;
    }
    for(let i=0;i<rows.length;i++) {
      const t=rows[i], adjust=(f.head-1)*weights[i];
      const y=top+height*t+(t-.13)*f.h*adjust;
      for(let side=0;side<2;side++) {
        const x=f.x+side*f.w, k=i*2+side;
        pos.setXYZ(k,(x*(1+adjust)+shift)*unit,-y*unit,0);
        if(!changed) continue;
        const u=f.mirror?1-side:side;
        uv.setXY(k,(r.x+.5+u*(r.w-1))/atlas.width,1-(r.y+.5+t*(r.h-1))/atlas.height);
      }
    }
    pos.needsUpdate=true;
    if(changed) {
      uv.needsUpdate=true;
      this.glow.frame(f.source);
    }
  }
}
