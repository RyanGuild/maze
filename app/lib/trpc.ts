import { createTRPCReact } from '@trpc/react-query';
import type { AppRouter } from '../api/trpc/_router.js';

const trpc = createTRPCReact<AppRouter>();

export { trpc };
export default trpc;