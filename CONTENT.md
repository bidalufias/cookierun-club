# Cookie Run Club content guide

The website and race verifier read the same numbered catalogue. New shops and special cookies become available on the next page load. A player already running keeps the original map, traffic, pickups and clock. Existing scores, gold stamps and discoveries keep their IDs.

## One-time setup

The Cookie Run Club project already has the v11 catalogue and artwork bucket. This build uses the v13 race verifier. Keep v12 available for existing races. No database changes are needed for the pothole update. For future shop or flavour releases, skip this section and follow “Add a shop or cookie”. These installation steps are for a fresh environment.

1. On a brand new project only, initialise the club with `server/club.sql`. Skip this on the existing Cookie Run Club project.
2. Apply `server/catalog.sql` once. This introduces private catalogue revisions, map-specific score limits, room edition tracking and two service-only RPCs. It briefly locks the score table and fails cleanly if the lock cannot be acquired within four seconds. It preserves the shared rankings and existing rows. Apply `server/art.sql` once to create the public-read `club-art` bucket. Verify that the project's Storage policies grant no untrusted writer access to this bucket.
3. Run `npm ci`, `npm test`, `npm run test:club` and `npm run build` using Node 24. The club test builds `server/dist/core.js` and exercises the publishing tool with a temporary database and simulated storage. It verifies a failed artwork check, a safe retry and two successive releases using one verifier. Deploy that file beside `server/index.ts` in `cookie-club-v13` with the existing device checks and gateway JWT setting. Keep the old functions available. Only the server and trusted publisher use a Supabase secret.
4. Stage the contents of `dist` and check that the catalogue returns revision 0, both shops open and online play works. Publish the website after approval. The source package includes the server and tools. The website ZIP contains only the game files.

## Add a shop or cookie

From the source directory with dependencies installed, pull a new working copy into an empty folder outside the website. The tool fills in the next revision number and copies the current artwork. An installed release begins at revision 0 with two shops and 20 recipes.

```sh
npm run catalog -- pull ../next-menu
```

Edit `../next-menu/catalog.json` and put new artwork alongside it. Append to the existing arrays. Keep every published ID and definition intact. Use `test/fixtures/catalog.json` as a structural example only. It describes a fictional test loop and expects separate test images.

- **New cookie at an existing shop.** Append a cookie and add a rotation. Its `id` is 20 plus the previous number of added cookies. Its `rarity` must match the slot it shares. Butterdash uses route `3`, with Special cookie ID 5 in the third slot. Both recipes enter the pool for that shop. They share a rarity and both appear in the Cookie Book. The race always gets one collectible. Adding recipes splits the probability within the tier. It has no effect on race time.
- **New shop.** Append a map with its own permanent ID, path, scenery, clocks, cookie order and images. Append any exclusive cookies to the same revision. A new map automatically gets its own ranking, completion stars and Last Order unlock. Give each genuinely different course a fresh ID, even when two routes cover the same distance.
- **Artwork.** Use full-colour static WebP or PNG files, 64 to 2048 pixels per side, up to 2 MiB each. Use lowercase filenames with letters, digits, underscores or hyphens. No paths or external URLs. Use a transparent square cookie illustration, a 1216 by 784 transparent storefront, a square takeaway bag and a legible route diagram. Only use images suitable for public distribution.

Example first edition for a cookie release, with the new file `kopi.webp` in the same folder.

```json
{
  "revision": 1,
  "maps": [],
  "cookies": [
    {
      "id": 20,
      "name": "Kopi Swirl",
      "rarity": "Special",
      "base": "#bd742e",
      "chip": "#45200a",
      "art": "kopi.webp",
      "story": "Buttery swirls with a ribbon of local coffee."
    }
  ],
  "rotations": [{"route": "3", "slot": 5, "variants": [20]}]
}
```

## Check, preview and publish

```sh
npm run catalog -- check ../next-menu
npm run catalog -- preview ../next-menu
```

Both commands validate content and simulate 12 perfect layouts per affected shop with each of the six runners. The report shows average spare seconds for both clocks. A missed cookie, lost heart or failed Last Order blocks publication. This checks for obvious problems. Play through both modes on a phone as well.

The local preview uses the existing website files in `dist`. If needed, unpack the current release ZIP into that folder. Open the printed local address. Scores and friend races are offline in this preview. Check shop text, both light settings, the route diagram, cookie hints, the pickup art, the finish and the downloaded card. Stop the local preview with Ctrl+C.

Only after approval, on a trusted workstation with `SUPABASE_SECRET_KEY` supplied by its secret manager, publish the data.

```sh
npm run catalog -- publish ../next-menu
```

The publisher verifies the prior revision, uploads only new artwork under content hashes, checks the public copies, commits the catalogue in one database transaction and reads it back. A stale working copy is rejected. Pull again and merge any new items into that copy. Do not put the secret in a browser, the content folder, source control or a Vite variable.

## Supported map format

| Field | Meaning |
| --- | --- |
| id | A permanent key beginning with `m-`, followed by 1 to 30 lowercase letters, digits or hyphens |
| name, location | Shop and street labels, up to 20 and 28 characters |
| theme, front, bag, map | Finish palette `cherry` or `pineapple`, then the three artwork filenames |
| metres | 2500 to 8000 in steps of 50 |
| seconds, lastOrders, par | Whole seconds for Standard, Last Order and the third star. Last Order must be shorter than Standard |
| line | Alternating east and north coordinates in metres relative to the KL skyline origin. Close the loop by repeating the first point at the end |
| legs | Ordered street sections beginning at 0. Each has a distance `at`, a `street` style, `name` and `sub` text. Styles include rl, si, tu, tr, dw and am |
| sights | Optional pairs of game metres and landmark keys from the existing routes |
| lanes | Optional ordered pairs of distance and available lane IDs. Start at 0. Use three to five consecutive lanes within -2 to 2, including 0 |
| junctions, crossings | Optional ordered distances in game metres. The start and final junction are supplied automatically |
| recipes | Ordered permanent IDs. Use 5, 10, 15 or 20 unique cookies, with at least 300 metres per cookie. In each group of five, three of the first four must be Classic or Special. Use all four rarities on each map. The last ID in the array designates the Legendary signature |

The current mobile budget supports 16 additional maps, 180 additional flavours and one collectible per run. Rotations use a non-signature cookie ID as `slot`, with up to 16 same-tier alternatives absent from the rest of that shop. The Cookie Book lists every available flavour and its shop. The race first selects a rarity, then one eligible flavour. On solo runs, undiscovered flavours receive triple weight within the selected rarity. Shared challenges preserve the original placement and flavour. New mechanics, new scenery models, additional rarity rules or higher engine limits still require a code release.

## Race consistency and recovery

- Solo tickets, friend rooms and shared links keep the catalogue edition that created them. Later releases preserve the previous data and files. Players with an older open page can finish their run. Reload for new online races.
- The verifier retrieves the published edition associated with the ticket or room. It reconstructs the run using player inputs. Custom route definitions and claimed scores from clients are ignored.
- The client checks the new edition and decodes its artwork before installing it. A failed download uses the last valid cached edition when available, then the two built-in shops. Newer saved progress survives this fallback. A shared challenge that needs unavailable content asks the player to reconnect.
- Publishing only adds definitions. Changes to an existing rotation go in a later revision. Never delete an older edition or its artwork while a player could still use it.
