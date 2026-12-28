import type { Sim } from '../sim/sim';

// Art-directed rises and descents, in game metres. Start, corners near the
// line and photo area stay flat. These are visual grades, not GPS elevations.
const common=[[185,470,.041],[785,1035,.036]];
const short=[[1730,2010,.043]];
const long=[[1910,2360,.057],[2460,2750,.04],[3130,3480,.038],[4130,4400,.043]];
export function roadGrade(d:number,route:string) {
  for(const [a,b,grade] of d<1100 ? common : route==='5'?long:short) {
    if(d<=a || d>=b) continue;
    const rise=Math.sin(2*Math.PI*(d-a)/(b-a));
    return grade*rise*Math.abs(rise);
  }
  return 0;
}
export function incline(s:Sim) {
  if(s.air || s.done || s.slide>0) return 0;
  return s.climbing ? 1 : roadGrade(s.d,s.route.id)/.057;
}
