import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { connectDatabase } from './db/client.js';
import { ensurePantryIndexes } from './db/indexes.js';
import { PantryRepository } from './db/pantryRepository.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const dbConn = await connectDatabase(config.MONGODB_URI, config.MONGODB_DB_NAME);
  await ensurePantryIndexes(dbConn.pantryCollection);

  const pantryRepository = new PantryRepository(dbConn.pantryCollection);
  const app = await buildApp({
    pantryRepository,
    corsOrigin: config.CORS_ORIGIN,
    logger: true
  });

  const shutdown = async () => {
    await app.close();
    await dbConn.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: config.PORT, host: config.HOST });
}

main().catch((err) => {
  console.error('Failed to start Smart Pantry server:', err);
  process.exit(1);
});
