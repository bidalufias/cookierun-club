import { expect, it } from 'vitest';
import { levelOf } from '../src/meta';
import { LOOKS, unlocked } from '../src/runners';

it('always has someone to run as, and unlocks the rest one level at a time', () => {
  expect(unlocked(1).length).toBeGreaterThanOrEqual(1); expect(LOOKS[0].level).toBe(1);
  expect(new Set(LOOKS.map((l) => l.name)).size).toBe(LOOKS.length);
  expect(LOOKS.map((l) => l.level)).toEqual([...LOOKS.map((l) => l.level)].sort((a, b) => a - b));
  expect(unlocked(levelOf(1e5).level)).toEqual(LOOKS);
});
it('describes every runner completely', () => {
  for (const l of LOOKS) {
    for (const c of [l.skin, l.hair, l.top, l.trim, l.shorts, l.shoe, l.sock, l.cookie, l.chip, l.band, l.wrap, l.sleeves, l.tights]) if (c !== undefined) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(l.name.length).toBeLessThanOrEqual(8); expect(l.blurb.length).toBeLessThanOrEqual(22); // both must fit the start screen on a small phone
    if (l.style === 'hijab' || l.style === 'cap') expect(l.wrap).toBeDefined();
  }
});
