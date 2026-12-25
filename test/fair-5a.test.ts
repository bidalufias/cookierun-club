import { expect, it } from 'vitest';
import { unfair } from './bot';

// Split across files so vitest runs the parts in parallel.
it('5 km layouts 1-55 can be finished unhurt, and every hidden cookie can be reached', () => {
  expect(unfair(1, 55, '5')).toEqual([]);
}, 60000);
