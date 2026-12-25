import type { RouteId } from './sim/route';

/** Everything that outlives a run: the chip bank, the cookie book, the daily streak and the three missions in play. */
export interface Save { chips: number; book: Record<string, number[]>; stars: Record<string, number>; streak: number; day: number; active: { i: number; n: number }[]; next: number }
export interface RunStats { route: RouteId; done: boolean; time: number; d: number; chips: number; cookies: number[]; nears: number; smashes: number; jumps: number; rolls: number; rushes: number; hearts: number }
type Stat = 'chips' | 'jumps' | 'rolls' | 'nears' | 'smashes' | 'rushes' | 'cookies' | 'finish3' | 'finish5' | 'clean' | 'par';
interface Mission { stat: Stat; goal: number; text: string; reward: number; /** Adds up over many runs, rather than needing it all in one. */ total?: boolean }

/** Seconds. Beating this earns the third star. */
export const PAR: Record<RouteId, number> = { 3: 170, 5: 265 };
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
  { stat: 'cookies', goal: 3, text: 'Find # cookies in one run', reward: 250 },
  { stat: 'clean', goal: 1, text: 'Finish without losing a heart', reward: 400 },
  { stat: 'finish5', goal: 1, text: 'Finish the 5 km', reward: 400 },
  { stat: 'chips', goal: 600, text: 'Grab # choc chips in one run', reward: 300 },
  { stat: 'nears', goal: 12, text: '# near misses in one run', reward: 300 },
  { stat: 'par', goal: 1, text: 'Beat the par time', reward: 500 },
  { stat: 'cookies', goal: 6, text: 'Find # cookies in one run', reward: 500 },
  { stat: 'chips', goal: 5000, text: 'Bank # choc chips', reward: 600, total: true },
  { stat: 'cookies', goal: 10, text: 'Find all ten cookies in one run', reward: 1000 },
];
const RANKS = ['Newcomer', 'Jogger', 'Pacer', 'Road Runner', 'Tempo Chaser', 'Night Owl', 'City Sprinter', 'Marathoner', 'Club Captain', 'KL Legend'];

export const fresh = (): Save => ({ chips: 0, book: {}, stars: {}, streak: 0, day: 0, active: [0, 1, 2].map((i) => ({ i, n: 0 })), next: 3 });
/** Reads a save back, however old or mangled. */
export function load(raw: string | null): Save {
  try {
    const s = JSON.parse(raw ?? '') as Partial<Save>, f = fresh(), int = (v: unknown) => (Number.isFinite(v) && (v as number) >= 0 ? Math.floor(v as number) : 0);
    const active = Array.isArray(s.active) && s.active.length === 3 && s.active.every((a) => Number.isInteger(a?.i) && a.i >= 0) ? s.active.map((a) => ({ i: a.i, n: int(a.n) })) : f.active;
    const ids = (o: unknown, max: number) => Object.fromEntries(Object.entries((o && typeof o === 'object' ? o : {}) as Record<string, unknown>).filter(([k]) => k === '3' || k === '5').map(([k, v]) => [k, max ? Math.min(max, int(v)) : [...new Set(Array.isArray(v) ? v.filter((n) => Number.isInteger(n) && n >= 0 && n < 10) : [])]]));
    return { chips: int(s.chips), book: ids(s.book, 0) as Record<string, number[]>, stars: ids(s.stars, 3) as Record<string, number>, streak: int(s.streak), day: int(s.day), active, next: Math.max(3, int(s.next)) };
  } catch { return fresh(); }
}
/** Chips needed to climb from level `l` to the next. */
const step = (l: number) => 300 + 300 * l;
export function levelOf(chips: number) {
  let l = 1, left = chips; while (left >= step(l)) { left -= step(l); l++; }
  return { level: l, name: RANKS[Math.min(RANKS.length, l) - 1], into: left, need: step(l) };
}
const mission = (i: number) => { const m = MISSIONS[i % MISSIONS.length], lap = Math.floor(i / MISSIONS.length), goal = m.goal > 1 && m.stat !== 'cookies' ? m.goal * (1 + lap) : m.goal; return { ...m, goal, reward: m.reward * (1 + lap), text: m.text.replace('#', goal.toLocaleString('en')) }; };
const value = (s: Stat, r: RunStats) => (s === 'cookies' ? r.cookies.length : s === 'finish3' ? +(r.done && r.route === '3') : s === 'finish5' ? +(r.done && r.route === '5') : s === 'clean' ? +(r.done && r.hearts === 3) : s === 'par' ? +(r.done && r.time < PAR[r.route]) : r[s]);
/** The three missions in play, as lines to show. */
export const missions = (s: Save) => s.active.map((a) => { const m = mission(a.i); return { text: m.text, n: Math.min(a.n, m.goal), goal: m.goal, reward: m.reward, done: false }; });
/** Days between two yyyymmdd dates. */
const gap = (a: number, b: number) => { const t = (n: number) => Date.UTC(Math.floor(n / 1e4), (Math.floor(n / 100) % 100) - 1, n % 100); return Math.round((t(b) - t(a)) / 864e5); };
export const stars = (r: RunStats) => [r.done, r.done && r.hearts === 3, r.done && r.time < PAR[r.route]];

/** Banks a finished run. Returns the new save and what there is to celebrate. */
export function settle(old: Save, r: RunStats, today: number) {
  const s: Save = JSON.parse(JSON.stringify(old)) as Save, before = levelOf(old.chips);
  const lines = s.active.map((a) => { const m = mission(a.i); a.n = m.total ? a.n + value(m.stat, r) : Math.max(a.n, value(m.stat, r)); return { text: m.text, n: Math.min(a.n, m.goal), goal: m.goal, reward: m.reward, done: a.n >= m.goal }; });
  let bonus = 0; s.active = s.active.map((a, k) => { if (!lines[k].done) return a; bonus += lines[k].reward; return { i: s.next++, n: 0 }; });
  const had = s.book[r.route] ?? [], found = r.cookies.filter((c) => !had.includes(c)); s.book[r.route] = [...had, ...found].sort((a, b) => a - b);
  const st = stars(r), n = st.filter(Boolean).length; s.stars[r.route] = Math.max(s.stars[r.route] ?? 0, n);
  // a day counts once you have put in a real run
  let streakUp = false; if (r.d >= 500 && s.day !== today) { s.streak = s.day && gap(s.day, today) === 1 ? s.streak + 1 : 1; s.day = today; streakUp = true; bonus += Math.min(500, 50 * s.streak); }
  s.chips += r.chips + bonus; const after = levelOf(s.chips);
  return { save: s, lines, bonus, found, stars: st, streakUp, levelUp: after.level > before.level, level: after };
}
/** A streak only stands if you ran yesterday or today. */
export const streakNow = (s: Save, today: number) => (s.day && gap(s.day, today) <= 1 ? s.streak : 0);
