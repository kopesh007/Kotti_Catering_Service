import { MongoClient, ServerApiVersion } from 'mongodb';

export function createMongoConnection(env = process.env) {
  const uri = env.MONGODB_URI?.trim();
  if (!uri?.startsWith('mongodb+srv://') || /[<>]/.test(uri)) {
    throw new Error('Set MONGODB_URI to the completed Atlas connection string.');
  }

  const databaseName = env.MONGODB_DB?.trim();
  if (!databaseName) throw new Error('Set MONGODB_DB to the app database name.');

  return {
    databaseName,
    client: new MongoClient(uri, {
      serverApi: { version: ServerApiVersion.v1 },
      serverSelectionTimeoutMS: 8_000,
      connectTimeoutMS: 6_000,
      socketTimeoutMS: 12_000,
      waitQueueTimeoutMS: 8_000,
    }),
  };
}
