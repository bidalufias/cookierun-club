import { type RoadPlan } from '../sim/dbkl';
import { FORECOURT, crossStreet, fitBlock, streetDetails } from './dbkl';
import { ACCENT } from './district';
import * as THREE from 'three';
import { Builder, type Look } from './builder';
import type { Region } from './atlas';
import { rng, pick, type Rng } from '../sim/rng';
import { SHOPS } from '../sim/shop';
import type { RouteId, Sight, StreetId } from '../sim/route';
import { SURF } from './surfaces';

export const CHUNK = 40;
type C = THREE.ColorRepresentation;
/** The air of a street: its light, haze, wetness and weather, by night and by day. */
export interface Mood {
  sky: [C, C]; fog: C; dens: number; neonA: C; neonB: C; lamp: C; wet: number; rain: number;
  day: { sky: [C, C]; fog: C; dens: number; sun: C; sunI: number; amb: C; ambI: number; wet: number; over: number };
}
export const MOODS: Record<StreetId, Mood> = {
  rl: { sky: ['#0d1c52', '#5a5ca6'], fog: '#3d4785', dens: 0.0060, neonA: '#ff5a3a', neonB: '#2a9dff', lamp: '#ffb070', wet: 0.55, rain: 0, day: { sky: ['#1668c4', '#8fd0ec'], fog: '#c3e4ea', dens: 0.0034, sun: '#fff0d6', sunI: 4.6, amb: '#b4d2ff', ambI: 2.1, wet: 0.12, over: 0 } },
  si: { sky: ['#0b1b58', '#4c6fb8'], fog: '#34539a', dens: 0.0058, neonA: '#ff2a86', neonB: '#3a7dff', lamp: '#e4dcff', wet: 0.85, rain: 0, day: { sky: ['#1c62c4', '#a8d6ea'], fog: '#e6e4d0', dens: 0.0033, sun: '#ffdca6', sunI: 5.0, amb: '#c8d0f4', ambI: 2.0, wet: 0.2, over: 0 } },
  tu: { sky: ['#101d4c', '#7a5c92'], fog: '#51477c', dens: 0.0062, neonA: '#ff3a1e', neonB: '#a06bff', lamp: '#ff9a4a', wet: 0.6, rain: 0, day: { sky: ['#2272c6', '#a5d8e6'], fog: '#d6e4dc', dens: 0.0036, sun: '#ffe8c0', sunI: 4.8, amb: '#cfd8f0', ambI: 2.0, wet: 0.1, over: 0.1 } },
  tr: { sky: ['#101d4c', '#7a5c92'], fog: '#5a4672', dens: 0.0064, neonA: '#ff9a2a', neonB: '#ff3a6e', lamp: '#ffa850', wet: 0.45, rain: 0, day: { sky: ['#2272c6', '#a5d8e6'], fog: '#e6e0c8', dens: 0.0040, sun: '#ffd9a0', sunI: 5.0, amb: '#cfd8f0', ambI: 2.0, wet: 0.1, over: 0.05 } },
  dw: { sky: ['#111c3a', '#46557c'], fog: '#364364', dens: 0.0076, neonA: '#ff9a3c', neonB: '#ffc070', lamp: '#ffc890', wet: 1, rain: 1, day: { sky: ['#5f7488', '#a9b9c0'], fog: '#aebcc1', dens: 0.0078, sun: '#dfe6ee', sunI: 1.3, amb: '#c4d0dc', ambI: 2.9, wet: 1, over: 1 } },
  am: { sky: ['#0a2450', '#3d7f98'], fog: '#2c5a78', dens: 0.0056, neonA: '#30d0a0', neonB: '#3a9dff', lamp: '#ffd8a0', wet: 0.7, rain: 0, day: { sky: ['#1470c8', '#94dbe8'], fog: '#c4e8e0', dens: 0.0032, sun: '#fff0c8', sunI: 4.9, amb: '#bfe0ee', ambI: 2.1, wet: 0.45, over: 0.15 } },
};

const X0 = 8.2;
const sph = new THREE.SphereGeometry(1, 8, 6), dot = new THREE.OctahedronGeometry(1);
const PASTEL = ['#e8b84a', '#7fb8a8', '#d98a72', '#a9c4d6', '#e6d7b0', '#c9788a', '#8fae78', '#efe6d2', '#6f9fb8'];

const leaves: THREE.BufferGeometry[] = [];
/** A tree crown: cards of real leaf shapes in clumps, lit as one soft mass so the sun picks out the top and shows through the edges. */
function canopy(v: number, far: boolean, small = false) {
  const id = v + (small ? 6 : far ? 3 : 0); if (leaves[id]) return leaves[id];
  const q = rng(77 + v), P: number[] = [], N: number[] = [], C: number[] = [], T: number[] = [], I: number[] = [], c = new THREE.Color(), a = new THREE.Color('#2c5526'), b = new THREE.Color('#86ab3c'), n = new THREE.Vector3(), w = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
  const clumps = small ? 4 : 13, cards = small ? 5 : far ? 6 : 15;
  for (let i = 0; i < clumps; i++) {
    const t = i / clumps, ang = i * 2.4 + q(), R = 1.6 * Math.sqrt(1 - (t * 1.05 - 0.3) ** 2) * (0.55 + q() * 0.5), cy = 0.15 + t * 2.0, s = 0.6 + q() * 0.4, tone = q() * 0.3;
    for (let k = 0; k < cards; k++) {
      const u = q() * 2 - 1, f = q() * 6.283, e = Math.sqrt(1 - u * u); n.set(Math.cos(f) * e, u, Math.sin(f) * e);
      const cx = Math.cos(ang) * R + n.x * s * 0.8, yy = cy + n.y * s * 0.6, cz = Math.sin(ang) * R + n.z * s * 0.8, h = (small ? 0.9 : far ? 0.85 : 0.56) * (0.8 + q() * 0.5);
      X.set(q() - 0.5, (q() - 0.5) * 0.7, q() - 0.5).cross(n).normalize(); Y.crossVectors(n, X); const o = P.length / 3;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        w.set(cx, yy, cz).addScaledVector(X, x * h).addScaledVector(Y, y * h); P.push(w.x, w.y, w.z); T.push(x * 0.5 + 0.5, y * 0.5 + 0.5);
        c.copy(a).lerp(b, THREE.MathUtils.clamp(0.1 + n.y * 0.22 + t * 0.42 + tone, 0, 1)).multiplyScalar(0.55 + 0.45 * THREE.MathUtils.clamp((Math.hypot(w.x, w.y - 0.9, w.z) - 0.5) / 1.4, 0, 1)); C.push(c.r, c.g, c.b);
        w.y -= 0.7; w.normalize().multiplyScalar(0.7).addScaledVector(n, 0.5).normalize(); N.push(w.x, w.y, w.z);
      }
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  const g = new THREE.BufferGeometry(), A3 = (x: number[], z: number) => new THREE.Float32BufferAttribute(x, z); g.setAttribute('position', A3(P, 3)); g.setAttribute('normal', A3(N, 3)); g.setAttribute('color', A3(C, 3)); g.setAttribute('uv', A3(T, 2)); g.setIndex(I); return (leaves[id] = g);
}

function spectators(b: Builder, A: Record<string,Region>, i: number, x:number, y:number, z:number, h:number) {
  const side = Math.sign(x);
  b.panel(A['fans'+i],x,y,z,h*[.75,.79,.85][i],h,-side*.55,.45);
}

/** The arch, the crowd, and the reason you ran: a cart of warm cookies at the end of the street. */
// The runner crosses the shop forecourt, coasts a few metres and comes
// to rest at the counter. Keep a clear sightline through the final lanes.
export function buildFinish(A: Record<string, Region>, id:RouteId) {
  const B=new Builder(A.blank), cherry=SHOPS[id].theme==='cherry';
  const trim=cherry?'#79152a':'#0a382c', floor=cherry?'#b69a86':'#527163';
  const enamel={c:trim,r:.48}, edge={c:cherry?'#d5c5b8':'#ddbd71',r:.44,m:.4};
  const opal={c:'#ffe9b7',g:1.1}, light=cherry?'#ffe6c1':'#ffdb7f';
  // A continuous ceramic entrance, inlaid edge strips and a narrow finish
  // band. The middle stays clear so the last few pickups stand out.
  B.box(0,0,-FORECOURT/2,10,.035,FORECOURT,{c:floor,r:.63,s:SURF.paving});
  B.box(0,.035,-.34,10,.011,.68,enamel);
  for(let i=0;i<20;i++) {
    const x=(i-9.5)*.5;
    if(cherry) {
      B.box(x,.046,i%2?-.19:-.49,.49,.012,.295,{c:light});
    } else {
      B.quad([x-.21,.052,-.34],[x,.052,-.075],[x+.21,.052,-.34],[x,.052,-.605],{c:light});
    }
  }
  for(const z of [0,-.68])B.box(0,.046,z,10,.01,.05,edge);
  const globe=new THREE.SphereGeometry(.275,12,8);
  for(const side of [-1,1]){
    const x=side*4.65;
    B.box(x,.04,-FORECOURT/2,.7,.012,FORECOURT,enamel);
    for(const dx of [3.99,4.26])B.box(side*dx,.04,-(FORECOURT+.68)/2,.053,.012,FORECOURT-.68,edge);
    for(let i=0;i<6;i++) {
      const z=-10+i*6.2;
      B.cyl(x,0,z,.2,.15,.33,enamel);
      B.cyl(x,.33,z,.06,.05,1.98,enamel);
      B.cyl(x,2.31,z,.1,.15,.085,edge);
      if(cherry) B.at(globe,x,2.61,z,opal);
      else {
        B.cyl(x,2.395,z,.155,.155,.56,opal,12);
        B.cyl(x,2.955,z,.17,.16,.055,edge,12);
      }
      if(i%2) spectators(B,A,(i+side+2)%3,side*5.62,.13,z-2.6,1.96);
    }
  }
  globe.dispose();
  return B.build();
}

/** Forty metres of one street, both sides. A `sight` replaces the ordinary buildings with a real landmark, on the side it really stands. */
// Keep seeded choices identical in both views without constructing or
// immediately discarding close-up props for a distant block.
const omit=()=>{};
const skipDetails={panel:omit,at:omit,box:omit,rod:omit,cyl:omit,quad:omit};
export function buildChunk(kind: StreetId, seed: number, A: Record<string, Region>, far = false, sight?: Sight, start?:number, road?:RoadPlan) {
  const r = rng(seed * 7919 + kind.charCodeAt(0) * 31 + kind.charCodeAt(1));
  const B = new Builder(A.blank);
  /** Small props. Far blocks still roll the same dice, so the buildings match, but skip the detail. */
  const D = far ? skipDetails : B;
  const T = (n: string, k: Look = {}): Look => ({ tex: A[n], ...(n === 'plaster' ? { s: SURF.plaster, r: 0.9 } : {}), ...k });
  const lit = (n: string, g = 1.2): Look => ({ tex: A[n], r: 0.5, g });

  /** Facade panel facing the street on side s, spanning z0 (near) to z1 (far). */
  const F = (s: number, x: number, z0: number, z1: number, y0: number, y1: number, k: Look) =>
    s < 0 ? B.quad([-x, y0, z0], [-x, y0, z1], [-x, y1, z1], [-x, y1, z0], k)
      : B.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], k);
  const grid = (s: number, x: number, z0: number, z1: number, y0: number, y1: number, cell: number, names: string[], k: Look = {}) => {
    const nz = Math.max(1, Math.round((z0 - z1) / cell)), ny = Math.max(1, Math.round((y1 - y0) / cell));
    for (let i = 0; i < nz; i++) for (let j = 0; j < ny; j++)
      F(s, x, z0 + ((z1 - z0) * i) / nz, z0 + ((z1 - z0) * (i + 1)) / nz, y0 + ((y1 - y0) * j) / ny, y0 + ((y1 - y0) * (j + 1)) / ny, T(pick(r, names), k));
  };
  /** Same, for the wall that faces the runner. */
  const gridZ = (s: number, xa: number, xb: number, z: number, y0: number, y1: number, cell: number, names: string[], k: Look = {}) => {
    const a = Math.min(s * xa, s * xb), b = Math.max(s * xa, s * xb);
    const nx = Math.max(1, Math.round((b - a) / cell)), ny = Math.max(1, Math.round((y1 - y0) / cell));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const p = a + ((b - a) * i) / nx, q = a + ((b - a) * (i + 1)) / nx, t = y0 + ((y1 - y0) * j) / ny, u = y0 + ((y1 - y0) * (j + 1)) / ny;
      B.quad([p, t, z], [q, t, z], [q, u, z], [p, u, z], T(pick(r, names), k));
    }
  };

  const person = (x: number, z: number, face: number, y = 0.15) => {
    const h = 0.93 + r() * 0.12;
    const i = Math.floor(r()*3);
    if(far) return;
    if (face < 3.3) spectators(B,A,i,x,y,z,2.04*h);
    else D.panel(A.planter,x,y,z,1.23*h,1.4*h,-Math.sign(x)*.4,.35,.18);
  };
  const palm = (x: number, z: number, h: number) => {
    const lx = (r() - 0.5) * 1.2, lz = (r() - 0.5) * 1.2;
    let px = x, py = 0, pz = z;
    for (let i = 1; i <= 5; i++) { const t = i / 5, nx = x + lx * t * t, ny = h * t, nz = z + lz * t * t; B.rod([px, py, pz], [nx, ny, nz], 0.17 - t * 0.06, { c: '#8a7458', s: SURF.bark, r: 0.95 }); px = nx; py = ny; pz = nz; }
    D.panel(A.crown1,px,py-1.52,pz+.8,5.4,2.54,0,.35,.65);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.28 + r() * 0.4, L = 2.3 + r() * 0.8, c = pick(r, ['#3f7a34', '#5a9138', '#2f6a38']);
      let ax = px, ay = py, az = pz, w = 0.1;
      for (let k = 1; k <= 4; k++) {
        const t = k / 4, bx = px + Math.cos(a) * L * t, by = py + 0.7 * Math.sin(t * 2.2) - t * t * 1.3, bz = pz + Math.sin(a) * L * t, nw = 0.36 * Math.sin(t * 2.6) + 0.03, sx = -Math.sin(a), sz = Math.cos(a);
        for (const s of [-1, 1]) B.quad([ax, ay, az], [bx, by, bz], [bx + sx * s * nw, by - nw * 0.6, bz + sz * s * nw], [ax + sx * s * w, ay - w * 0.6, az + sz * s * w], { c, r: 0.5, s: SURF.leaf });
        ax = bx; ay = by; az = bz; w = nw;
      }
    }
  };
  const tree = (x: number, z: number, h: number, fairy = false) => {
    B.rod([x, 0, z], [x + 0.2, h * 0.65, z], 0.16, { c: '#7a6450', s: SURF.bark, r: 0.95 }, 9); B.rod([x + 0.1, h * 0.4, z], [x + 0.9, h * 0.72, z + 0.3], 0.08, { c: '#7a6450', s: SURF.bark, r: 0.95 });
    const k = (h / 5) * (0.92 + r() * 0.2); B.at(canopy(Math.floor(r() * 3), far), x + 0.2, h * 0.62, z, { r: 0.55, s: SURF.leaf, tex: A.leaves }, 0, r() * 6.28, 0, [k, k, k]);
    B.panel(A.crown0,x,h*.48,z+1.55,k*4.8,k*3.45,0,.35,.85);
    if (fairy) for (let i = 0; i < 34; i++) { const a = r() * 6.28, y = r(), R = y < 0.55 ? 0.2 : 1.7; D.at(dot, x + Math.cos(a) * R, h * (0.1 + y * 0.95), z + Math.sin(a) * R, { c: '#ffe2a0', g: 5 }, 0, 0, 0, 0.035); }
  };
  const kapcai = (x: number, z: number, ry: number) => {
    const c = pick(r, ['#c4202a', '#1f56b8', '#1a1a1a', '#e0a020']), s = Math.sin(ry), k = Math.cos(ry), P = (a: number, y: number): [number, number, number] => [x + s * a, y, z + k * a];
    for (const a of [-0.6, 0.6]) D.at(new THREE.TorusGeometry(0.25, 0.055, 5, 12), ...P(a, 0.42), { c: '#0c0c0c' }, 0, ry + Math.PI / 2);
    D.rod(P(-0.6, 0.45), P(0.1, 0.6), 0.09, { c, r: 0.3 }); D.rod(P(0.1, 0.58), P(0.45, 0.95), 0.08, { c, r: 0.3 }); D.rod(P(0.62, 0.42), P(0.42, 1.08), 0.04, { c: '#999', r: 0.3, m: 1 });
    D.rod(P(-0.75, 0.84), P(0.05, 0.8), 0.11, { c: '#111' }); D.at(sph, ...P(-0.85, 0.7), { c: '#ff2010', g: 1.4 }, 0, 0, 0, 0.055);
  };
  const table = (x: number, z: number) => {
    D.cyl(x, 0.85, z, 0.42, 0.42, 0.04, { c: '#e8e4da', r: 0.35 }, 12); D.rod([x, 0.15, z], [x, 0.85, z], 0.04, { c: '#888' });
    const c = pick(r, ['#d42a2a', '#1f5fc0', '#1f9a5a']);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; D.cyl(x + Math.cos(a) * 0.68, 0.15, z + Math.sin(a) * 0.68, 0.17, 0.13, 0.44, { c, r: 0.4 }, 7); }
    D.cyl(x + 0.1, 0.89, z, 0.035, 0.045, 0.13, { c: '#d98a4a', g: 0.3 }, 6);
  };

  const shophouse = (s: number, z0: number, w: number) => {
    const z1 = z0 - w, zc = (z0 + z1) / 2, wall = pick(r, PASTEL), floors = kind === 'tu' ? 4 : 1 + Math.floor(r() * 2.4), fh = 3.5, g = 3.7, H = g + floors * fh, k: Look = { c: wall };
    B.box(s * (X0 + 6), g, zc, 12, H - g, w, T('plaster', k), { ny: { c: '#8a7a68', g: 0.12 }, px: s < 0 ? null : undefined, nx: s < 0 ? undefined : null });
    F(s, X0 + 2.2, z0, z1, 0.15, g, T(`front${Math.floor(r() * 8)}`, { r: 0.4 })); // five-foot way
    for (const z of [z0 - 0.22, z1 + 0.22]) { B.box(s * (X0 + 0.22), 0.15, z, 0.42, g - 0.15, 0.42, T('plaster', k)); B.box(s * (X0 + 0.22), 0.15, z, 0.54, 0.4, 0.54, { c: '#7a7268' }); }
    B.box(s * (X0 + 1.2), 0.15, z0 - 0.06, 2, g, 0.12, T('plaster', k));
    for (let f = 0; f < floors; f++) F(s, X0 - 0.01, z0, z1, g + f * fh, g + (f + 1) * fh, T(`shop${Math.floor(r() * 6)}`, k));
    B.box(s * (X0 - 0.1), H, zc, 0.5, 0.35, w, { c: '#f4efe4' }); B.box(s * (X0 + 0.15), H + 0.35, zc, 0.25, 0.7 + r() * 0.8, w * 0.66, T('plaster', k));
    B.quad([s < 0 ? -X0 - 7 : X0, H + (s < 0 ? 3 : 0.35), z0], [s < 0 ? -X0 : X0 + 7, H + (s < 0 ? 0.35 : 3), z0], [s < 0 ? -X0 : X0 + 7, H + (s < 0 ? 0.35 : 3), z1], [s < 0 ? -X0 - 7 : X0, H + (s < 0 ? 3 : 0.35), z1], { c: '#9a4a30' });
    const sg = kind === 'tr' && r() < 0.75 ? 16 + Math.floor(r() * 6) : Math.floor(r() * 16);
    B.box(s * (X0 - 0.16), g - 0.35, zc, 0.2, 0.95, w * 0.92, { c: '#222' }, { [s < 0 ? 'px' : 'nx']: lit(`sign${sg}`, 0.25) });
    if (r() < 0.72) {
      const y = g + 0.7 + r() * 0.8, v = lit(`vert${Math.floor(r() * 8)}`, 0.5), z = z0 - 0.8 - r() * (w - 1.6);
      B.box(s * (X0 - 0.95), y, z, 0.95, 3.4, 0.2, { c: '#181818' }, { pz: v, nz: v }); B.rod([s * X0, y + 3, z], [s * (X0 - 1), y + 3, z], 0.03, { c: '#555' });
    }
    if (r() < 0.5) { // canvas awning
      const c = pick(r, ['#c23a2a', '#2a6a9a', '#2a7a4a', '#d8a030']), a = s * (X0 - 1.6), b = s * X0, y = g - 0.55;
      s < 0 ? B.quad([a, y, z0], [a, y, z1], [b, y + 0.6, z1], [b, y + 0.6, z0], { c }) : B.quad([a, y, z1], [a, y, z0], [b, y + 0.6, z0], [b, y + 0.6, z1], { c });
    }
    for (let i = 0; i < floors + 1; i++) if (r() < 0.6) { const z = z0 - 0.8 - r() * (w - 1.6), y = g + r() * (H - g - 1.2) + 0.2; B.box(s * (X0 - 0.22), y, z, 0.4, 0.62, 0.85, { c: '#d8d6d0' }); B.at(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 12), s * (X0 - 0.43), y + 0.31, z, { c: '#444' }, 0, 0, Math.PI / 2); }
    if (r() < 0.6) { table(s * (X0 - 1.3), zc - 1); if (r() < 0.7) person(s * (X0 - 0.55), zc - 1.4, -s * 1.4); }
  };

  const neonBlock = (s: number, z0: number, w: number) => {
    const z1 = z0 - w, zc = (z0 + z1) / 2, g = 6, H = 15 + r() * 9, face = s < 0 ? 'px' : 'nx';
    const neon = pick(r, ['#ff2a86', '#2ac8ff', '#9a4dff', '#ffb02a', '#35ffa0']);
    B.box(s * (X0 + 7), 0, zc, 14, H, w, { c: '#2c2e38', r: 0.5 }, { [face]: null });
    gridZ(s, X0, X0 + 14, z0 + 0.02, g, H, 3.2, ['glass1', 'glass2', 'glass3'], { r: 0.25 });
    const n = Math.max(1, Math.round(w / 6));
    for (let i = 0; i < n; i++) F(s, X0 - 0.02, z0 - (w * i) / n, z0 - (w * (i + 1)) / n, 0.15, g - 1.6, T(r() < 0.6 ? `mall${Math.floor(r() * 4)}` : `front${Math.floor(r() * 6)}`, { r: 0.2, c: pick(r, ['#fff', '#ffd8c0', '#c8e0ff', '#ffc8e0']) }));
    B.box(s * (X0 - 0.7), g - 1.7, zc, 1.8, 0.3, w, { c: '#15161c', r: 0.3 }, { ny: { c: '#fff0d8', g: 0.9 }, [face]: { c: neon, g: 3.2 } });
    for (let i = 0; i < n; i++) F(s, X0 - 0.1, z0 - (w * i) / n - 0.25, z0 - (w * (i + 1)) / n + 0.25, g - 1.3, g - 0.2, lit(`sign${Math.floor(r() * 16)}`, 0.3));
    grid(s, X0 - 0.01, z0, z1, g, H, 3.2, ['glass0', 'glass1', 'glass3'], { r: 0.25 });
    // LED wall
    const bw = Math.min(w - 1.5, 7.5), bh = bw * 0.75, y = g + 0.7 + r() * 1.5;
    B.box(s * (X0 - 0.35), y - 0.2, zc, 0.6, bh + 0.4, bw + 0.4, { c: '#0c0c10' }, { [face]: { c: '#0c0c10' } });
    F(s, X0 - 0.67, zc + bw / 2, zc - bw / 2, y, y + bh, lit(`board${Math.floor(r() * 6)}`, 1.1));
    for (const z of [z0 - 0.12, z1 + 0.12]) B.box(s * (X0 - 0.1), g, z, 0.12, H - g, 0.12, { c: neon, g: 3.4 });
    B.box(s * (X0 - 0.1), H, zc, 0.16, 0.16, w, { c: neon, g: 3.4 });
    if (r() < 0.8) { const v = lit(`vert${Math.floor(r() * 8)}`, 0.8), y2 = g + 1 + r() * 2; B.box(s * (X0 - 1), y2, z0 - 0.5, 1.5, 6, 0.3, { c: '#101014' }, { pz: v, nz: v }); }
    if (r() < 0.75) tower(s, z0 - 1, w - 2, X0 + 5, 30 + r() * 34, H);
  };
  const tower = (s: number, z0: number, w: number, x: number, H: number, y0 = 0) => {
    const zc = z0 - w / 2, cond = r() < 0.4, tx = cond ? ['condo0', 'condo1', 'condo2'] : ['glass0', 'glass1', 'glass2', 'glass3'], k: Look = { r: cond ? 0.8 : 0.18, c: cond ? '#d8d0c4' : pick(r, ['#fff', '#a8d0ff', '#c0ffe8']) };
    B.box(s * (x + 6), y0, zc, 12, H - y0, w, { c: '#20242c' }, { pz: null, px: s < 0 ? null : undefined, nx: s < 0 ? undefined : null });
    grid(s, x, z0, z0 - w, y0, H, 4.4, tx, k); gridZ(s, x, x + 12, z0, y0, H, 4.4, tx, k);
    B.box(s * (x + 5), H, zc, 5, 2, w * 0.5, { c: '#333842' }); B.at(sph, s * (x + 1), H + 0.6, zc, { c: '#ff2010', g: 6 }, 0, 0, 0, 0.22);
    if (!cond) B.box(s * (x + 6), H, zc, 12.2, 0.3, w + 0.2, { c: pick(r, ['#5ab0ff', '#b98aff', '#fff']), g: 1.8 });
  };
  const glassTower = (s: number, z0: number, w: number) => {
    const z1 = z0 - w, x = X0 + 3.4, H = 34 + r() * 44;
    B.box(s * (x + 6), 0, (z0 + z1) / 2, 12, 5.2, w, { c: '#15181e', r: 0.2 });
    const n = Math.round(w / 5); for (let i = 0; i < n; i++) F(s, x - 0.02, z0 - (w * i) / n - 0.15, z0 - (w * (i + 1)) / n + 0.15, 0.2, 4.6, T(`mall${Math.floor(r() * 4)}`, { r: 0.1, c: pick(r, ['#fff', '#c8dcff', '#ffe8c8']) }));
    B.box(s * (x - 1), 4.8, (z0 + z1) / 2, 2.4, 0.25, w, { c: '#cfd8e4', r: 0.2 }, { ny: { c: '#eaf2ff', g: 1.2 } });
    tower(s, z0, w, x, H, 5.2);
    B.box(s * (X0 + 0.6), 0.15, (z0 + z1) / 2, 1.2, 0.5, w - 1, { c: '#5c6068' }); for (let i = 0; i < 7; i++) B.at(sph, s * (X0 + 0.6), 0.8, z0 - 1 - ((w - 2) * i) / 6, { c: '#2a6a38' }, r(), r(), 0, [0.55, 0.42, 0.8]);
    tree(s * (X0 - 1.1), z0 - w * 0.25, 5, true); if (r() < 0.6) palm(s * (X0 - 0.9), z0 - w * 0.75, 7.5);
  };
  /** Bare ground behind the pavement, for anything set back from the street. */
  const ground = (s: number, c: C = '#8f8a80', surf: number = SURF.paving) => { for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) { const a = s * (10.5 + k * 8), b = s * (18.5 + k * 8); B.quad([Math.min(a, b), 0.15, -i * 8], [Math.max(a, b), 0.15, -i * 8], [Math.max(a, b), 0.15, -i * 8 - 8], [Math.min(a, b), 0.15, -i * 8 - 8], { c, r: 0.9, s: surf }); } };
  /** The old rain trees that meet over the road. */
  const rainTree = (s: number, z: number, h = 9) => {
    const x = s * 6.9, bark: Look = { c: '#6e5c4a', s: SURF.bark, r: 0.95 }, crown = (cx: number, y: number, cz: number, k: number) => B.at(canopy(Math.floor(r() * 3), far), cx, y, cz, { r: 0.55, s: SURF.leaf, tex: A.leaves }, 0, r() * 6.28, 0, [k * 1.12, k * 0.72, k * 1.12]);
    B.rod([x, 0, z], [x - s * 0.5, h * 0.55, z], 0.3, bark, 9); B.rod([x - s * 0.5, h * 0.5, z], [s * 3.2, h * 0.98, z - 1], 0.15, bark); B.rod([x - s * 0.4, h * 0.45, z], [x + s * 2.6, h * 0.95, z + 1.4], 0.15, bark); B.rod([x - s * 0.45, h * 0.52, z], [x - s * 0.8, h, z - 2.8], 0.12, bark);
    crown(s * 3.3, h * 0.92, z - 0.6, 1.75); crown(s * 7.2, h * 0.95, z - 1.8, 1.9);
    // Painted outer leaves sit in front of the volumetric canopy.
    B.panel(A.crown0,s*4.8,h*.62,z+1.5,7.8,5.4,-s*.27,.35,1);
    B.panel(A.crown1,s*2.5,h*.82,z+1.1,6,3.8,s*.24,.35,.86);
    B.box(x, 0.15, z, 1.6, 0.35, 1.6, { c: '#b9b2a4' });
  };
  /** City Hall's street lamps on Jalan Raja Laut wear a red hibiscus. */
  const hibiscus = (s: number, z: number) => {
    D.panel(A.flower, s*4.9,4.39,z+.16,1.25,1.23,0,.62);
  };
  const hedge = (s: number, x: number, z0: number, z1: number, flower?: string) => { const n = Math.round((z0 - z1) / 1.5); B.box(s * x, 0.15, (z0 + z1) / 2, 0.75, 0.3, z0 - z1, { c: '#9a948a' }); for (let i = 0; i < n; i++) B.at(canopy(i % 3, true, true), s * x, 0.42, z0 - 0.75 - i * 1.5, { r: 0.55, s: SURF.leaf, tex: A.leaves, ...(flower && i % 2 ? { c: flower } : {}) }, 0, r() * 6, 0, [0.24, 0.2, 0.42]); };
  const flagpole = (s: number, z: number, x = 5) => {
    B.rod([s*x,.15,z],[s*x,6.2,z],.045,{c:'#d8dce0',r:.3,m:.7});
    // Split the cloth into strips. The hoist is fixed on either side of the street.
    const {u0,u1,v0,v1}=A.flag;
    const pt = (u:number,y:number): [number,number,number] =>
      [s*(x+1.9*u), y-.12*u, z+.09*Math.sin(7*u)];
    for (let i=0;i<8;i++) {
      const l=i/8, h=(i+1)/8;
      const tex={u0:u0+(u1-u0)*l,u1:u0+(u1-u0)*h,v0,v1};
      B.quad(pt(l,4.7),pt(h,4.7),pt(h,5.9),pt(l,5.9),{tex,r:.5,g:.3,flutter:[l,h,h,l]});
    }
  };
  /** A building's name: along its front, and on a board that hangs over the pavement facing the runner. */
  const named = (s: number, id: string, z: number, y: number, w: number, x = X0 - 0.3, hang = true) => {
    const h = w * 0.19, k = lit(`n_${id}`, 0.5); B.box(s * (x + 0.1), y - 0.1, z, 0.2, h + 0.2, w + 0.2, { c: '#1c1c20' }); F(s, x - 0.02, z + w / 2, z - w / 2, y, y + h, k);
    if (hang) { B.box(s * 6.35, 4.3, -4, 3.5, 0.72, 0.16, { c: '#1c1c20' }, { pz: k, nz: k }); B.rod([s * 6.35, 5, -4], [s * (X0 + 0.3), 5.5, -4], 0.04, { c: '#666' }); B.rod([s * 8.1, 0.15, -4], [s * 8.1, 5.4, -4], 0.06, { c: '#666', m: 0.6, r: 0.4 }); }
  };
  /** A slab with a grid of windows on the street side and the side that faces the runner. */
  const slab = (s: number, x: number, z0: number, w: number, y0: number, H: number, tex: string[], c: C, cell = 4.4, deep = 13, rough = 0.6) => {
    B.box(s * (x + deep / 2), y0, z0 - w / 2, deep, H - y0, w, { c }, { pz: null, px: s < 0 ? null : undefined, nx: s < 0 ? undefined : null });
    grid(s, x, z0, z0 - w, y0, H, cell, tex, { r: rough, c }); gridZ(s, x, x + deep, z0, y0, H, cell, tex, { r: rough, c });
  };
  const drum = (x: number, z: number, R: number, y0: number, H: number, tex: string, c: C, rough = 0.5) => {
    const n = 18, ny = Math.round((H - y0) / 4.4);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; for (let j = 0; j < ny; j++) { const u = y0 + ((H - y0) * j) / ny, v = y0 + ((H - y0) * (j + 1)) / ny; B.quad([x + Math.sin(a) * R, u, z + Math.cos(a) * R], [x + Math.sin(b) * R, u, z + Math.cos(b) * R], [x + Math.sin(b) * R, v, z + Math.cos(b) * R], [x + Math.sin(a) * R, v, z + Math.cos(a) * R], { tex: A[tex], c, r: rough }); } }
    B.cyl(x, H, z, R * 1.02, R * 1.02, 0.8, { c: '#f2f0ea' }, n);
  };
  const shopfronts = (s: number, z0: number, w: number, x = X0, h = 4.4) => { const n = Math.max(1, Math.round(w / 6)); for (let i = 0; i < n; i++) F(s, x, z0 - (w * i) / n, z0 - (w * (i + 1)) / n, 0.15, h, T(r() < 0.55 ? `mall${Math.floor(r() * 4)}` : `front${Math.floor(r() * 6)}`, { r: 0.25 })); B.box(s * (x - 0.6), h, z0 - w / 2, 1.6, 0.28, w, { c: '#d8d4ca' }, { ny: { c: '#fff0d8', g: 0.8 } }); };
  const wall = (s: number, c: C = '#efe8d6', rail: C = '#4a5a52') => { B.box(s * 8.1, 0.15, -20, 0.3, 0.9, CHUNK, T('plaster', { c })); for (let i = 0; i < 40; i++) D.rod([s * 8.1, 1.05, -i - 0.5], [s * 8.1, 2.2, -i - 0.5], 0.025, { c: rail }, 4); B.box(s * 8.1, 2.15, -20, 0.08, 0.08, CHUNK, { c: rail }); for (let i = 0; i < 9; i++) B.box(s * 8.1, 0.15, -i * 5, 0.5, 2.3, 0.5, T('plaster', { c })); };
  /** Concrete offices from the seventies and eighties, set behind a hedge. */
  const office = (s: number, z0: number, w: number) => {
    const c = pick(r, ['#e8e2d4', '#d8d4cc', '#cfd6da', '#e6d8c4']), H = 26 + r() * 48, x = X0 + 2.2, tex = r() < 0.6 ? ['band0', 'band1'] : ['condo0', 'condo1', 'condo2'];
    B.box(s * (x + 6), 0, z0 - w / 2, 12.4, 6, w, T('plaster', { c })); shopfronts(s, z0 - 0.4, w - 0.8, x - 0.25, 4.6); slab(s, x + 1.2, z0 - 1, w - 2, 6, H, tex, c); B.box(s * (x + 6), H, z0 - w / 2, 6, 2.4, w * 0.5, { c: '#9a968e' }); hedge(s, X0 + 0.5, z0 - 1, z0 - w + 1);
  };
  /** Bukit Nanas: real rainforest, right on the street. */
  const jungle = (s: number, z0 = 0, z1 = -CHUNK) => {
    const n = Math.round((z0 - z1) / 5); B.box(s * 8.5, 0.15, (z0 + z1) / 2, 0.5, 1.5, z0 - z1, T('tiles', { c: '#9aa08c' }));
    const y = (k: number) => [1.4, 5, 10, 16][k], x = (k: number) => [8.8, 13, 20, 30][k];
    for (let k = 0; k < 3; k++) { const a = s * x(k), b = s * x(k + 1); s < 0 ? B.quad([a, y(k), z0], [a, y(k), z1], [b, y(k + 1), z1], [b, y(k + 1), z0], { c: '#2c4a22' }) : B.quad([a, y(k), z1], [a, y(k), z0], [b, y(k + 1), z0], [b, y(k + 1), z1], { c: '#2c4a22' }); }
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const K = 1.5 + r() * 0.9 + k * 0.35, cx = s * (x(k) + 1.2 + r() * 3), cz = z0 - (i + r()) * 5; if (k === 0) B.rod([cx, 1, cz], [cx, y(k) + 3.6, cz], 0.14, { c: '#8a7a64', s: SURF.bark, r: 0.95 }); B.at(canopy(Math.floor(r() * 3), true), cx, y(k) + 2.2 + r() * 2.4, cz, { r: 0.55, s: SURF.leaf, tex: A.leaves }, 0, r() * 6.28, 0, [K, K * 1.05, K]); }
  };
  /** A deck across the street, high enough to run under. */
  const deck = (z: number, y: number, h: number, d: number, k: Look) => { B.box(0, y, z, 34, h, d, k); };

  // --- landmarks, traced from the map and from street photographs ------------------------------
  const sights: Record<Sight, () => { l?: boolean; r?: boolean }> = {
    dbkl: () => { // City Hall: a cream slab of ribbon windows over its own square
      ground(-1, '#a89a8a'); slab(-1, X0 + 8, -3, 34, 5, 104, ['band0'], '#f2ead8', 5, 14); B.box(-(X0 + 14), 0, -20, 15, 5, 38, T('plaster', { c: '#e6dcc6' })); shopfronts(-1, -2, 36, X0 + 6.3, 4.2); B.box(-(X0 + 15), 104, -20, 10, 5, 22, { c: '#e0d6c0' });
      named(-1, 'dbkl', -20, 5.2, 12, X0 + 6.2); for (let i = 0; i < 6; i++) flagpole(-1, -3 - i * 6.5); return { l: true };
    },
    welcome: () => { B.box(0, 6.6, -12, 8.4, 2.1, 0.3, { c: '#22252c' }, { pz: lit('led', 0.9) }); for (const s of [-1, 1]) B.rod([s * 5, 0, -12.2], [s * 5, 8.8, -12.2], 0.15, { c: '#8a9098', m: 0.6, r: 0.4 }); B.rod([-5, 8.8, -12.2], [5, 8.8, -12.2], 0.1, { c: '#8a9098' }); return {}; },
    sogo: () => {
      if (start !== undefined && kind==='rl') {
        // Garden side of the same building. The TAR side retains its red entrance.
        ground(1,'#77915c',SURF.none);
        B.box(22,0,-20,16,30,40,T('plaster',{c:'#f2dfbc'}));
        for (let i=0;i<5;i++) F(1,13.94,-1,-39,7+i*4.6,9+i*4.6,{c:'#71849a',r:.24});
        for (const z of [-5,-32]) tree(9.4,z,6.7);
        hedge(1,8.7,-2,-13,'#fe7491'); hedge(1,8.7,-26,-39,'#ffd854');
        for (const z of [-14,-25]) B.box(10.2,0,z,.5,5.4,.5,{c:'#914830'});
        B.box(12,5.3,-19.5,5,.45,15,{c:'#223b50'});
        B.box(11,5.75,-19.5,2,.45,12,{c:'#df5746'});
        named(1,'sogo',-19.5,4,8,9.45);
        return {r:true};
      }
      B.box(X0 + 9, 0, -20, 18, 30, 40, T('plaster', { c: '#efe2cc' })); shopfronts(1, 0, 40, X0 - 0.03, 4.8); for (let i = 0; i < 5; i++) { B.box(X0 - 0.05, 8 + i * 4.4, -20, 0.3, 1.2, 40, { c: '#d98a86' }); F(1, X0 - 0.04, -1, -39, 9.4 + i * 4.4, 11.8 + i * 4.4, { c: '#6d7a88', r: 0.2 }); }
      gridZ(1, X0, X0 + 18, 0.02, 0, 30, 5, ['band1'], { c: '#efe2cc' }); B.box(X0 - 0.3, 4.9, -20, 0.5, 2.6, 24, { c: '#fff4e0' }); named(1, 'sogo', -20, 5, 12, X0 - 0.6); F(1, X0 - 0.5, -26, -38, 14, 22.6, lit('board4', 1)); B.box(X0 + 5, 30, -8, 7, 6, 9, { c: '#d42a2a' }, { pz: lit('n_sogo', 0.9), nx: lit('n_sogo', 0.9) }); return { r: true };
    },
    rainbow: () => { // the painted footbridge to Bandaraya station
      deck(-20, 6.3, 0.7, 3.6, { c: '#a8a8a2', s: SURF.plaster, r: 0.9 }); deck(-20, 9.9, 0.22, 4.4, { c: '#d8dade', r: 0.4 }); const c = ['#ff3b3b', '#ff9a2a', '#ffd93a', '#4dd06a', '#36b8ff', '#7a5cff', '#ff5cc0'];
      for (const z of [-18.3, -21.7]) for (let i = 0; i < 4; i++) for (let k = 0; k < 7; k++) { const x = -12 + i * 8, a = 0.35 + (k / 6) * 2.44; B.rod([x, 7, z], [x + Math.cos(a) * 3.6, 7 + Math.sin(a) * 2.85, z], 0.06, { c: c[k], r: 0.4, g: 0.7 }, 5); }
      for (const s of [-1, 1]) { B.box(s * 6.3, 0.15, -20, 1.1, 6.2, 1.4, { c: '#b4b2aa' }); for (let i = 0; i < 10; i++) B.box(s * 9.4, 0.15 + i * 0.6, -12 + i * -0.7, 2.2, 0.16, 0.8, { c: '#9a9a96' }); } return {};
    },
    pertama: () => {
      B.box(X0 + 9, 0, -20, 18, 17, 40, T('plaster', { c: '#e2e2e0' })); shopfronts(1, 0, 40, X0 - 0.03); named(1, 'pertama', -20, 5.4, 22, X0 - 0.35); for (let i = 0; i < 3; i++) F(1, X0 - 0.06, -2 - i * 12.6, -13 - i * 12.6, 10.4, 16.2, lit(`board${i * 2}`, 0.9));
      gridZ(1, X0, X0 + 18, 0.02, 0, 17, 4.4, ['band1'], { c: '#dcdcd8' }); slab(1, X0 + 5, -8, 24, 17, 62, ['condo0', 'condo1'], '#d8d4d0'); for (let i = 0; i < 4; i++) B.box(X0 + 4.8, 17, -10 - i * 6.6, 0.5, 45, 1.4, { c: '#c8323a' }); return { r: true };
    },
    ismail: () => { // the blue tower with the pointed cap
      ground(1); B.box(X0 + 9, 0, -20, 14, 7, 34, T('plaster', { c: '#dfe2e6' })); shopfronts(1, -4, 32, X0 + 1.9); drum(X0 + 12, -20, 11, 7, 84, 'glass3', '#6f9cf0', 0.2); B.cyl(X0 + 12, 84.8, -20, 11.4, 9.4, 5, { c: '#e8ecf2' }, 18); B.cyl(X0 + 12, 89.8, -20, 9.4, 0.6, 15, { c: '#1f56b8', r: 0.35, m: 0.2 }, 18); B.cyl(X0 + 12, 104, -20, 0.3, 0.1, 9, { c: '#fff', g: 0.8 }); rainTree(1, -6, 8); rainTree(1, -33, 8); return { r: true };
    },
    school: () => { for (const s of [-1, 1]) { ground(s, '#4f7a34', SURF.none); wall(s, s < 0 ? '#e9cf9c' : '#f0b070'); const c = s < 0 ? '#f2e6c8' : '#f0a868'; slab(s, X0 + 9, -5, 30, 0.1, 9.6, ['kelas'], c, 4.8, 9); B.quad([s < 0 ? -X0 - 19 : X0 + 8, s < 0 ? 12.6 : 9.6, -4.5], [s < 0 ? -X0 - 8 : X0 + 19, s < 0 ? 9.6 : 12.6, -4.5], [s < 0 ? -X0 - 8 : X0 + 19, s < 0 ? 9.6 : 12.6, -35.5], [s < 0 ? -X0 - 19 : X0 + 8, s < 0 ? 12.6 : 9.6, -35.5], { c: '#b0482c' }); rainTree(s, s < 0 ? -9 : -20, 9.5); rainTree(s, s < 0 ? -30 : -38, 9); tower(s, -8, 22, X0 + 26, 50 + r() * 30); } named(-1, 'school', -20, 0.5, 5, 8); return { l: true, r: true }; },
    liberty: () => { ground(-1); B.box(-(X0 + 9), 0, -20, 14, 7, 34, T('plaster', { c: '#eceae4' })); shopfronts(-1, -4, 32, X0 + 1.9); drum(-(X0 + 12), -20, 11.5, 7, 92, 'band1', '#f6f4ee', 0.5); B.cyl(-(X0 + 12), 92, -20, 8, 8, 5, { c: '#e6e4de' }, 18); named(-1, 'liberty', -20, 7.2, 12, X0 + 1.7); hedge(-1, X0 + 0.4, -1, -39, '#c86ad0'); return { l: true }; },
    perdana: () => { const s = seed ? -1 : 1; B.box(s * (X0 + 8), 0, -20, 15, 9, 40, { c: '#5a4a44', r: 0.4 }); shopfronts(s, 0, 40, X0 + 0.4); slab(s, X0 + 3, -4, 32, 9, 88, ['glass0', 'glass1'], '#c89a78', 4.4, 14, 0.2); for (let i = 0; i < 5; i++) B.box(s * (X0 + 2.9), 9, -4 - i * 8, 0.6, 81, 0.7, { c: '#d8c4b0' }); named(s, 'perdana', -20, 5.4, 16, X0 + 0.1); return s < 0 ? { l: true } : { r: true }; },
    maju: () => { B.box(X0 + 8, 0, -20, 15.6, 15, 40, { c: '#c4b8a4', r: 0.5 }); shopfronts(1, 0, 40, X0 - 0.03); for (let i = 0; i < 9; i++) B.box(X0 - 0.2, 5.4, -2.2 - i * 4.4, 0.5, 9.4, 0.8, { c: i % 2 ? '#d8b878' : '#a8c4b8' }); F(1, X0 - 0.02, 0, -40, 5.4, 14.6, { c: '#5c7a80', r: 0.2 }); gridZ(1, X0, X0 + 15.6, 0.02, 0, 15, 4.4, ['glass1'], { r: 0.2 }); slab(1, X0 + 5, -5, 28, 15, 96, ['glass1', 'glass3'], '#a8c4ff', 4.4, 14, 0.18); named(1, 'maju', -20, 11.4, 16, X0 - 0.5); return { r: true }; },
    odeon: () => { // cream art deco, with a fin
      const c = '#f0dcb0'; B.box(-(X0 + 7), 0, -20, 14, 17, 40, T('plaster', { c })); shopfronts(-1, 0, 40, X0 - 0.03); for (let i = 0; i < 10; i++) { F(-1, X0 - 0.04, -0.8 - i * 4, -3.4 - i * 4, 6.2, 15, { c: '#4a5a60', r: 0.25 }); for (const y of [8.4, 10.6, 12.8]) B.box(-(X0 - 0.08), y, -2.1 - i * 4, 0.2, 0.25, 2.7, { c: '#f8ecd0' }); }
      gridZ(-1, X0, X0 + 14, 0.02, 0, 17, 5.6, ['shop1', 'shop3'], { c }); for (let k = 0; k < 4; k++) B.box(-(X0 - 0.1), 17 + k * 1.2, -20, 0.8, 1.2, 14 - k * 3.4, T('plaster', { c })); B.box(-(X0 - 0.7), 6, -20, 1.6, 17, 0.7, { c: '#c2382c' }); const v = lit('v_odeon', 0.8); B.box(-(X0 - 1), 7.5, -19.5, 2.4, 10, 0.3, { c: '#181818' }, { pz: v }); named(-1, 'odeon', -20, 4.9, 10); return { l: true };
    },
    campbell: () => { B.box(X0 + 8, 0, -20, 15.6, 13, 40, T('plaster', { c: '#dcd8d2' })); shopfronts(1, 0, 40, X0 - 0.03); gridZ(1, X0, X0 + 15.6, 0.02, 0, 13, 4.4, ['band1'], { c: '#dcd8d2' }); named(1, 'campbell', -20, 5.4, 20, X0 - 0.35); slab(1, X0 + 4, -6, 26, 13, 74, ['condo1', 'band0'], '#e6e4e2'); for (let i = 0; i < 12; i++) B.box(X0 + 3.9, 15 + i * 5, -19, 0.3, 2.2, 26, { c: '#c23a44' }); return { r: true }; },
    police: () => { ground(1, '#5a7a48', SURF.none); wall(1, '#f4f4f0', '#28407a'); B.box(8.1, 0.5, -20, 0.34, 0.2, CHUNK, { c: '#1f3f9a' }); slab(1, X0 + 10, -5, 30, 0.1, 17, ['band0'], '#e8ecf4', 4.4, 11); named(1, 'police', -20, 14.2, 10, X0 + 9.7); rainTree(1, -8, 9); rainTree(1, -24, 9.5); rainTree(1, -37, 8.5); return { r: true }; },
    wisma: () => { const c = '#f2d27c'; B.box(X0 + 7, 0, -20, 14, 15, 40, T('plaster', { c })); shopfronts(1, 0, 40, X0 - 0.03); for (let f = 0; f < 3; f++) for (let i = 0; i < 6; i++) F(1, X0 - 0.04, -(i * 40) / 6, -((i + 1) * 40) / 6, 4.6 + f * 3.5, 8.1 + f * 3.5, T('shop2', { c })); B.box(X0 - 0.15, 15, -20, 0.8, 0.5, 40, { c: '#fff6e0' }); gridZ(1, X0, X0 + 14, 0.02, 0, 15, 5, ['shop2'], { c }); named(1, 'wisma', -20, 4.2, 14); return { r: true }; },
    falls: () => { // the little waterfall at the foot of the hill
      jungle(1, 0, -11); jungle(1, -29, -40); const rock = ['#8a8478', '#746e64', '#9a9284']; for (let i = 0; i < 60; i++) { const t = r(), z = -11 - r() * 18; B.at(sph, 10.5 + t * 9, 0.4 + t * 11, z, { c: pick(r, rock), s: SURF.plaster, r: 0.95 }, r() * 3, r() * 3, 0, [1.4 + r(), 1 + r() * 0.8, 1.6 + r()]); }
      for (let k = 0; k < 4; k++) { const x = 9.6 + k * 2.4, y = 0.3 + k * 2.9; B.quad([x, y, -23 + k * 0.6], [x, y, -17 - k * 0.6], [x + 1.4, y + 2.9, -17.6 - k * 0.6], [x + 1.4, y + 2.9, -22.4 + k * 0.6], { c: '#e8f6ff', r: 0.15, g: 0.35 }); } B.box(9.2, 0.15, -20, 1.8, 0.4, 15, { c: '#6a9aa8', r: 0.08 }); for (let i = 0; i < 12; i++) B.at(canopy(i % 3, true), 13 + r() * 14, 10 + r() * 7, -10 - r() * 20, { r: 0.55, s: SURF.leaf, tex: A.leaves }, 0, r() * 6, 0, 2); return { r: true };
    },
    sunway: () => { // blue glass drums above Dang Wangi station
      ground(-1); B.box(-(X0 + 10), 0, -20, 14, 6, 38, { c: '#c8ccd0', r: 0.4 }); shopfronts(-1, -2, 36, X0 + 2.9); drum(-(X0 + 11), -9, 8, 6, 52, 'glass1', '#7fc4ff', 0.16); drum(-(X0 + 14), -21, 9.5, 6, 78, 'glass3', '#6ab4ff', 0.16); drum(-(X0 + 11), -33, 7.5, 6, 44, 'glass1', '#8fd0ff', 0.16);
      named(-1, 'lrt', -8, 3.2, 7, 6.4, true); B.box(-7.4, 3, -9, 2.6, 0.2, 10, { c: '#c4ccd4', r: 0.3 }); for (const z of [-5, -13]) B.rod([-6.4, 0.15, z], [-6.4, 3, z], 0.07, { c: '#aaa', m: 0.6 }); return { l: true };
    },
    footbridge: () => { deck(-16, 6.6, 0.5, 3.4, { c: '#8c9298', r: 0.5 }); deck(-16, 9.6, 0.2, 4, { c: '#c8ccd0', r: 0.4 }); for (let i = 0; i < 17; i++) for (const z of [-14.4, -17.6]) { B.rod([-16 + i * 2, 7, z], [-15 + i * 2, 9.6, z], 0.05, { c: '#5a6068' }, 4); B.rod([-15 + i * 2, 9.6, z], [-14 + i * 2, 7, z], 0.05, { c: '#5a6068' }, 4); } B.box(-1, 6.9, -14.2, 11, 2.6, 0.12, { c: '#222' }, { pz: lit('ad', 0.7) }); for (const s of [-1, 1]) B.box(s * 6.9, 0.15, -16, 0.7, 6.5, 0.9, { c: '#9aa0a4' }); return {}; },
    flyover: () => { // the Ampang elevated highway, two decks with bougainvillea
      const con: Look = { c: '#b4b0a6', s: SURF.plaster, r: 0.95 }; for (const [z, y] of [[-13, 11.4], [-27, 14.6]] as const) { deck(z, y, 1.3, 9, con); for (const e of [4.4, -4.4]) { B.box(0, y + 1.3, z + e, 34, 0.9, 0.3, con); for (let i = 0; i < 16; i++) B.at(canopy(i % 3, true, true), -15.5 + i * 2.1, y + 2, z + e, { r: 0.55, s: SURF.leaf, tex: A.leaves, ...(i % 2 ? { c: '#e0408a' } : {}) }, 0, r() * 6, 0, [0.42, 0.24, 0.3]); } for (const s of [-1, 1]) { B.box(s * 10.4, 0, z, 1.8, y, 2.6, con); B.box(s * 10.4, y - 1.4, z, 4, 1.4, 5, con); } } return {};
    },
    sheraton: () => { const c = '#ecd9b8'; B.box(-(X0 + 9), 0, -20, 15, 10, 40, { c, s: SURF.plaster }); shopfronts(-1, 0, 40, X0 + 1.4); slab(-1, X0 + 4, -5, 30, 10, 96, ['condo0', 'band0'], c); slab(-1, X0 + 7, -11, 18, 96, 108, ['band0'], c, 4.4, 8); B.cyl(-(X0 + 11), 108, -20, 5, 0.3, 11, { c: '#4a8a78', r: 0.4 }, 4); named(-1, 'sheraton', -20, 6, 16, X0 + 1.2); palm(-7.2, -8, 7.5); palm(-7.2, -20, 8); palm(-7.2, -32, 7.5); return { l: true }; },
    quill: () => { B.box(X0 + 9, 0, -20, 17, 27, 40, { c: '#e8eaee', r: 0.4 }); shopfronts(1, 0, 40, X0 + 0.45, 5); for (let i = 0; i < 6; i++) F(1, X0 + 0.44, -0.6 - i * 6.6, -6.2 - i * 6.6, 7, 25 - (i % 3) * 4, i % 2 ? lit(`board${i}`, 1) : { c: '#7fa0b8', r: 0.15 }); gridZ(1, X0 + 0.5, X0 + 17, 0.02, 0, 27, 4.4, ['glass2'], { r: 0.2 }); named(1, 'quill', -20, 5.4, 16, X0 + 0.1); slab(1, X0 + 5, -4, 14, 27, 104, ['condo2'], '#e6e0d8'); return { r: true }; },
    station: () => { // Medan Tuanku monorail station sits on the beam
      const st: Look = { c: '#3f8f78', r: 0.4, m: 0.3 }; B.box(6.3, 7.5, -20, 6.6, 0.4, 34, { c: '#b8bcc0' }, { ny: { c: '#fff2d8', g: 0.5 } }); for (const x of [3.2, 9.4]) { B.box(x, 7.9, -20, 0.2, 1.3, 34, { c: '#d8e4e0', r: 0.3 }); for (let i = 0; i < 9; i++) B.rod([x, 7.9, -4 - i * 4], [x + (x < 6 ? 0.7 : -0.7), 13, -4 - i * 4], 0.09, st); }
      for (const s of [-1, 1]) B.quad([Math.min(6.3, 6.3 + s * 5), s < 0 ? 12.4 : 14.2, -2], [Math.max(6.3, 6.3 + s * 5), s < 0 ? 14.2 : 12.4, -2], [Math.max(6.3, 6.3 + s * 5), s < 0 ? 14.2 : 12.4, -38], [Math.min(6.3, 6.3 + s * 5), s < 0 ? 12.4 : 14.2, -38], { c: '#2f7a66', r: 0.45 }); const n = lit('n_station', 0.7); B.box(6.3, 10.4, -2.4, 5.6, 1.06, 0.2, { c: '#222' }, { pz: n }); B.box(-4.5, 6.6, -34, 15, 0.4, 3, { c: '#b0b4b8' }); B.box(-4.5, 9.4, -34, 15, 0.2, 3.6, st); for (let i = 0; i < 8; i++) B.rod([-12 + i * 2, 7, -32.6], [-12 + i * 2, 9.4, -32.6], 0.05, st, 4); B.box(-8, 0.15, -34, 0.8, 6.5, 0.8, { c: '#b0b4b8' }); return {};
    },
    coliseum: () => { // the 1920 cinema: pilasters and a stepped parapet
      const c = '#f4ead2', t: Look = { c: '#fffaf0' }; B.box(X0 + 8, 0, -20, 15.4, 12, 30, T('plaster', { c })); shopfronts(1, -5, 30, X0 + 0.25, 4); for (let i = 0; i < 7; i++) { B.box(X0 + 0.2, 0.15, -5.4 - i * 4.86, 0.6, 12, 0.7, T('plaster', { c: '#fffaf0' })); if (i < 6) F(1, X0 + 0.26, -6.5 - i * 4.86, -9.1 - i * 4.86, 5.6, 10.2, { c: '#6a5a4a', r: 0.3, g: 0.1 }); }
      B.box(X0 + 0.1, 12, -20, 0.9, 0.6, 31, t); for (let k = 0; k < 3; k++) B.box(X0 + 0.3, 12.6 + k * 1.1, -20, 0.6, 1.1, 16 - k * 5, T('plaster', { c })); gridZ(1, X0 + 0.3, X0 + 15, -4.98, 0, 12, 4, ['shop0', 'shop4'], { c }); named(1, 'coliseum', -20, 10.6, 10, X0 - 0.2); shophouse(1, 0, 5); shophouse(1, -35, 5); return { r: true };
    },
    masjid: () => { // the gate to Masjid India, with the mosque behind it
      const c = '#c87a52', dome = (x: number, y: number, z: number, R: number) => { B.at(new THREE.SphereGeometry(1, 16, 10), x, y, z, { c: '#e8c45a', r: 0.25, m: 0.8 }, 0, 0, 0, [R, R * 1.25, R]); B.cyl(x, y + R * 1.2, z, 0.07, 0.01, R * 0.8, { c: '#e8c45a', m: 1, r: 0.2 }); };
      shophouse(-1, 0, 6); shophouse(-1, -6, 5); shophouse(-1, -29, 5.5); shophouse(-1, -34.5, 5.5); ground(-1, '#a08c7a'); slab(-1, X0 + 11, -11, 18, 0.1, 14, ['shop5', 'shop2'], c, 4.6, 12); for (const z of [-12, -28]) { B.cyl(-(X0 + 11.6), 0, z, 1.1, 0.95, 22, T('plaster', { c: '#f4e4cc' }), 10); dome(-(X0 + 11.6), 22.3, z, 1.35); } dome(-(X0 + 16), 14.6, -20, 4);
      for (const z of [-12, -28]) { B.box(-8, 0.15, z, 0.9, 7, 0.9, { c: '#1f7a4a' }); dome(-8, 7.4, z, 0.65); } B.box(-8, 5.6, -20, 0.5, 1.7, 15.4, { c: '#1f7a4a' }); F(-1, 7.7, -12.8, -27.2, 5.7, 7.2, lit('n_masjid', 0.6)); named(-1, 'masjid', -20, 2.9, 1, 9); for (let i = 0; i < 5; i++) { const z = -13.6 - i * 3.2, x = -(X0 + 2 + (i % 2) * 3); B.box(x, 0.15, z, 1.8, 0.9, 1.5, { c: pick(r, ['#c23a5a', '#3a6ac2', '#e0a030']) }); B.box(x, 2.4, z, 2.4, 0.08, 2.4, { c: pick(r, ['#d8402a', '#2a7ad0', '#f0c040']) }, { ny: { c: '#ffe0b0', g: 0.8 } }); person(x + 1.3, z, 1.4); } return { l: true };
    },
    plaza: () => { ground(-1, '#b8a898'); for (let i = 0; i < 7; i++) flagpole(-1, -2 - i * 6, 8.2); named(-1, 'plaza', -20, 0.4, 9, 9.4); B.box(-(X0 + 9), 0.15, -20, 7, 0.9, 16, { c: '#d8d0c4' }); for (const z of [-13, -27]) B.rod([-(X0 + 6), 1, z], [-(X0 + 6), 6, z], 0.12, { c: '#888', m: 0.6 }); B.quad([-(X0 + 13), 7.5, -11], [-(X0 + 5), 5.6, -11], [-(X0 + 5), 5.6, -29], [-(X0 + 13), 7.5, -29], { c: '#fff6ea' }); for (let i = 0; i < 9; i++) person(-(X0 + 1 + r() * 5), -4 - r() * 32, r() * 6.28); rainTree(-1, -9); rainTree(-1, -33); slab(-1, X0 + 22, -4, 32, 0.1, 60, ['band0', 'band1'], '#e8dcc4'); return { l: true }; },
  };

  if(start!==undefined && road) {
    streetDetails(B,A,start,road);
    if(crossStreet(B,A,start,road)) return fitBlock(B,start,road);
  }

  // --- street furniture ---------------------------------------------------------------
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) { const z = -i * 4; B.quad([s < 0 ? -8.2 - 2.4 : 4.55, 0.15, z], [s < 0 ? -4.55 : 8.2 + 2.4, 0.15, z], [s < 0 ? -4.55 : 8.2 + 2.4, 0.15, z - 4], [s < 0 ? -8.2 - 2.4 : 4.55, 0.15, z - 4], { r: 0.85, s: SURF.paving, c: kind === 'tr' ? '#935b4f' : kind === 'rl' ? '#746a6c' : '#79737a' }); }
    for (let i = 0; i < 40; i++) B.box(s * 4.48, 0, -i - 0.5, 0.2, 0.17, 1, { c: i % 2 ? '#e8e8e4' : '#1a1a1c' });
    for (const z of [-10, -30]) {
      if(road && start!==undefined && start-z>=road.finish && start-z<road.finish+FORECOURT)continue;
      const m: Look = { c: kind === 'tr' ? '#1c2a24' : '#5a6068', r: 0.4, m: 0.6 };
      B.cyl(s * 5, 0.15, z, 0.1, 0.06, 6.9, m); B.cyl(s * 5, 0.15, z, 0.2, 0.16, 0.6, m); B.rod([s * 5, 6.9, z], [s * 3.9, 7.15, z], 0.045, m);
      B.box(s * 3.7, 7.06, z, 0.95, 0.1, 0.3, m, { ny: { c: '#ffe2b8', g: 9 } }); B.box(s * 3.7, 7.02, z, 0.8, 0.05, 0.22, { c: '#ffe2b8', g: 7 });
      if (kind === 'rl') hibiscus(s, z);
      D.panel(A.planter,s*5.31,.15,z+.62,1.16,1.19,-s*.35,.35,.18);
      B.cyl(s*5,1.05,z,.12,.12,.12,{c:'#ffbf36',g:.5});
      B.cyl(s*5,5.98,z,.104,.104,.12,{c:'#ffbf36',g:.5});
    }
    // Dedicated verges keep feet off the kerb and clear of lamp planters.
    for (const z of (kind==='tr' ? [-3,-7,-14,-19,-24,-27,-34,-38] : [-4,-15,-23,-35])) {
      if (r()<.82) person(s*(5.6+r()*.6),z+r()*1.15,r()*6.28);
    }
    if (kind === 'tu' || kind === 'dw') { const z = -3 - r() * 25, n = 3 + Math.floor(r() * 4); for (let i = 0; i < n; i++) kapcai(s * 5.6, z - i * 0.85, -s * 1.3 + r() * 0.2); }
    if (r() < 0.6) { const z = -5 - r() * 30; B.cyl(s * 5.2, 0.15, z, 0.24, 0.28, 0.85, { c: '#1f7a3a', r: 0.5 }); }
  }

  // Festive bunting hangs above the clearance of every obstacle.
  if (!sight && (kind==='tr' || (kind==='rl' && seed!==1) || kind==='tu')) {
    const palette=['#ff5534','#ffbc19','#12b6ad','#fff3ce'];
    const z=-10, height=(x:number)=>5.9+.04*x*x;
    for (let i=0;i<16;i++) {
      const x=-5+i*.625, end=x+.625;
      D.rod([x,height(x),z],[end,height(end),z],.014,{c:'#172849'},4);
      const mid: [number,number,number]=[x+.32,height(x+.32)-.53,z+.1];
      D.quad([x+.05,height(x),z],mid,mid,[end-.05,height(end),z],{c:palette[(i+seed)%4],g:.64,flutter:[0,.75,.75,0]});
    }
  }
  const row = (s: number, min: number, max: number, f: (s: number, z: number, w: number) => void) => { let z = 0; while (z > -CHUNK + 0.1) { let w = min + r() * (max - min); if (CHUNK + z - w < min) w = CHUNK + z; f(s, z, w); z -= w; } };
  const beginSight=B.vertexCount;
  const took = sight ? sights[sight]() : {}, left = !took.l, right = !took.r;
  const fixed:[number,number]|undefined=sight==='station' ? [beginSight,B.vertexCount] : undefined;
  if (kind === 'rl') { // Jalan Raja Laut: offices behind rain trees
    if (left) row(-1, 18, 22, office); if (right) row(1, 18, 22, office);
    if (sight !== 'school' && sight !== 'rainbow' && sight !== 'welcome') { if (sight !== 'dbkl' && sight !== 'plaza') { rainTree(-1, -8 - r() * 3, 9.5); rainTree(-1, -29 - r() * 3, 9); } if (right) { rainTree(1, -18 - r() * 3, 9.5); rainTree(1, -38, 9); } }
    if (!sight && seed === 2) for (const s of [-1, 1]) flagpole(s, -20);
  } else if (kind === 'si') { // Jalan Sultan Ismail: glass towers under the monorail
    if (left) row(-1, 14, 20, glassTower); if (right) row(1, 14, 20, seed % 2 ? neonBlock : glassTower);
    if (start===undefined) {
    const beam: Look = { c: '#b4b2aa', s: SURF.plaster, r: 0.9 }; B.box(6.3, 8.6, -20, 0.8, 1.3, CHUNK, beam, { ny: { c: '#8a887f' } });
    for (const z of [-8, -32]) { if (sight === 'perdana' && !seed && z === -8) continue; B.box(6.3, 0.15, z, 1.05, 7.4, 1.05, beam); B.box(6.3, 7.5, z, 2.2, 1.1, 1.3, beam); } B.box(6.85, 1.6, -7.4, 1.9, 3, 0.12, { c: '#2a2a30' }, { pz: lit(`board${seed * 2}`, 0.9) });
    }
    for (const s of [-1, 1]) hedge(s, 5, -2, -9.5, s < 0 ? '#c86ad0' : '#ffd23a');
    for (let i = 0; i < 3; i++) { const z = -14 - i * 2.2; D.rod([-4.9, 0.15, z], [-4.9, 3.4, z], 0.03, { c: '#ddd' }, 4); D.quad([-4.9, 1.9, z], [-4.2, 1.85, z + 0.1], [-4.2, 3.2, z], [-4.9, 3.35, z], { c: '#e02a34', r: 0.6, flutter:[0,.8,.8,0] }); }
  } else if (kind === 'tu') { // upper Jalan TAR: walk-up flats and old malls
    if (left) row(-1, 6.4, 7.6, shophouse); if (right) row(1, 10, 14, neonBlock);
    if (left) { rainTree(-1, -12, 8); tree(-7.1, -31, 5.4); } tree(7.1, -26, 5.4);
  } else if (kind === 'tr') { // lower Jalan TAR: textile shophouses, brick underfoot, lights overhead
    if (left) row(-1, 4.8, 6.4, shophouse); if (right) row(1, 4.8, 6.4, shophouse);
    for (const s of [-1, 1]) { for (let i = 0; i < 10; i++) D.cyl(s * 4.85, 0.15, -2 - i * 4, 0.09, 0.08, 0.85, { c: '#2c2c30', r: 0.4, m: 0.5 }, 8); if (s < 0 ? left : right) for (const z of [-6, -26]) tree(s * 6.9, z - (s > 0 ? 9 : 0), 5, true); }
    for (let i = 0; i < 3; i++) { const s = i % 2 ? 1 : -1, z = -11 - i * 12; if (s < 0 ? !left : !right) continue; D.rod([s * 7.1, 1.9, z], [s * 7.1, 1.9, z - 2.2], 0.03, { c: '#aaa', m: 0.8, r: 0.3 }); for (const q of [0, -2.2]) D.rod([s * 7.1, 0.15, z + q], [s * 7.1, 1.9, z + q], 0.03, { c: '#aaa' }); for (let k = 0; k < 7; k++) D.box(s * 7.1, 0.55 + (k % 3) * 0.12, z - 0.2 - k * 0.3, 0.42, 1.3 - (k % 3) * 0.12, 0.09, { c: pick(r, ['#d8487a', '#3a9ac8', '#f0b03a', '#7a4ac0', '#48b07a', '#f4ecd8']), s: SURF.fabric, r: 0.9 }); } // a rail of baju
    for (let i = 0; i < 3; i++) for (let k = 0; k < 15; k++) { const t = k / 14, y = 7.2 - Math.sin(t * Math.PI) * 1.1, z = -4 - i * 13; if (k) { const q = (k - 1) / 14; B.rod([-7.9 + q * 15.8, 7.3 - Math.sin(q * Math.PI) * 1.1, z], [-7.9 + t * 15.8, y + 0.1, z], 0.012, { c: '#222' }, 4); } D.at(sph, -7.9 + t * 15.8, y, z, { c: ['#ffcf70', '#ff7a50', '#70ffc0', '#70b0ff', '#ff70c0'][k % 5], g: 4 }, 0, 0, 0, 0.085); }
  } else if (kind === 'dw') { // Jalan Dang Wangi: shophouses, trees and the hill ahead
    if (left) row(-1, 5, 6.6, shophouse); if (right) row(1, 18, 22, office); if (right) rainTree(1, -14 - r() * 4, 8.5); tree(-7.1, -20, 5.6); if (sight === 'campbell') rainTree(-1, -34, 8.5);
  } else { // Jalan Ampang: towers on one side, rainforest on the other
    if (left) row(-1, 14, 20, glassTower); if (right) jungle(1); hedge(1, 5.1, -2, -20, '#ffd23a'); if (left) tree(-7.1, -20, 5.4);
  }
  return start===undefined || !road ? B.build() : fitBlock(B,start,road,fixed);
}

/** The overhead sign that names each street as you turn into it. */
export function buildStreetSign(A: Record<string, Region>, id: StreetId | 'fin') {
  const B = new Builder(A.blank), m: Look = { c: '#8a9098', r: 0.4, m: 0.6 };
  const ink: Look = {c:'#112549',r:.5}, accent: Look = {c:ACCENT[id],g:.83};
  B.box(0,6.25,0,8.65,1.36,.24,ink,{pz:{tex:A['st_'+id],s:-3,g:.67}});
  B.box(0,7.61,0,9.55,.15,.31,ink);
  B.box(0,6.13,0,9.55,.12,.25,m);
  for(const s of [-1,1]) {
    const x = s*4.82;
    B.box(x,.14,0,.29,7.64,.3,ink);
    B.box(x,.14,0,.44,1.06,.44,m);
    for(const y of [1.24,1.49,1.74,6.15,7.48]) B.box(x,y,0,.31,.12,.34,accent);
    // Pairs of woven diamonds on the two uprights.
    for(const y of [4.84,5.43,6.02]) {
      B.quad([x,y-.29,.18],[x+.23,y,.18],[x,y+.29,.18],[x-.23,y,.18],accent);
      B.quad([x,y-.13,.19],[x+.10,y,.19],[x,y+.13,.19],[x-.10,y,.19],ink);
    }
    B.rod([x,5.45,0],[s*3.92,6.19,0],.085,m);
  }
  return B.build();
}
/** The horizon: haze-coloured towers plus the three landmarks everyone knows. */
export function buildSkyline(A: Record<string, Region>) {
  const r: Rng = rng(118);
  const mk = (f: (b: Builder) => void) => { const b = new Builder(A.blank); f(b); return b.build(); };
  const city = mk((B) => {
    // Two staggered rings behind the three landmark meshes. Only the two
    // inward-facing elevations are needed, even as the camera turns.
    for (let layer=0;layer<2;layer++) for (let i=0;i<96;i++) {
      const a = (i + .5*layer + .24*r()) * Math.PI/48;
      const sin = Math.sin(a), cos = Math.cos(a), D = 510 + layer*123 + r()*58;
      const p = (x: number, y: number, back=0): [number,number,number] =>
        [sin*(D+back)+cos*x, y, -cos*(D+back)+sin*x];
      const style = Math.floor(r()*4), w = 10+r()*8;
      const height = 42 + layer*23 + r()**2*104;
      const tex = A['glass'+Math.floor(r()*4)];
      const trim = pick(r,['#ffcb80','#82efff','#ffe5bc','#a7c7ff']);
      const glass: Look = {tex,c:layer?'#b1c2e1':'#d6e6ff',r:.32};
      const shade: Look = {tex,c:'#7180ac',r:.46};
      const band: Look = {c:trim,g:1.25};
      const tiers = style===0 ? 3 : style===1 ? 2 : 1;
      let y=0;
      for (let j=0;j<tiers;j++) {
        const half = w*(1-j*.22), edge = half*(style===3 ? .05 : .48);
        const top = height - (tiers-1-j)*11;
        const rise = style===2 ? 11 : 0;
        const floors = Math.ceil((top-y)/15);
        for (let f=0;f<floors;f++) {
          const lo = y+(top-y)*f/floors, hi = y+(top-y)*(f+1)/floors;
          const b = rise*f/floors, t = rise*(f+1)/floors;
          B.quad(p(-half,lo,5),p(edge,lo+b),p(edge,hi+t),p(-half,hi,5),glass);
          B.quad(p(edge,lo+b),p(half,lo,9),p(half,hi,9),p(edge,hi+t),shade);
        }
        B.quad(p(-half,top,5),p(edge,top+rise),p(edge,top+rise+1.1),p(-half,top+1.1,5),band);
        B.quad(p(edge,top+rise),p(half,top,9),p(half,top+1.1,9),p(edge,top+rise+1.1),{c:'#7185a9',g:.34});
        if (style===3 || style===2) {
          B.quad(p(edge-.65,y,-.4),p(edge+.65,y,-.4),p(edge+.65,top+rise,-.4),p(edge-.65,top+rise,-.4),{c:'#d7efff',g:.47});
        }
        y=top+1.1;
      }
      if (style!==2) {
        B.quad(p(-5,y,6),p(3,y,6),p(3,y+4,6),p(-5,y+4,6),{c:'#546488'});
        if (height>105) {
          B.quad(p(-.5,y+4,6),p(.5,y+4,6),p(.3,y+14,6),p(-.3,y+14,6),{c:'#354472'});
          B.at(dot,...p(0,y+14,6),{c:'#ff503a',g:8},0,0,0,.85);
        }
      }
    }
  });
  const petronas = mk((B) => {
    const star = (R: number) => { const s: [number, number][] = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.2832, k = i % 4; s.push([Math.cos(a) * R * (k === 0 ? 1 : k === 2 ? 0.86 : 0.93), Math.sin(a) * R * (k === 0 ? 1 : k === 2 ? 0.86 : 0.93)]); } return s; };
    for (const sx of [-1, 1]) {
      const X = sx * 24; const tiers: [number, number, number][] = [[0, 96, 13], [96, 116, 11.4], [116, 130, 9.4], [130, 141, 7], [141, 149, 4.6]];
      for (const [y0, y1, R] of tiers) {
        const st = 1.6, s = star(R);
        for (let y = y0; y < y1 - 0.1; y += st) for (let i = 0; i < 32; i++) {
          const a = s[i], b = s[(i + 1) % 32]; if (a[1] < -4 && b[1] < -4) continue;
          const lift = 0.45 + 0.55 * ((y - y0) / (y1 - y0)), side = 0.55 + 0.45 * Math.max(0, a[1] / R);
          B.quad([X + b[0], y, b[1]], [X + a[0], y, a[1]], [X + a[0], y + st * 0.62, a[1]], [X + b[0], y + st * 0.62, b[1]], { c: '#e8f0ff', g: 1.05 * lift * side });
          B.quad([X + b[0], y + st * 0.62, b[1]], [X + a[0], y + st * 0.62, a[1]], [X + a[0], y + st, a[1]], [X + b[0], y + st, b[1]], { c: r() < 0.3 ? '#ffe8b8' : '#38465c', g: r() < 0.3 ? 0.8 : 0.4 });
        }
        B.cyl(X, y1, 0, R, R * 0.92, 0.7, { c: '#fff', g: 2.1 }, 24);
      }
      B.cyl(X, 149, 0, 3.6, 1.1, 7, { c: '#f4f8ff', g: 1.6 }, 12); B.cyl(X, 156, 0, 0.8, 0.25, 19, { c: '#fff', g: 2 }, 8); B.at(sph, X, 160, 0, { c: '#fff', g: 2.4 }, 0, 0, 0, 1.4); B.at(sph, X, 176, 0, { c: '#ff3020', g: 8 }, 0, 0, 0, 0.7);
    }
    B.box(0, 60, 0, 24, 1.6, 3, { c: '#dfe8f8', g: 1.4 }); B.box(0, 63, 0, 24, 1.2, 3, { c: '#dfe8f8', g: 1.4 });
    B.rod([-11, 45, 0], [0, 60, 0], 0.7, { c: '#dfe8f8', g: 1 }); B.rod([11, 45, 0], [0, 60, 0], 0.7, { c: '#dfe8f8', g: 1 });
  });
  const tower = mk((B) => {
    for (let i = 0; i < 46; i++) { const a = r() * 6.28, q = Math.sqrt(r()); B.at(sph, Math.cos(a) * q * 74, -4 + (1 - q) * 26, Math.sin(a) * q * 20 + 14, { c: pick(r, ['#35602c', '#44702f', '#2c5228']) }, 0, r(), 0, [15, 10, 12]); } // Bukit Nanas, the hill it stands on
    B.cyl(0, 0, 0, 6, 3.4, 92, { c: '#c86ad8', g: 0.7 }, 14); for (let y = 8; y < 90; y += 9) B.cyl(0, y, 0, 5.8 - y * 0.024, 5.7 - y * 0.024, 0.8, { c: '#ff9af0', g: 1.6 }, 14);
    B.cyl(0, 92, 0, 3.6, 11, 9, { c: '#d8a0ff', g: 0.9 }, 20); B.cyl(0, 101, 0, 11.4, 11.4, 1.6, { c: '#fff', g: 2.2 }, 20); B.cyl(0, 102.6, 0, 10.4, 8, 5, { c: '#ffd890', g: 1.4 }, 20); B.cyl(0, 107.6, 0, 8, 4, 4, { c: '#c86ad8', g: 1 }, 20);
    B.cyl(0, 111, 0, 1.6, 0.9, 26, { c: '#e8c8ff', g: 1.1 }); B.cyl(0, 137, 0, 0.6, 0.2, 18, { c: '#ff7a6a', g: 1.5 }); B.at(sph, 0, 155, 0, { c: '#ff2010', g: 8 }, 0, 0, 0, 0.8);
  });
  const merdeka = mk((B) => {
    const ring = (y: number, R: number, tw: number): [number, number, number][] => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i * 0.7854 + tw, k = i % 2 ? 0.8 : 1; return [Math.cos(a) * R * k, y, Math.sin(a) * R * k]; });
    const N = 34; let p = ring(0, 19, 0);
    for (let j = 1; j <= N; j++) {
      const t = j / N, q = ring(t * 168, 19 - 13 * t * t - 2 * Math.sin(t * 6), t * 0.5);
      for (let i = 0; i < 8; i++) { const n = (i + 1) % 8; const g = (i + j) % 5 === 0 ? 1.5 : 0.26 + (i % 2) * 0.16; B.quad(p[n], p[i], q[i], q[n], { c: (i + j) % 5 === 0 ? '#fff2cc' : '#8fb4d8', g }); B.rod(p[i], q[i], 0.28, { c: '#fff', g: 1.6 }, 4); }
      p = q;
    }
    B.cyl(0, 166, 0, 3.4, 0.2, 52, { c: '#fff', g: 1.8 }, 6); B.at(sph, 0, 219, 0, { c: '#ff2010', g: 8 }, 0, 0, 0, 0.9);
  });
  const train = mk((B) => {
    for (let i=0;i<4;i++) {
      const t = lit2(A.train), z = -i*9.4;
      B.box(0,0,z,2.3,2.5,9,{c:'#e8ecf0',r:.2},{px:t,nx:t,pz:{c:'#141a20',r:.1}});
      B.box(0,-.42,z,1.38,.43,8.5,{c:'#172641'});
      B.box(0,2.5,z,1.72,.22,5.4,{c:'#889ab1'});
      for (const s of [-1,1]) {
        B.box(s*1.16,.12,z,.045,.11,8.99,{c:'#14325e'});
        B.box(s*1.16,2.18,z,.045,.07,8.99,{c:'#ffb837',g:.46});
        B.box(s*.52,-.64,z,.2,.4,7.6,{c:'#343a4b'});
      }
      if(i) B.box(0,.2,z+4.7,1.88,2,.42,{c:'#21324a'});
    }
    for (const x of [-0.7, 0.7]) B.box(x, 0.5, 4.52, 0.35, 0.2, 0.06, { c: '#fff', g: 9 });
  });
  return { city, petronas, tower, merdeka, train };
}
const lit2 = (tex: Region): Look => ({ tex, r: 0.2, g: 0 });
