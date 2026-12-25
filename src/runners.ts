/** Race bibs also identify the portrait on the team sheets, independent of unlock order. */
export type Style = 'pony' | 'short' | 'buns' | 'hijab' | 'cap';
export interface Look {
  bib: number; name: string; blurb: string; level: number; style: Style;
  skin: string; hair: string; top: string; trim: string; pants: string; shoe: string; sock: string; cookie: string; chip: string;
  band?: string; wrap?: string; sleeves?: string;
}
const CLUB = { cookie: '#e69b43', chip: '#421e24', trim: '#fff6e2', sock: '#fffaf0', hair: '#241929', pants: '#222b50' };
export const LOOKS: Look[] = [
  { ...CLUB, bib: 1, name: 'Aina', blurb: 'Your team captain', level: 1, style: 'hijab', skin: '#d99a6c', top: '#ffb21d', shoe: '#ff4739', band: '#ff4739', wrap: '#202243', sleeves: '#ffb21d' },
  { ...CLUB, bib: 2, name: 'Hakim', blurb: 'Born to sprint', level: 1, style: 'short', skin: '#b07a52', top: '#00aaa3', shoe: '#00cdc0', band: '#00cdc0' },
  { ...CLUB, bib: 7, name: 'Nadia', blurb: 'Owns the KL streets', level: 1, style: 'pony', skin: '#cf8558', top: '#ff6812', shoe: '#09d2c8', band: '#09d2c8' },
  { ...CLUB, bib: 3, name: 'Mei', blurb: 'Here for the cookies', level: 1, style: 'buns', skin: '#f0c39e', top: '#fb225d', pants: '#482049', shoe: '#ff5087', band: '#ffc12c' },
  { ...CLUB, bib: 6, name: 'Priya', blurb: 'Takes on every hill', level: 2, style: 'pony', skin: '#995537', top: '#ac75ed', pants: '#432851', shoe: '#69eac3', band: '#ec9eff' },
  { ...CLUB, bib: 4, name: 'Siti', blurb: 'Finds her rhythm', level: 3, style: 'hijab', skin: '#c98d64', top: '#2157e6', shoe: '#b983ff', band: '#49e6d6', wrap: '#8353c0', sleeves: '#2157e6' },
  { ...CLUB, bib: 5, name: 'Arjun', blurb: 'Big strides, big grin', level: 4, style: 'cap', skin: '#885133', top: '#ec3227', pants: '#272333', shoe: '#fb3825', wrap: '#1f305b' },
];
export const unlocked = (level: number) => LOOKS.filter((l) => l.level <= level);
