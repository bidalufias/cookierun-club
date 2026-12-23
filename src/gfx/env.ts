import * as THREE from 'three';
import { BEND, CITY_LIGHT, NOISE, SHADE, U } from './shade';

/** Wet asphalt. The reflection is a real second render of the city, flipped at street level. */
export function makeRoad(refl: THREE.Texture) {
  const g = new THREE.PlaneGeometry(9, 300, 2, 150); g.rotateX(-Math.PI / 2); g.translate(0, 0, -138);
  const u = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...U, tRefl: { value: refl }, uRes: { value: new THREE.Vector2() }, uHasRefl: { value: 1 },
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
      uniform sampler2D tRefl; uniform vec2 uRes; uniform float uHasRefl,uWet,uRain,uDens; uniform vec3 uFog,uSkyC; varying vec3 vP;
      vec2 ripple(vec2 p){ // rain rings
        vec2 acc=vec2(0.);
        for(int k=0;k<2;k++){ vec2 q=p*(2.2+float(k)*1.3)+float(k)*7.3, i=floor(q), f=fract(q)-.5; float h=h21(i); vec2 o=(vec2(h,fract(h*17.))-.5)*.5; float t=fract(uTime*1.5+h*9.); vec2 d=f-o; float r=length(d); acc+=normalize(d+1e-4)*sin((r-t*.45)*48.)*smoothstep(.07,.0,abs(r-t*.45))*(1.-t); }
        return acc;
      }
      void main(){
        vec2 p=vP.xz; float dist=length(vP-cameraPosition), near=exp(-dist*.07);
        float big=fbm(p*vec2(.32,.14)), mid=fbm(p*vec2(1.5,.7)), fine=vn(p*vec2(16.,7.));
        // three washes laid over each other, with the brush running along the street
        vec3 alb=mix(vec3(.37,.355,.365),vec3(.54,.51,.465),smoothstep(.25,.7,mid)); alb*=.86+.28*big; alb*=1.-.13*near*smoothstep(.55,.8,fine);
        alb*=1.-.16*smoothstep(.60,.63,fbm(p*vec2(.9,.22)+40.));
        float wear=smoothstep(.16,.42,fbm(p*4.)), aw=fwidth(p.x)*1.2, wob=(vn(vec2(p.x*3.,p.y*1.3))-.5)*.03;
        float dash=smoothstep(.085+aw,.06,min(abs(p.x-1.2+wob),abs(p.x+1.2+wob)))*step(fract(p.y/8.),.45);
        float edge=smoothstep(.05+aw,.03,min(abs(abs(p.x)-3.98),abs(abs(p.x)-4.16)));
        alb=mix(alb,vec3(.93,.90,.82),dash*wear*.92); alb=mix(alb,vec3(.86,.62,.16),edge*wear*.85);
        float zeb=step(mod(-p.y,400.),4.)*step(.5,fract(p.x*.8)); alb=mix(alb,vec3(.93,.90,.82),zeb*wear*.85);
        float pud=smoothstep(.66-uWet*.3,.71-uWet*.25,big+(mid-.5)*.12)*smoothstep(.05,.3,uWet);
        vec2 rp=ripple(p)*uRain*near; vec3 n=normalize(vec3((mid-.5)*.05+rp.x*.12,1.,(fine-.5)*.05+rp.y*.12));
        vec3 v=normalize(cameraPosition-vP); float F=.10+.90*pow(1.-max(dot(n,v),0.),3.);
        float sh=getShadowMask(); sh=smoothstep(.25,.75,sh+(mid-.5)*.3); sh=mix(sh,.7,uRain);
        ${SHADE}
        vec3 lamp=cityDiffuse(vec3(p.x,0.,p.y),vec3(0.,1.,0.));
        vec3 c=alb*mix(vec3(.13,.18,.38)+lamp*.42,mix(shadeTint*1.0,vec3(1.26,1.17,.99),sh),uDay); c*=1.-pud*mix(.45,.22,uDay);
        vec3 r=uSkyC*.8;
        if(uHasRefl>.5){ vec2 uv=gl_FragCoord.xy/uRes+vec2(n.x*.30,n.z*.14)/(1.+dist*.03); r=vec3(0.); float ws=0.;
          for(int i=-2;i<=2;i++){ float fi=float(i), w=exp(-fi*fi*.3); r+=min(texture2D(tRefl,uv+vec2((fine-.5)*.012*near,fi*.012/(1.+dist*.02))).rgb,vec3(2.2))*w; ws+=w; } r/=ws; }
        c=mix(c,r*mix(1.,.94,uDay),clamp(F*mix(uWet*.42,1.05,pud),0.,.82));
        c+=vec3(.8)*smoothstep(.5,1.,length(rp))*.14*uRain; // white flecks where rain lands
        float f=1.-exp(-uDens*uDens*dist*dist);
        gl_FragColor=vec4(mix(c,uFog,f),1.);
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true;
  return { mesh, u };
}

/** A hand-painted sky: towering cumulus by day, a deep blue one full of stars by night. */
export function makeSky() {
  const u = { uTop: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uDay: U.uDay, uOver: { value: 0 }, uTime: U.uTime, uBolt: { value: 0 }, uYaw: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `${NOISE}
      uniform vec3 uTop,uHaze,uFog; uniform float uTime,uBolt,uYaw,uDay,uOver; varying vec3 vD;
      // round puffs. returns how far inside the nearest puff we are, and which way is up on it
      vec2 puff(vec2 p){ vec2 i=floor(p),f=fract(p); float b=9.; vec2 o=vec2(0.); float ws=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); float h=h21(i+g); vec2 d=g+vec2(h,fract(h*37.))*.8+.1-f; float l=dot(d,d), w=exp(-l*7.); b=min(b,l); o+=d*w; ws+=w; } return vec2(1.-sqrt(b),-o.y/ws); }
      vec3 bank(vec3 c,vec2 q,float base,float tall,float s,vec3 hi,vec3 lo,float soft){
        float top=base+tall*pow(vn(vec2(q.x*1.35+s,s)),1.8)*1.5+tall*.22*vn(vec2(q.x*5.+s,3.));
        vec2 a=puff(q*7.+s), b=puff(q*17.+s*2.); float body=top-q.y+(a.x-.45)*.11*soft+(b.x-.45)*.045*soft;
        float in_=smoothstep(0.,.014,body); if(in_<.002) return c;
        float l=.52+a.y*.62+b.y*.34+(q.y-base)/max(tall,.05)*.34-smoothstep(.0,.30,body)*.22+(fbm(q*9.)-.5)*.5;
        vec3 w=mix(lo,hi,smoothstep(.30,.42,l)*.55+smoothstep(.52,.66,l)*.45); w=mix(mix(uFog,w,.55),w,smoothstep(-.02,.20,q.y)); return mix(c,w,in_); }
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.);
        float w=(fbm(d.xy*vec2(3.,7.)+2.)-.5)*.16; vec3 c=mix(uHaze,uTop,smoothstep(0.,.78,y+w)); c=mix(uFog,c,smoothstep(0.,.10,d.y));
        vec2 q=vec2(atan(d.x,-d.z)+uYaw+uTime*.0012,asin(clamp(d.y,-1.,1.)));
        vec2 p=(d.xz/(y+.16))*1.1+vec2(uYaw,uTime*.01); float cir=smoothstep(.50,.78,fbm(p*vec2(.7,1.7)))*smoothstep(.12,.4,y);
        vec3 hi=mix(uTop*1.5+vec3(.05,.07,.14),vec3(1.0,.985,.945),uDay), lo=mix(uTop*.9+uHaze*.32,mix(uHaze,vec3(.56,.66,.86),.72),uDay);
        hi=mix(hi,mix(vec3(.10,.12,.19),vec3(.74,.77,.81),uDay),uOver); lo=mix(lo,mix(vec3(.05,.06,.11),vec3(.43,.48,.57),uDay),uOver);
        if(uDay<.98 && y>.03){ vec2 g=q*46.; vec2 i=floor(g),f=fract(g)-.5; float h=h21(i); vec2 o=(vec2(h,fract(h*53.))-.5)*.7; float st=smoothstep(.09+.10*fract(h*9.),.0,length(f-o))*step(.78,h)*(.65+.35*sin(uTime*2.+h*60.)); c+=vec3(1.,.95,.8)*st*(1.-uDay)*(1.-uOver)*smoothstep(.1,.4,y); }
        c=mix(c,hi,cir*mix(.10,.45,uDay)*(1.-uOver*.5));
        c=bank(c,q,.09+uOver*.5,.50,3.7,hi,lo,1.); c=bank(c,q*vec2(1.25,1.)+vec2(1.9,0.),.075+uOver*.2,.30,11.3,mix(hi,uHaze,.12),mix(lo,uHaze,.25),.8);
        c+=vec3(.75,.85,1.)*uBolt*.4;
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

/** Turns the rendered street into a watercolour: brush dabs, pencil line, pooled pigment and paper. */
export const PaintShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uBrush: { value: 1 }, uTime: { value: 0 }, uSpeed: { value: 0 }, uRush: { value: 0 }, uFlash: { value: new THREE.Color(0, 0, 0) },
    uRain: { value: 0 }, uDeath: { value: 0 }, uSlow: { value: 0 }, uAspect: { value: 1 }, uDay: { value: 0 }, uHurt: { value: 0 },
    /** How far up the page the bottom is left as bare paper, for menus. */ uPage: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse,tDepth; uniform vec2 uRes; uniform float uPx,uBrush,uTime,uSpeed,uRush,uRain,uDeath,uSlow,uAspect,uDay,uHurt,uPage; uniform vec3 uFlash; varying vec2 vUv;
    ${NOISE}
    const vec3 L=vec3(.3,.59,.11);
    vec3 tap(vec2 u){ return min(texture2D(tDiffuse,u).rgb,vec3(1.6)); }
    float iz(vec2 u){ return max(1.-texture2D(tDepth,u).r*NF,1e-6); }
    vec3 brush(vec2 uv,vec2 s){ // the calmest of four neighbourhoods wins, which reads as flat dabs with crisp edges
      vec3 c[25]; for(int y=0;y<5;y++) for(int x=0;x<5;x++) c[y*5+x]=tap(uv+vec2(float(x-2),float(y-2))*s);
      vec3 best=c[12]; float bv=1e9;
      for(int k=0;k<4;k++){ int ox=(k==1||k==3)?2:0, oy=k>1?2:0; vec3 m=vec3(0.); float q=0.; for(int y=0;y<3;y++) for(int x=0;x<3;x++){ vec3 a=c[(y+oy)*5+x+ox]; m+=a; float l=dot(a,L); q+=l*l; } m/=9.; float l=dot(m,L), v=q/9.-l*l; if(v<bv){ bv=v; best=m; } }
      return best; }
    void main(){
      vec2 px=uPx/uRes, sp=vUv*uRes/uPx; // sp is in CSS pixels, so the paper looks the same on every screen
      float beat=floor(uTime*5.); vec2 wob=vec2(vn(sp*.045+beat*3.1),vn(sp*.045+40.+beat*1.7))-.5; vec2 uv=vUv+wob*px*2.2;
      vec2 c0=vUv-vec2(.5,.52); float r2=dot(c0*vec2(min(uAspect,1.3),1.),c0*vec2(min(uAspect,1.3),1.));
      float pull=(uSpeed*.012+uRush*.02+uSlow*.01)*smoothstep(.05,.4,r2); if(pull>0.) uv-=c0*pull*(vn(vec2(atan(c0.y,c0.x)*24.,beat))-.2);
      vec3 col=uBrush>.5?brush(uv,px*1.1):tap(uv);
      vec3 blur=textureLod(tDiffuse,uv,3.+log2(max(uPx,1.))).rgb, halo=textureLod(tDiffuse,uv,5.+log2(max(uPx,1.))).rgb;
      col*=1.-clamp((dot(min(blur,vec3(1.)),L)-dot(col,L))*.9,0.,.20); // pigment pools along the dark side of an edge
      col+=max(blur-.95,0.)*.10+min(max(halo-.55,0.),vec3(1.))*mix(.75,.06,uDay);
      // pencil: a flat surface has no second derivative in 1/z, so only real edges and creases draw a line
      vec2 e=px*(uBrush>.5?1.05:1.3); float z=iz(uv), a=iz(uv+vec2(e.x,0.)), b=iz(uv-vec2(e.x,0.)), c=iz(uv+vec2(0.,e.y)), d=iz(uv-vec2(0.,e.y));
      float mx=max(z,max(max(a,b),max(c,d))), ln=max(abs(a+b-2.*z),abs(c+d-2.*z))/mx; float dist=NEAR/mx;
      ln=smoothstep(.035,.16,ln)*mix(1.,.25,smoothstep(12.,120.,dist))*(.45+.75*vn(sp*.11))*smoothstep(260.,140.,dist);
      vec3 ink=mix(vec3(.075,.055,.10),vec3(.17,.095,.085),uDay); col=mix(col,mix(ink,col*.32,.45),clamp(ln*.86,0.,.86));

      col=mix(col,.62+.38*(1.-exp(-max(col-.62,0.)/.38)),step(.62,col));
      col=pow(max(col,0.),vec3(1./2.2)); float l=dot(col,L); col=mix(vec3(l),col,1.22);
      // paper: tooth, granulation in the darks, and slow blooms where the wash dried unevenly
      float tooth=vn(sp*.85)*.55+vn(sp*1.9+9.)*.45, bloom=fbm(sp*.011+3.);
      col*=1.+(tooth-.5)*mix(.085,.04,l); col+=(bloom-.5)*.06; col=mix(col,vec3(.985,.962,.905),.045);
      float ang=atan(c0.y,c0.x), st=smoothstep(.74,.92,vn(vec2(ang*30.,beat*1.7)))*smoothstep(.10,.34,r2)*smoothstep(.2,.6,vn(sp*.06));
      vec3 paper=vec3(.984,.960,.902)*(1.+(tooth-.5)*.055)+(bloom-.5)*.02;
      col=mix(col,mix(paper,vec3(1.,.83,.42),uRush),st*(uSpeed*.34+uRush*.62));
      col=mix(col,col*vec3(1.12,1.01,.80)+vec3(.05,.025,0.),uRush*.6);
      col=mix(col,vec3(dot(col,L))*vec3(1.,.93,.90)+.03,uDeath*.6);
      col=mix(col,vec3(.80,.16,.13)*(.8+.4*bloom),uHurt*smoothstep(.06,.40,r2+(bloom-.5)*.16)*.8);
      col+=uFlash*(paper-col*.5)*.8;
      // the painting stops before the page does
      vec2 q=min(sp,uRes/uPx-sp); float rag=fbm(sp*.035)*9.+vn(sp*.21)*3.; float edge=smoothstep(rag-1.5,rag+1.5,min(q.x,q.y)+4.);
      if(uPage>0.){ float up=vUv.y-uPage-(fbm(vec2(sp.x*.013,sp.y*.006)+5.)-.5)*.17-(vn(sp*vec2(.02,.12))-.5)*.02; edge*=smoothstep(-.012,.012,up); col*=1.-.16*smoothstep(.035,.0,abs(up-.018)); }
      col=mix(paper,col,edge);
      gl_FragColor=vec4(col,1.);
    }`,
};
