// Content-only workflow. No site upload, function deploy or schema writes.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {resolve,join,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {createServer,preview} from 'vite';
import {isDeepStrictEqual} from 'node:util';

const [op,dir]=process.argv.slice(2);
if(!dir||!['pull','check','preview','publish'].includes(op))
  throw Error('Usage: npm run catalog -- pull|check|preview|publish <folder>');
const folder=resolve(dir), file=join(folder,'catalog.json');
const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true}});
const load=p=>v.ssrLoadModule('/'+p+'.ts');
const {compileCatalog,assetName}=await load('src/sim/catalog');
const {Sim}=await load('src/sim/sim'), {LOOKS}=await load('src/runners');
const {drive}=await load('test/bot'),{CURRENT_RULES}=await load('src/sim/course');
const {project,base,artBase}=await load('src/online/endpoint');
await v.close();
const media=path=>path.endsWith('.png')?'image/png':'image/webp';
const digest=b=>createHash('sha256').update(b).digest('hex');
const artFields=data=>[...data.cookies.map(c=>[c,'art']),...data.maps.flatMap(m=>['front','bag','map'].map(k=>[m,k]))];
const get=async(url,options={})=>{
  const response=await fetch(url,{...options,signal:AbortSignal.timeout(30000),redirect:'error'});
  if(!response.ok)throw Error('HTTP '+response.status+' for '+url);
  return response;
};
async function current(){
  const r=await get(base+CURRENT_RULES,{method:'POST',headers:{'content-type':'text/plain'},body:'{"op":"catalog"}'});
  return compileCatalog(await r.json()).data;
}
async function pull(){
  const data=await current();
  await mkdir(folder,{recursive:true});
  for(const name of new Set(artFields(data).map(([o,k])=>o[k]))){
    const r=await get(artBase+name);
    await writeFile(join(folder,name),Buffer.from(await r.arrayBuffer()),{flag:'wx'});
  }
  await writeFile(file,JSON.stringify({...data,revision:data.revision+1},null,2)+'\n',{flag:'wx'});
  console.log('New working copy for revision',data.revision+1);
}
function dimensions(bytes,path){
  if(path.endsWith('.png')&&bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&bytes.toString('ascii',12,16)==='IHDR')
    return [bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
  if(path.endsWith('.webp')&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'){
    switch(bytes.toString('ascii',12,16)){
      case 'VP8 ':return [bytes.readUInt16LE(26)&16383,bytes.readUInt16LE(28)&16383];
      case 'VP8L':return [1+(bytes.readUInt32LE(21)&16383),1+((bytes.readUInt32LE(21)>>>14)&16383)];
      case 'VP8X':if(!(bytes[20]&2))return [1+bytes.readUIntLE(24,3),1+bytes.readUIntLE(27,3)];
    }
  }
  throw Error('Expected a static WebP or PNG: '+path);
}
async function pack(){
  const data=JSON.parse(await readFile(file,'utf8'));
  compileCatalog(data);
  const blobs=new Map();
  for(const [o,k] of artFields(data)){
    const filename=o[k];
    if(!assetName.test(filename))throw Error('Use a simple filename');
    const path=join(folder,filename);
    const stat=await lstat(path);
    if(!stat.isFile()||stat.size>2097152)throw Error('Use a regular image up to 2 MiB: '+filename);
    const bytes=await readFile(path),[w,h]=dimensions(bytes,filename);
    if(w<64||h<64||w>2048||h>2048||k==='front'&&Math.abs(w/h-1216/784)>.08)
      throw Error('Check image size or shop aspect ratio: '+filename);
    const id=digest(bytes)+extname(path);
    blobs.set(id,bytes);o[k]=id;
  }
  if(Buffer.byteLength(JSON.stringify(data))>900000)throw Error('Catalogue is too large');
  return {...compileCatalog(data),blobs};
}
function playtest({routes,data}){
  const changed=new Set([...data.maps.map(m=>m.id),...data.rotations.map(m=>m.route)]);
  for(const id of changed){
    const r=routes[id], report=[];
    for(const runner of LOOKS){
      const spare=[];
      for(let seed=0;seed<12;seed++){
        const sim=new Sim(seed,r,runner.ratings,CURRENT_RULES,true);
        while(!sim.over) {drive(sim,true);sim.step();sim.events.length=0;}
        if(!sim.done||sim.hearts!==3||sim.found.length!==sim.course.recipes.length)
          throw Error('Check '+id+' Last Order for '+runner.name+' on layout '+seed+' (finish, hearts or missing cookies).');
        spare.push(sim.timeLeft);
      }
      const mean=spare.reduce((a,b)=>a+b,0)/spare.length;
      const {seconds,lastOrders}=r.menu;
      report.push({runner:runner.name,standard:(mean+seconds-lastOrders).toFixed(1),lastOrder:mean.toFixed(1)});
    }
    console.log(id,'average spare seconds across 12 perfect layouts');console.table(report);
  }
}
async function publish({data,blobs}){
  const key=process.env.SUPABASE_SECRET_KEY;
  if(!key)throw Error('Publisher needs a server-side SUPABASE_SECRET_KEY');
  const prior=await current();
  if(prior.revision+1!==data.revision)throw Error('Stale catalogue. Pull the latest edition.');
  for(const group of ['maps','cookies']){
    if(!isDeepStrictEqual(prior[group],data[group].slice(0,prior[group].length)))
      throw Error('Never reassign published '+group+'. Append new items instead.');
  }
  if(isDeepStrictEqual({...prior,revision:data.revision},data))throw Error('No changes.');
  const auth={apikey:key,...(key.startsWith('sb_secret_')?{}:{authorization:'Bearer '+key})};
  const previous=new Set(artFields(prior).map(([o,k])=>o[k]));
  for(const [id,bytes] of blobs){
    if(!previous.has(id)){
      // Immutable objects. If a previous attempt got this far, verify the
      // existing object below. Never overwrite another release's images.
      const r=await fetch(project+'/storage/v1/object/club-art/'+id,{method:'POST',body:bytes,
        redirect:'error',signal:AbortSignal.timeout(30000),
        headers:{...auth,'content-type':media(id),'cache-control':'max-age=31536000','x-upsert':'false'}});
      if(!r.ok&&![400,409].includes(r.status))throw Error('Artwork upload failed: '+r.status);
    }
    const publicCopy=await get(artBase+id);
    if(publicCopy.headers.get('content-type')?.split(';')[0]!==media(id)||
       digest(Buffer.from(await publicCopy.arrayBuffer()))!==digest(bytes))throw Error('Public copy failed verification: '+id);
  }
  const commit=await get(project+'/rest/v1/rpc/crc_publish',{method:'POST',
    headers:{...auth,'content-type':'application/json'},body:JSON.stringify({data})});
  if((await commit.json()).revision!==data.revision||!isDeepStrictEqual(data,await current()))
    throw Error('Recheck current revision before retrying.');
  console.log('Published and verified catalogue',data.revision);
}
async function show({data,blobs}){
  const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:4180,strictPort:true},
    plugins:[{name:'local-catalog',configurePreviewServer(s){
      s.middlewares.use('/functions/v1',(req,res)=>{
        let body='';req.on('data',buf=>body+=buf);
        req.on('end',()=>{
          let op;try{op=JSON.parse(body).op;}catch{}
          res.setHeader('Content-Type','application/json');
          res.end(JSON.stringify(op==='catalog'?data:op==='board'?{leaders:[],total:0}:{error:'Offline preview'}));
        });
      });
      s.middlewares.use('/storage/v1/object/public/club-art',(req,res)=>{
        const id=req.url.slice(1), bytes=blobs.get(id);
        if(!bytes){res.statusCode=404;res.end();return;}
        res.setHeader('Content-Type',media(id));res.end(bytes);
      });
    }}]});
  console.log(server.resolvedUrls.local[0]+'?catalog=local&shops=1');
}
if(op==='pull')await pull();
else {
  const bundle=await pack();
  playtest(bundle);
  console.log('Verified catalogue',bundle.data.revision,'with',bundle.blobs.size,'art files.');
  if(op==='publish')await publish(bundle);
  if(op==='preview')await show(bundle);
}
