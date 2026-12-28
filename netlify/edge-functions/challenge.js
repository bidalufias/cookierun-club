import { SHOP_NAMES } from '../../src/sim/shopNames.ts';

// Share previews must exist before any game JavaScript runs. Leave the user's
// URL (including attribution) and the replay in src/share.ts entirely alone.
// The route is declared in netlify.toml for both CLI and hosted builds.
export const config = { onError: 'bypass' };

const home = 'https://cookierun.club/';
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
// The two built-in route IDs are distances in km. Use the game's shop names
// so renaming a destination also updates previews of existing ghost links.
const courses = Object.fromEntries(Object.entries(SHOP_NAMES).map(([km, shop]) =>
  [km, { name: `${km} km race to ${shop}`, samples: Number(km) * 20 }]));

// Match the three encodings in unpackTrace. One sample represents 50 metres.
// These are player-supplied invitations, never a verified leaderboard result.
function sampleCount(ghost, route) {
  if (/^(?:[a-z0-9]{2}){1,110}$/.test(ghost)) return ghost.length / 2;
  const short = route === '3';
  if (short ? !/^2\.(?:[a-z0-9]{3}){1,60}$/.test(ghost)
            : !/^5\.(?:[A-Za-z0-9_-]{2}){1,160}$/.test(ghost)) return 0;
  const width = short ? 3 : 2;
  for (let i = 2; i < ghost.length; i += width) {
    const value = short ? parseInt(ghost.slice(i, i + 3), 36)
                        : alphabet.indexOf(ghost[i]) * 64 + alphabet.indexOf(ghost[i + 1]);
    if (value >= 431 * 5) return 0;
  }
  return (ghost.length - 2) / width;
}

function unsigned(value, max) {
  return /^\d{1,16}$/.test(value) && Number(value) <= max;
}

function clock(hundredths) {
  const tenths = Math.floor(hundredths / 10);
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`;
}

function invitation(params) {
  const r = params.get('r'), s = params.get('s'), g = params.get('g');
  if (!r || !g || g.length > 322 || !unsigned(s, Number.MAX_SAFE_INTEGER)) return;
  const v = params.get('v'), cv = params.get('cv'), drop = params.get('drop');
  if (v !== null && (!g.includes('.') || !/^(?:[3-9]|1[0-3])$/.test(v))) return;
  if (cv !== null && !unsigned(cv, 2147483647)) return;
  const single = Number(v) >= 11;
  if (drop !== null && (!single || !unsigned(drop, 0xffffffff))) return;
  const course = Object.hasOwn(courses, r) ? courses[r] : null;
  // Downloadable maps have no trusted name or distance until the game loads
  // their pinned catalogue. Never interpolate a slug as the name of a course.
  if (!course && !(single && Number(cv) > 0 && /^m-[a-z0-9][a-z0-9-]{0,29}$/.test(r))) return;
  const samples = sampleCount(g, r);
  if (!samples || (course && samples > course.samples + 1)) return;

  const runner = (params.get('n') || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14).trim();
  const maximum = single ? 1 : r === '5' && Number(v) >= 5 ? 15 : 10;
  const count = unsigned(params.get('c'), Number.MAX_SAFE_INTEGER) ? Math.min(Number(params.get('c')), maximum) : 0;
  const t = params.get('t');
  const finished = unsigned(t, 999999) && Number(t) > 0 && samples >= (course?.samples ?? 50);
  const target = runner || 'a friend';
  const title = `Can you beat ${target} in ${course ? 'the ' + course.name : 'this race'}? | Cookie Run Club`;
  const result = finished ? `finished in ${clock(Number(t))}` : `reached ${samples * 50} m`;
  const description = `${runner || 'A friend'} ${result} and collected ${count} cookie${count === 1 ? '' : 's'}. Race their ghost on the same course for free.`;

  // Give link scrapers a distinct URL per ghost, without copying arbitrary
  // tracking parameters, debug switches or the request's hostname into HTML.
  const share = new URLSearchParams({ r, s, g, c: String(count) });
  if (v !== null) share.set('v', v);
  if (drop !== null) share.set('drop', drop);
  if (cv !== null) share.set('cv', cv);
  if (finished) share.set('t', t);
  if (runner) share.set('n', runner);
  return { title, description, url: home + '?' + share };
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => value.replace(/[&<>"']/g, c => entities[c]);

function render(html, { title, description, url }) {
  const fields = {
    description, robots: 'noindex, follow, max-image-preview:large',
    'og:title': title, 'og:description': description, 'og:url': url, 'og:image': home + 'og.jpg',
    'twitter:title': title, 'twitter:description': description, 'twitter:image': home + 'og.jpg',
  };
  // Replace only the application's own head tags. Keep the canonical homepage,
  // image dimensions, accessible alt text, JSON-LD and entire body intact.
  return html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => head
    .replace(/<title>[^<]*<\/title>/i, () => `<title>${escape(title)}</title>`)
    .replace(/<meta\b[^>]*>/gi, tag => {
      const key = tag.match(/\s(?:property|name)=["']([^"']+)["']/i)?.[1];
      if (!Object.hasOwn(fields, key)) return tag;
      return tag.replace(/\scontent=(?:"[^"]*"|'[^']*')/i, () => ` content="${escape(fields[key])}"`);
    }));
}

export default async function challenge(request, context) {
  const url = new URL(request.url);
  if (url.pathname !== '/' || !['GET', 'HEAD'].includes(request.method) || !url.searchParams.has('g')) return;
  const card = invitation(url.searchParams);
  if (!card) return;
  const response = await context.next();
  if (response.status !== 200 || !/^text\/html\b/i.test(response.headers.get('content-type') || '')) return response;
  const headers = new Headers(response.headers);
  for (const key of ['content-length', 'content-encoding', 'etag', 'last-modified', 'accept-ranges', 'content-md5']) {
    headers.delete(key);
  }
  headers.set('Cache-Control', 'private, no-store');
  headers.set('Netlify-CDN-Cache-Control', 'no-store');
  headers.set('X-Robots-Tag', 'noindex, follow');
  const body = request.method === 'HEAD' ? null : render(await response.text(), card);
  return new Response(body, { headers });
}
