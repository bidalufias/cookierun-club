import * as THREE from 'three';
import { cityMaterial, NOISE, U } from './shade';

// Apply light in runner space after sampling the selected cel. The same
// program lights the standalone viewer. Alpha still comes from the drawing.
export function runnerMaterial(review:boolean) {
  const m=new THREE.MeshBasicMaterial({alphaTest:review?.13:.46,side:THREE.DoubleSide,fog:false});
  if(!review) cityMaterial(m,'flat');
  const previous=m.onBeforeCompile;
  const canopy={value:0}, amount={value:1};
  m.onBeforeCompile=(shader,renderer)=>{
    previous.call(m,shader,renderer);
    Object.assign(shader.uniforms,{canopy,amount,day:U.uDay,rain:U.uRain,
      clock:U.uTime,where:U.uRun,lamp:U.uLamp});
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit=position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec3 vKit;
        uniform float canopy,amount,day,rain,clock;
        uniform vec3 where,lamp;
        ${NOISE}`)
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec2 p=vKit.xy;
        vec3 ink=diffuseColor.rgb;
        float lampDist=mod(where.z+.38*p.y,20.)-10.;
        float pool=exp(-.060*lampDist*lampDist);
        float shoulder=smoothstep(.9,1.82,p.y);
        float edge=smoothstep(.08,.42,abs(p.x));
        vec3 night=ink*(vec3(.73,.79,.99)+lamp*pool*(.43+.32*edge+.2*shoulder))
          +lamp*pool*edge*.078;
        vec2 q=vec2(p.x+where.x,.36*where.z+p.y*.77);
        float shade=canopy*(1.-rain)*smoothstep(.34,.72,.64*vn(q*1.7)+.36*vn(q*4.5));
        vec3 sun=ink*mix(vec3(1.10,1.05,1.),vec3(.69,.79,.95),shade);
        vec3 light=mix(night,sun,day);
        if(rain>.01){
          vec2 grid=p*vec2(37.,19.);
          grid.y+=clock*4.65;
          grid.x+=.18*grid.y;
          vec2 jitter=vec2(h21(floor(grid)+.73),h21(floor(grid)+7.5))*.38;
          float bead=step(.855,h21(floor(grid)))*(1.-smoothstep(.03,.32,length(fract(grid)-.31-jitter)));
          float spec=smoothstep(.48,.9,vn(8.*p+clock*.64))*(.5*edge+shoulder*.4);
          light=light*(1.-rain*.13)+rain*vec3(.68,.9,1.1)*(.44*bead+spec*.25);
        }
        diffuseColor.rgb=mix(ink,light,amount);`);
  };
  m.customProgramCacheKey=()=>review?'review-ink':'runner-ink';
  return {material:m,canopy,amount};
}
