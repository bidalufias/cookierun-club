import { sculpt, type Limb } from './sdf';

type P = [number, number, number];
export interface Outfit { skin: string; top: string; leg: string; shoe: string; hair: string; hijab?: string; shorts?: boolean; bib?: string }
export const OUTFITS: Outfit[] = [
  { skin: '#a5714f', top: '#e2574c', leg: '#26303f', shoe: '#f2f2f2', hair: '#17110e' },
  { skin: '#8a5a3e', top: '#f2c14e', leg: '#55606e', shoe: '#22252c', hair: '#120d0b' },
  { skin: '#c79470', top: '#3e8ecf', leg: '#1d2430', shoe: '#e8e8e8', hair: '#1c1512', hijab: '#d7a6b3' },
  { skin: '#6f452f', top: '#f4f1ea', leg: '#3b4a3f', shoe: '#c0432f', hair: '#0e0a09' },
  { skin: '#b98562', top: '#4aa57f', leg: '#2a2a36', shoe: '#f0d060', hair: '#17110e', hijab: '#335c67' },
  { skin: '#9c6847', top: '#7a5bb5', leg: '#c9b79a', shoe: '#40312a', hair: '#201814' },
];
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** Two-bone limb swinging in the running plane. Angles in radians, forward is −z. */
const chain = (o: P, a1: number, l1: number, a2: number, l2: number, out = 0): [P, P, P] => {
  const m = add(o, [out * l1, -Math.cos(a1) * l1, -Math.sin(a1) * l1]); return [o, m, add(m, [out * -0.3 * l2, -Math.cos(a2) * l2, -Math.sin(a2) * l2])];
};

function body(o: Outfit, p: { lean: number; hip: number; arms: [P, P, P][]; legs: [P, P, P][]; toe: number[] }): Limb[] {
  const h = p.hip, sh = h + 0.47, z = (y: number) => -(y - h) * p.lean, L: Limb[] = [];
  L.push({ a: [0, h + 0.02, z(h)], b: [0, h + 0.2, z(h + 0.2)], r: 0.125, r2: 0.115, c: o.top, k: 0.05, s: [1.15, 1, 0.85] }, { a: [-0.09, sh - 0.08, z(sh)], b: [0.09, sh - 0.08, z(sh)], r: 0.115, c: o.top, k: 0.08, s: [1, 1, 0.9] });
  L.push({ a: [0, sh, z(sh)], b: [0, sh + 0.13, z(sh + 0.16)], r: 0.05, c: o.hijab ?? o.skin, k: 0.03 });
  const H: P = [0, sh + 0.24, z(sh + 0.3)];
  L.push({ a: H, b: add(H, [0, -0.05, -0.02]), r: 0.094, r2: 0.072, c: o.skin, k: 0.02, s: [0.92, 1.08, 1] });
  if (o.hijab) L.push({ a: add(H, [0, 0.015, 0.018]), r: 0.112, c: o.hijab, k: 0.02, s: [0.98, 1.12, 1] }, { a: add(H, [0, -0.14, 0.01]), b: add(H, [0, -0.21, 0]), r: 0.085, r2: 0.13, c: o.hijab, k: 0.06, s: [1.15, 1, 0.85] });
  else L.push({ a: add(H, [0, 0.035, 0.022]), r: 0.102, c: o.hair, k: 0.01, s: [0.98, 0.95, 1] });
  L.push({ a: add(H, [0, -0.02, -0.098]), r: 0.018, c: o.skin, k: 0.02 });
  for (const [a, b, c] of p.arms) { const m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; L.push({ a, b: o.hijab ? b : m, r: 0.056, r2: 0.05, c: o.top, k: 0.05 }); if (!o.hijab) L.push({ a: m, b, r: 0.041, r2: 0.037, c: o.skin, k: 0.02 }); L.push({ a: b, b: c, r: o.hijab ? 0.045 : 0.037, r2: 0.028, c: o.hijab ? o.top : o.skin, k: 0.02 }, { a: c, r: 0.04, c: o.skin, k: 0.02, s: [0.8, 1.15, 1] }); }
  p.legs.forEach(([a, b, c], i) => {
    L.push({ a, b, r: 0.088, r2: 0.062, c: o.leg, k: 0.05 }, { a: b, b: c, r: o.shorts ? 0.054 : 0.06, r2: o.shorts ? 0.034 : 0.046, c: o.shorts ? o.skin : o.leg, k: 0.025 });
    const t = p.toe[i]; L.push({ a: add(c, [0, -0.045, 0.03]), b: add(c, [0, -0.045 - Math.sin(t) * 0.14, -Math.cos(t) * 0.14]), r: 0.044, r2: 0.037, c: o.shoe, k: 0.02 });
  });
  return L;
}
const S = 0.19, HX = 0.085;
export type Pose = 'stand' | 'phone' | 'cheer' | 'walk';
export function standing(o: Outfit, pose: Pose) {
  const h = 0.92, sh = h + 0.4, sw = pose === 'walk' ? 0.38 : 0.04;
  const legs = [-1, 1].map((s) => chain([s * HX, h, 0], s * sw, 0.43, s * sw - (s < 0 && pose === 'walk' ? 0.4 : 0.05), 0.42)) as [P, P, P][];
  const arms = [-1, 1].map((s): [P, P, P] => {
    const a: P = [s * S, sh, 0];
    if (pose === 'cheer') return [a, [s * 0.33, sh + 0.24, -0.05], [s * 0.27, sh + 0.52, -0.06]];
    if (pose === 'phone' && s > 0) return [a, [0.24, sh - 0.27, -0.04], [0.1, sh - 0.12, -0.28]];
    return chain(a, -s * sw * 0.9, 0.29, -s * sw * 0.9 + 0.25, 0.25, s * 0.18);
  });
  return sculpt(body(o, { lean: pose === 'cheer' ? -0.06 : 0.03, hip: h, arms, legs, toe: [0, 0] }), 0.056);
}
/** One frame of a running stride, `p` from 0 to 1. */
export function stride(o: Outfit, p: number, cell = 0.044) {
  const a = p * Math.PI * 2, bounce = Math.abs(Math.sin(a + 0.5)) * 0.07, h = 0.9 + bounce;
  const leg = (s: number, q: number): [P, P, P] => { const t = Math.sin(q) * 0.85 + 0.22, lift = Math.max(0, Math.cos(q)) * 1.25 + 0.18; return chain([s * HX, h, 0], t, 0.43, t - lift, 0.42); };
  const arm = (s: number, q: number): [P, P, P] => { const t = -Math.sin(q) * 0.75 - 0.12; return chain([s * S, h + 0.4, -0.06], t, 0.28, t + 1.65, 0.24, s * 0.22); };
  return sculpt(body(o, { lean: 0.16, hip: h, arms: [arm(-1, a), arm(1, a + Math.PI)], legs: [leg(-1, a), leg(1, a + Math.PI)], toe: [Math.max(0, Math.cos(a)) * 1.1, Math.max(0, Math.cos(a + Math.PI)) * 1.1] }), cell);
}

/** Right forearm and loose fist for the first-person view: elbow at the origin, wrist up +y, fingers curling to −z. */
export function forearm(skin: string) {
  const L: Limb[] = [], c = skin, k = 0.012;
  L.push({ a: [0.03, -0.42, 0.16], b: [0, -0.04, 0.012], r: 0.052, r2: 0.04, c, k: 0.03 }, { a: [0, -0.05, 0.012], b: [0, 0.05, 0.004], r: 0.04, r2: 0.043, c, k: 0.03 }, { a: [0.004, 0.05, 0.002], b: [0, 0.25, 0], r: 0.044, r2: 0.025, c, k: 0.03, s: [1.08, 1, 0.92] }); // tapering forearm
  L.push({ a: [-0.012, 0.25, 0], b: [0.012, 0.25, 0], r: 0.024, c, k: 0.025, s: [1, 1, 0.85] }); // wrist
  L.push({ a: [-0.02, 0.3, 0.002], b: [-0.024, 0.345, 0.004], r: 0.02, c, k: 0.024 }, { a: [0.018, 0.3, 0.002], b: [0.026, 0.338, 0.004], r: 0.02, c, k: 0.024 }, { a: [0, 0.3, 0.004], b: [0, 0.348, 0.006], r: 0.021, c, k: 0.024 }); // back of the hand
  for (let i = 0; i < 4; i++) { // knuckle, middle joint, tip tucked into the palm
    const x = -0.031 + i * 0.0208, l = [0.94, 1.02, 0.98, 0.82][i], y = 0.352 + [0, 0.005, 0.003, -0.006][i], K: P = [x, y, 0.004], M: P = [x * 1.02, y + 0.014 * l, -0.036 * l], T: P = [x, y - 0.024, -0.05 * l], U: P = [x * 0.95, y - 0.036, -0.03];
    const r = [0.0112, 0.0116, 0.0112, 0.0098][i]; L.push({ a: K, b: M, r: r * 1.08, r2: r, c, k: 0.005 }, { a: M, b: T, r, r2: r * 0.95, c, k: 0.005 }, { a: T, b: U, r: r * 0.92, c, k: 0.005 });
  }
  L.push({ a: [-0.022, 0.285, -0.008], b: [-0.045, 0.318, -0.028], r: 0.019, r2: 0.0145, c, k }, { a: [-0.045, 0.318, -0.028], b: [-0.034, 0.343, -0.057], r: 0.0135, r2: 0.012, c, k: 0.006 }, { a: [-0.034, 0.343, -0.057], b: [-0.008, 0.35, -0.066], r: 0.0118, r2: 0.0102, c, k: 0.004 }); // thumb across the fingers
  L.push({ a: [-0.003, 0.3515, -0.0755], r: 0.0062, c: '#e0b8a0', k: 0.001, s: [1.15, 0.9, 0.35] });
  return sculpt(L, 0.0054);
}
