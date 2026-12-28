import type { Ev } from '../sim/sim';

const faces={egg:0,near:1,hurt:2,best:3};
const rows=[1,2,3,8,5,6];
export type Reaction=keyof typeof faces;
export function reaction(e:Ev,time:number,previous:number|null=null):Reaction|null {
  if(e.t==='finish') return previous!==null && time<previous ? 'best' : null;
  if(e.t==='hurt' || e.t==='crash' || (e.t==='bump' && e.pothole)) return 'hurt';
  if(e.t==='near' || e.t==='egg') return e.t;
  return null;
}
export function expression(bib:number,id:Reaction) {
  const el=document.createElement('i');
  el.className='expression '+id;
  el.setAttribute('aria-hidden','true');
  el.style.backgroundPosition=faces[id]*100/3+'% '+rows.indexOf(bib)*20+'%';
  return el;
}
