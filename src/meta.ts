import { DROPS } from './sim/drops';
import { COOKIES, ORIGINAL, RECIPES, SETS } from './sim/collection';
import { ROUTES, isRoute, mapKey, type RouteId } from './sim/route';

/** Everything that outlives a run: the chip bank, the cookie book, the daily streak and the three missions in play. */
type ShopWins = Partial<Record<RouteId, 'standard' | 'gold'>>;
export type DropRecord = {count:number; firstDay?:number; firstShop?:RouteId};
export type Pickup = {id:number; bonus:number};
export interface Save { drops:Record<number,DropRecord>; chips: number; book: Record<string, number[]>; stars: Record<string, number>; shopWins: ShopWins; streak: number; day: number; active: { i: number; n: number }[]; next: number }
export interface RunStats { pickup?:Pickup; route: RouteId; previousPace?: boolean; shopMode?: 'standard' | 'lastOrders'; done: boolean; time: number; d: number; chips: number; cookies: number[]; nears: number; smashes: number; jumps: number; rolls: number; rushes: number; hearts: number }
type Stat = 'chips' | 'jumps' | 'rolls' | 'nears' | 'smashes' | 'rushes' | 'cookies' | 'finish3' | 'finish5' | 'clean' | 'par';
interface Mission { stat: Stat; goal: number; text: string; reward: number; /** Adds up over many runs, rather than needing it all in one. */ total?: boolean }

/** Seconds. Beating this earns the third star. */
export const PAR: Record<RouteId, number> = { 3: 164, 5: 251 };
const earlierPar: Record<RouteId, number> = { 3: 170, 5: 265 };
export const parSeconds = (r: Pick<RunStats, 'route' | 'previousPace'>) => (r.previousPace ? earlierPar : PAR)[r.route];
const beatPar = (r: RunStats) => r.done && r.time < parSeconds(r) - 1e-8;
export const MISSIONS: Mission[] = [
  { stat: 'chips', goal: 150, text: 'Grab # choc chips in one run', reward: 100 },
  { stat: 'jumps', goal: 20, text: 'Jump # times', reward: 100, total: true },
  { stat: 'cookies', goal: 1, text: 'Find a hidden cookie', reward: 150 },
  { stat: 'rolls', goal: 15, text: 'Roll # times', reward: 100, total: true },
  { stat: 'nears', goal: 5, text: '# near misses in one run', reward: 150 },
  { stat: 'finish3', goal: 1, text: 'Finish the 3 km', reward: 300 },
  { stat: 'chips', goal: 1500, text: 'Bank # choc chips', reward: 300, total: true },
  { stat: 'rushes', goal: 2, text: 'Sugar Rush twice in one run', reward: 200 },
  { stat: 'smashes', goal: 10, text: 'Smash # things in a Sugar Rush', reward: 200, total: true },
  { stat: 'cookies', goal: 3, total:true, text: 'Collect # special cookies', reward: 250 },
  { stat: 'clean', goal: 1, text: 'Finish without losing a heart', reward: 400 },
  { stat: 'finish5', goal: 1, text: 'Finish the 5 km', reward: 400 },
  { stat: 'chips', goal: 600, text: 'Grab # choc chips in one run', reward: 300 },
  { stat: 'nears', goal: 12, text: '# near misses in one run', reward: 300 },
  { stat: 'par', goal: 1, text: 'Beat the par time', reward: 500 },
  { stat: 'cookies', goal: 6, total:true, text: 'Collect # special cookies', reward: 500 },
  { stat: 'chips', goal: 5000, text: 'Bank # choc chips', reward: 600, total: true },
  { stat: 'cookies', goal: 10, total:true, text: 'Collect # special cookies', reward: 1000 },
];
const RANKS = ['Newcomer', 'Jogger', 'Pacer', 'Road Runner', 'Tempo Chaser', 'Night Owl', 'City Sprinter', 'Marathoner', 'Club Captain', 'KL Legend'];

export const fresh = (): Save => ({ drops:{}, chips: 0, book: {}, stars: {}, shopWins:{}, streak: 0, day: 0, active: [0, 1, 2].map((i) => ({ i, n: 0 })), next: 3 });
export const canPlayLastOrders = (s: Save, id: RouteId) => s.shopWins[id] === 'standard' || s.shopWins[id] === 'gold';
/** Reads a save back, however old or mangled. */
export function load(raw: string | null, bests: Record<string,{time:number|null;d:number}> = {}): Save {
  try {
    const s = JSON.parse(raw ?? '{}') as Partial<Save>, f = fresh(), int = (v: unknown) => (Number.isFinite(v) && (v as number) >= 0 ? Math.floor(v as number) : 0);
    const active = Array.isArray(s.active) && s.active.length === 3 && s.active.every((a) => Number.isInteger(a?.i) && a.i >= 0) ? s.active.map((a) => ({ i: a.i, n: int(a.n) })) : f.active;
    const ids = (o: unknown, max: number) => {
      const entries=Object.entries(o && typeof o==='object'?o:{});
      return Object.fromEntries(entries.filter(([k])=>isRoute(k)).map(([k,v])=>{
        const valid=(n:number)=>Number.isInteger(n)&&(SETS[k as RouteId].includes(n) ||
          ((k==='3'||k==='5')&&ORIGINAL.some(c=>c===n)));
        return [k,max ? Math.min(max,int(v)) : [...new Set(Array.isArray(v)?v.filter(valid):[])]];
      }));
    };
    // Route stars predate closing times. Only a finished timed shop run is
    // evidence of an earlier win. Never infer a gold stamp from a fast time.
    const shopWins: ShopWins={};
    for(const id of Object.keys(ROUTES).filter(isRoute)) {
      const win=s.shopWins?.[id];
      if(win==='standard'||win==='gold') shopWins[id]=win;
      else if(Object.entries(bests ?? {}).some(([key,b])=>key.startsWith(id) && /^v(?:[6-9]|10|11)-\d+$/.test(key.slice(id.length))
        && b?.d===ROUTES[id].finish && typeof b.time==='number' && Number.isFinite(b.time) && b.time>0)) shopWins[id]='standard';
    }
    const book=ids(s.book,0) as Save['book'],drops:Save['drops']={};
    for(const id of new Set(Object.values(book).flat())){
      const row=s.drops?.[id],day=int(row?.firstDay),shop=row?.firstShop;
      // Old albums recorded presence only. Never invent a first date or shop.
      drops[id]={count:Math.max(1,int(row?.count)),...(day>=20000101 && day<=29991231?{firstDay:day}:{}),
        ...(shop && isRoute(shop) && book[shop]?.includes(id)?{firstShop:shop}:{})};
    }
    return { drops, chips: int(s.chips), book, stars: ids(s.stars, 3) as Record<string, number>, shopWins, streak: int(s.streak), day: int(s.day), active, next: Math.max(3, int(s.next)) };
  } catch { return fresh(); }
}
// Offline fallback or a shared ghost may have loaded an older catalogue.
// Preserve newer discoveries on disk without displaying unknown IDs.
export function writeSave(save:Save,previous:string|null) {
  let old:Partial<Save>={};
  try {old=JSON.parse(previous??'{}')??{};}catch{ /* No valid previous save */ }
  const {book,stars,shopWins}=structuredClone(save);
  for(const [id,values] of Object.entries(old.book??{})){
    if(!isRoute(id)&&!mapKey.test(id))continue;
    if(!Array.isArray(values))continue;
    const hidden=values.filter(n=>Number.isInteger(n)&&n>=0&&n<200&&
      (!isRoute(id)||(n>=RECIPES.length&&!SETS[id].includes(n))));
    if(hidden.length)book[id]=[...new Set([...(book[id]??[]),...hidden])];
  }
  for(const id of new Set([...Object.keys(old.stars??{}),...Object.keys(old.shopWins??{})])){
    if(isRoute(id)||!mapKey.test(id))continue;
    const win=old.shopWins?.[id as RouteId],n=old.stars?.[id];
    if(win==='standard'||win==='gold')shopWins[id as RouteId]=win;
    if(n && Number.isInteger(n)&&n>0&&n<=3)stars[id]=n;
  }
  const drops={...save.drops};
  for(const [key,record] of Object.entries(old.drops??{})) {
    const id=Number(key);
    if(Number.isInteger(id)&&id>=0&&id<200&&record){
      if(!drops[id])drops[id]=record;
      else if(record.firstShop&&!isRoute(record.firstShop)&&mapKey.test(record.firstShop)){
        drops[id]={...drops[id],firstShop:record.firstShop};
      }
    }
  }
  return JSON.stringify({...save,book,stars,shopWins,drops});
}
/** Chips needed to climb from level `l` to the next. */
const step = (l: number) => 300 + 300 * l;
export function levelOf(chips: number) {
  let l = 1, left = chips; while (left >= step(l)) { left -= step(l); l++; }
  return { level: l, name: RANKS[Math.min(RANKS.length, l) - 1], into: left, need: step(l) };
}
const mission = (i: number) => { const m = MISSIONS[i % MISSIONS.length], lap = Math.floor(i / MISSIONS.length), goal = m.goal > 1 && m.stat !== 'cookies' ? m.goal * (1 + lap) : m.goal; return { ...m, goal, reward: m.reward * (1 + lap), text: m.text.replace('#', goal.toLocaleString('en')) }; };
const value = (s: Stat, r: RunStats) => (s === 'cookies' ? r.cookies.length : s === 'finish3' ? +(r.done && r.route === '3') : s === 'finish5' ? +(r.done && r.route === '5') : s === 'clean' ? +(r.done && r.hearts === 3) : s === 'par' ? +beatPar(r) : r[s]);
/** The three missions in play, as lines to show. */
export const missions = (s: Save) => s.active.map((a) => { const m = mission(a.i); return { text: m.text, n: Math.min(a.n, m.goal), goal: m.goal, reward: m.reward, done: false }; });
/** Days between two yyyymmdd dates. */
const gap = (a: number, b: number) => { const t = (n: number) => Date.UTC(Math.floor(n / 1e4), (Math.floor(n / 100) % 100) - 1, n % 100); return Math.round((t(b) - t(a)) / 864e5); };
export const stars = (r: RunStats) => [r.done, r.done && r.hearts === 3, beatPar(r)];

/** Old 5 km saves can contain the original ten. Keep their identities,
 * even when a flavour is now exclusive to the shorter course. */
export function discoveries(s:Save) {
  return new Set(Object.values(s.book).flat().filter(id=>!!COOKIES[id]));
}

/** Bank at pickup. The finish receipt refers to this same transaction, even on a timeout. */
export function keepDrop(s:Save,route:RouteId,id:number,today:number):Pickup {
  const owned=discoveries(s).has(id);
  const record=s.drops[id];
  s.drops[id]=owned ? {...record,count:(record?.count??1)+1} : {count:1,firstDay:today,firstShop:route};
  s.book[route]=[...new Set([...(s.book[route]??[]),id])].sort((a,b)=>a-b);
  const bonus=owned?DROPS[COOKIES[id].rarity].duplicate:0;
  s.chips+=bonus;
  return {id,bonus};
}
/** Banks a finished run. Returns the new save and what there is to celebrate. */
export function settle(old: Save, r: RunStats, today: number) {
  const s: Save = JSON.parse(JSON.stringify(old)) as Save, before = levelOf(old.chips-(r.pickup?.bonus??0));
  const unlocked=r.done && r.shopMode==='standard' && !canPlayLastOrders(old,r.route);
  const stamped=r.done && r.shopMode==='lastOrders' && canPlayLastOrders(old,r.route);
  if(unlocked) s.shopWins[r.route]='standard';
  if(stamped) s.shopWins[r.route]='gold';
  const lines = s.active.map((a) => { const m = mission(a.i); a.n = m.total ? a.n + value(m.stat, r) : Math.max(a.n, value(m.stat, r)); return { text: m.text, n: Math.min(a.n, m.goal), goal: m.goal, reward: m.reward, done: a.n >= m.goal }; });
  let bonus = 0; s.active = s.active.map((a, k) => { if (!lines[k].done) return a; bonus += lines[k].reward; return { i: s.next++, n: 0 }; });
  const receipts=[...new Set(r.cookies)].map(id=>r.pickup?.id===id?r.pickup:keepDrop(s,r.route,id,today));
  const found=receipts.filter(x=>!x.bonus).map(x=>x.id);
  const duplicate=receipts.reduce((total,row)=>total+row.bonus,0);
  const st = stars(r), n = st.filter(Boolean).length; s.stars[r.route] = Math.max(s.stars[r.route] ?? 0, n);
  // a day counts once you have put in a real run
  let streakUp = false; if (r.d >= 500 && s.day !== today) { s.streak = s.day && gap(s.day, today) === 1 ? s.streak + 1 : 1; s.day = today; streakUp = true; bonus += Math.min(500, 50 * s.streak); }
  s.chips += r.chips + bonus; const after = levelOf(s.chips);
  return { save: s, unlocked, stamped, lines, bonus:bonus+duplicate, duplicate, found, stars: st, streakUp, levelUp: after.level > before.level, level: after };
}
/** A streak only stands if you ran yesterday or today. */
export const streakNow = (s: Save, today: number) => (s.day && gap(s.day, today) <= 1 ? s.streak : 0);
