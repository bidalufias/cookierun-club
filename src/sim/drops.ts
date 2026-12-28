import { COOKIES, SETS, type Rarity } from './collection';
import { BONUS } from './shop';
import type { Route } from './route';
import { rng } from './rng';

// We roll the tier before weighting individual flavours. Within a tier an
// undiscovered flavour gets three tickets, a duplicate one. The saved draw
// encodes the outcome so the verifier never needs a player's private album.
export const DROPS:Record<Rarity,{odds:number;duplicate:number}>={
  Classic:{odds:50,duplicate:25},
  Special:{odds:30,duplicate:50},
  Rare:{odds:15,duplicate:100},
  Legendary:{odds:5,duplicate:250}
};
export const tiers=Object.keys(DROPS) as Rarity[];
export function pool(route:Route) {
  const menu=route.menu;
  return menu ? [...menu.recipes,...Object.values(menu.rotations).flat()] : SETS[route.id];
}
function choices(route:Route,roll:number) {
  let at=roll%100;
  const tier=tiers.find(t=>(at-=DROPS[t].odds)<0)!;
  const list=pool(route).filter(id=>(route.menu?.bonuses[id]??BONUS[COOKIES[id].rarity])===BONUS[tier]);
  if(!list.length)throw Error('Missing '+tier+' cookies at '+route.id);
  return list;
}
export function flavour(route:Route,draw:number){
  const available=choices(route,draw);
  return available[Math.floor(draw/100)%available.length];
}
// Separate entropy from traffic keeps daily and shuffled retries interesting.
// Up to 200 flavours * 100 tier rolls * 200000 possible placements per choice.
export function drawDrop(route:Route,known:ReadonlySet<number>,random:()=>number=Math.random){
  const roll=Math.floor(random()*100), available=choices(route,roll);
  const weights=available.map(id=>known.has(id)?1:3);
  let ticket=random()*weights.reduce((a,b)=>a+b,0);
  const index=weights.findIndex(n=>(ticket-=n)<0);
  return roll+100*(index+available.length*Math.floor(random()*200000));
}
export const sharedDrop=(seed:number)=>Math.floor(rng(seed^0x5edb7ad1)()*4000000000);
