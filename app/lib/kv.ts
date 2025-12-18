import { kv } from '@vercel/kv';
import type { SerializedSaveData } from './validators.js';

// KV Keys
const KEYS = {
  gameState: 'maze:state',
  players: 'maze:players',
  tiles: 'maze:tiles',
  gamesList: (userId?: string) => userId ? `user:${userId}:games` : 'games:list',
  gameStateById: (gameId: string) => `game:${gameId}:state`,
  gamePlayersById: (gameId: string) => `game:${gameId}:players`,
} as const;

// =============================================================================
// Game List Management
// =============================================================================

export interface GameMetadata {
  id: string;
  name: string;
  createdAt: string;
  lastPlayedAt: string;
  playerCount: number;
  tilesRevealed: number;
}

export async function listGames(userId?: string): Promise<GameMetadata[]> {
  try {
    const games = await kv.get<GameMetadata[]>(KEYS.gamesList(userId));
    return games || [];
  } catch (error) {
    console.error('Error listing games:', error);
    return [];
  }
}

export async function createGame(name: string, userId?: string): Promise<string> {
  const gameId = `game_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const metadata: GameMetadata = {
    id: gameId,
    name,
    createdAt: new Date().toISOString(),
    lastPlayedAt: new Date().toISOString(),
    playerCount: 0,
    tilesRevealed: 0,
  };
  
  try {
    // Save to game list
    const games = await listGames(userId);
    games.push(metadata);
    await kv.set(KEYS.gamesList(userId), games);
    
    // Initialize empty game state
    await kv.set(KEYS.gameStateById(gameId), { initialized: false });
    
    return gameId;
  } catch (error) {
    console.error('Error creating game:', error);
    throw error;
  }
}

export async function deleteGame(gameId: string, userId?: string): Promise<void> {
  try {
    const games = await listGames(userId);
    const filtered = games.filter(g => g.id !== gameId);
    await kv.set(KEYS.gamesList(userId), filtered);
    await kv.del(KEYS.gameStateById(gameId));
    await kv.del(KEYS.gamePlayersById(gameId));
  } catch (error) {
    console.error('Error deleting game:', error);
    throw error;
  }
}

export async function updateGameMetadata(gameId: string, updates: Partial<GameMetadata>, userId?: string): Promise<void> {
  try {
    const games = await listGames(userId);
    const index = games.findIndex(g => g.id === gameId);
    if (index !== -1) {
      games[index] = { ...games[index], ...updates, lastPlayedAt: new Date().toISOString() };
      await kv.set(KEYS.gamesList(userId), games);
    }
  } catch (error) {
    console.error('Error updating game metadata:', error);
    throw error;
  }
}

// =============================================================================
// Game State Storage (with gameId support)
// =============================================================================

export interface GameState {
  initialized: boolean;
  maze?: SerializedSaveData;
}

export async function loadGameState(gameId?: string): Promise<GameState> {
  try {
    const key = gameId ? KEYS.gameStateById(gameId) : KEYS.gameState;
    const data = await kv.get<GameState>(key);
    if (!data) {
      return { initialized: false };
    }
    return data;
  } catch (error) {
    console.error('Error loading game state from KV:', error);
    return { initialized: false };
  }
}

export async function saveGameState(stateOrGameId: GameState | string, state?: GameState): Promise<void> {
  try {
    // Support both old signature and new signature
    let key: string;
    let dataToSave: GameState;
    
    if (typeof stateOrGameId === 'string') {
      // New signature: saveGameState(gameId, state)
      key = KEYS.gameStateById(stateOrGameId);
      dataToSave = state!;
    } else {
      // Old signature: saveGameState(state) - for backwards compatibility
      key = KEYS.gameState;
      dataToSave = stateOrGameId;
    }
    
    await kv.set(key, dataToSave);
  } catch (error) {
    console.error('Error saving game state to KV:', error);
    throw error;
  }
}

// =============================================================================
// Players Storage
// =============================================================================

export interface PlayersData {
  players: Array<{
    id: number;
    name: string;
    color: string;
  }>;
}

const DEFAULT_PLAYERS: PlayersData = {
  players: [
    { id: 0, name: 'Player 1', color: '🔴' },
    { id: 1, name: 'Player 2', color: '🔵' },
    { id: 2, name: 'Player 3', color: '🟢' },
    { id: 3, name: 'Player 4', color: '🟡' },
    { id: 4, name: 'Player 5', color: '🟣' },
    { id: 5, name: 'Player 6', color: '🟠' },
  ],
};

export function getDefaultPlayers(count: number): Array<{ id: number; name: string; color: string }> {
  const colors = ['🔴', '🔵', '🟢', '🟡', '🟣', '🟠', '⚪', '🩷', '🩵', '🟤'];
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    name: `Player ${i + 1}`,
    color: colors[i % colors.length],
  }));
}

export async function loadPlayersData(gameId?: string): Promise<PlayersData> {
  try {
    const key = gameId ? KEYS.gamePlayersById(gameId) : KEYS.players;
    const data = await kv.get<PlayersData>(key);
    if (!data) {
      // Initialize with defaults if not exists
      await savePlayersData(gameId, DEFAULT_PLAYERS);
      return DEFAULT_PLAYERS;
    }
    return data;
  } catch (error) {
    console.error('Error loading players data from KV:', error);
    return DEFAULT_PLAYERS;
  }
}

export async function savePlayersData(dataOrGameId: PlayersData | string | undefined, data?: PlayersData): Promise<void> {
  try {
    // Support both old signature and new signature
    let key: string;
    let dataToSave: PlayersData;
    
    if (typeof dataOrGameId === 'string') {
      // New signature: savePlayersData(gameId, data)
      key = KEYS.gamePlayersById(dataOrGameId);
      dataToSave = data!;
    } else if (dataOrGameId === undefined && data) {
      // New signature with undefined gameId: savePlayersData(undefined, data)
      key = KEYS.players;
      dataToSave = data;
    } else {
      // Old signature: savePlayersData(data)
      key = KEYS.players;
      dataToSave = dataOrGameId as PlayersData;
    }
    
    await kv.set(key, dataToSave);
  } catch (error) {
    console.error('Error saving players data to KV:', error);
    throw error;
  }
}

export async function updatePlayer(
  id: number,
  updates: { name?: string; color?: string },
  gameId?: string
): Promise<boolean> {
  try {
    const data = await loadPlayersData(gameId);
    const playerIndex = data.players.findIndex((p) => p.id === id);
    if (playerIndex === -1) {
      return false;
    }
    data.players[playerIndex] = { ...data.players[playerIndex], ...updates };
    await savePlayersData(gameId, data);
    return true;
  } catch (error) {
    console.error('Error updating player:', error);
    return false;
  }
}

// =============================================================================
// Tiles Storage
// =============================================================================

export interface TilesData {
  $schema?: string;
  version: string;
  tileSize: {
    width: number;
    height: number;
    unit: string;
  };
  legend: Record<string, string>;
  tiles: {
    '1': Record<string, unknown[]>;
    '2': Record<string, unknown[]>;
    '3': Record<string, unknown[]>;
    '4': Record<string, unknown[]>;
  };
}

export async function loadTilesData(): Promise<TilesData | { error: string }> {
  try {
    const data = await kv.get<TilesData>(KEYS.tiles);
    if (!data) {
      // Try to load from file as fallback for initial migration
      try {
        const fs = await import('fs/promises');
        const path = await import('path');
        const filePath = path.join(process.cwd(), 'data', 'tiles.json');
        const fileData = await fs.readFile(filePath, 'utf-8');
        const parsed = JSON.parse(fileData) as TilesData;
        // Save to KV for future use
        await kv.set(KEYS.tiles, parsed);
        return parsed;
      } catch (fileError) {
        console.error('Error loading tiles from file:', fileError);
        return { error: 'Failed to load tiles' };
      }
    }
    return data;
  } catch (error) {
    console.error('Error loading tiles data from KV:', error);
    return { error: 'Failed to load tiles' };
  }
}

export async function saveTilesData(data: TilesData): Promise<void> {
  try {
    await kv.set(KEYS.tiles, data);
  } catch (error) {
    console.error('Error saving tiles data to KV:', error);
    throw error;
  }
}

