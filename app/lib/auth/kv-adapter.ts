/**
 * Custom Vercel KV adapter for NextAuth.js
 */
import { kv } from '@vercel/kv';
import type { Adapter, AdapterUser, AdapterAccount, AdapterSession } from 'next-auth/adapters';

const PREFIX = 'auth:';

function key(...parts: string[]): string {
  return `${PREFIX}${parts.join(':')}`;
}

export function VercelKVAdapter(): Adapter {
  return {
    async createUser(user: Omit<AdapterUser, 'id'>) {
      try {
        const id = crypto.randomUUID();
        const newUser: AdapterUser = {
          ...user,
          id,
        };
        await kv.set(key('user', id), newUser);
        if (user.email) {
          await kv.set(key('user:email', user.email), id);
        }
        return newUser;
      } catch (error) {
        console.error('KV Adapter createUser error:', error);
        throw new Error(`Failed to create user in KV: ${error instanceof Error ? error.message : String(error)}`);
      }
    },

    async getUser(id: string) {
      const user = await kv.get<AdapterUser>(key('user', id));
      return user ?? null;
    },

    async getUserByEmail(email: string) {
      const userId = await kv.get<string>(key('user:email', email));
      if (!userId) return null;
      const user = await kv.get<AdapterUser>(key('user', userId));
      return user ?? null;
    },

    async getUserByAccount({ providerAccountId, provider }) {
      const accountId = await kv.get<string>(key('account', provider, providerAccountId));
      if (!accountId) return null;
      return await kv.get<AdapterUser>(key('user', accountId)) ?? null;
    },

    async updateUser(user: Partial<AdapterUser> & Pick<AdapterUser, 'id'>) {
      const existing = await kv.get<AdapterUser>(key('user', user.id));
      if (!existing) throw new Error('User not found');
      const updated = { ...existing, ...user };
      await kv.set(key('user', user.id), updated);
      if (user.email && user.email !== existing.email) {
        await kv.del(key('user:email', existing.email!));
        await kv.set(key('user:email', user.email), user.id);
      }
      return updated;
    },

    async linkAccount(account: AdapterAccount) {
      await kv.set(key('account', account.provider, account.providerAccountId), account.userId);
      await kv.set(key('user:account', account.userId, account.provider), account);
    },

    async unlinkAccount({ providerAccountId, provider }) {
      const userId = await kv.get<string>(key('account', provider, providerAccountId));
      if (!userId) return;
      await kv.del(key('account', provider, providerAccountId));
      await kv.del(key('user:account', userId, provider));
    },

    async createSession({ sessionToken, userId, expires }) {
      const session: AdapterSession = {
        sessionToken,
        userId,
        expires,
      };
      await kv.set(key('session', sessionToken), session);
      await kv.set(key('user:session', userId), sessionToken);
      return session;
    },

    async getSessionAndUser(sessionToken: string) {
      const session = await kv.get<AdapterSession>(key('session', sessionToken));
      if (!session) return null;
      const user = await kv.get<AdapterUser>(key('user', session.userId));
      if (!user) return null;
      return { session, user };
    },

    async updateSession({ sessionToken, ...data }) {
      const session = await kv.get<AdapterSession>(key('session', sessionToken));
      if (!session) return null;
      const updated = { ...session, ...data };
      await kv.set(key('session', sessionToken), updated);
      return updated;
    },

    async deleteSession(sessionToken: string) {
      const session = await kv.get<AdapterSession>(key('session', sessionToken));
      if (!session) return;
      await kv.del(key('session', sessionToken));
      await kv.del(key('user:session', session.userId));
    },
  };
}

