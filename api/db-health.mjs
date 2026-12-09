import { createMongoConnection } from '../server/mongodb.mjs';

let connection;

export default {
  async fetch(request) {
    if (request.method !== 'GET') {
      return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    }

    try {
      connection ??= createMongoConnection();
      await connection.client.db(connection.databaseName).command({ ping: 1 });
      return Response.json({ ok: true }, {
        headers: { 'Cache-Control': 'no-store' },
      });
    } catch {
      return Response.json({ ok: false }, {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
  },
};
