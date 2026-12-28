import * as THREE from 'three';

type P = [number, number, number];
/** A capsule that can taper. `k` is how softly it melts into its neighbours. */
export interface Limb { a: P; b?: P; r: number; r2?: number; c: THREE.ColorRepresentation; k?: number; s?: P; /** Bone this limb follows, for characters that move. */ bone?: number }

/**
 * Sculpts smooth organic shapes: blends limbs as a distance field, then skins it with
 * surface nets. It is how hands and people look moulded instead of bolted together.
 */
export function sculpt(limbs: Limb[], cell: number): THREE.BufferGeometry {
  const L = limbs.map((l) => { const b = l.b ?? l.a, s = l.s ?? [1, 1, 1]; const d:P=[b[0]-l.a[0],b[1]-l.a[1],b[2]-l.a[2]];
    return { a:l.a,d,dd:d[0]**2+d[1]**2+d[2]**2,r: l.r, dr: (l.r2 ?? l.r) - l.r, k: l.k ?? 0.02, c: new THREE.Color(l.c), s, m: Math.min(...s), bone: l.bone ?? 0 }; });
  const rigged = limbs.some((l) => l.bone !== undefined);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const l of L) for (let i = 0; i < 3; i++) { const R = Math.max(l.r, l.r + l.dr) * l.s[i] + cell * 2; lo[i] = Math.min(lo[i], l.a[i] - R, l.a[i] + l.d[i] - R); hi[i] = Math.max(hi[i], l.a[i] + R, l.a[i] + l.d[i] + R); }
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  const one = (l: (typeof L)[0], x: number, y: number, z: number) => {
    const px = x - l.a[0], py = y - l.a[1], pz = z - l.a[2], dd=l.dd;
    const t = dd ? Math.max(0, Math.min(1, (px * l.d[0] + py * l.d[1] + pz * l.d[2]) / dd)) : 0, R = l.r + l.dr * t;
    const ex = (px - l.d[0] * t) / l.s[0], ey = (py - l.d[1] * t) / l.s[1], ez = (pz - l.d[2] * t) / l.s[2];
    return (Math.sqrt(ex * ex + ey * ey + ez * ez) - R) * l.m;
  };
  const f = (x: number, y: number, z: number) => { let d = 1e9; for (const l of L) { const e = one(l, x, y, z), h = Math.max(l.k - Math.abs(d - e), 0) / l.k; d = Math.min(d, e) - h * h * l.k * 0.25; } return d; };
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const D = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) D[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const id = new Int32Array(D.length).fill(-1), pos: number[] = [], nor: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
  // One reused 8-corner stencil. Most cells are entirely inside or
  // outside the surface and have no edges worth interpolating.
  const ds=new Float64Array(L.length),v=new Float32Array(8);
  const row=n[0],plane=n[0]*n[1];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const a0=at(i,j,k);
    v[0]=D[a0];v[1]=D[a0+1];v[2]=D[a0+row];v[3]=D[a0+row+1];
    v[4]=D[a0+plane];v[5]=D[a0+plane+1];v[6]=D[a0+plane+row];v[7]=D[a0+plane+row+1];
    const inside=v[0]<0;
    let corner=1;
    while(corner<8 && (v[corner]<0)===inside)corner++;
    if(corner===8)continue;
    let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]), g = (q: number, s: number) => (q >> s) & 1; x += g(a, 0) + (g(b, 0) - g(a, 0)) * t; y += g(a, 1) + (g(b, 1) - g(a, 1)) * t; z += g(a, 2) + (g(b, 2) - g(a, 2)) * t; c++; }
    if (!c) continue;
    id[at(i, j, k)] = pos.length / 3;
    const X = lo[0] + (i + x / c) * cell, Y = lo[1] + (j + y / c) * cell, Z = lo[2] + (k + z / c) * cell, e = cell * 0.5;
    const nx = f(X + e, Y, Z) - f(X - e, Y, Z), ny = f(X, Y + e, Z) - f(X, Y - e, Z), nz = f(X, Y, Z + e) - f(X, Y, Z - e), q = Math.hypot(nx, ny, nz) || 1;
    pos.push(X, Y, Z); nor.push(nx / q, ny / q, nz / q);
    let best=L[0],bd=1e9;
    for(let j=0;j<L.length;j++) {
      const dist=one(L[j],X,Y,Z);
      if(rigged)ds[j]=dist;
      if(dist<bd){best=L[j];bd=dist;}
    }
    col.push(best.c.r,best.c.g,best.c.b);
    if (rigged) { // skin weights: the nearest limbs share each point, so joints fold softly
      const w = new Map<number, number>(); L.forEach((l, q2) => w.set(l.bone, Math.max(w.get(l.bone) ?? 0, Math.exp((bd - ds[q2]) / 0.016))));
      const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, b) => a + b[1], 0); for (let q2 = 0; q2 < 4; q2++) { si.push(top[q2]?.[0] ?? 0); sw.push((top[q2]?.[1] ?? 0) / sum); }
    }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = D[at(i, j, k)] < 0;
    if (s !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const g = new THREE.BufferGeometry(), F = (a: number[]) => new THREE.Float32BufferAttribute(a, 3);
  g.setAttribute('position', F(pos)); g.setAttribute('normal', F(nor)); g.setAttribute('color', F(col)); g.setIndex(idx);
  if (rigged) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); }
  return g;
}
