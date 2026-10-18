# DOWNRIVER — prototype validation

## Art & mechanics overhaul (2026-10-18)
Verified in the dev build at 1280×800 with deterministic sim-stepping plus
screenshots at day / dawn low-water / golden hour / night / rain.
- [x] Render pipeline: HDR multisampled target → GTAO → bloom → ACES →
      warm split-tone grade + feathered vignette. Quality tiers Low / Medium /
      High (pause → Settings), persisted per browser. ~8.7 ms/frame on High,
      ~1,500 draw calls across shadow + main + AO passes (was 2,341 before baking)
- [x] Canyon walls rebuilt as sculpted terraced meshes (benches, buttresses,
      rolled rims) with a shared world-space strata shader: bedded sediment
      palette, cross-bedding lines, desert-varnish streaks, vertical joints,
      lichen, dusty ledge tops, wet waterline that follows the dawn water level.
      The build band keeps one box per cell (carving still removes exactly one)
      and blends into the sculpted face above it
- [x] Bug found + fixed: strata palette was written as linear values into an
      sRGB-tagged texture (double gamma → crushed crimson walls)
- [x] River: custom shader — deep/shallow depth colour, downstream flow noise,
      lace foam at walls and banks, foam streaks, fresnel sky tint, sun glints,
      rain pocks, moonlit night tint
- [x] Shores are shaped sand spits (meadow/dust/wet-sand vertex paint) instead
      of slabs; rocky ledges; shingle bars with pebble scatter; columnar-basalt
      fin (hex prisms per cell); talus boulders at the far wall's foot
- [x] Flora: cottonwoods with bent trunks, limbs and three canopy tiers (~1/3
      autumn gold); bushes; instanced wind-blown grass meadows; wildflower
      clusters; rim junipers; hanging gardens (seeps) on the far wall; light
      shafts; rebuilt clouds; sky dome with sun disc, horizon haze, star band
- [x] Explorer remodelled: rounded forms, vest, belt buckle, red scarf that
      trails with speed, straw hat with accent band, real face (eyes with
      glints, blush, nose), boots, pack with bedroll + pot; pickaxe in hand,
      sling appears when aiming
- [x] Snappers and the River Maw rebuilt on one creature kit (ridged shell,
      keel spikes, hooked beak, amber eyes, spiked tail); the Maw keeps a hinged
      jaw + teeth for its beached weak window. Full boss kill re-verified
- [x] Builds re-arted: plank platforms with joists, braces, lashings and iron
      pins; lashed ladders; stairs with stringers and rope rail; torches with
      soft flame sprites (old ones rendered as hard squares); tent + campfire
      (campfires join the shared fire-light pool); workbench; tilled plots;
      petroglyph shrines; crates/barrels/rope coils
- [x] Occluders: line-of-sight blockers go glassy, objects the lens is inside
      fade out entirely (was broken by shared materials; now per-object clones)
- [x] Rain weather: shader rain, overcast sky/fog, wet rock + water, crops grow
      2×, fish bite faster, snappers hunt wider, food drains faster; rainbow
      after daytime storms; weather syncs to co-op peers
- [x] Title screen (crane shot down the canyon, Continue / New Journey with
      confirm / Play with a friend / Settings), pause menu on Esc (layered:
      stash → journal → painting view → pause), settings (graphics, camera
      shake). First-run control labels now start their 16 s timer when the
      title closes
- [x] Bugs found + fixed in testing: sprite raycast crash in the occluder ray
      (no camera set); build grid showing under menus; lens-smudge mote sprites
- [x] Core-verb regression on the new geometry: chop +3, carve +2, platform,
      ladders + climb, fishing +1, basalt tunnel, boss kill — all pass
- [x] `npm run build` passes


## Journal, dawn, goat, bottles round (2026-08-08, sixth pass)
- [x] FIELD JOURNAL (J): 31 entries across materials/wildlife/fieldcraft/
      builds, flavor text, ??? for undiscovered, live count — driven by the
      learned-flags system (+ every item ever held via give()); starting
      supplies count; Esc closes
- [x] Dawn water: river drops to −0.14 over ~8 s at first light; swim
      threshold follows the real water level; three mid-channel dawn bars
      become walkable (dawnOnly colliders) with rich clay/flint; verified
      standing dry at low water and drowned again by midday
- [x] Snappers sleep through the dawn hour (grey eyes, no aggro, doze bob)
- [x] Pottery lite: BERRY JAM (camp craft) + FIREFLY JAR (camp, night-only
      button gating) which widens/warms the pack lantern
- [x] Goat: fed 3 berries via F → tamed, follows along banks, refuses water
      (bleats), grants +1 bonus material on ~25% of harvests within 8 m
- [x] Message bottles: rare drift spawns, click to read (8 authored notes)
      + small material gift; journal entry
- [x] Camera hardening: zero-height window can no longer poison the
      projection matrix (guarded resize + per-frame self-heal) — found when
      the pane collapsed mid-test and every cursor ray went NaN
- [x] `npm run build` passes

## Depth & boss round (2026-08-08, fifth pass)
- [x] Tutorial hints retire after first success (chop/break/pick/carve/basalt/
      fish/driftwood/sow/harvest) — verified "HOLD LMB TO CHOP" → "" after the
      first chop; persisted in the save (G.learned)
- [x] Gravel bars at the waterline with CLAY (dig +2) and FLINT (knap +1)
      forage nodes, wall-clock respawns — verified dig +2 clay
- [x] FLINT EDGE craft (2 flint + 1 wood, 30 s, workbench): chop/break 35%
      faster
- [x] Campfire cooking: GRILLED FISH (1 fish, 20 s, at a camp) — stash craft
      section now shows station per recipe; grilled = 62 food
- [x] Sleep till dawn: F at a camp during night — fade, +25 HP, full stamina,
      −10 food, day increments — verified
- [x] THE RIVER MAW (boss): wakes at z≈286, boss bar HUD, patrol → telegraph
      (ripple line) → lunge (24 dmg + knockback near the impact) → beached
      3 s weak window (mouth hits ×2) → spit volley (marked landing rings,
      12 dmg). 14 HP. Verified full kill from the ledge: 17 stones, phases
      cycled, took 22 dmg, slow-mo death, MAW TOOTH + 3 fish arc home,
      persisted dead, kill broadcast to co-op
- [x] Lunge reach fixed during testing: originally clamped at the waterline
      so ledge/platform fighters were never threatened; now beaches to
      x −11.6 (verified it can hit shore campers)
- [x] `npm run build` passes

## Charters, kill-beat & layout round (2026-08-08, fourth pass)
- [x] Kill beat: snapper deaths trigger ~1/3 s of quarter-speed slow-mo +
      shake, and the fish DROP arcs to the player as a pixel sprite before
      the +1 lands (same arc for fishing catches and plot harvests)
- [x] Charters are BUILT: the sign shows the landing's card while you stand
      on it (✓ REACH · LIGHT · FEED, live-updating); completing all three
      fires a banner, persists, and plants a cream pennant at the landing.
      LIGHT = torch + camp at the landing; FEED = a plot sown or harvested.
      Verified end-to-end incl. the flag and "CHARTERED ✓" sign state
- [x] F is now the context key: nearest of workbench (stash), shrine (read),
      plot (sow / harvest / "still growing") — solves ground-level plots
      being ray-blocked by foreground boulders (root-caused via raycast dump)
- [x] Sling: R throws while aiming (keyboard-only play); R still resets zoom
      when not aiming. Verified 3 R-fires → kill → fish arc
- [x] Aim-mode strafe animation: body squared downstream, legs shuffle
      laterally on the strafe component, sling arm half-raised
- [x] Stairs got a solid stringer (no more see-through silhouette)
- [x] Prop pass: crates, rope coils, banded barrels at every landing + a
      moored raft skeleton at the headwater's edge (raft foreshadowing)
- [x] Layout: vitals under the sign (top-left), controls folded bottom-right
      above CO-OP
- [x] `npm run build` passes

## Combat, fishing & polish round (2026-08-08, third pass)
- [x] Carving REALLY opens the wall now: the build band is one instanced box
      per cell; carving zeroes the cell and reveals a boxed interior. Adjacent
      carves merge into rooms (shared floors/ceilings/side fins drop out;
      phantom mid-air floor colliders pruned). Verified 2-cell room walk-in +
      sideways movement inside the wall
- [x] TPS sling: hold RMB = over-shoulder aim + outlined reticle on the cursor;
      click throws a stone (1 stone ammo, ballistic-solved to LAND on the
      cursor point, aim-assist snaps near-misses to snappers). Snappers take
      3 hits (hit-flash + pop), die (sink, drop +1 fish), respawn in 90 s;
      kills broadcast to co-op peers. Verified: 3 throws = 1 kill at ~15 m
- [x] Fishing: tool + cursor on water + hold LMB → bobber, nibble dip at 70%,
      +1 fish after 3–6 s. Fish (and berries) are click-to-eat in the stash
- [x] Driftwood drifts by every ~20–40 s — click to hook it for +2 wood
- [x] Sharp rocks seeded mid-channel (visual hazard; the raft's future problem)
- [x] Shrines: one lore stone per landing, F to read (+20 stamina, once)
- [x] Animation overhaul: distance-driven gait (~1.3 Hz steps, modest
      amplitude), jump stretch + landing squash with dust, windup→strike→recover
      chop cycle, idle breathing + blink, calm hold on ladders (verified arm
      delta ≈ 0 when idle), climb faces INTO the wall (yaw bug fixed),
      airborne reach pose, lazy tread while idle in water
- [x] Seam falls fixed: capsule-aware 5-point ground sampling (plus stairs
      auto step-up); ladder shadows removed (thin-geometry shimmer); sun
      anchor quantized to 12 m steps so shadows don't crawl while walking
- [x] Water flows visibly DOWNSTREAM and ~1.8× faster (foam + shader phases)
- [x] UI to Nintendo school: bold rounded text stroked directly on the scene
      (no cream cards), naked 10-segment vitals meters, floating hotbar slots
      with badge counts, chromeless tooltip/toasts/sign, pixel pickaxe
      recentered, fish sprite added
- [x] `npm run build` passes; clean-state stability verified with a movement
      tripwire across real-time windows (earlier "wandering" was synthetic
      test-state pollution, not reachable by real input)

## Systems & co-op round (2026-08-08, second pass)
- [x] River snappers: idle circling with wake ripples; lock on when you swim
      within range (eyes go red, tail speeds up); bites (−16 HP) + shore-ward
      knockback — verified 100→52 HP in a 5 s swim. The early river now
      requires respect (boat is the designed answer, stage 2+)
- [x] Water variety: second glint octave, current streaks, large-scale blotch
      patching (GLSL note: `patch` is a reserved word — renamed)
- [x] Impact feedback: elastic scale-pop on every harvest stage / build
      placement + camera micro-shake; basalt hits kick harder
- [x] New buildables: LADDER (climbable, W/S, hop off with Space, mantle at
      top), STAIRS (4 steps, walk up — universal ≤0.55 m step-up added),
      TORCH (flame sprite + pooled real lights, 6 nearest lit, night-scaled)
- [x] Carving now opens a REAL walk-in recess (floor/walls/ceiling, clamp
      relaxes one block deep; sideways movement needs the neighbour carved)
- [x] Farming: PLOT (bank-only) → sow a berry → 3 growth stages on wall-clock
      time (grows offline) → harvest +4; full loop verified incl. forced-ripe
- [x] Camera: mouse-wheel zoom (0.7–2.4×) in travel/wall, V = "the painting"
      (pull back across the river, wide FOV, follows the player), R resets
      zoom, Esc/V returns — verified framing + fov lerp
- [x] CO-OP (trystero WebRTC, MISCHIEF's channel-API pattern): CO-OP button
      mints a room code into the URL + copies the invite; second tab joined,
      snapshot synced, and a platform placed in one tab appeared in the other
      (state + mesh) in real time; peers render as explorers with their own
      pack colors; world persists locally for everyone (join in/out safe)
- [x] Cute pass: Varela Round everywhere, wooden trail sign with DAY count +
      sun/moon day-dial, cream candy vitals (no dashboard numbers), 9-slot
      hotbar with hand-drawn 16×16 pixel-art sprites + speech-bubble label,
      cream stash/tooltip/toast cards, warm vignette, blush cheeks
- [x] Builder's-eye fix: with a build item selected, the wall ray ignores
      foliage so trees can't eat the cursor
- [x] Input hardening: pointerup/pointercancel/mouseleave/visibilitychange all
      release a held LMB (stuck-button auto-actions are impossible)
- [x] `npm run build` passes; pristine reset verified (in-game reset is atomic)

## Visual & life overhaul (2026-08-08)
- [x] Tree chop strips the canopy top-down (no floating blobs), verified per stage
- [x] Travel camera: third-person, hugged to the build wall, angled across the
      river — player, build wall, far haze, and a slice of the far wall in frame
- [x] Movement re-locked to canyon axes in travel view (angled camera no longer
      drifts the player riverward); wall view stays camera-relative
- [x] Occluders between camera and player fade to ghost transparency
- [x] Water: animated vertex waves + moving glints + mid-channel depth banding
      (Lambert onBeforeCompile shader), fish shadows, jumps, expanding ripples
- [x] Texture pass: procedural grain on walls/banks/rocks, craggy welded-jitter
      rocks, waterline stain, thinner strata bands in the build zone
- [x] Shaders/lighting: ACES tone mapping, PCF-soft shadows (props cast, walls
      receive-only to keep the reference's lit-canyon look)
- [x] Sky: shader dome (zenith/horizon gradient, sun disc, twinkling stars),
      drifting low-poly clouds, full day/night cycle (10 min, persisted via
      dayT) driving sun/moon, fog color, hemisphere light, exposure
- [x] Night: raised light floor + lantern on the explorer's pack (PointLight
      scales with darkness) — playable and pretty
- [x] Life layer: bird flocks (day), leaping fish + ripples, reed clusters,
      grass tufts, flowers, fireflies (night), dust motes (day), butterflies
      around bushes, swaying canopies
- [x] Avatar: chunky voxel explorer in Pirate Nation proportions (CC0 reference,
      `public/vox/avatar.vox` kept) — pixel eyes, straw hat, orange pack,
      swinging limbs, chop/swim/air poses, casts shadow
- [x] HUD redesign: glass panels, iconed vitals with numeric values, collapsible
      key hints (H, auto-folds), hotbar with selected-item label + count chips,
      viewport-clamped tooltip
- [x] `npm run build` passes; fresh-save reset verified

Verified 2026-08-07 in Chrome via the dev server (`npm run dev`, port 5220), using the
dev console handle (`window.DR`, DEV-only) to drive deterministic sim steps
(`DR.step`) with synthetic input, plus visual screenshot checks. `npm run build`
passes clean.

## Core loop
- [x] Chop tree → +3 wood/stage, 3 stages → stump, stamina drain per swing
- [x] Node respawn on wall-clock timestamps (`respawnAt` survives reload)
- [x] Carve wall cell → +2 stone, dark alcove inset appears, persists
- [x] Platform placement: ghost preview, occupancy / reach / affordability
      validation (verified each rejection reason), 3 wood cost, walkable collider
- [x] Camp: places at feet, sets checkpoint, F-rest heals
- [x] Workbench: bank-only validation, "too close to a build" spacing,
      proximity unlocks craft buttons
- [x] Craft timers: plank grants on completion, PICKAXE II unlocks; timestamps →
      finish while away (offline-idle rule)

## The two cameras
- [x] C swings travel ↔ wall with an eased lerp (no cut)
- [x] Wall view: square-on framing, cursor→cell targeting, faint cell grid
      overlay appears only in wall mode
- [x] Travel view: behind-the-explorer downstream framing (reference match)

## Survival
- [x] Sprint/jump/swing/swim all drain stamina; regen when idle; <15 blocks sprint+jump
- [x] Jump ≈1.6 m peak; sprint-jump clears ~6 m platform gaps
- [x] River: swim with downstream drag; stamina exhaustion → washed to
      checkpoint −15 HP; mantle out onto low edges
- [x] Hunger ticks; berries restore; starvation drains HP; death → fade →
      respawn at checkpoint (inventory kept)

## Stage gates
- [x] Basalt fin blocks with "TOO HARD — FORGE PICKAXE II" until unlocked;
      pick II tunnels blocks (+3 stone each), solid collision + walkable tops
- [x] Landing arrival: first-visit banner, visited flag, checkpoint moves
- [x] Landing I / Frontier reachable; STAGE readout tracks visited count

## Persistence
- [x] localStorage save (5 s autosave + visibilitychange + beforeunload)
- [x] Fixed during testing: `resetAll` is now guarded (`G.noSave`) so the
      beforeunload save can't resurrect a cleared world
- [x] World geometry deterministic across loads (seeded RNG); edits
      (carves/platforms/basalt/structures) rebuild from save

## HUD
- [x] Mono readout (STAGE/DIST/BEST/CAM), vitals bars with low-state pulse,
      boxed keycap hints, 6-slot hotbar (keys + click), stash panel with live
      queue countdowns and craft gating, cursor tooltip with progress bar,
      toasts, stage banners. No emoji anywhere — stroke SVG icons only.
- [x] `?debug` gear: mats, pick II, finish timers, vitals, 4 teleports, save, reset

## Known gaps (deliberate, see docs/DESIGN.md §11)
- Stages 3+ (falls, bandits, narrows, herons), combat, fishing, sound: designed, not built
- Multiplayer (trystero, host-authoritative): designed, not built
- Carved alcoves are visual recesses; walk-in rooms are v2
- RAF pauses when the tab is hidden (normal); craft timers still complete via timestamps
