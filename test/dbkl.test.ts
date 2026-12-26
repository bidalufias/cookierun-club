import { roadGeometry } from '../src/gfx/env';
import { expect, it } from 'vitest';
import { packTrace, readChallenge } from '../src/share';
import { Course, LANE, SPEC, obD } from '../src/sim/course';
import { CHANGES, lanesAt, legalLane, verge } from '../src/sim/dbkl';
import { LEGACY_3, ROUTES } from '../src/sim/route';
import { Sim } from '../src/sim/sim';

const route = ROUTES['3'];

it('opens the mapped lane counts and keeps each swipe to one lane', () => {
  expect(route.dbkl).toBe(true);
  expect(CHANGES.map(([at]) => lanesAt(true,at).length)).toEqual([5,4,3,5,4,3,2,4,3]);
  const s = new Sim(37,route);
  for(const [at,lanes] of CHANGES) {
    s.d=at;
    s.lane=lanes[0];
    s.move(-1);
    expect(s.lane).toBe(lanes[0]);
    for (const lane of lanes.slice(1)) {
      s.move(1);
      expect(s.lane).toBe(lane);
    }
    s.move(1);
    expect(s.lane).toBe(lanes.at(-1));
    expect(lanesAt(ROUTES['5'].dbkl,at)).toEqual([-1,0,1]);
  }
});

it('a runner in a closing lane clears the narrowing kerb even in a rush', () => {
  for (const [at,open] of CHANGES.slice(1)) {
    for(const lane of lanesAt(true,at-1).filter(l=>!open.includes(l))) {
      const s=new Sim(44,route);
      s.d=at-.01; s.spd=28; s.rush=4; s.lane=lane; s.x=lane*LANE;
      while (s.d<at+16) {
        s.step();
        expect(s.lane).toBe(legalLane(true,at,lane));
        expect(s.x).toBeGreaterThan(-4+verge(s.d,-1));
        expect(s.x).toBeLessThan(4+verge(s.d,1));
      }
      expect(s.x).toBeCloseTo(s.lane*LANE,1);
      expect(s.hearts).toBe(3);
    }
  }
});

it('traffic, hidden cookies and chip trails stay on open lanes', () => {
  for(let seed=0;seed<500;seed++) {
    const c=new Course(seed,route);
    expect(c.eggs).toHaveLength(10);
    const valid=(lane:number,d:number)=>lanesAt(true,d).includes(lane);
    for (const row of [c.obs,c.eggs,c.chips,c.powers,c.path])
      expect(row.find(o=>!valid(o.lane,o.d))).toBeUndefined();
    expect(c.obs.find(o=>!valid(o.lane,obD(o,0)+SPEC[o.kind].len))).toBeUndefined();
  }
});

it('distinguishes legacy links, new 3 km links even in the middle lane, and 5 km links', () => {
  const query=(g:string,r='3')=>readChallenge('?s=37&r='+r+'&g='+g);
  const tr=[{t:3,lane:0}];
  expect(LEGACY_3.dbkl).toBe(false);
  expect(query(packTrace(tr,false))?.legacy).toBe(true);
  expect(query(packTrace(tr,true))?.legacy).toBe(false);
  tr.push({t:6,lane:2},{t:9,lane:-2});
  expect(query(packTrace(tr))?.trace).toEqual(tr);
  expect(query(packTrace(tr),'5')).toBeNull();
  expect(query('2.zzz')).toBeNull();
});

it('keeps the rendered kerbs clear of all playable lanes along the full loop', () => {
  const road=roadGeometry(true);
  const p=road.getAttribute('position'), profile=road.getAttribute('aStreet');
  for(let i=0;i<p.count;i+=3) {
    const d=-p.getZ(i), lanes=lanesAt(true,d);
    expect(p.getX(i)).toBeCloseTo(-4.5+verge(d,-1),4);
    expect(p.getX(i+2)).toBeCloseTo(4.5+verge(d,1),4);
    expect(profile.getX(i)).toBeLessThan(lanes[0]*LANE-1.15);
    expect(profile.getY(i)).toBeGreaterThan(lanes.at(-1)!*LANE+1.15);
  }
  road.dispose();
});
