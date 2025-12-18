
import { type TileTemplate,  Tile, TileDeserialized } from "./validators.js";

// =============================================================================
// TYPES
// =============================================================================

export type Direction = "north" | "south" | "east" | "west";

// Re-export validated types from validators
/**
 * PF2e Random Encounter DCs by terrain type (GM Core pg. 209)
 * Lower DC = higher encounter chance
 */
export const TERRAIN_ENCOUNTER_DC: Record<string, number> = {
  plains: 12,
  forest: 14,
  swamp: 14,
  mountain: 16,
  aquatic: 17,
  arctic: 17,
  desert: 17,
  // Default for dungeons/corridors - treat as "dangerous interior"
  default: 14,
};

/**
 * Get the encounter DC for a tile based on its tags
 */
export function getEncounterDC(tile: TileTemplate): number {
  // If tile has explicit encounterDC, use it
  if (tile.encounterDC !== undefined) {
    return tile.encounterDC;
  }
  
  // Otherwise derive from tags
  for (const tag of tile.tags) {
    const lowerTag = tag.toLowerCase();
    if (lowerTag in TERRAIN_ENCOUNTER_DC) {
      return TERRAIN_ENCOUNTER_DC[lowerTag];
    }
    // Check for partial matches
    if (lowerTag.includes("swamp") || lowerTag.includes("water") || lowerTag.includes("bog")) {
      return TERRAIN_ENCOUNTER_DC.swamp;
    }
    if (lowerTag.includes("forest") || lowerTag.includes("vegetation")) {
      return TERRAIN_ENCOUNTER_DC.forest;
    }
  }
  
  // Hazardous tiles are more likely to have encounters
  if (tile.difficulty >= 2) {
    return 12; // Higher difficulty = lower DC = more encounters
  }
  
  return TERRAIN_ENCOUNTER_DC.default;
}

export interface TilesByDoorConfig {
  [doorKey: string]: TileTemplate[];
}



// Door configuration mapping
const DOOR_CONFIGS: Record<number, string[]> = {
  1: ["N", "S", "E", "W"],
  2: ["NS", "EW", "NE", "NW", "SE", "SW"],
  3: ["NSE", "NSW", "NEW", "SEW"],
  4: ["NSEW"],
};

const DIRECTION_TO_CHAR: Record<Direction, string> = {
  north: "N",
  south: "S",
  east: "E",
  west: "W",
};

const CHAR_TO_DIRECTION: Record<string, Direction> = {
  N: "north",
  S: "south",
  E: "east",
  W: "west",
};

// =============================================================================
// DATA LOADING
// =============================================================================

import TILES_DATA from "../data/tiles.json" assert { type: "json" };

// =============================================================================
// TILE UTILITIES
// =============================================================================

/**
 * Convert an array of directions to a door configuration key
 */
export function doorsToDoorKey(doors: Direction[]): string {
  const sorted = [...doors]
    .map((d) => DIRECTION_TO_CHAR[d])
    .sort((a, b) => "NSEW".indexOf(a) - "NSEW".indexOf(b))
    .join("");
  return sorted;
}

/**
 * Convert a door configuration key to an array of directions
 */
export function doorKeyToDoors(key: string): Direction[] {
  return key.split("").map((c) => CHAR_TO_DIRECTION[c]);
}

/**
 * Rotate a direction 90 degrees clockwise
 */
function rotateDirection90(dir: Direction): Direction {
  const rotation: Record<Direction, Direction> = {
    north: "east",
    east: "south",
    south: "west",
    west: "north",
  };
  return rotation[dir];
}

function rotateDirection(dir: Direction, degrees: number): Direction {
  const normalized = ((degrees % 360) + 360) % 360;
  if (normalized === 0) return dir;
  if (normalized === 90) return rotateDirection90(dir);
  if (normalized === 180) return rotateDirection90(rotateDirection90(dir));
  if (normalized === 270) return rotateDirection90(rotateDirection90(rotateDirection90(dir)));
  throw new Error(`Invalid rotation degrees: ${degrees}`);
}

/**
 * Rotate a door key 90 degrees clockwise
 * Example: "NS" → "EW", "NE" → "SE"
 */
function rotateDoorKey(doorKey: string): string {
  const doors = doorKeyToDoors(doorKey);
  const rotated = doors.map((d) => rotateDirection(d, 90));
  return doorsToDoorKey(rotated);
}

/**
 * Get all rotation-equivalent door keys (0°, 90°, 180°, 270°)
 * Returns a set of unique door keys that are rotations of each other
 */
function getRotationEquivalents(doorKey: string): Set<string> {
  const equivalents = new Set<string>([doorKey]);
  let current = doorKey;
  
  // Try up to 3 rotations (90°, 180°, 270°)
  for (let i = 0; i < 3; i++) {
    current = rotateDoorKey(current);
    equivalents.add(current);
    // If we've rotated back to original, we're done
    if (current === doorKey) break;
  }
  
  return equivalents;
}

/**
 * Result of finding tiles for a door configuration
 */
export interface TilesForDoorsResult {
  tiles: TileTemplate[];
  rotation: number; // degrees clockwise to APPLY to matched tiles so their doors match originalDoorKey
  originalDoorKey: string; // The door key we were looking for
  matchedDoorKey: string; // The door key that matched (may be rotated)
}

/**
 * Get all tile templates for a specific door configuration
 * Now checks rotated versions if direct match fails
 * Returns rotation information so tiles can be rendered correctly
 */
export function getTilesForDoors(doors: Direction[]): TileTemplate[];
export function getTilesForDoors(doors: Direction[], includeRotation: true): TilesForDoorsResult;
export function getTilesForDoors(doors: Direction[], includeRotation?: boolean): TileTemplate[] | TilesForDoorsResult {
  const doorCount = doors.length.toString() as "1" | "2" | "3" | "4";
  const doorKey = doorsToDoorKey(doors);

    if (!TILES_DATA.tiles[doorCount]) {
    return includeRotation ? { tiles: [], rotation: 0, originalDoorKey: doorKey, matchedDoorKey: doorKey } : [];
  }

  // First try direct match
  if (TILES_DATA.tiles[doorCount][doorKey]) {
    const tiles = TILES_DATA.tiles[doorCount][doorKey];
    return includeRotation 
      ? { tiles, rotation: 0, originalDoorKey: doorKey, matchedDoorKey: doorKey }
      : tiles;
  }

  // Try rotated versions
  const rotations = Array.from(getRotationEquivalents(doorKey));
  let rotation = 0;
  let matchedKey = doorKey;
  
  for (let i = 0; i < rotations.length; i++) {
    const rotatedKey = rotations[i];
    if (TILES_DATA.tiles[doorCount][rotatedKey]) {
      // rotatedKey === rotateDoorKey^i(originalDoorKey)
      // To use tiles defined for rotatedKey as tiles for originalDoorKey, we must
      // rotate the tile back by (360 - i*90) degrees.
      rotation = (360 - i * 90) % 360;
      matchedKey = rotatedKey;
      const tiles = TILES_DATA.tiles[doorCount][rotatedKey];
      return includeRotation
        ? { tiles, rotation, originalDoorKey: doorKey, matchedDoorKey: matchedKey }
        : tiles;
    }
  }

  return includeRotation 
    ? { tiles: [], rotation: 0, originalDoorKey: doorKey, matchedDoorKey: doorKey }
    : [];
}

export interface TileVariant {
  tile: TileTemplate;
  rotation: number; // degrees clockwise to apply when rendering/using doors
  sourceDoorKey: string; // door key from which this tile was sourced
}

function rotateCoord(
  x: number,
  y: number,
  width: number,
  height: number,
  degrees: number
): [number, number] {
  const normalized = ((degrees % 360) + 360) % 360;
  if (normalized === 0) return [x, y];
  if (normalized === 90) return [height - 1 - y, x];
  if (normalized === 180) return [width - 1 - x, height - 1 - y];
  if (normalized === 270) return [y, width - 1 - x];
  throw new Error(`Invalid rotation degrees: ${degrees}`);
}

/**
 * Get tile templates that can satisfy a door configuration, including rotation variants.
 *
 * - Pulls tiles from rotation-equivalent door keys (e.g. requesting NS can use EW rotated)
 * - For rotation-invariant door keys (e.g. NSEW, NS), also includes additional rotations
 *   (e.g. 0/180 or 0/90/180/270) to increase variety in features/layout.
 */
export function getTileVariantsForDoors(doors: Direction[], tags?: string[]): TileVariant[] {
  const doorCount = doors.length.toString() as "1" | "2" | "3" | "4";
  const targetKey = doorsToDoorKey(doors);

  const byDoor = TILES_DATA.tiles[doorCount];
  if (!byDoor) return [];

  // Build mapping of source keys to the rotation needed to apply to tiles from that key
  // so they match the targetKey.
  const sourceKeysWithRotation: Array<{ key: string; rotation: number }> = [];
  let current = targetKey;
  for (let k = 0; k < 4; k++) {
    const key = current;
    const rotationToApply = (360 - k * 90) % 360;
    sourceKeysWithRotation.push({ key, rotation: rotationToApply });
    const next = rotateDoorKey(current);
    if (next === targetKey) break; // rotation-invariant; stop enumerating unique keys
    current = next;
  }

  // Determine extra rotations that keep the FINAL door key the same (e.g. NSEW keeps all,
  // NS keeps 0/180). This only applies once we've matched to targetKey.
  const preserveTargetRotations: number[] = [];
  let tmp = targetKey;
  for (let k = 0; k < 4; k++) {
    if (tmp === targetKey) preserveTargetRotations.push((k * 90) % 360);
    tmp = rotateDoorKey(tmp);
  }
  const uniquePreserveRotations = Array.from(new Set(preserveTargetRotations)).sort((a, b) => a - b);

  const variants: TileVariant[] = [];
  for (const { key, rotation } of sourceKeysWithRotation) {
    const tiles = byDoor[key];
    if (!tiles || tiles.length === 0) continue;

    for (const tile of tiles) {
      if (tags && tags.length > 0 && !tags.some((t) => tile.tags.includes(t))) continue;

      // First add the rotation that matches this source key to the target key.
      variants.push({ tile, rotation, sourceDoorKey: key });

      // If the target door key is rotation-invariant for additional rotations, include them too.
      // These are "cosmetic" rotations that keep the same door configuration.
      for (const extra of uniquePreserveRotations) {
        if (extra === 0) continue;
        variants.push({ tile, rotation: (rotation + extra) % 360, sourceDoorKey: key });
      }
    }
  }

  // De-dup identical (tileId, rotation) variants.
  const seen = new Set<string>();
  const deduped: TileVariant[] = [];
  for (const v of variants) {
    const k = `${v.tile.id}@${v.rotation}`;
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(v);
  }
  return deduped;
}

/**
 * Get door directions from a tile template, accounting for rotation.
 * This is the source of truth for what doors a tile has.
 */
export function getDoorDirections(tile: TileTemplate, rotation: number = 0): Direction[] {
  const doors = tile.connections.filter((c) => c.type === "door").map((c) => c.direction as Direction);
  if (rotation === 0) return doors;
  return doors.map((d) => rotateDirection(d, rotation));
}

/**
 * @deprecated Use getDoorDirections instead
 */
export function getRotatedDoorDirections(tile: TileTemplate, rotation: number): Direction[] {
  return getDoorDirections(tile, rotation);
}

/**
 * Get a specific tile template by ID
 */
export function getTileById(id: string): TileTemplate | null {
  for (const doorCount of ["1", "2", "3", "4"] as const) {
    const byDoor = TILES_DATA.tiles[doorCount];
    for (const doorKey of Object.keys(byDoor)) {
      const tiles = byDoor[doorKey];
      const found = tiles.find((t) => t.id === id);
      if (found) return found;
    }
  }

  return null;
}

/**
 * Get all tiles matching certain tags
 */
export function getTilesByTags(tags: string[], matchAll = false): TileTemplate[] {
  const results: TileTemplate[] = [];

  for (const doorCount of ["1", "2", "3", "4"] as const) {
    const byDoor = TILES_DATA.tiles[doorCount];
    for (const doorKey of Object.keys(byDoor)) {
      const tiles = byDoor[doorKey];
      for (const tile of tiles) {
        const hasMatch = matchAll
          ? tags.every((t) => tile.tags.includes(t))
          : tags.some((t) => tile.tags.includes(t));
        if (hasMatch) results.push(tile);
      }
    }
  }

  return results;
}

/**
 * Get a random tile for a door configuration
 */
export function getRandomTile(doors: Direction[], tags?: string[]): TileTemplate | null {
  let candidates = getTilesForDoors(doors);

  if (tags && tags.length > 0) {
    candidates = candidates.filter((t) => tags.some((tag) => t.tags.includes(tag)));
  }

  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/**
 * Get statistics about the tile collection
 */
export function getTileStats(): {
  total: number;
  byDoorCount: Record<number, number>;
  byDoorConfig: Record<string, number>;
  byTag: Record<string, number>;
  byDifficulty: Record<number, number>;
} {
  const stats = {
    total: 0,
    byDoorCount: {} as Record<number, number>,
    byDoorConfig: {} as Record<string, number>,
    byTag: {} as Record<string, number>,
    byDifficulty: {} as Record<number, number>,
  };

  for (const doorCount of ["1", "2", "3", "4"] as const) {
    const count = parseInt(doorCount);
    stats.byDoorCount[count] = 0;

    const byDoor = TILES_DATA.tiles[doorCount];
    for (const doorKey of Object.keys(byDoor)) {
      const tiles = byDoor[doorKey];
      stats.total += tiles.length;
      stats.byDoorCount[count] += tiles.length;
      stats.byDoorConfig[doorKey] = tiles.length;

      for (const tile of tiles) {
        for (const tag of tile.tags) {
          stats.byTag[tag] = (stats.byTag[tag] || 0) + 1;
        }
        stats.byDifficulty[tile.difficulty] = (stats.byDifficulty[tile.difficulty] || 0) + 1;
      }
    }
  }

  return stats;
}

/**
 * Rotate a 2D layout array 90 degrees clockwise
 */
function rotateLayout90(layout: string[]): string[] {
  if (layout.length === 0) return [];
  const height = layout.length;
  const width = layout[0]?.length || 0;
  const rotated: string[] = [];

  // Create rotated array: new[row][col] = old[height-1-col][row]
  for (let row = 0; row < width; row++) {
    let rotatedRow = "";
    for (let col = 0; col < height; col++) {
      const sourceRow = height - 1 - col;
      const sourceCol = row;
      rotatedRow += layout[sourceRow]?.[sourceCol] || " ";
    }
    rotated.push(rotatedRow);
  }

  return rotated;
}

/**
 * Rotate a layout by the specified number of degrees (90, 180, or 270)
 */
function rotateLayout(layout: string[], degrees: number): string[] {
  if (degrees === 0) return layout;
  let rotated = layout;
  const rotations = degrees / 90;
  for (let i = 0; i < rotations; i++) {
    rotated = rotateLayout90(rotated);
  }
  return rotated;
}

/**
 * Render a tile's layout to the console with clear door markers
 * @param tile The tile template to render
 * @param rotation Optional rotation in degrees clockwise (0, 90, 180, or 270)
 */
export function renderTile(tile: TileTemplate, rotation: number = 0): string {
  const layout = rotation !== 0 ? rotateLayout(tile.layout, rotation) : tile.layout;
  const height = layout.length;
  const width = layout[0]?.length || 0;

  // Detect doors by finding floor spaces at edges
  const hasNorthDoor = layout[0]?.includes(".") || false;
  const hasSouthDoor = layout[height - 1]?.includes(".") || false;
  const hasWestDoor = layout.some((row) => row[0] === ".");
  const hasEastDoor = layout.some((row) => row[row.length - 1] === ".");

  const lines: string[] = [];

  // Top border with north door indicator
  if (hasNorthDoor) {
    // Find door position
    const doorStart = layout[0].indexOf(".");
    const doorEnd = layout[0].lastIndexOf(".");
    let topBorder = "┌";
    for (let i = 0; i < width; i++) {
      if (i >= doorStart && i <= doorEnd && layout[0][i] === ".") {
        topBorder += "░";
      } else {
        topBorder += "─";
      }
    }
    topBorder += "┐";
    lines.push(topBorder);
    lines.push(`${"".padStart(Math.floor(width / 2), " ")}▲ N`);
  } else {
    lines.push(`┌${"─".repeat(width)}┐`);
  }

  // Render each row
  for (let rowIdx = 0; rowIdx < height; rowIdx++) {
    const row = layout[rowIdx];
    let rendered = "";

    // West door indicator
    const isWestDoorRow = row[0] === ".";
    if (isWestDoorRow) {
      rendered = "░";
    } else {
      rendered = "│";
    }

    // Render row content
    for (let colIdx = 0; colIdx < row.length; colIdx++) {
      const char = row[colIdx];
      const isEdge = colIdx === 0 || colIdx === row.length - 1 || rowIdx === 0 || rowIdx === height - 1;
      const isDoorOpening = isEdge && char === ".";

      if (isDoorOpening) {
        rendered += "░";
      } else {
        switch (char) {
          case "#":
            rendered += "█";
            break;
          case ".":
            rendered += "·";
            break;
          case "~":
            rendered += "≈";
            break;
          case "T":
            rendered += "♣";
            break;
          case "R":
            rendered += "●";
            break;
          case "P":
            rendered += "○";
            break;
          case "S":
            rendered += "◆";
            break;
          case "D":
            rendered += "▪";
            break;
          case "^":
            rendered += "△";
            break;
          case "*":
            rendered += "✦";
            break;
          case "?":
            rendered += "?";
            break;
          default:
            rendered += char;
        }
      }
    }

    // East door indicator
    const isEastDoorRow = row[row.length - 1] === ".";
    if (isEastDoorRow) {
      rendered += "░";
      // Add direction label on middle row of door
      if (rowIdx === Math.floor(height / 2)) {
        rendered += " E ▶";
      }
    } else {
      rendered += "│";
    }

    // Add west direction label
    if (isWestDoorRow && rowIdx === Math.floor(height / 2)) {
      rendered = "◀ W " + rendered;
    } else if (hasWestDoor) {
      rendered = "    " + rendered;
    }

    lines.push(rendered);
  }

  // Bottom border with south door indicator
  if (hasSouthDoor) {
    let bottomBorder = hasWestDoor ? "    └" : "└";
    const lastRow = layout[height - 1];
    for (let i = 0; i < width; i++) {
      if (lastRow[i] === ".") {
        bottomBorder += "░";
      } else {
        bottomBorder += "─";
      }
    }
    bottomBorder += "┘";
    lines.push(bottomBorder);
    lines.push(`${"".padStart(hasWestDoor ? 4 : 0, " ")}${"".padStart(Math.floor(width / 2), " ")}▼ S`);
  } else {
    lines.push(`${hasWestDoor ? "    " : ""}└${"─".repeat(width)}┘`);
  }

  return lines.join("\n");
}


export function deserializeTile(tile: Tile): TileDeserialized {
  if ("tileTemplateId" in tile) {
    return {
      id: tile.id,
      x: tile.x,
      y: tile.y,
      tileTemplate: getTileById(tile.tileTemplateId)!,
      rotation: tile.rotation ?? 0,
    };
  } else {
    return tile;
  }
}



// =============================================================================
// CLI COMMANDS
// =============================================================================

function cmdList(doorCount?: number, doorConfig?: string): void {

  console.log("\n=== Tile Templates ===\n");

  const doorCounts = doorCount ? [doorCount.toString()] : ["1", "2", "3", "4"];

  for (const dc of doorCounts as ("1" | "2" | "3" | "4")[]) {
    const byDoor = TILES_DATA.tiles[dc];
    if (!byDoor) continue;

    const configs = doorConfig ? [doorConfig] : Object.keys(byDoor);

    for (const config of configs) {
      const tiles = byDoor[config];
      if (!tiles || tiles.length === 0) continue;

      console.log(`\n[${dc} Door${dc === "1" ? "" : "s"}] ${config}:`);
      console.log("─".repeat(40));

      for (const tile of tiles) {
        const tags = tile.tags.length > 0 ? ` (${tile.tags.join(", ")})` : "";
        const diff = tile.difficulty > 0 ? ` ⚠${tile.difficulty}` : "";
        console.log(`  ${tile.id}: ${tile.name}${tags}${diff}`);
      }
    }
  }

  console.log();
}

function cmdShow(id: string): void {
  const tile = getTileById(id);

  if (!tile) {
    console.error(`\n❌ Tile "${id}" not found\n`);
    process.exit(1);
  }

  console.log(`\n=== ${tile.name} ===`);
  console.log(`ID: ${tile.id}`);
  console.log(`Description: ${tile.description}`);
  console.log(`Tags: ${tile.tags.join(", ") || "none"}`);
  console.log(`Difficulty: ${tile.difficulty}`);
  console.log(`\nLayout:`);
  console.log(renderTile(tile));

  if (tile.features.length > 0) {
    console.log("\nFeatures:");
    for (const feat of tile.features) {
      console.log(`  • ${feat.type}: ${feat.name}`);
      if (feat.position) console.log(`    Position: (${feat.position.join(", ")})`);
      if (feat.positions) console.log(`    Positions: ${feat.positions.map((p) => `(${p.join(",")})`).join(" ")}`);
      if (feat.blocking) console.log(`    Blocking: yes`);
      if (feat.hidden) console.log(`    Hidden (DC ${feat.dc})`);
      if (feat.damage) console.log(`    Damage: ${feat.damage}`);
      if (feat.effect) console.log(`    Effect: ${feat.effect}`);
      if (feat.movementCost) console.log(`    Movement cost: ×${feat.movementCost}`);
      if (feat.actions) console.log(`    Actions: ${feat.actions.join(", ")}`);
    }
  }

  console.log();
}

function cmdStats(): void {
  const stats = getTileStats();

  console.log("\n=== Tile Statistics ===\n");
  console.log(`Total tiles: ${stats.total}`);

  console.log("\nBy door count:");
  for (const [count, num] of Object.entries(stats.byDoorCount).sort()) {
    console.log(`  ${count} door${count === "1" ? "" : "s"}: ${num}`);
  }

  console.log("\nBy door configuration:");
  for (const [config, num] of Object.entries(stats.byDoorConfig).sort()) {
    const doors = doorKeyToDoors(config).join(", ");
    console.log(`  ${config} (${doors}): ${num}`);
  }

  console.log("\nBy tag:");
  const sortedTags = Object.entries(stats.byTag).sort((a, b) => b[1] - a[1]);
  for (const [tag, num] of sortedTags) {
    console.log(`  ${tag}: ${num}`);
  }

  console.log("\nBy difficulty:");
  for (const [diff, num] of Object.entries(stats.byDifficulty).sort()) {
    console.log(`  Level ${diff}: ${num}`);
  }

  console.log();
}

function cmdRandom(doorConfig: string, tags?: string[]): void {
  const doors = doorKeyToDoors(doorConfig);
  const tile = getRandomTile(doors, tags);

  if (!tile) {
    console.error(`\n❌ No tiles found for configuration "${doorConfig}"${tags ? ` with tags: ${tags.join(", ")}` : ""}\n`);
    process.exit(1);
  }

  cmdShow(tile.id);
}

function cmdSearch(query: string): void {
  const results: TileTemplate[] = [];
  const lowerQuery = query.toLowerCase();

  for (const doorCount of ["1", "2", "3", "4"] as const) {
    const byDoor = TILES_DATA.tiles[doorCount];
    for (const doorKey of Object.keys(byDoor)) {
      const tiles = byDoor[doorKey];
      for (const tile of tiles) {
        if (
          tile.id.toLowerCase().includes(lowerQuery) ||
          tile.name.toLowerCase().includes(lowerQuery) ||
          tile.description.toLowerCase().includes(lowerQuery) ||
          tile.tags.some((t) => t.toLowerCase().includes(lowerQuery))
        ) {
          results.push(tile);
        }
      }
    }
  }

  if (results.length === 0) {
    console.log(`\nNo tiles found matching "${query}"\n`);
    return;
  }

  console.log(`\n=== Search Results for "${query}" ===\n`);
  console.log(`Found ${results.length} tile${results.length === 1 ? "" : "s"}:\n`);

  for (const tile of results) {
    const tags = tile.tags.length > 0 ? ` (${tile.tags.join(", ")})` : "";
    console.log(`  ${tile.id}: ${tile.name}${tags}`);
    console.log(`    ${tile.description}`);
  }

  console.log();
}

function cmdLegend(): void {

  console.log("\n=== Tile Legend ===\n");
  console.log("Symbol  Rendered  Meaning");
  console.log("─".repeat(40));

  const renders: Record<string, string> = {
    "#": "█",
    ".": " ",
    "~": "≈",
    T: "♣",
    R: "●",
    P: "○",
    S: "◆",
    D: "▪",
    "^": "△",
    "*": "✦",
    "?": "?",
  };

  for (const [symbol, meaning] of Object.entries(TILES_DATA.legend)) {
    const rendered = renders[symbol] || symbol;
    console.log(`  ${symbol}       ${rendered}         ${meaning}`);
  }

  console.log();
}
