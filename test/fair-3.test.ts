import { expect, it } from 'vitest';
import { unfair } from './bot';

// Split across files so vitest runs the parts in parallel.
it('routes 141-210 can be finished unhurt, and every hidden cookie can be reached', () => {
  expect(unfair(141, 210)).toEqual([]);
}, 60000);
