/** DBKL 3 km, clockwise from the north side of Raja Laut / Parlimen.
 * Diagram https://sukanz.com/wp-content/uploads/2026/12/laluan-larian-3km-DBKL-tahun-2027.jpg
 * © OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright
 * Road centres from 38 connected ways (26 Dec 2026). Metres E/N in the
 * existing skyline frame. The short Parlimen link at Tun Perak is inferred.
 * The 3,000 m game clock scales the 2,444 m trace, not a certified GPX. */
export const DBKL_LINE = [
  1.9,5.2, 2.6,16.4, 2.3,22.9, 2.5,48.9, 1.6,79.3, 0.6,87.9,
  -2.6,177.8, -1.9,197.6, 1.4,212.7, 1.3,218.0, 1.1,229.0, 0.9,239.3,
  0.1,313.2, -0.2,336.8, -0.2,339.6, -0.4,369.8, -0.8,393.3, -1.4,446.0,
  -1.9,482.8, -2.0,495.9, -2.5,539.2, -3.0,586.2, -3.1,594.2, -3.5,608.1,
  -3.8,618.2, -8.1,708.5, -9.5,737.6, -9.9,745.3, -12.2,792.9, -12.3,795.6,
  -12.4,798.7, -13.1,811.6, -12.0,823.7, -11.8,826.3, 0.6,870.0, 7.5,894.7,
  16.1,915.4, 26.2,940.0, 33.4,957.4, 49.0,996.9, 53.8,1009.9, 59.5,1025.1,
  64.7,1040.3, 70.4,1056.5, 74.5,1068.2, 79.8,1082.6, 90.5,1075.7, 97.4,1071.1,
  111.0,1062.3, 144.1,1040.7, 179.2,1017.1, 189.0,1010.6, 203.8,1000.7, 232.8,981.3,
  246.3,972.6, 240.1,959.0, 238.1,954.6, 232.4,941.8, 228.1,931.6, 219.0,911.6,
  213.9,900.4, 202.8,875.5, 194.9,857.7, 185.2,835.9, 171.1,804.4, 166.6,794.3,
  165.9,792.7, 157.6,774.1, 156.8,772.3, 153.4,764.7, 141.0,733.8, 135.8,714.6,
  133.4,699.9, 132.8,691.4, 133.5,683.1, 137.6,650.7, 138.1,642.1, 141.2,624.6,
  143.2,612.8, 150.4,572.0, 158.5,533.0, 162.1,513.2, 164.6,499.6, 166.7,488.0,
  172.2,457.3, 178.2,429.8, 183.0,407.6, 185.2,395.4, 186.3,389.0, 190.0,369.5,
  198.3,323.3, 200.7,309.9, 200.9,308.5, 201.2,306.2, 204.2,289.0, 207.7,262.4,
  210.6,235.5, 210.5,231.2, 210.0,224.3, 209.4,220.8, 208.3,217.0, 206.8,213.3,
  205.0,209.5, 200.8,202.2, 194.7,191.6, 184.4,177.3, 129.6,96.8, 124.6,89.6,
  104.6,61.0, 97.6,51.3, 91.4,41.3, 67.9,4.2, 54.8,-15.6, 49.9,-22.6,
  43.2,-33.0, 31.0,-25.3, -0.3,-9.9, 1.9,5.2,
];

// Game metres. Fixed lane centres keep continuing lanes planted during merges.
// The two right turn lanes at Esfahan peel away in sequence. Race barriers
// guide the last junction into the existing three-lane finish gantry.
const five = [-2,-1,0,1,2], four = [-1,0,1,2], three = [-1,0,1], two = [-1,0];
export const CHANGES: readonly [number, number[]][] = [
  [0,five], [102,four], [1343,three], [1588,five], [2045,four],
  [2142,three], [2159,two], [2812,four], [2921,three],
];
// Adjacent poles on both sides of a junction count as one installation.
// Marked crossings are separate from traffic signals.
export const JUNCTIONS = [0,741,1343,1588,2045,2906];
export const CROSSING_LIGHTS = [212,379,971,2331,2798];
export const ZEBRAS = [14,212,379,587,724,971,1309,1369,1613,1909,2059,2331,2798,2895];
export const ISLANDS = [2464,2610]; // uncontrolled crossing points


/** DBKL 5 km, Dataran DBKL via Bukit Nanas.
 * https://sukanz.com/wp-content/uploads/2026/12/laluan-larian-5km-DBKL-tahun-2027.jpg
 * © OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright
 * 26 Dec 2026. Insert the east circuit after the first TAR / Dang Wangi
 * crossing, returning to the southbound carriageway at Maju Junction.
 * 4,815 m of street centres scaled to 5,000 game metres. The race barriers
 * and short closing link are interpretations, not an event survey.
 * Additional OSM ways in travel order:
 * 135720991, 1311172403, 1311172405, 4674191, 776076220, 772000426
 * 772000427, 103774414, 164030034, 771991633, 771991632, 771991631
 * 771991630, 39901847, 507104056, 164030049, 164030051, 1158360394
 * 684054947, 784579204, 778387802, 492875873, 1159857583, 777843104
 * 777843105, 753188813, 753188814, 25864322, 785107043
 */
export const BUKIT_LINE = [
  ...DBKL_LINE.slice(0,78*2),
  157.7,628.2, 189.7,633.7, 207.6,636.6, 216.7,637.7, 235.9,638.5, 248.5,637.0,
  302.3,622.7, 333.6,614.2, 339.0,612.9, 365.3,606.6, 424.4,595.7, 439.4,592.3,
  446.0,591.1, 452.4,589.5, 455.5,588.8, 526.7,573.0, 553.5,563.0, 560.5,560.7,
  569.5,556.3, 575.5,553.2, 593.9,543.6, 610.0,534.1, 632.3,522.4, 659.3,509.2,
  674.9,501.6, 686.8,495.5, 710.3,481.7, 742.0,464.6, 754.3,461.4, 760.7,460.0,
  767.2,459.8, 772.7,459.6, 778.4,461.4, 788.0,468.9, 795.3,476.0, 816.5,500.9,
  817.9,502.8, 824.3,510.0, 831.9,518.2, 841.4,525.6, 846.7,529.6, 857.0,537.4,
  866.2,545.2, 883.2,557.7, 885.2,559.1, 889.5,561.5, 895.3,564.2, 905.0,569.0,
  917.4,574.3, 928.9,577.8, 952.0,583.7, 953.1,583.9, 1008.1,595.6, 1015.4,597.3,
  1026.8,598.0, 1038.5,598.5, 1051.5,597.1, 1086.9,594.7, 1100.2,595.1, 1095.4,605.6,
  1089.8,617.9, 1084.7,629.4, 1076.3,643.7, 1070.0,652.4, 1065.9,658.2, 1058.8,668.0,
  1052.2,676.6, 1042.2,688.7, 1036.1,695.5, 1018.5,713.0, 1010.2,720.8, 1006.1,724.6,
  993.8,734.2, 969.5,751.6, 944.9,766.8, 924.6,778.1, 871.8,801.8, 846.6,809.0,
  836.3,811.9, 799.7,822.5, 791.3,825.3, 781.3,828.5, 772.7,831.2, 767.3,832.4,
  744.6,839.6, 734.0,843.5, 686.9,856.9, 661.7,862.8, 645.3,866.2, 640.0,867.2,
  601.0,873.7, 558.9,877.0, 486.3,883.2, 439.8,889.2, 433.3,889.6, 428.0,889.8,
  393.6,892.5, 372.2,896.8, 347.1,905.1, 345.2,905.8, 318.5,915.9, 297.4,924.9,
  264.3,943.5, 256.0,948.7, 244.8,956.0,
  ...DBKL_LINE.slice(55*2),
];

type Changes = readonly [number, number[]][];
export interface RoadPlan {
  finish: number;
  changes: Changes;
  junctions: number[];
  lights: number[];
  zebras: number[];
  islands: number[];
  // Non-signalised openings. Side zero opens both sides.
  openings: [number, number][];
  clear: number[];
  trails: number[];
  station: number;
  maju: number;
  divided: [number,number][];
}
export const TAR:RoadPlan = {
  finish:3000, changes:CHANGES, junctions:JUNCTIONS, lights:CROSSING_LIGHTS,
  zebras:ZEBRAS, islands:ISLANDS, openings:[[2159,1]],
  clear:[102,741,1343,1588,2045,2142,2159,2812,2906,2921],
  trails:[102,741,1343,1588,2045,2159,2812,2906],
  station:600, maju:1588, divided:[[1343,1588]],
};

// Two eastbound lanes on the two-way section of Dang Wangi. Let the
// outside runners merge one lane at a time before the two left turns.
// At Esfahan two turn lanes leave the course, just like the short loop.
export const BUKIT:RoadPlan = {
  finish:5000,
  changes:[[0,five],[86,four],[1137,three],[1344,five],
    [1690,four],[1710,three],[1730,two],[2169,three],[2261,four],
    [2370,three],[2390,two],[2654,three],[3821,five],[4192,four],
    [4268,three],[4288,two],[4841,four],[4933,three]],
  junctions:[0,627,1137,1344,1730,2809,3240,3821,4192,4920],
  lights:[179,320,822,2418,4434,4829],
  zebras:[12,179,320,497,612,822,1108,1158,1327,1364,1615,1711,1747,2063,2194,
    2292,2324,2410,2428,2795,2821,3226,3252,3815,3826,4077,4173,4204,4434,4829,4911],
  islands:[2292,2324,4546,4670],
  openings:[[1968,0],[2310,0],[2390,0],[4288,1]],
  clear:[86,627,1137,1344,1690,1710,1730,1968,2169,2261,2310,2370,2390,2418,
    2654,2809,3240,3821,4192,4268,4288,4841,4920,4933],
  trails:[86,627,1137,1344,1690,1730,1968,2169,2261,2310,2390,2418,
    2654,2809,3240,3821,4192,4288,4841,4920],
  station:480, maju:1344, divided:[[1137,1344],[1730,1968],[2809,3821]],
};
export function lanesAt(road:RoadPlan|undefined, d:number) {
  if (!road) return three;
  const changes=road.changes;
  let i=changes.length-1;
  while (i && changes[i][0]>d) i--;
  return changes[i][1];
}
export function legalLane(road:RoadPlan|undefined, d:number, lane:number) {
  const open=lanesAt(road,d);
  return Math.max(open[0],Math.min(open[open.length-1],lane));
}

// Signed displacement of the kerb relative to the original 9 m road.
// Widen before a lane opens. Close after the runner has moved clear.
export function verge(d:number, side:number, road:RoadPlan) {
  const changes=road.changes;
  const edge = (l:number[]) => side < 0 ? l[0]+1 : l[l.length-1]-1;
  let x = edge(changes[0][1]);
  for (let i=1; i<changes.length; i++) {
    const [at,lanes] = changes[i], y = edge(lanes);
    const start = at + ((y-x)*side>0 ? -22 : 1);
    if (d < start) break;
    if (d < at) return 2.4*(x+(y-x)*(d-start)/22);
    if (d < start+16) return 2.4*(x+(y-x)*(d-start)/16);
    x = y;
  }
  return 2.4*x;
}

/** Keep traffic clear of tapers and major junctions, even for a long lorry.
 * The lead-in gives runners time to move again after an automatic merge. */
export function nextRow(d:number,road:RoadPlan) {
  for (const at of road.clear) {
    if (d >= at-40 && d < at+32) d=at+32;
  }
  return d;
}
