// Public, write-only gameplay metrics for Cookie Run Club. No stored request bodies.
const endpoints = new Set(['https://cookierun.club','https://www.cookierun.club']);
const sources = new Set('x twitter youtube tiktok instagram facebook reddit hackernews itchio itch linkedin threads bluesky discord whatsapp telegram challenge email newsletter chatgpt google bing producthunt qr direct other'.split(' '));
const media = new Set('social community share directory referral organic paid cpc qr email video messenger other'.split(' '));
const v4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const runEvents=new Set('run_start second_start ticket_ok ticket_failed run_finish run_fail score_posted share'.split(' '));
const permitted=new Set('visitor_id event_id session_id event referral_id run_id campaign source medium route bib mode elapsed_ms distance_m cookies attempt outcome'.split(' '));
const isId = v=>typeof v==='string' && v4.test(v);
const integer = (v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const validRoute = r=>typeof r==='string' && /^(3|5|m-[a-z0-9-]{1,40})$/.test(r);
export function validate(d){
 if(!d || typeof d!=='object' || Array.isArray(d) || Object.keys(d).some(k=>!permitted.has(k)))return false;
 if(![d.event_id,d.visitor_id,d.session_id].every(isId))return false;
 if(d.referral_id!==undefined && !isId(d.referral_id))return false;
 if(d.campaign!==undefined && (typeof d.campaign!=='string'||!/^CRC(00[1-9]|01[0-2])$/.test(d.campaign)))return false;
 if(d.source!==undefined&&!sources.has(d.source) || d.medium!==undefined&&!media.has(d.medium))return false;
 if(d.route!==undefined&&!validRoute(d.route))return false;
 if(runEvents.has(d.event)){
   if(!isId(d.run_id)||!validRoute(d.route)||!integer(d.bib,1,99)||!integer(d.attempt,1,10000)||!['daily','fresh','friend','live'].includes(d.mode))return false;
 } else {
   if(!['visit','menu_ready','challenge_open'].includes(d.event)||d.event==='challenge_open'&&!validRoute(d.route))return false;
   if(['run_id','mode','bib','attempt'].some(k=>k in d))return false;
 }
 if(d.event==='run_finish'||d.event==='run_fail'){
   if(!integer(d.elapsed_ms,0,600000)||!integer(d.distance_m,0,20000)||!integer(d.cookies,0,1))return false;
 } else if(['elapsed_ms','distance_m','cookies'].some(k=>k in d))return false;
 if(d.event==='share')return ['copy','picture','link','file'].includes(d.outcome);
 if(d.event==='run_fail')return ['closed','crash'].includes(d.outcome);
 return !('outcome' in d);
}
const bins=new Map();
function limited(peer){
 const now=Date.now();
 if(bins.size>3000)for(const [k,v] of bins)if(v.end<now)bins.delete(k);
 let bucket=bins.get(peer);
 if(!bucket||bucket.end<now){if(bins.size>10000)return true;bucket={end:now+10000,n:0};bins.set(peer,bucket);}
 return ++bucket.n>120;
}
const secret=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const rbHeaders=new Headers({'Content-Type':'application/json','apikey':secret});
if(!secret.startsWith('sb_secret_'))rbHeaders.set('Authorization','Bearer '+secret);
const rpc=Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/crc_record_event';
Deno.serve(async req=>{
 const origin=req.headers.get('origin');
 if(!endpoints.has(origin))return new Response(null,{status:403});
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Vary':'Origin'};
 const done=status=>new Response(null,{status,headers});
 if(req.method==='OPTIONS')return done(204);
 if(req.method!=='POST')return done(405);
 if(req.headers.get('sec-gpc')==='1'||req.headers.get('dnt')==='1')return done(204);
 const peer=req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'shared';
 if(limited(peer))return done(429);
 if(!/^text\/plain\b/i.test(req.headers.get('content-type')||''))return done(415);
 const len=Number(req.headers.get('content-length'));
 if(len<1 || len>1500)return done(413);
 let data;
 try{const msg=await req.text();if(msg.length>1500)return done(413);data=JSON.parse(msg);}catch{return done(400);}
 if(!validate(data))return done(400);
 // Same local country lookup as race scoring. No address is forwarded to the database.
 let country=req.headers.get('cf-ipcountry')||'';
 if(!country || country==='XX'){
   try{const {country_code}=await import('npm:@roniemartinez/iptocc@1.3.209/nodejs');country=country_code(peer.trim().replace(/^::ffff:(?=\d+\.)/i,''))||'';}catch{country='';}
 }
 if(/^[A-Z]{2}$/.test(country)&&country!=='XX')data.country=country;
 try{
   const result=await fetch(rpc,{method:'POST',headers:rbHeaders,body:JSON.stringify({data}),signal:AbortSignal.timeout(5000)});
   await result.text();
   return done(result.ok?204:503);
 }catch{return done(503);}
});
