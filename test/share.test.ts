import { expect, it } from 'vitest';
import { clock, ghostAt, packTrace, readChallenge, unpackTrace } from '../src/share';
import { run } from './bot';

it('carries a full run in a short link', () => {
  const r = run(9, 'hunt', true), s = packTrace(r.trace), back = unpackTrace(s);
  expect(s.length).toBeLessThanOrEqual(100);
  back.forEach((b, i) => { expect(Math.abs(b.t - r.trace[i].t)).toBeLessThan(0.06); expect(b.lane).toBe(r.trace[i].lane); });
  expect(ghostAt(back, r.trace[9].t).d).toBeCloseTo(500, -1);
  expect(ghostAt(back, 1e4).over).toBe(true);
  expect(readChallenge(`?s=9&g=${s}&c=10&t=${Math.round(r.t * 100)}&n=Aisyah`)).toMatchObject({ seed: 9, eggs: 10, name: 'Aisyah' });
});
it('ignores broken links and strips markup from names', () => {
  for (const q of ['', '?s=1', '?s=x&g=1a', '?s=1&g=1', '?s=1&g=%3Cb%3E', '?s=-1&g=1a']) expect(readChallenge(q)).toBeNull();
  const c = readChallenge('?s=1&g=1a&c=999&t=5&n=%3Cimg%20src%3Dx%3E')!;
  expect([c.name, c.eggs, c.time]).toEqual(['img srcx', 10, null]);
});
it('formats times', () => { expect([clock(5), clock(61.25), clock(119.99)]).toEqual(['0:05.0', '1:01.2', '1:59.9']); });
