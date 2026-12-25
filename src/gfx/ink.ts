import type { Look } from '../runners';
export type Pen=CanvasRenderingContext2D;
type Fill=string | CanvasGradient;
export const mix=(a:number,b:number,k:number)=>a+(b-a)*k;
export const smooth=(x:number)=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)};
export const rad=Math.PI/180;
const paths=new Map<string,Path2D>();
export function path(d:string) {
  let p=paths.get(d);
  if(!p) {p=new Path2D(d);paths.set(d,p)}
  return p;
}
export function ink(c:Pen,d:string,fill:Fill,line='',w=1.1) {
  const p=path(d);
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(line){c.strokeStyle=line;c.lineWidth=w;c.lineJoin='round';c.lineCap='round';c.stroke(p)}
}
export function shade(c:Pen,r:number,...colors:string[]){
  const g=c.createLinearGradient(-r,0,r,0);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
}
const skin=[
  [],['#fdcc96','#f89e64','#cf6640','#72323a'],['#ffbc71','#e5884f','#b15432','#662934'],
  ['#ffe2ae','#ffbd88','#e58a56','#863844'],['#ffce95','#f59e64','#ce6038','#68293b'],
  ['#eb9850','#b8582a','#81371e','#491d23'],['#ffc181','#c67442','#9e462c','#5f2a22'],
  ['#ffda9d','#ffa465','#df6940','#732231'],
];
const light=['','#ffe478','#6cf9d3','#ff7990','#56a4ff','#ff7842','#dbb4ff','#ffad30'];
const dark=['','#ad4811','#095872','#a70655','#171489','#8b1231','#603593','#c4330f'];
export function weave(c:Pen,k:Look,w:number) {
  return shade(c,w,light[k.bib],k.top,k.top,dark[k.bib]);
}

// Draw each segment around its own anatomical pivot. The bright broken
// contours, two-tone folds and tapered ink lines match the kit illustrations.
export function fist(c:Pen,k:Look,open=false){
  const [lit,mid,low,line]=skin[k.bib];
  const paint=shade(c,13,lit,mid,low);
  if(open){
    ink(c,'M-8 -2 Q-15 5 -14 16 L-10 26 Q-7 29 -7 25 L-8 15 L-6 15 L-4 39 Q-1 43 1 39 L1 16 L9 37 Q12 40 14 35 L8 13 Q12 8 8 5 L6 -3Z',paint,line);
    ink(c,'M-7 12 Q-3 6 5 10 L4 14 L-5 16Z',mid,line,.8);
    ink(c,'M-5 17 L-3 32 L-3 19Z M5 17 L12 34 L9 22Z',lit);
  } else {
    ink(c,'M-7 -3 Q-7 1 -11 7 L-10 16 Q-8 21 -5 20 Q-2 23 1 21 Q6 22 8 18 Q13 16 11 9 L7 -3Z',paint,line);
    ink(c,'M-10 8 L-7 17 L-2 20 L8 16 L9 19 L2 22 L-6 21 L-10 17Z',low);
    ink(c,'M-9 9 Q-6 6 -1 10 L4 8 Q7 4 5 3 L-4 3 Q-10 4 -9 9',mid,line,.8);
    ink(c,'M-8 8 L-6 5 L1 5 L2 6Z M-7 12 L-6 16 L-4 16 L-5 12Z M-3 13 L-1 16 L-1 12Z',lit);
    ink(c,'M-5 20 L-6 16 M0 21 L-1 17 M5 20 L4 16','',line,.8);
  }
}

export function arm(c:Pen,k:Look,s:number,x:number,y:number,upper:number,lower:number,gesture=false,back=false,foreshorten=1) {
  const [lit,mid,low,line]=skin[k.bib], long=!!k.sleeves;
  const male=k.style==='short'||k.style==='cap';
  const trim=k.bib===5?'#ffb329':k.bib===4?'#58ede7':k.trim;
  const watch=k.band??(male?'#24213a':k.shoe);
  const flex=male?1.15:1;
  const edge='#29172d';
  c.save();c.translate(x,y);c.scale(s,1);c.rotate(-upper*rad);
  c.save();c.scale(flex,foreshorten);
  ink(c,'M-13 12 Q-16 34 -11 53 L-10 74 Q0 91 10 74 L14 45 Q16 26 11 12Z',long?weave(c,k,15):shade(c,14,low,mid,lit),long?edge:line);
  ink(c,'M-14 22 L-10 58 L-5 64 L-4 44 L8 27Z','#57112e48');
  if(!long)ink(c,'M10 33 L12 40 L9 60 L8 45 L0 56Z',lit);
  ink(c,'M-17 7 Q-17 -13 -4 -16 Q12 -20 17 -5 Q22 6 21 22 L23 35 Q7 30 -17 36 L-19 26Z',weave(c,k,22),edge);
  ink(c,'M-16 -2 Q-11 -17 2 -15 L9 -11 L-4 -11 L-13 7Z','#fff5b9ac');
  ink(c,'M-17 0 L-10 16 L9 25 L-13 22 L-8 28 L-16 34Z','#56112c42');
  ink(c,'M-17 30 Q-2 25 22 30 L23 34 Q6 30 -17 35Z',trim);
  ink(c,'M-14 15 L2 20 L-7 15 L10 23 L-6 20Z','#fff6d68f');
  c.restore();
  c.translate(0,74*foreshorten);
  c.fillStyle=long?k.top:mid;
  c.beginPath();c.arc(0,0,9.5*flex,0,7);c.fill();
  c.rotate((upper-lower)*rad);
  c.save();c.scale(flex,1);
  if(long){
    ink(c,'M-11 -4 Q-20 13 -14 22 L-15 35 L-17 42 L-11 52 L-9 66 L9 66 L12 54 Q21 43 15 37 L14 13 L10 -6',weave(c,k,16),edge);
    ink(c,'M-16 12 L-4 19 L2 41 L-9 30 L-13 44 L2 46 L-10 54 L-16 43 L-14 23Z','#2b105e50');
    ink(c,'M12 9 L13 28 L6 36 L11 22 L4 32Z M-13 41 L-1 45 L-12 44Z','#ffecb998');
  } else {
    ink(c,'M-9 -4 Q-14 8 -11 23 L-6 61 L7 61 Q9 41 13 25 Q16 9 9 -4',shade(c,13,low,mid,lit),line);
    ink(c,'M-10 1 L-4 9 L-9 21 L-5 48 L-2 24 L6 10 L-3 13Z','#76233740');
    ink(c,'M9 0 Q15 10 11 21 L7 32 L10 15 L4 20Z','#ffe4b5ac');
  }
  c.restore();
  if(s===(back?-1:1)){
    ink(c,'M-11 49 Q-1 47 11 49 L10 60 L-10 60Z',watch,edge);
    ink(c,'M-6 50 L4 50 L5 58 L-5 58Z','#19233e','#ffce6e',.8);
    ink(c,'M-4 51 L3 51 L-4 55Z','#98ffff99');
  }
  c.translate(0,61);c.rotate(.09);c.scale(flex,flex);
  fist(c,k,gesture);
  c.restore();
}
