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
  /** Where the runner and camera are, so scenery between them can melt away. */
  uRun: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3(0, 0, -1e6) },
  uSkyC: { value: new THREE.Color() },
};

export const NOISE = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }
`;

/** The street is straight in the simulation; it only curves on the way to the screen. */
export const BEND = /* glsl */ `
uniform vec2 uBend; uniform float uCamZ;
vec3 bend(vec3 w){ float d=max(0., uCamZ - w.z - 6.); d*=d; w.x+=uBend.x*d; w.y+=uBend.y*d; return w; }
`;

/** Shadow is never black in a watercolour: it is the same paint with cool blue-violet washed over it. */
export const SHADE = 'vec3 shadeTint=mix(vec3(.58,.66,.93),vec3(.74,.80,.92),uRain);';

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
      .replace('#include <common>', `#include <common>\n${CITY_LIGHT}\n${NOISE}\nuniform float uMirror,uRain; uniform vec3 uRun,uEye,uSkyC; varying vec3 vW; varying vec3 vMat;`)
      .replace('#include <map_fragment>', /* glsl */ `
        if(uMirror>0.){ // whatever comes between the camera and the runner dissolves in brush dabs
          vec3 ab=uRun-uEye; float k=clamp(dot(vW-uEye,ab)/dot(ab,ab),0.,1.); float away=length(vW-uEye-ab*k), R=mix(1.15,.55,k);
          if(k<.86 && vW.z>uRun.z+.45 && away<R*(.75+.5*vn(gl_FragCoord.xy*.22))) discard; }
        #include <map_fragment>`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        totalEmissiveRadiance*=mix(vec3(1.),vColor.rgb,.7);
        totalEmissiveRadiance+=diffuseColor.rgb*vMat.z*.62; totalEmissiveRadiance*=mix(1.75,.14,uDay);`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 cn=inverseTransformDirection(normal,viewMatrix); cn.y*=uMirror;
        vec3 cp=vec3(vW.x,vW.y*uMirror,vW.z), alb=diffuseColor.rgb;
        // pigment: broad uneven washes that belong to the wall, not the screen
        vec2 wp2=abs(cn.x)>.6?cp.zy:abs(cn.y)>.6?cp.xz:cp.xy; float wash=fbm(wp2*.55+7.), dab=vn(wp2*vec2(3.1,2.3));
        alb*=.90+.22*wash+.06*dab; alb=pow(alb,vec3(.86)); alb=mix(alb,alb*alb*1.25,.22*smoothstep(.55,.35,wash));
        float key=0.;
        #if NUM_DIR_LIGHTS > 0
          key=dot(reflectedLight.directDiffuse,vec3(1.))/max(dot(diffuseColor.rgb*directionalLights[0].color,vec3(1.))*RECIPROCAL_PI,1e-4);
        #endif
        float lit=smoothstep(.10,.30,key+(wash-.5)*.16)*.82+.18*smoothstep(.45,.9,key); lit=mix(lit,.62+.2*cn.y,uRain);
        ${SHADE}
        float up=.5+.5*cn.y;
        vec3 day=alb*mix(shadeTint*(.92+.34*up),vec3(1.34,1.25,1.06),lit);
        vec3 lamp=cityDiffuse(cp,cn); float lv=dot(lamp,vec3(.34)); lamp*=mix(1.,(smoothstep(.12,.34,lv)*.55+smoothstep(.55,1.2,lv)*.75+.10)/max(lv,.08),.55);
        vec3 night=alb*(vec3(.17,.225,.44)*(.7+.6*up)+lamp*.80);
        vec3 pc=mix(night,day,uDay);
        // glass and paintwork pick up a flat stroke of sky
        float gl=smoothstep(.32,.04,vMat.x); vec3 cv=normalize(cp-vec3(cameraPosition.x,cameraPosition.y*uMirror,cameraPosition.z)), rr=reflect(cv,cn);
        pc=mix(pc,uSkyC*(.55+.5*smoothstep(.0,.5,rr.y)),gl*(.18+.5*pow(1.-abs(dot(cv,cn)),2.))*smoothstep(-.15,.25,rr.y+.12*sin(cp.z*1.7+cp.y*3.)));
        float ao=mix(1.,mix(.66,1.,smoothstep(-.1,1.6,cp.y)),step(abs(cn.y),.7)*step(3.,abs(cp.x)));
        if(cp.y<.4) ao*=mix(.72,1.,smoothstep(8.4,7.1,abs(cp.x)));
        outgoingLight=pc*mix(vec3(.62,.66,.86),vec3(1.),ao)+totalEmissiveRadiance;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (lit ? 'city-lit' : 'city-flat');
  return m;
}
