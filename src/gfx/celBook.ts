import book from '../assets/packed/film.json';

type FilmPage={width:number,height:number,frames:Record<string,number[]>};
export type Action=keyof typeof book.times;
export const timing=book.times;
export const films:Record<number,FilmPage>=book.atlases;
export const artUnit=2.64/600;

const strips=Object.fromEntries(Object.entries(timing).map(([name,durations])=>{
  let total=0;
  const ends=durations.map(ms=>(total+=ms));
  const cells=ends.map((_,i)=>name+String(i+1).padStart(2,'0'));
  return [name,{total,ends,cells}];
})) as Record<Action,{total:number,ends:number[],cells:string[]}>;

// The sheet records nonuniform exposure lengths. Moving the clock across a
// boundary changes the whole cel, with no blends or spatial interpolation.
export function expose(action:Action,progress:number) {
  const {ends,cells,total}=strips[action];
  const at=progress*total;
  let i=0;
  while(i<ends.length-1 && at>=ends[i]) i++;
  return cells[i];
}
export function stepDrawing(phase:number,sprinting:boolean) {
  const cycle=phase/(2*Math.PI);
  return expose(sprinting?'sprint':'run',cycle-Math.floor(cycle));
}
