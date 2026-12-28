import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { PaintShader } from './env';
import { NOISE, U } from './shade';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, defines: Record<string, unknown> = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, defines, depthTest: false, depthWrite: false });
const V = <T,>(value: T) => ({ value });
const half = (o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const LEVELS = 5;

/**
 * Everything between the 3D scene and the screen:
 *   scene (colour, motion, depth) → contact shadow + ambient occlusion → temporal anti-aliasing → bloom chain → lens, film and grade.
 */
export class Post {
  /** Colour and per-pixel motion, written in one pass. */
  scene!: THREE.WebGLRenderTarget;
  private ao = half({ type: THREE.UnsignedByteType }); private ao2 = half({ type: THREE.UnsignedByteType });
  private hist = [half(), half()]; private mips = Array.from({ length: LEVELS }, () => half()); private ups = Array.from({ length: LEVELS - 1 }, () => half());
  private q = new FullScreenQuad(); private n = 0; private fresh = true; private tier = 2; private proj = new THREE.Matrix4();
  uniforms = { ...THREE.UniformsUtils.clone(PaintShader.uniforms), tMotion: V<THREE.Texture | null>(null), uStreet: V(0), uTravel: V(0), uShutter: V(0), uExposure: V(1), uFrame: U.uFrame };

  private mAO; private mBlur; private mTAA; private mDown; private mUp; private mFilm; private mPaint;
  constructor(near: number, far: number) {
    const D = { NEAR: near.toFixed(4), FAR: far.toFixed(1), NF: ((far - near) / far).toFixed(8) };
    const DEPTH = `uniform sampler2D tDepth; uniform vec2 uTan,uOff; float lin(vec2 u){ return NEAR/max(1.-texture2D(tDepth,u).r*NF,1e-6); } vec3 pos(vec2 u,float z){ return vec3((u*2.-1.+uOff)*uTan*z,-z); }`;
    this.mAO = mat({ uOff: V(new THREE.Vector2()), tDepth: V(null), uTan: V(new THREE.Vector2()), uPx: V(new THREE.Vector2()), uFrame: U.uFrame, uLight: V(new THREE.Vector3()), uP: V(this.proj), uLong: V(0.8) }, /* glsl */ `
      ${DEPTH} uniform vec2 uPx; uniform float uFrame,uLong; uniform vec3 uLight; uniform mat4 uP; varying vec2 vUv;
      void main(){ float z=lin(vUv); if(z>90.){ gl_FragColor=vec4(1.); return; } vec3 p=pos(vUv,z);
        vec3 r=pos(vUv+vec2(uPx.x,0.),lin(vUv+vec2(uPx.x,0.)))-p, l=p-pos(vUv-vec2(uPx.x,0.),lin(vUv-vec2(uPx.x,0.))), t=pos(vUv+vec2(0.,uPx.y),lin(vUv+vec2(0.,uPx.y)))-p, b=p-pos(vUv-vec2(0.,uPx.y),lin(vUv-vec2(0.,uPx.y)));
        vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uFrame,vec2(.06711056,.00583715)))), ph=j*6.2831853, occ=0.;
        vec2 rad=min(.85/(uTan*z*2.),vec2(.16,.09));
        for(int i=0;i<TAPS;i++){ float f=(float(i)+j)/float(TAPS), a=ph+float(i)*2.3999632; vec2 u=vUv+vec2(cos(a),sin(a))*rad*(f*f+.02); vec3 v=pos(u,lin(u))-p; float vv=dot(v,v); occ+=max(dot(v,n)-.02*z*.12-.012,0.)/(vv+.03)*smoothstep(1.1,.2,sqrt(vv)); }
        float ao=clamp(1.-occ*AOK/float(TAPS),0.,1.);
        // march a short ray at the light: the thin dark line where a shoe meets the road
        float sh=0.; vec3 st=uLight*uLong/float(STEPS); vec3 q=p+n*.012*z*.15+st*j; for(int i=0;i<STEPS;i++){ vec4 c=uP*vec4(q,1.); vec2 u=c.xy/c.w*.5+.5; float dz=-q.z-lin(u); if(dz>.012+z*.0022&&dz<.32) { sh=1.-float(i)/float(STEPS); break; } q+=st; }
        float far_=smoothstep(45.,20.,z); gl_FragColor=vec4(mix(1.,ao,smoothstep(90.,55.,z)),1.-sh*far_*step(0.,dot(n,uLight)+.05),0.,1.); }`, { ...D, TAPS: 10, STEPS: 8, AOK: '1.5' });
    this.mBlur = mat({ t: V(null), tDepth: V(null), uTan: V(new THREE.Vector2()), uPx: V(new THREE.Vector2()) }, `${DEPTH} uniform sampler2D t; uniform vec2 uPx; varying vec2 vUv; void main(){ float z=lin(vUv),w=0.; vec2 s=vec2(0.); for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ vec2 u=vUv+(vec2(float(x),float(y))-.5)*uPx; float k=exp(-abs(lin(u)-z)*6./(1.+z*.12)); s+=texture2D(t,u).rg*k; w+=k; } gl_FragColor=vec4(w>.001?s/w:vec2(1.),0.,1.); }`, D);
    this.mTAA = mat({ t: V(null), tHist: V(null), tMotion: V(null), tDepth: V(null), tAO: V(null), uPx: V(new THREE.Vector2()), uKeep: V(0.9), uAO: V(1), uContact: V(0.5) }, /* glsl */ `
      uniform sampler2D t,tHist,tMotion,tDepth,tAO; uniform vec2 uPx; uniform float uKeep,uAO,uContact; varying vec2 vUv;
      vec3 enc(vec3 c){ c=c/(1.+max(c.r,max(c.g,c.b))); return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,c.g-.5*(c.r+c.b)); } // tone-weighted, so fireflies can't flicker
      vec3 dec(vec3 y){ float g=y.x+y.z*.5, k=y.x-y.z*.5; vec3 c=max(vec3(k+y.y*.5,g,k-y.y*.5),0.); return c/max(1.-max(c.r,max(c.g,c.b)),.004); }
      vec3 hist(vec2 u){ // Catmull-Rom in five taps keeps the history sharp
        vec2 r=1./uPx, s=u*r, c=floor(s-.5)+.5, f=s-c, w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2, a=(c-1.)*uPx, b=(c+w2/w12)*uPx, d=(c+2.)*uPx;
        vec4 o=vec4(texture2D(tHist,vec2(b.x,a.y)).rgb,1.)*w12.x*w0.y+vec4(texture2D(tHist,vec2(a.x,b.y)).rgb,1.)*w0.x*w12.y+vec4(texture2D(tHist,b).rgb,1.)*w12.x*w12.y+vec4(texture2D(tHist,vec2(d.x,b.y)).rgb,1.)*w3.x*w12.y+vec4(texture2D(tHist,vec2(b.x,d.y)).rgb,1.)*w12.x*w3.y; return max(o.rgb/o.a,0.); }
      void main(){ vec3 c=vec3(0.),m1=vec3(0.),m2=vec3(0.); float near_=1.; vec2 at=vUv;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 u=vUv+vec2(float(x),float(y))*uPx; vec3 s=enc(min(texture2D(t,u).rgb,vec3(60.))); if(x==0&&y==0) c=s; m1+=s; m2+=s*s; float d=texture2D(tDepth,u).r; if(d<near_){ near_=d; at=u; } }
        #ifdef AO
          vec2 a=texture2D(tAO,vUv).rg; vec3 cc=dec(c); float bright=smoothstep(1.2,3.,max(cc.r,max(cc.g,cc.b))); float k=mix(1.,mix(1.,a.r,uAO)*mix(1.,a.g,uContact),1.-bright); vec3 tint=mix(vec3(k),vec3(k*1.06,k,k*.98),1.-k);
        #else
          vec3 tint=vec3(1.);
        #endif
        vec2 mv=texture2D(tMotion,at).rg, u=vUv-mv; vec3 col=dec(c)*tint;
        if(uKeep>0. && u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.){ m1/=9.; vec3 sd=sqrt(max(m2/9.-m1*m1,0.)); float g=mix(1.25,.85,clamp(length(mv/uPx)*.04,0.,1.));
          vec3 lo=enc(dec(m1-sd*g)*tint), hi=enc(dec(m1+sd*g)*tint), mid=(lo+hi)*.5, ex=abs(hi-lo)*.5+1e-4, h=enc(hist(u)), dv=(h-mid)/ex; float mx=max(abs(dv.x),max(abs(dv.y),abs(dv.z))); if(mx>1.) h=mid+(h-mid)/mx;
          float keep=mix(uKeep,uKeep*.88,clamp(length(mv/uPx)*.05,0.,1.)); col=dec(mix(enc(col),h,keep)); }
        gl_FragColor=vec4(col,1.); }`);
    this.mDown = mat({ t: V(null), uPx: V(new THREE.Vector2()), uFirst: V(0) }, /* glsl */ `uniform sampler2D t; uniform vec2 uPx; uniform float uFirst; varying vec2 vUv;
      vec3 s(float x,float y){ return min(texture2D(t,vUv+vec2(x,y)*uPx).rgb,vec3(40.)); } float k(vec3 c){ return mix(1.,1./(1.+dot(c,vec3(.3,.59,.11))),uFirst); }
      void main(){ vec3 a=s(-2.,2.),b=s(0.,2.),c=s(2.,2.),d=s(-2.,0.),e=s(0.,0.),f=s(2.,0.),g=s(-2.,-2.),h=s(0.,-2.),i=s(2.,-2.),j=s(-1.,1.),l=s(1.,1.),m=s(-1.,-1.),n=s(1.,-1.);
        vec3 A=(j+l+m+n)*.25,B=(a+b+d+e)*.25,C=(b+c+e+f)*.25,D=(d+e+g+h)*.25,E=(e+f+h+i)*.25; vec4 o=vec4(A,1.)*k(A)*.5+(vec4(B,1.)*k(B)+vec4(C,1.)*k(C)+vec4(D,1.)*k(D)+vec4(E,1.)*k(E))*.125; gl_FragColor=vec4(o.rgb/o.a,1.); }`);
    this.mUp = mat({ t: V(null), tLow: V(null), uPx: V(new THREE.Vector2()), uMix: V(0.6) }, `uniform sampler2D t,tLow; uniform vec2 uPx; uniform float uMix; varying vec2 vUv; vec3 s(float x,float y){ return texture2D(tLow,vUv+vec2(x,y)*uPx).rgb; } void main(){ vec3 b=(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.)+2.*(s(0.,-1.)+s(-1.,0.)+s(1.,0.)+s(0.,1.))+4.*s(0.,0.))/16.; gl_FragColor=vec4(mix(texture2D(t,vUv).rgb,b,uMix),1.); }`);
    this.mFilm = mat(this.uniforms, /* glsl */ `
      uniform sampler2D tDiffuse,tMotion,tBloom,tAvg,tDepth; uniform float uStreet,uTravel; uniform vec2 uRes; uniform float uPx,uTime,uFrame,uSpeed,uRush,uDeath,uSlow,uAspect,uDay,uHurt,uPage,uShutter,uExposure; uniform vec3 uFlash; varying vec2 vUv;
      ${NOISE}
      const vec3 L=vec3(.2126,.7152,.0722);
      vec3 aces(vec3 c){ // the film industry's reference curve (RRT + ODT, Hill's fit)
        c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537, b=c*(.983729*c+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
      void main(){ vec2 px=1./uRes, c=vUv-vec2(.5,.48); float r2=dot(c*vec2(min(uAspect*1.5,1.3),1.),c*vec2(min(uAspect*1.5,1.3),1.)); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uFrame,vec2(.06711056,.00583715))));
        vec3 mid=texture2D(tDiffuse,vUv).rgb, col=mid; float sharp=1.;
        float edgeSpeed=smoothstep(.32,1.,uSpeed)*smoothstep(.29,.50,abs(c.x));
        #if BLUR > 0
          // motion blur: follow each pixel's own velocity for as long as the shutter is open
          vec2 v=texture2D(tMotion,vUv).rg; for(int i=0;i<4;i++){ vec2 q=texture2D(tMotion,vUv+(vec2(float(i&1),float(i>>1))-.5)*px*22.).rg; if(dot(q,q)>dot(v,v)*1.6) v=mix(v,q,.5); }
          v*=uShutter*(1.+uRush*.5+edgeSpeed*.9); float len=length(v*uRes), cap=30.*uPx; if(len>cap) v*=cap/len; float own=length(texture2D(tMotion,vUv).rg*uRes)*uShutter;
          sharp=1.-smoothstep(.6,1.2,len); if(len>1.2){ float w=1.; vec3 s=mid; for(int i=0;i<BLUR;i++){ vec2 o=v*((float(i)+j)/float(BLUR)-.5), u=vUv+o; float sp=length(texture2D(tMotion,u).rg*uRes)*uShutter, k=smoothstep(0.,1.,max(sp,.0)/max(length(o*uRes),.5))*mix(.25,1.,smoothstep(.0,2.,own)); s+=min(texture2D(tDiffuse,u).rgb,vec3(30.))*k; w+=k; } col=s/w; }
          else
        #endif
        { vec3 n=texture2D(tDiffuse,vUv+vec2(px.x,0.)).rgb+texture2D(tDiffuse,vUv-vec2(px.x,0.)).rgb+texture2D(tDiffuse,vUv+vec2(0.,px.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.,px.y)).rgb; vec3 d=mid-n*.25; col=max(mid+clamp(d*.55,-mid*.25,mid*.25+.02),0.); } // restore the bite TAA takes away
        float ca=(.0012+.004*uRush+.003*uDeath)*r2*3.; col.r=mix(col.r,texture2D(tDiffuse,vUv-c*ca).r,step(.0004,ca)*.7*sharp); col.b=mix(col.b,texture2D(tDiffuse,vUv+c*ca).b,step(.0004,ca)*.7*sharp);
        col=mix(col,texture2D(tBloom,vUv).rgb,mix(.105,.05,uDay)+uRush*.05); // energy-conserving bloom: light spreads, none is added
        float avg=dot(texture2D(tAvg,vec2(.5,.45)).rgb+texture2D(tAvg,vec2(.3,.7)).rgb+texture2D(tAvg,vec2(.7,.7)).rgb,L)/3.; col*=uExposure*clamp(pow(mix(.20,.60,uDay)/max(avg,.02),.45),.75,1.6); // the eye adapts
        col*=mix(vec3(1.),vec3(1.18,1.,.76),uRush*.6); col+=uFlash*mix(.55,.15,uStreet);
        col*=1.-smoothstep(.10,.75,r2)*(.42+.3*uDeath); col=aces(col*1.45);
        col=pow(col,vec3(1./2.2)); float l=dot(col,L);
        if(uStreet>.5){
          // Inverse depth keeps outline thickness independent of camera distance.
          vec2 inkPx=px*max(1.,.88*uPx);
          float z=1.-texture2D(tDepth,vUv).r;
          vec4 nbr=1.-vec4(texture2D(tDepth,vUv+vec2(inkPx.x,0.)).r,texture2D(tDepth,vUv-vec2(inkPx.x,0.)).r,
                            texture2D(tDepth,vUv+vec2(0.,inkPx.y)).r,texture2D(tDepth,vUv-vec2(0.,inkPx.y)).r);
          float edge=max(max(nbr.x,nbr.y),max(nbr.z,nbr.w));
          float ink=smoothstep(.055,.24,(edge-z)/max(.00015,edge))*smoothstep(.0005,.006,edge);
          col=mix(vec3(l),col,1.16)+mix(vec3(.014,.025,.075),vec3(.06,.024,-.012),smoothstep(.23,.8,l));
          col=mix(col,vec3(.034,.047,.13),ink*.84);
          // Short, tapered highlights follow perspective at the edges.
          // Anchor travel to metres so pausing or changing FPS cannot shift them.
          if(edgeSpeed>.001) {
            float side=abs(c.x), ray=(vUv.y-.695)/side*10.;
            float rnd=h21(vec2(floor(ray),sign(c.x)));
            float head=.24+.46*fract(uTravel*(.061+.033*rnd)+rnd*13.);
            float tail=1.-abs(side-head)/(.04+.075*rnd+.035*uRush);
            float dist=abs(fract(ray)-(.18+.64*rnd))*.1*side;
            float a=1.-smoothstep(.0,.0022*max(.1,tail)+px.y,dist);
            float mark=edgeSpeed*a*max(0.,tail)*smoothstep(.10,.33,vUv.y)*(1.-smoothstep(.73,.87,vUv.y));
            col=mix(col,mix(vec3(.88,.96,1.),vec3(1.,.85,.47),uRush),mark*(.45+.34*uRush));
          }
        }
        col+=mix(vec3(-.006,.002,.014),vec3(.012,.004,-.010),smoothstep(.15,.75,l))*(1.-l*.4); col=mix(vec3(dot(col,L)),col,1.10-uDeath*.55); // cool shadows, warm highlights
        col=mix(col,vec3(.62,.03,.03)*(.35+l),uHurt*smoothstep(.05,.42,r2)*.85);
        col+=(h21(gl_FragCoord.xy+fract(uFrame*.618)*97.)-.5)*mix(.030,.014,l);
        if(uPage>0.){ vec2 sp=vUv*uRes/uPx; float up=vUv.y-uPage-(fbm(vec2(sp.x*.013,sp.y*.006)+5.)-.5)*.17-(vn(sp*vec2(.02,.12))-.5)*.02, tooth=vn(sp*.85)*.55+vn(sp*1.9+9.)*.45; col=mix(vec3(.984,.960,.902)*(1.+(tooth-.5)*.055),col*(1.-.22*smoothstep(.05,.0,abs(up-.02))),smoothstep(-.006,.006,up)); }
        gl_FragColor=vec4(col,1.); }`, { BLUR: 9 });
    this.mPaint = mat(this.uniforms, PaintShader.fragmentShader, D);
  }

  configure(tier: number) {
    this.tier = tier; this.scene?.dispose();
    // Without temporal AA or motion blur no pass reads a motion attachment.
    this.scene = new THREE.WebGLRenderTarget(4, 4, { count: tier ? 2 : 1, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    if(tier) {
      const mv = this.scene.textures[1]; mv.format = THREE.RGFormat; mv.minFilter = mv.magFilter = THREE.NearestFilter;
    } else {
      // Release history buffers left over from a higher quality level.
      for(const target of [...this.hist,this.ao,this.ao2])target.dispose();
    }
    this.mAO.defines.TAPS = tier === 2 ? 14 : 8; this.mAO.defines.STEPS = tier === 2 ? 10 : 6; this.mFilm.defines.BLUR = [0, 6, 10][tier]; if (tier) this.mTAA.defines.AO = 1; else delete this.mTAA.defines.AO; for (const m of [this.mAO, this.mFilm, this.mTAA]) m.needsUpdate = true;
  }
  resize(W: number, H: number, px: number) {
    this.scene.setSize(W, H); for (const h of this.hist) h.setSize(W, H); const h = (k: number) => [Math.max(2, Math.ceil(W / 2 ** k)), Math.max(2, Math.ceil(H / 2 ** k))] as const;
    this.ao.setSize(...h(1)); this.ao2.setSize(...h(1)); this.mips.forEach((m, i) => m.setSize(...h(i + 1))); this.ups.forEach((m, i) => m.setSize(...h(i + 1))); this.uniforms.uRes.value.set(W, H); this.uniforms.uPx.value = px; this.cut();
  }
  /** The camera jumped: don't smear the old view into the new one. */
  cut() { this.fresh = true; }
  /** Sub-pixel camera offset for this frame, in pixels. */
  jitter(): [number, number] { this.n = (this.n + 1) % 8; return [halton(this.n + 1, 2) - 0.5, halton(this.n + 1, 3) - 0.5]; }

  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.q.material = m; r.setRenderTarget(to); this.q.render(r); }
  finish(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, light: THREE.Vector3, paint: boolean) {
    const { width: W, height: H, depthTexture: dt, textures: [col, mv] } = this.scene, e = cam.projectionMatrix.elements, tan = [1 / e[0], 1 / e[5]] as const;
    const ao = this.tier > 0 && !paint;
    if (ao) {
      let u = this.mAO.uniforms; u.tDepth.value = dt; (u.uTan.value as THREE.Vector2).set(...tan); (u.uOff.value as THREE.Vector2).set(e[8], e[9]); (u.uPx.value as THREE.Vector2).set(2 / W, 2 / H); (u.uLight.value as THREE.Vector3).copy(light).transformDirection(cam.matrixWorldInverse); this.proj.copy(cam.projectionMatrix); this.pass(r, this.mAO, this.ao);
      u = this.mBlur.uniforms; u.t.value = this.ao.texture; u.tDepth.value = dt; (u.uTan.value as THREE.Vector2).set(...tan); (u.uPx.value as THREE.Vector2).set(2 / W, 2 / H); this.pass(r, this.mBlur, this.ao2);
    }
    const steady = this.tier > 0 && !paint; let now: THREE.WebGLRenderTarget = this.scene; // no history to keep: go straight from the scene to the lens
    if (steady) { this.hist.reverse(); now = this.hist[0]; const old = this.hist[1], u = this.mTAA.uniforms; u.t.value = col; u.tHist.value = old.texture; u.tMotion.value = mv; u.tDepth.value = dt; u.tAO.value = this.ao2.texture; (u.uPx.value as THREE.Vector2).set(1 / W, 1 / H); u.uKeep.value = this.fresh ? 0 : 0.91; u.uAO.value = ao ? 0.9 : 0; u.uContact.value = ao ? 0.55 : 0; this.fresh = false; this.pass(r, this.mTAA, now); }
    let src = now; this.mips.forEach((m, i) => { const d = this.mDown.uniforms; d.t.value = src.texture; (d.uPx.value as THREE.Vector2).set(1 / src.width, 1 / src.height); d.uFirst.value = i ? 0 : 1; this.pass(r, this.mDown, m); src = m; });
    const f = this.uniforms; if (!paint) for (let i = LEVELS - 2, low = this.mips[LEVELS - 1]; i >= 0; low = this.ups[i--]) { const d = this.mUp.uniforms; d.t.value = this.mips[i].texture; d.tLow.value = low.texture; (d.uPx.value as THREE.Vector2).set(1 / low.width, 1 / low.height); d.uMix.value = 0.62; this.pass(r, this.mUp, this.ups[i]); }
    f.tDiffuse.value = now.texture; f.tDepth.value = dt; f.tMotion.value = mv ?? null; f.tBloom.value = paint ? this.mips[2].texture : this.ups[0].texture; f.tAvg.value = this.mips[LEVELS - 1].texture; f.uBrush.value = this.tier ? 1 : 0;
    this.pass(r, paint ? this.mPaint : this.mFilm, null);
  }
}
