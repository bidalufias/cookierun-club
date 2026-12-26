# Runner, back view

A realistic running loop seen from behind: one full stride (left and right step) in 24 frames, on a transparent background.

| File | What it is |
| --- | --- |
| `runner-back.webp` | Sprite sheet, 6 × 4 cells of 512 × 1024 px. Use this one in a page or game. |
| `runner-back.png` | The same sheet, lossless. |
| `runner-back-shadow.webp` | Matching ground shadow, 6 × 4 cells of 512 × 512 px. Draw it at twice its size, centred on the runner cell, underneath. |
| `runner-back.json` | Frame size, count, speed and anchor. |
| `preview.mp4` | The loop on a running track. |

Frames run left to right, then down. Play them at 32 fps for a natural 0.75 s stride. The anchor is the point on the ground under the runner, as a fraction of the cell. At the original scale the ground passes at 3.1 m/s.

## Credits

- Body, skin, hair base, clothes and shoes: [MakeHuman](https://static.makehumancommunity.org/) assets, CC0. Rendered with Blender Cycles.
- Sky light and preview grass: [Poly Haven](https://polyhaven.com), CC0.
- Motion: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. It is free to use, including in commercial products, but the motion data itself may not be resold.
