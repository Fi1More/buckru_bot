import { Hono } from 'hono';

type Bindings = { DB: D1Database; ASSETS: Fetcher; TG_TOKEN?: string; TG_SECRET?: string };
const app = new Hono<{ Bindings: Bindings }>();

app.get('/api/health', (c) => c.json({ ok: true, service: 'buckly', stage: 1 }));

// Этап 6: initData HMAC-валидация, CRUD /api/*, webhook бота, cron-пуши.
app.post('/api/telegram/webhook', async (c) => {
  const secret = c.req.header('x-telegram-bot-api-secret-token');
  if (c.env.TG_SECRET && secret !== c.env.TG_SECRET) return c.json({ ok: false }, 403);
  return c.json({ ok: true });
});

app.all('/api/*', (c) => c.json({ ok: false, error: 'not_implemented_yet' }, 501));

export default app;
