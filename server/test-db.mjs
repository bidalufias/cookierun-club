import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {handle} from './dist/core.js'
import assert from 'node:assert/strict'
const db=new PGlite();
try {
await db.exec('create role anon;create role authenticated;create role service_role bypassrls;'+readFileSync('server/club.sql','utf8')+readFileSync('server/catalog.sql','utf8')+'set role service_role;')
const rpc=async (op,i=0,data={})=>(await db.query("select public.crc_game($1::jsonb) as reply",[JSON.stringify({op,pid:String(i).repeat(64),...data})])).rows[0].reply;
const {code}=await rpc('host',0,{route:'3',name:'Ali',bib:1,seed:13})
const updated=await rpc('host',4,{rules:2,route:'5',name:'New',bib:2,seed:78})
assert.match((await rpc('join',3,{code:updated.code,bib:3,name:'Old'})).error,/versions/)
assert.match((await rpc('join',3,{rules:2,code,bib:3,name:'New'})).error,/versions/)
assert.equal((await rpc('join',3,{rules:2,code:updated.code,bib:3,name:'New2'})).me,1)
const v2=await rpc('begin',5,{rules:2,route:'3',seed:87,bib:2})
assert.match((await rpc('proof',5,v2)).error,/version/)
assert.equal((await rpc('proof',5,{rules:2,...v2})).bib,2)
const next=await rpc('host','a',{rules:3,route:'5',name:'Next',bib:1,seed:14})
assert.match((await rpc('join','b',{rules:2,code:next.code,bib:2,name:'Previous'})).error,/versions/)
assert.equal((await rpc('join','b',{rules:3,code:next.code,bib:2,name:'Now'})).me,1)
const v3=await rpc('begin','c',{rules:3,route:'5',seed:54,bib:2})
assert.match((await rpc('proof','c',{rules:2,...v3})).error,/version/)
assert.equal((await rpc('proof','c',{rules:3,...v3})).bib,2)
const skill=await rpc('host','d',{rules:4,route:'5',name:'Race',bib:3,seed:97})
assert.match((await rpc('join','e',{rules:3,code:skill.code,bib:1,name:'Earlier'})).error,/versions/)
assert.equal((await rpc('join','e',{rules:4,code:skill.code,bib:1,name:'Match'})).me,1)
const v4=await rpc('begin','f',{rules:4,route:'3',seed:17,bib:4})
assert.match((await rpc('proof','f',{rules:3,...v4})).error,/version/)
assert.equal((await rpc('proof','f',{rules:4,...v4})).bib,4)
const five=await rpc('host','6',{rules:5,route:'5',name:'Book',bib:3,seed:41})
assert.match((await rpc('join','7',{rules:4,code:five.code,bib:1,name:'Older'})).error,/versions/)
assert.equal((await rpc('join','7',{rules:5,code:five.code,bib:1,name:'Current'})).me,1)
const v5=await rpc('begin','8',{rules:5,route:'5',seed:17,bib:2})
assert.match((await rpc('proof','8',{rules:4,...v5})).error,/version/)
assert.equal((await rpc('proof','8',{rules:5,...v5})).bib,2)
const shops=await rpc('host','9',{rules:6,route:'3',name:'Shop',bib:1,seed:23})
assert.match((await rpc('join','a',{rules:5,code:shops.code,bib:3,name:'Album'})).error,/versions/)
assert.equal((await rpc('join','a',{rules:6,code:shops.code,bib:3,name:'Tart'})).me,1)
const v6=await rpc('begin','b',{rules:6,route:'5',seed:73,bib:2})
assert.match((await rpc('proof','b',{rules:5,...v6})).error,/version/)
assert.equal((await rpc('proof','b',{rules:6,...v6})).bib,2)
const sprint=await rpc('host','c',{rules:7,route:'5',name:'Sprint',bib:2,seed:19})
assert.match((await rpc('join','d',{rules:6,code:sprint.code,bib:5,name:'Earlier'})).error,/versions/)
assert.equal((await rpc('join','d',{rules:7,code:sprint.code,bib:5,name:'Today'})).me,1)
const v7=await rpc('begin','e',{rules:7,route:'3',seed:79,bib:5})
assert.match((await rpc('proof','e',{rules:6,...v7})).error,/version/)
assert.equal((await rpc('proof','e',{rules:7,...v7})).bib,5)
const trails=await rpc('host','a',{rules:8,route:'3',name:'Trails',bib:2,seed:47})
assert.match((await rpc('join','b',{rules:7,code:trails.code,bib:5,name:'Earlier'})).error,/versions/)
assert.equal((await rpc('join','b',{rules:8,code:trails.code,bib:5,name:'Latest'})).me,1)
const v8=await rpc('begin','f',{rules:8,route:'5',seed:49,bib:1})
assert.match((await rpc('proof','f',{rules:7,...v8})).error,/version/)
assert.equal((await rpc('proof','f',{rules:8,...v8})).bib,1)
const forks=await rpc('host','a',{rules:9,route:'3',name:'Forks',bib:2,seed:34})
assert.match((await rpc('join','b',{rules:8,code:forks.code,bib:5,name:'Earlier'})).error,/versions/)
assert.equal((await rpc('join','b',{rules:9,code:forks.code,bib:5,name:'Latest'})).me,1)
const v9=await rpc('begin','f',{rules:9,route:'5',seed:58,bib:1})
assert.match((await rpc('proof','f',{rules:8,...v9})).error,/version/)
assert.equal((await rpc('proof','f',{rules:9,...v9})).bib,1)
const clocks=await rpc('host','d',{rules:10,route:'5',name:'Clocks',bib:2,seed:71})
assert.match((await rpc('join','b',{rules:9,code:clocks.code,bib:5,name:'Earlier'})).error,/versions/)
assert.equal((await rpc('join','b',{rules:10,code:clocks.code,bib:5,name:'Latest'})).me,1)
const v10=await rpc('begin','e',{rules:10,route:'3',seed:72,bib:1})
assert.match((await rpc('proof','e',{rules:9,...v10})).error,/version/)
assert.equal((await rpc('proof','e',{rules:10,...v10})).bib,1)
assert.match(code,/^\d{4}$/)
for(let i=1;i<8;i++)assert.equal((await rpc('join',i,{code,bib:2,name:'You'+i})).me,i)
assert.match((await rpc('join',8,{code,bib:1,name:'Nine'})).error,/full/)
assert.match((await rpc('start',0,{code})).error,/ready/)
for(let i=0;i<8;i++)await rpc('ready',i,{code})
assert.match((await rpc('start',2,{code})).error,/host/)
let start=await rpc('start',0,{code}); assert.ok(start.start>start.server)
let sync=await rpc('sync',0,{code,moves:[[0,1,'l',1]]});assert.deepEqual(sync.moves,[[0,start.me,'l',1]])
assert.equal((await rpc('sync',0,{code,moves:[[0,1,'l',1]],cursor:1})).moves.length,0)
await rpc('leave',3,{code})
assert.equal((await rpc('proof',0,{code})).moves[1][2],'out')
const f={route:'3',bib:1,name:'Ali',country:'MY',ticks:20000,cookies:8}
const submit=async(i,extras={})=>{const {ticket}=await rpc('begin',i,{route:extras.route??'3',seed:8,bib:1});return rpc('finish',i,{...f,ticket,...extras})}
assert.equal((await rpc('finish',0,{...f,code,start:start.start})).mine.rank,1)
assert.equal((await rpc('finish',0,{...f,code,start:start.start,ticks:1})).mine.ticks,20000)
assert.equal((await submit(1,{name:'Mei'})).mine.rank,2)
assert.equal((await submit(1,{name:'Mei',cookies:9})).mine.rank,1)
assert.equal((await submit(0,{ticks:22000})).mine.ticks,20000)
assert.equal((await submit(0,{ticks:19000})).mine.rank,1)
assert.equal((await submit(2,{name:'Abi',route:'5'})).mine.rank,1)
assert.equal((await rpc('board',0,{route:'3'})).total,2)
assert.equal((await rpc('board',0,{route:'5'})).total,1)
for(let n=0;n<53;n++)await submit(3,{name:'Runner'+n,ticks:18000+n})
const board=await rpc('board',0,{route:'3'})
assert.equal(board.mine.rank,54)
assert.equal(board.leaders.length,50)
assert.equal(JSON.stringify(board).includes('pid'),false)
const client=async(data)=>handle({token:'d'.repeat(64),...data}, async payload=>rpc(payload.op,0,payload))
const {ticket}=await client({op:'begin',route:'3',seed:17,bib:8})
const fake=await client({op:'post',ticket,name:'QA',country:'MY',inputs:[],ticks:2,cookies:10})
assert.match(fake.error,/in progress/)
assert.equal((await client({op:'board',route:'3'})).total,55)
const lobby=await rpc('host',0,{route:'5',name:'AAA',bib:1,seed:25})
await rpc('join',1,{code:lobby.code,name:'BBB',bib:2})
await rpc('leave',0,{code:lobby.code})
const newHost=await rpc('sync',1,{code:lobby.code,moves:[]})
assert.equal(newHost.host,newHost.me)
assert.equal(newHost.players.length,1)
await rpc('leave',1,{code:lobby.code})
assert.match((await rpc('sync',1,{code:lobby.code})).error,/not found/)
// Only the new long course can submit more than ten. Preserve old rows.
const submit5=async(route,cookies)=>{
  const {ticket}=await rpc('begin',5,{rules:5,route,seed:17,bib:2})
  return rpc('finish',5,{...f,rules:5,route,bib:2,ticket,cookies,name:'Collector'})
}
const full=await submit5('5',15)
assert.equal(full.mine.cookies,15)
assert.equal(full.total,2)
assert.equal(full.leaders[0].cookies,15)
assert.equal(full.leaders[1].cookies,8)
await assert.rejects(submit5('3',11),/scores_cookies_check/)
await assert.rejects(submit5('5',16),/scores_cookies_check/)
// Activate two data-only releases against the same running function and DB.
const publish=async data=>(await db.query("select public.crc_publish($1::jsonb) as reply",[JSON.stringify(data)])).rows[0].reply;
const second=JSON.parse(readFileSync('test/fixtures/catalog.json','utf8'));
const first={...second,revision:1,cookies:second.cookies.slice(0,1),maps:[]};
assert.equal((await handle({op:'catalog'},p=>rpc(p.op,0,p))).revision,0);
assert.deepEqual(await publish(first),{revision:1});
const catalogClient=async (n,data)=>handle({token:n.repeat(64),revision:1,...data},p=>rpc(p.op,0,p));
const one=await catalogClient('a',{op:'begin',route:'3',seed:97,bib:1});
const host=await catalogClient('a',{op:'host',route:'3',name:'Adam',bib:1});
assert.ok(host.code);
assert.equal((await catalogClient('b',{op:'join',code:host.code,bib:2,name:'Bee'})).me,1);
const posted=await publish(second);
assert.equal(posted.revision,2);
assert.equal((await catalogClient('a',{op:'catalog',revision:undefined})).maps[0].id,'m-garden');
assert.equal((await catalogClient('a',{op:'catalog'})).maps.length,0);
assert.match((await catalogClient('a',{op:'begin',route:'3',seed:9,bib:1})).error,/Reload/);
assert.match((await catalogClient('c',{op:'join',code:host.code,revision:2,bib:3,name:'Cat'})).error,/same edition/);
assert.equal((await catalogClient('b',{op:'sync',code:host.code,cursor:0,moves:[]})).players.length,2);
const pid=(await db.query("select pid from cookie_club.tickets where ticket=$1",[one.ticket])).rows[0].pid;
assert.equal((await rpc('proof',0,{pid,ticket:one.ticket,rules:13})).revision,1);
assert.equal((await rpc('proof',0,{pid,code:host.code,rules:13})).revision,1);
const garden={revision:2,route:'m-garden',seed:23,bib:1};
const freshRoom=await catalogClient('a',{...garden,op:'host',name:'Adam'});
assert.equal((await catalogClient('b',{op:'join',code:freshRoom.code,bib:2,revision:2,name:'Bee'})).route,garden.route);
const gardenTicket=await catalogClient('a',{...garden,op:'begin'});
const finish={...garden,...gardenTicket,pid,rules:13,ticks:24000,name:'AA',country:'MY'};
await assert.rejects(rpc('finish',0,{...finish,cookies:2}),/scores_cookies_check/);
assert.equal((await rpc('finish',0,{...finish,cookies:1})).mine.rank,1);
assert.equal((await catalogClient('a',{...garden,op:'board'})).leaders[0].cookies,1);
assert.equal((await rpc('board',0,{route:'3'})).total,55);
await assert.rejects(publish(second),/Stale catalogue/);
await assert.rejects(publish({...second,revision:3,maps:[]}),/cannot be reassigned/);
const tampered=structuredClone(second);
tampered.revision=3;tampered.cookies[0].name='Changed';
await assert.rejects(publish(tampered),/cannot be reassigned/);
assert.equal((await rpc('catalog')).revision,2);
console.log('Catalogue publication, rollback on invalid data, versioned races and scoring passed');
await db.exec('reset role; set role anon')
await assert.rejects(publish(second),/permission denied/)
await assert.rejects(rpc('catalog'),/permission denied/)
await assert.rejects(db.query('select * from cookie_club.catalogs'),/permission denied/)
await assert.rejects(rpc('board',0,{route:'3'}),/permission denied/)
await assert.rejects(db.query('select * from cookie_club.scores'),/permission denied/)
console.log('Club database tests passed')
} catch(e){console.error(e.message,e.where,e.detail);process.exitCode=1}finally{await db.close()}
