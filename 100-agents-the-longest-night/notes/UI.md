# UI map and rules (S77)
Everything at 1920x1080 design pixels; write sizes as calc(var(--u) * N). Base: src/ui/ui.js (layer, el, css, openMenu, fade, onScale).

| what | where | who |
|---|---|---|
| health (candle), stamina | top left, x64-690 y40-130 | 77 hud |
| cocoa flask + key | bottom left, x64-230 y870-1030 | 77 hud |
| tutorial prompt, one at a time | bottom left ABOVE the flask, x64-640 y770-850, left-aligned | 86 |
| boss name + bar + stance | bottom centre, x420-1500 y945-1045 (name sits over the left end, damage number over the right end) | 77 hud |
| his spoken line | centred, y870-925, max 900 wide, italic, no box | 83 subs |
| THE LIST | right, x1500-1880 y60-560: slides in while the quill writes, holds ~3 s, rolls up | 82 |
| coach line (practice) | top centre, y64-110 | 86 |
| practice panel | left, x64-430 y200-640 | 86 |
| middle 1000x640 | the fight. Only the lock-on mark. | - |

A spoken line and a list entry never start together: the line waits for the quill.
HUD is visible only in state 'fight'. Cinematics, death and victory own the whole screen.
Fonts: boss name, labels, menu rows = small caps (--font-caps). Sentences = --font-text. Numbers = --font-small. Big words = --font-display, mixed case. List = quill.
Red only for him. Player = candle gold, stamina = frost.
Menus: openMenu(); input.js switches modes by G.state, never call setMode yourself. The menu opened last gets the input.

HUD, final state (src/ui/hud.js, ui.css):
- Lock mark: nine small lights = G.combat.deflectChain (one per blow turned aside in a row, the tune starts again after the ninth). He hits you or breaks your guard: the lit ones turn ember orange and fall, .14 s after the hit (class `lost`), together with the broken note.
- Mark turns gold with a closing ring while a counter window is open or he is on one knee; the attack key appears under it when the great blow would reach.
- Phase 2: his name is bright parchment with a dark halo and a soft dark bed lies under his bar, because names burn in the ground there. Never orange on orange.
- Text and HUD size 80-130 % (settings): checked at 1920x1080, 1366x650, 1280x720, 2560x1080. Nothing touches.
- Test pages: notes/s77/hud.html (?hit=1 ?p=1 ?glow=1 ?down=1 ?streak=9&lose=1 ?big=1.3), in the real fight: notes/s77/cues.mjs (MOMENTS_OUT = folder for the pictures).
