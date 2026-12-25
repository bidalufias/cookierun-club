# Cookie Run Club

A third-person race through Kuala Lumpur, played in portrait in a phone browser. Run the 3 km or 5 km route that Kuala Lumpur City Hall (DBKL) has set for running events from January 2027, by day or by night, and find the ten cookies hidden along the way.

```bash
npm install
npm run dev      # play at http://localhost:5173
npm test         # game rules, including that every route can be finished and every cookie reached
npm run build    # static site in dist/, deployed by Netlify
```

**Controls:** swipe left or right to change lane, up to jump, down to roll. A swipe down in the air drops you straight into a roll; a swipe up cuts a roll short. On a computer: arrows or WASD, `Esc` pauses, `M` mutes, `R` restarts.

**Rules:** three hearts. A trail of choc chips marks the safe line through the traffic. Close calls, chips and cookies fill the bar for a Sugar Rush, when you smash through everything. Everyone gets the same traffic and cookies each day, and your best run on a route comes back as a ghost to race.

**Reasons to come back:** three stars per route (finish, keep every heart, beat par), three missions at a time, a daily streak, a cookie book that fills in across runs, and club levels paid for in chips. Levels unlock new runners: Aina, Hakim, Nadia and Mei are free. Priya, Siti and Arjun arrive at levels 2, 3 and 4 respectively. Saved selections use names, independent of roster order. All of it is saved in the browser. Rules are in `src/meta.ts`.

## How it is tuned

The feel follows what the best lane runners do. **Change the numbers in `src/sim/sim.ts` and `src/sim/course.ts`; `test/feel.test.ts` holds them to these limits.**

| What | Setting | Why |
| --- | --- | --- |
| Pace | 12 m/s off the line, 21.5 m/s by the last kilometre | Fast enough to thrill, slow enough to read the road |
| Warm-up | No traffic for the first 84 m (about seven seconds) | Time to find the controls |
| Lane change | About 0.13 s, eased in and out; a second swipe is taken at once | Input is never held back by an animation |
| Jump | 1.5 m high, 0.58 s in the air (0.49 s at full pace), falling faster than rising | Snappy, and never floaty |
| Roll | 0.58 s | Long enough to clear a signboard with a late swipe |
| Forgiveness | Jumps buffered 0.14 s before landing, 0.1 s of grace off a roof edge, toes may clip a barrier | A near thing should count as made |
| Camera | 3.5 m up, 6.5 m back, tilted 12° down. Follows half of a lane change and a quarter of a jump | The road ahead fills the screen, and the view stays steady |
| Screen | Readouts in the top corners, call-outs in the sky, meter and pick-ups by the thumbs | Nothing ever covers the lanes |

**Three looks**. *Street* is the default, with cel shading on runners, depth outlines around KL and a high contrast race HUD. *Film* is the cinematic, physically based renderer. *Paint* is the watercolour one. Choose the look and sound in Settings. Open the route selector to switch distance, time of day or shuffled traffic. Challenge links keep the shared course and seed. Use Runners to preview and select a character, Club for missions and level progress, and Cookie Book to see each route’s discoveries.

**Portrait interface.** The HUD shows hearts, distance, route progress, cookie count and time. The lower meter shows Sugar Rush charge and timed effects. Pause to see a summary. After a race, Details shows the reward breakdown and Share opens the ghost challenge and picture controls. The layout lives in `src/ui.ts` and `src/style.css`. The loading image is a frame rendered by the game.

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
| `src/meta.ts` | What outlives a run: chip bank, missions, streak, stars, levels, cookie book. |
| `src/cookies.ts` | The ten cookies: names and colours. **Real shops' cookies can go here.** |
| `src/gfx/atlas.ts` | Paints every sign, shopfront and window at boot. |
| `src/gfx/city.ts` | Streets, buildings, landmarks. **Tune each street's day and night in `MOODS`.** |
| `src/gfx/props.ts` | Vehicles, obstacles, cookies, power-ups. |
| `src/runners.ts` | The runners to choose from: colours, hairstyle, and the club level that unlocks each. Bibs map to the portrait sheets in src/assets. Keep each portrait in sync with the 3D kit. |
| `src/gfx/runner.ts` | Animates the shared skeleton and blends running, jumping, rolling, landing and finishing. |
| `src/gfx/figure.ts`, `kit.ts` | Skinned meshes and the face and kit texture atlas. |
| `src/gfx/gait.ts` | Foot trajectory, cadence and two-link inverse kinematics. The horizontal race speeds remain arcade speeds, so contact time shortens during boosts. |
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
