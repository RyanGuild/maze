/**
 * NextAuth v5 auth instance
 */
import NextAuth from 'next-auth';
import { authConfig } from './config';

export const { auth, handlers, signIn, signOut } = NextAuth(authConfig);

