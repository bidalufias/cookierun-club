import { SHOP_NAMES } from './shopNames';
import type { RouteId } from './route';

// IDs are permanent save keys. Course order, on-screen position and atlas
// coordinates are deliberately separate. Append new recipes, never renumber.
export const RECIPES = [
  ['Choc Chip','Classic','#ed9b47','#532517','The one that started the run. Crisp edges, soft chocolate chunks and a trail of crumbs all the way home.'],
  ['Red Velvet','Classic','#cf2843','#fff1da','A little cocoa, a deep red crumb and white chocolate chips. Look for the red cookie in the Raya jar.'],
  ['Biskut Dam','Classic','#663520','#ffe2a4','Vanilla and cocoa dough cut into strips and stacked like a tiny checkerboard. Which square do you eat first?'],
  ['Cornflakes Madu','Classic','#ffad18','#ec5914','A crunch of honey and cornflakes in a paper cup. Half the fun is peeling the last sticky flakes off the wrapper.'],
  ['Biskut Ais Jem','Classic','#ff80a8','#50e1de','Little biscuits with a swirl of coloured icing. Pick your favourite colour from the kedai runcit tin.'],
  ['Suji Pelangi','Special','#f79a99','#b4d768','Three colours of ghee dough rolled into one soft, sugary marble. No two swirls in the jar look alike.'],
  ['Makmur Hijau','Special','#91bd39','#fff6db','Pinched leaf by leaf, then dusted with icing sugar. A crumbly green shell hides a sweet peanut filling.'],
  ['Sarang Semut','Rare','#ea9e22','#2869c7','Grated buttery dough makes a tiny nest. The little chocolate sprinkles are the ants that give it its name.'],
  ['Mama Carrie','Rare','#fff7ea','#8b3c21','A fine skewer drawn through stripes of chocolate leaves a feather pattern on this little iced heart.'],
  ['Semperit Dahlia','Legendary','#ffbe27','#be1e12',`${SHOP_NAMES[3]} pipes each buttery petal by hand, then adds a ruby cherry. Spot the same flower on the shop sign.`],
  ['Florentine','Rare','#bc641b','#789637','A thin disc of almonds, pumpkin seeds and sesame held together by a brittle layer of caramel. Listen for the snap.'],
  ['Kuih Bangkit','Special','#fff7df','#ca1f23','Coconut cream and tapioca starch make a biscuit that melts on your tongue. This little fish has one bright red eye.'],
  ['Kuih Kapit','Rare','#ecaa61','#97522a','A wafer pressed between patterned irons and folded while warm. A love letter in four crisp layers.'],
  ['Tart Nanas','Legendary','#ff9d0a','#ffdf71',`${SHOP_NAMES[5]} cooks pineapple down to a sticky amber jam. The bakers weave a tiny pastry lattice over each tart.`],
  ['Kuih Ros','Special','#d88625','#ffe49e','Also called kuih loyang. A hot flower mould turns a thin coat of batter into a delicate, crunchy rosette.'],
  ['Lidah Kucing','Rare','#2598fd','#fc5484','Thin, buttery biscuits baked in bright rainbow stripes. The long, rounded shape gives them their playful name.'],
  ['Biskut Mazola','Special','#ce7b27','#8b3d21','A roasted peanut pressed onto a glossy golden top tells you what is inside this crumbly peanut biscuit.'],
  ['Biskut Nestum','Special','#f5cd8c','#643018','Toasted cereal flakes give each triangle its crunch. Our baker finishes it with a zigzag of dark chocolate.'],
  ['Almond London','Special','#70352b','#ff384f','A whole roasted almond wrapped in pastry, dipped in chocolate and scattered with chopped nuts. The red paper cup catches the crumbs.'],
  ['Batang Buruk','Special','#e2b473','#fff4db','Tiny rolled pastry tubes hide a sweet mung bean filling. A powdery moustache gives away anyone who sneaks one.']
] as const;
export type Rarity = typeof RECIPES[number][1];
export type Recipe = {id:number;name:string;rarity:Rarity;base:string;chip:string;story:string};
export const COOKIES:Recipe[] = RECIPES.map(([name,rarity,base,chip,story],id)=>({id,name,rarity,base,chip,story}));
export const TIERS = {
  Classic: { colour:'#c9e6ff', rank:1 },
  Special: { colour:'#55f2bf', rank:2 },
  Rare: { colour:'#ce9aff', rank:3 },
  Legendary: { colour:'#ffcf39', rank:4 },
} as const;

export const ORIGINAL = [0,1,2,3,4,5,6,7,8,9] as const;
export const SETS:Record<RouteId,readonly number[]> = {
  3: [0,1,5,2,6,3,7,4,8,9],
  5: [1,14,0,18,3,11,12,2,16,10,4,17,19,15,13],
};
export const locationOf = (id:number) => (Object.keys(SETS) as RouteId[]).filter(r=>SETS[r].includes(id));
export const demanding = (id:number) => TIERS[COOKIES[id].rarity].rank >= 3;
