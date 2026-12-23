import { expect, it } from 'vitest';
import { readChallenge } from '../src/share';

it('reads a challenge link', () => {
  expect(readChallenge('?s=42&d=1234&n=Aisyah')).toEqual({ seed: 42, d: 1234, name: 'Aisyah' });
});
it('ignores broken links and strips markup from names', () => {
  for (const q of ['', '?s=&d=10', '?s=1', '?s=x&d=5', '?s=1&d=-4', '?s=1&d=Infinity']) expect(readChallenge(q)).toBeNull();
  expect(readChallenge('?s=1&d=9&n=%3Cimg%20src%3Dx%3E')!.name).toBe('img srcx');
});
