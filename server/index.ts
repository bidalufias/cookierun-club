import {handle} from './core.js';

const url=Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/crc_game';
const key=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const headers=new Headers({'content-type':'application/json',apikey:key});
if(!key.startsWith('sb_secret_'))headers.set('authorization','Bearer '+key);
async function rpc(data:unknown){
  const response=await fetch(url,{method:'POST',headers,body:JSON.stringify({data}),signal:AbortSignal.timeout(6000)});
  if(!response.ok) {
    console.error('Club RPC',response.status,(await response.json()).code);
    throw new Error('Database unavailable');
  }
  return response.json();
}
const permits=/^https:\/\/(?:(?:www\.)?cookierun\.club|(?:[a-f0-9]{24}--)?cookierun-club\.netlify\.app)$|^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/;
// Per-worker burst protection. No addresses, keys, names or bodies in logs.
const counters=new Map<string,{until:number,n:number}>();
function allow(id:string,cost:number) {
  const now=Date.now();
  if(counters.size>3000)for(const [k,b] of counters)if(b.until<now)counters.delete(k);
  let limit=counters.get(id);
  if(!limit||limit.until<now)counters.set(id,limit={until:now+10000,n:0});
  return (limit.n+=cost)<=1200;
}
const invalid={error:'Invalid request.'};
// Match the network address locally against the bundled IPv4/IPv6 registry.
// This lookup never sends the player's address to an external service.
async function approximateCountry(peer:string) {
  try {
    const {country_code}=await import('npm:@roniemartinez/iptocc@1.3.209/nodejs');
    return country_code(peer.trim().replace(/^::ffff:(?=\d+\.)/i,''))||'';
  }catch{return '';}
}
async function processMessage(text:string,peer:string,stream=false) {
  try {
    if(text.length>(stream?4096:100000))return invalid;
    const data=JSON.parse(text);
    if(stream&&data?.op!=='sync')return invalid;
    if(!allow(peer,data?.op==='post'?100:data?.op==='host'?120:data?.op==='join'?40:data?.op==='sync'?1:5))
      return {error:'Too many requests. Try again in a moment.'};
    const country=data?.op==='location'||data?.op==='post' ? await approximateCountry(peer) : '';
    return await handle(data,rpc,country);
  } catch{return {error:'Club connection interrupted. Try again.'};}
}
Deno.serve(async req=>{
  const origin=req.headers.get('origin')||'';
  if(origin&&!permits.test(origin))return new Response(null,{status:403});
  const cors={'Access-Control-Allow-Origin':origin||'https://cookierun.club','Vary':'Origin',
    'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type',
    'Access-Control-Max-Age':'86400','Cache-Control':'no-store'};
  const peer=req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'shared';
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(req.headers.get('upgrade')?.toLowerCase()==='websocket'){
    const {socket,response}=Deno.upgradeWebSocket(req);
    let pending=false;
    socket.onmessage=async e=>{
      if(pending||typeof e.data!=='string'){socket.close(1008);return;}
      pending=true;
      const result=await processMessage(e.data,peer,true);
      pending=false;
      if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify(result));
    };
    return response;
  }
  if(req.method!=='POST')return new Response(null,{status:405,headers:cors});
  if(Number(req.headers.get('content-length'))>100000)return new Response(null,{status:413,headers:cors});
  return Response.json(await processMessage(await req.text(),peer),{headers:cors});
});
