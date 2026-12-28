import { it, expect } from 'vitest';
import { COOKIES, ORIGINAL, SETS, TIERS, locationOf } from '../src/sim/collection';
import { discoveries, load, fresh, settle, type RunStats } from '../src/meta';
import { Course } from '../src/sim/course';
import { ROUTES } from '../src/sim/route';
import { readChallenge,packTrace } from '../src/share';

it('indexes 20 permanent recipes with 5 shared, 5 short and 10 long exclusives',()=>{
  expect(COOKIES).toHaveLength(20);
  expect(new Set(COOKIES.map(c=>c.name)).size).toBe(20);
  expect(COOKIES.filter(c=>locationOf(c.id).length===2)).toHaveLength(5);
  expect(COOKIES.filter(c=>c.rarity==='Classic').map(c=>c.id)).toEqual([0,1,2,3,4]);
  expect(COOKIES.filter(c=>locationOf(c.id).join()==='3')).toHaveLength(5);
  expect(COOKIES.filter(c=>locationOf(c.id).join()==='5')).toHaveLength(10);
  for(const ids of Object.values(SETS)) {
    expect(new Set(ids.map(i=>COOKIES[i].rarity))).toEqual(new Set(Object.keys(TIERS)));
    expect(ids.filter(i=>COOKIES[i].rarity==='Legendary')).toEqual([ids.at(-1)]);
  }
});
const run=(route:'3'|'5',cookies:readonly number[]):RunStats=>({
  route,done:true,time:255,d:ROUTES[route].finish,chips:0,cookies:[...cookies],
  nears:0,smashes:0,jumps:0,rolls:0,rushes:0,hearts:3
});
it('preserves original discoveries even when a flavour moves to another route',()=>{
  const s=load(JSON.stringify({...fresh(),book:{5:[...ORIGINAL,4,999,-1]},chips:350}));
  expect(s.book[5]).toEqual(ORIGINAL);
  expect(s.chips).toBe(350);
  const first=settle(s,run('3',SETS[3]),20261227);
  expect(first.found).toEqual([]);
  const second=settle(first.save,run('5',SETS[5]),20261227);
  expect(second.found).toHaveLength(10);
  const reloaded=load(JSON.stringify(second.save));
  expect(discoveries(reloaded).size).toBe(20);
  expect(reloaded.book[5]).toContain(19);
  expect(reloaded.book[5]).toContain(9);
  expect(settle(reloaded,run('5',SETS[5]),20261227).found).toEqual([]);
});
it('awards each new flavour once, while recording both routes for shared discoveries',()=>{
  const first=settle(fresh(),run('5',SETS[5]),20261227);
  expect(first.found.length).toBe(15);
  const second=settle(first.save,run('3',SETS[3]),20261227);
  expect(second.found.length).toBe(5);
  expect(second.save.book[3]).toContain(0);
  expect(second.save.book[5]).toContain(0);
  expect(discoveries(second.save).size).toBe(20);
});
it('applies route and edition limits to shared results',()=>{
  for(const route of ['3','5'] as const) {
    const trace=packTrace([{t:4,lane:0}],true,route);
    for(const rules of [2,3,4,5,6,7] as const) {
      const c=new Course(1,ROUTES[route],rules);
      const query='?r='+route+'&s=1&g='+trace+'&c=999'+(rules===2?'':'&v='+rules);
      expect(readChallenge(query)!.eggs).toEqual(c.eggs.length);
      expect(c.eggs.length).toBe(route==='5'&&rules>=5?15:10);
    }
  }
});
