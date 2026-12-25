import * as THREE from 'three';
import { LOOKS, type Look } from '../runners';
import type { Motion } from './runner';
import { layout, pageFor, releaseRacePages } from './frames';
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
  private material=cityMaterial(new THREE.MeshBasicMaterial({
    alphaTest:.46, side:THREE.DoubleSide, fog:false
  }), 'flat');
  private actor=new THREE.Mesh(this.geometry,this.material);
  private atlas?: ReturnType<typeof layout>;
  private pose='';
  private loadedBib=0;
  constructor() {
    this.actor.frustumCulled=false;
    this.root.add(this.actor);
  }
  dress(k:Look) { this.look=k; this.pose=''; }

  // One compact texture. Switching poses touches only twelve vertices.
  async prepare(bib:number,renderer:THREE.WebGLRenderer,current:()=>boolean) {
    if(this.loadedBib===bib && this.atlas) { releaseRacePages(bib); return; }
    const atlas=layout(bib), canvas=document.createElement('canvas');
    canvas.width=atlas.width; canvas.height=atlas.height;
    const ctx=canvas.getContext('2d')!, seen=new Set<string>();
    let slice=performance.now();
    for(const [id,f] of atlas.sprites) {
      if(seen.has(f.source)) continue;
      const r=atlas.slots.get(f.source)!;
      ctx.drawImage(pageFor(bib,id)!,f.sx,f.sy,f.sw,f.sh,r.x,r.y,r.w,r.h);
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
    try { renderer.initTexture(tex); }
    catch(error) { tex.dispose(); throw error; }
    this.material.map?.dispose();
    this.material.map=tex;
    this.atlas=atlas;
    this.loadedBib=bib;
    this.pose='';
    releaseRacePages(bib);
  }
  update(m: Motion) {
    const atlas=this.atlas;
    this.actor.visible=this.look.bib===this.loadedBib;
    if(!atlas || !this.actor.visible) return;
    const id=m.drawing ?? 'B01';
    if(id===this.pose) return;
    this.pose=id;
    const f=atlas.sprites.get(id) ?? atlas.sprites.get('B01')!;
    const r=atlas.slots.get(f.source)!;
    const pos=this.geometry.getAttribute('position'), uv=this.geometry.getAttribute('uv');
    for(let i=0;i<rows.length;i++) {
      const t=rows[i], adjust=(f.head-1)*weights[i];
      const y=f.y+f.h*t+(t-.13)*f.h*adjust;
      for(let side=0;side<2;side++) {
        const x=f.x+side*f.w, k=i*2+side;
        pos.setXYZ(k,x*(1+adjust)*unit,-y*unit,0);
        const u=f.mirror?1-side:side;
        uv.setXY(k,(r.x+.5+u*(r.w-1))/atlas.width,1-(r.y+.5+t*(r.h-1))/atlas.height);
      }
    }
    pos.needsUpdate=uv.needsUpdate=true;
  }
}
