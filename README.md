# Neon Overdrive: Midnight City

An open-world 3D driving and action game that runs in the browser. Built with plain JavaScript and WebGL2,
with no game engine and no third-party libraries in the game itself.

**[Play it here](https://neon-overdrive.yoovanshubajaj.workers.dev)** (computer, tablet or phone; landscape is best on phones)

![Night streets](screenshots/night_realistic.jpg)

## Why this project
To see how far a browser game can go in graphics and 3D using only the web platform.

## The game
You start in Midnight City with $500 and one phone number. Follow the yellow line to the next job, earn money,
avoid the police, or simply drive around.

- A story of 24 missions in five chapters
- An open city with 12 districts and 20+ vehicle types
- Street races, speed traps, stunt jumps, drift zones and collectibles
- Police and army response that escalates with your wanted level
- Garage upgrades, ranks, daily challenges, achievements and a photo mode

## What is inside
- **Rendering:** a custom WebGL2 renderer with a chase camera, a day and night cycle, weather, reflections, shadows
  and selectable quality levels
- **Models:** people and vehicles generated in code and animated by moving their joints
- **Driving physics:** grip-limited handling with weight transfer, drifting and breakable street objects
- **AI:** traffic, pedestrians, rival racers and police pursuit
- **Audio:** engines, weapons, weather and radio synthesised live with the Web Audio API, with no sample files
- **Input:** keyboard and mouse, touch controls with an editable layout, and game controllers

![Daytime streets](screenshots/day_streets.jpg)

## Controls
| Key | Action |
|---|---|
| W A S D / arrows | Drive or walk |
| Mouse | Look and aim (click the game first) |
| E | Enter or leave a vehicle |
| Space | Handbrake drift / dash |
| Shift | Nitrous / sprint |
| M / Tab | Map / job log |
| Esc | Pause and all controls |

On phones and tablets, on-screen controls appear automatically.

## Run it locally
Open `index.html` in a browser that supports WebGL2.

To rebuild `index.html` after editing the source:

```bash
bash build.sh
```

## Project layout
| Path | Contents |
|---|---|
| `src/` | Source files, joined in order by `build.sh` |
| `index.html` | The built game, in a single file |
| `tests/` | Browser tests written with Playwright |
| `screenshots/` | Captures from the game |
