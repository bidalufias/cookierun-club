import type { Route, StreetId } from '../sim/route';

export const ACCENT: Record<StreetId | 'fin', string> = {
  rl:'#ffbe39', si:'#39e5e3', tu:'#ff8862', tr:'#ff608b', dw:'#bda7ff', am:'#62e6a2', fin:'#ffcf33',
};

/** Ease across the turn itself. Cap each side at half a leg so the two
 * transitions on a short street never compete for control of the light. */
export function districtMix(route: Route, d: number) {
  const legs = route.legs, i = route.legAt(d);
  const to = i > 0 && d-legs[i].at < (legs[i+1]?.at ?? Infinity)-d ? i : i+1;
  if (to >= legs.length) return {from:legs[i].street, to:legs[i].street, k:0};
  const at = legs[to].at, prev = legs[to-1];
  const radius = Math.min(56,(at-prev.at)/2,((legs[to+1]?.at ?? route.finish)-at)/2);
  const t = Math.max(0,Math.min(1,.5+.5*(d-at)/radius));
  return {from:prev.street, to:legs[to].street, k:t*t*(3-2*t)};
}
