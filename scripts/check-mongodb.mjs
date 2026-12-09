import { MongoServerError, MongoServerSelectionError } from 'mongodb';
import { createMongoConnection } from '../server/mongodb.mjs';

let connection;
try {
  connection = createMongoConnection();
} catch {
  console.error('Set MONGODB_URI and MONGODB_DB in .env.local. Use the completed Atlas connection string.');
  process.exitCode = 1;
}

if (connection) {
  const { client, databaseName } = connection;
  try {
    await client.connect();
    const database = client.db(databaseName);
    await database.command({ ping: 1 });
    await database.collection('orders').findOne({}, { projection: { _id: 1 } });
    console.log('Atlas connection and read access to the app database verified.');
  } catch (error) {
    process.exitCode = 1;
    if (error instanceof MongoServerError && (error.code === 18 || error.code === 8000)) {
      console.error('Atlas rejected the database login. Verify the database username and password in .env.local.');
    } else if (error instanceof MongoServerError && error.code === 13) {
      console.error('The database user lacks read access to the configured app database.');
    } else if (error instanceof MongoServerSelectionError) {
      console.error('Could not reach Atlas. Check the cluster status and the project IP Access List.');
    } else {
      console.error('MongoDB verification failed.');
    }
  } finally {
    await client.close();
  }
}
