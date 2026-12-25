import { expect, it } from 'vitest';
import { unfair } from './bot';

// Split across files so vitest runs the parts in parallel.
it('5 km layouts 56-110 can be finished unhurt, and every hidden cookie can be reached', () => {
  expect(unfair(56, 110, '5')).toEqual([]);
}, 60000);
