import { Course, LANE, RAMP, SPEC, obD, speedAt, type Kind, type Ob, type PowerKind } from './course';

export type Ev =
  | { t: 'cookie' | 'jump' | 'land' | 'slide' | 'lane' | 'bump' | 'rush' | 'rushEnd' | 'shield' }
  | { t: 'power'; kind: PowerKind }
  | { t: 'near'; tight: boolean; side: number; kind: Kind }
  | { t: 'smash'; ob: Ob }
  | { t: 'crash'; kind: Kind };

const HALF = 0.28;
export const STEP = 1 / 120;

export class Sim {
  course: Course;
  events: Ev[] = [];
  t = 0; d = 0; x = 0; y = 0; vy = 0; spd = 9; lane = 0;
  air = false; slide = 0; dead = false;
  score = 0; cookies = 0; combo = 0; comboT = 0; bestCombo = 0; nears = 0; smashes = 0;
  flow = 0; rush = 0; grace = 0; stumble = 0;
  magnet = 0; teh = 0; helmet = false;
  private leftLaneAt = -9; private leftLane = 0;
  private jumpBuf = 0; private slideBuf = false;

  constructor(seed: number) { this.course = new Course(seed); }

  get mult() { return (1 + Math.min(9, Math.floor(this.combo / 4))) * (this.teh > 0 ? 2 : 1); }

  move(dir: -1 | 1) {
    const n = this.lane + dir;
    if (this.dead || Math.abs(n) > 1) return;
    this.leftLane = this.lane; this.leftLaneAt = this.t;
    this.lane = n;
    this.events.push({ t: 'lane' });
  }
  jump() { if (!this.dead) { this.jumpBuf = 0.14; this.slideBuf = false; } }
  duck() {
    if (this.dead) return;
    this.jumpBuf = 0;
    if (this.air) { this.vy = Math.min(this.vy, -15); this.slideBuf = true; } else this.startSlide();
  }
  private startSlide() { this.slide = 0.62; this.events.push({ t: 'slide' }); }

  private act(points: number, flow: number) {
    this.combo++; this.comboT = 5; this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.score += points * this.mult;
    if (this.rush > 0) return;
    this.flow = Math.min(1, this.flow + flow);
    if (this.flow >= 1) { this.rush = 6; this.events.push({ t: 'rush' }); }
  }

  private topOf(o: Ob, od: number) {
    const s = SPEC[o.kind];
    return o.kind === 'lorry' ? s.y1 * Math.max(0, Math.min(1, (this.d - od) / RAMP)) : s.y1;
  }

  step(dt = STEP) {
    if (this.dead) return;
    this.t += dt;
    const c = this.course;
    c.ensure(this.d + 260);

    const goal = speedAt(this.d) * (this.rush > 0 ? 1.32 : 1) * (this.stumble > 0 ? 0.7 : 1);
    this.spd += (goal - this.spd) * Math.min(1, dt * 3);
    const pd = this.d, px = this.x;
    this.d += this.spd * dt;
    const tx = this.lane * LANE, lat = (LANE / 0.15) * dt;
    this.x += Math.max(-lat, Math.min(lat, tx - this.x));

    const k = Math.min(1, (this.spd - 14) / 18);
    const T = 0.72 - 0.16 * Math.max(0, k), H = 1.65, G = (8 * H) / (T * T);

    let ground = 0;
    for (const o of c.obs) {
      if (o.smashed || !SPEC[o.kind].top) continue;
      const od = obD(o, this.d);
      if (this.d < od || this.d > od + SPEC[o.kind].len) continue;
      if (Math.abs(this.x - o.lane * LANE) > SPEC[o.kind].hw + 0.2) continue;
      const h = this.topOf(o, od);
      if (this.y >= h - 0.5) ground = Math.max(ground, h);
    }
    if (this.jumpBuf > 0) {
      this.jumpBuf -= dt;
      if (!this.air) {
        this.air = true; this.vy = (4 * H) / T; this.slide = 0; this.jumpBuf = 0;
        this.events.push({ t: 'jump' });
      }
    }
    if (this.air) {
      this.vy -= G * dt; this.y += this.vy * dt;
      if (this.y <= ground && this.vy < 0) {
        this.y = ground; this.air = false; this.vy = 0;
        this.events.push({ t: 'land' });
        if (this.slideBuf) { this.slideBuf = false; this.startSlide(); }
      }
    } else if (this.y > ground + 0.06) { this.air = true; this.vy = 0; }
    else this.y = ground;
    this.slide = Math.max(0, this.slide - dt);

    this.collide(pd, px);
    if (this.dead) return;

    for (const q of c.cookies) {
      if (q.taken) continue;
      const dz = q.d - this.d;
      if ((this.magnet > 0 || this.rush > 0) && dz < 13 && dz > -1) {
        const a = Math.min(1, dt * 14);
        q.x += (this.x - q.x) * a; q.y += (this.y + 1 - q.y) * a; q.d += (this.d + 0.5 - q.d) * a * 0.5;
      }
      if (Math.abs(dz) < 0.8 && Math.abs(q.x - this.x) < 0.95 && Math.abs(q.y - this.y - 0.9) < 1.15) {
        q.taken = true; this.cookies++; this.score += 10 * this.mult;
        if (this.rush <= 0) {
          this.flow = Math.min(1, this.flow + 0.006);
          if (this.flow >= 1) { this.rush = 6; this.events.push({ t: 'rush' }); }
        }
        this.events.push({ t: 'cookie' });
      }
    }
    for (const q of c.powers) {
      if (q.taken || Math.abs(q.d - this.d) > 1 || Math.abs(q.lane * LANE - this.x) > 1.1 || this.y > 2) continue;
      q.taken = true;
      if (q.kind === 'magnet') this.magnet = 10;
      else if (q.kind === 'teh') this.teh = 12;
      else this.helmet = true;
      this.events.push({ t: 'power', kind: q.kind });
    }

    this.score += this.spd * dt * this.mult;
    if (this.rush > 0) {
      this.rush -= dt; this.flow = Math.max(0, this.rush / 6);
      if (this.rush <= 0) { this.rush = 0; this.flow = 0; this.grace = 1.2; this.events.push({ t: 'rushEnd' }); }
    }
    this.grace = Math.max(0, this.grace - dt);
    this.stumble = Math.max(0, this.stumble - dt);
    this.magnet = Math.max(0, this.magnet - dt);
    this.teh = Math.max(0, this.teh - dt);
    if (this.combo > 0 && (this.comboT -= dt) <= 0) this.combo = 0;
    c.prune(this.d);
  }

  private collide(pd: number, px: number) {
    const head = this.y + (this.slide > 0 ? 0.8 : 1.7);
    for (const o of this.course.obs) {
      if (o.smashed) continue;
      const s = SPEC[o.kind], od = obD(o, this.d), ox = o.lane * LANE;
      if (od - this.d > 3) continue;

      if (!o.passed && this.d > od + Math.min(s.len, 2)) {
        o.passed = true;
        const inLane = Math.abs(this.x - ox) < s.hw + HALF;
        if (inLane && s.act !== 'dodge') this.act(40, 0.05);
        else if (!inLane && Math.abs(this.x - ox) < LANE * 1.35 && s.act === 'dodge') {
          const tight = this.leftLane === o.lane && this.t - this.leftLaneAt < 0.5;
          if (tight || o.kind === 'bike') {
            this.nears++; this.act(tight ? 150 : 80, tight ? 0.16 : 0.1);
            this.events.push({ t: 'near', tight, side: Math.sign(ox - this.x), kind: o.kind });
          }
        }
      }

      if (this.d + HALF < od || this.d - HALF > od + s.len) continue;
      const reach = s.hw + HALF, over = reach - Math.abs(this.x - ox);
      if (over <= 0) continue;
      const top = s.top ? this.topOf(o, od) - 0.5 : s.y1 - 0.08;
      if (this.y >= top || head <= s.y0) continue;

      if (this.rush > 0 || this.grace > 0) { this.smash(o); continue; }
      const beside = pd + HALF > obD(o, pd) + 0.45 && Math.abs(px - ox) >= reach - 1e-6;
      if (beside) {
        this.lane = Math.round(px / LANE); this.x = px;
        this.stumble = 0.6; this.combo = 0; this.flow *= 0.6;
        this.events.push({ t: 'bump' });
        return;
      }
      if (over < 0.22) continue; // clipped a wing mirror, not a crash
      if (this.helmet) {
        this.helmet = false; this.grace = 1; this.smash(o);
        this.events.push({ t: 'shield' });
        continue;
      }
      this.dead = true;
      this.events.push({ t: 'crash', kind: o.kind });
      return;
    }
  }
  private smash(o: Ob) {
    o.smashed = true; this.smashes++; this.score += 200 * this.mult;
    this.events.push({ t: 'smash', ob: o });
  }
}
