import {arm, ink, mix, shade, type Pen} from './ink';
import {atlas,panel,rearHem} from './sprites';
import type {Look} from '../runners';
import {stride,TAU} from './gait';
import type {Motion} from './runner';

import {footFrame} from './spriteMotion';

const navy='#10112a';
// Foreshortened rear view. A planted sole flattens to the heel stripe, then
// opens up to expose tread as the runner recovers the foot towards the hip.
function shoe(c:Pen,k:Look,x:number,y:number,s:number,sole:number) {
  c.save();c.translate(x,y);c.rotate(-s*(.09+sole*.04));c.scale(s,1);
  ink(c,'M-12 -18H13V9H-12Z',shade(c,13,'#9a91aa','#fff6dc','#fff'),navy);
  ink(c,'M-20 8 Q-19 -4 -11 -6 Q3 -2 12 -8 Q21 -7 22 16 L25 25 Q25 30 18 31 H-20 Q-27 28 -21 15Z',k.shoe,navy,1.7);
  ink(c,'M-20 7 Q-1 16 21 6 L22 12 L3 19 L-20 13Z','#fff7d3');
  ink(c,'M-19 1 L-6 6 L-7 19 L-21 27Z','#180f3d70');
  ink(c,'M-23 20 Q1 27 23 18 L24 27 Q20 34 -18 31 L-24 29Z','#fff7df',navy);
  ink(c,'M-22 28 L-5 31 L16 29 L20 32 L3 35 L-20 33Z',navy);
  c.translate(0,17);
  c.scale(1,.075+.925*sole);
  ink(c,'M-18 10 Q-21 -3 -14 -22 L-18 -49 Q-21 -74 4 -73 Q24 -71 20 -44 L15 -20 Q22 0 17 11 Q-1 20 -18 10Z','#fff4db',navy,2);
  ink(c,'M-15 9 L-16 -5 L-10 -25 L-16 -53 Q-13 -77 11 -66 Q22 -62 15 -39 L11 -20 L16 7 Q5 16 -15 9Z',k.shoe,navy);
  ink(c,'M-15 9 L-16 -5 L-10 -25 L-16 -53 Q-13 -77 11 -66 Q22 -62 15 -39 L11 -20 L16 7 Q5 16 -15 9Z','#0e173b80');
  ink(c,'M-13 -51 L-3 -49 L4 -53 L16 -52 M-12 -41 L-4 -39 L4 -43 L15 -42 M-11 -30 L0 -28 L12 -34 M-14 -5 L-4 -7 L2 -4 L13 -8 M-13 4 L-4 2 L1 5 L15 0 M0 -64 L-3 -34 L4 -22 L0 7','',navy,2.1);
  c.restore();
}

function jogger(c:Pen,k:Look,s:number,x:number,y:number,bx:number,by:number,sole:number,fold:number){
  const low=k.pants, stripe=k.bib===4?'#4ce6eb':k.bib===5?'#ff8c28':k.bib===6?'#c17bff':k.shoe;
  const l=Math.hypot(bx-x,by-y);
  c.save();c.translate(x,y);c.rotate(Math.atan2(x-bx,by-y));c.scale(s,1);
  const w=25;
  const g=shade(c,w,'#11102a',low,low,k.bib===3?'#7b3259':'#3a3c5c');
  // The knee folds shorten the lower trouser leg while the cuff and
  // shoe retain their proportions. All contours are drawn in joint space.
  const join=.51*l;
  c.beginPath();c.moveTo(-28,-13);
  c.bezierCurveTo(-33,join*.5,-19,join-19,-21,join);
  c.lineTo(-23,join+8);c.lineTo(-20,join+16);
  c.quadraticCurveTo(-30,l-28,-17,l-20);
  c.lineTo(-13,l-9);c.lineTo(14,l-9);c.lineTo(20,l-16);
  c.lineTo(25,l-23);c.lineTo(21,l-32);
  c.quadraticCurveTo(28,join+14,23,join-2);
  c.quadraticCurveTo(32,join*.32,27,-15);c.closePath();
  c.fillStyle=g;c.fill();c.lineWidth=1.9;c.strokeStyle=navy;c.stroke();
  c.save();c.clip();
  c.fillStyle='#070a2166';c.beginPath();c.moveTo(-32,-8);c.lineTo(16,9);
  c.lineTo(-15,join);c.lineTo(15,join-13);c.lineTo(-15,join+19);
  c.lineTo(-4,l-42);c.lineTo(23,l-60);c.lineTo(0,l-17);c.lineTo(-28,l);c.fill();
  c.beginPath();c.moveTo(16,-22);c.lineTo(18,join-13);c.lineTo(15,join+4);
  c.quadraticCurveTo(17,l-32,13,l-22);c.lineTo(10,l-12);c.strokeStyle=stripe;c.lineWidth=3.5;c.stroke();
  c.translate(0,join);ink(c,'M-20 -7 L12 4 L-21 15 L-2 4Z','#06072270');
  if(s<0)ink(c,'M26 -28 L13 6 L25 -5Z M22 -8 L5 21 L22 7Z','#ffdb88');
  c.restore();
  c.translate(0,l);
  ink(c,'M-18 -21 L11 -39 L2 -24 L20 -29 L14 -14 L-14 -14Z','#0d102ba0');
  ink(c,'M-15 -17 Q0 -14 15 -18 L14 -6 H-14Z',low,navy,1.6);
  if(s<0)ink(c,'M23 -40 L9 -22 L17 -22Z','#ffd171');
  c.restore();
  shoe(c,k,bx,by,s,sole*(1-fold));
}

function rearHead(c:Pen,k:Look,t:number,tilt:number,fold:number){
  const n=k.bib, long=n===6, pony=n===7;
  const neck=[0,102,87,99,105,80,96,96][n];
  c.save();c.translate(0,neck+fold*48);c.rotate(tilt+.025*Math.sin(t*2-.5));
  c.translate(0,-neck);
  const bottom=long?141:neck+3;
  c.beginPath();c.moveTo(-90,0);c.lineTo(90,0);c.lineTo(90,neck-14);
  c.lineTo(26,neck-14);c.lineTo(20,bottom);c.lineTo(-16,bottom);
  c.lineTo(-27,neck-14);c.lineTo(-90,neck-14);c.closePath();c.clip();
  c.drawImage(atlas(k),0,1024,368,310,-92,0,184,155);
  if(pony){
    // Two fine animated flyaways pick up the gold edge on the painted hair.
    c.save();c.translate(-17,28);c.rotate(.18*Math.sin(t*2-.72));
    ink(c,'M8 0 Q-29 -4 -41 12 Q-55 27 -64 16 Q-60 31 -40 21 Q-29 10 8 0','#1a1422');
    ink(c,'M0 0 Q-22 -2 -37 10 Q-27 3 0 0','#ffce70');c.restore();
  }
  c.restore();
}

export function chaseFrame(c:Pen,k:Look,m:Motion) {
  const g=stride(m.phase,m.speed,m.land);
  const fold=Math.max(m.slide,m.dead), air=m.air*(1-fold);
  const lean=Math.max(-1,Math.min(1,m.side));
  const wave=Math.cos(m.phase)*(1-air), cross=Math.sin(m.phase)*(1-air);
  const hips=mix(245-(g.pelvis-.86)*176*(1-air),398,fold);
  const sway=5*cross+8*lean;
  const right=footFrame(g,1,m,fold), left=footFrame(g,-1,m,fold);
  c.save();c.translate(sway,hips-3);
  ink(c,'M-49 -20 H49 L45 22 Q21 35 0 30 Q-22 36 -46 18Z',k.pants,navy);
  c.restore();
  if(fold>.42){
    // The leading knee points out while the other leg tucks beneath the hip.
    c.save();c.translate(sway,hips);c.scale((fold-.42)/.58,(fold-.42)/.58);
    ink(c,'M-19 -12 L-69 -53 Q-99 -63 -103 -35 L-86 27 Q-61 37 -46 23 L-54 7 L-17 23Z',k.pants,navy,2);
    ink(c,'M-103 -34 L-85 -28 L-65 -33 L-79 -13 L-61 25 L-84 23Z','#090e2670');
    ink(c,'M-97 -39 L-84 8 L-86 16', '',k.shoe,3);
    ink(c,'M8 1 Q65 -19 76 5 L58 50 L15 38Z',k.pants,navy,2);
    c.restore();
  }
  const leg=(s:number,f:typeof right)=>jogger(c,k,s,s*24+sway,hips-6,f.x,f.y,f.sole,fold);
  if(right.z>left.z){leg(-1,left);leg(1,right)}else{leg(1,right);leg(-1,left)}
  c.save();
  c.translate(sway,hips);
  c.rotate(lean*.24+.047*cross+.35*fold);
  c.scale(1,1-.26*fold);c.translate(0,-244);
  const drop=244-rearHem[k.bib]+8;
  // Close the neckline under the painted panels even at full arm extension.
  c.save();c.translate(0,drop);
  ink(c,'M-16 70 H16 L22 116 H-21Z',k.wrap && k.style==='hijab'?k.wrap:k.skin,navy);
  ink(c,'M-49 117 Q-52 101 -34 98 L-16 93 Q2 105 16 93 L40 99 Q51 102 49 118 L29 163 H-30Z',k.top,navy,1.8);
  c.restore();
  const y=110+drop+13*fold;
  for(const s of [-1,1]){
    const drive=(.5+.5*s*Math.cos(TAU*(g.cycle+.084)));
    const elbow=mix(9+32*drive,s>0?127:62,air);
    const wrist=mix(-135+132*drive,s>0?154:-3,air);
    arm(c,k,s,41*s,y-s*4*wave,mix(elbow,s>0?45:85,fold),mix(wrist,s>0?12:56,fold),false,true,.84-.20*drive+.16*air);
  }
  c.save();c.translate(0,drop);
  panel(c,k,true);
  rearHead(c,k,m.phase,-.105*lean-.056*cross+.14*fold,fold*.44);
  c.restore();c.restore();
}
