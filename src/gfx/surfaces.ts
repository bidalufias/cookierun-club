import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import iblDay from '../assets/ibl-day.webp?url';
import iblNight from '../assets/ibl-night.webp?url';
import skyDay from '../assets/sky-day.webp?url';
import skyNight from '../assets/sky-night.webp?url';
import skyStorm from '../assets/sky-storm.webp?url';
import sheet from '../assets/surfaces.webp?url';
import tone from '../assets/surfaces-tone.webp?url';

/** Scanned surfaces, in the order they are packed. Used as `s` in a builder Look. */
export const SURF = { none: 0, plaster: 1, paving: 2, asphalt: 3, brick: 4, fabric: 5, bark: 6, skin: -1, leaf: -2 } as const;
export type Mood = 'day' | 'storm' | 'night';
export interface Captures { ibl: Record<'day'|'night', THREE.Texture>; sky: Record<Mood, THREE.Texture>; surf: THREE.DataArrayTexture }

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('asset failed')); i.src = src; });
/** A plain stand-in, so a blocked download costs realism and never the game. */
const plain = (w: number, h: number, c: string) => { const e = document.createElement('canvas'); e.width = w; e.height = h; const g = e.getContext('2d')!; g.fillStyle = c; g.fillRect(0, 0, w, h); return e; };
const image = (src: string, w: number, h: number, c: string): Promise<HTMLImageElement | HTMLCanvasElement> => load(src).catch(() => plain(w, h, c));
const quad = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

/** Real photographed light, sky and surfaces (Poly Haven, CC0), unpacked on the GPU. */
export function loadScenery() {
  return Promise.all([
    ...[iblDay, iblNight].map((s) => image(s, 512, 256, '#808080')), image(skyDay, 16, 16, '#5f93d0'), image(skyStorm, 16, 16, '#8a8f94'), image(skyNight, 16, 16, '#3a3f70'), image(sheet, 1536, 1024, '#8080c8'), image(tone, 1536, 1024, '#808080'),
  ]);
}

export async function loadCaptures(r: THREE.WebGLRenderer, sources: ReturnType<typeof loadScenery>): Promise<Captures> {
  const [a, c, d, e, f, g, h] = await sources;
  const raw = (i: HTMLImageElement | HTMLCanvasElement, wrap: THREE.Wrapping = THREE.MirroredRepeatWrapping) => { const t = new THREE.Texture(i); t.wrapS = wrap; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; };
  // light captures are stored as log-encoded radiance, 0 to 64 times the average, then prefiltered for every roughness
  const env = (i: HTMLImageElement | HTMLCanvasElement) => {
    const t = raw(i, THREE.RepeatWrapping); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: t } }, vertexShader: quad, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor=vec4((exp2(texture2D(t,vUv).rgb*12.)-1.)*64./4095.,1.); }' });
    const rt = new THREE.WebGLRenderTarget(i.width, i.height, { type: THREE.HalfFloatType, depthBuffer: false }); rt.texture.mapping = THREE.EquirectangularReflectionMapping;
    const q = new FullScreenQuad(m); r.setRenderTarget(rt); q.render(r); r.setRenderTarget(null);
    const p = new THREE.PMREMGenerator(r), out = p.fromEquirectangular(rt.texture).texture; p.dispose(); rt.dispose(); t.dispose(); m.dispose(); q.dispose(); return out;
  };
  // surfaces: normal.xy, roughness and tone, one layer each, so a whole city shares a single texture
  const S = 512, N = 6, data = new Uint8Array(S * S * 4 * N), cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d', { willReadFrequently: true })!;
  for (let k = 0; k < N; k++) {
    const x = (k % 3) * S, y = Math.floor(k / 3) * S; cx.drawImage(g, x, y, S, S, 0, 0, S, S); const p = cx.getImageData(0, 0, S, S).data; cx.drawImage(h, x, y, S, S, 0, 0, S, S); const q = cx.getImageData(0, 0, S, S).data;
    for (let i = 0; i < S * S; i++) { const o = (k * S * S + i) * 4; data[o] = p[i * 4]; data[o + 1] = p[i * 4 + 1]; data[o + 2] = p[i * 4 + 2]; data[o + 3] = q[i * 4]; }
  }
  const surf = new THREE.DataArrayTexture(data, S, S, N); surf.wrapS = surf.wrapT = THREE.RepeatWrapping; surf.minFilter = THREE.LinearMipmapLinearFilter; surf.magFilter = THREE.LinearFilter; surf.generateMipmaps = true; surf.anisotropy = Math.min(4, r.capabilities.getMaxAnisotropy()); surf.needsUpdate = true;
  return { ibl: { day: env(a), night: env(c) }, sky: { day: raw(d), storm: raw(e), night: raw(f) }, surf };
}

/** Normals and roughness for everything drawn on the atlas: frames stand proud, dark glass is recessed and glossy. */
export function reliefFrom(r: THREE.WebGLRenderer, map: THREE.Texture) {
  const size = Math.min(2048, (map.image as HTMLCanvasElement).width), rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const m = new THREE.ShaderMaterial({ uniforms: { t: { value: map }, px: { value: 1 / size } }, vertexShader: quad, fragmentShader: `uniform sampler2D t; uniform float px; varying vec2 vUv;
    float h(vec2 u){ vec3 c=texture2D(t,u).rgb; return sqrt(dot(c,vec3(.3,.59,.11))); }
    void main(){ float s=h(vUv); vec2 d=vec2(h(vUv-vec2(px,0.))-h(vUv+vec2(px,0.)),h(vUv-vec2(0.,px))-h(vUv+vec2(0.,px)));
      vec3 c=texture2D(t,vUv).rgb; float cool=smoothstep(-.01,.06,c.b-c.r); gl_FragColor=vec4(clamp(d*1.6,-1.,1.)*.5+.5,mix(mix(.22,.5,1.-cool),1.,smoothstep(.10,.42,s)),1.); }` });
  const q = new FullScreenQuad(m); r.setRenderTarget(rt); q.render(r); r.setRenderTarget(null); q.dispose(); m.dispose(); return rt.texture;
}
