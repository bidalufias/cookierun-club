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
    const { r } = new Atlas(.5, 1, { street() {}, vehicle() {}, shop() {} });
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
    for (const geo of [...Object.values(props).flat(), ...rewards]) {
      expect(geo.getAttribute('position').count).toBeGreaterThan(0);
      expect(geo.getAttribute('uv').array.every(Number.isFinite)).toBe(true);
      geo.dispose();
    }
  } finally { vi.unstubAllGlobals(); }
});
