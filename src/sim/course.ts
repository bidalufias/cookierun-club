import { rng, pick, type Rng } from './rng';

export const LANE = 2.4;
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
  bike: { len: 1.9, hw: 0.4, y0: 0, y1: 1.75, act: 'dodge', top: false },
};
export const RAMP = 5;
const BIKE_RANGE = 90, BIKE_K = 0.6;

export interface Ob {
  id: number; kind: Kind; lane: number; d: number; v: number;
  passed: boolean; smashed: boolean;
}
export interface Cookie { id: number; d: number; x: number; y: number; taken: boolean }
export type PowerKind = 'magnet' | 'teh' | 'helmet';
export interface Power { id: number; kind: PowerKind; d: number; lane: number; taken: boolean }
/** The guaranteed way through: one lane and one action per row. */
export interface Step { d: number; end: number; lane: number; act: 'run' | 'jump' | 'slide' }

export const speedAt = (d: number) => 14 + 17 * (1 - Math.exp(-Math.max(0, d) / 1900));

/** Bikes ride at you, and always arrive at `d` exactly when you do. */
export const obD = (o: Ob, p: number) =>
  o.kind === 'bike' ? o.d + Math.max(-60, Math.min(BIKE_RANGE, o.d - p)) * BIKE_K : o.d;

export class Course {
  obs: Ob[] = [];
  cookies: Cookie[] = [];
  powers: Power[] = [];
  path: Step[] = [];
  private r: Rng;
  private cur = 55;
  private prevEnd = 20;
  private safe = 0;
  private row = 0;
  private id = 1;
  private busy = [0, 0, 0];
  private nextPower = 260;

  constructor(readonly seed: number) { this.r = rng(seed); }

  ensure(d: number) { while (this.cur < d) this.gen(); }
  prune(d: number) {
    const keep = <T extends { d: number }>(a: T[]) => a.filter((o) => o.d > d - 26);
    this.obs = keep(this.obs); this.cookies = keep(this.cookies); this.powers = keep(this.powers);
    this.path = this.path.filter((s) => s.end > d - 26);
  }

  private add(kind: Kind, lane: number, d: number) {
    this.obs.push({ id: this.id++, kind, lane, d, v: Math.floor(this.r() * 1e6), passed: false, smashed: false });
    return SPEC[kind].len;
  }
  private cookie(d: number, lane: number, y: number) {
    this.cookies.push({ id: this.id++, d, x: lane * LANE, y, taken: false });
  }

  private gen() {
    const { r } = this;
    const d = this.cur, sp = speedAt(d), hard = 1 - Math.exp(-d / 2000);
    let len = 0;
    let act: Step['act'] = 'run';
    const lanes = [-1, 0, 1];
    const free = (l: number) => this.busy[l + 1] < d;
    const put = (k: Kind, l: number) => { if (free(l)) len = Math.max(len, this.add(k, l, d)); };
    const old = this.safe;
    const n = this.row++;

    if (n === 0) { act = 'run'; put('car', 0); this.safe = r() < 0.5 ? -1 : 1; }
    else if (n === 1) { act = 'jump'; lanes.forEach((l) => put('barrier', l)); }
    else if (n === 2) { act = 'slide'; lanes.forEach((l) => put('beam', l)); }
    else {
      const wild = r();
      if (wild < 0.07) { act = 'jump'; lanes.forEach((l) => put('barrier', l)); }
      else if (wild < 0.14) { act = 'slide'; lanes.forEach((l) => put('beam', l)); }
      else {
        const m = r();
        if (m < 0.62) this.safe = Math.max(-1, Math.min(1, old + (r() < 0.5 ? -1 : 1)));
        const a = r();
        if (a < 0.22 + hard * 0.1) act = 'jump';
        else if (a < 0.42 + hard * 0.16) act = 'slide';
        if (act === 'jump') put(r() < 0.65 ? 'barrier' : 'trench', this.safe);
        if (act === 'slide') put('beam', this.safe);
        let bike = false;
        for (const l of lanes) {
          if (l === this.safe) continue;
          if (r() > 0.6 + hard * 0.35) continue;
          const k = r();
          if (!bike && d > 220 && k < 0.2 && free(l)) {
            this.add('bike', l, d);
            this.busy[l + 1] = d + BIKE_RANGE * BIKE_K + 4;
            bike = true;
          } else if (k < 0.34 && d > 150) {
            if (free(l)) {
              put('lorry', l);
              for (let i = 0; i < 6; i++) this.cookie(d + RAMP + 1 + i * 1.8, l, SPEC.lorry.y1 + 0.9);
            }
          } else {
            put(pick(r, d < 120 ? ['car', 'taxi', 'car'] as const
              : ['car', 'car', 'taxi', 'van', 'bus', 'bus', 'stall', 'stall', 'barrier'] as const), l);
          }
        }
      }
    }

    // cookies trace the safe line, so chasing them teaches the route
    const gap = d - this.prevEnd;
    if (act === 'jump') {
      const mid = d + (len > 2 && len < 3 ? 1.2 : 0.25);
      for (let i = -2; i <= 2; i++) this.cookie(mid + i * sp * 0.09, this.safe, 0.9 + 1.5 * (1 - (i * i) / 5));
    } else if (act === 'slide') {
      for (let i = -2; i <= 2; i++) this.cookie(d + i * 1.8, this.safe, 0.55);
    } else if (r() < 0.75) {
      const c = 5 + Math.floor(r() * 4);
      for (let i = 0; i < c; i++) this.cookie(d - gap * 0.3 + i * 2, this.safe, 0.95);
    }
    if (d > this.nextPower && act === 'run') {
      this.powers.push({
        id: this.id++, kind: pick(r, ['magnet', 'teh', 'helmet'] as const),
        d: d - gap * 0.4, lane: this.safe, taken: false,
      });
      this.nextPower = d + 380 + r() * 260;
    }

    this.path.push({ d, end: d + len, lane: this.safe, act });
    this.prevEnd = d + len;
    const t = 1.45 - 0.6 * hard + r() * 0.3;
    // a breather every so often keeps the rhythm from flattening out
    this.cur = d + len + sp * (t + (n % 12 === 11 ? 1 : 0));
  }
}
