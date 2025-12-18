import { z } from 'zod';
import { router, publicProcedure } from './_trpc';
import { 
  loadGameState,
  saveGameState,
  loadPlayersData,
  savePlayersData,
  updatePlayer as updatePlayerKV,
  getDefaultPlayers,
  listGames,
  createGame,
  deleteGame,
  updateGameMetadata,
  type GameMetadata,
} from '../../lib/kv';
import { MazeGraph, type Direction, ALL_DIRECTIONS } from '../../lib/generate_maze';
import { reconstructGrid, gridToState } from '../../lib/game-state';
import { performMove } from './routers/game';
import { getEncounterDC, getDoorDirections } from '../../lib/tiles';
import { SWAMP_ENCOUNTERS, DEFAULT_ENCOUNTERS } from '../../lib/encounters';
import { EventEmitter } from 'events';

// Event emitter for broadcasting updates
const ee = new EventEmitter();

export interface GameData {
  players: any;
  maze_state: any;
}

async function loadGameData(gameId: string): Promise<GameData> {
  const [mazeStateRaw, playersData] = await Promise.all([
    loadGameState(gameId).catch(() => ({ error: "Failed to load maze state" })),
    loadPlayersData(gameId).catch(() => ({ error: "Failed to load players" })),
  ]);

  let mazeState = mazeStateRaw;
  if (mazeStateRaw && !('error' in mazeStateRaw) && mazeStateRaw.initialized) {
    try {
      const graph = reconstructGrid(mazeStateRaw);
      const maze = graph.getMaze();
      const players = graph.getPlayers();
      
      const hadMissingTiles = players.some((p) => {
        const nodeId = graph.getNodeId(p.x, p.y);
        const node = maze.getNodeAttributes(nodeId) as any;
        return !node?.tileTemplate;
      });
      
      if (hadMissingTiles) {
        for (const player of players) {
          const nodeId = graph.getNodeId(player.x, player.y);
          const node = maze.getNodeAttributes(nodeId) as any;
          if (node && !node.tileTemplate) {
            graph.assignTileToNode(player.x, player.y, players);
          }
        }
        
        const rebuiltState = gridToState(graph, mazeStateRaw);
        console.log(`[API] Fixed missing tiles for game ${gameId}`);
        await saveGameState(gameId, rebuiltState);
        mazeState = rebuiltState;
      }
    } catch (error) {
      console.error("Error reconstructing grid for update:", error);
      mazeState = mazeStateRaw;
    }
  }

  return {
    players: playersData,
    maze_state: mazeState,
  };
}

export function broadcastUpdate(gameId: string) {
  loadGameData(gameId).then((data) => {
    ee.emit(`update:${gameId}`, data);
  }).catch((error) => {
    console.error("Error broadcasting update:", error);
  });
}

export const appRouter = router({
  // Game list management
  listGames: publicProcedure
    .input(z.object({ userId: z.string().optional() }).optional())
    .query(async ({ input }) => {
      const games = await listGames(input?.userId);
      return { success: true, games };
    }),

  createGame: publicProcedure
    .input(z.object({ 
      name: z.string().min(1), 
      userId: z.string().optional() 
    }))
    .mutation(async ({ input }) => {
      const gameId = await createGame(input.name, input.userId);
      return { success: true, gameId };
    }),

  deleteGame: publicProcedure
    .input(z.object({ 
      gameId: z.string(), 
      userId: z.string().optional() 
    }))
    .mutation(async ({ input }) => {
      await deleteGame(input.gameId, input.userId);
      return { success: true };
    }),

  // Single subscription for all game data using async generator
  subscribe: publicProcedure
    .input(z.object({ gameId: z.string() }))
    .subscription(async function* ({ input }) {
      // Send initial data
      yield await loadGameData(input.gameId);

      // Set up listener for updates
      const onUpdate = (data: GameData) => {
        return data;
      };

      // Use async iteration with event emitter
      while (true) {
        const data: GameData = await new Promise((resolve) => {
          ee.once(`update:${input.gameId}`, resolve);
        });
        yield data;
      }
    }),

  // Game mutations
  newGame: publicProcedure
    .input(
      z.object({
        gameId: z.string(),
        width: z.number().optional(),
        height: z.number().optional(),
        players: z.number().optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        const playerCount = input.players ?? 4;
        const config = {
          gridWidth: input.width ?? 8,
          gridHeight: input.height ?? 8,
          tileSize: 10,
          players: getDefaultPlayers(playerCount),
        };

        const graph = new MazeGraph(config);
        const serialized = graph.serialize();
        const state = {
          initialized: true,
          maze: serialized,
        };
        
        await saveGameState(input.gameId, state);
        
        // Update game metadata
        await updateGameMetadata(input.gameId, {
          playerCount,
          tilesRevealed: 0,
        });
        
        setImmediate(() => broadcastUpdate(input.gameId));
        return { success: true };
      } catch (error) {
        console.error('[tRPC] Error creating new game:', error);
        throw error;
      }
    }),

  // Move mutation
  move: publicProcedure
    .input(
      z.object({
        gameId: z.string(),
        playerId: z.number(),
        direction: z.enum(['north', 'south', 'east', 'west']),
      })
    )
    .mutation(async ({ input }) => {
      const result = await performMove(input.gameId, input.playerId, input.direction);
      setImmediate(() => broadcastUpdate(input.gameId));
      return result;
    }),

  // Valid moves query (for drag and drop UI)
  validMoves: publicProcedure
    .input(z.object({ gameId: z.string(), playerId: z.number() }))
    .query(async ({ input }) => {
      const state = await loadGameState(input.gameId);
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

  // Tile detail query
  tile: publicProcedure
    .input(
      z.object({
        gameId: z.string(),
        x: z.number(),
        y: z.number(),
      })
    )
    .query(async ({ input }) => {
      const state = await loadGameState(input.gameId);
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
        const tags = node.tileTemplate.tags.map((t: string) => t.toLowerCase());
        if (tags.some((t: string) => t.includes('swamp') || t.includes('water') || t.includes('bog'))) {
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

  // Player mutations
  addPlayer: publicProcedure
    .input(z.object({ gameId: z.string() }))
    .mutation(async ({ input }) => {
      const players = await loadPlayersData(input.gameId);
      const newId = Math.max(...players.players.map((p) => p.id), -1) + 1;
      const newPlayer = {
        id: newId,
        name: `Player ${newId + 1}`,
        color: '⚪',
      };
      players.players.push(newPlayer);
      await savePlayersData(input.gameId, players);
      setImmediate(() => broadcastUpdate(input.gameId));
      return { success: true };
    }),

  updatePlayer: publicProcedure
    .input(
      z.object({
        gameId: z.string(),
        id: z.number(),
        name: z.string().optional(),
        color: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { gameId, id, ...updates } = input;
      const updated = await updatePlayerKV(id, updates, gameId);
      if (updated) {
        const state = await loadGameState(gameId);
        if (state.initialized && state.maze) {
          const playerIndex = state.maze.positions.findIndex((p) => p.id === id);
          if (playerIndex !== -1) {
            const configPlayerIndex = state.maze.config.players.findIndex((p, idx) => {
              return state.maze?.positions.findIndex(sp => sp.id === id) === idx;
            });
            if (configPlayerIndex !== -1 && state.maze.config.players[configPlayerIndex]) {
              state.maze.config.players[configPlayerIndex] = {
                ...state.maze.config.players[configPlayerIndex],
                ...updates,
              };
              await saveGameState(gameId, state);
            }
          }
        }
        setImmediate(() => broadcastUpdate(gameId));
        return { success: true };
      } else {
        throw new Error('Player not found');
      }
    }),

  removePlayer: publicProcedure
    .input(z.object({ gameId: z.string(), id: z.number() }))
    .mutation(async ({ input }) => {
      const players = await loadPlayersData(input.gameId);
      const index = players.players.findIndex((p) => p.id === input.id);
      if (index === -1) {
        throw new Error('Player not found');
      }
      players.players.splice(index, 1);
      await savePlayersData(input.gameId, players);
      setImmediate(() => broadcastUpdate(input.gameId));
      return { success: true };
    }),
});

export type AppRouter = typeof appRouter;

