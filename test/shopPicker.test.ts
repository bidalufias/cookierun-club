import { expect, it } from 'vitest';
import { screens, routeName } from '../src/ui';
import { COOKIES, SETS } from '../src/sim/collection';
import { SHOPS } from '../src/sim/shop';
import { ROUTES } from '../src/sim/route';
import { shopfront } from '../src/shopArt';


const picker = screens.split('id="routes"')[1].split('</section>')[0];
it('starts on Standard and reserves one gold stamp for each shop and the result',()=>{
  expect(picker).toMatch(/id="standard" aria-pressed="true"/);
  expect(picker).toMatch(/id="lastOrders" aria-pressed="false" disabled/);
  expect(screens.match(/class="orderStamp" hidden role="img" aria-label="Last Order gold stamp"/g)).toHaveLength(3);
});
it('offers one shop at a time, explains both clocks, and keeps the action clear',()=>{
  expect(picker).toContain('aria-roledescription="carousel"');
  expect(picker).toContain('aria-label="Previous shop"');
  expect(picker).toContain('aria-label="Next shop"');
  expect(picker.match(/aria-roledescription="slide"/g)).toHaveLength(Object.keys(SHOPS).length);
  expect(picker).toContain('Get your cookie before the timer runs out!');
  expect(picker).toContain('Get your cookie before the shop closes!');
  expect(picker.split('id="selectRoute"')[1]).not.toContain('OpenStreetMap');
  const tabs=screens.split('id="tracks"')[1].split('</div>')[0];
  for(const shop of Object.values(SHOPS))expect(tabs).toContain(shop.name);
  expect(tabs).not.toContain(' km');
});
for (const { id, km } of Object.values(ROUTES)) {
  const shop = SHOPS[id];
  it(`leads with ${shop.name} and matches its artwork, signature and route to the race`, () => {
    const card = picker.match(new RegExp(`<article id="r${id}".*?</article>`, 's'))![0];
    const text = card.split('class="shopDetails"')[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    expect(card).toContain('of '+Object.keys(SHOPS).length+'" hidden>');
    expect(text.indexOf(shop.name)).toBeLessThan(text.indexOf(routeName(id)));
    expect(text).toContain(shop.name);
    expect(text).toContain(`${routeName(id)} · ${km} km`);
    expect(card).toContain(`src="${shopfront[id]}"`);
    expect(card).toContain(`alt="${routeName(id)} route map"`);
    expect(SETS[id].at(-1)).toBe(shop.signature);
    expect(COOKIES[shop.signature].story).toContain(shop.name);
    expect(text).toContain('Signature ' + COOKIES[shop.signature].name);
  });
}
