import { SHOP_NAMES } from './shopNames';
import type { Rules } from './course';
import { COOKIES, type Rarity } from './collection';
import type { RouteId } from './route';

// Replayable race rules. Shop time is never subtracted from the elapsed time.
export interface Shop {
  name:string;location:string;seconds:number;lastOrders:number;signature:number;colour:string;
  theme:'cherry'|'pineapple';
}
export const SHOPS:Record<RouteId,Shop> = {
  '3': { name:SHOP_NAMES[3], location:'Kuala Lumpur', seconds:126, lastOrders:121, signature:9, colour:'#ff674e', theme:'cherry' },
  '5': { name:SHOP_NAMES[5], location:'Bukit Nanas', seconds:187, lastOrders:179, signature:13, colour:'#39e5bd', theme:'pineapple' }
};
// Preserve the exact shop clocks in challenges from earlier releases.
const v11 = { '3':{seconds:134,lastOrders:129}, '5':{seconds:198,lastOrders:190} };
const v10 = { '3':{seconds:116,lastOrders:110}, '5':{seconds:170,lastOrders:161} };
const v8 = { '3':{seconds:127,lastOrders:110}, '5':{seconds:188,lastOrders:161} };
const v7 = { '3':{seconds:144,lastOrders:114}, '5':{seconds:211,lastOrders:166} };
const v6 = { '3':{seconds:150,lastOrders:120}, '5':{seconds:225,lastOrders:180} };
export const openingTime = (id:RouteId,lastOrders:boolean,rules?:Rules) =>
  (id==='3' || id==='5' ? (rules===6 ? v6 : rules===7 ? v7 : rules===8 || rules===9 ? v8 : rules===10 ? v10 : rules===11 ? v11 : SHOPS)[id] : SHOPS[id])[lastOrders ? 'lastOrders' : 'seconds'];
export const CHIPS_PER_SECOND = 20;
export const BONUS:Record<Rarity,number> = { Classic:1, Special:2, Rare:3, Legendary:5 };
export const specialTime = (id:number) => BONUS[COOKIES[id].rarity];
export const regularTime = (chips:number) => Math.floor(chips/CHIPS_PER_SECOND);
