import { cycle, lift } from './aina';

// Registration is in the original 600-unit drawing space, relative to the
// ground under the runner. Positive X always means screen right, even on
// mirrored drawings. The whole figure stays on one continuous surface.
export type Drawing = (string|number)[];
export const isHome = (id:string)=>/^(HE|HW|GE|CS|SH|EX|KN|LT|SB|SQ|SG)/.test(id);

// Measured centres of the soles in neutral, wave, watch, pack and hips
// poses. A waving hand or a swinging ponytail must not move the origin.
const stance = [
  'HE01 HE02 HE03 HE04 HE05 HE06 HW02 HW03 HW04 HW05 GE01 GE02 GE03 GE07 GE08 GE09',
  'CS01 CS02 CS03 CS04 CS05 CS06 CS07 CS08 CS09 CS10 CS11 CS12 SH05 SH06 EX05 EX06',
  'HW08 HW09 HW10 HW11 HW12',
].join(' ').split(' ');
const centres = [
  [],
  [1,1,1,2,1,1,0,1,0,1,1,1,1,1,1,1,1,1,2,0,1,1,1,1,2,0,1,1,1,2,1,1,0,1,0,0,1],
  [1,2,3,-12,-13,-13,2,-13,-13,-12,-2,16,2,1,4,4,1,0,-1,0,0,1,2,1,10,-1,-1,1,0,0,0,0,1,1,1,2,0],
  [-3,9,6,-12,-12,-12,-1,-12,-12,-12,-1,13,4,7,6,6,-1,1,2,2,2,3,-2,-2,-1,-1,-1,-4,6,6,-9,-9,-3,-2,-2,2,2],
  [2,8,5,-7,-5,-6,1,-6,-6,-7,3,12,8,4,6,5,3,4,3,2,2,3,3,2,4,2,2,-2,2,2,-1,-1,2,1,1,2,0],
  [1,4,2,-10,-10,-11,2,-11,-11,-10,4,18,5,2,3,4,0,-1,1,3,3,6,0,2,14,2,2,0,8,8,-1,-1,1,-1,-1,1,1],
  [-6,3,2,-15,-16,-15,-6,-15,-15,-15,-4,11,3,2,2,2,-7,-6,-5,-6,-6,-4,-7,-5,-2,-4,-4,-5,-4,-4,-4,-4,-6,0,0,-2,0],
  [-4,3,3,-13,-14,-14,-1,-14,-14,-13,-1,15,5,5,3,2,-5,-6,-6,-5,-5,-4,-4,-5,0,-4,-4,-6,-4,-4,-7,-7,-4,3,3,4,4]
];
// Track the supporting foot, not the centre of the raised knee.
const support = [
  [], [48,45,46,46,47,46, -46,-37,-43,-43,-43,-42],
  [51,39,39,35,35,22, -51,-48,-48,-46,-46,-28],
  [48,34,34,26,26,21, -45,-42,-42,-35,-35,-29],
  [51,32,32,27,27,19, -52,-47,-47,-35,-35,-31],
  [51,37,37,36,36,26, -50,-49,-49,-39,-39,-27],
  [50,31,31,28,28,24, -50,-46,-46,-36,-36,-26],
  [54,32,32,22,22,20, -47,-43,-43,-33,-33,-29]
];
// The openers are independently drawn. Retain the intentional crouch,
// stretch and lunge arcs rather than fitting every silhouette to a box.
const opener:Record<number,{x:number[],width:number,scale:number}> = {
  1:{x:[4,4,3,4,3,3,3,4,3,3,4,4], width:.96, scale:1},
  2:{x:[4,6,7,10,14,14,9,5,0,-4,-6,-6],width:1,scale:.973},
  3:{x:[8,9,7,7,8,8,8,5,4,3,3,2],width:1.035,scale:1},
  4:{x:[0,-1,0,0,-1,0,-1,0,-1,1,2,2],width:1.055,scale:1.018},
  5:{x:[4,4,5,4,4,4,5,4,5,3,3,3],width:1.06,scale:1},
  6:{x:[3,7,12,16,10,-6,-10,-8,0,3,16,29],width:1.02,scale:.993},
  7:{x:[6,5,3,3,4,2,2,1,0,0,2,8],width:1.02,scale:.987},
};

// Centre of the backpack through both halves of the stride. These
// measurements exclude flying hair, raised elbows and the recovering foot.
const packX = [
  [], [0,-1,-3,0,1,1,0,2,3,4,4,5,0,1,2,2],
  [15,8,12,9,14,11,7,4,-10,-10,-4,1,4,3,-5,-4],
  [17,17,16,16,19,17,17,9,12,12,16,17,18,17,18,-12],
  [14,15,12,13,11,11,7,-1,-11,-10,-5,-4,-4,-3,0,0],
  [19,16,9,17,20,19,19,18,-18,-17,-17,-17,-14,-13,-10,-5],
  [19,17,17,17,16,14,15,7,1,5,7,15,18,15,16,13],
  [15,18,15,11,12,13,8,9,-10,-12,-8,-7,-5,-7,-6,-6],
];
// Optical widths of the head (excluding buns, ponytails and cap visor).
// Only the small deviations within a runner's cycle need correcting.
const crown = [
  [], [65,64,65,66,70,72,64,65,65,66,66,64,73,74,65,69],
  [60,57,58,60,69,67,60,62,62,60,58,63,73,65,60,62],
  [90,83,88,87,90,85,85,85,91,87,86,87,90,86,82,87],
  [67,67,65,65,68,68,67,65,67,67,65,67,70,70,67,67],
  [56,55,53,58,57,55,53,55,57,55,55,58,58,58,53,55],
  [65,62,65,63,63,63,68,65,65,66,63,67,65,63,65,65],
  [64,64,64,64,65,65,65,64,65,65,64,64,64,64,64,64],
];
// Sprint and rush sheets for the six crew runners mirror their first
// six drawings. Centre them before reflection, including at the seam.
const sprintX=[
  [],[],[31,35,31,19,14,34],[22,34,32,26,17,25],[26,40,36,25,18,28],
  [22,40,30,15,20,21],[26,33,31,15,14,17],[20,23,21,14,9,17]
];
const rushX=[
  [],[],[13,15,17,19,13,17],[12,14,19,17,11,17],[14,20,19,16,12,16],
  [22,26,23,22,10,12],[18,20,22,23,15,17],[20,25,26,19,19,18]
];
const sway=[5,6,6,5,3,1,-1,-3];
export const strideSway=(i:number)=>(i<8?1:-1)*sway[i%8];

// Monotone cubic interpolation. A flat pair of sole positions stays
// planted throughout the interval, without overshoot on either side.
export function track(a:number,b:number,c:number,d:number,t:number) {
  const slope=(u:number,v:number)=>u*v<=0 ? 0 : 2*u*v/(u+v);
  return b+(c-b)*t*t*(3-2*t)+t*(1-t)*((1-t)*slope(b-a,c-b)-t*slope(c-b,d-c));
}
const cap=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

export function register(bib:number,id:string,cell:Drawing) {
  const [,sx,sy,sw,sh,dx,dy,dw,dh]=cell;
  let mirror=+dw<0;
  const no=Number(id.slice(-2))-1;
  // The crew use reflected left cuts. Aina's right cuts have independent art.
  const offset = bib>1 && mirror && id.startsWith('RT') ? 'LF'+id.slice(2) :
    bib>1 && id==='UP07' ? 'J08' : bib>1 && id==='UP08' ? 'J07' : id;
  let x = mirror ? -Number(dx)-Math.abs(+dw) : +dx;
  let y = +dy-lift(offset), w=Math.abs(+dw), h=+dh, head=1;
  if(isHome(id)) {
    const index=stance.indexOf(id);
    if(index>=0) x-=centres[bib][index];
    if(id.startsWith('SG')) {
      const o=opener[bib];
      const width=o.width*o.scale;
      x=x*width+o.x[no]; w*=width; h*=o.scale;
    }
    if(/^(KN|LT)/.test(id)) {
      const a=support[bib], k=id.startsWith('KN')?0:6;
      x+=a[k]-a[k+no];
    }
    // No drifting baseline at the transition between different source pages.
    y=-h;
  }
  if(bib>1 && /^(RN|SR)/.test(id)) {
    const centres=id.startsWith('RN')?sprintX:rushX;
    x+=(no<6?1:-1)*([5,6,5,2,-1,-3][no%6]-centres[bib][no%6]);
  }
  const i=bib===1 ? cycle.indexOf(id) : id.startsWith('GA') ? no : -1;
  if(i>=0) {
    // Mei's second sequence was painted with the first support foot
    // again, except the passing pose. Reflect the complete drawings.
    const swap=bib===3 && i>=8 && i<15;
    if(swap) { x=-x-w; mirror=!mirror; }
    x+=strideSway(i)-(swap?-1:1)*packX[bib][i];
    head=cap([0,66,61,87,67,56,65,64][bib]/crown[bib][i],.85,1.09);
    // Takeoff, float and passing each have a fixed crown trajectory. Avoid
    // dropping both feet to the road when the recovered shoe is hidden.
    if(bib===1) {
      const top=[478,466,466,472,479,484,487,484][i%8];
      const bottom=[0,0,0,-6,-12,-23,-54,-13][i%8];
      h=top+bottom; y=-top;
    }
  }
  return {sx:+sx,sy:+sy,sw:+sw,sh:+sh,x,y,w,h,mirror,head};
}
