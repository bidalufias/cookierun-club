import { expect, it } from 'vitest';
import { unfair } from './bot';

// Split across files so vitest runs the parts in parallel.
it('routes 1-70 can be finished unhurt, and every hidden cookie can be reached', () => {
  expect(unfair(1, 70)).toEqual([]);
}, 60000);
