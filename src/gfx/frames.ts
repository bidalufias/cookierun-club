import pack from '../assets/aina/poses.json';
import extras from '../assets/aina/inbetweens.json';
import crew from '../assets/crew/frames.json';
import styles from '../assets/crew/styles.json';
import { strideIds } from './aina';
import { isHome, register, strideSway } from './registration';

// Each entry describes one complete drawing, including its shoe registration.
// A negative destination width reflects the whole rear pose for the other side.
type Sheet = Record<string, (string|number)[]>;
export const books:Record<number,Sheet>={1:{...pack.bounds,...extras},...crew};
for(const [bib,extra] of Object.entries(styles)) Object.assign(books[+bib],extra);
// Hakim's last drawing has two low heels. The reflected passing pose
// puts the recovering shoe in the air before the next left contact.
books[2].GA16=books[2].GA08.map((v,i)=>i===7 ? -Number(v) : v);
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
    let timeout=0;
    try {
      await Promise.race([im.decode(),new Promise<never>((_,reject)=>{
        timeout=window.setTimeout(()=>reject(new Error('Image decode timed out')),20000);
      })]);
      if(ticket===version) pages.set(name,im);
      return true;
    } catch {
      console.warn('Unavailable sprite page',name);
      return false;
    } finally {clearTimeout(timeout);}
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

export function pageFor(bib:number,id:string) {
  return pages.get(String(books[bib][id][0]));
}
export function drawFrame(c:CanvasRenderingContext2D,bib:number,id:string,x:number,y:number,scale:number) {
  const f=register(bib,id,books[bib][id]);
  if(f.mirror) {c.save(); c.translate(x,0); c.scale(-1,1); x=0;}
  c.drawImage(pageFor(bib,id)!,f.sx,f.sy,f.sw,f.sh,
    x+(f.mirror?-f.x-f.w:f.x)*scale,y+f.y*scale,f.w*scale,f.h*scale);
  if(f.mirror) c.restore();
}

// Pack the selected runner once. Reuse a rectangle for reflected poses.
// The CPU only needs to retain the portrait pages after upload.
export function layout(bib:number) {
  const size=2048, scale=bib===1?.44:.52;
  type Rect={x:number,y:number,w:number,h:number};
  const slots=new Map<string,Rect>(), sprites=new Map<string,ReturnType<typeof register> & {source:string}>();
  for(const [id,cell] of Object.entries(books[bib])) {
    if(isHome(id)) continue;
    const f=register(bib,id,cell), source=cell.slice(0,3).join();
    sprites.set(id,{...f,source});
    if(!slots.has(source)) slots.set(source,{
      x:0,y:0,w:Math.min(f.sw,Math.ceil(f.w*scale)),h:Math.min(f.sh,Math.ceil(f.h*scale))
    });
  }
  let x=0,y=0,height=0;
  for(const rect of [...slots.values()].sort((a,b)=>b.h-a.h)) {
    if(x+rect.w+4>size){ x=0; y=height; }
    rect.x=x+2; rect.y=y+2;
    x+=rect.w+4; height=Math.max(height,y+rect.h+4);
  }
  const stride=strideIds(bib).map((id,i)=>{
    const f=sprites.get(id)!;
    return {id,top:f.y,sole:f.y+f.h,x:strideSway(i)};
  });
  return {slots,sprites,width:size,height,stride};
}

export function releaseRacePages(bib:number) {
  if(bib!==current) return;
  const home=new Set(Object.entries(books[bib]).filter(([id])=>isHome(id)).map(([,cell])=>cell[0]));
  for(const name of pages.keys()) if(!home.has(name)) pages.delete(name);
}
