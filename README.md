# Cookie Run Club

**Love running? Love cookies? Come join the club!**

Choose a shop and a runner. Collect chips, hunt for special biscuits, and beat the closing clock through the streets of Kuala Lumpur.

Play free with your friends and family today 👍🏻

```bash
npm install
npm run dev      # play at http://localhost:5173
npm test         # game rules, including that every route can be finished and every cookie reached
npm run build    # static site in dist/, deployed by Netlify
```

## Search and sharing

`/guide/` is a static HTML guide to the two shops, runners and biscuit collection. Keep both pages in the sitemap and preserve the Google verification file in `public/`. The guide uses the same artwork as the game. After changing a shop, runner or biscuit, update the guide and run the guide tests.

`netlify/edge-functions/challenge.js` adds the shared runner, course and result to social previews. A ghost is a player's invitation. Only the score service verifies finishes. The edge function never looks up race tickets. Ordinary visits serve the original HTML.

### Release checks

Use Node 24. Run `npm ci`, `npm run build`, `npm test`, `npm run test:launch` and `npm run test:club`. The last command runs local database tests. From the project root, deploy a Netlify draft with `netlify deploy --site <existing-site-id> --dir dist --no-build`. Keep the edge function directory beside the build. A static folder upload alone loses the personalised cards.

Check the draft home, guide, sitemap, verification file and a copied race link. Inspect the response HTML before scripts run. The ghost must have its own title and description, noindex and the same replay. Publish the tested deploy manually while keeping automatic publishing locked. Keep the previous deploy available for rollback. The scoring function must match the rule version in the game.

### Measuring play

Netlify Web Analytics measures site traffic. The separate Supabase notebook reports visits to the game, starts, second starts, finishes, ticket failures, posted times and shared challenges in Malaysia time. Open the project notebook and run all cells to refresh it. The saved queries are in `server/player-dashboard.json`. Use the verified score tables for official results. Client metrics are approximate and can be blocked.

For example, use `https://cookierun.club/?utm_source=x&utm_medium=social&utm_campaign=CRC001`. Use one ID from CRC001 through CRC012 per campaign. The first tagged landing in a tab sets attribution for the session. A new tab or 30 minutes of inactivity starts another session. Game-generated shares use CRC012 and a link-specific random referral ID when gameplay analytics are enabled. Use `?analytics=0` for production smoke tests. The player can switch gameplay analytics off under Settings, independently of scores and game progress.

The game sends approved event fields to `crc-events` on the production domains only. The event table excludes names, IP addresses, raw URLs, race credentials and traces. Expiry runs incrementally after 90 days. For a new installation, apply `server/analytics.sql` once after the club schema, then deploy `server/events/index.js` as the public `crc-events` function with JWT verification off. Its database access uses the server environment. Keep the event table and reporting queries private. Routine web releases do not need a database migration.

`index.html` supplies the search description, link previews, game data and playable route guide before the renderer starts. After loading, the guide lives in Settings. Keep the share copy independent of the route list. When a new destination launches, update the guide and the game's `contentLocation` list with the playable location and country. Keep challenge and performance links out of `public/sitemap.xml`. Add a map URL only if it has a dedicated page with its own canonical link.

**Controls**

Swipe left or right to change lanes, up to jump and down to slide. Swipe down in the air for a fast drop. The keyboard uses arrows or WASD, P or Esc for pause and M for sound. With a standard gamepad, use the left stick or D-pad. The bottom face button jumps or confirms a selection. The right face button slides. Start pauses a solo run.

**Rules:** three hearts. Choose a path through the choc chips. A longer line may need a jump, a slide or a run up a ramp. Close calls, chips and cookies fill the bar for a Sugar Rush, when you smash through everything. Everyone gets the same traffic and cookies each day, and your best run on a route comes back as a ghost to race.

**Reasons to come back:** three stars per route (finish, keep every heart, beat par), three missions at a time, a daily streak, a cookie book that fills in across runs, and club levels paid for in chips. Aina, Hakim, Mei, Jun Wei, Arjun and Priya are available from the first run. The portraits follow this order. Race animations use permanent bibs 01, 02, 03, 08, 05 and 06. Saves still use names. Nadia and Siti are in reserve, with their original art retained. Existing selections default to Jun Wei and Priya respectively until the player picks a runner. All of it is saved in the browser. Rules are in `src/meta.ts`.

## Potholes

Orange cones mark the edges of a pothole. On either clock, jump across the entire opening for five percentage points of Sugar Rush charge. Changing lanes avoids the hole safely.

Running into the opening takes 38% off the current speed, resets the meter and makes the runner stumble without costing a heart. Sliding in cancels the roll and costs one heart. The runner falls, then gets up if a heart remains. Recovery depends on the runner's rating. A helmet absorbs one hit. Sugar Rush protects the runner and leaves a helmet intact. Each hole triggers only once.

## Audio

The speaker below Settings, the pause menu and the M key control all sound. The browser may require a first tap or key press to begin playback. The game remembers the sound preference on the current device. A hidden page suspends the audio context. A visible pause panel keeps the current music at a lower volume.

The three original instrumental loops and the movement effects live in `src/assets/audio`. The menu, results and Cookie Book share one theme. Butterdash and Tart Theory have separate race tracks. Future routes use the Butterdash track by default. The game decodes only the selected race track alongside the menu theme and the short effects bank. The music runs on the audio clock. Each shoe strike comes from the runner's motion controller. A jump cancels the sound of a slide.

The two new gravel recordings in `street.wav` were generated with Sound, edited and levelled for the game. A stumble mixes a short scuff with a second shoe strike. A fall stops the skid sample and plays a heavier scrape. Both briefly lower the music. A clean jump plays a short rising chime at the far edge. A protected hit uses either the helmet chime or a rushing sound over quieter gravel. A lane change keeps its regular movement sound.

To check this build, test a first tap with autoplay blocked, change shop, start a run, jump, slide, pause, mute and return to the title. Reload with sound disabled, then re-enable it. Check the Cookie Book directly with `?book=1`. Staged previews support `?crew=1` for testing all six runners without posting solo scores.

## How it is tuned

Open `/tools/movement.html` on the local development server to review a runner. Choose an action and drag the timeline to pause it. The arrows advance one 60 Hz display frame, or two 120 Hz simulation ticks. The viewer runs 27 scripted examples with the same race simulation, animation controller, textures and mesh as the game. It starts on a clear course and introduces pickups, hazards and lighting changes on cue. The warm-up uses the title screen drawings. The personal best clip supplies a reference time for comparison.

The race controller in `src/gfx/aina.ts` reports each shoe strike once for sound and particles. The active renderer calls `exposure` for a whole drawing and `SpriteRunner` displays it on a single camera-facing quad. Character proportions are fixed by the page. Slopes and effort affect cadence. The simulation retains ownership of speed, hit boxes, ratings and distance.

Each runner has 15 rating points. Speed changes launch and open-road pace, agility changes lane response and forward momentum during a cut, and power changes acceleration and jump height. Stamina changes pace retention from the first kilometre and reduces speed lost on technical sections. Recovery reduces the cost of hits, landings and roll exits. `src/sim/sim.ts` is shared by solo, multiplayer and the server replay. A boost applies the same multiplier to every runner. All runners have the same hearts, pickup ranges, hit boxes, gravity and course.

A run and a sprint each contain 12 full-body drawings. The first and seventh correspond to opposite shoe contacts. The two clips share a continuous phase so a speed change cannot restart a stride. The chase camera in `src/gfx/chaseView.ts` places the horizon at 30.5% and the grounded shoes at 85.8% of the view during a straight run. It damps lane changes, follows ramps and leaves room on narrow displays.

The clock freezes at the line. The runner completes any jump or slide before slowing, celebrating and turning. The last 14 drawings preserve each runner’s original turn and victory photo. The movement viewer uses the same race renderer. Legacy pose data and rig tests are kept for comparison with previous releases.

The four portraits per runner in `src/assets/reactions.webp` follow the selector order. The columns represent the rare cookie, near miss, lost heart and personal best. The last one requires beating a previous finish time on the same route and seed.

The feel follows what the best lane runners do. **Change the numbers in `src/sim/sim.ts` and `src/sim/course.ts`; `test/feel.test.ts` holds them to these limits.**

| What | Setting | Why |
| --- | --- | --- |
| Pace | 9.4 m/s at launch, 12.6 m/s after one second, extra acceleration over the final 420 m | Fast enough to thrill, slow enough to read the road |
| Warm-up | No traffic for the first 84 m (about seven seconds) | Time to find the controls |
| Lane change | About 0.13 s, eased in and out; a second swipe is taken at once | Input is never held back by an animation |
| Jump | 1.5 m high, 0.58 s in the air (0.49 s at full pace), falling faster than rising | Snappy, and never floaty |
| Roll | 0.58 s | Long enough to clear a signboard with a late swipe |
| Forgiveness | Jumps buffered 0.14 s before landing, 0.1 s of grace off a roof edge, toes may clip a barrier | A near thing should count as made |
| Camera | The 58° chase view widens up to 66.5° with speed, boosts and the finish. It follows part of each cut and jump | The road ahead fills the screen, and the view stays steady |
| Screen | Readouts in the top corners, call-outs in the sky, meter and pick-ups by the thumbs | Nothing ever covers the lanes |

**Street** is the only visual style. Open the route selector to change shops, time of day or shuffled traffic. Choose Show maps to see the street routes. Challenge links keep the shared course and seed. Use Runners to preview and select a character, Club for missions and level progress, and Cookie Book to see each route’s discoveries.

**Portrait interface.** The HUD shows hearts, distance, route progress, regular chips banked this run, the single collectible and time. The lower meter shows Sugar Rush charge and timed effects. Pause to see a summary. After a race, Details shows the reward breakdown and Share opens the ghost challenge and picture controls. The layout lives in `src/ui.ts` and `src/style.css`. The loading image is a frame rendered by the game.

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
| `src/sim/collection.ts` | Permanent cookie IDs, flavours, rarities, stories and map sets. |
| `src/book.ts`, `src/book.css`, `src/cookies.ts` | Album, daily hints and shared cookie artwork. |
| `src/gfx/atlas.ts` | Paints every sign, shopfront and window at boot. |
| `src/gfx/city.ts` | Streets, buildings, landmarks. **Tune each street's day and night in `MOODS`.** |
| `src/gfx/props.ts` | Vehicles, obstacles, cookies, power-ups. |
| `src/runners.ts` | The six playable runners, colours, hairstyles and ratings. Keep the selection order in sync with starters.webp and starters-faces.webp. |
| `src/gfx/frames.ts`, `src/gfx/spriteRunner.ts` | Pack and display the selected race sprites. Home animations use `src/gfx/routine.ts`. |
| `src/gfx/runnerEffects.ts`, `src/gfx/powerGlow.ts`, `src/gfx/runnerLight.ts` | Draw power effects, foot contacts, rain and changing light. |
| `src/gfx/figure.ts`, `kit.ts` | Skinned meshes and the face and kit texture atlas. |
| `src/gfx/gait.ts` | Foot trajectory, cadence and two-link inverse kinematics. The horizontal race speeds remain arcade speeds, so contact time shortens during boosts. |
| `src/gfx/sdf.ts`, `people.ts` | The sculpting tool, and the crowd. |
| `src/gfx/surfaces.ts`, `src/assets/` | Loads the captured light, skies and scanned surfaces, and works out relief and gloss for the painted atlas. |
| `src/gfx/shade.ts` | The one material everything shares: surfaces, lamps, haze, motion, and the watercolour washes. |
| `src/gfx/env.ts` | Road, sky, rain, and the watercolour page. |
| `src/gfx/post.ts` | Everything between the scene and the screen. |
| `src/gfx/stage.ts` | Assembles the scene, handles shadow and reflection passes and applies render quality. |
| `src/gfx/stream.ts`, `section.ts`, `section.worker.ts` | Street geometry, background jobs and cache eviction. |
| `src/performance.ts` | Adaptive rendering and optional frame timing. |
| `src/audio.ts`, `src/audioSession.ts` | Web Audio playback, scene transitions, movement samples, synthesized cues and browser lifecycle. |
| `src/share.ts` | Ghosts, challenge links and the 9:16 share card. |

## Frame pacing and device checks

Open **Settings** and enable **Performance stats**. The centre of the race HUD shows the recent frame rate, updated every half second. Pause or open **Run details** after a race to see the average FPS, active time, 95th percentile frame interval, frames longer than 50 ms, drawing buffer size and number of automatic quality changes. Each new attempt resets the counters. The game stores the preference locally and sends no measurements over the network. Use `?perf=1` or `?perf=0` to override it at launch.

The timings come from the active race's animation callbacks before simulation clamping. Pause, background time, the resume countdown and the results sequence are excluded. P95 rounds up to a whole millisecond and the final histogram bucket includes everything at or above one second. Compare the same runner, course, light and style on each device. Check the first race, a replay, a route change and a warm device after consecutive races. Use a browser profiler for process memory, GPU time and input latency.

Mobile starts at quality 1 and desktop starts at 2. Two slow windows can reduce resolution or effects. Recovery requires sustained headroom. Screen pixel budgets limit large render targets. A regular 30 Hz cap is left alone. Add `?q=0`, `?q=1` or `?q=2` to pin quality for comparisons. These settings leave the 120 Hz simulation unchanged.

The scenery worker transfers packed geometry to eight visible slots and prepares the next four 40 m blocks in each level of detail. The cache retains the starting view for retries and caps the total at 28 sections. When workers are unavailable, a timer builds one job at a time. If the camera outruns a job, the renderer builds that section immediately.

## Runner artwork

The full drawings live in `art/cels/<bib>/<action>`. Hakim is bib 2. His images keep their original 450 by 576 transparent canvas. Other athletes use tight crops. Keep the alpha channel and preserve the shoe line. The exposure times, reference bounds and lift are in `art/cels/timing.json`. Shared transition drawings and any retakes are listed in `tools/bake-cels.cjs`.

Ordinary builds load the checked-in assets without an extra dependency. To repack drawings, use Node 24 and run the following from the project root.

```bash
npm ci
npm install --no-save --package-lock=false sharp@0.35.6
node tools/bake-cels.cjs
npm test
npm run build
```

Commit the regenerated `src/assets/packed/film-*.webp` sheets and `film.json` with the drawings. The packer verifies every alpha value after encoding and fits each page into 2048 by 2048 pixels or less. Each cell record is [source x, source y, width, height, destination x, destination y, destination width, destination height]. The destination uses drawing units measured from the runner’s ground origin. Positive y points down. Play loads only the selected athlete’s page.

Append `?crew=1` on the development server or an unpublished Netlify deployment URL to test every runner in a separate local save. Solo trials skip leaderboard tickets. Complete Standard at each shop to try its Last Order clock. This switch is disabled on the public domain. The previous `race-*.webp` textures are archival and excluded from the published build.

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

## Online races and shop rankings

The main menu offers Leaderboard and Race friends. The host selects the runner and shop on the home screen. Everyone joins with a name and four digits. After the map loads, the host can start with 2 to 8 players. Starting positions are random. A shared clock runs through interruptions and the exit button leaves the race. Players must change lanes to pass a hologram. Personal ghost challenges remain asynchronous.

Each shop ranks the best verified finish for a name on a browser. A faster run wins, then more cookies, then the earlier record. Repeat attempts are unlimited. The board shows up to 50 leaders and the player's own rank. A new browser or cleared storage creates a new identity. The server infers an approximate country from the gateway address using a bundled IPv4 and IPv6 registry when a result is posted. A VPN or a mobile network can make this estimate inaccurate. The game stores only the country code for location. Unknown countries are left blank. Public names are filtered for length and characters. There is no account recovery or prize-grade bot detection.

The public service URLs are in `src/online/endpoint.ts`. A device token grants control of that player's room slot and scores. The service stores its digest. The Edge Function replays inputs against the course and runner ratings. It accepts no client-reported times or cookie totals. Solo play still works when the club is unreachable. Legacy maps in old challenge links remain local. Solo tickets are valid for one hour, lobbies for 15 minutes and started rooms for 20 minutes. New starts clear expired entries.

For the one-time upgrade, follow [Catalogue setup and checks](CONTENT.md). Existing deployments keep their current verifier. The new website and v13 verifier need the same catalogue interface.

Add a shop or a flavour using `npm run catalog`. The catalogue stores route geometry, clocks, recipes, art and rotations separately from the application. See [Publishing shops and cookies](CONTENT.md).

The leaderboard reads the shared scores. During rollout, a failed connection to v13 can retry a board read through v12. Tickets, race inputs and submissions always use the matching verifier. Keep older versions available for earlier races.


## Reach the shop before closing

The game opens on the runner selection screen. Tap the destination below the runner or open `?shops=1` to choose a cookie shop. Each storefront shows its signature biscuit, closing clock, street, distance, earned stars and your best attempt on today's course. Swipe horizontally across the storefront, use the on-screen arrows or press left and right to browse one shop at a time. View map toggles the highlighted shop’s route diagram. Switching day or night previews the street. Select the shop to confirm your choices, then start the run from the home screen. Friend challenges keep their original destination.

The two shops are original fictional destinations, with no commercial affiliation. Butterdash uses cherry-red tiles, a cream sign and a dahlia motif. Tart Theory pairs bottle green with butter yellow, timber and an abstract pineapple. The storefront, takeaway bag, entrance and final image share each shop's identity. Local design references included [Cookiecrumbs in Chinatown](https://www.eatdrinkkl.com/posts/snapshot/cookiecrumbs-chinatown), [EM’s in Bangsar](https://www.eatdrinkkl.com/posts/snapshot/em-s-soft-chunky-cookies-bangsar) and [The Skinny Bakers packaging](https://www.theskinnybakers.com/collections/signature-collection). After the shop celebration, the game goes straight to the results. Races require WebGL 2. The Cookie Book also works without it.

| Shop | Route | Standard | Last Order | Signature |
| --- | --- | --- | --- | --- |
| Butterdash | 3 km TAR loop | 2:06 | 2:01 | Semperit Dahlia |
| Tart Theory | 5 km Bukit Nanas | 3:07 | 2:59 | Tart Nanas |

### Last Order

Reach a shop before it closes on Standard to unlock Last Order for that shop with every runner. Select the shop, choose Last Order, then confirm. Finish Last Order to earn that shop's permanent gold stamp. It appears beside the finish time and on the shop card. Retries keep the chosen clock. A fresh visit starts on Standard.

The first visit to the public launch build clears prelaunch saves, personal bests, ghosts, run counts, tutorial progress, saved names and leaderboard lookups on that browser origin. The game stores new progress under `crc.launch.` so an old tab cannot restore test results. Keep this prefix stable for future updates. Sound, display, route and runner preferences, the device token and the shop catalogue use their existing keys. The crew preview uses its own storage. Clearing website data removes local progress. The shared leaderboard is stored separately on the server.

Last Order works on the daily and shuffled solo routes. The personal ghost and daily best are separate for each clock. Shared ghost challenges and live races use their original rules. The shared leaderboard still ranks elapsed time. A successful Last Order run has the same replay inputs, course, physics and earnings as a valid v13 Standard finish with a longer deadline. Gold is local and does not require a server change.

Each group of 20 regular chips earns one second. Only regular chips add time. Collectibles and duplicate rewards do not affect the clock or Sugar Rush. The chip bank keeps its full balance. Time comes from race pickups only. Mission rewards never extend the timer.

The game applies pickups before checking the deadline on each 120 Hz tick. Reaching exactly zero closes the door. The player keeps their chips and discoveries. Only a finish before closing can submit a time. The leaderboard uses elapsed race time. Pause, the countdown before the run, and the celebration take no time off the shop clock. The server replays the same rules.

### Result screens and sharing

The final screen and the 1080 × 1920 JPEG use the same street art, runner and two-line title. The runner is drawn from the selected film sheet, clear of traffic. Successful runs show the shop, elapsed finish time in minutes and the remaining seconds. Last Order adds the gold stamp. Attempts show distance run and metres remaining. Only the chips picked up during the run appear in the summary. Run Details separates chip pickups, mission bonuses and the total banked for this attempt. Download and native share both use the canvas shown in the preview.

### Pace and balance checks

The neutral launch speed is 9.964 m/s. Compared with v11, the target speed increases by 6% through 400 m, 3% in the middle and 7% for the final kilometre. Continuous transitions run from 400 to 600 m and over the 300 m before that final kilometre. Both courses keep the extra push in the last 420 m. The runner's cadence tracks speed through Sugar Rush. The view widens smoothly, with short highlights at the edges of the road. Reduced motion limits the lens change and suppresses those highlights. To earn the third star and beat par, finish the 3 km course in under 2:44 or the 5 km course in under 4:11. Earned seconds only extend the deadline.

To reproduce the v13 checks, run `node tools/shop-balance.mjs 128 2026-12-28 --mixed` for Standard. Add `--last-orders` for the shorter clocks. The sample combines 32 sequential seeds, 32 daily layouts and 64 shuffled layouts. Tests use the same courses and input strategy for every runner. All 3,072 clean attempts finished with three hearts and the collectible. Mean seconds left are shown below.

| Runner | Butterdash Standard | Butterdash Last Order | Tart Theory Standard | Tart Theory Last Order |
| --- | --- | --- | --- | --- |
| Aina | 10.74 | 5.74 | 15.58 | 7.58 |
| Hakim | 10.64 | 5.64 | 14.89 | 6.89 |
| Mei | 10.93 | 5.93 | 15.84 | 7.84 |
| Jun Wei | 10.88 | 5.88 | 15.64 | 7.64 |
| Arjun | 10.76 | 5.76 | 15.35 | 7.35 |
| Priya | 10.71 | 5.71 | 15.49 | 7.49 |
| All | 10.78 | 5.78 | 15.47 | 7.47 |

The v13 simulations covered 21,900 full pothole jumps across both clocks. The charge now arrives at the far edge. Compared with v12, 60 of 3,072 clean finish times changed by more than one millisecond. The largest difference was 1.70 seconds. Course speeds and starting clocks are unchanged.

Standard also ran 4,608 trials with fewer pickups. Keeping each chip and power-up with 85% probability gave 768 of 768 finishes at Butterdash and 766 of 768 at Tart Theory. At 75%, 433 and 114 finished. At 60%, no runner finished. The simulated runners follow a clean path even when pickups are missing. These results measure clock balance under controlled conditions. Human success rates will vary.

To test shorter clocks without modifying the game, add two whole numbers after the date for seconds to subtract on the 3 km and 5 km courses. The script checks the lowest clock balance during each run, so pickups after a hypothetical expiry cannot save a run.

Run `node tools/pace-study.mjs 60 2026-12-28` to sample pace, boosts, lane response and obstacles. The first car on each built-in street is at 88 m. A low hurdle can shorten a long gap when the approach has sufficient clearance. Some longer gaps remain near junctions and collectibles. Oncoming cars and taxis stay on blocked lanes, with at least 120 m between moving cars. They meet the runner at the original distance and their approach never crosses a chip trail.

## Cookie Book and challenge versions

The drawings reference Malaysian festive baking and childhood favourites. Sources include [Utusan Malaysia on Raya favourites](https://www.utusan.com.my/gaya/2024/04/tart-nanas-antara-5-biskut-raya-popular/), [XTRA on traditional biscuits](https://www.xtra.com.my/5-biskut-raya-tradisional-popular-sepanjang-zaman-rasanya-menggamit-nostalgia/), [The Star on New Year treats](https://www.thestar.com.my/lifestyle/living/2025/01/09/5-popular-sweet-treats-to-welcome-the-year-of-the-snake) and [Free Malaysia Today on childhood snacks](https://www.freemalaysiatoday.com/category/leisure/2020/08/24/9-nostalgic-childhood-snacks-malaysians-grew-up-with).

Open `?book=1` to go straight to the album. This view loads the illustrations independently and defers the WebGL 2 engine until you enter the game. Browsers without WebGL 2 can also open the album from the game's recovery screen.

The Cookie Book shows uncollected flavours in grey. A discovery reveals the illustration and story, first shop and date, and collection count. Filters narrow the album by shop, discovery and rarity. Older discoveries count once with “Earlier edition” in place of a missing date. Save data belongs to the current browser and origin. A preview URL has its own storage.

| Shop | Shared flavours | Exclusive flavours | Collectible per run | Signature |
| --- | --- | --- | --- | --- |
| Butterdash | 5 | 5 | 1 | Semperit Dahlia |
| Tart Theory | 5 | 10 | 1 | Tart Nanas |

| Rarity | Chance per run | Duplicate chip reward |
| --- | --- | --- |
| Classic | 50% | 25 |
| Special | 30% | 50 |
| Rare | 15% | 100 |
| Legendary | 5% | 250 |

Each solo start draws one rarity and then one eligible flavour. Unknown flavours have triple weight within their tier. Shared ghost links and friend rooms give players the same draw. The collectible goes into the album on pickup, even if the player later runs out of time. Live races wait for confirmation. Duplicate rewards go directly into the bank. Album progress is local and unsuitable for real-world redemptions.

The first 20 recipes and their artwork ship as a fallback. New recipes have permanent IDs starting at 20. The book, race pickup, HUD and result card all use the same image per recipe.

The course generates a set of safe approaches. One receives the collectible between 15% and 90% of the route. It can be along the road, over a jump, under a barrier or on a raised deck. Rare and Legendary drops require a move. Each approach reserves 36 m before and 24 m after the challenge across all lanes.

The main chip trail is generated after traffic, along the playable route. Short groups cue a lane change, arc over the centre of the jump, drop under a sign or climb the ramp. Rare and Legendary cookies ask for a lane change as well as the pickup movement. The slightly lower speed loss on each lane change keeps the extra turns fair across the six runners. An aerial pickup requires altitude and timing. A low pickup requires a slide through the far side of an intact barrier. A ramp pickup requires contact with the raised deck. The magnet can collect ordinary chips and open special cookies. It cannot bypass a required move.

Version 9 adds simultaneous paths. The opening three lines teach the choice. After the opening, `src/sim/forks.ts` inspects real lane openings, traffic, upcoming changes to road width and the turns into and out of each row. Some rows offer short open lines alongside arcs, low runs or lorry decks. Time still comes from chips collected. The main line gives up ground chips only where the layout has sufficient supply, including a conservative estimate of the side chips within reach of a magnet. Every player sees the same choices on a given layout. Traffic, special cookies, power-ups and clocks remain compatible with v8, whose challenge links keep the original single trail.

Across 60 layouts for each shop, the generator produced 2,593 forks on the 3 km course and 4,388 on the 5 km course, excluding the opening fan. To check the choices, `test/forks.test.ts` inspects same-lane spacing, side-by-side groups, obstacles and lanes, then uses player inputs to run alternate lines with speed boosts and shields disabled.

The HUD sends each regular chip from its pickup point to the bank icon. The score and Sugar Rush meter update immediately. Only the visible count waits for arrival. Reduced motion skips the flight.

New challenge links use `v=13` and include the collectible draw. Keep `cookie-club-v12` available for the earlier races. They retain the previous pothole behaviour. Keep `cookie-club-v11` available for the earlier single-cookie ghosts with their original pace, streets and starting clocks. Version 10 keeps its previous clocks and multi-cookie course. Versions 8 and 9 retain 2:07 and 3:08 on Standard. Keep `cookie-club-v6`, `cookie-club-v7`, `cookie-club-v8` and `cookie-club-v9` available for existing timed races. Their streets, starting clocks, speed and third-star thresholds stay the same. Version 5 keeps the previous untimed 10 and 15 cookie courses. Keep `cookie-club-v2`, `cookie-club-v3`, `cookie-club-v4` and `cookie-club-v5` available for earlier five-lane races. An unversioned wide trace selects version 2. Version 3 keeps the original ground-level course and version 4 keeps ten challenges on both routes. Versions 7, 8, 9, 10, 11, 12 and 13 keep separate local best times and ghosts. Older challenge links can still replay the runs encoded in the links. Original three-lane links remain playable locally.

### Verification

Run `npm test` to check traffic clearance, cookie sets, saved collections, lane changes, previous layouts, input replay and full runs. Run `npm run test:club` for database, score limits and cross-version checks. The offline tests do not post results to the public leaderboard.
