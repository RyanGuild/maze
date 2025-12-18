import { initTRPC } from '@trpc/server';
import { observable } from '@trpc/server/observable';
import { auth } from '../../lib/auth/index';
import type { Session } from 'next-auth';

interface Context {
  userId: string;
  session: Session | null;
}

export const t = initTRPC.context<Context>().create();

export const router = t.router;
export const publicProcedure = t.procedure;

