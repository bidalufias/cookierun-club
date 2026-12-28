/** A bib is permanent. The selection atlas has its own cell order. */
export type Style = 'pony' | 'short' | 'buns' | 'hijab' | 'cap';
export const attributes = ['speed','agility','power','stamina','recovery'] as const;
type Rating = 1|2|3|4|5;
export type Ratings = Readonly<Record<typeof attributes[number],Rating>>;
export interface Look {
  readonly ratings: Ratings;
  bib: number; name: string; blurb: string; level: number; style: Style;
  skin: string; hair: string; top: string; trim: string; pants: string; shoe: string; sock: string; cookie: string; chip: string;
  band?: string; wrap?: string; sleeves?: string;
}
const CLUB = { cookie: '#e69b43', chip: '#421e24', trim: '#fff6e2', sock: '#fffaf0', hair: '#241929', pants: '#222b50' };
export const LOOKS: Look[] = [
  { ...CLUB, bib: 1, name: 'Aina', blurb: 'The Captain', ratings: { speed:3, agility:3, power:3, stamina:3, recovery:3 },
    level: 1, style: 'hijab', skin: '#d99a6c', top: '#ffb21d', shoe: '#ff4739', band: '#ff4739', wrap: '#202243', sleeves: '#ffb21d' },
  { ...CLUB, bib: 2, name: 'Hakim', blurb: 'The Sprinter', ratings: { speed:5, agility:2, power:4, stamina:2, recovery:2 },
    level: 1, style: 'short', skin: '#b07a52', top: '#00aaa3', shoe: '#00cdc0', band: '#00cdc0' },
  { ...CLUB, bib: 3, name: 'Mei', blurb: 'The Comeback Kid', ratings: { speed:2, agility:4, power:2, stamina:2, recovery:5 },
    level: 1, style: 'buns', skin: '#f0c39e', top: '#fb225d', pants: '#482049', shoe: '#ff5087', band: '#ffc12c' },
  { ...CLUB, bib: 8, name: 'Jun Wei', blurb: 'The Freerunner', ratings: { speed:3, agility:5, power:2, stamina:3, recovery:2 },
    level: 1, style: 'short', skin: '#eaad79', top: '#285af1', trim: '#d2ed23', shoe: '#304ee8' },
  { ...CLUB, bib: 5, name: 'Arjun', blurb: 'The Powerhouse', ratings: { speed:3, agility:2, power:5, stamina:2, recovery:3 },
    level: 1, style: 'cap', skin: '#885133', top: '#ec3227', pants: '#272333', shoe: '#fb3825', wrap: '#1f305b' },
  { ...CLUB, bib: 6, name: 'Priya', blurb: 'The Hill Runner', ratings: { speed:3, agility:2, power:4, stamina:4, recovery:2 },
    level: 1, style: 'pony', skin: '#995537', top: '#ac75ed', pants: '#432851', shoe: '#69eac3', band: '#ec9eff' },
];
export const unlocked = (level: number) => LOOKS.filter((l) => l.level <= level);

// Preserve old save data. A retired runner defaults to a similar running style
// until the player explicitly picks someone else.
export function selectionFor(saved: string | null) {
  const name = saved === 'Nadia' ? 'Jun Wei' : saved === 'Siti' ? 'Priya' : saved;
  return Math.max(0, LOOKS.findIndex(l => l.name === name));
}
