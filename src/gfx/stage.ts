import type {Race} from '../online/race';
import {COLOURS} from '../online/types';
import { QualityControl, pixelRatio, type Tier } from '../performance';
import { strikeX } from './runnerRig';
import { roadGrade } from './grade';
import { pullPoint } from './runnerEffects';
import { Streets } from './stream';
import { legalLane, verge } from '../sim/dbkl';
import { FORECOURT } from './dbkl';
import { districtMix } from './district';
import type { loadArt } from './art';
import * as THREE from 'three';
import { Atlas } from './atlas';
import { Builder } from './builder';
import { CHUNK, MOODS, buildFinish, buildSkyline, buildStreetSign } from './city';
import { STRIDES as FRAMES, VISIBLE } from './section';
import { makeRain, makeRoad, makeSky } from './env';
import { Post } from './post';
import { loadCaptures, type loadScenery, reliefFrom, type Captures } from './surfaces';
import type { Motion } from './runner';
import { SpriteRunner } from './spriteRunner';
import { chipGeo, cookieGeo, cookiePointer, powerGeo, propGeos } from './props';
import { ARC, ARCS, BEND, U, cityMaterial } from './shade';
import { COOKIES } from '../cookies';
import { TIERS } from '../sim/collection';
import { SHOPS } from '../sim/shop';
import { LANE, SPEC, obD, type MagneticPickup, type Ob } from '../sim/course';
import { FAR_SIGHTS, ROUTES, type Route } from '../sim/route';
import { PULL_TRAIL, pullFraction, type Sim } from '../sim/sim';
import type { Look } from '../runners';

const NEAR = 0.25, FAR = 1400;

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3();
const zeroV = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
interface Debris { mesh: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3; t: number }
// The 92 m shadow camera follows a point 34 m ahead. Leave margin for
// bends and tall props, but exclude distant traffic from the depth pass.
const SHADOW_AHEAD=110;
function upload(a:THREE.BufferAttribute,count:number) {
  if(!count)return;
  a.clearUpdateRanges();
  a.addUpdateRange(0,count*a.itemSize);
  a.needsUpdate=true;
}
const SUN = new THREE.Vector3(0.36, 0.86, 0.5).normalize();
const PARTY = ['#ff2a86', '#ffb531', '#40e0ff', '#7dff9a', '#ffffff', '#a06bff'].map((c) => new THREE.Color(c));
const GRAVEL = ['#33283a','#835746','#4d4459','#c8996d'].map(col=>new THREE.Color(col).multiplyScalar(.57));
const GOLD = [new THREE.Color('#ffd24a'), new THREE.Color('#fff3c0')], DUST = [new THREE.Color('#d9c6a0').multiplyScalar(0.36)], SPRAY = [new THREE.Color('#bcd6ea').multiplyScalar(0.34)];
interface Jogger { mesh: THREE.Mesh; d: number; x: number; v: number; set: number; ph: number }

export class Stage {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(60, 1, NEAR, FAR);
  private pointer: THREE.Mesh;
  tier: 0 | 1 | 2;
  runner: SpriteRunner;
  private post = new Post(NEAR, FAR); /** Screen effects the game drives. */ fin = { uniforms: this.post.uniforms };
  /** Real seconds since the last frame, so motion blur looks the same at any frame rate. 0 switches it off. */ step = 0;
  private env: Captures | null = null; private lastEye = new THREE.Vector3(); private light = new THREE.Vector3(); private tick = 0; private cutting = true;
  private scene = new THREE.Scene(); private world = new THREE.Group(); private horizon = new THREE.Group();
  private atlas: Atlas; private mat: THREE.MeshStandardMaterial;
  private streets:Streets; private crowd:Promise<THREE.BufferGeometry[][]>;
  get chunks() {return this.streets.chunks;}
  private slots: THREE.Mesh[] = [];
  private road!: ReturnType<typeof makeRoad>; private sky!: ReturnType<typeof makeSky>; private rain!: ReturnType<typeof makeRain>;
  private refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private props: ReturnType<typeof propGeos>; private live = new Map<number, THREE.Mesh>(); private pool: THREE.Mesh[] = [];
  private eggs: THREE.Mesh[]; private bits: THREE.InstancedMesh; private bitData: { p: THREE.Vector3; v: THREE.Vector3; t: number; s: number; g: number; color: THREE.Color }[] = []; private bitI = 0; private activeBits=0;
  private powers = new Map<string, THREE.Mesh>(); private debris: Debris[] = []; private strides: THREE.BufferGeometry[][] = []; private joggers: Jogger[] = []; private ghost!: THREE.Mesh; private finish: THREE.Mesh;
  private courts:Record<'3'|'5',THREE.BufferGeometry>;
  private fronts:Record<string,THREE.Mesh>; private blobs: THREE.InstancedMesh; private chips: THREE.InstancedMesh; private chipI = 0;
  private obstacleStart=0;
  private seen=new Set<number>();
  private viewDirty=true;
  private sun = new THREE.DirectionalLight('#fff', 0); day = 0; dayGoal = 0;
  private land!: Record<'petronas' | 'tower' | 'merdeka' | 'city', THREE.Mesh>; private train!: THREE.Mesh;
  private hemi = new THREE.HemisphereLight('#c8d8ff', '#40302a', 0); private col = new THREE.Color(); private tmp = new THREE.Color();
  private bolt = 0; private nextBolt = 3; private px = 1;
  private readonly mobile=matchMedia('(pointer: coarse)').matches;
  readonly quality:QualityControl;
  private route: Route = ROUTES[3]; private signs = new Map<string, THREE.BufferGeometry>(); private sign!: THREE.Mesh;
  onThunder = () => {};

  constructor(canvas: HTMLCanvasElement, private box: HTMLElement, art: Awaited<ReturnType<typeof loadArt>>) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false; this.renderer.toneMapping = THREE.NoToneMapping;
    const mobile=this.mobile;
    this.tier = mobile ? 1 : 2;
    const forced=new URLSearchParams(location.search).get('q');
    const fixed=forced==='0'||forced==='1'||forced==='2';
    if(fixed)this.tier=Number(forced) as Tier;
    this.quality=new QualityControl(this.tier,Math.min(devicePixelRatio,mobile?1.3:1.6),fixed);
    this.atlas = new Atlas(mobile || this.renderer.capabilities.maxTextureSize < 4096 ? 0.5 : 1, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()), art);
    this.streets=new Streets(this.atlas.r);
    this.crowd=this.streets.crowd();
    this.mat = cityMaterial(new THREE.MeshStandardMaterial({ map: this.atlas.map, emissiveMap: this.atlas.glow, emissive: '#fff', emissiveIntensity: 0.62, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.5, fog: false }));
    U.tRelief.value = reliefFrom(this.renderer, this.atlas.map); U.tRefl.value = this.refl.texture; U.uSunDir.value.copy(SUN);
    this.scene.add(this.world, this.camera, this.hemi, this.sun, this.sun.target);
    this.renderer.shadowMap.enabled = this.tier > 0; this.renderer.shadowMap.autoUpdate = false; this.sun.castShadow = this.tier > 0;
    const sc = this.sun.shadow, k = this.tier === 2 ? 2048 : 1536; sc.mapSize.set(k, k); sc.bias = -0.0006; sc.normalBias = 0.05; Object.assign(sc.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 190 });
    this.props = propGeos(this.atlas.r);
    this.eggs = this.atlas.tray.map((_, k) => { const m = this.mesh(cookieGeo(this.atlas.r, k)); m.visible = false; this.world.add(m); return m; });
    this.pointer = this.mesh(cookiePointer(this.atlas.r));
    this.pointer.visible = this.pointer.castShadow = this.pointer.receiveShadow = false;
    this.world.add(this.pointer);
    const bg = new Builder(this.atlas.r.blank); bg.box(0, -0.5, 0, 1, 1, 1, { c: '#fff', g: 2.4 });
    this.bits = new THREE.InstancedMesh(bg.build(), this.mat, 320); this.bits.frustumCulled = false; this.world.add(this.bits);
    for (let i = 0; i < 320; i++) { this.bitData.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 0, s: 0, g: 18, color: PARTY[4] }); this.bits.setColorAt(i, PARTY[4]); }
    this.chips = new THREE.InstancedMesh(chipGeo(this.atlas.r), this.mat, 150); this.chips.frustumCulled = false; this.chips.count = 0; this.world.add(this.chips);
    for (const k of ['teh', 'helmet', 'magnet']) { const m = this.mesh(powerGeo(k, this.atlas.r)); m.visible = false; this.powers.set(k, m); this.world.add(m); }
    const empty=new THREE.BufferGeometry();
    for (let i = 0; i < VISIBLE; i++) { const m = this.mesh(empty); this.slots.push(m); this.world.add(m); }
    this.courts={3:buildFinish(this.atlas.r,'3'),5:buildFinish(this.atlas.r,'5')};
    this.finish=this.mesh(this.courts[3]); this.world.add(this.finish);
    // A dedicated, full resolution illustration avoids downsampling the
    // lettering on the mobile city atlas. It bends with the actual road.
    const facade=(source:HTMLImageElement)=>{
      const map=new THREE.Texture(source);
      map.colorSpace=THREE.SRGBColorSpace;map.needsUpdate=true;
      const m=cityMaterial(new THREE.MeshBasicMaterial({map,alphaTest:.48,fog:false}),'flat');
      const w=10.14, h=w*source.naturalHeight/source.naturalWidth;
      const face=this.mesh(new THREE.PlaneGeometry(w,h),m);
      face.position.set(0,h/2-.04,-FORECOURT+.04);
      face.visible=false;
      this.finish.add(face);
      return face;
    };
    this.fronts=Object.fromEntries(Object.entries(art.shops).map(([id,img])=>[id,facade(img!)]));
    for (const k of ['rl', 'si', 'tu', 'tr', 'dw', 'am', 'fin'] as const) this.signs.set(k, buildStreetSign(this.atlas.r, k)); this.sign = this.mesh(this.signs.get('rl')!); this.world.add(this.sign);
    for (let i = 0; i < 4; i++) { const m = this.mesh(empty); this.world.add(m); this.joggers.push({ mesh: m, d: 40 + i * 37, x: (i % 2 ? 1 : -1) * 4.02, v: 3.2 + i * 0.35, set: i % 3, ph: i * 0.3 }); }
    this.ghost = this.mesh(empty, new THREE.ShaderMaterial({
      uniforms: { ...U, uC: { value: new THREE.Color('#40e0ff') } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `${BEND} varying vec3 vN,vV; varying float vY; void main(){ vNow=vWas=vec3(0.,0.,1.); vec4 w=modelMatrix*vec4(position,1.); vY=position.y; w.xyz=bend(w.xyz); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: 'uniform vec3 uC; uniform float uTime,uDay; varying vec3 vN,vV; varying float vY; layout(location=1) out highp vec4 gMotion; void main(){ gMotion=vec4(0.); float f=pow(1.-abs(dot(normalize(vN),vV)),1.6); float s=.75+.25*sin(vY*70.-uTime*9.); gl_FragColor=vec4(uC*(f*2.6+.34)*s*(1.+uDay*.7),1.); }',
    })); this.ghost.visible = false; this.ghost.renderOrder = 4; this.world.add(this.ghost);
    const dc = document.createElement('canvas'); dc.width = dc.height = 64; const dg = dc.getContext('2d')!, rg = dg.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(0,0,0,.8)'); rg.addColorStop(0.55, 'rgba(0,0,0,.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); dg.fillStyle = rg; dg.fillRect(0, 0, 64, 64);
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), cityMaterial(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 'flat'), 60); this.blobs.frustumCulled = false; this.blobs.renderOrder = 2; this.world.add(this.blobs);
    for (const m of [...this.slots, this.finish, ...this.eggs, ...this.powers.values(), ...this.joggers.map((o) => o.mesh)]) m.castShadow = m.receiveShadow = true;
    this.buildHorizon();
    this.road = makeRoad(); this.world.add(this.road.mesh);
    this.sky = makeSky(); this.world.add(this.sky.mesh);
    this.rain = makeRain(mobile ? 900 : 1700); this.scene.add(this.rain.mesh);
    this.runner = new SpriteRunner(); this.world.add(this.runner.root); this.track(this.sky.mesh);
    for(const mesh of [this.bits,this.blobs,this.chips])mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bits.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.compose();
    let pending=0;
    addEventListener('resize', () => {
      if(!pending) pending=requestAnimationFrame(()=>{pending=0; this.resize();});
    });
  }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material = this.mat) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; if (m === this.mat) o.castShadow = o.receiveShadow = true; this.track(o); return o; }
  /** Tells the shader how far this object moved since the last frame. A jump, like a recycled block, doesn't count as motion. */
  private track(o: THREE.Mesh) {
    const last = new THREE.Vector3(), v = new THREE.Vector3(), gl = this.renderer.getContext(); let seen = -9;
    o.onBeforeRender = () => {
      if (U.uMirror.value < 0) return;
      if (seen !== this.tick) { v3.setFromMatrixPosition(o.matrixWorld); v.subVectors(v3, last); if (seen !== this.tick - 1 || v.lengthSq() > 9) v.set(0, 0, 0); last.copy(v3); seen = this.tick; }
      gl.vertexAttrib3f(15, v.x, v.y, v.z);
    };
    o.onAfterRender = () => { gl.vertexAttrib3f(15, 0, 0, 0); };
  }
  /** Switches between the cinematic and the watercolour look. */
  street() {this.fin.uniforms.uStreet.value=U.uStreet.value=1;U.uPaint.value=0;this.cut();}
  /** The view jumped, so nothing from the last frame applies. */
  cut() { this.post.cut(); this.cutting = true; }

  /** Puts the city along another route. */
  setRoute(r: Route) {
    this.route=r;
    this.finish.position.z=-r.finish;
    this.finish.geometry=this.courts[SHOPS[r.id].theme==='cherry'?'3':'5'];
    for(const [id,m] of Object.entries(this.fronts))m.visible=id===r.id;
    this.cut();
  }
  async warm(sources:ReturnType<typeof loadScenery>, progress:(p:number)=>void) {
    const [env,crowd]=await Promise.all([loadCaptures(this.renderer,sources),this.crowd,this.warmRoute(progress)]);
    this.strides=crowd;
    this.env=env; U.tSurf.value=env.surf;
    const su=this.sky.u;
    su.tDay.value=env.sky.day;su.tStorm.value=env.sky.storm;su.tNight.value=env.sky.night;
  }
  warmRoute(progress?:(p:number)=>void) {
    return this.streets.warm(this.route,progress);
  }
  readyForTitle(d:number) {return this.streets.preview(Math.floor((d-9)/CHUNK));}
  private buildHorizon() {
    const g = buildSkyline(this.atlas.r);
    const m = cityMaterial(new THREE.MeshStandardMaterial({ map: this.atlas.map, emissiveMap: this.atlas.glow, emissive: '#fff', emissiveIntensity: 0.62, vertexColors: true, side: THREE.DoubleSide, fog: false }), 'far');
    const mk = (k: 'city' | 'petronas' | 'tower' | 'merdeka') => { const o = this.mesh(g[k], m); o.renderOrder = -5; o.frustumCulled = true; this.horizon.add(o); return o; };
    this.land = { city: mk('city'), petronas: mk('petronas'), tower: mk('tower'), merdeka: mk('merdeka') };
    this.world.add(this.horizon); this.train = this.mesh(g.train); this.world.add(this.train);
  }

  private compose() {
    this.post.configure(this.tier); this.resize();
  }
  get needsRedraw() { return this.viewDirty; }
  resize() {
    this.viewDirty=true;
    const w = Math.max(1, this.box.clientWidth), h = Math.max(1, this.box.clientHeight);
    this.px=pixelRatio(w,h,this.quality.current.px,this.mobile);
    this.renderer.setDrawingBufferSize(w,h,this.px);
    const W = Math.floor(w * this.px), H = Math.floor(h * this.px); this.post.resize(W, H, this.px); this.camera.aspect = w / h;
    U.uRes.value.set(W, H); const k = this.tier === 2 ? 0.5 : 0.36;
    if(this.tier)this.refl.setSize(Math.ceil(W*k),Math.ceil(H*k));
    else this.refl.setSize(1,1);
    U.uHasRefl.value = this.tier ? 1 : 0; this.fin.uniforms.uAspect.value = w / h;
  }
  adapt(ms:number) {
    if(!this.quality.sample(ms))return;
    const tier=this.quality.current.tier;
    if(tier!==this.tier) {
      this.tier=tier;
      this.sun.castShadow=this.renderer.shadowMap.enabled=tier>0;
      const shadow=this.sun.shadow,size=tier===2?2048:1536;
      if(!tier || shadow.mapSize.x!==size) {
        shadow.map?.dispose();shadow.map=null;
        shadow.mapSize.set(size,size);
      }
      this.post.configure(tier);
    }
    this.resize();
  }

  private rivals:THREE.Mesh[]=[];
  racers(race?:Race,me=0) {
    for(const m of this.rivals)if(m)m.visible=false;
    if(!race)return;
    const source=this.ghost.material as THREE.ShaderMaterial;
    for(let i=0;i<race.sims.length;i++){
      const s=race.sims[i],lead=s.d-race.sims[me].d;
      if(i===me||s.over||race.dropped[i]||lead< -3.8||lead>145)continue;
      let m=this.rivals[i];
      if(!m){
        const material=new THREE.ShaderMaterial({
          vertexShader:source.vertexShader,fragmentShader:source.fragmentShader,
          uniforms:{...U,uC:{value:new THREE.Color(COLOURS[i])}},
          transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
        });
        m=this.mesh(this.ghost.geometry,material);
        this.world.add(m);m.renderOrder=4;this.rivals[i]=m;
      }
      m.visible=true;
      m.position.set(s.x,s.y,-s.d);
      m.scale.y=s.slide>0?.48:1;
      m.rotation.z=-Math.min(.3,Math.max(-.3,s.vx*.012));
      m.geometry=this.strides[i%3][((Math.floor(s.d/3.4*FRAMES)%FRAMES)+FRAMES)%FRAMES];
    }
  }

  ghostColor(c: string) { (this.ghost.material as THREE.ShaderMaterial).uniforms.uC.value.set(c); }
  /** Who is running. */
  dress(k: Look) { this.runner.dress(k); this.cut(); }
  reset(recipes:readonly number[] = []) {
    for(const slot of this.atlas.fillTray(recipes)){
      const mesh=this.eggs[slot];
      mesh.geometry.dispose();
      mesh.geometry=cookieGeo(this.atlas.r,this.atlas.tray[slot],slot);
    }
    this.racers();
    this.quality.resetWindow();
    this.obstacleStart=0;
    this.cut();
    for (const m of this.live.values()) this.free(m); this.live.clear();
    for (const d of this.debris) this.free(d.mesh); this.debris = [];
    this.bitI=this.activeBits=this.bits.count=0; this.chipI = 0; this.chips.count = 0;
  }
  private free(m: THREE.Mesh) { m.visible = false; m.rotation.set(0, 0, 0); this.pool.push(m); }
  private take(g: THREE.BufferGeometry) { let m = this.pool.pop(); if (!m) { m = this.mesh(g); this.world.add(m); } m.geometry = g; m.visible = true; m.castShadow=true; return m; }

  private particle(color:THREE.Color) {
    const n=this.activeBits<this.bitData.length ? this.activeBits++ : this.bitI++%this.bitData.length;
    const b=this.bitData[n];
    b.color=color;
    return b;
  }
  burst(x: number, y: number, z: number, n: number, pow: number, spd: number, size = 0.07, cols: THREE.Color[] = PARTY.slice(1, 2), g = 18) {
    for (let i = 0; i < n; i++) { const b=this.particle(cols[i % cols.length]); b.g = g; b.p.set(x, y, z); b.v.set((Math.random() - 0.5) * pow, Math.random() * pow * 0.7, -spd * (1.02 + Math.random() * 0.3)); b.s = size; b.t = 0.45 + Math.random() * 0.5; }
  }
  /** Kicked-up dust, or spray when the street is wet. */
  puff(x: number, y: number, z: number, spd: number) { this.burst(x, y, z, this.tier ? 4 : 2, 1.5, spd * 0.3, 0.032, U.uWet.value > 0.5 ? SPRAY : DUST, 5); }
  roadChips(x:number,d:number,spd:number,hard:boolean) {
    // Two low sprays either side of the shoes. Reuse the dust pool.
    const count=this.tier ? (hard ? 10 : 6) : 4;
    for (const side of [-1,1]) {
      this.burst(x+side*.21,.09,-d-.18,count,hard?7:5,spd*.68,.072,GRAVEL,21);
      this.puff(x+side*.23,.08,-d,spd);
    }
  }
  cookieBurst(k: number, x: number, y: number, z: number, spd: number) {
    const {rank,colour}=TIERS[COOKIES[k].rarity];
    this.burst(x,y,z,14+rank*7,4+rank*.6,spd,.045,[new THREE.Color(COOKIES[k].base),new THREE.Color(colour),PARTY[1]]);
  }
  /** Confetti by day and night, fireworks once it is dark enough to see them. */
  party(cz: number) {
    for (let i = 0; i < 16; i++) { const b=this.particle(PARTY[i % 6]); b.p.set((Math.random() - 0.5) * 7, 4.5 + Math.random() * 2.5, cz - 2.5 - Math.random() * 9); b.v.set((Math.random() - 0.5) * 2, -0.4, 0); b.t = 1.6 + Math.random(); b.s = 0.05; b.g = 1.4; }
    if (this.day < 0.5) { const x = (Math.random() - 0.5) * 34, y = 34 + Math.random() * 22, c = PARTY[Math.floor(Math.random() * 6)]; for (let i = 0; i < 46; i++) { const b=this.particle(c), a = Math.random() * 6.28, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u) * 17; b.p.set(x, y, cz - 85); b.v.set(Math.cos(a) * q, u * 17, Math.sin(a) * q); b.t = 1.1 + Math.random() * 0.6; b.s = 0.5; b.g = 7; } }
  }
  smash(o: Ob, spd: number, side: number) {
    const m = this.live.get(o.id); if (!m) return; this.live.delete(o.id);
    const big = SPEC[o.kind].len > 6; const k = big ? 0.6 : 1;
    this.debris.push({ mesh: m, t: 2.4, v: new THREE.Vector3((side || (Math.random() < 0.5 ? -1 : 1)) * (5 + Math.random() * 7) * k, (8 + Math.random() * 6) * k, -spd * 1.5), w: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 9).multiplyScalar(k) });
    this.burst(o.lane * LANE, 1, m.position.z - 1, 26, 13, spd);
  }

  /** `d` is street position; `sim` is null on the title screen. */
  update(dt: number, t: number, d: number, sim: Sim | null, cam: { x: number; y: number; roll: number; pitch: number; yaw: number; fov: number; back: number; rise?: number }, who: { x: number; y: number; turn: number; m: Motion }, spd: number, bendK: number, ghost: { d: number; lane: number } | null) {
    const cz = -d; U.uCamZ.value = cz; U.uTime.value = t % 1000;
    if (this.step > 0) U.uWind.value += dt;
    this.runner.root.visible = sim !== null;
    this.camera.position.set(cam.x, cam.y, cz + cam.back); this.runner.root.position.set(who.x, who.y, cz); U.uRun.value.set(who.x, who.y + 0.8, cz); U.uEye.value.copy(this.camera.position); this.camera.rotation.set(cam.pitch, cam.yaw, cam.roll, 'YXZ');
    if (Math.abs(this.camera.fov - cam.fov) > 0.01) this.camera.fov = cam.fov; if (cam.rise) { const wide = 100*this.camera.aspect; this.camera.setViewOffset(wide, 100, 0, cam.rise * 100, wide, 100); } else this.camera.clearViewOffset(); this.camera.updateProjectionMatrix();
    // the street ahead, as the real route turns
    const R = this.route, face = R.heading(d + 6); let px = 0, pz = 0;
    for (let i = 0; i < ARCS; i++) { const at = d + 6 + i * ARC, a = (R.heading(at) - face) * bendK, b = i === ARCS - 1 ? a : (R.heading(at + ARC) - face) * bendK, w = (b - a) / ARC, m = a + w * ARC * 0.5; U.uPath.value[i].set(px, pz, a, w); px += Math.sin(m) * ARC; pz += Math.cos(m) * ARC; }
    U.uDip.value = -0.00006 * bendK;
    U.uGrade.value=sim ? roadGrade(d,R.id)*bendK : 0;

    this.day += Math.max(-dt / 1.3, Math.min(dt / 1.3, this.dayGoal - this.day)); const dy = THREE.MathUtils.smoothstep(this.day, 0, 1); U.uDay.value = dy; this.fin.uniforms.uDay.value = dy;
    const dusk = 4 * dy * (1 - dy);
    // each street has its own air, and hands over to the next one around the corner
    const {from,to,k} = districtMix(R,d), L = THREE.MathUtils.lerp;
    const A = MOODS[from], N = MOODS[to], DA = A.day, DN = N.day;
    type Cr = THREE.ColorRepresentation;
    const mix = (out: THREE.Color, a: Cr, b: Cr) => out.set(a).lerp(this.col.set(b), k);
    const mixD = (out: THREE.Color, a: Cr, b: Cr, da: Cr, db: Cr) => mix(out, a, b).lerp(this.tmp.set(da).lerp(this.col.set(db), k), dy);
    const fog = U.uFogC.value; mixD(fog, A.fog, N.fog, DA.fog, DN.fog).lerp(this.col.set('#e08a5a'), dusk * 0.5); fog.multiplyScalar(L(0.42, 1, dy)); U.uDens.value = L(L(A.dens, N.dens, k), L(DA.dens, DN.dens, k) * 0.72, dy);
    mix(U.uNeonA.value, A.neonA, N.neonA); mix(U.uNeonB.value, A.neonB, N.neonB); mix(U.uLamp.value, A.lamp, N.lamp).lerp(this.col.set('#fff'), 0.22);
    U.uWet.value = L(L(A.wet, N.wet, k), L(DA.wet, DN.wet, k), dy); U.uRain.value = L(A.rain, N.rain, k);
    if(sim) { this.runner.face(this.camera); this.runner.update(who.m,sim); }
    const su = this.sky.u; mixD(su.uTop.value, A.sky[0], N.sky[0], DA.sky[0], DN.sky[0]); mixD(su.uHaze.value, A.sky[1], N.sky[1], DA.sky[1], DN.sky[1]).lerp(this.col.set('#ff9a50'), dusk * 0.6); su.uOver.value = L(DA.over, DN.over, k);
    su.uFog.value.copy(fog);
    if (this.env) { // light the whole scene from the captured sky that matches the moment
      // Keep the same reflection probe through the storm. The sky shader,
      // wetness and indirect light already interpolate as clouds gather.
      this.scene.environment = this.env.ibl[dy < .5 ? 'night' : 'day'];
      this.scene.environmentIntensity = L(.17,L(.72,.51,su.uOver.value),dy);
    }
    mix(this.sun.color, DA.sun, DN.sun).lerp(this.col.set('#ff8a40'), dusk * 0.6); this.sun.intensity = L(DA.sunI, DN.sunI, k) * dy * 1.25;
    U.uSkyC.value.copy(su.uHaze.value).lerp(su.uTop.value, 0.35);
    if (dy > 0.01 && this.sun.castShadow) { // follow the runner, locked to whole shadow texels so edges don't crawl
      const tx = 92 / this.sun.shadow.mapSize.x; m4.lookAt(SUN, zeroV, up); q.setFromRotationMatrix(m4); v3.set(0, 0, cz - 34).applyQuaternion(q.invert()); v3.x = Math.round(v3.x / tx) * tx; v3.y = Math.round(v3.y / tx) * tx; v3.applyQuaternion(q.invert());
      this.sun.target.position.copy(v3); this.sun.position.copy(v3).addScaledVector(SUN, 95);
    }
    this.nextBolt -= dt * U.uRain.value; if (this.nextBolt < 0) { this.bolt = 1; this.nextBolt = 4 + Math.random() * 7; this.onThunder(); }
    this.bolt = Math.max(0, this.bolt - dt * 2.6); const fl = this.bolt * (Math.sin(t * 60) > -0.2 ? 1 : 0.3); su.uBolt.value = fl; this.hemi.intensity = fl * 3; this.light.copy(up).lerp(SUN, dy * (1 - su.uOver.value)).normalize();
    this.rain.mesh.visible = U.uRain.value > 0.01; this.rain.u.uSpd.value = spd;

    this.sky.mesh.position.set(cam.x, 0, cz); this.horizon.position.set(cam.x * 0.9, -4, cz);
    // the far landmarks stand at their true bearing from here, as tall as they would look, plus a little pride
    const [ex, ny] = R.spot(Math.min(d, R.finish - 1));
    for (const [id, D, tall, model] of [['petronas', 400, 452, 176], ['tower', 430, 515, 155], ['merdeka', 460, 679, 219]] as const) { const [lx, ly] = FAR_SIGHTS[id], o = this.land[id], far = Math.hypot(lx - ex, ly - ny), a = Math.atan2(lx - ex, ly - ny) - face; o.position.set(Math.sin(a) * D, 0, -Math.cos(a) * D); o.scale.setScalar(Math.min(2.1, ((tall / far) * D * 1.3) / model)); o.rotation.y = -a; }
    this.land.city.rotation.y = face; su.uYaw.value = face;

    const first = Math.floor((d - Math.max(9,cam.back+1)) / CHUNK);
    this.streets.follow(first,this.slots);
    // A train approaching on the actual beam, with the whole consist on
    // track. Recycle only after the last carriage passes behind the camera.
    this.train.visible = false;
    const seam = (at: number) => Math.round(at/CHUNK)*CHUNK;
    this.train.rotation.y=0;
    if(R.road) {
      // Two independent railway sightings. Move the monorail across Maju
      // and the LRT along the left of the SOGO bridge.
      const {maju,station}=R.road;
      if (d>maju-138 && d<maju+12) {
        this.train.rotation.y=Math.PI/2;
        this.train.position.set(15+(d-maju+58)*.65,10.34,-maju);
        this.train.visible=true;
      } else if(d>station-125 && d<station+50) {
        this.train.position.set(-7.5,10.04,-(station+84-(d-station+125)*.65));
        this.train.visible=true;
      }
    }
    if(!R.road || (R.id==='5' && d>2650)) for (let j=1;j<R.legs.length-1;j++) {
      if (R.legs[j].street !== 'si') continue;
      const start = seam(R.legs[j].at), end = seam(R.legs[j+1].at);
      if (d<start-145 || d>end) continue;
      const crossing = start+80+Math.floor((d-start+145)/300)*300;
      if (crossing>end-48) break;
      const position = Math.min(end-34,crossing+Math.max(-80,crossing-d));
      this.train.visible = position>d-48 && position<d+270;
      this.train.position.set(6.3,10.34,-position);
      break;
    }
    // A gateway marks the seam where the next set of facades actually begins.
    const turn = R.legs.findIndex((leg,j)=> j>0 && seam(leg.at)>d-12);
    this.sign.visible = turn>0 && seam(R.legs[turn].at)<d+320;
    if (this.sign.visible) {
      const leg = R.legs[turn];
      this.sign.position.z = -seam(leg.at);
      this.sign.castShadow=-this.sign.position.z-d<SHADOW_AHEAD;
      const left=R.road ? verge(-this.sign.position.z,-1,R.road) : 0;
      const right=R.road ? verge(-this.sign.position.z,1,R.road) : 0;
      this.sign.position.x=(left+right)/2;
      this.sign.scale.x=1+(right-left)/9.64;
      this.sign.geometry = this.signs.get(turn===R.legs.length-1 ? 'fin' : leg.street)!;
    }

    this.road.follow(R.road,d);
    this.blobN = 0; this.blob(who.x, d, 0.85 - Math.min(0.5, who.y * 0.2), 0.85);
    const body=who.m.body;
    if(sim && !sim.air && !sim.slide && !sim.over && body && sim.motionTime-body.strikeTime<.12) {
      this.blob(who.x+strikeX(body.bib,body.foot),d,.29,.49,who.y);
    }
    this.pointer.visible = false;
    if (sim) this.actors(t, d, sim, who); else { for (const m of [...this.eggs, ...this.powers.values()]) m.visible = false; this.chips.count = 0; }
    this.finish.visible = d > R.finish - 510;
    this.finish.castShadow=R.finish-d<SHADOW_AHEAD;
    this.train.castShadow=-this.train.position.z-d<SHADOW_AHEAD;
    for (const o of this.joggers) { o.d += o.v * dt; if (o.d < d - 4 || o.d > d + 190) { o.d = d + 70 + Math.random() * 110; o.x = -o.x; } o.mesh.visible = o.d < R.finish - 32; o.mesh.castShadow=o.d-d<SHADOW_AHEAD; const x=o.x+(R.road?verge(o.d,Math.sign(o.x),R.road):0); o.mesh.position.set(x, 0, -o.d); o.mesh.geometry = this.strides[o.set][Math.floor((o.d / 2.3 + o.ph) * FRAMES) % FRAMES]; this.blob(x, o.d, 0.9, 0.9); }
    this.ghost.visible = !!ghost && ghost.d > d + 1.2 && ghost.d < d + 170;
    if (ghost && this.ghost.visible) { this.ghost.position.set(legalLane(R.road,ghost.d,ghost.lane) * LANE, 0, -ghost.d); this.ghost.geometry = this.strides[0][Math.floor((ghost.d / 3.4) * FRAMES) % FRAMES]; }
    this.blobs.count = this.blobN; upload(this.blobs.instanceMatrix,this.blobN);

    for (const b of this.debris) { b.t -= dt; b.v.y -= 24 * dt; b.mesh.position.addScaledVector(b.v, dt); b.mesh.rotation.x += b.w.x * dt; b.mesh.rotation.y += b.w.y * dt; b.mesh.rotation.z += b.w.z * dt; if (b.mesh.position.y < 0) { b.mesh.position.y = 0; b.v.y *= -0.35; b.v.x *= 0.7; } if (b.t < 0) this.free(b.mesh); }
    this.debris = this.debris.filter((b) => b.t > 0);
    // Keep living particles contiguous. An expired slot takes the last
    // live entry, so a few shoe puffs never submit all 320 instances.
    for(let n=0;n<this.activeBits;) {
      const b=this.bitData[n];
      b.t-=dt;
      if(b.t<=0) {
        this.bitData[n]=this.bitData[--this.activeBits];
        this.bitData[this.activeBits]=b;
        continue;
      }
      b.v.y-=b.g*dt;
      b.p.addScaledVector(b.v,dt);
      const z=b.s*Math.min(1,b.t*3), flat=b.g<2?.25:1;
      this.bits.setMatrixAt(n,m4.compose(b.p,q.setFromEuler(eu.set(b.t*9,b.t*7,0)),v3.set(z,z*flat,z)));
      this.bits.setColorAt(n++,b.color);
    }
    this.bits.count=this.activeBits;
    if(this.activeBits) {
      upload(this.bits.instanceMatrix,this.activeBits);
      upload(this.bits.instanceColor!,this.activeBits);
    }
  }
  private blobN = 0;
  /** Soft contact shadow, so nothing floats. */
  private blob(x: number, d: number, w: number, l: number,y=0) { if (this.blobN < 60) this.blobs.setMatrixAt(this.blobN++, m4.makeScale(w, 1, l).setPosition(x, y+.015, -d)); }
  /** Return the same pickup point projected through the current chase camera. */
  chipPop(x: number, y: number, z: number, spd: number) {
    this.burst(x, y, z, 3, 2.2, spd * 0.92, 0.03, GOLD, 6);
    this.camera.updateMatrixWorld();
    return v3.set(x,y,z).project(this.camera);
  }
  // One physical pickup and one draw position, shared by chips and cookies.
  // The arc closes towards the runner's current position, even in mid-jump.
  private pickup(out:THREE.Vector3, item:MagneticPickup, bob:number, sim:Sim, d:number, who:{x:number;y:number}) {
    const x=item.lane*LANE, y=item.y+bob;
    if (item.pullAt===undefined) return out.set(x,y,-item.d);
    const u=pullFraction(item,sim.t),depth=item.pullDepth??0;
    this.runner.effects.pull(x-who.x,y-who.y,depth,u);
    pullPoint(out,x-who.x,y-who.y,depth,u);
    return out.set(out.x+who.x,out.y+who.y,out.z-d);
  }
  private actors(t: number, d: number, sim: Sim, who: { x: number; y: number }) {
    const c=sim.course, seen=this.seen;
    seen.clear();
    while(this.obstacleStart<c.obs.length && c.obs[this.obstacleStart].d<d-24) this.obstacleStart++;
    for(let i=this.obstacleStart;i<c.obs.length;i++) {
      const o=c.obs[i];
      if (o.d > d + 235) break; if (o.smashed || o.d < d - 24) continue; seen.add(o.id);
      let m = this.live.get(o.id); if (!m) { const g = this.props[o.kind]; m = this.take(g[o.v % g.length]); m.rotation.set(0, o.oncoming ? Math.PI : 0, 0); this.live.set(o.id, m); }
      const od = obD(o, d), S = SPEC[o.kind]; m.castShadow=od-d<SHADOW_AHEAD; m.position.set(o.lane * LANE, 0, -od-(o.oncoming ? S.len : 0)); if (o.kind === 'bike') { m.rotation.z = Math.sin(t * 5 + o.id) * 0.05; }
      if (o.kind !== 'trench') this.blob(o.lane * LANE, od + S.len / 2, S.hw * 3, S.len * 1.35 + 0.5);
    }
    for (const [id, m] of this.live) if (!seen.has(id)) { this.live.delete(id); this.free(m); }
    for (const m of this.eggs) m.visible=false;
    c.eggs.forEach(e => {
      const m=this.eggs[this.atlas.tray.indexOf(e.kind)];
      m.visible = !e.taken && !e.missed && e.d > d-PULL_TRAIL && e.d < d+170;
      if (!m.visible) return;
      const ahead = e.d-d;
      m.castShadow = ahead < SHADOW_AHEAD;
      const low=e.placement==='under';
      // Keep the whole gold ring visible in the 1.15 m gap, even at the
      // top of its bob. The marker sits above the sign, clear of its face.
      m.scale.setScalar(low ? .755 : 1);
      this.pickup(m.position,e,Math.sin(t*2.6)*(low ? .025 : .07),sim,d,who);
      m.rotation.set(-.16,Math.sin(t*2.2)*.24,.04);
      if (ahead > 3 && ahead < 55 && e.pullAt === undefined) {
        const fade = Math.min(1,(ahead-3)/3,(55-ahead)/6);
        this.pointer.visible = true;
        this.pointer.position.copy(m.position);
        const size=fade * Math.min(1.7, (ahead+6)*.038);
        const jump=e.placement==='high';
        // Point up over an aerial cookie. The chevron's origin is its tip.
        this.pointer.rotation.z=jump ? Math.PI : 0;
        this.pointer.position.y += (low ? 2.83 : .86) + ahead*.006 + (jump ? .75*size : 0);
        this.pointer.scale.setScalar(size);
      }
      const tier=TIERS[COOKIES[e.kind].rarity];
      if (ahead>0 && ahead<60 && Math.random()<.07+.05*tier.rank){
        const a=t*4.5+Math.random()*2;
        this.burst(m.position.x+Math.cos(a)*.62,m.position.y+Math.sin(a)*(low?.36:.62),m.position.z,
          tier.rank===4?2:1,1,0,.03+tier.rank*.004,[new THREE.Color(tier.colour)],.1);
      }
    });
    // Keep side pickups visible until they land, even when sprinting.
    const C = c.chips; let n = 0; while (this.chipI < C.length && C[this.chipI].d < d - PULL_TRAIL) this.chipI++;
    for (let i = this.chipI; i < C.length && n < 150; i++) {
      const ch = C[i]; if (ch.d > d + 130) break; if (ch.taken) continue;
      this.pickup(v3,ch,Math.sin(t*3+ch.d*.4)*.05,sim,d,who);
      this.chips.setMatrixAt(n++, m4.compose(v3, q.setFromEuler(eu.set(0, Math.sin(t * 3.4 + ch.d * 0.32) * 0.45, 0)), one));
    }
    this.chips.count = n; upload(this.chips.instanceMatrix,n);
    for (const p of this.powers.values()) p.visible = false;
    for (const p of c.powers) { if (p.taken || p.d < d - 1 || p.d > d + 170) continue; const m = this.powers.get(p.kind)!; m.visible = true; m.castShadow=p.d-d<SHADOW_AHEAD; m.position.set(p.lane * LANE, 1.15 + Math.sin(t * 3) * 0.1, -p.d); m.rotation.y = Math.sin(t * 1.8) * 0.38; }
  }
  render() {
    const redrawShadow=this.cutting || this.viewDirty;
    this.viewDirty=false;
    const cam = this.camera, tier = this.tier, smooth = tier > 0; this.renderer.info.reset(); this.tick++; U.uFrame.value = smooth ? (U.uFrame.value + 1) % 64 : 0;
    cam.updateProjectionMatrix(); this.scene.updateMatrixWorld(); if (cam.position.distanceToSquared(this.lastEye) > 9) this.cut(); this.lastEye.copy(cam.position);
    U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.cutting) { this.cutting = false; this.settle(); } this.fin.uniforms.uShutter.value = this.step > 0 ? Math.min(0.4, 0.0035 / this.step) : 0; // a short shutter: speed should read as crisp, not smeared
    // A dry road only needs the sky reflection. Fade in the second
    // scene pass as puddles form on the approach to a wet district.
    U.uReflection.value = tier===0 ? 0 : tier===2 ? 1 : THREE.MathUtils.smoothstep(U.uWet.value,.20,.40);
    if (U.uReflection.value>0) {
      this.world.scale.y = -1; U.uMirror.value = -1; const rv = this.rain.mesh.visible; this.road.mesh.visible = this.rain.mesh.visible = this.blobs.visible = false; if (this.tier < 2) for (let i = 5; i < this.slots.length; i++) this.slots[i].visible = false;
      this.renderer.setRenderTarget(this.refl); this.renderer.render(this.scene, this.camera);
      this.world.scale.y = 1; U.uMirror.value = 1; this.road.mesh.visible = this.blobs.visible = true; this.rain.mesh.visible = rv; for (const m of this.slots) m.visible = true;
    }
    if (this.day > 0.01 && this.sun.castShadow && (redrawShadow || tier===2 || this.tick%2===0 || this.sun.shadow.map===null))
      this.renderer.shadowMap.needsUpdate = true;
    this.blobs.visible = true; (this.blobs.material as THREE.MeshBasicMaterial).opacity = smooth ? 0.62 : 1;
    if (smooth) { const [x, y] = this.post.jitter(), e = cam.projectionMatrix.elements, r = U.uRes.value; e[8] += (x * 2) / r.x; e[9] += (y * 2) / r.y; }
    this.renderer.setRenderTarget(this.post.scene); this.renderer.render(this.scene, cam); this.post.finish(this.renderer, cam, this.light, false); this.settle();
  }
  /** This frame becomes the last one. */
  private settle() { U.uWindP.value = U.uWind.value; U.uVPp.value.copy(U.uVP.value); U.uPath.value.forEach((p, i) => U.uPathP.value[i].copy(p)); U.uGradeP.value=U.uGrade.value; U.uDipP.value = U.uDip.value; U.uCamZP.value = U.uCamZ.value;
  }
  stats() { const r = this.renderer.info.render; return { calls: r.calls, tris: r.triangles, tier: this.tier, px: this.px }; }
}
