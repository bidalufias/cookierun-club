import { Sim, STEP } from '../src/sim/sim';

/** Follows the course's own guaranteed line using only player inputs. */
export function drive(sim: Sim) {
  const s = sim.course.path.find((p) => p.end + 0.6 > sim.d);
  if (!s) return;
  const prev = sim.course.path[sim.course.path.indexOf(s) - 1];
  if (sim.lane !== s.lane && (!prev || sim.d > prev.end + 0.5)) sim.move(s.lane > sim.lane ? 1 : -1);
  const eta = (s.d - sim.d) / sim.spd;
  if (s.act === 'jump' && eta < 0.2 && eta > 0 && !sim.air) sim.jump();
  if (s.act === 'slide' && eta < 0.12 && sim.slide <= 0.1 && sim.d < s.end) sim.duck();
}
export function run(seed: number, dist: number, bot: boolean) {
  const sim = new Sim(seed);
  while (!sim.dead && sim.d < dist) {
    if (bot) drive(sim);
    sim.rush = 0; sim.flow = 0; sim.grace = 0; sim.helmet = false; // no safety nets
    sim.step(STEP);
  }
  return sim;
}

/** Seeds whose guaranteed line kills the bot. Empty means every route is fair. */
export function unfair(from: number, to: number) {
  const failed: string[] = [];
  for (let s = from; s <= to; s++) {
    const r = run(s, 5000, true);
    if (r.dead) failed.push(`${s}@${r.d.toFixed(0)}:${JSON.stringify(r.events.at(-1))}`);
  }
  return failed;
}
