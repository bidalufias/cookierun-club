// Optional artwork refresh: node tools/pack-aina.cjs /path/to/extracted/Aina_Complete
// Requires sharp. The generated pages are committed so Vite needs no native tools.
const fs = require('node:fs'), path = require('node:path'), sharp = require('sharp');
const root = path.resolve(process.argv[2]), art = require(path.join(root,'Aina.json'));
const out = path.resolve(__dirname,'../src/assets/aina');
const bounds = {}, warm = {};
const starts = ['Wave','Shoulder stretch A','Shoulder stretch B','Idle + blink',
  'High knee A','High knee B','Adjust hijab','Side bend A','Side bend B','Tighten backpack','Squat','Watch check'];
const range = (prefix, count, first=1) => Array.from({length:count},(_,i)=>prefix+String(i+first).padStart(2,'0'));
for(const name of starts){
  warm[name]=art.clips.find(c=>c.name===name).frames.map(f=>[f.id,f.ms]);
}
const pageWidth = 1696;
async function tile(id,scale) {
  const file = path.join(root,art.frames[id]?.file ?? ('frames/'+id+'.png'));
  const {data,info} = await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const {width:w,height:h}=info;
  let l=w,r=0,t=h,b=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>2){
    l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
  }
  const width=r-l+1,height=b-t+1,tw=Math.ceil(width*scale),th=Math.ceil(height*scale);
  const input=await sharp(file).extract({left:l,top:t,width,height}).resize(tw,th,{fit:'fill'}).png().toBuffer();
  return {id,input,tw,th,origin:[l-256,t-544,width,height]};
}
async function pack(name,ids,scale) {
  let tiles=[];
  for(const id of ids)tiles.push(await tile(id,scale));
  tiles.sort((a,b)=>b.th-a.th);
  let x=3,y=3,row=0,n=0,layers=[];
  async function flush() {
    const file=name+n++;
    const output=await sharp({create:{width:pageWidth,height:y+row+3,channels:4,background:'#00000000'}})
      .composite(layers).webp({quality:scale>=.85?90:86,effort:5}).toBuffer();
    fs.writeFileSync(path.join(out,file+'.webp'),output);
    console.log(file,layers.length,output.length);
    layers=[];x=y=3;row=0;
  }
  for(const {tw,th,input,id,origin} of tiles) {
    if(x+tw+3>pageWidth){x=3;y+=row+6;row=0}
    if(y+th+3>1840)await flush();
    layers.push({input,left:x,top:y});
    bounds[id]=[name+n,x,y,tw,th,...origin];
    row=Math.max(row,th);x+=tw+6;
  }
  if(layers.length)await flush();
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  // An optional pass for the extra 512 x 576 whole-body drawings. The
  // committed expansion atlas stays usable with the original art pack.
  if (process.argv[3]==='--inbetweens') {
    const hands = [...range('HW',4,2),...range('HW',5,8),...range('CS',6),...range('CS',6,7)];
    const feet = ['TR02','TR03','TR08','TR09',...range('RC',12)];
    await pack('links',hands,.9);
    await pack('steps',feet,.625);
    fs.writeFileSync(path.join(out,'inbetweens.json'),JSON.stringify(bounds)+'\n');
    return;
  }
  const menu=[...new Set(Object.values(warm).flat().map(f=>f[0]))];
  await pack('welcome',menu.filter(id=>/^(HE|SH|EX0[1-6])/.test(id)),1);
  await pack('stretch',menu.filter(id=>!bounds[id]),1);
  await pack('race',['B','J','L','S','D'].flatMap(p=>range(p,12)).concat(range('AC',4,3)),.625);
  await pack('action',['RN','SR','ST','SP'].flatMap(p=>range(p,12)).concat(range('LF',8),range('RT',8),
    range('UP',12),range('AIR',3,7),range('PW',8),range('FL',6),range('FI',6),range('WI',6,7)),.625);
  fs.writeFileSync(path.join(out,'poses.json'),JSON.stringify({bounds,warm})+'\n');
})().catch(e=>{console.error(e);process.exitCode=1});

