import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { readFile, writeFile } from "fs/promises";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { getTileById, getEncounterDC, TERRAIN_ENCOUNTER_DC } from "./tiles";
import { type TileTemplate } from "./validators";

// =============================================================================
// TYPES
// =============================================================================

export type EncounterType = "harmless" | "hazard" | "creature";

export interface EncounterCheck {
  tileId?: string;
  tileName?: string;
  encounterDC: number;
  roll: number;
  success: boolean;
  criticalSuccess: boolean;
  encounterType?: EncounterType;
  encounterTypeRoll?: number;
}

export interface EncounterTable {
  terrain: string;
  harmless: string[];
  hazards: string[];
  creatures: string[];
}

// =============================================================================
// CONSTANTS - PF2e Random Encounter Rules (GM Core pg. 209)
// =============================================================================

/**
 * Random Encounter Type table (1d10)
 * 1-5: Harmless, 6-7: Hazard, 8-10: Creature
 */
export function rollEncounterType(): { type: EncounterType; roll: number } {
  const roll = Math.floor(Math.random() * 10) + 1;
  let type: EncounterType;
  
  if (roll <= 5) {
    type = "harmless";
  } else if (roll <= 7) {
    type = "hazard";
  } else {
    type = "creature";
  }
  
  return { type, roll };
}

/**
 * Perform a flat check against encounter DC
 * Returns success on roll >= DC, critical success on roll >= DC + 10
 */
export function flatCheck(dc: number): { roll: number; success: boolean; criticalSuccess: boolean } {
  const roll = Math.floor(Math.random() * 20) + 1;
  const success = roll >= dc;
  const criticalSuccess = roll >= dc + 10;
  
  return { roll, success, criticalSuccess };
}

/**
 * Check for a random encounter on a tile
 */
export function checkEncounter(tile: TileTemplate): EncounterCheck {
  const encounterDC = getEncounterDC(tile);
  const { roll, success, criticalSuccess } = flatCheck(encounterDC);
  
  const result: EncounterCheck = {
    tileId: tile.id,
    tileName: tile.name,
    encounterDC,
    roll,
    success,
    criticalSuccess,
  };
  
  if (success) {
    const { type, roll: typeRoll } = rollEncounterType();
    result.encounterType = type;
    result.encounterTypeRoll = typeRoll;
  }
  
  return result;
}

/**
 * Check for encounter with a custom DC
 */
export function checkEncounterWithDC(dc: number, tileName?: string): EncounterCheck {
  const { roll, success, criticalSuccess } = flatCheck(dc);
  
  const result: EncounterCheck = {
    tileName,
    encounterDC: dc,
    roll,
    success,
    criticalSuccess,
  };
  
  if (success) {
    const { type, roll: typeRoll } = rollEncounterType();
    result.encounterType = type;
    result.encounterTypeRoll = typeRoll;
  }
  
  return result;
}

// =============================================================================
// SWAMP ENCOUNTER TABLES
// =============================================================================

export const SWAMP_ENCOUNTERS: EncounterTable = {
  terrain: "swamp",
  harmless: [
    "A flock of herons takes flight as you approach",
    "Glowing will-o'-wisps dance in the distance but don't approach",
    "An old shrine to a forgotten deity, half-submerged in the muck",
    "A fallen tree creates a natural bridge over a deep pool",
    "Bioluminescent mushrooms light a small clearing",
    "The sound of distant drums echoes through the fog",
    "A abandoned poacher's camp with rusted traps",
    "Strange runes carved into cypress trees",
    "A bubbling hot spring with healing properties",
    "Harmless marsh lights flicker and dance",
  ],
  hazards: [
    "Quicksand (DC 20 to notice, DC 18 to escape)",
    "Poison gas pocket (DC 22 Fortitude, 2d6 poison)",
    "Collapsing walkway over deep water",
    "Swarm of biting insects (DC 18 flat check or sickened 1)",
    "Hidden sinkhole (DC 19 Reflex or fall 10 feet)",
    "Toxic spore cloud from disturbed fungus",
    "Rotting bridge that collapses under weight",
  ],
  creatures: [
    "Giant leech (Creature 2)",
    "Bog mummy (Creature 5)",
    "Will-o'-wisp (Creature 6)",
    "Froghemoth (Creature 12)",
    "Black dragon wyrmling (Creature 5)",
    "Giant mosquito swarm (Creature 3)",
    "Marsh giant (Creature 8)",
    "Hydra (Creature 6)",
    "Grindylow pack (Creature 0)",
    "Hag coven scouts (Creature 4)",
  ],
};

export const DEFAULT_ENCOUNTERS: EncounterTable = {
  terrain: "dungeon",
  harmless: [
    "Ancient graffiti on the walls tells of past explorers",
    "A small underground spring provides fresh water",
    "Harmless cave crickets scatter at your approach",
    "Old camping supplies left by previous adventurers",
    "A natural rock formation resembles a face",
    "Phosphorescent lichen provides dim illumination",
    "Wind whistles through cracks creating eerie sounds",
    "A family of bats roosts overhead but doesn't attack",
  ],
  hazards: [
    "Unstable ceiling (DC 18 to notice falling rocks)",
    "Slippery floor (DC 15 Acrobatics or fall prone)",
    "Pit trap (DC 20 Perception, 2d6 falling damage)",
    "Poison dart trap (DC 18 Reflex, 1d6+3 poison)",
    "Pressure plate triggers alarm",
    "Weak floor over 20-foot drop",
  ],
  creatures: [
    "Giant rat pack (Creature -1)",
    "Goblin scouts (Creature -1)",
    "Skeleton warriors (Creature -1)",
    "Giant spider (Creature 1)",
    "Zombie horde (Creature 1)",
    "Kobold trapmakers (Creature 0)",
    "Ooze (Creature 1)",
    "Animated armor (Creature 2)",
  ],
};

/**
 * Get a random encounter description based on type and terrain
 */
export function getRandomEncounterDescription(
  type: EncounterType,
  terrain: string = "default"
): string {
  const table = terrain.toLowerCase().includes("swamp") 
    ? SWAMP_ENCOUNTERS 
    : DEFAULT_ENCOUNTERS;
  
  let options: string[];
  switch (type) {
    case "harmless":
      options = table.harmless;
      break;
    case "hazard":
      options = table.hazards;
      break;
    case "creature":
      options = table.creatures;
      break;
  }
  
  return options[Math.floor(Math.random() * options.length)];
}

// =============================================================================
// CLI COMMANDS
// =============================================================================

function formatEncounterResult(result: EncounterCheck): void {
  console.log("\n=== Random Encounter Check ===\n");
  
  if (result.tileName) {
    console.log(`Tile: ${result.tileName}${result.tileId ? ` (${result.tileId})` : ""}`);
  }
  
  console.log(`Encounter DC: ${result.encounterDC}`);
  console.log(`Roll: ${result.roll} (d20)`);
  
  if (result.criticalSuccess) {
    console.log(`\n🎲 CRITICAL SUCCESS! Two encounters!`);
  } else if (result.success) {
    console.log(`\n⚔️  ENCOUNTER!`);
  } else {
    console.log(`\n✅ No encounter (needed ${result.encounterDC}+)`);
    console.log();
    return;
  }
  
  if (result.encounterType) {
    const typeEmoji = {
      harmless: "🌿",
      hazard: "⚠️",
      creature: "👹",
    };
    
    console.log(`Type Roll: ${result.encounterTypeRoll} (d10)`);
    console.log(`Encounter Type: ${typeEmoji[result.encounterType]} ${result.encounterType.toUpperCase()}`);
    
    // Get a random description
    const terrain = result.tileName?.toLowerCase().includes("swamp") ? "swamp" : "default";
    const description = getRandomEncounterDescription(result.encounterType, terrain);
    console.log(`\nSuggested: ${description}`);
  }
  
  console.log();
}

async function cmdCheck(tileId: string): Promise<void> {
  const tile = getTileById(tileId);
  
  if (!tile) {
    console.error(`\n❌ Tile "${tileId}" not found\n`);
    process.exit(1);
  }
  
  const result = checkEncounter(tile);
  formatEncounterResult(result);
}

async function cmdRoll(dc: number, terrain?: string): Promise<void> {
  const result = checkEncounterWithDC(dc, terrain);
  formatEncounterResult(result);
}

function cmdTable(terrain: string): void {
  const table = terrain.toLowerCase().includes("swamp") 
    ? SWAMP_ENCOUNTERS 
    : DEFAULT_ENCOUNTERS;
  
  console.log(`\n=== ${table.terrain.toUpperCase()} Encounter Table ===\n`);
  
  console.log("🌿 HARMLESS (1d10: 1-5)");
  table.harmless.forEach((e, i) => console.log(`  ${i + 1}. ${e}`));
  
  console.log("\n⚠️  HAZARDS (1d10: 6-7)");
  table.hazards.forEach((e, i) => console.log(`  ${i + 1}. ${e}`));
  
  console.log("\n👹 CREATURES (1d10: 8-10)");
  table.creatures.forEach((e, i) => console.log(`  ${i + 1}. ${e}`));
  
  console.log();
}

function cmdDCs(): void {
  console.log("\n=== Terrain Encounter DCs (PF2e GM Core pg. 209) ===\n");
  console.log("Lower DC = Higher encounter chance\n");
  
  const sorted = Object.entries(TERRAIN_ENCOUNTER_DC)
    .filter(([k]) => k !== "default")
    .sort((a, b) => a[1] - b[1]);
  
  for (const [terrain, dc] of sorted) {
    const chance = ((21 - dc) / 20 * 100).toFixed(0);
    console.log(`  ${terrain.padEnd(10)} DC ${dc.toString().padStart(2)} (${chance}% chance)`);
  }
  
  console.log(`\n  default    DC ${TERRAIN_ENCOUNTER_DC.default} (used for unmarked tiles)`);
  console.log("\nModifiers:");
  console.log("  • On a road or river: DC -2");
  console.log("  • Flying PCs: DC +3");
  console.log();
}

function cmdType(): void {
  const { type, roll } = rollEncounterType();
  
  const typeEmoji = {
    harmless: "🌿",
    hazard: "⚠️",
    creature: "👹",
  };
  
  console.log(`\n=== Encounter Type Roll ===\n`);
  console.log(`Roll: ${roll} (d10)`);
  console.log(`Type: ${typeEmoji[type]} ${type.toUpperCase()}`);
  console.log();
}

// =============================================================================
// CLI ENTRY POINT
// =============================================================================

if (import.meta.url === `file://${process.argv[1]}`) {
  async function main() {
    const argv = await yargs(hideBin(process.argv))
      .scriptName("encounters")
      .usage("$0 <command> [options]")
      .command(
        "check <tile>",
        "Check for random encounter on a specific tile",
        (yargs) =>
          yargs.positional("tile", {
            type: "string",
            description: "Tile ID (e.g., 2NS-001)",
            demandOption: true,
          })
      )
      .command(
        "roll [dc]",
        "Roll encounter check with custom DC",
        (yargs) =>
          yargs
            .positional("dc", {
              type: "number",
              description: "Encounter DC",
              default: 14,
            })
            .option("terrain", {
              alias: "t",
              type: "string",
              description: "Terrain type for encounter table",
            })
      )
      .command("type", "Roll encounter type (harmless/hazard/creature)")
      .command(
        "table [terrain]",
        "Show encounter table for terrain",
        (yargs) =>
          yargs.positional("terrain", {
            type: "string",
            description: "Terrain type (swamp, dungeon)",
            default: "dungeon",
          })
      )
      .command("dcs", "Show terrain encounter DCs")
      .example("$0 check 2NS-001", "Check for encounter on tile 2NS-001")
      .example("$0 roll 14", "Roll encounter check with DC 14")
      .example("$0 roll 12 -t swamp", "Roll DC 12 with swamp encounters")
      .example("$0 type", "Roll encounter type")
      .example("$0 table swamp", "Show swamp encounter table")
      .example("$0 dcs", "Show all terrain DCs")
      .demandCommand(1, "Please specify a command")
      .help()
      .parse();

    const command = argv._[0];

    switch (command) {
      case "check":
        await cmdCheck(argv.tile as string);
        break;

      case "roll":
        await cmdRoll(argv.dc as number, argv.terrain as string | undefined);
        break;

      case "type":
        cmdType();
        break;

      case "table":
        cmdTable(argv.terrain as string);
        break;

      case "dcs":
        cmdDCs();
        break;

      default:
        console.error(`Unknown command: ${command}`);
        process.exit(1);
    }
  }

  main();
}

