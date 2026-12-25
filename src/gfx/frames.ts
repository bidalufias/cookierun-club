import pack from '../assets/aina/poses.json';
import extras from '../assets/aina/inbetweens.json';
import crew from '../assets/crew/frames.json';
import styles from '../assets/crew/styles.json';
import { lift } from './aina';

// Each entry describes one complete drawing, including its shoe registration.
// A negative destination width reflects the whole rear pose for the other side.
type Sheet = Record<string, (string|number)[]>;
export const books:Record<number,Sheet>={1:{...pack.bounds,...extras},...crew};
for(const [bib,extra] of Object.entries(styles)) Object.assign(books[+bib],extra);
const urls=import.meta.glob<string>(['../assets/aina/*.webp','../assets/crew/*.webp'],{eager:true,import:'default'});
const pictures=new Map(Object.entries(urls).map(([path,url])=>[path.split('/').pop()!.split('.')[0],url]));
const pages=new Map<string,HTMLImageElement>();
let current=0, version=0;
let ready=Promise.resolve(false);

export function prepareRunner(bib:number) {
  if(bib===current) return ready;
  current=bib;
  const ticket=++version;
  pages.clear();
  const load=async(name:string)=>{
    const im=new Image();
    im.decoding='async';
    im.src=pictures.get(name)!;
    try {
      await im.decode();
      if(ticket===version) pages.set(name,im);
      return true;
    } catch {
      console.warn('Unavailable sprite page',name);
      return false;
    }
  };
  const names=new Set(Object.values(books[bib]).map(cell=>String(cell[0])));
  // Load only the selected runner. A late decode from an earlier choice
  // must never replace the current runner or keep a previous atlas alive.
  ready=Promise.all(Array.from(names,load)).then(results=>{
    if(ticket!==version) return false;
    if(results.every(Boolean)) return true;
    current=0; // let the player retry without reloading the game
    return false;
  });
  return ready;
}

export function available(bib:number,id:string,backup:string) {
  const has=(key:string)=>pages.has(String(books[bib][key]?.[0]));
  if(has(id)) return id;
  return has(backup)?backup:'';
}
export function drawFrame(c:CanvasRenderingContext2D,bib:number,id:string,x:number,y:number,scale:number) {
  const [page,...coords]=books[bib][id];
  const [sx,sy,sw,sh,dx,dy,w,h]=coords as number[];
  if(w<0) {c.save(); c.translate(x,0); c.scale(-1,1); x=0;}
  c.drawImage(pages.get(String(page))!,sx,sy,sw,sh,x+dx*scale,y+(dy-lift(id))*scale,Math.abs(w)*scale,h*scale);
  if(w<0) c.restore();
}
