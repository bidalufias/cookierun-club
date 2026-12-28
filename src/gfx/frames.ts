import actions from '../assets/crew/expressions.json';
import { pack as place, type Rect } from './packing';
import pack from '../assets/aina/poses.json';
import extras from '../assets/aina/inbetweens.json';
import crew from '../assets/crew/frames.json';
import styles from '../assets/crew/styles.json';
import junWei from '../assets/crew/junwei.json';
import victories from '../assets/crew/victories.json';
import { films } from './celBook';
import { strideIds } from './aina';
import { isHome, register, strideSway } from './registration';

// Each entry describes one complete drawing, including its shoe registration.
// A negative destination width reflects the whole rear pose for the other side.
type Sheet = Record<string, (string|number)[]>;
export const books:Record<number,Sheet>={1:{...pack.bounds,...extras},...crew,8:junWei};
for(const [bib,extra] of Object.entries(styles)) Object.assign(books[+bib],extra);
for(const [bib,extra] of Object.entries(victories)) Object.assign(books[+bib],extra);
for(const [bib,extra] of Object.entries(actions)) Object.assign(books[+bib],extra);

// Keep the source library intact. Only poses the current state machine can
// reach should compete for texels on a phone.
export function raceFrames(bib:number) {
  const ids=new Set([...strideIds(bib),...'J02 J03 J04 D08 J05 D09 J06 D10 D11 J07 J08 D03 D04 J09 J10'.split(' ')]);
  const starter=!!books[bib].VC08;
  const ranges:[string,number,number][]=[
    ['AC',3,6],['L',1,12],['LF',1,8],['RT',1,8],['FL',1,6],['FI',starter?5:1,6],
    ['AIR',7,9],['UP',7,12],['ST',1,12],['S',1,9],['RC',bib===1?1:2,12]
  ];
  if(starter) ranges.push(['PT',1,4],['VC',1,8]);
  else ranges.push(['WI',7,12]);
  for(const [prefix,start,end] of ranges) {
    for(let i=start;i<=end;i++) ids.add(prefix+String(i).padStart(2,'0'));
  }
  return ids;
}

// Production only needs the home sheets and one pre-packed texture per
// runner. The editable sources stay in the repository for tools/bake-cels.
const urls=import.meta.glob<string>([
  '../assets/packed/film-*.webp','../assets/aina/welcome*.webp','../assets/aina/stretch*.webp',
  '../assets/aina/links*.webp','../assets/crew/*-home.webp','../assets/crew/*-style.webp',
  '../assets/crew/*-ritual.webp','!../assets/crew/siti-*.webp','!../assets/crew/nadia-*.webp'
],{eager:true,import:'default'});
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
  const names=new Set(Object.entries(books[bib]).filter(([id])=>isHome(id))
    .map(([,cell])=>String(cell[0])));
  names.add('film-'+bib);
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

export function raceSheet(bib:number) {return bib===current ? pages.get('film-'+bib) : undefined;}
export function pageFor(bib:number,id:string) {
  return bib===current ? pages.get(String(books[bib][id][0])) : undefined;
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
const layouts=new Map<number,ReturnType<typeof makeLayout>>();
export function layout(bib:number) {
  let result=layouts.get(bib);
  if(!result) {result=makeLayout(bib);layouts.set(bib,result);}
  return result;
}
function makeLayout(bib:number) {
  const size=2048, running=strideIds(bib);
  // The run repeats hundreds of times per race. Keep the full source detail
  // of these cels, and fit shorter actions around them in one mobile texture.
  const full = new Set(running.map(id=>books[bib][id].slice(0,3).join()));
  const photo=books[bib].VC08;
  if(photo) full.add(photo.slice(0,3).join());

  const slots=new Map<string,Rect>(), sprites=new Map<string,ReturnType<typeof register> & {source:string}>();
  for(const id of raceFrames(bib)) {
    const cell=books[bib][id];
    if(!cell) throw Error('Missing drawing '+bib+' '+id);
    const f=register(bib,id,cell), source=cell.slice(0,3).join();
    sprites.set(id,{...f,source});
  }
  const cells = new Map([...sprites.values()].map(f=>[f.source,f]));
  const fit=(percent:number)=>{
    const scale=percent/100;
    slots.clear();
    for(const [id,f] of cells) {
      const w=full.has(id) ? f.sw : Math.min(f.sw,Math.ceil(f.w*scale));
      const h=full.has(id) ? f.sh : Math.min(f.sh,Math.ceil(f.h*scale));
      slots.set(id,{x:0,y:0,w,h});
    }
    return place(slots,size);
  };
  let low=28,high=100;
  while(high-low>1) {
    const mid=Math.floor((low+high)/2);
    if(fit(mid)<=size) low=mid;
    else high=mid;
  }
  const height=fit(low);
  if(height>size) throw Error('Race texture overflow for bib '+bib);
  const stride=running.map((id,i)=>{
    const f=sprites.get(id)!;
    return {id,top:f.y,sole:f.y+f.h,x:strideSway(i)};
  });
  return {slots,sprites,width:size,height,stride};
}

// Preserve two complete drawings for the result and export, so even a
// crash beside a bus can't hide the runner. Release the rest of the sheet.
let photo:{bib:number; win:HTMLCanvasElement; attempt:HTMLCanvasElement}|undefined;
export function resultPose(bib:number,done:boolean){
  return photo?.bib===bib ? (done ? photo.win : photo.attempt) : undefined;
}
export function releaseRacePages(bib:number) {
  if(bib!==current) return;
  const sheet=raceSheet(bib),frames=films[bib]?.frames;
  if(sheet && frames && photo?.bib!==bib){
    const keep=([x,y,w,h]:number[])=>{
      const image=document.createElement('canvas');
      image.width=w;image.height=h;
      image.getContext('2d')!.drawImage(sheet,x,y,w,h,0,0,w,h);
      return image;
    };
    photo={bib,win:keep(frames.VC08),attempt:keep(frames.run03)};
  }
  pages.delete('film-'+bib);
}
