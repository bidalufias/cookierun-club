// Local coordinates on each 384 x 768 portrait. The eye line and lid size
// follow the illustrated face, including the space inside Mei's glasses.
type Lid = [x: number, y: number, roll: number, width: number, height: number];
const faces: Record<number, [lit: string, shade: string, left: Lid, right: Lid]> = {
  1: ['#ffb178', '#ef9460', [216,85,24,22,11], [243,94,12,15,10]],
  2: ['#ed9561', '#e28854', [194,70.5,14,18,8], [219,77,12,14,8]],
  3: ['#ffc188', '#ffc48a', [171,103,-13,19,10], [201,94,-23,19,10]],
  4: ['#f8a577', '#e99469', [215,75,21,21,11], [244,83,12,15,10]],
  5: ['#b7633c', '#a65332', [183,56,13,18,8], [210,61,14,14,8]],
  6: ['#d18756', '#c4734c', [170,82,22,22,11], [201,91,9,17,11]],
  7: ['#ffb77e', '#f7a069', [185,66,21,23,11], [216,76,11,17,10]],
};

function lid([x,y,angle,w,h]: Lid, tone: string) {
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${w / 20} ${h / 10})">
    <ellipse fill="${tone}" rx="10.6" ry="5.7"/>
    <path fill="#30151b" d="M-10 -2 Q0 3 10 -2 Q1 8 -10 -2"/>
  </g>`;
}

export function fitPortrait(hero: HTMLElement, bib: number) {
  if (hero.dataset.bib === String(bib)) return;
  hero.dataset.bib = String(bib);
  const face = faces[bib];
  hero.innerHTML = face ? `<svg class="lids" viewBox="0 0 384 768">
    ${lid(face[2], face[0])}${lid(face[3], face[1])}
  </svg>` : '';
}

