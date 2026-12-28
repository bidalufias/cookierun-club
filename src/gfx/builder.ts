import * as THREE from 'three';
import type { Region } from './atlas';

export interface Look { c?: THREE.ColorRepresentation; r?: number; m?: number; g?: number; /** Scanned surface, see SURF. */ s?: number; tex?: Region;
  /** Fractional freedom at each corner, starting bottom left. */
  flutter?: [number,number,number,number]; sway?: number;
}
type V = [number, number, number];
const col = new THREE.Color();
const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();

/** Collects many small shapes into one buffer, so a whole city block is a single draw call. */
export class Builder {
  private p: number[] = []; private n: number[] = []; private u: number[] = [];
  private c: number[] = []; private m: number[] = []; private i: number[] = [];
  constructor(private blank: Region) {}

  get vertexCount() { return this.p.length / 3; }

  private vert(p: V, nn: V, u: number, w: number, k: Look, raw?: V) {
    this.p.push(p[0],p[1],p[2]); this.n.push(nn[0],nn[1],nn[2]);
    const t = k.tex ?? this.blank;
    this.u.push(t.u0 + (t.u1 - t.u0) * u, t.v0 + (t.v1 - t.v0) * w);
    if (raw) col.setRGB(...raw); else col.set(k.c ?? '#fff');
    this.c.push(col.r, col.g, col.b);
    // Reserve -3..-4 for painted foliage and -5..-6 for cloth. The
    // per-corner weights share the surface channel, so no extra buffer.
    const surface = k.flutter ? -5-k.flutter[w ? 3-u : u] : k.sway ? -3-k.sway*w : k.s;
    this.m.push(k.r ?? 0.85, k.m ?? 0, k.g ?? 0, surface ?? (k.r === undefined && !k.m && !k.g ? 1 : 0)); // anything matt gets a plastered, slightly uneven surface
  }
  /** Upright illustration in world space, built into the same batch as the street. */
  panel(tex: Region, x: number, y: number, z: number, w: number, h: number, yaw=0, light=.35, sway=0) {
    const dx = Math.cos(yaw)*w/2, dz = -Math.sin(yaw)*w/2;
    return this.quad([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz],
      {tex, s:-3, g:light, r:1, sway});
  }
  /** Corners counter-clockwise from bottom-left as seen from the front. */
  quad(a: V, b: V, c: V, d: V, k: Look = {}) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nn: V = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const L = Math.hypot(...nn) || 1; nn = [nn[0] / L, nn[1] / L, nn[2] / L];
    const o = this.p.length / 3;
    this.vert(a, nn, 0, 0, k); this.vert(b, nn, 1, 0, k); this.vert(c, nn, 1, 1, k); this.vert(d, nn, 0, 1, k);
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    return this;
  }
  /** Axis-aligned box centred on x/z, sitting on y. `faces` overrides the look per side. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, k: Look = {}, faces: Partial<Record<'px' | 'nx' | 'pz' | 'nz' | 'py' | 'ny', Look | null>> = {}) {
    const a = x - w / 2, b = x + w / 2, t = y + h, f = z + d / 2, g = z - d / 2;
    const q = (id: keyof typeof faces, A: V, B: V, C: V, D: V) => { const l = faces[id]; if (l !== null) this.quad(A, B, C, D, l ?? k); };
    q('pz', [a, y, f], [b, y, f], [b, t, f], [a, t, f]);
    q('nz', [b, y, g], [a, y, g], [a, t, g], [b, t, g]);
    q('px', [b, y, f], [b, y, g], [b, t, g], [b, t, f]);
    q('nx', [a, y, g], [a, y, f], [a, t, f], [a, t, g]);
    q('py', [a, t, f], [b, t, f], [b, t, g], [a, t, g]);
    q('ny', [a, y, g], [b, y, g], [b, y, f], [a, y, f]);
    return this;
  }
  geo(g: THREE.BufferGeometry, m: THREE.Matrix4, k: Look = {}) {
    const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, C = k.c ? undefined : g.attributes.color;
    const o = this.p.length / 3; nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.vert([v.x, v.y, v.z], [n.x, n.y, n.z], T ? T.getX(i) : 0.5, T ? T.getY(i) : 0.5, k, C && [C.getX(i), C.getY(i), C.getZ(i)]);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(o + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.i.push(o + i);
    return this;
  }
  at(g: THREE.BufferGeometry, x: number, y: number, z: number, k: Look = {}, rx = 0, ry = 0, rz = 0, s: number | V = 1) {
    const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    return this.geo(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), sc), k);
  }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, k: Look = {}, seg = 8) {
    return this.at(new THREE.CylinderGeometry(r1, r0, h, seg), x, y + h / 2, z, k);
  }
  /** A rod between two points: cables, legs, frames. */
  rod(a: V, b: V, r: number, k: Look = {}, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), D = B.clone().sub(A);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize());
    return this.geo(new THREE.CylinderGeometry(r, r, D.length(), seg),
      new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)), k);
  }
  /** Packed attributes reduce the transfer size and graphics memory per block. */
  build() {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3, N = new Int16Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) N[i * 4 + k] = Math.round(this.n[i * 3 + k] * 32767);
    const unit = (a: number[]) => { const o = new Uint16Array(a.length); for (let i = 0; i < o.length; i++) o[i] = Math.max(0, Math.min(1, a[i])) * 65535 + 0.5; return o; };
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(unit(this.u), 2, true)); g.setAttribute('color', new THREE.BufferAttribute(unit(this.c), 3, true));
    g.setAttribute('aMat', new THREE.Float16BufferAttribute(this.m, 4));
    g.setIndex(this.i);
    return g;
  }
}
/** Once the graphics card has its copy, the page doesn't need its own. Only for shapes nothing reads back. */
export function release(g: THREE.BufferGeometry) {
  for (const a of [...Object.values(g.attributes), g.index!] as THREE.BufferAttribute[]) a.onUpload(function (this: { array: unknown }) { this.array = null; });
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); return g;
}
