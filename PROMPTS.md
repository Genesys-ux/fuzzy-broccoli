# Prompts (copy, paste, change the parts in [brackets])

Start every session with:
> Use the ricksclips-style-shorts skill. Read SKILL.md, PROMPTS.md, reference/STYLE_NUMBERS.md and reference/GATE.md first. My story is: [one paragraph].

## Step 1 - Measure them
> I put [N] reference shorts in [folder]. Pull full frames, not crops, for every kind of shot my story needs: faces up close, [the main location], night, trees, a crowd. Measure how bright, how colourful and how dark the shadows are, and compare with reference/STYLE_NUMBERS.md. Then run checks/still_frame.py ref on the folder.

> From now on, judge every frame we make right next to the matching reference frame, at the same size. If it doesn't hold up there, don't show it to me.

> Before you build [a crowd / a court / a market], check how many characters the references really use and how they repeat them.

## Step 2 - One sheet per short
> Turn the script into one table (templates/ONE_SHEET.md): every shot, what we see, and the word every gag lands on. Anchor gags to words, not seconds.

> Fit the script to my voice, not the other way around. My voice reads at [N] words per minute; cut words until it fits [60] seconds without speeding it up more than 3 %.

> Start NOTES.md: a numbered list of every note I give. Check every frame against the whole list before you show me anything.

## Step 3 - Build the world once
> Build [the location] as small reusable functions (like starter/src/world.ts): floor, walls, columns, lamps, props. Closed set: no wall ends inside the camera path. Painted textures with 3-5 tones, worn edges, dirt in the corners.

> The light looks flat. Don't tweak it. Compare with the reference frame and tell me what they are doing that we aren't, with numbers, then do that.

> If colours look grey or everything has one tint: use neutral tone mapping (not ACES, which greys painted colours), a clean warm-white sun and fill, and no single colour preset over the whole scene. Measure again against the reference.

> Make every lamp a real light that throws a warm pool and a real shadow. Shadows lean violet, never grey.

> Add one finishing pass every set uses: fog only by distance and dust floating in the light.

> Check [the key object] against real photos. If it doesn't match, it doesn't go in.

## Step 4 - Characters
> Make the characters as cards like starter/src/puppet.ts: the head always faces the camera, the body turns like a door, the clothes are drawn wrapped around a cylinder so the pattern slides when they turn, the face shadow follows the real lights, and the fixed shine is on every character in every frame.

> The [servants] all have the same face. Same uniform, [8] different faces. Two neighbours are never identical.

> The movement of [character] looks wrong. Before touching the motion, check the poses: is anything swapped, crossed or bent backwards?

## Step 5 - Acting and camera
> Write the direction for this gag before building it (templates/DIRECTION.md): who does what, frame by frame, with anticipation, action, overshoot and settle, and who reacts how many frames later.

> Rule: no turning the body just because it looks 3D. Every turn needs a reason in the scene. No reason, it's out.

> The hook: frame 0 already mid-action, one protagonist doing a physical action in cycles, he looks at the lens. The camera makes one smooth push from wide to close and reveals [what is at stake] on the word "[word]".

## Step 6 - Checks (and the cheat to watch for)
> Run checks/still_frame.py, checks/smooth_camera.py and starter/checks/collisions.ts on [shot]. Show me the numbers and a strip with one frame every 0.5 s next to the reference.

> still_frame is low. Don't add camera shakes or zooms. Their camera never shakes: every move speeds up, peaks once and slows down. Get the motion from the acting: a bigger physical action of the protagonist and reactions of the others.

> [Describe the mistake]. Fix it, then turn it into a rule in NOTES.md and, if it can be measured, into a check that runs on every shot.

Correction prompts that solved real problems:
> When [character] points, his hand turns white. Find why (a white shape stuck on a dark hand?) and add the rule: hands never change colour.

> The room came out purple. Orange lamps plus a blue fill, both weak in green, add up to purple. Push them toward yellow and cyan and measure the wall colour again.

> [Prop] goes through [other prop] at frame [N]. Fix it and run the collision check on every shot from now on.

## Step 7 - Sound and colour
> Pin every sound effect to a frame, about 3 per second. One free music track, about 20 LU under the voice. Word-by-word captions, always on.

> I graded this frame myself and I like mine better. Measure my edit (contrast, saturation, warmth, shadow colour) and save it as a LUT every next short starts with.

## Step 8 - Gate
> Fill reference/GATE.md for [shot] with evidence in every row. Look at the motion strip yourself. If one row fails, fix it before showing me. Then tell me honestly where the reference still wins.
