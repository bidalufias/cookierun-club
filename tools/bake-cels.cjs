// Rebuild the six complete drawing atlases, offline. Run with Node 24 and sharp 0.35.6.
// All positions are shoe-relative. Nothing is separated, rigged or stretched.
const fs=require('node:fs'),sharp=require('sharp');
const {pack}=require('../src/gfx/packing.ts');
const timing=require('../art/cels/timing.json');
const root='src/assets/',dest=root+'packed/';
const width=2048, density=480/420;
const names=['PT01','PT02','PT03','PT04','FI05','FI06',...Array.from({length:8},(_,i)=>'VC0'+(i+1))];
const num=i=>String(i).padStart(2,'0');
const r=x=>Math.round(x*100)/100;
// The new sheets share drawings at compatible action boundaries. The timings,
// registration and shoe lift remain specific to the action using the exposure.
const links={
 'idle/05':'idle/03','idle/06':'idle/02','idle/09':'idle/07',
 'stop/05':'start/01','stop/06':'idle/01',
 'right/01':'left/08','right/08':'left/01',
 'land/01':'jump/05','land/04':'jump/03','land/05':'jump/02','land/06':'jump/01',
 'slide/06':'slide/04',
 'stumble/01':'fall/01','stumble/02':'fall/02','stumble/03':'fall/03','stumble/04':'slide/02',
 'stumble/05':'land/02','stumble/06':'jump/02','stumble/07':'jump/01',
 'rise/05':'start/02','rise/06':'start/01','rise/07':'idle/02',
 'cheer/07':'cheer/03','cheer/09':'cheer/03','cheer/10':'cheer/02','cheer/11':'cheer/01'
};
const retakes={
  3:{'run/04':'retake/04'},
  5:{'run/01':'sprint/01','run/02':'sprint/02','run/04':'retake/04','run/07':'sprint/07','run/08':'sprint/08'}
};
const manifest={times:Object.fromEntries(Object.entries(timing).map(([clip,v])=>[clip,v.durationMs])),atlases:{}};
const raw=(width,height)=>({width,height,channels:4});
function centre({data,info:{width:w,height:h}}){
 let sum=0,n=0;
 for(let y=Math.floor(h*.29);y<h*.51;y++)for(let x=0;x<w;x++){
  const a=data[(y*w+x)*4+3];sum+=(x+.5)*a;n+=a;
 }
 return sum/n/w;
}
async function drawing(bib,id){
 let src=sharp('art/cels/'+bib+'/'+id+'.png').ensureAlpha();
 if(bib===2) {
  const [c,i]=id.split('/'), [x,y,b,d]=timing[c].bounds[+i-1];
  src=src.extract({left:x,top:y,width:b-x+1,height:d-y+1});
 }
 return src.raw().toBuffer({resolveWithObject:true});
}
async function bake(bib){
 const art=new Map(),slots=new Map(),frames={},poses=[];
 const add=(id,src,x,y,w,h,priority)=>{
  const {width:sw,height:sh}=src.info;
  if(![x,y,w,h].every(Number.isFinite))throw Error('Bad origin '+bib+' '+id);
  const existing=art.get(id);
  if(!existing || priority>existing.priority)art.set(id,{src,sw,sh,w,h,priority});
  poses.push({id,x,y,w,h});
 };
 for(const [clip,v] of Object.entries(timing)){
  for(const [i,[l,t,b,d]] of v.bounds.entries()){
   const key=clip+'/'+num(i+1);
   const id=bib===2?key:(retakes[bib]?.[key]??links[key]??key);
   const src=art.get(id)?.src??await drawing(bib,id);
   const h=(d-t+1)*density, w=src.info.width/src.info.height*h;
   const running=/^(run|sprint)$/.test(clip);
   let x=(l-225)*w/(b-l+1);
   if(running && bib!==2){
    const ref=await drawing(2,key);
    x=((l-225)+(b-l+1)*centre(ref))*density-centre(src)*w;
   }
   // Sim supplies the ballistic path. Only retract the shoes for the tuck.
   const lift=clip==='jump'?Math.max(0,395-(d-t+1))*.77:v.lift[i];
   add(id,src,x,-h-lift*density,w,h,running?1.32:1);
   frames[clip+num(i+1)]=poses.at(-1);
  }
 }
 // Retain each runner's own front-facing turn, greeting and photo.
 const read=k=>JSON.parse(fs.readFileSync(root+k+'.json'));
 const book={...(bib===1?read('aina/poses').bounds:bib===8?read('crew/junwei'):read('crew/frames')[bib]),
  ...read('crew/styles')[bib],...read('crew/victories')[bib],...read('crew/expressions')[bib]};
 for(const id of names){
  const [sheet,left,top,sw,sh,dx,dy,dw,dh]=book[id];
  let image=sharp(root+(sheet.includes('-')?'crew':'aina')+'/'+sheet+'.webp')
   .extract({left,top,width:sw,height:sh}).ensureAlpha();
  if(dw<0)image=image.flop();
  const w=dh*sw/sh, x=(dw<0?-dx:dx)+dw/2-w/2;
  add(id,await image.raw().toBuffer({resolveWithObject:true}),x,dy,w,dh,id==='VC08'?2:1);
  frames[id]=poses.at(-1);
 }
 const fit=scale=>{
  slots.clear();
  for(const [id,f] of art){
   const q=Math.min(1,f.h*scale*f.priority/f.sh);
   slots.set(id,{x:0,y:0,w:Math.round(f.sw*q),h:Math.round(f.sh*q)});
  }
  return pack(slots,width);
 };
 let hi=1,lo=.2;
 for(let n=0;n<13;n++){const mid=(hi+lo)/2;if(fit(mid)>width)hi=mid;else lo=mid;}
 const height=fit(lo), image=Buffer.alloc(width*height*4);
 if(height>width)throw Error('Overflow '+bib);
 for(const [id,{src,sw,sh}] of art){
  const {x,y,w,h}=slots.get(id);
  const pixels=await sharp(src.data,{raw:raw(sw,sh)}).resize(w,h,{fit:'fill'}).raw().toBuffer();
  for(let j=0;j<h;j++)pixels.copy(image,4*(x+(y+j)*width),j*4*w,(j+1)*4*w);
 }
 for(const [key,p] of Object.entries(frames)){
  const {x,y,w,h}=slots.get(p.id);
  frames[key]=[x,y,w,h,r(p.x),r(p.y),r(p.w),r(p.h)];
 }
 manifest.atlases[bib]={width,height,frames};
 const path=dest+'film-'+bib+'.webp';
 const out=await sharp(image,{raw:raw(width,height)}).webp({quality:92,alphaQuality:100,smartSubsample:true,effort:5}).toFile(path);
 const pixels=await sharp(path).ensureAlpha().raw().toBuffer();
 for(let i=3;i<image.length;i+=4)if(image[i]!==pixels[i])throw Error('Incorrect alpha '+bib);
 console.log('bib',bib,'drawings',slots.size,'size',height,out.size,'max bounds',Math.ceil(Math.max(...poses.map(p=>p.w))),Math.ceil(Math.max(...poses.map(p=>p.h))));
}
(async()=>{for(const bib of [1,2,3,5,6,8])await bake(bib);
 fs.writeFileSync(dest+'film.json',JSON.stringify(manifest)+'\n');
})().catch(err=>{console.error(err);process.exitCode=1});
