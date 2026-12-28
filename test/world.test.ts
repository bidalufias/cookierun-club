import { buildChunk, buildFinish, buildSkyline, buildStreetSign } from '../src/gfx/city';
import { ACCENT, districtMix } from '../src/gfx/district';
import { ROUTES } from '../src/sim/route';
import { expect, it, vi } from 'vitest';
import { Atlas } from '../src/gfx/atlas';
import { chipGeo, cookieGeo, powerGeo, propGeos } from '../src/gfx/props';
import { COOKIES } from '../src/cookies';
import { SPEC } from '../src/sim/course';

// Exercise the real shelf packer without allocating GPU buffers in CI.
it('fits the complete illustrated street in the mobile atlas and builds all pickups and obstacles', () => {
  const ctx: object = new Proxy({}, { get: () => () => ctx });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  try {
    const { r } = new Atlas(.5, 1, { street() {}, vehicle() {}, profile() {}, shop() {} });
    for (const {u0,u1,v0,v1} of Object.values(r)) {
      expect(u0 >= 0 && u0 < u1 && u1 <= 1 && v0 >= 0 && v0 < v1 && v1 <= 1).toBe(true);
    }
    const checked = new Proxy(r, { get(target,key: string) {
      if (!(key in target)) throw Error('Missing texture '+key);
      return target[key];
    } });
    const props = propGeos(checked);
    expect(Object.keys(props).sort()).toEqual(Object.keys(SPEC).sort());
    const rewards = [chipGeo(checked), ...COOKIES.map((_,k) => cookieGeo(checked,k)),
      ...['teh','helmet','magnet'].map(p => powerGeo(p,checked))];
    const gates = (Object.keys(ACCENT) as (keyof typeof ACCENT)[]).map(id=>buildStreetSign(checked,id));
    const courts = Object.values(ROUTES).map(route=>buildFinish(checked,route.id));
    const skyline = buildSkyline(checked);
    const plaza = buildChunk('rl',0,checked,false,'plaza');
    const surface = plaza.getAttribute('aMat');
    const codes = Array.from({length:surface.count},(_,i)=>surface.getW(i));
    expect(codes).toContain(-5); // fixed hoist
    expect(codes).toContain(-6); // free edge
    expect(codes.some(x=>x < -3 && x >= -4)).toBe(true);
    for (const geo of [...Object.values(props).flat(), ...rewards,...gates,...courts,...Object.values(skyline),plaza]) {
      expect(geo.getAttribute('position').array.every(Number.isFinite)).toBe(true);
      expect(geo.getAttribute('position').count).toBeGreaterThan(0);
      expect(geo.getAttribute('uv').array.every(Number.isFinite)).toBe(true);
      geo.dispose();
    }
  } finally { vi.unstubAllGlobals(); }
});

for (const route of Object.values(ROUTES)) {
  it('blends both sides of every turn on the '+route.km+' km route',()=>{
    for(let i=1;i<route.legs.length;i++) {
      const {street,at}=route.legs[i];
      for(const [offset,k] of [[-56,0],[-28,.15625],[0,.5],[28,.84375],[56,1]]) {
        const blend = districtMix(route,at+offset);
        expect(blend.from).toBe(route.legs[i-1].street);
        expect(blend.to).toBe(street);
        expect(blend.k).toBeCloseTo(k);
      }
    }
  });
}
