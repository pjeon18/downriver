# DOWNRIVER

**Play it: https://pjeon18.github.io/downriver/** — press CO-OP to mint an
invite link and build the canyon with a friend.

A slow conquest of a canyon, one platform at a time. Third-person exploration /
survival / base-building prototype: push downstream through a low-poly river
canyon, harvest the rare gravel landings, and bolt a platform road to the wall
to reach the next one. Full design: [docs/DESIGN.md](docs/DESIGN.md).

## Run

```bash
npm install
npm run dev        # → http://localhost:5220
```

Append `?debug` for demo controls (gear, bottom-right): give materials, unlock
Pickaxe II, finish craft timers, teleport between landings, reset the world.

## Controls

| Key | Action |
|---|---|
| W A S D | move (canyon axes in travel view; W/S climbs ladders) |
| Shift | sprint (stamina) |
| Space | jump (stamina) · hop off a ladder |
| **C** | swing camera: downstream travel view ↔ wall build view |
| **V** | the painting — pull back across the river to admire your build |
| Wheel / R | zoom the camera / reset zoom |
| 1–9 / click | hotbar: tool · platform · ladder · stairs · torch · plot · camp · workbench · berries |
| Hold LMB | chop / break / carve / **fish** (over water) |
| Hold RMB | **aim the sling** — click **or press R** to throw stones (TPS mode) |
| E | expand the stash panel (materials, craft queue; click berries/fish to eat) |
| F | rest at a camp · craft at a workbench · read a shrine |
| H | fold / unfold the controls panel |
| Esc | close the open panel, or pause (settings: graphics quality, camera shake) |

**Co-op:** the CO-OP button mints a room code into the URL and copies the
invite link — friends who open it appear in your canyon (own pack color), all
building is shared and synced live, and everyone keeps the world saved locally
so you can drop in and out. **The river:** snappers patrol between landings and
lock onto swimmers — stay on your platforms until you can answer them.
**Farming:** till a plot on a bank, sow a berry, and it grows on real time —
even while the tab is closed.

## The loop

Harvest wood/stone/berries at a landing → in wall view, bolt platforms to the
rock to cross the bankless stretch → reach the next landing (checkpoint, banner,
fresh resources). Craft timers (planks, Pickaxe II) run on wall-clock time and
finish even while the tab is closed. Stage 2 is gated by a basalt fin: forge
Pickaxe II at a workbench, then tunnel through it. Progress persists in
localStorage. A full day/night cycle (10 min) drives the sky, lighting, and the
ambient life — birds and butterflies by day, fireflies and a pack-lantern after
dark.

## Art credits

The explorer's chunky voxel proportions follow the
[Pirate Nation art drop](https://github.com/proofofplay/piratenation-art)
(CC0-1.0, Proof of Play) — kept as a style reference; `public/vox/avatar.vox`
is a copy of their base avatar for future use. All in-game meshes are procedural.
