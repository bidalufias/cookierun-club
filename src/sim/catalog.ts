// A release is just data. Never import browser assets, execute author code, or
// modify the bundled routes here. Server requests may overlap across revisions.
import { RECIPES, SETS, TIERS, type Recipe } from './collection';
import { Course } from './course';
import type { RoadPlan } from './dbkl';
import { Route, ROUTES, mapKey, type RouteId, type Leg, type Sight } from './route';
import { BONUS, SHOPS, type Shop } from './shop';

export interface MapSpec {
  id:`m-${string}`; name:string; location:string; theme:Shop['theme'];
  front:string; bag:string; map:string;
  metres:number; seconds:number; lastOrders:number; par:number;
  recipes:number[];
  // Points east/north of the KL origin. All other distances use game metres.
  line:number[]; legs:Leg[]; sights?:[number,Sight][];
  lanes?:[number,number[]][]; junctions?:number[]; crossings?:number[];
}
export interface Catalog {
  revision:number;
  maps:MapSpec[];
  cookies:(Recipe & {art:string})[];
  rotations:{route:RouteId; slot:number; variants:number[]}[];
}
export const bundled:Catalog={revision:0,maps:[],cookies:[],rotations:[]};
export const assetName=/^[a-z0-9][a-z0-9_-]{0,80}\.(webp|png)$/;
const streets=['rl','si','tu','tr','dw','am'];
const landmarks=new Set(Object.values(ROUTES).flatMap(r=>r.sights.map(s=>s[1])));
const original={3:ROUTES[3],5:ROUTES[5]};
const basic={3:SETS[3],5:SETS[5]};
function check(ok:unknown,why:string):asserts ok {
  if(!ok)throw Error('Invalid catalogue. '+why);
}
const integer=(n:number,min:number,max:number)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function list(a:unknown,max:number,min=0):asserts a is unknown[] {
  check(Array.isArray(a)&&integer(a.length,min,max),'Expected '+min+' to '+max+' entries.');
}
function fields(value:object,allowed:string) {
  const keys=allowed.split(' ');
  check(value && typeof value==='object' && Object.keys(value).every(k=>keys.includes(k)),'Unexpected fields in '+keys[0]+'.');
}
function label(t:string,max:number) {
  // These strings also appear in HTML labels and attributes.
  check(typeof t==='string' && t===t.trim() && t.length>0 && t.length<=max &&
    !/[<>"\x00-\x1f\x7f]|&(?:#|\w+;)/u.test(t),'Unsafe or long label (maximum '+max+').');
}
function art(file:string) {
  check(typeof file==='string'&&assetName.test(file),'Use an image filename without a path.');
}
function marks(values:number[],lo:number,hi:number,gap:number) {
  list(values,100);
  check(values.every((n,i)=>integer(n,lo,hi)&&(!i||n-values[i-1]>=gap)),'Check ordered distances and spacing.');
}
function buildRoute(m:MapSpec, bonuses:number[]) {
  const {id,metres:f,line,legs,sights=[],recipes,seconds,lastOrders}=m;
  fields(m,'id name location theme front bag map metres seconds lastOrders par recipes line legs sights lanes junctions crossings');
  check(typeof id==='string' && mapKey.test(id),'Use a permanent m- route ID.');
  label(m.name,20);label(m.location,28);
  check(m.theme==='pineapple'||m.theme==='cherry','Unknown finish theme.');
  [m.front,m.bag,m.map].forEach(art);
  check(integer(f,2500,8000)&&f%50===0,'Use 2500 to 8000 m in steps of 50 m.');
  check(integer(seconds,20,480)&&integer(lastOrders,10,seconds-1)&&integer(m.par,60,540),'Check the three clocks.');
  list(line,1200,8);
  check(line.length%2===0 && line.every(n=>Number.isFinite(n)&&Math.abs(n)<100000)
    && line[0]===line.at(-2) && line[1]===line.at(-1),'The route must be a closed polyline.');
  for(let i=2;i<line.length;i+=2)
    check(Math.hypot(line[i]-line[i-2],line[i+1]-line[i-1])>=.1,'Repeated adjacent points.');
  list(legs,48,1);marks(legs.map(l=>l.at),0,f-80,80);
  check(legs[0].at===0,'First leg starts at 0.');
  for(const l of legs) {
    fields(l,'at street name sub');label(l.name,38);label(l.sub,64);
    check(streets.includes(l.street),'Unknown street style.');
  }
  list(sights,80);marks(sights.map(s=>s[0]),0,f-40,40);
  for(const s of sights)check(Array.isArray(s)&&s.length===2&&landmarks.has(s[1]),'Unknown landmark.');
  list(recipes,20,5);
  check(recipes.length%5===0 && f/recipes.length>=300 && new Set(recipes).size===recipes.length &&
    recipes.every(n=>integer(n,0,bonuses.length-1)),'Use 5, 10, 15 or 20 unique cookies, at least 300 m per cookie.');
  for(let i=0;i<recipes.length;i+=5)
    check(recipes.slice(i,i+4).filter(n=>bonuses[n]<=2).length>=3,'Use at least three Classic or Special flavours among the first four of every five.');
  check(bonuses[recipes.at(-1)!]===5,'The last cookie is the Legendary signature.');
  const changes=m.lanes??[[0,[-1,0,1]]];
  list(changes,40,1);marks(changes.map(c=>c[0]),0,f-150,140);
  check(changes[0][0]===0,'First lane row must start at 0.');
  for(const c of changes){
    check(Array.isArray(c)&&c.length===2,'Bad lane row.');
    const lanes=c[1];list(lanes,5,3);
    check(lanes.includes(0)&&lanes.every((n,i)=>integer(n,-2,2)&&(!i||n===lanes[i-1]+1)),'Use contiguous lanes including zero.');
  }
  const crossings=m.crossings??[], junctions=m.junctions??[];
  marks(junctions,110,f-180,100);marks(crossings,40,f-75,50);
  const clear=[...new Set([...changes.slice(1).map(c=>c[0]),...junctions,f-60])].sort((a,b)=>a-b);
  const road:RoadPlan={finish:f,changes,junctions:[0,...junctions,f-60],lights:[],zebras:crossings,
    islands:[],openings:[],clear,trails:clear,station:-1000,maju:-1000,divided:[]};
  const r=new Route(id,f/1000,{real:f,line,legs,sights},road);
  r.menu={seconds,lastOrders,recipes,bonuses,rotations:{}};
  return r;
}
export function compileCatalog(input:unknown) {
  const c=input as Catalog;
  fields(c,'revision maps cookies rotations');
  check(integer(c.revision,0,2147483647),'Invalid revision.');
  list(c.maps,16);list(c.cookies,180);list(c.rotations,256);
  check(c.revision>0 || !(c.maps.length+c.cookies.length+c.rotations.length),'Revision zero is reserved.');
  const names=new Set(RECIPES.map(r=>r[0].toLowerCase()));
  const bonuses:number[]=RECIPES.map(r=>BONUS[r[1]]);
  for(const recipe of c.cookies){
    fields(recipe,'id name rarity base chip story art');
    const {id,name,rarity,base,chip,story}=recipe;
    check(id===bonuses.length,'Next cookie ID must be '+bonuses.length+'.');
    label(name,24);label(story,220);art(recipe.art);
    check(!names.has(name.toLowerCase()),'Duplicate cookie name.');names.add(name.toLowerCase());
    check(typeof rarity==='string'&&Object.hasOwn(TIERS,rarity) &&
      [base,chip].every(t=>typeof t==='string'&&/^#[\da-f]{6}$/i.test(t)),'Check rarity and colours.');
    bonuses.push(BONUS[rarity]);
  }
  const routes:Record<RouteId,Route>={...original};
  const shops:Record<RouteId,Shop>={3:SHOPS[3],5:SHOPS[5]};
  const sets:Record<RouteId,readonly number[]>={...basic};
  const shopNames=new Set([shops[3].name.toLowerCase(),shops[5].name.toLowerCase()]);
  for(const m of c.maps) {
    const r=buildRoute(m,bonuses);
    check(!Object.hasOwn(routes,m.id)&&!shopNames.has(m.name.toLowerCase()),'Duplicate map or shop.');
    shopNames.add(m.name.toLowerCase());
    routes[m.id]=r;
    sets[m.id]=m.recipes;
    const {name,location,seconds,lastOrders,theme}=m;
    shops[m.id]={name,location,seconds,lastOrders,theme,signature:m.recipes.at(-1)!,
      colour:theme==='cherry'?'#ff674e':'#39e5bd'};
    // clearApproach must have a legal sight line in every section.
    check(Object.values(BONUS).every(value=>m.recipes.some(id=>bonuses[id]===value)),'Each shop needs at least one cookie in each rarity.');
    const test=new Course(1,r,10);
    check(test.eggs.length===m.recipes.length,'A special cookie cannot be placed on '+m.id+'.');
  }
  for(const rotation of c.rotations){
    fields(rotation,'route slot variants');
    const {route,slot,variants}=rotation;
    check(typeof route==='string'&&Object.hasOwn(routes,route),'Unknown rotation route.');
    if(routes[route]===original[3]||routes[route]===original[5]){
      const {seconds,lastOrders}=shops[route];
      routes[route]=Object.assign(Object.create(Route.prototype),routes[route],{
        menu:{recipes:sets[route],bonuses,seconds,lastOrders,rotations:{}}
      });
    }
    const menu=routes[route].menu!;
    list(variants,16,1);
    check(menu.recipes.includes(slot)&&slot!==shops[route].signature&&!menu.rotations[slot]&&
       new Set(variants).size===variants.length&&variants.every(v=>integer(v,0,bonuses.length-1)&&
       bonuses[v]===bonuses[slot]&&!sets[route].includes(v)),'Use distinct, same-tier alternatives to a non-signature cookie.');
    menu.rotations[slot]=variants;
    sets[route]=[...sets[route],...variants];
  }
  const active=new Set(Object.values(sets).flat());
  for(const {id} of c.cookies)check(active.has(id),'Unassigned cookie '+id+'.');
  return {data:c,routes,shops,sets};
}
export type Compiled=ReturnType<typeof compileCatalog>;
