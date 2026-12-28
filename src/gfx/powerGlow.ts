import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { U } from './shade';

type Powers = Pick<Sim,'rush'|'boost'|'magnet'|'helmet'|'over'>;
const colours = {
  helmet: new THREE.Color('#18cfff'),
  magnet: new THREE.Color('#bd54ff'),
  teh: new THREE.Color('#ff7b16'),
  rush: new THREE.Color('#ffdb22')
};

// Integrate the pulse from remaining game time. The last three seconds
// build continuously from 0.8 to 2.2 Hz, including after a suspended tea.
export function pulse(seconds:number) {
  const last=Math.max(0,3-seconds);
  const phase=(3-seconds)*.8+last*last*(.7/3);
  return 1+(.055+.042*last)*Math.sin(2*Math.PI*phase);
}

// One colour at a time. The HUD still shows all the active timers.
export function activeGlow(s:Powers) {
  if (s.over) return null;
  if (s.rush>0) return 'rush';
  if (s.boost>0) return 'teh';
  if (s.magnet>0) return 'magnet';
  return s.helmet ? 'helmet' : null;
}

// Build a small, padded opacity mask per unique drawing while loading the
// selected runner. One filtered sample per pixel, no blur pass during play.
export const glowGrid={width:64,height:72,columns:15,scale:.1,margin:8};
const {width,height,columns,scale,margin}=glowGrid;
type Region={x:number,y:number,w:number,h:number};
export function glowSheet(count:number) {
  const canvas=document.createElement('canvas');
  canvas.width=columns*width;
  canvas.height=Math.ceil(count/columns)*height;
  const ctx=canvas.getContext('2d')!, slots=new Map<string,Region>();
  ctx.shadowColor='#fff';
  ctx.shadowBlur=5.8;
  function draw(source:string,page:HTMLImageElement,f:{sx:number,sy:number,sw:number,sh:number,w:number,h:number}) {
    const x=slots.size%columns*width+margin+1, y=Math.floor(slots.size/columns)*height+margin+1;
    const w=f.w*scale,h=f.h*scale;
    ctx.drawImage(page,f.sx,f.sy,f.sw,f.sh,x,y,w,h);
    slots.set(source,{x:x/canvas.width,y:1-(y+h)/canvas.height,w:w/canvas.width,h:h/canvas.height});
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.minFilter=THREE.LinearFilter;
  texture.generateMipmaps=false;
  return {texture,slots,draw};
}

// Share the flat geometry and the frame registration of the opaque
// runner. Expand only the outer vertices and keep the glow behind the ink.
export function powerGlow(geometry:THREE.BufferGeometry,unit:number) {
  const uniforms = {
    sheet:{value:null as THREE.Texture|null},
    bounds:{value:new THREE.Vector4()},
    slot:{value:new THREE.Vector4()},
    tint:{value:new THREE.Color()},
    strength:{value:1}, day:U.uDay
  };
  const material=new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, depthFunc:THREE.LessDepth,
    vertexShader:`
      uniform vec4 bounds,slot;
      uniform sampler2D sheet;
      varying vec2 sampleUV;
      varying float aboveRoad;
      void main() {
        vec2 t=(uv-bounds.xy)/(bounds.zw-bounds.xy);
        vec2 edge=step(vec2(.9999),t)-step(t,vec2(.0001));
        vec2 raw=slot.xy+t*slot.zw+edge*${margin}.0/vec2(textureSize(sheet,0));
        sampleUV=raw;
        if(bounds.x>bounds.z) sampleUV.x=2.*slot.x+slot.z-raw.x;
        vec3 p=position;
        p.xy+=edge*${margin/scale*unit};
        // Bias only screen depth so the expanded halo never paints over the
        // crown, sleeves or shoes, even with an elevated chase camera.
        vec4 world=modelMatrix*vec4(p,1.);
        aboveRoad=world.y;
        gl_Position=projectionMatrix*(viewMatrix*world);
        gl_Position.z+=.004*gl_Position.w*smoothstep(.0,.78,aboveRoad);
      }`,
    fragmentShader:`
      layout(location=1) out highp vec4 gMotion;
      uniform sampler2D sheet;
      uniform vec3 tint;
      uniform float day,strength;
      varying vec2 sampleUV;
      varying float aboveRoad;
      void main() {
        float a=smoothstep(.012,.53,texture2D(sheet,sampleUV).a);
        a*=smoothstep(.0,.18,aboveRoad);
        gl_FragColor=vec4((tint+.085*a*a)*strength*(1.+.45*day),a);
        gMotion=vec4(0.,0.,0.,a);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.visible=false;
  mesh.frustumCulled=false;
  mesh.renderOrder=3;
  let slots:Map<string,Region>;
  function install(sheet:ReturnType<typeof glowSheet>) {
    uniforms.sheet.value?.dispose();
    uniforms.sheet.value=sheet.texture;
    slots=sheet.slots;
  }
  function frame(source:string) {
    const uv=geometry.getAttribute('uv'), last=uv.count-1;
    const a=uv.getX(0), b=uv.getX(last);
    uniforms.bounds.value.set(a,uv.getY(last),b,uv.getY(0));
    const r=slots.get(source)!;
    uniforms.slot.value.set(r.x,r.y,r.w,r.h);
  }
  function update(sim:Powers,scale=1) {
    const effect=activeGlow(sim);
    mesh.visible=effect!==null;
    if(!effect) return;
    uniforms.tint.value.copy(colours[effect]);
    const remaining=sim.rush || sim.boost || sim.magnet;
    const beat=remaining>0 ? pulse(remaining) : 1;
    uniforms.strength.value=(effect==='rush'?3.2:2.1)*(1+(beat-1)*scale);
  }
  return {mesh,frame,update,install};
}
