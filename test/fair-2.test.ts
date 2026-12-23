import { expect, it } from 'vitest';
import { unfair } from './bot';

// Split across files so vitest runs the parts in parallel.
it('routes 71-140 can be finished unhurt, and every hidden cookie can be reached', () => {
  expect(unfair(71, 140)).toEqual([]);
}, 60000);
