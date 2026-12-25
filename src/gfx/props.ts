import * as THREE from 'three';
import { Builder, type Look } from './builder';
import type { Region } from './atlas';
import { SPEC, RAMP, type Kind } from '../sim/course';
import { rng } from '../sim/rng';
import { COOKIES } from '../cookies';

type Atl = Record<string, Region>;
const PAINT = ['#c4202a', '#e8e8ea', '#20242a', '#2a62c4', '#8a949e', '#e0a21a', '#1f7a6a'];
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
function car(B: Builder, A: Atl, paint: string, taxi: boolean) {
  const L = taxi ? 4.2 : 3.9, k: Look = { c: paint, r: 0.16, m: 0.35 }, glass: Look = { c: '#0a0f16', r: 0.04, m: 0.2 };
  hull(B, [[0.12, 0.3], [0.08, 0.86], [0.3, 0.95], [L - 1.1, 0.95], [L - 0.2, 0.76], [L - 0.08, 0.4], [L - 0.2, 0.24], [0.3, 0.24]], 1.72, k);
  hull(B, taxi ? [[0.55, 0.95], [1.05, 1.42], [2.35, 1.45], [3.1, 0.95]] : [[0.2, 0.95], [0.5, 1.4], [2.05, 1.46], [2.85, 0.95]], 1.5, glass, 0.07);
  B.box(0, 1.44, taxi ? -1.7 : -1.28, 1.36, 0.07, taxi ? 1.35 : 1.6, k);
  for (const s of [-1, 1]) {
    B.box(s * 0.68, 0.62, 0.0, 0.34, 0.24, 0.1, { c: '#ff1a10', g: 2.8 }); B.box(s * 0.68, 0.54, 0.0, 0.3, 0.07, 0.1, { c: '#ffd0a0', g: 0.9 });
    B.box(s * 0.62, 0.6, -L + 0.06, 0.36, 0.17, 0.12, { c: '#fff4d8', g: 6 }); B.box(s * 0.94, 0.98, -L + 1.35, 0.2, 0.13, 0.12, k);
  }
  B.box(0, 0.28, -0.04, 1.6, 0.2, 0.12, { c: '#1a1c20' }); B.box(0, 0.56, 0.0, 0.5, 0.13, 0.06, { c: '#fff' }, { pz: { tex: A.plate } });
  B.box(0, 0.12, -L / 2, 1.5, 0.12, L - 0.6, { c: '#08080a' });
  wheels(B, [-0.75, -L + 0.75], 0.86);
  if (taxi) { B.box(0, 1.51, -1.6, 0.62, 0.2, 0.2, { c: '#111' }, { pz: { tex: A.taxi, g: 0.6 }, nz: { tex: A.taxi, g: 0.6 } }); B.box(0, 0.7, -L / 2, 1.735, 0.2, L - 0.9, { c: '#f4f4f0', r: 0.2 }); }
}

function build(kind: Kind, v: number, A: Atl): THREE.BufferGeometry {
  const B = new Builder(A.blank), S = SPEC[kind], r = rng(v + 1);
  const T = (n: string, k: Look = {}): Look => ({ tex: A[n], ...k });
  switch (kind) {
    case 'car': car(B, A, PAINT[v % PAINT.length], false); break;
    case 'taxi': car(B, A, v % 2 ? '#c4181e' : '#1b3f9c', true); break;
    case 'van': {
      const p: Look = { c: v % 2 ? '#e8e6e0' : '#d6a02a', r: 0.3 };
      hull(B, [[0, 0.32], [0, 2.02], [3.5, 2.08], [4.35, 1.1], [4.7, 0.95], [4.7, 0.3]], 1.86, p);
      B.box(0, 1.2, 0.09, 1.5, 0.62, 0.04, { c: '#0a0f16', r: 0.05 }); for (const s of [-1, 1]) { B.box(s * 0.8, 0.62, 0.09, 0.16, 0.5, 0.05, { c: '#ff1a10', g: 2.8 }); B.box(s * 0.94, 1.2, -3.5, 0.04, 0.55, 0.9, { c: '#0a0f16', r: 0.05 }); B.box(s * 0.66, 0.6, -4.8, 0.3, 0.2, 0.1, { c: '#fff4d8', g: 6 }); }
      B.box(0, 0.45, 0.09, 0.5, 0.13, 0.04, { c: '#fff' }, { pz: T('plate') }); B.box(0, 0.78, 0.09, 1.3, 0.24, 0.04, { c: '#fff' }, { pz: T(`sign${[6, 15, 2][v % 3]}`, { g: 0.15 }) });
      wheels(B, [-0.9, -3.8], 0.95, 0.36); break;
    }
    case 'bus': {
      const L = S.len, side = T('busside', { r: 0.25 });
      B.box(0, 0.35, -L / 2, 2.2, 2.65, L, { c: '#f2f2f0', r: 0.25 }, { px: side, nx: side, pz: T('busback', { r: 0.25, g: 0.05 }), nz: { c: '#10161c', r: 0.1 } });
      B.box(0, 3, -L * 0.62, 1.6, 0.2, 2.6, { c: '#d8dade' }); B.box(0, 0.2, -L / 2, 2, 0.2, L - 0.4, { c: '#0a0a0c' });
      for (const s of [-1, 1]) { B.box(s * 0.92, 0.85, 0.02, 0.22, 0.45, 0.06, { c: '#ff1a10', g: 3 }); B.box(s * 0.8, 0.7, -L, 0.4, 0.22, 0.08, { c: '#fff4d8', g: 7 }); B.box(s * 0.7, 2.86, 0.02, 0.2, 0.09, 0.05, { c: '#ff8a10', g: 3 }); }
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
    case 'stall': {
      const c = ['#d83a2a', '#e8a81e', '#2a7ac0', '#2a9a5a'][v % 4];
      B.box(0, 0.35, -0.9, 1.75, 0.72, 1.2, T('stripes', { c: '#fff' }), { pz: T(`sign${[1, 3, 5, 9, 11][v % 5]}`, { g: 0.3 }), py: { c: '#c8ccd0', r: 0.2, m: 0.9 } });
      wheels(B, [-0.9], 0.95, 0.35); for (const x of [-0.8, 0.8]) for (const z of [-0.35, -1.45]) B.rod([x, 1, z], [x, 2, z], 0.025, { c: '#ccc', m: 1, r: 0.3 });
      B.box(0, 1.07, -1.2, 1.5, 0.5, 0.5, { c: '#ffcf8a', g: 0.7 }); for (let i = 0; i < 7; i++) B.at(sph, -0.6 + i * 0.2, 1.14, -0.55, { c: ['#e0a050', '#c86a30', '#f0c878'][i % 3] }, 0, 0, 0, 0.09);
      const n = 12; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, R = 1.15; B.quad([Math.cos(b) * R, 2.02, -0.9 + Math.sin(b) * R], [Math.cos(a) * R, 2.02, -0.9 + Math.sin(a) * R], [0, 2.6, -0.9], [0, 2.6, -0.9], { c: i % 2 ? c : '#f8f4e8', g: 0.3 }); }
      B.at(sph, 0, 1.86, -0.7, { c: '#fff0c8', g: 8 }, 0, 0, 0, 0.09); break;
    }
    case 'barrier':
      for (const x of [-0.52, 0.52]) hull2(B, x, A);
      for (const x of [-0.8, 0.8]) { B.box(x, 0.88, -0.25, 0.13, 0.17, 0.1, { c: '#ffa010', g: 7 }); }
      break;
    case 'beam': {
      for (const s of [-1, 1]) { B.box(s * 1.1, 0, -0.25, 0.14, 3.1, 0.14, { c: '#ffb81a', r: 0.5 }); B.box(s * 1.1, 0, -0.25, 0.5, 0.12, 0.7, { c: '#333' }); B.at(sph, s * 1.1, 3.16, -0.25, { c: '#ff3010', g: 7 }, 0, 0, 0, 0.09); }
      B.box(0, 1.22, -0.25, 2.2, 1.05, 0.12, { c: '#ffc414' }, { pz: T('beam', { g: 0.25 }) }); B.box(0, 2.45, -0.25, 2.2, 0.22, 0.12, T('stripes', { g: 0.2 })); B.box(0, 2.9, -0.25, 2.2, 0.1, 0.1, { c: '#ffb81a' }); break;
    }
    case 'trench': {
      B.box(0, 0.0, -1.2, 2.05, 0.03, 2.3, { c: '#050404', r: 1 }); for (const s of [-1, 1]) { B.box(s * 1.05, 0, -1.2, 0.1, 0.12, 2.5, { c: '#ffc414', g: 0.7 }); B.box(0, 0, -1.2 + s * 1.2, 2.2, 0.12, 0.1, { c: '#ffc414', g: 0.7 }); }
      for (const [x, z] of [[-1, 0], [1, 0], [-1, -2.4], [1, -2.4]]) { B.cyl(x, 0.04, z, 0.17, 0.035, 0.62, { c: '#ff5a10', g: 0.5 }, 10); B.cyl(x, 0.25, z, 0.115, 0.085, 0.12, { c: '#fff', g: 0.8 }, 10); B.box(x, 0, z, 0.38, 0.05, 0.38, { c: '#ff5a10' }); }
      for (let i = 0; i < 9; i++) B.at(sph, -0.8 + r() * 1.6, 0, -0.3 - r() * 1.8, { c: '#3a2c20' }, 0, 0, 0, 0.1 + r() * 0.08); break;
    }
    case 'bike': { // rides toward you: front faces +z
      const c = ['#19b85a', '#e0482a', '#e8408a'][v % 3], blk: Look = { c: '#0c0c0e' };
      for (const z of [-0.25, -1.55]) { B.at(new THREE.TorusGeometry(0.27, 0.07, 8, 18), 0, 0.33, z, blk, 0, Math.PI / 2); B.at(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 8), 0, 0.33, z, { c: '#aaa', m: 1, r: 0.2 }, 0, 0, Math.PI / 2); }
      B.rod([0, 0.33, -0.25], [0, 1.02, -0.5], 0.05, { c: '#999', m: 1, r: 0.25 }); B.at(sph, 0, 0.72, -0.4, { c: '#c4202a', r: 0.2 }, 0, 0, 0, [0.19, 0.34, 0.14]); B.box(0, 0.45, -0.95, 0.24, 0.3, 0.8, { c: '#c4202a', r: 0.2 }); B.box(0, 0.75, -1.25, 0.28, 0.12, 0.8, blk);
      B.rod([-0.34, 1.05, -0.55], [0.34, 1.05, -0.55], 0.025, blk); B.at(sph, 0, 0.92, -0.3, { c: '#fff6e0', g: 16 }, 0, 0, 0, 0.1);
      B.at(new THREE.CapsuleGeometry(0.17, 0.4, 4, 10), 0, 1.16, -1.05, { c }, 0.12); B.at(sph, 0, 1.6, -0.98, { c: '#f0f0f0', r: 0.12 }, 0, 0, 0, 0.15); B.at(sph, 0, 1.59, -0.9, { c: '#0a0c10', r: 0.03 }, 0, 0, 0, [0.12, 0.08, 0.1]);
      for (const s of [-1, 1]) { B.rod([s * 0.2, 1.34, -1.02], [s * 0.32, 1.08, -0.58], 0.055, { c }); B.rod([s * 0.12, 0.84, -1.05], [s * 0.2, 0.72, -0.62], 0.085, { c: '#1a2030' }); B.rod([s * 0.2, 0.72, -0.62], [s * 0.18, 0.3, -0.8], 0.065, { c: '#1a2030' }); }
      B.box(0, 0.88, -1.62, 0.55, 0.55, 0.5, { c, r: 0.6, g: 0.15 }); break;
    }
  }
  return B.build();
}
function hull2(B: Builder, x: number, A: Atl) {
  const s = new THREE.Shape([[-0.25, 0], [0.25, 0], [0.22, 0.2], [0.1, 0.42], [0.08, 0.88], [-0.08, 0.88], [-0.1, 0.42], [-0.22, 0.2]].map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5);
  B.at(g, x, 0, -0.25, { c: x < 0 ? '#ff4a12' : '#f6f4ee', r: 0.35, g: 0.12 }, 0, Math.PI / 2, 0); B.box(x, 0.46, -0.16, 0.9, 0.36, 0.02, { tex: A.stripes, g: 0.35 });
}

export function cookieGeo(A: Atl, k: number) {
  const { base, chip } = COOKIES[k], B = new Builder(A.blank), g = new THREE.SphereGeometry(0.42, 32, 20), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(y, x), q = 1 + 0.02 * Math.sin(a * 5 + k) + 0.012 * Math.sin(a * 11), t = 1 + 0.13 * Math.sin(x * 24 + k) * Math.cos(y * 21 + 1) + 0.07 * Math.sin(x * 47 + y * 39); P.setXYZ(i, x * q, y * q, z * 0.3 * t); }
  g.computeVertexNormals(); B.at(g, 0, 0, 0, { c: base, g: 0.38, r: 0.75 });
  for (const s of [-1, 1]) for (let i = 0; i < 13; i++) { const a = i * 2.4 + k, R = 0.33 * Math.sqrt((i + 0.3) / 13); B.at(sph, Math.cos(a) * R, Math.sin(a) * R, s * 0.128 * Math.sqrt(1 - (R / 0.45) ** 2), { c: chip, r: 0.3, g: 0.2 }, a, a, 0, [0.056, 0.05, 0.036]); }
  return B.build();
}
/** A choc chip to run through: a little gold-baked cookie, bright enough to read from the far end of the street. */
export function chipGeo(A: Atl) {
  const B = new Builder(A.blank);
  const dot = new THREE.IcosahedronGeometry(1, 0); // there can be a hundred of these on screen, so they are built from very little
  B.at(new THREE.CylinderGeometry(0.31, 0.31, 0.11, 12), 0, 0, 0, { c: '#ffc53d', g: 0.85, r: 0.35 }, Math.PI / 2);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = i * 2.4 + s, R = 0.07 + 0.05 * (i % 3); B.at(dot, Math.cos(a) * R, Math.sin(a) * R, s * 0.05, { c: '#5a2a10', r: 0.3 }, 0, 0, 0, [0.055, 0.055, 0.03]); }
  return B.build();
}
export function powerGeo(kind: string, A: Atl) {
  const B = new Builder(A.blank);
  if (kind === 'teh') { // teh tarik ikat tepi
    B.at(sph, 0, 0, 0, { c: '#d07a38', g: 0.7, r: 0.1 }, 0, 0, 0, [0.3, 0.38, 0.22]); B.at(new THREE.ConeGeometry(0.2, 0.26, 10), 0, 0.42, 0, { c: '#fff', r: 0.1, g: 0.35 }, Math.PI); B.rod([0.05, 0.1, 0], [0.16, 0.85, 0], 0.03, { c: '#ff2a5a', g: 1.2 }); B.at(new THREE.TorusGeometry(0.17, 0.018, 5, 16), -0.08, 0.62, 0, { c: '#ff3040', g: 1 });
  } else if (kind === 'magnet') { B.at(new THREE.TorusGeometry(0.25, 0.09, 8, 18, Math.PI), 0, 0.02, 0, { c: '#e8362c', g: 0.6, r: 0.25 }); for (const s of [-1, 1]) B.box(s * 0.25, -0.2, 0, 0.18, 0.2, 0.18, { c: '#f4f1ea', g: 0.5, r: 0.3 });
  } else { B.at(new THREE.SphereGeometry(0.36, 18, 10, 0, 6.3, 0, 1.9), 0, -0.05, 0, { c: '#ffd21a', g: 0.5, r: 0.1 }, 0.15); B.at(sph, 0, 0.0, 0.16, { c: '#101820', r: 0.02 }, 0, 0, 0, [0.27, 0.15, 0.24]); }
  B.at(new THREE.TorusGeometry(0.62, 0.022, 6, 40), 0, 0.05, 0, { c: '#8affe0', g: 3.5 });
  return B.build();
}
/** A few looks per obstacle, built once and reused. */
export function propGeos(A: Atl) {
  const n: Record<Kind, number> = { barrier: 1, trench: 1, beam: 1, car: 7, taxi: 2, van: 3, bus: 1, stall: 5, lorry: 1, bike: 3 };
  return Object.fromEntries((Object.keys(n) as Kind[]).map((k) => [k, Array.from({ length: n[k] }, (_, i) => build(k, i, A))])) as Record<Kind, THREE.BufferGeometry[]>;
}
