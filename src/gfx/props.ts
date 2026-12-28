import * as THREE from 'three';
import { Builder, type Look } from './builder';
import type { Region } from './atlas';
import { COOKIES, TIERS } from '../sim/collection';
import { SPEC, RAMP, type Kind } from '../sim/course';
import { rng } from '../sim/rng';

type Atl = Record<string, Region>;
const PAINT = ['#bf1732', '#059896', '#1643ae'];
const sph = new THREE.SphereGeometry(1, 12, 8);

function wheels(B: Builder, z: number[], hw: number, R = 0.33) {
  for (const zz of z) for (const s of [-1, 1]) {
    B.at(new THREE.CylinderGeometry(R, R, 0.24, 18), s * (hw - 0.1), R, zz, { c: '#0b0b0c', r: 0.9 }, 0, 0, Math.PI / 2);
    B.at(new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.26, 10), s * (hw - 0.1), R, zz, { c: '#aab0b8', r: 0.25, m: 1 }, 0, 0, Math.PI / 2);
  }
}
/** Side profile extruded across the car's width. Points are [distance from the rear, height]. */
function hull(B: Builder, pts: [number, number][], w: number, k: Look, bevel = 0.09) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -(w - bevel * 2) / 2);
  B.at(g, 0, 0, 0, k, 0, Math.PI / 2, 0); // +x (rear→front) becomes −z, the direction of travel
}
// Both sides face the nose (-Z). Double-sided rendering mirrors the far
// side naturally. Keep the inset tyre volumes for low rear views.
function profile(B: Builder, A: Atl, id: number, x: number, length: number, height: number) {
  for (const side of [-1,1]) {
    const tex = A['profile'+id];
    const car = id!==3 && id!==4;
    // Tuck the windows into the roofline. The taxi light is already on
    // the raked rear graphic, so end its side art at the white roof.
    const top = id===2 ? .9 : 1, split = car ? .59 : 1;
    const v = (t:number)=>tex.v0+(tex.v1-tex.v0)*t;
    const y = (t:number)=>(height+.05)*t-.018;
    B.panel({...tex,v1:v(split)},side*x,y(0),-length/2,length+.23,y(split)-y(0),Math.PI/2,.55);
    if (car) {
      const z = -length-.115;
      B.quad([side*x,y(split),.115],[side*x,y(split),z],
        [side*.763,y(top),z],[side*.763,y(top),.115],
        {tex:{...tex,v0:v(split),v1:v(top)},s:-3,g:.55,r:1});
    }
  }
}
// End the rear illustration at the bumper so only the axle-mounted
// wheels meet the road. Wrap the glass over the rake of the rear pillars.
function rear(B:Builder, tex:Region, width:number, height:number, z:number,
              crop:number, rake=0, light=.58) {
  const v = (t:number)=>tex.v0+(tex.v1-tex.v0)*t;
  const half = width/2;
  const split = rake ? .61 : 1;
  B.panel({...tex,v0:v(crop),v1:v(split)},0,height*crop,z,width,height*(split-crop),0,light);
  if (rake) {
    B.quad([-half,height*split,z],[half,height*split,z],[half,height,z-rake],[-half,height,z-rake],
      {tex:{...tex,v0:v(split)},s:-3,g:light,r:1});
  }
}
function car(B: Builder, A: Atl, v: number, taxi: boolean) {
  const paint = taxi ? PAINT[0] : PAINT[v];
  const L = taxi ? 4.2 : 3.9, k: Look = { c: paint, r: 0.16, m: 0.35 }, glass: Look = { c: '#203650', r: 0.04, m: 0.2 };
  hull(B, [[0.12, 0.3], [0.08, 0.86], [0.3, 0.95], [L - 1.1, 0.95], [L - 0.2, 0.76], [L - 0.08, 0.4], [L - 0.2, 0.24], [0.3, 0.24]], 1.72, k);
  hull(B, taxi ? [[0.55, 0.95], [1.05, 1.42], [2.35, 1.45], [3.1, 0.95]] : [[0.2, 0.95], [0.5, 1.4], [2.05, 1.46], [2.85, 0.95]], 1.5, glass, 0.07);
  B.box(0, 1.46, taxi ? -1.7 : -1.28, 1.55, 0.052, taxi ? 1.47 : 1.73, taxi ? {c:'#fff7ea'} : k);
  // Oncoming variants show the bonnet. Keep trim clear of the bevel
  // and use the original paint, glass and warm lamps on both approaches.
  const nose=-L-.016, rubber={c:'#10192a',r:.4},chrome={c:'#ced3ce',m:.48,r:.32};
  B.box(0,.48,nose,.87,.24,.05,rubber);
  for(const y of [.55,.645])B.box(0,y,nose-.028,.82,.014,.014,chrome);
  B.box(0,.32,nose+.018,1.51,.108,.068,rubber);
  B.box(0,.335,nose-.023,.39,.108,.04,{c:'#f7edcd',g:.32});
  B.box(0,.73,nose+.008,1.41,.026,.044,chrome);
  B.box(0,.605,nose-.036,.094,.094,.022,chrome);
  const wind=taxi?-3.20:-2.97, roof=taxi?-2.50:-2.20;
  B.quad([.69,1.02,wind],[-.69,1.02,wind],[-.64,1.45,roof],[.64,1.45,roof],{c:'#294263',r:.23,m:.17});
  B.quad([.02,1.02,wind-.01],[-.28,1.02,wind-.01],[-.59,1.45,roof-.01],[-.29,1.45,roof-.01],{c:'#3d5a7e',r:.23});
  for(const side of [-1,1]){
    B.box(.619*side,.54,nose,.366,.19,.043,rubber);
    B.box(.622*side,.587,nose-.021,.326,.111,.034,{c:'#fff4d8',g:4.2});
    B.box(.717*side,.55,nose-.026,.129,.035,.037,{c:'#ffad37',g:1.3});
    B.box(.651*side,.344,nose-.02,.114,.04,.037,{c:'#fff1cd',g:.97});
    B.rod([side*.709,.985,wind],[side*.662,1.451,roof],.043,k);
    B.box(side*.869,1.014,wind+.167,.178,.088,.16,k);
  }
  if(taxi)B.box(0,1.514,-1.84,.59,.156,.275,{c:'#ffbf3b',g:1.15});
  B.box(0, 0.28, -0.04, 1.6, 0.2, 0.12, { c: '#1a1c20' });
  B.box(0, 0.12, -L / 2, 1.5, 0.12, L - 0.6, { c: '#08080a' });
  const id = taxi ? 2 : [0,1,5][v];
  wheels(B, [taxi ? -.92 : -.69, -L + .64], .82, .295);
  profile(B,A,id,.88,L,taxi?1.68:1.57);
  rear(B,A['vehicle'+id],1.91,taxi?1.74:1.59,.08,id===5?.093:.132,taxi?1.11:.54);
  // Two-tone tailgate, roof spoiler and glass catching the sky.
  B.box(0, .82, -.032, 1.58, .038, .075, { c:'#ffcd7c', r:.28 });
  B.box(0, .42, -.016, 1.55, .044, .09, { c:'#23304a' });
  B.box(0, 1.46, taxi?-.96:-.43, 1.56, .055, .24, taxi ? {c:'#fff7ea'} : k);
  for (const x of [-.7,.7]) {
    B.rod([x,.92,taxi?-.45:-.15],[x,1.47,taxi?-1:-.48],.055,k);
    B.box(x, .32, .035, .17,.044,.06,{c:'#ff482d',g:.85});
  }
  B.box(0,1.37,taxi?-.89:-.38,.55,.04,.08,{c:'#ff231f',g:2});
}

function build(kind: Kind, v: number, A: Atl): THREE.BufferGeometry {
  const B = new Builder(A.blank), S = SPEC[kind], r = rng(v + 1);
  const T = (n: string, k: Look = {}): Look => ({ tex: A[n], ...k });
  switch (kind) {
    case 'car': car(B, A, v, false); break;
    case 'taxi': car(B, A, v, true); break;
    case 'van': {
      const p: Look = { c: '#ffae17', r: 0.3 };
      hull(B, [[0, 0.32], [0, 2.02], [3.5, 2.08], [4.35, 1.1], [4.7, 0.95], [4.7, 0.3]], 1.86, p);
      for (const s of [-1, 1]) { B.box(s * 0.94, 1.2, -3.5, 0.04, 0.55, 0.9, { c: '#0a0f16', r: 0.05 }); B.box(s * 0.66, 0.6, -4.8, 0.3, 0.2, 0.1, { c: '#fff4d8', g: 6 }); }
      B.box(0,1.94,.1,1.75,.07,.09,{c:'#ff5442',g:.5});
      B.box(0,.29,.11,1.86,.13,.15,{c:'#15243d'});
      B.box(0,1.2,.12,.06,.66,.05,p);
      rear(B,A.vehicle3,2.12,2.26,.20,.108,0,.55);
      profile(B,A,3,.97,4.8,2.22);
      wheels(B, [-.95, -3.77], .91, .32); break;
    }
    case 'bus': {
      const L = S.len, side = T('busside', { r: 0.25 });
      B.box(0, 0.35, -L / 2, 2.2, 2.65, L, { c: '#f2f2f0', r: 0.25 }, { px: side, nx: side, pz: T('busback', { r: 0.25, g: 0.05 }), nz: { c: '#10161c', r: 0.1 } });
      B.box(0, 3, -L * 0.62, 1.6, 0.2, 2.6, { c: '#d8dade' }); B.box(0, 0.2, -L / 2, 2, 0.2, L - 0.4, { c: '#0a0a0c' });
      for (const s of [-1, 1]) { B.box(s * 0.92, 0.85, 0.02, 0.22, 0.45, 0.06, { c: '#ff1a10', g: 3 }); B.box(s * 0.8, 0.7, -L, 0.4, 0.22, 0.08, { c: '#fff4d8', g: 7 }); B.box(s * 0.7, 2.86, 0.02, 0.2, 0.09, 0.05, { c: '#ff8a10', g: 3 }); }
      rear(B,A.vehicle4,2.45,3.17,.085,.078,0,.66);
      B.box(0, 0.5, 0.02, 0.5, 0.13, 0.03, { c: '#fff' }, { pz: T('plate') });
      profile(B,A,4,1.115,L,3.14);
      wheels(B, [-2.38, -L + 2.85], 1.05, .42); break;
    }
    case 'lorry': {
      const L = S.len, H = S.y1, w = 2.1, side = T('lorry', { r: 0.5 });
      B.quad([-w / 2, 0.02, 0], [w / 2, 0.02, 0], [w / 2, H, -RAMP], [-w / 2, H, -RAMP], T('ramp', { r: 0.45, g: 0.1 }));
      for (const s of [-1, 1]) { B.rod([s * 1.05, 0.06, 0], [s * 1.05, H, -RAMP], 0.06, { c: '#ffcf1a', g: 1.6 }); for (const t of [0.4, 0.7, 1]) B.rod([s * 0.98, 0, -RAMP * t], [s * 0.98, H * t, -RAMP * t], 0.05, { c: '#666' }); }
      const Lb = L - RAMP; B.box(0, 0.75, -RAMP - Lb / 2, w, H - 0.75, Lb, { c: '#17756b' }, { px: side, nx: side, py: T('ramp', { c: '#a8a29a' }) }); B.box(0, 0.45, -RAMP - Lb / 2, 1.6, 0.3, Lb, { c: '#101012' });
      for (const s of [-1, 1]) { B.box(s * 1.06, H - 0.02, -RAMP - Lb / 2, 0.07, 0.08, Lb, { c: '#ffb020', g: 1.8 }); B.box(s * 0.85, 0.55, -RAMP + 0.03, 0.3, 0.2, 0.06, { c: '#ff1a10', g: 3 }); }
      for (const s of [-1,1]) {
        const x = s * 1.065;
        B.box(x,.75,-RAMP-Lb/2,.044,.135,Lb,{c:'#19243d'});
        for(let z=.35;z<Lb;z+=.8) B.box(s*1.09,.77,-RAMP-z,.025,.082,.36,{c:'#ffdf7c',g:.68});
        for(let z=1;z<Lb;z+=2) B.box(x,.9,-RAMP-z,.035,H-.96,.075,{c:'#a1bfce',m:.58});
      }
      wheels(B, [-RAMP - 1.2, -RAMP - 2.2, -L + 2, -L + 1], 1.08, 0.44); break;
    }
    case 'stall':
      B.panel(A.cart,0,0,-.55,2.18,S.y1);
      break;
    case 'barrier':
      for (const x of [-0.52, 0.52]) hull2(B, x, A);
      B.box(0,.19,.025,2.08,.69,.06,{c:'#15213b'},{pz:T('jump',{g:.52})});
      for (const x of [-0.8, 0.8]) { B.box(x, 0.88, -0.25, 0.13, 0.17, 0.1, { c: '#ffa010', g: 7 }); }
      break;
    case 'beam': {
      for (const s of [-1, 1]) { B.box(s * 1.1, 0, -0.25, 0.14, 3.1, 0.14, { c: '#ffb81a', r: 0.5 }); B.box(s * 1.1, 0, -0.25, 0.5, 0.12, 0.7, { c: '#333' }); B.at(sph, s * 1.1, 3.16, -0.25, { c: '#ff3010', g: 7 }, 0, 0, 0, 0.09); }
      B.box(0, 1.15, -0.25, 2.2, 1.12, 0.12, { c: '#ffc414' }, { pz: T('beam', { g: 0.25 }) }); B.box(0, 2.45, -0.25, 2.2, 0.22, 0.12, T('stripes', { g: 0.2 })); B.box(0, 2.9, -0.25, 2.2, 0.1, 0.1, { c: '#ffb81a' }); break;
    }
    case 'trench': {
      B.box(0, 0.0, -1.2, 2.05, 0.03, 2.3, { c: '#110f22', r: 1 }); for (const s of [-1, 1]) { B.box(s * 1.05, 0, -1.2, 0.1, 0.12, 2.5, { c: '#ffc414', g: 0.7 }); B.box(0, 0, -1.2 + s * 1.2, 2.2, 0.12, 0.1, { c: '#ffc414', g: 0.7 }); }
      for (const [x, z] of [[-1, 0], [1, 0], [-1, -2.4], [1, -2.4]]) { B.cyl(x, 0.04, z, 0.17, 0.035, 0.62, { c: '#ff5a10', g: 0.5 }, 10); B.cyl(x, 0.25, z, 0.115, 0.085, 0.12, { c: '#fff', g: 0.8 }, 10); B.box(x, 0, z, 0.38, 0.05, 0.38, { c: '#ff5a10' }); }
      B.quad([-.95,.026,-.14],[.95,.026,-.14],[.95,.026,-1.12],[-.95,.026,-1.12],T('jump',{g:.6}));
      for (let i = 0; i < 9; i++) B.at(sph, -0.8 + r() * 1.6, 0, -0.3 - r() * 1.8, { c: '#3a2c20' }, 0, 0, 0, 0.1 + r() * 0.08); break;
    }
    case 'bike':
      B.panel(A.rider,0,0,-.36,1.02,S.y1);
      break;
  }
  return B.build();
}
function hull2(B: Builder, x: number, A: Atl) {
  const s = new THREE.Shape([[-0.25, 0], [0.25, 0], [0.22, 0.2], [0.1, 0.42], [0.08, 0.88], [-0.08, 0.88], [-0.1, 0.42], [-0.22, 0.2]].map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5);
  B.at(g, x, 0, -0.25, { c: x < 0 ? '#ff4a12' : '#f6f4ee', r: 0.35, g: 0.12 }, 0, Math.PI / 2, 0); B.box(x, 0.46, -0.16, 0.9, 0.36, 0.02, { tex: A.stripes, g: 0.35 });
}

/** A bright halo separates a collectible recipe from an ordinary trail chip. */
function reward(A: Atl, index: number, size: number, ring?: string, recipe=false) {
  const b = new Builder(A.blank);
  b.panel(A[(recipe?'recipe':'treat')+index],0,-size/2,0,size,size,0,.88);
  if (ring) {
    if (recipe) b.at(new THREE.TorusGeometry(size*.534,.052,5,44),0,0,-.065,{c:'#221534',g:.22});
    b.at(new THREE.TorusGeometry(size*(recipe?.534:.52),recipe?.032:.024,5,44),0,0,-.035,{c:ring,g:recipe?1.25:2.3});
  }
  return b.build();
}
export const cookieGeo = (A: Atl, k: number,slot=k) => reward(A,slot,1.18,TIERS[COOKIES[k].rarity].colour,true);
/** A two-tone pointer for the special cookies. Draw in the road's coordinate
 * system so the tip follows the cookie through corners and over hills. */
export function cookiePointer(A: Atl) {
  const b = new Builder(A.blank);
  function chevron(w:number, y:number, h:number, z:number, c:string, g:number) {
    const top = y+w*.62;
    b.quad([-w,top,z],[0,y,z],[0,y+h,z],[-w,top+h,z],{c,g});
    b.quad([0,y,z],[w,top,z],[w,top+h,z],[0,y+h,z],{c,g});
  }
  chevron(.57,0,.39,0,'#421d16',.25);
  chevron(.49,.085,.24,.04,'#ffad19',1);
  chevron(.49,.26,.07,.08,'#fff4c4',1.5);
  return b.build();
}
export const chipGeo = (A: Atl) => reward(A,10,.67);
export const powerGeo = (kind: string, A: Atl) => reward(A,kind==='teh'?12:kind==='magnet'?13:14,1.14,'#56ffe4');
/** A few looks per obstacle, built once and reused. */
export function propGeos(A: Atl) {
  const n: Record<Kind, number> = { barrier: 1, trench: 1, beam: 1, car: 3, taxi: 1, van: 1, bus: 1, stall: 1, lorry: 1, bike: 1 };
  return Object.fromEntries((Object.keys(n) as Kind[]).map((k) => [k, Array.from({ length: n[k] }, (_, i) => build(k, i, A))])) as Record<Kind, THREE.BufferGeometry[]>;
}
