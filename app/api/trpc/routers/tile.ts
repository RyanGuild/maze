import { z } from 'zod';
import { router, publicProcedure } from '../_trpc';
import { loadGameState } from '../../../lib/kv';
import { reconstructGrid } from '../../../lib/game-state';
import { getEncounterDC, getDoorDirections } from '../../../lib/tiles';
import { SWAMP_ENCOUNTERS, DEFAULT_ENCOUNTERS } from '../../../lib/encounters';

export const tileRouter = router({
  validMoves: publicProcedure
    .input(z.object({ playerId: z.number() }))
    .query(async ({ input }) => {
      const state = await loadGameState();
      if (!state.initialized) {
        throw new Error('No game in progress');
      }

      const graph = reconstructGrid(state);
      const validMoveNodeIds = graph.getValidPlayerMoves(input.playerId);
      
      const validMoves: Array<{ x: number; y: number; direction: 'north' | 'south' | 'east' | 'west' }> = [];
      const player = graph.getPlayers().find((p) => p.id === input.playerId);
      
      if (!player) {
        return validMoves;
      }

      const DIRECTION_DELTA = {
        north: { dx: 0, dy: -1 },
        south: { dx: 0, dy: 1 },
        east: { dx: 1, dy: 0 },
        west: { dx: -1, dy: 0 },
      };

      for (const nodeId of validMoveNodeIds) {
        const parts = nodeId.split(',');
        if (parts.length !== 2) continue;
        
        const x = Number(parts[0]);
        const y = Number(parts[1]);
        
        if (isNaN(x) || isNaN(y)) continue;
        
        const dx = x - player.x;
        const dy = y - player.y;
        
        let direction: 'north' | 'south' | 'east' | 'west' | null = null;
        if (dx === 0 && dy === -1) direction = 'north';
        else if (dx === 0 && dy === 1) direction = 'south';
        else if (dx === 1 && dy === 0) direction = 'east';
        else if (dx === -1 && dy === 0) direction = 'west';
        
        if (direction) {
          validMoves.push({ x, y, direction });
        }
      }

      return validMoves;
    }),

  tile: publicProcedure
    .input(
      z.object({
        x: z.number(),
        y: z.number(),
      })
    )
    .query(async ({ input }) => {
      const state = await loadGameState();
      if (!state.initialized) {
        throw new Error('No game in progress');
      }

      const graph = reconstructGrid(state);
      const maze = graph.getMaze();
      const nodeId = graph.getNodeId(input.x, input.y);
      const node = maze.getNodeAttributes(nodeId) as any;

      if (!node || !node.tileTemplate) {
        throw new Error('Tile not found or not revealed');
      }

      const players = graph.getPlayers();
      const playersHere = players.filter((p) => p.x === input.x && p.y === input.y);

      let terrain = 'dungeon';
      if (node.tileTemplate) {
        const tags = node.tileTemplate.tags.map((t) => t.toLowerCase());
        if (tags.some((t) => t.includes('swamp') || t.includes('water') || t.includes('bog'))) {
          terrain = 'swamp';
        }
      }

      const encounterTable = terrain === 'swamp' ? SWAMP_ENCOUNTERS : DEFAULT_ENCOUNTERS;
      const encounterDC = node.tileTemplate ? getEncounterDC(node.tileTemplate) : 14;

      const rotation = node.rotation ?? 0;
      const doors = getDoorDirections(node.tileTemplate, rotation);

      return {
        tile: {
          x: node.x,
          y: node.y,
          doors,
          tileTemplateId: node.tileTemplate.id,
          rotation,
        },
        template: node.tileTemplate || null,
        players: playersHere.map((p) => ({
          id: p.id,
          name: p.name,
          x: p.x,
          y: p.y,
          color: p.color,
        })),
        encounter: {
          dc: encounterDC,
          terrain: encounterTable.terrain,
          tables: {
            harmless: encounterTable.harmless,
            hazards: encounterTable.hazards,
            creatures: encounterTable.creatures,
          },
        },
      };
    }),
});

