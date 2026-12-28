import type { Sim } from './sim/sim';
import { SHOPS } from './sim/shop';
import type { Look } from './runners';
import { COOKIES, TIERS } from './sim/collection';
import { drawCookie } from './cookies';
import { clock } from './share';
import { spare } from './closing';

type Pen = CanvasRenderingContext2D;
export interface Photo {
  street: HTMLImageElement;
  shop: HTMLImageElement;
  pose?: HTMLCanvasElement;
  night:boolean;
  runner:Look;
}
const ink='#0c1531', gold='#ffcf32', red='#ff483f', cream='#fffaf1', mint='#55f8dc';
const font=(size:number,style='italic 800')=>style+' '+size+'px "Barlow Condensed", sans-serif';

export const runMode=(s:Sim)=>s.lastOrders?'Last Order':s.opening?'Standard':'Classic';
export const runContext=(s:Sim)=>'Kuala Lumpur  ·  '+s.route.km+' km  ·  '+runMode(s);
export const finishMeasure=(s:Sim)=>s.done?clock(s.t)+' min':Math.floor(Math.min(s.d,s.route.finish)).toLocaleString('en')+' m';

function type(g:Pen,label:string,x:number,y:number,size:number,colour:string,limit=960,style='italic 800') {
  g.font=font(size,style);
  const width=g.measureText(label).width;
  if(width>limit)g.font=font(size*limit/width,style);
  g.fillStyle=colour;g.textAlign='center';g.fillText(label,x,y);
}

// The two rows, three red slashes, keyline, tilt and offset match the home mark.
// The mark and shop sign never share the same bounds.
function wordmark(g:Pen,x:number,y:number,scale:number) {
  g.save();g.translate(x,y);g.scale(scale,scale);
  g.rotate(-Math.PI/30);g.transform(1,0,-Math.tan(Math.PI/30),1,0,0);
  g.textAlign='center';g.lineJoin='round';g.miterLimit=2;
  const rows:[string,number,number,number,string][]=[
    ['///',-242,-26,70,red],['COOKIE',47,-6,151,cream],['RUN CLUB',0,108,124,gold]
  ];
  for(const dy of [17,8,0])for(const [str,at,baseline,size] of rows){
    g.font=font(size);
    g.strokeStyle=dy===17?red:ink;g.lineWidth=18;
    g.strokeText(str,at,baseline+dy);
  }
  for(const [str,at,baseline,size,c] of rows)type(g,str,at,baseline,size,c);
  g.restore();
}

function shadow(g:Pen,x:number,y:number,w:number,h:number) {
  g.save();g.translate(x,y);g.scale(w,h);
  const fade=g.createRadialGradient(0,0,.15,0,0,1);
  fade.addColorStop(0,'#07091dcc');fade.addColorStop(1,'#080d2400');
  g.fillStyle=fade;g.fillRect(-1,-1,2,2);g.restore();
}

function seal(g:Pen,x:number,y:number) {
  g.save();g.translate(x,y);g.rotate(-.17);
  const foil=g.createLinearGradient(-20,-96,35,110);
  for(const [off,c] of [[0,'#fff7a8'],[.3,'#ffa81e'],[.5,'#fff6ac'],[.78,'#ed930f'],[1,'#ffe584']] as const)foil.addColorStop(off,c);
  const disk=(r:number,c:string|CanvasGradient)=>{
    g.fillStyle=c;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill();
  };
  const brown='#752d0c';
  disk(99,brown);disk(94,foil);disk(83,brown);disk(80,foil);
  g.strokeStyle=brown;g.lineWidth=4;g.setLineDash([3,9]);
  g.beginPath();g.arc(0,0,89,0,Math.PI*2);g.stroke();g.setLineDash([]);
  g.beginPath();g.lineWidth=12;g.moveTo(-26,-44);g.lineTo(-6,-23);g.lineTo(30,-59);g.stroke();
  g.fillStyle=brown;g.fillRect(-99,-5,198,52);
  type(g,'GOLD',0,37,52,'#ffe68b');
  g.restore();
}

/** Draw the same full illustration on the phone and on the fixed-size export.
 * Only the street bleeds past the edges. Keep both shoes, the shop and the
 * complete logo inside a protected frame even on a short/wide device. */
export function paintFinish(g:Pen,w:number,h:number,s:Sim,p:Photo,exportStamp=false) {
  const success=s.done && p.pose && p.shop.naturalWidth;
  g.save();
  g.beginPath();g.rect(0,0,w,h);g.clip();
  g.fillStyle=ink;g.fillRect(0,0,w,h);
  const scale=Math.min(w/1080,h/1040), cx=w/2;
  const left=cx-540*scale;
  if(p.street.naturalWidth) {
    const sky=p.street, sw=sky.naturalWidth/2, sh=sky.naturalHeight;
    const height=Math.max(w*sh/sw,h*1.6);
    g.drawImage(sky,p.night?sw:0,0,sw,sh,0,h*.80-height*.565,w,height);
  }
  const wash=g.createLinearGradient(0,0,0,h);
  wash.addColorStop(0,'#06133688');wash.addColorStop(.39,'#14245812');
  wash.addColorStop(.78,'#0c153108');wash.addColorStop(1,'#060e2990');
  g.fillStyle=wash;g.fillRect(0,0,w,h);
  if(success) {
    g.save();
    g.translate(left,h-1040*scale);g.scale(scale,scale);
    const sh=p.shop, fig=p.pose!, sw=768, fh=618, fw=fh*fig.width/fig.height;
    shadow(g,678,825,452,56);
    g.drawImage(sh,291,825-sw*sh.naturalHeight/sh.naturalWidth,sw,sw*sh.naturalHeight/sh.naturalWidth);
    shadow(g,219,954,213,40);
    g.imageSmoothingQuality='high';
    g.shadowColor='#06112cb3';g.shadowOffsetY=6*scale;g.shadowBlur=13*scale;
    g.drawImage(fig,216-fw/2,344,fw,fh);
    g.shadowColor='transparent';
    // A handful of ribbons along the edges, away from the lettering and face.
    const confetti=[[44,205],[72,325],[122,262],[47,512],[341,315],[79,721],[993,116],[911,220],[990,289],[860,338],[456,850],[973,885],[550,369],[919,66]];
    for(const [i,[x,y]] of confetti.entries()){
      g.save();g.translate(x,y);g.rotate(i*2.45+.54);
      g.fillStyle=[gold,mint,red,cream][i%4];g.fillRect(-5,-12,10,24);
      g.restore();
    }
    if(exportStamp && s.lastOrders)seal(g,900,800);
    g.restore();
  } else if(p.pose) {
    // The road sign gives the remaining distance, even if traffic hid
    // the runner when time ran out. No confetti or gold on an attempt.
    g.save();g.translate(left,h-1040*scale);g.scale(scale,scale);
    const fw=590*p.pose.width/p.pose.height;
    shadow(g,240,955,196,40);
    g.imageSmoothingQuality='high';
    g.drawImage(p.pose,240-fw/2,361,fw,590);
    g.translate(702,545);g.rotate(-.055);
    g.fillStyle=ink;g.fillRect(-315,-133,630,282);
    g.fillStyle=gold;g.fillRect(-306,-124,612,250);
    g.fillStyle=ink;g.fillRect(-297,-115,594,232);
    type(g,(s.opening?SHOPS[s.route.id].name:'FINISH').toUpperCase(),-42,-12,82,cream,445);
    type(g,Math.max(0,Math.ceil(s.route.finish-s.d)).toLocaleString('en')+' m to go',-42,75,76,gold,426);
    g.strokeStyle=gold;g.lineWidth=19;g.lineJoin='round';g.lineCap='round';
    g.beginPath();g.moveTo(222,55);g.lineTo(222,-55);g.moveTo(179,-11);g.lineTo(222,-55);g.lineTo(265,-11);g.stroke();
    g.restore();
  }
  wordmark(g,cx,Math.max(173*scale,(h-690*scale)*.51),scale*.97);
  g.save();g.translate(cx+123*scale,h-148*scale);g.scale(scale,scale);
  g.rotate(-.05);g.transform(1,0,-.16,1,0,0);
  g.fillStyle=red;g.fillRect(-157,-35,315,83);
  g.fillStyle=ink;g.fillRect(-157,-42,315,82);
  g.fillStyle=gold;g.fillRect(-150,-35,77,68);
  type(g,String(p.runner.bib).padStart(2,'0'),-112,20,56,ink);
  type(g,p.runner.name.toUpperCase(),40,19,52,cream,196);
  g.restore();
  const edge=h-46*scale;
  for(const [dy,c] of [[-28,gold],[-17,red],[0,ink]] as const){
    g.beginPath();g.moveTo(0,edge+(dy+35)*scale);g.lineTo(w,edge+(dy-35)*scale);g.lineTo(w,h);g.lineTo(0,h);g.closePath();g.fillStyle=c;g.fill();
  }
  g.restore();
}

export function cardStory(s:Sim,name:string) {
  const player=name.trim()||'I', shop=SHOPS[s.route.id].name;
  if(!s.opening)return player+(s.done?' finished the challenge':' took on the challenge');
  if(s.done)return player+' reached '+shop;
  return s.expired ? shop+' closed before '+player+' arrived' : player+' ran towards '+shop;
}

/** Original 9:16 artwork. The downloadable JPEG and native share use this
 * exact canvas, including any name the player entered in the preview. */
export function shareCard(c:HTMLCanvasElement,s:Sim,p:Photo,name:string) {
  c.width=1080;c.height=1920;
  const g=c.getContext('2d')!;
  const bg=g.createLinearGradient(0,1020,0,1920);
  bg.addColorStop(0,ink);bg.addColorStop(.5,'#152451');bg.addColorStop(1,'#08132f');
  g.fillStyle=bg;g.fillRect(0,0,1080,1920);
  paintFinish(g,1080,1040,s,p,true);
  g.save();
  g.translate(540,0);
  // Fading print dots are confined to the outer margins of the score area.
  for(let i=0;i<8;i++) {
    g.fillStyle='rgba(109,156,255,'+(.13-i*.016)+')';
    for(let j=0;j<30;j++)for(const dir of [-1,1]) {
      g.beginPath();g.arc(dir*(534-i*19-(j%2)*9),1210+j*19,3,0,Math.PI*2);g.fill();
    }
  }
  g.restore();
  const text=(msg:string,y:number,size:number,col:string,w=958,style?:string)=>type(g,msg,540,y,size,col,w,style);
  text(runContext(s).toUpperCase(),1085,45,mint,920,'800');
  text(cardStory(s,name),1176,82,cream);
  const unit=s.done?'min':'m';
  const value=s.done?clock(s.t):Math.floor(Math.min(s.d,s.route.finish)).toLocaleString('en');
  const label=s.done?'FINISH TIME':'DISTANCE RUN';
  g.fillStyle='#526080';g.fillRect(160,1234,220,3);g.fillRect(700,1234,220,3);
  text(label,1249,40,'#d8e2ff',290,'700');
  g.font=font(199);
  const numberWidth=g.measureText(value).width;
  const offset=s.done?66:33;
  type(g,value,540-offset,1418,199,gold);
  type(g,unit,551+numberWidth/2,1418,78,gold);
  const detail=s.done ? (s.opening ? spare(s)+' before closing' : 'Run complete') :
    (s.expired?'Shop closed':'Run ended')+'  ·  '+clock(s.t)+' min';
  text(detail,1486,54,mint);
  if(s.course.single){
    const cookie=COOKIES[s.found[0]];
    const accent=cookie ? TIERS[cookie.rarity].colour : '#b6cce5';
    const amount=s.chips.toLocaleString('en')+' CHIPS';
    g.fillStyle='#1b2e55';g.beginPath();g.roundRect(126,1530,828,179,34);g.fill();
    drawCookie(g,s.course.recipes[0],240,1619,77,!!cookie);
    type(g,cookie ? cookie.rarity.toUpperCase()+'   ·   '+amount : amount,610,1603,41,accent,525,'800');
    type(g,cookie ? cookie.name : 'Cookie still hiding',610,1673,70,cream,533);
  }else{
    const count=s.found.length+'/'+s.course.recipes.length;
    text(count+' SPECIAL COOKIES     /     '+s.chips.toLocaleString('en')+' CHIPS',1590,49,cream,920,'800');
    const slot=950/s.course.recipes.length;
    s.course.recipes.forEach((id,i)=>drawCookie(g,id,65+slot*(i+.5),1668,Math.min(70,slot*.46),s.found.includes(id)));
  }
  g.save();g.translate(540,1806);g.transform(1,0,-.19,1,0,0);
  g.fillStyle=red;g.fillRect(-422,-43,844,108);
  g.fillStyle=gold;g.fillRect(-422,-53,844,106);
  for(const dir of [-1,1])for(const n of [0,1]){
    g.fillStyle='#ff9c21';g.fillRect(dir*(399-n*28)-8,-53,16,106);
  }
  g.restore();
  text('Race me at cookierun.club',1828,67,ink,723);
}
