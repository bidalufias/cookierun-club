import type { Rules } from '../src/sim/course';
import { ROUTES, type RouteId } from '../src/sim/route';
import { Sim, STEP } from '../src/sim/sim';

/** Follows the route's guaranteed line using only player inputs; `hunt` also takes every cookie detour. */
export function drive(sim: Sim, hunt = false) {
  const { path } = sim.course;
  const n = path.findIndex((p) => p.end + 0.6 > sim.d), i = n < 0 ? path.length : n, s = path[i], prev = path[i - 1];
  const go = (l: number) => { if (sim.lane !== l && !(Math.abs(sim.x - sim.lane * 2.4) > 0.05)) sim.move(l > sim.lane ? 1 : -1); };
  if (hunt && prev?.egg?.how === 'behind' && sim.d < prev.egg.d + 0.5) { if (sim.d > prev.end + 0.5) go(prev.egg.lane); return; }
  if (!s) return;
  const clear = !prev || sim.d > prev.end + 0.5;
  const e = hunt ? s.egg : undefined;
  const lane = e && (e.how === 'roof' || e.how === 'under') ? e.lane : s.lane;
  if (clear) go(lane);
  const eta = (s.d - sim.d) / sim.spd;
  if (e?.how === 'high' && !sim.air) { const t = (e.d - sim.d) / sim.spd; if (t > 0 && t < 0.3) sim.jump(); }
  if (s.act === 'jump' && eta < 0.2 && eta > 0 && !sim.air) sim.jump();
  if ((s.act === 'slide' || e?.how === 'under') && eta < 0.12 && sim.slide <= 0.1 && sim.d < s.d + 1) sim.duck();
}
export function run(seed: number, bot: 'none' | 'safe' | 'hunt', help = false, route: RouteId = '3', rules?: Rules) {
  const sim = new Sim(seed, ROUTES[route], undefined, rules);
  while (!sim.over) {
    if (bot !== 'none') drive(sim, bot === 'hunt');
    if (!help) { sim.rush = 0; sim.flow = 0; sim.helmet = false; sim.boost = 0; } // no safety nets
    sim.step(STEP);
  }
  return sim;
}
/** Routes the bot can't finish unhurt, or where a hidden cookie can't be reached. Empty means every route is fair. */
export function unfair(from: number, to: number, route: RouteId) {
  const bad: string[] = [];
  for (let s = from; s <= to; s++) {
    // v9 uses the same streets and its original clocks allow testing geometry
    // at base speed. Standard now relies on the automatic Sugar Rush.
    const a = run(s, 'safe', false, route, 9), b = run(s, 'hunt', false, route, 9);
    for (const path of ['safe','hunt'] as const) {
      const r=run(s,path,true,route);
      if (!r.done || r.hearts!==3 || (path==='hunt' && r.found.length!==r.course.recipes.length))
        bad.push(s+' '+path+' with current clock at '+Math.floor(r.d)+' m, '+r.found.length+' specials, '+r.hearts+' hearts');
    }
    if (a.hearts !== 3 || a.d < ROUTES[route].finish) bad.push(`${s} safe: ${JSON.stringify(a.events.filter((e) => e.t === 'hurt' || e.t === 'crash'))}`);
    if (b.hearts !== 3 || b.found.length !== b.course.recipes.length) bad.push(`${s} hunt: hearts ${b.hearts} missing ${b.course.eggs.filter((e) => !e.taken).map((e) => b.course.path.find((p) => p.egg?.d === e.d)!.egg!.how)}`);
  }
  return bad;
}
