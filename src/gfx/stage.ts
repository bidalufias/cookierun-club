import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Atlas } from './atlas';
import { Body } from './body';
import { Builder } from './builder';
import { CHUNK, DISTRICTS, buildChunk, buildFinish, buildSkyline, districtAt } from './city';
import { OUTFITS, stride } from './people';
import { FinalShader, makeRain, makeRoad, makeSky } from './env';
import { cookieGeo, powerGeo, propGeos } from './props';
import { BEND, U, cityMaterial } from './shade';
import { COOKIES } from '../cookies';
import { DISTRICT_LEN, FINISH, LANE, SPEC, obD, type Ob } from '../sim/course';
import type { Sim } from '../sim/sim';

const AHEAD = 7, VARIANTS = 3;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3();
const zero = new THREE.Matrix4().makeScale(0, 0, 0), zeroV = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
interface Debris { mesh: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3; t: number }
const FRAMES = 10, SUN = new THREE.Vector3(0.36, 0.86, 0.5).normalize();
const PARTY = ['#ff2a86', '#ffb531', '#40e0ff', '#7dff9a', '#ffffff', '#a06bff'].map((c) => new THREE.Color(c));
interface Jogger { mesh: THREE.Mesh; d: number; x: number; v: number; set: number; ph: number }

export class Stage {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(78, 1, 0.04, 1400);
  tier: 0 | 1 | 2;
  body!: Body;
  fin!: ShaderPass;
  private scene = new THREE.Scene(); private world = new THREE.Group(); private horizon = new THREE.Group();
  private atlas: Atlas; private mat: THREE.MeshStandardMaterial;
  private chunks = new Map<string, THREE.BufferGeometry>(); private slots: THREE.Mesh[] = [];
  private road!: ReturnType<typeof makeRoad>; private sky!: ReturnType<typeof makeSky>; private rain!: ReturnType<typeof makeRain>;
  private refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  private composer!: EffectComposer; private bloom!: UnrealBloomPass;
  private props: ReturnType<typeof propGeos>; private live = new Map<number, THREE.Mesh>(); private pool: THREE.Mesh[] = [];
  private eggs: THREE.Mesh[]; private bits: THREE.InstancedMesh; private bitData: { p: THREE.Vector3; v: THREE.Vector3; t: number; s: number; g: number }[] = []; private bitI = 0;
  private powers = new Map<string, THREE.Mesh>(); private debris: Debris[] = []; private strides: THREE.BufferGeometry[][] = []; private joggers: Jogger[] = []; private ghost!: THREE.Mesh; private finish: THREE.Mesh; private blobs: THREE.InstancedMesh;
  private sun = new THREE.DirectionalLight('#fff', 0); private envs: THREE.Texture[] = []; day = 0; dayGoal = 0; private frozen = false; private lastAvg = 0; private msSum = 0;
  private land!: Record<'petronas' | 'tower' | 'merdeka' | 'city', THREE.Mesh>; private train!: THREE.Mesh;
  private hemi = new THREE.HemisphereLight('#8090c0', '#40302a', 0.35); private col = new THREE.Color(); private tmp = new THREE.Color();
  private bolt = 0; private nextBolt = 3; private px = 1; private slowFrames = 0; private frames = 0;
  onThunder = () => {};

  constructor(canvas: HTMLCanvasElement, private box: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false; this.renderer.toneMapping = THREE.NoToneMapping;
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.tier = mobile ? 1 : 2;
    const forced = new URLSearchParams(location.search).get('q'); if (forced) this.tier = Math.max(0, Math.min(2, Number(forced))) as 0 | 1 | 2;
    this.atlas = new Atlas(mobile || this.renderer.capabilities.maxTextureSize < 4096 ? 0.5 : 1, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.mat = cityMaterial(new THREE.MeshStandardMaterial({ map: this.atlas.map, emissiveMap: this.atlas.glow, emissive: '#fff', emissiveIntensity: 0.62, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.4, ...(this.tier ? { bumpMap: this.atlas.map, bumpScale: 1.6 } : {}) }));
    this.envs = [this.makeEnv(false), this.makeEnv(true)]; this.scene.environment = this.envs[0]; this.scene.fog = new THREE.FogExp2('#000', 0.008);
    this.scene.add(this.world, this.camera, this.hemi, this.sun, this.sun.target);
    this.renderer.shadowMap.enabled = this.tier > 0; this.renderer.shadowMap.autoUpdate = false; this.sun.castShadow = this.tier > 0;
    const sc = this.sun.shadow, k = this.tier === 2 ? 2048 : 1536; sc.mapSize.set(k, k); sc.bias = -0.0006; sc.normalBias = 0.05; Object.assign(sc.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 190 });
    this.props = propGeos(this.atlas.r);
    this.eggs = COOKIES.map((_, k) => { const m = this.mesh(cookieGeo(this.atlas.r, k)); m.visible = false; this.world.add(m); return m; });
    const bg = new Builder(this.atlas.r.blank); bg.box(0, -0.5, 0, 1, 1, 1, { c: '#fff', g: 2.4 });
    this.bits = new THREE.InstancedMesh(bg.build(), this.mat, 320); this.bits.frustumCulled = false; this.world.add(this.bits);
    for (let i = 0; i < 320; i++) { this.bitData.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 0, s: 0, g: 18 }); this.bits.setMatrixAt(i, zero); this.bits.setColorAt(i, PARTY[4]); }
    for (const k of ['teh', 'helmet']) { const m = this.mesh(powerGeo(k, this.atlas.r)); m.visible = false; this.powers.set(k, m); this.world.add(m); }
    for (let i = 0; i < AHEAD + 1; i++) { const m = this.mesh(this.chunk('bb', 0)); this.slots.push(m); this.world.add(m); }
    this.finish = this.mesh(buildFinish(this.atlas.r)); this.finish.position.z = -FINISH; this.world.add(this.finish);
    this.strides = [0, 1, 4].map((o) => Array.from({ length: FRAMES }, (_, i) => { const b = new Builder(this.atlas.r.blank); b.at(stride({ ...OUTFITS[o], shorts: o !== 4 }, i / FRAMES), 0, 0, 0, { r: 0.8 }); return b.build(); }));
    for (let i = 0; i < 4; i++) { const m = this.mesh(this.strides[i % 3][0]); this.world.add(m); this.joggers.push({ mesh: m, d: 40 + i * 37, x: (i % 2 ? 1 : -1) * 4.02, v: 3.2 + i * 0.35, set: i % 3, ph: i * 0.3 }); }
    this.ghost = this.mesh(this.strides[0][0], new THREE.ShaderMaterial({
      uniforms: { ...U, uC: { value: new THREE.Color('#40e0ff') } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `${BEND} varying vec3 vN,vV; varying float vY; void main(){ vec4 w=modelMatrix*vec4(position,1.); vY=position.y; w.xyz=bend(w.xyz); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: 'uniform vec3 uC; uniform float uTime,uDay; varying vec3 vN,vV; varying float vY; void main(){ float f=pow(1.-abs(dot(normalize(vN),vV)),1.6); float s=.75+.25*sin(vY*70.-uTime*9.); gl_FragColor=vec4(uC*(f*2.6+.34)*s*(1.+uDay*.7),1.); }',
    })); this.ghost.visible = false; this.ghost.renderOrder = 4; this.world.add(this.ghost);
    const dc = document.createElement('canvas'); dc.width = dc.height = 64; const dg = dc.getContext('2d')!, rg = dg.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(0,0,0,.8)'); rg.addColorStop(0.55, 'rgba(0,0,0,.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); dg.fillStyle = rg; dg.fillRect(0, 0, 64, 64);
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), cityMaterial(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), false), 60); this.blobs.frustumCulled = false; this.blobs.renderOrder = 2; this.world.add(this.blobs);
    for (const m of [...this.slots, this.finish, ...this.eggs, ...this.powers.values(), ...this.joggers.map((o) => o.mesh)]) m.castShadow = m.receiveShadow = true;
    this.buildHorizon();
    this.road = makeRoad(this.refl.texture); this.world.add(this.road.mesh);
    this.sky = makeSky(); this.world.add(this.sky.mesh);
    this.rain = makeRain(mobile ? 900 : 1700); this.scene.add(this.rain.mesh);
    this.body = new Body(this.atlas.r.blank, this.mat); this.camera.add(this.body.root);
    this.px = Math.min(devicePixelRatio, mobile ? 1.6 : 1.75);
    this.compose(); addEventListener('resize', () => this.resize());
  }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material = this.mat) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; if (m === this.mat) o.castShadow = o.receiveShadow = true; return o; }

  /** Blocks are built on demand, a few per district, then reused for the whole run. */
  private chunk(kind: string, v: number, far = false) {
    const k = kind + v + far; let g = this.chunks.get(k); if (!g) this.chunks.set(k, (g = buildChunk(kind, v, this.atlas.r, far))); return g;
  }
  /** Prebuild every block so nothing hitches mid-run. Yields between blocks for the loading bar. */
  async warm(progress: (p: number) => void) {
    const all = DISTRICTS.flatMap((d) => Array.from({ length: VARIANTS }, (_, v) => [[d.id, v, false], [d.id, v, true]] as [string, number, boolean][]).flat()).concat([0, 1, 2].map((v) => ['pk', v, true]));
    for (let i = 0; i < all.length; i++) { this.chunk(...all[i]); progress((i + 1) / all.length); await new Promise((r) => setTimeout(r)); }
  }
  private makeEnv(day: boolean) {
    const s = new THREE.Scene(), g = new THREE.BoxGeometry();
    const add = (c: string, i: number, x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
    if (day) { add('#8fc0f0', 1.1, 0, 0, 0, 40, 40, 40); add('#ffffff', 1.6, 0, 6, 0, 39, 2, 39); add('#8a8278', 0.8, 0, -6, 0, 38, 1, 38); add('#e8dcc8', 0.9, -13, 0, 0, 1, 9, 38); add('#c8b8a0', 0.7, 13, 0, 0, 1, 9, 38); add('#fff0d0', 30, 7, 14, 10, 3, 3, 3); const p = new THREE.PMREMGenerator(this.renderer), t = p.fromScene(s, 0.02).texture; p.dispose(); return t; }
    add('#141428', 1, 0, 0, 0, 40, 40, 40); add('#0a0a0c', 1, 0, -6, 0, 38, 1, 38);
    for (let i = 0; i < 7; i++) { add(i % 2 ? '#ff3a8c' : '#3a9aff', 5, -12, 2 + (i % 3) * 2, -15 + i * 5, 0.5, 3, 2.6); add(i % 2 ? '#ffa04a' : '#ff5a3a', 5, 12, 1 + (i % 3) * 2, -15 + i * 5, 0.5, 3, 2.6); add('#ffd8a0', 14, i % 2 ? 4 : -4, 9, -15 + i * 5, 1.4, 0.2, 0.7); }
    const p = new THREE.PMREMGenerator(this.renderer), t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
  }
  private buildHorizon() {
    const g = buildSkyline(this.atlas.r);
    const m = cityMaterial(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), false);
    // the horizon has its own light: glow level in aMat.z, haze rising from the ground
    m.onBeforeCompile = (s) => {
      s.uniforms.uFog = this.horizonFog; s.uniforms.uDay = U.uDay; s.uniforms.tGlow = { value: this.atlas.glow };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; attribute vec2 auv; varying float vY; varying vec3 vO; varying float vG; varying vec2 vT;').replace('#include <project_vertex>', '#include <project_vertex>\nvY=position.y; vO=(modelMatrix*vec4(position,1.)).xyz; vG=aMat.z; vT=auv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFog; uniform float uDay; uniform sampler2D tGlow; varying vec3 vO; varying float vY; varying float vG; varying vec2 vT;')
        .replace('#include <opaque_fragment>', 'outgoingLight=diffuseColor.rgb*(vG+.035)+texture2D(tGlow,vT).rgb*.5*step(vG,.001); vec3 on=normalize(cross(dFdx(vO),dFdy(vO))); if(on.z<0.) on=-on; float lum=dot(diffuseColor.rgb,vec3(.3,.6,.1)); vec3 dc=mix(vec3(mix(lum,.72,step(.001,vG)*.6)),diffuseColor.rgb,.25)*(.34+.62*max(dot(on,normalize(vec3(.36,.5,.7))),0.))*mix(1.,.62,step(vG,.001)); dc=min(dc,vec3(.95)); outgoingLight=mix(mix(uFog,outgoingLight,smoothstep(-6.,64.,vY)*.88),mix(uFog,dc,smoothstep(-20.,70.,vY)*.9),uDay);\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'horizon';
    const mk = (k: 'city' | 'petronas' | 'tower' | 'merdeka') => { g[k].setAttribute('auv', g[k].attributes.uv); const o = this.mesh(g[k], m); o.renderOrder = -5; this.horizon.add(o); return o; };
    this.land = { city: mk('city'), petronas: mk('petronas'), tower: mk('tower'), merdeka: mk('merdeka') };
    this.world.add(this.horizon); this.train = this.mesh(g.train); this.world.add(this.train);
  }
  private horizonFog = { value: new THREE.Color() };

  private compose() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.tier === 2 ? 4 : this.tier === 1 ? 2 : 0 });
    const old = this.fin?.uniforms;
    this.composer?.dispose(); this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.24, 0.55, 1.0); this.composer.addPass(this.bloom);
    this.fin = new ShaderPass(FinalShader); if (old) for (const k in old) if (k !== 'tDiffuse') this.fin.uniforms[k].value = old[k].value;
    this.composer.addPass(this.fin); this.resize();
  }
  resize() {
    const w = Math.max(1, this.box.clientWidth), h = Math.max(1, this.box.clientHeight); this.renderer.setPixelRatio(this.px); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.px); this.composer.setSize(w, h); this.camera.aspect = w / h;
    this.road.u.uRes.value.set(w * this.px, h * this.px); const k = this.tier === 2 ? 0.5 : 0.36; this.refl.setSize(Math.ceil(w * this.px * k), Math.ceil(h * this.px * k));
    this.road.u.uHasRefl.value = this.tier ? 1 : 0; this.fin.uniforms.uAspect.value = w / h;
  }
  /** Trades sharpness for smoothness, and stops as soon as that no longer helps (a phone capped at 30 fps, say). */
  adapt(ms: number) {
    if (this.frozen) return;
    this.frames++; this.msSum += Math.min(ms, 120); if (ms > 24) this.slowFrames++;
    if (this.frames < 90) return;
    const bad = this.slowFrames / this.frames, avg = this.msSum / this.frames; this.frames = this.slowFrames = this.msSum = 0;
    if (bad < 0.35) { this.lastAvg = 0; return; }
    if (this.lastAvg && avg > this.lastAvg * 0.9) { this.frozen = true; return; }
    this.lastAvg = avg;
    if (this.px > 1.2) { this.px = Math.max(1.1, this.px * 0.8); this.resize(); }
    else if (this.tier > 0) { this.tier--; if (!this.tier) { this.sun.castShadow = false; this.lastAvg = 0; } this.compose(); }
    else if (this.px > 0.7) { this.px *= 0.85; this.resize(); }
  }

  ghostColor(c: string) { (this.ghost.material as THREE.ShaderMaterial).uniforms.uC.value.set(c); }
  reset() {
    for (const m of this.live.values()) this.free(m); this.live.clear();
    for (const d of this.debris) this.free(d.mesh); this.debris = [];
    this.bitData.forEach((b) => { b.t = 0; });
  }
  private free(m: THREE.Mesh) { m.visible = false; m.rotation.set(0, 0, 0); this.pool.push(m); }
  private take(g: THREE.BufferGeometry) { let m = this.pool.pop(); if (!m) { m = this.mesh(g); this.world.add(m); } m.geometry = g; m.visible = true; return m; }

  burst(x: number, y: number, z: number, n: number, pow: number, spd: number, size = 0.07, cols: THREE.Color[] = PARTY.slice(1, 2), g = 18) {
    for (let i = 0; i < n; i++) { const n2 = this.bitI++ % this.bitData.length, b = this.bitData[n2]; this.bits.setColorAt(n2, cols[i % cols.length]); b.g = g; b.p.set(x, y, z); b.v.set((Math.random() - 0.5) * pow, Math.random() * pow * 0.7, -spd * (1.02 + Math.random() * 0.3)); b.s = size; b.t = 0.45 + Math.random() * 0.5; }
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }
  cookieBurst(k: number, x: number, y: number, z: number, spd: number) { this.burst(x, y, z, 34, 6, spd, 0.045, [new THREE.Color(COOKIES[k].base), new THREE.Color(COOKIES[k].chip), PARTY[1]]); }
  /** Confetti by day and night, fireworks once it is dark enough to see them. */
  party(cz: number) {
    for (let i = 0; i < 16; i++) { const n2 = this.bitI++ % this.bitData.length, b = this.bitData[n2]; this.bits.setColorAt(n2, PARTY[i % 6]); b.p.set((Math.random() - 0.5) * 7, 4.5 + Math.random() * 2.5, cz - 2.5 - Math.random() * 9); b.v.set((Math.random() - 0.5) * 2, -0.4, 0); b.t = 1.6 + Math.random(); b.s = 0.05; b.g = 1.4; }
    if (this.day < 0.5) { const x = (Math.random() - 0.5) * 34, y = 34 + Math.random() * 22, c = PARTY[Math.floor(Math.random() * 6)]; for (let i = 0; i < 46; i++) { const n2 = this.bitI++ % this.bitData.length, b = this.bitData[n2], a = Math.random() * 6.28, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u) * 17; this.bits.setColorAt(n2, c); b.p.set(x, y, cz - 85); b.v.set(Math.cos(a) * q, u * 17, Math.sin(a) * q); b.t = 1.1 + Math.random() * 0.6; b.s = 0.5; b.g = 7; } }
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }
  smash(o: Ob, spd: number, side: number) {
    const m = this.live.get(o.id); if (!m) return; this.live.delete(o.id);
    const big = SPEC[o.kind].len > 6; const k = big ? 0.6 : 1;
    this.debris.push({ mesh: m, t: 2.4, v: new THREE.Vector3((side || (Math.random() < 0.5 ? -1 : 1)) * (5 + Math.random() * 7) * k, (8 + Math.random() * 6) * k, -spd * 1.5), w: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 9).multiplyScalar(k) });
    this.burst(o.lane * LANE, 1, m.position.z - 1, 26, 13, spd);
  }

  /** `d` is street position; `sim` is null on the title screen. */
  update(dt: number, t: number, d: number, sim: Sim | null, cam: { x: number; y: number; roll: number; pitch: number; yaw: number; fov: number }, spd: number, bendK: number, ghost: { d: number; lane: number } | null) {
    const cz = -d; U.uCamZ.value = cz; U.uTime.value = t % 1000;
    this.camera.position.set(cam.x, cam.y, cz); this.camera.rotation.set(cam.pitch, cam.yaw, cam.roll, 'YXZ');
    if (Math.abs(this.camera.fov - cam.fov) > 0.01) this.camera.fov = cam.fov; this.camera.updateProjectionMatrix();
    const s = Math.sin(d * 0.0042) + 0.6 * Math.sin(d * 0.0097 + 1.3);
    U.uBend.value.set(s * 0.00085 * bendK, (Math.sin(d * 0.0061 + 2) * 0.6 - 0.35) * 0.00032 * bendK);

    this.day += Math.max(-dt / 1.3, Math.min(dt / 1.3, this.dayGoal - this.day)); const dy = THREE.MathUtils.smoothstep(this.day, 0, 1); U.uDay.value = dy; this.fin.uniforms.uDay.value = dy;
    const dusk = 4 * dy * (1 - dy);
    // district mood
    const i = districtAt(d), A = DISTRICTS[i], N = DISTRICTS[Math.min(i + 1, DISTRICTS.length - 1)], DA = A.day, DN = N.day;
    const k = THREE.MathUtils.smoothstep(d % DISTRICT_LEN, DISTRICT_LEN - 95, DISTRICT_LEN - 5), L = THREE.MathUtils.lerp;
    type Cr = THREE.ColorRepresentation;
    const mix = (out: THREE.Color, a: Cr, b: Cr) => out.set(a).lerp(this.col.set(b), k);
    const mixD = (out: THREE.Color, a: Cr, b: Cr, da: Cr, db: Cr) => mix(out, a, b).lerp(this.tmp.set(da).lerp(this.col.set(db), k), dy);
    const fog = this.scene.fog as THREE.FogExp2; mixD(fog.color, A.fog, N.fog, DA.fog, DN.fog).lerp(this.col.set('#e08a5a'), dusk * 0.5); fog.density = L(L(A.dens, N.dens, k), L(DA.dens, DN.dens, k), dy);
    mix(U.uNeonA.value, A.neonA, N.neonA); mix(U.uNeonB.value, A.neonB, N.neonB); mix(U.uLamp.value, A.lamp, N.lamp).lerp(this.col.set('#fff'), 0.22);
    U.uWet.value = L(L(A.wet, N.wet, k), L(DA.wet, DN.wet, k), dy); U.uRain.value = L(A.rain, N.rain, k);
    const su = this.sky.u; mixD(su.uTop.value, A.sky[0], N.sky[0], DA.sky[0], DN.sky[0]); mixD(su.uHaze.value, A.sky[1], N.sky[1], DA.sky[1], DN.sky[1]).lerp(this.col.set('#ff9a50'), dusk * 0.6); su.uOver.value = L(DA.over, DN.over, k);
    su.uFog.value.copy(fog.color); this.horizonFog.value.copy(fog.color); this.road.u.uFog.value.copy(fog.color); this.road.u.uDens.value = fog.density;
    this.hemi.color.copy(su.uHaze.value).lerp(this.col.set('#a0b0e0'), 0.5).lerp(this.tmp.set(DA.amb).lerp(this.col.set(DN.amb), k), dy); this.hemi.groundColor.set('#40302a').lerp(this.col.set('#a39382'), dy);
    mix(this.sun.color, DA.sun, DN.sun).lerp(this.col.set('#ff8a40'), dusk * 0.6); this.sun.intensity = L(DA.sunI, DN.sunI, k) * dy; const ambI = L(DA.ambI, DN.ambI, k);
    this.road.u.uSun.value.copy(this.sun.color).multiplyScalar((this.sun.intensity * SUN.y) / Math.PI); this.road.u.uAmb.value.copy(this.hemi.color).multiplyScalar((ambI * dy) / Math.PI);
    this.scene.environment = this.envs[dy > 0.5 ? 1 : 0]; this.scene.environmentIntensity = dy > 0.5 ? 0.45 : 0.4;
    this.bloom.strength = L(0.24, 0.1, dy); this.bloom.threshold = L(1, 1.25, dy);
    if (dy > 0.01 && this.sun.castShadow) { // follow the runner, locked to whole shadow texels so edges don't crawl
      const tx = 92 / this.sun.shadow.mapSize.x; m4.lookAt(SUN, zeroV, up); q.setFromRotationMatrix(m4); v3.set(0, 0, cz - 34).applyQuaternion(q.clone().invert()); v3.x = Math.round(v3.x / tx) * tx; v3.y = Math.round(v3.y / tx) * tx; v3.applyQuaternion(q);
      this.sun.target.position.copy(v3); this.sun.position.copy(v3).addScaledVector(SUN, 95);
    }
    this.nextBolt -= dt * U.uRain.value; if (this.nextBolt < 0) { this.bolt = 1; this.nextBolt = 4 + Math.random() * 7; this.onThunder(); }
    this.bolt = Math.max(0, this.bolt - dt * 2.6); const fl = this.bolt * (Math.sin(t * 60) > -0.2 ? 1 : 0.3); su.uBolt.value = fl; this.hemi.intensity = L(0.3, ambI, dy) + fl * 3;
    this.rain.mesh.visible = U.uRain.value > 0.01; this.rain.u.uSpd.value = spd;

    this.sky.mesh.position.set(cam.x, 0, cz); this.horizon.position.set(cam.x * 0.9, -4, cz);
    const place = (o: THREE.Mesh, deg: number, D: number, sc: number) => { const a = deg * 0.01745 + s * 0.09 * bendK; o.position.set(Math.sin(a) * D, 0, -Math.cos(a) * D); o.scale.setScalar(sc); o.rotation.y = -a; };
    const near = (L(A.near, N.near, k) + 0.55 * THREE.MathUtils.smoothstep(d, FINISH - 500, FINISH)) * (1 + 0.12 * ((d % DISTRICT_LEN) / DISTRICT_LEN) * (1 - k));
    place(this.land.petronas, L(A.petronas, N.petronas, k), 400, near); place(this.land.tower, L(A.tower, N.tower, k), 430, 1.05); place(this.land.merdeka, L(A.merdeka, N.merdeka, k), 460, 0.95); this.land.city.rotation.y = -s * 0.09 * bendK; su.uYaw.value = s * 0.05;

    const first = Math.floor(d / CHUNK) - (d > 0 ? 0 : 1);
    this.slots.forEach((m, j) => { const n = first + j; const id = n * CHUNK >= FINISH + 10 ? 'pk' : DISTRICTS[districtAt(n * CHUNK)].id; const vv = ((n * 7 + Math.floor(n / 3)) % VARIANTS + VARIANTS) % VARIANTS; const g = this.chunk(id, vv, j > 3 || id === 'pk'); m.castShadow = j < 4; if (m.geometry !== g) m.geometry = g; m.position.z = -n * CHUNK; });
    const inBB = d < DISTRICT_LEN; this.train.visible = inBB; const tz = ((t * 17) % 420) - 60; this.train.position.set(6.3, 9.95, cz - 200 + tz);

    this.road.mesh.position.z = Math.round((cz + 8) / 2) * 2;
    this.blobN = 0;
    if (sim) this.actors(t, d, sim); else for (const m of [...this.eggs, ...this.powers.values()]) m.visible = false;
    this.finish.visible = d > FINISH - 260;
    for (const o of this.joggers) { o.d += o.v * dt; if (o.d < d - 4 || o.d > d + 190) { o.d = d + 70 + Math.random() * 110; o.x = -o.x; } o.mesh.visible = o.d < FINISH - 32; o.mesh.position.set(o.x, 0, -o.d); o.mesh.geometry = this.strides[o.set][Math.floor((o.d / 2.3 + o.ph) * FRAMES) % FRAMES]; this.blob(o.x, o.d, 0.9, 0.9); }
    this.ghost.visible = !!ghost && ghost.d > d + 1.2 && ghost.d < d + 170;
    if (ghost && this.ghost.visible) { this.ghost.position.set(ghost.lane * LANE, 0, -ghost.d); this.ghost.geometry = this.strides[0][Math.floor((ghost.d / 3.4) * FRAMES) % FRAMES]; }
    this.blobs.count = this.blobN; this.blobs.instanceMatrix.needsUpdate = true;

    for (const b of this.debris) { b.t -= dt; b.v.y -= 24 * dt; b.mesh.position.addScaledVector(b.v, dt); b.mesh.rotation.x += b.w.x * dt; b.mesh.rotation.y += b.w.y * dt; b.mesh.rotation.z += b.w.z * dt; if (b.mesh.position.y < 0) { b.mesh.position.y = 0; b.v.y *= -0.35; b.v.x *= 0.7; } if (b.t < 0) this.free(b.mesh); }
    this.debris = this.debris.filter((b) => b.t > 0);
    this.bitData.forEach((b, n) => { if (b.t <= 0) { this.bits.setMatrixAt(n, zero); return; } b.t -= dt; b.v.y -= b.g * dt; b.p.addScaledVector(b.v, dt); const z = b.s * Math.min(1, b.t * 3), flat = b.g < 2 ? 0.25 : 1; this.bits.setMatrixAt(n, m4.compose(b.p, q.setFromEuler(eu.set(b.t * 9, b.t * 7, 0)), v3.set(z, z * flat, z))); }); this.bits.instanceMatrix.needsUpdate = true;
  }
  private blobN = 0;
  /** Soft contact shadow, so nothing floats. */
  private blob(x: number, d: number, w: number, l: number) { if (this.blobN < 60) this.blobs.setMatrixAt(this.blobN++, m4.makeScale(w, 1, l).setPosition(x, 0.015, -d)); }
  private actors(t: number, d: number, sim: Sim) {
    const c = sim.course, seen = new Set<number>();
    for (const o of c.obs) {
      if (o.d > d + 235) break; if (o.smashed || o.d < d - 24) continue; seen.add(o.id);
      let m = this.live.get(o.id); if (!m) { const g = this.props[o.kind]; m = this.take(g[o.v % g.length]); m.rotation.set(0, 0, 0); this.live.set(o.id, m); }
      const od = obD(o, d), S = SPEC[o.kind]; m.position.set(o.lane * LANE, 0, -od); if (o.kind === 'bike') { m.rotation.z = Math.sin(t * 5 + o.id) * 0.05; }
      if (o.kind !== 'trench') this.blob(o.lane * LANE, od + S.len / 2, S.hw * 3, S.len * 1.35 + 0.5);
    }
    for (const [id, m] of this.live) if (!seen.has(id)) { this.live.delete(id); this.free(m); }
    this.eggs.forEach((m, i) => { const e = c.eggs[i]; m.visible = !!e && !e.taken && e.d > d - 2 && e.d < d + 170; if (m.visible) { m.position.set(e.lane * LANE, e.y + Math.sin(t * 2.6) * 0.07, -e.d); m.rotation.set(0.12, t * 2.2, 0.1); if (Math.random() < 0.12 && e.d < d + 60) this.burst(m.position.x + (Math.random() - 0.5), e.y + (Math.random() - 0.5), -e.d, 1, 0.8, 0, 0.035); } });
    for (const p of this.powers.values()) p.visible = false;
    for (const p of c.powers) { if (p.taken || p.d < d - 1 || p.d > d + 170) continue; const m = this.powers.get(p.kind)!; m.visible = true; m.position.set(p.lane * LANE, 1.15 + Math.sin(t * 3) * 0.1, -p.d); m.rotation.y = Math.sin(t * 1.8) * 0.7; }
  }
  render() {
    this.renderer.info.reset();
    if (this.tier) {
      this.world.scale.y = -1; U.uMirror.value = -1; const rv = this.rain.mesh.visible, bv = this.body.root.visible; this.road.mesh.visible = this.body.root.visible = false; this.rain.mesh.visible = this.blobs.visible = false; if (this.tier < 2) for (let i = 5; i < this.slots.length; i++) this.slots[i].visible = false;
      this.renderer.setRenderTarget(this.refl); this.renderer.render(this.scene, this.camera); this.renderer.setRenderTarget(null);
      this.world.scale.y = 1; U.uMirror.value = 1; this.road.mesh.visible = true; this.body.root.visible = bv; this.rain.mesh.visible = rv; this.blobs.visible = true; for (const m of this.slots) m.visible = true;
    }
    if (this.day > 0.01 && this.sun.castShadow) this.renderer.shadowMap.needsUpdate = true;
    this.composer.render();
  }
  stats() { const r = this.renderer.info.render; return { calls: r.calls, tris: r.triangles, tier: this.tier, px: this.px }; }
}
