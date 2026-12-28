import { ROUTES, isRoute, type RouteId } from './sim/route';
import { SETS, ORIGINAL } from './sim/collection';
import { revision } from './content';
import { TRACE } from './sim/sim';
import { CURRENT_RULES, type Rules } from './sim/course';

export type Trace = { t: number; lane: number }[];
export interface Challenge { draw?:number; legacy?: boolean; rules?: Rules; route: RouteId; seed: number; name: string; eggs: number; trace: Trace; /** seconds, only if they finished */ time: number | null }

// Keep unprefixed three-lane ghosts and existing 2. short-loop links.
// A 5. pair holds a 20 Hz time delta and one of five lanes in 12 bits.
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function packTrace(tr:Trace,wide=tr.some(s=>Math.abs(s.lane)>1),route:RouteId=tr.length>60?'5':'3') {
  let p=0;
  const long=wide && route!=='3';
  return (long?'5.':wide?'2.':'')+tr.map(s=>{
    const q=Math.max(0,Math.min(430,Math.round((s.t-p)*20)));
    p+=q/20;
    const v=wide?q*5+s.lane+2:q*3+s.lane+1;
    return long?alphabet[v>>6]+alphabet[v&63]:v.toString(36).padStart(wide?3:2,'0');
  }).join('');
}
export function unpackTrace(s:string):Trace {
  const long=s.startsWith('5.'), wide=long || s.startsWith('2.');
  if(wide) s=s.slice(2);
  const valid=long ? /^([a-zA-Z0-9_-]{2}){1,160}$/ : wide ? /^([0-9a-z]{3}){1,60}$/ : /^([0-9a-z]{2}){1,110}$/;
  if(!valid.test(s)) return [];
  const base=wide?5:3, samples=s.match(wide && !long ? /.../g : /../g)!;
  const values=samples.map(c=>long?alphabet.indexOf(c[0])*64+alphabet.indexOf(c[1]):parseInt(c,36));
  if(wide && values.some(v=>v>=431*5)) return [];
  let t=0;
  return values.map(v=>{t+=Math.floor(v/base)/20; return {t,lane:v%base-(wide?2:1)};});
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
  const p = new URLSearchParams({ r: c.route, s: String(c.seed), g: packTrace(c.trace,!c.legacy,c.route), c: String(c.eggs) });
  if (!c.legacy && c.rules!==2) p.set('v',String(c.rules ?? CURRENT_RULES));
  if(c.draw!==undefined&&!c.legacy)p.set('drop',String(c.draw));
  if(revision && !c.legacy)p.set('cv',String(revision));
  if (c.time !== null) p.set('t', String(Math.round(c.time * 100)));
  if (c.name) p.set('n', c.name);
  p.set('utm_source','challenge');
  p.set('utm_medium','share');
  p.set('utm_campaign','CRC012');
  // This ID belongs only to this link. Never use the device or race ticket.
  if (typeof window !== 'undefined' && typeof globalThis.crypto?.randomUUID==='function' &&
      document.getElementById('gameAnalytics')?.getAttribute('aria-pressed')==='true') {
    const ref = crypto.randomUUID();
    p.set('ref',ref);
    window.dispatchEvent(new CustomEvent('crc:challenge',{detail:ref}));
  }
  return `${location.origin}/?${p}`;
}
export function readChallenge(search = location.search): Challenge | null {
  const p = new URLSearchParams(search), route = p.get('r'), seed = Number(p.get('s')), trace = unpackTrace(p.get('g') ?? '');
  if (!isRoute(route) || !p.get('s') || !Number.isSafeInteger(seed) || seed < 0 || !trace.length) return null;
  const t = Number(p.get('t')), c = Number(p.get('c'));
  const version=p.get('g')!.split('.');
  const wide=version.length===2;
  if(wide && version[0] !== (route==='3'?'2':'5')) return null;
  if(p.has('cv')&&Number(p.get('cv'))!==revision)return null;
  if(trace.length*TRACE>ROUTES[route].finish+TRACE)return null;
  const tag=p.get('v');
  const editions:Record<string,Rules>={'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,'10':10,'11':11,'12':12,[CURRENT_RULES]:CURRENT_RULES};
  if(tag!==null && (!wide || !Object.hasOwn(editions,tag))) return null;
  const rules:Rules|undefined = !wide ? undefined : tag===null ? 2 : editions[tag];
  const single=rules!==undefined && rules>=11;
  if(route!=='3' && route!=='5' && !single)return null;
  const draw=p.has('drop') ? Number(p.get('drop')) : undefined;
  if(draw!==undefined && (!Number.isInteger(draw)||draw<0||draw>0xffffffff||!single))return null;
  return {
    ...(draw!==undefined?{draw}:{}),legacy: !wide, rules, route, seed, trace, time: t > 0 && t < 1e6 && trace.length * TRACE >= ROUTES[route].finish ? t / 100 : null,
    eggs: Number.isInteger(c) ? Math.max(0, Math.min(single ? 1 : rules && rules>=5 ? (ROUTES[route].menu?.recipes??SETS[route]).length : ORIGINAL.length, c)) : 0,
    name: (p.get('n') ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14),
  };
}
export const clock = (t: number) => `${Math.floor(t / 60)}:${(Math.floor(t * 10) / 10 % 60).toFixed(1).padStart(4, '0')}`;

export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('no image'))), 'image/jpeg', 0.9));
