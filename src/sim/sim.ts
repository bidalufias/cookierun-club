import { CHIPS_PER_SECOND, openingTime, regularTime, specialTime } from './shop';
import { LOOKS, type Ratings } from '../runners';
import { legalLane } from './dbkl';
import { CURRENT_RULES, Course, LANE, RAMP, SPEC, obD, roadPace, speedAt, v7Pace, type MagneticPickup, type Chip, type Egg, type Kind, type Ob, type PowerKind, type Rules } from './course';
import type { Route } from './route';

export type Ev =
  | { t: 'jump' | 'slide' | 'lane' | 'rush' | 'rushEnd' | 'finish' | 'closed' | 'sniff' }
  | { t: 'land'; impact: number }
  | { t: 'bump'; side: number; pothole?: true }
  | { t: 'shield'; pothole?: true }
  | { t: 'clearPothole' | 'rushPothole' }
  | { t: 'egg'; egg: Egg }
  | { t: 'chip'; chip: Chip; pulled: boolean }
  | { t: 'extra'; seconds: number; source:'chip'|'egg' }
  | { t: 'power'; kind: PowerKind }
  | { t: 'near'; tight: boolean; side: number; kind: Kind }
  | { t: 'smash'; ob: Ob }
  | { t: 'hurt' | 'crash'; kind: Kind; side: number };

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
// Same course, hit boxes and gravity for every runner. Ratings change
// movement only. Derive the response constants once at the start of a race.
function tune(r: Ratings) {
  const snap = 30 + 4.5 * (r.agility - 3);
  return {
    snap, cutTime: .245 * 30 / snap,
    acceleration: 3 * (1 + .15 * (r.power - 3)),
    // Height scales with the square of take-off velocity.
    takeoff: Math.sqrt(1 + .025 * (r.power - 3)),
    stumble: 1.18 - (r.recovery - 2) * .18,
    // Steering redirects momentum. Good footwork and recovery conserve
    // forward pace on a technical course, including a clean run.
    turnLoss: .09 * (5.2-r.agility),
    settle: .16 + .09 * (5-r.recovery),
    // Absorb the step after a jump or roll. Stamina helps sustain effort
    // on repeated obstacles, footwork and leg drive soften the landing.
    // Limit the slowdown and never give a speed bonus for spamming moves.
    braking: Math.min(.30,Math.max(.02,.14 + .04*(3-r.recovery)
      + .058*(3-r.stamina) + .015*(3-r.agility) - .024*Math.max(0,r.power-3)**2)),
  };
}

// Speed is most visible out of the blocks. After the 120 m launch
// the pace advantage stays positive for the whole course, with stamina
// independently controlling how well a runner holds pace from km 1 to 3.
export const enduranceAt = (d:number) => Math.min(1, Math.max(0, (d - 1000) / 2000));
export function racePace(d:number, r:Ratings, finish=5000, progressive=true, faster=true) {
  const launch=Math.max(0,1-Math.max(0,d)/120);
  const speed=1+(.0024+.0226*launch*launch)*(r.speed-3);
  const endurance=.002*(r.stamina-3)*enduranceAt(d);
  return (progressive ? (faster ? speedAt : v7Pace)(d,finish) : roadPace(d))*(speed+endurance);
}

// Prevent rounding residue from keeping a power active for an extra tick.
const remaining = (seconds:number, dt:number) => seconds <= dt + 1e-9 ? 0 : seconds - dt;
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

  readonly tuning: ReturnType<typeof tune>;
  private flight = airTime(this.spd);
  private crossing?: Ob;
  get jumpUp() { return this.flight.up * this.tuning.takeoff; }
  get jumpDown() { return this.flight.down * this.tuning.takeoff; }

  readonly opening:number;
  readonly lastOrders:boolean;
  expired=false;
  specialSeconds=0;
  get extraTime() {return this.opening ? regularTime(this.chips)+this.specialSeconds : 0;}
  get timeLeft() {return this.expired ? 0 : Math.max(0,this.opening+this.extraTime-this.t);}
  constructor(seed:number, readonly route:Route, readonly ratings:Ratings=LOOKS[0].ratings, rules?:Rules, lastOrders=false, draw?:number) {
    this.course = new Course(seed, route, rules, draw);
    const timed=!!route.road && (rules??CURRENT_RULES)>=6;
    this.lastOrders=timed && lastOrders;
    const current=this.course.progressive;
    const menu=(rules??CURRENT_RULES)>=10 ? route.menu : undefined;
    this.opening=!timed ? 0 : menu && route.id!=='3' && route.id!=='5' ? menu[this.lastOrders?'lastOrders':'seconds'] : openingTime(route.id,this.lastOrders,rules);
    this.spd=current ? 9.4*racePace(0,ratings,route.finish,true,this.course.faster)/v7Pace(0,route.finish)
      : 8*racePace(0,ratings,route.finish,false)/roadPace(0);
    this.tuning = tune(ratings);
  }
  // Race time freezes on the line. Animation and the remaining fraction
  // of a jump or roll keep their own 120 Hz clock until the photo.
  finishTime=0;
  private crossSpeed=0;
  private settling=0;
  get motionTime() {return this.t+this.finishTime;}
  get over() { return this.dead || this.done || this.expired; }

  /** Roll back recent remote controls without regenerating the street or
   * copying its geometry. The two logs only ever grow between checkpoints. */
  checkpoint(): () => void {
    const scalars={...this};
    const found=this.found.length, trace=this.trace.length, sniffed=new Set(this.sniffed);
    const {chips,obs,eggs,powers}=this.course;
    const passed=new Uint8Array(obs.length);
    for(let i=0;i<obs.length;i++)passed[i]=(obs[i].passed?1:0)+(obs[i].smashed?2:0);
    const taken=powers.map(p=>p.taken);
    // Store just the changing flags. Only a handful of chips are ever in flight.
    const collected=new Uint8Array(chips.length+eggs.length);
    const pulled:[number,number,number|undefined][]=[];
    for(let i=0;i<collected.length;i++){
      const q=i<chips.length?chips[i]:eggs[i-chips.length];
      if(q.taken)collected[i]=1;
      if(q.pullAt!==undefined)pulled.push([i,q.pullAt,q.pullDepth]);
    }
    const missed=eggs.map(e=>e.missed);
    return ()=>{
      Object.assign(this,scalars);
      this.found.length=found;this.trace.length=trace;this.sniffed=new Set(sniffed);
      this.events.length=this.nearbyObstacles.length=0;
      obs.forEach((o,i)=>{o.passed=!!(passed[i]&1);o.smashed=!!(passed[i]&2);});
      powers.forEach((p,i)=>p.taken=!!taken[i]);
      for(let i=0;i<collected.length;i++){
        const q=i<chips.length?chips[i]:eggs[i-chips.length];
        q.taken=!!collected[i];q.pullAt=q.pullDepth=undefined;
      }
      for(const [i,at,depth] of pulled){
        const q=i<chips.length?chips[i]:eggs[i-chips.length];
        q.pullAt=at;q.pullDepth=depth;
      }
      eggs.forEach((e,i)=>e.missed=missed[i]);
    };
  }

  move(dir: -1 | 1) {
    const n = this.lane + dir;
    if (this.over || legalLane(this.route.road,this.d,n) !== n) return;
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
  private startSlide() { this.slide = ROLL; if (!this.done) this.rolls++; this.events.push({ t: 'slide' }); }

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

  /** Skill pickups require physical contact in the right pose. Breaking a
   * gate or passing alongside it with a magnet does not count as a slide. */
  private collectRecipe(e:Egg, dz:number) {
    const aligned=Math.abs(e.lane*LANE-this.x)<1;
    if (e.placement==='high') return aligned && Math.abs(dz)<.85 && this.air && this.y>=1.02;
    if (e.placement==='under' || e.placement==='roof') {
      const support=e.support===undefined ? undefined : this.course.obs[e.support];
      if (!aligned || this.air || !support || support.smashed) return false;
      // Award at the far edge. A roll that finishes inside the beam is a miss.
      if (e.placement==='under') return -dz>=SPEC.beam.len/2+HALF && -dz<.95 && this.slide>0 && this.y<.05;
      return Math.abs(dz)<.9 && this.y>=SPEC.lorry.y1-.02;
    }
    // Normal recipes and older shared races keep the original pickup rules.
    return (e.pullAt===undefined && Math.abs(dz)<.9 && aligned && Math.abs(e.y-this.y-.9)<1.25)
      || this.attracted(e,dz);
  }

  private vertical(ground:number,dt:number) {
    if (this.air) {
      const T = this.vy > 0 ? this.flight.up : this.flight.down; this.vy -= ((2 * JUMP.h) / (T * T)) * dt; this.y += this.vy * dt; this.coyote -= dt;
      if (this.y <= ground && this.vy < 0) {
        this.events.push({ t: 'land', impact: -this.vy });
        this.settling=this.tuning.settle;
        this.y = ground; this.air = false; this.vy = 0;
        if (this.slideBuf) { this.slideBuf = false; this.startSlide(); }
      }
    } else if (this.y > ground + 0.06) { this.flight = airTime(this.spd); this.air = true; this.vy = 0; this.coyote = 0.1; }
    else this.y = ground;
    if(this.slide>0 && this.slide<=dt)this.settling=this.tuning.settle;
    this.slide = Math.max(0, this.slide - dt);
  }

  step(dt = STEP, traffic?: (self: Sim, previousD: number, previousX: number) => void) {
    if (this.dead || this.expired) return;
    const c = this.course;
    if (this.done) {
      this.finishTime+=dt;
      this.climbing=false;
      this.vertical(0,dt);
      // Ease to walking speed on the last rear stride, then plant. Keep
      // the lane through takeoff and ease sideways only after touching down.
      const u=Math.min(1,this.finishTime/1.12);
      const last=this.spd;
      this.spd=this.crossSpeed*(1-u)**2;
      this.d+=(last+this.spd)*dt*.5;
      const target=this.air || this.slide>0 ? 0 : -this.x*3*(1-u);
      this.vx+=(target-this.vx)*Math.min(1,dt*18);
      if(u===1) this.vx=0;
      this.x+=this.vx*dt;
      return;
    }
    this.t += dt;
    // Spend only the boost that actually drove this step. Pickups happen
    // below, so a new tea starts with all five seconds even during a rush.
    const rushing = this.rush > 0;
    // Follow the actual lateral motion, not the number of swipes. A
    // planted step after a landing or roll costs less than a collision.
    // The denser v8 trails ask for more cuts per kilometre. Keep the
    // total effect of agility in proportion to the other four ratings.
    const turn=this.tuning.turnLoss*Math.min(1,Math.abs(this.vx)/24)*(this.course.patterned ? .72 : 1);
    const impact=this.tuning.braking*this.settling/this.tuning.settle;
    this.settling=remaining(this.settling,dt);
    const effort=rushing ? 1.32 : this.boost>0 ? 1.2 : 1-Math.max(turn,impact);
    const goal=racePace(this.d,this.ratings,this.route.finish,this.course.progressive,this.course.faster)*effort*(this.stumble>0 ? .62 : 1);
    // Both speed pickups supply their own acceleration. Power governs
    // unassisted starts and getting back up to speed after a stumble.
    const response = !rushing && !this.boost && goal > this.spd ? this.tuning.acceleration : 3;
    if (!rushing) this.boost = remaining(this.boost,dt);
    this.spd += (goal - this.spd) * Math.min(1, dt * response);
    const pd = this.d, px = this.x;
    this.d += this.spd * dt;
    const merged = legalLane(this.route.road,this.d,this.lane);
    if (merged !== this.lane) {
      this.lane = merged;
      this.events.push({t:'lane'});
    }
    // a critically damped spring: quick off the mark, soft into the new lane, never past it
    const tx = this.lane * LANE, snap = this.tuning.snap;
    this.vx += (snap * snap * (tx - this.x) - 2 * snap * this.vx) * dt; this.x += this.vx * dt;
    if (Math.abs(tx - this.x) < 0.004 && Math.abs(this.vx) < 0.05) { this.x = tx; this.vx = 0; }
    // Cap motion before any pickups, obstacles, replay samples or finish checks.
    traffic?.(this, pd, px);
    while (this.trace.length < Math.floor(this.d / TRACE)) this.trace.push({ t: this.t, lane: this.lane });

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
        // Lock the arc on take-off. A boost ending mid-jump cannot change gravity.
        this.flight = airTime(this.spd);
        this.air = true; this.vy = (2 * JUMP.h) * this.tuning.takeoff / this.flight.up; this.slide = 0; this.jumpBuf = 0; this.coyote = 0; this.jumps++;
        this.events.push({ t: 'jump' });
      }
    }
    this.vertical(ground,dt);

    this.collide(near, pd, px);
    if (this.dead) return;

    for (const e of c.eggs) {
      if (e.taken || e.missed) continue;
      const dz = e.d - this.d;
      if (dz > 62) break;
      if (!this.sniffed.has(e.id)) { this.sniffed.add(e.id); this.events.push({ t: 'sniff' }); }
      if (dz < -1.5 && e.pullAt===undefined) { e.missed = true; continue; }
      if (this.collectRecipe(e,dz)) {
        e.taken = true; this.found.push(e.kind); this.events.push({ t: 'egg', egg: e });
        if(!c.single)this.fill(0.3);
        if(this.opening && !c.single) {
          const seconds=this.route.menu?.bonuses[e.kind] ?? specialTime(e.kind);
          this.specialSeconds+=seconds;
          this.events.push({t:'extra',seconds,source:'egg'});
        }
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
      q.taken = true; this.chips++; this.fill(c.single ? 0.0067 : 0.0025); this.events.push({ t: 'chip', chip: q, pulled: !touch });
      if(this.opening && this.chips%CHIPS_PER_SECOND===0)this.events.push({t:'extra',seconds:1,source:'chip'});
    }
    for (const q of c.powers) {
      if (q.taken || Math.abs(q.d - this.d) > 1 || Math.abs(q.lane * LANE - this.x) > 1.1 || this.y > 2) continue;
      q.taken = true;
      if (q.kind === 'teh') this.boost = BOOST; else if (q.kind === 'magnet') this.magnet = MAGNET; else this.helmet = true;
      this.events.push({ t: 'power', kind: q.kind });
    }

    if (rushing) {
      this.rush = remaining(this.rush,dt); this.flow = Math.max(0, this.rush / RUSH);
      if (this.rush <= 0) { this.rush = 0; this.flow = 0; this.grace = 1.2; this.events.push({ t: 'rushEnd' }); }
    }
    this.grace = Math.max(0, this.grace - dt);
    this.stumble = Math.max(0, this.stumble - dt);
    this.magnet = Math.max(0, this.magnet - dt);
    // Bank pickups on the last tick before checking the door. At exactly
    // zero it is closed. The epsilon only eliminates floating point residue.
    if(this.opening && this.timeLeft<=1e-8) {
      this.expired=true;
      this.rush=this.magnet=this.boost=this.spd=0;
      this.events.push({t:'closed'});
      return;
    }
    if (this.d >= this.route.finish) { this.done = true; this.crossSpeed=this.spd; this.rush = 0; this.boost = 0; this.magnet = 0; this.events.push({ t: 'finish' }); }
  }
  private readonly nearbyObstacles:Ob[]=[];
  private nearby() {
    const a=this.nearbyObstacles, {obs}=this.course;
    a.length=0;
    for (let i = this.from; i < obs.length && obs[i].d < this.d + 4; i++) a.push(obs[i]);
    return a;
  }

  private collide(near: Ob[], pd: number, px: number) {
    const head = this.y + (this.slide > 0 ? 0.8 : 1.7);
    for (const o of near) {
      if (o.smashed) continue;
      const s = SPEC[o.kind], od = obD(o, this.d), ox = o.lane * LANE;
      if (od - this.d > 3) continue;

      // A gap is a ground contact, not a low obstacle. The normal shoe
      // allowance would subtract 30 cm from the 20 cm rim and miss every hit.
      // Older ghosts still use the exact rules in force when recorded.
      if (o.kind === 'trench' && this.course.potholes) {
        if (!o.passed) this.pothole(o, od, ox, pd);
        if (this.dead) return;
        continue;
      }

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
      // Keep the obstacle side before a glancing blow resets lateral motion.
      const side = Math.abs(ox - this.x) < .05 ? 0 : Math.sign(ox - this.x);
      const beside = pd + HALF > obD(o, pd) + 0.45 && Math.abs(px - ox) >= reach - 1e-6;
      if (beside) {
        this.lane = legalLane(this.route.road,this.d,Math.round(px / LANE)); this.x = px; this.vx = 0;
        this.stumble = this.tuning.stumble * .55; this.flow *= 0.7;
        this.events.push({ t: 'bump', side });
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
        this.smash(o); this.grace = 2.2; this.stumble = this.tuning.stumble; this.spd = 5; this.flow = 0;
        this.events.push({ t: 'hurt', kind: o.kind, side });
        return;
      }
      this.dead = true;
      this.events.push({ t: 'crash', kind: o.kind, side });
      return;
    }
  }
  private pothole(o: Ob, start: number, x: number, previous: number) {
    if (this.d < start) return;
    const across = Math.abs(this.x - x) < SPEC.trench.hw;
    const end = start + SPEC.trench.len;
    // Award only a full airborne traversal. Moving into the lane at the
    // far edge, landing in the gap or collecting a shield is not a jump.
    if (this.d >= end) {
      o.passed = true;
      if (this.crossing === o) {
        this.crossing = undefined;
        if (across) {
          this.events.push({t:'clearPothole'});
          this.fill(.05);
        }
      }
      return;
    }
    if (!across) {
      if (this.crossing === o) this.crossing = undefined;
      return;
    }
    if (this.air) {
      if (previous < start) this.crossing = o;
      return;
    }

    // Consume this contact once, including while another player blocks the
    // lane. Leave the hole painted on the road instead of throwing it like a car.
    this.crossing = undefined;
    o.passed = true;
    if (this.rush > 0) { this.events.push({t:'rushPothole'}); return; }
    if (this.grace > 0) return;
    if (this.helmet) {
      this.helmet = false;
      this.grace = 1;
      this.events.push({t:'shield',pothole:true});
      return;
    }
    const side = Math.sign(x - this.x);
    this.flow = 0;
    if (this.slide <= 0) {
      this.stumble = this.tuning.stumble * .72;
      this.spd *= .62;
      this.events.push({t:'bump',side,pothole:true});
      return;
    }
    // Stop the roll immediately so the fall is visible, even on the last heart.
    this.slide = 0;
    this.hearts--;
    if (this.hearts === 0) {
      this.dead = true;
      this.events.push({t:'crash',kind:'trench',side});
    } else {
      this.grace = 2.2;
      this.stumble = this.tuning.stumble;
      this.spd = Math.min(5,this.spd);
      this.events.push({t:'hurt',kind:'trench',side});
    }
  }

  private smash(o: Ob) {
    o.smashed = true; this.smashes++;
    this.events.push({ t: 'smash', ob: o });
  }
}
