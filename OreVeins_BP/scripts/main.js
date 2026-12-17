import { world, system } from "@minecraft/server";

// ---- Tunable settings -------------------------------------------------
const SETTINGS = {
  // Chance (0-1) that breaking a deep stone block reveals a hidden pocket
  revealChance: 0.18,
  // Minimum surface depth (Y) at which pockets can appear
  minY: -64,
  maxY: 16,
  // Smallest and largest pocket size (number of ore blocks added)
  minPocketSize: 3,
  maxPocketSize: 9,
  // Weighted ore table for the deep underground
  ores: [
    { id: "minecraft:coal_ore",        weight: 26, deepslate: "minecraft:deepslate_coal_ore" },
    { id: "minecraft:copper_ore",      weight: 22, deepslate: "minecraft:deepslate_copper_ore" },
    { id: "minecraft:iron_ore",        weight: 20, deepslate: "minecraft:deepslate_iron_ore" },
    { id: "minecraft:gold_ore",        weight: 10, deepslate: "minecraft:deepslate_gold_ore" },
    { id: "minecraft:redstone_ore",    weight: 9,  deepslate: "minecraft:deepslate_redstone_ore" },
    { id: "minecraft:lapis_ore",       weight: 6,  deepslate: "minecraft:deepslate_lapis_ore" },
    { id: "minecraft:diamond_ore",     weight: 5,  deepslate: "minecraft:deepslate_diamond_ore" },
    { id: "minecraft:emerald_ore",     weight: 2,  deepslate: "minecraft:deepslate_emerald_ore" }
  ]
};

const STONE_IDS = new Set(["minecraft:stone", "minecraft:deepslate", "minecraft:tuff"]);

// ---- Helpers ----------------------------------------------------------
function pickOre(y) {
  // Below Y = 0 the deepslate variants are used so pockets blend in
  const deep = y < 0;
  const total = SETTINGS.ores.reduce((sum, ore) => sum + ore.weight, 0);
  let roll = Math.random() * total;
  for (const ore of SETTINGS.ores) {
    roll -= ore.weight;
    if (roll <= 0) return deep ? ore.deepslate : ore.id;
  }
  return deep ? SETTINGS.ores[0].deepslate : SETTINGS.ores[0].id;
}

function canReplace(block) {
  if (!block) return false;
  const id = block.typeId;
  return STONE_IDS.has(id);
}

// Grow a small blob of ore outward from a starting block position
function growPocket(dimension, origin, size, oreId) {
  const queue = [origin];
  let placed = 0;
  let guard = 0;

  while (queue.length > 0 && placed < size && guard < size * 8) {
    guard++;
    const current = queue.shift();
    const block = dimension.getBlock(current);
    if (canReplace(block)) {
      try {
        block.setType(oreId);
        placed++;
      } catch {
        // Block became unloaded or protected; skip it
      }
    }
    // Spread to the 6 neighbours so the vein forms a natural blob
    const dirs = [
      { x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 },
      { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }
    ];
    for (const d of dirs) {
      if (placed >= size) break;
      const next = { x: current.x + d.x, y: current.y + d.y, z: current.z + d.z };
      // Keep the pocket inside a small radius so it stays a vein, not a blob field
      if (Math.abs(next.x - origin.x) > 3) continue;
      if (Math.abs(next.y - origin.y) > 2) continue;
      if (Math.abs(next.z - origin.z) > 3) continue;
      queue.push(next);
    }
  }
  return placed;
}

// ---- Event hook -------------------------------------------------------
world.afterEvents.playerBreakBlock.subscribe((event) => {
  const { block, dimension, player } = event;

  const y = block.y;
  if (y < SETTINGS.minY || y > SETTINGS.maxY) return;
  if (!STONE_IDS.has(event.brokenBlockId)) return;

  if (Math.random() > SETTINGS.revealChance) return;

  const size = Math.floor(
    SETTINGS.minPocketSize + Math.random() * (SETTINGS.maxPocketSize - SETTINGS.minPocketSize + 1)
  );
  const oreId = pickOre(y);
  const origin = { x: block.x, y: block.y, z: block.z };

  system.run(() => {
    const placed = growPocket(dimension, origin, size, oreId);
    if (placed > 0) {
      const name = oreId.split("_ore")[0].replace("minecraft:", "").replace("deepslate_", "");
      player.sendMessage(`§7You strike a hidden vein of §r§f${name}§r§7! §8(+${placed} blocks revealed)`);
    }
  });
});

world.afterEvents.worldLoad.subscribe(() => {
  console.log("[Ore Veins & Pockets] loaded - dig deep and find the pockets!");
});
