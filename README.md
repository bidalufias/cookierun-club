# Cookie Run Club

A third-person race through Kuala Lumpur, played in portrait in a phone browser. Run the 3 km or 5 km route that Kuala Lumpur City Hall (DBKL) has set for running events from January 2027, by day or by night, and find the ten cookies hidden along the way.

```bash
npm install
npm run dev      # play at http://localhost:5173
npm test         # game rules, including that every route can be finished and every cookie reached
npm run build    # static site in dist/, deployed by Netlify
```

**Controls:** swipe left, right, up to jump, down to slide. On a computer: arrows or WASD, `Esc` pauses, `M` mutes, `R` restarts.

**Rules:** three hearts. Close calls and cookies fill the bar for a Sugar Rush. Everyone gets the same traffic and cookies each day, and your best run on a route comes back as a ghost to race.

**Two looks:** *Film* is the cinematic, physically based renderer. *Paint* is the watercolour one. The switch is on the start screen.

## The two routes

| Route | Streets, in order | On the map | In the game |
| --- | --- | --- | --- |
| 3 km | Raja Laut, Sultan Ismail, Tuanku Abdul Rahman, back to Dataran DBKL | 2,453 m | 3,000 m |
| 5 km | Raja Laut, Sultan Ismail, Tuanku Abdul Rahman, Dang Wangi, Ampang, Sultan Ismail, Tuanku Abdul Rahman, back to Dataran DBKL | 4,854 m | 5,000 m |

- The lines were traced on OpenStreetMap from the published route maps, then stretched evenly to the advertised distance.
- Every bend, the order of the landmarks and the side they stand on follow the real streets. The Petronas Towers, KL Tower and Merdeka 118 sit at their true compass bearing.
- Buildings are simplified versions, and the ordinary ones between landmarks are invented. Street photographs were used to look at, and none are in the game.
- Routes live in `src/sim/route.ts`. **Add a route or move a landmark there.**

## How it fits together

| Path | What it does |
| --- | --- |
| `src/sim/` | The rules. No graphics, fixed 120 Hz steps, fully decided by a seed, so the same link gives everyone the same run. |
| `src/sim/route.ts` | The two real routes: their line on the map, streets and landmarks. |
| `src/cookies.ts` | The ten cookies: names and colours. **Real shops' cookies can go here.** |
| `src/gfx/atlas.ts` | Paints every sign, shopfront and window at boot. |
| `src/gfx/city.ts` | Streets, buildings, landmarks. **Tune each street's day and night in `MOODS`.** |
| `src/gfx/props.ts` | Vehicles, obstacles, cookies, power-ups. |
| `src/gfx/runner.ts` | The hero: sculpted body, skeleton, and every pose. **Change outfit and colours in `LOOK`.** |
| `src/gfx/sdf.ts`, `people.ts` | The sculpting tool, and the crowd. |
| `src/gfx/surfaces.ts`, `src/assets/` | Loads the captured light, skies and scanned surfaces, and works out relief and gloss for the painted atlas. |
| `src/gfx/shade.ts` | The one material everything shares: surfaces, lamps, haze, motion, and the watercolour washes. |
| `src/gfx/env.ts` | Road, sky, rain, and the watercolour page. |
| `src/gfx/post.ts` | Everything between the scene and the screen. |
| `src/gfx/stage.ts` | Puts the scene together and lowers quality on slow devices. |
| `src/audio.ts` | Music and sound effects, all synthesised live. |
| `src/share.ts` | Ghosts, challenge links and the 9:16 share card. |

Add `?q=0`, `?q=1` or `?q=2` to the URL to force low, medium or high quality.

## How a frame is made

1. **Shadow map** from the sun, by day.
2. **Reflection**: the city drawn again, flipped at street level. The road samples it blurrier where it is rougher.
3. **Scene**: colour, depth and each pixel's motion, in one pass. Light comes from captured skies (image-based lighting), the sun, and street lamps, all through the same GGX model. Fog thickens near the ground and glows towards the sun.
4. **Contact shadow and ambient occlusion**, at half size.
5. **Temporal anti-aliasing** from the motion in step 3.
6. **Bloom**, then **lens and film**: motion blur, automatic exposure, ACES tone curve, grade and grain.

| Quality | Reflections, shadows, occlusion, temporal AA, motion blur | Used on |
| --- | --- | --- |
| 2 | All, at full samples | Computers |
| 1 | All, with fewer samples and a smaller reflection | Phones |
| 0 | None. Light, materials, haze, bloom and grade stay | Slow devices, chosen automatically |

Motion blur is off for players who ask their device for reduced motion.

## Credits

Route lines and street positions: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. Street photographs used for reference: [KartaView](https://kartaview.org), CC BY-SA. This is not an official DBKL product.

Light captures, skies and surface scans are from [Poly Haven](https://polyhaven.com), free to use under CC0: Wide Street 01, Overcast Soil, Shanghai Bund, Kloofendal 48d Partly Cloudy, Painted Plaster Wall, Concrete Pavement 02, Asphalt 02, Brick Wall 001, Denim Fabric, Bark Brown 02.

Scores live in the player's browser and in the link itself. There is no server, so they can be edited: fine for dares between friends, not for prizes or a public leaderboard.
