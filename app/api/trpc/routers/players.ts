import { z } from 'zod';
import { router, publicProcedure } from '../_trpc';
import {
  loadPlayersData,
  savePlayersData,
  updatePlayer as updatePlayerKV,
  loadGameState,
  saveGameState,
} from '../../../lib/kv';
import { broadcastUpdate } from './game';

export const playersRouter = router({
  list: publicProcedure.query(async () => {
    const data = await loadPlayersData();
    return { success: true, data };
  }),

  add: publicProcedure.mutation(async () => {
    const players = await loadPlayersData();
    const newId = Math.max(...players.players.map((p) => p.id), -1) + 1;
    const newPlayer = {
      id: newId,
      name: `Player ${newId + 1}`,
      color: '⚪',
    };
    players.players.push(newPlayer);
    await savePlayersData(players);
    setImmediate(() => broadcastUpdate());
    return { success: true, data: players };
  }),

  update: publicProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().optional(),
        color: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { id, ...updates } = input;
      const updated = await updatePlayerKV(id, updates);
      if (updated) {
        const state = await loadGameState();
        if (state.initialized && state.maze) {
          const playerIndex = state.maze.positions.findIndex((p) => p.id === id);
          if (playerIndex !== -1) {
            // Update player in config
            const configPlayerIndex = state.maze.config.players.findIndex((p, idx) => {
              return state.maze?.positions.findIndex(sp => sp.id === id) === idx;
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
        const data = await loadPlayersData();
        setImmediate(() => broadcastUpdate());
        return { success: true, data: { players: data.players } };
      } else {
        throw new Error('Player not found');
      }
    }),

  remove: publicProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const players = await loadPlayersData();
      const index = players.players.findIndex((p) => p.id === input.id);
      if (index === -1) {
        throw new Error('Player not found');
      }
      players.players.splice(index, 1);
      await savePlayersData(players);
      setImmediate(() => broadcastUpdate());
      return { success: true, data: players };
    }),
});

