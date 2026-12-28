import * as THREE from 'three';

/** Uniforms shared by every material in the city. */
export const ARCS = 24, ARC = 14;
export const U = {
  /** The street ahead, as short arcs: where each starts (right, forward), which way it points, and how it curves. This frame's and last frame's. */
  uGrade:{value:0}, uGradeP:{value:0},
  uPath: { value: Array.from({ length: ARCS }, () => new THREE.Vector4()) }, uPathP: { value: Array.from({ length: ARCS }, () => new THREE.Vector4()) }, uDip: { value: 0 }, uDipP: { value: 0 },
  uCamZ: { value: 0 }, uCamZP: { value: 0 },
  uWind: { value: 0 }, uWindP: { value: 0 },
  uTime: { value: 0 }, uFrame: { value: 0 },
  uMirror: { value: 1 },
  uLamp: { value: new THREE.Color(1, 0.62, 0.3) },
  uNeonA: { value: new THREE.Color(1, 0.1, 0.5) },
  uNeonB: { value: new THREE.Color(0.1, 0.5, 1) },
  uWet: { value: 0.5 },
  uRain: { value: 0 }, uReflection: { value: 0 },
  /** 0 is night, 1 is day. */
  uDay: { value: 0 },
  /** 0 is the cinematic look, 1 the watercolour. */
  uStreet: { value: 0 },
  uPaint: { value: 0 },
  /** Where the runner and camera are, so scenery between them can melt away. */
  uRun: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3(0, 0, -1e6) },
  uSkyC: { value: new THREE.Color() },
  uFogC: { value: new THREE.Color() }, uDens: { value: 0.004 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  /** This frame's and last frame's camera, without the anti-aliasing jitter: every surface reports its own motion. */
  uVP: { value: new THREE.Matrix4() }, uVPp: { value: new THREE.Matrix4() }, uBonesP: { value: null as THREE.Texture | null },
  tSurf: { value: null as THREE.Texture | null }, tRelief: { value: null as THREE.Texture | null }, tRefl: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) }, uHasRefl: { value: 1 },
};

export const NOISE = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }
`;

/** The street is straight in the simulation; it follows the real route's turns on the way to the screen. */
export const BEND = /* glsl */ `
uniform vec4 uPath[${ARCS}], uPathP[${ARCS}]; uniform float uCamZ, uCamZP, uDip, uDipP, uGrade, uGradeP; uniform mat4 uVP, uVPp;
float turned=0.; // which way the street points at the last vertex bent
${(['bend', 'bendP'] as const).map((f) => { const P = f === 'bend' ? '' : 'P'; return `vec3 ${f}(vec3 w){ float d=uCamZ${P}-w.z-6.; ${P ? '' : 'turned=0.; '}if(d<=0.) return w; int i=min(int(d/${ARC}.),${ARCS - 1}); float u=d-float(i)*${ARC}.; vec4 p=uPath${P}[i]; float a=p.z+p.w*u*.5, h=p.z+p.w*u; ${P ? '' : 'turned=h; '}return vec3(p.x+sin(a)*u+cos(h)*w.x, w.y+uDip${P}*d*d+uGrade${P}*d/(1.+d*.006), uCamZ${P}-6.-p.y-cos(a)*u+sin(h)*w.x); }`; }).join('\n')}
layout(location=15) in vec3 aVel; varying vec3 vNow, vWas;
void motion(vec3 bent, vec3 before){ vNow=(uVP*vec4(bent,1.)).xyw; vWas=(uVPp*vec4(bendP(before),1.)).xyw; }
`;
/** Second output of every shader: how far this pixel moved across the screen since the last frame. */
export const MOTION_OUT = /* glsl */ `
layout(location=1) out highp vec4 gMotion; varying vec3 vNow, vWas;
vec2 motionUv(){ return (vNow.xy/vNow.z-vWas.xy/vWas.z)*.5; }
`;

/** Height fog with coloured extinction: blue scatters first, and haze glows towards the light. */
export const AIR = /* glsl */ `
uniform vec3 uFogC,uSunDir,uEye,uNeonA,uNeonB; uniform float uDens,uDay;
vec3 air(vec3 c, vec3 p, float reach){
  vec3 v=p-cameraPosition; float d=length(v)*reach; vec3 dir=normalize(v);
  float h=mix(30.,85.,uDay), y0=max(cameraPosition.y,0.), dy=p.y-y0; float k=abs(dy)>.5?(exp(-y0/h)-exp(-max(p.y,0.)/h))*h/dy:exp(-y0/h);
  float od=pow(uDens*d,1.45)*clamp(k,0.,1.); vec3 ext=exp(-od*mix(vec3(1.),vec3(.78,1.,1.30),uDay));
  float mu=max(dot(dir,uSunDir),0.); vec3 glow=uFogC*(1.+.25*pow(mu,3.)*uDay)+mix(uNeonA,uNeonB,.5)*.02*(1.-uDay)*exp(-max(p.y,0.)*.10);
  return c*ext+glow*(1.-ext);
}`;

/** Shadow is never black in a watercolour: it is the same paint with cool blue-violet washed over it. */
const SHADE = 'vec3 shadeTint=mix(vec3(.58,.66,.93),vec3(.74,.80,.92),uRain);';

/** Street lamps and neon, evaluated in the shader so there can be any number of them. */
export const CITY_LIGHT = /* glsl */ `
uniform vec3 uLamp; uniform float uTime;
vec3 neonAt(float z, float s){ return mix(uNeonA,uNeonB,.5+.5*sin(z*.13+s*1.9)); }
vec3 lampAt(vec3 p,int i,float s){ return vec3(s*3.9,6.6,(floor(p.z/20.)+.5+float(i))*20.)-p; }
vec3 cityDiffuse(vec3 p, vec3 n){
  vec3 acc=vec3(0.); if(uDay>.995) return acc;
  for(int i=-1;i<=1;i++) for(int k=0;k<2;k++){ vec3 l=lampAt(p,i,k==0?-1.:1.); float d2=dot(l,l), w=max(1.-l.z*l.z/900.,0.); acc+=uLamp*w*w*(max(dot(n,l)/sqrt(d2),0.)*.90+.10)*26./(d2+4.); }
  for(int k=0;k<2;k++){ float s=k==0?-1.:1.; vec2 l=vec2(s*6.6-p.x,3.6-p.y); float d2=dot(l,l); acc+=neonAt(p.z,s)*(max(dot(n.xy,l)/sqrt(d2),0.)*.85+.15)*5.2/(d2+7.); }
  return mix(vec3(dot(acc,vec3(.3,.6,.1))),acc,.8)*(1.-uDay);
}`;

const SHADOW_PARS = THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', 'interleavedGradientNoise( gl_FragCoord.xy + 5.588238 * uFrame )');

const ROAD_SURFACE = /* glsl */ `
  // asphalt: a scanned surface at two scales, worn paint, tar patches, tyre polish and standing water
  vec2 p=vW.xz; float fd=length(vViewPosition), near=exp(-fd*.05);
  vec4 s1=texture(tSurf,vec3(p*.42,2.)), s2=texture(tSurf,vec3(p.yx*.11+.3,2.));
  float big=fbm(p*vec2(.32,.14));
  vec3 alb=vec3(.150,.146,.141)*(.55+.9*s1.a)*(.72+.56*s2.a)*(.82+.36*big);
  float tar=smoothstep(.62,.64,fbm(p*vec2(.9,.22)+40.)); alb*=1.-.38*tar;
  float tyre=exp(-pow((abs(mod(p.x+1.2,2.4)-1.2)-.62)*4.5,2.)); alb*=1.-.16*tyre;
  float rough=.93-.14*tyre-.12*tar-.10*(1.-s1.b);
  float aw=fwidth(p.x)*1.1, chip=smoothstep(.12,.34,s1.a+.25*(vn(p*5.)-.5));
  float dash=smoothstep(.075+aw,.055,min(abs(p.x-1.2),abs(p.x+1.2)))*step(fract(p.y/8.),.45);
  float edge=smoothstep(.05+aw,.03,min(abs(abs(p.x)-3.98),abs(abs(p.x)-4.16)));
  float zeb=step(mod(-p.y,400.),4.)*step(.5,fract(p.x*.8));
  if(vStreet.x<0.){
    // Continuous 2.4 m lane centres through each taper. Crossings take
    // precedence over lane dividers. Keep the right cycle strip on Raja Laut.
    float kerb=min(p.x-vStreet.x,vStreet.y-p.x);
    float junction=1.-smoothstep(6.,7.,vStreet.w);
    float split=abs(mod(p.x,2.4)-1.2);
    zeb=(1.-smoothstep(1.8,2.15,vStreet.z))*step(.5,fract(p.x*.8));
    dash=(1.-smoothstep(.052,.078+aw,split))*step(fract(p.y/8.),.45)
        *smoothstep(.98,1.36,kerb)*(1.-junction)*step(2.35,vStreet.z);
    edge=(1.-smoothstep(.028,.054+aw,min(abs(kerb-.34),abs(kerb-.52))))*(1.-junction);
    float grid=min(abs(fract((p.x+p.y)*.29)-.5),abs(fract((p.x-p.y)*.29)-.5));
    edge=max(edge,junction*(1.-smoothstep(.016,.034+min(.03,aw*.2),grid)));
    float cycle=step(118.,-p.y)*step(-p.y,1300.)*step(vStreet.y-.76,p.x)*(1.-junction);
    alb=mix(alb,vec3(.035,.28,.42),cycle*.8);
  }
  alb=mix(alb,vec3(.66,.65,.61)*(.8+.3*s1.a),max(dash,zeb)*chip*.92); alb=mix(alb,vec3(.62,.40,.05)*(.8+.3*s1.a),edge*chip*.88); rough=mix(rough,.58,max(max(dash,zeb),edge)*chip);
  float pud=smoothstep(.67-uWet*.30,.71-uWet*.24,big+(s2.a-.5)*.16)*smoothstep(.05,.3,uWet);
  float film=uWet*.75; alb*=mix(1.,.52,max(film*.8,pud)); rough=mix(mix(rough,.30,film),.035,pud);
  vec2 bump=((s1.xy*2.-1.)*.55*near+(s2.xy*2.-1.)*.35)*(1.-pud)*(1.-.45*film);
  if(uRain>.01) for(int k=0;k<2;k++){ // rain rings
    vec2 q=p*(2.2+float(k)*1.3)+float(k)*7.3, i=floor(q), f=fract(q)-.5; float h=h21(i); vec2 o=(vec2(h,fract(h*17.))-.5)*.5; float t=fract(uTime*1.5+h*9.); vec2 d=f-o; float r=length(d); bump+=normalize(d+1e-4)*sin((r-t*.45)*48.)*smoothstep(.07,.0,abs(r-t*.45))*(1.-t)*uRain*near*.22; }
  diffuseColor.rgb=alb; roughnessFactor=rough; vec3 wn=normalize(vec3(bump.x,1.,bump.y)); vec3 cp=vec3(vW.x,0.,vW.z), gN=vec3(0.,1.,0.);
  normal=normalize((viewMatrix*vec4(round_(wn),0.)).xyz);
`;
const CITY_SURFACE = /* glsl */ `
  vec3 gN=transformNormalByInverseViewMatrix(normal,viewMatrix); gN.y*=uMirror;
  vec3 cp=vec3(vW.x,vW.y*uMirror,vW.z), wn=gN; float id=vMat.w, fd=length(vViewPosition);
  if(uMirror>0.&&uHasRefl>.5){ // the low tier keeps the light and drops the fine relief
    // relief and gloss of whatever is painted on the atlas
    vec4 rl=texture2D(tRelief,vMapUv); vec3 q0=dFdx(vW), q1=dFdy(vW); vec2 a0=dFdx(vMapUv), a1=dFdy(vMapUv);
    vec3 T=q0*a1.y-q1*a0.y, B=q1*a0.x-q0*a1.x; float tl=max(dot(T,T),dot(B,B)), fade=smoothstep(70.,12.,fd);
    float flat_=step(abs(a0.x)+abs(a1.x)+abs(a0.y)+abs(a1.y),1e-7);
    if(flat_<.5){ vec2 r2=(rl.xy*2.-1.)*fade; wn=normalize(wn+(T*r2.x+B*r2.y)*inversesqrt(max(tl,1e-12))*sign(dot(cross(T,B),gN)+1e-9)*.8); roughnessFactor*=rl.z;
      if(abs(gN.y)<.3&&roughnessFactor<.4&&abs(cp.x)>7.){ vec2 pane=floor(vec2(abs(gN.x)>.5?cp.z:cp.x,cp.y)/vec2(1.1,1.47)); float a=h21(pane), b2=h21(pane+31.7); wn=normalize(wn+(vec3(gN.z,0.,-gN.x)*(a-.5)+vec3(0.,b2-.5,0.))*.09*smoothstep(140.,30.,fd)); roughnessFactor=max(roughnessFactor,.09+.10*a); } } // no two panes hang quite straight
    // scanned micro-surface, projected along the main axis in the object's own space
    vec3 an=abs(vON); vec2 ou=an.x>an.y&&an.x>an.z?vO.zy:an.y>an.z?vO.xz:vO.xy; vec3 oT=an.x>an.y&&an.x>an.z?vec3(0.,0.,1.):vec3(1.,0.,0.), oB=an.y>an.x&&an.y>an.z?vec3(0.,0.,1.):vec3(0.,1.,0.);
    float sc=id>5.5?.8:id>4.5?7.:id>3.5?.75:id>1.5?.5:.42; vec4 sf=texture(tSurf,vec3(ou*sc,max(id-1.,0.)));
    if(id>.5){ float k=smoothstep(60.,8.,fd), amt=id>4.5&&id<5.5?.35:.75; vec2 nn=(sf.xy*2.-1.)*k*amt; wn=normalize(wn+vRot*(oT*nn.x+oB*nn.y)); roughnessFactor=clamp(roughnessFactor*mix(1.,.55+.6*sf.z,k),.04,1.); diffuseColor.rgb*=mix(1.,.42+1.16*sf.a,k*(id>1.5&&id<2.5?.9:.55)); }
    // rain and puddle film on everything that faces up
    float film=uWet*smoothstep(.35,.95,gN.y)*step(.5,id)*(id<4.5?1.:.3); roughnessFactor=mix(roughnessFactor,.16,film*.8); diffuseColor.rgb*=1.-.35*film;
    float dirt=(1.-smoothstep(.0,1.1,cp.y))*step(4.2,abs(cp.x))*step(.5,id)*step(id,4.5); diffuseColor.rgb*=1.-.28*dirt*(.5+vn(cp.xz*3.+cp.y*2.));
  }
  normal=normalize((viewMatrix*vec4(round_(wn),0.)).xyz);
`;

type Kind = 'lit' | 'runner' | 'flat' | 'road' | 'far';
/** Bends a built-in material, gives it real surfaces and city light, and makes it report its motion. `aMat` = roughness, metalness, glow, surface. */
export function cityMaterial<T extends THREE.Material>(m: T, kind: Kind = 'lit'): T {
  const lit = kind !== 'flat', road = kind === 'road';
  const windy = kind === 'lit';
  m.defines = { ...(m.defines ?? {}), ...(kind === 'runner' ? { RUNNER: 1 } : {}), ...(road ? { ROAD: 1 } : {}), ...(kind === 'far' ? { FAR: 1 } : {}) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${BEND}\nuniform float uMirror; varying vec3 vW; ${road ? 'attribute vec4 aStreet; varying vec4 vStreet;' : ''}\n${lit ? 'varying vec3 vO, vON; varying mat3 vRot; varying float vTurn;' : ''}${lit && !road ? 'attribute vec4 aMat; varying vec4 vMat;' : ''}
        ${windy ? `uniform float uWind,uWindP,uRain;
        vec3 breeze(vec3 p, float t) {
          float gust = 1. + .58*uRain;
          if(aMat.w <= -5.) {
            float q = 5.2*t + .54*p.z + 4.*p.x + .88*p.y;
            return (-5.-aMat.w)*gust*vec3(.055*sin(q),.094*sin(q+.8),.22*cos(q));
          }
          float q = 1.62*t + .42*p.z + .28*p.x;
          return (-3.-aMat.w)*gust*vec3(.22*sin(q)+.065*sin(2.4*q),.057*cos(1.7*q),.074*cos(q));
        }` : ''}
        #ifdef USE_SKINNING
          uniform highp sampler2D uBonesP;
          mat4 boneP(float i){ int s=textureSize(uBonesP,0).x, j=int(i)*4, x=j%s, y=j/s; return mat4(texelFetch(uBonesP,ivec2(x,y),0),texelFetch(uBonesP,ivec2(x+1,y),0),texelFetch(uBonesP,ivec2(x+2,y),0),texelFetch(uBonesP,ivec2(x+3,y),0)); }
        #endif`)
      .replace('#include <project_vertex>', /* glsl */ `
        vec4 wp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp=instanceMatrix*wp;
        #endif
        wp=modelMatrix*wp; vec3 was=wp.xyz-aVel;
        ${windy ? `if (aMat.w < -3.) {
          wp.xyz += breeze(wp.xyz,uWind);
          was += breeze(was,uWindP);
        }` : ''}
        vW=wp.xyz;
        ${road ? 'vStreet=aStreet;' : ''}
        #ifdef USE_SKINNING
          vec4 rest=vec4(position,1.); was=(boneP(skinIndex.x)*rest*skinWeight.x+boneP(skinIndex.y)*rest*skinWeight.y+boneP(skinIndex.z)*rest*skinWeight.z+boneP(skinIndex.w)*rest*skinWeight.w).xyz;
        #endif
        ${kind === 'far' ? 'vNow=(uVP*wp).xyw; vWas=(uVPp*vec4(was,1.)).xyw;' : 'wp.xyz=bend(wp.xyz); motion(wp.xyz,was);'}
        ${lit ? 'vO=position; vON=normal; vRot=mat3(modelMatrix); vTurn=turned;' : ''}${lit && !road ? 'vMat=aMat;' : ''}
        vec4 mvPosition=viewMatrix*wp;
        gl_Position=projectionMatrix*mvPosition;`)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#if defined( USE_ENVMAP ) || defined ( USE_SHADOWMAP )\n worldPosition.y*=uMirror;\n#endif');
    if (!lit) { s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${MOTION_OUT}`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngMotion=vec4(0.);'); return; }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${MOTION_OUT}\n${AIR}\n${CITY_LIGHT}\n${NOISE}\nprecision highp sampler2DArray; uniform float uMirror,uRain,uWet,uPaint,uStreet,uFrame,uHasRefl,uReflection; uniform vec3 uRun,uSkyC; uniform vec2 uRes; uniform sampler2D tRelief,tRefl; uniform sampler2DArray tSurf; varying vec3 vW,vO,vON; varying mat3 vRot; varying float vTurn; vec3 round_(vec3 n){ float c=cos(vTurn), s=sin(vTurn); return vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c); }\n${road ? 'varying vec4 vStreet;' : 'varying vec4 vMat;'}`)
      .replace('#include <shadowmap_pars_fragment>', SHADOW_PARS)
      .replace('#include <map_fragment>', road ? '' : /* glsl */ `
        if(uMirror>0.){ // whatever comes between the camera and the runner dissolves
          vec3 ab=uRun-uEye; float k=clamp(dot(vW-uEye,ab)/dot(ab,ab),0.,1.); float away=length(vW-uEye-ab*k), R=mix(1.15,.55,k);
          if(k<.86 && vW.z>uRun.z+.45 && away<R*mix(.70+.6*fract(52.98*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.0671,.00584)))),.75+.5*vn(gl_FragCoord.xy*.22),uPaint)) discard; }
        #include <map_fragment>
        { vec2 tx=fwidth(vMapUv)*2048.; if(vMat.w<-1.5 && vMat.w>-2.5){ diffuseColor.rgb/=max(diffuseColor.a,.2); diffuseColor.a*=1.+.35*max(log2(max(tx.x,tx.y)),0.); } } // leaves keep their cover far away`)
      .replace('#include <roughnessmap_fragment>', road ? 'float roughnessFactor=.9;' : 'float roughnessFactor=vMat.x;')
      .replace('#include <metalnessmap_fragment>', road ? 'float metalnessFactor=0.;' : 'float metalnessFactor=vMat.y;')
      .replace('#include <normal_fragment_maps>', road ? ROAD_SURFACE : kind === 'runner'
        ? 'vec3 gN=transformNormalByInverseViewMatrix(normal,viewMatrix); gN.y*=uMirror; vec3 cp=vec3(vW.x,vW.y*uMirror,vW.z), wn=gN; float id=vMat.w, fd=length(vViewPosition);'
        : CITY_SURFACE)
      .replace('#include <emissivemap_fragment>', road ? '' : /* glsl */ `
        #include <emissivemap_fragment>
        totalEmissiveRadiance*=mix(vec3(1.),vColor.rgb,.7);
        totalEmissiveRadiance+=diffuseColor.rgb*vMat.z*.62; totalEmissiveRadiance*=mix(mix(1.55,1.75,uPaint),.14,uDay);
        if(abs(vMat.z-13.)<.01) totalEmissiveRadiance*=.55+.45*sin(uTime*6.);`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('normalize( vViewPosition )', 'normalize( vViewPosition ); if( uMirror < 0. ) { vec3 wv = transformDirectionByInverseViewMatrix( geometryViewDir, viewMatrix ); wv.y = - wv.y; geometryViewDir = ( viewMatrix * vec4( wv, 0. ) ).xyz; }'))
      .replace('#include <lights_fragment_end>', /* glsl */ `
        #include <lights_fragment_end>
        if(uDay<.995){ // the same GGX the sun uses, for the four nearest street lamps
          reflectedLight.directDiffuse+=cityDiffuse(cp,wn)*material.diffuseContribution;
          if(uMirror>0.&&uHasRefl>.5) for(int i=-1;i<=0;i++) for(int k=0;k<2;k++){ vec3 l=lampAt(cp+vec3(0.,0.,10.),i,k==0?-1.:1.)+vec3(0.,0.,10.); float d2=dot(l,l); vec3 L=(viewMatrix*vec4(round_(l*inversesqrt(d2)),0.)).xyz; float w=max(1.-l.z*l.z/400.,0.), nl=saturate(dot(normal,L))*w*w; if(nl>0.) reflectedLight.directSpecular+=uLamp*(1.-uDay)*nl*47./(d2+4.)*min(BRDF_GGX(L,geometryViewDir,normal,material),vec3(12.)); }
        }
        ${road ? `
        if(uMirror>0.){ // planar reflection, blurred by roughness and weighted by Fresnel
          float ndv=max(dot(normal,geometryViewDir),.001); vec4 r4=roughnessFactor*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a4=min(r4.x*r4.x,exp2(-9.28*ndv))*r4.x+r4.y; vec2 ab2=vec2(-1.04,1.04)*a4+r4.zw; float F=.04*ab2.x+ab2.y;
          vec3 rr=uSkyC*.8;
          if(uReflection>0.){ float lod=clamp(roughnessFactor*7.5,0.,5.); vec2 uv=gl_FragCoord.xy/uRes+wn.xz*vec2(.32,.16)/(1.+fd*.03); float st=roughnessFactor*.10/(1.+fd*.03); vec3 sceneRefl=vec3(0.); for(int i=-1;i<=1;i++) sceneRefl+=min(textureLod(tRefl,uv+vec2(0.,float(i)*st),lod).rgb,vec3(14.))*(i==0?.5:.25); rr=mix(rr,sceneRefl,uReflection); }
          reflectedLight.indirectSpecular=rr*F*mix(1.,.72,roughnessFactor); }` : id2(kind)}`)
      .replace('#include <aomap_fragment>', /* glsl */ `
        // buildings hide part of the sky from the street: open at the top, half closed at the kerb
        float open_=${kind === 'far' ? '1.' : 'mix(mix(.52,1.,smoothstep(0.,26.,cp.y)),.78,smoothstep(.4,1.,gN.y)*step(abs(cp.x),5.))'};
        float wall=step(3.,abs(cp.x))*step(abs(gN.y),.7), kerb=smoothstep(8.4,7.2,abs(cp.x)); float ao=mix(1.,mix(.45,1.,smoothstep(-.1,1.7,cp.y)),wall)*(cp.y<.4?mix(.5,1.,kerb):1.);
        reflectedLight.indirectDiffuse*=open_*ao*mix(vec3(1.),vec3(1.30,1.02,.76),uDay*(1.-uRain)*(1.-.35*step(26.,cp.y))); reflectedLight.directDiffuse*=mix(1.,ao,.35); ${road ? '' : `vec3 Rw=reflect(normalize(vW-cameraPosition)*vec3(1.,uMirror,1.),wn); float sees=${kind === 'far' ? '1.' : 'smoothstep(-.05,.55,Rw.y+max(cp.y-22.,0.)/110.)'}; // a level reflection meets the building opposite, not the sky
        reflectedLight.indirectSpecular*=mix(.26,1.,max(sees,smoothstep(.45,.9,roughnessFactor)))*mix(1.,ao,.7);`}`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        if(uPaint>.5){ // the watercolour look: the same scene, in flat washes
          vec3 alb2=${road ? 'mix(vec3(.37,.355,.365),vec3(.54,.51,.465),smoothstep(.25,.7,fbm(p*vec2(1.5,.7))))*(.86+.28*big)' : 'diffuseColor.rgb'}; ${road ? 'alb2=mix(alb2,vec3(.93,.90,.82),max(dash,zeb)*.9); alb2=mix(alb2,vec3(.86,.62,.16),edge*.85);' : ''}
          vec2 wp2=abs(gN.x)>.6?cp.zy:abs(gN.y)>.6?cp.xz:cp.xy; float wash=fbm(wp2*.55+7.); alb2*=.93+.22*wash; alb2=pow(alb2,vec3(.86)); float key=0.;
          #if NUM_DIR_LIGHTS > 0
            key=dot(reflectedLight.directDiffuse,vec3(1.))/max(dot(material.diffuseContribution*directionalLights[0].color,vec3(1.))*RECIPROCAL_PI,1e-4);
          #endif
          float lt=smoothstep(.10,.30,key+(wash-.5)*.16)*.82+.18*smoothstep(.45,.9,key); lt=mix(lt,.62+.2*gN.y,uRain); ${SHADE} float up=.5+.5*gN.y;
          vec3 pday=alb2*mix(shadeTint*(.92+.34*up),vec3(1.34,1.25,1.06),lt), lamp=cityDiffuse(cp,gN), pn=alb2*(vec3(.17,.225,.44)*(.7+.6*up)+lamp*${road ? '.25' : '.5'});
          outgoingLight=mix(pn,pday,uDay)*mix(vec3(.62,.66,.86),vec3(1.),ao)+totalEmissiveRadiance;
          ${road ? 'if(uReflection>0.) outgoingLight=mix(outgoingLight,min(textureLod(tRefl,gl_FragCoord.xy/uRes+wn.xz*vec2(.25,.12),1.).rgb,vec3(2.)),uReflection*clamp((.1+.9*pow(1.-max(dot(normal,geometryViewDir),0.),3.))*mix(uWet*.42,1.05,pud),0.,.8));' : ''}
        }
        #ifdef ROAD
        if (uStreet>.5) {
          // Broken pools of warm light and cool tree shadows in street coordinates.
          // Stable even on devices that disable the directional shadow map.
          float verge = vStreet.x<0. ? 1.-smoothstep(.1,2.4,min(p.x-vStreet.x,vStreet.y-p.x)) : smoothstep(2.2,4.45,abs(p.x));
          float leaf = vn(p*vec2(2.8,3.5)+big*4.)*.28 + big*.72;
          float shade = smoothstep(.48,.56,leaf+.09*verge);
          vec3 asphalt = mix(vec3(.54,.50,.61),vec3(.24,.31,.49),shade);
          float paint = max(max(zeb,dash),edge);
          outgoingLight *= mix(mix(vec3(.84,.89,1.04),asphalt,uDay*(1.-.56*uRain)),vec3(.94),paint);
          outgoingLight *= 1.-verge*.25;
          outgoingLight += vec3(.055,.026,.006)*uDay*(1.-shade)*(1.-verge);
        }
        #else
        if (uStreet>.5) {
          if (vMat.w < -2.5) {
            // Retain the painted midtones under the sun and in lit shop windows.
            vec3 ink = diffuseColor.rgb * mix(vec3(.33,.39,.61),vec3(.78,.74,.68),uDay);
            outgoingLight = mix(ink + totalEmissiveRadiance*.55, outgoingLight,.16);
          } else {
            outgoingLight *= mix(vec3(.9,.91,1.02),vec3(.68,.74,.85),uDay);
            if (vMat.w < -1.5) outgoingLight *= vec3(.73,1.15,.87);
          }
        }
        #endif
        #ifdef RUNNER
        if(uStreet>.5){
            float keyLight=dot(normal,normalize(vec3(-.52,.74,.55)));
            float lit=.68*smoothstep(-.06,.06,keyLight)+.32*smoothstep(.63,.72,keyLight);
            vec3 jersey=diffuseColor.rgb*mix(vec3(.26,.28,.45),vec3(1.06,1.,.94),lit);
            if(vMat.w>.5) jersey=diffuseColor.rgb*mix(.58,.99,lit);
            float rim=1.-smoothstep(.04,.26,abs(dot(normal,geometryViewDir)));
            outgoingLight=mix(outgoingLight,jersey*mix(.48,1.,uDay),.90)*(1.-.8*rim);
        }
        #endif
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `gl_FragColor.rgb=air(gl_FragColor.rgb,cp,${kind === 'far' ? '.42' : '1.'}); gMotion=vec4(motionUv()${road ? '*mix(1.,.35,pud)' : ''},0.,1.);`);
  };
  m.customProgramCacheKey = () => 'city-' + kind;
  return m;
}
/** Light through leaves, and the red glow at the edge of light on skin. */
const id2 = (kind: Kind) => kind === 'far' ? '' : /* glsl */ `
        #if NUM_DIR_LIGHTS > 0
          if(id<-.5 && uMirror>0.){ vec3 sl=directionalLights[0].direction; float ndl=dot(normal,sl); vec3 sun=directionalLights[0].color*RECIPROCAL_PI;
            if(id<-1.5) reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.75,1.,.25)*sun*max(-ndl,0.)*.35; else reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.42,.12,.06)*sun*smoothstep(-.35,.1,ndl)*smoothstep(.45,.0,ndl)*.35; }
        #endif`;
