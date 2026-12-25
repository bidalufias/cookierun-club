import type { Look } from '../runners';
import { path, type Pen } from './ink';
import aina from '../assets/aina-sprite.webp';
import hakim from '../assets/hakim-sprite.webp';
import mei from '../assets/mei-sprite.webp';
import siti from '../assets/siti-sprite.webp';
import arjun from '../assets/arjun-sprite.webp';
import priya from '../assets/priya-sprite.webp';
import nadia from '../assets/nadia-sprite.webp';
import first from '../assets/crew-79.webp';
import second from '../assets/crew-8b.webp';
import last from '../assets/nadia.webp';

const sheets=[aina,hakim,mei,siti,arjun,priya,nadia,first,second,last].map(src=>{
  const image=new Image(); image.src=src; return image;
});
export const spritesReady=()=>Promise.all(sheets.map(i=>i.decode()));
export const atlas=(k:Look)=>sheets[k.bib-1];
export const portraitSheet=(k:Look)=>sheets[7+Math.floor((k.bib-1)/3)];
export function original(c:Pen,k:Look) {
  c.drawImage(portraitSheet(k),384*((k.bib-1)%3),0,384,768,0,0,384,768);
}

// Pixel registration per bib. Two hand-painted views share a 368x1600 atlas.
// The registration pin lies at x=92 in half-size drawing coordinates.
export const hem=[0,279,252,259,286,241,257,243];
export const shoulder=[0,114,108,120,111,101,118,110];
export const width=[0,40,50,40,42,49,42,42];
export const rearHem=[0,272,256,257,279,249,262,247];
const backShoulder=[0,40,45,43,43,48,42,41];
const cuts=new Map<string,Path2D>();
export function panel(c:Pen,k:Look,back:boolean) {
  const n=k.bib, key=(back?'b':'f')+n;
  const h=back?rearHem[n]:hem[n], w=back?backShoulder[n]:width[n];
  const y=shoulder[n], scarf=k.style==='hijab';
  let clip=cuts.get(key);
  if(!clip) {
    const side=(s:number)=>{
      const m=s*(back?47:36), a=s*w;
      const top=back?(n===7||n===6?88:79):(scarf?87:y-21);
      if(n===7 && back)return [[s*36,top],[s*38,y+1],[s*43,144],[s*42,181],[s*36,190],[s*54,238],[s*32,245],[s*10,247]];
      return [[a,top],[a,y+1],[m,y+48],[s*(back?44:35),h-(scarf?86:61)],
        [s*67,h-12],[s*67,h-5],[s*47,h-3],[s*21,h]];
    }
    const outline=[...side(1),...side(-1).reverse()];
    // Keep the neck and a short length of the original collar.
    const cap=back?'':('M-16 '+(y-39)+' L16 '+(y-39)+' L19 '+(y-21)+' ');
    clip=path(cap+(back?'M':'L')+outline.map(p=>p.join(' ')).join(' L')+(back?'Z':' L-19 '+(y-21)+'Z'));
    cuts.set(key,clip);
  }
  c.save(); c.clip(clip);
  c.drawImage(atlas(k),0,back?1024:0,368,576,-92,0,184,288);
  c.restore();
}

export function legsFront(c:Pen,k:Look) {
  const h=hem[k.bib];
  c.save();
  // The trouser waistband stays behind the curved hem through a side reach.
  c.fillStyle=k.pants;
  c.beginPath(); c.roundRect(-47,h-24,94,42,12);c.fill();
  c.beginPath();c.rect(-76,h+1,152,512-h);c.clip();
  c.drawImage(atlas(k),0,0,368,1024,-92,0,184,512);c.restore();
}

// Chin, pin at base of neck, original artwork silhouette. Crop out any
// raised hands before adding the animated arms.
type Head=[number,number,number,string];
const heads:Head[]=[
 [0,0,1,''],
 [215,136,.705,'M125 0H290V146L269 144L258 169Q207 164 182 135L150 136Z'],
 [196,118,.72,'M110 0H280V112L210 112L198 121L169 109L165 90L103 95Z'],
 [190,139,.70,'M111 0H270V145L214 143L193 155L164 144L120 148Z'],
 [211,125,.704,'M133 0H280V130L262 148L250 161Q198 146 166 120L128 120Z'],
 [189,107,.75,'M114 0H254V105L205 104L191 110L165 99L153 83L139 105L112 108Z'],
 [187,131,.715,'M30 0H260V140L214 141L196 153L154 137L101 159L75 203L22 201Z'],
 [190,116,.73,'M51 0H239V117L201 117L192 120L168 112L157 91L146 119L48 121Z']
];
type Lid=[number,number,number,number,number,string];
const eyes:Lid[][]=[
 [],
 [ [216,85,24,22,11,'#ffb178'],[243,94,12,15,10,'#ef9460'] ],
 [ [194,70,14,18,8,'#ed9561'],[219,77,12,14,8,'#e28854'] ],
 [ [171,103,-13,19,10,'#ffc188'],[201,94,-23,19,10,'#ffc48a'] ],
 [ [215,75,21,21,11,'#f8a577'],[244,83,12,15,10,'#e99469'] ],
 [ [183,56,13,18,8,'#b7633c'],[210,61,14,14,8,'#a65332'] ],
 [ [170,82,22,22,11,'#d18756'],[201,91,9,17,11,'#c4734c'] ],
 [ [185,66,21,23,11,'#ffb77e'],[216,76,11,17,10,'#f7a069'] ]
];
export function head(c:Pen,k:Look,tilt:number,blink:number) {
  const [x,y,scale,d]=heads[k.bib];
  c.save();c.translate(0,shoulder[k.bib]-(k.wrap&&k.style==='hijab'?19:30));
  c.rotate(tilt);c.scale(scale,scale);c.translate(-x,-y);
  c.clip(path(d));original(c,k);
  if(blink) eyes[k.bib].forEach(([px,py,a,w,h,skin],i)=>{
    if(blink===1 && i) return;
    c.save();c.translate(px,py);c.rotate(a*Math.PI/180);c.scale(w/20,h/10);
    c.fillStyle=skin;c.beginPath();c.ellipse(0,0,10.6,5.7,0,0,7);c.fill();
    c.fillStyle='#30151b';c.fill(path('M-10 -2Q0 3 10 -2Q1 8 -10 -2'));c.restore();
  });
  c.restore();
}
