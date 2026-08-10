// DOWNRIVER — the field journal. Every retired tutorial hint, held material,
// met creature, and finished build becomes a page. Collection is the quiet
// engine of "stuff to learn."
import { G, knows } from "./game.js";
import { img } from "./sprites.js";

const E = (sprite, name, flavor, test) => ({ sprite, name, flavor, test });
const L = (k) => () => knows(k);

const ENTRIES = [
  // ---- materials ----
  E("wood", "WOOD", "The canyon gives it grudgingly. The river returns it.", L("i:wood")),
  E("stone", "STONE", "Ammunition, mortar, and patience, all in one.", L("i:stone")),
  E("plank", "PLANK", "Forty-five seconds of sawing you didn't have to watch.", L("i:plank")),
  E("clay", "CLAY", "The river's memory, pressed soft into the bars.", L("i:clay")),
  E("flint", "FLINT", "Knapped right, it remembers being sharp forever.", L("i:flint")),
  E("berry", "BERRY", "Sweet. Sow one and it forgives you for the rest.", L("i:berry")),
  E("fish", "FISH", "The river charges a toll and pays it back in silver.", L("i:fish")),
  E("grilled", "GRILLED FISH", "Everything tastes better beside your own fire.", L("i:grilled")),
  E("jam", "BERRY JAM", "Summer, sealed in clay for a colder day.", L("i:jam")),
  E("fireflyJar", "FIREFLY JAR", "Borrowed light. They don't seem to mind.", L("i:fireflyJar")),
  E("tooth", "MAW TOOTH", "Proof. And, the old notes say, a keel charm.", L("i:tooth")),
  // ---- wildlife ----
  E("snapper", "SNAPPER", "Patient as driftwood, until you touch the water.", L("c:snapper")),
  E("maw", "THE RIVER MAW", "It remembered every bridge. Now the river remembers it.", () => knows("c:maw") || G.maw.dead),
  E("goat", "CANYON GOAT", "Won over with three berries. Loyal past all reason.", L("c:goat")),
  // ---- fieldcraft ----
  E("tool", "CARVING", "One block deep, the wall becomes a room.", L("carve")),
  E("stone", "BASALT WORK", "Too hard for a soft pick. Not too hard for you.", L("basalt")),
  E("fish", "FISHING", "Hold the line. The nibble tells you when.", L("fish")),
  E("wood", "RIVER SALVAGE", "The current delivers, if you're quick about it.", L("drift")),
  E("plot", "SOWING", "It grows even while you're away. That's the pact.", L("sow")),
  E("berry", "THE HARVEST", "Four for one. The plot keeps its word.", L("reap")),
  E("grilled", "COOKERY", "The fire does the thinking. You do the waiting.", L("cook")),
  E("camp", "A NIGHT'S SLEEP", "Dawn arrives instantly when you trust the tent.", L("sleep")),
  E("workbench", "SHRINE READING", "The old wayfarers still have things to say.", L("shrine")),
  E("bottle", "MESSAGE BOTTLE", "Someone upstream wanted you to know.", L("bottle")),
  // ---- builds ----
  E("platform", "PLATFORM", "The unit of progress. Bolt it and breathe.", L("b:platform")),
  E("ladder", "LADDER", "Up is just forward, tilted.", L("b:ladder")),
  E("stair", "STAIRS", "Dignity, compared to jumping.", L("b:stair")),
  E("torch", "TORCH", "The wall keeps your little fires for you.", L("b:torch")),
  E("plot", "PLOT", "Tilled bank soil. The first promise you make a place.", L("b:plot")),
  E("camp", "CAMP", "Checkpoint, kitchen, bed. Home is a checklist at first.", L("b:camp")),
  E("workbench", "WORKBENCH", "Where time turns into better tools.", L("b:workbench")),
];

let panel = null;

export function initJournal() {
  panel = document.createElement("div");
  panel.className = "journal";
  panel.id = "journal";
  document.body.appendChild(panel);
}

function render() {
  const found = ENTRIES.filter((e) => e.test()).length;
  panel.innerHTML =
    `<div class="j-head"><span>FIELD JOURNAL</span><span class="j-count">${found} / ${ENTRIES.length}</span></div>` +
    `<div class="j-grid">` +
    ENTRIES.map((e) => {
      const ok = e.test();
      return `<div class="j-card ${ok ? "" : "j-locked"}">
        ${img(e.sprite, 30)}
        <div class="j-body"><div class="j-name">${ok ? e.name : "???"}</div>
        <div class="j-flavor">${ok ? e.flavor : "Not yet discovered."}</div></div>
      </div>`;
    }).join("") +
    `</div><div class="j-foot">J to close · discoveries fill in as you live here</div>`;
}

export function toggleJournal() {
  G.journalOpen = !G.journalOpen;
  if (G.journalOpen) render();
  panel.classList.toggle("open", G.journalOpen);
}

export function closeJournal() {
  G.journalOpen = false;
  panel.classList.remove("open");
}
