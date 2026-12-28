import {vi,it,expect,beforeEach,afterEach} from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import challenge, { config } from '../netlify/edge-functions/challenge.js';
import { challengeUrl, readChallenge, clock, packTrace } from '../src/share';
import { SHOPS } from '../src/sim/shop';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const templates = [html];
const dist = new URL('../dist/index.html', import.meta.url);
if (existsSync(dist)) templates.push(readFileSync(dist, 'utf8'));
const origin = 'https://cookierun.club';
const ghost = (samples        ) => Array.from({ length: samples }, (_, i) => ({ t: (i+1)*1.83, lane: 0 }));

function fixture(template = html) {
  return { next: vi.fn(async () => new Response(template, { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Content-Length': '1440', 'Content-Encoding': 'br',
    'ETag': 'home', 'Cache-Control': 'public', 'Referrer-Policy': 'same-origin',
  }})) };
}

function getTags(markup        ) {
  const fields = Array.from(markup.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]+)"/g),
    ([,key,value]) => [key,value]);
  expect(new Set(fields.map(([key]) => key)).size).toBe(fields.length);
  return Object.fromEntries(fields);
}

beforeEach(() => vi.stubGlobal('location', { origin }));
afterEach(() => vi.unstubAllGlobals());

for (const route of ['3', '5']         ) {
  it('renders a complete ' + route + ' km link from the game and preserves the replay and attribution', async () => {
    const trace = ghost(20 * Number(route)), time = trace.at(-1) .t;
    const input = new URL(challengeUrl({route, seed: 147, draw: 789, name:'Aisyah', eggs:1, trace, time}));
    input.searchParams.set('utm_campaign','CRC004');
    input.searchParams.set('utm_source','x');
    input.searchParams.set('utm_medium','social');
    input.searchParams.set('crc_debug','1');
    const request = new Request(input);
    for (const template of templates) {
      const context = fixture(template);
      const response = await challenge(request, context);
      expect(context.next).toHaveBeenCalledExactlyOnceWith();
      expect(request.url).toBe(input.href);
      expect(response.status).toBe(200);
      expect(response.headers.get('x-robots-tag')).toContain('noindex');
      expect(response.headers.get('cache-control')).toContain('no-store');
      expect(response.headers.get('referrer-policy')).toBe('same-origin');
      for (const key of ['content-length','content-encoding','etag']) expect(response.headers.has(key)).toBe(false);
      const output = await response.text(), tags = getTags(output);
      expect(output.split('</head>')[1]).toBe(template.split('</head>')[1]);
      expect(output).toContain('<link rel="canonical" href="https://cookierun.club/"');
      expect(tags.robots).toContain('noindex');
      expect(tags['og:title']).toContain('Aisyah');
      expect(tags['og:title']).toContain(`${route} km race to ${SHOPS[route].name}`);
      expect(tags.description).toContain(clock(time));
      expect(tags.description).toContain('1 cookie.');
      expect(tags.description).toEqual(tags['og:description']);
      expect(tags['og:image']).toEqual(origin + '/og.jpg');
      for (const field of ['title','description','image','image:alt']) {
        expect(tags['twitter:'+field]).toBe(tags['og:'+field]);
      }
      expect(tags['og:url']).toContain('&amp;');
      expect(tags['og:url']).not.toMatch(/utm_|crc_debug/);
      const publicLink = new URL(tags['og:url'].replaceAll('&amp;', '&'));
      expect(readChallenge(publicLink.search)).toEqual(readChallenge(input.search));
    }
  });
}

it('bypasses ordinary pages, non-GETs, malformed metadata, impossible ghosts and unknown rules', async () => {
  const routes = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  expect(routes).toContain('function = "challenge"');
  expect(routes).toContain('path = "/"');
  expect(config.onError).toBe('bypass');
  for (const path of ['','?r=3&n=Eve','?utm_source=x','?book=1','assets/game.js?r=3&g=1a&s=1',
    '?r=__proto__&s=3&g=1a','?r=3&g=1a','?r=3&s=-4&g=1a','?r=3&s=1&g=5.AA',
    '?r=5&s=1&g=5.__','?r=3&s=1&g=2.zzz','?r=3&s=1&g=2.000&v=999',
    '?r=3&s=1&g=2.000&v=13&drop=-1','?r=3&s=1&g=2.000&v=13&cv=99999999999',
    '?r=3&s=1&g='+'ab'.repeat(62),'?r=5&s=1&g=5.'+'AA'.repeat(200)]) {
    const ctx = fixture();
    expect(await challenge(new Request(origin + '/' + path), ctx)).toBeUndefined();
    expect(ctx.next).not.toHaveBeenCalled();
  }
  expect(await challenge(new Request(origin+'/?r=3&s=1&g=1a',{ method:'POST' }),fixture())).toBeUndefined();
});

it('does not reflect markup, arbitrary query parameters or a spoofed hostname and bounds counts and name', async () => {
  const query = new URLSearchParams({ r:'3', s:'5', g:'2.000', v:'13', c:'999', t:'2561',
    n:'Zahra\"</title><script>bad()</script>', utm_content:'<script>alert(9)</script>' });
  const markup = await (await challenge(new Request('https://example.invalid/?'+query), fixture())).text();
  const tags = getTags(markup);
  expect(tags['og:title']).toContain(readChallenge('?'+query)?.name);
  expect(markup).not.toMatch(/example\.invalid|<script>bad|<script>alert/);
  expect(tags.description).toContain('reached 50 m');
  expect(tags.description).toContain('1 cookie.');
  expect(tags['og:url']).toMatch(/^https:\/\/cookierun\.club\//);
  expect(tags['og:url']).not.toContain('&amp;t=');
});

it('supports anonymous legacy links, prior multi-cookie rules and catalogue ghosts', async () => {
  const legacy = await challenge(new Request(origin+'/?r=3&s=5&g=1a&c=999'),fixture());
  const legacyTags = getTags(await legacy.text());
  expect(legacyTags.description).toContain('A friend reached 50 m and collected 10 cookies.');
  const prior = await challenge(new Request(origin+'/?r=5&s=3&v=10&c=15&g=5.AA'),fixture());
  expect(getTags(await prior.text()).description).toContain('15 cookies.');
  const custom = await challenge(new Request(origin+'/?r=m-riverside&cv=2&s=1&v=11&g='+packTrace(ghost(70),true,'5')+'&t=12810&n=喜悦&c=1'),fixture());
  const customTags = getTags(await custom.text());
  expect(customTags.description).toContain('喜悦 finished in 2:08.1');
  expect(customTags['og:url']).toContain('&amp;cv=2');
  expect(customTags['og:title']).not.toContain('riverside');
});

it('respects the response type and status, and supports HEAD', async () => {
  const input = origin + '/?r=3&s=1&g=1a';
  for (const upstream of [new Response('unavailable',{status:503}), new Response('text only')]) {
    const output = await challenge(new Request(input), { next: async () => upstream });
    expect(output).toBe(upstream);
  }
  const head = await challenge(new Request(input,{method:'HEAD'}),fixture());
  expect(head.body).toBeNull();
  expect(head.headers.get('x-robots-tag')).toContain('noindex');
});
