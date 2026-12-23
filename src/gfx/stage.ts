import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Atlas } from './atlas';
import { Body } from './body';
import { Builder } from './builder';
import { CHUNK, DISTRICTS, DISTRICT_LEN, buildChunk, buildSkyline, districtAt } from './city';
import { FinalShader, makeRain, makeRoad, makeSky } from './env';
import { cookieGeo, powerGeo, propGeos } from './props';
import { U, cityMaterial } from './shade';
import { LANE, SPEC, obD, type Ob, type PowerKind } from '../sim/course';
import type { Sim } from '../sim/sim';

const AHEAD = 7, VARIANTS = 3;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const zero = new THREE.Matrix4().makeScale(0, 0, 0);
interface Debris { mesh: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3; t: number }
export interface Marker { d: number; label: string; color: string }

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
  private cookies: THREE.InstancedMesh; private bits: THREE.InstancedMesh; private bitData: { p: THREE.Vector3; v: THREE.Vector3; t: number; s: number }[] = []; private bitI = 0;
  private powers = new Map<string, THREE.Mesh>(); private debris: Debris[] = []; private marks: THREE.Mesh[] = [];
  private land!: Record<'petronas' | 'tower' | 'merdeka' | 'city', THREE.Mesh>; private train!: THREE.Mesh;
  private hemi = new THREE.HemisphereLight('#8090c0', '#40302a', 0.35); private col = new THREE.Color();
  private bolt = 0; private nextBolt = 3; private px = 1; private slowFrames = 0; private frames = 0;
  onThunder = () => {};

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false; this.renderer.toneMapping = THREE.NoToneMapping;
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.tier = mobile ? 1 : 2;
    const forced = new URLSearchParams(location.search).get('q'); if (forced) this.tier = Math.max(0, Math.min(2, Number(forced))) as 0 | 1 | 2;
    this.atlas = new Atlas(mobile || this.renderer.capabilities.maxTextureSize < 4096 ? 0.5 : 1, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.mat = cityMaterial(new THREE.MeshStandardMaterial({ map: this.atlas.map, emissiveMap: this.atlas.glow, emissive: '#fff', emissiveIntensity: 0.62, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.4 }));
    this.scene.environment = this.makeEnv(); this.scene.fog = new THREE.FogExp2('#000', 0.008);
    this.scene.add(this.world, this.camera, this.hemi);
    this.props = propGeos(this.atlas.r);
    this.cookies = new THREE.InstancedMesh(cookieGeo(this.atlas.r), this.mat, 110); this.cookies.frustumCulled = false; this.cookies.renderOrder = 1; this.world.add(this.cookies);
    const bg = new Builder(this.atlas.r.blank); bg.box(0, -0.5, 0, 1, 1, 1, { c: '#ffc070', g: 2.6 });
    this.bits = new THREE.InstancedMesh(bg.build(), this.mat, 220); this.bits.frustumCulled = false; this.world.add(this.bits);
    for (let i = 0; i < 220; i++) { this.bitData.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 0, s: 0 }); this.bits.setMatrixAt(i, zero); }
    for (const k of ['magnet', 'teh', 'helmet']) { const m = this.mesh(powerGeo(k, this.atlas.r)); m.visible = false; this.powers.set(k, m); this.world.add(m); }
    for (let i = 0; i < AHEAD + 1; i++) { const m = this.mesh(this.chunk('bb', 0)); this.slots.push(m); this.world.add(m); }
    this.buildHorizon();
    this.road = makeRoad(this.refl.texture); this.world.add(this.road.mesh);
    this.sky = makeSky(); this.world.add(this.sky.mesh);
    this.rain = makeRain(mobile ? 900 : 1700); this.scene.add(this.rain.mesh);
    this.body = new Body(this.atlas.r.blank, this.mat); this.camera.add(this.body.root);
    this.px = Math.min(devicePixelRatio, mobile ? 1.6 : 1.75);
    this.compose(); addEventListener('resize', () => this.resize());
  }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material = this.mat) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; }

  /** Blocks are built on demand, a few per district, then reused for the whole run. */
  private chunk(kind: string, v: number) {
    const k = kind + v; let g = this.chunks.get(k); if (!g) this.chunks.set(k, (g = buildChunk(kind, v, this.atlas.r))); return g;
  }
  /** Prebuild every block so nothing hitches mid-run. Yields between blocks for the loading bar. */
  async warm(progress: (p: number) => void) {
    const all = DISTRICTS.flatMap((d) => Array.from({ length: VARIANTS }, (_, v) => [d.id, v] as const));
    for (let i = 0; i < all.length; i++) { this.chunk(...all[i]); progress((i + 1) / all.length); await new Promise((r) => setTimeout(r)); }
  }
  private makeEnv() {
    const s = new THREE.Scene(), g = new THREE.BoxGeometry();
    const add = (c: string, i: number, x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
    add('#141428', 1, 0, 0, 0, 40, 40, 40); add('#0a0a0c', 1, 0, -6, 0, 38, 1, 38);
    for (let i = 0; i < 7; i++) { add(i % 2 ? '#ff3a8c' : '#3a9aff', 5, -12, 2 + (i % 3) * 2, -15 + i * 5, 0.5, 3, 2.6); add(i % 2 ? '#ffa04a' : '#ff5a3a', 5, 12, 1 + (i % 3) * 2, -15 + i * 5, 0.5, 3, 2.6); add('#ffd8a0', 14, i % 2 ? 4 : -4, 9, -15 + i * 5, 1.4, 0.2, 0.7); }
    const p = new THREE.PMREMGenerator(this.renderer), t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
  }
  private buildHorizon() {
    const g = buildSkyline(this.atlas.r);
    const m = cityMaterial(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), false);
    // the horizon has its own light: glow level in aMat.z, haze rising from the ground
    m.onBeforeCompile = (s) => {
      s.uniforms.uFog = this.horizonFog; s.uniforms.tGlow = { value: this.atlas.glow };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; attribute vec2 auv; varying float vY; varying float vG; varying vec2 vT;').replace('#include <project_vertex>', '#include <project_vertex>\nvY=position.y; vG=aMat.z; vT=auv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFog; uniform sampler2D tGlow; varying float vY; varying float vG; varying vec2 vT;')
        .replace('#include <opaque_fragment>', 'outgoingLight=diffuseColor.rgb*(vG+.035)+texture2D(tGlow,vT).rgb*.5*step(vG,.001); outgoingLight=mix(uFog,outgoingLight,smoothstep(-6.,64.,vY)*.88);\n#include <opaque_fragment>');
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
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.px); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.px); this.composer.setSize(w, h); this.camera.aspect = w / h;
    this.road.u.uRes.value.set(w * this.px, h * this.px); const k = this.tier === 2 ? 0.5 : 0.36; this.refl.setSize(Math.ceil(w * this.px * k), Math.ceil(h * this.px * k));
    this.road.u.uHasRefl.value = this.tier ? 1 : 0; this.fin.uniforms.uAspect.value = w / h;
  }
  /** Trades sharpness for smoothness when a device can't keep up. */
  adapt(ms: number) {
    this.frames++; if (ms > 23) this.slowFrames++;
    if (this.frames < 100) return;
    const bad = this.slowFrames / this.frames; this.frames = this.slowFrames = 0;
    if (bad < 0.35) return;
    if (this.px > 1.01) { this.px = Math.max(1, this.px * 0.78); this.resize(); }
    else if (this.tier > 0) { this.tier--; this.compose(); }
    else if (this.px > 0.6) { this.px *= 0.85; this.resize(); }
  }

  reset() {
    for (const m of this.live.values()) this.free(m); this.live.clear();
    for (const d of this.debris) this.free(d.mesh); this.debris = [];
    this.bitData.forEach((b) => { b.t = 0; });
  }
  private free(m: THREE.Mesh) { m.visible = false; m.rotation.set(0, 0, 0); this.pool.push(m); }
  private take(g: THREE.BufferGeometry) { let m = this.pool.pop(); if (!m) { m = this.mesh(g); this.world.add(m); } m.geometry = g; m.visible = true; return m; }

  setMarkers(list: Marker[]) {
    for (const m of this.marks) { this.world.remove(m); m.geometry.dispose(); const k = m.material as THREE.MeshBasicMaterial; k.map?.dispose(); k.dispose(); }
    this.marks = list.map((o) => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!;
      g.strokeStyle = o.color; g.lineWidth = 14; g.shadowColor = o.color; g.shadowBlur = 40; g.strokeRect(40, 40, 944, 600);
      g.font = 'italic 800 120px "Barlow Condensed"'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(o.label.toUpperCase(), 512, 175, 860); g.font = 'italic 700 74px "Barlow Condensed"'; g.fillStyle = o.color; g.fillText(`${Math.floor(o.d)} M`, 512, 262);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const m = this.mesh(new THREE.PlaneGeometry(8.4, 4.6), cityMaterial(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: new THREE.Color(2, 2, 2), blending: THREE.AdditiveBlending }), false));
      m.position.set(0, 2.3, -o.d); m.renderOrder = 3; this.world.add(m); return m;
    });
  }

  burst(x: number, y: number, z: number, n: number, pow: number, spd: number, size = 0.07) {
    for (let i = 0; i < n; i++) { const b = this.bitData[this.bitI++ % this.bitData.length]; b.p.set(x, y, z); b.v.set((Math.random() - 0.5) * pow, Math.random() * pow * 0.7, -spd * (1.02 + Math.random() * 0.3)); b.s = size; b.t = 0.45 + Math.random() * 0.5; }
  }
  smash(o: Ob, spd: number, side: number) {
    const m = this.live.get(o.id); if (!m) return; this.live.delete(o.id);
    const big = SPEC[o.kind].len > 6; const k = big ? 0.6 : 1;
    this.debris.push({ mesh: m, t: 2.4, v: new THREE.Vector3((side || (Math.random() < 0.5 ? -1 : 1)) * (5 + Math.random() * 7) * k, (8 + Math.random() * 6) * k, -spd * 1.5), w: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 9).multiplyScalar(k) });
    this.burst(o.lane * LANE, 1, m.position.z - 1, 26, 13, spd);
  }

  /** `d` is street position; `sim` is null on the title screen. */
  update(dt: number, t: number, d: number, sim: Sim | null, cam: { x: number; y: number; roll: number; pitch: number; yaw: number; fov: number }, spd: number, bendK: number) {
    const cz = -d; U.uCamZ.value = cz; U.uTime.value = t % 1000;
    this.camera.position.set(cam.x, cam.y, cz); this.camera.rotation.set(cam.pitch, cam.yaw, cam.roll, 'YXZ');
    if (Math.abs(this.camera.fov - cam.fov) > 0.01) this.camera.fov = cam.fov; this.camera.updateProjectionMatrix();
    const s = Math.sin(d * 0.0042) + 0.6 * Math.sin(d * 0.0097 + 1.3);
    U.uBend.value.set(s * 0.00085 * bendK, (Math.sin(d * 0.0061 + 2) * 0.6 - 0.35) * 0.00032 * bendK);

    // district mood
    const i = districtAt(d), A = DISTRICTS[i], N = DISTRICTS[(i + 1) % DISTRICTS.length];
    const k = THREE.MathUtils.smoothstep(d % DISTRICT_LEN, DISTRICT_LEN - 130, DISTRICT_LEN - 5), L = THREE.MathUtils.lerp;
    const mix = (out: THREE.Color, a: THREE.ColorRepresentation, b: THREE.ColorRepresentation) => out.set(a).lerp(this.col.set(b), k);
    const fog = this.scene.fog as THREE.FogExp2; mix(fog.color, A.fog, N.fog); fog.density = L(A.dens, N.dens, k);
    mix(U.uNeonA.value, A.neonA, N.neonA); mix(U.uNeonB.value, A.neonB, N.neonB); mix(U.uLamp.value, A.lamp, N.lamp);
    U.uWet.value = L(A.wet, N.wet, k); U.uRain.value = L(A.rain, N.rain, k);
    const su = this.sky.u; mix(su.uTop.value, A.sky[0], N.sky[0]); mix(su.uHaze.value, A.sky[1], N.sky[1]); su.uFog.value.copy(fog.color); this.horizonFog.value.copy(fog.color); this.road.u.uFog.value.copy(fog.color); this.road.u.uDens.value = fog.density;
    this.hemi.color.copy(su.uHaze.value).lerp(this.col.set('#a0b0e0'), 0.5);
    this.nextBolt -= dt * U.uRain.value; if (this.nextBolt < 0) { this.bolt = 1; this.nextBolt = 4 + Math.random() * 7; this.onThunder(); }
    this.bolt = Math.max(0, this.bolt - dt * 2.6); const fl = this.bolt * (Math.sin(t * 60) > -0.2 ? 1 : 0.3); su.uBolt.value = fl; this.hemi.intensity = 0.3 + fl * 3;
    this.rain.mesh.visible = U.uRain.value > 0.01; this.rain.u.uSpd.value = spd;

    this.sky.mesh.position.set(cam.x, 0, cz); this.horizon.position.set(cam.x * 0.9, -4, cz);
    const place = (o: THREE.Mesh, deg: number, D: number, sc: number) => { const a = deg * 0.01745 + s * 0.09 * bendK; o.position.set(Math.sin(a) * D, 0, -Math.cos(a) * D); o.scale.setScalar(sc); o.rotation.y = -a; };
    const near = L(A.near, N.near, k) * (1 + 0.12 * ((d % DISTRICT_LEN) / DISTRICT_LEN) * (1 - k));
    place(this.land.petronas, L(A.petronas, N.petronas, k), 400, near); place(this.land.tower, L(A.tower, N.tower, k), 430, 1.05); place(this.land.merdeka, L(A.merdeka, N.merdeka, k), 460, 0.95); this.land.city.rotation.y = -s * 0.09 * bendK; su.uYaw.value = s * 0.05;

    const first = Math.floor(d / CHUNK) - (d > 0 ? 0 : 1);
    this.slots.forEach((m, j) => { const n = first + j; const id = DISTRICTS[districtAt(n * CHUNK)].id; const vv = ((n * 7 + Math.floor(n / 3)) % VARIANTS + VARIANTS) % VARIANTS; const g = this.chunk(id, vv); if (m.geometry !== g) m.geometry = g; m.position.z = -n * CHUNK; });
    const inBB = i === 0; this.train.visible = inBB; const tz = ((t * 17) % 420) - 60; this.train.position.set(6.3, 9.95, cz - 200 + tz);

    this.road.mesh.position.z = Math.round((cz + 8) / 2) * 2;
    if (sim) this.actors(dt, t, d, sim); else { this.cookies.count = 0; for (const p of this.powers.values()) p.visible = false; }
    for (const m of this.marks) m.visible = !!sim && m.position.z < cz + 1 && m.position.z > cz - 200;

    for (const b of this.debris) { b.t -= dt; b.v.y -= 24 * dt; b.mesh.position.addScaledVector(b.v, dt); b.mesh.rotation.x += b.w.x * dt; b.mesh.rotation.y += b.w.y * dt; b.mesh.rotation.z += b.w.z * dt; if (b.mesh.position.y < 0) { b.mesh.position.y = 0; b.v.y *= -0.35; b.v.x *= 0.7; } if (b.t < 0) this.free(b.mesh); }
    this.debris = this.debris.filter((b) => b.t > 0);
    this.bitData.forEach((b, n) => { if (b.t <= 0) { this.bits.setMatrixAt(n, zero); return; } b.t -= dt; b.v.y -= 18 * dt; b.p.addScaledVector(b.v, dt); const z = b.s * Math.min(1, b.t * 3); this.bits.setMatrixAt(n, m4.compose(b.p, q.setFromEuler(eu.set(b.t * 9, b.t * 7, 0)), v3.set(z, z, z))); }); this.bits.instanceMatrix.needsUpdate = true;
  }
  private actors(dt: number, t: number, d: number, sim: Sim) {
    void dt; const c = sim.course, seen = new Set<number>();
    for (const o of c.obs) {
      if (o.d > d + 235) break; if (o.smashed) continue; seen.add(o.id);
      let m = this.live.get(o.id); if (!m) { const g = this.props[o.kind]; m = this.take(g[o.v % g.length]); m.rotation.set(0, 0, 0); this.live.set(o.id, m); }
      m.position.set(o.lane * LANE, 0, -obD(o, d)); if (o.kind === 'bike') { m.rotation.z = Math.sin(t * 5 + o.id) * 0.05; }
    }
    for (const [id, m] of this.live) if (!seen.has(id)) { this.live.delete(id); this.free(m); }
    let n = 0;
    for (const k of c.cookies) { if (n >= 110 || k.d > d + 170) break; if (k.taken || k.d < d - 2) continue; this.cookies.setMatrixAt(n++, m4.compose(v3.set(k.x, k.y + Math.sin(t * 3 + k.d) * 0.06, -k.d), q.setFromEuler(eu.set(0.15, t * 2.6 + k.d * 0.35, 0)), one)); }
    this.cookies.count = n; this.cookies.instanceMatrix.needsUpdate = true;
    for (const p of this.powers.values()) p.visible = false;
    for (const p of c.powers) { if (p.taken || p.d < d - 1 || p.d > d + 170) continue; const m = this.powers.get(p.kind as PowerKind)!; m.visible = true; m.position.set(p.lane * LANE, 1.15 + Math.sin(t * 3) * 0.1, -p.d); m.rotation.y = Math.sin(t * 1.8) * 0.7; }
  }
  render() {
    this.renderer.info.reset();
    if (this.tier) {
      this.world.scale.y = -1; U.uMirror.value = -1; this.road.mesh.visible = false; this.body.root.visible = false; const rv = this.rain.mesh.visible; this.rain.mesh.visible = false;
      this.renderer.setRenderTarget(this.refl); this.renderer.render(this.scene, this.camera); this.renderer.setRenderTarget(null);
      this.world.scale.y = 1; U.uMirror.value = 1; this.road.mesh.visible = true; this.body.root.visible = true; this.rain.mesh.visible = rv;
    }
    this.composer.render();
  }
  stats() { const r = this.renderer.info.render; return { calls: r.calls, tris: r.triangles, tier: this.tier, px: this.px }; }
}
