import { expect, it } from 'vitest';
import { RunSwipe } from '../src/swipe';

it.each([1, -1])('accepts a single lane change for a long drag in direction %i', dir => {
  const swipe = new RunSwipe(180, 400);
  expect(swipe.move(180 + 15 * dir, 402)).toBeUndefined();
  expect(swipe.move(180 + 16 * dir, 402)).toBe(dir > 0 ? 'r' : 'l');
  for (const distance of [90, 166, 95, 0, -120]) {
    expect(swipe.move(180 + distance * dir, 400)).toBeUndefined();
  }
});

it('allows the next swipe immediately, even when the only movement arrives on release', () => {
  const first = new RunSwipe(40, 500);
  expect(first.move(155, 500)).toBe('r');
  expect(first.move(345, 500)).toBeUndefined();
  const next = new RunSwipe(40, 500);
  expect(next.move(345, 500)).toBe('r');
});

it('keeps jump and slide gestures without granting another lane change', () => {
  const swipe = new RunSwipe(200, 500);
  expect(swipe.move(200, 455)).toBe('u');
  expect(swipe.move(145, 455)).toBe('l');
  expect(swipe.move(145, 520)).toBe('d');
  expect(swipe.move(45, 520)).toBeUndefined();
  expect(swipe.move(255, 520)).toBeUndefined();
});
