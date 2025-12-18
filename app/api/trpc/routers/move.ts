import { z } from 'zod';
import { router, publicProcedure } from '../_trpc';
import { performMove } from './game';
import { broadcastUpdate } from './game';

export const moveRouter = router({
  move: publicProcedure
    .input(
      z.object({
        playerId: z.number(),
        direction: z.enum(['north', 'south', 'east', 'west']),
      })
    )
    .mutation(async ({ input }) => {
      const result = await performMove(input.playerId, input.direction);
      setImmediate(() => broadcastUpdate());
      return {
        success: result.success,
        message: result.message,
        encounter: result.encounter,
      };
    }),
});

