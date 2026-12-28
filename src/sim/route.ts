import { DBKL_LINE, BUKIT_LINE, BUKIT, TAR, type RoadPlan } from './dbkl';
export type StreetId = 'rl' | 'si' | 'tu' | 'tr' | 'dw' | 'am';
export interface Leg { street: StreetId; at: number; name: string; sub: string }
export type Sight = 'dbkl' | 'welcome' | 'sogo' | 'rainbow' | 'pertama' | 'ismail' | 'school' | 'liberty' | 'perdana' | 'maju' | 'odeon' | 'campbell' | 'police' | 'wisma' | 'falls' | 'sunway' | 'footbridge' | 'flyover' | 'sheraton' | 'quill' | 'station' | 'coliseum' | 'masjid' | 'plaza';
export type RouteId = '3' | '5' | `m-${string}`;
export const mapKey = /^m-[a-z0-9][a-z0-9-]{0,29}$/;
export interface Menu {
  seconds:number; lastOrders:number;
  recipes:readonly number[];
  rotations:Record<number,number[]>;
  // Immutable, per-race metadata. The verifier can replay different editions concurrently.
  bonuses:readonly number[];
}
export function lineup(menu:Menu,seed:number) {
  return menu.recipes.map(id=>{
    const variants=menu.rotations[id];
    return variants ? variants[seed%(variants.length+1)-1] ?? id : id;
  });
}
interface Plan { real: number; line: number[]; legs: Leg[]; sights: [number, Sight][] }

const NORTH: Leg[] = [
  { street: 'rl', at: 0, name: 'JALAN RAJA LAUT', sub: 'under the rain trees' },
  { street: 'si', at: 1012, name: 'JALAN SULTAN ISMAIL', sub: 'mind the monorail' },
  { street: 'tu', at: 1211, name: 'JALAN TAR', sub: 'past Pertama and Odeon' },
];
const NORTH_SIGHTS: [number, Sight][] = [
  [50, 'dbkl'], [235, 'welcome'], [400, 'sogo'], [470, 'rainbow'], [560, 'pertama'], [770, 'ismail'], [860, 'school'], [935, 'school'], [1055, 'liberty'], [1160, 'perdana'], [1367, 'maju'], [1500, 'pertama'], [1555, 'odeon'],
];
/** From the Dang Wangi junction down Jalan TAR to the finish, `o` metres into the route. */
const HOME = (o: number): Leg[] => [
  { street: 'tr', at: o, name: 'JALAN TAR', sub: 'textiles, tudung, last push' },
  { street: 'rl', at: o + 702, name: 'DATARAN DBKL', sub: 'the finish is right there' },
];
const HOME_SIGHTS = (o: number): [number, Sight][] => [[o + 78, 'sogo'], [o + 395, 'coliseum'], [o + 585, 'masjid'], [o + 810, 'plaza'], [o + 920, 'dbkl']];

const PLANS: Record<RouteId, Plan> = {
  3: {
    real: 2444.17, line: DBKL_LINE,
    legs: [
      { street:'rl', at:0, name:'JALAN RAJA LAUT', sub:'Dataran DBKL to Bandaraya' },
      { street:'si', at:1094, name:'JALAN SULTAN ISMAIL', sub:'Right towards Maju Junction' },
      { street:'tu', at:1294, name:'JALAN TAR', sub:'Pertama and Odeon' },
      { street:'tr', at:1666, name:'SOGO', sub:'Straight on past Dang Wangi' },
      { street:'rl', at:2346, name:'JALAN TUN PERAK', sub:'Right to Dataran DBKL' },
    ],
    sights: [[18,'plaza'],[139,'dbkl'],[276,'welcome'],[493,'rainbow'],
      [540,'sogo'],[683,'pertama'],[796,'ismail'],[903,'school'],
      [1130,'liberty'],[1204,'perdana'],[1368,'maju'],[1578,'pertama'],
      [1618,'odeon'],[1712,'sogo'],[2035,'coliseum'],[2244,'masjid'],
      [2411,'plaza'],[2465,'dbkl'] /* return view beyond the finish */],
  },
  5: {
    real:4814.99, line:BUKIT_LINE,
    legs:[
      {street:'rl',at:0,name:'JALAN RAJA LAUT',sub:'Dataran DBKL to Bandaraya'},
      {street:'si',at:1094.5,name:'JALAN SULTAN ISMAIL',sub:'Right towards Maju Junction'},
      {street:'tu',at:1294.4,name:'JALAN TAR',sub:'Right past Pertama and Odeon'},
      {street:'dw',at:1666.2,name:'JALAN DANG WANGI',sub:'Left at SOGO towards Bukit Nanas'},
      {street:'am',at:2301.3,name:'JALAN AMPANG',sub:'Left along the forest edge'},
      {street:'si',at:2705.2,name:'JALAN SULTAN ISMAIL',sub:'Left under the monorail'},
      {street:'tu',at:3679.6,name:'JALAN TAR',sub:'Left at Maju Junction'},
      {street:'tr',at:4036.9,name:'SOGO',sub:'Straight on towards the Coliseum'},
      {street:'rl',at:4737.8,name:'JALAN TUN PERAK',sub:'Right to Dataran DBKL'},
    ],
    sights:[[18,'plaza'],[139,'dbkl'],[276,'welcome'],[493,'rainbow'],
      [540,'sogo'],[683,'pertama'],[796,'ismail'],[903,'school'],
      [1130,'liberty'],[1204,'perdana'],[1368,'maju'],[1578,'pertama'],[1618,'odeon'],
      [1735,'campbell'],[1825,'police'],[2050,'wisma'],
      [2360,'falls'],[2440,'sunway'],[2480,'footbridge'],
      [2990,'flyover'],[3245,'quill'],[3303,'sheraton'],[3418,'station'],[3566,'perdana'],
      [3745,'maju'],[3935,'pertama'],[3988,'odeon'],[4088,'sogo'],
      [4410,'coliseum'],[4615,'masjid'],[4708,'plaza'],[4840,'dbkl']],
  },
};

const GRID = 5, BEFORE = 60;
export class Route {
  readonly finish: number; readonly legs: Leg[]; readonly sights: [number, Sight][]; readonly line: number[];
  /** Metres per real metre. */ readonly scale: number;
  private turn: number[] = []; private acc = [0];
  menu?:Menu;
  constructor(readonly id: RouteId, readonly km: number, p: Plan, readonly road?: RoadPlan) {
    this.finish = km * 1000; this.scale = this.finish / p.real; this.line = p.line;
    this.legs = p.legs.map((l) => ({ ...l, at: l.at * this.scale })); this.sights = p.sights.map(([a, s]) => [a * this.scale, s]);
    // which way the street points, every few metres, unwrapped so it never jumps by a full circle
    const dirs: number[] = [];
    for (let i = 2; i < p.line.length; i += 2) { const x = p.line[i] - p.line[i - 2], y = p.line[i + 1] - p.line[i - 1]; this.acc.push(this.acc.at(-1)! + Math.hypot(x, y)); let a = Math.atan2(x, y); const q = dirs.at(-1); if (q !== undefined) a += Math.round((q - a) / 6.28318531) * 6.28318531; dirs.push(a); }
    const total = this.acc.at(-1)!, n = this.finish / GRID + BEFORE * 2;
    let raw = Array.from({ length: n + 1 }, (_, i) => { const s = (((i - BEFORE) * GRID) / this.finish) * total; let j = this.acc.findIndex((a) => a > s) - 1; if (s < 0) j = 0; else if (j < 0) j = dirs.length - 1; return dirs[j]; });
    // a real corner turns on the spot. Spread it out, so there is always road to see
    for (const w of (road ? [15, 7] : [20, 6])) { const sum = [0]; for (const v of raw) sum.push(sum.at(-1)! + v); raw = raw.map((_, i) => { const a = Math.max(0, i - w), b = Math.min(raw.length, i + w + 1); return (sum[b] - sum[a]) / (b - a); }); }
    if (road) {
      // The last two right turns are only 60 game metres apart. Ease into
      // the pair early and cap the angular speed so the camera stays readable.
      const end = n-BEFORE, cap = GRID/84;
      // The two lobes of the 5 km turn in opposite directions.
      const turns=id==='3'?1:id==='5'?0:Math.round((raw[end]-raw[BEFORE])/(2*Math.PI));
      raw.fill(raw[BEFORE]+turns*2*Math.PI,end);
      for (let i=end-1; i>=BEFORE; i--)
        raw[i] = Math.max(raw[i+1]-cap, Math.min(raw[i+1]+cap,raw[i]));
    }
    this.turn = raw;
  }
  /** Compass heading of the street at `d`, in radians. Grows past a full circle as the route goes round. */
  heading(d: number) { const f = Math.max(0, Math.min(this.turn.length - 1.001, d / GRID + BEFORE)), i = Math.floor(f); return this.turn[i] + (this.turn[i + 1] - this.turn[i]) * (f - i); }
  /** Where that is on the map, in metres east and north of Dataran DBKL. */
  spot(d: number): [number, number] {
    const s = ((((d % this.finish) + this.finish) % this.finish) / this.finish) * this.acc.at(-1)!, j = Math.max(1, this.acc.findIndex((a) => a >= s)), k = (s - this.acc[j - 1]) / (this.acc[j] - this.acc[j - 1]), l = this.line, i = j * 2;
    return [l[i - 2] + (l[i] - l[i - 2]) * k, l[i - 1] + (l[i + 1] - l[i - 1]) * k];
  }
  legAt(d: number) { let i = 0; while (i + 1 < this.legs.length && this.legs[i + 1].at <= d) i++; return i; }
}
// Preserve the course and obstacle seed of challenges created before the rebuild.
export const LEGACY_3 = new Route('3', 3, {
    real: 2453, line: [0, 87, -4, 594, -12, 826, 7, 894, 79, 1082, 246, 972, 170, 804, 140, 733, 132, 691, 150, 571, 204, 288, 209, 220, 194, 191, 49, -23, 1, 4, -1, -11, 0, 87],
    legs: [...NORTH, ...HOME(1583)], sights: [...NORTH_SIGHTS, ...HOME_SIGHTS(1583)],
  });
export const LEGACY_5 = new Route('5', 5, {
    real: 4854, line: [0, 87, -4, 594, -14, 811, 7, 894, 79, 1082, 246, 972, 140, 733, 132, 691, 141, 624, 216, 637, 248, 636, 365, 606, 526, 572, 569, 556, 741, 464, 760, 459, 778, 461, 787, 468, 831, 518, 885, 558, 917, 574, 952, 583, 1015, 597, 1100, 594, 1076, 643, 1035, 695, 993, 733, 924, 777, 871, 801, 661, 862, 600, 873, 372, 896, 297, 924, 264, 943, 239, 958, 153, 764, 140, 733, 132, 691, 150, 571, 204, 288, 209, 220, 194, 191, 49, -23, 1, 4, -1, -11, 0, 87],
    legs: [...NORTH,
      { street: 'dw', at: 1583, name: 'JALAN DANG WANGI', sub: 'storm over Bukit Nanas' },
      { street: 'am', at: 2218, name: 'JALAN AMPANG', sub: 'jungle on the right, towers ahead' },
      { street: 'si', at: 2622, name: 'JALAN SULTAN ISMAIL', sub: 'all the way under the monorail' },
      { street: 'tu', at: 3597, name: 'JALAN TAR', sub: 'you have been here before' },
      ...HOME(3969)],
    sights: [...NORTH_SIGHTS, [1672, 'campbell'], [1745, 'police'], [1825, 'police'], [2018, 'wisma'], [2262, 'falls'], [2466, 'sunway'], [2592, 'footbridge'], [2857, 'flyover'], [3205, 'sheraton'], [3300, 'quill'], [3360, 'station'], [3500, 'perdana'], [3753, 'maju'], [3886, 'pertama'], [3941, 'odeon'], ...HOME_SIGHTS(3969)],
  });
export const ROUTES: Record<RouteId, Route> = { 3: new Route('3', 3, PLANS[3], TAR), 5: new Route('5', 5, PLANS[5], BUKIT) };
export const isRoute = (s: string | null): s is RouteId => typeof s==='string' && Object.hasOwn(ROUTES,s);
/** Landmarks you can see from far away, on the same map. */
export const FAR_SIGHTS = { petronas: [1884, 735], tower: [1015, 182], merdeka: [639, -1078] } as const;
