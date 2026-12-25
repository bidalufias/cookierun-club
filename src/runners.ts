/** Who you can run as. Add a runner here: colours, a hairstyle, and the club level that unlocks them (1 is free). */
export type Style = 'pony' | 'short' | 'buns' | 'hijab' | 'cap';
export interface Look {
  name: string; blurb: string; level: number; style: Style;
  skin: string; hair: string; top: string; trim: string; shorts: string; shoe: string; sock: string; cookie: string; chip: string;
  /** Headband, or the ties on a pair of buns. */ band?: string; /** The hijab, or the cap. */ wrap?: string; /** Long sleeves. */ sleeves?: string; /** Full-length tights. */ tights?: string;
}
const COOKIE = { cookie: '#c98a48', chip: '#4a2716', trim: '#fff6e2', sock: '#fffaf0' };
export const LOOKS: Look[] = [
  { name: 'Aina', blurb: 'Club founder', level: 1, style: 'pony', skin: '#d99a6c', hair: '#3b2318', top: '#ffb52e', shorts: '#2f4a7d', shoe: '#e8472f', band: '#e8472f', ...COOKIE },
  { name: 'Hakim', blurb: 'Sprint specialist', level: 1, style: 'short', skin: '#b07a52', hair: '#1d1512', top: '#2f9e8f', shorts: '#22262e', shoe: '#ffd23f', band: '#fffaf0', ...COOKIE },
  { name: 'Mei', blurb: 'Here for the cookies', level: 2, style: 'buns', skin: '#f0c39e', hair: '#191417', top: '#f06a8a', shorts: '#3a3550', shoe: '#7fd6c2', band: '#ffd23f', ...COOKIE },
  { name: 'Siti', blurb: 'Marathon regular', level: 3, style: 'hijab', skin: '#c98d64', hair: '#2a1a14', top: '#3fa7d6', shorts: '#232a3a', shoe: '#ff7a59', wrap: '#7b5ea7', sleeves: '#3fa7d6', tights: '#232a3a', ...COOKIE },
  { name: 'Arjun', blurb: 'Sunrise runner', level: 4, style: 'cap', skin: '#7a4a30', hair: '#0f0c0b', top: '#e8472f', shorts: '#f4f1ea', shoe: '#2f9e8f', wrap: '#1f3b73', ...COOKIE },
];
/** The runners a club level has earned. */
export const unlocked = (level: number) => LOOKS.filter((l) => l.level <= level);
