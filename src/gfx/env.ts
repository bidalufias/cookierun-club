import * as THREE from 'three';
import { BEND, CITY_LIGHT, U } from './shade';

const NOISE = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }
`;

/** Wet asphalt. The reflection is a real second render of the city, flipped at street level. */
export function makeRoad(refl: THREE.Texture) {
  const g = new THREE.PlaneGeometry(9, 300, 2, 150); g.rotateX(-Math.PI / 2); g.translate(0, 0, -138);
  const u = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...U, uSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, tRefl: { value: refl }, uRes: { value: new THREE.Vector2() }, uHasRefl: { value: 1 },
    uFog: { value: new THREE.Color() }, uDens: { value: 0.008 },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u, lights: true,
    vertexShader: `#include <common>
      #include <shadowmap_pars_vertex>
      ${BEND} varying vec3 vP; void main(){ vec4 worldPosition=modelMatrix*vec4(position,1.); vP=worldPosition.xyz;
        vec3 transformedNormal=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
        #include <shadowmap_vertex>
        gl_Position=projectionMatrix*viewMatrix*vec4(bend(vP),1.); }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      ${CITY_LIGHT} ${NOISE}
      uniform vec3 uSun,uAmb; uniform sampler2D tRefl; uniform vec2 uRes; uniform float uHasRefl,uWet,uRain,uDens; uniform vec3 uFog; varying vec3 vP;
      vec2 ripple(vec2 p){ // rain rings
        vec2 acc=vec2(0.);
        for(int k=0;k<2;k++){ vec2 q=p*(2.2+float(k)*1.3)+float(k)*7.3, i=floor(q), f=fract(q)-.5; float h=h21(i); vec2 o=(vec2(h,fract(h*17.))-.5)*.5; float t=fract(uTime*1.5+h*9.); vec2 d=f-o; float r=length(d); acc+=normalize(d+1e-4)*sin((r-t*.45)*48.)*smoothstep(.07,.0,abs(r-t*.45))*(1.-t); }
        return acc;
      }
      void main(){
        vec2 p=vP.xz; float dist=length(vP-cameraPosition), near=exp(-dist*.13);
        float big=fbm(p*vec2(.32,.14)), fine=vn(p*38.), mid=fbm(p*2.6);
        vec3 alb=mix(vec3(.030,.031,.035),vec3(.062,.060,.060),mid)*(1.+(fine-.5)*.7*near);
        alb*=1.-.3*smoothstep(.62,.66,fbm(p*vec2(.9,.22)+40.)); // tar patches
        float wear=smoothstep(.25,.7,fbm(p*5.));
        float aw=fwidth(p.x)*1.2;
        float dash=smoothstep(.075+aw,.055,min(abs(p.x-1.2),abs(p.x+1.2)))*step(fract(p.y/8.),.45);
        float edge=smoothstep(.05+aw,.03,min(abs(abs(p.x)-3.98),abs(abs(p.x)-4.16)));
        alb=mix(alb,vec3(.62),dash*wear*.85); alb=mix(alb,vec3(.62,.44,.05),edge*wear*.8);
        float zeb=step(mod(-p.y,400.),4.)*step(.5,fract(p.x*.8)); alb=mix(alb,vec3(.6),zeb*wear*.8);
        float pud=smoothstep(.62-uWet*.3,.72-uWet*.22,big+(mid-.5)*.12);
        vec3 n=vec3((mid-.5)*.05+(fine-.5)*.07*near,1.,(vn(p*36.+9.)-.5)*.07*near)*vec3(1.-pud*.93,1.,1.-pud*.93);
        vec2 rp=ripple(p)*uRain*near; n.xz+=rp*.16; n=normalize(n);
        vec3 v=normalize(cameraPosition-vP);
        float F=.05+.95*pow(1.-max(dot(n,v),0.),4.);
        float k=mix(.34+uWet*.3,1.,pud);
        vec3 r;
        if(uHasRefl>.5){
          vec2 uv=gl_FragCoord.xy/uRes+vec2(n.x*.34,n.z*.16)/(1.+dist*.03);
          float bl=mix(.05,.004,pud)/(1.+dist*.02); r=vec3(0.); float ws=0.;
          for(int i=-3;i<=3;i++){ float fi=float(i), w=exp(-fi*fi*.18); r+=min(texture2D(tRefl,uv+vec2((fine-.5)*bl*.25*near,fi*bl*.7)).rgb,vec3(7.))*w; ws+=w; } r/=ws;
        } else { float s=sign(p.x); r=neonAt(vP.z,s)*(.12+.5*smoothstep(.35,.7,vn(vec2(p.x*1.4,p.y*.06))))*smoothstep(0.,4.,abs(p.x))+uFog; }
        vec3 c=alb*(cityDiffuse(vec3(p.x,0.,p.y),vec3(0.,1.,0.))*(1.-pud*.6)+.35*uFog*(1.-uDay)+(1.+uDay*1.5)*(uSun*getShadowMask()+uAmb))+r*(F*1.25+.05)*k*mix(1.,mix(.28,.8,pud),uDay);
        float f=1.-exp(-uDens*uDens*dist*dist);
        gl_FragColor=vec4(mix(c,uFog,f),1.);
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true;
  return { mesh, u };
}

export function makeSky() {
  const u = { uTop: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uDay: U.uDay, uOver: { value: 0 }, uTime: U.uTime, uBolt: { value: 0 }, uYaw: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `${NOISE}
      uniform vec3 uTop,uHaze,uFog; uniform float uTime,uBolt,uYaw,uDay,uOver; varying vec3 vD;
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.);
        vec3 c=mix(uHaze,uTop,pow(smoothstep(0.,.62,y),.7)); c=mix(uFog,c,smoothstep(0.,.13,d.y));
        vec2 p=(d.xz/(y+.16))*1.1+vec2(uYaw,uTime*.012); float n=fbm(p), q=fbm(p*1.9+n*2.+4.);
        float den=n*.6+q*.5, cl=smoothstep(.42,.78,den); c+=uHaze*cl*.75*smoothstep(.04,.3,y)*(1.-y*.5)*(1.-uDay);
        if(uDay>.01){ // tropical cumulus, lit from behind the runner
          vec2 o=p+vec2(.10,.22); float dl=fbm(o)*.6+fbm(o*1.9+n*2.+4.)*.5, cov=smoothstep(mix(.50,.30,uOver),mix(.63,.55,uOver),den);
          float sh=clamp((den-dl)*3.4+.62,0.,1.); vec3 cc=mix(mix(vec3(.50,.56,.68),vec3(.30,.33,.39),uOver),mix(vec3(1.,.985,.95),vec3(.62,.65,.70),uOver),sh);
          c=mix(c,mix(uHaze,cc,smoothstep(.02,.34,y)),cov*uDay*smoothstep(.03,.2,y)); } c+=vec3(.75,.85,1.)*uBolt*(.12+cl*1.1);
        gl_FragColor=vec4(c,1.); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), m); mesh.frustumCulled = false; mesh.renderOrder = -10;
  return { mesh, u };
}

/** Rain streaks that wrap around the camera, stretched by running speed. */
export function makeRain(count = 1500) {
  const p: number[] = [], e: number[] = [];
  for (let i = 0; i < count; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); for (const k of [0, 1]) { p.push(x, y, z); e.push(k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.Float32BufferAttribute(e, 1));
  const u = { uTime: U.uTime, uRain: U.uRain, uSpd: { value: 0 }, uNeonA: U.uNeonA, uLamp: U.uLamp };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute float aEnd; uniform float uTime,uSpd; varying float vA; void main(){
      vec3 b=vec3(24.,14.,34.); vec3 q=position*b; q.y-=uTime*19.; q=mod(q-cameraPosition,b)-b*vec3(.5,.4,.92); q+=cameraPosition;
      vec3 vel=vec3(.6,-19.,uSpd); q+=vel*.022*aEnd; vA=(1.-aEnd)*.8+.1; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
    fragmentShader: 'uniform float uRain; uniform vec3 uLamp; varying float vA; void main(){ gl_FragColor=vec4(mix(vec3(.6,.7,.9),uLamp,.4)*.42,vA*uRain); }',
  });
  const mesh = new THREE.LineSegments(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5;
  return { mesh, u };
}

export const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uSpeed: { value: 0 }, uRush: { value: 0 }, uFlash: { value: new THREE.Color(0, 0, 0) },
    uRain: { value: 0 }, uDeath: { value: 0 }, uSlow: { value: 0 }, uAspect: { value: 1 }, uMul: { value: 1 }, uDay: { value: 0 }, uHurt: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime,uSpeed,uRush,uRain,uDeath,uSlow,uAspect,uMul,uDay,uHurt; uniform vec3 uFlash; varying vec2 vUv;
    ${NOISE}
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){
      vec2 uv=vUv, c=uv-vec2(.5,.52); float r2=dot(c*vec2(min(uAspect,1.3),1.),c*vec2(min(uAspect,1.3),1.));
      if(uRain>.01){ // drops running down the lens
        for(int k=0;k<2;k++){ float s=5.+float(k)*4.; vec2 g=vec2(uv.x*uAspect,uv.y+uTime*(.05+.05*float(k)))*s; vec2 i=floor(g),f=fract(g)-.5; float h=h21(i+float(k)*31.);
          vec2 o=(vec2(h,fract(h*31.7))-.5)*.6; float R=.05+.1*fract(h*7.1), a=step(.72,h)*uRain; float d=length((f-o)*vec2(1.,.8)); uv+=(f-o)*smoothstep(R,R*.3,d)*a*-.55; } }
      float amt=(.008+uSpeed*.05+uRush*.04+uDeath*.05)*smoothstep(.02,.42,r2)+uSlow*.015*r2;
      vec3 col=vec3(0.),w=vec3(0.); float j=h21(gl_FragCoord.xy+fract(uTime)*61.);
      for(int i=0;i<9;i++){ float t=(float(i)+j)/9.; vec3 s=max(1.-abs(t*2.-vec3(.45,1.,1.55))*1.1,0.)+.12; col+=min(texture2D(tDiffuse,uv-c*amt*(t*2.-.6)).rgb,vec3(24.))*s; w+=s; } col/=w;
      float a=atan(c.y,c.x); float ln=smoothstep(.80,1.,vn(vec2(a*26.,uTime*7.)))*smoothstep(.10,.42,r2); // speed lines
      col+=ln*(uSpeed*.10+uRush*.55)*mix(vec3(.8,.9,1.),vec3(1.,.72,.32),uRush)*mix(1.,.6,uDay);
      col=mix(col,col*vec3(1.22,1.02,.80)+vec3(.035,.014,0.)*r2*4.,uRush*.75);
      col=mix(col,dot(col,vec3(.3,.6,.1))*vec3(1.1,.55,.5),uDeath*.55);
      col=mix(col,vec3(dot(col,vec3(.3,.6,.1)))*vec3(1.5,.18,.12),uHurt*smoothstep(.02,.4,r2)*.85);
      col+=uFlash; col*=1.-smoothstep(.12,.62,r2)*mix(.62+uDeath*.3,.30+uDeath*.4,uDay); col*=uMul;
      col=aces(col*1.02); col=pow(col,vec3(1./2.2)); 
      col=mix(col,col*col*(3.-2.*col),.32); float l=dot(col,vec3(.3,.6,.1)); col=mix(vec3(l),col,1.14);
      col+=(h21(gl_FragCoord.xy+fract(uTime*3.)*97.)-.5)*.028;
      gl_FragColor=vec4(col,1.);
    }`,
};
