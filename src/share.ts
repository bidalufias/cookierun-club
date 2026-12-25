import { ROUTES, isRoute, type RouteId } from './sim/route';
import { TRACE } from './sim/sim';

export type Trace = { t: number; lane: number }[];
export interface Challenge { route: RouteId; seed: number; name: string; eggs: number; trace: Trace; /** seconds, only if they finished */ time: number | null }

/** A whole run in 120 to 200 characters: per 50 m, how long it took and which lane. */
export const packTrace = (tr: Trace) => {
  let p = 0;
  return tr.map((s) => { const q = Math.max(0, Math.min(430, Math.round((s.t - p) * 20))); p += q / 20; return (q * 3 + s.lane + 1).toString(36).padStart(2, '0'); }).join('');
};
export function unpackTrace(s: string): Trace {
  if (!/^([0-9a-z]{2}){1,110}$/.test(s)) return [];
  let t = 0;
  return s.match(/../g)!.map((c) => { const v = parseInt(c, 36); t += Math.floor(v / 3) / 20; return { t, lane: (v % 3) - 1 }; });
}
/** Where a recorded runner is at time `t`. */
export function ghostAt(tr: Trace, t: number) {
  const i = tr.findIndex((s) => s.t > t);
  if (i < 0) return { d: tr.length * TRACE, lane: tr.at(-1)?.lane ?? 0, over: true };
  const a = i ? tr[i - 1] : { t: 0, lane: 0 }, k = (t - a.t) / Math.max(0.01, tr[i].t - a.t);
  return { d: (i + k) * TRACE, lane: a.lane + (tr[i].lane - a.lane) * Math.min(1, k * 3), over: false };
}

/** A link that puts a friend on the exact same route, racing your ghost. */
export function challengeUrl(c: Challenge) {
  const p = new URLSearchParams({ r: c.route, s: String(c.seed), g: packTrace(c.trace), c: String(c.eggs) });
  if (c.time !== null) p.set('t', String(Math.round(c.time * 100)));
  if (c.name) p.set('n', c.name);
  return `${location.origin}/?${p}`;
}
export function readChallenge(search = location.search): Challenge | null {
  const p = new URLSearchParams(search), route = p.get('r'), seed = Number(p.get('s')), trace = unpackTrace(p.get('g') ?? '');
  if (!isRoute(route) || !p.get('s') || !Number.isSafeInteger(seed) || seed < 0 || !trace.length) return null;
  const t = Number(p.get('t')), c = Number(p.get('c'));
  return {
    route, seed, trace, time: t > 0 && t < 1e6 && trace.length * TRACE >= ROUTES[route].finish ? t / 100 : null,
    eggs: Number.isInteger(c) ? Math.max(0, Math.min(10, c)) : 0,
    name: (p.get('n') ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14),
  };
}
export const clock = (t: number) => `${Math.floor(t / 60)}:${(Math.floor(t * 10) / 10 % 60).toFixed(1).padStart(4, '0')}`;

/** 9:16, so it drops straight into Stories and TikTok. */
export function shareCard(shot: HTMLCanvasElement, o: { big: string; km: number; line: string; found: number[]; name: string; cookie: (g: CanvasRenderingContext2D, k: number, x: number, y: number, r: number, on: boolean) => void }) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const g = c.getContext('2d')!;
  const s = Math.max(1080 / shot.width, 1920 / shot.height), w = shot.width * s, h = shot.height * s; g.drawImage(shot, (1080 - w) / 2, (1920 - h) / 2, w, h);
  // the shot arrives with its lower third already left as bare paper, ready to be written on
  const T = (s: string, y: number, z: number, col: string, font = '"Caveat Brush"', max = 940) => { g.font = `400 ${z}px ${font}, "Patrick Hand", sans-serif`; g.textAlign = 'center'; g.fillStyle = col; g.fillText(s, 540, y, max); };
  g.shadowColor = 'rgba(42,32,54,.55)'; g.shadowBlur = 26; g.shadowOffsetY = 5; T('Cookie Run Club', 170, 132, '#fffaf0'); g.shadowColor = 'transparent';
  T(o.big, 1545, 250, '#33262e'); T(o.line, 1628, 62, '#c93722');
  for (let i = 0; i < 10; i++) o.cookie(g, i, 112 + i * 95, 1712, 40, o.found.includes(i));
  T(`${o.name ? o.name + ' found' : 'Found'} ${o.found.length} of 10 cookies on KL’s ${o.km} km`, 1812, 50, '#33262e', '"Patrick Hand"'); T(`Race me: ${location.host}`, 1874, 46, '#33262e', '"Patrick Hand"');
  return c;
}
export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('no image'))), 'image/jpeg', 0.9));
