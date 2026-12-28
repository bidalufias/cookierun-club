// Exercise the real publishing CLI against one running verifier and a local
// database. Replace HTTP in this process before loading the CLI. No live access.
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync,writeFileSync,copyFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {handle} from './dist/core.js';

const db=new PGlite(), root=mkdtempSync(join(tmpdir(),'crc-publish-'));
const storage=new Map(), before=readFileSync('server/dist/core.js');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const draft=read('test/fixtures/catalog.json');
const fakeKey='sb_secret_local_test_only';
let command=0,broken=true;
const cli=async(op,folder)=>{
  process.argv=['node','tools/catalog.mjs',op,folder];
  await import('../tools/catalog.mjs?test='+command++);
};
const copy=(file,to,name)=>copyFileSync('src/assets/kl/'+file+'.webp',join(to,name));
const rpc=async(fn,data)=>(await db.query('select public.'+fn+'($1::jsonb) as result',[JSON.stringify(data)])).rows[0].result;
const catalog=revision=>handle({op:'catalog',revision},data=>rpc('crc_game',data));
try {
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;'+
    readFileSync('server/club.sql','utf8')+readFileSync('server/catalog.sql','utf8')+'set role service_role;');
  process.env.SUPABASE_SECRET_KEY=fakeKey;
  globalThis.fetch=async(url,opts={})=>{
    const path=new URL(url).pathname;
    const isPublic=path.includes('/public/')||path.startsWith('/functions/');
    assert.equal(opts.headers?.apikey,isPublic?undefined:fakeKey);
    if(path.startsWith('/functions/'))return Response.json(await handle(JSON.parse(opts.body),p=>rpc('crc_game',p)));
    if(path==='/rest/v1/rpc/crc_publish')return Response.json(await rpc('crc_publish',JSON.parse(opts.body).data));
    assert.ok(path.startsWith('/storage/v1/object/'));
    const id=path.split('/').pop();
    if(opts.method==='POST'){
      assert.equal(opts.headers['x-upsert'],'false');
      if(storage.has(id))return new Response(null,{status:409});
      storage.set(id,{bytes:opts.body,type:opts.headers['content-type']});
      return Response.json({});
    }
    const {bytes,type}=storage.get(id);
    return new Response(broken?'unreadable':bytes,{headers:{'content-type':type}});
  };
  const one=join(root,'one'),two=join(root,'two');
  await cli('pull',one);
  const first=read(join(one,'catalog.json'));
  assert.equal(first.revision,1);
  first.cookies.push(draft.cookies[0]);
  first.rotations=draft.rotations;
  // Stand-in art from the existing build keeps this test fully self-contained.
  copy('bag-3',one,'kopi.webp');
  writeFileSync(join(one,'catalog.json'),JSON.stringify(first));
  await assert.rejects(cli('publish',one),/Public copy failed verification/);
  assert.equal((await catalog()).revision,0);
  broken=false;
  await cli('publish',one);
  assert.equal(storage.size,1);
  await cli('pull',two);
  const second=read(join(two,'catalog.json'));
  assert.equal(second.revision,2);
  second.cookies.push(draft.cookies[1]);
  second.maps=draft.maps;
  second.maps[0].map='loop.webp';
  for(const [file,name] of [['shop-5','garden'],['bakery','parcel'],['book-cover','loop'],['bag-5','pandan']])
    copy(file,two,name+'.webp');
  writeFileSync(join(two,'catalog.json'),JSON.stringify(second));
  await cli('publish',two);
  assert.equal(storage.size,5);
  for(const [revision,cookies,maps] of [[0,0,0],[1,1,0],[2,2,1]]){
    const value=await catalog(revision);
    assert.deepEqual([value.revision,value.cookies.length,value.maps.length],[revision,cookies,maps]);
  }
  assert.equal((await catalog()).maps[0].id,'m-garden');
  assert.deepEqual(readFileSync('server/dist/core.js'),before);
  console.log('Local publisher passed. Failed artwork, safe retry and two releases with the same verifier.');
} finally {
  await db.close();
  rmSync(root,{recursive:true,force:true});
}
