import { expect, it } from 'vitest';
import html from '../index.html?raw';
import { SHOPS } from '../src/sim/shop';
import { elapsed } from '../src/hud';
import { ROUTES } from '../src/sim/route';

// Link scrapers read the document before the game runs.
const tags = Object.fromEntries(Array.from(
  html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)"/g),
  ([, key, value]) => [key, value]
));
const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
const [site, game] = JSON.parse(html.split('<script type="application/ld+json">')[1].split('</script>')[0])['@graph'];

it('describes the location, goal and free multiplayer game for search', () => {
  expect(html.match(/<title>([^<]+)<\/title>/)?.[1]).toMatch(/Cookie Run Club.*Kuala Lumpur/);
  expect(tags.description).toMatch(/friends.*Kuala Lumpur.*free browser game/i);
  expect(tags.description).toMatch(/20 Malaysian biscuits.*one mystery biscuit per run/);
  expect(html).toContain('href="/guide/"');
});

it('uses the public game URL and artwork for search and link previews', () => {
  expect(canonical).toBe('https://cookierun.club/');
  expect(tags['og:url']).toBe(canonical);
  expect(site.url).toBe(canonical);
  expect(site.mainEntity['@id']).toBe(game['@id']);
  expect(game).toMatchObject({
    '@type': 'VideoGame', name: site.name, url: canonical, description: tags.description,
    image: tags['og:image'], isAccessibleForFree: true,
  });
  expect(tags['og:title']).toBe(site.name);
  expect(tags['og:image']).toBe(canonical + 'og.jpg');
  expect(tags['twitter:card']).toBe('summary_large_image');
  for (const field of ['title','description','image','image:alt']) {
    expect(tags['og:' + field]).toBeTruthy();
    expect(tags['twitter:' + field]).toBe(tags['og:' + field]);
  }
});

it('promotes the collection and names each playable shop in the guide', () => {
  expect(tags['og:description']).toContain('Kuala Lumpur, collect 20 Malaysian biscuits');
  expect(tags['og:description']).toContain('challenge your friends to beat your time');
  expect(tags['og:description']).toContain('Play free. No download required.');
  const guide = html.split('<details id="guide"')[1].split('</details>')[0];
  for (const place of game.contentLocation) {
    expect(guide).toContain(place.name);
    expect(guide).toContain(place.containedInPlace.name);
  }
  for (const route of Object.values(ROUTES)) {
    expect(guide).toContain(route.km + ' km to ' + SHOPS[route.id].name);
  }
});

it('keeps all four clocks in the text guide in sync with the playable shops',()=>{
  const guide=html.split('<details id="guide"')[1].split('</details>')[0].replaceAll('&amp;', '&');
  for (const shop of Object.values(SHOPS)) {
    expect(guide).toContain(elapsed(shop.seconds)+' for '+shop.name);
    expect(guide).toContain(elapsed(shop.lastOrders)+' for '+shop.name);
  }
});
