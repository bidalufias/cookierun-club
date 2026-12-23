import { FINISH } from './sim/course';
import { TRACE } from './sim/sim';

export type Trace = { t: number; lane: number }[];
export interface Challenge { seed: number; name: string; eggs: number; trace: Trace; /** seconds, only if they finished */ time: number | null }

/** A whole run in about 100 characters: per 50 m, how long it took and which lane. */
export const packTrace = (tr: Trace) => {
  let p = 0;
  return tr.map((s) => { const q = Math.max(0, Math.min(430, Math.round((s.t - p) * 20))); p += q / 20; return (q * 3 + s.lane + 1).toString(36).padStart(2, '0'); }).join('');
};
export function unpackTrace(s: string): Trace {
  if (!/^([0-9a-z]{2}){1,60}$/.test(s)) return [];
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

/** A link that puts a friend on the exact same street, racing your ghost. */
export function challengeUrl(c: Challenge) {
  const p = new URLSearchParams({ s: String(c.seed), g: packTrace(c.trace), c: String(c.eggs) });
  if (c.time !== null) p.set('t', String(Math.round(c.time * 100)));
  if (c.name) p.set('n', c.name);
  return `${location.origin}/?${p}`;
}
export function readChallenge(search = location.search): Challenge | null {
  const p = new URLSearchParams(search), seed = Number(p.get('s')), trace = unpackTrace(p.get('g') ?? '');
  if (!p.get('s') || !Number.isSafeInteger(seed) || seed < 0 || !trace.length) return null;
  const t = Number(p.get('t')), c = Number(p.get('c'));
  return {
    seed, trace, time: t > 0 && t < 1e6 && trace.length * TRACE >= FINISH ? t / 100 : null,
    eggs: Number.isInteger(c) ? Math.max(0, Math.min(10, c)) : 0,
    name: (p.get('n') ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14),
  };
}
export const clock = (t: number) => `${Math.floor(t / 60)}:${(Math.floor(t * 10) / 10 % 60).toFixed(1).padStart(4, '0')}`;

/** 9:16, so it drops straight into Stories and TikTok. */
export function shareCard(shot: HTMLCanvasElement, o: { big: string; line: string; found: number[]; name: string; cookie: (g: CanvasRenderingContext2D, k: number, x: number, y: number, r: number, on: boolean) => void }) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const g = c.getContext('2d')!;
  const s = Math.max(1080 / shot.width, 1920 / shot.height), w = shot.width * s, h = shot.height * s; g.drawImage(shot, (1080 - w) / 2, (1920 - h) / 2, w, h);
  let f = g.createLinearGradient(0, 0, 0, 620); f.addColorStop(0, 'rgba(8,5,14,.8)'); f.addColorStop(1, 'rgba(8,5,14,0)'); g.fillStyle = f; g.fillRect(0, 0, 1080, 620);
  f = g.createLinearGradient(0, 1080, 0, 1920); f.addColorStop(0, 'rgba(8,5,14,0)'); f.addColorStop(0.55, 'rgba(8,5,14,.92)'); g.fillStyle = f; g.fillRect(0, 1080, 1080, 840);
  const T = (s: string, x: number, y: number, z: number, col: string, wt = 800, max = 940) => { g.font = `italic ${wt} ${z}px "Barlow Condensed"`; g.fillStyle = col; g.fillText(s, x, y, max); };
  T('COOKIE RUN CLUB', 70, 165, 92, '#fff'); T(`${o.name ? o.name.toUpperCase() + ' · ' : ''}KUALA LUMPUR`, 70, 235, 50, '#ffb84d', 700);
  T(o.big, 62, 1520, 300, '#fff'); T(o.line, 70, 1608, 64, '#ffb84d', 700);
  for (let i = 0; i < 10; i++) o.cookie(g, i, 112 + i * 95, 1716, 40, o.found.includes(i));
  T(`${o.found.length} of 10 hidden cookies. Beat me: ${location.host}`, 70, 1850, 46, '#fff', 600);
  return c;
}
export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('no image'))), 'image/jpeg', 0.9));
