import * as THREE from 'three';
import { Builder, type Look } from './builder';
import type { Region } from './atlas';
import { rng, pick, type Rng } from '../sim/rng';
import { DISTRICT_LEN } from '../sim/course';
import { OUTFITS, standing, type Pose } from './people';
import { SURF } from './surfaces';

export const CHUNK = 40;
type C = THREE.ColorRepresentation;
export interface District {
  id: string; name: string; sub: string;
  sky: [C, C]; fog: C; dens: number; neonA: C; neonB: C; lamp: C; wet: number; rain: number;
  /** Where each landmark stands on the horizon, in degrees off the street. */
  petronas: number; tower: number; merdeka: number; near: number;
  day: { sky: [C, C]; fog: C; dens: number; sun: C; sunI: number; amb: C; ambI: number; wet: number; over: number };
}
export const DISTRICTS: District[] = [
  { id: 'bb', name: 'BUKIT BINTANG', sub: '10:04 PM', sky: ['#0d1c52', '#5a5ca6'], fog: '#3d4785', dens: 0.0062, neonA: '#ff2a86', neonB: '#2a9dff', lamp: '#ffb070', wet: 0.75, rain: 0, petronas: -1, tower: -15, merdeka: 24, near: 1, day: { sky: ['#1668c4', '#8fd0ec'], fog: '#c3e4ea', dens: 0.0034, sun: '#fff0d6', sunI: 4.6, amb: '#b4d2ff', ambI: 2.1, wet: 0.12, over: 0 } },
  { id: 'ps', name: 'PETALING STREET', sub: 'CHINATOWN', sky: ['#101d4c', '#7a5c92'], fog: '#51477c', dens: 0.0066, neonA: '#ff3a1e', neonB: '#ff9a2a', lamp: '#ff9a4a', wet: 0.45, rain: 0, petronas: 20, tower: 11, merdeka: -1.5, near: 1, day: { sky: ['#2272c6', '#a5d8e6'], fog: '#e2e2cf', dens: 0.0042, sun: '#ffdfae', sunI: 4.8, amb: '#cfd8f0', ambI: 2.0, wet: 0.1, over: 0.1 } },
  { id: 'dm', name: 'DATARAN MERDEKA', sub: 'STORM ROLLING IN', sky: ['#111c3a', '#46557c'], fog: '#364364', dens: 0.0082, neonA: '#ff9a3c', neonB: '#ffc070', lamp: '#ffc890', wet: 1, rain: 1, petronas: 14, tower: 3, merdeka: -13, near: 1, day: { sky: ['#5f7488', '#a9b9c0'], fog: '#aebcc1', dens: 0.0085, sun: '#dfe6ee', sunI: 1.3, amb: '#c4d0dc', ambI: 2.9, wet: 1, over: 1 } },
  { id: 'kb', name: 'KAMPUNG BARU', sub: 'SMELLS LIKE SATAY', sky: ['#0a2450', '#3d7f98'], fog: '#2c5a78', dens: 0.0060, neonA: '#ffa040', neonB: '#30d0a0', lamp: '#ffb060', wet: 0.6, rain: 0, petronas: -2, tower: 17, merdeka: 30, near: 1.15, day: { sky: ['#1470c8', '#94dbe8'], fog: '#c4e8e0', dens: 0.0032, sun: '#fff0c8', sunI: 4.9, amb: '#bfe0ee', ambI: 2.1, wet: 0.45, over: 0.15 } },
  { id: 'kl', name: 'KLCC', sub: 'ALMOST THERE. NOT REALLY.', sky: ['#0b1b58', '#4c6fb8'], fog: '#34539a', dens: 0.0056, neonA: '#3a7dff', neonB: '#a06bff', lamp: '#d8e4ff', wet: 0.85, rain: 0, petronas: 0, tower: -20, merdeka: 28, near: 1.3, day: { sky: ['#1c62c4', '#a8d6ea'], fog: '#e6e4d0', dens: 0.0033, sun: '#ffd296', sunI: 5.2, amb: '#c8d0f4', ambI: 2.0, wet: 0.2, over: 0 } },
];
export const districtAt = (d: number) => Math.min(DISTRICTS.length - 1, Math.floor(Math.max(0, d) / DISTRICT_LEN));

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

let pool: THREE.BufferGeometry[] | undefined;
/** Twelve bystanders, sculpted once: six outfits in two poses each. The first eight also cheer. */
function crowd() {
  return (pool ??= [
    ...OUTFITS.flatMap((o, i) => (['stand', i % 2 ? 'phone' : 'walk'] as Pose[]).map((p) => standing(o, p))),
    ...OUTFITS.map((o) => standing(o, 'cheer')),
  ]);
}

/** The arch, the crowd, and the reason you ran: a cart of warm cookies at the end of the street. */
export function buildFinish(A: Record<string, Region>) {
  const B = new Builder(A.blank), r = rng(2500), steel: Look = { c: '#d0d4da', r: 0.3, m: 0.7 };
  B.quad([-4.4, 0.012, 1], [4.4, 0.012, 1], [4.4, 0.012, -1], [-4.4, 0.012, -1], { tex: A.checker, r: 0.6 });
  B.box(0, 5.2, 0, 10.4, 2.1, 0.5, { c: '#ffb531' }, { pz: { tex: A.finish, g: 0.5 }, nz: { tex: A.finish, g: 0.5 } });
  for (const s of [-1, 1]) {
    for (const [x, z] of [[4.75, 0.3], [5.35, 0.3], [4.75, -0.3], [5.35, -0.3]]) B.rod([s * x, 0, z], [s * x, 7.6, z], 0.05, steel);
    for (let y = 0; y < 7.4; y += 0.75) { B.rod([s * 4.75, y, 0.3], [s * 5.35, y + 0.75, 0.3], 0.03, steel); B.rod([s * 4.75, y, -0.3], [s * 5.35, y + 0.75, -0.3], 0.03, steel); }
    B.box(s * 5.05, 7.5, 0, 0.9, 0.5, 0.9, { c: '#ff2a86', g: 2.5 });
    for (let i = 0; i < 17; i++) { // barriers with everyone leaning over them
      const z = 26 - i * 3.6; B.box(s * 4.75, 0.35, z, 0.06, 0.75, 3.3, { tex: A.stripes, r: 0.5, g: 0.1 }); B.rod([s * 4.75, 1.14, z + 1.6], [s * 4.75, 1.14, z - 1.6], 0.035, steel);
      for (let k = 0; k < 2; k++) { const h = 0.92 + r() * 0.14; B.at(crowd()[r() < 0.8 ? 12 + Math.floor(r() * 6) : Math.floor(r() * 12)], s * (5.2 + (k % 2) * 0.65 + r() * 0.15), 0.15, z - 0.9 + k * 1.7 + r() * 0.3, { r: 0.85, s: SURF.fabric }, 0, s * 1.35 + r() * 0.4, 0, [h, h, h]); }
    }
  }
  const z = -36; // the cookie cart
  B.box(0, 0.4, z, 2.6, 0.85, 1.3, { c: '#8a4a22', r: 0.6 }, { pz: { tex: A.cookies, g: 0.5 } }); B.box(0, 1.25, z, 2.7, 0.07, 1.4, { c: '#f4e4c8' });
  for (const x of [-1.2, 1.2]) for (const q of [-0.55, 0.55]) B.rod([x, 1.2, z + q], [x, 2.7, z + q], 0.03, steel);
  for (let i = 0; i < 9; i++) { const a = -1.5 + i / 3; B.quad([a, 2.55, z + 1], [a + 1 / 3, 2.55, z + 1], [a + 1 / 3, 3, z - 0.7], [a, 3, z - 0.7], { c: i % 2 ? '#e2574c' : '#fff4e0', g: 0.25 }); }
  for (let i = 0; i < 21; i++) B.cyl(-0.9 + (i % 7) * 0.3, 1.31 + Math.floor(i / 14) * 0.04, z + 0.4 - (Math.floor(i / 7) % 2) * 0.35, 0.13, 0.12, 0.045, { c: '#d9994e', g: 0.25 }, 12);
  B.at(sph, 0, 2.45, z + 0.4, { c: '#ffe2b0', g: 8 }, 0, 0, 0, 0.1); B.at(crowd()[12], 0, 0.1, z - 0.75, { r: 0.85, s: SURF.fabric }, 0, Math.PI);
  return B.build();
}

export function buildChunk(kind: string, seed: number, A: Record<string, Region>, far = false) {
  const r = rng(seed * 7919 + kind.charCodeAt(0) * 31 + kind.charCodeAt(1));
  const B = new Builder(A.blank);
  /** Small props. Far blocks still roll the same dice, so the buildings match, but skip the detail. */
  const D = far ? new Builder(A.blank) : B;
  const T = (n: string, k: Look = {}): Look => ({ tex: A[n], ...(n === 'plaster' || n.startsWith('moor') || n.startsWith('kampung') ? { s: SURF.plaster, r: 0.9 } : {}), ...k });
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
    D.at(crowd()[Math.floor(r() * 12)], x, y, z, { r: 0.85, s: SURF.fabric }, 0, face + Math.PI, 0, [h, h, h]);
  };
  const palm = (x: number, z: number, h: number) => {
    const lx = (r() - 0.5) * 1.2, lz = (r() - 0.5) * 1.2;
    let px = x, py = 0, pz = z;
    for (let i = 1; i <= 5; i++) { const t = i / 5, nx = x + lx * t * t, ny = h * t, nz = z + lz * t * t; B.rod([px, py, pz], [nx, ny, nz], 0.17 - t * 0.06, { c: '#8a7458', s: SURF.bark, r: 0.95 }); px = nx; py = ny; pz = nz; }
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
    if (fairy) for (let i = 0; i < 34; i++) { const a = r() * 6.28, y = r(), R = y < 0.55 ? 0.2 : 1.7; D.at(dot, x + Math.cos(a) * R, h * (0.1 + y * 0.95), z + Math.sin(a) * R, { c: '#ffe2a0', g: 5 }, 0, 0, 0, 0.035); }
  };
  const kapcai = (x: number, z: number, ry: number) => {
    const c = pick(r, ['#c4202a', '#1f56b8', '#1a1a1a', '#e0a020']), s = Math.sin(ry), k = Math.cos(ry), P = (a: number, y: number): [number, number, number] => [x + s * a, y, z + k * a];
    for (const a of [-0.6, 0.6]) D.at(new THREE.TorusGeometry(0.25, 0.055, 5, 12), ...P(a, 0.42), { c: '#0c0c0c' }, 0, ry + Math.PI / 2);
    D.rod(P(-0.6, 0.45), P(0.1, 0.6), 0.09, { c, r: 0.3 }); D.rod(P(0.1, 0.58), P(0.45, 0.95), 0.08, { c, r: 0.3 }); D.rod(P(0.62, 0.42), P(0.42, 1.08), 0.04, { c: '#999', r: 0.3, m: 1 });
    D.rod(P(-0.75, 0.84), P(0.05, 0.8), 0.11, { c: '#111' }); D.at(sph, ...P(-0.85, 0.7), { c: '#ff2010', g: 1.4 }, 0, 0, 0, 0.055);
  };
  const lantern = (x: number, y: number, z: number, s = 1) => {
    B.at(sph, x, y, z, { c: '#ff2a14', g: 2.1 }, 0, 0, 0, [0.3 * s, 0.25 * s, 0.3 * s]);
    D.cyl(x, y + 0.2 * s, z, 0.13 * s, 0.13 * s, 0.07 * s, { c: '#ffc84a', g: 0.8 }); D.cyl(x, y - 0.3 * s, z, 0.13 * s, 0.13 * s, 0.07 * s, { c: '#ffc84a', g: 0.8 }); D.cyl(x, y - 0.62 * s, z, 0.02, 0.05 * s, 0.32 * s, { c: '#ffb020', g: 0.9 }, 5);
  };
  const table = (x: number, z: number) => {
    D.cyl(x, 0.85, z, 0.42, 0.42, 0.04, { c: '#e8e4da', r: 0.35 }, 12); D.rod([x, 0.15, z], [x, 0.85, z], 0.04, { c: '#888' });
    const c = pick(r, ['#d42a2a', '#1f5fc0', '#1f9a5a']);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; D.cyl(x + Math.cos(a) * 0.68, 0.15, z + Math.sin(a) * 0.68, 0.17, 0.13, 0.44, { c, r: 0.4 }, 7); }
    D.cyl(x + 0.1, 0.89, z, 0.035, 0.045, 0.13, { c: '#d98a4a', g: 0.3 }, 6);
  };

  const shophouse = (s: number, z0: number, w: number) => {
    const z1 = z0 - w, zc = (z0 + z1) / 2, wall = pick(r, PASTEL), floors = 1 + Math.floor(r() * 2.4), fh = 3.5, g = 3.7, H = g + floors * fh, k: Look = { c: wall };
    B.box(s * (X0 + 6), g, zc, 12, H - g, w, T('plaster', k), { ny: { c: '#8a7a68', g: 0.12 }, px: s < 0 ? null : undefined, nx: s < 0 ? undefined : null });
    F(s, X0 + 2.2, z0, z1, 0.15, g, T(`front${Math.floor(r() * 8)}`, { r: 0.4 })); // five-foot way
    for (const z of [z0 - 0.22, z1 + 0.22]) { B.box(s * (X0 + 0.22), 0.15, z, 0.42, g - 0.15, 0.42, T('plaster', k)); B.box(s * (X0 + 0.22), 0.15, z, 0.54, 0.4, 0.54, { c: '#7a7268' }); }
    B.box(s * (X0 + 1.2), 0.15, z0 - 0.06, 2, g, 0.12, T('plaster', k));
    for (let f = 0; f < floors; f++) F(s, X0 - 0.01, z0, z1, g + f * fh, g + (f + 1) * fh, T(`shop${Math.floor(r() * 6)}`, k));
    B.box(s * (X0 - 0.1), H, zc, 0.5, 0.35, w, { c: '#f4efe4' }); B.box(s * (X0 + 0.15), H + 0.35, zc, 0.25, 0.7 + r() * 0.8, w * 0.66, T('plaster', k));
    B.quad([s < 0 ? -X0 - 7 : X0, H + (s < 0 ? 3 : 0.35), z0], [s < 0 ? -X0 : X0 + 7, H + (s < 0 ? 0.35 : 3), z0], [s < 0 ? -X0 : X0 + 7, H + (s < 0 ? 0.35 : 3), z1], [s < 0 ? -X0 - 7 : X0, H + (s < 0 ? 3 : 0.35), z1], { c: '#9a4a30' });
    const sg = Math.floor(r() * 16);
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
  const kampung = (s: number, z0: number, w: number) => {
    const z1 = z0 - w, zc = (z0 + z1) / 2, x = X0 + 1.6, c = pick(r, ['#5fae9a', '#d8a84a', '#6f9fc8', '#c98a5a', '#e8dcc0']), y = 1.1, ww = w - 2.4;
    B.box(s * (X0 + 8), 0.05, zc, 16, 0.12, w, { c: '#23401f' });
    B.box(s * (x + 3.5), y, zc, 7, 3.4, ww, T('plaster', { c }), { [s < 0 ? 'px' : 'nx']: T(`kampung${Math.floor(r() * 3)}`, { c }), pz: T(`kampung${Math.floor(r() * 3)}`, { c }) });
    for (let i = 0; i < 4; i++) B.box(s * (x + 0.3), 0, z0 - 1.6 - ((ww - 0.8) * i) / 3, 0.3, y, 0.3, { c: '#d8d0c0' });
    const e = s * (x - 1.1), m = s * (x + 3.5), f = s * (x + 8), a = z0 - 0.6, b = z1 + 0.6, roof: Look = { c: pick(r, ['#8a3a28', '#5a6068', '#2f6a58']), r: 0.6 };
    B.quad([e, y + 3.2, a], [e, y + 3.2, b], [m, y + 6, b], [m, y + 6, a], roof); B.quad([m, y + 6, a], [m, y + 6, b], [f, y + 3.2, b], [f, y + 3.2, a], roof);
    B.quad([s * x, y + 3.4, a - 0.6], [s * (x + 7), y + 3.4, a - 0.6], [m, y + 5.8, a - 0.6], [m, y + 5.8, a - 0.6], T('plaster', { c }));
    B.at(sph, s * (x - 0.6), y + 2.9, zc, { c: '#ffd890', g: 5 }, 0, 0, 0, 0.11);
    for (let i = 0; i < Math.floor(w / 0.5); i++) B.box(s * (X0 - 0.1), 0.15, z0 - 0.3 - i * 0.5, 0.05, 0.95, 0.12, { c: '#e8e2d4' }); B.box(s * (X0 - 0.1), 0.8, zc, 0.06, 0.08, w, { c: '#e8e2d4' });
    palm(s * (X0 + 0.9), z0 - 0.9, 6 + r() * 3); if (r() < 0.6) palm(s * (X0 + 11), zc, 9);
    if (r() < 0.6) { // satay stall
      const X = s * (X0 - 1.4); B.box(X, 0.15, zc, 0.9, 0.9, 2, T('tiles', { c: '#c8d8d0' })); B.box(X, 2.3, zc, 1.6, 0.08, 2.8, { c: pick(r, ['#c83a2a', '#e0a020', '#2a6ab0']) }, { ny: { c: '#ffd9a0', g: 0.8 } });
      for (const z of [-1.3, 1.3]) B.rod([X - s * 0.7, 0, zc + z], [X - s * 0.7, 2.3, zc + z], 0.03, { c: '#aaa' }); B.box(X, 1.05, zc, 0.5, 0.06, 1.5, { c: '#ff5a14', g: 2.6 }); F(s, X0 - 2.21, zc + 1.4, zc - 1.4, 1.95, 2.35, lit(`sign${pick(r, [1, 5, 9, 11])}`, 0.3)); person(X + s * 0.8, zc, -s * 1.57); person(X - s * 0.2, zc + 1.7, s * 2);
    }
    if (r() < 0.5) tower(s, z0 - 2, w - 4, X0 + 24, 40 + r() * 30);
  };
  const moor = (s: number, z0: number, w: number) => {
    const z1 = z0 - w, n = Math.round(w / 6.5), H = 10;
    B.box(s * (X0 + 6), 0, (z0 + z1) / 2, 11.6, H, w, T('moor0'));
    for (let i = 0; i < n; i++) for (let f = 0; f < 2; f++) F(s, X0 - 0.02, z0 - (w * i) / n, z0 - (w * (i + 1)) / n, 0.15 + f * 5, 5.15 + f * 5, T(`moor${Math.floor(r() * 2)}`));
    B.box(s * X0, H + 0.1, (z0 + z1) / 2, 0.7, 0.4, w, { c: '#f4e8d4' }); for (let i = 0; i < w / 1.1; i++) B.box(s * X0, H + 0.5, z0 - 0.5 - i * 1.1, 0.4, 0.5, 0.5, { c: '#f4e8d4' });
    B.box(s * (X0 - 0.2), H - 0.02, (z0 + z1) / 2, 0.1, 0.08, w, { c: '#ffc070', g: 4 });
    const turret = (z: number, R: number, h: number) => {
      B.cyl(s * (X0 + 0.6), 0, z, R, R, h, T('moor1', { c: '#ffd8b8' }), 10); B.cyl(s * (X0 + 0.6), h, z, R * 1.2, R * 1.2, 0.4, { c: '#f4e8d4' }, 12);
      for (let i = 0; i < 8; i++) { const a = i * 0.785; B.rod([s * (X0 + 0.6) + Math.cos(a) * R, h, z + Math.sin(a) * R], [s * (X0 + 0.6) + Math.cos(a) * R, h + 1.7, z + Math.sin(a) * R], 0.1, { c: '#f4e8d4' }); } B.at(sph, s * (X0 + 0.6), h + 0.9, z, { c: '#ffb050', g: 2.5 }, 0, 0, 0, 0.35);
      B.at(new THREE.SphereGeometry(1, 16, 10), s * (X0 + 0.6), h + 2, z, { c: '#d08a58', r: 0.25, m: 0.9 }, 0, 0, 0, [R * 1.2, R * 1.45, R * 1.2]); B.cyl(s * (X0 + 0.6), h + 2 + R * 1.4, z, 0.07, 0.01, 1.2, { c: '#e8b070', m: 1, r: 0.2 });
    };
    turret(z0 - 1, 1.15, H + 2); turret(z1 + 1, 1.15, H + 2);
    if (seed % 2 && s > 0) { // clock tower
      const z = (z0 + z1) / 2; B.box(s * (X0 + 1.8), 0, z, 4, 23, 4, T('moor0', { c: '#fff' })); for (const y of [9, 16, 23]) B.box(s * (X0 + 1.8), y, z, 4.5, 0.4, 4.5, { c: '#f4e8d4' });
      for (const [rx, ry, dx, dz] of [[Math.PI / 2, 0, 0, 2.03], [0, 0, -s * 2.03, 0]]) B.at(new THREE.CylinderGeometry(1.25, 1.25, 0.06, 24), s * (X0 + 1.8) + dx, 20, z + dz, { c: '#fff4dc', g: 1.6 }, rx, ry, rx ? 0 : Math.PI / 2);
      B.at(new THREE.SphereGeometry(1, 20, 12), s * (X0 + 1.8), 24, z, { c: '#d08a58', r: 0.22, m: 0.9 }, 0, 0, 0, [2.1, 2.7, 2.1]); B.cyl(s * (X0 + 1.8), 26.5, z, 0.1, 0.02, 2.4, { c: '#e8b070', m: 1, r: 0.2 });
    }
  };

  // --- street furniture ---------------------------------------------------------------
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) { const z = -i * 4; B.quad([s < 0 ? -8.2 - 2.4 : 4.55, 0.15, z], [s < 0 ? -4.55 : 8.2 + 2.4, 0.15, z], [s < 0 ? -4.55 : 8.2 + 2.4, 0.15, z - 4], [s < 0 ? -8.2 - 2.4 : 4.55, 0.15, z - 4], { r: 0.85, s: SURF.paving, c: kind === 'kb' ? '#8a7f70' : kind === 'dm' ? '#a88a78' : '#9c958c' }); }
    for (let i = 0; i < 40; i++) B.box(s * 4.48, 0, -i - 0.5, 0.2, 0.17, 1, { c: i % 2 ? '#e8e8e4' : '#1a1a1c' });
    for (const z of [-10, -30]) {
      const m: Look = { c: kind === 'dm' ? '#1c2a24' : '#5a6068', r: 0.4, m: 0.6 };
      B.cyl(s * 5, 0.15, z, 0.1, 0.06, 6.9, m); B.cyl(s * 5, 0.15, z, 0.2, 0.16, 0.6, m); B.rod([s * 5, 6.9, z], [s * 3.9, 7.15, z], 0.045, m);
      B.box(s * 3.7, 7.06, z, 0.95, 0.1, 0.3, m, { ny: { c: '#ffe2b8', g: 9 } }); B.box(s * 3.7, 7.02, z, 0.8, 0.05, 0.22, { c: '#ffe2b8', g: 7 });
      if (kind === 'dm') { const f = lit('flag', 0.35); B.rod([s * 5, 5.2, z], [s * 6.9, 5.7, z], 0.03, m); B.quad([s < 0 ? -6.8 : 5.1, 3.9, z], [s < 0 ? -5.1 : 6.8, 3.9, z + 0.25], [s < 0 ? -5.1 : 6.8, 5.3, z], [s < 0 ? -6.8 : 5.1, 5.3, z + 0.1], f); }
    }
    for (let i = 0; i < 5; i++) { const x = s * (5.4 + r() * 1.7); if (r() < 0.85) person(x, -2 - r() * 36, r() * 6.28); }
    if (kind !== 'kl' && kind !== 'dm') { const z = -3 - r() * 25, n = 3 + Math.floor(r() * 4); for (let i = 0; i < n; i++) kapcai(s * 5.6, z - i * 0.85, -s * 1.3 + r() * 0.2); }
    if (r() < 0.6) { const z = -5 - r() * 30; B.cyl(s * 5.2, 0.15, z, 0.24, 0.28, 0.85, { c: '#1f7a3a', r: 0.5 }); }
  }

  const row = (min: number, max: number, f: (s: number, z: number, w: number) => void) => {
    for (const s of [-1, 1]) { let z = 0; while (z > -CHUNK + 0.1) { let w = min + r() * (max - min); if (CHUNK + z - w < min) w = CHUNK + z; f(s, z, w); z -= w; } }
  };
  if (kind !== 'pk') for (const [s, z] of [[-1, -7 - r() * 4], [1, -27 - r() * 4]]) if (kind !== 'dm') { tree(s * 7.1, z, kind === 'kb' ? 5.6 : 4.7); B.box(s * 7.1, 0.15, z, 1.3, 0.4, 1.3, { c: '#c98f68' }); B.at(canopy(1, true, true), s * 7.1, 0.38, z, { r: 0.55, s: SURF.leaf, tex: A.leaves }, 0, 0, 0, [0.34, 0.2, 0.34]); }
  if (kind !== 'pk' && kind !== 'dm') for (let i = 0; i < 7; i++) { const s = r() < 0.5 ? -1 : 1, z = -2 - i * 5.4, k = 0.16 + r() * 0.12; D.cyl(s * 7.85, 0.15, z, 0.2, 0.27, 0.42, { c: pick(r, ['#c4693f', '#4d87a8', '#e2c9a0']) }, 9); D.at(canopy(i % 3, true, true), s * 7.85, 0.5, z, { r: 0.55, s: SURF.leaf, tex: A.leaves }, 0, r() * 6, 0, [k, k * 1.3, k]); }
  if (kind === 'ps') {
    row(4.8, 6.4, shophouse);
    for (let i = 0; i < 4; i++) { const z = -5 - i * 10, y = 7.4; for (let k = 0; k < 9; k++) { const t = k / 8, x = -7.8 + t * 15.6, yy = y - Math.sin(t * Math.PI) * 1.1; if (k) { const q = (k - 1) / 8; B.rod([-7.8 + q * 15.6, y - Math.sin(q * Math.PI) * 1.1 + 0.3, z], [x, yy + 0.3, z], 0.012, { c: '#222' }, 4); } if (k % 8) lantern(x, yy, z, 1.15); } }
    if (seed % 3 === 0) { B.box(0, 7.9, -20, 13, 1.7, 0.4, { c: '#0c6b3f' }, { pz: lit('gate', 0.4) }); for (const s of [-1, 1]) B.box(s * 6.2, 0, -20, 0.6, 8, 0.6, { c: '#b01818', r: 0.4 }); for (const s of [-1, 1]) B.quad([Math.min(0, s * 7.4), s < 0 ? 9.6 : 11, -19.2], [Math.max(0, s * 7.4), s < 0 ? 11 : 9.6, -19.2], [Math.max(0, s * 7.4), s < 0 ? 11 : 9.6, -20.8], [Math.min(0, s * 7.4), s < 0 ? 9.6 : 11, -20.8], { c: '#1f8a4c', r: 0.4 }); }
  } else if (kind === 'bb') {
    row(9, 14, neonBlock);
    const beam: Look = { c: '#9aa0a8' }; // monorail
    B.box(6.3, 8.6, -20, 0.8, 1.3, CHUNK, beam, { ny: { c: '#6fd0ff', g: 0.7 } });
    for (const z of [-20]) { B.box(6.3, 0.15, z, 1.05, 7.4, 1.05, beam); B.box(6.3, 7.5, z, 2.2, 1.1, 1.3, beam); for (let y = 1; y < 7; y += 1.5) B.box(6.3, y, z, 1.09, 0.08, 1.09, { c: '#ff2a86', g: 2.2 }); }
    if (seed % 3 === 1) { B.box(0, 6.4, -12, 7.6, 1.9, 0.2, { c: '#333' }, { pz: lit('gantry', 0.3) }); B.rod([-5, 0, -12.1], [-5, 8.2, -12.1], 0.13, { c: '#888' }); B.rod([5, 0, -12.1], [5, 8.2, -12.1], 0.13, { c: '#888' }); B.rod([-5, 8.1, -12.1], [5, 8.1, -12.1], 0.1, { c: '#888' }); }
  } else if (kind === 'dm') {
    row(18, 22, moor); for (const s of [-1, 1]) for (const z of [-4, -20, -36]) palm(s * 6.6, z, 7.5 + r());
  } else if (kind === 'kb') {
    row(9, 12, kampung);
    for (const s of [-1, 1]) for (const y of [6.3, 6.6]) for (let k = 0; k < 2; k++) for (let i = 0; i < 5; i++) { const q = i / 5, t = (i + 1) / 5, sag = (a: number) => y - Math.sin(a * Math.PI) * 0.6; B.rod([s * 5, sag(q), -k * 20 - 10 + 20 - q * 20], [s * 5, sag(t), -k * 20 - 10 + 20 - t * 20], 0.014, { c: '#111' }, 4); }
    for (let i = 0; i < 2; i++) for (let k = 0; k < 13; k++) { const t = k / 12; B.at(sph, -5 + t * 10, 6.4 - Math.sin(t * Math.PI) * 0.9, -8 - i * 20, { c: ['#ffcf70', '#ff7a50', '#70ffc0', '#70b0ff'][k % 4], g: 4 }, 0, 0, 0, 0.09); }
  } else if (kind === 'pk') { // KLCC park: nothing between you and the towers
    for (const s of [-1, 1]) {
      B.box(s * 24, 0, -20, 30, 0.14, CHUNK, { c: '#38602a' });
      for (let i = 0; i < 6; i++) { const z = -3 - i * 6.7; if (i % 3) tree(s * (10.5 + r() * 12), z, 5 + r() * 2.5, true); else palm(s * (8.2 + r() * 2), z, 7 + r() * 2); }
      B.box(s * 8.2, 0.15, -20, 0.5, 0.45, CHUNK, { c: '#d8d2c6' });
    }
  } else row(14, 20, glassTower);
  return B.build();
}

/** The horizon: haze-coloured towers plus the three landmarks everyone knows. */
export function buildSkyline(A: Record<string, Region>) {
  const r: Rng = rng(118);
  const mk = (f: (b: Builder) => void) => { const b = new Builder(A.blank); f(b); return b.build(); };
  const city = mk((B) => {
    for (let i = 0; i < 90; i++) {
      const a = (i / 89 - 0.5) * 2.5, D = 330 + r() * 150, x = Math.sin(a) * D, z = -Math.cos(a) * D, w = 13 + r() * 16, H = 26 + r() * r() * 105;
      if (Math.abs(a) < 0.1) continue;
      const n = Math.ceil(H / 13), k: Look = { c: pick(r, ['#7088b8', '#8878a8', '#9088a0']), tex: A[`glass${i % 4}`] };
      for (let j = 0; j < n; j++) B.quad([x - w / 2, j * 13, z], [x + w / 2, j * 13, z], [x + w / 2, (j + 1) * 13, z], [x - w / 2, (j + 1) * 13, z], k);
      B.at(sph, x, n * 13 + 1, z, { c: '#ff2a18', g: 7 }, 0, 0, 0, 0.7);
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
    for (let i = 0; i < 4; i++) { const t: Look = lit2(A.train); B.box(0, 0, -i * 9.4, 2.3, 2.5, 9, { c: '#e8ecf0', r: 0.2 }, { px: t, nx: t, pz: { c: '#141a20', r: 0.1 } }); }
    for (const x of [-0.7, 0.7]) B.box(x, 0.5, 4.52, 0.35, 0.2, 0.06, { c: '#fff', g: 9 });
  });
  return { city, petronas, tower, merdeka, train };
}
const lit2 = (tex: Region): Look => ({ tex, r: 0.2, g: 0 });
