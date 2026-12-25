import * as THREE from 'three';
import type { Region } from './atlas';
import { sculpt, type Limb } from './sdf';
import { SURF } from './surfaces';
import { LOOKS, type Look } from '../runners';

type P = [number, number, number];

// name, parent, resting joint position. The runner faces −z.
const RIG: [string, string | null, P][] = [
  ['hips', null, [0, 0.8, 0]], ['chest', 'hips', [0, 0.95, 0]], ['head', 'chest', [0, 1.21, 0]], ['tail', 'head', [0, 1.436, 0.117]], ['tail2', 'tail', [0, 1.39, 0.226]],
  ['armL', 'chest', [-0.145, 1.14, 0]], ['foreL', 'armL', [-0.235, 0.95, 0]], ['armR', 'chest', [0.145, 1.14, 0]], ['foreR', 'armR', [0.235, 0.95, 0]],
  ['legL', 'hips', [-0.082, 0.77, 0]], ['shinL', 'legL', [-0.09, 0.43, 0]], ['footL', 'shinL', [-0.09, 0.09, 0]], ['legR', 'hips', [0.082, 0.77, 0]], ['shinR', 'legR', [0.09, 0.43, 0]], ['footR', 'shinR', [0.09, 0.09, 0]],
];
const ID = Object.fromEntries(RIG.map(([n], i) => [n, i]));
const AT = Object.fromEntries(RIG.map(([n, , p]) => [n, p]));

function geometry(blank: Region, LOOK: Look) {
  const mat: number[] = [], pos: number[] = [], nor: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [], c = new THREE.Color();
  // what each part is made of: roughness, metalness, glow, surface
  const M = { skin: [0.52, 0, 0, SURF.skin], cloth: [0.92, 0, 0, SURF.fabric], shoe: [0.42, 0, 0, 0], hair: [0.46, 0, 0, 0], eye: [0.06, 0, 0, 0], cookie: [0.8, 0, 0, SURF.plaster], strap: [0.6, 0, 0, SURF.fabric] };
  let stuff = M.skin;
  const put = (g: THREE.BufferGeometry, bone?: string, tint?: string) => {
    const o = pos.length / 3, n = g.attributes.position.count; for (let i = 0; i < n; i++) mat.push(...stuff); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    if (tint) { c.set(tint); for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b); } else col.push(...g.attributes.color.array);
    if (bone) for (let i = 0; i < n; i++) { si.push(ID[bone], 0, 0, 0); sw.push(1, 0, 0, 0); } else { si.push(...g.attributes.skinIndex.array); sw.push(...g.attributes.skinWeight.array); }
    for (const i of g.index!.array) idx.push(o + i);
  };
  const ball = (bone: string, tint: string, p: P, s: P, rz = 0, rx = 0) => put(new THREE.SphereGeometry(1, 14, 10).scale(...s).rotateZ(rz).rotateX(rx).translate(...p), bone, tint);
  const L = (bone: string, color: string, a: P, b: P, r: number, r2 = r, k = 0.03, s?: P): Limb => ({ a, b, r, r2, c: color, k, s, bone: ID[bone] });
  const S = LOOK.skin, both = (f: (s: number, n: 'L' | 'R') => Limb[]) => [...f(-1, 'L'), ...f(1, 'R')];

  // The rings run from shoulder to hem or hip to cuff. The last field
  // blends across the joint so a bent knee never separates the two pieces.
  type Ring = [y: number, x: number, width: number, depth: number, weight: number];
  const fabric = (a: string, b: string, rings: Ring[], dye: (i: number, x: number, z: number) => string) => {
    const g = new THREE.BufferGeometry(), vertices: number[] = [], colors: number[] = [], faces: number[] = [];
    const bones: number[] = [], weights: number[] = [], count = 32;
    rings.forEach(([y, x, w, d, k], i) => {
      for (let j = 0; j < count; j++) {
        const angle = j * 2 * Math.PI / count, u = Math.cos(angle), v = Math.sin(angle);
        vertices.push(x + w * u, y, d * v);
        c.set(dye(i, u, v)); colors.push(c.r, c.g, c.b);
        bones.push(ID[a], ID[b], 0, 0); weights.push(1-k, k, 0, 0);
        if (i) {
          const p = i * count + j, q = i * count + (j+1) % count;
          faces.push(p-count, q-count, p, q-count, q, p);
        }
      }
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    g.setIndex(faces); g.computeVertexNormals(); put(g);
  };
  const hands = both((s, n) => [L('fore'+n, S, [s*.305,.765,0], [s*.312,.735,-.008], .038,.032,.02), L('fore'+n, S, [s*.29,.765,-.03], [s*.292,.74,-.045], .014,.012,.015)]);
  const long = !!LOOK.sleeves;
  put(sculpt([...hands, ...long ? [] : [L('chest', S, [0,1.12,0], [0,1.29,-.005], .055,.054)]], .014));
  stuff = M.cloth;
  const hem = long ? .64 : .726;
  fabric('chest', 'hips', [
    [1.191,0,.049,.053,0], [1.185,0,.088,.07,0], [1.162,0,.167,.099,0], [1.118,0,.182,.112,0],
    [1.04,0,.163,.118,0], [.965,0,.154,.117,.35], [.889,0,.16,.12,.83], [.83,0,.177,.129,1],
    [.785,0,.19,.14,1], [hem+.028,0,.196,long?.186:.147,1], [hem+.016,0,.197,long?.19:.15,1],
    [hem,0,.197,long?.19:.15,1], [hem+.02,0,.115,.09,1]
  ], (i,x) => i===0 || i===10 || (i>=5 && i<=9 && Math.abs(x-.35*(i-7))<.18) ? LOOK.trim : LOOK.top);
  for (const [s,n] of [[-1,'L'],[1,'R']] as const) {
    const arm = 'arm'+n, fore = 'fore'+n, leg = 'leg'+n;
    stuff = long ? M.cloth : M.skin;
    const sleeve = LOOK.sleeves ?? S, r = long ? .049 : .037;
    put(sculpt([L(arm,sleeve,AT[arm],AT[fore],.052,r), L(fore,sleeve,AT[fore],[s*.299,.78,0],r,r*.78)], .014));
    stuff = M.cloth;
    fabric(arm,fore,[
      [1.181,s*.132,.012,.014,0],[1.16,s*.151,.053,.064,0],[1.121,s*.161,.068,.078,0],
      [1.052,s*.191,.064,.071,0],[1.037,s*.2,.066,.071,0],[1.025,s*.206,.066,.071,0],[1.024,s*.206,.036,.036,0]
    ], i => i===4 ? LOOK.trim : LOOK.top);
    ball(fore,LOOK.shoe,[s*.29,.8,0],[.045,.018,.045],s*.34);
    const x = s*.093;
    fabric(leg,'shin'+n,[
      [.855,x,.021,.03,0],[.795,x,.096,.106,0],[.732,x,.097,.106,0],[.64,x,.091,.099,0],
      [.535,x,.082,.084,.03],[.47,x,.073,.081,.22],[.428,x,.076,.083,.5],[.39,x,.071,.078,.79],
      [.32,x,.077,.08,1],[.225,x,.066,.067,1],[.195,x,.072,.062,1],[.17,x,.053,.056,1],
      [.145,x,.052,.054,1],[.144,x,.036,.036,1]
    ], (i,u,v) => i<11 && s*u>.90 && v>.05 ? LOOK.shoe : LOOK.pants);
    ball('foot'+n, LOOK.trim, [s*.09,.073,.093], [.042,.012,.008]);
  }
  put(sculpt(both((s, n) => [L(`shin${n}`, LOOK.sock, [s * 0.09, 0.19, 0.004], AT[`foot${n}`], 0.047, 0.043, 0.02)]), 0.0155));
  stuff = M.shoe;
  put(sculpt(both((s, n) => [L(`foot${n}`, LOOK.shoe, [s * 0.09, 0.065, 0.045], [s * 0.093, 0.052, -0.1], 0.056, 0.05, 0.03, [0.95, 1, 1]), L(`foot${n}`, LOOK.shoe, [s * 0.09, 0.1, 0.03], [s * 0.09, 0.09, 0], 0.052, 0.05, 0.03)]), 0.0155));
  put(sculpt(both((s, n) => [L(`foot${n}`, LOOK.trim, [s * 0.09, 0.022, 0.05], [s * 0.094, 0.022, -0.115], 0.056, 0.052, 0.02, [1, 0.42, 1])]), 0.0155));

  const headStart = pos.length;
  stuff = M.skin;
  put(sculpt([L('head', S, [0, 1.405, 0], [0, 1.4, -0.008], 0.168, 0.168, 0.04, [0.98, 1, 0.95]), L('head', S, [0, 1.325, -0.045], [0, 1.31, -0.06], 0.105, 0.09, 0.08), L('head', S, [0, 1.372, -0.168], [0, 1.366, -0.172], 0.011, 0.012, 0.02), ...(LOOK.style === 'hijab' ? [] : both((s) => [L('head', S, [s * 0.165, 1.385, 0.005], [s * 0.172, 1.365, 0.005], 0.03, 0.022, 0.015, [0.6, 1, 0.8])]))], 0.0145));
  const H = LOOK.hair, st = LOOK.style, W = LOOK.wrap ?? H, tuft = (a: P, b: P, r: number, r2: number) => L('head', H, a, b, r, r2, 0.018);
  const scalp = [L('head', H, [0, 1.44, 0.032], [0, 1.435, 0.03], 0.179, 0.179, 0.03, [1.02, 1, 0.98]), L('head', H, [0, 1.35, 0.08], [0, 1.3, 0.09], 0.12, 0.085, 0.05)];
  const crown = [tuft([-0.02, 1.6, -0.03], [-0.085, 1.485, -0.165], 0.052, 0.02), tuft([0.03, 1.6, -0.04], [0.02, 1.488, -0.186], 0.05, 0.016), tuft([0.06, 1.59, -0.02], [0.115, 1.475, -0.135], 0.052, 0.017), tuft([-0.09, 1.56, -0.02], [-0.155, 1.44, -0.085], 0.05, 0.016), tuft([0.1, 1.55, 0], [0.165, 1.42, -0.06], 0.05, 0.015), tuft([0, 1.6, 0.03], [0.05, 1.655, -0.03], 0.04, 0.008)];
  const sides = [tuft([-0.15, 1.42, 0.03], [-0.17, 1.31, -0.02], 0.04, 0.012), tuft([0.15, 1.42, 0.03], [0.17, 1.3, -0.02], 0.04, 0.012), tuft([-0.05, 1.27, 0.12], [-0.08, 1.225, 0.13], 0.045, 0.012), tuft([0.05, 1.27, 0.12], [0.06, 1.215, 0.13], 0.045, 0.012)];
  const tail = [L('tail', H, [0, 1.5, 0.19], [0, 1.47, 0.27], 0.045, 0.062, 0.03), L('tail2', H, [0, 1.46, 0.28], [0, 1.35, 0.36], 0.062, 0.05, 0.03), L('tail2', H, [0, 1.36, 0.355], [0.02, 1.24, 0.37], 0.048, 0.008, 0.03)];
  const buns = both((s) => [L('head', H, [s * 0.118, 1.585, 0.03], [s * 0.128, 1.6, 0.04], 0.064, 0.064, 0.02)]);
  if (st === 'hijab') { // a sports hijab: snug round the face, over the neck and tucked into the collar
    stuff = M.cloth;
    put(sculpt([L('head', W, [0, 1.425, 0.035], [0, 1.42, 0.035], 0.186, 0.186, 0.03), L('head', W, [0, 1.31, 0.03], [0, 1.21, 0.025], 0.128, 0.118, 0.05), L('chest', W, [-0.06, 1.2, 0.012], [0.06, 1.2, 0.012], 0.082, 0.082, 0.05, [1, 0.7, 1])], 0.0145));
  } else {
    stuff = M.hair;
    put(sculpt([...scalp, ...sides, ...(st === 'cap' ? [] : crown), ...(st === 'pony' ? tail : []), ...(st === 'buns' ? buns : [])], 0.0145));
  }
  stuff = M.cloth;
  if (LOOK.band && (st === 'pony' || st === 'short')) put(new THREE.TorusGeometry(0.176, 0.02, 10, 40).scale(1.02, 1, 1.35).rotateX(Math.PI / 2 - 0.07).translate(0, 1.488, 0.01), 'head', LOOK.band);
  if (LOOK.band && st === 'pony') put(new THREE.TorusGeometry(0.043, 0.016, 8, 18).rotateX(0.3).translate(0, 1.497, 0.215), 'tail', LOOK.band);
  if (LOOK.band && st === 'buns') for (const s of [-1, 1]) put(new THREE.TorusGeometry(0.05, 0.014, 8, 18).rotateX(Math.PI / 2).rotateZ(s * -0.5).translate(s * 0.098, 1.545, 0.022), 'head', LOOK.band);
  if (st === 'cap') { ball('head', W, [0, 1.49, 0.018], [0.188, 0.128, 0.192]); ball('head', W, [0, 1.462, -0.2], [0.118, 0.012, 0.085], 0, 0.12); ball('head', LOOK.trim, [0, 1.618, 0.018], [0.02, 0.01, 0.02]); }
  for (const s of [-1, 1]) {
    stuff = M.eye; ball('head', '#fff9ee', [s*.062,1.39,-.155],[.036,.024,.017]); ball('head', '#2a1712', [s * 0.062, 1.39, -0.158], [0.019, 0.023, 0.025]); ball('head', '#ffffff', [s * 0.062 - 0.007, 1.398, -0.182], [0.005, 0.006, 0.003]);
    stuff = M.skin; ball('head', H, [s * 0.066, 1.442, -0.158], [0.028, 0.0065, 0.012], s * -0.14); ball('head', '#ef8f76', [s * 0.104, 1.345, -0.132], [0.02, 0.009, 0.011], 0, 0);
  }
  ball('head', '#a03a30', [0, 1.322, -0.163], [0.03, 0.019, 0.014]); ball('head', '#fff6ee', [0, 1.334, -0.17], [0.021, 0.006, 0.009]);

  if (st === 'buns') {
    for (const side of [-1,1]) put(new THREE.TorusGeometry(.052,.006,6,28).translate(side*.064,1.39,-.184), 'head', H);
    ball('head',H,[0,1.395,-.185],[.02,.006,.006]);
  }
  if (st === 'hijab' && LOOK.band) put(new THREE.TorusGeometry(.174,.015,8,36).rotateX(Math.PI/2-.22).translate(0,1.49,.024),'head',LOOK.band);
  if (st === 'cap') ball('head',H,[0,1.263,-.076],[.099,.048,.078]);
  for (let i=headStart;i<pos.length;i+=3) {
    pos[i]*=.78; pos[i+1]=1.21+(pos[i+1]-1.21)*.78; pos[i+2]*=.78;
  }

  // the backpack is a cookie, because of course it is
  stuff = M.cookie;
  put(new THREE.SphereGeometry(1, 28, 18).scale(0.172, 0.172, 0.062).translate(0, 1.04, 0.165), 'chest', LOOK.cookie); put(new THREE.TorusGeometry(0.16, 0.022, 10, 32).translate(0, 1.04, 0.16), 'chest', '#362238');
  stuff = M.shoe;
  for (const [x, y, q] of [[-0.07, 0.07, 1.1], [0.05, 0.09, 0.9], [0.1, 0.0, 1], [0.01, 0.0, 1.2], [-0.1, -0.03, 0.9], [-0.04, -0.09, 1.1], [0.06, -0.085, 1]]) ball('chest', LOOK.chip, [x, 1.04 + y, 0.165 + 0.062 * Math.sqrt(1 - (x * x + y * y) / 0.03)], [0.025 * q, 0.022 * q, 0.011]);
  stuff = M.strap;
  for (const s of [-1, 1]) put(new THREE.TorusGeometry(0.115, 0.014, 8, 26).scale(0.9, 1.1, 1).rotateY(Math.PI / 2).translate(s * 0.082, 1.09, 0.018), 'chest', '#20233e');
  // The front faces -Z. Keep the printed number readable at the finish
  // without loading another texture or adding draw calls.
  put(new THREE.BoxGeometry(.137,.102,.012).translate(0,1.02,-.12), 'chest', '#fffdf5');
  const digits = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc'];
  const segments = [[0,1],[1,.5],[1,-.5],[0,-1],[-1,-.5],[-1,.5],[0,0]];
  for (const [i,digit] of [0,LOOK.bib].entries()) {
    segments.forEach(([x,y],j) => {
      if (!digits[digit].includes('abcdefg'[j])) return;
      const line = new THREE.BoxGeometry(x ? .011 : .04,x ? .037 : .011,.003);
      put(line.translate((.5-i)*.056-x*.016,1.02+y*.032,-.127),'chest','#121931');
    });
  }

  if (st === 'short' || st === 'cap') {
    for (let i=0; i<pos.length; i+=3) pos[i] *= 1 + .12 * THREE.MathUtils.smoothstep(pos[i+1],.74,1.05);
  }
  const g = new THREE.BufferGeometry(), n = pos.length / 3, f = (a: number[], s: number) => new THREE.Float32BufferAttribute(a, s);
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { uv[i * 2] = (blank.u0 + blank.u1) / 2; uv[i * 2 + 1] = (blank.v0 + blank.v1) / 2; }
  g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('color', f(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aMat', f(mat, 4));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', f(sw, 4)); g.setIndex(idx); return g;
}

export interface Motion { /** Stride angle: one full turn is two steps. */ phase: number; jog: number; air: number; vy: number; slide: number; /** How far round a forward roll has turned, in radians. */ roll: number; side: number; /** 1 just after landing, fading out. */ land: number; fast: number; dead: number; cheer: number; idle: number; t: number; rush: number }
/** The character on screen. Every pose is worked out from the motion, so nothing ever slides or pops between clips. */
export class Runner {
  root = new THREE.Group(); mesh: THREE.SkinnedMesh;
  /** Last frame's pose, so limbs blur along their own path. */
  was: THREE.DataTexture;
  private b: Record<string, THREE.Bone> = {}; private sway = 0; private lift = 0; private made = new Map<string, THREE.BufferGeometry>();
  /** Swaps who is running. Each runner is sculpted the first time they are picked. */
  dress(k: Look) { let g = this.made.get(k.name); if (!g) this.made.set(k.name, (g = geometry(this.blank, k))); this.mesh.geometry = g; }
  constructor(private blank: Region, mat: THREE.Material) {
    const bones = RIG.map(([n, p, at]) => { const o = new THREE.Bone(), q = p ? AT[p] : [0, 0, 0]; o.position.set(at[0] - q[0], at[1] - q[1], at[2] - q[2]); this.b[n] = o; if (p) this.b[p].add(o); return o; });
    const first = geometry(blank, LOOKS[0]); this.made.set(LOOKS[0].name, first); this.mesh = new THREE.SkinnedMesh(first, mat); this.mesh.add(bones[0]); this.mesh.bind(new THREE.Skeleton(bones)); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.root.add(this.mesh); this.root.scale.setScalar(1.12);
    this.mesh.skeleton.computeBoneTexture(); const t = this.mesh.skeleton.boneTexture!.image; this.was = new THREE.DataTexture(new Float32Array(this.mesh.skeleton.boneMatrices!.length), t.width, t.height, THREE.RGBAFormat, THREE.FloatType); this.remember();
  }
  remember() { (this.was.image.data as Float32Array).set(this.mesh.skeleton.boneMatrices!); this.was.needsUpdate = true; }
  update(m: Motion) {
    const b = this.b, a = m.phase, sin = Math.sin(a), run = m.jog * (1 - m.air) * (1 - m.slide) * (1 - m.dead) * (1 - m.cheer) * (1 - m.idle), br = Math.sin(m.t * 2.1);
    const set = (n: string, x: number, y = 0, z = 0) => b[n].rotation.set(x, y, z);
    const hop = m.cheer * Math.abs(Math.sin(m.t * 6.2)) * 0.16, up = Math.max(0, Math.min(1, 0.5 + m.vy / 8)), dn = 1 - up, L = m.land * run;
    // blend of poses, weighted by what the body is doing
    const W = { run, air: m.air * (1 - m.dead), slide: m.slide * (1 - m.dead), dead: m.dead, cheer: m.cheer * (1 - m.air), idle: m.idle };
    const pose = (r: number, air: number, sl: number, d: number, c: number, i: number) => (r * W.run + air * W.air + sl * W.slide + d * W.dead + c * W.cheer + i * W.idle) / (W.run + W.air + W.slide + W.dead + W.cheer + W.idle + 1e-4);
    // a forward roll turns about the middle of the tucked body, not the hips, so it stays on the ground like a ball
    const th = m.roll, ball = W.slide / (W.run + W.air + W.slide + W.dead + W.cheer + W.idle + 1e-4);
    b.hips.position.y = pose(0.775 + Math.abs(Math.cos(a)) * (0.07 + m.fast * 0.03) - L * 0.13, 0.84, 0.44 - 0.17 * Math.cos(th), 0.2, 0.8 + hop, 0.795 + br * 0.004); b.hips.position.z = ball * -0.17 * Math.sin(th);
    set('hips', pose(-0.14 - m.fast * 0.1, -0.2 * up + 0.05 * dn, 0.25, -1.38, 0, 0) + th * ball, sin * 0.16 * run - m.side * 0.34 * (1 - m.dead), pose(0, 0, 0, 0.1, 0, 0.03) - m.side * 0.2);
    set('chest', pose(-0.15 - m.fast * 0.08 - m.rush * 0.1 - L * 0.2, -0.28 * up - 0.02 * dn, -0.95, 0.1, 0.1, 0.02 + br * 0.012), -sin * 0.34 * run, m.side * -0.1);
    set('head', pose(0.2 + m.fast * 0.08, 0.2, -0.55, 0.65, 0.1 + Math.sin(m.t * 12.4) * 0.06, br * 0.015), sin * 0.14 * run + m.side * -0.12 + m.idle * Math.sin(m.t * 0.7) * 0.22, m.side * -0.08 + m.idle * 0.06);
    for (const [n, s] of [['L', -1], ['R', 1]] as const) {
      const w = -s * sin, fwd = Math.max(0, -s * Math.cos(a)), lead = s > 0 ? 1 : 0; // this leg's swing, and how hard it is recovering
      // in the air: a hurdler's tuck on the way up, legs reaching for the road on the way down
      const legAir = lead ? 1.5 * up + 0.5 * dn : -0.4 * up + 0.05 * dn, shinAir = lead ? -1.6 * up - 0.45 * dn : -1.5 * up - 0.6 * dn;
      set(`leg${n}`, pose(w * (0.9 + m.fast * 0.12) + 0.3 + L * 0.35, legAir, 2.05, lead ? 0.25 : -0.1, 0.05 + hop * 1.6, 0), 0, pose(0, s * 0.04, s * 0.12, s * 0.2, s * 0.1, s * 0.06));
      set(`shin${n}`, pose(-0.28 - fwd * (1.5 + m.fast * 0.3) - L * 0.7, shinAir, -2.3, lead ? -0.5 : -0.9, -hop * 3.6, 0));
      set(`foot${n}`, pose(Math.max(0, w) * 0.35 - Math.max(0, -w) * 0.55, -0.5 * up + 0.25 * dn, 0.4, -0.9, -hop * 3, 0));
      const wave = s > 0 ? m.idle : 0;
      set(`arm${n}`, pose(-w * 1.05 - 0.12, (lead ? -0.95 : 1.25) * up + 0.5 * dn, 1.15, 2.5, 0.05, 0), pose(-s * 0.1, 0, 0, 0, 0, 0), pose(-s * 0.12, s * (0.25 * up + 0.42 * dn), s * -0.25, s * 0.35, s * (2.35 + Math.sin(m.t * 12.4 + s) * 0.16), wave * 2.05 - s * 0.16 * (1 - wave)));
      set(`fore${n}`, pose(1.72 + w * -0.35, (lead ? 0.5 : 1.4) * up + 0.5 * dn, 1.5, 0.35, 0.05, 0.12), pose(s * 0.45, 0, 0, 0, 0, 0), pose(0, 0, 0, 0, s * 0.25, wave * (0.55 + Math.sin(m.t * 7) * 0.38)));
    }
    // hair trails a beat behind the body
    this.sway += (m.side * 0.9 - this.sway) * 0.14; this.lift += (m.jog * 0.35 + m.rush * 0.35 + (m.air ? -m.vy * 0.07 : 0) - this.lift) * 0.16;
    set('tail', -this.lift * 0.6 - Math.sin(a * 2) * 0.16 * run, 0, this.sway + sin * 0.3 * run); set('tail2', -this.lift - Math.sin(a * 2 - 0.9) * 0.26 * run, 0, this.sway * 0.7 + Math.sin(a - 0.7) * 0.34 * run);
  }
}
