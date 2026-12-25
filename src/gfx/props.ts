import * as THREE from 'three';
import { Builder, type Look } from './builder';
import type { Region } from './atlas';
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
function car(B: Builder, A: Atl, v: number, taxi: boolean) {
  const paint = taxi ? PAINT[0] : PAINT[v];
  const L = taxi ? 4.2 : 3.9, k: Look = { c: paint, r: 0.16, m: 0.35 }, glass: Look = { c: '#203650', r: 0.04, m: 0.2 };
  hull(B, [[0.12, 0.3], [0.08, 0.86], [0.3, 0.95], [L - 1.1, 0.95], [L - 0.2, 0.76], [L - 0.08, 0.4], [L - 0.2, 0.24], [0.3, 0.24]], 1.72, k);
  hull(B, taxi ? [[0.55, 0.95], [1.05, 1.42], [2.35, 1.45], [3.1, 0.95]] : [[0.2, 0.95], [0.5, 1.4], [2.05, 1.46], [2.85, 0.95]], 1.5, glass, 0.07);
  B.box(0, 1.44, taxi ? -1.7 : -1.28, 1.36, 0.07, taxi ? 1.35 : 1.6, taxi ? {c:'#fff7ea'} : k);
  for (const s of [-1, 1]) {
    B.box(s * 0.62, 0.6, -L + 0.06, 0.36, 0.17, 0.12, { c: '#fff4d8', g: 6 });
  }
  B.box(0, 0.28, -0.04, 1.6, 0.2, 0.12, { c: '#1a1c20' });
  B.box(0, 0.12, -L / 2, 1.5, 0.12, L - 0.6, { c: '#08080a' });
  wheels(B, [-0.75, -L + 0.75], 0.86);
  B.panel(A['vehicle'+(taxi ? 2 : [0,1,5][v])],0,-.005,.128,1.91,taxi?1.78:1.59,0,.58);
  // Two-tone tailgate, roof spoiler and glass catching the sky.
  B.box(0, .82, -.032, 1.58, .038, .075, { c:'#ffcd7c', r:.28 });
  B.box(0, .42, -.016, 1.55, .044, .09, { c:'#23304a' });
  B.box(0, 1.45, taxi?-.96:-.43, 1.52, .055, .24, k);
  for (const x of [-.7,.7]) {
    B.rod([x,.92,taxi?-.45:-.15],[x,1.47,taxi?-1:-.48],.055,k);
    B.box(x, .32, .035, .17,.044,.06,{c:'#ff482d',g:.85});
  }
  B.box(0,1.37,taxi?-.89:-.38,.55,.04,.08,{c:'#ff231f',g:2});
  if (taxi) B.box(0, 0.7, -L / 2, 1.735, 0.2, L - 0.9, { c: '#f4f4f0', r: 0.2 });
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
      B.panel(A.vehicle3,0,0,.23,2.12,2.26,0,.55);
      wheels(B, [-0.9, -3.8], 0.95, 0.36); break;
    }
    case 'bus': {
      const L = S.len, side = T('busside', { r: 0.25 });
      B.box(0, 0.35, -L / 2, 2.2, 2.65, L, { c: '#f2f2f0', r: 0.25 }, { px: side, nx: side, pz: T('busback', { r: 0.25, g: 0.05 }), nz: { c: '#10161c', r: 0.1 } });
      B.box(0, 3, -L * 0.62, 1.6, 0.2, 2.6, { c: '#d8dade' }); B.box(0, 0.2, -L / 2, 2, 0.2, L - 0.4, { c: '#0a0a0c' });
      for (const s of [-1, 1]) { B.box(s * 0.92, 0.85, 0.02, 0.22, 0.45, 0.06, { c: '#ff1a10', g: 3 }); B.box(s * 0.8, 0.7, -L, 0.4, 0.22, 0.08, { c: '#fff4d8', g: 7 }); B.box(s * 0.7, 2.86, 0.02, 0.2, 0.09, 0.05, { c: '#ff8a10', g: 3 }); }
      B.panel(A.vehicle4,0,0,.10,2.45,3.17,0,.66);
      B.box(0, 0.5, 0.02, 0.5, 0.13, 0.03, { c: '#fff' }, { pz: T('plate') }); wheels(B, [-2, -L + 2.1], 1.1, 0.46); break;
    }
    case 'lorry': {
      const L = S.len, H = S.y1, w = 2.1, side = T('lorry', { r: 0.5 });
      B.quad([-w / 2, 0.02, 0], [w / 2, 0.02, 0], [w / 2, H, -RAMP], [-w / 2, H, -RAMP], T('ramp', { r: 0.45, g: 0.1 }));
      for (const s of [-1, 1]) { B.rod([s * 1.05, 0.06, 0], [s * 1.05, H, -RAMP], 0.06, { c: '#ffcf1a', g: 1.6 }); for (const t of [0.4, 0.7, 1]) B.rod([s * 0.98, 0, -RAMP * t], [s * 0.98, H * t, -RAMP * t], 0.05, { c: '#666' }); }
      const Lb = L - RAMP; B.box(0, 0.75, -RAMP - Lb / 2, w, H - 0.75, Lb, { c: '#17756b' }, { px: side, nx: side, py: T('ramp', { c: '#a8a29a' }) }); B.box(0, 0.45, -RAMP - Lb / 2, 1.6, 0.3, Lb, { c: '#101012' });
      for (const s of [-1, 1]) { B.box(s * 1.06, H - 0.02, -RAMP - Lb / 2, 0.07, 0.08, Lb, { c: '#ffb020', g: 1.8 }); B.box(s * 0.85, 0.55, -RAMP + 0.03, 0.3, 0.2, 0.06, { c: '#ff1a10', g: 3 }); }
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
function reward(A: Atl, index: number, size: number, ring?: string) {
  const b = new Builder(A.blank);
  b.panel(A['treat'+index],0,-size/2,0,size,size,0,.88);
  if (ring) b.at(new THREE.TorusGeometry(size*.52,.024,5,36),0,0,-.035,{c:ring,g:2.3});
  return b.build();
}
export const cookieGeo = (A: Atl, k: number) => reward(A,k,1.08,'#ffcb42');
export const chipGeo = (A: Atl) => reward(A,10,.67);
export const powerGeo = (kind: string, A: Atl) => reward(A,kind==='teh'?12:kind==='magnet'?13:14,1.14,'#56ffe4');
/** A few looks per obstacle, built once and reused. */
export function propGeos(A: Atl) {
  const n: Record<Kind, number> = { barrier: 1, trench: 1, beam: 1, car: 3, taxi: 1, van: 1, bus: 1, stall: 1, lorry: 1, bike: 1 };
  return Object.fromEntries((Object.keys(n) as Kind[]).map((k) => [k, Array.from({ length: n[k] }, (_, i) => build(k, i, A))])) as Record<Kind, THREE.BufferGeometry[]>;
}
