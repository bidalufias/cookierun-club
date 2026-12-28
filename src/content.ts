import { base, artBase } from './online/endpoint';
import { compileCatalog, type Catalog, type Compiled } from './sim/catalog';
import { CURRENT_RULES } from './sim/course';
import { COOKIES, SETS } from './sim/collection';
import { ROUTES } from './sim/route';
import { SHOPS } from './sim/shop';
import { PAR } from './meta';
import { shopfront, shopMap, parcel, recipeImages, frontImages } from './shopArt';

const key='crc.catalog.v1';
export let revision=0;

// Decode every new asset before exposing any of the release to a screen.
// Use origin-locked immutable files and local blobs so canvas exports stay readable.
async function loadAsset(file:string,signal:AbortSignal) {
  const url=artBase+file;
  let cache:Cache|undefined;
  try { cache=await caches.open('crc.art.v1'); } catch { /* private browsing */ }
  let response=await cache?.match(url).catch(()=>undefined);
  const cached=!!response;
  response??=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
  if(!response.ok)throw Error('Missing artwork');
  const blob=await response.blob();
  if(!['image/webp','image/png'].includes(blob.type)||blob.size>2097152)throw Error('Invalid artwork');
  const image=new Image();
  image.src=URL.createObjectURL(blob);
  try {
    await image.decode();
    if(image.naturalWidth>2048||image.naturalHeight>2048 || !image.naturalHeight)throw Error('Invalid image dimensions');
    if(!cached && cache)void cache.put(url,new Response(blob)).catch(()=>{});
    return image;
  }catch(e){ URL.revokeObjectURL(image.src);throw e; }
}
async function prepare({data}:Compiled) {
  const files=new Set([...data.cookies.map(c=>c.art),...data.maps.flatMap(m=>[m.front,m.bag,m.map])]);
  const images=new Map<string,HTMLImageElement>();
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),10000);
  try {
    const queue=files.values();
    await Promise.all(Array.from({length:6},async()=>{
      for(const file of queue) {
        const image=await loadAsset(file,controller.signal);
        if(controller.signal.aborted){ URL.revokeObjectURL(image.src);throw Error('Artwork timed out'); }
        images.set(file,image);
      }
    }));
    for(const m of data.maps){
      const img=images.get(m.front)!;
      if(Math.abs(img.naturalWidth/img.naturalHeight-1216/784)>.08)throw Error('Bad shop proportions');
    }
    return images;
  }catch(e){
    controller.abort();
    for(const img of images.values())URL.revokeObjectURL(img.src);
    throw e;
  }finally {clearTimeout(timer);}
}

// Install once, before the game creates its menus, atlas or simulation.
export function installCatalog({data,routes,sets,shops}:Compiled,images:Map<string,HTMLImageElement>) {
  for(const m of data.maps){
    frontImages[m.id]=images.get(m.front)!;
    shopfront[m.id]=frontImages[m.id]!.src;
    shopMap[m.id]=images.get(m.map)!.src;
    parcel[m.id]=images.get(m.bag)!.src;
    PAR[m.id]=m.par;
  }
  for(const recipe of data.cookies) {
    COOKIES[recipe.id]=recipe;
    recipeImages[recipe.id]=images.get(recipe.art)!;
  }
  Object.assign(ROUTES,routes);
  Object.assign(SHOPS,shops);
  Object.assign(SETS,sets);
  revision=data.revision;
}

export async function startCatalog(search:string) {
  const params=new URLSearchParams(search);
  // Old ghost links used the original two shops and never rotated flavours.
  const pinned=params.has('g') ? Number(params.get('cv')??0) : undefined;
  if(pinned!==undefined && (!Number.isSafeInteger(pinned)||pinned<1))return;
  const activate=async (value:unknown)=>{
    const catalog=compileCatalog(value);
    if(pinned!==undefined && pinned!==catalog.data.revision)throw Error('Wrong edition');
    const images=await prepare(catalog);
    installCatalog(catalog,images);
    return catalog.data;
  };
  try {
    const response=await fetch(base+CURRENT_RULES,{method:'POST',credentials:'omit',cache:'no-store',
      headers:{'Content-Type':'text/plain'},signal:AbortSignal.timeout(4000),
      body:JSON.stringify({op:'catalog',revision:pinned})});
    if(!response.ok)throw Error('Cannot load catalogue');
    const data=await activate(await response.json());
    if(!pinned)try{localStorage.setItem(key,JSON.stringify(data));}catch{ /* Storage is optional. */ }
    return;
  }catch{
    try {
      const cached=JSON.parse(localStorage.getItem(key)??'null') as Catalog|null;
      if(cached)await activate(cached);
    }catch{ /* The two original shops and twenty cookies always ship with the game. */ }
  }
}
