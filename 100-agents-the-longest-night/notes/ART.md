# ART BIBLE: THE LONGEST NIGHT  (owner: S95, art critic)

One sentence: **a moonlit blue world, small islands of candle gold, and one enormous red thing that wants you.**
If a choice is not covered here, pick what makes Santa easier to read at a glance.
All colours are sRGB hex. In three.js use `new THREE.Color(0x...)` (it converts to linear itself).

## 1. The three-colour rule
| colour | who may use it | hex |
|---|---|---|
| MOON BLUE | sky, snow, shadow, stone, ice, fog, moonlight | see below |
| CANDLE GOLD | candles, windows, player's lantern, perfect-deflect sparks, UI gold | `#FFB45A` light, `#FFD9A0` flame core, `#C8923E` metal/UI |
| SANTA RED | Santa's coat, his crozier's stripes, blood, "you can't block this" | `#9E1420` coat lit, `#5A0A12` coat shadow, `#FF2A18` danger glow |

Nothing else in the world is saturated red. Candy-cane columns, ribbons, gifts, banners: use DRIED red `#4A1C1E` / `#5B2A28`, frosted over.
Green: only near-black fir `#0E1F1A`. No bright green, purple, pink or cyan anywhere. Phase 2 adds EMBER `#FF6A1E` (inside him) and SOOT `#15110F`.

## 2. Values (this decides whether it looks expensive)
Think in screen brightness after tone mapping, 0-100:
- sky at the horizon 22-30, zenith 8-12, moon 95
- open snow in moonlight **38-50** (never above 60), snow in shadow 14-20
- Santa's coat 18-30, his fur trim and beard **60-75** (the brightest thing that isn't a light: it draws his arms, hem and face)
- player 8-18 with a bright rim, plus the lantern
- far silhouettes (mountains, forest, facade) 12-25, each layer further away = lighter and bluer
- no pure black (floor `#05070D`), no pure white except flame cores and the moon

So: dark figures on mid-grey snow in front of dark-to-mid blue. Squint at your screenshot: Santa and player must still be there.

## 3. Light
- KEY moon: directional, `#A9C1FF`, intensity ~2.2, direction (-0.45, 0.60, -0.66) as in S39's layout: from BEHIND the cathedral and slightly left, so characters get rim light and throw long shadows toward the camera. Only this light casts shadows (one 2048 map, tight around the fight, radius ~14 m around the midpoint of player and boss).
- FILL hemisphere: sky `#3A5690`, ground `#1B2438`, ~0.55.
- RIM: put a fresnel rim in the character materials (`#BFD2FF`, power 3, ~0.6) so both always separate from the background, from every camera angle.
- WARM: at most 6 point lights in the whole scene, no shadows, `#FFB45A`, distance 9-14, decay 2, soft flicker of +-8 % (two sines + noise, never a strobe). Everything else that glows is emissive + a fake additive glow card / light pool decal on the snow.
- Player's lantern: point light `#FFA94D`, distance 7. It warms the snow around you: that is "you" on the screen.
- FOG: exists ONCE, in the materials: S46's src/world/heightfog.js (automatic for every material with fog:true; additive things set fog:false). No fog in post, no second scene.fog. Colour `#1C2C4E` = horizon colour, always; the facade at 60 m keeps ~55 % of its contrast, mountains ~20 %. Mist at ankle height stays thin.
- TONE MAPPING: only in S5's last pass; everybody outputs linear HDR. BLOOM: threshold 1.0 in HDR (only emissive things bloom), strength ~0.35, radius 0.6. Emissive flame = colour x 4 to 8.
- GRADE: shadows pushed to blue `#0B1530`, highlights slightly warm, vignette 0.25, fine grain 0.03. No chromatic aberration in normal play (only on heavy hits).

## 4. Materials (albedo / roughness / metalness)
| what | albedo | rough | metal | must have |
|---|---|---|---|---|
| snow | `#A9B8D0` | 0.85 | 0 | soft drifts, fine grain normal, sparse glints, blue shadows |
| packed/dirty snow | `#7D8CA6` | 0.75 | 0 | where feet and fights go |
| ice | `#5E7C9C` | 0.12 | 0 | cracks, white scratches |
| old stone | `#4B5468` | 0.9 | 0 | big blotches, edge wear lighter, snow on every top face |
| dark wood | `#2E2622` | 0.8 | 0 | grain along the length |
| iron | `#3A3E48` | 0.45 | 0.9 | scratched lighter edges, frost |
| old gold / brass | `#B5853A` | 0.38 | 1 | dark in the cracks |
| coat velvet/wool | `#9E1420` | 0.92 | 0 | sheen/fresnel `#D8404A` at the edges, darker folds, snow and soot at the hem |
| fur | `#D9D6CC` | 1 | 0 | broken silhouette (shell/cards/tufts), never a smooth tube |
| beard | `#CFCBC0` -> `#8E8A84` at the roots | 0.8 | 0 | strands and clumps, frost at the tips |
| skin | `#B98068`, nose/cheeks `#A8483C` | 0.55 | 0 | deep wrinkles, dark eye sockets |
| boots/belt leather | `#1D1714` | 0.5 | 0 | worn edges |
| player cloth | `#262C3B` | 0.9 | 0 | frayed edge, dull; cape lining `#3A2F2A` |
| player steel | `#6D7687` | 0.35 | 0.95 | nicks, one bright edge on the blade |
| candle wax | `#E8D3A8` | 0.6 | 0 | emissive glow near the flame |

Every surface needs three scales: a big value change (1-3 m), a middle detail (10-30 cm, in the normal), a fine roughness change. One flat colour = unfinished.

## 5. Scale and shape
- Player 1.8 m. Santa **4.3 m** to the crown of the head, hat tip ~5 m, ~2.4 m wide at the hem. Crozier ~4.6 m. Sack ~1.8 m across. Door of the facade 9 m, tree 26 m, facade 40 m+.
- SANTA = a huge triangle: narrow head sunk between massive rounded shoulders, bell-shaped coat, giant mitten hands, tiny eyes in dark sockets (two small lights `#FFE2A8`; phase 2 `#FF6A1E`). Small head + big hands = giant. No jolly toy face, no plastic: a tired, holy, terrible old man.
- PLAYER = a thin vertical stroke: pointed hood, long torn cape to one side, blade as a bright line, lantern at the hip.
- WORLD = verticals: gothic spires, candles, bare trees. All lines lead up and to him. The round candle halo of the tree sits behind him at the start.
- Nothing floats, nothing is perfectly straight, nothing is repeated without turning, scaling and sinking it a bit. Snow lies on every upward face and gathers at every foot.
- No raw boxes/cylinders: bevel (RoundedBox / lathe with a chamfer) and break the edge with noise.

## 6. FX language (same everywhere: it's how the player reads the fight)
- can be deflected: short GOLD glint on the weapon `#FFD27A`
- can't be deflected, dodge it: RED glint `#FF2A18` + low bell
- ground will be hit: thin glowing cracks / shadow on the snow growing to full size exactly at the hit, never a flat UI circle
- perfect deflect: white-gold star + sparks that fall and hiss in the snow
- hit on Santa: dark blood `#5E0A10` + coat fluff and snow dust, never a red cloud
- phase 2 fire: core `#FFE3B0`, body `#FF7A22`, smoke `#1A1412`; embers fly up, snow falls down
- snow dust: `#C9D6EE`, soft, alpha <= 0.35, gone within 0.8 s: it must not hide the next attack

## 7. UI
Parchment `#D8C7A0`, ink `#1A1410`, gold `#C8923E`, blood `#8C1A1C`. Fonts = S84's CSS variables (--f-display blackletter only in Mixed Case and >= 32 px, --f-caps for labels, --f-text for sentences, --f-hand for the list). Thin lines, lots of empty space, no rounded web buttons, no blue links, no emoji. HUD small and quiet at the edges; the middle of the screen belongs to the fight.

## 8. How I review
I look at every picture in `team shots` and write to the owner directly with what to change and by how much. Good `--note` texts help me ("boss, close, new fur"). For a review of something specific: `team say @95 "look at <file>"`.
