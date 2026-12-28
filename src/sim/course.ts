import { flavour, sharedDrop } from './drops';
import { addForks } from './forks';
import { layTrails } from './trails';
import { SETS, ORIGINAL, demanding } from './collection';
import { lanesAt, legalLane, nextRow } from './dbkl';
import { rng, pick, type Rng } from './rng';
import { lineup, type Route } from './route';

export const LANE = 2.4;
export const CURRENT_RULES = 13;
export type Rules = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | typeof CURRENT_RULES;
export type Placement = 'open' | 'high' | 'under' | 'roof';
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
  passed: boolean; smashed: boolean; oncoming?: boolean;
}
// A pull latches alongside the runner. Keep its origin until the arc ends,
// including when the power expires or the player switches lanes.
export interface MagneticPickup {
  lane: number; d: number; y: number; taken: boolean;
  pullAt?: number; pullDepth?: number;
}
/** A special cookie. kind is the permanent recipe ID, independent of its position. */
export interface Egg extends MagneticPickup {
  id: number; kind: number; missed: boolean;
  placement?: Placement;
  /** Index of the slide gate or the ramp in the ordered obstacle list. */
  support?: number;
}
export type PowerKind = 'teh' | 'helmet' | 'magnet';
/** A choc chip. Lines of them mark the way through. */
export interface Chip extends MagneticPickup { id: number }
export interface Power { id: number; kind: PowerKind; d: number; lane: number; taken: boolean }
/** The guaranteed way through. Older challenge links can include cookie detours. */
export interface Step {
  d: number; end: number; lane: number; act: 'run' | 'jump' | 'slide';
  crossing?:boolean;
  branches?:{lane:number;act:Step['act'];type:'run'|'jump'|'slide'|'ramp'}[];
  apex?:number;
  egg?: { how: Placement | 'behind'; lane: number; d: number };
}

/** One of each placement per five cookies, then an extra jump or slide.
 * Repeat the same seed for all runners and keep the v4 shuffle intact. */
function challenges(seed:number, recipes?:readonly number[], bonuses?:readonly number[]): Placement[] {
  const r=rng(seed ^ 0x3a51d799), result:Placement[]=[];
  const extras:Placement[]=r()<.5 ? ['high','under'] : ['under','high'];
  const hard=(id:number)=>bonuses ? bonuses[id]>=3 : demanding(id);
  const groups=recipes ? Math.ceil(recipes.length/5) : 2;
  while(extras.length<groups)extras.push(extras[extras.length-2]);
  extras.length=groups;
  for (const extra of extras) {
    const first=result.length;
    const bag:Placement[]=['open','high','under','roof'];
    while (bag.length) {
      const options=bag.filter(m=>m!==result.at(-1) && !(bag.length===2 && bag.includes(extra) && m!==extra));
      const take=pick(r,options.length ? options : bag);
      result.push(take);
      bag.splice(bag.indexOf(take),1);
    }
    // Each five-cookie section ends with an aerial cookie or a gate.
    // Reserve the open slot for a Classic or Special. Swapping with a
    // nonadjacent type can otherwise repeat the action at a boundary.
    if (recipes) {
      const open=result.indexOf('open',first);
      if (hard(recipes[open])) {
        const choices=[first,first+1,first+2,first+3].filter(i=>!hard(recipes[i]) &&
          (open!==first || result[i]!==result[first-1]) && (open!==first+3 || result[i]!==extra));
        if (!choices.length) throw Error('No legal open cookie in section at '+first);
        const other=pick(r,choices);
        [result[open],result[other]]=[result[other],result[open]];
      }
    }
    result.push(extra);
  }
  return result;
}

/** Only use clear, nearly straight approaches. An integer grid keeps the
 * same legal slots for the game, multiplayer and the score verifier. */
function clearApproach(route:Route, kind:number, target:number, count:number) {
  const section=route.finish/count;
  const lo=Math.max(242,Math.ceil((kind+.14)*section)), hi=Math.floor((kind+.83)*section);
  let best=-1;
  for(let d=lo;d<=hi;d+=2) {
    if (best>=0 && Math.abs(d-target)>=Math.abs(best-target)) continue;
    if (nextRow(d,route.road!)!==d) continue;
    const h=route.heading(d);
    if (Math.abs(h-route.heading(d-32))>.21 || Math.abs(route.heading(d+10)-h)>.13) continue;
    best=d;
  }
  if(best<0) throw new Error('No visible approach in section '+(kind+1)+' of '+route.km+' km');
  return best;
}

/** Original pace sets road spacing and keeps v2 through v6 replays exact. */
export const roadPace = (d: number) => 12 + 9.5 * (1 - Math.exp(-Math.max(0, d) / 1400));
const rise = (progress:number) => {
  const t=Math.min(1,Math.max(0,progress));
  return t*t*(3-2*t);
};
export const finishEffort = (d:number,finish:number)=>rise((d-finish+420)/400);
/** Metres per second. Apply the same effort in every lane and at every frame rate.
 * Moving by distance keeps boosts and stumbles from skipping the final drive. */
export function v7Pace(d:number,finish=5000) {
  return roadPace(d) + .65*Math.exp(-Math.max(0,d)/560)
    + 1.6*rise((d-650)/2650) + 1.4*finishEffort(d,finish);
}

/** Settle out of the launch gradually and build into the last kilometre.
 * The scaling is shared by all six runners, including while boosted. */
export function speedAt(d:number,finish=5000) {
  const launch=1-rise((d-400)/200);
  const push=rise((d-(finish-1300))/300);
  return v7Pace(d,finish)*(1.03+.03*launch+.04*push);
}

// A moving vehicle meets the player at the seeded distance. Graphics,
// collisions and replays all use the same position, even after a stumble.
const CAR_TRAVEL=16;
export function obD(o: Ob, p: number) {
  if(o.kind==='bike')return o.d + Math.max(-60, Math.min(BIKE_RANGE, o.d - p)) * BIKE_K;
  return o.oncoming ? o.d+Math.min(CAR_TRAVEL,(o.d-p)*.36) : o.d;
}

/** One finite route. The whole street is laid out up front from the seed. */
export class Course {
  obs: Ob[] = [];
  eggs: Egg[] = [];
  powers: Power[] = [];
  chips: Chip[] = [];
  path: Step[] = [];
  readonly recipes:readonly number[];
  readonly single:boolean;
  private r: Rng;
  readonly progressive:boolean;
  readonly faster:boolean;
  readonly potholes:boolean;
  private cur = 84; // seven seconds of open road to find your feet
  private prevEnd = 20;
  private safe = 0;
  private row = 0;
  private id = 1;
  private busy = [0, 0, 0, 0, 0];
  private nextPower = 330;
  private want: number[];
  readonly patterned:boolean;
  private readonly guided: boolean;
  private readonly stayChance: number;
  private laneSince = 22;
  private direction = 0;

  constructor(readonly seed: number, readonly route: Route, rules:Rules = CURRENT_RULES, readonly draw=sharedDrop(seed)) {
    this.single=!!route.road && rules>=11;
    this.faster=!!route.road && rules>=12;
    this.potholes=!!route.road && rules>=13;
    this.r = rng(seed);
    // The opening car only occupies the centre. The early outer-lane
    // taper is safe if the centre and BOTH escape lanes continue through it.
    const early=this.faster && [-1,0,1].every(l=>lanesAt(route.road,0).includes(l)
      && route.road!.changes.every(([at,lanes])=>at>115 || lanes.includes(l)))
      && !route.road!.junctions.some(at=>Math.abs(at-88)<40);
    if(early)this.cur=88;
    this.progressive=!!route.road && rules>=7;
    this.patterned=!!route.road && rules>=8;
    this.guided = !!route.road && rules>=3;
    const current = !!route.road && rules>=5;
    const menu=rules>=10 ? route.menu : undefined;
    this.recipes = menu ? lineup(menu,seed) : current ? (route.menu?.recipes ?? SETS[route.id]) : ORIGINAL;
    const plan = route.road && rules>=4 ? challenges(seed, current ? this.recipes : undefined,menu?.bonuses) : undefined;
    // Leave room for the extra vertical actions. A trail still has the
    // same maximum length, with a deliberate change at every ramp.
    this.stayChance = this.patterned ? .68 : plan ? .95 : .82;
    // one cookie in each section of the route, never bunched up
    this.want = Array.from({ length: this.recipes.length }, (_, i) => ((i + 0.32 + this.r() * 0.26) * route.finish) / this.recipes.length);
    if (this.guided) {
      // Give the player a chance to learn each input before the first find.
      this.want[0] = Math.max(226, this.want[0]);
      if (plan) this.want=this.want.map((d,i)=>clearApproach(route,i,d,this.recipes.length));
      this.prevEnd = early ? 46 : 22 + 17 * 2.3;
      this.path.push({d:22, end:this.prevEnd, lane:0, act:'run'});
    } else if (route.road && route.id==='3') this.want[9] = 2710 + (this.want[9]-2796)*.5;
    // Leave room for the cookie detour before the final sequence of
    // merges. No obstacle row may jump past the last safe approach.
    if (!this.guided && route.road && route.id==='5') this.want[9]=Math.min(this.want[9],4730);
    while (this.cur < route.finish - 55) {
      if (route.road) {
        if(!early || this.row>0)this.cur = nextRow(this.cur,route.road);
        const target=this.want[this.eggs.length];
        // Do not start even the longest vehicle if it would intrude into
        // the 36 m sight line. The ramp itself can start at the target.
        if (plan && this.cur+SPEC.lorry.len+36>target) {
          this.skillCookie(target,plan[this.eggs.length],current && this.eggs.length===this.recipes.length-1);
          continue;
        }
        // An open junction can carry a collectible even if the next legal
        // traffic row would land beyond the end of its section.
        if (this.guided && this.cur >= this.want[this.eggs.length]) {
          this.openCookie();
          continue;
        }
        if (this.cur >= route.road.junctions.at(-1)!-40) break;
      }
      this.gen();
    }
    // Continue the chip line across the traffic-free junctions. Use a
    // through lane so a player following it never runs into a closed lane.
    if (this.guided) this.bridge(route.finish - 44);
    else if (route.road) {
      for(const at of route.road.trails) {
        const next=this.path.find(p=>p.d>=at);
        const lane=legalLane(route.road,at-20,legalLane(route.road,at+20,next?.lane ?? 0));
        for(let i=-4;i<=4;i++) this.chips.push({id:this.id++,d:at+2.3*i,lane,y:.9,taken:false});
      }
    }
    if (this.patterned) {
      const d=route.finish-40;
      this.guide(route.finish,true);
      this.path.push({d,end:route.finish-6,lane:this.safe,act:'run'});
      if(this.faster)this.breakLongGaps();
      const pace=this.faster ? speedAt : v7Pace;
      this.chips=layTrails(route,this.path,this.powers,this.id,pace,RAMP,SPEC.lorry.y1);
      if(rules>=9)addForks(this,SPEC,RAMP,pace);
      if(this.faster)this.approachingCars();
      if(this.single) {
        // All gates still carry chip trails. Promote exactly one visible gate
        // after building the street, so a reroll cannot move traffic or chips.
        const options=this.eggs.filter(e=>e.d>=route.finish*.15 && e.d<=route.finish*.9);
        const kind=flavour(route,draw);
        const hard=menu ? menu.bonuses[kind]>=3 : demanding(kind);
        const action=options.filter(e=>e.placement!=='open');
        if(!options.length)throw Error('No visible collectible at '+route.id);
        const egg=pick(rng(draw^seed^0x13c9db3f),hard && action.length ? action : options);
        egg.kind=kind;
        this.eggs=[egg];this.recipes=[kind];
        for(const step of this.path)if(step.egg && step.egg.d!==egg.d){
          if(step.egg.how==='high')step.act='jump';
          delete step.egg;
        }
      }
      return;
    }
    for (let d = route.finish - 44; d < route.finish - 6; d += 2.4) for (const l of [-1, 0, 1]) this.chips.push({ id: this.id++, d, lane: l, y: 0.9, taken: false }); // a carpet of them into the finish
    for (let d = 22; d < 62; d += 2.3) this.chips.push({ id: this.id++, d, lane: 0, y: 0.9, taken: false }); // and one off the start line, so the first thing you do is collect
    this.chips.sort((a, b) => a.d - b.d);
  }

  /** Long-vehicle clearance can span several consecutive junctions. Use a
   * low hurdle in a continuing lane on those stretches. No new lane change,
   * no parked traffic on a crossing, and keep every possible drop visible. */
  private breakLongGaps() {
    const road=this.route.road!, rows=[...new Set(this.obs.map(o=>o.d)),this.route.finish];
    const supports=this.eggs.map(e=>e.support===undefined ? undefined : this.obs[e.support]);
    // The space on either side of a possible cookie is reserved even when
    // a different cookie wins the draw. Changing the draw cannot change a row.
    const protectedSteps=this.path.filter(p=>p.egg);
    const fill=(from:number,end:number)=>{
      const goal=(from+end)/2;
      if(end-from<=5.55*speedAt(goal,this.route.finish))return;
      let best:Step|undefined, at=0, cost=Infinity;
      for(let j=1;j<this.path.length-1;j++) {
        const p=this.path[j],prev=this.path[j-1],next=this.path[j+1];
        if(p.d<=from || p.d>=end || p.egg || p.act!=='run')continue;
        // Shift a crossing cue within the same through lane only. Leave
        // the runner time for another swipe on BOTH sides of the hurdle.
        const lo=p.crossing ? Math.ceil(Math.max(prev.end+20,p.d)) : p.d;
        const hi=p.crossing ? Math.min(next.d-20,p.end+5) : p.d;
        for(let d=lo;d<=hi;d++) {
          if(d-from<27 || end-d<24 || d>this.route.finish-65 || Math.abs(d-goal)>=cost)continue;
          if(road.clear.some(a=>Math.abs(a-d)<8) || road.zebras.some(a=>Math.abs(a-d)<4))continue;
          if(!lanesAt(road,d).includes(p.lane) || !lanesAt(road,d+1).includes(next.lane))continue;
          if(protectedSteps.some(e=>d>e.d-36-SPEC.barrier.len && d<e.end+24))continue;
          if(this.powers.some(e=>Math.abs(e.d-d)<14))continue;
          if(this.obs.some(o=>o.d<d && (o.d+SPEC[o.kind].len>d-19 ||
            (o.kind==='bike' && o.lane===p.lane && obD(o,0)+4>d))))continue;
          best=p;at=d;cost=Math.abs(d-goal);
        }
      }
      if(!best)return;
      best.d=at;best.end=at+SPEC.barrier.len;best.act='jump';best.apex=SPEC.barrier.len/2;
      delete best.crossing;
      this.add('barrier',best.lane,at);
      fill(from,at);
      fill(at,end);
    };
    for(let i=1;i<rows.length;i++)fill(rows[i-1],rows[i]);
    this.obs.sort((a,b)=>a.d-b.d);
    supports.forEach((o,i)=>{if(o)this.eggs[i].support=this.obs.indexOf(o);});
  }

  /** Only animate cars on blocked lanes, never through chips or a junction.
   * Keep the teaching dodge stationary. Limit each approach to one car. */
  private approachingCars() {
    let previous=95;
    for(const o of this.obs) {
      if((o.kind!=='car' && o.kind!=='taxi') || o.d-previous<120 || o.d>this.route.finish-110)continue;
      const far=o.d+CAR_TRAVEL+SPEC[o.kind].len;
      if(nextRow(o.d+CAR_TRAVEL,this.route.road!)!==o.d+CAR_TRAVEL)continue;
      if(this.obs.some(t=>t.lane===o.lane && t.d>o.d && t.d<far+4))continue;
      if(this.eggs.some(t=>t.d>o.d && t.d<far+36))continue;
      const swept=(t:{lane:number;d:number})=>t.lane===o.lane && t.d>o.d && t.d<far+2;
      if(this.chips.some(swept) || this.powers.some(swept))continue;
      o.oncoming=true;previous=o.d;
    }
  }

  /** Pick an actual neighbouring through lane. Stay occasionally, but never
   * extend a straight line just because a random step hit the kerb. */
  private guide(until: number, change = false) {
    const road = this.route.road!, from = this.prevEnd, old = this.safe;
    // Keep one more turn in hand where two outer lanes peel off in succession.
    const available = lanesAt(road, from).filter(l =>
      road.changes.every(([at, lanes]) => at <= from || at > until + 54 + 12 ||
        lanes.includes(l) || (at > until && lanes.some(next => Math.abs(next-l) === 1))));
    const adjacent = available.filter(l => Math.abs(l-old) === 1);
    if (available.includes(old) && (!adjacent.length || (!change && until - this.laneSince <= (this.patterned ? 70 : 82) && this.r() < this.stayChance))) return;
    const next = adjacent.includes(old + this.direction) && this.r() < (this.patterned ? .7 : .55) ? old + this.direction
      : adjacent.length ? pick(this.r, adjacent) : legalLane(road, until, old);
    this.direction = next - old;
    this.safe = next;
    this.laneSince = Math.max(from + 5, until - 32);
  }

  /** Long traffic-free stretches get their own playable turns. Each line
   * leaves room for one swipe at either end, including at lane closures. */
  private bridge(to: number) {
    while (to - this.prevEnd > 54) {
      const end = this.prevEnd + Math.min(38, to - this.prevEnd - 24);
      const start = end - 8 * 2.3;
      this.guide(end + 12);
      if(!this.patterned) for (let i=0; i<9; i++) this.chips.push({id:this.id++, d:start+2.3*i, lane:this.safe, y:.9, taken:false});
      this.path.push({d:start, end, lane:this.safe, act:'run',...(this.patterned ? {crossing:true} : {})});
      this.prevEnd = end;
    }
  }

  private skillCookie(start:number, placement:Placement, finale:boolean) {
    this.bridge(start);
    const ramp=placement==='roof', low=placement==='under', high=placement==='high';
    const end=start+(ramp ? SPEC.lorry.len : 1), from=this.safe;
    // Ramps need a deliberate lane choice. A player already lining up for
    // a jump or a slide can stay in their current lane if it remains open.
    const kind=this.recipes[this.eggs.length];
    const hard=this.route.menu ? this.route.menu.bonuses[kind]>=3 : demanding(kind);
    this.guide(start+17,ramp || finale || (this.patterned && hard));
    const lane=this.safe;
    const support = ramp || low ? this.obs.length : undefined;
    if (ramp || low) this.add(ramp ? 'lorry' : 'beam', lane, start);
    const d=start+(ramp ? RAMP+5 : low ? SPEC.beam.len/2 : 0);
    const y=ramp ? SPEC.lorry.y1+1 : low ? .54 : high ? 2.65 : 1.05;
    this.eggs.push({id:this.id++,kind,d,lane,y,placement,support,taken:false,missed:false});

    // The last chips trace the action without obscuring the special cookie.
    const last=ramp ? start+RAMP : d-4.2, intervals=ramp ? 9 : 6;
    if(lane!==from) this.laneSince=last-2.3*intervals;
    if(!this.patterned) for(let i=intervals;i>=0;i--) {
      const at=last-2.3*i;
      const h=ramp ? .9+SPEC.lorry.y1*Math.max(0,(at-start)/RAMP)
        : high && i<2 ? 1.85-.65*i : low && i<4 ? .52 : .9;
      this.chips.push({id:this.id++,d:at,lane,y:h,taken:false});
    }
    this.path.push({d:start,end,lane,act:low ? 'slide' : 'run',egg:{how:placement,lane,d}});
    this.prevEnd=end;
    this.cur=end+Math.max(24,roadPace(end)*1.32);
  }

  /** Version 3 challenge links keep the original ground-only layout. */
  private openCookie() {
    const kind = this.eggs.length;
    // Measure from the far end of the longest obstacle across ALL lanes.
    // The next traffic row also starts well beyond the pickup.
    const d = Math.max(this.want[kind], this.prevEnd + 36);
    this.bridge(d);
    this.guide(d + 12);
    const lane = this.safe;
    this.eggs.push({id:this.id++, kind, d, lane, y:1.05, taken:false, missed:false});
    const egg = {how:'open', lane, d} as const;
    for (let i=6; i>=0; i--) this.chips.push({id:this.id++, d:d-4.2-2.3*i, lane, y:.9, taken:false});
    this.path.push({d, end:d+1, lane, act:'run', egg});
    this.prevEnd = d+1;
    this.cur = d + Math.max(24, roadPace(d)*1.32);
  }

  private add(kind: Kind, lane: number, d: number) {
    this.obs.push({ id: this.id++, kind, lane, d, v: Math.floor(this.r() * 1e6), passed: false, smashed: false });
    return SPEC[kind].len;
  }

  /** Chips along the safe line: a run-up, then an arc over a jump, a low line under a sign, or a dash past the traffic. */
  private trail(d: number, len: number, act: Step['act'], gap: number, egg: Step['egg']) {
    const { r } = this, n = this.row;
    if (!this.guided && n > 3 && r() < 0.22) return;
    const l = this.safe, sp = this.progressive ? v7Pace(d,this.route.finish) : roadPace(d), taken = (at: number) => this.powers.some((p) => p.lane === l && Math.abs(p.d - at) < 3) || (egg && egg.lane === l && Math.abs(egg.d - at) < 3);
    const put = (at: number, y: number) => { if (at > 30 && at < this.route.finish - 50 && !taken(at)) this.chips.push({ id: this.id++, d: at, lane: l, y, taken: false }); };
    const air = sp * (0.58 - 0.09 * Math.min(1, (sp - 12) / 9.5)), mid = d + len / 2;
    if (this.guided) {
      // Lead into the first chip of the arc or low line without stacking
      // two pickups at its foot.
      const first = act==='jump' ? mid-air/2.35 : act==='slide' ? d-2.05 : d-.3;
      for (let i=4; i>0; i--) if (first-i*2.3 > this.prevEnd+5) put(first-i*2.3,.9);
    } else {
      const lead = Math.min(gap - 5, 5 * 2.3 + sp * 0.12);
      for (let a = d - 2.6 - lead; a < d - 2.5; a += 2.3) if (a > this.prevEnd + 2.5) put(a, 0.9);
    }
    if (act === 'jump') { for (let i = 0; i < 5; i++) { const u = (i - 2) / 2.35; put(mid + u * air * 0.5, 0.9 + 1.45 * (1 - u * u)); } }
    else if (act === 'slide') for (let i = 0; i < 3; i++) put(d + 0.25 + (i - 1) * 2.3, 0.55);
    else for (let a = d - 0.3; a < d + Math.min(len, 12) + 0.5; a += 2.3) put(a, 0.9);
  }

  private gen() {
    const { r } = this;
    const sp = roadPace(this.cur), hard = 1 - Math.exp(-this.cur / 1300);
    const hide = !this.guided && this.eggs.length < this.recipes.length && this.cur > this.want[this.eggs.length];
    if (hide) this.cur += sp * 0.35; // room to spot it and commit
    if (this.route.road && this.row>0) this.cur = nextRow(this.cur,this.route.road);
    const d = this.cur;
    const middle = this.progressive && this.route.id==='5' && d>=1376 && d<3100;
    if (this.guided && this.row > 0) {
      this.bridge(d);
      this.guide(d + 17);
    }
    const gap = d - this.prevEnd;
    let len = 0, apex:number|undefined;
    let act: Step['act'] = 'run';
    let egg: Step['egg'];
    const lanes = lanesAt(this.route.road,d);
    this.safe = legalLane(this.route.road,d,this.safe);
    const free = (l: number) => this.busy[l + 2] < d;
    const put = (k: Kind, l?: number) => {
      if (l === undefined || !free(l)) return;
      const length=this.add(k,l,d);
      len = Math.max(len,length);
      if(l===this.safe && SPEC[k].act==='jump')apex=length/2;
    };
    const old = this.safe;
    const n = this.row++;

    if (n === 0) {
      put('car', 0); this.safe = r() < 0.5 ? -1 : 1;
      if (this.guided) {
        this.laneSince = d-38;
        if(!this.patterned) for (let i=0;i<9;i++) this.chips.push({id:this.id++, d:d-38+2.3*i, lane:this.safe, y:.9, taken:false});
      }
    }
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
        if (!this.guided && r() < 0.62) this.safe = legalLane(this.route.road,d,old + (r() < 0.5 ? -1 : 1));
        const a = r();
        // Give the long route a mix of vertical obstacles as well as
        // lateral dodges. Keep earlier races byte-for-byte reproducible.
        const extra=this.recipes.length>ORIGINAL.length ? .11 : 0;
        if (a < 0.24 + hard * 0.1 + extra*.5) act = 'jump';
        else if (a < 0.44 + hard * 0.16 + extra) act = 'slide';
        if (act === 'jump') put(r() < 0.65 ? 'barrier' : 'trench', this.safe);
        if (act === 'slide') put('beam', this.safe);
        let bike = false;
        for (const l of lanes) {
          if (l === this.safe || r() > 0.6 + hard * 0.35) continue;
          const k = r();
          if (!bike && d > 200 && d < this.route.finish - 160 && k < 0.22 && free(l) && (!this.route.road || nextRow(d+BIKE_RANGE*BIKE_K,this.route.road) === d+BIKE_RANGE*BIKE_K)) {
            const bikeLength = this.add('bike', l, d);
            if (this.guided) len = Math.max(len, bikeLength);
            this.busy[l + 2] = d + BIKE_RANGE * BIKE_K + 4;
            bike = true;
          } else if (k < 0.32 && d > 150 && !middle) put('lorry', l);
          else put(pick(r, d < 120 ? ['car', 'taxi', 'car'] as const
            : ['car', 'car', 'taxi', 'van', 'bus', 'bus', 'stall', 'stall', 'barrier'] as const), l);
        }
      }
    }
    if (d > this.nextPower && act === 'run' && !hide) {
      this.powers.push({ id: this.id++, kind: pick(r, ['magnet', 'teh', 'helmet', 'magnet'] as const), d: d - (this.route.road ? Math.min(12,gap * .4) : gap * .4), lane: this.safe, taken: false });
      this.nextPower = d + 380 + r() * 200;
    }
    if(!this.patterned)this.trail(d, len, act, gap, egg);

    const step:Step={d,end:d+len,lane:this.safe,act,egg};
    if(this.patterned && apex!==undefined)step.apex=apex;
    this.path.push(step);
    this.prevEnd = d + len;
    const t = 1.42 - 0.56 * hard + r() * 0.3;
    // Recover some rhythm between the many Bukit Nanas junctions. Measure
    // from the back of each obstacle. nextRow and skillCookie still reserve
    // the full merge, junction and special-cookie sight lines.
    const pause=n%12===11 ? .8 : 0;
    this.cur = d + len + (middle ? Math.max(19,sp*(t*.87+pause*.65))
      : sp * (t + (hide ? 0.45 : 0) + pause));
  }
}
