import { readFileSync, existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LOOKS, attributes } from '../src/runners';
import { COOKIES, locationOf } from '../src/sim/collection';
import { DROPS } from '../src/sim/drops';
import { SHOPS } from '../src/sim/shop';
import { elapsed } from '../src/hud';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const guide = read('public/guide/index.html');
const cards = key => Array.from(guide.matchAll(/<article class="([^"]+)"[^>]*>[\s\S]*?<\/article>/g))
  .filter(([,name]) => name === key).map(([card]) => card);

it('publishes an indexable static guide, links both ways and includes no executable scripts', () => {
  expect(read('public/sitemap.xml')).toContain('<loc>https://cookierun.club/guide/</loc>');
  expect(read('src/ui.ts')).toMatch(/id="analyticsInfo"[\s\S]*?href="\/guide\/#privacy"/);
  expect(guide).toContain('href="/"');
  expect(guide).toContain('rel="canonical" href="https://cookierun.club/guide/"');
  expect(guide).toContain('name="robots" content="index, follow');
  expect(guide).not.toMatch(/<script(?! type="application\/ld\+json")/);
  expect(JSON.parse(guide.split('<script type="application/ld+json">')[1].split('</script>')[0]).url)
    .toBe('https://cookierun.club/guide/');
  for (const [,anchor] of guide.matchAll(/href="#([^"]+)"/g)) expect(guide).toContain('id="' + anchor + '"');
  for (const [,path] of guide.matchAll(/(?:href="|src="|url\()((?:\.\/|\/)[^"?\)]+\.(?:svg|webp|jpg|woff2))/g)) {
    const file = new URL('../public/' + (path.startsWith('/') ? path.slice(1) : 'guide/' + path), import.meta.url);
    expect(existsSync(file), path).toBe(true);
  }
});

it('matches both route clocks and all 30 ratings to the game', () => {
  for (const [id, shop] of Object.entries(SHOPS)) {
    const card = cards('route').find(content => content.includes('map-' + id + '.svg'));
    expect(card).toContain(`<h3>${id} km to ${shop.name}</h3>`);
    expect(card).toContain(shop.location);
    expect(card).toContain('>' + elapsed(shop.seconds) + '</dd>');
    expect(card).toContain('>' + elapsed(shop.lastOrders) + '</dd>');
  }
  expect(cards('runner')).toHaveLength(LOOKS.length);
  LOOKS.forEach(({bib, name, ratings}, i) => {
    const card = cards('runner')[i];
    expect(card).toContain('data-bib="' + bib + '"');
    expect(card).toContain('--face:' + i * 20 + '%');
    expect(card).toContain('<h3>' + name + '</h3>');
    const entries = Array.from(card.matchAll(/<dt>(\w+)<\/dt><dd[^>]*>(\d)<\/dd>/g),
      ([,label,value]) => [label.toLowerCase(), Number(value)]);
    expect(entries).toEqual(attributes.map(key => [key, ratings[key]]));
  });
});

it('lists each biscuit once with its actual rarity, probability, reward and route availability', () => {
  const listed = [];
  for (const [tier, {odds, duplicate}] of Object.entries(DROPS)) {
    const card = cards('tier').find(content => content.includes('<h3>' + tier + '</h3>'));
    expect(card).toContain('<b>' + odds + '%</b>');
    expect(card).toContain('>' + duplicate + ' banked chips for a duplicate');
    for (const [,name,route] of card.matchAll(/<li>([^<]+)<span>([^<]+)<\/span><\/li>/g)) {
      const cookie = COOKIES.find(c => c.name === name);
      expect(cookie?.rarity, name).toBe(tier);
      const maps = locationOf(cookie.id);
      expect(route).toBe(maps.length === 2 ? 'Both routes' : maps[0] + ' km');
      listed.push(name);
    }
  }
  expect(listed.sort()).toEqual(COOKIES.map(c => c.name).sort());
});

it('describes privacy controls, site logs and expiry on new writes', () => {
  const privacy = guide.split('<section id="privacy">')[1].split('</section>')[0];
  for (const phrase of ['Gameplay analytics in Settings','Do Not Track','Global Privacy Control',
    'random IDs','campaign','90 days','new events','Netlify','Challenge links']) expect(privacy).toContain(phrase);
});
