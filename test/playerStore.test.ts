import { expect, it } from 'vitest';
import { playerStore } from '../src/playerStore';
import { canPlayLastOrders, fresh, load, writeSave } from '../src/meta';
import { ROUTES } from '../src/sim/route';

function device() {
  const items = new Map<string,string>();
  return {
    getItem: (key:string) => items.get(key) ?? null,
    setItem: (key:string,value:string) => { items.set(key,value); },
    removeItem: (key:string) => { items.delete(key); },
  };
}
const progress = (store:ReturnType<typeof playerStore>) =>
  load(store.get('save'), JSON.parse(store.get('bests') ?? '{}'));
const oldBest = JSON.stringify({'3v11-20261227': {d:ROUTES['3'].finish, time:150, inputs:[[24,1]]}});

it('retires only test history, including the ghost which could unlock a shop', () => {
  const d = device();
  d.setItem('crc.save',JSON.stringify({...fresh(),chips:5000,streak:5,shopWins:{5:'gold'},book:{3:[0]},stars:{5:3}}));
  d.setItem('crc.bests',oldBest);
  for (const k of ['runs','name','tut','lastBoard3','lastBoard5']) d.setItem('crc.'+k,'old');
  const keep = ['crc.mute','crc.light','crc.perf','crc.route','crc.who','crc.device','crc.catalog.v1','crc.try.save','unrelated'];
  for (const k of keep) d.setItem(k,'keep');
  const store = playerStore(false,()=>d);
  expect(progress(store)).toEqual(fresh());
  for (const k of ['save','bests','runs','name','tut','lastBoard3','lastBoard5']) {
    expect(d.getItem('crc.'+k)).toBeNull();
    expect(store.get(k)).toBeNull();
  }
  for (const k of keep) expect(d.getItem(k)).toBe('keep');
  expect(store.get('mute')).toBe('keep');
});

it('keeps real launch results after reload and ignores late writes from older tabs', () => {
  const d = device(), first = playerStore(false,()=>d);
  first.set('save',writeSave({...fresh(),chips:81,shopWins:{5:'gold'}},null));
  first.set('name','Runner');
  first.set('lastBoard5','Runner');
  first.set('bests','{"5v11-20261227":{"time":239,"d":5000}}');
  d.setItem('crc.save',JSON.stringify({...fresh(),chips:9999}));
  d.setItem('crc.bests',oldBest);
  expect(canPlayLastOrders(progress(first),'3')).toBe(false);
  const crew = playerStore(true,()=>d);
  expect(progress(crew)).toEqual(fresh());
  crew.set('name','Tester');
  const second = playerStore(false,()=>d);
  expect(progress(second).chips).toBe(81);
  expect(progress(second).shopWins).toEqual({5:'gold'});
  expect(second.get('bests')).toContain('5v11');
  expect(second.get('lastBoard5')).toBe('Runner');
  expect(second.get('name')).toBe('Runner');
  expect(crew.get('name')).toBe('Tester');
});

it('works with blocked storage or undeletable prelaunch records', () => {
  const deny = () => { throw new Error('Access denied'); };
  const store = playerStore(false,deny);
  expect(progress(store)).toEqual(fresh());
  expect(store.set('save','data')).toBe(false);
  const d = device();
  d.setItem('crc.bests',oldBest);
  expect(progress(playerStore(false,()=>({...d,removeItem:deny})))).toEqual(fresh());
});
