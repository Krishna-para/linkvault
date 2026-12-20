const app = require('./app');
const config = require('./config');
const db = require('./db');
const migrate = require('./db/migrate');
const { seedExplore } = require('./db/seedExplore');
const { startLinkCheckerJob } = require('./jobs/linkChecker');
const { enrichSoon } = require('./jobs/enrich');

async function start() {
  await migrate(); // schema uses IF NOT EXISTS, so this is safe on every boot
  if (process.env.SEED_EXPLORE !== 'false') {
    const added = await seedExplore().catch((err) => { console.warn('Starter Explore lists skipped:', err.message); return 0; });
    if (added) console.log(`🌍 Added ${added} starter Explore lists`);
  }
  const server = app.listen(config.port, () => {
    console.log(`🔗 LinkVault running on http://localhost:${config.port}`);
  });
  const job = startLinkCheckerJob();
  enrichSoon(); // upgrade links saved before smart types existed

  const shutdown = async (signal) => {
    console.log(`${signal} received, shutting down…`);
    job?.stop();
    server.close(async () => {
      await db.pool.end();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
