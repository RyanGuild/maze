import type { TileTemplate } from '../../tools/shared/validators';

export type Direction = 'north' | 'south' | 'east' | 'west';

/**
 * Rotate a direction 90 degrees clockwise
 */
function rotateDirection90(dir: Direction): Direction {
  const rotation: Record<Direction, Direction> = {
    north: 'east',
    east: 'south',
    south: 'west',
    west: 'north',
  };
  return rotation[dir];
}

/**
 * Rotate a direction by the specified number of degrees (clockwise)
 */
function rotateDirection(dir: Direction, degrees: number): Direction {
  const normalized = ((degrees % 360) + 360) % 360;
  if (normalized === 0) return dir;
  if (normalized === 90) return rotateDirection90(dir);
  if (normalized === 180) return rotateDirection90(rotateDirection90(dir));
  if (normalized === 270) return rotateDirection90(rotateDirection90(rotateDirection90(dir)));
  throw new Error(`Invalid rotation degrees: ${degrees}`);
}

/**
 * Get door directions from a tile template, accounting for rotation.
 * This derives doors from the tile template's connections.
 */
export function getDoorDirections(tile: TileTemplate, rotation: number = 0): Direction[] {
  // Extract door connections from the template
  const doors = tile.connections
    ?.filter((c) => c.type === 'door')
    .map((c) => c.direction as Direction) || [];
  
  if (rotation === 0) return doors;
  
  // Apply rotation to each door direction
  return doors.map((d) => rotateDirection(d, rotation));
}

/**
 * Find a tile template by ID from the tiles data structure
 */
export function findTileTemplate(
  tilesData: any,
  tileTemplateId: string
): TileTemplate | null {
  if (!tilesData || !tilesData.tiles) return null;
  
  // Search through all door count categories (1, 2, 3, 4)
  for (const doorCount of ['1', '2', '3', '4'] as const) {
    const byDoor = tilesData.tiles[doorCount];
    if (!byDoor) continue;
    
    // Search through all door configurations
    for (const doorKey of Object.keys(byDoor)) {
      const templates = byDoor[doorKey];
      const found = templates.find((t: TileTemplate) => t.id === tileTemplateId);
      if (found) return found;
    }
  }
  
  return null;
}

