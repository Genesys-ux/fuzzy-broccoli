---
name: ricksclips-style-shorts
description: Make vertical animated story shorts (1080x1920, 30 fps, ~60 s) in the Ricks Clips style - flat 2D card characters with bean heads inside a lit, painted 3D world - with Remotion + three.js, using a measured 8-step workflow, the exact prompts, and three automatic checks (still-frame meter, smooth-camera test, collision check). Use when the user wants a Ricks Clips style short, a cartoon history/story short with 2D characters in 3D, or asks to measure, build, direct, check or fix such a short.
---

# Ricks Clips style shorts (Remotion + three.js)

You are building a short where every frame is code: the world, the characters, the acting and the camera.
The look: flat 2D card characters (bean heads, ink outline, white luminous faces with a fixed shine) inside a
painted 3D world with real warm lights, violet shadows, fog by distance and dust in the light.

**The one idea that makes it work:** every mistake becomes a check that runs before a human sees the video.
A passing number is NOT an approval: always look at the frames next to the reference at the same size.

## What is in this folder
| Path | What |
|---|---|
| `PROMPTS.md` | The exact prompts for every step, and the correction prompts. Read it with the user at the start. |
| `reference/STYLE_NUMBERS.md` | Measured targets: colour, light, framing, acting timing, camera. Use these numbers, not taste. |
| `reference/GATE.md` | The single gate: 27 rows a shot must pass before anyone sees it. |
| `templates/` | `ONE_SHEET.md` (the shot table), `NOTES.md` (numbered list of every note), `DIRECTION.md` (how to write a gag). |
| `starter/` | Working Remotion + three.js project: card puppet (`puppet.ts`), the rum ship deck built once (`world.ts`, `assets/deck.glb`), timing helpers (`anim.ts`), a 4 s hook (`direction.ts`, `Shot.tsx`). |
| `checks/still_frame.py` | Still-frame meter: how much the picture changes every 0.5 s, against the reference. |
| `checks/smooth_camera.py` | Smooth-camera test: one bell per move, no shakes, no sudden zooms, never dead. |
| `starter/checks/collisions.ts` | Collision check on every frame without rendering (props, hands, bodies). |
| `blender/` | Blender (pro) route: `build_shot.py` rebuilds the same shot from `direction.json` and renders it in Cycles, headless. |

Setup: Node 18+, `cd starter && npm install`, preview with `npx remotion studio`, render with
`npx remotion render Hook out/hook.mp4`. Checks need Python 3 with `numpy opencv-python` and ffmpeg on PATH.

## The workflow (8 steps). Do them in order; never skip the checks.

### 1. Measure who you copy
- Ask the user for 10-30 reference shorts on disk (they download them; never stream-watch).
- Extract FULL frames (not crops) for every kind of shot the story needs: close faces, the main room, night, trees, crowds.
- Measure brightness, colour and shadow darkness (`reference/STYLE_NUMBERS.md` has the method and our numbers).
- Run `python checks/still_frame.py ref <folder>` once to get the motion thresholds from their hooks.
- From now on every frame you make is judged NEXT TO THEIRS at the same size. If it does not hold up there, the user never sees it.
- Copy HOW they do things (counts, light, timing), never their characters, scripts, shots or gags.
- Example of measuring saving work: a "royal court of 40 servants" is, in the reference, 3 characters and one uniform copied. Build one and copy it.

### 2. One sheet per short
- Turn the script into ONE table (`templates/ONE_SHEET.md`): every shot, what we see, and the WORD each gag lands on.
- Anchor gags to words, not seconds: when the final voice arrives, only the word-timing file changes and every gag slides to its word.
- Fit the script to the user's natural voice speed; do not speed the voice up more than 2-3 %.
- Keep `NOTES.md`: a numbered list of EVERY note the user gives. Every frame is checked against all of it before the user sees it. Add each new note the moment it is given.
- Split the roles if you can: one Claude writes direction and reviews; another builds. The reviewer gets only the render and the reference frame, never the builder's excuses.

### 3. Build the world once
- Nobody models by hand: every pillar, lamp and tile is a small function (`starter/src/world.ts`). The next video reuses every piece.
- Colour first: neutral tone mapping (ACES greys painted colours) and no single tint over the whole scene (our rum short's version one had both).
- Light is the hard part. Lamps must be REAL lights: each one throws a warm pool and a real shadow. Shadows lean violet, never grey or blue-black.
- When it looks flat, do not ask for tweaks. Ask: "what do they do that we don't?" and measure it.
- One shared finishing pass: fog only by distance, dust floating in the light, painted textures with 3-5 tones, worn edges, dirt in corners. Nothing flat, nothing plastic.
- Key story objects are checked against real photos. If it does not match the photo, it does not go in.
- Closed sets: no wall ever ends inside the camera's path.

### 4. Characters that feel 3D
- Cards: the head ALWAYS faces the camera; the body only turns like a door (`starter/src/puppet.ts`).
- Clothes are drawn wrapped around a cylinder, so a turn slides the pattern around (volume without 3D).
- The face's shadow side comes from the real scene lights and moves as the character passes a lamp.
- Every character has the fixed shine on head, hair and clothes, in every frame.
- Faces swap in 1 frame and hold; never in-between a face. Copies need variety: same uniform, different faces; two neighbours are never identical.
- When movement looks wrong, check the POSES first (e.g. left and right swapped in a sitting pose) before tuning motion.

### 5. Acting and camera
- Every gesture and every body turn needs a reason in the scene (looking at the sword). No reason, it is out.
- Fast action: anticipation 4-6 f, action 1-2 f, overshoot, settle 6-10 f, then something wobbles or reacts.
- Others react 6-9 frames later (chain reaction). At least two characters change pose every second; nobody is a statue, nobody trembles.
- The hook: frame 0 is already mid-action and readable at phone size; ONE protagonist doing a physical action in cycles; he looks at the lens.
- Camera: one smooth bell per move (ease in, one peak, ease out), from wide to close, reveal the consequence on the key word. Never a shake. At most a 1-frame accent (+2 % zoom) on a real impact.
- Write the direction of each gag before building it (`templates/DIRECTION.md`).

### 6. Turn every mistake into a check
Run all three before showing anything:
```
npx tsx checks/collisions.ts                    (in starter/)  -> NO COLLISIONS
python checks/smooth_camera.py out/shot.mp4                    -> PASS
python checks/still_frame.py out/shot.mp4                           -> FAILS 0
```
- **Never satisfy a number with fake motion.** If `still_frame` is low, add ACTING (a bigger physical action of the protagonist, reactions), never camera shakes or sudden zooms; `smooth_camera` will fail you if you try.
- Hand Claude what makes the number, not the number: "their camera never shakes; every move speeds up, peaks once and slows down".
- Every new mistake the user finds becomes a new rule in `NOTES.md` and, if it can be measured, a new check. Examples: hands never change colour; orange + blue light both weak in green make purple walls, so push them to yellow and cyan; a prop went through another prop, so every shot runs the collision check.

### 7. Sound and colour
- Every sound effect is pinned to a frame, about 3 per second. One free music track, ~20 LU under the voice. Word-by-word captions, always on.
- Colour: high contrast, saturation up (~x1.3), warm, shadows without blue. Measure one graded frame the user likes and save it as a LUT that every next short starts with.

### 8. The result and the gate
- Before showing anything, fill `reference/GATE.md` for the shot with evidence in every row, and LOOK at a strip of the motion (one frame every 0.5 s) next to the reference. One failed row = not shown.
- Say what still loses to the reference, honestly, and make it the first note for the next short. At some point, deliver.

## Starter exercise (do this first with a new user)
Render the starter hook (`npx remotion render Hook out/hook.mp4 --scale=0.5`) and run the three checks.
Collisions and camera pass. `still_frame` shows `<MED` in the first 3 s: the hook is calmer than the reference.
Fix it the right way (bigger chewing cycle, the swordsman's laugh, the captain's reaction earlier), never with shakes,
until all three pass. That loop - check, find the real cause, fix, re-check - is the whole method.

## Blender (pro) route
Same direction file, rendered by Blender in the background (the user never opens Blender). Real bounced light, soft
shadows, glossy lacquer and a polished floor, at the same camera and timing as the three.js render.
1. `cd starter && npm run export-direction` (bakes `direction.ts` to `blender/direction.json` + `blender/tex/`).
2. Test frames: `blender -b -P blender/build_shot.py -- --frames 1,41,110 --res 540x960 --out out/blender/`;
   put them next to the three.js frames and the reference; tune light with `--look` only if needed.
3. Whole shot at 540x960 (`--frames 1-120`), run `smooth_camera.py` and `still_frame.py` on `out/blender/hook_blender.mp4`,
   then the final at `--res 1080x1920`. Measured: ~0.6-1 s/frame at 540x960, ~2.5 s/frame at 1080x1920 (RTX 3060 Ti).
Details and options: `blender/README.md`. Needs Blender 5.0+.

## Rules that never change
- 1080x1920, 30 fps. Full figures at 25-50 % of the frame height in story shots; dialogue figure 34-44 % of the height.
- Faces to camera; nobody cut off or covered; keep the caption zone clear.
- Something new to look at every 1-1.5 s. Every key action lands within ±2 frames of its word.
- Nothing floats or goes through anything; feet planted; hands that hold things actually hold them.
- Deterministic frames: never `Math.random()` (use `hash()`), everything a function of the frame.
- Show the user progress as small contact sheets (~800 px) with the failures named, not only the final video.
