# DOWNRIVER — Game Design Document

*A slow conquest of a canyon, one platform at a time.*

Working title: **DOWNRIVER**. Genre: third-person exploration / survival / base-building.
Reference mood: warm low-poly river canyon (strata walls, turquoise water, cream haze).

---

## 1. Fantasy & pillars

You are a small explorer at the head of an endless river canyon. Civilization is behind
you; the river only flows one way. Your job is to **push downstream** — but the canyon
gives you nothing for free. Land is rare. Between the few gravel banks ("landings"),
the walls plunge straight into the water, and the only way forward is the road you
bolt to the rock yourself.

**Pillars — every feature must serve one of these:**

1. **The wall is the land.** Flat ground is scarce and precious. Progress is measured
   in meters of canyon you've made walkable. Your platform road is your legacy — you
   can always look back upstream and see everything you've built.
2. **Two ways of looking.** One key snaps between *travel view* (down the canyon —
   moving, jumping, scouting) and *wall view* (square-on to the rock — mining,
   building, homesteading). Each view is the right tool for half the game; the rhythm
   of switching IS the core feel.
3. **Slow conquest.** No sprint to the end. Real-time craft timers, resource respawns,
   and gated obstacles pace the game in sessions. Coming back after hours away should
   always feel like a gift (timers done, nodes regrown), never a punishment.
4. **Every stage is a promise.** Each landing is the start of a new "world": new
   resources, a new obstacle blocking the way out, and a safe place you'll never have
   to walk all the way back to once it's yours.

## 2. Core loop

```
arrive at landing ──> harvest (wood/stone/food) ──> craft & queue timers
      ▲                                                    │
      │                                                    ▼
 unlock next landing <── overcome the gate <── build platform road along wall
      (checkpoint)        (obstacle)              (spend materials, manage
                                                   stamina/hunger en route)
```

Minute-to-minute: chop/mine/eat, watch stamina. Session-to-session: queue planks and
tool forges, log off, return to finished timers and regrown trees. Stage-to-stage:
each gate demands a *category* of answer (more materials, better tool, defenses,
teamwork), not just more grinding.

## 3. The two cameras (signature mechanic)

| | TRAVEL VIEW | WALL VIEW |
|---|---|---|
| Framing | Behind the explorer, looking downstream (like the reference shots) | 90° right, square-on to the near wall face |
| Purpose | Move, sprint, jump gaps, scout the next landing, spot threats | Mine cells, place platforms, carve alcoves, decorate the homestead |
| Controls | WASD camera-relative, Space jump, Shift sprint | A/D slide along the wall; cursor targets a **grid cell** on the rock face |
| Switch | `C` (or right stick click on pad) — a 0.35 s eased swing, never a cut | same |

The wall face is a fixed grid (cells ≈ 2.0 m × 1.6 m). Everything wall-related — mining
scars, platforms, ladders, alcove rooms, decorations — snaps to it. The grid is the
game's "land registry": readable at a glance, trivially networkable, and it makes your
road look *engineered*, which is the aesthetic point.

## 4. Survival systems

- **Health 100.** Fall damage past ~14 m/s impact; starvation drain; (later) combat.
  Slow regen when well-fed. Death = wake at last checkpoint with reduced HP/food —
  inventory is kept (the punishment is *time*, per pillar 3).
- **Stamina 100.** Spent by sprinting, jumping, swinging tools, swimming. Regenerates
  when idle. Below 15: no sprint or jump. Stamina is the *route planner* — a platform
  road with rest stops beats a chain of desperate max-jumps.
- **Hunger 100.** Ticks down ~0.3/s while playing (paused offline). At 0, health
  drains. Food: berries (gathered), fish (line-caught off platforms, later), cooked
  meals (campfire timer, better saturation). Hunger is deliberately gentle — a rhythm,
  not a panic.
- **Water is the antagonist.** Falling in starts a swim on drain-only stamina while the
  current drags you downstream. Reach a low bank/platform to mantle out; run dry and
  you wash up at your checkpoint. The river is never "instant death," but it always
  costs you progress upstream.

## 5. Resources & building

**Raw materials** (from landings — the scarce flat ground):
- **Wood** — trees, 9 per tree over 3 chop stages; respawns ~90 s real time.
- **Stone** — boulders (respawn) and *the wall itself* (mining any soft cell yields
  stone and leaves a carved scar — carving is how you dig alcove rooms).
- **Berries** — bushes, quick food.
- Later stages add: reeds/fiber (rope, fishing), copper seams in the wall (tools),
  clay (kilns), driftwood traps (passive wood income).

**Buildables** (v1 set):
| Build | Cost | Function |
|---|---|---|
| Platform | 3 wood | 4 m walkable slab bolted to a wall cell. The unit of progress. |
| Camp | 4 wood + 2 stone | Sets respawn. Hold-to-rest heals and restores stamina. |
| Workbench | 6 wood + 6 stone (bank only) | Unlocks craft queue (timers). |
| Carved alcove | pick time only | A recess in the wall — shelter, storage, decoration; 2×2 carve = a room. |

Later: ladders (vertical cells), rope bridges (cross-river), reinforced stone
platforms (immune to rockfall), planters, lanterns, storage chests, water wheels
(passive power → faster queues).

## 6. The idle layer (Clash-of-Clans pacing, done politely)

All production is a **queue of real-time timers persisted by timestamp** — they finish
whether or not the game is open.

| Queue item | Cost | Time |
|---|---|---|
| Plank | 3 wood | 45 s |
| Pickaxe II (forge) | 6 stone + 2 plank | 90 s |
| (later) Cooked meal | 1 fish + 1 wood | 60 s |
| (later) Rope | 4 fiber | 30 s |
| (later) Pickaxe III, saw, kiln bricks… | — | minutes → hours in later stages |

Rules that keep it fair (non-negotiable):
- Timers and node respawns run on wall-clock timestamps → **idle time is always
  productive**, never wasted.
- **Nothing decays or is attacked while offline.** Coming back is always positive.
- Timer durations scale with stage, but **no timer is ever skippable with money** —
  if this ever monetizes, it sells expression (skins, platform styles, pet), never time
  or visibility. (Same rule as ISO: convenience/expression, never advantage.)

## 7. Stages & gates (obstacle design)

The canyon is a sequence of **stages**: `landing → wilderness stretch → gate → landing`.
Each gate blocks the *platform road itself* and demands a different kind of answer:

| Stage | Gate | Required answer |
|---|---|---|
| 1 | **The Gap** — banks vanish; 100 m of sheer wall | Learn the loop: harvest → platforms → stamina-budget the jumps |
| 2 | **Basalt fin** — a hard black stratum juts over the water; soft-rock cells end | Pickaxe II (forge timer) → tunnel *through* the fin, walking on the blocks you leave |
| 3 | **The falls** — a waterfall drop; mist zone hides cells | Build a descent (ladders + stone platforms); mist requires lanterns |
| 4 | **Bandit ledge** — a rival camp holds the only soft stratum | First combat/defense: raid it, or fortify and starve them out; introduces walls/gates you can build |
| 5 | **The narrows** — gushing rapids, wall cells crumble (timed) | Reinforced stone platforms + timing runs between surge waves |
| 6 | **Heron nests** — territorial birds dive at anyone on the wall | Roofed platforms (first "covered road"), or lure/feed them (peaceful path) |
| … | Confluence, ice stage, the delta… | Each biome recolors the strata palette and remixes the answers |

Wildlife fills the space between gates: fish (food), swallows (harmless ambience),
goats on ledges (meat/hide, they knock loose rocks), later wolves at night camps.
Threats target **the player's plans, not their stuff** — they gate the road; they never
demolish your builds while you're away (pillar 3).

## 7b. The world, the story, the reason to go on

**Premise.** Upstream, the terraces failed and the old river towns emptied out.
The wayfarers went downstream — one platform at a time — toward the rumor every
mural repeats: *the Delta*, where the canyon finally opens and the river slows
enough to live beside. You are the newest wayfarer. The road you bolt to the
wall is both your survival and your message to whoever comes after.

**Story delivery (no cutscenes):** each landing holds a *remnant* — a faded
mural, a rusted winch, a hermit's empty chair — with one paragraph of lore on
inspect. Later stages add living hermits (trade, hints, one-line wisdom). The
story is environmental and optional, Animal-Crossing-gentle in tone even when
the subject is loss.

**Milestones ("charters").** Every landing shows a small charter card on the
trail sign — three checkboxes that make "settled" legible:
`REACH IT · LIGHT IT (torch + camp) · FEED IT (plot sown or fish caught)`.
Completing a charter names the landing (player-chosen from a curated list),
plants a flag, and grants a decor unlock. Charters are the CoC-style base-pride
loop without numbers-go-up noise.

**Threat ladder (water · land · air).** Ambient → territorial → gate → boss.
Nothing hunts you in stage 1 except the river itself.

| Realm | Ambient (harmless) | Territorial | Gate threat | Boss (every ~4 landings) |
|---|---|---|---|---|
| Water | fish, herons fishing | **snappers** (built) | eddy eels cut swim stamina | **The River Maw** — a snapper the size of a raft; fought from platforms with ranged tools |
| Land | goats on ledges | scree crabs guard rock nodes | bandit camps hold a landing until cleared/parleyed | **Basalt Golem** — animates out of the stage-2 fin material |
| Air | swallows, butterflies | dusk bats swarm torchlight | swoop herons dive anyone on open wall | **Canyon Roc** — forces roofed-road building, boss of the high narrows |

**Ranged combat (third-person-shooter mode).** Unlocked stage 3+ so the early
game stays a quiet builder. RMB = over-shoulder aim (camera tightens, reticle,
strafe movement), LMB = fire, R = reload. Weapon ladder: **sling** (stones as
ammo — your mining pays twice) → **short bow** (wood + fiber, arced arrows) →
**flintlock pistol** (stage 6 forge; loud, slow, decisive). Enemies telegraph
weak points (the Maw's open mouth, the Golem's seam glow). Melee stays the tool
swing; ammo is crafted, never bought.

**Boats.** A raft unlocks after stage 2 (planks + rope): needed to fish deep
water and cross to the far wall, but the current only lets you pole *downstream*
— the river never lets you go home, which is the whole point.

**Decor & expression.** Pigments milled from minerals (ochre, bone-white,
river-blue) paint platforms and alcove walls; planters, lantern strings, wind
chimes, flags. Decor is where monetization would live if this ever shipped
(cosmetic only — the ISO rule).

## 7c. Depth charter — the Stardew/Minecraft ladder (brainstorm, 2026-08-08)

The early canyon (headwater → the Maw) should teach ten small systems, each
with a discovery moment. Status: ✅ built · 🔷 designed.

**Ground truth loops (built):** ✅ chop/mine/carve · ✅ platforms/ladders/stairs/
torches · ✅ farming plots · ✅ fishing · ✅ driftwood salvage · ✅ clay + flint
gravel-bar forage · ✅ flint edge tool tier · ✅ campfire cooking (grilled fish)
· ✅ sleep-till-dawn · ✅ charters (REACH·LIGHT·FEED) · ✅ shrines/lore ·
✅ snappers + sling TPS · ✅ THE RIVER MAW (boss 1) · ✅ tutorial hints that
retire after first success (the "learning" scaffold).

**The next rungs (1–5 now BUILT, 2026-08-08):**
1. ✅ **Field journal** — J opens the book: 31 entries (materials, wildlife,
   fieldcraft, builds) with flavor text; locked pages show ???; discoveries
   fill in automatically from the learned-flags system. (Per-landing
   completion % still 🔷.)
2. ✅ **Water dynamics** — at dawn (phase 0.25–0.40) the river drops ~0.14 m:
   three mid-channel DAWN BARS surface with rich clay/flint, and the snappers
   sleep (grey-eyed, no aggro) — the safe hour. Water level is physical: the
   swim threshold follows it.
3. ✅ **Pottery (lite)** — BERRY JAM (clay+2 berries, camp) preserved food;
   FIREFLY JAR (clay, camp, night-only craft) upgrades the pack lantern's
   warmth and reach permanently. (Kiln/bricks/storage pots still 🔷.)
4. ✅ **Goat befriending** — a ledge goat at z≈85; three berries (F) tames it;
   it follows along the banks (won't cross water — bleats for a path) and its
   nose finds you +1 bonus material on ~25% of harvests while near.
5. ✅ **Message bottles** — rare floaters; click to read a wayfarer's note
   (8-note authored pool) + a small gift. (Player-authored co-op notes 🔷.)
6. **Recipe discovery** — cooking slots accept ANY two items; real combos
   (fish+berry = glazed fish) get named entries in the journal; failures make
   "questionable stew" (edible, sad). Experimenting IS the content.
7. **Weather** — rare rain: crops water themselves, fish bite double, wall
   cells darken, snappers get bold. One weather = ten system touches.
8. **Decor & expression** — pigments milled from clay/minerals; paint
   platforms, hang lantern strings, wind chimes (sway with the canyon wind),
   pennant colors per player in co-op.
9. **The raft** — post-Maw unlock (the Tooth is the keel charm): pole
   downstream one-way, fish deep water, reach the far wall. Sharp rocks
   (already seeded) become the piloting skill check.
10. **Night ecology** — bats replace birds, moths orbit torches, the river
    glows faintly where snappers cruise; night fishing catches different fish.

## 7d. Boss 1 — THE RIVER MAW (BUILT)

Arena: the last stretch before the Frontier (z ≈ 286–308). Wakes when you
approach; the fight is built from systems you already know:
- **Patrol** — figure-8s in the channel, wake ripples telegraph its position.
- **Telegraph → Lunge** — eyes flash white, a ripple-line races toward your
  spot on the shore/ledge/platform; it beaches where you WERE (24 dmg + knock
  toward the wall if you don't step back).
- **Beached window** (~3 s) — jaw drops open: stones INTO THE MOUTH deal
  double. Body hits chip anytime.
- **Spit volley** — two water blobs arc at you; landing rings mark the spots.
- 14 HP; death = slow-mo, triple splash, **THE MAW'S TOOTH** (trophy + future
  raft-keel charm) + 3 fish arc home. Kill syncs to co-op peers.
Design intent: the boss tests reading telegraphs and ammo economy (stone
mining pays), not reflexes. Fighting from your own built platforms is the
thematically correct high ground.

## 8. Multiplayer (BUILT — v1 shared-canvas co-op)

Drop-in co-op, 2–5 players, one shared canyon. **Shipped in the prototype:**
the CO-OP button mints a room code into the URL (link copied to clipboard);
friends open the link and appear as explorers with their own pack colors.
World edits (platforms, carves, ladders, stairs, torches, structures, crops,
node states, basalt) broadcast peer-to-peer via `trystero` WebRTC (the exact
channel API quirks were inherited from MISCHIEF's net layer). Joiners request
a snapshot; every client persists the shared world locally, so progress
survives joining in and out. Inventory, vitals, and checkpoints stay
per-player.

v2 upgrades (designed):
- **Host-authoritative referee** for combat and boss fights (the shared-canvas
  model is fine for building, wrong for damage).
- **Shared:** the road, structures, stage unlocks, workbench queues (anyone can
  contribute materials — the CoC "clan castle" feel).
- **Per-player:** inventory, vitals, checkpoint, cosmetics.
- **Design hooks:** two walls = natural division of labor (one player builds the right
  wall, one the left, rope bridges stitch them); revive a swimming friend by throwing
  a rope; gates get co-op variants (one player lures the herons, one builds).
- **Offline rule still holds:** a friend playing while you're away *helps* you; nothing
  they do can set you back.

## 9. Interface (mono-HUD, matches the reference shots)

Monospace, all-caps, cream-on-dark chips; boxed keycaps for hints — continuous with
the canyon-flyer HUD language. No emoji anywhere; tiny stroke SVG icons only.
Semantic color only: terracotta = health, amber = stamina, olive = food, one warm
orange for "selected/active." Everything else stays sand/ink.

- **Top-left:** `STAGE · DIST · CAM` readout (the plane-HUD homage).
- **Bottom-left:** three thin vital bars + boxed key hints.
- **Bottom-center:** 6-slot hotbar (1–6). Chevron / `E` expands the **side inventory
  panel**: materials, craft queue with live countdowns, build costs.
- **Cursor is the tool:** hover a tree/rock/cell → tooltip names it; hold LMB → thin
  progress bar fills under the cursor. In wall view a ghost outline snaps to the
  targeted cell.
- **Stage banners** (letterspaced, brief) at first arrival — the only loud moment;
  baseline HUD stays calm.

## 10. Art direction

Reference images are law: flat-shaded low-poly, **strata-banded walls** (terracotta →
pale sand as they rise), turquoise river, cream haze/fog eating the far canyon, warm
hemisphere light, no outlines, no shadows-as-focus. The explorer is a small
cream-and-dark figure with one orange accent (backpack). Each stage/biome swaps the
strata palette (red rock → grey gorge → golden delta) so progress is legible in color.

## 10b. Art direction (2026-10 overhaul)

Faceted low-poly, painted light. One formation: every rock surface shares a
world-space strata shader so sediment beds run continuously across walls,
ledges, the build band and carved alcoves. Warm peach sandstone in sun,
oxblood at the waterline, cream caps at the rim; turquoise shallows over a
deep teal channel; olive and autumn-gold cottonwoods. Light does the
storytelling: dusty shafts by day, campfires and torches by night, overcast
grey in rain. The pipeline adds ambient occlusion, a restrained bloom and a
warm split-tone grade — no outlines, no film grain, no chromatic gimmicks.
Readability rules: the explorer is never hidden (occluders ghost out), threats
read by silhouette (spiked shells breaking the surface), and the build grid
appears only in wall view.

## 11. Prototype scope (what's built in this repo)

Stage 1 + Stage 2 complete and playable, single-player:
canyon world (3 landings, 2 gates), two-camera switch, movement/jump/sprint/swim,
mining (wall + basalt), chop/gather with respawns, platform/camp/workbench building,
plank + Pickaxe II timers (offline-capable), full HUD (vitals, hotbar, expandable
inventory, tooltips, banners), localStorage persistence, `?debug` panel.
Not built (designed above): stages 3+, combat, fishing, multiplayer, sound.
