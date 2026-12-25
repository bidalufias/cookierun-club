import { expect, it } from 'vitest';
import { unfair } from './bot';

// Split across files so vitest runs the parts in parallel.
it('3 km layouts 1-90 can be finished unhurt, and every hidden cookie can be reached', () => {
  expect(unfair(1, 90, '3')).toEqual([]);
}, 60000);
