# Cookie Run Club

A first-person night run through Kuala Lumpur, in the browser. Dodge buses, jump barriers, slide under signboards, and fill the bar to go on a Sugar Rush and smash through everything.

```bash
npm install
npm run dev      # play at http://localhost:5173
npm test         # game rules, including that every route can be finished
npm run build    # static site in dist/, deployed by Netlify
```

**Controls:** arrows or WASD, or swipe. `Esc` pauses, `M` mutes, `R` restarts after a crash.

## How it fits together

| Path | What it does |
| --- | --- |
| `src/sim/` | The rules. No graphics, fixed 120 Hz steps, fully decided by a seed, so the same link gives everyone the same street. |
| `src/gfx/atlas.ts` | Paints every texture at boot. There are no image files. |
| `src/gfx/city.ts` | Districts, buildings, landmarks. **Tune moods in `DISTRICTS`.** |
| `src/gfx/props.ts` | Vehicles, obstacles, cookies, power-ups. |
| `src/gfx/env.ts`, `shade.ts` | Wet road, sky, rain, street lighting, final lens effects. |
| `src/gfx/stage.ts` | Puts the scene together and lowers quality on slow devices. |
| `src/audio.ts` | Music and sound effects, all synthesised live. |
| `src/share.ts` | Challenge links and the 9:16 share card. |

Add `?q=0`, `?q=1` or `?q=2` to the URL to force low, medium or high quality.

Scores live in the player's browser and in the link itself. There is no server, so they can be edited: fine for dares between friends, not for prizes or a public leaderboard.
