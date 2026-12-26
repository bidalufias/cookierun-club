import { legalLane } from './dbkl';
import { Course, LANE, RAMP, SPEC, obD, speedAt, type MagneticPickup, type Chip, type Egg, type Kind, type Ob, type PowerKind } from './course';
import type { Route } from './route';

export type Ev =
  | { t: 'jump' | 'land' | 'slide' | 'lane' | 'bump' | 'rush' | 'rushEnd' | 'shield' | 'finish' | 'sniff' }
  | { t: 'egg'; egg: Egg }
  | { t: 'chip'; chip: Chip; pulled: boolean }
  | { t: 'power'; kind: PowerKind }
  | { t: 'near'; tight: boolean; side: number; kind: Kind }
  | { t: 'smash'; ob: Ob }
  | { t: 'hurt' | 'crash'; kind: Kind };

const HALF = 0.28;
export const STEP = 1 / 120;
export const HEARTS = 3;
export const RUSH = 6;
/** A jump: how high, how long going up, how long coming down. Falling is quicker than rising, so it never floats. */
export const JUMP = { h: 1.5, up: 0.31, down: 0.27 };
/** Seconds in the air at a given pace. A touch shorter when sprinting, so a jump covers a sensible stretch of road at any speed. */
export const airTime = (spd: number) => { const k = Math.max(0, Math.min(1, (spd - 12) / 9.5)); return { up: JUMP.up - 0.05 * k, down: JUMP.down - 0.04 * k }; };
/** A roll under a sign lasts this long. */
export const ROLL = 0.58;
export const MAGNET = 8, BOOST = 5;
/** How quickly the runner settles into a new lane. Higher is snappier. */
const SNAP = 30;
/** The run is sampled this often, in metres, to replay as a ghost. */
export const TRACE = 50;
export const PULL_TIME = .18;
export const PULL_TRAIL = 8; // beyond one full pull at maximum rush speed
export function pullFraction(q:MagneticPickup, t:number) {
  return q.pullAt === undefined ? 0 : Math.min(1, Math.max(0,(t-q.pullAt)/PULL_TIME));
}

export class Sim {
  course: Course;
  events: Ev[] = [];
  t = 0; d = 0; x = 0; vx = 0; y = 0; vy = 0; spd = 8; lane = 0;
  climbing = false;
  air = false; slide = 0; dead = false; done = false;
  hearts = HEARTS; found: number[] = []; nears = 0; smashes = 0; chips = 0; jumps = 0; rolls = 0; rushes = 0;
  flow = 0; rush = 0; grace = 0; stumble = 0; boost = 0; magnet = 0; helmet = false;
  trace: { t: number; lane: number }[] = [];
  private leftLaneAt = -9; private leftLane = 0; private sniffed = new Set<number>();
  private jumpBuf = 0; private slideBuf = false; private from = 0; private chipFrom = 0; private coyote = 0;

  constructor(seed: number, readonly route: Route) { this.course = new Course(seed, route); }
  get over() { return this.dead || this.done; }

  move(dir: -1 | 1) {
    const n = this.lane + dir;
    if (this.over || legalLane(this.route.dbkl,this.d,n) !== n) return;
    this.leftLane = this.lane; this.leftLaneAt = this.t;
    this.lane = n;
    this.events.push({ t: 'lane' });
  }
  jump() { if (!this.over) { this.jumpBuf = 0.14; this.slideBuf = false; } }
  duck() {
    if (this.over) return;
    this.jumpBuf = 0;
    if (this.air) { this.vy = Math.min(this.vy, -15); this.slideBuf = true; } else this.startSlide();
  }
  private startSlide() { this.slide = ROLL; this.rolls++; this.events.push({ t: 'slide' }); }

  private fill(f: number) {
    if (this.rush > 0) return;
    this.flow = Math.min(1, this.flow + f);
    if (this.flow >= 1) { this.rush = RUSH; this.rushes++; this.events.push({ t: 'rush' }); }
  }
  private attracted(q:MagneticPickup,dz:number) {
    if (q.pullAt===undefined) {
      // Test only the band at the runner's shoulders. Never vacuum a trail
      // in front, even if the runner is passing underneath a high cookie.
      if (this.magnet<=0 || Math.abs(dz)>1.1 || q.lane===this.lane ||
          Math.abs(q.lane*LANE-this.x)<LANE/2) return false;
      q.pullAt=this.t;
      q.pullDepth=dz;
    }
    return pullFraction(q,this.t)>=1 || this.d>=this.route.finish;
  }
  private topOf(o: Ob, od: number) {
    const s = SPEC[o.kind];
    return o.kind === 'lorry' ? s.y1 * Math.max(0, Math.min(1, (this.d - od) / RAMP)) : s.y1;
  }

  step(dt = STEP) {
    if (this.dead) return;
    const c = this.course;
    if (this.done) { // coast to a stop past the finish
      this.spd = Math.max(0, this.spd - this.spd * dt * 1.1 - dt); this.d += this.spd * dt;
      this.y = Math.max(0, this.y - 6 * dt); this.air = false; this.slide = 0; this.x += (0 - this.x) * dt * 1.5; this.vx = 0;
      return;
    }
    this.t += dt;
    const goal = speedAt(this.d) * (this.rush > 0 ? 1.32 : this.boost > 0 ? 1.2 : 1) * (this.stumble > 0 ? 0.62 : 1);
    this.spd += (goal - this.spd) * Math.min(1, dt * 3);
    const pd = this.d, px = this.x;
    this.d += this.spd * dt;
    const merged = legalLane(this.route.dbkl,this.d,this.lane);
    if (merged !== this.lane) {
      this.lane = merged;
      this.events.push({t:'lane'});
    }
    while (this.trace.length < Math.floor(this.d / TRACE)) this.trace.push({ t: this.t, lane: this.lane });
    // a critically damped spring: quick off the mark, soft into the new lane, never past it
    const tx = this.lane * LANE;
    this.vx += (SNAP * SNAP * (tx - this.x) - 2 * SNAP * this.vx) * dt; this.x += this.vx * dt;
    if (Math.abs(tx - this.x) < 0.004 && Math.abs(this.vx) < 0.05) { this.x = tx; this.vx = 0; }

    while (this.from < c.obs.length && c.obs[this.from].d < this.d - 24) this.from++;
    const near = this.nearby();

    let ground = 0;
    for (const o of near) {
      if (o.smashed || !SPEC[o.kind].top) continue;
      const od = obD(o, this.d);
      if (this.d < od || this.d > od + SPEC[o.kind].len) continue;
      if (Math.abs(this.x - o.lane * LANE) > SPEC[o.kind].hw + 0.2) continue;
      const h = this.topOf(o, od);
      if (this.y >= h - 0.5) ground = Math.max(ground, h);
    }
    this.climbing = ground > this.y + .001 && !this.air;
    if (this.jumpBuf > 0) {
      this.jumpBuf -= dt;
      if (!this.air || this.coyote > 0) { // a beat of grace after running off a roof
        this.air = true; this.vy = (2 * JUMP.h) / airTime(this.spd).up; this.slide = 0; this.jumpBuf = 0; this.coyote = 0; this.jumps++;
        this.events.push({ t: 'jump' });
      }
    }
    if (this.air) {
      const A = airTime(this.spd), T = this.vy > 0 ? A.up : A.down; this.vy -= ((2 * JUMP.h) / (T * T)) * dt; this.y += this.vy * dt; this.coyote -= dt;
      if (this.y <= ground && this.vy < 0) {
        this.y = ground; this.air = false; this.vy = 0;
        this.events.push({ t: 'land' });
        if (this.slideBuf) { this.slideBuf = false; this.startSlide(); }
      }
    } else if (this.y > ground + 0.06) { this.air = true; this.vy = 0; this.coyote = 0.1; }
    else this.y = ground;
    this.slide = Math.max(0, this.slide - dt);

    this.collide(near, pd, px);
    if (this.dead) return;

    for (const e of c.eggs) {
      if (e.taken || e.missed) continue;
      const dz = e.d - this.d;
      if (dz > 62) break;
      if (!this.sniffed.has(e.id)) { this.sniffed.add(e.id); this.events.push({ t: 'sniff' }); }
      if (dz < -1.5 && e.pullAt===undefined) { e.missed = true; continue; }
      const touch=e.pullAt===undefined && Math.abs(dz)<.9 && Math.abs(e.lane*LANE-this.x)<1 && Math.abs(e.y-this.y-.9)<1.25;
      if (touch || this.attracted(e,dz)) {
        e.taken = true; this.found.push(e.kind); this.events.push({ t: 'egg', egg: e }); this.fill(0.3);
      }
    }
    // choc chips: the trail through the traffic
    while (this.chipFrom < c.chips.length && c.chips[this.chipFrom].d < this.d - PULL_TRAIL) this.chipFrom++;
    for (let i = this.chipFrom; i < c.chips.length; i++) {
      const q = c.chips[i], dz = q.d - this.d;
      if (dz > 1.1) break;
      if (q.taken) continue;
      const touch = q.pullAt===undefined && Math.abs(dz) < 1.1 && Math.abs(q.lane * LANE - this.x) < 1.15 && Math.abs(q.y - this.y - 0.9) < 1.2;
      if (!touch && !this.attracted(q,dz)) continue;
      q.taken = true; this.chips++; this.fill(0.0025); this.events.push({ t: 'chip', chip: q, pulled: !touch });
    }
    for (const q of c.powers) {
      if (q.taken || Math.abs(q.d - this.d) > 1 || Math.abs(q.lane * LANE - this.x) > 1.1 || this.y > 2) continue;
      q.taken = true;
      if (q.kind === 'teh') this.boost = BOOST; else if (q.kind === 'magnet') this.magnet = MAGNET; else this.helmet = true;
      this.events.push({ t: 'power', kind: q.kind });
    }

    if (this.rush > 0) {
      this.rush -= dt; this.flow = Math.max(0, this.rush / RUSH);
      if (this.rush <= 0) { this.rush = 0; this.flow = 0; this.grace = 1.2; this.events.push({ t: 'rushEnd' }); }
    }
    this.grace = Math.max(0, this.grace - dt);
    this.stumble = Math.max(0, this.stumble - dt);
    this.boost = Math.max(0, this.boost - dt); this.magnet = Math.max(0, this.magnet - dt);
    if (this.d >= this.route.finish) { this.done = true; this.rush = 0; this.boost = 0; this.magnet = 0; this.events.push({ t: 'finish' }); }
  }
  private nearby() {
    const a: Ob[] = [], { obs } = this.course;
    for (let i = this.from; i < obs.length && obs[i].d < this.d + 4; i++) a.push(obs[i]);
    return a;
  }

  private collide(near: Ob[], pd: number, px: number) {
    const head = this.y + (this.slide > 0 ? 0.8 : 1.7);
    for (const o of near) {
      if (o.smashed) continue;
      const s = SPEC[o.kind], od = obD(o, this.d), ox = o.lane * LANE;
      if (od - this.d > 3) continue;

      if (!o.passed && this.d > od + Math.min(s.len, 2)) {
        o.passed = true;
        const inLane = Math.abs(this.x - ox) < s.hw + HALF;
        if (inLane && s.act !== 'dodge') this.fill(0.05);
        else if (!inLane && Math.abs(this.x - ox) < LANE * 1.35 && (s.act === 'dodge' || o.kind === 'bike')) {
          const tight = this.leftLane === o.lane && this.t - this.leftLaneAt < 0.5;
          if (tight || o.kind === 'bike') {
            this.nears++; this.fill(tight ? 0.2 : 0.12);
            this.events.push({ t: 'near', tight, side: Math.sign(ox - this.x), kind: o.kind });
          } else this.fill(0.025);
        }
      }

      if (this.d + HALF < od || this.d - HALF > od + s.len) continue;
      const reach = s.hw + HALF, over = reach - Math.abs(this.x - ox);
      if (over <= 0) continue;
      // The moving rider is taller than the basic jump. Include the
      // retracted shoes of the airborne drawing during the knee tuck.
      const tuck = o.kind==='bike' && this.air && this.vy > -15 ? .84 : .3;
      const top = s.top ? this.topOf(o, od) - .5 : s.y1 - tuck;
      if (this.y >= top || head <= s.y0) continue;

      if (this.rush > 0) { this.smash(o); continue; }
      const beside = pd + HALF > obD(o, pd) + 0.45 && Math.abs(px - ox) >= reach - 1e-6;
      if (beside) {
        this.lane = legalLane(this.route.dbkl,this.d,Math.round(px / LANE)); this.x = px; this.vx = 0;
        this.stumble = 0.6; this.flow *= 0.7;
        this.events.push({ t: 'bump' });
        return;
      }
      if (over < 0.22) continue; // clipped a wing mirror, not a crash
      if (this.grace > 0) { this.smash(o); continue; }
      if (this.helmet) {
        this.helmet = false; this.grace = 1; this.smash(o);
        this.events.push({ t: 'shield' });
        continue;
      }
      this.hearts--;
      if (this.hearts > 0) { // knocked through it, winded, back on your feet
        this.smash(o); this.grace = 2.2; this.stumble = 1.1; this.spd = 5; this.flow = 0;
        this.events.push({ t: 'hurt', kind: o.kind });
        return;
      }
      this.dead = true;
      this.events.push({ t: 'crash', kind: o.kind });
      return;
    }
  }
  private smash(o: Ob) {
    o.smashed = true; this.smashes++;
    this.events.push({ t: 'smash', ob: o });
  }
}
