export interface Env {
  DB: D1Database;
  CACHE_KV: KVNamespace;
  ASSETS: Fetcher;
  BOT_TOKEN?: string;
  WEBAPP_SECRET?: string;
  DEMO_USER_ID?: string;
  ENV?: string;
  DEV?: string;
  TIMEZONE?: string;
}

interface ScheduledHandler {
  (controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void>;
}

// ── Hono is wired in Stage 6 (API + initData validation + bot webhook + cron).
// Для этапа 1 воркер отдаёт статику и служебные эндпоинты живости.
async function apiFetch(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === '/api/health') {
    return Response.json({
      ok: true,
      service: 'buckly',
      time: new Date().toISOString(),
      d1: Boolean(env.DB),
    });
  }
  if (url.pathname.startsWith('/api/')) {
    // Этап 6: полноценный Hono API с проверкой Telegram initData.
    return Response.json({ error: 'API will be enabled on stage 6' }, { status: 501 });
  }
  return null; // fallthrough to static assets
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const api = await apiFetch(request, env);
    if (api) return api;
    return env.ASSETS.fetch(request);
  },

  // Cron ежечасно: пуши по локальному времени юзера + ежедневно курсы NBRB.
  // Полная реализация — этап 6.
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    void controller;
    void env;
    void ctx;
  },
} satisfies ExportedHandler<Env> & { scheduled: ScheduledHandler };
