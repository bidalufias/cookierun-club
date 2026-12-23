# Cookie Run Club

A third-person race, painted in watercolour, through Kuala Lumpur, played in portrait in a phone browser. Run 2.5 km from Bukit Bintang to the Petronas Towers, by day or by night, and find the ten cookies hidden along the way.

```bash
npm install
npm run dev      # play at http://localhost:5173
npm test         # game rules, including that every route can be finished and every cookie reached
npm run build    # static site in dist/, deployed by Netlify
```

**Controls:** swipe left, right, up to jump, down to slide. On a computer: arrows or WASD, `Esc` pauses, `M` mutes, `R` restarts.

**Rules:** three hearts. Close calls and cookies fill the bar for a Sugar Rush. Everyone gets the same route each day, and your best run on a street comes back as a ghost to race.

## How it fits together

| Path | What it does |
| --- | --- |
| `src/sim/` | The rules. No graphics, fixed 120 Hz steps, fully decided by a seed, so the same link gives everyone the same street. |
| `src/cookies.ts` | The ten cookies: names and colours. **Real shops' cookies can go here.** |
| `src/gfx/atlas.ts` | Paints every texture at boot. There are no image files. |
| `src/gfx/city.ts` | Districts, buildings, landmarks. **Tune day and night moods in `DISTRICTS`.** |
| `src/gfx/props.ts` | Vehicles, obstacles, cookies, power-ups. |
| `src/gfx/runner.ts` | The hero: sculpted body, skeleton, and every pose. **Change outfit and colours in `LOOK`.** |
| `src/gfx/sdf.ts`, `people.ts` | The sculpting tool, and the crowd. |
| `src/gfx/env.ts`, `shade.ts` | The watercolour look: painted light and shadow, road, sky, rain, brush dabs, pencil line and paper. |
| `src/gfx/stage.ts` | Puts the scene together and lowers quality on slow devices. |
| `src/audio.ts` | Music and sound effects, all synthesised live. |
| `src/share.ts` | Ghosts, challenge links and the 9:16 share card. |

Add `?q=0`, `?q=1` or `?q=2` to the URL to force low, medium or high quality.

Scores live in the player's browser and in the link itself. There is no server, so they can be edited: fine for dares between friends, not for prizes or a public leaderboard.
