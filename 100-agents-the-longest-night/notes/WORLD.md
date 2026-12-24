# The world: who stands where, and the rules (owner: world + light)

- **Positions**: only `src/world/layout.js`. Never hardcode. `KEEP_CLEAR` + `inClear(x, z)` keep graves and trees out of landmarks.
- **Landmarks** (so you never lose your bearings in a round arena): N tree + cathedral, W great bell + wrecked sleigh,
  S hearth gate, E toy soldier. Moon: behind-left of the boss. Tree star = middle of the rose window from the entrance.
- **Look**: `src/world/lib.js`: `snowy()` = weathered material with snow on every upward face. All of them share one shader.
- **Light**: `src/world/lighting.js` = `G.lights`. One moon (the only live shadow), one sky fill, one weak neutral fill from the camera's left
  (blue light alone turns his red coat black), six point lights made once at load. Borrow one: `G.lights.borrow('name')` / `release('name')`.
- **Shadows**: things that never move: `userData.staticShadow = true`, NOT castShadow. Their long moon shadows are drawn once into one ground
  texture (`G.lights.bakeShadows()` again when a column has fallen; at dawn it is baked for the sun). Things that move: `castShadow = true`.
- **Values** (measured on the final picture): open snow 38-50 % brightness, snow in shadow 14-20, coat 18-30, knight's back 10-15,
  facade 12-18, phase 2 snow hue ~225 deg away from the fire. Phase 1 is locked: before/after picture for any change.
- **Pictures**: `notes/world/tour.mjs` (many views from one page load), `notes/world/view.mjs` (one view).
- **Checks**: `notes/world/lightpops.mjs` (every frame of a fight in node: does a light jump or blink without a reason?), `notes/world/glitch.py FILM.mp4`
  (single-frame glitches in a film).
