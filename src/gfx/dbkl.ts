import * as THREE from 'three';
import type { Region } from './atlas';
import { Builder } from './builder';
import { BUKIT, TAR, type RoadPlan, lanesAt, verge } from '../sim/dbkl';

const steel = {c:'#637589',m:.55,r:.38}, black = {c:'#121d2c'}, white = {c:'#fffbdd',g:.4};
const lens = new THREE.SphereGeometry(1,10,6);
type Blade = [number,string,number];
function streets(road:RoadPlan, streetNames:Blade[]) {
  const controls = [...road.junctions,...road.lights,...road.islands];
  const openings = [...road.junctions.slice(1),...road.openings.map(([d])=>d)];
  const tapers = road.changes.slice(1).flatMap(([d,lanes],i)=>{
    const old=road.changes[i][1];
    return old.length>lanes.length ? [{d,side:old[0]<lanes[0]?-1:1}] : [];
  });
  return {road,streetNames,controls,openings,tapers};
}
const tar=streets(TAR,[
  [741,'dangwangi',1], [971,'merpati',-1], [2045,'dangwangi',1],
  [2159,'esfahan',1], [2331,'bunus',-1], [2798,'melayu',1], [2906,'tunperak',1],
]);
const bukit=streets(BUKIT,[
  [627,'dangwangi',1],[822,'merpati',-1],[1730,'dangwangi',-1],
  [1968,'munshi',1],[2310,'raja',-1],[2390,'ampang',-1],[2630,'nanas',1],
  [2809,'sultan',-1],[3240,'raja',1],[3821,'tar',-1],[4192,'dangwangi',-1],
  [4288,'esfahan',1],[4434,'bunus',-1],[4829,'melayu',1],[4920,'tunperak',1],
]);
const layout=(road:RoadPlan)=>road===BUKIT ? bukit : road===TAR ? tar : streets(road,[]);
const divided=(road:RoadPlan,start:number)=>road.divided.some(([a,b])=>start>=a && start+40<=b);
const oppositeLines=(road:RoadPlan,start:number)=>road===BUKIT && start>=1720 && start<2000 ? [8.9] : [7.72,10.12];
const rail=(road:RoadPlan,start:number)=>road===BUKIT && start>=2800 && start<3840;

// Roadside guidance for the automatic bends. At the repeated junction
// the second sign points straight on, so it reads differently at speed.
const turns = [[1100,1],[1306,1],[1696,-1],[2354,-1],[2772,-1],[3784,-1],[4156,0],[4885,1]];

// The block at the finish has its own shop lighting in place of street lamps.
export const FORECOURT=13.4;
export function blockProfile(start:number,road:RoadPlan) {
  const {controls,openings,tapers,streetNames}=layout(road);
  const here=(at:number)=>at>=start && at<start+40;
  const unique=road.finish+'at'+start;
  if ((start < road.finish+FORECOURT && start+40 > road.finish) || controls.some(here) || openings.some(here) || streetNames.some(([at])=>here(at)) ||
      tapers.some(t=>t.d>=start-16 && t.d<start+77) ||
      (start>=road.station-40 && start<road.station+120) || here(road.maju) ||
      (road===BUKIT && (start===2360 || start===3040 || turns.some(([at])=>here(at))))) return unique;
  const a=verge(start,-1,road), b=verge(start,1,road);
  if(a!==verge(start+40,-1,road) || b!==verge(start+40,1,road)) return unique;
  return 'width'+a+','+b+(divided(road,start)?'dual':'')+(rail(road,start)?'rail':'');
}

/** Keep façades, railings and people on the same pavement as the kerb.
 * Long spans across the road stretch at the middle, never at the supports. */
export function fitBlock(B:Builder,start:number,road:RoadPlan, fixed?:[number,number]) {
  const {tapers}=layout(road);
  // The opposing carriageway and merge arrows are already in road coordinates.
  const end=B.vertexCount;
  // The train and station share a fixed guideway. Continue it over
  // cross streets without putting support columns in the intersection.
  if(rail(road,start)) {
    const beam={c:'#b9b9b3',r:.9};
    B.box(6.3,8.6,-20,.8,1.3,40,beam);
    for(const z of [-8,-32]) {
      if(road.junctions.some(d=>Math.abs(d-(start-z))<9)) continue;
      B.box(6.3,0,z,1,7.5,1,beam);
      B.box(6.3,7.5,z,2.2,1.1,1.3,beam);
    }
  }
  const median=B.vertexCount;
  if (divided(road,start)) {
    B.box(8.6,-.12,-20,8.4,.12,40,{c:'#575866'});
    B.box(4.91,0,-20,.82,.43,40,{c:'#ebdbb1'});
    for(let i=0;i<8;i++) B.box(4.91,.43,-2.5-i*5,.72,.41,4.6,{c:'#468245'});
    for(const x of oppositeLines(road,start)) for(let i=0;i<5;i++)
      B.box(x,.004,-4-i*8,.12,.01,3.4,white);
  }
  const markings=B.vertexCount;
  for(const {d,side} of tapers) {
    const old=lanesAt(road,d-1);
    const x=2.4*(side<0?old[0]:old[old.length-1]);
    for(const lead of [32,20]) {
      const z=start-d+lead;
      if(z>0 || z<=-40) continue;
      // Reflect a diagonal arrow into the closing lane. Keep its winding up.
      const point=(a:number,b:number):[number,number,number] =>
        [x-side*(.73*a+.39*b),.024,z+.7*a-1.36*b];
      const stripe=(a:number,b:number,c:number,e:number,f:number,h:number,j:number,k:number)=>{
        const p=point(a,b), q=point(c,e), r=point(f,h), t=point(j,k);
        B.quad(p,side<0?q:t,r,side<0?t:q,{c:'#ffcb35',g:.55});
      };
      stripe(-.16,-1.3,.16,-1.3,.16,.45,-.16,.45);
      stripe(-.8,.24,0,.46,0,1.15,-.8,.25);
      stripe(0,.46,.8,.24,.8,.25,0,1.15);
    }
  }
  const g=B.build();
  const p=g.getAttribute('position');
  for (let i=0;i<end;i++) {
    if(fixed && i>=fixed[0] && i<fixed[1]) continue;
    const x=p.getX(i), d=start-p.getZ(i);
    const offset=verge(d,Math.sign(x),road) + (x>0 && divided(road,start) ? 8.0 : 0);
    p.setX(i,x+offset*Math.min(1,Math.abs(x)/2.65));
  }
  // The median follows the right kerb on narrower two-way streets.
  for(let i=median;i<markings;i++)
    p.setX(i,p.getX(i)+verge(start-p.getZ(i),1,road));
  return g;
}

function light(B:Builder,x:number,y:number,z:number,stop:boolean) {
  B.box(x,y-.08,z,.73,1.87,.25,{c:'#f3d271'});
  B.box(x,y-.03,z+.06,.65,1.77,.24,black);
  for (let i=0;i<3;i++) {
    const h=y+.31+i*.54, lit=i===(stop?2:0);
    B.box(x,h+.213,z+.26,.51,.05,.32,black);
    B.at(lens,x,h,z+.2,lit ? {c:stop?'#ff3022':'#05ff95',g:6} : {c:['#123532','#493123','#4c1b20'][i]},
      0,0,0,[.209,.209,.075]);
  }
}

// Signals face the closed course. Green for runners, red for the held side roads.
function signals(B:Builder,z:number,crossing:boolean) {
  for (const s of [-1,1]) {
    const x=s*4.89;
    B.cyl(x,0,z,.105,.075,6.95,steel);
    for(let i=0;i<7;i++) B.cyl(x,.16+i*.26,z,.13,.13,.26,i%2?black:{c:'#ffc632'});
    B.rod([x,6.85,z],[s*2.86,6.85,z],.084,steel);
    B.rod([x,6.03,z],[s*3.77,6.85,z],.041,steel);
    light(B,s*3.1,5.13,z,false);
    if(crossing) {
      // Walk symbol, fixed at head height on both pavements.
      const g={c:'#57ffb2',g:5};
      B.box(x,2.06,z,.69,1.02,.35,black);
      B.at(lens,x,2.93,z+.19,g,0,0,0,.087);
      B.rod([x,2.79,z+.2],[x,2.52,z+.2],.05,g);
      for (const t of [-1,1]) {
        B.rod([x,2.52,z+.2],[x+t*.18,2.24,z+.2],.038,g);
        B.rod([x,2.76,z+.2],[x+t*.18,2.67+t*.06,z+.2],.033,g);
      }
    } else light(B,x,2.48,z,false);
  }
}

// Two glimpses of Sungai Klang. Recess the water below the footway
// and leave the banks open all the way to the far skyline.
function river(B:Builder,A:Record<string,Region>,side:number,front:number,back:number) {
  const width=front-back, z=(front+back)/2;
  B.box(side*6,0,z,3.2,.15,width,{c:'#bba68c'});
  B.box(side*7.2,-2,z,.8,2.34,width,{c:'#a29984'});
  B.box(side*29,-1.9,z,45,.1,width,{c:'#347f88',r:.12});
  for(const d of [front,back]) {
    B.box(side*29,-2,d,44,2.25,.55,{c:'#908e85'});
    B.box(side*29,.25,d,44,.54,.85,{c:'#407763'});
  }
  for(const h of [.35,.67,1]) B.box(side*7.05,h,z,.1,.075,width,{c:'#86b1b7',m:.5});
  for(let i=1;i<width;i+=2) {
    B.box(side*7.05,.18,front-i,.16,.98,.15,steel);
    if(i%6===1) B.box(side*7.05,1.16,front-i,.22,.13,.23,{c:'#ffe7a2',g:2});
    B.box(side*(11+(i*7)%27),-1.78,front-i,4,.018,.13,{c:'#77abb1',r:.2});
  }
  B.box(side*57,-2,z,12,31,width+3,{tex:A.glass1,c:'#96b9bd'});
  B.box(side*57,29,z,12.3,.55,width+3,white);
}

/** Open the block at the actual crossing, with held traffic, corner shops,
 * hatched barricades, and the opposite kerb visible down the side street. */
export function crossStreet(B:Builder,A:Record<string,Region>,start:number,road:RoadPlan) {
  const {openings}=layout(road);
  if(road===BUKIT && start===3040) {
    for(const side of [-1,1]) river(B,A,side,0,-40);
    return true;
  }
  const at=openings.find(d=>d>=start && d<start+40);
  if(at===undefined) return false;
  const z=Math.max(-34,Math.min(-6,start-at));
  for(const side of [-1,1]){
    const only=road.openings.find(([d])=>d===at)?.[1];
    const open=!only || side===only;
    const bridge=road===BUKIT && start===2360;
    const span=bridge ? 40+z+5.7 : 40;
    B.box(side*22,-.14,-40+span/2,36,.13,span,{c:'#585a66'});
    if(open) {
      for (const k of [-1,1]) {
        B.box(side*19,.008,z+k*4.9,29,.01,.13,white);
        for(let j=0;j<6;j++) B.box(side*(9+j*5),.009,z+k*1.65,2.25,.01,.12,white);
        B.box(side*5.15,.2,z+k*2.35,.16,.92,4.6,{tex:A.stripes});
        B.box(side*5.15,1.12,z+k*2.35,.17,.06,4.6,white);
        B.cyl(side*5.15,1.19,z+k*4.4,.105,.105,.2,{c:'#ff9a0b',g:13});
      }
      B.cyl(side*10,0,z-5.18,.1,.08,4.5,steel);
      if(road.junctions.includes(at) || road===TAR) light(B,side*10,2.7,z-5.18,true);
      // Keep a clear view down the road past the first car.
      const x=side*13, t=z+side*2.1;
      B.box(x,.28,t,4.1,.8,1.8,{c:'#c8303e'});
      B.box(x+.21,1.08,t,2.2,.61,1.65,{c:'#1d3451',r:.21});
      B.box(x+.21,1.69,t,2.27,.08,1.7,white);
      for(const a of [-1,1]) {
        B.box(x+a*1.33,.01,t,.63,.63,1.87,black);
        B.box(x-side*2.06,.65,t+a*.61,.04,.24,.45,{c:'#fff5b3',g:2});
      }
    }
    const parts=open ? [[0,z+5.7],[z-5.7,-40]] : [[0,-40]];
    for(const [front,back] of parts) {
      if(bridge && front===0) { river(B,A,side,front,back); continue; }
      const w=front-back, mid=(front+back)/2;
      if(w<.2) continue;
      // Continue the opposite carriageway to both stop lines, including
      // the part of each corner block between the crossing and its seam.
      const gap = side===1 && road.divided.some(([a,b])=>(at===b && front===0) || (at===a && back===-40)) ? 8 : 0;
      if (gap) {
        B.box(8.6,-.12,mid,8.4,.12,w,{c:'#575866'});
        B.box(4.91,0,mid,.82,.43,w,{c:'#ebdbb1'});
        for(const x of oppositeLines(road,start)) for(let t=front-4;t>back+1.7;t-=8)
          B.box(x,.004,t,.12,.01,3.4,white);
      }
      B.box(gap+side*19.2,0,mid,29.6,.15,w,{c:'#927e77'});
      if(w<4) continue;
      B.box(gap+side*16.4,.15,mid,15,5.5,w,{c:'#dfc299'},
        {nx:{tex:A.shop2},px:{tex:A.shop2},pz:{tex:A.shop3}});
      B.box(gap+side*16.4,5.65,mid,15,12,w,{tex:A.band1,c:'#f4ddb9'});
      B.box(gap+side*8.55,4,mid,1.6,.42,w,{c:side===1?'#e35535':'#198a8e'});
      B.box(gap+side*17,17.65,mid,13,22,w,{tex:A.glass1,c:'#accfe7',r:.3});
      B.box(gap+side*17,39.65,mid,13.25,.45,w,white);
    }
  }
  return true;
}

export function streetDetails(B:Builder,A:Record<string,Region>,start:number,road:RoadPlan) {
  const {streetNames,controls,tapers}=layout(road);
  const here=(at:number)=>at>=start && at<start+40;
  if(road===BUKIT) for(const [at,dir] of turns) {
    if(!here(at)) continue;
    const z=start-at, side=dir||1, x=side*5.45;
    B.cyl(x,0,z,.077,.065,3.6,steel);
    B.box(x,2.03,z,1.66,1.66,.15,black);
    B.box(x,2.1,z+.08,1.52,1.52,.025,{c:'#ffca28',g:.52});
    const arrow={c:'#14233f'};
    const mark=(a:number,b:number,c:number,d:number)=>
      B.rod([x+a,2.86+b,z+.13],[x+c,2.86+d,z+.13],.096,arrow,6);
    if(dir) {
      mark(-.25*dir,-.47,-.25*dir,.17);
      mark(-.25*dir,.17,.45*dir,.17);
      for(const k of [-1,1]) mark(.45*dir,.17,.13*dir,.17+k*.31);
    } else {
      mark(0,-.5,0,.46);
      for(const k of [-1,1]) mark(0,.46,.34*k,.08);
    }
  }
  for(const [at,name,side] of streetNames) {
    if(!here(at)) continue;
    const z=start-at+6;
    B.cyl(side*5.1,0,z,.084,.074,4.1,steel);
    B.box(side*6.28,3.25,z,3.66,.83,.13,black,{pz:{tex:A['n_'+name],g:.65}});
  }
  for (const d of controls) {
    if(!here(d)) continue;
    const z=start-d;
    if(road.islands.includes(d)) {
      for(const s of [-1,1]){
        B.cyl(s*4.83,0,z,.05,.05,2.45,steel);
        B.box(s*4.83,2.4,z,.66,.66,.1,{c:'#224d89'});
        B.rod([s*4.83-.23,2.53,z+.07],[s*4.83,2.92,z+.07],.04,white);
        B.rod([s*4.83+.23,2.53,z+.07],[s*4.83,2.92,z+.07],.04,white);
      }
    } else signals(B,z,road.lights.includes(d));
  }
  for(const {d,side} of tapers) {
    for(let i=-3;i<=3;i++){
      const at=d+5*i;
      if(!here(at)) continue;
      const x=side*3.93, z=start-at;
      B.box(x,.01,z,.33,.06,.33,black);
      B.cyl(x,.06,z,.16,.038,.56,{c:'#ff5c18',g:.44});
      B.cyl(x,.31,z,.117,.091,.11,white);
    }
  }
  // Elevated Ampang / Sri Petaling viaduct, on the station side of Raja Laut.
  if(start>=road.station-40 && start<road.station+120) {
    B.box(-7.5,8.3,-20,3.6,1.1,40,{c:'#b5bec0'});
    B.box(-7.5,9.4,-20,2.7,.21,40,steel);
    for(const z of [-4,-32]) {
      B.box(-7.5,.15,z,1.16,7.5,1.4,{c:'#c3bebb'});
      B.box(-7.5,7.65,z,3.2,.65,1.7,steel);
    }
    if(start===road.station || start===road.station+40) {
      B.box(-7.5,12.5,-20,5.6,.36,40,{c:'#127e8c'});
      for(let i=0;i<8;i++) B.box(-5.6,9.6,-2-i*5,.13,3,.14,white);
      B.box(-5.76,7.06,-7,3.9,.78,.15,black,{pz:{tex:A.n_bandaraya,g:.88}});
    }
  }
  // The monorail crosses the approach to Maju, rather than following
  // the entire length of Sultan Ismail on this short loop.
  if(here(road.maju)) {
    B.box(0,8.65,start-road.maju,90,1.25,.88,{c:'#bbc5ce'});
    for(const s of [-1,1]) {
      B.box(s*7.9,.1,start-road.maju,1.25,8.55,1.25,steel);
      B.box(s*7.9,7.95,start-road.maju,1.55,.7,2.8,white);
    }
  }
}
