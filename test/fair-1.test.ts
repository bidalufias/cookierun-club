import { expect, it } from 'vitest';
import { unfair } from './bot';

// Split across files so vitest runs the parts in parallel.
it('always has a way through, with no power-ups, for 5 km (routes 1-50)', () => {
  expect(unfair(1, 50)).toEqual([]);
}, 60000);
