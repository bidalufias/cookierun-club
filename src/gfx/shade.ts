import * as THREE from 'three';

/** Uniforms shared by every material in the city. */
export const U = {
  uBend: { value: new THREE.Vector2() },
  uCamZ: { value: 0 },
  uTime: { value: 0 },
  uMirror: { value: 1 },
  uLamp: { value: new THREE.Color(1, 0.62, 0.3) },
  uNeonA: { value: new THREE.Color(1, 0.1, 0.5) },
  uNeonB: { value: new THREE.Color(0.1, 0.5, 1) },
  uWet: { value: 0.5 },
  uRain: { value: 0 },
  /** 0 is night, 1 is day. */
  uDay: { value: 0 },
};

/** The street is straight in the simulation; it only curves on the way to the screen. */
export const BEND = /* glsl */ `
uniform vec2 uBend; uniform float uCamZ;
vec3 bend(vec3 w){ float d=max(0., uCamZ - w.z - 6.); d*=d; w.x+=uBend.x*d; w.y+=uBend.y*d; return w; }
`;

/** Unlimited street lamps and neon spill, computed analytically instead of with real lights. */
export const CITY_LIGHT = /* glsl */ `
uniform vec3 uLamp, uNeonA, uNeonB; uniform float uTime, uDay;
vec3 neonAt(float z, float s){ return mix(uNeonA,uNeonB,.5+.5*sin(z*.13+s*1.9)); }
vec3 cityDiffuse(vec3 p, vec3 n){
  vec3 acc=vec3(0.); if(uDay>.995) return acc;
  float c=floor(p.z/20.);
  for(int i=-1;i<=1;i++) for(int k=0;k<2;k++){
    float s=k==0?-1.:1.;
    vec3 l=vec3(s*3.9,6.6,(c+.5+float(i))*20.)-p;
    float d2=dot(l,l);
    acc+=uLamp*(max(dot(n,l)/sqrt(d2),0.)*.88+.12)*15./(d2+6.);
  }
  for(int k=0;k<2;k++){
    float s=k==0?-1.:1.;
    vec2 l=vec2(s*6.6-p.x,3.6-p.y);
    float d2=dot(l,l);
    acc+=neonAt(p.z,s)*(max(dot(n.xy,l)/sqrt(d2),0.)*.85+.15)*3.4/(d2+7.);
  }
  return mix(vec3(dot(acc,vec3(.3,.6,.1))),acc,.66)*(1.-uDay);
}
vec3 citySpec(vec3 p, vec3 r, float gloss){
  vec3 acc=vec3(0.); if(uDay>.995) return acc;
  float c=floor(p.z/20.);
  float pw=mix(6.,160.,gloss*gloss);
  for(int i=-1;i<=1;i++) for(int k=0;k<2;k++){
    float s=k==0?-1.:1.;
    vec3 l=normalize(vec3(s*3.9,6.6,(c+.5+float(i))*20.)-p);
    acc+=uLamp*pow(max(dot(l,r),0.),pw);
  }
  // shopfront strips sliding across paintwork
  float band=smoothstep(.12,.0,abs(r.y-.16))*smoothstep(.2,.9,abs(r.x));
  float cell=step(.35,fract(sin(floor((p.z+r.z*9.)*.35)*91.7)*43.3));
  acc+=neonAt(p.z+r.z*9.,sign(r.x))*band*cell*1.4;
  return acc*gloss*.6*(1.-uDay);
}
`;

/** Bends a built-in material and lights it like the street. `aMat` = roughness, metalness, glow. */
export function cityMaterial<T extends THREE.Material>(m: T, lit = true): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${BEND}\nvarying vec3 vW;\n${lit ? 'attribute vec3 aMat; varying vec3 vMat;' : ''}`)
      .replace('#include <project_vertex>', /* glsl */ `
        vec4 wp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp=instanceMatrix*wp;
        #endif
        wp=modelMatrix*wp; vW=wp.xyz; wp.xyz=bend(wp.xyz);
        ${lit ? 'vMat=aMat;' : ''}
        vec4 mvPosition=viewMatrix*wp;
        gl_Position=projectionMatrix*mvPosition;`);
    if (!lit) return;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${CITY_LIGHT}\nuniform float uMirror; varying vec3 vW; varying vec3 vMat;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vMat.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        totalEmissiveRadiance*=mix(vec3(1.),vColor.rgb,.7);
        totalEmissiveRadiance+=diffuseColor.rgb*vMat.z*.62; totalEmissiveRadiance*=mix(1.,.17,uDay);`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 cn=inverseTransformDirection(normal,viewMatrix); cn.y*=uMirror;
        vec3 cp=vec3(vW.x,vW.y*uMirror,vW.z);
        vec3 cv=normalize(cp-vec3(cameraPosition.x,cameraPosition.y*uMirror,cameraPosition.z));
        outgoingLight+=diffuseColor.rgb*(1.-metalnessFactor*.6)*cityDiffuse(cp,cn);
        outgoingLight+=mix(vec3(.5),diffuseColor.rgb,metalnessFactor)*citySpec(cp,reflect(cv,cn),1.-roughnessFactor);
        // contact shading: walls and pavements darken where they meet
        float ao=mix(1.,mix(.5,1.,smoothstep(-.1,1.5,cp.y)),step(abs(cn.y),.7)*step(3.,abs(cp.x)));
        if(cp.y<.4) ao*=mix(.55,1.,smoothstep(8.4,7.1,abs(cp.x)));
        outgoingLight=(outgoingLight-totalEmissiveRadiance)*ao+totalEmissiveRadiance;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (lit ? 'city-lit' : 'city-flat');
  return m;
}
