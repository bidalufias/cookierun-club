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
export function lanesAt(dbkl: boolean, d: number) {
  if (!dbkl) return three;
  let i = CHANGES.length-1;
  while (i && CHANGES[i][0] > d) i--;
  return CHANGES[i][1];
}
export function legalLane(dbkl: boolean, d: number, lane: number) {
  const open = lanesAt(dbkl,d);
  return Math.max(open[0], Math.min(open[open.length-1],lane));
}

// Signed displacement of the kerb relative to the original 9 m road.
// Widen before a lane opens. Close after the runner has moved clear.
export function verge(d:number, side:number) {
  const edge = (l:number[]) => side < 0 ? l[0]+1 : l[l.length-1]-1;
  let x = edge(five);
  for (let i=1; i<CHANGES.length; i++) {
    const [at,lanes] = CHANGES[i], y = edge(lanes);
    const start = at + ((y-x)*side>0 ? -22 : 1);
    if (d < start) break;
    if (d < at) return 2.4*(x+(y-x)*(d-start)/22);
    if (d < start+16) return 2.4*(x+(y-x)*(d-start)/16);
    x = y;
  }
  return 2.4*x;
}

// Adjacent poles on both sides of a junction count as one installation.
// Marked crossings are separate from traffic signals.
export const JUNCTIONS = [0,741,1343,1588,2045,2906];
export const CROSSING_LIGHTS = [212,379,971,2331,2798];
export const ZEBRAS = [14,212,379,587,724,971,1309,1369,1613,1909,2059,2331,2798,2895];
export const ISLANDS = [2464,2610]; // uncontrolled crossing points

/** Keep traffic clear of tapers and major junctions, even for a long lorry.
 * The lead-in gives runners time to move again after an automatic merge. */
export function nextRow(d:number) {
  for (const at of [102,741,1343,1588,2045,2142,2159,2812,2906,2921]) {
    if (d >= at-40 && d < at+32) d=at+32;
  }
  return d;
}
