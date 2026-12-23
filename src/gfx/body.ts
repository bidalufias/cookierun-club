import * as THREE from 'three';
import { Builder, type Look } from './builder';
import type { Region } from './atlas';

const SKIN: Look = { c: '#8c6a58', r: 0.82 };
const sph = new THREE.SphereGeometry(1, 16, 12);

/** Right arm, elbow at the origin, reaching along +y to a loose runner's fist. */
function arm(blank: Region, watch: boolean) {
  const B = new Builder(blank);
  const prof: [number, number][] = [[0.0, -0.1], [0.040, -0.09], [0.0455, 0], [0.0465, 0.06], [0.040, 0.14], [0.030, 0.22], [0.0265, 0.265], [0.030, 0.3]];
  B.at(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 20), 0, 0, 0, SKIN, 0, 0, 0, [1.05, 1, 0.9]);
  // palm, then four curled fingers in two segments each, then the thumb across them
  B.at(sph, 0, 0.345, 0, SKIN, 0, 0, 0, [0.04, 0.052, 0.03]);
  for (let i = 0; i < 4; i++) {
    const x = -0.031 + i * 0.0205, L = [0.92, 1, 0.97, 0.84][i];
    B.rod([x, 0.372, 0.012], [x * 1.04, 0.397, -0.02 * L], 0.0125, SKIN, 10); B.at(sph, x * 1.04, 0.397, -0.021 * L, SKIN, 0, 0, 0, 0.0132); B.at(sph, x, 0.374, 0.013, SKIN, 0, 0, 0, 0.0138);
    B.rod([x * 1.04, 0.397, -0.021 * L], [x, 0.365, -0.044 * L], 0.0115, SKIN, 10); B.at(sph, x, 0.365, -0.044 * L, SKIN, 0, 0, 0, 0.0122); B.rod([x, 0.365, -0.044 * L], [x * 0.95, 0.345, -0.03], 0.0108, SKIN, 8);
  }
  B.rod([-0.036, 0.325, -0.012], [-0.03, 0.352, -0.047], 0.0145, SKIN, 10); B.at(sph, -0.03, 0.352, -0.047, SKIN, 0, 0, 0, 0.0148); B.rod([-0.03, 0.352, -0.047], [0.0, 0.368, -0.057], 0.0128, SKIN, 10); B.at(sph, 0, 0.368, -0.057, SKIN, 0, 0, 0, 0.013);
  if (watch) {
    B.at(new THREE.CylinderGeometry(0.031, 0.033, 0.03, 20), 0, 0.245, 0, { c: '#ff5a1e', r: 0.6 }, 0, 0, 0, [1.08, 1, 0.98]); B.box(0, 0.222, 0.0315, 0.043, 0.047, 0.012, { c: '#16181c', r: 0.15, m: 0.8 });
  } else for (let i = 0; i < 3; i++) B.at(new THREE.TorusGeometry(0.0305, 0.0032, 6, 22), 0, 0.235 + i * 0.012, 0, { c: ['#ffd23f', '#ff4d6d', '#26c6da'][i], r: 0.5 }, Math.PI / 2 + 0.08 * i, 0, 0, [1.06, 0.96, 1]);
  return B.build();
}
function leg(blank: Region, s: number) {
  const B = new Builder(blank), shoe: Look = { c: '#ff4a2a', r: 0.45 };
  B.rod([0, 0, 0.35], [0, 0.1, -0.2], 0.085, { c: '#14161c' }, 14); B.at(sph, 0, 0.1, -0.2, SKIN, 0, 0, 0, 0.078); B.rod([0, 0.1, -0.2], [s * 0.02, -0.06, -0.66], 0.056, SKIN, 14);
  B.rod([s * 0.018, -0.045, -0.6], [s * 0.02, -0.06, -0.68], 0.054, { c: '#fff' }, 14);
  B.at(sph, s * 0.02, 0.0, -0.735, shoe, -0.25, 0, 0, [0.056, 0.135, 0.062]); B.at(sph, s * 0.02, 0.0, -0.785, { c: '#fff', g: 0.25 }, -0.25, 0, 0, [0.06, 0.142, 0.024]);
  for (let i = 0; i < 4; i++) B.rod([s * 0.02 - 0.03, 0.01 + i * 0.026, -0.682 - i * 0.006], [s * 0.02 + 0.03, 0.01 + i * 0.026, -0.682 - i * 0.006], 0.005, { c: '#fff', g: 0.3 });
  return B.build();
}

/** The runner you are: arms, a watch that shows your real pace, and legs when you slide. */
export class Body {
  root = new THREE.Group();
  private L = new THREE.Group(); private R = new THREE.Group(); private legs = new THREE.Group();
  private cv = document.createElement('canvas'); private tex: THREE.CanvasTexture; private last = 0;

  constructor(blank: Region, mat: THREE.Material) {
    const l = new THREE.Mesh(arm(blank, true), mat), r = new THREE.Mesh(arm(blank, false), mat);
    l.scale.x = -1; this.L.add(l); this.R.add(r);
    this.cv.width = 128; this.cv.height = 144; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.04), new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(1.5, 1.5, 1.5), fog: false }));
    face.position.set(0, 0.2455, 0.0382); this.L.add(face);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(leg(blank, s), mat); m.position.set(s * 0.13, s > 0 ? 0.05 : 0, s > 0 ? 0 : 0.14); this.legs.add(m); }
    this.root.add(this.L, this.R, this.legs);
    this.root.traverse((o) => { o.frustumCulled = false; });
  }
  update(o: { phase: number; air: number; slide: number; lean: number; dead: number; rush: number; narrow: number; t: number; pace: string; km: string }) {
    const pose = (g: THREE.Group, s: number, sw: number) => {
      const run = (1 - o.air) * (1 - o.slide);
      const w = sw * run, x = 0.3 * o.narrow;
      g.position.set(s * (x - 0.045 * Math.max(0, w)) + o.lean * 0.02, -0.385 + w * 0.055 + o.air * 0.07 - o.slide * 0.02 - o.dead * 0.1, -0.36 - w * 0.12 - o.air * 0.04 - o.rush * 0.03);
      g.rotation.set(-1.0 + w * 0.3 + o.air * 0.45 + o.slide * (s < 0 ? 0.55 : -0.2) + o.dead * 1.1, s * (0.24 + o.air * 0.25), s * (0.2 - w * 0.1 - o.air * 0.75 - o.slide * 0.5 - o.dead * 0.9));
    };
    const a = Math.sin(o.phase);
    pose(this.L, -1, a); pose(this.R, 1, -a);
    this.legs.visible = o.slide > 0.02;
    this.legs.position.set(0, -0.95 + o.slide * 0.52, -0.42); this.legs.rotation.x = 0.1;
    if (o.t - this.last > 0.2 || o.t < this.last) {
      this.last = o.t; const c = this.cv.getContext('2d')!;
      c.fillStyle = '#05070a'; c.fillRect(0, 0, 128, 144); c.textAlign = 'center'; c.fillStyle = '#ff7a3a'; c.font = '700 26px "Barlow Condensed"'; c.fillText('KM', 64, 28);
      c.fillStyle = '#fff'; c.font = '800 62px "Barlow Condensed"'; c.fillText(o.km, 64, 80); c.fillStyle = '#5dffb0'; c.font = '700 40px "Barlow Condensed"'; c.fillText(o.pace, 64, 126); this.tex.needsUpdate = true;
    }
  }
}
