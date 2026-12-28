import { expect, it } from 'vitest';
import { levelOf } from '../src/meta';
import { LOOKS, selectionFor, unlocked } from '../src/runners';

it('keeps the full starter roster available at every club level', () => {
  expect(unlocked(1)).toEqual(LOOKS); expect(LOOKS[0].level).toBe(1);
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

it('keeps the six selection cells in portrait order and the race bibs stable', () => {
  expect(LOOKS.map(l=>[l.bib,l.name])).toEqual([
    [1,'Aina'],[2,'Hakim'],[3,'Mei'],[8,'Jun Wei'],[5,'Arjun'],[6,'Priya']
  ]);
  for (const l of LOOKS) {
    expect(l.pants).toMatch(/^#[0-9a-f]{6}$/);
    expect(Boolean(l.sleeves)).toBe(l.style === 'hijab');
  }
});

it('restores selections by name, including previous saves',()=>{
  for(const {name} of LOOKS) expect(LOOKS[selectionFor(name)].name).toBe(name);
  expect(LOOKS[selectionFor('Siti')].name).toBe('Priya');
  expect(LOOKS[selectionFor('Nadia')].name).toBe('Jun Wei');
  expect(selectionFor(null)).toBe(0);
  expect(selectionFor('unknown')).toBe(0);
});
