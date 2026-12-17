import type { Env, Ctx } from './types';
import { handleFetch } from './app';
import { handleScheduled } from './cron';

export default {
  fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    return handleFetch(req, env, ctx);
  },
  scheduled(event: { cron: string; scheduledTime: number }, env: Env, ctx: Ctx): void {
    ctx.waitUntil(handleScheduled(event, env));
  },
};
