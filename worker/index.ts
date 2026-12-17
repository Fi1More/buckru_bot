import app from './app';

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, _env: unknown, _ctx: ExecutionContext) {
    // Этап 6: ежечасные пуши по push_time юзера + ранние напоминания + курсы NBRB.
  }
};
