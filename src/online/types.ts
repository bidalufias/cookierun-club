import type {RouteId} from '../sim/route';
import type {Rules} from '../sim/course';

export const LIMIT=8;
export const HZ=120;
// One timestamp per action. All clients replay the same physics and traffic.
export type Key='l'|'r'|'u'|'d';
export type Input=[tick:number,key:Key];
export type Move=[tick:number,slot:number,key:Key|'out',seq:number];
export type Member={name:string,bib:number,ready:boolean};
export type Field={route:RouteId,seed:number,players:Member[]};
export type Snapshot=Field & {
  code:string, start:number, server:number, me:number, host:number, cursor:number,
  moves:Move[], ack:number
};
export type Run={route:RouteId,seed:number,bib:number,legacy:boolean,draw?:number};
export type Score={name:string,country:string,route:RouteId,ticks:number,cookies:number,bib:number};
export type Entry=Score & {rank:number};
export type Board={leaders:Entry[],mine:Entry|null,total:number,posted?:Score};
export type Submit={ticket:string,inputs:Input[],rules:Rules}|{code:string};
export type Scope=RouteId;
export const COLOURS=['#59eeff','#ff8bba','#ffdc47','#84ff91','#db92ff','#ff9359','#78a5ff','#fbfbff'];
export const TICK_LIMIT=HZ*540;
export const LAG=60;
export const countryCodes=('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' ');
export function playerName(v:unknown) {
  if(typeof v!=='string')return '';
  const s=v.trim().normalize('NFC').replace(/ +/g,' ');
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]{0,13}$/u.test(s) ? s : '';
}
export const raceTime=(ticks:number)=>{
  const ms=Math.round(1000*ticks/HZ);
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
};
