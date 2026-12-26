import { lanesAt, legalLane, nextRow } from './dbkl';
import { rng, pick, type Rng } from './rng';
import type { Route } from './route';

export const LANE = 2.4;
export const EGGS = 10;
export type Kind = 'barrier' | 'trench' | 'beam' | 'car' | 'taxi' | 'van' | 'bus' | 'stall' | 'lorry' | 'bike';
type Act = 'jump' | 'slide' | 'dodge';
export interface Spec { len: number; hw: number; y0: number; y1: number; act: Act; top: boolean }

/** Collision volumes in metres. `top` means you can run along the roof. */
export const SPEC: Record<Kind, Spec> = {
  barrier: { len: 0.5, hw: 1.05, y0: 0, y1: 0.95, act: 'jump', top: false },
  trench: { len: 2.4, hw: 1.05, y0: -1, y1: 0.2, act: 'jump', top: false },
  beam: { len: 0.5, hw: 1.15, y0: 1.15, y1: 3.2, act: 'slide', top: false },
  car: { len: 3.9, hw: 0.86, y0: 0, y1: 1.5, act: 'dodge', top: true },
  taxi: { len: 4.2, hw: 0.86, y0: 0, y1: 1.5, act: 'dodge', top: true },
  van: { len: 4.8, hw: 0.95, y0: 0, y1: 2.1, act: 'dodge', top: true },
  bus: { len: 10.5, hw: 1.1, y0: 0, y1: 3.0, act: 'dodge', top: true },
  stall: { len: 1.8, hw: 0.95, y0: 0, y1: 2.4, act: 'dodge', top: false },
  lorry: { len: 17, hw: 1.08, y0: 0, y1: 1.9, act: 'dodge', top: true },
  bike: { len: 1.9, hw: 0.4, y0: 0, y1: 1.75, act: 'jump', top: false },
};
export const RAMP = 5;
const BIKE_RANGE = 90, BIKE_K = 0.6;

export interface Ob {
  id: number; kind: Kind; lane: number; d: number; v: number;
  passed: boolean; smashed: boolean;
}
// A pull latches alongside the runner. Keep its origin until the arc ends,
// including when the power expires or the player switches lanes.
export interface MagneticPickup {
  lane: number; d: number; y: number; taken: boolean;
  pullAt?: number; pullDepth?: number;
}
/** A hidden cookie. `kind` is 0–9 and each one appears exactly once per route. */
export interface Egg extends MagneticPickup { id: number; kind: number; missed: boolean }
export type PowerKind = 'teh' | 'helmet' | 'magnet';
/** A choc chip. Lines of them mark the way through. */
export interface Chip extends MagneticPickup { id: number }
export interface Power { id: number; kind: PowerKind; d: number; lane: number; taken: boolean }
/** The guaranteed way through. `egg` is the detour that also picks up the hidden cookie. */
export interface Step {
  d: number; end: number; lane: number; act: 'run' | 'jump' | 'slide';
  egg?: { how: 'behind' | 'roof' | 'high' | 'under'; lane: number; d: number };
}

/** Metres a second. A jog at the start line, a sprint by the last kilometre. */
export const speedAt = (d: number) => 12 + 9.5 * (1 - Math.exp(-Math.max(0, d) / 1400));

/** Bikes ride at you, and always arrive at `d` exactly when you do. */
export const obD = (o: Ob, p: number) =>
  o.kind === 'bike' ? o.d + Math.max(-60, Math.min(BIKE_RANGE, o.d - p)) * BIKE_K : o.d;

/** One finite route. The whole street is laid out up front from the seed. */
export class Course {
  obs: Ob[] = [];
  eggs: Egg[] = [];
  powers: Power[] = [];
  chips: Chip[] = [];
  path: Step[] = [];
  private r: Rng;
  private cur = 84; // seven seconds of open road to find your feet
  private prevEnd = 20;
  private safe = 0;
  private row = 0;
  private id = 1;
  private busy = [0, 0, 0, 0, 0];
  private nextPower = 330;
  private want: number[];

  constructor(readonly seed: number, readonly route: Route) {
    this.r = rng(seed);
    // one cookie in every tenth of the route, never bunched up
    this.want = Array.from({ length: EGGS }, (_, i) => ((i + 0.32 + this.r() * 0.26) * route.finish) / EGGS);
    if (route.road && route.id==='3') this.want[9] = 2710 + (this.want[9]-2796)*.5;
    // Leave room for the cookie detour before the final sequence of
    // merges. No obstacle row may jump past the last safe approach.
    if (route.road && route.id==='5') this.want[9]=Math.min(this.want[9],4730);
    while (this.cur < route.finish - 55) {
      if (route.road) {
        this.cur = nextRow(this.cur,route.road);
        if (this.cur >= route.road.junctions.at(-1)!-40) break;
      }
      this.gen();
    }
    // Continue the chip line across the traffic-free junctions. Use a
    // through lane so a player following it never runs into a closed lane.
    if (route.road) {
      for(const at of route.road.trails) {
        const next=this.path.find(p=>p.d>=at);
        const lane=legalLane(route.road,at-20,legalLane(route.road,at+20,next?.lane ?? 0));
        for(let i=-4;i<=4;i++) this.chips.push({id:this.id++,d:at+2.3*i,lane,y:.9,taken:false});
      }
    }
    for (let d = route.finish - 44; d < route.finish - 6; d += 2.4) for (const l of [-1, 0, 1]) this.chips.push({ id: this.id++, d, lane: l, y: 0.9, taken: false }); // a carpet of them into the finish
    for (let d = 22; d < 62; d += 2.3) this.chips.push({ id: this.id++, d, lane: 0, y: 0.9, taken: false }); // and one off the start line, so the first thing you do is collect
    this.chips.sort((a, b) => a.d - b.d);
  }

  private add(kind: Kind, lane: number, d: number) {
    this.obs.push({ id: this.id++, kind, lane, d, v: Math.floor(this.r() * 1e6), passed: false, smashed: false });
    return SPEC[kind].len;
  }

  /** Chips along the safe line: a run-up, then an arc over a jump, a low line under a sign, or a dash past the traffic. */
  private trail(d: number, len: number, act: Step['act'], gap: number, egg: Step['egg']) {
    const { r } = this, n = this.row;
    if (n > 3 && r() < 0.22) return; // the odd bare stretch, so a line always reads as a hint
    const l = this.safe, sp = speedAt(d), taken = (at: number) => this.powers.some((p) => p.lane === l && Math.abs(p.d - at) < 3) || (egg && egg.lane === l && Math.abs(egg.d - at) < 3);
    const put = (at: number, y: number) => { if (at > 30 && at < this.route.finish - 50 && !taken(at)) this.chips.push({ id: this.id++, d: at, lane: l, y, taken: false }); };
    const lead = Math.min(gap - 5, 5 * 2.3 + sp * 0.12);
    for (let a = d - 2.6 - lead; a < d - 2.5; a += 2.3) if (a > this.prevEnd + 2.5) put(a, 0.9);
    if (act === 'jump') { const air = sp * (0.58 - 0.09 * Math.min(1, (sp - 12) / 9.5)), mid = d + len / 2; for (let i = 0; i < 5; i++) { const u = (i - 2) / 2.35; put(mid + u * air * 0.5, 0.9 + 1.45 * (1 - u * u)); } }
    else if (act === 'slide') for (let i = 0; i < 3; i++) put(d + 0.25 + (i - 1) * 2.3, 0.55);
    else for (let a = d - 0.3; a < d + Math.min(len, 12) + 0.5; a += 2.3) put(a, 0.9);
  }

  private gen() {
    const { r } = this;
    const sp = speedAt(this.cur), hard = 1 - Math.exp(-this.cur / 1300);
    const hide = this.eggs.length < EGGS && this.cur > this.want[this.eggs.length];
    if (hide) this.cur += sp * 0.35; // room to spot it and commit
    if (this.route.road) this.cur = nextRow(this.cur,this.route.road);
    const d = this.cur, gap = d - this.prevEnd;
    let len = 0;
    let act: Step['act'] = 'run';
    let egg: Step['egg'];
    const lanes = lanesAt(this.route.road,d);
    this.safe = legalLane(this.route.road,d,this.safe);
    const free = (l: number) => this.busy[l + 2] < d;
    const put = (k: Kind, l?: number) => { if (l !== undefined && free(l)) len = Math.max(len, this.add(k, l, d)); };
    const old = this.safe;
    const n = this.row++;

    if (n === 0) { put('car', 0); this.safe = r() < 0.5 ? -1 : 1; }
    else if (n === 1) { act = 'jump'; lanes.forEach((l) => put('barrier', l)); }
    else if (n === 2) { act = 'slide'; lanes.forEach((l) => put('beam', l)); }
    else if (hide) {
      const side = lanes.filter((l) => l !== this.safe && Math.abs(l - this.safe) === 1 && free(l));
      const how = side.length ? pick(r, ['behind', 'behind', 'roof', 'under', 'high'] as const) : 'high';
      const l = side.length ? pick(r, side) : this.safe;
      const other = lanes.find((x) => x !== l && x !== this.safe);
      const place = (at: number, lane: number, y: number) => {
        this.eggs.push({ id: this.id++, kind: this.eggs.length, d: at, lane, y, taken: false, missed: false });
        egg = { how, lane, d: at };
      };
      if (how === 'behind') { const k = pick(r, ['bus', 'bus', 'van'] as const); put(k, l); if (r() < 0.6) put('car', other); place(d + SPEC[k].len + 1.6 + sp * 0.22, l, 0.95); }
      else if (how === 'roof') { put('lorry', l); if (r() < 0.6) put('van', other); place(d + SPEC.lorry.len - 3.5, l, SPEC.lorry.y1 + 0.95); }
      else if (how === 'under') { put('beam', l); put('stall', other); place(d + 0.9, l, 0.5); }
      else { place(this.route.road ? d-Math.min(15,gap*.55) : this.prevEnd + gap * 0.45, this.safe, 3); if (r() < 0.7) put('taxi', other); }
    } else {
      const wild = r();
      if (wild < 0.07) { act = 'jump'; lanes.forEach((l) => put('barrier', l)); }
      else if (wild < 0.14) { act = 'slide'; lanes.forEach((l) => put('beam', l)); }
      else {
        if (r() < 0.62) this.safe = legalLane(this.route.road,d,old + (r() < 0.5 ? -1 : 1));
        const a = r();
        if (a < 0.24 + hard * 0.1) act = 'jump';
        else if (a < 0.44 + hard * 0.16) act = 'slide';
        if (act === 'jump') put(r() < 0.65 ? 'barrier' : 'trench', this.safe);
        if (act === 'slide') put('beam', this.safe);
        let bike = false;
        for (const l of lanes) {
          if (l === this.safe || r() > 0.6 + hard * 0.35) continue;
          const k = r();
          if (!bike && d > 200 && d < this.route.finish - 160 && k < 0.22 && free(l) && (!this.route.road || nextRow(d+BIKE_RANGE*BIKE_K,this.route.road) === d+BIKE_RANGE*BIKE_K)) {
            this.add('bike', l, d);
            this.busy[l + 2] = d + BIKE_RANGE * BIKE_K + 4;
            bike = true;
          } else if (k < 0.32 && d > 150) put('lorry', l);
          else put(pick(r, d < 120 ? ['car', 'taxi', 'car'] as const
            : ['car', 'car', 'taxi', 'van', 'bus', 'bus', 'stall', 'stall', 'barrier'] as const), l);
        }
      }
    }
    if (d > this.nextPower && act === 'run' && !hide) {
      this.powers.push({ id: this.id++, kind: pick(r, ['magnet', 'teh', 'helmet', 'magnet'] as const), d: d - (this.route.road ? Math.min(12,gap * .4) : gap * .4), lane: this.safe, taken: false });
      this.nextPower = d + 380 + r() * 200;
    }
    this.trail(d, len, act, gap, egg);

    this.path.push({ d, end: d + len, lane: this.safe, act, egg });
    this.prevEnd = d + len;
    const t = 1.42 - 0.56 * hard + r() * 0.3;
    this.cur = d + len + sp * (t + (hide ? 0.45 : 0) + (n % 12 === 11 ? 0.8 : 0));
  }
}
