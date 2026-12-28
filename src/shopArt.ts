import type {RouteId} from './sim/route';
import tarMap from './assets/map-3.svg';
import bukitMap from './assets/map-5.svg';
import tar from './assets/kl/shop-3.webp';
import bukit from './assets/kl/shop-5.webp';
import cherry from './assets/kl/bag-3.webp';
import pineapple from './assets/kl/bag-5.webp';

export const shopfront:Record<RouteId,string> = {3:tar,5:bukit};
export const parcel:Record<RouteId,string> = {3:cherry,5:pineapple};
export const shopMap:Record<RouteId,string> = {3:tarMap,5:bukitMap};
export const recipeImages:Record<number,HTMLImageElement>={};
export const frontImages:Partial<Record<RouteId,HTMLImageElement>>={};
