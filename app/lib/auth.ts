/**
 * NextAuth helper functions for v5
 */
import { auth } from './auth/index.js';

export async function getSession() {
  return await auth();
}

export async function getCurrentUser() {
  const session = await getSession();
  return session?.user ?? null;
}

