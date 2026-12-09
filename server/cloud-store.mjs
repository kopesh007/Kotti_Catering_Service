import { createMongoConnection } from './mongodb.mjs';

let database;

export function cloudCollection(name) {
  if (!database) {
    const { client, databaseName } = createMongoConnection();
    database = client.db(databaseName);
  }

  const prefix = process.env.KOTTI_COLLECTION_PREFIX ?? 'kotti_';
  if (!/^[a-z][a-z0-9_]{0,38}_$/.test(prefix)) throw new Error('Invalid collection prefix.');
  return database.collection(prefix + name);
}
