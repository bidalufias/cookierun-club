import * as THREE from 'three';
import { Builder, type Look } from './builder';
import type { Region } from './atlas';
import { forearm } from './people';
import { sculpt } from './sdf';

const SKIN = '#8f6a50';
let fore: THREE.BufferGeometry | undefined;

function arm(blank: Region, watch: boolean) {
  const B = new Builder(blank); B.at((fore ??= forearm(SKIN)), 0, 0, 0, { r: 0.74 });
  if (watch) {
    B.at(new THREE.CylinderGeometry(0.0292, 0.031, 0.024, 28), 0, 0.226, 0, { c: '#ff5a1e', r: 0.7 }, 0, 0, 0, [1.1, 1, 0.98]); B.box(0, 0.205, 0.033, 0.041, 0.045, 0.012, { c: '#16181c', r: 0.15, m: 0.8 }); B.box(0.0225, 0.222, 0.033, 0.005, 0.01, 0.006, { c: '#ff5a1e' });
  } else for (let i = 0; i < 3; i++) B.at(new THREE.TorusGeometry(0.0292, 0.003, 8, 28), 0, 0.216 + i * 0.011, 0, { c: ['#ffd23f', '#ff4d6d', '#26c6da'][i], r: 0.5 }, Math.PI / 2 + 0.07 * i, 0, 0, [1.1, 0.98, 1]);
  return B.build();
}
function leg(blank: Region, s: number) {
  const B = new Builder(blank), w: Look = { c: '#fff', g: 0.25 }, X = s * 0.02;
  B.at(sculpt([
    { a: [0, -0.02, 0.4], b: [0, 0.09, -0.12], r: 0.09, r2: 0.078, c: '#1d2433', k: 0.02 }, { a: [0, 0.09, -0.12], b: [0, 0.1, -0.22], r: 0.066, r2: 0.06, c: SKIN, k: 0.02 },
    { a: [0, 0.095, -0.22], b: [X, 0.0, -0.44], r: 0.056, r2: 0.055, c: SKIN, k: 0.03 }, { a: [0, 0.03, -0.32], b: [X, -0.03, -0.62], r: 0.05, r2: 0.036, c: SKIN, k: 0.03 }, { a: [X, -0.035, -0.6], b: [X, -0.05, -0.68], r: 0.041, c: '#f4f4f4', k: 0.01 },
    { a: [X, -0.055, -0.7], b: [X, 0.1, -0.735], r: 0.05, r2: 0.04, c: '#ff4a2a', k: 0.03, s: [1.02, 1, 0.9] }, { a: [X, -0.07, -0.742], b: [X, 0.115, -0.772], r: 0.047, r2: 0.036, c: '#f7f7f7', k: 0.01, s: [1.1, 1, 0.45] },
  ], 0.0075), 0, 0, 0, { r: 0.65 });
  for (let i = 0; i < 4; i++) B.rod([X - 0.026, 0.0 + i * 0.022, -0.674 - i * 0.007], [X + 0.026, 0.008 + i * 0.022, -0.674 - i * 0.007], 0.0045, w);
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
    face.position.set(0, 0.2275, 0.0395); this.L.add(face);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(leg(blank, s), mat); m.position.set(s * 0.13, s > 0 ? 0.05 : 0, s > 0 ? 0 : 0.14); this.legs.add(m); }
    this.root.add(this.L, this.R, this.legs);
    this.root.traverse((o) => { o.frustumCulled = false; });
  }
  update(o: { phase: number; air: number; slide: number; lean: number; dead: number; rush: number; t: number; pace: string; km: string }) {
    const pose = (g: THREE.Group, s: number, sw: number) => {
      const run = (1 - o.air) * (1 - o.slide);
      const w = sw * run, x = 0.2;
      g.position.set(s * (x - 0.045 * Math.max(0, w)) + o.lean * 0.02, -0.45 + w * 0.05 + o.air * 0.03 - o.slide * 0.03 - o.dead * 0.1, -0.52 - w * 0.1 - o.air * 0.04 - o.rush * 0.03);
      g.rotation.set(-0.82 + w * 0.3 + o.air * 0.22 + o.slide * (s < 0 ? 0.55 : -0.2) + o.dead * 1.1, s * (0.24 + o.air * 0.25), s * (0.2 - w * 0.1 - o.air * 0.42 - o.slide * 0.5 - o.dead * 0.9));
    };
    const a = Math.sin(o.phase);
    pose(this.L, -1, a); pose(this.R, 1, -a);
    this.legs.visible = o.slide > 0.02;
    this.legs.position.set(0, -1.05 + o.slide * 0.5, -0.5); this.legs.rotation.x = 0.1;
    if (o.t - this.last > 0.2 || o.t < this.last) {
      this.last = o.t; const c = this.cv.getContext('2d')!;
      c.fillStyle = '#05070a'; c.fillRect(0, 0, 128, 144); c.textAlign = 'center'; c.fillStyle = '#ff7a3a'; c.font = '700 26px "Barlow Condensed"'; c.fillText('KM', 64, 28);
      c.fillStyle = '#fff'; c.font = '800 62px "Barlow Condensed"'; c.fillText(o.km, 64, 80); c.fillStyle = '#5dffb0'; c.font = '700 40px "Barlow Condensed"'; c.fillText(o.pace, 64, 126); this.tex.needsUpdate = true;
    }
  }
}
