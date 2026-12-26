import { makeRoad, roadGeometry } from '../src/gfx/env';
import { describe, expect, it } from 'vitest';
import { packTrace, readChallenge } from '../src/share';
import { Course, LANE, SPEC, obD } from '../src/sim/course';
import { lanesAt, legalLane, verge } from '../src/sim/dbkl';
import { LEGACY_3, LEGACY_5, ROUTES } from '../src/sim/route';
import { Sim } from '../src/sim/sim';

for (const route of Object.values(ROUTES)) describe(route.km+' km DBKL', () => {
  const road = route.road!;
  const widths = route.km === 3 ? [5,4,3,5,4,3,2,4,3] :
    [5,4,3,5,4,3,2,3,4,3,2,3,5,4,3,2,4,3];

  it('opens the mapped lane counts and keeps each swipe to one lane', () => {
    expect(road.finish).toBe(route.finish);
    expect(road.changes.map(([at]) => lanesAt(route.road,at).length)).toEqual(widths);
    const s = new Sim(37,route);
    for(const [at,lanes] of road.changes) {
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
      expect(lanesAt(LEGACY_5.road,at)).toEqual([-1,0,1]);
    }
  });

  it('a runner in a closing lane clears the narrowing kerb even in a rush', () => {
    for (const [at,open] of road.changes.slice(1)) {
      for(const lane of lanesAt(route.road,at-1).filter(l=>!open.includes(l))) {
        const s=new Sim(44,route);
        s.d=at-.01; s.spd=28; s.rush=4; s.lane=lane; s.x=lane*LANE;
        while (s.d<at+16) {
          s.step();
          expect(s.lane).toBe(legalLane(route.road,at,lane));
          expect(s.x).toBeGreaterThan(-4+verge(s.d,-1,route.road!));
          expect(s.x).toBeLessThan(4+verge(s.d,1,route.road!));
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
      const last=c.eggs.at(-1)!;
      expect(c.chips.some(q=>q.lane===last.lane && Math.abs(q.d-last.d)<1.5)).toBe(false);
      const valid=(lane:number,d:number)=>lanesAt(route.road,d).includes(lane);
      for (const row of [c.obs,c.eggs,c.chips,c.powers,c.path])
        expect(row.find(o=>!valid(o.lane,o.d))).toBeUndefined();
      expect(c.obs.find(o=>!valid(o.lane,obD(o,0)+SPEC[o.kind].len))).toBeUndefined();
    }
  });

  it('keeps the rendered kerbs clear of all playable lanes along the full loop', () => {
    const road=roadGeometry(route.road);
    const p=road.getAttribute('position'), profile=road.getAttribute('aStreet');
    expect(-p.getZ(0)).toBe(route.finish+320);
    for(let i=0;i<p.count;i+=3) {
      const d=-p.getZ(i), lanes=lanesAt(route.road,d);
      expect(p.getX(i)).toBeCloseTo(-4.5+verge(d,-1,route.road!),4);
      expect(p.getX(i+2)).toBeCloseTo(4.5+verge(d,1,route.road!),4);
      expect(profile.getX(i)).toBeLessThan(lanes[0]*LANE-1.15);
      expect(profile.getY(i)).toBeGreaterThan(lanes.at(-1)!*LANE+1.15);
    }
    road.dispose();
  });
});

it('distinguishes legacy links, new 3 km links even in the middle lane, and 5 km links', () => {
  const query=(g:string,r='3')=>readChallenge('?s=37&r='+r+'&g='+g);
  const tr=[{t:3,lane:0}];
  expect(LEGACY_3.road).toBeUndefined();
  expect(LEGACY_5.road).toBeUndefined();
  expect(query(packTrace(tr,false,'5'),'5')).toMatchObject({legacy:true, trace:tr});
  const short=packTrace(tr,true,'5');
  expect(query(short,'5')).toMatchObject({legacy:false, trace:tr});
  expect(query(short)).toBeNull();
  expect(query('5.__','5')).toBeNull();
  expect(query('5.A','5')).toBeNull();
  expect(query(packTrace(tr,false))?.legacy).toBe(true);
  expect(query(packTrace(tr,true))?.legacy).toBe(false);
  tr.push({t:6,lane:2},{t:9,lane:-2});
  expect(query(packTrace(tr))?.trace).toEqual(tr);
  expect(query(packTrace(tr),'5')).toBeNull();
  expect(query('2.zzz')).toBeNull();
});

it('switches road meshes between short, long and legacy runs', () => {
  const {mesh,follow}=makeRoad();
  const legacy=mesh.geometry;
  follow(ROUTES[5].road,4800);
  const long=mesh.geometry;
  follow(ROUTES[3].road,0);
  const short=mesh.geometry;
  expect(short).not.toBe(long);
  follow(LEGACY_5.road,4700);
  expect(mesh.geometry).toBe(legacy);
  follow(ROUTES[5].road,0);
  expect(mesh.geometry).toBe(long);
  expect(mesh.position.z).toBe(0);
  for(const g of [legacy,short,long]) g.dispose();
  mesh.material.dispose();
});
