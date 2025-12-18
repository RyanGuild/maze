import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { appRouter } from '../_router';
import { auth } from '../../../lib/auth/index';
import { randomUUID } from 'crypto';
import { signToken, verifyToken } from '../../../lib/jwt';
import { cookies } from 'next/headers';
import type { Session } from 'next-auth';

const USER_ID_COOKIE = 'user-id';

async function getOrCreateUserId(): Promise<string> {
  // Try to get authenticated user first
  const session = await auth();
  if (session?.user?.id) {
    return session.user.id;
  }

  // Fallback to anonymous user tracking
  const cookieStore = await cookies();
  const existingToken = cookieStore.get(USER_ID_COOKIE)?.value;

  if (existingToken) {
    const userId = await verifyToken(existingToken);
    if (userId) {
      return userId;
    }
  }

  const newUserId = randomUUID();
  const token = await signToken(newUserId);

  cookieStore.set(USER_ID_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365,
  });

  return newUserId;
}

async function handler(req: Request) {
  const userId = await getOrCreateUserId();
  const authSession: Session | null = await auth();

  return fetchRequestHandler({
    endpoint: '/api/trpc',
    req,
    router: appRouter,
    createContext: () => {
      return {
        userId,
        session: authSession,
      };
    },
  });
}

export { handler as GET, handler as POST };

