import {shopfront,recipeImages,frontImages} from '../shopArt';
import profiles from '../assets/kl/profiles.webp';
import vehicles from '../assets/kl/traffic.webp';
import street from '../assets/kl/pavement.webp';
import shops from '../assets/kl/shops.webp';
import recipes from '../assets/kl/collection.webp';
import treats from '../assets/kl/bakery.webp';

// Rectangles use the original illustration coordinates. Keep one decoded
// copy for the HUD, collection and cards. The city consumes the others once.
type Rect = [number, number, number, number];
type Ctx = CanvasRenderingContext2D;
const pavement: Rect[] = [
  [48,0,310,411], [465,0,325,411], [870,0,340,411],
  [0,415,398,409], [401,454,431,333], [833,425,421,368],
  [0,827,424,427], [485,799,272,455], [833,833,421,404],
];

function section(ctx: Ctx, img: HTMLImageElement, [x,y,w,h]: Rect, size: [number,number],
                 dx: number, dy: number, dw: number, dh: number) {
  const sx = img.naturalWidth / size[0], sy = img.naturalHeight / size[1];
  ctx.drawImage(img, x*sx, y*sy, w*sx, h*sy, dx, dy, dw, dh);
}
async function read(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
let bakery: HTMLImageElement | undefined, album: HTMLImageElement | undefined;
// The collection and daily hints are usable without the WebGL race scene.
export async function loadCollection() {
  if (!album) album = await read(recipes);
}
export async function loadArt() {
  const [facades, fans, icons, traffic, sides, short, long] = await Promise.all([
    read(shops), read(street), read(treats), read(vehicles), read(profiles), read(shopfront[3]), read(shopfront[5]), loadCollection(),
  ]);
  bakery = icons;
  return {
    shops: {...frontImages,3:short,5:long},
    profile(ctx: Ctx, i: number, w: number, h: number) {
      const rects: Rect[] = [
        [9,55,580,313], [607,55,610,312], [1230,61,649,304],
        [12,462,564,340], [593,473,661,320], [1275,476,598,316],
      ];
      section(ctx,sides,rects[i],[1881,836],4,4,w-8,h-8);
    },
    vehicle(ctx: Ctx, i: number, w: number, h: number) {
      const rects: Rect[] = [
        [22,32,460,437], [522,42,485,427], [1035,23,490,446],
        [12,515,488,495], [529,486,470,524], [1031,570,500,440],
      ];
      section(ctx,traffic,rects[i],[1536,1024],4,4,w-8,h-8);
    },
    street(ctx: Ctx, i: number, w: number, h: number) {
      section(ctx, fans, pavement[i], [1254,1254], 5,5,w-10,h-10);
    },
    shop(ctx: Ctx, i: number, w: number, h: number) {
      const row = Math.floor(i/2), y = [3,422,819][row];
      section(ctx, facades, [i%2*627+5,y,617,[408,385,430][row]], [1254,1254], 0,0,w,h);
    },
  };
}
export function drawTreat(ctx: Ctx, i: number, x: number, y: number, size: number) {
  if (!bakery) return false;
  const row = Math.floor(i/4), col = i%4;
  const rect: Rect = [col*315+2, [2,315,621,932][row], 310, [308,300,305,312][row]];
  section(ctx, bakery, rect, [1261,1247], x-size/2,y-size/2,size,size);
  return true;
}

// The power-up and ordinary chip sheet retains its original address space.
// All special-cookie surfaces sample the same high-resolution art.
export function drawRecipe(ctx: Ctx, id: number, x: number, y: number, size: number) {
  const image=recipeImages[id];
  if(image){
    const unit=size*.9/Math.max(image.naturalWidth,image.naturalHeight);
    const w=unit*image.naturalWidth, h=unit*image.naturalHeight;
    ctx.drawImage(image,x-w/2,y-h/2,w,h);
    return true;
  }
  if (!album) return false;
  const unit=album.naturalWidth/5;
  ctx.drawImage(album,(id%5)*unit,Math.floor(id/5)*unit,unit,unit,x-size/2,y-size/2,size,size);
  return true;
}
