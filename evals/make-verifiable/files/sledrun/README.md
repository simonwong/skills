# sledrun

A sledding game for the terminal. Ride 3 km from the summit to the village.

```bash
npm start            # ride as Clawd
npm start -- yeti    # or yeti, robin
```

## Keys

| Key | Action |
| --- | --- |
| ← → | change lane |
| ↑ (hold) | boost |
| space | trick, while in the air |
| v | switch camera |
| p | pause, then r to restart or p to resume |
| q | quit |

## Course

| Zone | From | Notes |
| --- | --- | --- |
| Sunny Summit | 0 m | few rocks |
| Ice Cave | 1000 m | more rocks |
| Aurora Village | 2000 m | most rocks, big ramps |

Hitting a rock ends the run. Ramps (`^`, big ramps `A`) put you in the air; press space before you land to score a trick.

## Riders

| Rider | Top speed | Boost | Shield |
| --- | --- | --- | --- |
| Clawd | 28 m/s | x1.7 | 0.5 s |
| Yeti | 34 m/s | x1.6 | 0.5 s |
| Robin | 22 m/s | x1.3 | none |

## Rules

- Points are metres travelled times the combo multiplier.
- A trick adds 1 to the combo, 2 on a big ramp. Landing without a trick resets it to x1. The combo multiplier never goes above x10.
- Starting a boost gives the rider's shield: rocks do not count while it lasts. Nobody can finish the course by holding boost alone. You have to steer.
- Crossing the finish line starts a 3 second celebration, then the score is saved. A finished run always counts toward the rider's best score.
- The pause menu shows the camera currently in use.

Best scores are kept in `data/save.json`.
