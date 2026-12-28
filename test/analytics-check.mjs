// Local regression harness, no connections to live services.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {createAnalytics} from '../src/analytics.ts';

const project='https://invalid.test';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function area(data = {}){
  return {
    getItem:k=>data[k]??null,
    setItem:(k,v)=>{data[k]=v;},
    removeItem:k=>{delete data[k];}
  };
}
function setup({host='cookierun.club',search='',local=area(),session=area(),nav={},fail=false}={}){
  const calls=[];
  Object.defineProperty(globalThis,'navigator',{value:nav,configurable:true});
  Object.assign(globalThis,{
    window:new EventTarget(),location:{hostname:host,search},
    localStorage:local,sessionStorage:session,
    fetch:(url,options)=>{
      if(fail==='throw')throw Error('blocked');
      if(fail)return Promise.reject(Error('offline'));
      calls.push({url,options,body:JSON.parse(options.body)});
      return Promise.resolve({ok:true});
    }
  });
  return {calls,metrics:createAnalytics(project)};
}
const privacy=detail=>window.dispatchEvent(new CustomEvent('crc:privacy',{detail}));
const post=()=>window.dispatchEvent(new Event('crc:posted'));
test('one visitor, two distinct replayable attempts, posted event only for a finish, no PII',()=>{
  const local=area({'crc.device':'do-not-collect'});
  const {calls,metrics}=setup({search:'?utm_campaign=crc-002&utm_source=TiKToK&utm_medium=SOCIAL&n=PrivateName&g=PrivateTrace&utm_content=PrivateContent',local});
  metrics.visit('3');metrics.ready();metrics.ready();
  const a=metrics.begin('3','friend',2);
  a.ticket(false);a.end(false,true,100.23,153.5,0);post();
  const b=metrics.begin('5','daily',8);
  b.ticket(true);b.end(true,false,234.5678,5000,1);post();post();b.share('file');
  assert.deepEqual(calls.map(c=>c.body.event),['visit','challenge_open','menu_ready','run_start','ticket_failed','run_fail','run_start','second_start','ticket_ok','run_finish','score_posted','share']);
  for(const {url,options,body} of calls) {
    assert.equal(url,project+'/functions/v1/crc-events');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.credentials,'omit');
    assert.equal(options.keepalive,true);
    assert.equal(body.campaign,'CRC002');
    assert.equal(body.medium,'social');
    assert.equal(body.source,'tiktok');
    assert.match(body.event_id,uuid);
    assert.match(body.visitor_id,uuid);
    assert.match(body.session_id,uuid);
    assert.notEqual(body.visitor_id,body.session_id);
    if(body.run_id)assert.match(body.run_id,uuid);
    assert.doesNotMatch(options.body,/Private|device|do-not-collect|utm_|name|token|https:/i);
  }
  const unique=k=>new Set(calls.map(c=>c.body[k]).filter(Boolean)).size;
  assert.equal(unique('visitor_id'),1);assert.equal(unique('session_id'),1);
  assert.equal(unique('run_id'),2);assert.equal(unique('event_id'),calls.length);
  assert.equal(calls[9].body.elapsed_ms,234568);
  assert.equal(calls[5].body.outcome,'closed');
  assert.equal(calls.at(-1).body.outcome,'file');
});
test('reload retains first campaign and counter, new session keeps visitor only',()=>{
  const local=area(),session=area();
  const a=setup({local,session,search:'?utm_campaign=CRC012&utm_source=instagram&utm_medium=video'});
  a.metrics.visit();a.metrics.begin('3','daily',3);
  const b=setup({local,session,search:'?utm_campaign=CRC011&utm_source=reddit'});
  b.metrics.visit();b.metrics.begin('5','fresh',6);
  assert.equal(a.calls[0].body.session_id,b.calls[0].body.session_id);
  assert.equal(b.calls[0].body.campaign,'CRC012');
  assert.equal(b.calls[0].body.source,'instagram');
  assert.equal(b.calls.at(-1).body.event,'second_start');
  const c=setup({local,search:'?utm_campaign=CRC013&utm_source=alice&utm_medium=my-secret'});
  c.metrics.visit();
  assert.equal(a.calls[0].body.visitor_id,c.calls[0].body.visitor_id);
  assert.notEqual(c.calls[0].body.session_id,b.calls[0].body.session_id);
  assert.equal(c.calls[0].body.campaign,undefined);
  assert.equal(c.calls[0].body.source,'other');
  assert.equal(c.calls[0].body.medium,'other');
});
test('DNT, GPC, private preview, page flag, explicit opt-out, changing consent',()=>{
  for(const config of [{nav:{globalPrivacyControl:true}},{nav:{doNotTrack:'1'}},{nav:{msDoNotTrack:'yes'}},{host:'localhost'},{host:'cookierun-club.netlify.app'},{search:'?analytics=0'}]){
    const {calls,metrics}=setup(config); metrics.visit();privacy(true);metrics.ready();
    assert.equal(metrics.begin('3','daily',2),undefined);
    assert.equal(calls.length,0);
    assert.equal(localStorage.getItem('crc.analytics.visitor'),null);
  }
  const {calls,metrics}=setup({local:area({'crc.analytics.off':'1'})});
  metrics.visit();metrics.ready();assert.equal(calls.length,0);
  privacy(true);const run=metrics.begin('3','daily',2);
  const count=calls.length;assert.equal(count,3);
  privacy(false);run.ticket(true);run.end(true,false,145,3000,1);post();
  assert.equal(calls.length,count);
  assert.equal(localStorage.getItem('crc.analytics.visitor'),null);
  assert.equal(sessionStorage.getItem('crc.analytics.session'),null);
  privacy(true);assert.notEqual(calls.at(-1).body.visitor_id,calls[0].body.visitor_id);
  const current=calls.length;run.share('copy');post();assert.equal(calls.length,current);
});
test('storage failures, offline and synchronous fetch errors never affect gameplay',async()=>{
  const none=new Proxy({},{get(){throw Error('blocked');}});
  for(const fail of [false,true,'throw']){
    const {metrics}=setup({local:none,session:none,fail});
    metrics.visit();metrics.ready();
    const run=metrics.begin('5','live',8);run.end(true,false,200,5000,1);post();
  }
  await new Promise(resolve=>setImmediate(resolve));
});
test('one valid UTM campaign per numbered post',()=>{
  for(let i=1;i<=12;i++){
    const campaign='CRC'+String(i).padStart(3,'0');
    const {calls,metrics}=setup({search:'?utm_campaign='+campaign});
    metrics.visit();assert.equal(calls[0].body.campaign,campaign);
  }
});
test('challenge referrals follow validated incoming links and outbound handoffs separately',()=>{
  const incoming=crypto.randomUUID(),outgoing=crypto.randomUUID();
  const {calls,metrics}=setup({search:'?ref='+incoming+'&utm_source=challenge'});
  const notify=id=>window.dispatchEvent(new CustomEvent('crc:challenge',{detail:id}));
  metrics.visit('3');metrics.ready();
  const run=metrics.begin('3','friend',2);
  run.ticket(true);run.end(true,false,150,3000,1);post();
  assert.equal(calls[0].body.referral_id,undefined);
  assert.equal(calls[1].body.referral_id,incoming);
  assert.equal(calls[2].body.referral_id,undefined);
  for(const e of calls.slice(3))assert.equal(e.body.referral_id,incoming);
  notify(outgoing);run.share('copy');
  assert.equal(calls.at(-1).body.referral_id,outgoing);
  run.share('picture');assert.equal(calls.at(-1).body.referral_id,undefined);
  notify('sensitive-invalid-value');run.share('link');
  assert.equal(calls.at(-1).body.referral_id,undefined);
  metrics.begin('3','daily',2);assert.equal(calls.at(-1).body.referral_id,undefined);
  const bad=setup({search:'?ref=secret'});
  bad.metrics.visit('5');bad.metrics.begin('5','friend',8);
  assert.ok(bad.calls.every(e=>e.body.referral_id===undefined));
});
test('the real race-start and result handlers expose a failed ticket for runners with a cookie',async()=>{
  const src=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
  const begin=src.slice(src.indexOf('    if(route.road && !trial)'),src.indexOf('  cameraFloor=sim.y; prevX=sim.x;'));
  const end=src.slice(src.indexOf('  const eligible=entry&&'),src.indexOf('  club.finish('));
  const testParts=stripTypeScriptTypes(`function example(send,position,metrics,$){
    const sim={course:{single:true,draw:1},t:0},s=1,bib=2,rules=13,route={road:true,id:'3'},trial=false,unlocked=true,time=149;
    let entry,warningUntil=0,attempt=1;const current=1;
    if(true){
    ${begin}
    return ()=>{ ${end}
      return {eligible,warningUntil};
    };}`,{mode:'transform'});
  const start=Function(testParts+'\nreturn example;')();
  for(const response of [undefined,{}, {ticket:crypto.randomUUID()}]){
    const position={style:{},hidden:true,setAttribute(){}},status={},replies=[];
    const complete=start(async()=>{if(!response)throw Error();return response;},position,{ticket:ok=>replies.push(ok)},()=>status);
    await new Promise(resolve=>setImmediate(resolve));
    const result=complete();
    assert.equal(Boolean(result.eligible),Boolean(response?.ticket));
    assert.deepEqual(replies,[Boolean(response?.ticket)]);
    if(!response?.ticket){
      assert.equal(position.hidden,false);assert.equal(result.warningUntil,8);
      assert.match(position.textContent,/Leaderboard unavailable/);assert.match(status.textContent,/Leaderboard unavailable/);
    }
  }
});
