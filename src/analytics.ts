// Marketing attribution is separate from the player store and race credentials.
// Only predefined labels can leave the browser. Never forward the page URL.
const sources = new Set('x twitter youtube tiktok instagram facebook reddit hackernews itchio itch linkedin threads bluesky discord whatsapp telegram challenge email newsletter chatgpt google bing producthunt qr direct other'.split(' '));
const media = new Set('social community share directory referral organic paid cpc qr email video messenger other'.split(' '));
const visitorKey = 'crc.analytics.visitor', sessionKey = 'crc.analytics.session', offKey = 'crc.analytics.off';
const inactivity = 30 * 60 * 1000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type Mode = 'daily' | 'fresh' | 'friend' | 'live';
type Action = 'file' | 'link' | 'copy' | 'picture';
type Metric = 'visit' | 'menu_ready' | 'challenge_open' | 'run_start' | 'second_start' |
  'ticket_ok' | 'ticket_failed' | 'run_finish' | 'run_fail' | 'score_posted' | 'share';
type Fields = {
  run_id?: string; referral_id?: string; route?: string; mode?: Mode; bib?: number; attempt?: number;
  elapsed_ms?: number; distance_m?: number; cookies?: number; outcome?: 'crash' | 'closed' | Action;
};
function tag(value:unknown, allowed:Set<string>) {
  if(typeof value!=='string' || !value.trim())return;
  const slug=value.trim().toLowerCase();
  return allowed.has(slug) ? slug : 'other';
}
function campaign(value:unknown) {
  const match=typeof value==='string' && /^crc[-_ ]?(0{0,2}[1-9]|0?1[0-2])$/i.exec(value.trim());
  return match ? 'CRC'+match[1].padStart(3,'0') : undefined;
}
function session(now:number, query:URLSearchParams) {
  // Refreshing a page keeps the original campaign and attempt number for this tab.
  // Validate stored data too, including any strings supplied by an older client.
  try {
    const s=JSON.parse(sessionStorage.getItem(sessionKey)??'null');
    if(s && typeof s.id==='string' && uuid.test(s.id) && Number.isSafeInteger(s.last) &&
       s.last<=now && now-s.last<inactivity && Number.isInteger(s.attempt) && s.attempt>=0 && s.attempt<=10000) {
      return {id:String(s.id),last:now,attempt:Number(s.attempt),campaign:campaign(s.campaign),
        source:tag(s.source,sources),medium:tag(s.medium,media)};
    }
  }catch{ /* A private tab may have no storage. */ }
  return {id:crypto.randomUUID(),last:now,attempt:0,campaign:campaign(query.get('utm_campaign')),
    source:tag(query.get('utm_source'),sources),medium:tag(query.get('utm_medium'),media)};
}
function visitor() {
  try {
    const id=localStorage.getItem(visitorKey);
    if(id && uuid.test(id))return id;
  }catch{ /* Use a memory-only ID. */ }
  const id=crypto.randomUUID();
  try{localStorage.setItem(visitorKey,id);}catch{ /* No persistent storage. */ }
  return id;
}
function privateBrowser() {
  const nav = navigator as Navigator & {globalPrivacyControl?:boolean;msDoNotTrack?:string};
  return nav.globalPrivacyControl===true || [nav.doNotTrack,nav.msDoNotTrack,(window as Window & {doNotTrack?:string}).doNotTrack]
    .some(v=>v==='1'||v==='yes');
}

export function createAnalytics(project:string) {
  const query=new URLSearchParams(location.search);
  const ref=query.get('ref');
  const inbound=ref && uuid.test(ref)?ref:undefined;
  let outbound:string|undefined;
  const production=location.hostname==='cookierun.club'||location.hostname==='www.cookierun.club';
  let active:ReturnType<typeof session>|undefined, visitorId='', menu=false, challenge:string|undefined;
  let posted:(()=>void)|undefined;
  let off=false;
  try{off=localStorage.getItem(offKey)==='1';}catch{ /* Storage is optional. */ }
  const allowed=()=>production && !off && query.get('analytics')!=='0' && !privateBrowser();
  function forget() {
    active=undefined; visitorId=''; posted=undefined; outbound=undefined;
    try{localStorage.removeItem(visitorKey);}catch{ /* Nothing to remove. */ }
    try{sessionStorage.removeItem(sessionKey);}catch{ /* Nothing to remove. */ }
  }
  function emit(event:Metric, fields:Fields={}) {
    if(!active || !allowed())return;
    active.last=Date.now();
    try{sessionStorage.setItem(sessionKey,JSON.stringify(active));}catch{ /* Keep the in-memory session. */ }
    try{
      const body=JSON.stringify({event_id:crypto.randomUUID(),visitor_id:visitorId,session_id:active.id,event,
        campaign:active.campaign,source:active.source,medium:active.medium,...fields});
      void fetch(project+'/functions/v1/crc-events',{method:'POST',body,headers:{'Content-Type':'text/plain'},
        credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',keepalive:true})
        .catch(()=>{});
    }catch{ /* Telemetry cannot block a race or prevent verification. */ }
  }
  function open() {
    if(!allowed())return;
    try{
      visitorId ||= visitor();
      active=session(Date.now(),query);
    }catch{return;} // Never substitute game credentials when random UUIDs are unavailable.
    emit('visit');
    if(challenge)emit('challenge_open',{route:challenge,referral_id:inbound});
    if(menu)emit('menu_ready');
  }
  function preference(enabled:boolean) {
    off=!enabled;
    if(off || privateBrowser())forget();
    else if(!active)open();
  }
  window.addEventListener('crc:privacy',e=>{
    const enabled=(e as CustomEvent<unknown>).detail;
    if(typeof enabled==='boolean')preference(enabled);
  });
  window.addEventListener('storage',e=>{
    if(e.key===offKey)preference(e.newValue!=='1');
  });
  window.addEventListener('crc:posted',()=>posted?.());
  window.addEventListener('crc:challenge',e=>{
    const id=(e as CustomEvent<unknown>).detail;
    outbound=active && allowed() && typeof id==='string' && uuid.test(id) ? id : undefined;
  });
  return {
    visit(route?:string) {
      challenge=route;
      if(off || privateBrowser())forget();
      else if(!active)open();
    },
    ready() {
      if(!menu)emit('menu_ready');
      menu=true;
    },
    begin(route:string,mode:Mode,bib:number) {
      posted=undefined;
      outbound=undefined;
      if(!active || !allowed())return;
      if(Date.now()-active.last>=inactivity)open();
      const current=active;
      let run_id:string;
      try{run_id=crypto.randomUUID();}catch{return;}
      const attempt=current.attempt=Math.min(10000,current.attempt+1);
      const run={run_id,route,mode,bib,attempt,referral_id:mode==='friend' && challenge===route?inbound:undefined};
      const send=(event:Metric,fields:Fields={})=>{
        if(current===active)emit(event,{...run,...fields});
      };
      send('run_start');
      if(attempt===2)send('second_start');
      let ended=false;
      return {
        ticket(ok:boolean){send(ok?'ticket_ok':'ticket_failed');},
        end(done:boolean,expired:boolean,seconds:number,metres:number,cookies:number) {
          if(ended || current!==active)return;
          ended=true;
          send(done?'run_finish':'run_fail',{outcome:done?undefined:expired?'closed':'crash',
            elapsed_ms:Math.min(600000,Math.max(0,Math.round(seconds*1000))),
            distance_m:Math.min(20000,Math.max(0,Math.floor(metres))),cookies:Math.min(1,cookies)});
          if(done)posted=()=>{posted=undefined;send('score_posted');};
        },
        // A saved image has no challenge link. Never inherit an incoming referral.
        share(outcome:Action){send('share',{outcome,referral_id:outcome==='picture'?undefined:outbound});}
      };
    }
  };
}
