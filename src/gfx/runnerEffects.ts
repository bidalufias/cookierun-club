import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import type { Motion } from './runner';
import { U } from './shade';
import { pulse } from './powerGlow';
import { strikeX } from './runnerRig';

const sky=[.07,1.58,3.7],ice=[1.4,2.3,3], grape=[1.38,.21,3.2], violet=[2,1.05,3.2];
const tea=[3.6,.23,.008],sun=[3.8,1.97,.04],milk=[3,2.56,1.55],choc=[.26,.058,.012];
const mist=[.72,1.02,1.26], dust=[.69,.45,.22];
const tau=2*Math.PI, wrap=(u:number)=>u-Math.floor(u);
const clamp=(u:number)=>Math.min(1,Math.max(0,u));
const capacity=1536;

// One path shared by the real collectible mesh, the last stretch of
// its trail and the review player. Offset is relative to the runner.
export function pullPoint(out:THREE.Vector3,x:number,y:number,depth:number,u:number) {
  const f=(1-u)**2;
  return out.set(x*f,1+(y-1)*f+1.68*u*(1-u),-depth*f-.28*(1-f));
}

// All ribbons and fragments share one dynamic buffer. The maximum size is
// fixed. No postprocess pass, textures or per-particle draw calls.
export class RunnerEffects {
  private pos=new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage);
  private ink=new THREE.BufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage);
  private uv=new THREE.BufferAttribute(new Float32Array(capacity*2),2).setUsage(THREE.DynamicDrawUsage);
  private dynamic=[this.pos,this.ink,this.uv];
  private geo=new THREE.BufferGeometry();
  private count=0;
  private strength=1;
  private sample=new THREE.Vector3();
  readonly mesh=new THREE.Mesh(this.geo,new THREE.ShaderMaterial({
    transparent:true,side:THREE.DoubleSide,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      attribute vec4 ink;
      varying vec4 colour;
      varying vec2 edge;
      void main() {
        colour=ink; edge=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      layout(location=1) out highp vec4 gMotion;
      varying vec4 colour;
      varying vec2 edge;
      void main() {
        float opacity=colour.a*(1.-smoothstep(.15,1.,dot(edge,edge)));
        gl_FragColor=vec4(colour.rgb,opacity);
        gMotion=vec4(0.,0.,0.,opacity);
        #include <colorspace_fragment>
      }`
  }));
  constructor() {
    const indices=[];
    for(let i=0;i<capacity;i+=4) indices.push(i,i+1,i+2,i+2,i+1,i+3);
    this.geo.setIndex(indices);
    this.geo.setAttribute('position',this.pos);
    this.geo.setAttribute('ink',this.ink);
    this.geo.setAttribute('uv',this.uv);
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    this.mesh.renderOrder=4;
  }
  private vertex(x:number,y:number,z:number,color:number[],a:number,u:number,v:number) {
    const n=this.count++;
    this.pos.setXYZ(n,x,y,z);
    this.ink.setXYZW(n,color[0],color[1],color[2],a*this.strength);
    this.uv.setXY(n,u,v);
  }
  private line(x:number,y:number,z:number,x1:number,y1:number,z1:number,
    width:number,end:number,c:number[],alpha:number,fade=1,soft=0) {
    if(this.count>=capacity) return;
    const dx=x1-x,dy=y1-y,n=1/Math.max(.0001,Math.sqrt(dx*dx+dy*dy)),a=dy*n,b=-dx*n;
    this.vertex(x-a*width,y-b*width,z,c,alpha,-1,-soft);
    this.vertex(x+a*width,y+b*width,z,c,alpha,1,-soft);
    this.vertex(x1-a*end,y1-b*end,z1,c,alpha*fade,-1,soft);
    this.vertex(x1+a*end,y1+b*end,z1,c,alpha*fade,1,soft);
  }
  private dot(x:number,y:number,z:number,w:number,h:number,c:number[],a:number) {
    this.line(x,y-h,z,x,y+h,z,w,w,c,a,1,1);
  }
  private arc(y:number,rx:number,ry:number,angle:number,len:number,w:number,c:number[],a:number) {
    const steps=Math.ceil(Math.abs(len)*10);
    let x=rx*Math.cos(angle),v=y+ry*Math.sin(angle);
    for(let i=1;i<=steps;i++) {
      const f=angle+len*i/steps,b=rx*Math.cos(f),d=y+ry*Math.sin(f);
      const thick=w*(.025+.975*Math.sin(Math.PI*(i-.5)/steps));
      this.line(x-.035*(b-x),v-.035*(d-v),-.15,b+.035*(b-x),d+.035*(d-v),-.15,thick,thick,c,a);
      x=b; v=d;
    }
  }
  private burst(age:number,shield:boolean,cy:number) {
    if(age<0 || age>.60) return;
    const u=age/.6;
    if(shield && u<.48) {
      const r=1+u*1.2;
      this.arc(cy,r*.86,r*cy,0,tau,.075,sky,1-u*2);
    }
    for(let i=0;i<24;i++) {
      const f=i*2.4, dx=Math.cos(f),dy=Math.sin(f);
      const r=(shield?.57:.14)+u*(1.23+wrap(i*.62)*1.38);
      const x=dx*r,y=cy+dy*r*.92+u*(1.43-2.72*u),z=.14+.26*Math.cos(f*2);
      const a=clamp(1.6-1.8*u),size=(.037+wrap(i*.37)*.045)*a;
      if(shield) {
        const b=f+u*7;
        this.line(x,y,z,x+Math.cos(b)*size*2.8,y+Math.sin(b)*size*2.8,z,size,0,i%3?sky:ice,a);
      } else {
        this.dot(x,y,z,size,size*.78,i%4===0?choc:i%2?tea:sun,a);
        if(i%3===0) this.line(x,y,z,x-dx*.20,y-dy*.20,z,.021,0,milk,a,0);
      }
    }
  }
  private speed(time:number,phase:number,hot:boolean,slide:boolean,seconds:number) {
    const color=hot?sun:tea, wave=pulse(seconds);
    for(let side=-1;side<=1;side+=2) {
      const lift=slide?0:Math.max(0,-side*Math.sin(phase-.23));
      const y=.095+lift*.43;
      const x=side*(.108+.08*lift);
      const reach=(hot?1.04:.74)*wave;
      for(let j=0;j<3;j++) {
        const tip=side*reach*(.57+.17*j);
        const h=y+.07*j;
        this.line(x,h,.04,tip,.04+.045*j,hot?2.35:1.66,.066-j*.014,.003,color,.94,0);
        if(!j) this.line(x,h,.06,tip*.81,.06,1.6,.024,0,milk,1,.12);
      }
      if(!hot) {
        for(let j=0;j<5;j++) {
          const u=wrap(time*1.34+j*.2+side*.12);
          this.dot(side*(.28+.19*u+.048*Math.sin(u*9)),y+u*.65,.11+u*.35,.032+.115*u,.09+.12*u,milk,.37*(1-u));
        }
      } else {
        for(let j=0;j<9;j++) {
          const u=wrap(time*2.1+j*.317);
          const h=(.19+wrap(j*.47)*1.74)*(slide?.42:1),x=side*(.38+.64*u);
          this.line(x,h,.15,x+side*.32,h-.16,.96,.021,0,j%3?sun:milk,Math.sin(u*Math.PI),.07);
        }
      }
    }
  }
  private ground(t:number,m:Motion,s:Sim) {
    const b=m.body;
    if(!b || s.air || s.over) return;
    const dt=t-b.strikeTime;
    const wet=U.uWet.value>.48;
    if(dt<0 || dt>.3) return;
    const u=dt/.3;
    const side=b.foot;
    for(let i=0;i<(wet?12:5);i++) {
      const dir=i%3===0?-side:side;
      const x=strikeX(b.bib,side)+dir*(.04+u*(.14+wrap(i*.58)*.47));
      const z=dt*Math.min(s.spd,18)*(.33+wrap(i*.69)*.3);
      if(wet) {
        const y=.045+u*(1-u)*(.36+wrap(i*.71)*.94);
        this.line(x,y,z,x-dir*.039,y+.084*(2*u-1),z-.04,.018,.009,i%2?ice:mist,1-u,.45,1);
      } else {
        const r=.053+.094*u;
        this.dot(x,.04+u*(.12+wrap(i*.65)*.24),z,r*1.5,r,dust,.42*(1-u));
      }
    }
  }
  update(s:Sim,m:Motion) {
    this.count=0;
    const t=s.motionTime,cy=s.slide>0?.56:1.08;
    this.strength=m.motionScale===undefined?1:.38+.62*m.motionScale;
    this.ground(t,m,s);
    if(!s.over) {
      if(s.helmet) {
        const r=.81+.018*Math.sin(t*4);
        this.arc(cy,r,cy+.12,.25,tau,.022,sky,.55);
        for(let k=0;k<3;k++)this.arc(cy,r,cy+.12,t*1.5+k*tau/3,1.3,.047,ice,.8);
      }
      if(s.magnet>0) {
        const k=pulse(s.magnet);
        for(let i=0;i<2;i++) {
          const f=t*4.7+i*Math.PI;
          this.arc(cy,.87*k,cy*.89*k,f,2.4,.048,grape,.94);
          this.arc(cy,.9*k,cy*.93*k,f+.75,1.56,.018,violet,.95);
        }
      }
      if(s.rush || s.boost) this.speed(t,m.phase,s.rush>0,s.slide>0,s.rush || s.boost);
      if(m.body) {
        this.burst(t-m.body.blocked,true,cy);
        this.burst(t-m.body.smashed,false,cy);
      }
    }
    this.flush();
  }
  pull(x:number,y:number,depth:number,u:number) {
    if(u<=0 || u>=1) return;
    const start=Math.max(0,u-.66);
    const p=pullPoint(this.sample,x,y,depth,start);
    for(let i=1;i<=12;i++) {
      const a=p.x,b=p.y,c=p.z,k=i/12;
      pullPoint(p,x,y,depth,start+(u-start)*k);
      this.line(a,b,c,p.x,p.y,p.z,.064*k,.07*k,grape,k*.84);
      this.line(a,b,c,p.x,p.y,p.z,.018*k,.02*k,violet,k);
    }
    this.flush();
  }
  private flush() {
    this.mesh.visible=this.count>0;
    this.geo.setDrawRange(0,this.count*1.5);
    if(this.count) {
      for(const a of this.dynamic) {
        a.clearUpdateRanges();
        a.addUpdateRange(0,this.count*a.itemSize);
        a.needsUpdate=true;
      }
    }
  }
}
