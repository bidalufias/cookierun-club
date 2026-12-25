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
    for (const c of [l.skin, l.hair, l.top, l.trim, l.pants, l.shoe, l.sock, l.cookie, l.chip, l.band, l.wrap, l.sleeves]) if (c !== undefined) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(l.name.length).toBeLessThanOrEqual(8); expect(l.blurb.length).toBeLessThanOrEqual(22); // both must fit the start screen on a small phone
    if (l.style === 'hijab' || l.style === 'cap') expect(l.wrap).toBeDefined();
  }
});

it('matches every portrait and offers both sports hijabs and uncovered hairstyles from the start', () => {
  expect(LOOKS.map(l => l.bib).sort()).toEqual([1,2,3,4,5,6,7]);
  for (const name of ['Aina', 'Mei', 'Nadia']) expect(unlocked(1).map(l => l.name)).toContain(name);
  for (const l of LOOKS) {
    expect(l.pants).toMatch(/^#[0-9a-f]{6}$/);
    expect(Boolean(l.sleeves)).toBe(l.style === 'hijab');
  }
});
