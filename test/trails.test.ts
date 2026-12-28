import { expect, it, vi } from 'vitest';
import { Course, SPEC } from '../src/sim/course';
import { demanding } from '../src/sim/collection';
import { lanesAt } from '../src/sim/dbkl';
import { ROUTES } from '../src/sim/route';
import { challengeUrl, readChallenge } from '../src/share';

// Include the rare combinations of a 5 km recipe with two successive
// lane closures on the approach to the 1,730 m junction.
const seeds = [...Array.from({length:200}, (_,i)=>i+1),1919,7826,16793,20261226];
for (const route of Object.values(ROUTES)) {
  it('preserves the ten ground-level recipes in version 3 on '+route.km+' km',()=>{
    for (const seed of seeds) {
      const c = new Course(seed,route,3);
      expect(c.eggs.map(e=>e.kind)).toEqual([0,1,2,3,4,5,6,7,8,9]);
      for (const e of c.eggs) {
        const i = c.path.findIndex(p=>p.egg?.d===e.d);
        const row = c.path[i], previous=c.path[i-1];
        const lead=c.chips.filter(q=>q.d>=e.d-18 && q.d<e.d);
        expect(Math.floor(e.d/(route.finish/10))).toBe(e.kind);
        expect(row.act==='run' && row.lane===e.lane && e.y<=1.1).toBe(true);
        expect(lead.length===7 && lead.every(q=>q.lane===e.lane && q.d<=e.d-4)).toBe(true);
        expect(e.d-previous.end).toBeGreaterThanOrEqual(24-1e-6);
        expect(c.obs.some(o=>o.d+SPEC[o.kind].len>e.d-36+1e-6 && o.d<e.d+24-1e-6)).toBe(false);
      }
    }
  });
  for(const version of [8,9] as const) it('varies the main chip line with reachable turns on v'+version+' '+route.km+' km',()=>{
    for (const seed of seeds) {
      const c = new Course(seed,route,version);
      // Optional branches can start or end in a neighbouring group. Check
      // variation along the actual through route, independently of forks.
      const lastPrimary=version===9 ? new Course(seed,route,8).chips.at(-1)!.id : Infinity;
      const invalid = c.path.find((p,i,path)=>i &&
        (Math.abs(path[i-1].lane-p.lane)>1 || !lanesAt(route.road,path[i-1].end).includes(p.lane)));
      expect(invalid).toBeUndefined();
      let lane=0, start=22, longest=0, gap=0, prev=22;
      for (const q of c.chips) {
        if(q.id>lastPrimary)continue;
        if (lane!==q.lane) { lane=q.lane; start=q.d; }
        longest=Math.max(longest,q.d-start);
        gap=Math.max(gap,q.d-prev);
        prev=q.d;
      }
      expect(longest).toBeLessThan(80);
      expect(gap).toBeLessThan(56);
    }
  });
  for (const version of [2,3,4,8] as const) it('preserves v'+version+' '+route.km+' km ghost layouts',async()=>{
    const c = new Course(17,route,version);
    const data=new TextEncoder().encode(JSON.stringify([c.path,c.eggs,c.powers,c.obs,c.chips]));
    // Fixtures from the shipped course before the cookie changes.
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');
    if (version===8) {
      expect(hash).toBe(route.id==='3'?'f5eb2574165d758d5ec583dca733b2388d8b43933d554570f5a7b35f00f98f3b'
        :'b0a5995e82a07d66445a97ffec65fcddcff2c5e446f925507c1e2f5386c0c8fe');
    } else if (version===4) {
      expect(hash).toBe(route.id==='3'?'1926ec861599840dbf3b89412cd87bcc57e92858075d88fcc32b52c58a6f79c4'
        :'bb768d04086d3384e3f5330d1275a71feb5e945a3088b493971e5abc227b23d9');
    } else if (version===3) {
      expect(hash).toBe(route.id==='3' ? '189050a854a6e03ab00c06dbed7ce348ad71d9bafc5bdbb9b54f0e00395024fe'
        : '8501767f156091a7df9fb6d22631a6ce436f17d4005d5157d6ca8e41613b8c1c');
    } else expect(hash).toBe(route.id==='3' ? '07447b21f0098ebb59d8f2df1efbad5346136a922bc43be487b84e60bf6c5224'
      : 'd61a1fd0ded1f868cb1ae7ca98ed5103b5eb23a824c3c8247f8ad47065f69a75');
  });
}

it('shares and re-shares the same course edition, independent of the trace encoding',()=>{
  vi.stubGlobal('location',{origin:'https://example.org'});
  try {
    for (const route of ['3','5'] as const) for (const rules of [2,3,4,5,6,7,8,9,10,11,12,13] as const) {
      const data={route,rules,seed:27,name:'Ali',eggs:1,time:null,trace:[{t:3,lane:1}]};
      const parse=(url:string)=>readChallenge(new URL(url).search)!;
      const challenge=parse(challengeUrl(data));
      const fresh=challengeUrl({...data,rules:undefined});
      expect(parse(fresh).rules).toBe(13);
      expect(parse(fresh.replace('v=13','v=14'))).toBeNull();
      expect(challenge).toMatchObject(data);
      expect(parse(challengeUrl(challenge))).toEqual(challenge);
    }
  } finally {vi.unstubAllGlobals();}
});

for(const route of Object.values(ROUTES)){
  it('v8 uses short groups and marks real jumps, slides and turns on '+route.km+' km',()=>{
    for(const seed of [...seeds.slice(0,40),20261227]){
      const c=new Course(seed,route,8);
      let longest=0, group=0, last=-Infinity;
      for(const q of c.chips) {
        if(q.d-last<1.45)throw new Error('Parallel or overlapping chips at '+q.d);
        group=q.d-last<=4 ? group+1 : 1;
        longest=Math.max(group,longest);
        last=q.d;
      }
      expect(longest).toBeLessThanOrEqual(9);
      expect(c.powers.some(p=>c.chips.some(q=>q.lane===p.lane && Math.abs(q.d-p.d)<3))).toBe(false);
      let turns=0;
      const at=(d:number,lane:number)=>c.chips.find(q=>q.lane===lane&&Math.abs(q.d-d)<.001);
      c.path.forEach((p,i)=>{
        if(i && p.lane!==c.path[i-1].lane)turns++;
        if(p.egg){
          const e=c.eggs.find(q=>q.d===p.egg!.d)!;
          if(demanding(e.kind))expect(p.lane).not.toBe(c.path[i-1].lane);
        } else if(p.act==='jump' && p.apex!==undefined) {
          expect(at(p.d+p.apex,p.lane)?.y).toBeGreaterThan(2.3);
        } else if(p.act==='slide') {
          expect(at(p.d+.25,p.lane)?.y).toBe(.46);
        }
      });
      expect(turns).toBeGreaterThan(13*route.km);
    }
  });
}
