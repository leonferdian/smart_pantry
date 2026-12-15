import { MongoMemoryServer } from 'mongodb-memory-server';
import { buildApp } from './app.js';
import { connectDatabase } from './db/client.js';
import { ensurePantryIndexes } from './db/indexes.js';
import { PantryRepository } from './db/pantryRepository.js';

async function main(): Promise<void> {
  const port = Number(process.env.PORT || 3001);
  const mongod = await MongoMemoryServer.create();
  const dbConn = await connectDatabase(mongod.getUri(), 'smart_pantry_e2e');
  await ensurePantryIndexes(dbConn.pantryCollection);

  const pantryRepository = new PantryRepository(dbConn.pantryCollection);

  const app = await buildApp({
    pantryRepository,
    logger: false,
    registerTestRoutes: async (fastify) => {
      fastify.post('/api/__test/reset', async () => {
        await dbConn.pantryCollection.deleteMany({});
        return { ok: true };
      });
    }
  });

  const shutdown = async () => {
    await app.close();
    await dbConn.close();
    await mongod.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port, host: '127.0.0.1' });
  console.log(`E2E server listening on http://127.0.0.1:${port}`);
}

main().catch((err) => {
  console.error('Failed to start E2E server:', err);
  process.exit(1);
});
