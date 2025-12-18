import { z } from "zod";

// =============================================================================
// SHARED SCHEMAS
// =============================================================================

const DirectionSchema = z.enum(["north", "south", "east", "west"]);

const CoordinateSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
});

// =============================================================================
// PLAYERS.JSON VALIDATORS
// =============================================================================

export const PlayerDataSchema = z.object({
  id: z.number().int().min(0),
  name: z.string().min(1),
  color: z.string().min(1), // Emoji or color string
});



export type PlayerData = z.infer<typeof PlayerDataSchema>;

// =============================================================================
// MAZE_STATE.JSON VALIDATORS
// =============================================================================


// MazeConfig as it appears in SerializedMazeGraph
export const MazeConfigSchema = z.object({
  gridWidth: z.number().int().positive(),
  gridHeight: z.number().int().positive(),
  tileSize: z.number().int().positive(),
  players: z.array(PlayerDataSchema),
});



// Tile as saved in game state
const SavedTileSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  // doors removed - derive from tileTemplateId + rotation instead
  tileTemplateId: z.string(),
  rotation: z.number().int().min(0).max(3),
});

// Encounter schema for move history (simplified version saved in JSON)
// Note: This accepts both the simplified format and EncounterCheck format
// The 'dc' field maps to 'encounterDC' from EncounterCheck, but we store it as 'dc' in JSON
const MoveEncounterSchema = z.object({
  success: z.boolean(),
  criticalSuccess: z.boolean(),
  roll: z.number().int().min(1).max(20),
  dc: z.number().int().min(1).max(30), // Required in saved format
  encounterType: z.enum(["harmless", "hazard", "creature"]).optional(),
  encounterTypeRoll: z.number().int().min(1).max(10).optional(),
  description: z.string().optional(),
  tileId: z.string().optional(), // From EncounterCheck
  tileName: z.string().optional(), // From EncounterCheck
  encounterDC: z.number().int().min(1).max(30).optional(), // From EncounterCheck (alternative name)
})

export const MoveRecordSchema = z.object({
  playerId: z.number().int().min(0),
  playerName: z.string().min(1),
  from: CoordinateSchema,
  to: CoordinateSchema,
  direction: DirectionSchema,
  tilesRevealed: z.number().int().min(0),
  timestamp: z.date(),
  encounter: MoveEncounterSchema.optional(),
});

// Player without position (for UI display where position may be optional)
export const PlayerSchema = z.object({
  id: z.number().int().min(0),
  name: z.string().min(1),
  color: z.string().min(1),
});


export const PlayerPositionSchema = z.object({
  id: z.number().int().min(0),
  x: z.number().int(),
  y: z.number().int(),
});





// =============================================================================
// TILE TEMPLATE SCHEMAS (needed for SerializedNode)
// =============================================================================

const TileFeatureSchema = z.object({
  type: z.enum(["obstacle", "hazard", "terrain", "interactable"]),
  name: z.string(),
  position: z.tuple([z.number().int(), z.number().int()]).optional(),
  positions: z.array(z.tuple([z.number().int(), z.number().int()])).optional(),
  size: z.tuple([z.number().int(), z.number().int()]).optional(),
  radius: z.number().int().positive().optional(),
  blocking: z.boolean().optional(),
  concealment: z.boolean().optional(),
  movementCost: z.number().int().positive().optional(),
  hazard: z.boolean().optional(),
  hidden: z.boolean().optional(),
  dc: z.number().int().positive().optional(),
  damage: z.string().optional(),
  effect: z.string().optional(),
  actions: z.array(z.string()).optional(),
  searchable: z.boolean().optional(),
});

const TileConnectionSchema = z.object({
  type: z.enum(["door", "portal", "catapult"]), // Extensible for future connection types
  direction: DirectionSchema,
  target: CoordinateSchema.optional(), // For portals/catapults that connect to specific coordinates
});

export const TileTemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  tags: z.array(z.string()),
  difficulty: z.number().int().min(0),
  layout: z.array(z.string()).min(1), // Array of strings representing rows
  features: z.array(TileFeatureSchema),
  connections: z.array(TileConnectionSchema), // Connections to other tiles (doors, portals, etc.)
  encounterDC: z.number().int().positive().optional(),
});

// Serialized node in maze graph
export const MazeNodeSchema = z.object({
  id: z.string(),
  x: z.number().int(),
  y: z.number().int(),
  tileTemplateId: z.string().optional(),
});

// Serialized maze graph
// Players in serialized format always have x/y positions
export const SerializedSaveDataSchema = z.object({
  config: MazeConfigSchema,
  positions: z.array(PlayerPositionSchema),
  nodes: z.array(MazeNodeSchema),
  moveHistory: z.array(MoveRecordSchema),
});


export const TileSerializedSchema = z.object({
  id: z.string(),
  x: z.number().int(),
  y: z.number().int(),
  tileTemplateId: z.string(),
  rotation: z.number().int().min(0).max(3),
});

export const TileDeserializedSchema = z.object({
  id: z.string(),
  x: z.number().int(),
  y: z.number().int(),
  tileTemplate: TileTemplateSchema,
  rotation: z.number().int().min(0).max(3),
});

export const TileSchema = z.union([TileSerializedSchema, TileDeserializedSchema]);


// Export types with simple names (for general use)
export type Player = z.infer<typeof PlayerSchema>;
export type PlayerPosition = z.infer<typeof PlayerPositionSchema>;
export type MoveRecord = z.infer<typeof MoveRecordSchema>;
export type MoveEncounter = z.infer<typeof MoveEncounterSchema>;
export type MazeConfig = z.infer<typeof MazeConfigSchema>;
export type MazeNode = z.infer<typeof MazeNodeSchema>;
export type SerializedSaveData = z.infer<typeof SerializedSaveDataSchema>;
export type TileTemplate = z.infer<typeof TileTemplateSchema>;
export type TileFeature = z.infer<typeof TileFeatureSchema>;
export type TileConnection = z.infer<typeof TileConnectionSchema>;
export type TilesData = z.infer<typeof TilesDataSchema>;
export type TileSerialized = z.infer<typeof TileSerializedSchema>;
export type TileDeserialized = z.infer<typeof TileDeserializedSchema>;
export type Tile = z.infer<typeof TileSchema>;

// =============================================================================
// TILES.JSON VALIDATORS
// =============================================================================

const TilesByDoorConfigSchema = z.record(z.string(), z.array(TileTemplateSchema));

export const TilesDataSchema = z.object({
  $schema: z.string().optional(),
  version: z.string(),
  tileSize: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    unit: z.string(),
  }),
  legend: z.record(z.string(), z.string()),
  tiles: z.object({
    "1": TilesByDoorConfigSchema,
    "2": TilesByDoorConfigSchema,
    "3": TilesByDoorConfigSchema,
    "4": TilesByDoorConfigSchema,
  }),
});

