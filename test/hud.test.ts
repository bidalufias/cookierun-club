import { describe, expect, it } from 'vitest';
import { distanceLabel, elapsed } from '../src/hud';
import { screens } from '../src/ui';

describe('portrait race display', () => {
  it('keeps elapsed time in whole seconds before the line', () => {
    expect([0, 9, 59.999, 60, 159.925].map(elapsed)).toEqual(['0:00', '0:09', '0:59', '1:00', '2:39']);
  });

  it('does not round up distance to the next milestone', () => {
    expect(distanceLabel(999.9, 3000)).toBe('999 m');
    expect(distanceLabel(1000, 3000)).toBe('1.00 km');
    expect(distanceLabel(1299.95, 3000)).toBe('1.29 km');
  });

  it.each([3000, 5000])('shows exact metres near the %i m line', finish => {
    expect(distanceLabel(finish - 50, finish)).toBe((finish - 50).toLocaleString('en') + ' m');
    expect(distanceLabel(finish - 0.1, finish)).toBe((finish - 1).toLocaleString('en') + ' m');
    expect(distanceLabel(finish + 1.1, finish)).toBe(finish.toLocaleString('en') + ' m');
  });

  it('has a single target for each control and a name for each sheet', () => {
    const ids = Array.from(screens.matchAll(/ id="([^"]+)"/g), match => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['hold', 'resume', 'run', 'again', 'r3', 'r5', 'selectRunner', 'copy','scoresBtn','postBtn','roomBtn','launch','hostRoom','joinRoom','submitTime']) expect(ids).toContain(id);
    const sheets = screens.match(/<section [^>]*role="dialog"[^>]*>/g) ?? [];
    expect(sheets.map(sheet => sheet.match(/ id="([^"]+)"/)?.[1]).sort()).toEqual([
      'board', 'book', 'club', 'details', 'entry', 'pause', 'room', 'routes', 'settings', 'sharing',
    ]);
    for (const sheet of sheets) expect(sheet).toMatch(/aria-label="[^"]+"/);
  });

  it('offers the route objective directly from the runner screen', () => {
    const selector = screens.match(/<button id="routeBtn"[^>]*>[\s\S]*?<\/button>/)?.[0] ?? '';
    expect(selector).toContain('aria-controls="routes"');
    expect(selector).toMatch(/<span id="reach">Reach <\/span><b id="goingTo"><\/b>.* before it closes!/);
    expect(screens).not.toMatch(/id="(?:ourStory|storyGo|toScore)"/);
  });
});
