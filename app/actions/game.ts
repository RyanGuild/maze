'use server';
import { MazeGraph } from '../lib/generate_maze';
import { 
  saveGameState, 
  loadGameState,
  getDefaultPlayers, 
  loadPlayersData, 
  savePlayersData,
  updatePlayer as updatePlayerKV,
} from '../lib/kv';
import { broadcastUpdate } from '../api/trpc/_router';

export async function createNewGameAction(formData: FormData) {
  const width = parseInt(formData.get('width') as string) || 8;
  const height = parseInt(formData.get('height') as string) || 8;
  const players = parseInt(formData.get('players') as string) || 4;

  const config = {
    gridWidth: width,
    gridHeight: height,
    tileSize: 10,
    players: getDefaultPlayers(players),
  };

  const graph = new MazeGraph(config);
  const serialized = graph.serialize();
  
  const state = {
    initialized: true,
    maze: serialized,
  };

  await saveGameState(state);
  
  // Broadcast update to any subscribers
  broadcastUpdate();
}

export async function updatePlayerAction(formData: FormData) {
  const id = parseInt(formData.get('id') as string);
  const name = formData.get('name') as string;
  const color = formData.get('color') as string;

  const updates: { name?: string; color?: string } = {};
  if (name) updates.name = name;
  if (color) updates.color = color;

  const updated = await updatePlayerKV(id, updates);
  
  if (updated) {
    // Also update player in game state if game is active
    const state = await loadGameState();
    if (state.initialized && state.maze) {
      const playerIndex = state.maze.positions.findIndex((p: any) => p.id === id);
      if (playerIndex !== -1) {
        const configPlayerIndex = state.maze.config.players.findIndex((_p: any, idx: number) => {
          return state.maze?.positions.findIndex((sp: any) => sp.id === id) === idx;
        });
        if (configPlayerIndex !== -1 && state.maze.config.players[configPlayerIndex]) {
          state.maze.config.players[configPlayerIndex] = {
            ...state.maze.config.players[configPlayerIndex],
            ...updates,
          };
          await saveGameState(state);
        }
      }
    }
    
    broadcastUpdate();
  } else {
    throw new Error('Player not found');
  }
}

export async function removePlayerAction(playerId: number) {
  const players = await loadPlayersData();
  const index = players.players.findIndex((p) => p.id === playerId);
  
  if (index === -1) {
    throw new Error('Player not found');
  }
  
  players.players.splice(index, 1);
  await savePlayersData(players);
  
  broadcastUpdate();
}

export async function addPlayerAction() {
  const players = await loadPlayersData();
  const newId = Math.max(...players.players.map((p) => p.id), -1) + 1;
  const newPlayer = {
    id: newId,
    name: `Player ${newId + 1}`,
    color: '⚪',
  };
  
  players.players.push(newPlayer);
  await savePlayersData(players);
  
  broadcastUpdate();
}

