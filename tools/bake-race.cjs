// Offline build tool. Run from the project root with sharp installed.
// Keep every source sheet for editing. Pack the selected race texture only,
// using the same layout as the browser. Keep the alpha channel lossless.
const fs=require('node:fs/promises'),path=require('node:path'),sharp=require('sharp');
const assets=path.resolve('src/assets'),dest=path.join(assets,'packed');
async function bake(){
 const {createServer}=await import('vite');
 const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true}});
 try{
  const {layout,books}=await server.ssrLoadModule('/src/gfx/frames.ts');
  const {LOOKS}=await server.ssrLoadModule('/src/runners.ts');
  await fs.mkdir(dest,{recursive:true});
  for(const {bib} of LOOKS){
   const atlas=layout(bib),decoded=new Map(),seen=new Set();
   const {width,height}=atlas, image=Buffer.alloc(width*height*4);
   for(const [id,f] of atlas.sprites){
    if(seen.has(f.source))continue;
    seen.add(f.source);
    const key=books[bib][id][0],r=atlas.slots.get(f.source);
    if(!decoded.has(key)){
     const dir=key.includes('-')?'crew':'aina';
     const src=await sharp(path.join(assets,dir,key+'.webp')).ensureAlpha().raw().toBuffer({resolveWithObject:true});
     decoded.set(key,src);
    }
    const {data,info}=decoded.get(key);
    const crop=Buffer.alloc(f.sw*f.sh*4);
    for(let i=0;i<f.sh;i++){
     const a=4*((i+f.sy)*info.width+f.sx);data.copy(crop,4*i*f.sw,a,a+4*f.sw);
    }
    const pixel=r.w===f.sw&&r.h===f.sh?crop:await sharp(crop,{raw:{width:f.sw,height:f.sh,channels:4}})
      .resize(r.w,r.h,{fit:'fill'}).raw().toBuffer();
    for(let i=0;i<r.h;i++)pixel.copy(image,4*(r.x+(r.y+i)*width),i*4*r.w,(i+1)*4*r.w);
   }
   const file=path.join(dest,'race-'+bib+'.webp');
   const out=await sharp(image,{raw:{width,height,channels:4}}).webp({quality:90,alphaQuality:100,smartSubsample:true,effort:5}).toFile(file);
   const decodedAtlas=await sharp(file).ensureAlpha().raw().toBuffer();
   if(out.width!==width || out.height!==height)throw Error('Incorrect atlas size for bib '+bib);
   for(let i=3;i<image.length;i+=4) {
     if(decodedAtlas[i]!==image[i])throw Error('Alpha mismatch for bib '+bib);
   }
   console.log(bib,out.width,out.height,out.size);
  }
 }finally{await server.close()}
}
bake().catch(e=>{console.error(e);process.exitCode=1});
