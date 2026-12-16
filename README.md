# Agent Hopper’s Python Run

A 3D night-time racing game set in the Florida Everglades, built for **Rewyld** (rewyld.ai) to show how HPRS Smart Decoy Bunny systems find invasive Burmese pythons.

Place 10 HPRS systems on the python predictor map, drones drop them off, and then you race a truck or airboat to each AI-confirmed python before it gets away. Grab it on green, get bit on red, pith it and move on. Learn more at [rewyld.ai](https://www.rewyld.ai).

## Play

Open `index.html` through any static web server (it uses ES modules, so it won't run straight from a double-clicked file):

```
python3 -m http.server 8000
# then visit http://localhost:8000
```

With GitHub Pages turned on for this repository (Settings → Pages → Deploy from branch → `main` / root), the game is playable at `https://<user>.github.io/midnight-python-run/`.

## Controls

- **Phone:** tap D or R, hold the green GO stick to drive (push it left/right to steer), BRAKE to slow down, "Switch to airboat" any time.
- **Keyboard:** ↑ GO, ↓ or Space brake, ← → steer, Q/Z switch D and R, E switch vehicles, P pause.

## Tech

Plain HTML + JavaScript, Three.js r149 (bundled), no build step.

© Silver Palm Capital / Rewyld, LLC. All rights reserved. Artwork, logos and characters are proprietary.
