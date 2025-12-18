import { z } from 'zod';
import { observable } from '@trpc/server/observable';
import { router, publicProcedure } from '../_trpc';
import { MazeGraph, DIRECTION_DELTA, ALL_DIRECTIONS, type Direction } from '../../../lib/generate_maze';
import { getEncounterDC, getDoorDirections, getTileById } from '../../../lib/tiles';
import {
  checkEncounterWithDC,
  getRandomEncounterDescription,
  SWAMP_ENCOUNTERS,
  DEFAULT_ENCOUNTERS,
  type EncounterCheck,
} from '../../../lib/encounters';
import type { MoveRecord } from '../../../lib/validators';
import {
  loadGameState,
  saveGameState,
  loadPlayersData,
  loadTilesData,
  getDefaultPlayers,
} from '../../../lib/kv';
import { reconstructGrid, gridToState } from '../../../lib/game-state';
import { debugLog } from '../../../lib/debug';

// Store for subscription observers
const subscribers = new Set<{
  next: (data: { players: unknown; maze_state: unknown; tiles: unknown }) => void;
  error: (error: Error) => void;
  complete: () => void;
}>();

function notifySubscribers(data: { players: unknown; maze_state: unknown; tiles: unknown }) {
  subscribers.forEach((subscriber) => {
    try {
      subscriber.next(data);
    } catch (error) {
      subscriber.error(error as Error);
    }
  });
}

async function loadGameData() {
  const [mazeStateRaw, playersData, tilesData] = await Promise.all([
    loadGameState().catch(() => ({ error: "Failed to load maze state" })),
    loadPlayersData().catch(() => ({ error: "Failed to load players" })),
    loadTilesData().catch(() => ({ error: "Failed to load tiles" })),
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
        console.log(`[API] Fixed missing tiles`);
        await saveGameState(rebuiltState);
        mazeState = rebuiltState;
        notifySubscribers({
          players: playersData,
          maze_state: rebuiltState,
          tiles: tilesData,
        });
      }
    } catch (error) {
      console.error("Error reconstructing grid for update:", error);
      mazeState = mazeStateRaw;
    }
  }

  return {
    players: playersData,
    maze_state: mazeState,
    tiles: tilesData,
  };
}

export function broadcastUpdate() {
  loadGameData().then((data) => {
    notifySubscribers(data);
  }).catch((error) => {
    console.error("Error broadcasting update:", error);
  });
}

async function createNewGame(options: {
  width?: number;
  height?: number;
  players?: number;
}): Promise<any> {
  const playerCount = options.players ?? 4;

  const config = {
    gridWidth: options.width ?? 8,
    gridHeight: options.height ?? 8,
    tileSize: 10,
    players: getDefaultPlayers(playerCount),
  };

  const graph = new MazeGraph(config);
  return graph.serialize();
}

export async function performMove(
  gameId: string,
  playerId: number,
  direction: Direction
): Promise<{ success: boolean; message: string; encounter?: EncounterCheck }> {
  const state = await loadGameState(gameId);

  if (!state.initialized) {
    return { success: false, message: "No game in progress" };
  }

  const graph = reconstructGrid(state);
  const players = graph.getPlayers();
  const player = players.find((p) => p.id === playerId);

  if (!player) {
    return { success: false, message: `Player ${playerId} not found` };
  }

  const dir = direction.toLowerCase() as Direction;
  if (!ALL_DIRECTIONS.includes(dir)) {
    return { success: false, message: `Invalid direction: ${direction}` };
  }

  const validMoves = graph.getValidPlayerMoves(playerId);
  const delta = DIRECTION_DELTA[dir];
  const newX = player.x + delta.dx;
  const newY = player.y + delta.dy;
  const newNodeId = graph.getNodeId(newX, newY);

  debugLog("performMove:entry", "Starting move", { gameId, playerId, direction: dir, from: `${player.x},${player.y}`, to: `${newX},${newY}`, validMoves: validMoves.length }, "A");

  if (!validMoves.includes(newNodeId)) {
    return { success: false, message: `Cannot move ${dir} - no door there or out of bounds` };
  }

  const maze = graph.getMaze();
  const destNode = maze.getNodeAttributes(newNodeId);
  const wasRevealed = destNode?.tileTemplateId !== undefined;

  const fromX = player.x;
  const fromY = player.y;

  try {
    graph.movePlayerToNode(playerId, newNodeId);
  } catch (error) {
    debugLog("performMove:error", "Move failed", { error: String(error) }, "A");
    return { success: false, message: `Cannot move: ${String(error)}` };
  }
  
  const connectivityAfterMove = graph.isMazeConnected();
  debugLog("performMove:afterMove", "Move completed", { newNodeId, wasRevealed, connectivityAfterMove }, "A");

  let tilesRevealedBefore = 0;
  for (const nodeId of maze.nodes()) {
    const node = maze.getNodeAttributes(nodeId) as any;
    if (node?.tileTemplate) {
      tilesRevealedBefore++;
    }
  }
  
  const newState = gridToState(graph, state);
  
  const graphAfter = reconstructGrid(newState);
  const mazeAfter = graphAfter.getMaze();
  let tilesRevealedAfter = 0;
  for (const nodeId of mazeAfter.nodes()) {
    const node = mazeAfter.getNodeAttributes(nodeId) as any;
    if (node?.tileTemplate) {
      tilesRevealedAfter++;
    }
  }

  const updatedPlayer = graph.getPlayers().find((p) => p.id === playerId);
  if (!updatedPlayer) {
    return { success: false, message: "Player not found after move" };
  }

  const moveRecord: MoveRecord = {
    playerId: player.id,
    playerName: player.name,
    from: { x: fromX, y: fromY },
    to: { x: updatedPlayer.x, y: updatedPlayer.y },
    direction: dir,
    tilesRevealed: tilesRevealedAfter - tilesRevealedBefore,
    timestamp: new Date(),
  };

  const revealedNode = maze.getNodeAttributes(newNodeId);
  let encounterResult: EncounterCheck | undefined;

  if (!wasRevealed && revealedNode?.tileTemplateId) {
    const tileTemplate = getTileById(revealedNode.tileTemplateId);
    if (!tileTemplate) {
      return { success: false, message: `Tile template not found for node ${newNodeId}` };
    }
    const encounterDC = getEncounterDC(tileTemplate);
    encounterResult = checkEncounterWithDC(encounterDC, tileTemplate.name);
    
    let description: string | undefined;
    if (encounterResult.success && encounterResult.encounterType) {
      const tags = tileTemplate.tags.map((t) => t.toLowerCase());
      const terrain = tags.some((t) => t.includes('swamp') || t.includes('water') || t.includes('bog')) 
        ? 'swamp' 
        : 'dungeon';
      description = getRandomEncounterDescription(encounterResult.encounterType, terrain);
    }
    
    moveRecord.encounter = {
      success: encounterResult.success,
      criticalSuccess: encounterResult.criticalSuccess,
      roll: encounterResult.roll,
      dc: encounterResult.encounterDC,
      encounterType: encounterResult.encounterType,
      encounterTypeRoll: encounterResult.encounterTypeRoll,
      description,
      tileId: encounterResult.tileId,
      tileName: encounterResult.tileName,
    };
  }

  if (newState.maze) {
    newState.maze.moveHistory.push(moveRecord);
  }
  await saveGameState(gameId, newState);

  return {
    success: true,
    message: `${player.name} moved ${dir} to (${updatedPlayer.x}, ${updatedPlayer.y})`,
    encounter: encounterResult,
  };
}

export const gameRouter = router({
  new: publicProcedure
    .input(
      z.object({
        width: z.number().optional(),
        height: z.number().optional(),
        players: z.number().optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        console.log('[tRPC] Creating new game with input:', input);
        const serialized = await createNewGame(input);
        const state = {
          initialized: true,
          maze: serialized,
        };
        await saveGameState(state);
        console.log('[tRPC] Game created successfully, broadcasting update');
        setImmediate(() => broadcastUpdate());
        return { success: true, data: state };
      } catch (error) {
        console.error('[tRPC] Error creating new game:', error);
        throw error;
      }
    }),

  state: publicProcedure.query(async () => {
    const state = await loadGameState();
    return { success: true, data: state };
  }),

  subscribe: publicProcedure.subscription(() => {
    return observable<{ players: unknown; maze_state: unknown; tiles: unknown }>((emit) => {
      const subscriber = {
        next: (data: { players: unknown; maze_state: unknown; tiles: unknown }) => {
          emit.next(data);
        },
        error: (error: Error) => {
          emit.error(error);
        },
        complete: () => {
          emit.complete();
        },
      };

      subscribers.add(subscriber);

      loadGameData().then((data) => {
        emit.next(data);
      }).catch((error) => {
        emit.error(error);
      });

      return () => {
        subscribers.delete(subscriber);
      };
    });
  }),
});
