import { type RoadPlan, verge } from '../sim/dbkl';
import * as THREE from 'three';
import { MOTION_OUT, NOISE, U, cityMaterial } from './shade';

/** Wet asphalt. The reflection is a real second render of the city, flipped at street level. */
/** Keep the street profile in the road vertices. No per-pixel table search,
 * network map or per-frame geometry upload. The draw window moves in 2 m steps. */
export function roadGeometry(road?:RoadPlan) {
  const rows = road ? (road.finish+360)/2 : 150, g = new THREE.PlaneGeometry(9,rows*2,2,rows);
  g.rotateX(-Math.PI/2);
  if (!road) g.translate(0,0,-138);
  const p = g.getAttribute('position'), profile = new Float32Array(p.count*4);
  if (road) {
    const nearest = (d:number, list:number[]) => list.reduce((a,b)=>Math.min(a,Math.abs(d-b)),100);
    for (let i=0;i<=rows;i++) {
      const d = i*2-40, left = -4.5+verge(d,-1,road), right = 4.5+verge(d,1,road);
      // PlaneGeometry emits the far row first after the rotation.
      for (let j=0;j<3;j++) {
        const k=(rows-i)*3+j;
        p.setXYZ(k,left+(right-left)*j/2,0,-d);
        profile.set([left,right,nearest(d,road.zebras),nearest(d,road.junctions)],k*4);
      }
    }
  }
  g.setAttribute('aStreet', new THREE.BufferAttribute(profile,4));
  return g;
}

export function makeRoad() {
  const normal = roadGeometry(), loops=new Map<RoadPlan,THREE.PlaneGeometry>();
  const mesh = new THREE.Mesh(normal, cityMaterial(new THREE.MeshStandardMaterial({ fog: false }), 'road'));
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  const follow = (road:RoadPlan|undefined,d:number) => {
    if(!road) {
      mesh.geometry=normal;
      mesh.position.z=Math.round((-d+8)/2)*2;
      return;
    }
    let loop=loops.get(road);
    if(!loop) loops.set(road,loop=roadGeometry(road));
    mesh.geometry=loop;
    mesh.position.z=0;
    loop.setDrawRange(Math.max(0,Math.floor((road.finish+320-d-288)/2))*12,156*12);
  };
  return {mesh,follow};
}

/** The sky: photographed for the cinematic look, painted for the watercolour one. */
export function makeSky() {
  const u = { uTop: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uDay: U.uDay, uOver: { value: 0 }, uTime: U.uTime, uBolt: { value: 0 }, uYaw: { value: 0 }, uPaint: U.uPaint, uVP: U.uVP, uVPp: U.uVPp, uSunDir: U.uSunDir, tDay: { value: null as THREE.Texture | null }, tStorm: { value: null as THREE.Texture | null }, tNight: { value: null as THREE.Texture | null } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide, depthWrite: false, depthTest: false,
    vertexShader: 'layout(location=15) in vec3 aVel; uniform mat4 uVP,uVPp; varying vec3 vD,vNow,vWas; void main(){ vD=position; vec4 w=modelMatrix*vec4(position,1.); vNow=(uVP*w).xyw; vWas=(uVPp*vec4(w.xyz-aVel,1.)).xyw; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */ `${NOISE} ${MOTION_OUT}
      uniform vec3 uTop,uHaze,uFog; uniform float uTime,uBolt,uYaw,uDay,uOver,uPaint; uniform vec3 uSunDir; uniform sampler2D tDay,tStorm,tNight; varying vec3 vD;
      // round puffs. returns how far inside the nearest puff we are, and which way is up on it
      vec2 puff(vec2 p){ vec2 i=floor(p),f=fract(p); float b=9.; vec2 o=vec2(0.); float ws=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); float h=h21(i+g); vec2 d=g+vec2(h,fract(h*37.))*.8+.1-f; float l=dot(d,d), w=exp(-l*7.); b=min(b,l); o+=d*w; ws+=w; } return vec2(1.-sqrt(b),-o.y/ws); }
      vec3 bank(vec3 c,vec2 q,float base,float tall,float s,vec3 hi,vec3 lo,float soft){
        float top=base+tall*pow(vn(vec2(q.x*1.35+s,s)),1.8)*1.5+tall*.22*vn(vec2(q.x*5.+s,3.));
        vec2 a=puff(q*7.+s), b=puff(q*17.+s*2.); float body=top-q.y+(a.x-.45)*.11*soft+(b.x-.45)*.045*soft;
        float in_=smoothstep(0.,.014,body); if(in_<.002) return c;
        float l=.52+a.y*.62+b.y*.34+(q.y-base)/max(tall,.05)*.34-smoothstep(.0,.30,body)*.22+(fbm(q*9.)-.5)*.5;
        vec3 w=mix(lo,hi,smoothstep(.30,.42,l)*.55+smoothstep(.52,.66,l)*.45); w=mix(mix(uFog,w,.55),w,smoothstep(-.02,.20,q.y)); return mix(c,w,in_); }
      // a photographed sky, given back the range a photo loses, then settled into the district's own air
      vec3 photo(vec3 d){ float el=asin(clamp(d.y,-1.,1.))*57.2958; vec2 u=vec2(.5+(atan(d.x,-d.z)+uYaw+uTime*.0006)*57.2958/100.,clamp((el-1.)/60.,.004,.996));
        vec3 a=pow(texture2D(tDay,u).rgb,vec3(2.2)), s=pow(texture2D(tStorm,u).rgb,vec3(2.2)), n=pow(texture2D(tNight,u).rgb,vec3(2.2));
        float la=dot(a,vec3(.2,.7,.1)); a=a/(1.06-min(la,.95)*.82)*1.25; a=mix(a,a*uTop*2.6/max(dot(uTop,vec3(.6)),.05),.18); s*=1.05;
        n=n*vec3(.55,.62,.85)*1.1+uTop*.10; vec2 g=vec2(atan(d.x,-d.z),el*.01745)*70.; vec2 i=floor(g),f=fract(g)-.5; float h=h21(i); n+=vec3(.9,.95,1.)*smoothstep(.10,.0,length(f-(vec2(h,fract(h*53.))-.5)*.7))*step(.86,h)*smoothstep(14.,34.,el)*(1.-uOver)*.55*fract(h*31.);
        vec3 c=mix(n,mix(a,s,uOver),uDay); c+=vec3(.75,.85,1.)*uBolt*(.3+dot(s,vec3(1.)));
        float mu=max(dot(d,uSunDir),0.); return mix(uFog*(1.+.25*pow(mu,3.)*uDay),c,smoothstep(-.02,mix(.30,.24,uDay),d.y+(fbm(d.xy*6.)-.5)*.05)*mix(.93,.97,uDay)); }
      void main(){ gMotion=vec4(motionUv(),0.,1.); vec3 d=normalize(vD); if(uPaint<.5){ gl_FragColor=vec4(photo(d),1.); return; } float y=max(d.y,0.);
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
  const u = { uTime: U.uTime, uRain: U.uRain, uSpd: { value: 0 }, uNeonA: U.uNeonA, uLamp: U.uLamp, uSkyC: U.uSkyC };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute float aEnd; uniform float uTime,uSpd; varying float vA; void main(){
      vec3 b=vec3(24.,14.,34.); vec3 q=position*b; q.y-=uTime*19.; q=mod(q-cameraPosition,b)-b*vec3(.5,.4,.92); q+=cameraPosition;
      vec3 vel=vec3(.6,-19.,uSpd); q+=vel*.022*aEnd; vA=(1.-aEnd)*.8+.1; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
    fragmentShader: 'layout(location=1) out highp vec4 gMotion; uniform float uRain; uniform vec3 uLamp,uSkyC; varying float vA; void main(){ gMotion=vec4(0.); gl_FragColor=vec4(uSkyC*.55+uLamp*.16+.05,vA*uRain); }',
  });
  const mesh = new THREE.LineSegments(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5;
  return { mesh, u };
}

/** Turns the rendered street into a watercolour: brush dabs, pencil line, pooled pigment and paper. */
export const PaintShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null }, tBloom: { value: null as THREE.Texture | null }, tAvg: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uBrush: { value: 1 }, uTime: { value: 0 }, uSpeed: { value: 0 }, uRush: { value: 0 }, uFlash: { value: new THREE.Color(0, 0, 0) },
    uRain: { value: 0 }, uDeath: { value: 0 }, uSlow: { value: 0 }, uAspect: { value: 1 }, uDay: { value: 0 }, uHurt: { value: 0 },
    /** How far up the page the bottom is left as bare paper, for menus. */ uPage: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse,tDepth,tBloom,tAvg; uniform vec2 uRes; uniform float uPx,uBrush,uTime,uSpeed,uRush,uRain,uDeath,uSlow,uAspect,uDay,uHurt,uPage; uniform vec3 uFlash; varying vec2 vUv;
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
      vec3 blur=texture2D(tBloom,uv).rgb, halo=texture2D(tAvg,uv).rgb;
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
