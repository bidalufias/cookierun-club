import * as THREE from 'three';
import faces from '../assets/faces.webp';
import { LOOKS, type Look } from '../runners';

// The upper half of the atlas holds the face paintings. The lower half
// contains the front and back prints, with a spare white tile for solids.
export const kitMap = async () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext('2d')!;
  c.fillStyle = 'white'; c.fillRect(0,0,2048,2048);
  const img = new Image(); img.src = faces; await img.decode();
  c.drawImage(img,0,0,2048,1024);
  for (const look of LOOKS) {
    const id = look.bib - 1;
    for (let i=0;i<2;i++) {
      c.save(); c.translate((id%4)*512+i*256,1024+Math.floor(id/4)*512);
      c.beginPath(); c.rect(0,0,256,512); c.clip();
      print(c,look,i===0); c.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
};

function print(c: CanvasRenderingContext2D, k: Look, front: boolean) {
  const cream = k.style==='cap' ? '#ffc145' : k.trim;
  const stripe = (fill: string, ...p: number[]) => {
    c.fillStyle=fill; c.beginPath(); c.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2) c.lineTo(p[i],p[i+1]);
    c.closePath(); c.fill();
  };
  c.fillStyle=k.top; c.fillRect(0,0,256,512);
  if(k.bib===8) {
    stripe(cream,0,465,256,252,256,303,0,501);
  } else if(k.bib===6) {
    for (const y of [80,360]) {
      stripe(cream,0,y-140,128,y,256,y-140,256,y-101,128,y+44,0,y-101);
      stripe(k.shoe,0,y-150,128,y-10,256,y-150,256,y-139,128,y,0,y-139);
    }
  } else {
    for (let i=0;i<4;i++) {
      const y = 499-i*51;
      stripe(cream,0,y,86,y-121,86,y-106,0,y+30);
    }
    stripe(cream,76,501,195,315,103,501);
    stripe(cream,109,501,244,331,136,501);
  }
  c.save(); c.beginPath(); c.moveTo(0,492); c.lineTo(79,378); c.lineTo(79,512); c.lineTo(0,512); c.clip();
  c.fillStyle=k.top; c.fillRect(0,360,90,160);
  for(let i=0;i<6;i++) for(let j=0;j<4;j++) {
    const x=j*36+(i%2)*18-9,y=500-i*22;
    stripe(cream,x-16,y,x,y-19,x+16,y,x,y+19);
    stripe(k.top,x-9,y,x,y-11,x+9,y,x,y+11);
    stripe(cream,x-4,y,x,y-5,x+4,y,x,y+5);
  }
  c.restore();
  stripe('#3d143529',0,200,26,468,45,243,53,510,0,512);
  stripe('#ffedc935',247,491,168,501,231,468);
  stripe('#2b104524',256,196,210,402,244,365,215,511,256,511);
  c.fillStyle='#45133166'; c.fillRect(0,485,256,4);
  if (!front) return;
  // Bound collar and V-neck facing.
  stripe(cream,48,0,128,59,208,0,208,12,128,72,48,12);
  stripe('#40173342',48,11,128,72,208,11,128,78);
  c.save(); c.translate(128,168); c.rotate(.032);
  c.fillStyle='#40152466'; c.fillRect(-52,-54,110,126);
  c.fillStyle='#fff9eb'; c.fillRect(-55,-61,110,126);
  c.fillStyle='#132040'; c.textAlign='center';
  c.font='italic 800 104px "Barlow Condensed", sans-serif';
  c.fillText(String(k.bib).padStart(2,'0'),0,39,90);
  for(const x of [-48,48]) for(const y of [-52,56]) c.fillRect(x-2,y-2,4,4);
  c.restore();
}
