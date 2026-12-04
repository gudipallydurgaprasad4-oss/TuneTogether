import http from 'http';
import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { seedDatabaseIfEmpty } from './scripts/seed.js';
import { initializeSocketIO } from './sockets/socketHandler.js';

async function bootstrap() {
  await connectDatabase();
  await seedDatabaseIfEmpty();

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initializeSocketIO(httpServer);
  app.set('io', io);

  httpServer.listen(env.port, () => {
    console.log(`[TuneTogether] Backend running at http://localhost:${env.port}`);
    console.log(`[TuneTogether] CORS origin: ${env.clientUrl}`);
  });
}

bootstrap().catch((err) => {
  console.error('[TuneTogether] Failed to start backend:', err);
  process.exit(1);
});
