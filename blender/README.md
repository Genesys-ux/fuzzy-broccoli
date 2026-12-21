# Blender (pro) route

Same direction file, but Claude builds the shot in Blender and renders it with Cycles: real bounced light,
soft shadows, glossy lacquer, a polished floor that reflects the lamps, depth haze and bloom.
You never touch Blender. It runs in the background (`-b`), no window opens.

## How it works
1. `starter/src/direction.ts` stays the single source of the shot: camera, timing, poses, face swaps.
2. `cd starter && npm run export-direction` runs that direction in Node and bakes it to
   `blender/direction.json` (every mesh, material, light, and per frame the camera and every cast part)
   plus `blender/tex/*.png` (the very same faces, robes and painted walls the three.js canvases draw).
3. `blender/build_shot.py` rebuilds the ship deck (`starter/assets/deck.glb`) and the two card puppets from that file and renders:
   - card puppets: the face card billboards to the camera, the half-cylinder body turns like a door
     (the robe pattern slides), ink outline by inverted hull, faces swap in one frame;
   - the face card is self-lit like the reference and shaded through a dome-bent normal, so the shadow side follows the lamps;
   - lights: the two lantern point lights (warm pools, crisp shadows), a soft key spot (kept out of the floor's
     reflection), a warm sky and a cool neutral fill (no purple cast); Cycles adds the bounce;
   - materials: painted textures with relief, a calmer polished floor, bright steel blade with a glowing edge,
     a soft contact shadow under every puppet's feet;
   - compositor: warm depth haze (mist pass), painted contact darkening (AO pass), fog glow on the lanterns and the blade,
     saturation, soft blur and darkening only toward the frame edges;
   - recipe: Cycles GPU (OptiX/CUDA/HIP/Metal, CPU fallback), 20 spp adaptive, OIDN denoise on the GPU,
     persistent data, no motion blur.

Change `direction.ts`, run `npm run export-direction` again, and both renderers follow.

## Run it
Blender 5.0+ (tested on 5.2.3 LTS). From the skill folder:
```
blender -b -P blender/build_shot.py -- --frames 1-120 --res 540x960 --out out/blender/
blender -b -P blender/build_shot.py -- --frames 41 --res 1080x1920 --out out/blender_1080/
```
Options: `--frames 1-120 | 41 | 1,41,110` (1-based), `--res WxH`, `--out DIR`, `--spp 20`,
`--save shot.blend` (keep the built scene to open later), `--volume` (thin light haze, ~1.7x slower, off by default),
`--look lamp=4.5,key=4,sky=0.25,face=2.4,...` (light and grade multipliers, see `LOOK` at the top of the script), `--cpu`.
A full range also writes `DIR/hook_blender.mp4` (needs ffmpeg on PATH). Times go to `DIR/timing_*.json`.

Then run the same checks as the three.js route:
```
python checks/smooth_camera.py out/blender/hook_blender.mp4
python checks/still_frame.py out/blender/hook_blender.mp4
```

## What Claude does
Tell Claude "render this shot in Blender". It exports the direction, runs `build_shot.py` at 540x960 on a few frames
(`--frames 1,41,110`), puts them next to the three.js frames and the reference at the same size, tunes `--look` if
the light is off, renders the whole shot, runs the two checks, and only then renders the final at 1080x1920.

## Measured render times (RTX 3060 Ti 8 GB, OptiX, 20 spp, 130 objects)
| Resolution | s/frame (steady) | 120-frame hook |
|---|---|---|
| 540x960 | 0.6-1.0 s | 76-122 s |
| 1080x1920 | 2.5 s | ~5 min (estimated from 2 frames) |
The first frame takes 1-3 s more (scene build and kernel load); persistent data keeps the scene between frames.
With `--volume` 540x960 goes up by about 1.7x (the mist haze is free, use it first).
